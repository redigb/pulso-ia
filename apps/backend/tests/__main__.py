"""Pruebas de punta a punta de la API. Necesitan una base VACÍA con migraciones + seeds de demo:

    python -m scripts.migrar --seed-demo      # con DATABASE_URL apuntando a una base de prueba
    python -m tests                           # corre las cinco suites en orden

Variables: DATABASE_URL, JWT_SECRET (32+ caracteres) y COOKIE_SECURE=false.
Ensucian la base (crean usuarios, gestiones…): nunca correrlas contra datos reales.
"""
import runpy
import sys

for suite in ("tests.flujo", "tests.fugas", "tests.control_usuarios", "tests.web", "tests.asistente"):
    print(f"\n######## {suite}")
    try:
        runpy.run_module(suite, run_name="__main__")
    except SystemExit as e:
        if e.code not in (None, 0):
            sys.exit(e.code)
print("\nTodas las suites OK")
