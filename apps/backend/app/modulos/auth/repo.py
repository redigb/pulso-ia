"""SQL de usuarios, sesiones e invitaciones (public.usuarios, roles, sesiones, invitaciones)."""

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
    """Usuario activo + desde cuándo valen sus tokens (epoch en milisegundos, o None)."""
    return conn.execute(
        """SELECT u.id, u.email, u.nombre, r.codigo AS rol,
                  (extract(epoch FROM u.sesiones_cerradas_en) * 1000)::bigint AS tokens_validos_desde_ms
           FROM usuarios u JOIN roles r ON r.id = u.rol_id
           WHERE u.id = %s AND u.activo""",
        (usuario_id,),
    ).fetchone()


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
    """Cierra TODAS sus sesiones al instante: revoca los refresh tokens y marca desde cuándo los
    access tokens ya emitidos dejan de servir (ver migración 007)."""
    conn.execute(
        "UPDATE sesiones SET revocado_en = now() WHERE usuario_id = %s AND revocado_en IS NULL",
        (usuario_id,),
    )
    conn.execute(
        "UPDATE usuarios SET sesiones_cerradas_en = now() WHERE id = %s",
        (usuario_id,),
    )


def desbloquear(conn: Connection, usuario_id: int) -> bool:
    fila = conn.execute(
        "UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = %s RETURNING id",
        (usuario_id,),
    ).fetchone()
    return fila is not None


# --- invitaciones (enlace de un solo uso para elegir la clave; solo se guarda su hash) ----

def anular_invitaciones(conn: Connection, usuario_id: int) -> None:
    conn.execute(
        """UPDATE invitaciones SET anulado_en = now()
           WHERE usuario_id = %s AND usado_en IS NULL AND anulado_en IS NULL""",
        (usuario_id,),
    )


def crear_invitacion(
    conn: Connection, usuario_id: int, tipo: str, token_hash: str, horas: int, creado_por: int | None
):
    """Devuelve la fecha de vencimiento."""
    return conn.execute(
        """INSERT INTO invitaciones (usuario_id, tipo, token_hash, expira_en, creado_por)
           VALUES (%s, %s, %s, now() + make_interval(hours => %s), %s)
           RETURNING expira_en""",
        (usuario_id, tipo, token_hash, horas, creado_por),
    ).fetchone()["expira_en"]


_INVITACION_VIGENTE = """SELECT i.id, i.tipo, i.expira_en, u.id AS usuario_id, u.email, u.nombre,
                                r.codigo AS rol
                         FROM invitaciones i
                         JOIN usuarios u ON u.id = i.usuario_id
                         JOIN roles r ON r.id = u.rol_id
                         WHERE i.token_hash = %s AND i.usado_en IS NULL AND i.anulado_en IS NULL
                           AND i.expira_en > now() AND u.activo"""


def buscar_invitacion_vigente(conn: Connection, token_hash: str) -> dict | None:
    return conn.execute(_INVITACION_VIGENTE, (token_hash,)).fetchone()


def tomar_invitacion_vigente(conn: Connection, token_hash: str) -> dict | None:
    """Igual, pero bloquea la fila: dos activaciones simultáneas no pueden usar el mismo enlace."""
    return conn.execute(_INVITACION_VIGENTE + " FOR UPDATE OF i", (token_hash,)).fetchone()


def marcar_invitacion_usada(conn: Connection, invitacion_id: int) -> None:
    conn.execute("UPDATE invitaciones SET usado_en = now() WHERE id = %s", (invitacion_id,))


def fijar_password(conn: Connection, usuario_id: int, password_hash: str) -> None:
    """Nueva clave (o PASSWORD_PENDIENTE para anularla); desbloquea la cuenta."""
    conn.execute(
        """UPDATE usuarios SET password_hash = %s, intentos_fallidos = 0, bloqueado_hasta = NULL
           WHERE id = %s""",
        (password_hash, usuario_id),
    )


# --- control de usuarios (lo ve el admin en el módulo usuarios) ----------------------

def registrar_actividad(conn: Connection, usuario_id: int, ip: str | None) -> None:
    """Última petición del usuario. Escribe como máximo una vez por minuto, o si cambió la IP."""
    conn.execute(
        """INSERT INTO actividad_usuarios (usuario_id, ultima_actividad, ultima_ip)
           VALUES (%s, now(), %s)
           ON CONFLICT (usuario_id) DO UPDATE
             SET ultima_actividad = now(), ultima_ip = EXCLUDED.ultima_ip
           WHERE actividad_usuarios.ultima_actividad < now() - interval '1 minute'
              OR actividad_usuarios.ultima_ip IS DISTINCT FROM EXCLUDED.ultima_ip""",
        (usuario_id, ip),
    )


def registrar_acceso(
    conn: Connection, usuario_id: int, resultado: str, ip: str | None, user_agent: str | None
) -> None:
    conn.execute(
        "INSERT INTO accesos (usuario_id, resultado, ip, user_agent) VALUES (%s, %s, %s, %s)",
        (usuario_id, resultado, ip, user_agent),
    )
