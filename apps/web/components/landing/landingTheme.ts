import {
  clamp,
  hexToRgb,
  lerp,
  lerpRgb,
  relativeLuminance,
  rgbString,
  smoothstep,
  type RGB,
} from "@/lib/scroll-theme";

/**
 * Rampa de la landing con autopista 3D (ESCENA_3D_AUTOPISTA §5.2):
 * #071230 / #101F50 → #FFFFFF en 0 → 1, por tramos con smoothstep.
 * El texto cambia de tinta en la luminancia de igual contraste (sin grises intermedios).
 */

const TOP_STOPS = [
  { at: 0, c: hexToRgb("#071230") },
  { at: 0.25, c: hexToRgb("#0B1840") },
  { at: 0.65, c: hexToRgb("#4C6AA8") },
  { at: 1, c: hexToRgb("#FFFFFF") },
];
const BOTTOM_STOPS = [
  { at: 0, c: hexToRgb("#101F50") },
  { at: 0.25, c: hexToRgb("#172B6B") },
  { at: 0.65, c: hexToRgb("#8FA8D6") },
  { at: 1, c: hexToRgb("#FFFFFF") },
];

function sample(stops: { at: number; c: RGB }[], p: number): RGB {
  const x = clamp(p);
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i].at) {
      const a = stops[i - 1];
      const b = stops[i];
      return lerpRgb(a.c, b.c, smoothstep(a.at, b.at, x));
    }
  }
  return stops[stops.length - 1].c;
}

/** Luminancia donde #F8FAFC y #071230 ofrecen el mismo contraste. */
const INK_FLIP = 0.19;

export type LandingTheme = {
  vars: Record<string, string>;
  /** "light" = tinta clara sobre fondo oscuro; "dark" = tinta oscura sobre fondo claro. */
  ink: "light" | "dark";
};

export function sampleLandingTheme(p: number): LandingTheme {
  const top = sample(TOP_STOPS, p);
  const bottom = sample(BOTTOM_STOPS, p);
  // El texto suelto vive sobre todo en el centro del viewport: decide la mezcla de ambos extremos.
  const lum = relativeLuminance(lerpRgb(top, bottom, 0.5));
  const dark = lum >= INK_FLIP;

  // Cerca del blanco puro los grises de apoyo pueden volver a ser más suaves.
  const settle = smoothstep(0.45, 0.95, lum);

  const vars: Record<string, string> = {
    "--scroll-progress": p.toFixed(4),
    "--page-bg-top": rgbString(top),
    "--page-bg-bottom": rgbString(bottom),
    "--scene-opacity": lerp(1, 0.15, smoothstep(0, 0.35, p)).toFixed(3),
  };

  if (dark) {
    Object.assign(vars, {
      "--fg-primary": "#071230",
      "--fg-secondary": rgbString(lerpRgb(hexToRgb("#13254F"), hexToRgb("#33415C"), settle)),
      "--fg-muted": rgbString(lerpRgb(hexToRgb("#1D2F5E"), hexToRgb("#52647A"), settle)),
      "--accent-ink": "#0058B8",
      "--card-glass-bg": "rgb(255 255 255 / 0.78)",
      "--nav-glass-bg": "rgb(255 255 255 / 0.72)",
      "--glass-border": "rgb(7 18 48 / 0.10)",
      "--glass-specular": "rgb(255 255 255 / 0.9)",
      "--card-shadow": "rgb(16 31 80 / 0.16)",
      "--chip-bg": "rgb(7 18 48 / 0.05)",
    });
  } else {
    // Al acercarse al cruce, la tinta clara sube hacia el blanco para sostener el contraste.
    const nearFlip = smoothstep(0.05, INK_FLIP, lum);
    Object.assign(vars, {
      "--fg-primary": "#F8FAFC",
      "--fg-secondary": rgbString(lerpRgb(hexToRgb("#C5D3EA"), hexToRgb("#F1F5FB"), nearFlip)),
      "--fg-muted": rgbString(lerpRgb(hexToRgb("#9FB3D6"), hexToRgb("#E2EAF6"), nearFlip)),
      "--accent-ink": "#5CEEFF",
      "--card-glass-bg": `rgb(11 24 58 / ${lerp(0.56, 0.7, nearFlip).toFixed(3)})`,
      "--nav-glass-bg": "rgb(7 18 48 / 0.55)",
      "--glass-border": "rgb(255 255 255 / 0.14)",
      "--glass-specular": "rgb(255 255 255 / 0.22)",
      "--card-shadow": "rgb(2 8 28 / 0.55)",
      "--chip-bg": "rgb(255 255 255 / 0.06)",
    });
  }

  return { vars, ink: dark ? "dark" : "light" };
}
