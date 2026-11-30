import type { ComponentType, CSSProperties } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  ClipboardCheck,
  MapPin,
  type LucideProps,
} from "lucide-react";
import { EASE, FOCUS_LIGHT } from "./bentoTokens";
import { ActionVisual, ModelVisual, SignalsVisual } from "./FlowVisuals";
import { RevealList } from "./RevealList";

type Step = {
  step: string;
  tag: string;
  title: string;
  body: string;
  visual: ComponentType;
  footIcon: ComponentType<LucideProps>;
  footIconClass: string;
  foot: string;
};

const STEPS: Step[] = [
  {
    step: "01 / Señales",
    tag: "Telemetría",
    title: "Movilidad y contrato",
    visual: SignalsVisual,
    body: "Lecturas GPS del vehículo, historial de pagos y estado del contrato en la misma línea de tiempo.",
    footIcon: MapPin,
    footIconClass: "text-[#0069D9]",
    foot: "GPS 92% · 24 h de contexto",
  },
  {
    step: "02 / Modelo",
    tag: "Scoring híbrido",
    title: "Riesgo estimado",
    visual: ModelVisual,
    body: "El modelo híbrido entrega una probabilidad de atraso por contrato, con su referencia y hora de última actualización.",
    footIcon: Activity,
    footIconClass: "text-[#0069D9]",
    foot: "Ej. 0.72 · riesgo alto",
  },
  {
    step: "03 / Acción",
    tag: "Intervención",
    title: "Acción sugerida",
    visual: ActionVisual,
    body: "El agente propone una intervención preventiva y adjunta la evidencia que la sostiene para revisión humana.",
    footIcon: ClipboardCheck,
    footIconClass: "text-[#101F50]",
    foot: "Revisar cobertura y pagos",
  },
];

export function FlowBentoSection() {
  return (
    <section
      id="flujo"
      aria-labelledby="flujo-title"
      className="mx-auto max-w-7xl scroll-mt-28 rounded-3xl border border-[#D3E0F0] bg-[#EAF1FA] p-6 sm:p-8 lg:p-12"
    >
      {/* Ancla heredada de la navegación de la portada */}
      <span id="metodologia" className="block scroll-mt-28" aria-hidden="true" />
      <div className="mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <h2
          id="flujo-title"
          className="max-w-2xl text-2xl font-semibold tracking-tight text-balance text-[#101F50] sm:text-3xl lg:text-4xl"
        >
          Señal, riesgo y acción en el mismo registro.
        </h2>
        <p className="max-w-md text-sm leading-relaxed text-[#3D4B6B] sm:text-base">
          Cada paso deja rastro: qué señal entró, qué evidencia faltó y qué se recomendó. Sin promesas de certeza
          absoluta.
        </p>
      </div>

      <RevealList className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {STEPS.map((s, i) => {
          const Visual = s.visual;
          const FootIcon = s.footIcon;
          return (
            <li key={s.step} className="reveal-item flex" style={{ "--reveal-i": i } as CSSProperties}>
              <Link
                href="/dashboard"
                aria-label={`${s.title}: ver en el Panel Operativo`}
                className={`group flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-[#D3E0F0] bg-white shadow-[0_14px_32px_-22px_rgba(16,31,80,0.45)] transition-[transform,border-color,box-shadow] duration-200 ${EASE} hover:-translate-y-0.5 hover:border-[#0069D9]/50 hover:shadow-[0_20px_40px_-22px_rgba(0,105,217,0.5)] motion-reduce:transition-colors motion-reduce:hover:translate-y-0 ${FOCUS_LIGHT}`}
              >
                <div className="p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4">
                    <span className="tabular text-xs font-semibold tracking-wider text-[#101F50] uppercase">
                      {s.step}
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">{s.tag}</span>
                  </div>

                  {/* Mini-visualización animada del paso */}
                  <div className="mt-5">
                    <Visual />
                  </div>

                  <h3 className="mt-5 text-xl font-semibold text-[#101F50]">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#475569]">{s.body}</p>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[#DCE4EF] bg-[#F6F9FD] px-5 py-3.5">
                  <span className="tabular inline-flex items-center gap-2 text-xs font-medium text-[#101F50]">
                    <FootIcon size={16} strokeWidth={1.75} className={s.footIconClass} aria-hidden="true" />
                    {s.foot}
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className={`size-4 shrink-0 text-[#0069D9] opacity-40 transition-[opacity,transform] duration-200 ${EASE} group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 motion-reduce:transition-opacity motion-reduce:group-hover:translate-0`}
                  />
                </div>
              </Link>
            </li>
          );
        })}
      </RevealList>
    </section>
  );
}
