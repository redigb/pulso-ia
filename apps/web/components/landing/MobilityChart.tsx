"use client";

import { useId, useState } from "react";
import { EASE, FOCUS_LIGHT } from "./bentoTokens";
import { useInView } from "./useInView";

/**
 * Movilidad del vehículo (ejemplo ilustrativo de 24 h): Origen → trayectoria → Última señal.
 * Tres hitos son botones HTML reales posicionados sobre el SVG, así el teclado y el tacto
 * reciben el mismo tooltip que el mouse. El tooltip no ocupa layout: solo opacity + transform.
 */

const W = 640;
const H = 220;
const PATH = "M64 172 C 140 170, 170 128, 236 126 S 330 150, 372 118 S 470 62, 566 58";

const POINTS = [
  { x: 64, y: 172, label: "Origen", time: "Hace 24 h · 06:40", note: "Cobertura: 92% · Lectura continua", tone: "navy" },
  { x: 372, y: 118, label: "Desvío de ruta", time: "Hace 9 h · 21:15", note: "Cobertura: 92% · Fuera de la ruta habitual", tone: "blue" },
  { x: 566, y: 58, label: "Última señal", time: "Hace 2 h · 04:20", note: "Cobertura: 92% · Sin lecturas desde entonces", tone: "yellow" },
] as const;

/**
 * `focus`: hito que la capacidad seleccionada fija en el gráfico. Sin hover, el tooltip queda anclado ahí
 * y el nodo recibe un anillo cian; el hover/foco del usuario siempre tiene prioridad.
 */
export function MobilityChart({ focus }: { focus?: number } = {}) {
  const [hovered, setActiveState] = useState<number | null>(null);
  // Último hito mostrado: el tooltip conserva su contenido mientras se desvanece.
  const [lastHover, setLast] = useState(2);
  const active = hovered ?? focus ?? null;
  const last = hovered ?? focus ?? lastHover;
  const setActive = (next: number | null | ((cur: number | null) => number | null)) => {
    const value = typeof next === "function" ? next(hovered) : next;
    setActiveState(value);
    if (value !== null) setLast(value);
  };
  const uid = useId().replace(/:/g, "");
  // La trayectoria se traza la primera vez que el gráfico entra en pantalla.
  const [revealRef, drawn] = useInView<HTMLDivElement>({ threshold: 0.45 });

  return (
    <div ref={revealRef} data-reveal={drawn ? "in" : "pending"} className="mc relative" onMouseLeave={() => setActive(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" role="img" aria-labelledby={`${uid}-t`}>
        <title id={`${uid}-t`}>
          Trayectoria ilustrativa de 24 horas desde el origen, con un desvío de ruta, hasta la última señal verificable.
        </title>
        <defs>
          <linearGradient id={`${uid}-g`} x1="64" y1="0" x2="566" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#0069D9" />
            <stop offset="1" stopColor="#00DCEB" />
          </linearGradient>
        </defs>

        {/* Grilla tenue */}
        <g stroke="#DCE4EF" strokeWidth="1" strokeDasharray="3 3">
          {[40, 90, 140, 190].map((y) => (
            <line key={y} x1="24" x2={W - 24} y1={y} y2={y} />
          ))}
          {[160, 320, 480].map((x) => (
            <line key={x} x1={x} x2={x} y1="24" y2={H - 20} />
          ))}
        </g>

        {/* Brecha sin lecturas tras la última señal */}
        <path className="mc-gap" d="M566 58 L 616 40" fill="none" stroke="#94A3B8" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />

        <path className="mc-line" pathLength={1} d={PATH} fill="none" stroke={`url(#${uid}-g)`} strokeWidth="3.5" strokeLinecap="round" />

        {/* Nodos */}
        <circle cx="64" cy="172" r="9" fill="#101F50" stroke="#FFFFFF" strokeWidth="3" />
        <circle className="mc-node mc-node--mid" cx="372" cy="118" r="6" fill="#FFFFFF" stroke="#0069D9" strokeWidth="2.5" />
        <g className="mc-node mc-node--last">
          {/* Pulso continuo: anillo que se expande y se desvanece (solo transform + opacity) */}
          <circle className="mc-pulse" cx="566" cy="58" r="10" fill="#FFD000" />
          <circle cx="566" cy="58" r="16" fill="#FFD000" fillOpacity="0.25" />
          <circle cx="566" cy="58" r="8" fill="#FFD000" stroke="#101F50" strokeWidth="2" />
        </g>

        {/* Anillo de enfoque: sigue a la capacidad seleccionada (solo transform + opacity) */}
        {POINTS.map((p, i) => (
          <circle
            key={p.label}
            className="mc-focus"
            data-on={focus === i}
            cx={p.x}
            cy={p.y}
            r="17"
            fill="none"
            stroke="#00DCEB"
            strokeWidth="2.5"
          />
        ))}
      </svg>

      {/* Etiquetas en HTML: tamaño legible a cualquier ancho (el texto SVG escala con el viewBox) */}
      <span aria-hidden="true" className="pointer-events-none absolute -translate-x-1/2 text-xs font-semibold whitespace-nowrap text-[#101F50] sm:text-[13px]" style={{ left: `${(64 / W) * 100}%`, top: `calc(${(172 / H) * 100}% + 14px)` }}>
        Origen
      </span>
      <span aria-hidden="true" className="mc-label pointer-events-none absolute -translate-x-1/2 -translate-y-full text-xs font-semibold whitespace-nowrap text-[#101F50] sm:text-[13px]" style={{ left: `${(566 / W) * 100}%`, top: `calc(${(58 / H) * 100}% - 16px)` }}>
        Última señal
      </span>

      {/* Hitos interactivos (≥44 px de área táctil) */}
      {POINTS.map((p, i) => (
        <button
          key={p.label}
          type="button"
          aria-describedby={active === i ? `${uid}-tip` : undefined}
          aria-label={`${p.label}: ${p.time}. ${p.note}`}
          onMouseEnter={() => setActive(i)}
          onFocus={() => setActive(i)}
          onBlur={() => setActive(null)}
          onClick={() => setActive((cur) => (cur === i ? null : i))}
          className={`absolute size-11 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full ${FOCUS_LIGHT}`}
          style={{ left: `${(p.x / W) * 100}%`, top: `${(p.y / H) * 100}%` }}
        />
      ))}

      {/* Tooltip: siempre montado, sin layout shift */}
      <div
        id={`${uid}-tip`}
        role="tooltip"
        aria-hidden={active === null}
        className={[
          "pointer-events-none absolute z-10 w-max max-w-[15rem] rounded-xl border border-[#DCE4EF] bg-white px-3.5 py-2.5 shadow-[0_8px_24px_-8px_rgba(16,31,80,0.25)]",
          `transition-[opacity,transform] duration-150 ${EASE} motion-reduce:transition-opacity`,
          active === null ? "opacity-0" : "opacity-100",
        ].join(" ")}
        style={(() => {
          const p = POINTS[last];
          const left = (p.x / W) * 100;
          const shift = left < 20 ? "0%" : left > 80 ? "-100%" : "-50%";
          const below = p.y < H / 2;
          return {
            left: `${left}%`,
            top: `${(p.y / H) * 100}%`,
            transform: `translate(${shift}, ${below ? "28px" : "calc(-100% - 28px)"}) scale(${active === null ? 0.97 : 1})`,
            transformOrigin: below ? "top center" : "bottom center",
          };
        })()}
      >
        <p className="text-[13px] font-semibold text-[#101F50]">{POINTS[last].label}</p>
        <p className="tabular mt-0.5 text-xs text-[#475569]">{POINTS[last].time}</p>
        <p className="tabular mt-0.5 text-xs text-[#475569]">{POINTS[last].note}</p>
      </div>
    </div>
  );
}
