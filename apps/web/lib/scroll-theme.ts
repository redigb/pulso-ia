/**
 * Rampa cromática continua de la landing (scrollProgress 0 → 1).
 * Utilidades puras, sin dependencias ni acceso a `window`.
 */

export type RGB = { r: number; g: number; b: number };
export type ColorStop = { at: number; color: string };
export type NumberStop = { at: number; value: number };

export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace("#", ""), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export const lerpRgb = (a: RGB, b: RGB, t: number): RGB => ({
  r: lerp(a.r, b.r, t),
  g: lerp(a.g, b.g, t),
  b: lerp(a.b, b.b, t),
});

export const lerpHexColor = (a: string, b: string, t: number): RGB => lerpRgb(hexToRgb(a), hexToRgb(b), t);

export const rgbString = ({ r, g, b }: RGB, alpha = 1) =>
  alpha >= 1
    ? `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`
    : `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${alpha.toFixed(3)})`;

/** Luminancia relativa WCAG (0 = negro, 1 = blanco). */
export function relativeLuminance({ r, g, b }: RGB) {
  const ch = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function findSegment<T extends { at: number }>(stops: T[], t: number): [T, T, number] {
  const x = clamp(t);
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i].at) {
      const a = stops[i - 1];
      const b = stops[i];
      return [a, b, (x - a.at) / Math.max(1e-6, b.at - a.at)];
    }
  }
  const last = stops[stops.length - 1];
  return [last, last, 0];
}

export function sampleMultiStopColor(stops: ColorStop[], t: number, ease?: (i: number, u: number) => number): RGB {
  const [a, b, u] = findSegment(stops, t);
  const i = stops.indexOf(b);
  return lerpHexColor(a.color, b.color, ease ? ease(i, u) : u);
}

export function sampleMultiStopNumber(stops: NumberStop[], t: number) {
  const [a, b, u] = findSegment(stops, t);
  return lerp(a.value, b.value, u);
}

/* ───────────── Rampa oficial ───────────── */

/** Fondo: el hero se queda en marino, el aclarado ocurre entre 0.20 y 0.85, blanco puro al 100%. */
export const BG_STOPS: ColorStop[] = [
  { at: 0, color: "#101F50" },
  { at: 0.18, color: "#182D6B" },
  { at: 0.35, color: "#1E3572" },
  { at: 0.6, color: "#C6D6EE" },
  { at: 0.85, color: "#F4F7FB" },
  { at: 1, color: "#FFFFFF" },
];

/**
 * El tramo 0.35 → 0.60 cruza la luminancia media, donde ni texto claro ni oscuro
 * alcanzan contraste. Un easing cúbico lo atraviesa en ~3% del scroll.
 */
const BG_EASE = (segmentEnd: number, u: number) => (segmentEnd === 3 ? easeInOutCubic(u) : u);

/** Alfas de las ondas por tramo (la tabla del spec); el color lo decide la luminancia del fondo. */
const WAVE_BASE_ALPHA: NumberStop[] = [
  { at: 0, value: 0.14 },
  { at: 0.35, value: 0.16 },
  { at: 0.6, value: 0.18 },
  { at: 0.85, value: 0.11 },
  { at: 1, value: 0.09 },
];
const WAVE_ACCENT_ALPHA: NumberStop[] = [
  { at: 0, value: 0.48 },
  { at: 0.35, value: 0.42 },
  { at: 0.6, value: 0.36 },
  { at: 0.85, value: 0.24 },
  { at: 1, value: 0.2 },
];

const WHITE = hexToRgb("#FFFFFF");
const ICE = hexToRgb("#E2F1FF");
const NAVY = hexToRgb("#101F50");
const CYAN = hexToRgb("#00DCEB");
const CYAN_2 = hexToRgb("#18C8EC");
const BLUE = hexToRgb("#0069D9");

const FG_DARK = WHITE;
const FG_LIGHT = NAVY;
const MUTED_DARK = hexToRgb("#CBD5E1");
const MUTED_LIGHT = hexToRgb("#475569");
const ACCENT_TEXT_DARK = hexToRgb("#5CEEFF");
const ACCENT_TEXT_LIGHT = BLUE;

/**
 * Luminancia donde texto blanco y texto marino tienen el mismo contraste (~0.21).
 * El texto cambia de tinta en ese umbral (sin grises intermedios; la suavidad la
 * pone `transition: color` en CSS). Las ondas, decorativas, cruzan en una banda.
 */
const INK_THRESHOLD = 0.21;
const WAVE_FLIP_FROM = 0.15;
const WAVE_FLIP_TO = 0.27;

export type ScrollTheme = {
  bg: RGB;
  /** 0 = tinta clara sobre fondo oscuro, 1 = tinta oscura sobre fondo claro. */
  ink: 0 | 1;
  waveBase: RGB;
  waveBaseAlpha: number;
  waveAccent: RGB;
  waveAccentAlpha: number;
  fg: string;
  fgMuted: string;
  accentText: string;
  surfaceBorder: string;
};

/** Tinta clara reforzada para fondos azul medio (L 0.21–0.6), donde el slate oficial no llega a AA. */
const MUTED_LIGHT_DEEP = NAVY;
const ACCENT_TEXT_LIGHT_DEEP = NAVY;
const ACCENT_TEXT_DARK_PALE = hexToRgb("#D4FBFF");

export function sampleScrollTheme(p: number): ScrollTheme {
  const bg = sampleMultiStopColor(BG_STOPS, p, BG_EASE);
  const lum = relativeLuminance(bg);
  const ink = lum < INK_THRESHOLD ? 0 : 1;
  const waveInk = smoothstep(WAVE_FLIP_FROM, WAVE_FLIP_TO, lum);
  // 0 en azul medio → 1 cerca del blanco: los tonos oficiales vuelven solo cuando tienen contraste.
  const lightness = smoothstep(0.3, 0.85, lum);
  const mutedLight = lerpRgb(MUTED_LIGHT_DEEP, MUTED_LIGHT, lightness);
  // Simétrico del lado oscuro: al acercarse al umbral, la tinta clara sube hacia el blanco.
  const nearFlip = smoothstep(0.06, INK_THRESHOLD, lum);
  const mutedDark = lerpRgb(MUTED_DARK, WHITE, nearFlip);
  const accentTextDark = lerpRgb(ACCENT_TEXT_DARK, ACCENT_TEXT_DARK_PALE, nearFlip);
  const accentTextLight = lerpRgb(ACCENT_TEXT_LIGHT_DEEP, ACCENT_TEXT_LIGHT, lightness);

  // Refuerzo de contraste en el cruce medio (campana centrada en 0.5).
  const bell = Math.sin(clamp((p - 0.3) / 0.4) * Math.PI) * 0.06;

  const waveBase = lerpRgb(lerpRgb(WHITE, ICE, clamp(p / 0.35)), NAVY, waveInk);
  const waveAccent = lerpRgb(lerpRgb(CYAN, CYAN_2, clamp(p / 0.35)), BLUE, waveInk);

  return {
    bg,
    ink,
    waveBase,
    waveBaseAlpha: sampleMultiStopNumber(WAVE_BASE_ALPHA, p) + bell,
    waveAccent,
    waveAccentAlpha: sampleMultiStopNumber(WAVE_ACCENT_ALPHA, p) + bell,
    fg: rgbString(lerpRgb(FG_DARK, FG_LIGHT, ink)),
    fgMuted: rgbString(lerpRgb(mutedDark, mutedLight, ink)),
    accentText: rgbString(lerpRgb(accentTextDark, accentTextLight, ink)),
    surfaceBorder: rgbString(lerpRgb(WHITE, NAVY, ink), lerp(0.16, 0.1, ink)),
  };
}
