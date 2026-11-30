"""SQL de la administración de cuentas. Crear usuarios y sesiones vive en auth/repo.py."""

from psycopg import Connection

# Sin peticiones en este tiempo, el usuario deja de figurar "en línea".
MINUTOS_EN_LINEA = 5

_USUARIO_ADMIN = f"""
    SELECT u.id, u.email, u.nombre, r.codigo AS rol, u.ultimo_login, u.creado_en,
           a.ultima_actividad, host(a.ultima_ip) AS ultima_ip,
           coalesce(u.activo AND a.ultima_actividad > now() - interval '{MINUTOS_EN_LINEA} minutes'
                    AND a.ultima_actividad >= coalesce(u.sesiones_cerradas_en, '-infinity'), false)
               AS en_linea,
           CASE WHEN NOT u.activo                    THEN 'desactivado'
                WHEN left(u.password_hash, 1) = '!'  THEN 'pendiente'
                WHEN u.bloqueado_hasta > now()       THEN 'bloqueado'
                ELSE 'activo' END AS estado,
           (SELECT i.expira_en FROM invitaciones i
            WHERE i.usuario_id = u.id AND i.usado_en IS NULL AND i.anulado_en IS NULL) AS invitacion_vence
    FROM usuarios u
    JOIN roles r ON r.id = u.rol_id
    LEFT JOIN actividad_usuarios a ON a.usuario_id = u.id"""


def listar(conn: Connection) -> list[dict]:
    return conn.execute(_USUARIO_ADMIN + " ORDER BY u.activo DESC, r.id, u.nombre").fetchall()


def obtener(conn: Connection, usuario_id: int) -> dict | None:
    return conn.execute(_USUARIO_ADMIN + " WHERE u.id = %s", (usuario_id,)).fetchone()


def accesos(conn: Connection, usuario_id: int, limite: int) -> list[dict]:
    return conn.execute(
        """SELECT creado_en, resultado, host(ip) AS ip, user_agent
           FROM accesos WHERE usuario_id = %s
           ORDER BY creado_en DESC, id DESC LIMIT %s""",
        (usuario_id, limite),
    ).fetchall()


def actualizar(conn: Connection, usuario_id: int, nombre: str | None, rol: str | None, activo: bool | None) -> bool:
    """Solo cambia los campos que no son None. Devuelve False si el usuario no existe."""
    fila = conn.execute(
        """UPDATE usuarios SET
             nombre = coalesce(%(nombre)s, nombre),
             rol_id = coalesce((SELECT id FROM roles WHERE codigo = %(rol)s), rol_id),
             activo = coalesce(%(activo)s, activo)
           WHERE id = %(id)s
           RETURNING id""",
        {"nombre": nombre, "rol": rol, "activo": activo, "id": usuario_id},
    ).fetchone()
    return fila is not None
