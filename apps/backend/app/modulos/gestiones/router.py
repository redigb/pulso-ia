from datetime import date

from fastapi import APIRouter, status

from app.core.db import Conn
from app.modulos.auth.deps import UsuarioActual
from app.modulos.gestiones import servicio
from app.modulos.gestiones.schemas import (
    AcuerdoActualizado,
    AcuerdoPatch,
    GestionIn,
    GestionOut,
    Seguimiento,
    SoporteActualizado,
    SoportePatch,
)

router = APIRouter(tags=["gestiones"])


@router.post("/gestiones", response_model=GestionOut, status_code=status.HTTP_201_CREATED)
def registrar_gestion(body: GestionIn, conn: Conn, usuario: UsuarioActual):
    """Registra un contacto. Con resultado 'acuerdo' incluye el acuerdo (Sarai); con
    'averia_confirmada' puede incluir el pedido de soporte técnico (Yhoy)."""
    return servicio.registrar(conn, body, usuario)


@router.patch("/acuerdos/{acuerdo_id}", response_model=AcuerdoActualizado)
def actualizar_acuerdo(acuerdo_id: int, body: AcuerdoPatch, conn: Conn, usuario: UsuarioActual):
    return servicio.actualizar_acuerdo(conn, acuerdo_id, body, usuario)


@router.patch("/soportes/{soporte_id}", response_model=SoporteActualizado)
def actualizar_soporte(soporte_id: int, body: SoportePatch, conn: Conn, usuario: UsuarioActual):
    return servicio.actualizar_soporte(conn, soporte_id, body.estado, usuario)


@router.get("/seguimientos", response_model=list[Seguimiento])
def seguimientos(
    conn: Conn,
    usuario: UsuarioActual,
    desde: date | None = None,
    hasta: date | None = None,
    incluir_vencidos: bool = True,
):
    """Agenda del gestor: acuerdos pendientes por fecha de seguimiento."""
    return servicio.agenda(conn, usuario, desde, hasta, incluir_vencidos)
