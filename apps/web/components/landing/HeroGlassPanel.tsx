import Link from "next/link";
import type { CSSProperties } from "react";

const step = (i: number) => ({ "--i": i }) as CSSProperties;

/**
 * Columna editorial del hero. Panel tintado sin backdrop-filter: un desenfoque grande sobre el WebGL
 * se recalcula cada frame; el único blur sobre la escena es la tarjeta compacta del agente.
 */
export function HeroGlassPanel() {
  return (
    <section
      aria-labelledby="hero-title"
      className={[
        "glass-enter relative overflow-hidden rounded-3xl p-7 sm:p-9",
        "bg-[linear-gradient(145deg,rgba(16,31,80,0.86)_0%,rgba(7,18,48,0.78)_100%)]",
        "border border-white/15",
        "shadow-[0_24px_64px_-16px_rgba(3,9,28,0.65),inset_0_1px_0_0_rgba(255,255,255,0.22),inset_0_0_0_1px_rgba(0,220,235,0.08)]",
      ].join(" ")}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#00DCEB]/60 to-transparent"
      />

      <h1 id="hero-title" className="glass-step type-hero text-[#F8FAFC]" style={step(0)}>
        Anticipa el riesgo.
        <br />
        Actúa con evidencia.
      </h1>

      <p className="glass-step mt-5 max-w-[46ch] text-[17px] leading-[1.6] text-[#C5D3EA]" style={step(1)}>
        PULSE AI cruza la movilidad del vehículo con el historial de pago para estimar el riesgo de atraso,
        distingue riesgo de falta de información y sugiere la siguiente acción.
      </p>

      <div className="glass-step mt-8 flex flex-col gap-3 sm:flex-row" style={step(2)}>
        <Link href="/dashboard" className="btn-press btn-cyan min-h-[52px] px-6 text-[15px]">
          Explorar el panel
        </Link>
        <a href="#solucion" className="btn-press btn-glass min-h-[52px] px-6 text-[15px]">
          Ver cómo funciona
        </a>
      </div>

      <dl
        className="glass-step mt-9 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10"
        style={step(3)}
      >
        <div className="bg-[#0A1738]/70 px-4 py-3.5">
          <dt className="text-[13px] text-[#9FB3D6]">Riesgo estimado</dt>
          <dd className="mt-1.5 flex items-center gap-2.5">
            <span className="tabular text-[24px] leading-none font-semibold text-white">0.72</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD000]/12 px-2 py-0.5 text-[12px] font-semibold text-[#FFE066]">
              <span className="size-1.5 rounded-full bg-[#FFD000]" aria-hidden="true" />
              alto
            </span>
          </dd>
        </div>
        <div className="bg-[#0A1738]/70 px-4 py-3.5">
          <dt className="text-[13px] text-[#9FB3D6]">Cobertura GPS</dt>
          <dd className="tabular mt-1.5 text-[24px] leading-none font-semibold text-white">92%</dd>
        </div>
      </dl>
      <p className="glass-step mt-3 text-[13px] text-[#9FB3D6]" style={step(3)}>
        Contrato de ejemplo con datos simulados.
      </p>
    </section>
  );
}
