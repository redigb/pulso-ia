"""Lo que registra el gestor desde la ficha: contacto, acuerdo (Sarai) y soporte técnico (Yhoy)."""

from datetime import date, timedelta

from psycopg import Connection, errors

from app.core.db import hoy_lima
from app.core.errores import DatosInvalidos, NoEncontrado, Prohibido
from app.modulos.alertas import repo as alertas_repo
from app.modulos.auth.schemas import Usuario
from app.modulos.gestiones import repo
from app.modulos.gestiones.schemas import AcuerdoPatch, GestionIn

DIAS_AGENDA_POR_DEFECTO = 7


def registrar(conn: Connection, g: GestionIn, usuario: Usuario) -> dict:
    """Guarda la gestión y, según el resultado, su acuerdo o su soporte, en una sola transacción."""
    if alertas_repo.contrato(conn, g.client_code) is None:
        raise NoEncontrado("Contrato no encontrado")
    if g.acuerdo:
        _no_en_el_pasado(conn, g.acuerdo.fecha_seguimiento, "La fecha de seguimiento")
        _no_en_el_pasado(conn, g.acuerdo.fecha_compromiso, "La fecha de compromiso")

    try:
        gestion = repo.insertar_gestion(
            conn, g.client_code, g.prediction_id, usuario.id, g.canal, g.resultado, g.comentario
        )
    except errors.ForeignKeyViolation:
        raise DatosInvalidos("La alerta indicada no corresponde a este contrato")

    gestion["acuerdo"] = repo.insertar_acuerdo(conn, gestion["id"], g.client_code, g.acuerdo) if g.acuerdo else None
    gestion["soporte"] = (
        repo.insertar_soporte(conn, gestion["id"], g.client_code, g.soporte.descripcion) if g.soporte else None
    )
    return gestion


def actualizar_acuerdo(conn: Connection, acuerdo_id: int, cambios: AcuerdoPatch, usuario: Usuario) -> dict:
    _verificar_autor(usuario, repo.autor_del_acuerdo(conn, acuerdo_id))
    _no_en_el_pasado(conn, cambios.fecha_seguimiento, "La fecha de seguimiento")
    return repo.actualizar_acuerdo(conn, acuerdo_id, cambios.estado, cambios.fecha_seguimiento, cambios.detalle)


def actualizar_soporte(conn: Connection, soporte_id: int, estado: str, usuario: Usuario) -> dict:
    _verificar_autor(usuario, repo.autor_del_soporte(conn, soporte_id))
    return repo.actualizar_soporte(conn, soporte_id, estado)


def agenda(
    conn: Connection, usuario: Usuario, desde: date | None, hasta: date | None, incluir_vencidos: bool
) -> list[dict]:
    """Seguimientos pendientes; por defecto, de hoy a 7 días. El analista solo ve los suyos."""
    hoy = hoy_lima(conn)
    desde = desde or hoy
    hasta = hasta or desde + timedelta(days=DIAS_AGENDA_POR_DEFECTO)
    if hasta < desde:
        raise DatosInvalidos("'hasta' debe ser posterior a 'desde'")
    solo_suyos = usuario.id if usuario.rol == "analista" else None
    return repo.seguimientos_pendientes(conn, hoy, desde, hasta, incluir_vencidos, solo_suyos)


# --- reglas --------------------------------------------------------------------------

def _no_en_el_pasado(conn: Connection, fecha: date | None, que: str) -> None:
    if fecha is not None and fecha < hoy_lima(conn):
        raise DatosInvalidos(f"{que} no puede estar en el pasado")


def _verificar_autor(usuario: Usuario, autor_id: int | None) -> None:
    """El analista solo edita lo que nace de sus gestiones; supervisor y admin, todo."""
    if autor_id is None:
        raise NoEncontrado("No encontrado")
    if usuario.rol == "analista" and autor_id != usuario.id:
        raise Prohibido("Solo puedes editar tus propias gestiones")
