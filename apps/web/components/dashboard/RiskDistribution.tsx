import type { RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { RISK_META, distributionOf, formatInt } from "./presenters";

export function RiskDistribution({ ranked }: { ranked: RankedContract[] }) {
  const rows = distributionOf(ranked);

  return (
    <section aria-labelledby="distribucion-title" className="rounded-[12px] border border-line bg-white p-5">
      <header className="flex items-baseline justify-between gap-3">
        <h2 id="distribucion-title" className="text-[17px] font-semibold text-ink">
          Distribución de riesgo
        </h2>
        <span className="tabular text-[14px] font-semibold text-ink">
          {formatInt(ranked.length)} <span className="font-normal text-ink-muted">contratos</span>
        </span>
      </header>

      <ul className="mt-5 space-y-4">
        {rows.map(({ level, count, pct }) => {
          const m = RISK_META[level];
          return (
            <li key={level}>
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="flex items-center gap-2 font-medium text-ink">
                  <span className={cn("size-2 rounded-full", m.dot)} aria-hidden="true" />
                  {m.label}
                </span>
                <span className="tabular text-ink-muted">
                  {count} · <span className="font-semibold text-ink">{pct}%</span>
                </span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-track"
                role="meter"
                aria-label={`Riesgo ${m.label.toLowerCase()}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
              >
                <span
                  className="block h-full rounded-full transition-[width] duration-200 ease-out motion-reduce:transition-none"
                  style={{ width: `${pct}%`, background: m.bar }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[12px] leading-[1.5] text-ink-muted">
        Alto = dentro de la capacidad de gestión. Insuficiente = sin señal GPS confiable; no se lee como inactividad.
      </p>
    </section>
  );
}
