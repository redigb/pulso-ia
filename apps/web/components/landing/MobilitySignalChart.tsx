"use client";

import { useEffect, useRef } from "react";

/**
 * Trayectoria de movilidad del vehículo: del origen a la última señal recibida.
 * Paquetes luminosos recorren la curva a 60 FPS (rAF, atributos vía refs) y
 * después de la última señal queda la brecha sin lecturas, punteada.
 */

const PATH = "M40 150 C 92 148, 110 106, 156 106 S 230 66, 282 54";
const PACKETS = 3;
const LOOP_S = 3.6;

export function MobilitySignalChart() {
  const pathRef = useRef<SVGPathElement>(null);
  const flowRef = useRef<SVGPathElement>(null);
  const packetRefs = useRef<(SVGGElement | null)[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const path = pathRef.current;
    const svg = svgRef.current;
    if (!path || !svg) return;

    const len = path.getTotalLength();
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let visible = true;
    let t = 0;
    let last = performance.now();

    const place = (time: number) => {
      packetRefs.current.forEach((g, i) => {
        if (!g) return;
        const s = (time / LOOP_S + i / PACKETS) % 1;
        const p = path.getPointAtLength(s * len);
        g.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
        g.setAttribute("opacity", Math.sin(Math.PI * s).toFixed(3));
      });
      flowRef.current?.setAttribute("stroke-dashoffset", (-(time * 70) % 400).toFixed(1));
    };

    const frame = (now: number) => {
      t += Math.min(now - last, 64) / 1000;
      last = now;
      place(t);
      raf = requestAnimationFrame(frame);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (reduceQuery.matches) {
        place(LOOP_S * 0.42);
        return;
      }
      if (visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    io.observe(svg);
    document.addEventListener("visibilitychange", sync);
    reduceQuery.addEventListener("change", sync);
    sync();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduceQuery.removeEventListener("change", sync);
    };
  }, []);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 360 184"
      className="block h-auto w-full"
      role="img"
      aria-label="Trayectoria del vehículo desde el origen hasta la última señal recibida, seguida de un tramo sin lecturas."
    >
      <defs>
        <pattern id="msc-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="#DCE4EF" strokeWidth="1" />
        </pattern>
        <linearGradient id="msc-route" x1="40" y1="150" x2="282" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00DCEB" />
          <stop offset="1" stopColor="#0069D9" />
        </linearGradient>
        <radialGradient id="msc-packet">
          <stop offset="0" stopColor="#00DCEB" stopOpacity="0.55" />
          <stop offset="1" stopColor="#00DCEB" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="360" height="184" fill="#FFFFFF" />
      <rect width="360" height="184" fill="url(#msc-grid)" />

      {/* Brecha: sin lecturas después de la última señal */}
      <path d="M282 54 L 338 42" fill="none" stroke="#64748B" strokeWidth="2" strokeDasharray="3 6" strokeLinecap="round" opacity="0.6" />
      <text x="344" y="80" textAnchor="end" fontSize="10.5" fontWeight="500" fill="#52647A">
        Sin lecturas
      </text>

      {/* Ruta y flujo */}
      <path ref={pathRef} d={PATH} fill="none" stroke="url(#msc-route)" strokeWidth="3" strokeLinecap="round" />
      <path
        ref={flowRef}
        d={PATH}
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.75"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="10 30"
      />

      {Array.from({ length: PACKETS }, (_, i) => (
        <g
          key={i}
          ref={(el) => {
            packetRefs.current[i] = el;
          }}
          opacity="0"
        >
          <circle r="11" fill="url(#msc-packet)" />
          <circle r="3.4" fill="#FFFFFF" stroke="#00DCEB" strokeWidth="1.6" />
        </g>
      ))}

      {/* Origen */}
      <circle cx="40" cy="150" r="11" fill="#101F50" opacity="0.1" />
      <circle cx="40" cy="150" r="5.5" fill="#101F50" stroke="#FFFFFF" strokeWidth="2" />
      <text x="54" y="171" fontSize="11" fontWeight="600" fill="#17243D">
        Origen
      </text>

      {/* Última señal */}
      <circle className="signal-ring" cx="282" cy="54" r="6" fill="none" stroke="#FFD000" strokeWidth="2" />
      <circle cx="282" cy="54" r="6.5" fill="#FFD000" stroke="#FFFFFF" strokeWidth="2" />
      <g transform="translate(282 26)">
        <rect x="-37" y="-11" width="74" height="20" rx="10" fill="#FFFFFF" stroke="#DCE4EF" />
        <text y="3.5" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#17243D">
          Última señal
        </text>
      </g>
    </svg>
  );
}
