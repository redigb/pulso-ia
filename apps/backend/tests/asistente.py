"""Asistente que explica predicciones (/asistente) contra una BD con migraciones + seeds de demo.

Lo central: hacia el LLM no sale nada que identifique al cliente (código, placa, zona, notas),
ni siquiera si el analista lo escribe en la pregunta o si el LLM lo devuelve. Gemini se reemplaza
por un doble que guarda lo que habría recibido: estas pruebas nunca llaman a internet.
"""
import json
import re
import sys

import psycopg
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.security import hash_password
from app.main import app
from app.modulos.asistente import gemini, servicio

ok = 0


def check(cond, msg, extra=None):
    global ok
    if not cond:
        print("FALLA:", msg, extra if extra is not None else "")
        sys.exit(1)
    ok += 1
    print("ok  ", msg)


URL = get_settings().database_url
with psycopg.connect(URL) as c:
    c.execute("""INSERT INTO usuarios (email, nombre, password_hash, rol_id)
                 VALUES ('ia.analista@demo.local', 'Analista IA', '!sin-clave', 3) ON CONFLICT DO NOTHING""")
    c.execute("UPDATE usuarios SET password_hash = %s WHERE email = 'ia.analista@demo.local'",
              (hash_password("Ia-analista-2026"),))
    contrato, placa = c.execute(
        """SELECT a.client_code, a.vehicle_code FROM cobranza.alertas a
           WHERE a.run_id = (SELECT max(run_id) FROM risk.model_runs WHERE run_status = 'success')
           ORDER BY a.risk_rank LIMIT 1"""
    ).fetchone()

# Nada de esto puede aparecer en lo que viaja al LLM.
PROHIBIDO = re.compile(rf"CLI\d|{re.escape(placa)}|SIMVEH|zona|45678912|@demo", re.IGNORECASE)

with TestClient(app) as cl:
    check(cl.get("/asistente/estado").status_code == 401, "estado sin token → 401")
    check(cl.post(f"/asistente/contratos/{contrato}", json={}).status_code == 401, "explicar sin token → 401")

    r = cl.post("/auth/login", json={"email": "ia.analista@demo.local", "password": "Ia-analista-2026"})
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}

    check(cl.get("/asistente/estado", headers=h).json() == {"ia_externa": False}, "sin GEMINI_API_KEY → ia_externa false")

    # --- sin clave: explicación local con la misma evidencia
    r = cl.post(f"/asistente/contratos/{contrato}", json={}, headers=h)
    check(r.status_code == 200, "explicar → 200", r.text)
    d = r.json()
    check(d["fuente"] == "local" and "Riesgo" in d["respuesta"], "sin clave responde la explicación local", d["respuesta"])
    enviados = json.dumps(d["datos_enviados"], ensure_ascii=False)
    check(not PROHIBIDO.search(enviados), "la evidencia no trae código de cliente, placa ni zona", enviados)
    check({"riesgo_contrato", "variables_que_mas_pesan", "ultimas_cuotas", "gps_28_dias_antes_del_corte"}
          <= set(d["datos_enviados"]), "la evidencia trae riesgo, variables, cuotas y GPS")

    r = cl.post(f"/asistente/contratos/{contrato}",
                json={"pregunta": f"¿El cliente {contrato} con DNI 45678912 y placa {placa} pagará?"}, headers=h)
    check(not PROHIBIDO.search(r.json()["pregunta_enviada"]), "la pregunta se tacha antes de enviarse",
          r.json()["pregunta_enviada"])

    check(cl.post("/asistente/contratos/CLI99999", json={}, headers=h).status_code == 404, "contrato inexistente → 404")
    check(cl.post(f"/asistente/contratos/{contrato}", json={"pregunta": "x" * 401}, headers=h).status_code == 422,
          "pregunta de más de 400 caracteres → 422")
    check(cl.post("/asistente/contratos/a%20b", json={}, headers=h).status_code == 422, "código con caracteres raros → 422")

    # --- con clave: un doble de Gemini guarda lo que recibiría
    recibido = {}

    def falso_generar(clave, modelo, instrucciones, turnos, timeout=25):
        recibido.update(clave=clave, turnos=turnos, instrucciones=instrucciones)
        return f"El contrato {contrato} (placa {placa}) tiene riesgo alto. Llamar al 987654321."

    original, get_settings().gemini_api_key = gemini.generar, "clave-falsa-de-prueba"
    gemini.generar = falso_generar
    try:
        check(cl.get("/asistente/estado", headers=h).json() == {"ia_externa": True}, "con clave → ia_externa true")
        r = cl.post(f"/asistente/contratos/{contrato}", headers=h, json={
            "pregunta": f"¿Y la cuota de {contrato}?",
            "historial": [{"rol": "analista", "texto": f"Hablemos de {placa}"},
                          {"rol": "asistente", "texto": "Claro."}],
        })
        d = r.json()
        check(r.status_code == 200 and d["fuente"] == "gemini", "con clave responde Gemini", r.text)
        todo = json.dumps(recibido["turnos"], ensure_ascii=False)
        check(not PROHIBIDO.search(todo), "a Gemini no le llega código, placa ni zona (ni en el historial)", todo)
        check("privacidad" in recibido["instrucciones"], "las instrucciones piden no identificar al cliente")
        check(not PROHIBIDO.search(d["respuesta"]) and "987654321" not in d["respuesta"],
              "si Gemini devuelve un identificador, se tacha", d["respuesta"])

        def falla(*a, **k):
            raise gemini.GeminiNoDisponible
        gemini.generar = falla
        r = cl.post(f"/asistente/contratos/{contrato}", json={}, headers=h)
        check(r.status_code == 200 and r.json()["fuente"] == "local", "si Gemini falla, responde la explicación local")

        servicio.MAX_PREGUNTAS = 0
        check(cl.post(f"/asistente/contratos/{contrato}", json={}, headers=h).status_code == 429,
              "límite de preguntas por usuario → 429")
    finally:
        gemini.generar, get_settings().gemini_api_key, servicio.MAX_PREGUNTAS = original, None, 30

print(f"\n{ok} comprobaciones del asistente OK")
