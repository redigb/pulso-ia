"""Login con bloqueo por intentos, sesiones con refresh token rotativo y usuario actual.
Ver el flujo completo en db/README.md."""

from dataclasses import dataclass

import jwt
from psycopg import Connection

from app.core.config import get_settings
from app.core.errores import DatosInvalidos, NoAutorizado, NoEncontrado
from app.core.security import (
    MAX_INTENTOS,
    MINUTOS_BLOQUEO,
    PASSWORD_PENDIENTE,
    crear_access_token,
    hash_password,
    hash_refresh_token,
    hash_token,
    leer_access_token,
    nuevo_refresh_token,
    nuevo_token,
    verificar_password,
)
from app.modulos.auth import repo
from app.modulos.auth.schemas import InvitacionEmitida, InvitacionInfo, TokenOut, Usuario

# Mismo mensaje para todo fallo de login: no revela si el email existe o si está bloqueado.
CREDENCIALES_INVALIDAS = "Credenciales inválidas"
# Mismo mensaje si el enlace no existe, venció, ya se usó o el usuario fue desactivado.
ENLACE_INVALIDO = "El enlace no es válido o ya venció. Pide uno nuevo al administrador."


@dataclass
class SesionEmitida:
    respuesta: TokenOut   # va en el cuerpo
    refresh_token: str    # va en la cookie httpOnly


def iniciar_sesion(conn: Connection, email: str, password: str, ip: str | None, user_agent: str | None) -> SesionEmitida:
    u = repo.buscar_para_login(conn, email.strip().lower())

    if u is None:
        verificar_password(None, password)  # tarda lo mismo que con un email real
        raise NoAutorizado(CREDENCIALES_INVALIDAS)

    if not u["activo"] or u["bloqueado"]:
        verificar_password(None, password)  # mismo tiempo: no revela que la cuenta existe
        repo.registrar_acceso(conn, u["id"], "inactivo" if not u["activo"] else "bloqueado", ip, user_agent)
        conn.commit()  # el error hace rollback: el registro debe quedar guardado antes
        raise NoAutorizado(CREDENCIALES_INVALIDAS)

    if not verificar_password(u["password_hash"], password):
        repo.registrar_intento_fallido(conn, u["id"], MAX_INTENTOS, MINUTOS_BLOQUEO)
        repo.registrar_acceso(conn, u["id"], "clave_incorrecta", ip, user_agent)
        conn.commit()  # el error hace rollback: el intento fallido debe quedar guardado antes
        raise NoAutorizado(CREDENCIALES_INVALIDAS)

    repo.registrar_login_exitoso(conn, u["id"])
    repo.registrar_acceso(conn, u["id"], "exitoso", ip, user_agent)
    repo.registrar_actividad(conn, u["id"], ip)
    return _emitir(conn, Usuario(**u), ip, user_agent)


def renovar_sesion(conn: Connection, refresh_token: str | None, ip: str | None, user_agent: str | None) -> SesionEmitida:
    """Rotación: el refresh token usado deja de servir y se emite uno nuevo."""
    if not refresh_token:
        raise NoAutorizado("Sesión expirada")
    sesion = repo.buscar_sesion_vigente(conn, hash_refresh_token(refresh_token))
    if sesion is None or not sesion["activo"]:
        raise NoAutorizado("Sesión expirada")
    repo.revocar_sesion(conn, sesion["sesion_id"])
    return _emitir(conn, Usuario(**sesion), ip, user_agent)


def cerrar_sesion(conn: Connection, refresh_token: str | None) -> None:
    if refresh_token:
        repo.revocar_sesion_por_token(conn, hash_refresh_token(refresh_token))


def usuario_desde_token(conn: Connection, access_token: str, ip: str | None = None) -> Usuario:
    try:
        payload = leer_access_token(access_token)
        usuario_id = int(payload["sub"])
        emitido_ms = int(payload.get("ems", int(payload["iat"]) * 1000))
    except (jwt.PyJWTError, ValueError, KeyError):
        raise NoAutorizado("No autenticado")
    fila = repo.buscar_activo(conn, usuario_id)
    if fila is None:  # desactivado después de emitir el token
        raise NoAutorizado("No autenticado")
    if fila["tokens_validos_desde_ms"] is not None and emitido_ms < fila["tokens_validos_desde_ms"]:
        raise NoAutorizado("Sesión cerrada")  # el admin cerró sus sesiones o cambió su clave
    repo.registrar_actividad(conn, usuario_id, ip)
    return Usuario(**fila)


# --- invitaciones ---------------------------------------------------------------------

def emitir_invitacion(conn: Connection, usuario_id: int, tipo: str, creado_por: int | None) -> InvitacionEmitida:
    """Nuevo enlace de un solo uso; anula el que hubiera pendiente."""
    repo.anular_invitaciones(conn, usuario_id)
    token, token_hash = nuevo_token()
    horas = get_settings().invitacion_horas
    expira_en = repo.crear_invitacion(conn, usuario_id, tipo, token_hash, horas, creado_por)
    return InvitacionEmitida(token=token, tipo=tipo, expira_en=expira_en)


def ver_invitacion(conn: Connection, token: str) -> InvitacionInfo:
    inv = repo.buscar_invitacion_vigente(conn, hash_token(token))
    if inv is None:
        raise NoEncontrado(ENLACE_INVALIDO)
    return InvitacionInfo(**inv)


def activar(conn: Connection, token: str, password: str, ip: str | None, user_agent: str | None) -> SesionEmitida:
    """El usuario elige su clave con el enlace y queda con la sesión iniciada."""
    inv = repo.tomar_invitacion_vigente(conn, hash_token(token))
    if inv is None:
        raise NoEncontrado(ENLACE_INVALIDO)
    _validar_password(password, inv["email"])
    repo.fijar_password(conn, inv["usuario_id"], hash_password(password))
    repo.marcar_invitacion_usada(conn, inv["id"])
    repo.revocar_sesiones_de_usuario(conn, inv["usuario_id"])
    repo.registrar_login_exitoso(conn, inv["usuario_id"])
    repo.registrar_acceso(conn, inv["usuario_id"], "activacion", ip, user_agent)
    repo.registrar_actividad(conn, inv["usuario_id"], ip)
    usuario = Usuario(id=inv["usuario_id"], email=inv["email"], nombre=inv["nombre"], rol=inv["rol"])
    return _emitir(conn, usuario, ip, user_agent)


def anular_password(conn: Connection, usuario_id: int) -> None:
    """La clave actual deja de servir y se cierran todas sus sesiones."""
    repo.fijar_password(conn, usuario_id, PASSWORD_PENDIENTE)
    repo.revocar_sesiones_de_usuario(conn, usuario_id)


def _validar_password(password: str, email: str) -> None:
    if password.strip() != password or len(set(password)) < 4:
        raise DatosInvalidos("La contraseña no puede empezar ni terminar con espacios ni repetir pocos caracteres")
    usuario_email = email.split("@")[0]
    if email in password.lower() or (len(usuario_email) >= 4 and usuario_email in password.lower()):
        raise DatosInvalidos("La contraseña no puede contener tu email")


def _emitir(conn: Connection, usuario: Usuario, ip: str | None, user_agent: str | None) -> SesionEmitida:
    s = get_settings()
    token, token_hash = nuevo_refresh_token()
    repo.crear_sesion(conn, usuario.id, token_hash, s.refresh_dias, ip, user_agent)
    return SesionEmitida(
        respuesta=TokenOut(
            access_token=crear_access_token(usuario.id, usuario.rol),
            expira_en_segundos=s.jwt_access_minutos * 60,
            usuario=usuario,
        ),
        refresh_token=token,
    )
