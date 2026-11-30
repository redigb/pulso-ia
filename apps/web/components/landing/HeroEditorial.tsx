import Link from "next/link";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { AuroraBeams } from "./AuroraBeams";

/**
 * Portada editorial PULSE AI a pantalla completa (composición de capas tipo Aequix).
 *  Capa 1 · un único <video> a 100vw × 100svh, con tinte navy, detrás de todo.
 *  Capa 2 · marco #101F50 flotante con la esquina inferior derecha recortada por clip-path:
 *           por la ventana se ve el MISMO video de fondo, en continuidad espacial con los márgenes.
 *  Capa 3 · navegación, columna editorial y píldoras de vidrio sobre la ventana.
 * Coreografía 100 % CSS (`.he-*` en globals.css): sin JS, sin FOUC y en compositor desde el primer paint.
 */

const NAV = [
  { label: "Resumen", href: "#resumen" },
  { label: "Evidencia", href: "#evidencia" },
  { label: "Metodología", href: "#metodologia" },
  { label: "Panel Operativo", href: "/dashboard" },
];

const LINES = ["Anticipa el riesgo.", "Actúa con", "evidencia."];

const PILLS = [
  { value: "92%", label: "Cobertura GPS Activa" },
  { value: "14 días", label: "Anticipación de Mora" },
  { value: "Recall@20%", label: "Priorización Semanal" },
];

/**
 * Trazos cian sobre el borde escalonado (viewBox 1000×1000 = 100 % × 100 % del marco).
 * El primero coincide con el clip-path de `.he-frame` en escritorio; los otros dos lo acompañan por dentro.
 */
const STROKES = [
  { points: "420,1000 420,750 730,470 730,390 1000,150", width: 1.25, opacity: 0.9 },
  { points: "396,1000 396,723 706,443 706,363 1000,103", width: 1, opacity: 0.45 },
  { points: "372,1000 372,696 682,416 682,336 1000,56", width: 1, opacity: 0.2 },
];

export function HeroEditorial() {
  return (
    <section
      aria-labelledby="hero-title"
      className="hero-editorial relative isolate min-h-svh overflow-hidden bg-[#101F50] text-white"
    >
      {/* Capa 1 · video de fondo a pantalla completa + tinte editorial */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <video
          src="/hero-video.mp4"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[#101F50]/35" />
      </div>

      <div className="p-4 md:p-8">
        {/* Capa 2 · marco flotante */}
        <div className="relative flex min-h-[calc(100svh-2rem)] flex-col justify-between md:min-h-[calc(100svh-4rem)]">
          {/* Panel navy recortado: la ventana inferior derecha deja ver el video de fondo */}
          {/* Los haces de luz viven dentro del marco: el clip-path los recorta y nunca tapan la ventana de video. */}
          <div aria-hidden="true" className="he-frame pointer-events-none absolute inset-0 overflow-hidden rounded-3xl bg-[#101F50]">
            <AuroraBeams variant="hero" />
          </div>

          {/* Trazos cian escalonados sobre el corte (solo escritorio, donde el corte es diagonal) */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
            <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" className="h-full w-full">
              {STROKES.map((s, i) => (
                <polyline
                  key={s.points}
                  points={s.points}
                  fill="none"
                  stroke="#00DCEB"
                  strokeWidth={s.width}
                  strokeOpacity={s.opacity}
                  strokeLinejoin="miter"
                  vectorEffect="non-scaling-stroke"
                  pathLength={1}
                  className="he-stroke"
                  style={{ animationDelay: `${1300 + i * 140}ms` }}
                />
              ))}
            </svg>
          </div>

          {/* Capa 3 · barra superior */}
          <header className="he-nav relative z-10 flex items-center justify-between gap-4 px-6 pt-6 sm:px-10 sm:pt-8 lg:px-14">
            <Link href="/" aria-label="PULSE AI, inicio" className="rounded-md">
              <PulseLogo variant="dark" />
            </Link>
            <nav aria-label="Principal" className="hidden md:block">
              <ul className="flex items-center gap-1">
                {NAV.map((item) => (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      className="inline-flex min-h-11 items-center rounded-lg px-3.5 text-[15px] font-medium text-[#DCE4EF] transition-colors duration-200 hover:text-white"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <span className="hidden items-center gap-2 rounded-full border border-[#00DCEB]/35 bg-white/5 px-3.5 py-1.5 text-[13px] font-medium text-[#DCE4EF] md:inline-flex">
              <span className="size-1.5 rounded-full bg-[#FFD000]" aria-hidden="true" />
              Hack[CIS] UNI 2026
            </span>
            <Link
              href="/dashboard"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/25 bg-white/5 px-4 text-sm font-medium text-white md:hidden"
            >
              Panel
            </Link>
          </header>

          {/* Columna editorial (en móvil deja libre la banda de la ventana inferior) */}
          <div className="relative z-10 px-6 pt-8 pb-[14rem] sm:px-10 sm:pt-12 lg:w-[50%] lg:px-14 lg:pb-16 xl:w-[47%]">
            <h1
              id="hero-title"
              className="text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance text-white sm:text-6xl lg:text-[4rem] xl:text-[4.5rem] 2xl:text-[5.25rem]"
            >
              {LINES.map((line, i) => (
                <span key={line} className="-mb-[0.12em] block overflow-hidden pb-[0.12em] lg:w-max">
                  <span className="he-line block lg:whitespace-nowrap" style={{ animationDelay: `${100 + i * 120}ms` }}>
                    {i === LINES.length - 1 ? <span className="text-[#00DCEB]">{line}</span> : line}
                  </span>
                </span>
              ))}
            </h1>
            <p className="he-sub mt-6 max-w-md text-[15px] leading-relaxed text-[#B8C7E0] sm:text-base lg:max-w-[25rem]">
              Inteligencia telemática GPS y scoring predictivo semanal para anticipar la morosidad vehicular antes de
              que ocurra el impago.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <span className="he-cta inline-flex" style={{ animationDelay: "1250ms" }}>
                <Link
                  href="/dashboard"
                  className="he-press inline-flex min-h-12 items-center rounded-lg bg-[#FFD000] px-6 text-[15px] font-semibold text-[#101F50] hover:bg-[#ffe042]"
                >
                  Abrir Panel Operativo →
                </Link>
              </span>
              <span className="he-cta inline-flex" style={{ animationDelay: "1380ms" }}>
                <a
                  href="#evidencia"
                  className="he-press inline-flex min-h-12 items-center rounded-lg border border-white/25 bg-white/5 px-6 text-[15px] font-medium text-white hover:border-[#00DCEB]/50 hover:bg-white/10"
                >
                  Ver evidencia
                </a>
              </span>
            </div>
          </div>

          {/* Píldoras de vidrio sobre la ventana recortada */}
          <ul
            aria-label="Indicadores del modelo"
            className="absolute right-5 bottom-5 z-10 flex flex-col items-end gap-2 sm:right-8 sm:bottom-8 lg:right-10 lg:bottom-10"
          >
            {PILLS.map((pill, i) => (
              <li
                key={pill.label}
                className="he-pill inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#101F50]/40 px-4 py-2 text-xs font-medium text-white shadow-[0_8px_24px_-8px_rgba(16,31,80,0.6)] backdrop-blur-md sm:text-[13px]"
                style={{ animationDelay: `${1500 + i * 350}ms` }}
              >
                {i === 0 && <span className="size-1.5 rounded-full bg-[#00DCEB]" aria-hidden="true" />}
                <span className="tabular font-semibold">{pill.value}</span>
                <span className="text-[#00DCEB]" aria-hidden="true">
                  ·
                </span>
                <span>{pill.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
