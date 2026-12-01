"""Rutas SIN autenticación para la landing. Solo agregados; ver servicio.py."""

from fastapi import APIRouter, Response

from app.core.db import Conn
from app.modulos.publico import servicio
from app.modulos.publico.schemas import ResumenPublico

router = APIRouter(prefix="/publico", tags=["publico (landing)"])


@router.get("/resumen", response_model=ResumenPublico)
def resumen(conn: Conn, response: Response):
    """Cifras de la corrida vigente para la landing: contratos monitoreados, priorizados,
    niveles de riesgo y estado de señal. Sin datos de clientes. Cacheado 5 minutos."""
    response.headers["Cache-Control"] = f"public, max-age={servicio.TTL_SEGUNDOS}"
    return servicio.resumen(conn)
