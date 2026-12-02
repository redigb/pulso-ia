"""Adaptador del panel web (/web/contract-alerts) contra una BD con migraciones + seeds de demo.

Verifica que la respuesta cumple campo por campo el tipo ContractAlert de
apps/web/data/mockContracts.ts y que la firma del analista queda en cobranza.web_aprobaciones
(solo inserción). Datos 100 % sintéticos (seed 003_demo_web.sql).
"""
import datetime as dt
import hashlib
import sys

import psycopg

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.security import hash_password
from app.main import app

ok = 0


def check(cond, msg, extra=None):
    global ok
    if not cond:
        print("FALLA:", msg, extra if extra is not None else "")
        sys.exit(1)
    ok += 1
    print("ok  ", msg)


# --- el contrato del panel (apps/web/data/mockContracts.ts) ---------------------------------
REQUERIDOS = {
    "contractId": str, "unitId": str, "vehicleType": str, "shifts": int, "shiftLabel": str,
    "driverAlias": str, "weeklyInstallment": (int, float), "daysPastDue": int,
    "basePaymentScore": (int, float), "mobilityDropScore": (int, float), "batteryAlert": bool,
    "weeklyActivityHistory": list, "agentReason": str, "agentEvidenceTags": list,
    "agentSuggestedAction": str, "whatsappDraft": str, "workflowStatus": str,
}
OPCIONALES = {"agreement": dict, "techSupport": dict, "model": dict}
SEMANA = {"week": str, "km": int, "meta": int, "gpsPct": int}
ACUERDO = {"amount": (int, float), "promiseDate": str, "followUpDate": str, "note": str}
SOPORTE = {"faultType": str, "driverConfirmed": bool, "note": str}
VEHICULOS = {"Auto", "Moto", "Moto Eléctrica"}
ESTADOS = {"PENDIENTE", "MENSAJE_APROBADO", "ACUERDO", "SOPORTE_TECNICO"}
FALLAS = {"Batería", "GPS desconectado", "Motor o mecánica", "Llantas o frenos", "Otro"}
SEMANAS_MOCK = ["S43", "S44", "S45", "S46", "S47", "S48"]


def _tipos(obj: dict, esquema: dict) -> bool:
    return all(isinstance(obj[k], t) and not (t is int and isinstance(obj[k], bool)) for k, t in esquema.items())


def cumple_contract_alert(c: dict) -> str | None:
    """None si `c` es un ContractAlert válido; si no, el motivo."""
    claves = set(c)
    if not set(REQUERIDOS) <= claves:
        return f"faltan {set(REQUERIDOS) - claves}"
    if claves - set(REQUERIDOS) - set(OPCIONALES):
        return f"sobran {claves - set(REQUERIDOS) - set(OPCIONALES)}"
    if not _tipos(c, REQUERIDOS):
        return "tipo incorrecto en un campo requerido"
    if c["vehicleType"] not in VEHICULOS or c["shifts"] not in (1, 2) or c["workflowStatus"] not in ESTADOS:
        return "valor fuera del enum"
    if not (0 <= c["basePaymentScore"] <= 1 and 0 <= c["mobilityDropScore"] <= 1 and c["daysPastDue"] >= 0):
        return "puntaje o atraso fuera de rango"
    if not all(isinstance(t, str) for t in c["agentEvidenceTags"]):
        return "agentEvidenceTags no es string[]"
    h = c["weeklyActivityHistory"]
    if len(h) != 6 or any(set(s) != set(SEMANA) or not _tipos(s, SEMANA) or not 0 <= s["gpsPct"] <= 100 for s in h):
        return "weeklyActivityHistory inválido"
    if "agreement" in c and (set(c["agreement"]) != set(ACUERDO) or not _tipos(c["agreement"], ACUERDO)):
        return "agreement inválido"
    if "techSupport" in c and (set(c["techSupport"]) != set(SOPORTE) or not _tipos(c["techSupport"], SOPORTE)
                               or c["techSupport"]["faultType"] not in FALLAS):
        return "techSupport inválido"
    return None


MODELO = {"probability": (int, float), "score": (int, float), "rank": int, "prioritized": bool,
          "excluded": bool, "rulesApplied": list, "signalState": str}


def sin_modelo(c: dict) -> dict:
    """El contrato sin el bloque `model` (lo calcula el servidor; el mock no lo trae)."""
    return {k: v for k, v in c.items() if k != "model"}


def modelo_valido(c: dict) -> bool:
    m = c.get("model")
    return (isinstance(m, dict) and set(MODELO) <= set(m) and _tipos(m, MODELO)
            and 0 <= m["probability"] <= 1 and 0 <= m["score"] <= 1 and m["rank"] >= 1)


# ML-0241 del mock (con los códigos que exige el esquema).
ESPERADO_0241 = {
    "contractId": "CLI00241",
    "unitId": "SIMVEH0104",
    "vehicleType": "Auto",
    "shifts": 2,
    "shiftLabel": "Día y noche",
    "driverAlias": "Conductor A-17",
    "weeklyInstallment": 420.0,
    "daysPastDue": 0,
    "basePaymentScore": 0.71,
    "mobilityDropScore": 0.82,
    "batteryAlert": False,
    "weeklyActivityHistory": [
        {"week": w, "km": km, "meta": 1400, "gpsPct": g}
        for w, km, g in zip(SEMANAS_MOCK, [1460, 1420, 1480, 1440, 1010, 760], [97, 96, 96, 97, 96, 96])
    ],
    "agentReason": "La unidad recorre 48% menos que su línea base con GPS confiable y el turno noche "
                   "desapareció hace dos semanas. Sumado a dos pagos parciales en octubre, la cuota del 7 de "
                   "diciembre está en riesgo.",
    "agentEvidenceTags": ["Km −48% vs. línea base", "GPS 96% cobertura", "Turno noche ausente 2 semanas",
                          "2 pagos parciales en octubre"],
    "agentSuggestedAction": "Llamada preventiva hoy y ofrecer dividir la próxima cuota en dos pagos.",
    "whatsappDraft": "Hola, te saluda el equipo de cobranza preventiva. Vimos que en las últimas semanas la "
                     "unidad SIMVEH0104 está trabajando menos en la noche. ¿Todo bien con el auto? Si te ayuda, "
                     "podemos dividir la cuota del lunes en dos partes. Respóndenos por aquí y lo coordinamos.",
    "workflowStatus": "PENDIENTE",
}

URL = get_settings().database_url
with psycopg.connect(URL) as c:
    c.execute("""INSERT INTO usuarios (email, nombre, password_hash, rol_id)
                 VALUES ('web.analista@demo.local', 'Analista Web', '!sin-clave', 3) ON CONFLICT DO NOTHING""")
    c.execute("UPDATE usuarios SET password_hash = %s WHERE email = 'web.analista@demo.local'",
              (hash_password("Web-analista-2026"),))

with TestClient(app) as cl:
    # --- seguridad
    check(cl.get("/web/contract-alerts").status_code == 401, "GET sin token → 401")
    check(cl.post("/web/contract-alerts/CLI00241/aprobar", json={"mensaje": "x"}).status_code == 401,
          "aprobar sin token → 401")
    r = cl.post("/auth/login", json={"email": "web.analista@demo.local", "password": "Web-analista-2026"})
    check(r.status_code == 200, "login del analista", r.text)
    H = {"Authorization": f"Bearer {r.json()['access_token']}"}
    yo = r.json()["usuario"]["id"]

    # --- GET /web/contract-alerts: corrida vigente = seed web (S48)
    r = cl.get("/web/contract-alerts", headers=H)
    lista = r.json()
    check(r.status_code == 200 and isinstance(lista, list) and len(lista) == 12, "corrida vigente: 12 contratos del mock",
          r.text[:300])
    malos = {c.get("contractId"): cumple_contract_alert(c) for c in lista if cumple_contract_alert(c)}
    check(not malos, "los 12 cumplen ContractAlert campo por campo (claves, tipos, enums, rangos)", malos)
    check(all(None not in c.values() for c in lista), "sin campos null (los opcionales se omiten)")
    check(all([s["week"] for s in c["weeklyActivityHistory"]] == SEMANAS_MOCK for c in lista), "semanas S43–S48 como WEEKS del panel")
    por = {c["contractId"]: c for c in lista}
    check(sin_modelo(por["CLI00241"]) == ESPERADO_0241, "CLI00241 idéntico a ML-0241 del mock", por["CLI00241"])
    check(all(modelo_valido(c) for c in lista), "cada contrato trae la salida del modelo (probabilidad, rank, reglas)")
    c187 = por["CLI00187"]
    check(c187["daysPastDue"] == 2 and c187["weeklyActivityHistory"][-1]["gpsPct"] == 31 and not c187["batteryAlert"],
          "CLI00187: 2 días de atraso, GPS 31 %, sin alerta de batería (→ SIN_SENAL en risk.ts)")
    c420 = por["CLI00420"]
    check(c420["batteryAlert"] and c420["daysPastDue"] == 1 and c420["weeklyActivityHistory"][-1]["gpsPct"] == 12,
          "CLI00420: alerta de batería + GPS 12 % (→ FALLA_BATERIA en risk.ts)")
    check(por["CLI00275"]["daysPastDue"] == 3 and por["CLI00312"]["vehicleType"] == "Moto Eléctrica", "atraso y tipo de vehículo")
    c389 = por["CLI00389"]
    check(c389["workflowStatus"] == "ACUERDO" and c389["agreement"] == {
        "amount": 110.0, "promiseDate": "2026-12-02", "followUpDate": "2026-12-03",
        "note": "Paga la mitad el miércoles y el resto con la cuota del lunes."}, "CLI00389: acuerdo vigente del seed",
          c389.get("agreement"))
    check(sum("agreement" in c for c in lista) == 1 and not any("techSupport" in c for c in lista),
          "agreement/techSupport solo donde existen")

    # --- otra corrida (seed 001, contratos sin ficha web): valores por defecto válidos
    viejo = min(cl.get("/cortes", headers=H).json(), key=lambda c: c["fecha_corte"])["run_id"]
    otra = cl.get(f"/web/contract-alerts?run_id={viejo}", headers=H).json()
    check(len(otra) == 30 and all(cumple_contract_alert(c) is None for c in otra),
          "corrida del seed 001: 30 contratos sin ficha web, igual cumplen ContractAlert")
    check(cl.get("/web/contract-alerts?run_id=999999", headers=H).status_code == 404, "corrida inexistente → 404")
    uno = cl.get("/web/contract-alerts/cli00241", headers=H)
    check(uno.status_code == 200 and sin_modelo(uno.json()) == ESPERADO_0241, "GET de un contrato (código en minúsculas)")
    check(cl.get("/web/contract-alerts/ML-0241", headers=H).status_code == 422, "código con formato inválido → 422")
    check(cl.get("/web/contract-alerts/CLI00001", headers=H).status_code == 404, "contrato fuera de la corrida → 404")

    # --- POST aprobar: firma humana en auditoría
    borrador = por["CLI00241"]["whatsappDraft"]
    r = cl.post("/web/contract-alerts/CLI00241/aprobar", headers=H, json={"mensaje": f"  {borrador}  "})
    ap = r.json()
    esperado_hash = hashlib.sha256(borrador.encode("utf-8")).hexdigest()
    check(r.status_code == 201 and ap["mensajeHash"] == esperado_hash and ap["usuarioId"] == yo,
          "aprobar → 201 con SHA-256 del texto exacto (sin espacios de borde) y el analista del JWT", r.text[:300])
    check(ap["contract"]["workflowStatus"] == "MENSAJE_APROBADO" and cumple_contract_alert(ap["contract"]) is None,
          "la respuesta trae el ContractAlert actualizado")
    with psycopg.connect(URL) as c:
        fila = c.execute("""SELECT a.usuario_id, a.mensaje_hash, a.run_id, g.canal, g.usuario_id AS gestor
                            FROM cobranza.web_aprobaciones a JOIN cobranza.gestiones g ON g.id = a.gestion_id
                            WHERE a.id = %s""", (ap["id"],)).fetchone()
    check(fila == (yo, esperado_hash, ap["runId"], "whatsapp", yo), "firma en cobranza.web_aprobaciones + gestión por WhatsApp", fila)
    r = cl.post("/web/contract-alerts/CLI00241/aprobar", headers=H, json={"mensaje": borrador})
    check(r.status_code == 409, "mismo texto, misma corrida → 409 (no se firma dos veces)")
    r = cl.post("/web/contract-alerts/CLI00241/aprobar", headers=H,
                json={"mensaje": borrador + " Gracias.", "runId": ap["runId"]})
    check(r.status_code == 201 and r.json()["mensajeHash"] != esperado_hash, "texto editado por el analista → nueva firma")
    check(cl.post("/web/contract-alerts/CLI00241/aprobar", headers=H, json={"mensaje": "   "}).status_code == 422,
          "mensaje vacío → 422")
    check(cl.post("/web/contract-alerts/CLI00001/aprobar", headers=H, json={"mensaje": "Hola"}).status_code == 404,
          "aprobar contrato fuera de la corrida → 404")
    lista2 = {c["contractId"]: c for c in cl.get("/web/contract-alerts", headers=H).json()}
    check(lista2["CLI00241"]["workflowStatus"] == "MENSAJE_APROBADO", "la lista refleja la firma")

    # solo inserción, aun con el usuario de la API (que tiene UPDATE en el esquema)
    for sentencia, que in [("UPDATE cobranza.web_aprobaciones SET mensaje_hash = repeat('0', 64)", "UPDATE"),
                           ("DELETE FROM cobranza.web_aprobaciones", "DELETE"),
                           ("TRUNCATE cobranza.web_aprobaciones", "TRUNCATE")]:
        try:
            with psycopg.connect(URL) as c:
                c.execute(sentencia)
            rechazado = False
        except psycopg.Error:
            rechazado = True
        check(rechazado, f"auditoría: {que} rechazado")
    with psycopg.connect(URL) as c:
        n = c.execute("SELECT count(*) FROM cobranza.web_aprobaciones WHERE client_code = 'CLI00241'").fetchone()[0]
    check(n == 2, "las 2 firmas siguen intactas")

    # --- acuerdo desde el panel
    manana = (dt.date.today() + dt.timedelta(days=1)).isoformat()
    pasado = (dt.date.today() + dt.timedelta(days=3)).isoformat()
    r = cl.post("/web/contract-alerts/CLI00275/acuerdo", headers=H,
                json={"amount": 102.5, "promiseDate": manana, "followUpDate": pasado, "note": "Paga el viernes."})
    check(r.status_code == 201 and r.json()["workflowStatus"] == "ACUERDO" and r.json()["agreement"] == {
        "amount": 102.5, "promiseDate": manana, "followUpDate": pasado, "note": "Paga el viernes."},
          "acuerdo → 201 y ContractAlert con agreement", r.text[:300])
    r = cl.post("/web/contract-alerts/CLI00275/acuerdo", headers=H,
                json={"amount": 50, "promiseDate": "2020-01-01", "followUpDate": manana})
    check(r.status_code == 422, "acuerdo con fecha en el pasado → 422 (misma regla que /gestiones)")
    check(cl.post("/web/contract-alerts/CLI00275/acuerdo", headers=H,
                  json={"amount": 0, "promiseDate": manana, "followUpDate": manana}).status_code == 422, "monto 0 → 422")

    # --- soporte técnico desde el panel
    r = cl.post("/web/contract-alerts/CLI00420/soporte-tecnico", headers=H,
                json={"faultType": "Batería", "driverConfirmed": True, "note": "Bajo voltaje desde el martes"})
    check(r.status_code == 201 and r.json()["workflowStatus"] == "SOPORTE_TECNICO" and r.json()["techSupport"] == {
        "faultType": "Batería", "driverConfirmed": True, "note": "Bajo voltaje desde el martes"},
          "soporte → 201 y ContractAlert con techSupport", r.text[:300])
    with psycopg.connect(URL) as c:
        s = c.execute("""SELECT fault_type, driver_confirmed, estado FROM cobranza.soportes_tecnicos
                         WHERE client_code = 'CLI00420' ORDER BY id DESC LIMIT 1""").fetchone()
    check(s == ("bateria", True, "solicitado"), "soporte guardado con código de falla", s)
    r = cl.post("/web/contract-alerts/CLI00144/soporte-tecnico", headers=H,
                json={"faultType": "GPS desconectado", "driverConfirmed": False, "note": "Revisar"})
    check(r.status_code == 422, "sin confirmación del conductor → 422 (regla de /gestiones)")
    r = cl.post("/web/contract-alerts/CLI00144/soporte-tecnico", headers=H,
                json={"faultType": "Turbo", "driverConfirmed": True})
    check(r.status_code == 422, "faultType fuera del enum → 422")
    final = cl.get("/web/contract-alerts", headers=H).json()
    check(all(cumple_contract_alert(c) is None for c in final), "tras las acciones, todo sigue cumpliendo ContractAlert")

    # --- Entregable 2: riesgo por cuota (migración 009 + seed 004)
    r = cl.get("/alertas/cuotas", headers=H)
    check(r.status_code == 200, "GET /alertas/cuotas → 200", r.text[:300])
    q = r.json()
    check(q["total"] == 24 and len(q["items"]) == 24, "dos cuotas por cada uno de los 12 contratos", q["total"])
    check([c["risk_rank"] for c in q["items"]] == list(range(1, 25)), "ordenadas por rank 1..24")
    check(q["priorizadas"] == 5 and sum(c["is_prioritized"] for c in q["items"]) == 5, "top 20 % = ceil(4.8) = 5")
    check(sum(d["cuotas"] for d in q["por_dia"]) == 24 and len(q["por_dia"]) == 2, "conteo por día de vencimiento")
    check(all(c["estado_pago"] == "sin_dato" for c in q["items"]), "cuotas futuras: aún sin pago registrado")
    solo = cl.get("/alertas/cuotas?solo_priorizadas=true&buscar=cli00", headers=H).json()
    check(solo["filtradas"] == 5 and solo["total"] == 24, "filtros recortan items, no los totales")
    primero = q["por_dia"][0]["fecha"]
    dia = cl.get(f"/alertas/cuotas?desde={primero}&hasta={primero}", headers=H).json()
    check(dia["filtradas"] == 12 and all(c["due_date"] == primero for c in dia["items"]), "filtro por día")
    check(cl.get("/alertas/cuotas?run_id=999999", headers=H).status_code == 404, "corrida sin cuotas → 404")
    check(cl.get("/alertas/cuotas").status_code == 401, "sin sesión → 401")

print(f"\n{ok} comprobaciones del panel web OK")
