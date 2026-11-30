from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.modulos.politicas.reglas import Regla

Redondeo = Literal["floor", "ceil", "nearest"]


class Politica(BaseModel):
    policy_version_id: int
    policy_name: str
    version: int
    prioritization_ratio: float  # fracción de contratos que se prioriza (0.10 = top 10 %)
    rounding_rule: Redondeo
    prediction_horizon_days: int
    target_definition_version: str
    rules: list[Regla]
    is_active: bool
    effective_from: datetime | None
    created_at: datetime
    created_by: int | None


class PoliticaVersion(Politica):
    creado_por: str | None


class NuevaVersionIn(BaseModel):
    prioritization_ratio: float | None = Field(None, gt=0, le=1)
    rounding_rule: Redondeo | None = None
    rules: list[Regla] = Field(max_length=30)


class Operadores(BaseModel):
    texto: list[str]
    numericos: list[str]


class Piezas(BaseModel):
    """Catálogo para armar reglas en el panel."""

    campos_numericos: list[str]
    campos_texto: list[str]
    operadores: Operadores
    valores: dict[str, list[str]]
