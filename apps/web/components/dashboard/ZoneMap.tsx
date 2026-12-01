"use client";

import { useMemo, useState } from "react";
import type { MapaZonas, Zona } from "@/lib/api";
import { cn } from "@/lib/utils";
import { MEDIUM_FROM, RISK_META, type RiskLevel } from "./presenters";

const KM_PER_DEG = 111.32;

/** El promedio de zona no tiene corte de capacidad: se clasifica solo por puntaje. */
function zoneLevel(z: Zona): RiskLevel {
  const pts = z.riesgo_promedio * 100;
  if (pts >= 60) return "alto";
  if (pts >= MEDIUM_FROM) return "medio";
  return "bajo";
}

/**
 * Mapa agregado por zonas (GET /alertas/zonas): un círculo por celda diurna de ~11 km, centrado en
 * el centro de la celda. Proyección local equirectangular en km, sin teselas ni posiciones reales.
 */
export function ZoneMap({ map, loading }: { map: MapaZonas; loading?: boolean }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const cell = map.tamano_celda_km || 11;

  const layout = useMemo(() => {
    const zonas = map.zonas;
    if (zonas.length === 0) return null;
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
    const pad = cell;
    const width = Math.max(...points.map((p) => p.x)) + pad * 2;
    const height = Math.max(...points.map((p) => p.y)) + pad * 2;
    return { points, pad, width: Math.max(width, cell * 4), height: Math.max(height, cell * 3) };
  }, [map.zonas, cell]);

  const maxContracts = Math.max(1, ...map.zonas.map((z) => z.contratos));
  const totalPrioritized = map.zonas.reduce((a, z) => a + z.priorizadas, 0) + map.otras_zonas.priorizadas;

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
            Celdas de ~{cell} km · {totalPrioritized} priorizadas
          </p>
        </div>

        {layout ? (
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className={cn("mt-4 h-auto max-h-[460px] w-full rounded-[8px] bg-surface", loading && "opacity-60")}
            role="img"
            aria-label={`Mapa con ${map.zonas.length} zonas. El detalle está en la tabla.`}
          >
            <defs>
              <pattern id="zone-grid" width={cell} height={cell} patternUnits="userSpaceOnUse">
                <path d={`M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke="var(--border)" strokeWidth={0.15} />
              </pattern>
            </defs>
            <rect width={layout.width} height={layout.height} fill="url(#zone-grid)" />
            {layout.points.map(({ zona, x, y }) => {
              const level = zoneLevel(zona);
              const active = activeId === zona.zona_id;
              const cx = x + layout.pad;
              const cy = y + layout.pad;
              return (
                <g
                  key={zona.zona_id}
                  onMouseEnter={() => setActiveId(zona.zona_id)}
                  onMouseLeave={() => setActiveId(null)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={cell / 2}
                    fill={RISK_META[level].bar}
                    fillOpacity={0.18 + 0.5 * (zona.contratos / maxContracts)}
                    stroke={active ? "var(--brand-navy)" : RISK_META[level].bar}
                    strokeWidth={active ? 0.5 : 0.25}
                  />
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={cell / 3.2}
                    fontWeight={700}
                    fill="var(--brand-navy)"
                    aria-hidden="true"
                  >
                    {zona.priorizadas}
                  </text>
                </g>
              );
            })}
          </svg>
        ) : (
          <p className="mt-4 rounded-[8px] bg-surface px-4 py-10 text-center text-[14px] text-ink-muted">
            Ninguna zona alcanza {map.min_contratos_por_zona} contratos en este corte. Todas se agrupan en
            &ldquo;otras zonas&rdquo; para proteger la privacidad.
          </p>
        )}

        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-ink-muted" aria-label="Leyenda">
          {(["alto", "medio", "bajo"] as const).map((l) => (
            <li key={l} className="flex items-center gap-1.5">
              <span className={cn("size-2.5 rounded-full", RISK_META[l].dot)} aria-hidden="true" />
              Riesgo promedio {RISK_META[l].label.toLowerCase()}
            </li>
          ))}
          <li>Número = alertas priorizadas · opacidad = contratos</li>
        </ul>
      </section>

      <section aria-labelledby="zonas-tabla-title" className="min-w-0 rounded-[12px] border border-line bg-white p-5">
        <h2 id="zonas-tabla-title" className="text-[17px] font-semibold text-ink">
          Detalle por zona
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="tabular w-full min-w-[320px] border-collapse text-[14px]">
            <caption className="sr-only">Contratos, alertas priorizadas y riesgo promedio por zona</caption>
            <thead>
              <tr className="border-b border-line text-left">
                {["Zona", "Contratos", "Priorizadas", "Riesgo"].map((h) => (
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
                      <span className={cn("size-2 shrink-0 rounded-full", RISK_META[zoneLevel(z)].dot)} aria-hidden="true" />
                      {z.centro_lat.toFixed(2)}, {z.centro_lng.toFixed(2)}
                    </span>
                  </th>
                  <td className="py-2 pr-3 text-ink">{z.contratos}</td>
                  <td className="py-2 pr-3 font-semibold text-ink">{z.priorizadas}</td>
                  <td className="py-2 pr-3 text-ink">{Math.round(z.riesgo_promedio * 100)}%</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-2 pr-3 text-left font-medium text-ink-muted">
                  Otras zonas
                </th>
                <td className="py-2 pr-3 text-ink-muted">{map.otras_zonas.contratos}</td>
                <td className="py-2 pr-3 text-ink-muted">{map.otras_zonas.priorizadas}</td>
                <td className="py-2 pr-3 text-ink-muted">—</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-ink-muted">
          Zonas con menos de {map.min_contratos_por_zona} contratos se suman a &ldquo;otras zonas&rdquo;. El mapa
          solo muestra el centro de cada celda, nunca la posición real de un vehículo.
        </p>
      </section>
    </div>
  );
}
