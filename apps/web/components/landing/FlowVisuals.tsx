"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Check, MessageCircle } from "lucide-react";
import { useInView } from "./useInView";

/**
 * Mini-visualizaciones de las tarjetas 01 / 02 / 03 (FlowBentoSection).
 * Cada una arranca la primera vez que entra en pantalla; la coreografía vive en globals.css (`.fv-*`)
 * y solo anima transform, opacity y clip-path. Con `prefers-reduced-motion` quedan en su estado final.
 */

const BASE = { lat: -12.0464, lon: -77.0428 };

/** 01 / Señales: pulso GPS en radar con coordenadas que se refrescan como una lectura en vivo. */
export function SignalsVisual() {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.4 });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1400);
    return () => window.clearInterval(id);
  }, [inView]);

  // Deriva determinista (sin Math.random): igual en servidor y cliente, sin desajuste de hidratación.
  const lat = BASE.lat + Math.sin(tick * 0.9) * 0.0011;
  const lon = BASE.lon + Math.cos(tick * 0.7) * 0.0013;
  const speed = 38 + Math.round(Math.sin(tick * 1.3) * 6);

  return (
    <div
      ref={ref}
      data-run={inView}
      aria-hidden="true"
      className="fv fv-dots relative h-32 overflow-hidden rounded-xl bg-[#101F50]"
    >
      <div className="absolute top-1/2 left-[22%] size-0">
        <span className="fv-ring" style={{ animationDelay: "0ms" }} />
        <span className="fv-ring" style={{ animationDelay: "800ms" }} />
        <span className="fv-ring" style={{ animationDelay: "1600ms" }} />
        <span className="absolute -top-1.5 -left-1.5 size-3 rounded-full bg-[#00DCEB] shadow-[0_0_0_4px_rgba(0,220,235,0.2)]" />
      </div>
      {/* Lecturas previas de la trayectoria */}
      <span className="absolute top-[30%] left-[36%] size-1.5 rounded-full bg-[#00DCEB]/60" />
      <span className="absolute top-[62%] left-[44%] size-1 rounded-full bg-[#00DCEB]/40" />
      <span className="absolute top-[40%] left-[52%] size-1 rounded-full bg-[#00DCEB]/30" />

      <dl className="tabular absolute top-1/2 right-4 -translate-y-1/2 space-y-1 text-right text-[11px] leading-tight">
        <div>
          <dt className="text-[#7F93C4]">Lat</dt>
          <dd className="font-semibold text-white">{lat.toFixed(4)}</dd>
        </div>
        <div>
          <dt className="text-[#7F93C4]">Lon</dt>
          <dd className="font-semibold text-white">{lon.toFixed(4)}</dd>
        </div>
        <div>
          <dd className="font-semibold text-[#00DCEB]">{speed} km/h</dd>
        </div>
      </dl>
    </div>
  );
}

const SCORE = 0.72;
const THRESHOLD = 0.6;

/** 02 / Modelo: la barra del score híbrido sube hasta 0.72 y aparece el badge de riesgo alto. */
export function ModelVisual() {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.4 });
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduce ? 0 : 1300;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      setValue(SCORE * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [inView]);

  return (
    <div
      ref={ref}
      data-run={inView}
      aria-hidden="true"
      className="fv relative h-32 overflow-hidden rounded-xl bg-gradient-to-br from-[#0069D9] to-[#101F50] p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] text-[#C9D9F5]">Score híbrido</p>
          <p className="tabular text-3xl leading-none font-semibold text-white">{value.toFixed(2)}</p>
        </div>
        <span className="fv-badge rounded-full bg-[#FFD000] px-2.5 py-1 text-[11px] font-semibold text-[#101F50]">
          Riesgo alto
        </span>
      </div>

      <div className="absolute inset-x-4 bottom-4">
        <div className="relative h-2.5 rounded-full bg-white/15">
          <span
            className="fv-bar absolute inset-y-0 left-0 w-full origin-left rounded-full bg-gradient-to-r from-[#00DCEB] to-[#FFD000]"
            style={{ "--fv-score": SCORE } as CSSProperties}
          />
          <span className="absolute -top-1 -bottom-1 w-px bg-white/70" style={{ left: `${THRESHOLD * 100}%` }} />
        </div>
        <div className="tabular relative mt-1.5 h-3 text-[10px] text-[#AFC2E8]">
          <span className="absolute left-0">0</span>
          <span className="absolute -translate-x-1/2" style={{ left: `${THRESHOLD * 100}%` }}>
            umbral 0.60
          </span>
          <span className="absolute right-0">1</span>
        </div>
      </div>
    </div>
  );
}

/** 03 / Acción: micro-tarjeta de alerta preventiva aprobada, con brillo cian que la recorre. */
export function ActionVisual() {
  const [ref, inView] = useInView<HTMLDivElement>({ threshold: 0.4 });

  return (
    <div
      ref={ref}
      data-run={inView}
      aria-hidden="true"
      className="fv fv-dots relative flex h-32 items-center justify-center overflow-hidden rounded-xl bg-[#101F50] px-4"
    >
      <div className="fv-alert relative w-full max-w-[17rem] overflow-hidden rounded-xl border border-[#00DCEB]/45 bg-[#16295F] p-3 shadow-[0_12px_28px_-12px_rgba(0,220,235,0.55)]">
        <span className="fv-sheen" />
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#00DCEB]/15 text-[#00DCEB]">
            <MessageCircle size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] leading-snug font-semibold text-white">WhatsApp preventivo listo</p>
            <p className="tabular text-[11px] text-[#9FB3DF]">Aprobado · 09:42</p>
          </div>
          <span className="fv-check flex size-6 shrink-0 items-center justify-center rounded-full bg-[#00DCEB] text-[#101F50]">
            <Check size={14} strokeWidth={3} />
          </span>
        </div>
      </div>
    </div>
  );
}
