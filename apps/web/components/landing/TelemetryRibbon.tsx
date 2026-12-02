import { DATOS_GPS, ENTREGABLES, VALIDACION, pct } from "@/lib/modelFacts";
import { formatFechaCorte, formatInt, formatPct, type PublicStats } from "@/lib/publicStats";

/**
 * Cinta separadora a todo el ancho, justo antes de 03 · El Impacto: indicadores técnicos del sistema en desplazamiento continuo.
 * Con `stats` (GET /publico/resumen) muestra cifras reales del último corte; sin API, los textos fijos.
 * La pista se duplica para un bucle sin costura; la copia no la lee el lector de pantalla.
 * Se detiene al pasar el mouse y queda estática con `prefers-reduced-motion` (ver `.tr-*` en globals.css).
 */
type Item = { label: string; tone: "cyan" | "yellow"; live?: boolean };

/** Cifras del modelo (lib/modelFacts): no dependen de la API. */
const MODELO: Item[] = [
  { label: `RECALL@20% CUOTAS (E2) · ${pct(ENTREGABLES[1].recallTest)}%`, tone: "yellow" },
  { label: `E1 CONTRATOS · ${pct(ENTREGABLES[0].recallTest)}% = TECHO`, tone: "cyan" },
  { label: `${formatInt(VALIDACION.antiFugaChecks)} CHEQUEOS ANTI-FUGA · ${VALIDACION.antiFugaDiscrepancias} FALLAS`, tone: "cyan" },
  { label: `${DATOS_GPS.puntos.toUpperCase()} PUNTOS GPS`, tone: "cyan" },
];

const FALLBACK: Item[] = [
  { label: "TELEMETRÍA GPS ACTIVA", tone: "cyan", live: true },
  { label: "VENTANA DE 14 DÍAS", tone: "cyan" },
  ...MODELO,
  { label: "SIN SEÑAL ≠ INACTIVIDAD", tone: "yellow" },
];

function itemsFrom(stats: PublicStats): Item[] {
  const sinSenal = stats.senal.sin_senal + stats.senal.sin_datos;
  return [
    { label: `CORTE ${formatFechaCorte(stats.fecha_corte).toUpperCase()}`, tone: "cyan", live: true },
    { label: `${formatInt(stats.contratos)} CONTRATOS MONITOREADOS`, tone: "cyan" },
    { label: `${formatInt(stats.priorizadas)} PRIORIZADOS · TOP ${formatPct(stats.ratio_priorizacion)}%`, tone: "yellow" },
    { label: "VENTANA DE 14 DÍAS", tone: "cyan" },
    ...MODELO,
    { label: `${formatInt(sinSenal)} VEHÍCULOS SIN SEÑAL`, tone: "yellow" },
    { label: "SIN SEÑAL ≠ INACTIVIDAD", tone: "yellow" },
  ];
}

function Track({ items, hidden }: { items: Item[]; hidden?: boolean }) {
  return (
    <ul className="tr-track flex shrink-0 items-center gap-10 pr-10" aria-hidden={hidden || undefined}>
      {[...items, ...items].map((item, i) => (
        <li
          key={`${item.label}-${i}`}
          aria-hidden={i >= items.length || undefined}
          className="flex items-center gap-2.5 whitespace-nowrap"
        >
          <span
            className={`relative size-1.5 rounded-full ${item.tone === "cyan" ? "bg-[#00DCEB]" : "bg-[#FFD000]"} ${item.live ? "ev-live" : ""}`}
          />
          <span
            className={`font-data tabular text-xs font-medium tracking-[0.14em] ${item.tone === "cyan" ? "text-[#0069D9]" : "text-[#101F50]"}`}
          >
            {item.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function TelemetryRibbon({ stats }: { stats?: PublicStats | null }) {
  const items = stats ? itemsFrom(stats) : FALLBACK;
  return (
    <div
      role="region"
      aria-label="Indicadores del sistema"
      className="tr flex w-full overflow-hidden border-y border-[#DCE4EF] bg-white/70 py-4"
    >
      <Track items={items} />
      <Track items={items} hidden />
    </div>
  );
}
