"use client";

import { useState, type ComponentType } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, SearchCheck, SlidersHorizontal, TrendingUp, type LucideProps } from "lucide-react";
import { MobilityChart } from "./MobilityChart";
import { EASE, FOCUS_DARK } from "./bentoTokens";

type MetricKey = "riesgo" | "cobertura" | "evaluados" | "priorizados";

const METRICS: { key: MetricKey; label: string; value: string; note: string }[] = [
  { key: "riesgo", label: "Riesgo estimado", value: "0.72", note: "alto" },
  { key: "cobertura", label: "Cobertura GPS", value: "92%", note: "8% evidencia insuficiente" },
  { key: "evaluados", label: "Evaluados", value: "1,000", note: "Semana en curso" },
  { key: "priorizados", label: "Priorizados", value: "200", note: "20% del total evaluado" },
];

const CAPABILITIES: {
  title: string;
  meta: string;
  body: string;
  metric: MetricKey;
  /** Hito del gráfico que fija esta capacidad (0 Origen · 1 Desvío de ruta · 2 Última señal). */
  point: number;
  /** Lectura que aparece sobre el gráfico mientras la capacidad está activa. */
  reading: string;
  summary: string;
  icon: ComponentType<LucideProps>;
}[] = [
  {
    title: "Predice",
    meta: "Riesgo estimado · Modelo híbrido",
    body: "Modelo híbrido que combina señales de movilidad con historial de pago para estimar el riesgo de atraso antes de que ocurra.",
    metric: "riesgo",
    point: 2,
    reading: "score 0.72 desde la última señal",
    summary: "Riesgo 0.72 calculado con la última señal verificable y el historial de pagos del contrato.",
    icon: TrendingUp,
  },
  {
    title: "Investiga",
    meta: "Evidencia verificable · Auditoría",
    body: "Un agente reúne evidencia verificable por contrato: actividad, cobertura, pagos y excepciones. Cada conclusión es auditable.",
    metric: "cobertura",
    point: 1,
    reading: "desvío de ruta como evidencia",
    summary: "El desvío de ruta queda adjunto con 92% de cobertura; el 8% restante se marca como evidencia insuficiente.",
    icon: SearchCheck,
  },
  {
    title: "Adapta",
    meta: "Acción sugerida · Políticas por ciclo",
    body: "Políticas configurables por segmento y momento del ciclo. Las reglas cambian; el registro de por qué cambió la decisión, no.",
    metric: "priorizados",
    point: 0,
    reading: "inicio de la ventana de 14 días",
    summary: "La política del ciclo prioriza 200 contratos desde el inicio de la ventana; cada cambio de regla queda registrado.",
    icon: SlidersHorizontal,
  },
];

/** Selección por hover solo con puntero fino: en táctil el hover llega junto al tap y duplicaría el clic. */
function canHover() {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export function EvidenceBentoSection() {
  const [open, setOpen] = useState(0);
  const cap = CAPABILITIES[open];

  return (
    <section
      id="evidencia"
      aria-labelledby="evidencia-title"
      className="relative isolate mx-auto max-w-7xl scroll-mt-28 overflow-hidden rounded-3xl bg-[#101F50] p-6 text-white shadow-[0_32px_64px_-32px_rgba(16,31,80,0.7)] sm:p-8 lg:p-12"
    >
      {/* Trama de puntos cian y haz de luz en la esquina: capas estáticas, sin repintado. */}
      <div aria-hidden="true" className="ev-grid" />
      <div aria-hidden="true" className="ev-beam" />

      <h2
        id="evidencia-title"
        className="max-w-3xl text-3xl leading-[1.12] font-semibold tracking-tight text-balance text-white sm:text-4xl lg:text-[2.75rem]"
      >
        Del dato de movilidad a una decisión defendible
      </h2>
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#B9C6E4]">
        <span className="inline-flex items-center gap-2">
          <span className="ev-live relative size-2 rounded-full bg-[#00DCEB]" aria-hidden="true" />
          En monitoreo semanal
        </span>
        <span aria-hidden="true" className="hidden text-[#5B6EA3] sm:inline">
          ·
        </span>
        <span className="tabular font-semibold text-[#00DCEB]">92% Cobertura GPS</span>
        <span aria-hidden="true" className="hidden text-[#5B6EA3] sm:inline">
          ·
        </span>
        <span>Datos simulados auditables</span>
      </p>

      <div className="mt-8 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Panel gráfico: tarjeta blanca que flota sobre el azul marino. */}
        <div className="flex flex-col justify-between rounded-2xl bg-white p-5 text-[#101F50] shadow-[0_28px_56px_-24px_rgba(0,6,32,0.8)] sm:p-8 lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <h3 className="text-lg font-semibold text-[#101F50]">Movilidad del vehículo</h3>
              <p className="text-xs text-[#64748B]">Lectura de trayectoria y última señal verificable</p>
            </div>
            <p
              key={cap.title}
              className="ev-reading tabular inline-flex items-center gap-2 rounded-full bg-[#101F50] px-3 py-1.5 text-xs font-medium text-white"
            >
              <span className="size-1.5 rounded-full bg-[#00DCEB]" aria-hidden="true" />
              <span>
                <span className="font-semibold text-[#00DCEB]">{cap.title}</span> · {cap.reading}
              </span>
            </p>
          </div>

          <div className="mt-6">
            <MobilityChart focus={cap.point} />
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-[#DCE4EF] pt-5 sm:grid-cols-4">
            {METRICS.map((m) => {
              const on = m.key === cap.metric;
              return (
                <div
                  key={m.key}
                  className={`flex flex-col rounded-xl px-3 py-2.5 transition-colors duration-200 ${EASE} ${on ? "bg-[#101F50] text-white" : "bg-transparent"}`}
                >
                  <dt className={`text-xs font-medium transition-colors duration-200 ${EASE} ${on ? "text-[#00DCEB]" : "text-[#64748B]"}`}>
                    {m.label}
                  </dt>
                  <dd className={`tabular mt-1 text-2xl font-semibold ${on ? "text-white" : "text-[#101F50]"}`}>{m.value}</dd>
                  <dd className={`tabular mt-0.5 text-xs ${on ? "text-[#C9D5F0]" : "text-[#475569]"}`}>
                    {m.key === "riesgo" ? (
                      <span
                        className={`font-semibold underline decoration-[#FFD000] decoration-2 underline-offset-4 ${on ? "text-white" : "text-[#101F50]"}`}
                      >
                        {m.note}
                      </span>
                    ) : (
                      m.note
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>

        {/* Capacidades: la fila activa se ilumina en azul eléctrico con borde cian. */}
        <div
          id="capacidades"
          className="flex scroll-mt-28 flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6 lg:col-span-4"
        >
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="text-base font-semibold text-white">Capacidades del sistema</h3>
              <span className="tabular text-xs font-medium whitespace-nowrap text-[#B9C6E4]">3 módulos</span>
            </div>

            <ul className="mt-4 space-y-2">
              {CAPABILITIES.map((c, i) => {
                const isOpen = open === i;
                const Icon = c.icon;
                return (
                  <li key={c.title}>
                    <button
                      type="button"
                      aria-pressed={isOpen}
                      aria-controls="cap-summary"
                      onClick={() => setOpen(i)}
                      onMouseEnter={() => {
                        if (canHover()) setOpen(i);
                      }}
                      className={[
                        "group flex w-full cursor-pointer items-center gap-4 rounded-xl border px-3 py-3.5 text-left",
                        `transition-[background-color,border-color,box-shadow,transform] duration-200 ${EASE} active:scale-[0.985] motion-reduce:active:scale-100`,
                        FOCUS_DARK,
                        isOpen
                          ? "border-[#00DCEB] bg-[#0069D9] bg-gradient-to-br from-[#0069D9] to-[#101F50] shadow-[0_12px_28px_-14px_rgba(0,220,235,0.6)]"
                          : "border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.07]",
                      ].join(" ")}
                    >
                      <span
                        className={`flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 ${EASE} ${isOpen ? "bg-[#00DCEB] text-[#101F50]" : "bg-white/10 text-[#00DCEB]"}`}
                      >
                        <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold text-white">{c.title}</span>
                        <span className={`block text-xs ${isOpen ? "text-[#D6E4FF]" : "text-[#93A3C9]"}`}>{c.meta}</span>
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className={`size-5 shrink-0 transition-[transform,color] duration-200 ${EASE} motion-reduce:transition-none ${isOpen ? "translate-x-0.5 text-[#00DCEB]" : "text-[#5B6EA3] group-hover:translate-x-0.5"}`}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-5 border-t border-white/10 pt-5">
            <div id="cap-summary" aria-live="polite">
              <p key={cap.title} className="cap-reveal text-sm leading-relaxed text-[#D6E0F5]">
                {cap.body}
              </p>
              <p
                key={`${cap.title}-summary`}
                className="cap-reveal mt-3 rounded-xl border border-[#00DCEB]/25 bg-[#00DCEB]/10 px-3 py-2.5 text-xs leading-relaxed text-[#C8F8FB]"
              >
                {cap.summary}
              </p>
            </div>
            <Link
              href="/dashboard"
              className={`mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-[#00DCEB] underline decoration-transparent decoration-[1.5px] underline-offset-[5px] transition-[text-decoration-color] duration-150 ${EASE} hover:decoration-current ${FOCUS_DARK}`}
            >
              Explorar criterios en el panel
              <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
