"""Reglas Lego (Y4): el supervisor arma reglas en el panel y se guardan como versiones."""

from psycopg import Connection

from app.core.errores import NoEncontrado
from app.modulos.auth.schemas import Usuario
from app.modulos.politicas import repo
from app.modulos.politicas.reglas import CAMPOS_NUMERICOS, CAMPOS_TEXTO
from app.modulos.politicas.schemas import NuevaVersionIn

VALORES_CONOCIDOS = {
    "estado_senal": ["normal", "sin_senal", "caida_actividad", "sin_datos"],
    "risk_level": ["low", "medium", "high"],
    "ultima_gestion_resultado": ["contactado", "no_contesta", "acuerdo", "averia_confirmada", "rechaza", "otro"],
    "soporte_estado": ["solicitado", "en_atencion"],
}


def piezas() -> dict:
    return {
        "campos_numericos": sorted(CAMPOS_NUMERICOS),
        "campos_texto": sorted(CAMPOS_TEXTO),
        "operadores": {"texto": ["eq", "ne", "in"], "numericos": ["eq", "ne", "lt", "lte", "gt", "gte"]},
        "valores": VALORES_CONOCIDOS,
    }


def activa(conn: Connection, policy_name: str) -> dict:
    politica = repo.activa(conn, policy_name)
    if politica is None:
        raise NoEncontrado("Política no encontrada")
    return politica


def versiones(conn: Connection, policy_name: str) -> list[dict]:
    return repo.versiones(conn, policy_name)


def nueva_version(conn: Connection, policy_name: str, cambios: NuevaVersionIn, usuario: Usuario) -> dict:
    """Desactiva la versión vigente y guarda una nueva activa: queda historial de quién y cuándo."""
    actual = repo.activa(conn, policy_name, bloquear=True)
    if actual is None:
        raise NoEncontrado("Política no encontrada")
    repo.desactivar(conn, actual["policy_version_id"])
    return repo.insertar_activa(
        conn,
        base=actual,
        version=repo.siguiente_numero(conn, policy_name),
        ratio=cambios.prioritization_ratio or actual["prioritization_ratio"],
        redondeo=cambios.rounding_rule or actual["rounding_rule"],
        reglas=[r.model_dump() for r in cambios.rules],
        usuario_id=usuario.id,
    )
