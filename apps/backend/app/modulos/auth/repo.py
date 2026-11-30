"""SQL de usuarios y sesiones (tablas public.usuarios, public.roles, public.sesiones)."""

from datetime import timedelta

from psycopg import Connection

_USUARIO = """SELECT u.id, u.email, u.nombre, r.codigo AS rol
              FROM usuarios u JOIN roles r ON r.id = u.rol_id"""


# --- usuarios ------------------------------------------------------------------

def buscar_para_login(conn: Connection, email: str) -> dict | None:
    """Bloquea la fila para que dos logins simultáneos no pisen el contador de intentos."""
    return conn.execute(
        """SELECT u.id, u.email, u.nombre, u.password_hash, u.activo,
                  coalesce(u.bloqueado_hasta > now(), false) AS bloqueado, r.codigo AS rol
           FROM usuarios u JOIN roles r ON r.id = u.rol_id
           WHERE u.email = %s
           FOR UPDATE OF u""",
        (email,),
    ).fetchone()


def buscar_activo(conn: Connection, usuario_id: int) -> dict | None:
    return conn.execute(f"{_USUARIO} WHERE u.id = %s AND u.activo", (usuario_id,)).fetchone()


def registrar_intento_fallido(conn: Connection, usuario_id: int, maximo: int, minutos_bloqueo: int) -> None:
    """Suma un intento; al llegar al máximo bloquea y reinicia el contador para el siguiente ciclo."""
    conn.execute(
        """UPDATE usuarios SET
             intentos_fallidos = CASE WHEN intentos_fallidos + 1 >= %(max)s THEN 0
                                      ELSE intentos_fallidos + 1 END,
             bloqueado_hasta   = CASE WHEN intentos_fallidos + 1 >= %(max)s
                                      THEN now() + make_interval(mins => %(min)s)
                                      ELSE bloqueado_hasta END
           WHERE id = %(id)s""",
        {"max": maximo, "min": minutos_bloqueo, "id": usuario_id},
    )


def registrar_login_exitoso(conn: Connection, usuario_id: int) -> None:
    conn.execute(
        """UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_login = now()
           WHERE id = %s""",
        (usuario_id,),
    )


def crear_usuario(conn: Connection, email: str, nombre: str, password_hash: str, rol: str) -> int:
    return conn.execute(
        """INSERT INTO usuarios (email, nombre, password_hash, rol_id)
           VALUES (%s, %s, %s, (SELECT id FROM roles WHERE codigo = %s))
           RETURNING id""",
        (email, nombre, password_hash, rol),
    ).fetchone()["id"]


def cambiar_password(conn: Connection, email: str, password_hash: str) -> int | None:
    """Cambia la clave y desbloquea. Devuelve el id, o None si el email no existe."""
    fila = conn.execute(
        """UPDATE usuarios SET password_hash = %s, intentos_fallidos = 0, bloqueado_hasta = NULL
           WHERE email = %s RETURNING id""",
        (password_hash, email),
    ).fetchone()
    return fila["id"] if fila else None


def desactivar(conn: Connection, email: str) -> int | None:
    fila = conn.execute("UPDATE usuarios SET activo = false WHERE email = %s RETURNING id", (email,)).fetchone()
    return fila["id"] if fila else None


def emails_existentes(conn: Connection, emails: list[str]) -> set[str]:
    filas = conn.execute("SELECT email FROM usuarios WHERE email = ANY(%s)", (emails,)).fetchall()
    return {f["email"] for f in filas}


# --- sesiones (un refresh token por fila; solo se guarda su hash) -----------------

def crear_sesion(
    conn: Connection, usuario_id: int, token_hash: str, dias: int, ip: str | None, user_agent: str | None
) -> None:
    conn.execute(
        """INSERT INTO sesiones (usuario_id, refresh_token_hash, expira_en, ip, user_agent)
           VALUES (%s, %s, now() + %s, %s, %s)""",
        (usuario_id, token_hash, timedelta(days=dias), ip, user_agent),
    )


def buscar_sesion_vigente(conn: Connection, token_hash: str) -> dict | None:
    """Sesión no revocada ni vencida, con su usuario. Bloquea la fila para la rotación."""
    return conn.execute(
        """SELECT s.id AS sesion_id, u.id, u.email, u.nombre, u.activo, r.codigo AS rol
           FROM sesiones s
           JOIN usuarios u ON u.id = s.usuario_id
           JOIN roles r ON r.id = u.rol_id
           WHERE s.refresh_token_hash = %s AND s.revocado_en IS NULL AND s.expira_en > now()
           FOR UPDATE OF s""",
        (token_hash,),
    ).fetchone()


def revocar_sesion(conn: Connection, sesion_id: str) -> None:
    conn.execute("UPDATE sesiones SET revocado_en = now() WHERE id = %s", (sesion_id,))


def revocar_sesion_por_token(conn: Connection, token_hash: str) -> None:
    conn.execute(
        "UPDATE sesiones SET revocado_en = now() WHERE refresh_token_hash = %s AND revocado_en IS NULL",
        (token_hash,),
    )


def revocar_sesiones_de_usuario(conn: Connection, usuario_id: int) -> None:
    conn.execute(
        "UPDATE sesiones SET revocado_en = now() WHERE usuario_id = %s AND revocado_en IS NULL",
        (usuario_id,),
    )
