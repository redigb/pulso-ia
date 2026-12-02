"""Adaptador del panel web: arma ContractAlert[] (apps/web/data/mockContracts.ts) a partir de la
lista priorizada (alertas), el GPS diario, las cuotas y lo que registró el gestor (gestiones).

No recalcula el riesgo: el panel lo hace en vivo con sus reglas (apps/web/lib/risk.ts) a partir de
basePaymentScore, mobilityDropScore, daysPastDue, batteryAlert y weeklyActivityHistory.
"""

import hashlib

from psycopg import Connection

from app.core.errores import Conflicto, DatosInvalidos, NoEncontrado
from app.modulos.alertas import servicio as alertas
from app.modulos.auth.schemas import Usuario
from app.modulos.gestiones import servicio as gestiones
from app.modulos.gestiones.schemas import AcuerdoIn, GestionIn, SoporteIn
from app.modulos.web import repo
from app.modulos.web.schemas import (
    FALLA_A_PANEL,
    PANEL_A_FALLA,
    VEHICULO_A_PANEL,
    AcuerdoWebIn,
    AprobarIn,
    SoporteWebIn,
)

# Valores para contratos que aún no tienen ficha operativa (columnas de la migración 008 en NULL),
# p. ej. los cargados desde el Excel del reto. El panel exige un valor en cada campo.
SIN_DATO = "Sin dato"
ACCION_POR_DEFECTO = "Revisar el caso y decidir la gestión."


# --- lectura -----------------------------------------------------------------------------

def listar(conn: Connection, run_id: int | None) -> list[dict]:
    """Toda la corrida (vigente si no se indica), en el orden de la lista priorizada."""
    p = alertas.priorizar(conn, run_id)
    return _armar(conn, p.corrida, p.filas)


def uno(conn: Connection, client_code: str, run_id: int | None) -> dict:
    p = alertas.priorizar(conn, run_id)
    return _armar(conn, p.corrida, [_fila_de(p, client_code)])[0]


def _fila_de(p: alertas.Priorizacion, client_code: str) -> dict:
    fila = next((f for f in p.filas if f["client_code"] == client_code.upper()), None)
    if fila is None:
        raise NoEncontrado("El contrato no está en esta corrida")
    return fila


def _armar(conn: Connection, corrida: dict, filas: list[dict]) -> list[dict]:
    if not filas:
        return []
    fc = repo.fecha_corte(conn, corrida["cutoff_at"])
    codigos = [f["client_code"] for f in filas]
    fichas = repo.fichas(conn, codigos)
    # Semanas de GPS hasta el último día descargado (8 nov con el token nuevo); el resto usa el corte.
    fin_gps = alertas.repo.fin_gps(conn, corrida["cutoff_at"])
    fc_gps = max(fc, repo.fecha_corte(conn, fin_gps))
    semanas = repo.actividad_semanal(conn, [f["vehicle_code"] for f in filas], fc_gps)
    atrasos = repo.dias_de_atraso(conn, codigos, fc)
    borradores = repo.borradores_whatsapp(conn, [f["prediction_id"] for f in filas])
    acuerdos = repo.acuerdos_vigentes(conn, codigos)
    soportes = repo.soportes_abiertos(conn, codigos)
    aprobados = repo.aprobados_en_corrida(conn, corrida["run_id"], codigos)

    salida = []
    for f in filas:
        code = f["client_code"]
        ficha = fichas.get(code, {})
        historial = _historial(semanas.get(f["vehicle_code"], []), ficha.get("weekly_km_target"))
        acuerdo, soporte = acuerdos.get(code), soportes.get(code)
        reco = f["recomendacion_agente"] or {}
        salida.append({
            "contract_id": code,
            "unit_id": f["vehicle_code"],
            "vehicle_type": VEHICULO_A_PANEL.get(ficha.get("vehicle_type"), "Auto"),
            "shifts": ficha.get("shifts") or 1,
            "shift_label": ficha.get("shift_label") or SIN_DATO,
            "driver_alias": ficha.get("driver_alias") or f"Contrato {code}",
            "weekly_installment": float(ficha.get("weekly_installment") or 0),
            "days_past_due": atrasos.get(code, 0),
            "base_payment_score": _prob(f["financial_probability"], f["final_probability"]),
            "mobility_drop_score": _prob(f["mobility_probability"], 0.0),
            "battery_alert": bool(historial) and semanas[f["vehicle_code"]][-1]["eventos_bateria"] > 0,
            "weekly_activity_history": historial,
            "agent_reason": f["explicacion_agente"] or _motivo_del_modelo(f["feature_contributions"]),
            "agent_evidence_tags": _evidencias(reco, f),
            "agent_suggested_action": reco.get("accion") or ACCION_POR_DEFECTO,
            "whatsapp_draft": borradores.get(f["prediction_id"], ""),
            "workflow_status": _estado(code, acuerdo, soporte, aprobados),
            "agreement": _acuerdo(acuerdo),
            "tech_support": _soporte(soporte),
            "model": {
                "probability": _prob(f["final_probability"], 0.0),
                "score": _prob(f["puntaje"], 0.0),
                "rank": f["rank"],
                "prioritized": f["priorizada"],
                "excluded": f["excluida"],
                "rules_applied": f["reglas_aplicadas"],
                "risk_level": f["risk_level"],
                "portfolio_status": f.get("estado_cartera"),
                "signal_state": f["estado_senal"],
                "gps_coverage_7d": _opt(f["gps_coverage_7d"]),
                "distance_ratio_7d_28d": _opt(f["distance_ratio_7d_28d"]),
            },
        })
    return salida


def _opt(valor) -> float | None:
    return None if valor is None else round(float(valor), 4)


def _prob(valor, respaldo) -> float:
    v = valor if valor is not None else respaldo
    return round(min(1.0, max(0.0, float(v))), 4)


def _historial(semanas: list[dict], meta: int | None) -> list[dict]:
    """6 semanas; sin meta en la ficha, la meta es el promedio de km de las semanas con datos."""
    if meta is None:
        con_km = [float(s["km"]) for s in semanas if s["km"]]
        meta = round(sum(con_km) / len(con_km)) if con_km else 0
    return [
        {"week": s["semana"], "km": round(float(s["km"])), "meta": int(meta),
         "gps_pct": min(100, round(float(s["cobertura"]) * 100))}
        for s in semanas
    ]


def _legible(variable: str) -> str:
    """'demora_en_empezar_a_pagar' → 'demora en empezar a pagar'; 'sin_dato:x' → 'sin dato de x'."""
    if variable.startswith("sin_dato:"):
        return "sin dato de " + _legible(variable.split(":", 1)[1])
    return variable.replace("_", " ").strip()


def _suben(contribuciones: dict, n: int = 3) -> list[tuple[str, float]]:
    """Las variables que MÁS SUBEN el riesgo (aporte positivo), de mayor a menor."""
    pos = [(k, float(v)) for k, v in contribuciones.items() if float(v) > 0]
    return sorted(pos, key=lambda kv: -kv[1])[:n]


def _motivo_del_modelo(contribuciones: dict) -> str:
    """Sin explicación del agente: el motivo del modelo en palabras (lo que más sube el riesgo)."""
    top = [_legible(k) for k, _ in _suben(contribuciones)]
    if not top:
        return "El modelo no encontró señales que suban el riesgo en este corte."
    lista = top[0] if len(top) == 1 else ", ".join(top[:-1]) + " y " + top[-1]
    return f"Lo que más sube el riesgo según el modelo: {lista}."


def _evidencias(reco: dict, f: dict) -> list[str]:
    evidencias = reco.get("evidencias")
    if isinstance(evidencias, list) and evidencias:
        return [str(e) for e in evidencias]
    tags = [_legible(k).capitalize() for k, _ in _suben(f["feature_contributions"])]
    if f.get("estado_cartera") == "en_mora":
        tags.append("Ya en mora: en gestión")
    if f["gps_coverage_7d"] is not None:
        tags.append(f"GPS {round(float(f['gps_coverage_7d']) * 100)}% cobertura")
    if f["estado_senal"] == "sin_senal":
        tags.append("Sin señal ≠ inactividad")
    return tags


def _estado(code: str, acuerdo: dict | None, soporte: dict | None, aprobados: set[str]) -> str:
    """Lo más avanzado gana: soporte abierto > acuerdo vigente > mensaje firmado > pendiente."""
    if soporte:
        return "SOPORTE_TECNICO"
    if acuerdo:
        return "ACUERDO"
    if code in aprobados:
        return "MENSAJE_APROBADO"
    return "PENDIENTE"


def _acuerdo(a: dict | None) -> dict | None:
    if a is None:
        return None
    return {
        "amount": float(a["monto"] or 0),
        "promise_date": (a["fecha_compromiso"] or a["fecha_seguimiento"]).isoformat(),
        "follow_up_date": a["fecha_seguimiento"].isoformat(),
        "note": a["detalle"] or "",
    }


def _soporte(s: dict | None) -> dict | None:
    if s is None:
        return None
    return {
        "fault_type": FALLA_A_PANEL.get(s["fault_type"], "Otro"),
        "driver_confirmed": bool(s["driver_confirmed"]),
        "note": s["descripcion"],
    }


# --- escritura -----------------------------------------------------------------------------

def hash_mensaje(mensaje: str) -> str:
    return hashlib.sha256(mensaje.encode("utf-8")).hexdigest()


def aprobar(conn: Connection, client_code: str, body: AprobarIn, usuario: Usuario) -> dict:
    """Firma humana: guarda quién aprobó qué texto (su SHA-256) para qué corrida, y lo deja en el
    historial de gestiones. Sin esta fila, ningún mensaje del agente se envía."""
    p = alertas.priorizar(conn, body.run_id)
    fila = _fila_de(p, client_code)
    mensaje = body.mensaje.strip()
    if not mensaje:
        raise DatosInvalidos("El mensaje aprobado no puede estar vacío")
    h = hash_mensaje(mensaje)
    run_id = p.corrida["run_id"]
    if repo.aprobacion_existe(conn, fila["client_code"], run_id, h):
        raise Conflicto("Este mensaje ya fue aprobado para este contrato en esta corrida")

    gestion = gestiones.registrar(conn, GestionIn(
        client_code=fila["client_code"], prediction_id=fila["prediction_id"], canal="whatsapp",
        resultado="otro", comentario=f"Mensaje preventivo aprobado por el analista (sha256 {h[:12]}…)",
    ), usuario)
    aprobacion = repo.insertar_aprobacion(
        conn, fila["client_code"], run_id, fila["prediction_id"], usuario.id, gestion["id"], h
    )
    return {**aprobacion, "contract": _armar(conn, p.corrida, [fila])[0]}


def registrar_acuerdo(conn: Connection, client_code: str, body: AcuerdoWebIn, usuario: Usuario) -> dict:
    """El formulario de acuerdo del panel, con las mismas reglas que POST /gestiones."""
    p = alertas.priorizar(conn, body.run_id)
    fila = _fila_de(p, client_code)
    nota = body.note.strip() or None
    gestiones.registrar(conn, GestionIn(
        client_code=fila["client_code"], prediction_id=fila["prediction_id"], canal=body.canal,
        resultado="acuerdo", comentario=nota,
        acuerdo=AcuerdoIn(tipo=body.tipo, monto=body.amount, fecha_compromiso=body.promise_date,
                          fecha_seguimiento=body.follow_up_date, detalle=nota),
    ), usuario)
    return _armar(conn, p.corrida, [fila])[0]


def registrar_soporte(conn: Connection, client_code: str, body: SoporteWebIn, usuario: Usuario) -> dict:
    """Derivación técnica. Igual que POST /gestiones: solo si el conductor confirma la avería."""
    if not body.driver_confirmed:
        raise DatosInvalidos("El soporte técnico solo se registra si el conductor confirma la avería")
    p = alertas.priorizar(conn, body.run_id)
    fila = _fila_de(p, client_code)
    nota = body.note.strip()
    descripcion = nota if len(nota) >= 3 else f"Falla: {body.fault_type}"
    gestion = gestiones.registrar(conn, GestionIn(
        client_code=fila["client_code"], prediction_id=fila["prediction_id"], canal=body.canal,
        resultado="averia_confirmada", comentario=nota or None, soporte=SoporteIn(descripcion=descripcion),
    ), usuario)
    repo.detallar_soporte(conn, gestion["soporte"]["id"], PANEL_A_FALLA[body.fault_type], body.driver_confirmed)
    return _armar(conn, p.corrida, [fila])[0]
