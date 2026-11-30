"""Control de usuarios: en línea, última IP e historial de accesos. Corre tras smoke_api.py."""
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


with psycopg.connect(get_settings().database_url) as c:
    c.execute("UPDATE usuarios SET password_hash=%s, activo=true, bloqueado_hasta=NULL, intentos_fallidos=0 WHERE email='analista@demo.local'",
              (hash_password("Analis-clave-123"),))
    c.execute("UPDATE usuarios SET password_hash=%s WHERE email='admin@demo.local'", (hash_password("Admin-clave-123"),))
    c.execute("INSERT INTO usuarios(email,nombre,password_hash,rol_id) VALUES ('nunca@demo.local','Nunca Entró',%s,3)",
              (hash_password("Nunca-clave-123"),))

# Cada cliente simula una IP distinta.
casa = TestClient(app, client=("203.0.113.7", 50000), headers={"user-agent": "Firefox/140 en casa"})
oficina = TestClient(app, client=("198.51.100.20", 50000))
with casa, oficina:
    adm = oficina.post("/auth/login", json={"email": "admin@demo.local", "password": "Admin-clave-123"}).json()
    H = {"Authorization": f"Bearer {adm['access_token']}"}

    casa.post("/auth/login", json={"email": "analista@demo.local", "password": "mala-1"})
    r = casa.post("/auth/login", json={"email": "analista@demo.local", "password": "Analis-clave-123"})
    H_an = {"Authorization": f"Bearer {r.json()['access_token']}"}
    casa.get("/cortes", headers=H_an)

    lista = {u["email"]: u for u in oficina.get("/usuarios", headers=H).json()}
    an = lista["analista@demo.local"]
    check(an["en_linea"] and an["ultima_ip"] == "203.0.113.7" and an["ultima_actividad"], "analista en línea, con su IP", an)
    check(lista["admin@demo.local"]["ultima_ip"] == "198.51.100.20", "cada usuario con su propia IP")
    check(not lista["nunca@demo.local"]["en_linea"] and lista["nunca@demo.local"]["ultima_actividad"] is None, "quien nunca entró no figura en línea")

    acc = oficina.get(f"/usuarios/{an['id']}/accesos?limite=2", headers=H).json()
    check([a["resultado"] for a in acc] == ["exitoso", "clave_incorrecta"] and acc[0]["ip"] == "203.0.113.7"
          and acc[0]["user_agent"] == "Firefox/140 en casa", "historial: exitoso y fallido, con IP y navegador", acc)
    check(oficina.get(f"/usuarios/{an['id']}/accesos", headers=H_an).status_code == 403, "un analista no ve accesos → 403")
    check(oficina.get("/usuarios/999999/accesos", headers=H).status_code == 404, "accesos de usuario inexistente → 404")

    # la IP cambia: se actualiza aunque no haya pasado un minuto
    oficina.get("/cortes", headers=H_an)
    an = {u["email"]: u for u in oficina.get("/usuarios", headers=H).json()}["analista@demo.local"]
    check(an["ultima_ip"] == "198.51.100.20", "cambio de IP se registra al instante")

    # desactivado: deja de figurar en línea y su intento queda registrado como 'inactivo'
    oficina.patch(f"/usuarios/{an['id']}", json={"activo": False}, headers=H)
    casa.post("/auth/login", json={"email": "analista@demo.local", "password": "Analis-clave-123"})
    an = {u["email"]: u for u in oficina.get("/usuarios", headers=H).json()}["analista@demo.local"]
    acc = oficina.get(f"/usuarios/{an['id']}/accesos?limite=1", headers=H).json()
    check(not an["en_linea"] and acc[0]["resultado"] == "inactivo", "desactivado: fuera de línea e intento 'inactivo'", (an, acc))

with psycopg.connect(get_settings().database_url) as c:
    n = c.execute("SELECT count(*) FROM accesos a JOIN usuarios u ON u.id=a.usuario_id WHERE u.email='nadie@x.pe'").fetchone()[0]
    check(n == 0, "emails inexistentes no se registran")

print(f"\n{ok} comprobaciones de control de usuarios OK")

# --- control del admin: cerrar sesiones y desbloquear
ok = 0
with psycopg.connect(get_settings().database_url) as c:
    c.execute("UPDATE usuarios SET activo=true WHERE email='analista@demo.local'")
with TestClient(app, client=("203.0.113.7", 50000)) as cl:
    H = {"Authorization": f"Bearer {cl.post('/auth/login', json={'email': 'admin@demo.local', 'password': 'Admin-clave-123'}).json()['access_token']}"}
    r = cl.post("/auth/login", json={"email": "analista@demo.local", "password": "Analis-clave-123"})
    H_an = {"Authorization": f"Bearer {r.json()['access_token']}"}
    cookie_an = r.cookies["refresh_token"]
    uid = r.json()["usuario"]["id"]
    check(cl.get("/cortes", headers=H_an).status_code == 200, "analista trabajando")
    check(cl.post(f"/usuarios/{uid}/cerrar-sesiones", headers=H_an).status_code == 403, "un analista no cierra sesiones ajenas")
    check(cl.post(f"/usuarios/{uid}/cerrar-sesiones", headers=H).status_code == 204, "admin cierra sus sesiones → 204")
    r = cl.get("/cortes", headers=H_an)
    check(r.status_code == 401 and r.json()["detail"] == "Sesión cerrada", "su token deja de servir AL INSTANTE", r.text)
    check(cl.post("/auth/refresh", cookies={"refresh_token": cookie_an}).status_code == 401, "y no puede renovarlo con la cookie")
    an = {u["email"]: u for u in cl.get("/usuarios", headers=H).json()}["analista@demo.local"]
    check(not an["en_linea"] and an["estado"] == "activo", "figura fuera de línea, pero sigue activo", an)
    r = cl.post("/auth/login", json={"email": "analista@demo.local", "password": "Analis-clave-123"})
    check(r.status_code == 200 and cl.get("/cortes", headers={"Authorization": f"Bearer {r.json()['access_token']}"}).status_code == 200,
          "puede volver a entrar (no es una baja)")
    check(cl.post("/usuarios/999999/cerrar-sesiones", headers=H).status_code == 404, "cerrar sesiones de inexistente → 404")

    for _ in range(5):
        cl.post("/auth/login", json={"email": "analista@demo.local", "password": "mala"})
    check(cl.post("/auth/login", json={"email": "analista@demo.local", "password": "Analis-clave-123"}).status_code == 401, "5 fallos → bloqueado")
    an = cl.post(f"/usuarios/{uid}/desbloquear", headers=H).json()
    check(an["estado"] == "activo", "admin desbloquea", an)
    check(cl.post("/auth/login", json={"email": "analista@demo.local", "password": "Analis-clave-123"}).status_code == 200,
          "entra sin esperar 15 min")
print(f"\n{ok} comprobaciones de cerrar sesiones / desbloquear OK")
