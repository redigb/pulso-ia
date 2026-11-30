"""SQL de lectura sobre lo que escribe el modelo (risk.*) y la vista cobranza.alertas."""

from psycopg import Connection

_COLUMNAS_ALERTA = """
    prediction_id, run_id, cutoff_at,
    ((cutoff_at AT TIME ZONE 'America/Lima')::date - 1) AS fecha_corte,
    client_code, vehicle_code,
    final_probability, financial_probability, mobility_probability,
    risk_level, risk_rank, evidence_quality, feature_contributions,
    gps_coverage_7d, distance_ratio_7d_28d, estado_senal,
    explicacion_agente, recomendacion_agente, incertidumbre_agente,
    ultima_gestion_en, ultima_gestion_resultado, proximo_seguimiento, soporte_estado
"""

_CORRIDA_OK = "run_type = 'inference' AND run_status = 'success'"


# --- corridas del modelo -------------------------------------------------------------

def ultima_corrida(conn: Connection) -> dict | None:
    return conn.execute(
        f"""SELECT run_id, cutoff_at, policy_version_id FROM risk.model_runs
            WHERE {_CORRIDA_OK} ORDER BY cutoff_at DESC, run_id DESC LIMIT 1"""
    ).fetchone()


def corrida(conn: Connection, run_id: int) -> dict | None:
    return conn.execute(
        f"""SELECT run_id, cutoff_at, policy_version_id FROM risk.model_runs
            WHERE run_id = %s AND {_CORRIDA_OK}""",
        (run_id,),
    ).fetchone()


def cortes(conn: Connection) -> list[dict]:
    """La última corrida exitosa de cada corte, del más reciente al más antiguo."""
    return conn.execute(
        f"""SELECT DISTINCT ON (r.cutoff_at)
                   r.run_id, r.cutoff_at,
                   ((r.cutoff_at AT TIME ZONE 'America/Lima')::date - 1) AS fecha_corte,
                   (SELECT count(*) FROM risk.predictions p WHERE p.run_id = r.run_id) AS contratos
            FROM risk.model_runs r
            WHERE {_CORRIDA_OK}
            ORDER BY r.cutoff_at DESC, r.run_id DESC"""
    ).fetchall()


# --- alertas -------------------------------------------------------------------------

def alertas_de_corrida(conn: Connection, run_id: int) -> list[dict]:
    return conn.execute(
        f"SELECT {_COLUMNAS_ALERTA} FROM cobranza.alertas WHERE run_id = %s", (run_id,)
    ).fetchall()


def historial_de_contrato(conn: Connection, client_code: str, cortes_max: int = 8) -> list[dict]:
    return conn.execute(
        f"""SELECT DISTINCT ON (cutoff_at) {_COLUMNAS_ALERTA}
            FROM cobranza.alertas WHERE client_code = %s AND run_status = 'success'
            ORDER BY cutoff_at DESC, run_id DESC LIMIT %s""",
        (client_code, cortes_max),
    ).fetchall()


# --- contrato ------------------------------------------------------------------------

def contrato(conn: Connection, client_code: str) -> dict | None:
    return conn.execute(
        "SELECT client_code, vehicle_code FROM risk.contracts WHERE client_code = %s", (client_code,)
    ).fetchone()


def cuotas_recientes(conn: Connection, client_code: str, limite: int = 12) -> list[dict]:
    """Cuotas del último corte de datos disponible, de la más nueva a la más antigua."""
    return conn.execute(
        """SELECT installment_number, due_date, payment_count, first_payment_date, completed_date,
                  delay_days, payment_comment, source_cutoff
           FROM risk.installments
           WHERE client_code = %(c)s
             AND source_cutoff = (SELECT max(source_cutoff) FROM risk.installments WHERE client_code = %(c)s)
           ORDER BY installment_number DESC LIMIT %(lim)s""",
        {"c": client_code, "lim": limite},
    ).fetchall()
