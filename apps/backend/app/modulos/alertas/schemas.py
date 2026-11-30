from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.modulos.gestiones.schemas import GestionConGestor
from app.modulos.politicas.reglas import Regla

EstadoSenal = Literal["normal", "sin_senal", "caida_actividad", "sin_datos"]


class Corte(BaseModel):
    run_id: int
    cutoff_at: datetime  # límite exclusivo (medianoche de Lima)
    fecha_corte: date    # último día con datos (cutoff_at - 1 día)
    contratos: int


class Corrida(BaseModel):
    run_id: int
    cutoff_at: datetime
    policy_version_id: int


class AlertaBase(BaseModel):
    """Una fila de la vista cobranza.alertas: lo que dijo el modelo y lo que pasó después."""

    prediction_id: int
    run_id: int
    cutoff_at: datetime
    fecha_corte: date
    client_code: str
    vehicle_code: str
    # Modelo híbrido (L4)
    final_probability: float
    financial_probability: float | None
    mobility_probability: float | None
    risk_level: str | None
    risk_rank: int | None = Field(description="Posición según el modelo, antes de las reglas")
    evidence_quality: float | None
    feature_contributions: dict[str, Any] = Field(description="El motivo: variable → aporte al riesgo")
    # Señal GPS vs caída real (Leo)
    gps_coverage_7d: float | None
    distance_ratio_7d_28d: float | None
    estado_senal: EstadoSenal
    # Agente (L5)
    explicacion_agente: str | None
    recomendacion_agente: dict[str, Any] | None
    incertidumbre_agente: str | None
    # Lo registrado por el gestor
    ultima_gestion_en: datetime | None
    ultima_gestion_resultado: str | None
    proximo_seguimiento: date | None
    soporte_estado: str | None


class Alerta(AlertaBase):
    """La alerta después de aplicar las reglas Lego (Y4)."""

    puntaje: float = Field(description="Probabilidad del modelo + ajustes de las reglas, en [0, 1]")
    reglas_aplicadas: list[str]
    excluida: bool
    rank: int = Field(description="Posición final en la lista")
    priorizada: bool


class PoliticaResumen(BaseModel):
    policy_version_id: int
    policy_name: str
    version: int
    prioritization_ratio: float


class ResumenCorrida(BaseModel):
    run_id: int
    cutoff_at: datetime
    politica: PoliticaResumen
    total: int
    priorizadas: int


class ListaAlertas(ResumenCorrida):
    filtradas: int
    items: list[Alerta]


class SimulacionIn(BaseModel):
    run_id: int | None = None
    prioritization_ratio: float | None = Field(None, gt=0, le=1)
    rules: list[Regla] = Field(max_length=30)


class Simulacion(ResumenCorrida):
    entran: list[str]
    salen: list[str]
    items: list[Alerta]


class Contrato(BaseModel):
    client_code: str
    vehicle_code: str


class Cuota(BaseModel):
    installment_number: int
    due_date: date
    payment_count: int
    first_payment_date: date | None
    completed_date: date | None
    delay_days: int | None
    payment_comment: str | None
    source_cutoff: date


class Ficha(BaseModel):
    contrato: Contrato
    corrida: ResumenCorrida
    alerta: Alerta | None = Field(description="None si el contrato no está en esta corrida")
    historial: list[AlertaBase] = Field(description="Últimos cortes, del más reciente al más antiguo")
    cuotas: list[Cuota]
    gestiones: list[GestionConGestor]
