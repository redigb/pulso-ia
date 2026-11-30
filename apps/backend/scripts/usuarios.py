"""Cuentas por consola: SOLO para crear el primer admin al desplegar y para emergencias.
El día a día se hace desde el panel (módulo usuarios: alta por invitación). Usa DATABASE_URL del .env.

    python -m scripts.usuarios crear --email ana@empresa.pe --nombre "Ana Pérez" --rol analista
    python -m scripts.usuarios clave --email ana@empresa.pe          # nueva contraseña + desbloqueo
    python -m scripts.usuarios desactivar --email ana@empresa.pe     # baja + cierra sus sesiones
    python -m scripts.usuarios demo                                  # claves para los usuarios del seed

Si no se pasa --password, se genera una aleatoria y se muestra UNA sola vez.
"""

import argparse
import secrets
import sys

import psycopg
from psycopg.rows import dict_row

from app.core.config import get_settings
from app.core.security import hash_password
from app.modulos.auth import repo

ROLES = ("admin", "supervisor", "analista")
USUARIOS_DEMO = ["admin@demo.local", "supervisor@demo.local", "analista@demo.local"]
LARGO_MINIMO = 10


def _clave(password: str | None) -> str:
    if password is None:
        return secrets.token_urlsafe(12)
    if len(password) < LARGO_MINIMO:
        sys.exit(f"La contraseña debe tener al menos {LARGO_MINIMO} caracteres")
    return password


def _nueva_clave(conn, email: str, password: str | None) -> tuple[str, str]:
    """Cambia la clave, desbloquea y cierra las sesiones abiertas."""
    clave = _clave(password)
    usuario_id = repo.cambiar_password(conn, email, hash_password(clave))
    if usuario_id is None:
        sys.exit(f"No existe el usuario {email}")
    repo.revocar_sesiones_de_usuario(conn, usuario_id)
    return email, clave


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("crear")
    c.add_argument("--email", required=True)
    c.add_argument("--nombre", required=True)
    c.add_argument("--rol", required=True, choices=ROLES)
    c.add_argument("--password")
    k = sub.add_parser("clave")
    k.add_argument("--email", required=True)
    k.add_argument("--password")
    d = sub.add_parser("desactivar")
    d.add_argument("--email", required=True)
    sub.add_parser("demo")
    a = p.parse_args()
    email = getattr(a, "email", "").strip().lower()

    with psycopg.connect(get_settings().database_url, row_factory=dict_row) as conn:
        if a.cmd == "crear":
            clave = _clave(a.password)
            repo.crear_usuario(conn, email, a.nombre, hash_password(clave), a.rol)
            resultados = [(email, clave)]
        elif a.cmd == "clave":
            resultados = [_nueva_clave(conn, email, a.password)]
        elif a.cmd == "desactivar":
            usuario_id = repo.desactivar(conn, email)
            if usuario_id is None:
                sys.exit(f"No existe el usuario {email}")
            repo.revocar_sesiones_de_usuario(conn, usuario_id)
            repo.anular_invitaciones(conn, usuario_id)
            print(f"Desactivado {email}")
            return
        else:  # demo
            existentes = repo.emails_existentes(conn, USUARIOS_DEMO)
            if not existentes:
                sys.exit("No hay usuarios demo: aplica primero db/seeds/001_demo.sql")
            resultados = [_nueva_clave(conn, e, None) for e in USUARIOS_DEMO if e in existentes]

    print("\nGuarda estas credenciales ahora; no se vuelven a mostrar:\n")
    for email, clave in resultados:
        print(f"  {email:<28} {clave}")
    print()


if __name__ == "__main__":
    main()
