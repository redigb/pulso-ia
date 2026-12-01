/**
 * Cinta separadora a todo el ancho, justo antes de 03 · El Impacto: indicadores técnicos del sistema en desplazamiento continuo.
 * La pista se duplica para un bucle sin costura; la copia no la lee el lector de pantalla.
 * Se detiene al pasar el mouse y queda estática con `prefers-reduced-motion` (ver `.tr-*` en globals.css).
 */
const ITEMS: { label: string; tone: "cyan" | "yellow"; live?: boolean }[] = [
  { label: "TELEMETRÍA GPS ACTIVA", tone: "cyan", live: true },
  { label: "VENTANA DE 14 DÍAS", tone: "cyan" },
  { label: "RECALL@20%", tone: "yellow" },
  { label: "SIN SEÑAL ≠ INACTIVIDAD", tone: "yellow" },
];

function Track({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="tr-track flex shrink-0 items-center gap-10 pr-10" aria-hidden={hidden || undefined}>
      {[...ITEMS, ...ITEMS].map((item, i) => (
        <li
          key={`${item.label}-${i}`}
          aria-hidden={i >= ITEMS.length || undefined}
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

export function TelemetryRibbon() {
  return (
    <div
      role="region"
      aria-label="Indicadores del sistema"
      className="tr flex w-full overflow-hidden border-y border-[#DCE4EF] bg-white/70 py-4"
    >
      <Track />
      <Track hidden />
    </div>
  );
}
