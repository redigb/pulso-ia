"""Dependencias que usan los demás módulos para saber quién llama y qué puede hacer."""

import ipaddress
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.db import Conn
from app.core.errores import NoAutorizado, Prohibido
from app.modulos.auth import servicio
from app.modulos.auth.schemas import Usuario

_bearer = HTTPBearer(auto_error=False)


def cliente(request: Request) -> tuple[str | None, str | None]:
    """(ip, user_agent). La columna ip es inet: un host que no es IP se guarda como NULL.
    Detrás de un proxy, uvicorn debe correr con --proxy-headers para ver la IP real."""
    host = request.client.host if request.client else None
    try:
        ip = str(ipaddress.ip_address(host)) if host else None
    except ValueError:
        ip = None
    user_agent = (request.headers.get("user-agent") or "")[:500] or None
    return ip, user_agent


def usuario_actual(
    request: Request, conn: Conn, cred: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Usuario:
    if cred is None:
        raise NoAutorizado("No autenticado")
    return servicio.usuario_desde_token(conn, cred.credentials, cliente(request)[0])


UsuarioActual = Annotated[Usuario, Depends(usuario_actual)]


def requiere_rol(*roles: str):
    def _dep(usuario: UsuarioActual) -> Usuario:
        if usuario.rol not in roles:
            raise Prohibido("Tu rol no permite esta acción")
        return usuario

    return _dep


Supervisor = Annotated[Usuario, Depends(requiere_rol("admin", "supervisor"))]
Admin = Annotated[Usuario, Depends(requiere_rol("admin"))]
