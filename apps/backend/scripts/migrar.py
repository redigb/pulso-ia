"""Aplica las migraciones pendientes de db/migrations (y, si se pide, los seeds de demo).

Lleva el registro en public.migraciones_aplicadas, así cada deploy aplica solo lo nuevo.
Se corre con el usuario DUEÑO de la base (no con el de la API):

    python -m scripts.migrar                            # migraciones pendientes
    python -m scripts.migrar --seed-demo                # + datos ficticios de db/seeds (una vez)
    python -m scripts.migrar --rol-api pulso_api        # + crea/actualiza el usuario de la API
                                                        #   (clave en la variable API_DB_PASSWORD)
    python -m scripts.migrar --marcar-aplicadas         # base creada con docker-init.sh: registra
                                                        #   lo existente sin volver a correrlo

Usa DATABASE_URL (o --database-url).
"""

import argparse
import os
import sys
from pathlib import Path

import psycopg
from psycopg import sql

DB = Path(__file__).resolve().parents[1] / "db"
ESQUEMAS_API = ("public", "risk", "cobranza")


def _pendientes(conn, carpeta: str) -> list[Path]:
    hechas = {f[0] for f in conn.execute("SELECT nombre FROM migraciones_aplicadas").fetchall()}
    return [f for f in sorted((DB / carpeta).glob("*.sql")) if f"{carpeta}/{f.name}" not in hechas]


def _aplicar(conn, carpeta: str, solo_marcar: bool) -> None:
    for f in _pendientes(conn, carpeta):
        if not solo_marcar:
            print(f"== {carpeta}/{f.name}")
            conn.execute(f.read_text(encoding="utf-8"))  # cada archivo trae su BEGIN/COMMIT
        conn.execute("INSERT INTO migraciones_aplicadas (nombre) VALUES (%s)", (f"{carpeta}/{f.name}",))


def _rol_api(conn, rol: str) -> None:
    """Usuario con el mínimo necesario: leer y escribir datos, sin borrar ni cambiar el esquema."""
    clave = os.environ.get("API_DB_PASSWORD", "")
    if len(clave) < 24:
        sys.exit("API_DB_PASSWORD debe tener al menos 24 caracteres")
    r = sql.Identifier(rol)
    existe = conn.execute("SELECT 1 FROM pg_roles WHERE rolname = %s", (rol,)).fetchone()
    accion = "ALTER" if existe else "CREATE"
    conn.execute(sql.SQL(accion + " ROLE {} LOGIN PASSWORD {}").format(r, sql.Literal(clave)))
    for esquema in ESQUEMAS_API:
        e = sql.Identifier(esquema)
        conn.execute(sql.SQL("GRANT USAGE ON SCHEMA {} TO {}").format(e, r))
        conn.execute(sql.SQL("GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA {} TO {}").format(e, r))
        conn.execute(sql.SQL("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA {} TO {}").format(e, r))
    # El registro de migraciones no es asunto de la API.
    conn.execute(sql.SQL("REVOKE ALL ON migraciones_aplicadas FROM {}").format(r))
    # Auditoría de firmas (008): la API solo inserta. El trigger también lo impide; esto es la 2.ª capa.
    if conn.execute("SELECT to_regclass('cobranza.web_aprobaciones') IS NOT NULL AS existe").fetchone()[0]:
        conn.execute(sql.SQL("REVOKE UPDATE ON cobranza.web_aprobaciones FROM {}").format(r))
    print(f"== usuario {rol}: SELECT/INSERT/UPDATE en {', '.join(ESQUEMAS_API)}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--database-url", default=os.environ.get("DATABASE_URL"))
    ap.add_argument("--seed-demo", action="store_true")
    ap.add_argument("--rol-api")
    ap.add_argument("--marcar-aplicadas", action="store_true")
    a = ap.parse_args()
    if not a.database_url:
        sys.exit("Falta DATABASE_URL")

    with psycopg.connect(a.database_url, autocommit=True) as conn:
        conn.execute(
            """CREATE TABLE IF NOT EXISTS migraciones_aplicadas (
                   nombre      text        PRIMARY KEY,
                   aplicada_en timestamptz NOT NULL DEFAULT now())"""
        )
        _aplicar(conn, "migrations", a.marcar_aplicadas)
        if a.seed_demo:
            _aplicar(conn, "seeds", a.marcar_aplicadas)
        if a.rol_api:
            _rol_api(conn, a.rol_api)
    print("== base al día")


if __name__ == "__main__":
    main()
