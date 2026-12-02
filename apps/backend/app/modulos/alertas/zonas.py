"""Zonas diurnas de operación (celdas de 0.1°, ~11 km). Ver db/migrations/004_zona_diurna.sql.

Reglas de privacidad que aplica la API:
  · Una zona con menos de MIN_CONTRATOS contratos en la corrida no se muestra: en la lista y en
    la ficha su zona_id sale como None, y en el mapa se suma a "otras zonas".
  · Al mapa solo va el CENTRO de la celda, nunca una posición real.
"""

from collections import Counter

CELDA_GRADOS = 0.1
MIN_CONTRATOS = 5


def centro(zona_id: str) -> tuple[float, float]:
    i, j = (int(x) for x in zona_id.split("_"))
    return round((i + 0.5) * CELDA_GRADOS, 3), round((j + 0.5) * CELDA_GRADOS, 3)


def ocultar_zonas_pequenas(filas: list[dict]) -> Counter:
    """Pone zona_id = None donde la zona tiene pocos contratos. Devuelve el conteo por zona visible."""
    conteo = Counter(f["zona_id"] for f in filas if f.get("zona_id"))
    for f in filas:
        if f.get("zona_id") and conteo[f["zona_id"]] < MIN_CONTRATOS:
            f["zona_id"] = None
    return Counter({z: n for z, n in conteo.items() if n >= MIN_CONTRATOS})


def resumen_por_zona(filas: list[dict], visibles: Counter) -> dict:
    """Círculos del mapa: por zona visible, cuántos contratos, cuántas alertas priorizadas y su
    riesgo promedio. Lo que no tiene zona visible va en 'otras_zonas'."""
    zonas = []
    for zona_id, contratos in visibles.items():
        de_zona = [f for f in filas if f["zona_id"] == zona_id]
        lat, lng = centro(zona_id)
        zonas.append({
            "zona_id": zona_id,
            "centro_lat": lat,
            "centro_lng": lng,
            "contratos": contratos,
            "priorizadas": sum(f["priorizada"] for f in de_zona),
            "riesgo_promedio": round(sum(f["puntaje"] for f in de_zona) / contratos, 4),
            # Capas del mapa: dónde falla la señal GPS y dónde cae la actividad real.
            "sin_senal": sum(f["estado_senal"] in ("sin_senal", "sin_datos") for f in de_zona),
            "caida_actividad": sum(f["estado_senal"] == "caida_actividad" for f in de_zona),
        })
    sin_zona = [f for f in filas if not f["zona_id"]]
    return {
        "zonas": sorted(zonas, key=lambda z: (-z["priorizadas"], -z["contratos"])),
        "otras_zonas": {"contratos": len(sin_zona), "priorizadas": sum(f["priorizada"] for f in sin_zona)},
        "min_contratos_por_zona": MIN_CONTRATOS,
        "tamano_celda_km": 11,
    }
