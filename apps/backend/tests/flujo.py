"""Prueba de punta a punta de la API contra una BD con migraciones + seed."""
import datetime as dt
import sys

import psycopg
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.core.security import hash_password

ok = 0


def check(cond, msg, extra=None):
    global ok
    if not cond:
        print("FALLA:", msg, extra if extra is not None else "")
        sys.exit(1)
    ok += 1
    print("ok  ", msg)


with psycopg.connect(get_settings().database_url) as c:
    for email, clave in [("admin@demo.local", "Admin-clave-123"), ("supervisor@demo.local", "Super-clave-123"),
                         ("analista@demo.local", "Analis-clave-123")]:
        c.execute("UPDATE usuarios SET password_hash=%s WHERE email=%s", (hash_password(clave), email))
    c.execute("INSERT INTO usuarios(email,nombre,password_hash,rol_id) VALUES ('otro@demo.local','Otro Analista',%s,3)",
              (hash_password("Otro-clave-1234"),))

with TestClient(app) as cl:
    check(cl.get("/salud").json() == {"ok": True}, "salud")
    check(cl.get("/alertas").status_code == 401, "alertas sin token → 401")

    # --- auth
    r = cl.post("/auth/login", json={"email": "nadie@x.pe", "password": "x"})
    check(r.status_code == 401 and r.json()["detail"] == "Credenciales inválidas", "email inexistente → 401 genérico")
    r = cl.post("/auth/login", json={"email": "ANALISTA@demo.local", "password": "Analis-clave-123"})
    check(r.status_code == 200 and "refresh_token" in r.cookies, "login ok (email en mayúsculas) + cookie", r.text)
    tok_an = r.json()["access_token"]
    H_an = {"Authorization": f"Bearer {tok_an}"}
    check(cl.get("/auth/me", headers=H_an).json()["rol"] == "analista", "/auth/me")

    r2 = cl.post("/auth/refresh")
    check(r2.status_code == 200 and r2.json()["access_token"], "refresh con cookie → nuevo token")
    viejo = r.cookies["refresh_token"]
    r3 = cl.post("/auth/refresh", cookies={"refresh_token": viejo})
    check(r3.status_code == 401, "refresh token viejo (rotado) → 401")

    for i in range(5):
        cl.post("/auth/login", json={"email": "otro@demo.local", "password": "mala"})
    r = cl.post("/auth/login", json={"email": "otro@demo.local", "password": "Otro-clave-1234"})
    check(r.status_code == 401, "5 intentos fallidos → bloqueado aunque la clave sea correcta")

    sup = cl.post("/auth/login", json={"email": "supervisor@demo.local", "password": "Super-clave-123"}).json()
    H_sup = {"Authorization": f"Bearer {sup['access_token']}"}

    # --- alertas
    # El seed 003 (panel web) agrega una corrida más reciente (S48, 29 nov) con otros 12 contratos.
    # Esta suite prueba el seed 001/002: fija su corrida más nueva (corte 2026-11-01) con RUN.
    cortes = [c for c in cl.get("/cortes", headers=H_an).json() if str(c["fecha_corte"]) <= "2026-11-01"]
    check(len(cortes) == 2 and str(cortes[0]["fecha_corte"]) == "2026-11-01", "/cortes: 2 cortes del seed demo, último 2026-11-01", cortes)
    RUN = cortes[0]["run_id"]
    a = cl.get(f"/alertas?run_id={RUN}", headers=H_an).json()
    check(a["total"] == 30 and a["priorizadas"] == 3 and len(a["items"]) == 3, "/alertas: 30 contratos, 3 priorizadas", a.get("priorizadas"))
    top = a["items"][0]
    check(top["rank"] == 1 and top["priorizada"] and top["recomendacion_agente"], "top 1 con recomendación del agente")
    todas = cl.get(f"/alertas?run_id={RUN}&solo_priorizadas=false&estado_senal=sin_senal", headers=H_an).json()
    check(todas["filtradas"] == 4 and all(i["estado_senal"] == "sin_senal" for i in todas["items"]), "filtro estado_senal=sin_senal → 4")
    check(cl.get(f"/alertas?run_id={RUN}&solo_priorizadas=false&buscar=cli00004", headers=H_an).json()["filtradas"] == 1, "buscar por código")
    viejo_run = cortes[1]["run_id"]
    check(cl.get(f"/alertas?run_id={viejo_run}", headers=H_an).json()["run_id"] == viejo_run, "alertas de un corte anterior")
    check(cl.get("/alertas?run_id=999", headers=H_an).status_code == 404, "corrida inexistente → 404")

    # --- ficha
    f = cl.get(f"/contratos/{top['client_code']}?run_id={RUN}", headers=H_an).json()
    check(f["alerta"]["client_code"] == top["client_code"] and len(f["historial"]) == 2 and len(f["cuotas"]) == 4,
          "ficha: alerta + historial 2 cortes + 4 cuotas")
    check(cl.get("/contratos/CLI99999", headers=H_an).status_code == 404, "ficha contrato inexistente → 404")

    # --- gestiones (Sarai / Yhoy)
    manana = (dt.date.today() + dt.timedelta(days=1)).isoformat()
    cli = a["items"][2]
    r = cl.post("/gestiones", headers=H_an, json={"client_code": cli["client_code"], "prediction_id": cli["prediction_id"],
                "canal": "llamada", "resultado": "acuerdo", "acuerdo": {"tipo": "pago_total", "monto": "320.50",
                "fecha_compromiso": manana, "fecha_seguimiento": manana}})
    check(r.status_code == 201 and r.json()["acuerdo"]["estado"] == "pendiente", "gestión con acuerdo", r.text)
    acuerdo_id = r.json()["acuerdo"]["id"]
    r = cl.post("/gestiones", headers=H_an, json={"client_code": cli["client_code"], "canal": "llamada", "resultado": "acuerdo"})
    check(r.status_code == 422, "resultado 'acuerdo' sin acuerdo → 422")
    r = cl.post("/gestiones", headers=H_an, json={"client_code": cli["client_code"], "canal": "llamada", "resultado": "acuerdo",
                "acuerdo": {"tipo": "otro", "fecha_seguimiento": "2020-01-01"}})
    check(r.status_code == 422, "seguimiento en el pasado → 422")
    r = cl.post("/gestiones", headers=H_an, json={"client_code": "CLI00001", "prediction_id": cli["prediction_id"],
                "canal": "sms", "resultado": "otro"})
    check(r.status_code == 422, "alerta de otro contrato → 422", r.text)
    r = cl.post("/gestiones", headers=H_an, json={"client_code": "CLI00010", "canal": "whatsapp",
                "resultado": "averia_confirmada", "soporte": {"descripcion": "Llanta y frenos"}})
    check(r.status_code == 201 and r.json()["soporte"]["estado"] == "solicitado", "avería con soporte técnico")
    soporte_id = r.json()["soporte"]["id"]
    r = cl.post("/gestiones", headers=H_an, json={"client_code": "CLI00010", "canal": "llamada",
                "resultado": "no_contesta", "soporte": {"descripcion": "x x x"}})
    check(r.status_code == 422, "soporte sin avería confirmada → 422")

    seg = cl.get("/seguimientos", headers=H_an).json()
    check(any(s["id"] == acuerdo_id for s in seg), "acuerdo aparece en /seguimientos del analista")
    check(cl.patch(f"/acuerdos/{acuerdo_id}", headers=H_an, json={"estado": "cumplido"}).json()["estado"] == "cumplido", "acuerdo → cumplido")
    r = cl.patch(f"/soportes/{soporte_id}", headers=H_an, json={"estado": "resuelto"})
    check(r.json()["resuelto_en"] is not None, "soporte → resuelto con fecha")

    # el acuerdo del seed lo registró el analista demo; el analista 'otro' no puede tocarlo
    with psycopg.connect(get_settings().database_url) as c:
        c.execute("UPDATE usuarios SET bloqueado_hasta=NULL, intentos_fallidos=0 WHERE email='otro@demo.local'")
    otro = cl.post("/auth/login", json={"email": "otro@demo.local", "password": "Otro-clave-1234"}).json()["access_token"]
    r = cl.patch(f"/acuerdos/{acuerdo_id}", headers={"Authorization": f"Bearer {otro}"}, json={"estado": "cancelado"})
    check(r.status_code == 403, "analista no edita acuerdos ajenos → 403")
    check(cl.patch(f"/acuerdos/{acuerdo_id}", headers=H_sup, json={"detalle": "revisado"}).status_code == 200, "supervisor sí puede")

    # --- reglas Lego (Y4)
    check("estado_senal" in cl.get("/politicas/piezas", headers=H_an).json()["campos_texto"], "catálogo de piezas")
    reglas = [{"nombre": "Caída real sube", "campo": "estado_senal", "op": "eq", "valor": "caida_actividad", "ajuste": 0.5},
              {"nombre": "Con soporte no se cobra", "campo": "soporte_estado", "op": "in", "valor": ["solicitado", "en_atencion"], "excluir": True}]
    sim = cl.post("/alertas/simular", headers=H_an, json={"rules": reglas, "run_id": RUN}).json()
    check(all(i["estado_senal"] == "caida_actividad" for i in sim["items"]) and sim["entran"], "simular: caída de actividad sube al top", sim.get("entran"))
    check(cl.post("/politicas/cobranza-semanal", headers=H_an, json={"rules": reglas}).status_code == 403, "analista no cambia reglas → 403")
    r = cl.post("/politicas/cobranza-semanal", headers=H_sup, json={"rules": reglas, "prioritization_ratio": 0.2})
    check(r.status_code == 201 and r.json()["version"] == 2 and r.json()["is_active"], "supervisor guarda v2 activa", r.text)
    a2 = cl.get(f"/alertas?run_id={RUN}", headers=H_an).json()
    check(a2["politica"]["version"] == 2 and a2["priorizadas"] == 6, "alertas usan v2 al instante (20% → 6)", a2["priorizadas"])
    check(all("Caída real sube" in i["reglas_aplicadas"] for i in a2["items"][:4]), "reglas_aplicadas visibles")
    check(len(cl.get("/politicas/cobranza-semanal/versiones", headers=H_an).json()) == 2, "historial de versiones")
    r = cl.post("/politicas/cobranza-semanal", headers=H_sup, json={"rules": [{"nombre": "x", "campo": "estado_senal", "op": "gt", "valor": 1, "ajuste": 0.1}]})
    check(r.status_code == 422, "regla inválida (gt sobre texto) → 422")

    # --- mapa por zonas y GPS sin ubicación (opción 2)
    m = cl.get(f"/alertas/zonas?run_id={RUN}", headers=H_an).json()
    check(len(m["zonas"]) == 3 and all(z["contratos"] >= 5 for z in m["zonas"]), "mapa: 3 zonas visibles, todas con >= 5 contratos", m.get("zonas"))
    check(m["otras_zonas"]["contratos"] == 2, "mapa: zona rara + sin GPS van a otras_zonas")
    check(all("lat" not in k or k == "centro_lat" for z in m["zonas"] for k in z), "mapa: solo centros de celda")
    z0 = m["zonas"][0]["zona_id"]
    lz = cl.get(f"/alertas?run_id={RUN}&solo_priorizadas=false&zona_id={z0}", headers=H_an).json()
    check(lz["filtradas"] == m["zonas"][0]["contratos"], "tocar zona -> lista filtrada por zona")
    raro = cl.get(f"/contratos/CLI00029?run_id={RUN}", headers=H_an).json()
    check(raro["alerta"]["zona_id"] is None and all(h["zona_id"] is None for h in raro["historial"]), "zona con < 5 contratos no se revela en la ficha")
    f7 = cl.get(f"/contratos/CLI00007?run_id={RUN}", headers=H_an).json()
    check(f7["gps"]["dias_con_datos"] == 28 and f7["gps"]["dias_casi_sin_senal"] == 28 and f7["gps"]["eventos_manipulacion"] == 3, "ficha GPS: sin señal + manipulación", f7["gps"])
    f3 = cl.get(f"/contratos/CLI00003?run_id={RUN}", headers=H_an).json()["gps"]
    check(f3["km_por_dia_ultimos_7"] < f3["km_por_dia_previos_21"], "ficha GPS: caída de km en la última semana", f3)
    check(len(cl.get(f"/contratos/CLI00030?run_id={RUN}", headers=H_an).json()["serie_gps"]) == 0, "sin GPS: serie vacía, sin error")
    check(cl.get("/alertas?zona_id=abc", headers=H_an).status_code == 422, "zona_id inválida -> 422")

    # --- usuarios por invitación (admin)
    adm = cl.post("/auth/login", json={"email": "admin@demo.local", "password": "Admin-clave-123"}).json()
    H_adm = {"Authorization": f"Bearer {adm['access_token']}"}
    check(cl.get("/usuarios", headers=H_sup).status_code == 403, "supervisor no administra usuarios → 403")
    nuevo = {"email": "  Nueva.Analista@Demo.local ", "nombre": "Nueva  Analista", "rol": "analista"}
    r = cl.post("/usuarios", json=nuevo, headers=H_adm)
    check(r.status_code == 201 and r.headers.get("cache-control") == "no-store", "admin crea usuario → 201 sin caché", r.text)
    cre = r.json(); uid = cre["usuario"]["id"]; tok_inv = cre["invitacion"]["token"]
    check(cre["usuario"]["email"] == "nueva.analista@demo.local" and cre["usuario"]["estado"] == "pendiente",
          "email normalizado y estado pendiente", cre["usuario"])
    check(cl.post("/usuarios", json=nuevo, headers=H_adm).status_code == 409, "email repetido → 409")
    r = cl.post("/auth/login", json={"email": "nueva.analista@demo.local", "password": "!pendiente"})
    check(r.status_code == 401, "usuario pendiente no puede entrar (ni con el marcador)")
    info = cl.post("/auth/invitacion", json={"token": tok_inv}).json()
    check(info.get("email") == "nueva.analista@demo.local" and info["tipo"] == "activacion", "ver invitación", info)
    check(cl.post("/auth/invitacion", json={"token": "x" * 43}).status_code == 404, "token inventado → 404")
    r = cl.post("/auth/activar", json={"token": tok_inv, "password": "nueva.analista-2026"})
    check(r.status_code == 422, "clave que contiene el email → 422", r.text)
    r = cl.post("/auth/activar", json={"token": tok_inv, "password": "corta"})
    check(r.status_code == 422, "clave corta → 422")
    r = cl.post("/auth/activar", json={"token": tok_inv, "password": "Cobranza-Lima-2026"})
    check(r.status_code == 200 and r.json()["usuario"]["rol"] == "analista" and "refresh_token" in r.cookies,
          "activar → sesión iniciada + cookie", r.text)
    check(cl.post("/auth/activar", json={"token": tok_inv, "password": "Otra-clave-9999"}).status_code == 404,
          "el enlace es de un solo uso")
    r = cl.post("/auth/login", json={"email": "nueva.analista@demo.local", "password": "Cobranza-Lima-2026"})
    check(r.status_code == 200, "login con la clave elegida")
    H_nueva = {"Authorization": f"Bearer {r.json()['access_token']}"}
    lista = {u["id"]: u for u in cl.get("/usuarios", headers=H_adm).json()}
    check(lista[uid]["estado"] == "activo" and lista[uid]["invitacion_vence"] is None and lista[uid]["ultimo_login"],
          "lista: activo, sin enlace pendiente, con último acceso", lista[uid])

    r = cl.post(f"/usuarios/{uid}/restablecer", headers=H_adm)
    check(r.status_code == 200 and r.json()["tipo"] == "restablecer", "restablecer → enlace nuevo", r.text)
    tok_rest = r.json()["token"]
    r = cl.post("/auth/login", json={"email": "nueva.analista@demo.local", "password": "Cobranza-Lima-2026"})
    check(r.status_code == 401, "tras restablecer, la clave vieja ya no sirve")
    check(cl.get("/auth/me", headers=H_nueva).status_code == 401, "restablecer corta al instante el token que ya tenía")
    tok2 = cl.post(f"/usuarios/{uid}/restablecer", headers=H_adm).json()["token"]
    check(cl.post("/auth/invitacion", json={"token": tok_rest}).status_code == 404, "un enlace nuevo anula el anterior")
    r = cl.post("/auth/activar", json={"token": tok2, "password": "Segunda-clave-77"})
    check(r.status_code == 200, "restablecer + activar con el enlace vigente")
    H_nueva = {"Authorization": f"Bearer {r.json()['access_token']}"}
    check(cl.get("/auth/me", headers=H_nueva).status_code == 200, "el token de la sesión nueva sí sirve (mismo segundo)")

    r = cl.patch(f"/usuarios/{uid}", json={"rol": "supervisor"}, headers=H_adm)
    check(r.json()["rol"] == "supervisor", "cambiar rol")
    check(cl.get("/auth/me", headers=H_nueva).json()["rol"] == "supervisor", "el rol nuevo rige en la siguiente petición")
    r = cl.patch(f"/usuarios/{uid}", json={"activo": False}, headers=H_adm)
    check(r.json()["estado"] == "desactivado", "desactivar")
    check(cl.get("/auth/me", headers=H_nueva).status_code == 401, "desactivar corta el acceso al instante")
    r = cl.post("/auth/login", json={"email": "nueva.analista@demo.local", "password": "Segunda-clave-77"})
    check(r.status_code == 401, "desactivado no puede entrar")
    check(cl.post(f"/usuarios/{uid}/restablecer", headers=H_adm).status_code == 422, "restablecer desactivado → 422")
    me = adm["usuario"]["id"]
    check(cl.patch(f"/usuarios/{me}", json={"activo": False}, headers=H_adm).status_code == 403, "admin no se desactiva a sí mismo")
    check(cl.patch(f"/usuarios/{me}", json={"rol": "analista"}, headers=H_adm).status_code == 403, "admin no se quita el rol")
    check(cl.patch(f"/usuarios/{me}", json={}, headers=H_adm).status_code == 422, "PATCH vacío → 422")
    check(cl.patch("/usuarios/999999", json={"nombre": "X Y"}, headers=H_adm).status_code == 404, "usuario inexistente → 404")

    # --- logout
    check(cl.post("/auth/logout").status_code == 204, "logout")
    check(cl.post("/auth/refresh").status_code == 401, "refresh tras logout → 401")

print(f"\n{ok} comprobaciones OK")
