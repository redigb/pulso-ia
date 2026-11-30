"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { PulseLogo } from "@/components/brand/PulseLogo";

/**
 * Sección 00 · Portada inmersiva (100vh, Midnight Navy).
 * El progreso de scroll `p` (0→1) se escribe como variable CSS `--p` directamente
 * en el DOM (sin re-render de React) para desvanecer el contenido al salir.
 * El fondo es transparente: lo pinta TerrainGridBackground.
 */
export function ImmersiveCover() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let last = -1;

    const update = () => {
      raf = 0;
      const h = el.offsetHeight || window.innerHeight;
      const p = Math.min(1, Math.max(0, (window.scrollY - el.offsetTop) / h));
      if (Math.abs(p - last) > 0.001) {
        last = p;
        el.style.setProperty("--p", p.toFixed(4));
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section
      ref={ref}
      aria-labelledby="cover-title"
      className="cover relative isolate flex min-h-screen flex-col justify-between overflow-hidden px-6 py-8 md:px-12"
      style={{ "--p": 0, paddingTop: "max(2rem, env(safe-area-inset-top, 0px))" } as CSSProperties}
    >
      {/* Barra superior */}
      <div className="cover-content flex items-center justify-between gap-4">
        <PulseLogo variant="dark" />
        <span className="hidden rounded-full border border-white/20 px-4 py-1.5 text-[11px] tracking-widest text-white/80 uppercase sm:inline-flex">
          HACK[CIS] UNI 2026 · FINTECH
        </span>
      </div>

      {/* Bloque principal */}
      <div className="cover-content mt-16 mb-10 max-w-[900px]">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#00DCEB] uppercase">
          <span className="size-2 rounded-full bg-[#FFD000]" aria-hidden="true" />
          Inteligencia financiera
        </p>
        <h2
          id="cover-title"
          className="mt-5 text-[44px] leading-[1.02] font-bold tracking-[-0.025em] text-white md:text-[64px]"
        >
          Anticipa el riesgo.
          <br />
          Actúa con <span className="text-[#00DCEB]">evidencia.</span>
        </h2>
        <p className="mt-6 max-w-[54ch] text-base leading-relaxed text-[#B8C7E0] md:text-lg">
          Predicción de atrasos y asistencia inteligente para cobranzas preventivas. Señal de movilidad,
          riesgo estimado y acción sugerida, con trazabilidad completa.
        </p>
      </div>

      {/* Pie de portada */}
      <div className="cover-content grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-t border-white/10 pt-4 text-[11px] tracking-widest text-white/60 uppercase">
        <span className="flex items-center gap-2">
          <svg viewBox="0 0 40 12" width="40" height="12" aria-hidden="true" className="shrink-0">
            <path
              d="M0 6h12l3-5 4 10 3-5h18"
              fill="none"
              stroke="#00DCEB"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="hidden sm:inline">V1.0 · Noviembre 2026</span>
        </span>
        <a
          href="#landing-hero"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-3 text-white/75 transition-colors hover:text-white"
        >
          Desliza para explorar
          <span className="cover-scroll-cue" aria-hidden="true">
            ↓
          </span>
        </a>
        <span className="justify-self-end">Datos simulados</span>
      </div>

    </section>
  );
}
