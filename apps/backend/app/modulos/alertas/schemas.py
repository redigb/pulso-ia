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
    # Zona diurna de operación (celda ~11 km). None si no hay datos o la zona tiene < 5 contratos.
    zona_id: str | None = None
    estado_cartera: Literal["al_dia", "en_mora"] | None = Field(
        None, description="en_mora = cuota vencida 7+ días sin completar al corte (ya en gestión)")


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


class IndicadoresGps(BaseModel):
    """Los 28 días antes del corte, sin ninguna ubicación (Leo: señal vs actividad real)."""

    dias_con_datos: int
    km_por_dia: float | None
    km_por_dia_ultimos_7: float | None
    km_por_dia_previos_21: float | None
    minutos_manejo_por_dia: float | None
    cobertura_promedio: float | None = Field(description="Fracción de franjas de 10 min con señal")
    dias_casi_sin_senal: int = Field(description="Días con cobertura < 25 %")
    eventos_manipulacion: int = Field(description="Posible manipulación o energía externa desconectada")
    eventos_fuera_de_linea: int
    eventos_exceso_velocidad: int


class PuntoGps(BaseModel):
    fecha: date
    km: float | None
    cobertura: float | None


class Ficha(BaseModel):
    contrato: Contrato
    corrida: ResumenCorrida
    alerta: Alerta | None = Field(description="None si el contrato no está en esta corrida")
    historial: list[AlertaBase] = Field(description="Últimos cortes, del más reciente al más antiguo")
    cuotas: list[Cuota]
    gestiones: list[GestionConGestor]
    gps: IndicadoresGps
    serie_gps: list[PuntoGps]


EstadoPago = Literal["pagada_a_tiempo", "pagada_con_atraso", "pago_parcial", "sin_pago", "sin_dato"]


class CuotaEnRiesgo(BaseModel):
    """Entregable 2: una cuota por vencer con su probabilidad de atraso (7+ días o impaga al 30/11)."""

    client_code: str
    vehicle_code: str
    installment_number: int
    due_date: date
    probability: float
    risk_level: str | None
    risk_rank: int | None = Field(description="1 = la cuota más riesgosa de la corrida")
    is_prioritized: bool = Field(description="Entra en el top 20 %")
    feature_contributions: dict[str, Any]
    estado_pago: EstadoPago = Field(description="Lo registrado en el último Excel cargado")
    delay_days: int | None
    en_mora: bool = Field(description="El contrato ya tiene una cuota vencida hace 7+ días sin completar")
    ultima_gestion_en: datetime | None
    ultima_gestion_resultado: str | None


class DiaVencimiento(BaseModel):
    fecha: date
    cuotas: int
    priorizadas: int


class ListaCuotas(BaseModel):
    run_id: int
    cutoff_at: datetime
    fecha_corte: date
    total: int
    priorizadas: int
    al_dia: int = Field(description="Cuotas de contratos sin mora: donde está la prevención")
    por_dia: list[DiaVencimiento]
    filtradas: int
    items: list[CuotaEnRiesgo]


class Zona(BaseModel):
    zona_id: str
    centro_lat: float = Field(description="Centro de la celda, no una posición real")
    centro_lng: float
    contratos: int
    priorizadas: int
    riesgo_promedio: float
    sin_senal: int = Field(0, description="Contratos con cobertura GPS < 50 % o sin datos (no es inactividad)")
    caida_actividad: int = Field(0, description="Contratos con km de 7 días < 60 % de su promedio de 28")


class OtrasZonas(BaseModel):
    contratos: int
    priorizadas: int


class MapaZonas(BaseModel):
    run_id: int
    cutoff_at: datetime
    zonas: list[Zona]
    otras_zonas: OtrasZonas = Field(description="Contratos sin zona o en zonas con menos del mínimo")
    min_contratos_por_zona: int
    tamano_celda_km: int
