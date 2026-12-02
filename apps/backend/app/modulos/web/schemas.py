"""Contrato con el panel web: espejo EXACTO de los tipos de apps/web/data/mockContracts.ts.

Todo sale en camelCase (alias_generator=to_camel) y con las mismas etiquetas que usa el panel,
así apps/web/lib/risk.ts recibe un ContractAlert[] sin adaptar nada. Si cambia un tipo en
mockContracts.ts, cambia aquí y en tests/web.py (que compara campo por campo).
"""

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

VehicleType = Literal["Auto", "Moto", "Moto Eléctrica"]
GpsQualityStatus = Literal["CONFIABLE", "SIN_SENAL", "FALLA_BATERIA"]
WorkflowStatus = Literal["PENDIENTE", "MENSAJE_APROBADO", "ACUERDO", "SOPORTE_TECNICO"]
FaultType = Literal["Batería", "GPS desconectado", "Motor o mecánica", "Llantas o frenos", "Otro"]

# Códigos de la BD (migración 008) ↔ etiquetas del panel.
VEHICULO_A_PANEL: dict[str, VehicleType] = {"auto": "Auto", "moto": "Moto", "moto_electrica": "Moto Eléctrica"}
FALLA_A_PANEL: dict[str, FaultType] = {
    "bateria": "Batería",
    "gps_desconectado": "GPS desconectado",
    "motor_mecanica": "Motor o mecánica",
    "llantas_frenos": "Llantas o frenos",
    "otro": "Otro",
}
PANEL_A_FALLA: dict[str, str] = {v: k for k, v in FALLA_A_PANEL.items()}


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


# --- salida: ContractAlert ---------------------------------------------------------------

class WeeklyActivity(Camel):
    week: str = Field(pattern=r"^S[0-9]{2}$", description='Semana ISO del fin de semana, p. ej. "S48"')
    km: int
    meta: int
    gps_pct: int = Field(ge=0, le=100)


class Agreement(Camel):
    amount: float
    promise_date: str = Field(description="YYYY-MM-DD")
    follow_up_date: str = Field(description="YYYY-MM-DD")
    note: str


class TechSupport(Camel):
    fault_type: FaultType
    driver_confirmed: bool
    note: str


class SalidaModelo(Camel):
    """Lo que calculó el servidor para este contrato: modelo + política activa (reglas Lego).
    El panel ordena con esto en vez de recalcular el riesgo por su cuenta."""

    probability: float = Field(ge=0, le=1, description="final_probability del modelo")
    score: float = Field(ge=0, le=1, description="Probabilidad + ajustes de las reglas activas")
    rank: int = Field(ge=1, description="Posición final en la lista")
    prioritized: bool
    excluded: bool = Field(description="Una regla lo saca de la cola (p. ej. ya en mora)")
    rules_applied: list[str]
    risk_level: Literal["low", "medium", "high"] | None
    portfolio_status: Literal["al_dia", "en_mora"] | None
    signal_state: Literal["normal", "sin_senal", "caida_actividad", "sin_datos"]
    gps_coverage_7d: float | None
    distance_ratio_7d_28d: float | None


class ContractAlert(Camel):
    contract_id: str
    unit_id: str
    vehicle_type: VehicleType
    shifts: Literal[1, 2]
    shift_label: str
    driver_alias: str
    weekly_installment: float
    days_past_due: int = Field(ge=0)
    base_payment_score: float = Field(ge=0, le=1, description="Riesgo por historial de pagos (0–1)")
    mobility_drop_score: float = Field(ge=0, le=1, description="Caída de movilidad (0–1)")
    battery_alert: bool
    weekly_activity_history: list[WeeklyActivity] = Field(description="6 semanas hasta el corte, ninguna posterior")
    agent_reason: str
    agent_evidence_tags: list[str]
    agent_suggested_action: str
    whatsapp_draft: str
    workflow_status: WorkflowStatus
    agreement: Agreement | None = None  # se omite del JSON si no hay (opcional en TS)
    tech_support: TechSupport | None = None
    model: SalidaModelo | None = None  # solo con datos de la API (opcional en TS)


# --- entrada: acciones del panel -----------------------------------------------------------

class AprobarIn(Camel):
    """Firma del analista sobre el texto EXACTO que se enviará."""

    mensaje: str = Field(min_length=1, max_length=2000)
    run_id: int | None = None


class AcuerdoWebIn(Camel):
    """El `Agreement` del panel, más lo que la API necesita y el panel no pide."""

    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    promise_date: date
    follow_up_date: date
    note: str = Field("", max_length=1000)
    tipo: Literal["pago_total", "pago_parcial", "reprogramacion", "otro"] = "pago_parcial"
    canal: Literal["llamada", "whatsapp", "sms", "visita", "otro"] = "llamada"
    run_id: int | None = None


class SoporteWebIn(Camel):
    fault_type: FaultType
    driver_confirmed: bool
    note: str = Field("", max_length=1000)
    canal: Literal["llamada", "whatsapp", "sms", "visita", "otro"] = "llamada"
    run_id: int | None = None


class AprobacionOut(Camel):
    id: int
    client_code: str
    run_id: int
    prediction_id: int
    usuario_id: int
    gestion_id: int
    mensaje_hash: str = Field(description="SHA-256 (hex) del mensaje aprobado")
    creado_en: datetime
    contract: ContractAlert
