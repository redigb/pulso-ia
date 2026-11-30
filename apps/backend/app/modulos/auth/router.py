from fastapi import APIRouter, Request, Response, status

from app.core.config import get_settings
from app.core.db import Conn
from app.core.security import COOKIE_REFRESH
from app.modulos.auth import servicio
from app.modulos.auth.deps import UsuarioActual, cliente
from app.modulos.auth.schemas import ActivarIn, InvitacionInfo, LoginIn, TokenIn, TokenOut, Usuario

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, response: Response, conn: Conn):
    sesion = servicio.iniciar_sesion(conn, body.email, body.password, *cliente(request))
    _poner_cookie(response, sesion.refresh_token)
    return sesion.respuesta


@router.post("/refresh", response_model=TokenOut)
def refresh(request: Request, response: Response, conn: Conn):
    sesion = servicio.renovar_sesion(conn, request.cookies.get(COOKIE_REFRESH), *cliente(request))
    _poner_cookie(response, sesion.refresh_token)
    return sesion.respuesta


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, conn: Conn):
    servicio.cerrar_sesion(conn, request.cookies.get(COOKIE_REFRESH))
    s = get_settings()
    response.delete_cookie(
        COOKIE_REFRESH, path=s.cookie_path, httponly=True, secure=s.cookie_secure, samesite=s.cookie_samesite
    )


@router.post("/invitacion", response_model=InvitacionInfo)
def invitacion(body: TokenIn, conn: Conn):
    """Valida un enlace de activación o restablecimiento antes de pedir la clave."""
    return servicio.ver_invitacion(conn, body.token)


@router.post("/activar", response_model=TokenOut)
def activar(body: ActivarIn, request: Request, response: Response, conn: Conn):
    """Elegir la clave con el enlace (un solo uso). Deja la sesión iniciada."""
    sesion = servicio.activar(conn, body.token, body.password, *cliente(request))
    _poner_cookie(response, sesion.refresh_token)
    return sesion.respuesta


@router.get("/me", response_model=Usuario)
def me(usuario: UsuarioActual):
    return usuario


# --- detalles HTTP -----------------------------------------------------------------

def _poner_cookie(response: Response, refresh_token: str) -> None:
    s = get_settings()
    response.set_cookie(
        COOKIE_REFRESH,
        refresh_token,
        max_age=s.refresh_dias * 86400,
        httponly=True,
        secure=s.cookie_secure,
        samesite=s.cookie_samesite,
        path=s.cookie_path,
    )
