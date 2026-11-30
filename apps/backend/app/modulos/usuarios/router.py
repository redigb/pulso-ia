from fastapi import APIRouter, Query, Response, status

from app.core.db import Conn
from app.modulos.auth.deps import Admin
from app.modulos.auth.schemas import InvitacionEmitida
from app.modulos.usuarios import servicio
from app.modulos.usuarios.schemas import Acceso, NuevoUsuarioIn, UsuarioAdmin, UsuarioCreado, UsuarioPatch

router = APIRouter(prefix="/usuarios", tags=["usuarios"])


@router.get("", response_model=list[UsuarioAdmin])
def listar(conn: Conn, _: Admin):
    return servicio.listar(conn)


@router.get("/{usuario_id}/accesos", response_model=list[Acceso])
def accesos(usuario_id: int, conn: Conn, _: Admin, limite: int = Query(50, ge=1, le=200)):
    """Historial de inicios de sesión (exitosos y fallidos) con IP y navegador, del más reciente."""
    return servicio.accesos(conn, usuario_id, limite)


@router.post("", response_model=UsuarioCreado, status_code=status.HTTP_201_CREATED)
def crear(body: NuevoUsuarioIn, response: Response, conn: Conn, admin: Admin):
    """Crea la cuenta sin clave y devuelve el enlace de activación (se muestra una sola vez)."""
    _sin_cache(response)
    return servicio.crear(conn, body, admin)


@router.patch("/{usuario_id}", response_model=UsuarioAdmin)
def actualizar(usuario_id: int, body: UsuarioPatch, conn: Conn, admin: Admin):
    """Cambiar nombre, rol o activar/desactivar. Desactivar cierra sus sesiones."""
    return servicio.actualizar(conn, usuario_id, body, admin)


@router.post("/{usuario_id}/restablecer", response_model=InvitacionEmitida)
def restablecer(usuario_id: int, response: Response, conn: Conn, admin: Admin):
    """Anula la clave actual, cierra sus sesiones y devuelve un enlace nuevo para elegir otra."""
    _sin_cache(response)
    return servicio.restablecer(conn, usuario_id, admin)


@router.post("/{usuario_id}/cerrar-sesiones", status_code=status.HTTP_204_NO_CONTENT)
def cerrar_sesiones(usuario_id: int, conn: Conn, _: Admin):
    """Cierra todas sus sesiones al instante (esté en línea o no). No lo da de baja."""
    servicio.cerrar_sesiones(conn, usuario_id)


@router.post("/{usuario_id}/desbloquear", response_model=UsuarioAdmin)
def desbloquear(usuario_id: int, conn: Conn, _: Admin):
    """Quita el bloqueo por 5 claves incorrectas sin esperar los 15 minutos."""
    return servicio.desbloquear(conn, usuario_id)


def _sin_cache(response: Response) -> None:
    # La respuesta lleva un token de un solo uso: que ningún proxy ni navegador la guarde.
    response.headers["Cache-Control"] = "no-store"
