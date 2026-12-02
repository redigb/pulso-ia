"""SQL que el adaptador web necesita además de los repos de alertas y gestiones.

Todas las consultas reciben la fecha de corte y nunca leen datos posteriores (sin fuga del futuro).
"""

from datetime import date, datetime

from psycopg import Connection

SEMANAS = 6  # 6 semanas que terminan en el último día con GPS (corte, o hasta corte + 7 días)


def fecha_corte(conn: Connection, cutoff_at: datetime) -> date:
    """Último día con datos: el corte es 00:00 de Lima (exclusivo), así que es el día anterior."""
    return conn.execute(
        "SELECT (%s::timestamptz AT TIME ZONE 'America/Lima')::date - 1 AS fc", (cutoff_at,)
    ).fetchone()["fc"]


def fichas(conn: Connection, codigos: list[str]) -> dict[str, dict]:
    filas = conn.execute(
        """SELECT client_code, vehicle_type, shifts, shift_label, driver_alias,
                  weekly_installment, weekly_km_target
           FROM risk.contracts WHERE client_code = ANY(%s)""",
        (codigos,),
    ).fetchall()
    return {f["client_code"]: f for f in filas}


def actividad_semanal(conn: Connection, vehiculos: list[str], fc: date) -> dict[str, list[dict]]:
    """Por vehículo, 6 semanas (lunes–domingo que terminan en fc, de la más antigua a la más nueva):
    km totales, cobertura promedio (un día sin registro cuenta como 0 % de señal) y eventos de
    batería. Si un día tiene varias versiones de agregación, usa la más nueva."""
    filas = conn.execute(
        """WITH semanas AS (
               SELECT k, %(fc)s::date - 7 * (%(n)s - 1 - k) AS fin FROM generate_series(0, %(n)s - 1) k
           ), dias AS (
               SELECT DISTINCT ON (vehicle_code, observation_date)
                      vehicle_code, observation_date, distance_km, estimated_coverage_ratio, battery_event_count
               FROM risk.gps_daily
               WHERE vehicle_code = ANY(%(v)s)
                 AND observation_date >  %(fc)s::date - 7 * %(n)s
                 AND observation_date <= %(fc)s::date
               ORDER BY vehicle_code, observation_date, aggregation_version DESC
           )
           SELECT v.vehicle_code, s.k, 'S' || to_char(s.fin, 'IW') AS semana,
                  coalesce(sum(d.distance_km), 0)                    AS km,
                  coalesce(sum(d.estimated_coverage_ratio), 0) / 7.0 AS cobertura,
                  coalesce(sum(d.battery_event_count), 0)            AS eventos_bateria
           FROM unnest(%(v)s::text[]) AS v(vehicle_code)
           CROSS JOIN semanas s
           LEFT JOIN dias d ON d.vehicle_code = v.vehicle_code
                           AND d.observation_date BETWEEN s.fin - 6 AND s.fin
           GROUP BY v.vehicle_code, s.k, s.fin
           ORDER BY v.vehicle_code, s.k""",
        {"v": vehiculos, "fc": fc, "n": SEMANAS},
    ).fetchall()
    por_vehiculo: dict[str, list[dict]] = {}
    for f in filas:
        por_vehiculo.setdefault(f["vehicle_code"], []).append(f)
    return por_vehiculo


def dias_de_atraso(conn: Connection, codigos: list[str], fc: date) -> dict[str, int]:
    """Días de la cuota impaga más antigua a la fecha de corte (0 si está al día). Usa la última
    foto de cuotas que no sea posterior al corte."""
    filas = conn.execute(
        """WITH foto AS (
               SELECT client_code, max(source_cutoff) AS sc FROM risk.installments
               WHERE client_code = ANY(%(c)s) AND source_cutoff <= %(fc)s
               GROUP BY client_code
           )
           SELECT i.client_code,
                  coalesce(max(%(fc)s::date - i.due_date) FILTER (
                      WHERE i.due_date <= %(fc)s AND (i.completed_date IS NULL OR i.completed_date > %(fc)s)
                  ), 0) AS dias
           FROM risk.installments i JOIN foto f ON f.client_code = i.client_code AND f.sc = i.source_cutoff
           GROUP BY i.client_code""",
        {"c": codigos, "fc": fc},
    ).fetchall()
    return {f["client_code"]: int(f["dias"]) for f in filas}


def borradores_whatsapp(conn: Connection, prediction_ids: list[int]) -> dict[int, str]:
    """Borrador de la investigación completada más reciente de cada predicción (como la vista)."""
    filas = conn.execute(
        """SELECT DISTINCT ON (prediction_id) prediction_id, whatsapp_draft
           FROM risk.agent_investigations
           WHERE prediction_id = ANY(%s) AND investigation_status = 'completed'
           ORDER BY prediction_id, completed_at DESC, investigation_id DESC""",
        (prediction_ids,),
    ).fetchall()
    return {f["prediction_id"]: f["whatsapp_draft"] for f in filas if f["whatsapp_draft"]}


def acuerdos_vigentes(conn: Connection, codigos: list[str]) -> dict[str, dict]:
    """El acuerdo pendiente más reciente de cada contrato."""
    filas = conn.execute(
        """SELECT DISTINCT ON (client_code) client_code, monto, fecha_compromiso, fecha_seguimiento, detalle
           FROM cobranza.acuerdos
           WHERE client_code = ANY(%s) AND estado = 'pendiente'
           ORDER BY client_code, creado_en DESC, id DESC""",
        (codigos,),
    ).fetchall()
    return {f["client_code"]: f for f in filas}


def soportes_abiertos(conn: Connection, codigos: list[str]) -> dict[str, dict]:
    filas = conn.execute(
        """SELECT DISTINCT ON (client_code) client_code, fault_type, driver_confirmed, descripcion
           FROM cobranza.soportes_tecnicos
           WHERE client_code = ANY(%s) AND estado IN ('solicitado', 'en_atencion')
           ORDER BY client_code, creado_en DESC, id DESC""",
        (codigos,),
    ).fetchall()
    return {f["client_code"]: f for f in filas}


def aprobados_en_corrida(conn: Connection, run_id: int, codigos: list[str]) -> set[str]:
    filas = conn.execute(
        "SELECT DISTINCT client_code FROM cobranza.web_aprobaciones WHERE run_id = %s AND client_code = ANY(%s)",
        (run_id, codigos),
    ).fetchall()
    return {f["client_code"] for f in filas}


def aprobacion_existe(conn: Connection, client_code: str, run_id: int, mensaje_hash: str) -> bool:
    return conn.execute(
        """SELECT 1 FROM cobranza.web_aprobaciones
           WHERE client_code = %s AND run_id = %s AND mensaje_hash = %s""",
        (client_code, run_id, mensaje_hash),
    ).fetchone() is not None


def insertar_aprobacion(
    conn: Connection, client_code: str, run_id: int, prediction_id: int, usuario_id: int,
    gestion_id: int, mensaje_hash: str,
) -> dict:
    return conn.execute(
        """INSERT INTO cobranza.web_aprobaciones
               (client_code, run_id, prediction_id, usuario_id, gestion_id, mensaje_hash)
           VALUES (%s, %s, %s, %s, %s, %s)
           RETURNING id, client_code, run_id, prediction_id, usuario_id, gestion_id, mensaje_hash, creado_en""",
        (client_code, run_id, prediction_id, usuario_id, gestion_id, mensaje_hash),
    ).fetchone()


def detallar_soporte(conn: Connection, soporte_id: int, fault_type: str, driver_confirmed: bool) -> None:
    conn.execute(
        "UPDATE cobranza.soportes_tecnicos SET fault_type = %s, driver_confirmed = %s WHERE id = %s",
        (fault_type, driver_confirmed, soporte_id),
    )
