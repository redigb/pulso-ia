"""Reglas Lego (Y4): el gestor ajusta la priorización desde el panel sin volver a correr el modelo.

Cada regla es una pieza "si <campo> <op> <valor> entonces <ajuste al puntaje | excluir>".
Se guardan en risk.policy_versions.rules (jsonb array) y se aplican aquí, sobre las filas
de la vista cobranza.alertas de una corrida.

Ejemplo:
    {"nombre": "Sin señal no es abandono", "campo": "estado_senal", "op": "eq",
     "valor": "sin_senal", "ajuste": -0.15}
    {"nombre": "Ya tiene soporte técnico", "campo": "soporte_estado", "op": "in",
     "valor": ["solicitado", "en_atencion"], "excluir": true}
"""

import math
from typing import Literal

from pydantic import BaseModel, Field, model_validator

CAMPOS_NUMERICOS = {
    "final_probability",
    "financial_probability",
    "mobility_probability",
    "evidence_quality",
    "gps_coverage_7d",
    "distance_ratio_7d_28d",
}
CAMPOS_TEXTO = {"estado_senal", "risk_level", "ultima_gestion_resultado", "soporte_estado", "estado_cartera"}

Campo = Literal[
    "final_probability",
    "financial_probability",
    "mobility_probability",
    "evidence_quality",
    "gps_coverage_7d",
    "distance_ratio_7d_28d",
    "estado_senal",
    "risk_level",
    "ultima_gestion_resultado",
    "soporte_estado",
    "estado_cartera",
]
Operador = Literal["eq", "ne", "lt", "lte", "gt", "gte", "in"]


class Regla(BaseModel):
    nombre: str = Field(min_length=1, max_length=80)
    campo: Campo
    op: Operador
    valor: float | str | list[float | str]
    ajuste: float = Field(default=0.0, ge=-1, le=1)
    excluir: bool = False
    activa: bool = True

    @model_validator(mode="after")
    def _coherente(self) -> "Regla":
        if self.op == "in":
            if not isinstance(self.valor, list) or not self.valor:
                raise ValueError("con op 'in' el valor debe ser una lista no vacía")
        elif isinstance(self.valor, list):
            raise ValueError("solo op 'in' acepta una lista")
        if self.op in {"lt", "lte", "gt", "gte"}:
            if self.campo not in CAMPOS_NUMERICOS:
                raise ValueError(f"'{self.op}' solo aplica a campos numéricos")
            if not isinstance(self.valor, (int, float)):
                raise ValueError("el valor debe ser numérico")
        if not self.excluir and self.ajuste == 0:
            raise ValueError("la regla debe tener un ajuste distinto de 0 o excluir")
        return self

    def cumple(self, fila: dict) -> bool:
        actual = fila.get(self.campo)
        if actual is None:  # dato desconocido: la regla no aplica
            return False
        v = self.valor
        match self.op:
            case "eq":
                return actual == v
            case "ne":
                return actual != v
            case "in":
                return actual in v
            case "lt":
                return actual < v
            case "lte":
                return actual <= v
            case "gt":
                return actual > v
            case "gte":
                return actual >= v
        return False


def cupo_priorizadas(total: int, ratio: float, redondeo: str) -> int:
    x = total * ratio
    if redondeo == "floor":
        return math.floor(x)
    if redondeo == "ceil":
        return math.ceil(x)
    return math.floor(x + 0.5)  # nearest


def aplicar(filas: list[dict], reglas: list[Regla], ratio: float, redondeo: str) -> list[dict]:
    """Agrega puntaje, reglas_aplicadas, excluida, rank y priorizada; devuelve ordenado por rank.

    puntaje = final_probability + suma de ajustes (acotado a [0, 1]). Las excluidas van al final
    y nunca se priorizan. El cupo se calcula sobre el total de contratos de la corrida.
    """
    activas = [r for r in reglas if r.activa]
    for f in filas:
        puntaje = float(f["final_probability"])
        aplicadas, excluida = [], False
        for r in activas:
            if r.cumple(f):
                aplicadas.append(r.nombre)
                if r.excluir:
                    excluida = True
                else:
                    puntaje += r.ajuste
        f["puntaje"] = round(min(1.0, max(0.0, puntaje)), 4)
        f["reglas_aplicadas"] = aplicadas
        f["excluida"] = excluida

    filas.sort(key=lambda f: (f["excluida"], -f["puntaje"], -float(f["final_probability"]), f["client_code"]))
    cupo = cupo_priorizadas(len(filas), ratio, redondeo)
    for i, f in enumerate(filas, start=1):
        f["rank"] = i
        f["priorizada"] = not f["excluida"] and i <= cupo
    return filas
