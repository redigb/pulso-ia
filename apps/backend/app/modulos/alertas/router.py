from fastapi import APIRouter, Query

from app.core.db import Conn
from app.modulos.alertas import servicio
from app.modulos.alertas.schemas import (
    Corrida,
    Corte,
    EstadoSenal,
    Ficha,
    ListaAlertas,
    MapaZonas,
    Simulacion,
    SimulacionIn,
)
from app.modulos.auth.deps import UsuarioActual

router = APIRouter(tags=["alertas"])


@router.get("/cortes", response_model=list[Corte])
def cortes(conn: Conn, _: UsuarioActual):
    """Semanas disponibles: la última corrida exitosa de cada corte."""
    return servicio.cortes(conn)


@router.get("/corridas/vigente", response_model=Corrida)
def corrida_vigente(conn: Conn, _: UsuarioActual):
    return servicio.corrida_vigente(conn)


@router.get("/alertas", response_model=ListaAlertas)
def listar_alertas(
    conn: Conn,
    _: UsuarioActual,
    run_id: int | None = None,
    solo_priorizadas: bool = True,
    estado_senal: EstadoSenal | None = None,
    buscar: str | None = Query(None, max_length=20, description="Código de cliente o placa"),
    limite: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    zona_id: str | None = Query(None, pattern=r"^-?[0-9]+_-?[0-9]+$", description="Al tocar una zona del mapa"),
):
    """Lista semanal priorizada (Renzo) con el indicador de señal (Leo), ordenada por el rank
    que resulta de aplicar las reglas Lego activas (Y4) al riesgo del modelo (L4)."""
    return servicio.listar(conn, run_id, solo_priorizadas, estado_senal, buscar, limite, offset, zona_id)


@router.get("/alertas/zonas", response_model=MapaZonas)
def mapa_zonas(conn: Conn, _: UsuarioActual, run_id: int | None = None):
    """Mapa por zonas (~11 km): un círculo por zona con contratos y alertas priorizadas.
    Zonas con menos de 5 contratos se agrupan en 'otras_zonas'. Nunca hay posiciones reales."""
    return servicio.mapa(conn, run_id)


@router.post("/alertas/simular", response_model=Simulacion)
def simular(body: SimulacionIn, conn: Conn, _: UsuarioActual):
    """Vista previa de unas reglas sin guardarlas."""
    return servicio.simular(conn, body.run_id, body.rules, body.prioritization_ratio)


@router.get("/contratos/{client_code}", response_model=Ficha)
def ficha(client_code: str, conn: Conn, _: UsuarioActual, run_id: int | None = None):
    """Ficha por contrato: alerta, motivo, explicación, historial, cuotas y gestiones
    (acuerdos de Sarai, soporte técnico de Yhoy)."""
    return servicio.ficha(conn, client_code, run_id)
