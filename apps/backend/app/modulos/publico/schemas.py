from datetime import date, datetime

from pydantic import BaseModel, Field


class ConteoNiveles(BaseModel):
    low: int = 0
    medium: int = 0
    high: int = 0


class ConteoSenal(BaseModel):
    normal: int = 0
    sin_senal: int = 0
    caida_actividad: int = 0
    sin_datos: int = 0


class ResumenPublico(BaseModel):
    """Solo agregados de la corrida vigente: ningún código de cliente, placa ni coordenada."""

    cutoff_at: datetime
    fecha_corte: date = Field(description="Último día con datos (cutoff_at - 1 día, hora de Lima)")
    semanas_analizadas: int
    contratos: int
    priorizadas: int
    ratio_priorizacion: float
    niveles: ConteoNiveles
    senal: ConteoSenal
    zonas_monitoreadas: int = Field(description="Zonas de ~11 km con el mínimo de contratos para mostrarse")
