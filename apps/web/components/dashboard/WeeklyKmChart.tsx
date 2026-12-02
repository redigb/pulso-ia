import type { WeeklyActivity } from "@/data/mockContracts";

/** Barras semanales: km reales vs. meta del vehículo (últimas 4 semanas al corte). */
export function WeeklyKmChart({
  weeks,
  unreliable,
  height = 140,
}: {
  weeks: WeeklyActivity[];
  unreliable: boolean;
  height?: number;
}) {
  const max = Math.max(...weeks.map((w) => Math.max(w.km, w.meta))) * 1.06;
  const meta = weeks[0]?.meta ?? 0;

  return (
    <figure>
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[14px]">
        <span className="font-semibold text-ink">Kilómetros por semana</span>
        <span className="flex items-center gap-3 text-[12px] text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-brand-blue" aria-hidden="true" /> Reales
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-[2px] bg-brand-yellow" aria-hidden="true" /> Bajo 80% de la meta
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-3 border-t-2 border-dashed border-brand-navy" aria-hidden="true" /> Meta{" "}
            <span className="tabular">{meta.toLocaleString("es-PE")}</span>
          </span>
        </span>
      </figcaption>

      <div
        className="relative grid grid-cols-4 gap-3 border-b border-line px-1"
        style={{ height }}
        role="img"
        aria-label={weeks
          .map((w) => (w.gpsPct === 0 && w.km === 0 ? `${w.week}: sin datos GPS` : `${w.week}: ${w.km} km de ${w.meta}`))
          .join("; ")}
      >
        <span
          className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-brand-navy/60"
          style={{ bottom: `${(meta / max) * 100}%` }}
          aria-hidden="true"
        />
        {weeks.map((w, i) => {
          const pct = (w.km / max) * 100;
          const below = w.km < w.meta * 0.8;
          const last = i === weeks.length - 1;
          const hatched = unreliable && last;
          return (
            <div key={w.week} className="relative flex flex-col items-center justify-end">
              <span
                className="w-full max-w-12 rounded-t-[4px] transition-[height] duration-200 ease-out motion-reduce:transition-none"
                style={{
                  height: `${pct}%`,
                  background: hatched ? "#EEF2F7" : below ? "var(--brand-yellow)" : "var(--brand-blue)",
                  opacity: hatched || last ? 1 : 0.75,
                  border: hatched ? "1px dashed #64748B" : undefined,
                  backgroundImage: hatched
                    ? "repeating-linear-gradient(135deg, transparent 0 4px, rgb(100 116 139 / 0.3) 4px 6px)"
                    : undefined,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 grid grid-cols-4 gap-3 px-1">
        {weeks.map((w) => (
          <span key={w.week} className="tabular flex flex-col items-center text-[12px]">
            {/* Semana sin ningún registro GPS: no es "0 km", es falta de datos. */}
            <span className={w.gpsPct === 0 && w.km === 0 ? "text-ink-muted" : "font-medium text-ink"}>
              {w.gpsPct === 0 && w.km === 0 ? "sin datos" : w.km.toLocaleString("es-PE")}
            </span>
            <span className="text-ink-muted">{w.week}</span>
          </span>
        ))}
      </div>
      {unreliable && (
        <p className="mt-2 text-[12px] text-ink-muted">
          La última semana aparece rayada: sin cobertura GPS suficiente, los km no se usan como evidencia.
        </p>
      )}
    </figure>
  );
}

export function GpsCoverageBar({ pct }: { pct: number }) {
  const low = pct < 60;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between text-[14px]">
        <span className="font-semibold text-ink">Cobertura GPS de la semana</span>
        <span className="tabular flex items-center gap-1.5 font-semibold text-ink">
          <span className={`size-2 rounded-full ${low ? "bg-risk-none-dot" : "bg-brand-cyan"}`} aria-hidden="true" />
          {pct}%{low && <span className="font-normal text-ink-muted"> · insuficiente</span>}
        </span>
      </div>
      <div
        className="relative h-2 overflow-hidden rounded-full bg-track"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Cobertura GPS"
      >
        <span
          className="block h-full rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%`, background: low ? "#64748B" : "var(--brand-cyan)" }}
        />
        <span className="absolute inset-y-0 left-[60%] w-px bg-brand-navy/50" aria-hidden="true" />
      </div>
      <p className="mt-1.5 text-[12px] text-ink-muted">Por debajo de 60% los kilómetros no se usan como evidencia.</p>
    </div>
  );
}
