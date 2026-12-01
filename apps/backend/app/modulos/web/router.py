"""Rutas del panel web: ContractAlert[] en camelCase y las acciones de la ficha.
Todas requieren JWT (Authorization: Bearer)."""

from fastapi import APIRouter, Path, status

from app.core.db import Conn
from app.modulos.auth.deps import UsuarioActual
from app.modulos.web import servicio
from app.modulos.web.schemas import AcuerdoWebIn, AprobacionOut, AprobarIn, ContractAlert, SoporteWebIn

router = APIRouter(prefix="/web", tags=["web (panel)"])

CodigoCliente = Path(pattern=r"^[Cc][Ll][Ii][0-9]{5}$")


@router.get("/contract-alerts", response_model=list[ContractAlert], response_model_exclude_none=True)
def contract_alerts(conn: Conn, _: UsuarioActual, run_id: int | None = None):
    """Toda la corrida (la vigente si no se indica `run_id`) con la forma exacta de ContractAlert
    de apps/web/data/mockContracts.ts, en el orden de la lista priorizada."""
    return servicio.listar(conn, run_id)


@router.get("/contract-alerts/{client_code}", response_model=ContractAlert, response_model_exclude_none=True)
def contract_alert(conn: Conn, _: UsuarioActual, client_code: str = CodigoCliente, run_id: int | None = None):
    return servicio.uno(conn, client_code, run_id)


@router.post(
    "/contract-alerts/{client_code}/aprobar",
    response_model=AprobacionOut,
    response_model_exclude_none=True,
    status_code=status.HTTP_201_CREATED,
)
def aprobar(body: AprobarIn, conn: Conn, usuario: UsuarioActual, client_code: str = CodigoCliente):
    """Firma humana del mensaje: registra al analista, la corrida y el SHA-256 del texto exacto
    en cobranza.web_aprobaciones (solo inserción) y una gestión por WhatsApp. 409 si ese mismo
    texto ya se aprobó para el contrato en la corrida."""
    return servicio.aprobar(conn, client_code, body, usuario)


@router.post(
    "/contract-alerts/{client_code}/acuerdo",
    response_model=ContractAlert,
    response_model_exclude_none=True,
    status_code=status.HTTP_201_CREATED,
)
def acuerdo(body: AcuerdoWebIn, conn: Conn, usuario: UsuarioActual, client_code: str = CodigoCliente):
    """Registra el acuerdo del panel (gestión con resultado 'acuerdo') y devuelve el contrato actualizado."""
    return servicio.registrar_acuerdo(conn, client_code, body, usuario)


@router.post(
    "/contract-alerts/{client_code}/soporte-tecnico",
    response_model=ContractAlert,
    response_model_exclude_none=True,
    status_code=status.HTTP_201_CREATED,
)
def soporte_tecnico(body: SoporteWebIn, conn: Conn, usuario: UsuarioActual, client_code: str = CodigoCliente):
    """Deriva a soporte técnico (gestión 'averia_confirmada'); exige driverConfirmed = true."""
    return servicio.registrar_soporte(conn, client_code, body, usuario)
