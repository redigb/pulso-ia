from typing import Any, Literal

from fastapi import APIRouter, Path
from pydantic import BaseModel, Field

from app.core.db import Conn
from app.modulos.asistente import servicio
from app.modulos.auth.deps import UsuarioActual

router = APIRouter(prefix="/asistente", tags=["asistente"])


class Turno(BaseModel):
    rol: Literal["analista", "asistente"]
    texto: str = Field(max_length=2000)


class PreguntaIn(BaseModel):
    pregunta: str | None = Field(None, max_length=400)
    historial: list[Turno] = Field(default_factory=list, max_length=12)


class RespuestaOut(BaseModel):
    respuesta: str
    fuente: Literal["gemini", "local"]
    pregunta_enviada: str
    # Exactamente lo que salió hacia el LLM (sin identificadores): el panel lo muestra.
    datos_enviados: dict[str, Any]


class EstadoOut(BaseModel):
    ia_externa: bool


@router.get("/estado", response_model=EstadoOut)
def estado(_: UsuarioActual):
    """Si hay un LLM configurado. Sin clave, el asistente responde con la explicación local."""
    return {"ia_externa": servicio.disponible()}


@router.post("/contratos/{client_code}", response_model=RespuestaOut)
def explicar(
    body: PreguntaIn,
    conn: Conn,
    usuario: UsuarioActual,
    client_code: str = Path(max_length=20, pattern=r"^[A-Za-z0-9_-]+$"),
):
    """Explica la predicción de un contrato. Al LLM solo viajan cifras del modelo, sin código de
    cliente, placa, zona, fechas de pago ni notas (ver asistente/privacidad.py)."""
    return servicio.explicar(conn, usuario.id, client_code, body.pregunta, [t.model_dump() for t in body.historial])
