"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Blocks,
  Gauge,
  ListOrdered,
  Loader2,
  MapPinned,
  ShieldCheck,
  Signature,
  UserCheck,
} from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { API_ENABLED } from "@/lib/api";
import { cn } from "@/lib/utils";
import { LoginDialog } from "./ApiConnection";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const PILLS: { label: string; icon: Icon }[] = [
  { label: "JWT seguro", icon: ShieldCheck },
  { label: "Top 20% semanal", icon: Gauge },
  { label: "Aprobación humana", icon: UserCheck },
];

const MODULES: { n: string; title: string; body: string; icon: Icon; accent: "cyan" | "yellow"; offset: string }[] = [
  {
    n: "01",
    title: "Lista priorizada",
    body: "Contratos ordenados por la probabilidad de atraso del modelo.",
    icon: ListOrdered,
    accent: "cyan",
    offset: "lg:mt-0",
  },
  {
    n: "02",
    title: "Mapa por zonas",
    body: "Celdas agregadas de ~11 km, sin exponer ubicaciones.",
    icon: MapPinned,
    accent: "yellow",
    offset: "lg:mt-5",
  },
  {
    n: "03",
    title: "Reglas Lego",
    body: "Capacidad de la cola y reglas de actividad y señal, en vivo.",
    icon: Blocks,
    accent: "cyan",
    offset: "lg:mt-10",
  },
  {
    n: "04",
    title: "Firma humana",
    body: "Auditoría SHA-256 antes de enviar cada WhatsApp.",
    icon: Signature,
    accent: "yellow",
    offset: "lg:mt-[60px]",
  },
];

type GateProps = {
  /** Retomando una sesión guardada o cargando la primera corrida. */
  busy: boolean;
  error: string;
  onLogin: (email: string, password: string) => Promise<void>;
  /** Entra al panel con datos ficticios, sin servidor (para presentar la idea). */
  onDemo: () => void;
};

/**
 * Pantalla de acceso del panel: se muestra mientras no hay sesión con la API.
 * Cada persona entra con su propia cuenta y ve lo que su rol permite. Bloque protagonista con módulos recortados en las esquinas + las 4 vistas que se desbloquean.
 */
export function ConnectGate({ busy, error, onLogin, onDemo }: GateProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="gate-dots min-h-svh">
      <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-4 pt-4 pb-16 sm:px-6 sm:pt-6 lg:gap-8 lg:px-8 lg:pt-8">
        {/* 1 · Bloque protagonista */}
        <section
          aria-labelledby="gate-title"
          className="relative isolate overflow-hidden rounded-3xl bg-[#101F50] text-white"
        >
          <Waves />
          <Beam />

          {/* Recorte superior izquierdo: logo + estado de la API */}
          <div className="absolute top-0 left-0 z-10 rounded-br-3xl bg-[#F4F7FB] pr-4 pb-3 sm:pr-5 sm:pb-4">
            <InverseCorner className="top-0 left-full" at="100% 100%" />
            <InverseCorner className="top-full left-0" at="100% 100%" />
            <div className="flex flex-col gap-1.5">
              <Link
                href="/"
                aria-label="Pulso IA, volver al inicio"
                className="rounded-[8px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0069D9]"
              >
                <PulseLogo variant="light" />
              </Link>
              <p className="flex items-center gap-2 pl-0.5 text-[11px] font-semibold tracking-[0.08em] text-[#101F50]/70 uppercase">
                <span className="relative flex size-2" aria-hidden="true">
                  {API_ENABLED && (
                    <span className="absolute inline-flex size-full rounded-full bg-[#00DCEB] opacity-60 motion-safe:animate-ping" />
                  )}
                  <span
                    className={cn("relative inline-flex size-2 rounded-full", API_ENABLED ? "bg-[#00DCEB]" : "bg-[#9AA8BD]")}
                  />
                </span>
                {API_ENABLED ? "API en vivo · Oracle Cloud" : "API no configurada"}
              </p>
            </div>
          </div>

          <div className="relative flex min-h-[560px] flex-col px-5 pt-[112px] pb-[188px] sm:px-8 sm:pt-[124px] lg:min-h-[540px] lg:px-12 lg:pt-10 lg:pb-12">
            {/* Píldoras de estado, esquina superior derecha */}
            <ul className="flex flex-wrap gap-2 lg:justify-end" aria-label="Garantías del panel">
              {PILLS.map(({ label, icon: I }) => (
                <li
                  key={label}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 text-[13px] font-medium text-white/90"
                >
                  <I className="size-3.5 text-[#00DCEB]" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-1 flex-col justify-end lg:mt-16 lg:max-w-[calc(100%-380px)]">
              <h1
                id="gate-title"
                className="max-w-[15ch] text-[clamp(2.25rem,5.2vw,4.25rem)] leading-[1.02] font-bold tracking-[-0.035em] text-balance"
              >
                Panel Operativo de Cobranza Preventiva
              </h1>
              <p className="mt-4 max-w-[46ch] text-[16px] leading-relaxed text-white/70 sm:text-[17px]">
                Inicia sesión con tu cuenta del equipo. Cada rol ve lo que le corresponde: analistas, supervisores y administración.
              </p>

              <div className="mt-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
                <button
                  type="button"
                  onClick={() => setOpen(true)}
                  disabled={busy || !API_ENABLED}
                  className="group inline-flex min-h-14 items-center gap-3 rounded-2xl bg-[#FFD000] px-6 text-[16px] font-bold text-[#101F50] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#FFDA33] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFD000] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100"
                >
                  {busy ? (
                    <>
                      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                      Conectando…
                    </>
                  ) : (
                    <>
                      Iniciar sesión
                      <ArrowRight
                        className="size-5 transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onDemo}
                  disabled={busy}
                  className="inline-flex min-h-14 items-center gap-2 rounded-2xl border border-white/25 px-6 text-[16px] font-semibold text-white transition-colors duration-150 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Ver demo
                </button>
              </div>
              <p className="mt-3 text-[13px] text-white/55">La demo usa una cartera ficticia: nada se guarda ni se envía.</p>

              {(error || !API_ENABLED) && (
                <p role="alert" className="mt-5 flex max-w-[52ch] items-start gap-2 text-[14px] text-[#FFD000]">
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {error || "El panel no tiene un servidor configurado (NEXT_PUBLIC_API_URL). Avisa al equipo técnico."}
                </p>
              )}
            </div>
          </div>

          {/* Recorte inferior derecho: estado del motor */}
          <div className="absolute right-0 bottom-0 z-10 w-[calc(100%-28px)] rounded-tl-3xl bg-[#F4F7FB] pt-3 pl-3 sm:w-[340px] sm:pt-4 sm:pl-4">
            <InverseCorner className="right-full bottom-0" at="0 0" />
            <InverseCorner className="right-0 bottom-full" at="0 0" />
            <EngineCard busy={busy} />
          </div>
        </section>

        {/* 2 · Vistas que se desbloquean */}
        <section aria-labelledby="gate-modules-title" className="lg:pb-[60px]">
          <h2 id="gate-modules-title" className="sr-only">
            Vistas que se desbloquean al iniciar sesión
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-start lg:gap-5">
            {MODULES.map((m, i) => (
              <li
                key={m.n}
                className={cn(
                  "gate-card relative min-h-[168px] rounded-2xl border border-[#DCE4EF] bg-white p-5",
                  m.offset,
                )}
                style={{ animationDelay: `${[0, 45, 80, 110][i]}ms` }}
              >
                <Notch />
                <span
                  className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full bg-[#101F50]"
                  aria-hidden="true"
                >
                  <m.icon className={cn("size-[18px]", m.accent === "cyan" ? "text-[#00DCEB]" : "text-[#FFD000]")} />
                </span>
                <p className="tabular text-[13px] font-semibold text-[#0069D9]">{m.n}</p>
                <h3 className="mt-6 text-[18px] leading-snug font-semibold text-[#101F50]">{m.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-muted">{m.body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <LoginDialog open={open} onOpenChange={setOpen} onLogin={onLogin} />
    </div>
  );
}

/** Esquina inversa: continúa la curva del recorte hacia el bloque navy. */
function InverseCorner({ className, at }: { className: string; at: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("pointer-events-none absolute size-6", className)}
      style={{ background: `radial-gradient(circle at ${at}, transparent 23.5px, #F4F7FB 24px)` }}
    />
  );
}

/** Muesca superior derecha de las tarjetas: recorte con borde continuo. */
function Notch() {
  // N = lado de la muesca, r = esquina inversa, R = esquina interior.
  const N = 60;
  const r = 14;
  const R = 18;
  const W = N + r;
  const outline = `M0 0.5 A${r - 0.5} ${r - 0.5} 0 0 1 ${r} ${r} V${N - R} A${R} ${R} 0 0 0 ${r + R} ${N} H${W - r} A${r - 0.5} ${r - 0.5} 0 0 1 ${W - 0.5} ${W}`;
  return (
    <svg
      aria-hidden="true"
      width={W}
      height={W}
      viewBox={`0 0 ${W} ${W}`}
      className="pointer-events-none absolute -top-px -right-px"
    >
      <path d={`${outline} L${W} ${W} V0 H0 Z`} fill="#F4F7FB" />
      <path d={outline} fill="none" strokeWidth="1" className="gate-notch-line" />
    </svg>
  );
}

function EngineCard({ busy }: { busy: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-[20px] bg-[#0069D9] p-5 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full bg-[#00DCEB]/35 blur-2xl"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-white/75">Motor de riesgo</p>
          <p className="mt-1 text-[20px] leading-tight font-bold">Corte vigente</p>
        </div>
        <svg viewBox="0 0 64 24" className="h-6 w-16 shrink-0" aria-hidden="true">
          <path
            d="M1 15h12l5-10 8 16 6-12h6l4 5h21"
            fill="none"
            stroke="#00DCEB"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <p className="relative mt-4 flex items-center gap-2 text-[14px] font-medium" role="status">
        {busy ? (
          <>
            <Loader2 className="size-4 animate-spin text-[#00DCEB]" aria-hidden="true" />
            Sincronizando corrida…
          </>
        ) : (
          <>
            <span className="size-2 rounded-full bg-[#FFD000]" aria-hidden="true" />
            Listo para sincronizar
          </>
        )}
      </p>
    </div>
  );
}

/** Ondas de pulso muy tenues en el fondo navy: textura, no protagonismo. */
function Waves() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 size-full"
      preserveAspectRatio="none"
      viewBox="0 0 1200 560"
    >
      <defs>
        <radialGradient id="gate-glow" cx="78%" cy="20%" r="60%">
          <stop offset="0" stopColor="#0069D9" stopOpacity="0.45" />
          <stop offset="1" stopColor="#0069D9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="560" fill="url(#gate-glow)" />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M0 ${330 + i * 34} H420 l40 -${70 - i * 14} l60 ${130 - i * 22} l46 -${90 - i * 18} H760 C900 ${300 + i * 34} 1040 ${380 + i * 30} 1200 ${330 + i * 34}`}
          fill="none"
          stroke="#00DCEB"
          strokeOpacity={0.14 - i * 0.035}
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

/** Haz de luz azul/cian que cruza el bloque navy muy despacio (se detiene con movimiento reducido). */
function Beam() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="gate-beam absolute top-[-40%] left-[10%] h-[180%] w-[38%] bg-[linear-gradient(90deg,transparent,rgb(0_105_217/0.38)_35%,rgb(0_220_235/0.3)_55%,transparent)] blur-2xl" />
    </div>
  );
}
