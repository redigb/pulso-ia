import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AuroraBeams } from "./AuroraBeams";
import { CTA_YELLOW, FOCUS_DARK } from "./bentoTokens";

const IMPACT = [
  { label: "Cobertura GPS", value: "92%", tone: "text-white" },
  { label: "Priorizados", value: "200", tone: "text-[#FFD000]" },
  { label: "Evaluados / semana", value: "1,000", tone: "text-white" },
  { label: "Trazabilidad", value: "100%", tone: "text-[#00DCEB]" },
];

export function ClosingBannerSection() {
  return (
    <section
      id="impacto"
      aria-labelledby="impacto-title"
      className="relative isolate mx-auto max-w-7xl scroll-mt-28 overflow-hidden rounded-3xl border border-white/10 bg-[#101F50] p-6 text-white shadow-[0_24px_48px_-24px_rgba(16,31,80,0.55)] sm:p-10 lg:p-12"
    >
      <AuroraBeams variant="banner" />
      <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-6">
          <h2
            id="impacto-title"
            className="text-2xl leading-[1.15] font-semibold tracking-tight text-balance sm:text-3xl lg:text-[2.25rem]"
          >
            <span className="block text-white">Menos cobranza reactiva.</span>
            <span className="block text-[#00DCEB]">Más intervención preventiva.</span>
          </h2>
          <p className="tabular mt-4 max-w-md text-sm leading-relaxed text-white/75 sm:text-base">
            Priorizar 200 de 1,000 contratos con evidencia suficiente concentra al equipo donde importa, sin confundir
            silencio con inactividad.
          </p>
          <Link
            href="/dashboard"
            className={`${CTA_YELLOW} ${FOCUS_DARK} mt-6 min-h-12 gap-2 px-6 text-sm hover:shadow-[0_6px_20px_rgba(255,208,0,0.28)]`}
          >
            Explorar PULSE
            <ArrowUpRight size={18} strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-6">
          {IMPACT.map((m) => (
            <div
              key={m.label}
              className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.05] p-5 sm:p-6"
            >
              <dt className="text-[11px] font-medium tracking-[0.08em] text-white/70 uppercase">{m.label}</dt>
              <dd className={`tabular mt-2 text-3xl font-semibold sm:text-4xl ${m.tone}`}>{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
