import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { Network, Search, TrendingUp } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { Sparkline } from "@/components/charts/Sparkline";
import { ImmersiveCover } from "@/components/landing/ImmersiveCover";
import { LandingNav } from "@/components/landing/LandingNav";
import { MobilitySignalChart } from "@/components/landing/MobilitySignalChart";
import { TelemetryGridCanvas } from "@/components/landing/TelemetryGridCanvas";

const KPIS = [
  {
    label: "Contratos evaluados",
    value: "1,000",
    foot: "Semana en curso · datos simulados",
    footClass: "text-brand-blue",
    color: "#0069D9",
    series: [820, 860, 845, 900, 935, 960, 1000],
  },
  {
    label: "Priorizados",
    value: "200",
    foot: "20% del total evaluado",
    footClass: "text-ink-muted",
    color: "#00DCEB",
    series: [170, 182, 176, 190, 186, 196, 200],
  },
  {
    label: "Cobertura GPS",
    value: "92%",
    foot: "8% con evidencia insuficiente",
    footClass: "text-ink-muted",
    color: "#101F50",
    series: [88, 90, 89, 91, 93, 92, 92],
  },
];

const CAPABILITIES: { title: string; body: string; link: string; icon: ReactNode }[] = [
  {
    title: "Predice",
    body: "Modelo híbrido que combina señales de movilidad con historial de pago para estimar el riesgo de atraso antes de que ocurra.",
    link: "Riesgo estimado →",
    icon: (
      <span className="relative">
        <TrendingUp className="size-5" aria-hidden="true" />
        <span className="absolute -top-1 -right-1 size-2 rounded-full bg-brand-yellow ring-2 ring-blue-soft" />
      </span>
    ),
  },
  {
    title: "Investiga",
    body: "Un agente reúne evidencia verificable por contrato: actividad, cobertura, pagos y excepciones. Cada conclusión es auditable.",
    link: "Evidencia insuficiente →",
    icon: <Search className="size-5" aria-hidden="true" />,
  },
  {
    title: "Adapta",
    body: "Políticas configurables por segmento y momento del ciclo. Las reglas cambian; el registro de por qué cambió la decisión, no.",
    link: "Acción sugerida →",
    icon: <Network className="size-5" aria-hidden="true" />,
  },
];

const FLOW = [
  {
    step: "01 / Señales",
    title: "Movilidad y contrato",
    body: "Lecturas GPS del vehículo, historial de pagos y estado del contrato en la misma línea de tiempo.",
    chip: "GPS 92% · 24 h de contexto",
  },
  {
    step: "02 / Modelo",
    title: "Riesgo estimado",
    body: "El modelo híbrido entrega una probabilidad de atraso por contrato, con su referencia y hora de última actualización.",
    chip: "Ej. 0.72 · riesgo alto",
  },
  {
    step: "03 / Acción",
    title: "Acción sugerida",
    body: "El agente propone una intervención preventiva y adjunta la evidencia que la sostiene para revisión humana.",
    chip: "Revisar cobertura y pagos",
  },
];

const IMPACT = [
  { label: "Cobertura GPS", value: "92%" },
  { label: "Priorizados", value: "200" },
  { label: "Evaluados / semana", value: "1,000" },
  { label: "Trazabilidad", value: "100%" },
];

const rise = (i: number) => ({ "--i": i }) as CSSProperties;

function Eyebrow({ children, dot = false }: { children: ReactNode; dot?: boolean }) {
  return (
    <p className="flex items-center gap-2 text-[12px] font-semibold tracking-wider text-brand-blue uppercase">
      {dot && (
        <span className="relative flex size-2.5 items-center justify-center" aria-hidden="true">
          <span className="absolute size-4 rounded-full bg-brand-cyan/25" />
          <span className="size-2 rounded-full bg-brand-cyan" />
        </span>
      )}
      {children}
    </p>
  );
}

export default function Home() {
  return (
    <>
      <ImmersiveCover />
      <LandingNav />

      <main className="flex-1 bg-white">
        {/* Hero */}
        <section id="landing-hero" aria-labelledby="hero-title" className="relative isolate scroll-mt-[72px] overflow-hidden">
          <TelemetryGridCanvas
            tone="light"
            className="-z-10 [mask-image:radial-gradient(ellipse_80%_75%_at_60%_45%,#000_35%,transparent_85%)]"
          />
          <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-4 pt-14 pb-16 sm:px-6 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-24 lg:pb-24">
            <div>
              <div className="hero-rise" style={rise(0)}>
                <Eyebrow dot>Inteligencia financiera</Eyebrow>
              </div>
              <h1 id="hero-title" className="type-h1 hero-rise mt-5 text-ink" style={rise(1)}>
                Anticipa el riesgo.
                <br />
                Actúa con <span className="mark-cyan">evidencia</span>.
              </h1>
              <p className="hero-rise mt-6 max-w-[54ch] text-[17px] leading-[1.6] text-ink-muted" style={rise(2)}>
                Predicción de atrasos y asistencia inteligente para cobranzas. La plataforma distingue
                riesgo estimado de ausencia de información y sugiere la siguiente acción.
              </p>
              <div className="hero-rise mt-8 flex flex-col gap-3 sm:flex-row" style={rise(3)}>
                <Link
                  href="/dashboard"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] bg-brand-blue px-6 text-base font-semibold text-white shadow-[0_6px_16px_-8px_rgb(0_105_217/0.7)] transition-colors duration-200 hover:bg-blue-hover"
                >
                  Explorar PULSE →
                </Link>
                <a
                  href="#tecnologia"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] border border-line bg-white px-6 text-base font-semibold text-ink transition-colors duration-200 hover:border-line-strong hover:bg-surface"
                >
                  Ver evidencia
                </a>
              </div>
              <ul
                className="hero-rise mt-7 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-muted"
                style={rise(4)}
                aria-label="Características de la demo"
              >
                {["Datos simulados", "Modelo híbrido", "Acciones auditables"].map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <span className="size-1 rounded-full bg-ink-muted" aria-hidden="true" />
                    {b}
                  </li>
                ))}
              </ul>
            </div>

            {/* Tarjeta Movilidad del vehículo */}
            <figure
              className="hero-rise rounded-[12px] border border-line bg-surface p-5 shadow-[0_24px_48px_-28px_rgb(16_31_80/0.35)] sm:p-6"
              style={rise(2)}
            >
              <figcaption className="flex items-center justify-between gap-3">
                <span className="font-semibold text-ink">Movilidad del vehículo</span>
                <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                  Ejemplo ilustrativo
                </span>
              </figcaption>
              <div className="mt-4 overflow-hidden rounded-[8px] border border-line">
                <MobilitySignalChart />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-[8px] border border-line bg-white px-4 py-3">
                  <dt className="type-caption tracking-wide text-ink-muted uppercase">Riesgo estimado</dt>
                  <dd className="mt-1 flex items-center gap-2">
                    <span className="tabular text-[22px] leading-none font-bold text-ink">0.72</span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-risk-high-bg px-2 py-0.5 text-[12px] font-semibold text-ink">
                      <span className="size-1.5 rounded-full bg-risk-high-dot" aria-hidden="true" />
                      alto
                    </span>
                  </dd>
                </div>
                <div className="rounded-[8px] border border-line bg-white px-4 py-3">
                  <dt className="type-caption tracking-wide text-ink-muted uppercase">Cobertura GPS</dt>
                  <dd className="tabular mt-1 text-[22px] leading-none font-bold text-ink">92%</dd>
                </div>
              </dl>
            </figure>
          </div>
        </section>

        {/* KPIs */}
        <section aria-label="Resultados de la demo" className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <dl className="grid gap-4 md:grid-cols-3">
            {KPIS.map((k) => (
              <div
                key={k.label}
                className="flex items-end justify-between gap-4 rounded-[12px] border border-line bg-white p-5 sm:p-6"
              >
                <div>
                  <dt className="type-caption tracking-wide text-ink-muted uppercase">{k.label}</dt>
                  <dd className="tabular mt-2 text-[32px] leading-none font-bold tracking-[-0.02em] text-ink">
                    {k.value}
                  </dd>
                  <dd className={`mt-2 text-[13px] font-medium ${k.footClass}`}>{k.foot}</dd>
                </div>
                <Sparkline values={k.series} color={k.color} />
              </div>
            ))}
          </dl>
        </section>

        {/* Cómo funciona */}
        <section id="solucion" aria-labelledby="solucion-title" className="scroll-mt-20 py-20 md:py-28">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-end md:gap-12">
              <div>
                <Eyebrow>Cómo funciona</Eyebrow>
                <h2 id="solucion-title" className="type-h2 mt-3 max-w-[20ch] text-ink">
                  Del dato de movilidad a una decisión defendible.
                </h2>
              </div>
              <p className="max-w-[46ch] border-l border-line pl-5 text-base leading-[1.6] text-ink-muted">
                Tres capacidades que trabajan juntas: el modelo estima, el agente investiga y las
                políticas se adaptan sin perder trazabilidad.
              </p>
            </div>

            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {CAPABILITIES.map((c) => (
                <article key={c.title} className="flex flex-col rounded-[12px] border border-line bg-white p-6">
                  <span className="flex size-10 items-center justify-center rounded-[8px] bg-blue-soft text-brand-blue">
                    {c.icon}
                  </span>
                  <h3 className="type-h3 mt-5 text-ink">{c.title}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-[1.6] text-ink-muted">{c.body}</p>
                  <Link
                    href="/dashboard"
                    className="mt-5 inline-flex min-h-[44px] items-center self-start rounded-[8px] text-[15px] font-semibold text-brand-blue underline-offset-4 hover:underline"
                  >
                    {c.link}
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Flujo de punta a punta */}
        <section
          id="tecnologia"
          aria-labelledby="tecnologia-title"
          className="scroll-mt-20 border-y border-line bg-surface py-20 md:py-28"
        >
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-end md:gap-12">
              <div>
                <Eyebrow>Flujo de punta a punta</Eyebrow>
                <h2 id="tecnologia-title" className="type-h2 mt-3 max-w-[20ch] text-ink">
                  Señal, riesgo y acción en el mismo registro.
                </h2>
              </div>
              <p className="max-w-[46ch] border-l border-line pl-5 text-base leading-[1.6] text-ink-muted">
                Cada paso deja rastro: qué señal entró, qué evidencia faltó y qué se recomendó. Sin
                promesas de certeza absoluta.
              </p>
            </div>

            <ol className="mt-12 grid gap-4 md:grid-cols-3">
              {FLOW.map((f) => (
                <li
                  key={f.step}
                  className="flex flex-col rounded-[12px] border border-dashed border-line-strong bg-white p-6"
                >
                  <p className="tabular text-[12px] font-semibold tracking-wider text-brand-blue uppercase">
                    {f.step}
                  </p>
                  <h3 className="type-h3 mt-3 text-ink">{f.title}</h3>
                  <p className="mt-2 flex-1 text-[15px] leading-[1.6] text-ink-muted">{f.body}</p>
                  <p className="tabular mt-6 inline-flex items-center gap-2 self-start rounded-full border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-ink">
                    <span className="size-1.5 rounded-full bg-brand-cyan" aria-hidden="true" />
                    {f.chip}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Banner Midnight Navy */}
        <section id="impacto" aria-labelledby="impacto-title" className="scroll-mt-20 py-20 md:py-28">
          <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
            <div className="relative isolate overflow-hidden rounded-[12px] bg-brand-navy px-6 py-12 sm:px-10 md:py-16 lg:px-14">
              <div
                aria-hidden="true"
                className="grid-paper absolute inset-0 -z-20 opacity-60 [--grid-line:rgb(255_255_255/0.05)]"
              />
              <div
                aria-hidden="true"
                className="absolute -right-32 -bottom-40 -z-20 size-[520px] rounded-full bg-[radial-gradient(circle,rgb(0_220_235/0.32),rgb(0_105_217/0.18)_45%,transparent_70%)]"
              />
              <TelemetryGridCanvas
                tone="dark"
                className="-z-10 opacity-70 [mask-image:linear-gradient(to_left,#000_20%,transparent_85%)]"
              />

              <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
                <div>
                  <h2 id="impacto-title" className="type-h2 max-w-[18ch] text-white">
                    Menos cobranza reactiva. Más{" "}
                    <span className="text-brand-cyan">intervención preventiva.</span>
                  </h2>
                  <p className="mt-5 max-w-[52ch] text-base leading-[1.6] text-navy-ink">
                    Priorizar 200 de 1,000 contratos con evidencia suficiente concentra al equipo donde
                    importa, sin confundir silencio con inactividad.
                  </p>
                  <Link
                    href="/dashboard"
                    className="mt-8 inline-flex min-h-[48px] items-center rounded-[8px] bg-brand-yellow px-6 text-base font-semibold text-brand-navy transition-[filter] duration-200 hover:brightness-95"
                  >
                    Explorar PULSE
                  </Link>
                </div>
                <dl className="grid grid-cols-2 gap-3">
                  {IMPACT.map((m) => (
                    <div key={m.label} className="rounded-[12px] border border-white/15 bg-white/5 p-5">
                      <dt className="type-caption tracking-wide text-navy-ink uppercase">{m.label}</dt>
                      <dd className="tabular mt-2 text-[32px] leading-none font-bold tracking-[-0.02em] text-white">
                        {m.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <PulseLogo variant="light" />
          <div className="max-w-[60ch] space-y-1 text-[13px] text-ink-muted md:text-right">
            <p>Datos simulados con fines de demostración. Ningún contrato corresponde a una persona real.</p>
            <p>Ninguna acción se ejecuta sin revisión humana. Hack[CIS] UNI 2026.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
