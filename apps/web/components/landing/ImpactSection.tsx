import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PX_EASE, PX_FOCUS_DARK } from "./bentoTokens";
import { ImpactVideo } from "./ImpactVideo";
import { revealDelay } from "./reveal";
import { formatFechaCorte, formatInt, formatPct, type PublicStats } from "@/lib/publicStats";
import { ENTREGABLES, METRICA_OFICIAL, VALIDACION, pct, type Entregable } from "@/lib/modelFacts";

const [E1, E2] = ENTREGABLES;

/** Cifras del baseline de referencia (lib/modelFacts): nada proyectado ni inventado. */
const IMPACT = [
  {
    value: pct(E2.recallTest),
    unit: "%",
    label: `${METRICA_OFICIAL} por cuota`,
    detail: `En el backtest, el top 20 % de cuotas (E2) captura casi 7 de cada 10 que terminan en atraso.`,
    tone: "text-[#FFD000]",
  },
  { value: "14", unit: "días", label: "Horizonte por contrato", detail: "E1 anticipa la cuota que vence en las próximas dos semanas.", tone: "text-white" },
  { value: "Top 20", unit: "%", label: "Foco semanal", detail: "Priorización de cartera para el equipo de cobranzas.", tone: "text-[#00DCEB]" },
  { value: "100", unit: "%", label: "Control humano", detail: "Ningún mensaje se envía sin aprobación del analista.", tone: "text-[#00DCEB]" },
];

/**
 * Divisores por posición: 1 col (líneas horizontales) → 2×2 (cruz) → 4 en fila (solo verticales).
 */
const DIVIDER = [
  "lg:pr-8",
  "border-t sm:border-t-0 sm:border-l sm:pl-8 lg:px-8",
  "border-t sm:pr-8 lg:border-t-0 lg:border-l lg:px-8",
  "border-t sm:border-l sm:pl-8 lg:border-t-0 lg:pr-0",
];

/** Con datos de la API, "Foco semanal" pasa de la regla (Top 20 %) a lo que priorizó el último corte. */
function metricsFor(stats?: PublicStats | null) {
  if (!stats) return IMPACT;
  return IMPACT.map((m) =>
    m.label === "Foco semanal"
      ? {
          ...m,
          value: formatInt(stats.priorizadas),
          unit: "contratos",
          detail: `Priorizados de ${formatInt(stats.contratos)} monitoreados: el top ${formatPct(stats.ratio_priorizacion)}% del corte.`,
        }
      : m,
  );
}

const NIVELES = [
  { key: "high", label: "Alto", color: "bg-[#FFD000]", dot: "bg-[#FFD000]" },
  { key: "medium", label: "Medio", color: "bg-[#00DCEB]", dot: "bg-[#00DCEB]" },
  { key: "low", label: "Bajo", color: "bg-white/25", dot: "bg-white/40" },
] as const;

/** Foto del último corte: distribución del riesgo y contexto (semanas, zonas, señal). Solo agregados. */
function LiveSnapshot({ stats }: { stats: PublicStats }) {
  const total = NIVELES.reduce((acc, n) => acc + (stats.niveles[n.key] ?? 0), 0);
  const sinSenal = stats.senal.sin_senal + stats.senal.sin_datos;
  return (
    <div className="sr mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6 lg:mt-16" style={revealDelay(2)}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="font-data inline-flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-[#00DCEB] uppercase">
          <span className="ev-live relative size-1.5 rounded-full bg-[#00DCEB]" aria-hidden="true" />
          Datos reales · corte del {formatFechaCorte(stats.fecha_corte)}
        </p>
        <p className="text-sm text-[#C9D6EA]">
          {formatInt(stats.semanas_analizadas)} {stats.semanas_analizadas === 1 ? "semana analizada" : "semanas analizadas"} · {formatInt(stats.zonas_monitoreadas)} zonas ·{" "}
          {formatInt(sinSenal)} sin señal GPS
        </p>
      </div>

      {total > 0 && (
        <>
          <div
            role="img"
            aria-label={`Riesgo de la cartera: ${NIVELES.map((n) => `${n.label} ${stats.niveles[n.key] ?? 0}`).join(", ")}`}
            className="mt-5 flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
          >
            {NIVELES.map((n) => {
              const v = stats.niveles[n.key] ?? 0;
              return v > 0 ? <span key={n.key} className={`${n.color} h-full`} style={{ flexGrow: v }} /> : null;
            })}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-[#DCE4EF]" aria-hidden="true">
            {NIVELES.map((n) => {
              const v = stats.niveles[n.key] ?? 0;
              return (
                <li key={n.key} className="inline-flex items-center gap-2">
                  <span className={`size-2 rounded-full ${n.dot}`} />
                  Riesgo {n.label.toLowerCase()}
                  <span className="font-data tabular-nums text-white">{formatInt(v)}</span>
                  <span className="text-[#C9D6EA]">({Math.round((v / total) * 100)}%)</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}


/** Una columna por entregable: qué predice, con qué datos y qué logró en test. */
function DeliverableCard({ e }: { e: Entregable }) {
  const share = e.techo !== null ? Math.min(1, e.recallTest / e.techo) : 0;
  return (
    <li className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-data text-xs font-medium tracking-[0.14em] text-[#00DCEB] uppercase">
          {e.id} · {formatInt(e.filas)} {e.unidad === "cuota" ? "cuotas" : "contratos"}
        </p>
        <p className="text-sm text-[#C9D6EA]">{e.validacion}</p>
      </div>
      <h3 className="font-display text-xl font-bold text-white">{e.nombre}</h3>
      <dl className="space-y-2 text-sm leading-relaxed text-[#DCE4EF]">
        <div>
          <dt className="inline font-semibold text-white">Positivo: </dt>
          <dd className="inline">{e.etiqueta}</dd>
        </div>
        <div>
          <dt className="inline font-semibold text-white">Datos: </dt>
          <dd className="inline">{e.informacion}</dd>
        </div>
      </dl>
      <div className="mt-auto">
        <p className="font-data text-3xl font-bold tabular-nums text-white">
          {pct(e.recallTest)}
          <span className="ml-1 text-base font-semibold text-[#C9D6EA]">% {METRICA_OFICIAL}</span>
        </p>
        <div
          role="img"
          aria-label={e.techo !== null ? `${pct(e.recallTest)} % de un techo posible de ${pct(e.techo)} %` : `${pct(e.recallTest)} % de las cuotas atrasadas`}
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10"
        >
          <span className="block h-full rounded-full bg-[#00DCEB]" style={{ width: `${e.recallTest * 100}%` }} />
        </div>
        <p className="font-data mt-1.5 text-xs text-[#C9D6EA] tabular-nums">
          {e.techo !== null ? `Techo posible ${pct(e.techo)} %` : `Rango ${e.rango}`} · AUC {e.auc.toLocaleString("es-PE", { minimumFractionDigits: 2 })} · k = {e.k}
          {share >= 0.999 ? " · en el techo" : ""}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-pretty text-[#C9D6EA]">{e.lectura}</p>
      </div>
    </li>
  );
}

/** Los dos entregables del reto y las pruebas de que el modelo no mira el futuro. */
function ModelEvidence() {
  const checks = [
    { value: String(VALIDACION.cortesSimulados), label: "cortes simulados", note: VALIDACION.periodoCortes },
    { value: String(VALIDACION.cortesPrueba), label: "cortes de prueba", note: "con embargo: sin mirar el futuro" },
    { value: formatInt(VALIDACION.cuotasBacktest), label: "cuotas evaluadas", note: "backtest del entregable 2" },
    { value: `${pct(VALIDACION.atrasosNuevos, 0)}%`, label: "atrasos de clientes al día", note: "los anticipa el deterioro leve" },
  ];
  return (
    <div id="modelo" className="mt-14 scroll-mt-36 md:scroll-mt-28 lg:mt-20">
      <div className="sr flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <p className="font-data text-xs font-medium tracking-[0.14em] text-[#00DCEB] uppercase">Dos entregables · una métrica</p>
          <h3 className="font-display mt-2 text-2xl font-bold tracking-[-0.02em] text-white sm:text-3xl">
            Lo que el modelo logra, sin maquillaje.
          </h3>
        </div>
        <p className="max-w-md text-sm leading-relaxed text-[#C9D6EA]">
          Backtest con embargo: en cada corte se entrena solo con lo que ya se sabía. El Recall de E1 y el de E2 no se
          comparan: miden objetivos distintos.
        </p>
      </div>
      <ul className="sr mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2" style={revealDelay(1)}>
        <DeliverableCard e={E1} />
        <DeliverableCard e={E2} />
      </ul>
      <ul className="sr mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 lg:grid-cols-4" style={revealDelay(2)}>
        {checks.map((c) => (
          <li key={c.label} className="bg-[#101F50] p-4 sm:p-5">
            <p className="font-data text-2xl font-bold tabular-nums text-white">{c.value}</p>
            <p className="mt-1 text-sm font-semibold text-white">{c.label}</p>
            <p className="text-xs text-[#C9D6EA]">{c.note}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ImpactSection({ stats }: { stats?: PublicStats | null }) {
  const metrics = metricsFor(stats);
  return (
    <section
      id="impacto"
      aria-labelledby="impacto-title"
      className="relative isolate scroll-mt-36 overflow-hidden rounded-t-[32px] bg-[#101F50] text-white md:scroll-mt-28 lg:rounded-t-[40px]"
    >
      {/* Haz de luz suave detrás del grid de impacto (estático, no compite con la lectura) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,#000_55%,transparent)] bg-gradient-to-l from-[#0069D9]/35 via-[#00DCEB]/10 via-45% to-transparent to-75%"
      />
      <div aria-hidden="true" className="pointer-events-none absolute -top-1/3 right-[-10%] -z-10 h-[90%] w-[55%] rounded-full bg-[#00DCEB]/10 blur-3xl" />
      {/* Trama de trayectoria + pulso: enmarca las métricas sin competir con ellas (estática). */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 400"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full [mask-image:linear-gradient(to_bottom,#000_60%,transparent)]"
      >
        <defs>
          <pattern id="im-dots" width="32" height="32" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.5" fill="#00DCEB" fillOpacity="0.12" />
          </pattern>
          <linearGradient id="im-fade" x1="0" x2="1">
            <stop offset="0" stopColor="#00DCEB" stopOpacity="0" />
            <stop offset="0.45" stopColor="#00DCEB" stopOpacity="0.35" />
            <stop offset="1" stopColor="#00DCEB" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <rect width="800" height="400" fill="url(#im-dots)" />
        {/* Trayectorias paralelas del vehículo */}
        <path d="M-20 330 C 160 320, 220 250, 360 250 S 560 170, 820 120" fill="none" stroke="url(#im-fade)" strokeWidth="1.5" />
        <path d="M-20 360 C 170 350, 240 285, 380 282 S 580 205, 820 160" fill="none" stroke="url(#im-fade)" strokeWidth="1" strokeOpacity="0.6" />
        {/* Pulso: una lectura de riesgo que sube y vuelve a la calma tras la intervención */}
        <path
          d="M-20 70 H 470 l 14 -26 l 16 52 l 14 -40 l 10 14 H 820"
          fill="none"
          stroke="#00DCEB"
          strokeOpacity="0.16"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="360" cy="250" r="3" fill="#00DCEB" fillOpacity="0.5" />
      </svg>

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-16 pb-14 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24 lg:pb-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-7">
            <p className="sr font-data mb-3 text-sm font-medium tracking-[0.12em] text-[#00DCEB] uppercase">03 · El impacto</p>
            <h2
              id="impacto-title"
              style={revealDelay(1)}
              className="sr font-display text-3xl leading-[1.1] font-bold tracking-[-0.025em] text-balance sm:text-4xl lg:text-[44px]"
            >
              <span className="block text-white">Menos cobranza reactiva.</span>
              <span className="block text-[#00DCEB]">Más intervención preventiva.</span>
            </h2>
            <p style={revealDelay(2)} className="sr mt-5 max-w-xl text-base leading-relaxed text-pretty text-[#DCE4EF] sm:text-lg">
              Al anticipar qué contratos y qué cuotas se van a atrasar, Millennium concentra a su equipo en el 20% crítico y
              ayuda al conductor a tiempo para que no pierda su herramienta de trabajo.
            </p>
            <div className="sr mt-8" style={revealDelay(3)}>
              <Link
                href="/dashboard"
                className={`inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-[#FFD000] px-7 text-base font-bold text-[#101F50] shadow-lg transition-[background-color,transform] duration-150 ${PX_EASE} hover:bg-[#FFE047] active:scale-[0.98] motion-reduce:active:scale-100 ${PX_FOCUS_DARK}`}
              >
                Abrir Panel Operativo
                <ArrowUpRight className="size-5" strokeWidth={2.25} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Marco multimedia: video en bucle con tinte navy para fundirse con el fondo. */}
          <figure className="sr-scale mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none" style={revealDelay(2)}>
            <div className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-white/15 bg-[#101F50] shadow-[0_24px_48px_-24px_rgba(0,0,0,0.6)]">
              {/* El archivo es 16:9 con la toma vertical (9:16) al centro y bandas negras: la escala recorta las bandas. */}
              <div className="absolute inset-0 scale-[1.45]">
                <ImpactVideo />
              </div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[#101F50]/25 mix-blend-multiply" />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101F50]/70 via-[#101F50]/10 to-transparent"
              />
              <figcaption className="absolute bottom-4 left-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#101F50]/80 px-3.5 py-1.5 text-[13px] font-medium text-[#DCE4EF]">
                <span className="size-1.5 rounded-full bg-[#00DCEB]" aria-hidden="true" />
                Conductor en ruta · cuota protegida
              </figcaption>
            </div>
          </figure>
        </div>

        {/* Métricas ejecutivas: una fila con divisores verticales sutiles, sin cajas. */}
        <ul className="mt-14 grid grid-cols-1 border-t border-white/10 pt-4 sm:grid-cols-2 sm:pt-10 lg:mt-20 lg:grid-cols-4 lg:pt-12">
          {metrics.map((m, i) => (
            <li
              key={m.label}
              className={`sr border-white/10 py-6 lg:py-0 ${DIVIDER[i]}`}
              style={revealDelay(i, 120)}
            >
              <p className={`font-data text-4xl font-bold tracking-[-0.02em] tabular-nums lg:text-5xl ${m.tone}`}>
                {m.value}
                <span className="ml-1 text-xl font-semibold lg:text-2xl">{m.unit}</span>
              </p>
              <p className="mt-3 text-base font-semibold text-white">{m.label}</p>
              <p className="mt-1 max-w-[30ch] text-sm leading-relaxed text-[#C9D6EA]">{m.detail}</p>
            </li>
          ))}
        </ul>

        <ModelEvidence />

        {stats && <LiveSnapshot stats={stats} />}
      </div>
    </section>
  );
}
