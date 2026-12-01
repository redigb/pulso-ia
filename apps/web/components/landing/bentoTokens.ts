/** Tokens compartidos del flujo Bento inferior de la landing (SECCIONES_BENTO_PULSE.md). */

/** Curva de desaceleración única para todo el bloque inferior. */
export const EASE = "ease-[cubic-bezier(0.16,1,0.3,1)]";

/** Anillo de foco sobre superficies claras: Signal Blue (cyan no alcanza 3:1 sobre blanco). */
export const FOCUS_LIGHT =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0069D9] focus-visible:ring-offset-2 focus-visible:ring-offset-white";

/** Anillo de foco sobre Midnight Navy: Cyan Telemetry. */
export const FOCUS_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00DCEB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101F50]";

/** CTA amarillo: respuesta táctil firme, sin rebote. */
export const CTA_YELLOW = `inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#FFD000] font-semibold text-[#101F50] transition-[background-color,transform] duration-150 ${EASE} hover:bg-[#FFE042] active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100`;

/** Curva única de Solución · Tecnología · Impacto (PULIDO_SOLUCION_TECNOLOGIA_IMPACTO.md §6). */
export const PX_EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

/** Foco cian sobre Midnight Navy. */
export const PX_FOCUS_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00DCEB] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101F50]";

/** Foco sobre superficies claras: Pulse Blue (el cian no alcanza 3:1 sobre blanco). */
export const PX_FOCUS_LIGHT =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0069D9] focus-visible:ring-offset-2 focus-visible:ring-offset-white";

/** Respuesta táctil de todos los botones/enlaces grandes. */
export const PX_PRESS = `transition-[background-color,border-color,transform] duration-150 ${PX_EASE} active:scale-[0.98] motion-reduce:active:scale-100`;
