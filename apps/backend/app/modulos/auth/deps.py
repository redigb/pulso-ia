"""Dependencias que usan los demás módulos para saber quién llama y qué puede hacer."""

from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.db import Conn
from app.core.errores import NoAutorizado, Prohibido
from app.modulos.auth import servicio
from app.modulos.auth.schemas import Usuario

_bearer = HTTPBearer(auto_error=False)


def usuario_actual(
    conn: Conn, cred: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> Usuario:
    if cred is None:
        raise NoAutorizado("No autenticado")
    return servicio.usuario_desde_token(conn, cred.credentials)


UsuarioActual = Annotated[Usuario, Depends(usuario_actual)]


def requiere_rol(*roles: str):
    def _dep(usuario: UsuarioActual) -> Usuario:
        if usuario.rol not in roles:
            raise Prohibido("Tu rol no permite esta acción")
        return usuario

    return _dep


Supervisor = Annotated[Usuario, Depends(requiere_rol("admin", "supervisor"))]
