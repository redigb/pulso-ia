"""Cifras agregadas para la landing pública. Reusa la priorización del panel (mismas reglas
activas) y devuelve solo conteos: nada que identifique a un cliente, vehículo o ubicación."""

import time
from collections import Counter
from datetime import timedelta
from zoneinfo import ZoneInfo

from psycopg import Connection

from app.modulos.alertas import repo, servicio

_LIMA = ZoneInfo("America/Lima")
TTL_SEGUNDOS = 300  # la corrida cambia una vez por semana; no recalcular por cada visita

_cache: dict = {"hasta": 0.0, "valor": None}


def _calcular(conn: Connection) -> dict:
    p = servicio.priorizar(conn)
    niveles = Counter(f["risk_level"] for f in p.filas if f["risk_level"])
    senal = Counter(f["estado_senal"] for f in p.filas)
    cutoff_at = p.corrida["cutoff_at"]
    return {
        "cutoff_at": cutoff_at,
        "fecha_corte": cutoff_at.astimezone(_LIMA).date() - timedelta(days=1),
        "semanas_analizadas": len(repo.cortes(conn)),
        "contratos": len(p.filas),
        "priorizadas": sum(f["priorizada"] for f in p.filas),
        "ratio_priorizacion": float(p.politica["prioritization_ratio"]),
        "niveles": dict(niveles),
        "senal": dict(senal),
        "zonas_monitoreadas": len(p.zonas_visibles),
    }


def resumen(conn: Connection) -> dict:
    ahora = time.monotonic()
    if _cache["valor"] is None or ahora >= _cache["hasta"]:
        _cache["valor"] = _calcular(conn)
        _cache["hasta"] = ahora + TTL_SEGUNDOS
    return _cache["valor"]


def limpiar_cache() -> None:
    _cache.update(hasta=0.0, valor=None)
