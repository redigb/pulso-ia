"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowDown } from "lucide-react";
import { PX_EASE, PX_FOCUS_LIGHT, PX_PRESS } from "./bentoTokens";
import { MobilityChart, type Scenario } from "./MobilityChart";
import { revealDelay } from "./reveal";
import { GpsCycleMap } from "./GpsCycleMap";

/* Íconos editoriales 44 × 44, trazo 1.75. El trazo base hereda `currentColor` (navy → azul al hover →
   blanco activo); los acentos cian/amarillo viven en `.step-accent` y se encienden con la tarjeta. */
const ICON_PROPS = {
  viewBox: "0 0 44 44",
  fill: "none",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  className: "step-icon size-11 shrink-0",
} as const;

/** Detecta: pulso que se convierte en trayectoria y llega a un punto bajo radar. */
function IconDetect() {
  return (
    <svg {...ICON_PROPS}>
      <path stroke="currentColor" d="M4 32h7l3-6 4 10 3-7c3-4 6-9 9.5-14" />
      <g className="step-accent" stroke="#00DCEB">
        <path d="M25.5 13a7 7 0 0 1 7-7" />
        <path d="M21 13A11.5 11.5 0 0 1 32.5 1.5" opacity="0.55" />
        <path d="M39.5 13a7 7 0 0 1-7 7" opacity="0.55" />
      </g>
      <circle cx="32.5" cy="13" r="3" fill="#FFD000" stroke="currentColor" />
    </svg>
  );
}

/** Diagnostica: escudo verificado + lupa que inspecciona la señal. */
function IconDiagnose() {
  return (
    <svg {...ICON_PROPS}>
      <path stroke="currentColor" d="M18 4.5 29.5 8.5v9.5c0 7.6-4.8 12.6-11.5 15.5C11.3 30.6 6.5 25.6 6.5 18V8.5Z" />
      <path className="step-accent" stroke="#00DCEB" d="m12.5 18.5 3.8 3.8 6.7-7.3" />
      <circle cx="30" cy="30" r="6.5" stroke="currentColor" fill="var(--step-tile)" />
      <path className="step-accent" stroke="#FFD000" strokeWidth="2.25" d="m34.8 34.8 4.7 4.7" />
    </svg>
  );
}

/** Prioriza: bloques modulares (Reglas Lego) con un control deslizante de umbral. */
function IconAdapt() {
  return (
    <svg {...ICON_PROPS}>
      <rect x="4.5" y="27" width="15" height="11" rx="2" stroke="currentColor" />
      <rect x="22.5" y="27" width="15" height="11" rx="2" stroke="currentColor" />
      <rect className="step-accent" x="13.5" y="13" width="15" height="11" rx="2" stroke="#00DCEB" />
      <path stroke="currentColor" d="M9 27v-2.5M15 27v-2.5M27 27v-2.5M33 27v-2.5M18 13v-2.5M24 13v-2.5" />
      <path stroke="currentColor" d="M30 6h10" />
      <circle cx="35" cy="6" r="2.5" fill="#FFD000" stroke="currentColor" />
    </svg>
  );
}

const MODULES = [
  {
    n: "1",
    title: "Detecta",
    kind: "Predice",
    sub: "El historial de pagos anticipa el atraso 14 días antes.",
    result: "99 de 492 contratos priorizados 14 días antes del vencimiento.",
    chip: "Top 20 % · 99",
    Icon: IconDetect,
  },
  {
    n: "2",
    title: "Diagnostica",
    kind: "Investiga",
    sub: "Distingue baja actividad real de una falla de GPS.",
    result: "Cero acciones automáticas sin revisión humana.",
    chip: "Cobertura 90%",
    Icon: IconDiagnose,
  },
  {
    n: "3",
    title: "Prioriza",
    kind: "Adapta",
    sub: "Ajusta la capacidad y las reglas según temporada sin tocar código.",
    result: "Capacidad Top % configurable por ciclo, sin despliegues.",
    chip: "Top 20 %",
    Icon: IconAdapt,
  },
] as const;

/** Los dos casos que el jurado puede alternar sobre la gráfica. */
const SCENARIOS: Record<
  Scenario,
  { tab: string; tag: string; edge: string; verdict: string; why: string }
> = {
  drop: {
    tab: "Caso A: Caída real de movilidad",
    tag: "A",
    edge: "border-l-[#FFD000]",
    verdict: "Alerta preventiva válida",
    why: "GPS sano y la ruta cae 38%: confirma lo que ya dice el historial de pagos y un analista llama antes del vencimiento.",
  },
  fault: {
    tab: "Caso B: Corte de señal GPS — No castigar",
    tag: "B",
    edge: "border-l-[#00DCEB]",
    verdict: "Sin señal no es inactividad",
    why: "6 h sin lectura por voltaje bajo: el puntaje no cambia y se abre revisión técnica, sin penalizar.",
  },
};

type Step = 0 | 1 | 2;

/** Tras un clic o flecha, el scroll no puede mover el paso durante este tiempo. */
const MANUAL_PAUSE_MS = 1600;
/** Línea de lectura: el paso se decide según dónde cruza esta altura del viewport. */
const READ_LINE = 0.55;

export function SolutionSection() {
  const [active, setActive] = useState<Step>(0);
  const [scenario, setScenario] = useState<Scenario>("drop");
  const sc = SCENARIOS[scenario];
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const blockRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const pausedUntil = useRef(0);
  const mod = MODULES[active];

  /* Avance por scroll. En desktop se mide todo el recuadro (gráfica y pasos conviven en pantalla);
     en móvil, solo la lista de pasos, para que cambien mientras el usuario los está viendo.
     Disparo por flanco: solo se cambia el paso al entrar en una zona nueva, así un clic manual
     se respeta hasta que el usuario avanza de verdad. Con reduced-motion no se engancha nada. */
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = window.matchMedia("(min-width: 1024px)");
    let frame = 0;
    let zone = -1;

    const measure = () => {
      frame = 0;
      const el = desktop.matches ? blockRef.current : listRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const progress = (window.innerHeight * READ_LINE - r.top) / r.height;
      const next = Math.min(2, Math.max(0, Math.floor(progress * 3))) as Step;
      if (next === zone) return;
      zone = next;
      if (performance.now() < pausedUntil.current) return;
      setActive(next);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const attach = () => {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
      onScroll();
    };
    const detach = () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
      frame = 0;
      zone = -1;
    };
    const sync = () => {
      detach();
      if (reduce.matches) setActive(0);
      else attach();
    };

    if (!reduce.matches) attach();
    reduce.addEventListener("change", sync);
    desktop.addEventListener("change", onScroll);
    return () => {
      detach();
      reduce.removeEventListener("change", sync);
      desktop.removeEventListener("change", onScroll);
    };
  }, []);

  // `timeStamp` del evento comparte reloj con performance.now() (lo que lee el efecto de scroll).
  const choose = (i: Step, at: number) => {
    pausedUntil.current = at + MANUAL_PAUSE_MS;
    setActive(i);
  };

  // Patrón de pestañas: flechas arriba/abajo recorren los módulos.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = ((i + delta + 3) % 3) as Step;
    choose(next, e.timeStamp);
    tabs.current[next]?.focus();
  };

  return (
    <section id="solucion" aria-labelledby="solucion-title" className="relative mx-auto max-w-7xl scroll-mt-36 md:scroll-mt-28">
      {/* Anclas heredadas del navbar y de la portada */}
      <span id="evidencia" className="absolute top-0 block scroll-mt-36 md:scroll-mt-28" aria-hidden="true" />

      {/* Encabezado libre sobre el lienzo claro: título a la izquierda, descripción a la derecha en desktop */}
      <header className="grid grid-cols-1 gap-x-12 gap-y-4 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <p className="sr font-data text-sm font-medium tracking-[0.12em] text-[#0069D9] uppercase">01 · La solución</p>
          <h2
            id="solucion-title"
            style={revealDelay(1)}
            className="sr font-display mt-3 max-w-2xl text-3xl leading-[1.1] font-bold tracking-[-0.025em] text-balance text-[#101F50] sm:text-4xl lg:text-[44px]"
          >
            Anticipa el atraso 14 días antes de que venza la cuota.
          </h2>
        </div>
        <p
          style={revealDelay(2)}
          className="sr max-w-xl text-base leading-relaxed text-pretty text-[#475569] sm:text-lg lg:col-span-5 lg:pb-1.5"
        >
          Pulso IA anticipa el atraso con el historial de pagos y usa el GPS del vehículo como evidencia para pasar de
          cobrar tarde a prevenir a tiempo.
        </p>
      </header>

      {/* Bloque 1 · Midnight Navy: solo la telemetría en mapa urbano (Ruta GPS + ciclo de cuota) */}
      <div className="relative isolate mt-10 overflow-hidden rounded-3xl bg-[#101F50] p-3 text-white shadow-[0_32px_64px_-32px_rgba(16,31,80,0.7)] sm:mt-12 sm:p-4 lg:p-5">
        <div aria-hidden="true" className="ev-grid opacity-60" />
        <div aria-hidden="true" className="ev-beam opacity-70" />
        <GpsCycleMap />
      </div>

      {/* Bloque 2 · recuadro claro: movilidad del vehículo + los 3 módulos preventivos */}
      <div ref={blockRef} className="mt-6 grid grid-cols-1 gap-8 rounded-3xl border border-[#DCE4EF] bg-white p-6 shadow-[0_16px_40px_-28px_rgba(16,31,80,0.35)] sm:p-8 lg:mt-8 lg:grid-cols-12 lg:gap-0 lg:p-10">
        {/* Evidencia en vivo */}
        <div className="sr-scale flex flex-col text-[#101F50] lg:col-span-7 lg:pr-10">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <h3 className="font-display text-lg font-bold sm:text-xl">Movilidad del vehículo</h3>
              <p className="mt-0.5 text-sm text-slate-600">Trayectoria GPS y cruce preventivo con historial de pagos</p>
            </div>
            <p className="inline-flex min-h-8 items-center gap-2 rounded-full bg-[#101F50] px-3 text-sm font-semibold text-white">
              <span className={`size-2 rounded-full ${active === 0 && scenario === "drop" ? "bg-[#FFD000]" : "bg-[#00DCEB]"}`} aria-hidden="true" />
              <span key={`${mod.n}-${scenario}`} className="px-swap">
                {mod.title} ·{" "}
                <span className="font-data tabular-nums">{scenario === "fault" && active === 0 ? "Sin señal · no penaliza" : mod.chip}</span>
              </span>
            </p>
          </div>

          {/* Selector de escenario: el jurado alterna entre una caída real y un corte de señal. */}
          <div role="group" aria-label="Escenario de la demostración" className="mt-5 grid grid-cols-1 gap-1.5 rounded-2xl border border-[#DCE4EF] bg-[#F4F7FB] p-1.5 sm:grid-cols-2">
            {(Object.keys(SCENARIOS) as Scenario[]).map((k) => {
              const on = k === scenario;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setScenario(k)}
                  className={[
                    "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm leading-snug font-semibold",
                    PX_PRESS,
                    PX_FOCUS_LIGHT,
                    on
                      ? "bg-white text-[#101F50] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_16px_-8px_rgba(16,31,80,0.25)] ring-1 ring-[#DCE4EF]"
                      : "text-slate-600 hover:bg-white/70 hover:text-[#101F50]",
                  ].join(" ")}
                >
                  <span
                    aria-hidden="true"
                    className={`font-data flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-bold transition-colors duration-200 ${PX_EASE} ${on ? "bg-[#101F50] text-white" : "bg-[#DCE4EF] text-[#475569]"}`}
                  >
                    {SCENARIOS[k].tag}
                  </span>
                  {SCENARIOS[k].tab.replace(/^Caso [AB]: /, "")}
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex flex-1 flex-col justify-center lg:mt-4">
            <MobilityChart mode={active} scenario={scenario} />
          </div>

          {/* Explicación para el jurado: cambia con el escenario y se anuncia al lector de pantalla. */}
          {/* Diagnóstico único: veredicto + decisión del sistema en 2 líneas. El borde lateral codifica el caso. */}
          <div
            aria-live="polite"
            className={`mt-6 rounded-r-xl border-l-4 bg-[#F4F7FB] py-3.5 pr-4 pl-4 transition-[border-color] duration-200 ${PX_EASE} ${sc.edge}`}
          >
            <div key={scenario} className="px-swap">
              <p className="text-[15px] font-bold text-[#101F50]">
                Caso {sc.tag}: {sc.verdict}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-pretty text-slate-700">{sc.why}</p>
            </div>
          </div>
        </div>

        {/* Selector de los 3 módulos */}
        <div
          id="capacidades"
          style={revealDelay(1)}
          className="sr flex scroll-mt-36 flex-col gap-6 border-t border-[#DCE4EF] pt-8 md:scroll-mt-28 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10"
        >
          <div>
            <h3 className="font-display text-lg font-bold text-[#101F50] sm:text-xl">Cómo actúa Pulso IA</h3>
            <p className="mt-0.5 text-sm text-slate-600">Tres pasos, de la señal a la llamada</p>
          </div>

          {/* Pasos: el número es real (es una secuencia). La tarjeta activa sincroniza la gráfica de la izquierda. */}
          <div ref={listRef} role="tablist" aria-label="Pasos de Pulso IA" aria-orientation="vertical" className="flex flex-1 flex-col gap-3">
            {MODULES.map((m, i) => {
              const on = active === i;
              return (
                <button
                  key={m.n}
                  ref={(el) => {
                    tabs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`mod-tab-${m.n}`}
                  aria-selected={on}
                  aria-controls="mod-panel"
                  tabIndex={on ? 0 : -1}
                  data-on={on}
                  onClick={(e) => choose(i as Step, e.timeStamp)}
                  onKeyDown={(e) => onKey(e, i)}
                  className={[
                    "step-card group flex w-full flex-1 cursor-pointer items-center gap-4 rounded-2xl border px-4 py-4 sm:gap-5 sm:px-5 text-left",
                    `transition-[background-color,border-color,box-shadow,transform] duration-200 ${PX_EASE} active:scale-[0.98] motion-reduce:active:scale-100`,
                    PX_FOCUS_LIGHT,
                    on
                      ? "border-[#101F50] bg-gradient-to-br from-[#101F50] to-[#132663] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_16px_32px_-18px_rgba(16,31,80,0.7)]"
                      : "border-[#DCE4EF] bg-white text-[#101F50] hover:border-[#B9C7DB]",
                  ].join(" ")}
                >
                  <span
                    className={`step-tile flex size-[60px] shrink-0 items-center justify-center rounded-2xl transition-[background-color,box-shadow] duration-200 ${PX_EASE} ${on ? "bg-white/[0.07] ring-1 ring-[#00DCEB]/30" : "bg-[#F4F7FB] ring-1 ring-[#DCE4EF]"}`}
                  >
                    <m.Icon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
                      <span className="sr-only">Paso {m.n}:</span>
                      <span className={`text-lg leading-tight font-bold ${on ? "text-white" : "text-[#101F50]"}`}>{m.title}</span>
                      <span className={`text-sm font-medium ${on ? "text-[#9FEFF5]" : "text-slate-500"}`}>
                        Paso {m.n} · {m.kind}
                      </span>
                    </span>
                    <span className={`mt-1 block text-sm leading-snug text-pretty ${on ? "text-white/85" : "text-slate-600"}`}>{m.sub}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Resultado clave del paso activo: una sola línea, altura estable. */}
          <div id="mod-panel" role="tabpanel" aria-labelledby={`mod-tab-${mod.n}`} className="flex min-h-12 items-center gap-3">
            <span className="size-2 shrink-0 rounded-full bg-[#FFD000] ring-4 ring-[#FFD000]/20" aria-hidden="true" />
            <p key={mod.n} className="px-swap text-[15px] leading-snug font-semibold text-pretty text-[#101F50]">
              {mod.result}
            </p>
          </div>

          <a
            href="#tecnologia"
            className={`-mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#101F50] px-5 text-base font-semibold text-white transition-[background-color,transform] duration-150 ${PX_EASE} hover:bg-[#1A2D6B] active:scale-[0.98] motion-reduce:active:scale-100 ${PX_FOCUS_LIGHT}`}
          >
            Ver cómo funciona el motor
            <ArrowDown className="size-5" strokeWidth={2} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
