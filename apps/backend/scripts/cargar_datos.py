"""Carga los datos reales del reto en el esquema risk. Se puede correr varias veces sin duplicar.

    python -m scripts.cargar_datos contratos            # Excel → risk.contracts + risk.installments
    python -m scripts.cargar_datos gps                  # ml/data/raw/gps → gps_ingestion_runs, gps_daily, gps_events
    python -m scripts.cargar_datos gps --rehacer        # recalcula días ya cargados (p. ej. tras cambiar el cálculo)
    ... --database-url postgresql://...                 # otra base (por defecto, DATABASE_URL del .env)

Privacidad (los datos prohíben reconstruir domicilios o rutinas):
  · No se guardan coordenadas, direcciones ni nombres; de los eventos se descarta toda clave
    con lat/lng/dirección.
  · De la ubicación solo queda la zona diurna: la celda de 0.1° (~11 km) más frecuente entre
    06:00 y 20:00 de Lima (ver db/migrations/004_zona_diurna.sql).
"""

import argparse
import gzip
import hashlib
import json
import math
import re
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path

import openpyxl
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

RAIZ = Path(__file__).resolve().parents[3]
EXCEL = RAIZ / "ml/data/millennium-cuotas-y-pagos-1nov.xlsx"
GPS = RAIZ / "ml/data/raw/gps"
CORTE_EXCEL = date(2026, 11, 1)
VERSION_AGREGADO = "v1"
LIMA = timezone(timedelta(hours=-5))  # Perú no usa horario de verano

CELDA_GRADOS = 0.1
HORA_DIA_DESDE, HORA_DIA_HASTA = 6, 20
HUECO_MAX_ENCENDIDO = timedelta(minutes=5)  # no se suman minutos de encendido a través de huecos de señal
CLAVES_PROHIBIDAS = re.compile(r"lat|lng|lon|address|direcc|driver|name|nombre", re.I)


# =====================================================================================
# Contratos y cuotas (Excel)
# =====================================================================================

def _fecha(v) -> date | None:
    """El Excel usa textos como 'Sin pagos al 1 nov' o 'No completada al 1 nov' para "no hay"."""
    return v.date() if isinstance(v, datetime) else None


def cargar_contratos(conn) -> None:
    hoja = openpyxl.load_workbook(EXCEL, read_only=True, data_only=True)["Cuotas y pagos"]
    filas = hoja.iter_rows(values_only=True)
    cab = list(next(filas))
    col = {nombre: cab.index(nombre) for nombre in (
        "Código de cliente", "Código de unidad (API)", "N° de cuota", "Fecha esperada de pago",
        "N° de pagos", "Fecha del primer pago", "Fecha en que se completó", "Comentario")}

    contratos, cuotas = {}, []
    for f in filas:
        if not f or not f[col["Código de cliente"]]:
            continue
        cliente, unidad = str(f[col["Código de cliente"]]).strip(), str(f[col["Código de unidad (API)"]]).strip()
        contratos[cliente] = unidad
        cuotas.append((
            cliente,
            int(f[col["N° de cuota"]]),
            _fecha(f[col["Fecha esperada de pago"]]),
            int(f[col["N° de pagos"]]),
            _fecha(f[col["Fecha del primer pago"]]),
            _fecha(f[col["Fecha en que se completó"]]),
            (f[col["Comentario"]] or None),
            CORTE_EXCEL,
        ))

    with conn.cursor() as cur:
        cur.executemany(
            """INSERT INTO risk.contracts (client_code, vehicle_code) VALUES (%s, %s)
               ON CONFLICT (client_code) DO NOTHING""",
            list(contratos.items()),
        )
        cur.executemany(
            """INSERT INTO risk.installments (client_code, installment_number, due_date, payment_count,
                                              first_payment_date, completed_date, payment_comment, source_cutoff)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (client_code, installment_number, source_cutoff) DO UPDATE SET
                   due_date = EXCLUDED.due_date, payment_count = EXCLUDED.payment_count,
                   first_payment_date = EXCLUDED.first_payment_date, completed_date = EXCLUDED.completed_date,
                   payment_comment = EXCLUDED.payment_comment""",
            cuotas,
        )
    print(f"Contratos: {len(contratos)} | cuotas: {len(cuotas)} (corte {CORTE_EXCEL})")


# =====================================================================================
# GPS: cálculo por archivo (corre en procesos aparte; no toca la base)
# =====================================================================================

def _num(texto) -> float | None:
    m = re.search(r"-?\d+(?:\.\d+)?", str(texto or ""))
    return float(m.group()) if m else None


def _minutos(hhmmss) -> float | None:
    partes = str(hhmmss or "").split(":")
    if len(partes) != 3:
        return None
    h, m, s = (int(x) for x in partes)
    return round(h * 60 + m + s / 60, 2)


def _celda(lat: float, lng: float) -> str:
    return f"{math.floor(lat / CELDA_GRADOS)}_{math.floor(lng / CELDA_GRADOS)}"


def _limpiar(adicional: dict | None) -> dict:
    return {k: v for k, v in (adicional or {}).items() if not CLAVES_PROHIBIDAS.search(k)}


def procesar_dia(code: str, dia: date) -> dict:
    """Lee las páginas de un vehículo-día y devuelve lo que se inserta. Sin coordenadas."""
    paginas = sorted(GPS.glob(f"{code}/{dia.isoformat()}*.json.gz"), key=lambda p: p.name)
    crudos = [gzip.open(p).read() for p in paginas]
    docs = [json.loads(c) for c in crudos]
    principal = docs[0]
    historial = principal.get("historial") or {}
    stats = {s.get("key"): s.get("value") for s in historial.get("stats") or []}
    segmentos = historial.get("items") or []

    posiciones = []
    for seg in segmentos:
        for p in seg.get("positions") or []:
            try:
                t = datetime.strptime(p["t"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=LIMA)
            except (KeyError, TypeError, ValueError):
                continue
            s = p.get("sensores") or {}
            posiciones.append({
                "t": t,
                "encendido": s.get("Encendido") == "ON",
                "movimiento": s.get("Movimiento") == "ON",
                "satelites": _num(s.get("Satelites")),
                "senal": _num(s.get("Potencia Señal")),
                "voltaje": _num(s.get("Batería Ext")),
                "gnss_ok": s.get("GNSS / GPS") == "Con ubicación",
                "celda": _celda(p["lat"], p["lng"]) if p.get("lat") is not None and p.get("lng") is not None else None,
            })
    posiciones.sort(key=lambda x: x["t"])
    # Duplicados exactos de tiempo entre segmentos contiguos
    unicas = [p for i, p in enumerate(posiciones) if i == 0 or p["t"] != posiciones[i - 1]["t"]]

    inicio = datetime.combine(dia, time(0), LIMA)
    fin = inicio + timedelta(days=1)
    n = len(unicas)

    def media(campo):
        vals = [p[campo] for p in unicas if p[campo] is not None]
        return round(sum(vals) / len(vals), 3) if vals else None

    if n:
        marcas = [inicio] + [p["t"] for p in unicas] + [fin]
        hueco_max = max((b - a for a, b in zip(marcas, marcas[1:])), default=timedelta(0))
        encendido = sum(
            (min(b["t"] - a["t"], HUECO_MAX_ENCENDIDO) for a, b in zip(unicas, unicas[1:]) if a["encendido"]),
            timedelta(0),
        )
        franjas = {(p["t"].hour * 60 + p["t"].minute) // 10 for p in unicas}  # 144 franjas de 10 min
        horas = Counter(p["t"].hour for p in unicas if p["movimiento"])
        de_dia = Counter(p["celda"] for p in unicas
                         if p["celda"] and p["gnss_ok"] and HORA_DIA_DESDE <= p["t"].hour < HORA_DIA_HASTA)
        diario = {
            "ignition_minutes": round(min(1440, encendido.total_seconds() / 60), 2),
            "observed_hours": len({p["t"].hour for p in unicas}),
            "max_signal_gap_minutes": round(hueco_max.total_seconds() / 60, 2),
            "mean_signal_strength": media("senal"),
            "mean_satellites": media("satelites"),
            "gnss_valid_ratio": round(sum(p["gnss_ok"] for p in unicas) / n, 4),
            "estimated_coverage_ratio": round(len(franjas) / 144, 4),
            "external_voltage_mean": media("voltaje"),
            "hourly_activity": {f"{h:02d}": c for h, c in sorted(horas.items())},
            "zona_diurna": de_dia.most_common(1)[0][0] if de_dia else None,
        }
    else:
        diario = {"ignition_minutes": None, "observed_hours": 0, "max_signal_gap_minutes": 1440,
                  "mean_signal_strength": None, "mean_satellites": None, "gnss_valid_ratio": None,
                  "estimated_coverage_ratio": 0.0, "external_voltage_mean": None, "hourly_activity": {},
                  "zona_diurna": None}

    eventos, vistos = [], set()
    for d in docs:
        for e in (d.get("eventos") or {}).get("items") or []:
            if e.get("id") in vistos or not e.get("time"):
                continue
            vistos.add(e.get("id"))
            eventos.append({
                "id": str(e["id"]),
                "tipo": e.get("type") or "desconocido",
                "mensaje": (e.get("message") or "").strip() or None,
                "en": datetime.strptime(e["time"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc),  # UTC
                "duracion": e.get("duration_seconds"),
                "velocidad": e.get("speed"),
                "adicional": _limpiar(e.get("additional")),
            })

    msg = [(e["tipo"], (e["mensaje"] or "").lower()) for e in eventos]
    diario |= {
        "distance_km": _num(stats.get("distance")) if stats.get("distance") else (0.0 if n else None),
        "driving_minutes": min(1440, _minutos(stats.get("drive_duration")) or 0) if n else None,
        "observed_stop_minutes": min(1440, _minutos(stats.get("stop_duration")) or 0) if n else None,
        "trip_count": sum(s.get("status") == "drive" for s in segmentos) if n else None,
        "position_count": n,
        "offline_event_count": sum(t == "offline_duration" for t, _ in msg),
        "unplugged_event_count": sum("desconectad" in m or "manipulac" in m for _, m in msg),
        "gps_spike_count": sum(t == "gps_spike" for t, _ in msg),
        "battery_event_count": sum("bater" in m for _, m in msg),
        "quality_flags": {"sin_posiciones": n == 0, "posiciones_sin_ubicacion": sum(not p["gnss_ok"] for p in unicas)},
        "source_manifest": [str(p.relative_to(RAIZ)).replace("\\", "/") for p in paginas],
    }
    return {
        "code": code,
        "dia": dia,
        "inicio": inicio,
        "fin": fin,
        "desde": principal.get("desde"),
        "hasta": principal.get("hasta"),
        "paginas": len(paginas),
        "sha256": hashlib.sha256(crudos[0]).hexdigest(),
        "diario": diario,
        "eventos": eventos,
    }


def _procesar(args):
    try:
        return procesar_dia(*args), None
    except Exception as e:  # un archivo dañado no detiene la carga
        return None, f"{args[0]} {args[1]}: {type(e).__name__}: {e}"


# =====================================================================================
# GPS: escritura en la base
# =====================================================================================

def guardar_dia(conn, r: dict) -> None:
    with conn.transaction():
        conn.execute(
            "DELETE FROM risk.gps_daily WHERE vehicle_code = %s AND observation_date = %s AND aggregation_version = %s",
            (r["code"], r["dia"], VERSION_AGREGADO),
        )
        run_id = conn.execute(
            """INSERT INTO risk.gps_ingestion_runs
                   (vehicle_code, requested_from, requested_to, actual_from, actual_to, event_page,
                    has_more_events, http_status, status, position_count, event_count, raw_uri,
                    payload_sha256, completed_at)
               VALUES (%s, %s, %s, %s, %s, %s, false, 200, 'success', %s, %s, %s, %s, now())
               RETURNING ingestion_run_id""",
            (r["code"], r["inicio"], r["fin"], r["desde"], r["hasta"], r["paginas"],
             r["diario"]["position_count"], len(r["eventos"]), r["diario"]["source_manifest"][0], r["sha256"]),
        ).fetchone()["ingestion_run_id"]

        with conn.cursor() as cur:
            cur.executemany(
                """INSERT INTO risk.gps_events
                       (vehicle_code, source_event_id, dedup_key, event_type, event_subtype, occurred_at,
                        duration_seconds, speed_kmh, additional_data, ingestion_run_id)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (vehicle_code, dedup_key) DO NOTHING""",
                [(r["code"], e["id"], e["id"], e["tipo"], e["mensaje"], e["en"], e["duracion"],
                  e["velocidad"], Jsonb(e["adicional"]), run_id) for e in r["eventos"]],
            )

        d = r["diario"]
        conn.execute(
            """INSERT INTO risk.gps_daily
                   (vehicle_code, observation_date, aggregation_version, distance_km, driving_minutes,
                    observed_stop_minutes, ignition_minutes, trip_count, position_count, observed_hours,
                    max_signal_gap_minutes, mean_signal_strength, mean_satellites, gnss_valid_ratio,
                    estimated_coverage_ratio, external_voltage_mean, offline_event_count,
                    unplugged_event_count, gps_spike_count, battery_event_count, hourly_activity,
                    quality_flags, source_manifest, zona_diurna)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (r["code"], r["dia"], VERSION_AGREGADO, d["distance_km"], d["driving_minutes"],
             d["observed_stop_minutes"], d["ignition_minutes"], d["trip_count"], d["position_count"],
             d["observed_hours"], d["max_signal_gap_minutes"], d["mean_signal_strength"], d["mean_satellites"],
             d["gnss_valid_ratio"], d["estimated_coverage_ratio"], d["external_voltage_mean"],
             d["offline_event_count"], d["unplugged_event_count"], d["gps_spike_count"],
             d["battery_event_count"], Jsonb(d["hourly_activity"]), Jsonb(d["quality_flags"]),
             Jsonb(d["source_manifest"]), d["zona_diurna"]),
        )


def cargar_gps(conn, rehacer: bool, procesos: int) -> None:
    contratos = {f["vehicle_code"] for f in conn.execute("SELECT vehicle_code FROM risk.contracts").fetchall()}
    if not contratos:
        sys.exit("No hay contratos: corre primero `python -m scripts.cargar_datos contratos`")
    hechos = set() if rehacer else {
        (f["vehicle_code"], f["observation_date"])
        for f in conn.execute("SELECT vehicle_code, observation_date FROM risk.gps_daily WHERE aggregation_version = %s",
                              (VERSION_AGREGADO,)).fetchall()
    }
    archivos = [p for p in GPS.glob("*/*.json.gz") if ".p" not in p.name and p.parent.name != "_probe"]
    pendientes, ajenos = [], set()
    for p in archivos:
        code, dia = p.parent.name, date.fromisoformat(p.name[:10])
        if code not in contratos:
            ajenos.add(code)
        elif (code, dia) not in hechos:
            pendientes.append((code, dia))
    print(f"Archivos: {len(archivos)} | ya cargados: {len(archivos) - len(pendientes) - len(ajenos)} "
          f"| pendientes: {len(pendientes)} | unidades sin contrato: {len(ajenos)}", flush=True)

    errores = []
    with ProcessPoolExecutor(max_workers=procesos) as pool:
        for i, (r, error) in enumerate(pool.map(_procesar, pendientes, chunksize=8), start=1):
            if error:
                errores.append(error)
            else:
                guardar_dia(conn, r)
            if i % 500 == 0 or i == len(pendientes):
                print(f"  [{i}/{len(pendientes)}] errores: {len(errores)}", flush=True)
    for e in errores[:20]:
        print("  ERROR", e)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("que", choices=["contratos", "gps"])
    p.add_argument("--database-url")
    p.add_argument("--rehacer", action="store_true")
    p.add_argument("--procesos", type=int, default=6)
    a = p.parse_args()
    if a.database_url:
        url = a.database_url
    else:
        from app.core.config import get_settings
        url = get_settings().database_url
    with psycopg.connect(url, row_factory=dict_row, autocommit=True) as conn:
        if a.que == "contratos":
            with conn.transaction():
                cargar_contratos(conn)
        else:
            cargar_gps(conn, a.rehacer, a.procesos)


if __name__ == "__main__":
    main()
