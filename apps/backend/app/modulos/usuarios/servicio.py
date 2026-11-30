"""Administración de cuentas desde el panel (solo admin). No hay registro público.

Alta: el admin crea al usuario sin clave y recibe un enlace de un solo uso para pasárselo;
el usuario elige su clave en /auth/activar. Restablecer: anula la clave y emite otro enlace.
"""

from psycopg import Connection
from psycopg.errors import UniqueViolation

from app.core.errores import Conflicto, DatosInvalidos, NoEncontrado, Prohibido
from app.core.security import PASSWORD_PENDIENTE
from app.modulos.auth import repo as auth_repo
from app.modulos.auth import servicio as auth_servicio
from app.modulos.auth.schemas import InvitacionEmitida, Usuario
from app.modulos.usuarios import repo
from app.modulos.usuarios.schemas import Acceso, NuevoUsuarioIn, UsuarioAdmin, UsuarioCreado, UsuarioPatch


def listar(conn: Connection) -> list[UsuarioAdmin]:
    return [UsuarioAdmin(**f) for f in repo.listar(conn)]


def accesos(conn: Connection, usuario_id: int, limite: int) -> list[Acceso]:
    _obtener(conn, usuario_id)  # 404 si no existe
    return [Acceso(**f) for f in repo.accesos(conn, usuario_id, limite)]


def crear(conn: Connection, body: NuevoUsuarioIn, admin: Usuario) -> UsuarioCreado:
    try:
        usuario_id = auth_repo.crear_usuario(conn, body.email, body.nombre, PASSWORD_PENDIENTE, body.rol)
    except UniqueViolation:
        raise Conflicto("Ya existe un usuario con ese email")
    invitacion = auth_servicio.emitir_invitacion(conn, usuario_id, "activacion", admin.id)
    return UsuarioCreado(usuario=_obtener(conn, usuario_id), invitacion=invitacion)


def actualizar(conn: Connection, usuario_id: int, cambios: UsuarioPatch, admin: Usuario) -> UsuarioAdmin:
    # Así siempre queda al menos un admin activo: quien hace el cambio.
    if usuario_id == admin.id and ((cambios.rol and cambios.rol != "admin") or cambios.activo is False):
        raise Prohibido("No puedes quitarte el rol de admin ni desactivar tu propia cuenta")
    if not repo.actualizar(conn, usuario_id, cambios.nombre, cambios.rol, cambios.activo):
        raise NoEncontrado("Usuario no encontrado")
    if cambios.activo is False:
        auth_repo.revocar_sesiones_de_usuario(conn, usuario_id)
        auth_repo.anular_invitaciones(conn, usuario_id)
    # Un cambio de rol rige en la siguiente petición: el rol se lee de la BD, no del token.
    return _obtener(conn, usuario_id)


def restablecer(conn: Connection, usuario_id: int, admin: Usuario) -> InvitacionEmitida:
    u = _obtener(conn, usuario_id)
    if u.estado == "desactivado":
        raise DatosInvalidos("El usuario está desactivado: reactívalo antes de restablecer su clave")
    auth_servicio.anular_password(conn, usuario_id)
    return auth_servicio.emitir_invitacion(conn, usuario_id, "restablecer", admin.id)


def cerrar_sesiones(conn: Connection, usuario_id: int) -> None:
    """Lo saca de todos sus dispositivos al instante, sin darlo de baja: puede volver a entrar."""
    _obtener(conn, usuario_id)
    auth_repo.revocar_sesiones_de_usuario(conn, usuario_id)


def desbloquear(conn: Connection, usuario_id: int) -> UsuarioAdmin:
    """Quita el bloqueo por intentos fallidos sin esperar los 15 minutos."""
    if not auth_repo.desbloquear(conn, usuario_id):
        raise NoEncontrado("Usuario no encontrado")
    return _obtener(conn, usuario_id)


def _obtener(conn: Connection, usuario_id: int) -> UsuarioAdmin:
    fila = repo.obtener(conn, usuario_id)
    if fila is None:
        raise NoEncontrado("Usuario no encontrado")
    return UsuarioAdmin(**fila)
