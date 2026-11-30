from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, model_validator

Canal = Literal["llamada", "whatsapp", "sms", "visita", "otro"]
Resultado = Literal["contactado", "no_contesta", "acuerdo", "averia_confirmada", "rechaza", "otro"]
TipoAcuerdo = Literal["pago_total", "pago_parcial", "reprogramacion", "otro"]
EstadoAcuerdo = Literal["pendiente", "cumplido", "incumplido", "cancelado"]
EstadoSoporte = Literal["solicitado", "en_atencion", "resuelto", "descartado"]


# --- entrada -------------------------------------------------------------------------

class AcuerdoIn(BaseModel):
    """Ficha de Sarai: lo pactado con el cliente y cuándo volver a revisarlo."""

    tipo: TipoAcuerdo
    monto: Decimal | None = Field(None, gt=0, max_digits=12, decimal_places=2)
    fecha_compromiso: date | None = None
    fecha_seguimiento: date
    detalle: str | None = Field(None, max_length=1000)


class SoporteIn(BaseModel):
    """Apoyo técnico de Yhoy: se ofrece cuando el cliente confirma una avería."""

    descripcion: str = Field(min_length=3, max_length=1000)


class GestionIn(BaseModel):
    client_code: str = Field(pattern=r"^CLI[0-9]{5}$")
    prediction_id: int | None = None  # la alerta desde la que se gestionó
    canal: Canal
    resultado: Resultado
    comentario: str | None = Field(None, max_length=2000)
    acuerdo: AcuerdoIn | None = None  # obligatorio si resultado = 'acuerdo'
    soporte: SoporteIn | None = None  # opcional si resultado = 'averia_confirmada'

    @model_validator(mode="after")
    def _coherente(self) -> "GestionIn":
        if self.resultado == "acuerdo" and self.acuerdo is None:
            raise ValueError("una gestión con resultado 'acuerdo' debe incluir el acuerdo")
        if self.acuerdo is not None and self.resultado != "acuerdo":
            raise ValueError("solo una gestión con resultado 'acuerdo' puede incluir un acuerdo")
        if self.soporte is not None and self.resultado != "averia_confirmada":
            raise ValueError("el soporte técnico solo se ofrece si el cliente confirma una avería")
        return self


class AcuerdoPatch(BaseModel):
    estado: EstadoAcuerdo | None = None
    fecha_seguimiento: date | None = None
    detalle: str | None = Field(None, max_length=1000)


class SoportePatch(BaseModel):
    estado: EstadoSoporte


# --- salida --------------------------------------------------------------------------

class AcuerdoOut(BaseModel):
    id: int
    tipo: TipoAcuerdo
    monto: Decimal | None
    fecha_compromiso: date | None
    fecha_seguimiento: date
    estado: EstadoAcuerdo
    detalle: str | None


class AcuerdoActualizado(AcuerdoOut):
    client_code: str
    actualizado_en: datetime


class SoporteOut(BaseModel):
    id: int
    descripcion: str
    estado: EstadoSoporte
    creado_en: datetime
    resuelto_en: datetime | None = None


class SoporteActualizado(SoporteOut):
    client_code: str
    actualizado_en: datetime


class GestionOut(BaseModel):
    id: int
    client_code: str
    prediction_id: int | None
    canal: Canal
    resultado: Resultado
    comentario: str | None
    creado_en: datetime
    acuerdo: AcuerdoOut | None = None
    soporte: SoporteOut | None = None


class GestionConGestor(GestionOut):
    gestor: str


class Seguimiento(BaseModel):
    """Un acuerdo pendiente en la agenda del gestor."""

    id: int
    client_code: str
    vehicle_code: str
    tipo: TipoAcuerdo
    monto: Decimal | None
    fecha_compromiso: date | None
    fecha_seguimiento: date
    vencido: bool
    detalle: str | None
    gestion_id: int
    gestor: str
