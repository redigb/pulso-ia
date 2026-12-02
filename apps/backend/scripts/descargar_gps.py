"""Descarga el historial GPS de la API de Millennium, una unidad × un día por petición, y lo
guarda crudo y comprimido para no volver a pedirlo nunca.

    python -m scripts.descargar_gps                         # semana nueva: 1–8 nov (token nuevo)
    python -m scripts.descargar_gps --unidades 2 --dias 1   # prueba corta
    python -m scripts.descargar_gps --desde 2026-10-04 --completar-anteriores   # huecos de sep/oct

Regla del 30/11: usar la semana nueva SIN volver a descargar septiembre y octubre. Por eso los
días anteriores al 1 nov solo se piden con --completar-anteriores (y nunca los ya guardados).

· Salida: ml/data/raw/gps/<código>/<AAAA-MM-DD>.json.gz (+ .p2, .p3… si los eventos paginan)
  y una línea por petición en ml/data/raw/gps/_manifest.jsonl. Todo en .gitignore.
· Orden: del día más reciente hacia atrás, todas las unidades por día. Si se corta, se vuelve a
  correr y salta lo que ya existe.
· Límite de la API: 240 peticiones/60 s por key. Se usan N en paralelo con un tope por minuto;
  ante 429 se espera Retry-After, ante 5xx o timeout se reintenta con espera creciente.
· El token se lee de MILLENNIUM_API_KEY en .env y solo viaja en el header X-API-Key.

Datos confidenciales: solo para el equipo y solo para el reto.
"""

import argparse
import asyncio
import gzip
import hashlib
import json
import os
import random
import time
from collections import deque
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx
import openpyxl

BASE_URL = "https://millenniumtracker.com/api/integrations/v1/code/{code}"
RAIZ = Path(__file__).resolve().parents[3]  # raíz del monorepo
EXCEL = RAIZ / "ml/data/millennium-cuotas-y-pagos-1nov.xlsx"
SALIDA = RAIZ / "ml/data/raw/gps"
COLUMNA_CODIGO = "Código de unidad (API)"

# Token nuevo (aviso del 30/11): la API llega hasta el 8 nov. El token anterior cortaba el 31 oct en
# hora de Lima (pedir el 1 nov daba 422 invalid_range); si el 8 nov también da 422, el último día es el 7.
INICIO_RETO, FIN_RETO = date(2026, 9, 1), date(2026, 11, 8)
INICIO_SEMANA_NUEVA = date(2026, 11, 1)
MAX_REINTENTOS = 6
TIMEOUT_S = 120


def leer_token() -> str:
    env = Path(__file__).resolve().parents[1] / ".env"
    for linea in env.read_text(encoding="utf-8").splitlines():
        if linea.startswith("MILLENNIUM_API_KEY="):
            token = linea.split("=", 1)[1].strip()
            if token:
                return token
    raise SystemExit("Falta MILLENNIUM_API_KEY en apps/backend/.env")


def leer_codigos() -> list[str]:
    hoja = openpyxl.load_workbook(EXCEL, read_only=True, data_only=True)["Cuotas y pagos"]
    filas = hoja.iter_rows(values_only=True)
    col = list(next(filas)).index(COLUMNA_CODIGO)
    return sorted({str(f[col]).strip() for f in filas if f and f[col]})


class LimitePorMinuto:
    """Ventana deslizante: nunca más de `maximo` peticiones en los últimos 60 s."""

    def __init__(self, maximo: int):
        self.maximo, self.marcas, self.lock = maximo, deque(), asyncio.Lock()
        self.pausa_hasta = 0.0  # se fija con Retry-After y frena a todos los trabajadores

    async def esperar_turno(self) -> None:
        async with self.lock:
            while True:
                ahora = time.monotonic()
                if ahora < self.pausa_hasta:
                    await asyncio.sleep(self.pausa_hasta - ahora)
                    continue
                while self.marcas and ahora - self.marcas[0] >= 60:
                    self.marcas.popleft()
                if len(self.marcas) < self.maximo:
                    self.marcas.append(ahora)
                    return
                await asyncio.sleep(60 - (ahora - self.marcas[0]) + 0.05)

    def pausar(self, segundos: float) -> None:
        self.pausa_hasta = max(self.pausa_hasta, time.monotonic() + segundos)


def ruta(code: str, dia: date, pagina: int) -> Path:
    sufijo = "" if pagina == 1 else f".p{pagina}"
    return SALIDA / code / f"{dia.isoformat()}{sufijo}.json.gz"


def guardar(destino: Path, contenido: bytes) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    tmp = destino.with_suffix(destino.suffix + ".tmp")
    tmp.write_bytes(gzip.compress(contenido, 6))
    os.replace(tmp, destino)  # nunca queda un archivo a medias


async def pedir(cliente: httpx.AsyncClient, limite: LimitePorMinuto, code: str, params: dict) -> tuple[httpx.Response | None, str]:
    """Una petición con reintentos. Devuelve (respuesta, error)."""
    for intento in range(1, MAX_REINTENTOS + 1):
        await limite.esperar_turno()
        try:
            r = await cliente.get(BASE_URL.format(code=code), params=params)
        except httpx.TransportError as e:
            error = f"red: {type(e).__name__}"
        else:
            if r.status_code == 429:
                espera = float(r.headers.get("retry-after", "10"))
                limite.pausar(espera)
                error = f"429, esperando {espera:.0f}s"
                continue
            if r.status_code == 200:
                try:  # el servidor a veces corta la respuesta: se valida ANTES de guardarla
                    json.loads(r.content)
                    return r, ""
                except ValueError:
                    error = "respuesta cortada (JSON incompleto)"
            elif r.status_code < 500:
                return r, ""
            else:
                error = f"HTTP {r.status_code}"
        await asyncio.sleep(min(60, 2**intento) + random.random())
    return None, error


async def descargar_dia(cliente, limite, code: str, dia: date) -> dict:
    """Pide el día completo (Lima) y sigue la paginación de eventos si la hay."""
    params = {"from": f"{dia.isoformat()}T00:00:00", "to": f"{(dia + timedelta(days=1)).isoformat()}T00:00:00"}
    registro = {"code": code, "dia": dia.isoformat(), "paginas": 0, "bytes": 0, "sha256": []}
    t0 = time.monotonic()
    pagina = 1
    while True:
        r, error = await pedir(cliente, limite, code, params | ({"page": pagina} if pagina > 1 else {}))
        if r is None or r.status_code != 200:
            registro |= {"estado": "error", "http": r.status_code if r else None,
                         "error": error or (r.text[:200] if r else "")}
            break
        guardar(ruta(code, dia, pagina), r.content)
        registro["paginas"] = pagina
        registro["bytes"] += len(r.content)
        registro["sha256"].append(hashlib.sha256(r.content).hexdigest())
        eventos = r.json().get("eventos") or {}
        if not eventos.get("hasMore"):
            registro["estado"] = "ok"
            break
        if pagina > 1 and eventos.get("page") != pagina:
            registro |= {"estado": "parcial", "error": "la API no respeta el parámetro page"}
            break
        pagina += 1
    registro["http"] = registro.get("http", 200)
    registro["segundos"] = round(time.monotonic() - t0, 1)
    registro["en"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return registro


async def main_async(a) -> None:
    codigos = leer_codigos()[: a.unidades] if a.unidades else leer_codigos()
    hasta, desde = a.hasta, a.desde
    dias = [hasta - timedelta(days=i) for i in range((hasta - desde).days + 1)][: a.dias or None]
    pendientes = [(c, d) for d in dias for c in codigos if not ruta(c, d, 1).exists()]
    total = len(dias) * len(codigos)
    print(f"{len(codigos)} unidades × {len(dias)} días = {total} | ya descargadas: {total - len(pendientes)} "
          f"| pendientes: {len(pendientes)} | {a.paralelo} en paralelo, máx {a.por_minuto}/min", flush=True)
    if not pendientes:
        return

    SALIDA.mkdir(parents=True, exist_ok=True)
    manifest = (SALIDA / "_manifest.jsonl").open("a", encoding="utf-8")
    limite = LimitePorMinuto(a.por_minuto)
    cola: asyncio.Queue = asyncio.Queue()
    for p in pendientes:
        cola.put_nowait(p)
    hechos = {"ok": 0, "error": 0, "parcial": 0, "bytes": 0}
    t0 = time.monotonic()

    async def trabajador(cliente):
        while not cola.empty():
            code, dia = cola.get_nowait()
            reg = await descargar_dia(cliente, limite, code, dia)
            manifest.write(json.dumps(reg, ensure_ascii=False) + "\n")
            manifest.flush()
            hechos[reg["estado"]] += 1
            hechos["bytes"] += reg["bytes"]
            n = hechos["ok"] + hechos["error"] + hechos["parcial"]
            if n % 100 == 0 or n == len(pendientes) or reg["estado"] != "ok":
                min_ = (time.monotonic() - t0) / 60
                resta = (len(pendientes) - n) / (n / min_) if n else 0
                print(f"[{n}/{len(pendientes)}] ok={hechos['ok']} error={hechos['error']} parcial={hechos['parcial']} "
                      f"| {hechos['bytes']/1e9:.2f} GB | {n/min_:.0f}/min | faltan ~{resta:.0f} min"
                      + (f" | {code} {dia}: {reg.get('error')}" if reg["estado"] != "ok" else ""), flush=True)

    limites = httpx.Limits(max_connections=a.paralelo, max_keepalive_connections=a.paralelo)
    async with httpx.AsyncClient(headers={"X-API-Key": leer_token()}, timeout=TIMEOUT_S, limits=limites) as cliente:
        await asyncio.gather(*(trabajador(cliente) for _ in range(a.paralelo)))
    manifest.close()
    print(f"Listo en {(time.monotonic() - t0)/60:.1f} min. Errores: {hechos['error']} "
          f"(volver a correr el script los reintenta).", flush=True)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--desde", type=date.fromisoformat, default=INICIO_SEMANA_NUEVA)
    p.add_argument("--hasta", type=date.fromisoformat, default=FIN_RETO)
    p.add_argument("--paralelo", type=int, default=20)
    p.add_argument("--por-minuto", type=int, default=220, help="tope propio, bajo el límite de 240")
    p.add_argument("--unidades", type=int, help="solo las primeras N (pruebas)")
    p.add_argument("--dias", type=int, help="solo los N días más recientes (pruebas)")
    p.add_argument("--completar-anteriores", action="store_true",
                   help="permite días antes del 1 nov (solo los que falten; nunca re-descarga)")
    a = p.parse_args()
    if not (INICIO_RETO <= a.desde <= a.hasta <= FIN_RETO):
        raise SystemExit(f"El rango debe estar entre {INICIO_RETO} y {FIN_RETO}")
    if a.desde < INICIO_SEMANA_NUEVA and not a.completar_anteriores:
        raise SystemExit("Antes del 1 nov solo con --completar-anteriores (regla: no re-descargar sep/oct)")
    asyncio.run(main_async(a))


if __name__ == "__main__":
    main()
