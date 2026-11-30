import { SIGNAL, TRAFFIC } from "./constants";

/**
 * Coreografía de la flota como funciones puras del tiempo de ciclo.
 * Cada vehículo y el semáforo leen la misma línea de tiempo: la escena se repite idéntica, sin derivas.
 */

export type Motion = {
  /** Arco-longitud recorrida desde el origen de la autopista. */
  s: number;
  /** Rapidez (unidades/s) y aceleración longitudinal (unidades/s²). */
  speed: number;
  accel: number;
  /** Fuera de la ventana del vehículo: aparcado fuera de cuadro. */
  active: boolean;
};

const wrap = (t: number, period: number) => ((t % period) + period) % period;

/** Perfil del vehículo preventivo: crucero → frenada suave → espera → arranque → crucero. */
function preventivePlan() {
  const v = TRAFFIC.cruise;
  const brakeTime = (2 * TRAFFIC.brakeDistance) / v; // rampa coseno: distancia = v·T/2
  const brakeAt = (SIGNAL.stopS - SIGNAL.stopGap - TRAFFIC.brakeDistance) / v;
  const stopAt = brakeAt + brakeTime;
  const goAt = stopAt + TRAFFIC.holdTime;
  const cruiseAt = goAt + TRAFFIC.accelTime;
  return { v, brakeTime, brakeAt, stopAt, goAt, cruiseAt };
}

export const PLAN = preventivePlan();
/** Punto de detención del vehículo preventivo (centro del coche). */
const HOLD_S = SIGNAL.stopS - SIGNAL.stopGap;

export const ONCOMING_START = (length: number) =>
  TRAFFIC.preventiveStart + PLAN.stopAt + TRAFFIC.holdTime / 2 - (length - SIGNAL.stopS) / TRAFFIC.oncomingSpeed;

export function normalMotion(t: number, length: number, out: Motion) {
  const tau = wrap(t - TRAFFIC.normalStart, TRAFFIC.period);
  out.s = TRAFFIC.cruise * tau;
  out.speed = TRAFFIC.cruise;
  out.accel = 0;
  out.active = out.s <= length;
  return out;
}

export function preventiveMotion(t: number, length: number, out: Motion) {
  const tau = wrap(t - TRAFFIC.preventiveStart, TRAFFIC.period);
  const { v, brakeTime, brakeAt, stopAt, goAt, cruiseAt } = PLAN;
  const sBrake = HOLD_S - TRAFFIC.brakeDistance;
  const accelDist = (v * TRAFFIC.accelTime) / 2;

  if (tau < brakeAt) {
    out.s = v * tau;
    out.speed = v;
    out.accel = 0;
  } else if (tau < stopAt) {
    const x = (tau - brakeAt) / brakeTime;
    out.s = sBrake + ((v * brakeTime) / 2) * (x + Math.sin(Math.PI * x) / Math.PI);
    out.speed = (v * (1 + Math.cos(Math.PI * x))) / 2;
    out.accel = ((-v * Math.PI) / (2 * brakeTime)) * Math.sin(Math.PI * x);
  } else if (tau < goAt) {
    out.s = HOLD_S;
    out.speed = 0;
    out.accel = 0;
  } else if (tau < cruiseAt) {
    const x = (tau - goAt) / TRAFFIC.accelTime;
    out.s = HOLD_S + accelDist * (x - Math.sin(Math.PI * x) / Math.PI);
    out.speed = (v * (1 - Math.cos(Math.PI * x))) / 2;
    out.accel = ((v * Math.PI) / (2 * TRAFFIC.accelTime)) * Math.sin(Math.PI * x);
  } else {
    out.s = HOLD_S + accelDist + v * (tau - cruiseAt);
    out.speed = v;
    out.accel = 0;
  }
  out.active = out.s <= length;
  return out;
}

/** Carril contrario: recorre la autopista de abajo arriba (s decreciente). */
export function oncomingMotion(t: number, length: number, out: Motion) {
  const tau = wrap(t - ONCOMING_START(length), TRAFFIC.period);
  out.s = length - TRAFFIC.oncomingSpeed * tau;
  out.speed = TRAFFIC.oncomingSpeed;
  out.accel = 0;
  out.active = out.s >= 0;
  return out;
}

const smoothstep = (e0: number, e1: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return k * k * (3 - 2 * k);
};

/** Ventana [a, b] con bordes suavizados de ancho `fade`. */
const window01 = (x: number, a: number, b: number, fade: number) =>
  smoothstep(a - fade, a, x) * (1 - smoothstep(b, b + fade, x));

/** Mezcla del semáforo: 0 = cian, 1 = amarillo. */
export function signalMix(t: number) {
  const tau = wrap(t - TRAFFIC.preventiveStart, TRAFFIC.period);
  return window01(tau, PLAN.brakeAt - TRAFFIC.yellowLead, PLAN.goAt - TRAFFIC.reaction, SIGNAL.fade);
}

/** Presencia del aviso de caída de actividad sobre el vehículo preventivo. */
export function alertLevel(t: number) {
  const tau = wrap(t - TRAFFIC.preventiveStart, TRAFFIC.period);
  return window01(tau, PLAN.brakeAt + PLAN.brakeTime * 0.45, PLAN.goAt + 0.5, 0.6);
}

/** Atenuación de luces en los extremos fuera de cuadro. */
export function edgeLevel(s: number, length: number) {
  return smoothstep(0, 2.5, s) * (1 - smoothstep(length - 2.5, length, s));
}
