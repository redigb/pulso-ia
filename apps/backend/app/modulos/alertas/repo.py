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
    ultima_gestion_en, ultima_gestion_resultado, proximo_seguimiento, soporte_estado, zona_id, estado_cartera
"""

# --- corridas del modelo -------------------------------------------------------------

def ultima_corrida(conn: Connection) -> dict | None:
    return conn.execute(
        """SELECT run_id, cutoff_at, policy_version_id FROM risk.model_runs
            WHERE run_type = 'inference' AND run_status = 'success' ORDER BY cutoff_at DESC, run_id DESC LIMIT 1"""
    ).fetchone()


def corrida(conn: Connection, run_id: int) -> dict | None:
    return conn.execute(
        """SELECT run_id, cutoff_at, policy_version_id FROM risk.model_runs
            WHERE run_id = %s AND run_type = 'inference' AND run_status = 'success'""",
        (run_id,),
    ).fetchone()


def cortes(conn: Connection) -> list[dict]:
    """La última corrida exitosa de cada corte, del más reciente al más antiguo."""
    return conn.execute(
        """SELECT DISTINCT ON (r.cutoff_at)
                   r.run_id, r.cutoff_at,
                   ((r.cutoff_at AT TIME ZONE 'America/Lima')::date - 1) AS fecha_corte,
                   (SELECT count(*) FROM risk.predictions p WHERE p.run_id = r.run_id) AS contratos
            FROM risk.model_runs r
            WHERE run_type = 'inference' AND run_status = 'success'
            ORDER BY r.cutoff_at DESC, r.run_id DESC"""
    ).fetchall()


# --- predicción por cuota (Entregable 2, migración 009) --------------------------------

def ultima_corrida_cuotas(conn: Connection, run_id: int | None = None) -> dict | None:
    """La corrida pedida o la más reciente que trae predicciones por cuota."""
    filtro = "AND r.run_id = %(run)s" if run_id is not None else ""
    return conn.execute(
        f"""SELECT r.run_id, r.cutoff_at,
                   ((r.cutoff_at AT TIME ZONE 'America/Lima')::date - 1) AS fecha_corte
            FROM risk.model_runs r
            WHERE r.run_type = 'inference' AND r.run_status = 'success' {filtro}
              AND EXISTS (SELECT 1 FROM risk.installment_predictions ip WHERE ip.run_id = r.run_id)
            ORDER BY r.cutoff_at DESC, r.run_id DESC LIMIT 1""",
        {"run": run_id},
    ).fetchone()


def cuotas_de_corrida(conn: Connection, run_id: int) -> list[dict]:
    """Cuotas con su riesgo, ordenadas por rank. Agrega lo que ya se sabe de cada una:
    el pago registrado (último Excel cargado), si el contrato ya está en mora y la última gestión."""
    return conn.execute(
        """SELECT ip.client_code, c.vehicle_code, ip.installment_number, ip.due_date,
                  ip.probability, ip.risk_level, ip.risk_rank, ip.is_prioritized,
                  ip.feature_contributions,
                  pago.payment_count, pago.completed_date, pago.delay_days,
                  COALESCE(mora.en_mora, false) AS en_mora,
                  ult.creado_en AS ultima_gestion_en, ult.resultado AS ultima_gestion_resultado
           FROM risk.installment_predictions ip
           JOIN risk.contracts c ON c.client_code = ip.client_code
           LEFT JOIN LATERAL (
               SELECT i.payment_count, i.completed_date, i.delay_days
               FROM risk.installments i
               WHERE i.client_code = ip.client_code AND i.installment_number = ip.installment_number
               ORDER BY i.source_cutoff DESC LIMIT 1
           ) pago ON true
           LEFT JOIN LATERAL (
               -- Misma definición del reto: alguna cuota vencida hace 7+ días al corte, sin completar.
               SELECT true AS en_mora
               FROM risk.installments i
               WHERE i.client_code = ip.client_code
                 AND i.completed_date IS NULL
                 AND i.due_date <= i.source_cutoff - 7
                 AND i.source_cutoff = (SELECT max(source_cutoff) FROM risk.installments x
                                        WHERE x.client_code = ip.client_code)
               LIMIT 1
           ) mora ON true
           LEFT JOIN LATERAL (
               SELECT g.creado_en, g.resultado
               FROM cobranza.gestiones g
               WHERE g.client_code = ip.client_code
               ORDER BY g.creado_en DESC, g.id DESC LIMIT 1
           ) ult ON true
           WHERE ip.run_id = %s
           ORDER BY ip.risk_rank NULLS LAST, ip.probability DESC, ip.client_code, ip.installment_number""",
        (run_id,),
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


# --- GPS sin ubicación (indicadores para la ficha) ----------------------------------------

DIAS_GPS_TRAS_CORTE = 7  # aviso del 30/11: la API llega al 8 nov (corte 1 nov + 7)


def fin_gps(conn: Connection, cutoff_at):
    """Límite EXCLUSIVO de las vistas de GPS del panel. En el corte más reciente: el día siguiente
    al último con GPS, sin pasar de corte + 7 días. En cortes históricos (o sin GPS posterior):
    el propio corte. El GPS es contexto para el analista: el puntaje solo usa datos hasta el corte."""
    return conn.execute(
        """SELECT CASE WHEN %(c)s::timestamptz < (SELECT max(cutoff_at) FROM risk.model_runs WHERE run_type = 'inference' AND run_status = 'success')
                        THEN %(c)s::timestamptz
                        ELSE GREATEST(%(c)s::timestamptz,
                               LEAST(%(c)s::timestamptz + make_interval(days => %(n)s),
                                     ((SELECT max(observation_date) FROM risk.gps_daily) + 1)::timestamp
                                       AT TIME ZONE 'America/Lima'))
                   END AS fin""",
        {"c": cutoff_at, "n": DIAS_GPS_TRAS_CORTE},
    ).fetchone()["fin"]


def indicadores_gps(conn: Connection, vehicle_code: str, cutoff_at) -> dict:
    """Resumen de los 28 días antes de `cutoff_at` (usar fin_gps), con los últimos 7 contra los 21 anteriores."""
    return conn.execute(
        """WITH ventana AS (
               SELECT d.*, d.observation_date >= (%(corte)s AT TIME ZONE 'America/Lima')::date - 7 AS ultima_semana
               FROM risk.gps_daily d
               WHERE d.vehicle_code = %(v)s
                 AND d.observation_date >= (%(corte)s AT TIME ZONE 'America/Lima')::date - 28
                 AND d.observation_date <  (%(corte)s AT TIME ZONE 'America/Lima')::date
           ), eventos AS (
               SELECT e.event_type, e.event_subtype
               FROM risk.gps_events e
               WHERE e.vehicle_code = %(v)s
                 AND e.occurred_at >= %(corte)s - interval '28 days' AND e.occurred_at < %(corte)s
           )
           SELECT count(*)                                                     AS dias_con_datos,
                  round(avg(distance_km)::numeric, 1)                          AS km_por_dia,
                  round(avg(distance_km) FILTER (WHERE ultima_semana)::numeric, 1)     AS km_por_dia_ultimos_7,
                  round(avg(distance_km) FILTER (WHERE NOT ultima_semana)::numeric, 1) AS km_por_dia_previos_21,
                  round(avg(driving_minutes)::numeric)                         AS minutos_manejo_por_dia,
                  round(avg(estimated_coverage_ratio)::numeric, 3)             AS cobertura_promedio,
                  count(*) FILTER (WHERE estimated_coverage_ratio < 0.25)      AS dias_casi_sin_senal,
                  (SELECT count(*) FROM eventos WHERE event_subtype ~* 'manipulac|desconectad') AS eventos_manipulacion,
                  (SELECT count(*) FROM eventos WHERE event_type = 'offline_duration')          AS eventos_fuera_de_linea,
                  (SELECT count(*) FROM eventos WHERE event_type = 'overspeed')                 AS eventos_exceso_velocidad
           FROM ventana""",
        {"v": vehicle_code, "corte": cutoff_at},
    ).fetchone()


def serie_gps(conn: Connection, vehicle_code: str, cutoff_at) -> list[dict]:
    """Km y cobertura por día (28 días antes de `cutoff_at`, usar fin_gps), para un gráfico en la ficha."""
    return conn.execute(
        """SELECT observation_date AS fecha, round(distance_km::numeric, 1) AS km,
                  round(estimated_coverage_ratio::numeric, 3) AS cobertura
           FROM risk.gps_daily
           WHERE vehicle_code = %(v)s
             AND observation_date >= (%(corte)s AT TIME ZONE 'America/Lima')::date - 28
             AND observation_date <  (%(corte)s AT TIME ZONE 'America/Lima')::date
           ORDER BY observation_date""",
        {"v": vehicle_code, "corte": cutoff_at},
    ).fetchall()
