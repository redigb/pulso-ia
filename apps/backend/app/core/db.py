from collections.abc import Iterator
from datetime import date
from typing import Annotated

from fastapi import Depends
from psycopg import Connection
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

_pool: ConnectionPool | None = None


def abrir_pool(database_url: str) -> None:
    global _pool
    _pool = ConnectionPool(
        database_url,
        min_size=1,
        max_size=10,
        kwargs={"row_factory": dict_row},
        open=True,
    )


def cerrar_pool() -> None:
    if _pool is not None:
        _pool.close()


def get_conn() -> Iterator[Connection]:
    """Una conexión por petición. Hace COMMIT al terminar bien y ROLLBACK si hay excepción,
    así que lo que deba persistir antes de lanzar un error necesita conn.commit() explícito."""
    assert _pool is not None, "pool no inicializado"
    with _pool.connection() as conn:
        yield conn


Conn = Annotated[Connection, Depends(get_conn)]


def hoy_lima(conn: Connection) -> date:
    """Fecha de hoy en Lima según la BD (Windows no trae la base de zonas horarias)."""
    return conn.execute("SELECT (now() AT TIME ZONE 'America/Lima')::date AS hoy").fetchone()["hoy"]
