"""Une la salida del modelo (L4, L5) con la política activa (reglas Lego, Y4) para armar la
lista semanal (Renzo) y la ficha por contrato."""

from collections import Counter
from dataclasses import dataclass, field

from psycopg import Connection

from app.core.errores import NoEncontrado
from app.modulos.alertas import repo, zonas
from app.modulos.gestiones import repo as gestiones_repo
from app.modulos.politicas import repo as politicas_repo
from app.modulos.politicas.reglas import Regla, aplicar


@dataclass
class Priorizacion:
    corrida: dict
    politica: dict
    filas: list[dict]  # ordenadas por rank, con puntaje, reglas_aplicadas y priorizada
    zonas_visibles: Counter = field(default_factory=Counter)  # zona → contratos (solo las ≥ mínimo)

    def resumen(self) -> dict:
        return {
            "run_id": self.corrida["run_id"],
            "cutoff_at": self.corrida["cutoff_at"],
            "politica": self.politica,
            "total": len(self.filas),
            "priorizadas": sum(f["priorizada"] for f in self.filas),
        }

    def codigos_priorizados(self) -> set[str]:
        return {f["client_code"] for f in self.filas if f["priorizada"]}


def cortes(conn: Connection) -> list[dict]:
    return repo.cortes(conn)


def corrida_vigente(conn: Connection, run_id: int | None = None) -> dict:
    """La corrida pedida o, si no se indica, la última de inferencia terminada con éxito."""
    fila = repo.ultima_corrida(conn) if run_id is None else repo.corrida(conn, run_id)
    if fila is None:
        raise NoEncontrado("Corrida no encontrada" if run_id else "Todavía no hay corridas del modelo")
    return fila


def priorizar(
    conn: Connection, run_id: int | None = None, reglas: list[Regla] | None = None, ratio: float | None = None
) -> Priorizacion:
    """Aplica a una corrida las reglas de la versión ACTIVA de su política, así un cambio en el
    panel se ve al instante sin volver a correr el modelo. Con `reglas`/`ratio` se simula."""
    corrida = corrida_vigente(conn, run_id)
    politica = politicas_repo.activa_de_la_misma_politica(conn, corrida["policy_version_id"])
    filas = aplicar(
        repo.alertas_de_corrida(conn, corrida["run_id"]),
        reglas if reglas is not None else [Regla(**r) for r in politica["rules"]],
        ratio if ratio is not None else float(politica["prioritization_ratio"]),
        politica["rounding_rule"],
    )
    return Priorizacion(corrida, politica, filas, zonas.ocultar_zonas_pequenas(filas))


def listar(
    conn: Connection,
    run_id: int | None,
    solo_priorizadas: bool,
    estado_senal: str | None,
    buscar: str | None,
    limite: int,
    offset: int,
    zona_id: str | None = None,
) -> dict:
    p = priorizar(conn, run_id)
    filas = p.filas
    if solo_priorizadas:
        filas = [f for f in filas if f["priorizada"]]
    if estado_senal:
        filas = [f for f in filas if f["estado_senal"] == estado_senal]
    if zona_id:  # al tocar un círculo del mapa
        filas = [f for f in filas if f["zona_id"] == zona_id]
    if buscar:
        q = buscar.strip().upper()
        filas = [f for f in filas if q in f["client_code"] or q in f["vehicle_code"]]
    return {**p.resumen(), "filtradas": len(filas), "items": filas[offset : offset + limite]}


def simular(conn: Connection, run_id: int | None, reglas: list[Regla], ratio: float | None) -> dict:
    """Vista previa de unas reglas sin guardarlas: qué contratos entran y salen de la lista."""
    actual = priorizar(conn, run_id)
    nueva = priorizar(conn, actual.corrida["run_id"], reglas, ratio)
    antes, despues = actual.codigos_priorizados(), nueva.codigos_priorizados()
    return {
        **nueva.resumen(),
        "entran": sorted(despues - antes),
        "salen": sorted(antes - despues),
        "items": [f for f in nueva.filas if f["priorizada"]],
    }


def ficha(conn: Connection, client_code: str, run_id: int | None) -> dict:
    client_code = client_code.upper()
    contrato = repo.contrato(conn, client_code)
    if contrato is None:
        raise NoEncontrado("Contrato no encontrado")
    p = priorizar(conn, run_id)
    historial = repo.historial_de_contrato(conn, client_code)
    for h in historial:  # misma regla de privacidad que la lista
        if h["zona_id"] not in p.zonas_visibles:
            h["zona_id"] = None
    corte = p.corrida["cutoff_at"]
    hasta_gps = repo.fin_gps(conn, corte)
    return {
        "contrato": contrato,
        "corrida": p.resumen(),
        "alerta": next((f for f in p.filas if f["client_code"] == client_code), None),
        "historial": historial,
        "cuotas": repo.cuotas_recientes(conn, client_code),
        "gestiones": gestiones_repo.listar_de_contrato(conn, client_code),
        "gps": repo.indicadores_gps(conn, contrato["vehicle_code"], hasta_gps),
        "serie_gps": repo.serie_gps(conn, contrato["vehicle_code"], hasta_gps),
    }


def _estado_pago(c: dict) -> str:
    if c["payment_count"] is None:
        return "sin_dato"  # la cuota aún no aparece en el Excel cargado
    if c["completed_date"] is not None:
        return "pagada_con_atraso" if (c["delay_days"] or 0) >= 7 else "pagada_a_tiempo"
    return "pago_parcial" if c["payment_count"] > 0 else "sin_pago"


def cuotas(
    conn: Connection,
    run_id: int | None,
    solo_priorizadas: bool,
    solo_al_dia: bool,
    desde,
    hasta,
    buscar: str | None,
    limite: int,
    offset: int,
) -> dict:
    """Entregable 2: qué cuota va a fallar y cuándo. Los totales son de toda la corrida; los
    filtros solo recortan `items`."""
    corrida = repo.ultima_corrida_cuotas(conn, run_id)
    if corrida is None:
        raise NoEncontrado(
            "Corrida no encontrada" if run_id else "Todavía no hay predicciones por cuota"
        )
    filas = repo.cuotas_de_corrida(conn, corrida["run_id"])
    for f in filas:
        f["estado_pago"] = _estado_pago(f)

    por_dia: dict = {}
    for f in filas:
        d = por_dia.setdefault(f["due_date"], {"fecha": f["due_date"], "cuotas": 0, "priorizadas": 0})
        d["cuotas"] += 1
        d["priorizadas"] += f["is_prioritized"]

    vista = filas
    if solo_priorizadas:
        vista = [f for f in vista if f["is_prioritized"]]
    if solo_al_dia:
        vista = [f for f in vista if not f["en_mora"]]
    if desde:
        vista = [f for f in vista if f["due_date"] >= desde]
    if hasta:
        vista = [f for f in vista if f["due_date"] <= hasta]
    if buscar:
        q = buscar.strip().upper()
        vista = [f for f in vista if q in f["client_code"] or q in f["vehicle_code"]]

    return {
        **corrida,
        "total": len(filas),
        "priorizadas": sum(f["is_prioritized"] for f in filas),
        "al_dia": sum(not f["en_mora"] for f in filas),
        "por_dia": [por_dia[k] for k in sorted(por_dia)],
        "filtradas": len(vista),
        "items": vista[offset : offset + limite],
    }


def mapa(conn: Connection, run_id: int | None) -> dict:
    """Círculos por zona diurna para la vista de mapa. Sin posiciones individuales."""
    p = priorizar(conn, run_id)
    return {
        "run_id": p.corrida["run_id"],
        "cutoff_at": p.corrida["cutoff_at"],
        **zonas.resumen_por_zona(p.filas, p.zonas_visibles),
    }
