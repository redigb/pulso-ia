import type { CSSProperties } from "react";

/** Paso del escalonado entre tarjetas de un mismo grupo `.sr` / `.sr-scale` (ver ScrollReveal.tsx). */
const STEP_MS = 80;

/**
 * Retraso de entrada para el ítem `i` de un grupo. `base` desplaza el grupo completo
 * (p. ej. la visualización de una tarjeta se asienta un paso después que la tarjeta).
 */
export function revealDelay(i: number, base = 0): CSSProperties {
  return { "--sr-d": `${base + i * STEP_MS}ms` } as CSSProperties;
}
