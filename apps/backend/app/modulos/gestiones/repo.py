"""SQL de cobranza.gestiones, cobranza.acuerdos y cobranza.soportes_tecnicos."""

from datetime import date

from psycopg import Connection

from app.modulos.gestiones.schemas import AcuerdoIn


# --- gestiones -----------------------------------------------------------------------

def insertar_gestion(
    conn: Connection, client_code: str, prediction_id: int | None, usuario_id: int,
    canal: str, resultado: str, comentario: str | None,
) -> dict:
    """Lanza psycopg.errors.ForeignKeyViolation si prediction_id es de otro contrato."""
    return conn.execute(
        """INSERT INTO cobranza.gestiones
               (client_code, prediction_id, usuario_id, canal, resultado, comentario)
           VALUES (%s, %s, %s, %s, %s, %s)
           RETURNING id, client_code, prediction_id, canal, resultado, comentario, creado_en""",
        (client_code, prediction_id, usuario_id, canal, resultado, comentario),
    ).fetchone()


def listar_de_contrato(conn: Connection, client_code: str, limite: int = 50) -> list[dict]:
    """Historial de la ficha, cada gestión con su acuerdo y su soporte (si tiene)."""
    return conn.execute(
        """SELECT g.id, g.client_code, g.prediction_id, g.canal, g.resultado, g.comentario,
                  g.creado_en, u.nombre AS gestor,
                  CASE WHEN a.id IS NULL THEN NULL ELSE jsonb_build_object(
                      'id', a.id, 'tipo', a.tipo, 'monto', a.monto,
                      'fecha_compromiso', a.fecha_compromiso, 'fecha_seguimiento', a.fecha_seguimiento,
                      'estado', a.estado, 'detalle', a.detalle) END AS acuerdo,
                  CASE WHEN s.id IS NULL THEN NULL ELSE jsonb_build_object(
                      'id', s.id, 'descripcion', s.descripcion, 'estado', s.estado,
                      'creado_en', s.creado_en, 'resuelto_en', s.resuelto_en) END AS soporte
           FROM cobranza.gestiones g
           JOIN usuarios u ON u.id = g.usuario_id
           LEFT JOIN cobranza.acuerdos a ON a.gestion_id = g.id
           LEFT JOIN cobranza.soportes_tecnicos s ON s.gestion_id = g.id
           WHERE g.client_code = %s
           ORDER BY g.creado_en DESC, g.id DESC
           LIMIT %s""",
        (client_code, limite),
    ).fetchall()


# --- acuerdos ------------------------------------------------------------------------

def insertar_acuerdo(conn: Connection, gestion_id: int, client_code: str, a: AcuerdoIn) -> dict:
    return conn.execute(
        """INSERT INTO cobranza.acuerdos
               (gestion_id, client_code, tipo, monto, fecha_compromiso, fecha_seguimiento, detalle)
           VALUES (%s, %s, %s, %s, %s, %s, %s)
           RETURNING id, tipo, monto, fecha_compromiso, fecha_seguimiento, estado, detalle""",
        (gestion_id, client_code, a.tipo, a.monto, a.fecha_compromiso, a.fecha_seguimiento, a.detalle),
    ).fetchone()


def autor_del_acuerdo(conn: Connection, acuerdo_id: int) -> int | None:
    """usuario_id de la gestión que originó el acuerdo (bloquea la fila para editarla)."""
    fila = conn.execute(
        """SELECT g.usuario_id FROM cobranza.acuerdos a
           JOIN cobranza.gestiones g ON g.id = a.gestion_id
           WHERE a.id = %s FOR UPDATE OF a""",
        (acuerdo_id,),
    ).fetchone()
    return fila["usuario_id"] if fila else None


def actualizar_acuerdo(
    conn: Connection, acuerdo_id: int, estado: str | None, fecha_seguimiento: date | None, detalle: str | None
) -> dict:
    """Solo cambia los campos que llegan con valor."""
    return conn.execute(
        """UPDATE cobranza.acuerdos SET
               estado            = COALESCE(%s, estado),
               fecha_seguimiento = COALESCE(%s, fecha_seguimiento),
               detalle           = COALESCE(%s, detalle)
           WHERE id = %s
           RETURNING id, client_code, tipo, monto, fecha_compromiso, fecha_seguimiento, estado,
                     detalle, actualizado_en""",
        (estado, fecha_seguimiento, detalle, acuerdo_id),
    ).fetchone()


def seguimientos_pendientes(
    conn: Connection, hoy: date, desde: date, hasta: date, incluir_vencidos: bool, solo_usuario_id: int | None
) -> list[dict]:
    """Acuerdos pendientes con seguimiento en [desde, hasta], más los vencidos si se piden."""
    return conn.execute(
        """SELECT a.id, a.client_code, c.vehicle_code, a.tipo, a.monto, a.fecha_compromiso,
                  a.fecha_seguimiento, a.fecha_seguimiento < %(hoy)s AS vencido, a.detalle,
                  g.id AS gestion_id, u.nombre AS gestor
           FROM cobranza.acuerdos a
           JOIN cobranza.gestiones g ON g.id = a.gestion_id
           JOIN usuarios u ON u.id = g.usuario_id
           JOIN risk.contracts c ON c.client_code = a.client_code
           WHERE a.estado = 'pendiente'
             AND a.fecha_seguimiento <= %(hasta)s
             AND (a.fecha_seguimiento >= %(desde)s OR (%(vencidos)s AND a.fecha_seguimiento < %(hoy)s))
             AND (%(uid)s::bigint IS NULL OR g.usuario_id = %(uid)s)
           ORDER BY a.fecha_seguimiento, a.id""",
        {"hoy": hoy, "desde": desde, "hasta": hasta, "vencidos": incluir_vencidos, "uid": solo_usuario_id},
    ).fetchall()


# --- soportes técnicos ---------------------------------------------------------------

def insertar_soporte(conn: Connection, gestion_id: int, client_code: str, descripcion: str) -> dict:
    return conn.execute(
        """INSERT INTO cobranza.soportes_tecnicos (gestion_id, client_code, descripcion)
           VALUES (%s, %s, %s)
           RETURNING id, descripcion, estado, creado_en, resuelto_en""",
        (gestion_id, client_code, descripcion),
    ).fetchone()


def autor_del_soporte(conn: Connection, soporte_id: int) -> int | None:
    fila = conn.execute(
        """SELECT g.usuario_id FROM cobranza.soportes_tecnicos s
           JOIN cobranza.gestiones g ON g.id = s.gestion_id
           WHERE s.id = %s FOR UPDATE OF s""",
        (soporte_id,),
    ).fetchone()
    return fila["usuario_id"] if fila else None


def actualizar_soporte(conn: Connection, soporte_id: int, estado: str) -> dict:
    """resuelto_en se fija al resolver y se limpia si vuelve a abrirse."""
    return conn.execute(
        """UPDATE cobranza.soportes_tecnicos SET
               estado      = %(estado)s,
               resuelto_en = CASE WHEN %(estado)s = 'resuelto' THEN COALESCE(resuelto_en, now()) END
           WHERE id = %(id)s
           RETURNING id, client_code, descripcion, estado, creado_en, resuelto_en, actualizado_en""",
        {"estado": estado, "id": soporte_id},
    ).fetchone()
