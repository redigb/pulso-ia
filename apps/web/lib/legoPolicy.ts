/**
 * Traducción entre los controles del Policy Lab (LegoPolicyConfig) y una versión de política del
 * backend (risk.policy_versions: prioritization_ratio + rules[]).
 *
 * El backend ordena por `final_probability + suma de ajustes`, así que solo algunos controles
 * tienen equivalente en el servidor:
 *   · Capacidad (Top %)        → prioritization_ratio, redondeo "ceil" (igual que topCount()).
 *   · Umbral caída actividad   → regla distance_ratio_7d_28d ≤ 1 + umbral/100, ajuste +0.10.
 *   · Sin señal como riesgo    → regla estado_senal = sin_senal, ajuste +0.15 (solo si está encendido).
 * Los pesos movilidad/pagos no existen en el servidor: el puntaje del modelo ya mezcla ambas
 * señales. Quedan solo como simulación local.
 *
 * Las reglas que la web gestiona se reconocen por su nombre; cualquier otra regla de la versión
 * activa (creada por otra vía) se conserva tal cual al publicar.
 */

import type { Politica, Regla } from "@/lib/api";
import type { LegoPolicyConfig } from "@/lib/risk";

export const RULE_CAIDA = "Caída de actividad (Policy Lab)";
export const RULE_SIN_SENAL = "Sin señal como riesgo (Policy Lab)";
const MANAGED = new Set([RULE_CAIDA, RULE_SIN_SENAL]);

export const AJUSTE_CAIDA = 0.1;
export const AJUSTE_SIN_SENAL = 0.15;

/** Controles que no viajan al servidor. */
export const LOCAL_ONLY_KEYS = ["pesoMovilidad", "pesoPagos"] as const;

export function toServerPolicy(config: LegoPolicyConfig, current: Politica | null) {
  const kept = (current?.rules ?? []).filter((r) => !MANAGED.has(r.nombre));
  const rules: Regla[] = [
    ...kept,
    {
      nombre: RULE_CAIDA,
      campo: "distance_ratio_7d_28d",
      op: "lte",
      valor: Math.round((1 + config.umbralCaidaActividadPct / 100) * 100) / 100,
      ajuste: AJUSTE_CAIDA,
    },
  ];
  if (config.tratarSinSenalComoRiesgo) {
    rules.push({
      nombre: RULE_SIN_SENAL,
      campo: "estado_senal",
      op: "eq",
      valor: "sin_senal",
      ajuste: AJUSTE_SIN_SENAL,
    });
  }
  return {
    prioritization_ratio: config.capacidadTopPct / 100,
    rounding_rule: "ceil" as const,
    rules,
  };
}

const clampStep = (v: number, min: number, max: number, step: number) =>
  Math.min(max, Math.max(min, Math.round(v / step) * step));

/** Aplica la versión del servidor sobre los controles; lo que el servidor no guarda se mantiene. */
export function fromServerPolicy(policy: Politica, base: LegoPolicyConfig): LegoPolicyConfig {
  const caida = policy.rules.find((r) => r.nombre === RULE_CAIDA && r.activa !== false);
  const sinSenal = policy.rules.find((r) => r.nombre === RULE_SIN_SENAL && r.activa !== false);
  return {
    ...base,
    capacidadTopPct: clampStep(Number(policy.prioritization_ratio) * 100, 10, 40, 5),
    umbralCaidaActividadPct:
      caida && typeof caida.valor === "number"
        ? clampStep((caida.valor - 1) * 100, -70, -10, 5)
        : base.umbralCaidaActividadPct,
    tratarSinSenalComoRiesgo: Boolean(sinSenal),
  };
}

/**
 * Diferencia entre los controles y la versión activa:
 *  · "igual": coinciden.
 *  · "falta-caida": mismos valores, pero la versión activa no tiene la regla de caída que la web
 *    gestiona (p. ej. la base creada al cargar la corrida). Publicar solo la agrega.
 *  · "distinta": algún valor publicado cambia.
 */
export function serverDiff(config: LegoPolicyConfig, policy: Politica): "igual" | "falta-caida" | "distinta" {
  const s = fromServerPolicy(policy, config);
  const same =
    s.capacidadTopPct === config.capacidadTopPct &&
    s.umbralCaidaActividadPct === config.umbralCaidaActividadPct &&
    s.tratarSinSenalComoRiesgo === config.tratarSinSenalComoRiesgo;
  if (!same) return "distinta";
  return policy.rules.some((r) => r.nombre === RULE_CAIDA) ? "igual" : "falta-caida";
}

/** ¿Los controles que sí se publican coinciden con la versión activa? */
export function matchesServer(config: LegoPolicyConfig, policy: Politica): boolean {
  const s = fromServerPolicy(policy, config);
  return (
    s.capacidadTopPct === config.capacidadTopPct &&
    s.umbralCaidaActividadPct === config.umbralCaidaActividadPct &&
    s.tratarSinSenalComoRiesgo === config.tratarSinSenalComoRiesgo &&
    policy.rules.some((r) => r.nombre === RULE_CAIDA)
  );
}
