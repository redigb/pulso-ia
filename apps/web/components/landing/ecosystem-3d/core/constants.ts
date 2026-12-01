/** Parámetros paramétricos del diorama PULSE AI (ESCENA_3D_ECOSISTEMA §3–§5). */

export const PALETTE = {
  bgDeep: "#040A1C",
  bgHeroStart: "#071230",
  bgHeroMid: "#101F50",
  roadSurface: "#0B1738",
  roadSlabSide: "#060F28",
  platformDeck: "#0C1A42",
  cyanNeon: "#00DCEB",
  blueCarMain: "#1E6BFF",
  blueCarLight: "#4EA1FF",
  goldRisk: "#FFD000",
  tailRed: "#FF2A55",
  iceWhite: "#F0F7FF",
} as const;

export const ROAD = {
  width: 4.2,
  halfW: 2.1,
  // Más largo que el relieve: la avenida sale de cuadro en vez de terminar a la vista.
  mainHalfLen: 34,
  crossHalfLen: 11.5,
  cornerR: 0.95,
  slabDepth: 0.44,
  bevel: 0.035,
  edgeInset: 0.14,
  edgeWidth: 0.045,
  edgeY: 0.012,
  dashPitch: 1.15,
  dashStart: 3.15,
  dashLen: 0.56,
  dashWidth: 0.075,
} as const;

/** Giro del diorama: la cruz ortogonal local queda en diagonal SW → NE frente a la cámara. */
export const WORLD_YAW = Math.PI * 0.2;

export const TERRAIN = {
  baseY: -0.42,
  width: 40,
  depth: 26,
  segX: 72,
  segZ: 48,
} as const;

export const PLATFORM = {
  position: [5.4, 3.85, -6.2] as const,
  size: 4.4,
  radius: 0.55,
  depth: 0.24,
  bevel: 0.04,
  floatAmp: 0.035,
} as const;

/** Circuito del auto secundario en coordenadas de la forma (x, y) del tablero; mundo local = (x, 0, −y). */
export const PLATFORM_ROUTE: readonly (readonly [number, number])[] = [
  [-1.45, -1.25],
  [-0.2, -1.5],
  [1.15, -1.2],
  [1.45, -0.2],
  [0.55, 0.25],
  [-0.65, 0.05],
  [-1.4, 0.75],
  [-0.9, 1.5],
  [0.55, 1.45],
  [1.3, 0.95],
  [0.9, 0.55],
  [-0.2, 0.9],
  [-1.6, 0.1],
];

export const TOWER = {
  position: [6.4, 1.25, 3.6] as const,
  scale: 1.2,
  blockW: 3.15,
  blockH: 0.72,
  blockR: 0.12,
  depth: 0.92,
  bevel: 0.045,
  stepY: 0.88,
  hoverZ: 0.34,
} as const;

export type TowerLevel = {
  label: string;
  block: string;
  icon: string;
  ink: string;
  glyph: "bars" | "shield" | "check" | "gauge" | "target";
};

/** De la base (0) a la cima (4). */
export const TOWER_LEVELS: readonly TowerLevel[] = [
  { label: "Detección", block: "#0E1C4A", icon: PALETTE.cyanNeon, ink: "#FFFFFF", glyph: "target" },
  { label: "Puntuación", block: "#12245C", icon: PALETTE.cyanNeon, ink: "#FFFFFF", glyph: "gauge" },
  // Bloque destacado: tinta marina en lugar de blanca para que la etiqueta se lea (blanco sobre cian ≈ 1.6:1).
  { label: "Cumplimiento", block: "#00C4DE", icon: "#04122E", ink: "#04122E", glyph: "check" },
  { label: "Fraude", block: "#16368F", icon: PALETTE.cyanNeon, ink: "#FFFFFF", glyph: "shield" },
  { label: "Riesgo", block: "#142663", icon: PALETTE.goldRisk, ink: "#FFFFFF", glyph: "bars" },
];

export const CAR = {
  wheelRadius: 0.2,
  laneZ: 0.92,
  laneZCross: 0.55,
  mainSpeed: 0.075,
  platformScale: 0.62,
  platformLapsPerSec: 0.14,
} as const;

export const CAMERA = {
  fov: 30,
  near: 0.5,
  far: 120,
  /** `dir` = orientación de la cámara (spec: (−11.5, 10.8, 13.5) − target); `dist` = distancia al target. */
  desktop: { dir: [-11.5, 10.8, 13.5] as const, dist: 38, target: [1.2, 0.8, -0.8] as const, shift: -0.22 },
  compact: { dir: [-13.5, 13, 16] as const, dist: 50, target: [2.6, 1.2, -0.6] as const, shift: 0 },
  parallax: { x: 0.45, y: 0.25, lambda: 4.5 },
  scrollDrop: 2.2,
} as const;

export const RENDER = {
  exposure: 1.12,
  envIntensity: 0.55,
  maxPixelRatio: 2,
} as const;
