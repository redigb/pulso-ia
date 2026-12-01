import {
  type ContractAlert,
  type GpsQualityStatus,
  type WeekId,
  type WeeklyActivity,
} from "@/data/mockContracts";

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
  priorizarMotosElectricas: boolean;
}

export const DEFAULT_POLICY: LegoPolicyConfig = {
  capacidadTopPct: 20,
  pesoMovilidad: 55,
  pesoPagos: 45,
  umbralCaidaActividadPct: -35,
  tratarSinSenalComoRiesgo: false,
  priorizarMotosElectricas: false,
};

/** Escenario de negocio para la demo: temporada baja en aplicaciones de transporte. */
export const SIMULATED_POLICY: LegoPolicyConfig = {
  capacidadTopPct: 30,
  pesoMovilidad: 70,
  pesoPagos: 30,
  umbralCaidaActividadPct: -25,
  tratarSinSenalComoRiesgo: false,
  priorizarMotosElectricas: true,
};

export interface ContractSnapshot {
  /** Últimas 4 semanas hasta el corte, ninguna posterior. */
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

function scoreOne(contract: ContractAlert, cut: WeekId, policy: LegoPolicyConfig) {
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
  const bonusPts =
    2 * snapshot.daysPastDue +
    (policy.priorizarMotosElectricas && contract.vehicleType === "Moto Eléctrica" ? 8 : 0);

  const finalRiskScore = Math.round(clamp(paymentPts + mobilityPts + bonusPts, 0, 99));
  return {
    contract,
    snapshot,
    finalRiskScore,
    paymentPts: Math.round(paymentPts),
    mobilityPts: Math.round(mobilityPts),
    mobilityCounted,
    bonusPts,
  };
}

function rankAll(contracts: ContractAlert[], cut: WeekId, policy: LegoPolicyConfig) {
  return contracts
    .map((c) => scoreOne(c, cut, policy))
    .sort(
      (a, b) =>
        b.finalRiskScore - a.finalRiskScore ||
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
    inTop: i < top,
    rankDelta: (baseRanks.get(r.contract.contractId) ?? i + 1) - (i + 1),
  }));
}

export function policiesEqual(a: LegoPolicyConfig, b: LegoPolicyConfig): boolean {
  return (
    a.capacidadTopPct === b.capacidadTopPct &&
    a.pesoMovilidad === b.pesoMovilidad &&
    a.umbralCaidaActividadPct === b.umbralCaidaActividadPct &&
    a.tratarSinSenalComoRiesgo === b.tratarSinSenalComoRiesgo &&
    a.priorizarMotosElectricas === b.priorizarMotosElectricas
  );
}
