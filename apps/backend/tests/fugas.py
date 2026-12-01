"""Pruebas de fuga de datos en la capa HTTP. Corre contra millennium_test (migraciones + seeds)."""
import os
import sys

from fastapi.testclient import TestClient

ok = 0


def check(cond, msg, extra=None):
    global ok
    if not cond:
        print("FALLA:", msg, extra if extra is not None else "")
        sys.exit(1)
    ok += 1
    print("ok  ", msg)


from app.main import app  # noqa: E402

CLAVE_SECRETA = "MiClaveSuperSecreta-" + "x" * 190  # > 200 caracteres: 422
with TestClient(app, raise_server_exceptions=False) as cl:
    r = cl.post("/auth/login", json={"email": "a@b.pe", "password": CLAVE_SECRETA})
    check(r.status_code == 422 and "MiClaveSuperSecreta" not in r.text, "422 no devuelve la clave enviada", r.text[:200])
    r = cl.post("/auth/activar", json={"token": "T0KEN-SECRETO-1234567890", "password": "corta"})
    check(r.status_code == 422 and "T0KEN-SECRETO" not in r.text, "422 no devuelve el token enviado")
    r = cl.get("/salud")
    h = r.headers
    check(h.get("cache-control") == "no-store" and h.get("x-content-type-options") == "nosniff"
          and h.get("x-frame-options") == "DENY" and h.get("referrer-policy") == "no-referrer",
          "cabeceras de seguridad en toda respuesta", dict(h))
    check(cl.get("/alertas").headers.get("cache-control") == "no-store", "también en errores 401")
    check(cl.post("/auth/login", json={"email": "nadie@x.pe", "password": "x"}).json() == {"detail": "Credenciales inválidas"},
          "401 de login genérico")
    r = cl.get("/no-existe")
    check(r.status_code == 404 and r.headers.get("cache-control") == "no-store", "404 sin detalles y con cabeceras")
    docs = os.environ.get("DOCS_HABILITADOS", "true").lower() != "false"
    check((cl.get("/docs").status_code == 200) == docs and (cl.get("/openapi.json").status_code == 200) == docs
          and cl.get("/redoc").status_code == 404, f"docs {'visibles' if docs else 'ocultos'} según DOCS_HABILITADOS; redoc apagado")

    # resumen público de la landing: sin login, cacheable y solo agregados
    import re
    from app.modulos.publico import servicio as publico_servicio
    publico_servicio.limpiar_cache()
    r = cl.get("/publico/resumen")
    d = r.json()
    check(r.status_code == 200 and r.headers.get("cache-control", "").startswith("public"),
          "/publico/resumen sin token → 200 y cacheable", r.text[:200])
    check(d["contratos"] > 0 and 0 <= d["priorizadas"] <= d["contratos"]
          and sum(d["niveles"].values()) <= d["contratos"] and sum(d["senal"].values()) == d["contratos"],
          "resumen público con conteos coherentes", d)
    check(not re.search(r"CLI\d{5}|client_code|vehicle_code|lat|lng|zona_id", r.text, re.I),
          "resumen público sin códigos, placas ni coordenadas", r.text)

    # error inesperado: simulo una caída de la BD dentro de una ruta
    from app.modulos.alertas import repo as alertas_repo
    original = alertas_repo.ultima_corrida
    alertas_repo.ultima_corrida = lambda conn: (_ for _ in ()).throw(RuntimeError("SELECT * FROM risk.secreta password=abc"))
    from app.modulos.auth.deps import usuario_actual
    from app.modulos.auth.schemas import Usuario
    app.dependency_overrides[usuario_actual] = lambda: Usuario(id=1, email="a@b.pe", nombre="A", rol="admin")
    r = cl.get("/alertas")
    app.dependency_overrides.clear()
    alertas_repo.ultima_corrida = original
    check(r.status_code == 500 and r.json() == {"detail": "Error interno"} and "risk.secreta" not in r.text
          and r.headers.get("cache-control") == "no-store", "500 sin SQL ni detalles internos", r.text)

print(f"\n{ok} comprobaciones de fugas OK")

from app.core.config import Settings  # noqa: E402

try:
    Settings(cors_origins="*")
    print("FALLA: aceptó CORS *")
    sys.exit(1)
except Exception as e:
    print("ok   CORS_ORIGINS='*' rechazado al arrancar")
