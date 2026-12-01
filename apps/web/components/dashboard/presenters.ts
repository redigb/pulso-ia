/**
 * Presentadores de UI sobre el motor de riesgo. No alteran lib/risk.ts ni los
 * datos: solo traducen un RankedContract al vocabulario visual de PULSE AI.
 */
import type { ContractAlert, WeekId } from "@/data/mockContracts";
import {
  DEFAULT_POLICY,
  computePolicyRanking,
  policiesEqual,
  portfolioWeeks,
  type LegoPolicyConfig,
  type RankedContract,
} from "@/lib/risk";

export type RiskLevel = "alto" | "medio" | "bajo" | "insuficiente";

export const RISK_META: Record<
  RiskLevel,
  { label: string; hint: string; bg: string; dot: string; text: string; bar: string }
> = {
  alto: {
    label: "Alto",
    hint: "Riesgo alto → priorizar revisión",
    bg: "bg-risk-high-bg",
    dot: "bg-risk-high-dot",
    text: "text-ink",
    bar: "#FFD000",
  },
  medio: {
    label: "Medio",
    hint: "Riesgo medio → revisar evidencia",
    bg: "bg-risk-mid-bg",
    dot: "bg-risk-mid-dot",
    text: "text-ink",
    bar: "#0069D9",
  },
  bajo: {
    label: "Bajo",
    hint: "Riesgo bajo → seguimiento habitual",
    bg: "bg-risk-low-bg",
    dot: "bg-risk-low-dot",
    text: "text-ink",
    bar: "#00DCEB",
  },
  insuficiente: {
    label: "Insuficiente",
    hint: "Datos insuficientes → verificar GPS",
    bg: "bg-risk-none-bg",
    dot: "bg-risk-none-dot",
    text: "text-ink-muted",
    bar: "#64748B",
  },
};

/** Puntaje desde el que un contrato fuera del corte se considera riesgo medio. */
export const MEDIUM_FROM = 40;

/**
 * Alto = dentro del corte de capacidad (lo que el equipo debe priorizar).
 * Insuficiente = la movilidad no se pudo medir y los pagos solos no lo priorizan.
 */
export function riskLevel(r: RankedContract): RiskLevel {
  if (r.inTop) return "alto";
  if (!r.mobilityCounted) return "insuficiente";
  return r.finalRiskScore >= MEDIUM_FROM ? "medio" : "bajo";
}

/** Probabilidad estimada en formato 0.00 a partir del puntaje 0–99. */
export const asProbability = (score: number) => (score / 100).toFixed(2);

export type SignalKind = "bateria" | "gps" | "actividad" | "pagos" | "estable";

export function signalOf(r: RankedContract, policy: LegoPolicyConfig): { kind: SignalKind; label: string } {
  const s = r.snapshot;
  if (s.gpsQualityStatus === "FALLA_BATERIA") return { kind: "bateria", label: "Falla de batería" };
  if (s.gpsQualityStatus === "SIN_SENAL") return { kind: "gps", label: `Cobertura GPS ${s.gpsCoveragePct}%` };
  if (s.activityChangePct <= policy.umbralCaidaActividadPct) return { kind: "actividad", label: "Cambio de actividad" };
  if (s.daysPastDue > 0 || s.paymentScore >= 0.6) return { kind: "pagos", label: "Historial de pago" };
  return { kind: "estable", label: "Estable" };
}

/** Acción sugerida corta para la tabla. `primary` = es una tarea, no seguimiento. */
export function actionOf(r: RankedContract, policy: LegoPolicyConfig): { label: string; primary: boolean } {
  switch (r.contract.workflowStatus) {
    case "ACUERDO":
      return { label: "Seguir acuerdo", primary: false };
    case "SOPORTE_TECNICO":
      return { label: "En taller", primary: false };
    case "MENSAJE_APROBADO":
      return { label: "Mensaje aprobado", primary: false };
  }
  const level = riskLevel(r);
  const signal = signalOf(r, policy).kind;
  if (signal === "bateria") return { label: "Derivar a soporte", primary: true };
  if (signal === "gps") return { label: "Verificar GPS", primary: true };
  if (level === "alto") return { label: signal === "pagos" ? "Recordar" : "Investigar", primary: true };
  if (level === "medio" && signal === "pagos") return { label: "Recordar", primary: true };
  if (level === "medio") return { label: "Revisar evidencia", primary: true };
  return { label: "Seguimiento habitual", primary: false };
}

export function investigatorTitle(r: RankedContract, policy: LegoPolicyConfig): string {
  switch (signalOf(r, policy).kind) {
    case "actividad":
      return "Cambio de actividad observado";
    case "bateria":
      return "Falla de batería reportada";
    case "gps":
      return "Cobertura GPS insuficiente";
    case "pagos":
      return "Señales en el historial de pago";
    default:
      return "Actividad estable";
  }
}

export type EvidenceItem = { ok: boolean; text: string };

export function evidenceOf(r: RankedContract, policy: LegoPolicyConfig): EvidenceItem[] {
  const s = r.snapshot;
  const items: EvidenceItem[] = [];
  const reliable = s.gpsQualityStatus === "CONFIABLE";

  items.push(
    reliable
      ? { ok: true, text: `Cobertura GPS: ${s.gpsCoveragePct}% en la semana` }
      : { ok: false, text: `Cobertura GPS: ${s.gpsCoveragePct}%, los km no cuentan como evidencia` },
  );
  items.push(
    s.daysPastDue === 0
      ? { ok: true, text: "Pagos: al día al corte" }
      : { ok: false, text: `Pagos: ${s.daysPastDue} ${s.daysPastDue === 1 ? "día" : "días"} de atraso` },
  );
  if (r.mobilityCounted && reliable) {
    const drop = s.activityChangePct <= policy.umbralCaidaActividadPct;
    items.push({ ok: !drop, text: `Actividad: ${signedPct(s.activityChangePct)} km vs. línea base` });
  }
  items.push(
    policiesEqual(policy, DEFAULT_POLICY)
      ? { ok: true, text: "Política base vigente" }
      : { ok: false, text: "Excepción de política activa en Policy Lab" },
  );
  return items;
}

export function distributionOf(ranked: RankedContract[]) {
  const counts: Record<RiskLevel, number> = { alto: 0, medio: 0, bajo: 0, insuficiente: 0 };
  ranked.forEach((r) => counts[riskLevel(r)]++);
  const total = ranked.length || 1;
  return (Object.keys(counts) as RiskLevel[]).map((level) => ({
    level,
    count: counts[level],
    pct: Math.round((counts[level] / total) * 100),
  }));
}

export type WeekStats = { week: WeekId; avgRisk: number; avgTopRisk: number; avgGps: number; insufficient: number };

/** Serie semanal de la cartera hasta el corte (respeta el corte temporal). */
export function portfolioSeries(contracts: ContractAlert[], policy: LegoPolicyConfig, cut: WeekId): WeekStats[] {
  const weeks = portfolioWeeks(contracts);
  const end = weeks.indexOf(cut) === -1 ? weeks.length - 1 : weeks.indexOf(cut);
  // snapshotAt necesita al menos dos semanas previas de línea base.
  return weeks.slice(1, end + 1).map((id) => {
    const ranked = computePolicyRanking(contracts, policy, id);
    const top = ranked.filter((r) => r.inTop);
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
    return {
      week: id,
      avgRisk: avg(ranked.map((r) => r.finalRiskScore)),
      avgTopRisk: avg(top.map((r) => r.finalRiskScore)),
      avgGps: avg(ranked.map((r) => r.snapshot.gpsCoveragePct)),
      insufficient: ranked.filter((r) => riskLevel(r) === "insuficiente").length,
    };
  });
}

export const signedPct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;

export const signedNum = (n: number, digits = 0) => {
  const v = Math.abs(n).toFixed(digits);
  return `${n > 0 ? "+" : n < 0 ? "−" : "±"}${v}`;
};

export const formatInt = (n: number) => n.toLocaleString("en-US");
