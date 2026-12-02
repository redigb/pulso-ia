"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import type { MapaZonas, Zona } from "@/lib/api";
import { cn } from "@/lib/utils";
import { MEDIUM_FROM, RISK_META, type RiskLevel } from "./presenters";

/**
 * Mapa agregado por zonas (GET /alertas/zonas) sobre un mapa base real (MapLibre + OpenFreeMap,
 * sin API key). Cada zona se dibuja como su celda de 0.1° (~11 km): nunca una posición real.
 * Capas: riesgo promedio, alertas priorizadas, contratos sin señal GPS y caída de actividad.
 * Si el mapa base no carga (sin WebGL o sin red), cae a la grilla abstracta en SVG.
 */

const BASEMAP = "https://tiles.openfreemap.org/styles/positron";
const CELDA = 0.1;
const KM_PER_DEG = 111.32;

/** El promedio de zona no tiene corte de capacidad: se clasifica solo por puntaje. */
function zoneLevel(z: Zona): RiskLevel {
  const pts = z.riesgo_promedio * 100;
  if (pts >= 60) return "alto";
  if (pts >= MEDIUM_FROM) return "medio";
  return "bajo";
}

/**
 * Distritos que cubre cada celda de 0,1° (~11 km) en Lima y Callao, por su id (lat_lng × 10).
 * Es una referencia para leer el mapa, no la ubicación de ningún vehículo. Si una celda no está
 * aquí, se muestran sus coordenadas.
 */
const ZONA_NOMBRE: Record<string, string> = {
  "-121_-771": "Cercado · San Isidro · Jesús María",
  "-120_-771": "Los Olivos · SMP · Independencia",
  "-122_-770": "Surco · San Juan de Miraflores",
  "-122_-771": "Miraflores · Barranco · Chorrillos",
  "-121_-770": "Ate · Santa Anita · La Molina",
  "-120_-772": "Callao norte · Ventanilla sur",
  "-123_-770": "Villa El Salvador · Lurín",
  "-119_-771": "Comas · Puente Piedra",
  "-121_-772": "Callao · Bellavista · La Perla",
  "-121_-769": "Ate este · Huaycán",
  "-119_-772": "Ventanilla",
  "-120_-770": "San Juan de Lurigancho · El Agustino",
  "-122_-769": "La Molina este · Cieneguilla",
  "-123_-771": "Chorrillos sur",
};

const nombreZona = (z: Zona) =>
  ZONA_NOMBRE[z.zona_id] ?? `Zona ${z.centro_lat.toFixed(2)}, ${z.centro_lng.toFixed(2)}`;

type Capa = "riesgo" | "priorizadas" | "sin_senal" | "caida_actividad";

const CAPAS: { id: Capa; label: string; hint: string }[] = [
  { id: "riesgo", label: "Riesgo promedio", hint: "Color = nivel de riesgo promedio de la zona" },
  { id: "priorizadas", label: "Priorizadas", hint: "Más oscuro = más alertas dentro del corte de capacidad" },
  { id: "sin_senal", label: "Sin señal GPS", hint: "Cobertura < 50 %: revisar el equipo, no es inactividad" },
  { id: "caida_actividad", label: "Caída de actividad", hint: "Km de 7 días < 60 % de su promedio de 28 con buena señal" },
];

/** Rampa secuencial (claro → oscuro) para las capas de conteo. */
const RAMPA: Record<Exclude<Capa, "riesgo">, [string, string, string, string]> = {
  priorizadas: ["#FFF4BF", "#FFE066", "#FFD000", "#C79A00"],
  sin_senal: ["#E2E8F0", "#A9B6C8", "#64748B", "#334155"],
  caida_actividad: ["#D6E8FB", "#8CBDF0", "#0069D9", "#0B3F8A"],
};

const valor = (z: Zona, capa: Capa) =>
  capa === "riesgo" ? z.riesgo_promedio : capa === "priorizadas" ? z.priorizadas : (z[capa] ?? 0);

/** Color de una zona en la capa activa (mismo cálculo en el mapa, la leyenda y la tabla). */
function colorZona(z: Zona, capa: Capa, max: number): string {
  if (capa === "riesgo") return RISK_META[zoneLevel(z)].bar;
  const v = valor(z, capa);
  if (v <= 0) return "#F1F5F9";
  const rampa = RAMPA[capa];
  return rampa[Math.min(rampa.length - 1, Math.floor((v / Math.max(1, max)) * rampa.length - 1e-9))];
}

function celda(zonaId: string): [number, number][] {
  const [i, j] = zonaId.split("_").map(Number);
  const s = i * CELDA, w = j * CELDA, n = s + CELDA, e = w + CELDA;
  return [[w, s], [e, s], [e, n], [w, n], [w, s]];
}

function geojson(zonas: Zona[], capa: Capa, max: number, activa: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: zonas.map((z) => ({
      type: "Feature" as const,
      id: z.zona_id,
      properties: {
        zona_id: z.zona_id,
        color: colorZona(z, capa, max),
        etiqueta: capa === "riesgo" ? `${Math.round(z.riesgo_promedio * 100)}` : String(valor(z, capa)),
        activa: z.zona_id === activa,
      },
      geometry: { type: "Polygon" as const, coordinates: [celda(z.zona_id)] },
    })),
  };
}

export function ZoneMap({ map, loading }: { map: MapaZonas; loading?: boolean }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [capa, setCapa] = useState<Capa>("riesgo");
  const [fallback, setFallback] = useState(false);
  const cell = map.tamano_celda_km || 11;

  const max = useMemo(() => Math.max(1, ...map.zonas.map((z) => valor(z, capa) as number)), [map.zonas, capa]);
  const totalPrioritized = map.zonas.reduce((a, z) => a + z.priorizadas, 0) + map.otras_zonas.priorizadas;
  const activa = map.zonas.find((z) => z.zona_id === activeId) ?? null;
  const capaInfo = CAPAS.find((c) => c.id === capa)!;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
      <section
        aria-labelledby="mapa-zonas-title"
        aria-busy={loading || undefined}
        className="min-w-0 rounded-[12px] border border-line bg-white p-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="mapa-zonas-title" className="text-[17px] font-semibold text-ink">
            Zonas de operación diurna
          </h2>
          <p className="tabular text-[13px] text-ink-muted">
            Celdas de ~{cell} km · {map.zonas.length} zonas · {totalPrioritized} priorizadas
          </p>
        </div>

        <div role="radiogroup" aria-label="Capa del mapa" className="mt-3 flex flex-wrap gap-1.5">
          {CAPAS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={capa === c.id}
              onClick={() => setCapa(c.id)}
              className={cn(
                "min-h-[34px] rounded-full border px-3 text-[13px] font-semibold transition-colors",
                capa === c.id ? "border-brand-navy bg-brand-navy text-white" : "border-line bg-white text-ink-muted hover:text-ink",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        {map.zonas.length === 0 ? (
          <p className="mt-4 rounded-[8px] bg-surface px-4 py-10 text-center text-[14px] text-ink-muted">
            Ninguna zona alcanza {map.min_contratos_por_zona} contratos en este corte. Todas se agrupan en
            &ldquo;otras zonas&rdquo; para proteger la privacidad.
          </p>
        ) : fallback ? (
          <GridFallback zonas={map.zonas} capa={capa} max={max} cell={cell} activeId={activeId} onActive={setActiveId} loading={loading} />
        ) : (
          <BaseMap
            zonas={map.zonas}
            capa={capa}
            max={max}
            activeId={activeId}
            onActive={setActiveId}
            onFail={() => setFallback(true)}
            loading={loading}
          />
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-ink-muted">
          <Leyenda capa={capa} max={max} zonas={map.zonas} />
          <span>{capaInfo.hint}</span>
        </div>

        {activa && (
          <p className="mt-3 rounded-[8px] bg-surface px-3 py-2 text-[13px] text-ink" aria-live="polite">
            <span className="font-semibold">{nombreZona(activa)}</span> ·{" "}
            {activa.contratos} contratos · {activa.priorizadas} priorizadas · riesgo {Math.round(activa.riesgo_promedio * 100)} pts ·{" "}
            {activa.sin_senal ?? 0} sin señal · {activa.caida_actividad ?? 0} con caída
          </p>
        )}
      </section>

      <section aria-labelledby="zonas-tabla-title" className="min-w-0 rounded-[12px] border border-line bg-white p-5">
        <h2 id="zonas-tabla-title" className="text-[17px] font-semibold text-ink">
          Detalle por zona
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="tabular w-full min-w-[380px] border-collapse text-[14px]">
            <caption className="sr-only">
              Contratos, alertas priorizadas, riesgo promedio, sin señal y caída de actividad por zona
            </caption>
            <thead>
              <tr className="border-b border-line text-left">
                {["Zona", "Contr.", "Prior.", "Riesgo", "Sin señal", "Caída"].map((h) => (
                  <th key={h} scope="col" className="type-caption py-2 pr-3 tracking-wide text-ink-muted uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {map.zonas.map((z) => (
                <tr
                  key={z.zona_id}
                  onMouseEnter={() => setActiveId(z.zona_id)}
                  onMouseLeave={() => setActiveId(null)}
                  className={cn("border-b border-line", activeId === z.zona_id && "bg-surface")}
                >
                  <th scope="row" className="py-2 pr-3 text-left font-medium text-ink">
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <span
                        className="size-2.5 shrink-0 rounded-[3px] ring-1 ring-black/10"
                        style={{ background: colorZona(z, capa, max) }}
                        aria-hidden="true"
                      />
                      {nombreZona(z)}
                    </span>
                  </th>
                  <td className="py-2 pr-3 text-ink">{z.contratos}</td>
                  <td className="py-2 pr-3 font-semibold text-ink">{z.priorizadas}</td>
                  <td className="py-2 pr-3 text-ink">{Math.round(z.riesgo_promedio * 100)} pts</td>
                  <td className="py-2 pr-3 text-ink">{z.sin_senal ?? 0}</td>
                  <td className="py-2 pr-3 text-ink">{z.caida_actividad ?? 0}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-2 pr-3 text-left font-medium text-ink-muted">
                  Otras zonas
                </th>
                <td className="py-2 pr-3 text-ink-muted">{map.otras_zonas.contratos}</td>
                <td className="py-2 pr-3 text-ink-muted">{map.otras_zonas.priorizadas}</td>
                <td className="py-2 pr-3 text-ink-muted" colSpan={3}>
                  —
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-ink-muted">
          Zonas con menos de {map.min_contratos_por_zona} contratos se suman a &ldquo;otras zonas&rdquo;. Cada zona es
          la celda de ~{cell} km donde el vehículo pasa más tiempo de día (06:00–20:00): nunca la posición real de un
          vehículo ni dónde duerme.
        </p>
      </section>
    </div>
  );
}

// --- Mapa base (MapLibre) -----------------------------------------------------------------------

function BaseMap({
  zonas,
  capa,
  max,
  activeId,
  onActive,
  onFail,
  loading,
}: {
  zonas: Zona[];
  capa: Capa;
  max: number;
  activeId: string | null;
  onActive: (id: string | null) => void;
  onFail: () => void;
  loading?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [ready, setReady] = useState(false);
  // Las funciones cambian en cada render; el mapa se crea una sola vez y las lee por ref.
  const cb = useRef({ onActive, onFail });
  useEffect(() => {
    cb.current = { onActive, onFail };
  });

  // Crear el mapa una sola vez.
  useEffect(() => {
    let cancel = false;
    let m: MlMap | null = null;
    const timeout = window.setTimeout(() => !cancel && !mapRef.current?.isStyleLoaded() && cb.current.onFail(), 10_000);

    void import("maplibre-gl")
      .then(({ default: ml }) => {
        if (cancel || !box.current) return;
        m = new ml.Map({
          container: box.current,
          style: BASEMAP,
          attributionControl: { compact: true },
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
        });
        m.touchZoomRotate.disableRotation();
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        mapRef.current = m;

        m.on("error", (e) => {
          // Un tile suelto que falla no tumba el mapa; sí el estilo base.
          if (!m?.isStyleLoaded() && String(e.error?.message ?? "").includes("style")) cb.current.onFail();
        });

        m.on("load", () => {
          if (cancel || !m) return;
          m.addSource("zonas", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          m.addLayer({
            id: "zonas-fill",
            type: "fill",
            source: "zonas",
            paint: {
              "fill-color": ["get", "color"],
              "fill-opacity": ["case", ["get", "activa"], 0.85, 0.6],
            },
          });
          m.addLayer({
            id: "zonas-borde",
            type: "line",
            source: "zonas",
            paint: {
              "line-color": ["case", ["get", "activa"], "#101F50", "#FFFFFF"],
              "line-width": ["case", ["get", "activa"], 2.5, 1],
            },
          });
          m.addLayer({
            id: "zonas-etiqueta",
            type: "symbol",
            source: "zonas",
            layout: {
              "text-field": ["get", "etiqueta"],
              "text-size": 13,
              "text-font": ["Noto Sans Bold"],
              "text-allow-overlap": true,
            },
            paint: { "text-color": "#101F50", "text-halo-color": "rgba(255,255,255,0.85)", "text-halo-width": 1.2 },
          });

          m.on("mousemove", "zonas-fill", (e) => {
            m!.getCanvas().style.cursor = "pointer";
            const id = e.features?.[0]?.properties?.zona_id as string | undefined;
            if (id) cb.current.onActive(id);
          });
          m.on("mouseleave", "zonas-fill", () => {
            m!.getCanvas().style.cursor = "";
            cb.current.onActive(null);
          });
          m.on("click", "zonas-fill", (e) => {
            const id = e.features?.[0]?.properties?.zona_id as string | undefined;
            if (id) cb.current.onActive(id);
          });
          setReady(true);
        });
      })
      .catch(() => !cancel && cb.current.onFail());

    return () => {
      cancel = true;
      window.clearTimeout(timeout);
      m?.remove();
      mapRef.current = null;
    };
  }, []);

  // Datos y estilo de las celdas.
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    (m.getSource("zonas") as GeoJSONSource | undefined)?.setData(geojson(zonas, capa, max, activeId));
  }, [ready, zonas, capa, max, activeId]);

  // Encuadre: todas las zonas, cuando cambian.
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || zonas.length === 0) return;
    const pts = zonas.flatMap((z) => celda(z.zona_id));
    const lngs = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    m.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 40, maxZoom: 10.5, duration: 0 },
    );
  }, [ready, zonas]);

  return (
    <div className={cn("relative mt-4 overflow-hidden rounded-[10px] border border-line bg-surface", loading && "opacity-60")}>
      <div
        ref={box}
        className="h-[440px] w-full"
        role="img"
        aria-label={`Mapa con ${zonas.length} zonas de ~11 km. El detalle está en la tabla.`}
      />
      {!ready && (
        <div className="absolute inset-0 grid place-items-center text-[13px] text-ink-muted" aria-hidden="true">
          Cargando mapa…
        </div>
      )}
    </div>
  );
}

// --- Respaldo sin mapa base ---------------------------------------------------------------------

function GridFallback({
  zonas,
  capa,
  max,
  cell,
  activeId,
  onActive,
  loading,
}: {
  zonas: Zona[];
  capa: Capa;
  max: number;
  cell: number;
  activeId: string | null;
  onActive: (id: string | null) => void;
  loading?: boolean;
}) {
  const layout = useMemo(() => {
    const lats = zonas.map((z) => z.centro_lat);
    const lngs = zonas.map((z) => z.centro_lng);
    const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
    const kmLng = KM_PER_DEG * Math.cos((midLat * Math.PI) / 180);
    const minLng = Math.min(...lngs);
    const maxLat = Math.max(...lats);
    const points = zonas.map((z) => ({
      zona: z,
      x: (z.centro_lng - minLng) * kmLng,
      y: (maxLat - z.centro_lat) * KM_PER_DEG,
    }));
    const width = Math.max(...points.map((p) => p.x)) + cell * 2;
    const height = Math.max(...points.map((p) => p.y)) + cell * 2;
    return { points, width: Math.max(width, cell * 4), height: Math.max(height, cell * 3) };
  }, [zonas, cell]);

  return (
    <svg
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      className={cn("mt-4 h-auto max-h-[440px] w-full rounded-[8px] bg-surface", loading && "opacity-60")}
      role="img"
      aria-label={`Mapa con ${zonas.length} zonas. El detalle está en la tabla.`}
    >
      {layout.points.map(({ zona, x, y }) => {
        const active = activeId === zona.zona_id;
        return (
          <g key={zona.zona_id} onMouseEnter={() => onActive(zona.zona_id)} onMouseLeave={() => onActive(null)}>
            <rect
              x={x + cell / 2}
              y={y + cell / 2}
              width={cell}
              height={cell}
              rx={0.6}
              fill={colorZona(zona, capa, max)}
              fillOpacity={0.75}
              stroke={active ? "var(--brand-navy)" : "#fff"}
              strokeWidth={active ? 0.5 : 0.25}
            />
            <text
              x={x + cell}
              y={y + cell}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={cell / 3.2}
              fontWeight={700}
              fill="var(--brand-navy)"
              aria-hidden="true"
            >
              {capa === "riesgo" ? Math.round(zona.riesgo_promedio * 100) : valor(zona, capa)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const RANGO_NIVEL = { alto: "60+", medio: `${MEDIUM_FROM}–59`, bajo: `< ${MEDIUM_FROM}` } as const;

function Leyenda({ capa, max, zonas }: { capa: Capa; max: number; zonas: Zona[] }) {
  if (capa === "riesgo") {
    // Solo los niveles que aparecen: una leyenda con "Alto" sin zonas altas confunde.
    const presentes = (["alto", "medio", "bajo"] as const).filter((l) => zonas.some((z) => zoneLevel(z) === l));
    return (
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Leyenda">
        {presentes.map((l) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: RISK_META[l].bar }} aria-hidden="true" />
            {RISK_META[l].label} ({RANGO_NIVEL[l]} pts)
          </li>
        ))}
        {!presentes.includes("alto") && <li>· ninguna zona llega a Alto</li>}
        <li>· número = riesgo promedio</li>
      </ul>
    );
  }
  const rampa = RAMPA[capa];
  return (
    <div className="flex items-center gap-2" aria-label="Leyenda">
      <span>0</span>
      <span className="flex overflow-hidden rounded-[3px]" aria-hidden="true">
        {rampa.map((c) => (
          <span key={c} className="h-2.5 w-6" style={{ background: c }} />
        ))}
      </span>
      <span className="tabular">{max}</span>
      <span>· número = contratos</span>
    </div>
  );
}
