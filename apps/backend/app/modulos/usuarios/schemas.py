from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.modulos.auth.schemas import InvitacionEmitida

Rol = Literal["admin", "supervisor", "analista"]
Estado = Literal["activo", "pendiente", "bloqueado", "desactivado"]


class NuevoUsuarioIn(BaseModel):
    email: str = Field(min_length=6, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    nombre: str = Field(min_length=2, max_length=120)
    rol: Rol

    # mode="before": se normaliza antes de validar el patrón y el largo.
    @field_validator("email", mode="before")
    @classmethod
    def _email_minusculas(cls, v):
        return v.strip().lower() if isinstance(v, str) else v

    @field_validator("nombre", mode="before")
    @classmethod
    def _nombre_limpio(cls, v):
        return " ".join(v.split()) if isinstance(v, str) else v


class UsuarioPatch(BaseModel):
    nombre: str | None = Field(default=None, min_length=2, max_length=120)
    rol: Rol | None = None
    activo: bool | None = None

    @model_validator(mode="after")
    def _algo_que_cambiar(self) -> "UsuarioPatch":
        if self.nombre is None and self.rol is None and self.activo is None:
            raise ValueError("Indica al menos un campo: nombre, rol o activo")
        return self


class UsuarioAdmin(BaseModel):
    id: int
    email: str
    nombre: str
    rol: Rol
    # pendiente: aún no eligió su clave (enlace sin usar) · bloqueado: por intentos fallidos
    estado: Estado
    ultimo_login: datetime | None
    creado_en: datetime
    # Control: en línea = alguna petición en los últimos 5 minutos.
    en_linea: bool
    ultima_actividad: datetime | None
    ultima_ip: str | None
    # Vencimiento del enlace pendiente, si hay uno (puede estar ya vencido).
    invitacion_vence: datetime | None


class Acceso(BaseModel):
    creado_en: datetime
    resultado: Literal["exitoso", "activacion", "clave_incorrecta", "bloqueado", "inactivo"]
    ip: str | None
    user_agent: str | None


class UsuarioCreado(BaseModel):
    usuario: UsuarioAdmin
    invitacion: InvitacionEmitida
