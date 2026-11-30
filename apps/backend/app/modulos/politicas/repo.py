"""SQL de risk.policy_versions. Solo una versión activa por policy_name (índice único en la BD)."""

from psycopg import Connection
from psycopg.types.json import Jsonb

_COLUMNAS = """pv.policy_version_id, pv.policy_name, pv.version, pv.prioritization_ratio,
               pv.rounding_rule, pv.prediction_horizon_days, pv.target_definition_version,
               pv.rules, pv.is_active, pv.effective_from, pv.created_at, pv.created_by"""


def activa(conn: Connection, policy_name: str, bloquear: bool = False) -> dict | None:
    return conn.execute(
        f"""SELECT {_COLUMNAS} FROM risk.policy_versions pv
            WHERE pv.policy_name = %s AND pv.is_active {"FOR UPDATE" if bloquear else ""}""",
        (policy_name,),
    ).fetchone()


def activa_de_la_misma_politica(conn: Connection, policy_version_id: int) -> dict:
    """La versión activa de la política a la que pertenece policy_version_id (o la más reciente
    si ninguna está activa)."""
    return conn.execute(
        f"""SELECT {_COLUMNAS}
            FROM risk.policy_versions base
            JOIN risk.policy_versions pv ON pv.policy_name = base.policy_name
            WHERE base.policy_version_id = %s
            ORDER BY pv.is_active DESC, pv.version DESC
            LIMIT 1""",
        (policy_version_id,),
    ).fetchone()


def versiones(conn: Connection, policy_name: str) -> list[dict]:
    return conn.execute(
        f"""SELECT {_COLUMNAS}, u.nombre AS creado_por
            FROM risk.policy_versions pv LEFT JOIN usuarios u ON u.id = pv.created_by
            WHERE pv.policy_name = %s ORDER BY pv.version DESC""",
        (policy_name,),
    ).fetchall()


def siguiente_numero(conn: Connection, policy_name: str) -> int:
    return conn.execute(
        "SELECT max(version) + 1 AS v FROM risk.policy_versions WHERE policy_name = %s", (policy_name,)
    ).fetchone()["v"]


def desactivar(conn: Connection, policy_version_id: int) -> None:
    conn.execute(
        "UPDATE risk.policy_versions SET is_active = false WHERE policy_version_id = %s", (policy_version_id,)
    )


def insertar_activa(conn: Connection, base: dict, version: int, ratio, redondeo: str, reglas: list[dict], usuario_id: int) -> dict:
    """Nueva versión activa que hereda horizonte y definición de objetivo de `base`."""
    return conn.execute(
        f"""INSERT INTO risk.policy_versions AS pv
                (policy_name, version, prioritization_ratio, rounding_rule, prediction_horizon_days,
                 target_definition_version, rules, is_active, effective_from, created_by)
            VALUES (%s, %s, %s, %s, %s, %s, %s, true, now(), %s)
            RETURNING {_COLUMNAS}""",
        (
            base["policy_name"],
            version,
            ratio,
            redondeo,
            base["prediction_horizon_days"],
            base["target_definition_version"],
            Jsonb(reglas),
            usuario_id,
        ),
    ).fetchone()
