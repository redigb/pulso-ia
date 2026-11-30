import ipaddress

from fastapi import APIRouter, Request, Response, status

from app.core.config import get_settings
from app.core.db import Conn
from app.core.security import COOKIE_REFRESH
from app.modulos.auth import servicio
from app.modulos.auth.deps import UsuarioActual
from app.modulos.auth.schemas import LoginIn, TokenOut, Usuario

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, response: Response, conn: Conn):
    sesion = servicio.iniciar_sesion(conn, body.email, body.password, *_cliente(request))
    _poner_cookie(response, sesion.refresh_token)
    return sesion.respuesta


@router.post("/refresh", response_model=TokenOut)
def refresh(request: Request, response: Response, conn: Conn):
    sesion = servicio.renovar_sesion(conn, request.cookies.get(COOKIE_REFRESH), *_cliente(request))
    _poner_cookie(response, sesion.refresh_token)
    return sesion.respuesta


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, conn: Conn):
    servicio.cerrar_sesion(conn, request.cookies.get(COOKIE_REFRESH))
    s = get_settings()
    response.delete_cookie(
        COOKIE_REFRESH, path=s.cookie_path, httponly=True, secure=s.cookie_secure, samesite=s.cookie_samesite
    )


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


def _cliente(request: Request) -> tuple[str | None, str | None]:
    """(ip, user_agent). La columna ip es inet: un host que no es IP se guarda como NULL."""
    host = request.client.host if request.client else None
    try:
        ip = str(ipaddress.ip_address(host)) if host else None
    except ValueError:
        ip = None
    user_agent = (request.headers.get("user-agent") or "")[:500] or None
    return ip, user_agent
