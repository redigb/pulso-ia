"""Arma la evidencia de UN contrato que se le pasa al LLM: solo cifras que el modelo ya calculó,
sin nada que identifique al cliente (ver privacidad.py). Es lo mismo que el analista ve en la
ficha; el panel muestra este mismo dict en «Qué datos se enviaron»."""

from psycopg import Connection

from app.core.errores import NoEncontrado
from app.modulos.alertas import servicio as alertas_servicio
from app.modulos.asistente.privacidad import tachar_todo

NIVEL = {"high": "alto", "medium": "medio", "low": "bajo"}
SENAL = {
    "normal": "señal GPS normal",
    "sin_senal": "sin señal GPS (puede ser falla del equipo, no abandono)",
    "caida_actividad": "caída real de actividad del vehículo",
    "sin_datos": "sin datos GPS",
}


def _pct(x) -> float | None:
    return None if x is None else round(float(x) * 100, 1)


def _estado_cuota(c: dict) -> str:
    if c["payment_count"] is None:
        return "sin dato"
    if c["completed_date"] is not None:
        d = c["delay_days"] or 0
        return f"pagada con {d} días de atraso" if d > 0 else "pagada a tiempo o antes"
    return "pago parcial, sin completar" if c["payment_count"] > 0 else "sin pago"


def _cuotas_por_vencer(conn: Connection, client_code: str, corte) -> list[dict]:
    """Entregable 2 para este contrato: días hasta el vencimiento (no la fecha) y probabilidad."""
    filas = conn.execute(
        """SELECT ip.installment_number, ip.due_date - (%(corte)s AT TIME ZONE 'America/Lima')::date AS dias,
                  ip.probability, ip.is_prioritized
           FROM risk.installment_predictions ip
           WHERE ip.client_code = %(c)s
             AND ip.run_id = (SELECT max(run_id) FROM risk.installment_predictions)
           ORDER BY ip.due_date""",
        {"c": client_code, "corte": corte},
    ).fetchall()
    return [
        {
            "cuota_n": f["installment_number"],
            "vence_en_dias_desde_el_corte": f["dias"],
            "probabilidad_atraso_7_dias_pct": _pct(f["probability"]),
            "en_top_20_de_cuotas": f["is_prioritized"],
        }
        for f in filas
    ]


def armar(conn: Connection, client_code: str) -> dict:
    ficha = alertas_servicio.ficha(conn, client_code, None)
    alerta = ficha["alerta"]
    if alerta is None:
        raise NoEncontrado("Este contrato no está en la corrida vigente")
    corte = ficha["corrida"]["cutoff_at"]
    gps = ficha["gps"] or {}

    contexto = {
        "fecha_de_corte": str(alerta["fecha_corte"]),
        "definicion_de_atraso": "pagar con 7 o más días de atraso o quedar impaga",
        "riesgo_contrato": {
            "probabilidad_pct": _pct(alerta["final_probability"]),
            "nivel": NIVEL.get(alerta["risk_level"], alerta["risk_level"]),
            "puesto_en_la_lista": alerta["rank"],
            "total_contratos": ficha["corrida"]["total"],
            "priorizado_esta_semana": alerta["priorizada"],
            "excluido_por_regla": alerta["excluida"],
            "reglas_del_panel_aplicadas": alerta["reglas_aplicadas"],
            "estado_cartera": alerta.get("estado_cartera"),
        },
        # Aporte de cada variable al riesgo (+ sube, − baja), en log-odds frente al promedio.
        "variables_que_mas_pesan": alerta["feature_contributions"] or {},
        "ultimas_cuotas": [
            {"cuota_n": c["installment_number"], "estado": _estado_cuota(c)}
            for c in ficha["cuotas"]
            if c["due_date"] < alerta["fecha_corte"]  # solo las ya vencidas al corte
        ][:8],
        "cuotas_por_vencer": _cuotas_por_vencer(conn, alerta["client_code"], corte),
        "gps_28_dias_antes_del_corte": {
            "estado_senal": SENAL.get(alerta["estado_senal"], alerta["estado_senal"]),
            "dias_con_datos": gps.get("dias_con_datos"),
            "km_por_dia_ultimos_7": gps.get("km_por_dia_ultimos_7"),
            "km_por_dia_previos_21": gps.get("km_por_dia_previos_21"),
            "cobertura_senal_pct": _pct(gps.get("cobertura_promedio")),
            "dias_casi_sin_senal": gps.get("dias_casi_sin_senal"),
            "nota": "El GPS es contexto para el analista; no entra al puntaje del modelo.",
        },
    }
    # Defensa extra: ningún texto (p. ej. el nombre de una regla) puede llevar un identificador.
    return tachar_todo(_a_json(contexto))


def _a_json(v):
    """Decimals y fechas → tipos JSON simples."""
    from datetime import date, datetime
    from decimal import Decimal

    if isinstance(v, dict):
        return {k: _a_json(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_a_json(x) for x in v]
    if isinstance(v, Decimal):
        return float(v)
    if isinstance(v, (date, datetime)):
        return v.isoformat()
    return v

