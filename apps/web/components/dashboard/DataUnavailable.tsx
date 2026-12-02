"use client";

import type { ReactNode } from "react";
import { BrainCircuit, CalendarCheck, CloudOff, Hourglass, ImageIcon, Loader2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DataStatus } from "./useDashboardData";

type Props = {
  status: Exclude<DataStatus, "ready" | "anon">;
  /** Motivo técnico del fallo (mensaje de la API). */
  reason?: string;
  busy?: boolean;
  onRetry: () => void;
  /** Atajo a una vista que funciona sin corrida (Agenda). */
  onAgenda?: () => void;
  /** Abre "Modelo y entregables": lo único que no depende de una corrida. */
  onModel?: () => void;
  /** Composición del esqueleto, según lo que mostraría la vista. */
  shape?: "dashboard" | "table" | "map" | "detail";
};

const COPY = {
  loading: {
    icon: Loader2,
    title: "Cargando el corte más reciente…",
    body: "Estamos trayendo los contratos y el ranking desde el servidor.",
  },
  "no-cut": {
    icon: Hourglass,
    title: "Todavía no hay un corte publicado",
    body: "El modelo se entrena en Colab y aún no publica su primera corrida. Esta vista se llena sola cuando llegue: revisamos cada 2 minutos.",
  },
  error: {
    icon: CloudOff,
    title: "No pudimos cargar los datos",
    body: "El servidor no respondió como esperábamos. Tus datos no se perdieron: vuelve a intentarlo en un momento.",
  },
} as const;

/**
 * Lo que se ve cuando una vista no tiene datos reales: un esqueleto con la forma de la vista y,
 * encima, el motivo y la salida. Nunca se rellenan datos inventados.
 */
export function DataUnavailable({ status, reason, busy = false, onRetry, onAgenda, onModel, shape = "dashboard" }: Props) {
  const copy = COPY[status];
  const Icon = copy.icon;
  const loading = status === "loading";

  return (
    <section
      aria-busy={loading}
      aria-labelledby="sin-datos-title"
      className="relative overflow-hidden rounded-[16px] border border-line bg-[#E9ECF1] p-3 sm:p-4"
    >
      <Skeleton shape={shape} animate={loading} />

      {/* Velo para que el aviso se lea sobre el esqueleto. */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-surface/10 via-surface/50 to-surface/70"
        aria-hidden="true"
      />

      <div className="absolute inset-x-3 top-6 flex justify-center sm:top-10">
        <div
          role={status === "error" ? "alert" : "status"}
          className="w-full max-w-[460px] rounded-[14px] border border-line bg-white/95 p-5 text-center shadow-[0_12px_32px_-12px_rgba(16,24,40,0.25)] backdrop-blur-sm"
        >
          <span
            className={cn(
              "mx-auto flex size-11 items-center justify-center rounded-full",
              status === "error" ? "bg-risk-high-bg text-danger" : "bg-[#EAFBFD] text-brand-navy",
            )}
          >
            <Icon className={cn("size-5", loading && "animate-spin")} aria-hidden="true" />
          </span>
          <h2 id="sin-datos-title" className="mt-3 text-[17px] font-semibold text-ink">
            {copy.title}
          </h2>
          <p className="mx-auto mt-1 max-w-[46ch] text-[14px] text-ink-muted">{copy.body}</p>
          {status === "error" && reason && (
            <p className="mx-auto mt-2 max-w-[46ch] rounded-[8px] bg-surface px-3 py-2 text-[13px] text-ink">
              Motivo: {reason}
            </p>
          )}
          {!loading && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={onRetry}
                disabled={busy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:opacity-60"
              >
                <RefreshCw className={cn("size-4", busy && "animate-spin")} aria-hidden="true" />
                {status === "error" ? "Reintentar" : "Comprobar ahora"}
              </button>
              {onModel && status === "no-cut" && (
                <button
                  type="button"
                  onClick={onModel}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:bg-surface"
                >
                  <BrainCircuit className="size-4" aria-hidden="true" />
                  Ver modelo y entregables
                </button>
              )}
              {onAgenda && (
                <button
                  type="button"
                  onClick={onAgenda}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:bg-surface"
                >
                  <CalendarCheck className="size-4" aria-hidden="true" />
                  Ir a la Agenda
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// --- Esqueleto -----------------------------------------------------------------------------------

const block = "rounded-[14px] bg-[#C9CFD8]";
const bar = "h-2.5 rounded-full bg-[#B4BCC8]";

function Pulse({ animate, className, children }: { animate: boolean; className?: string; children?: ReactNode }) {
  return <div className={cn(block, animate && "motion-safe:animate-pulse", className)}>{children}</div>;
}

function Picture({ className }: { className?: string }) {
  return <ImageIcon className={cn("size-9 text-[#E9ECF1]", className)} strokeWidth={1.6} aria-hidden="true" />;
}

/** Tarjeta con el círculo "mordido" en la esquina, como las tarjetas del panel. */
function NotchCard({ animate, offset }: { animate: boolean; offset: string }) {
  return (
    <div className={cn("relative", offset)}>
      <Pulse animate={animate} className="flex h-[150px] flex-col justify-between p-3 sm:h-[170px]">
        <span />
        <Picture className="mx-auto" />
        <span className="flex items-center justify-between gap-2">
          <span className={cn(bar, "w-1/2")} />
          <span className={cn(bar, "w-1/5")} />
        </span>
      </Pulse>
      <span
        className="absolute -top-2 -right-2 size-9 rounded-full border-[5px] border-[#E9ECF1] bg-[#C9CFD8]"
        aria-hidden="true"
      />
    </div>
  );
}

function Skeleton({ shape, animate }: { shape: NonNullable<Props["shape"]>; animate: boolean }) {
  return (
    <div className="flex min-h-[520px] flex-col gap-3" aria-hidden="true">
      {/* Barra superior */}
      <Pulse animate={animate} className="flex h-10 items-center justify-between px-4">
        <span className={cn(bar, "w-16")} />
        <span className="hidden gap-3 sm:flex">
          <span className={cn(bar, "w-10")} />
          <span className={cn(bar, "w-10")} />
          <span className={cn(bar, "w-10")} />
        </span>
        <span className="h-5 w-12 rounded-full bg-[#B4BCC8]" />
      </Pulse>

      {shape === "table" ? (
        <Pulse animate={animate} className="flex flex-col gap-3 p-4">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="flex items-center gap-4">
              <span className="size-8 rounded-full bg-[#B4BCC8]" />
              <span className={cn(bar, "flex-1")} />
              <span className={cn(bar, "w-16")} />
              <span className={cn(bar, "hidden w-24 sm:block")} />
            </span>
          ))}
        </Pulse>
      ) : (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_160px]">
          <Pulse
            animate={animate}
            className={cn("relative flex flex-col justify-between p-4", shape === "map" ? "h-[340px]" : "h-[230px]")}
          >
            <span className="flex flex-col gap-2">
              <span className={cn(bar, "w-2/5")} />
              <span className={cn(bar, "w-1/3")} />
              <span className={cn(bar, "w-1/4")} />
            </span>
            <Picture className="absolute top-1/2 left-1/2 size-12 -translate-1/2" />
            {shape !== "map" && (
              <span className="flex flex-col gap-2">
                <span className="h-7 w-3/5 rounded-full bg-[#E1E5EB]" />
                <span className="h-7 w-1/2 rounded-full bg-[#E1E5EB]" />
              </span>
            )}
          </Pulse>
          <div className="hidden flex-col gap-3 md:flex">
            <Pulse animate={animate} className="flex flex-1 items-center justify-center">
              <span className="size-8 rounded-full bg-[#E1E5EB]" />
            </Pulse>
            <Pulse animate={animate} className="flex flex-1 flex-col items-center justify-end gap-2 p-3">
              <span className="size-8 rounded-full bg-[#E1E5EB]" />
              <span className="h-3 w-full rounded-full bg-[#E1E5EB]" />
            </Pulse>
          </div>
        </div>
      )}

      {shape !== "table" && (
        <div className="grid grid-cols-2 gap-3 pt-2 lg:grid-cols-4">
          <NotchCard animate={animate} offset="" />
          <NotchCard animate={animate} offset="lg:mt-6" />
          <NotchCard animate={animate} offset="lg:mt-10" />
          <NotchCard animate={animate} offset="lg:mt-4" />
        </div>
      )}
    </div>
  );
}
