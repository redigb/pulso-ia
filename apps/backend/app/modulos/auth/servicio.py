"""Login con bloqueo por intentos, sesiones con refresh token rotativo y usuario actual.
Ver el flujo completo en db/README.md."""

from dataclasses import dataclass

import jwt
from psycopg import Connection

from app.core.config import get_settings
from app.core.errores import NoAutorizado
from app.core.security import (
    MAX_INTENTOS,
    MINUTOS_BLOQUEO,
    crear_access_token,
    hash_refresh_token,
    leer_access_token,
    nuevo_refresh_token,
    verificar_password,
)
from app.modulos.auth import repo
from app.modulos.auth.schemas import TokenOut, Usuario

# Mismo mensaje para todo fallo de login: no revela si el email existe o si está bloqueado.
CREDENCIALES_INVALIDAS = "Credenciales inválidas"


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
        raise NoAutorizado(CREDENCIALES_INVALIDAS)

    if not verificar_password(u["password_hash"], password):
        repo.registrar_intento_fallido(conn, u["id"], MAX_INTENTOS, MINUTOS_BLOQUEO)
        conn.commit()  # el error hace rollback: el intento fallido debe quedar guardado antes
        raise NoAutorizado(CREDENCIALES_INVALIDAS)

    repo.registrar_login_exitoso(conn, u["id"])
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


def usuario_desde_token(conn: Connection, access_token: str) -> Usuario:
    try:
        usuario_id = int(leer_access_token(access_token)["sub"])
    except (jwt.PyJWTError, ValueError):
        raise NoAutorizado("No autenticado")
    fila = repo.buscar_activo(conn, usuario_id)
    if fila is None:  # desactivado después de emitir el token
        raise NoAutorizado("No autenticado")
    return Usuario(**fila)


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
