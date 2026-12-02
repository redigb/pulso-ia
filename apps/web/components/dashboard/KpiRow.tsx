import { Sparkline } from "@/components/charts/Sparkline";
import type { RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { formatInt, signedNum, type WeekStats } from "./presenters";

export type Period = "semana" | "mes" | "trimestre";

type Props = {
  ranked: RankedContract[];
  series: WeekStats[];
  topPct: number;
  period: Period;
};

/** Semana compara con la semana previa; Mes con 4 semanas atrás (o la más antigua disponible). */
function baseline(series: WeekStats[], period: Period) {
  const back = period === "mes" ? 4 : 1;
  return series[Math.max(0, series.length - 1 - back)];
}

export function KpiRow({ ranked, series, topPct, period }: Props) {
  const now = series[series.length - 1];
  const base = baseline(series, period);
  // Sin al menos dos semanas de historial no hay serie que comparar.
  if (!now || !base) return null;
  const total = ranked.length;
  const top = ranked.filter((r) => r.inTop);
  const pending = top.filter((r) => r.contract.workflowStatus === "PENDIENTE").length;
  const riskDelta = now.avgRisk - base.avgRisk;
  const gpsDelta = now.avgGps - base.avgGps;
  const vs = `vs. ${base.week}`;

  // En vivo hay una sola corrida del modelo: no hay semana anterior que comparar, así que se
  // muestra lo que sí es real (en mora fuera de la cola, sin señal GPS) en vez de un "±0".
  if (ranked.some((r) => r.contract.model)) {
    const enMora = ranked.filter((r) => r.contract.model?.portfolioStatus === "en_mora").length;
    const sinSenal = ranked.filter((r) => r.snapshot.gpsQualityStatus !== "CONFIABLE").length;
    const avgGps = ranked.reduce((a, r) => a + r.snapshot.gpsCoveragePct, 0) / (total || 1);
    const avgTop = top.reduce((a, r) => a + r.finalRiskScore, 0) / (top.length || 1);
    return (
      <KpiCards
        cards={[
          {
            label: "Evaluados",
            value: formatInt(total),
            badge: `${formatInt(enMora)} en mora`,
            badgeTone: "neutral",
            badgeTitle: "Ya están en gestión: la política los deja fuera de la cola",
            caption: `${formatInt(total - enMora)} al día · riesgo promedio ${Math.round(now.avgRisk)} pts`,
          },
          {
            label: "Priorizados",
            value: formatInt(top.length),
            badge: `${topPct}%`,
            badgeTone: "neutral",
            badgeTitle: "Capacidad de gestión de la política",
            caption: `${pending} ${pending === 1 ? "tarea abierta" : "tareas abiertas"} · riesgo medio ${Math.round(avgTop)} pts`,
          },
          {
            label: "Cobertura GPS",
            value: `${Math.round(avgGps)}%`,
            badge: `${formatInt(sinSenal)} sin señal`,
            badgeTone: sinSenal > 0 ? "down" : "neutral",
            badgeTitle: "Cobertura < 50 % en los 7 días previos al corte",
            caption: "Últimos 7 días al corte · sin señal ≠ inactividad",
          },
        ]}
      />
    );
  }

  const cards = [
    {
      label: "Evaluados",
      value: formatInt(total),
      badge: `${signedNum(riskDelta)} pts`,
      badgeTone: riskDelta > 0 ? "up" : "neutral",
      badgeTitle: `Riesgo promedio ${vs}`,
      caption: `Riesgo promedio ${Math.round(now.avgRisk)} pts · ${vs}`,
      color: "#0069D9",
      values: series.map((s) => s.avgRisk),
      spark: "Riesgo promedio de la cartera por semana",
    },
    {
      label: "Priorizados",
      value: formatInt(top.length),
      badge: `${topPct}%`,
      badgeTone: "neutral",
      badgeTitle: "Capacidad de gestión de la política",
      caption: `${pending} ${pending === 1 ? "tarea abierta" : "tareas abiertas"} · riesgo medio ${Math.round(now.avgTopRisk)} pts`,
      color: "#00DCEB",
      values: series.map((s) => s.avgTopRisk),
      spark: "Riesgo promedio de los priorizados por semana",
    },
    {
      label: "Cobertura GPS",
      value: `${Math.round(now.avgGps)}%`,
      badge: `${signedNum(gpsDelta, 1)} pp`,
      badgeTone: gpsDelta < 0 ? "down" : "neutral",
      badgeTitle: `Cobertura promedio ${vs}`,
      caption: `${now.insufficient} con evidencia insuficiente · ${vs}`,
      color: "#101F50",
      values: series.map((s) => s.avgGps),
      spark: "Cobertura GPS promedio por semana",
    },
  ];

  return <KpiCards cards={cards} />;
}

type Card = {
  label: string;
  value: string;
  badge: string;
  badgeTone: string;
  badgeTitle: string;
  caption: string;
  color?: string;
  values?: number[];
  spark?: string;
};

function KpiCards({ cards }: { cards: Card[] }) {
  return (
    <dl className="grid gap-4 md:grid-cols-3">
      {cards.map((k) => (
        <div key={k.label} className="flex min-w-0 items-end justify-between gap-3 rounded-[12px] border border-line bg-white p-5">
          <div className="min-w-0">
            <dt className="type-caption tracking-wide text-ink-muted uppercase">{k.label}</dt>
            <dd className="mt-2 flex flex-wrap items-center gap-2">
              <span className="tabular text-[30px] leading-none font-bold tracking-[-0.02em] text-ink">{k.value}</span>
              <span
                title={k.badgeTitle}
                className={cn(
                  "tabular rounded-full px-2 py-0.5 text-[12px] font-semibold",
                  k.badgeTone === "up" && "bg-risk-high-bg text-ink",
                  k.badgeTone === "down" && "bg-risk-none-bg text-ink",
                  k.badgeTone === "neutral" && "bg-blue-soft text-brand-blue",
                )}
              >
                {k.badge}
              </span>
            </dd>
            <dd className="tabular mt-2 text-[13px] leading-[1.45] text-ink-muted">{k.caption}</dd>
          </div>
          {k.values && k.values.length > 1 && k.color && k.spark && (
            <Sparkline values={k.values} color={k.color} label={k.spark} />
          )}
        </div>
      ))}
    </dl>
  );
}
