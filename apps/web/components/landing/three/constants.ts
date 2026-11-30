import * as THREE from "three";

/** Paleta exacta de la escena (ESCENA_3D_AUTOPISTA §1). */
export const PULSE_PALETTE = {
  bgDeep: "#071230",
  bgMid: "#101F50",
  bgEnd: "#FFFFFF",
  neonCyan: "#00DCEB",
  pulseYellow: "#FFD000",
  asphaltDark: "#09132B",
  carBody: "#123B8A",
  glassTint: "#050C1F",
  headlight: "#E6FCFF",
  tailLight: "#FF3B5C",
} as const;

/* ───────────── Autopista ───────────── */

/**
 * Trazado en S construido con arcos reales (radio constante) sobre el plano XZ:
 * nace fuera de cuadro en la esquina superior derecha, gira a la izquierda (curva principal, semáforo),
 * contragira a la derecha y sale por el borde inferior. Ningún extremo queda dentro del encuadre.
 */
export const ROUTE = {
  start: { x: 25.95, z: -31.92 },
  /** Rumbo inicial en grados sobre XZ (0° = +X, 90° = +Z, hacia la cámara). */
  heading: 125,
  /** Tramos: [longitud] recto, o [radio, giro°] (giro < 0 = izquierda para el conductor). */
  segments: [[20], [9.46, -95], [10.56, 75], [16.5]] as readonly (readonly number[])[],
  /** Separación de los puntos de control de la Catmull-Rom. */
  spacing: 3.2,
  /** Descenso suave hacia la cámara: da volumen al canto de la calzada. */
  heightStart: 3.0,
  heightEnd: -2.4,
} as const;
export const HIGHWAY_SEGMENTS = 640;

export const ROAD = {
  width: 3.2,
  thickness: 0.38,
  curbHeight: 0.1,
  curbWidth: 0.16,
  chamfer: 0.06,
  textureRepeatLength: 4,
} as const;

/** Borde único y fino sobre cada bordillo: una sola línea cian, sin doble capa. */
export const EDGE = {
  offset: ROAD.width / 2 - ROAD.curbWidth / 2,
  width: 0.05,
  lift: 0.004,
} as const;

export const DASHES = {
  count: 60,
  size: [0.07, 0.006, 0.5] as const,
  lift: 0.004,
} as const;

export const UP = new THREE.Vector3(0, 1, 0);

/* ───────────── Vehículo ───────────── */

export const CAR = {
  length: 2.15,
  width: 0.94,
  wheelRadius: 0.2,
  wheelBase: 0.64,
  track: 0.4,
  laneOffset: 0.68,
} as const;

export const BANK = {
  /** Alabeo ∝ aceleración lateral (v²·κ): el coche detenido no se inclina. */
  gain: 0.05,
  max: 0.12,
  lambda: 6.0,
  /** Cabeceo ∝ aceleración longitudinal: el morro baja al frenar. */
  pitchGain: 0.03,
  pitchMax: 0.05,
} as const;

/* ───────────── Semáforo y coreografía ───────────── */

export const SIGNAL = {
  /** Posición del semáforo en la curva principal (arco-longitud desde el origen). */
  s: 30.2,
  /** Línea de detención, antes del semáforo. */
  stopS: 27.9,
  /** El morro se detiene antes de la línea, no encima. */
  stopGap: CAR.length / 2 + 0.4,
  /** Lado exterior de la curva izquierda = lado derecho del carril de bajada. */
  lateral: ROAD.width / 2 - ROAD.curbWidth / 2,
  postHeight: 1.85,
  /** Escala del conjunto: legible a la distancia de cámara. */
  scale: 2.1,
  /** Transición cian ↔ amarillo (s). */
  fade: 0.45,
} as const;

/**
 * Línea de tiempo cerrada de período `period` (s). Todo se deriva de ella, sin física acumulativa:
 * misma escena en cada ciclo, sin derivas ni choques.
 */
export const TRAFFIC = {
  period: 21,
  cruise: 4.6,
  /** Vehículo 1 · flujo normal: entra en t = 0. */
  normalStart: 0,
  /** Vehículo 2 · caso preventivo: entra unos segundos después. */
  preventiveStart: 3.6,
  brakeDistance: 6.5,
  holdTime: 2.6,
  accelTime: 2.2,
  /** El semáforo cambia a amarillo justo antes de que el vehículo 2 empiece a frenar. */
  yellowLead: 0.5,
  /** Tiempo de reacción al volver a cian. */
  reaction: 0.35,
  /** Vehículo 3 · carril contrario, cruza mientras el vehículo 2 espera. */
  oncomingSpeed: 5.2,
} as const;

/** Carrocerías satinadas de la flota. */
export const FLEET = {
  normal: { body: "#1D4FA8", headlight: "#9AF3FA", accent: PULSE_PALETTE.neonCyan },
  preventive: { body: "#D6DCE8", headlight: "#F4FBFF", accent: PULSE_PALETTE.pulseYellow },
  oncoming: { body: "#384357", headlight: "#E6FCFF", accent: PULSE_PALETTE.neonCyan },
} as const;

/* ───────────── Cámara ───────────── */

export const CAMERA = {
  /** Campo de visión vertical de referencia para `refAspect`; se conserva el horizontal en otros formatos. */
  fov: 30,
  refAspect: 0.85,
  near: 0.1,
  far: 200,
  basePos: new THREE.Vector3(21.86, 48.84, 31.75),
  target: new THREE.Vector3(15.0, 0, -3.36),
  parallax: { x: 1.4, y: 0.8, z: 0.6, lookX: 0.4, lookY: 0.25, lambda: 4.2 },
  scrollDrop: 3,
} as const;

/* ───────────── Post-procesado ───────────── */

export const RENDER = {
  exposure: 1.0,
  envSigma: 0.04,
  envIntensity: 0.75,
  maxPixelRatio: 2,
} as const;

/** Pausa del loop cuando el hero ya no está en pantalla. */
export const PAUSE_SCROLL_THRESHOLD = 0.45;
