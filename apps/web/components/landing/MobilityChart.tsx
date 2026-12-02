"use client";

import { useId, useState, type CSSProperties } from "react";
import { FOCUS_LIGHT } from "./bentoTokens";
import { useInView } from "./useInView";

/**
 * Movilidad del vehículo (ejemplo ilustrativo): Origen → trayectoria → Última señal → ventana preventiva de 14 días.
 * `mode` sincroniza la gráfica con el módulo activo de la Solución:
 *   0 Predice  → resalta la última señal: la caída de ruta es evidencia, no entra al puntaje.
 *   1 Investiga → resalta el tramo de brecha de lectura verificada.
 *   2 Adapta   → dibuja el corte del Top 20 % que fija la política (Reglas Lego).
 * `scenario` alterna el caso que ve el jurado:
 *   "drop"  Caso A → caída real de movilidad con GPS sano: evidencia que respalda la alerta.
 *   "fault" Caso B → corte de señal GPS: la curva se interrumpe y el tramo sin lectura NO suma riesgo.
 * Los hitos son botones HTML reales sobre el SVG (teclado y tacto reciben el mismo tooltip que el mouse).
 */

const W = 720;
/** El viewBox suma aire arriba/abajo para que la gráfica llene la columna sin deformarse. */
const VB_Y = -36;
const VB_H = 426;
const PATH = "M56 290 C 130 288, 160 226, 220 222 S 310 252, 350 200 S 440 110, 520 96";
/** Escala de score → y: 0.00 abajo (y 320), 1.00 arriba (y 30). */
const scoreY = (s: number) => 320 - s * 290;
const THRESHOLD_Y = scoreY(0.6);
const WIN_X = 576;

export type Scenario = "drop" | "fault";

/** Caso B: la trayectoria real termina en el último ping; desde ahí solo hay ausencia de datos. */
const PATH_FAULT = "M56 290 C 130 288, 160 226, 220 222 S 310 252, 350 200";
const FAULT_LAST = { x: 520, y: 200 };

const POINTS = {
  drop: [
    { x: 56, y: 290, label: "Origen", time: "Hace 24 h (06:40)", note: "Cobertura: 90% · Lectura continua" },
    { x: 350, y: 200, label: "Desvío de ruta", time: "Hace 9 h (21:15)", note: "Cobertura: 90% · Fuera de la ruta habitual" },
    { x: 520, y: 96, label: "Última señal", time: "Hace 2 h (04:20)", note: "Cobertura: 90% · Ventana preventiva: 14 días" },
  ],
  fault: [
    { x: 56, y: 290, label: "Origen", time: "Hace 24 h (06:40)", note: "Cobertura: 90% · Lectura continua" },
    { x: 350, y: 200, label: "Último ping", time: "Hace 6 h (22:10)", note: "Voltaje del tracker bajo · Lectura válida" },
    { x: FAULT_LAST.x, y: FAULT_LAST.y, label: "Sin señal", time: "6 h sin lectura", note: "El puntaje no cambia · No penaliza" },
  ],
} as const;

const pct = (v: number, total: number) => `${(v / total) * 100}%`;
/** Posición vertical en % del contenedor, compensando el aire del viewBox. */
const pctY = (y: number) => `${((y - VB_Y) / VB_H) * 100}%`;

export function MobilityChart({ mode = 0, scenario = "drop" }: { mode?: 0 | 1 | 2; scenario?: Scenario }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const shown = hovered ?? 2;
  const uid = useId().replace(/:/g, "");
  const [revealRef, drawn] = useInView<HTMLDivElement>({ threshold: 0.4 });
  const fault = scenario === "fault";
  const points = POINTS[scenario];
  const p = points[shown];
  const left = (p.x / W) * 100;
  // Última señal: arriba a la izquierda, por encima del punto (zona libre de curva). Otros hitos: encima.
  const transform =
    shown === 2 && !fault
      ? "translate(calc(-100% - 20px), calc(-100% - 18px))"
      : `translate(${left < 20 ? "-12%" : "-50%"}, calc(-100% - 26px))`;
  const tipVars = { "--tt-left": `${left}%`, "--tt-top": pctY(p.y), "--tt-tf": transform } as CSSProperties;

  return (
    <div ref={revealRef} data-reveal={drawn ? "in" : "pending"} className="mc relative" onMouseLeave={() => setHovered(null)}>
      {/* Lectura del hito: en móvil va en flujo sobre el gráfico (nunca pisa la curva ni se sale);
          desde sm flota anclada al hito. Solo opacity + transform. */}
      <div
        aria-hidden="true"
        style={tipVars}
        className="mb-3 rounded-xl border border-[#DCE4EF] bg-white px-4 py-3 shadow-[0_12px_32px_-12px_rgba(16,31,80,0.35)] sm:pointer-events-none sm:absolute sm:top-[var(--tt-top)] sm:left-[var(--tt-left)] sm:z-10 sm:mb-0 sm:w-max sm:[transform:var(--tt-tf)] sm:transition-transform sm:duration-200 sm:ease-out motion-reduce:transition-none"
      >
        <p key={`${scenario}-${p.label}`} className="px-swap text-sm font-bold text-[#101F50]">
          {p.label} · <span className="font-data tabular-nums">{p.time}</span>
        </p>
        <p className="mt-1 text-[13px] font-medium text-[#475569] tabular-nums sm:whitespace-nowrap">{p.note}</p>
      </div>

      <div className="relative">
        <svg viewBox={`0 ${VB_Y} ${W} ${VB_H}`} className="block h-auto w-full overflow-visible" role="img" aria-labelledby={`${uid}-t`}>
          <title id={`${uid}-t`}>
            {fault
              ? "Caso B: la trayectoria GPS se interrumpe hace 6 horas por un corte de señal; el tramo sin lectura no suma riesgo."
              : "Caso A: trayectoria GPS ilustrativa desde el origen hasta la última señal, hace 2 horas, con la ventana preventiva de 14 días antes del vencimiento de la cuota."}
          </title>
          <defs>
            <linearGradient id={`${uid}-win`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#FFD000" stopOpacity="0.28" />
              <stop offset="1" stopColor="#FFD000" stopOpacity="0.08" />
            </linearGradient>
            <pattern id={`${uid}-hatch`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="8" stroke="#94A3B8" strokeWidth="2" strokeOpacity="0.35" />
            </pattern>
          </defs>

          {/* Grilla tenue */}
          <g stroke="#DCE4EF" strokeWidth="1" strokeDasharray="3 3">
            {[0, 60, 120, 180, 240, 300, 360].map((y) => (
              <line key={y} x1="24" x2={W - 16} y1={y} y2={y} />
            ))}
          </g>

          {/* Ventana preventiva: 14 días antes del vencimiento */}
          <g className="mc-window">
            <rect x={WIN_X} y="-20" width={W - 16 - WIN_X} height="380" rx="10" fill={`url(#${uid}-win)`} />
            <line x1={WIN_X} x2={WIN_X} y1="-20" y2="360" stroke="#C9A400" strokeWidth="1.5" strokeDasharray="4 4" />
            {/* Proyección punteada desde la última señal hacia la ventana */}
            <path className="mc-mode" data-on={!fault} d="M520 96 C 580 88, 630 78, 690 70" fill="none" stroke="#101F50" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
          </g>

          {/* 03 Adapta: corte del Top 20 % configurable */}
          <g className="mc-mode" data-on={mode === 2}>
            <line x1="24" x2={W - 16} y1={THRESHOLD_Y} y2={THRESHOLD_Y} stroke="#0069D9" strokeWidth="2" strokeDasharray="8 6" />
          </g>

          {/* 02 Investiga: tramo de brecha de lectura verificada */}
          <g className="mc-mode" data-on={!fault && mode === 1}>
            <rect x="520" y="-20" width={WIN_X - 520} height="380" fill="#0069D9" fillOpacity="0.1" />
            <path d={`M520 96 L ${WIN_X} 88`} fill="none" stroke="#0069D9" strokeWidth="3" strokeDasharray="3 6" strokeLinecap="round" />
          </g>

{/* Caso A · caída real: la curva llega a la última señal (evidencia para el analista) */}
          <g className="mc-mode" data-on={!fault}>
            <path className="mc-line" pathLength={1} d={PATH} fill="none" stroke="#00DCEB" strokeWidth="3.5" strokeLinecap="round" />
            <circle className="mc-node mc-node--mid" cx="350" cy="200" r="6" fill="#FFFFFF" stroke="#0069D9" strokeWidth="2.5" />
            <g className="mc-node mc-node--last">
              <circle className="mc-pulse" cx="520" cy="96" r="10" fill="#FFD000" />
              <circle cx="520" cy="96" r="17" fill="#FFD000" fillOpacity="0.28" />
              <circle cx="520" cy="96" r="8" fill="#FFD000" stroke="#101F50" strokeWidth="2" />
            </g>
            {/* 01 Predice: anillo sobre la última señal */}
            <circle className="mc-focus" data-on={mode === 0} cx="520" cy="96" r="22" fill="none" stroke="#0069D9" strokeWidth="2.5" />
          </g>

          {/* Caso B · corte de señal: trayectoria truncada + tramo sin lectura rayado, sin subida de riesgo */}
          <g className="mc-mode" data-on={fault}>
            <rect x="350" y="-20" width={WIN_X - 350} height="380" fill={`url(#${uid}-hatch)`} />
            <path d={PATH_FAULT} fill="none" stroke="#00DCEB" strokeWidth="3.5" strokeLinecap="round" />
            <path d={`M350 200 L ${FAULT_LAST.x} ${FAULT_LAST.y}`} fill="none" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="2 8" strokeLinecap="round" />
            <circle cx="350" cy="200" r="7" fill="#FFFFFF" stroke="#0069D9" strokeWidth="2.5" />
            <circle cx={FAULT_LAST.x} cy={FAULT_LAST.y} r="9" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="2.5" strokeDasharray="3 3" />
          </g>

          <circle cx="56" cy="290" r="9" fill="#101F50" stroke="#FFFFFF" strokeWidth="3" />
        </svg>

        {/* Etiquetas HTML: legibles a cualquier ancho */}
        <span aria-hidden="true" className="pointer-events-none absolute -translate-x-1/4 text-[13px] font-semibold whitespace-nowrap text-[#101F50] sm:-translate-x-1/2" style={{ left: pct(56, W), top: `calc(${pctY(290)} + 14px)` }}>
          Origen
        </span>
        <span aria-hidden="true" className="mc-window pointer-events-none absolute text-right text-xs leading-tight font-semibold whitespace-nowrap text-[#101F50]" style={{ right: `calc(${pct(16, W)} + 8px)`, bottom: `calc(${((VB_Y + VB_H - 360) / VB_H) * 100}% + 10px)` }}>
          Ventana
          <br />
          preventiva
          <span className="font-data mt-1 block text-sm font-bold tabular-nums">14 días</span>
        </span>
        <span
          aria-hidden="true"
          className="mc-mode font-data pointer-events-none absolute -translate-y-1/2 rounded-md bg-[#0069D9] px-2 py-0.5 text-xs font-bold text-white tabular-nums"
          data-on={mode === 2}
          style={{ left: `calc(${pct(24, W)} + 4px)`, top: pctY(THRESHOLD_Y) }}
        >
          Corte Top 20 %
        </span>
        <span
          aria-hidden="true"
          className="mc-mode -translate-x-[calc(100%-10px)] -translate-y-[calc(100%+22px)] sm:-translate-x-1/2 sm:translate-y-[30px] font-data pointer-events-none absolute rounded-md bg-[#101F50] px-2 py-1 text-xs font-bold whitespace-nowrap text-white tabular-nums"
          data-on={!fault && mode === 0}
          style={{ left: pct(520, W), top: pctY(96) }}
        >
          Ruta <span className="text-[#FFD000]">−38%</span> · evidencia
        </span>
        <span
          aria-hidden="true"
          className="mc-mode -translate-x-[calc(100%-10px)] -translate-y-[calc(100%+22px)] sm:-translate-x-1/2 sm:translate-y-[30px] pointer-events-none absolute rounded-md bg-[#0069D9] px-2 py-1 text-xs font-semibold whitespace-nowrap text-white"
          data-on={!fault && mode === 1}
          style={{ left: pct(520, W), top: pctY(96) }}
        >
          Brecha verificada
        </span>
        <span
          aria-hidden="true"
          className="mc-mode pointer-events-none absolute -translate-x-1/2 translate-y-[22px] rounded-md bg-[#475569] max-sm:hidden px-2 py-1 text-xs font-semibold whitespace-nowrap text-white"
          data-on={fault}
          style={{ left: pct(435, W), top: pctY(200) }}
        >
          Sin lectura · 6 h
        </span>

        {/* Hitos interactivos (44 px de área táctil) */}
        {points.map((pt, i) => (
          <button
            key={`${scenario}-${pt.label}`}
            type="button"
            aria-label={`${pt.label}: ${pt.time}. ${pt.note}`}
            onMouseEnter={() => setHovered(i)}
            onFocus={() => setHovered(i)}
            onBlur={() => setHovered(null)}
            onClick={() => setHovered(i)}
            className={`absolute size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full ${FOCUS_LIGHT}`}
            style={{ left: pct(pt.x, W), top: pctY(pt.y) }}
          />
        ))}
      </div>
    </div>
  );
}
