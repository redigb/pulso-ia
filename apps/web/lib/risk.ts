import {
  type ContractAlert,
  type GpsQualityStatus,
  type ModelOutput,
  type WeekId,
  type WeeklyActivity,
} from "@/data/mockContracts";
import { AJUSTE_CAIDA, AJUSTE_SIN_SENAL } from "@/lib/legoPolicy";

export interface LegoPolicyConfig {
  /** Capacidad de gestión semanal, % de la cartera (10–40). */
  capacidadTopPct: number;
  /** Peso de la señal de movilidad GPS (0–100). pesoPagos = 100 − pesoMovilidad. */
  pesoMovilidad: number;
  pesoPagos: number;
  /** Caída de actividad desde la que la movilidad cuenta como alerta (−10 a −70). */
  umbralCaidaActividadPct: number;
  /** Apagado por defecto: Sin señal ≠ inactividad. */
  tratarSinSenalComoRiesgo: boolean;
}

export const DEFAULT_POLICY: LegoPolicyConfig = {
  capacidadTopPct: 20,
  pesoMovilidad: 55,
  pesoPagos: 45,
  umbralCaidaActividadPct: -35,
  tratarSinSenalComoRiesgo: false,
};

/** Escenario de negocio para la demo: temporada baja en aplicaciones de transporte. */
export const SIMULATED_POLICY: LegoPolicyConfig = {
  capacidadTopPct: 30,
  pesoMovilidad: 70,
  pesoPagos: 30,
  umbralCaidaActividadPct: -25,
  tratarSinSenalComoRiesgo: false,
};

export interface ContractSnapshot {
  /** Últimas 4 semanas con GPS (en el corte vigente llegan hasta el 8 nov: contexto, no entra al puntaje del modelo). */
  window: WeeklyActivity[];
  activityChangePct: number;
  gpsCoveragePct: number;
  gpsQualityStatus: GpsQualityStatus;
  paymentScore: number;
  daysPastDue: number;
}

export interface RankedContract {
  contract: ContractAlert;
  snapshot: ContractSnapshot;
  finalRiskScore: number;
  paymentPts: number;
  mobilityPts: number;
  mobilityCounted: boolean;
  bonusPts: number;
  /** Una regla del servidor lo saca de la cola (p. ej. ya en mora): va al final y nunca entra al top. */
  excluded: boolean;
  /** Puntaje exacto (0–1) con el que se ordena; finalRiskScore es su versión redondeada 0–99. */
  exactScore: number;
  rank: number;
  inTop: boolean;
  /** Puestos ganados (+) o perdidos (−) frente a la política base. */
  rankDelta: number;
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/**
 * Posición de `week` en el historial del contrato. Cada contrato trae sus propias semanas (el
 * mock S43–S48 o las 6 semanas reales hasta el corte de la API), así el motor acepta cualquier
 * corte. Si la semana no está, se usa la última disponible.
 */
export function weekIndex(history: WeeklyActivity[], week: WeekId): number {
  const i = history.findIndex((w) => w.week === week);
  return i === -1 ? history.length - 1 : i;
}

/** Semanas de la cartera, en orden (las del primer contrato; todos comparten el corte). */
export function portfolioWeeks(contracts: ContractAlert[]): WeekId[] {
  return contracts[0]?.weeklyActivityHistory.map((w) => w.week) ?? [];
}

const EMPTY_WEEK: WeeklyActivity = { week: "", km: 0, meta: 0, gpsPct: 0 };

/** Respeta el corte temporal: solo usa semanas iguales o anteriores a `cut`. */
export function snapshotAt(contract: ContractAlert, cut: WeekId): ContractSnapshot {
  const history = contract.weeklyActivityHistory.length ? contract.weeklyActivityHistory : [EMPTY_WEEK];
  const end = weekIndex(history, cut);
  const window = history.slice(Math.max(0, end - 3), end + 1);
  const baseline = window.length > 1 ? (window[0].km + window[1].km) / 2 : window[0].km;
  const last = window[window.length - 1];
  const activityChangePct = baseline > 0 ? Math.round(((last.km - baseline) / baseline) * 100) : 0;
  const weeksBack = history.length - 1 - end;

  let gpsQualityStatus: GpsQualityStatus = "CONFIABLE";
  if (last.gpsPct < 60) {
    gpsQualityStatus = contract.batteryAlert ? "FALLA_BATERIA" : "SIN_SENAL";
  }

  return {
    window,
    activityChangePct,
    gpsCoveragePct: last.gpsPct,
    gpsQualityStatus,
    paymentScore: clamp(contract.basePaymentScore - 0.05 * weeksBack),
    daysPastDue: weeksBack === 0 ? contract.daysPastDue : 0,
  };
}

export function topCount(total: number, pct: number): number {
  return Math.max(1, Math.ceil((total * pct) / 100));
}

/**
 * Datos en vivo: el riesgo es el del modelo (final_probability) y se ordena igual que el servidor
 * (risk/politicas/reglas.py): probabilidad + ajustes de las reglas que gestiona el Policy Lab, con
 * las exclusiones de la política activa (p. ej. "ya en mora") al final. Sin fórmula de la demo y
 * sin "insuficiente": el modelo no usa GPS, el GPS solo se muestra como evidencia.
 */
function scoreLive(contract: ContractAlert, m: ModelOutput, cut: WeekId, policy: LegoPolicyConfig) {
  const base = snapshotAt(contract, cut);
  const ratio = m.distanceRatio7d28d;
  const sinSenal = m.signalState === "sin_senal" || m.signalState === "sin_datos";
  const snapshot: ContractSnapshot = {
    ...base,
    activityChangePct: ratio != null ? Math.round((ratio - 1) * 100) : base.activityChangePct,
    gpsCoveragePct: m.gpsCoverage7d != null ? Math.round(m.gpsCoverage7d * 100) : base.gpsCoveragePct,
    gpsQualityStatus: sinSenal ? (contract.batteryAlert ? "FALLA_BATERIA" : "SIN_SENAL") : "CONFIABLE",
    paymentScore: m.probability,
  };

  let score = m.probability;
  if (ratio != null && ratio <= 1 + policy.umbralCaidaActividadPct / 100) score += AJUSTE_CAIDA;
  if (policy.tratarSinSenalComoRiesgo && m.signalState === "sin_senal") score += AJUSTE_SIN_SENAL;
  score = clamp(score);

  return {
    contract,
    snapshot,
    finalRiskScore: Math.min(99, Math.round(score * 100)),
    paymentPts: Math.round(m.probability * 100),
    mobilityPts: 0,
    mobilityCounted: true,
    bonusPts: Math.round((score - m.probability) * 100),
    excluded: m.excluded,
    exactScore: score,
  };
}

function scoreOne(contract: ContractAlert, cut: WeekId, policy: LegoPolicyConfig) {
  if (contract.model) return scoreLive(contract, contract.model, cut, policy);
  const snapshot = snapshotAt(contract, cut);
  const drop = Math.max(0, -snapshot.activityChangePct) / 60;
  let mobility = clamp(0.5 * contract.mobilityDropScore + 0.5 * clamp(drop));

  if (snapshot.activityChangePct <= policy.umbralCaidaActividadPct) {
    mobility = clamp(mobility + 0.1);
  } else {
    mobility *= 0.7;
  }

  const total = policy.pesoMovilidad + policy.pesoPagos || 1;
  let wM = policy.pesoMovilidad / total;
  let wP = policy.pesoPagos / total;
  let mobilityCounted = true;

  if (snapshot.gpsQualityStatus !== "CONFIABLE") {
    if (policy.tratarSinSenalComoRiesgo) {
      mobility = Math.max(mobility, 0.8);
    } else {
      // Sin señal ≠ inactividad: la movilidad no se puede medir, decide el historial de pagos.
      mobilityCounted = false;
      wM = 0;
      wP = 1;
    }
  }

  const paymentPts = 100 * wP * snapshot.paymentScore;
  const mobilityPts = 100 * wM * mobility;
  const bonusPts = 2 * snapshot.daysPastDue;

  const finalRiskScore = Math.round(clamp(paymentPts + mobilityPts + bonusPts, 0, 99));
  return {
    contract,
    snapshot,
    finalRiskScore,
    paymentPts: Math.round(paymentPts),
    mobilityPts: Math.round(mobilityPts),
    mobilityCounted,
    bonusPts,
    excluded: false,
    exactScore: finalRiskScore / 100,
  };
}

function rankAll(contracts: ContractAlert[], cut: WeekId, policy: LegoPolicyConfig) {
  return contracts
    .map((c) => scoreOne(c, cut, policy))
    .sort(
      (a, b) =>
        Number(a.excluded) - Number(b.excluded) ||
        b.exactScore - a.exactScore ||
        (b.contract.model?.probability ?? 0) - (a.contract.model?.probability ?? 0) ||
        b.snapshot.daysPastDue - a.snapshot.daysPastDue ||
        a.contract.contractId.localeCompare(b.contract.contractId),
    );
}

/** Función pura: ordena la cartera y marca el corte Top % de capacidad. */
export function computePolicyRanking(
  contracts: ContractAlert[],
  policy: LegoPolicyConfig,
  cut: WeekId,
): RankedContract[] {
  const baseRanks = new Map(
    rankAll(contracts, cut, DEFAULT_POLICY).map((r, i) => [r.contract.contractId, i + 1]),
  );
  const top = topCount(contracts.length, policy.capacidadTopPct);

  return rankAll(contracts, cut, policy).map((r, i) => ({
    ...r,
    rank: i + 1,
    inTop: !r.excluded && i < top,
    rankDelta: (baseRanks.get(r.contract.contractId) ?? i + 1) - (i + 1),
  }));
}

export function policiesEqual(a: LegoPolicyConfig, b: LegoPolicyConfig): boolean {
  return (
    a.capacidadTopPct === b.capacidadTopPct &&
    a.pesoMovilidad === b.pesoMovilidad &&
    a.umbralCaidaActividadPct === b.umbralCaidaActividadPct &&
    a.tratarSinSenalComoRiesgo === b.tratarSinSenalComoRiesgo
  );
}
