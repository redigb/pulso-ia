from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.core.security import LARGO_MINIMO_PASSWORD


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


class Usuario(BaseModel):
    id: int
    email: str
    nombre: str
    rol: str  # admin | supervisor | analista


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expira_en_segundos: int
    usuario: Usuario


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class ActivarIn(TokenIn):
    password: str = Field(min_length=LARGO_MINIMO_PASSWORD, max_length=200)


class InvitacionInfo(BaseModel):
    """Lo que la pantalla de activación muestra antes de pedir la clave."""
    email: str
    nombre: str
    rol: str = Field(description="Con qué rol entrará: la pantalla le dice qué verá")
    tipo: Literal["activacion", "restablecer"]
    expira_en: datetime


class InvitacionEmitida(BaseModel):
    """El token se muestra UNA sola vez. La web arma el enlace: <web>/activar#<token>
    (en el fragmento #, que el navegador no envía a ningún servidor ni queda en logs)."""
    token: str
    tipo: Literal["activacion", "restablecer"]
    expira_en: datetime
