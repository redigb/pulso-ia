"use client";

import { useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Clock3, ShieldCheck, UserCheck } from "lucide-react";
import { PX_EASE, PX_FOCUS_DARK, PX_FOCUS_LIGHT, PX_PRESS } from "./bentoTokens";
import { revealDelay } from "./reveal";
import { HUELLAS_GPS } from "@/lib/modelFacts";

/* ───────────── Piezas compartidas ───────────── */

function CardLink({ href, children, primary }: { href: string; children: ReactNode; primary?: boolean }) {
  return (
    <Link
      href={href}
      className={[
        "flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-5 text-sm font-semibold sm:text-base",
        PX_PRESS,
        PX_FOCUS_LIGHT,
        primary
          ? "bg-[#0069D9] text-white hover:bg-[#0057B8]"
          : "border border-[#DCE4EF] bg-[#F4F7FB] text-[#101F50] hover:bg-[#E4ECF7]",
      ].join(" ")}
    >
      {children}
      <ArrowUpRight className="size-5 shrink-0" strokeWidth={2} aria-hidden="true" />
    </Link>
  );
}

/** Control segmentado de 2 estados sobre Midnight Navy. */
function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  dense,
}: {
  dense?: boolean;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.06] p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={[
              `min-h-10 cursor-pointer rounded-lg text-sm font-semibold whitespace-nowrap ${dense ? "px-1.5 text-[13px]" : "px-3"}`,
              PX_PRESS,
              PX_FOCUS_DARK,
              on ? "bg-white text-[#101F50]" : "text-slate-300 hover:bg-white/10 hover:text-white",
            ].join(" ")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────── Card 1 · Telemetría consciente ───────────── */

type SignalMode = "drop" | "fault";

const SIGNAL: Record<SignalMode, { readings: string[]; verdict: string; tone: string }> = {
  drop: {
    readings: ["Movilidad -38%", "Tracker OK", "Batería 84%"],
    verdict: "Alerta preventiva válida",
    tone: "text-[#FFD000]",
  },
  fault: {
    readings: ["Sin ping hace 6h", "Últ. voltaje bajo"],
    verdict: "Sin señal ≠ inactividad (No penaliza)",
    tone: "text-[#00DCEB]",
  },
};

function TelemetryViz() {
  const [mode, setMode] = useState<SignalMode>("drop");
  const s = SIGNAL[mode];
  const fault = mode === "fault";
  return (
    <div className="flex h-full min-h-[210px] flex-col justify-between lg:min-h-[300px] gap-4 rounded-2xl bg-[#101F50] p-5 text-white">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 120 120" className="tx-radar size-24 shrink-0" data-mode={mode} aria-hidden="true">
          {[52, 38, 24].map((r, i) => (
            <circle
              key={r}
              className="tx-radar-ring"
              style={{ "--tx-i": 2 - i } as CSSProperties}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={fault ? "#64748B" : "#00DCEB"}
              strokeOpacity={fault ? 0.7 : 0.25}
              strokeWidth="1.5"
              strokeDasharray={fault ? "4 5" : undefined}
            />
          ))}
          <path className="tx-radar-sweep" d="M60 60 L60 8 A52 52 0 0 1 105 34 Z" fill="#00DCEB" fillOpacity="0.18" />
          <circle cx="60" cy="60" r="7" fill={fault ? "#64748B" : "#FFD000"} stroke="#101F50" strokeWidth="2" />
          {/* Caída real: el vehículo sigue reportando (blip). Corte GPS: no hay lectura, solo la marca de ausencia. */}
          {fault ? (
            <path d="M84 30 l10 10 M94 30 l-10 10" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
          ) : (
            <>
              <circle className="tx-blip" cx="89" cy="35" r="9" fill="#FFD000" fillOpacity="0.25" />
              <circle cx="89" cy="35" r="4" fill="#FFD000" />
            </>
          )}
        </svg>
        <ul key={mode} className="px-swap font-data space-y-1.5 text-sm font-medium text-slate-200 tabular-nums">
          {s.readings.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
      <p key={`v-${mode}`} className={`px-swap text-sm font-bold ${s.tone}`} aria-live="polite">
        Diagnóstico: {s.verdict}
      </p>
      <Segmented
        label="Simular tipo de caída de señal"
        value={mode}
        onChange={setMode}
        options={[
          { value: "drop", label: "Caída real" },
          { value: "fault", label: "Falla técnica" },
        ]}
      />
    </div>
  );
}

/* ───────────── Card 2 · Reglas Lego en vivo ───────────── */

type Weights = "gps" | "pay";
const SCORE: Record<Weights, number> = { gps: 0.72, pay: 0.64 };
const PORTFOLIO = 1000;

/** Distribución ilustrativa de scores de la cartera: contratos con score ≥ umbral (0.60 → 200 = Top 20%). */
const ABOVE: Record<string, number> = {
  "0.45": 410, "0.50": 330, "0.55": 260, "0.60": 200, "0.65": 150, "0.70": 110, "0.75": 75, "0.80": 45, "0.85": 25,
};
const prioritized = (t: number) => ABOVE[t.toFixed(2)] ?? 200;

/** Estado compartido entre Reglas Lego (lo edita) y el Agente Explicador (lo lee). */
type Rules = {
  threshold: number;
  setThreshold: (v: number) => void;
  weights: Weights;
  setWeights: (v: Weights) => void;
};

function LegoViz({ threshold, setThreshold, weights, setWeights }: Rules) {
  const score = SCORE[weights];
  const high = score >= threshold;
  const count = prioritized(threshold);
  const share = Math.round((count / PORTFOLIO) * 100);
  return (
    <div className="flex h-full min-h-[210px] flex-col justify-between lg:min-h-[300px] gap-4 rounded-2xl bg-[#101F50] p-5 text-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-300">Score calculado</p>
          <p className="font-data mt-0.5 text-3xl font-bold text-white tabular-nums">{score.toFixed(2)}</p>
        </div>
        <span
          aria-live="polite"
          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors duration-200 sm:text-sm ${PX_EASE} ${high ? "bg-[#FFD000] text-[#101F50]" : "bg-[#00DCEB] text-[#101F50]"}`}
        >
          {high ? "Riesgo Alto" : "Riesgo Medio"}
        </span>
      </div>

      {/* Impacto del umbral en la cartera: se recalcula en cada paso del slider. */}
      <p className="flex items-baseline justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-slate-300" aria-live="polite">
        <span>Contratos priorizados</span>
        <span className="font-data font-bold text-white tabular-nums">
          {count.toLocaleString("es-PE")}
          <span className="font-medium text-slate-400"> / {PORTFOLIO.toLocaleString("es-PE")}</span>
          <span className="ml-2 rounded-md bg-[#00DCEB]/15 px-1.5 py-0.5 text-xs text-[#00DCEB]">Top {share}%</span>
        </span>
      </p>

      {/* Bloques modulares 0.0 → 1.0: cada bloque es una décima de score; los que superan el umbral se vuelven amarillos. */}
      <div>
        <div className="tx-grow relative pt-1.5">
          <div className="grid grid-cols-10 gap-1">
            {Array.from({ length: 10 }, (_, i) => {
              const filled = (i + 1) / 10 <= score + 1e-6;
              const over = i / 10 >= threshold - 1e-6;
              const tone = !filled ? "bg-white/10" : over ? "bg-[#FFD000]" : i < 4 ? "bg-[#0069D9]" : "bg-[#00DCEB]";
              return (
                <span key={i} className={`relative h-5 rounded-[4px] transition-colors duration-200 ${PX_EASE} ${tone}`}>
                  <span className="absolute -top-1 left-1/2 h-1 w-2.5 -translate-x-1/2 rounded-t-[2px] bg-inherit" />
                </span>
              );
            })}
          </div>
          {/* Umbral: línea amarilla que se desplaza con transform y nunca sale de la fila. */}
          <div className="pointer-events-none absolute inset-x-0 -top-1 -bottom-1.5 overflow-hidden" aria-hidden="true">
            <div className="tx-threshold relative h-full w-full" style={{ transform: `translateX(${threshold * 100}%)` }}>
              <span className="absolute inset-y-0 left-0 w-[3px] -translate-x-1/2 rounded-full bg-[#FFD000] shadow-[0_0_0_2px_#101F50]" />
            </div>
          </div>
        </div>
        <div className="font-data mt-1.5 flex justify-between text-xs text-slate-300 tabular-nums">
          <span>0.00</span>
          <span>1.00</span>
        </div>
      </div>

      <div>
        <label htmlFor="tx-umbral" className="flex items-center justify-between text-sm font-medium text-slate-200">
          Umbral
          <span className="font-data font-bold text-white tabular-nums">{threshold.toFixed(2)}</span>
        </label>
        <input
          id="tx-umbral"
          type="range"
          aria-label="Ajustar umbral de riesgo"
          min={0.45}
          max={0.85}
          step={0.05}
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="tx-range mt-1 w-full"
        />
      </div>

      <Segmented
        dense
        label="Peso de las señales"
        value={weights}
        onChange={setWeights}
        options={[
          { value: "gps", label: "GPS 60% / Pagos 40%" },
          { value: "pay", label: "GPS 40% / Pagos 60%" },
        ]}
      />
    </div>
  );
}

/* ───────────── Card 3 · Agente explicador ───────────── */

/** Borrador del agente según la regla vigente: el tono baja de intensidad cuanto más amplio es el foco. */
function draftFor(threshold: number, score: number) {
  if (score < threshold)
    return {
      head: "Sin mensaje · Monitoreo pasivo",
      text: `Score ${score.toFixed(2)} por debajo del umbral ${threshold.toFixed(2)}. El agente no redacta contacto; el caso sigue en observación semanal.`,
      quiet: true,
    };
  if (threshold <= 0.55)
    return {
      head: "WhatsApp recordatorio · Listo para revisión",
      text: "“Hola Carlos, te recordamos que tu cuota vence en 14 días. Si necesitas apoyo, escríbenos.”",
      quiet: false,
    };
  if (threshold >= 0.7)
    return {
      head: "Llamada prioritaria · Listo para revisión",
      text: "“Hola Carlos, vimos una caída fuerte en tu ruta. Un asesor te llamará hoy para reprogramar tu cuota.”",
      quiet: false,
    };
  return {
    head: "WhatsApp preventivo · Listo para revisión",
    text: "“Hola Carlos, notamos menor ruta esta semana. Podemos revisar tu fecha de cuota…”",
    quiet: false,
  };
}

function AgentViz({ threshold, weights }: Rules) {
  const [approved, setApproved] = useState(false);
  const score = SCORE[weights];
  const draft = draftFor(threshold, score);
  const count = prioritized(threshold);
  // La aprobación pertenece al borrador: si la regla cambia el mensaje, vuelve a quedar pendiente.
  const [draftHead, setDraftHead] = useState(draft.head);
  if (draftHead !== draft.head) {
    setDraftHead(draft.head);
    setApproved(false);
  }
  return (
    <div className="flex h-full min-h-[210px] flex-col justify-between lg:min-h-[300px] gap-3 rounded-2xl bg-[#101F50] p-5 text-white">
      <ul className="space-y-1.5 text-sm font-medium text-slate-200">
        {["Movilidad -38% vs. promedio 14d", `Score ${score.toFixed(2)} · Umbral ${threshold.toFixed(2)} · Cola ${count}`].map((e, i) => (
          <li key={e} className="tx-check flex items-start gap-2" style={{ "--tx-i": i } as CSSProperties}>
            <Check className="mt-0.5 size-4 shrink-0 text-[#00DCEB]" strokeWidth={2.5} aria-hidden="true" />
            <span className="tabular-nums">{e}</span>
          </li>
        ))}
      </ul>
      {/* Tarjeta de evidencia auditada: folio, sello y borrador listo para la firma del analista. */}
      <div
        aria-live="polite"
        className={`relative overflow-hidden rounded-xl border p-3 pl-4 ${draft.quiet ? "border-dashed border-white/20 bg-transparent" : "border-white/15 bg-white/5"}`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 w-1 ${draft.quiet ? "bg-white/15" : approved ? "bg-[#00DCEB]" : "bg-[#FFD000]"}`}
        />
        <div className="mb-2 flex items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#00DCEB]">
            <ShieldCheck className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
            Evidencia auditada
          </span>
          <span className="font-data text-slate-400 tabular-nums">EV-0721</span>
        </div>
        <div key={draft.head} className="px-swap">
          <p className="text-sm font-semibold text-white">{draft.head}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-300">{draft.text}</p>
        </div>
      </div>
      <button
        type="button"
        disabled={draft.quiet}
        aria-pressed={approved}
        onClick={() => setApproved((a) => !a)}
        className={[
          "flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 py-1.5 text-[13px] leading-snug font-semibold",
          PX_PRESS,
          PX_FOCUS_DARK,
          draft.quiet
            ? "cursor-not-allowed border-white/15 bg-transparent text-slate-400"
            : approved
            ? "border-[#00DCEB]/60 bg-[#00DCEB]/15 text-[#CFF9FC]"
            : "border-[#FFD000]/60 bg-[#FFD000]/10 text-[#FFE680] hover:bg-[#FFD000]/20",
        ].join(" ")}
      >
        <span key={String(approved)} className="px-swap inline-flex items-center gap-2">
          {draft.quiet ? (
            <>
              <Clock3 className="size-4" strokeWidth={2.25} aria-hidden="true" />
              Nada que aprobar · Fuera del foco
            </>
          ) : approved ? (
            <>
              <UserCheck className="size-4 text-[#00DCEB]" strokeWidth={2.25} aria-hidden="true" />
              Aprobado por Analista · Trazabilidad 100%
            </>
          ) : (
            <>
              <Clock3 className="size-4" strokeWidth={2.25} aria-hidden="true" />
              Pendiente de aprobación humana
            </>
          )}
        </span>
      </button>
    </div>
  );
}

/* ───────────── Cabecera · Motor Pulso (flujo de 3 nodos) ───────────── */

const ICON = { width: 30, height: 30, viewBox: "0 0 32 32", fill: "none", "aria-hidden": true } as const;
const STROKE = { stroke: "#00DCEB", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Pin de telemetría del vehículo emitiendo señal. */
function IconTelemetry() {
  return (
    <svg {...ICON}>
      <path {...STROKE} d="M12 29s-8-7.1-8-14a8 8 0 0 1 16 0c0 6.9-8 14-8 14Z" />
      <circle cx="12" cy="15" r="3" fill="#FFD000" />
      <path {...STROKE} d="M22.6 8.2a5 5 0 0 1 3.2 3.2" />
      <path {...STROKE} strokeOpacity="0.6" d="M23.4 3.6a9.4 9.4 0 0 1 5 5" />
      <path {...STROKE} d="M7.5 30.25h9" strokeOpacity="0.45" />
    </svg>
  );
}

/** Ecualizador de bloques modulares: pesos y umbrales ajustables. */
function IconRules() {
  return (
    <svg {...ICON}>
      {[8, 16, 24].map((x) => (
        <path key={x} {...STROKE} strokeOpacity="0.55" d={`M${x} 4v24`} />
      ))}
      <rect x="4.5" y="17.5" width="7" height="5" rx="1.5" fill="#173E69" {...STROKE} />
      <rect x="12.5" y="8" width="7" height="5" rx="1.5" fill="#FFD000" stroke="#FFD000" strokeWidth="1.75" strokeLinejoin="round" />
      <rect x="20.5" y="13" width="7" height="5" rx="1.5" fill="#173E69" {...STROKE} />
    </svg>
  );
}

/** Escudo de verificación: evidencia auditada con check de aprobación. */
function IconAudit() {
  return (
    <svg {...ICON}>
      <path {...STROKE} d="M16 3.5 26 7.3v8c0 6.4-4.2 11.1-10 13.2C10.2 26.4 6 21.7 6 15.3v-8L16 3.5Z" />
      <path {...STROKE} strokeOpacity="0.4" d="M16 7.6 22.4 10v5.3c0 4.2-2.6 7.4-6.4 9" />
      <path d="m11.6 15.9 3.1 3.1 5.9-6.4" stroke="#FFD000" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const FLOW: { step: string; title: string; body: string; Icon: ComponentType }[] = [
  { step: "01 · Entrada", title: "Pagos + GPS", body: "Historial de cuotas y telemetría del vehículo", Icon: IconTelemetry },
  {
    step: "02 · Decisión",
    title: "Score de riesgo + Reglas Lego",
    body: "Probabilidad de atraso por contrato (E1) y por cuota (E2)",
    Icon: IconRules,
  },
  { step: "03 · Acción", title: "Agente Auditado", body: "Evidencia y borrador; el analista aprueba", Icon: IconAudit },
];

function FlowCard() {
  return (
    <div
      style={revealDelay(2)}
      className="sr min-w-0 rounded-3xl border border-[#00DCEB]/20 bg-[#101F50] p-7 text-white shadow-[0_24px_48px_-16px_rgba(16,31,80,0.4)] md:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-data text-xs font-medium tracking-[0.14em] text-slate-300 uppercase">Motor Pulso · Flujo</p>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-slate-100">
          <span className="size-1.5 rounded-full bg-[#FFD000]" aria-hidden="true" />
          Scoring semanal
        </span>
      </div>

      {/* Nodos conectados: cada segmento une el centro de un ícono con el siguiente (alto del bloque + gap),
          así la línea es exacta sin medir. El pulso recorre 01 → 02 → 03 y cada nodo se enciende al llegar. */}
      <ol className="mt-6 flex flex-col gap-3">
        {FLOW.map(({ step, title, body, Icon }, i) => (
          <li
            key={step}
            className="relative flex items-start gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition-colors duration-200 hover:border-[#00DCEB]/40"
          >
            {i < FLOW.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute top-10 left-[39px] h-[calc(100%+14px)] w-0.5 overflow-hidden bg-[#00DCEB]/35"
              >
                <span className="tx-flow-run absolute inset-0" style={{ "--tx-i": i } as CSSProperties}>
                  <span className="absolute -top-7 left-0 h-14 w-full bg-[linear-gradient(to_bottom,transparent,#00DCEB,transparent)]" />
                </span>
              </span>
            )}
            <span className="relative size-12 shrink-0 rounded-xl bg-[#1A2857]">
              <span className="grid size-full place-items-center rounded-xl border border-[#00DCEB]/30 bg-[#00DCEB]/12">
                <Icon />
              </span>
              <span
                aria-hidden="true"
                className="tx-flow-node pointer-events-none absolute inset-0 rounded-xl shadow-[0_0_0_1px_#00DCEB,0_0_20px_rgba(0,220,235,0.45)]"
                style={{ "--tx-i": i } as CSSProperties}
              />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="font-data text-[11px] font-medium tracking-[0.14em] text-[#00DCEB] uppercase">{step}</p>
              <p className="mt-1 text-base leading-snug font-semibold text-white">{title}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{body}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-6 flex items-center gap-2.5 border-t border-white/10 pt-5 text-sm font-medium text-slate-100">
        <span className="size-2 shrink-0 rounded-full bg-[#FFD000]" aria-hidden="true" />
        <span>
          Salida: <strong className="font-semibold text-white">Top 20 %</strong> priorizado para revisión humana.
        </span>
      </p>
    </div>
  );
}

/* ───────────── Sección ───────────── */

const CARDS: { tag: string; title: string; body: string; viz: ComponentType<Rules>; cta: string; primary: boolean }[] = [
  {
    tag: "01 · Telemetría consciente",
    title: "Telemetría Consciente",
    body: "Tres huellas del GPS (movilidad, señal y equipo) separan un vehículo que dejó de operar de un problema de señal, batería o desconexión. Sin GPS no es cero actividad.",
    viz: TelemetryViz,
    cta: "Ver cobertura GPS en el panel",
    primary: false,
  },
  {
    tag: "02 · Reglas Lego en vivo",
    title: "Reglas Lego en Vivo",
    body: "El área de riesgo ajusta umbrales y pesos por campaña en segundos, sin esperar semanas de desarrollo ni reentrenar modelos.",
    viz: LegoViz,
    cta: "Probar Reglas Lego en el panel",
    primary: true,
  },
  {
    tag: "03 · Agente explicador",
    title: "Agente Explicador Auditado",
    body: "Traduce los datos en evidencia verificable y redacta el mensaje preventivo. Ninguna acción se envía sin aprobación humana.",
    viz: AgentViz,
    cta: "Revisar casos y borradores",
    primary: false,
  },
];

export function TechnologySection() {
  const [threshold, setThreshold] = useState(0.6);
  const [weights, setWeights] = useState<Weights>("gps");
  const rules: Rules = { threshold, setThreshold, weights, setWeights };
  return (
    <section id="tecnologia" aria-labelledby="tecnologia-title" className="mx-auto max-w-7xl scroll-mt-36 md:scroll-mt-28">
      {/* Anclas heredadas del navbar flotante y de la portada */}
      <span id="flujo" className="block scroll-mt-36 md:scroll-mt-28" aria-hidden="true" />
      <span id="metodologia" className="block scroll-mt-36 md:scroll-mt-28" aria-hidden="true" />

      {/* Cabecera a 2 columnas: tipografía editorial + píldoras (izq.) · tarjeta ejecutiva del motor (der.). */}
      <div className="mb-12 grid grid-cols-1 items-center gap-10 lg:mb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
        <div className="min-w-0">
          <p className="sr font-data text-sm font-medium tracking-[0.12em] text-[#0069D9] uppercase">02 · La tecnología</p>
          <h2
            id="tecnologia-title"
            style={revealDelay(1)}
            className="sr font-display mt-4 text-4xl leading-[1.05] font-bold tracking-[-0.035em] text-balance text-[#101F50] sm:text-5xl lg:text-[3.5rem]"
          >
            Tecnología transparente, adaptable y auditada.
          </h2>
          <p style={revealDelay(2)} className="sr mt-5 max-w-xl text-base leading-relaxed text-pretty text-[#52647A] sm:text-lg">
            Cada alerta explica qué ocurrió en la ruta, qué regla la activó y espera la firma del analista. Sin cajas negras
            ni falsas alarmas por fallas del GPS.
          </p>
          <ul className="mt-7 flex flex-wrap gap-3">
            {[
              { dot: "bg-[#00DCEB]", text: "Sin señal ≠ inactividad" },
              { dot: "bg-[#FFD000]", text: "Aprobación humana obligatoria" },
              { dot: "bg-[#0069D9]", text: "Validación temporal sin fuga" },
            ].map((p, i) => (
              <li
                key={p.text}
                style={revealDelay(3 + i)}
                className="sr inline-flex items-center gap-2 rounded-full border border-[#DCE4EF] bg-white px-4 py-2 text-sm font-semibold text-[#101F50] shadow-xs"
              >
                <span className={`size-2 shrink-0 rounded-full ${p.dot} ring-2 ring-[#101F50]/5`} aria-hidden="true" />
                {p.text}
              </li>
            ))}
          </ul>
        </div>

        <FlowCard />
      </div>

      {/* Las 3 tarjetas comparten filas (subgrid en lg): etiqueta, visual, texto y CTA quedan a la misma
          altura en las tres y el borde inferior cierra en una sola línea. */}
      <ol className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:grid-rows-[auto_1fr_auto_auto] lg:gap-x-6 lg:gap-y-0">
        {CARDS.map((c, i) => {
          const Viz = c.viz;
          return (
            <li
              key={c.title}
              className="sr px-card px-card--lift flex h-full flex-col gap-5 rounded-3xl p-6 sm:p-7 lg:row-span-4 lg:grid lg:grid-rows-subgrid lg:gap-y-5"
              style={revealDelay(i)}
            >
              <p className="font-data text-[13px] font-medium tracking-[0.12em] text-[#0069D9] uppercase">{c.tag}</p>
              {/* La visualización se asienta (0.97 → 1) un paso después de su tarjeta y traza su contenido. */}
              <div className="sr-scale h-full" style={revealDelay(i, 90)}>
                <Viz {...rules} />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-[#101F50]">{c.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-slate-600">{c.body}</p>
              </div>
              <div className="mt-auto lg:mt-0 lg:self-end">
                <CardLink href="/dashboard" primary={c.primary}>
                  {c.cta}
                </CardLink>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Huellas del GPS y privacidad: lo que el modelo mira y lo que nunca guarda. */}
      <div className="sr mt-8 grid grid-cols-1 gap-4 rounded-3xl border border-[#DCE4EF] bg-white p-6 sm:p-7 lg:grid-cols-4" style={revealDelay(1)}>
        {HUELLAS_GPS.map((h) => (
          <div key={h.nombre}>
            <p className="font-data text-[13px] font-medium tracking-[0.12em] text-[#0069D9] uppercase">{h.nombre}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{h.detalle}</p>
          </div>
        ))}
        <div className="border-t border-[#DCE4EF] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
          <p className="font-data inline-flex items-center gap-1.5 text-[13px] font-medium tracking-[0.12em] text-[#101F50] uppercase">
            <ShieldCheck className="size-4 text-[#0069D9]" aria-hidden="true" />
            Privacidad
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Solo agregados: sin coordenadas, direcciones, geocercas ni nombres de conductor.
          </p>
        </div>
      </div>
    </section>
  );
}
