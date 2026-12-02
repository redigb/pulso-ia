"use client";

import type { ReactNode } from "react";
import { RotateCcw, Zap } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import {
  DEFAULT_POLICY,
  SIMULATED_POLICY,
  policiesEqual,
  topCount,
  type LegoPolicyConfig,
} from "@/lib/risk";

type Props = {
  id: string;
  policy: LegoPolicyConfig;
  total: number;
  movedCount: number;
  onChange: (next: LegoPolicyConfig) => void;
  /** Datos en vivo: el modelo no usa GPS en el puntaje, así que los pesos no tienen efecto
   *  y se muestran desactivados con el motivo. */
  live?: boolean;
};

/** Reglas Lego: cada control recalcula el ranking con lib/risk.ts en vivo. */
export function LegoRulesPanel({ id, policy, total, movedCount, onChange, live = false }: Props) {
  const set = (patch: Partial<LegoPolicyConfig>) => onChange({ ...policy, ...patch });
  const isBase = policiesEqual(policy, DEFAULT_POLICY);
  const isSimulated = policiesEqual(policy, SIMULATED_POLICY);

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="rounded-[12px] border border-line bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 id={`${id}-title`} className="text-[17px] font-semibold text-ink">
            Reglas Lego
          </h2>
          <p className="mt-0.5 text-[14px] text-ink-muted" aria-live="polite">
            {total === 0
              ? "Sin corte cargado: ajusta y publica las reglas; el ranking aparece cuando haya contratos."
              : isBase
              ? "Política base activa. Cada cambio recalcula el ranking al instante."
              : `${movedCount} ${movedCount === 1 ? "contrato cambia" : "contratos cambian"} de puesto frente a la política base.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange(SIMULATED_POLICY)}
            disabled={isSimulated}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-yellow px-4 text-[14px] font-semibold text-brand-navy transition-[filter] duration-150 hover:brightness-95 disabled:cursor-default disabled:opacity-60"
          >
            <Zap className="size-4" aria-hidden="true" />
            {isSimulated ? "Temporada baja aplicada" : "Simular cambio de regla"}
          </button>
          <button
            type="button"
            onClick={() => onChange(DEFAULT_POLICY)}
            disabled={isBase}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink transition-colors duration-150 hover:border-line-strong hover:bg-surface disabled:cursor-default disabled:opacity-50"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Restaurar base
          </button>
        </div>
      </div>

      {isSimulated && (
        <p className="border-b border-line bg-risk-high-bg px-5 py-2.5 text-[14px] text-ink">
          <span className="font-semibold">Escenario simulado:</span> las aplicaciones bajan tarifas.{" "}
          {live
            ? "El umbral de caída baja a −25 % y la capacidad sube a 30 %."
            : "Movilidad pesa 70%, el umbral de caída baja a −25% y la capacidad sube a 30%."}
        </p>
      )}

      <div className={cn("grid gap-x-8 gap-y-7 px-5 py-6 md:grid-cols-2", live ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
        <Control
          label="Capacidad de gestión (Top %)"
          value={total ? `${policy.capacidadTopPct}% · ${topCount(total, policy.capacidadTopPct)}` : `${policy.capacidadTopPct}%`}
        >
          <Slider
            aria-label="Capacidad de gestión, porcentaje de la cartera"
            min={10}
            max={40}
            step={5}
            value={[policy.capacidadTopPct]}
            onValueChange={([v]) => set({ capacidadTopPct: v })}
          />
          <Scale left="10%" right="40%" />
          <p className="mt-2 text-[12px] leading-[1.45] text-ink-muted">
            El reto mide Recall@20 %: con otro valor la cola cambia, pero ya no es la métrica oficial.
          </p>
        </Control>

        {/* Datos en vivo: el modelo no usa GPS en el puntaje, así que este control no se muestra
            (un control desactivado solo invita a preguntar por qué está). */}
        {!live && (
        <Control
          label="Peso movilidad GPS vs. pagos"
          value={`${policy.pesoMovilidad} / ${policy.pesoPagos}`}
        >
          <Slider
            aria-label="Peso de movilidad GPS; el peso de pagos es el complemento"
            min={0}
            max={100}
            step={5}
            value={[policy.pesoMovilidad]}
            onValueChange={([v]) => set({ pesoMovilidad: v, pesoPagos: 100 - v })}
          />
          <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full" aria-hidden="true">
            <span
              className="bg-brand-cyan transition-[width] duration-200 ease-out"
              style={{ width: `${policy.pesoMovilidad}%` }}
            />
            <span className="flex-1 bg-brand-navy/70" />
          </div>
          <div className="tabular mt-1.5 flex justify-between text-[12px] text-ink-muted">
            <span>Movilidad {policy.pesoMovilidad}%</span>
            <span>Pagos {policy.pesoPagos}%</span>
          </div>
        </Control>
        )}

        <Control label="Umbral caída de actividad" value={`${policy.umbralCaidaActividadPct}%`.replace("-", "−")}>
          <Slider
            aria-label="Umbral de caída de actividad en porcentaje"
            min={-70}
            max={-10}
            step={5}
            value={[policy.umbralCaidaActividadPct]}
            onValueChange={([v]) => set({ umbralCaidaActividadPct: v })}
          />
          <Scale left="−70%" right="−10%" />
        </Control>

        <div className="flex flex-col gap-5">
          <SwitchRow
            id={`${id}-sin-senal`}
            label="Tratar falta de señal como riesgo"
            hint="Apagado: sin señal ≠ inactividad"
            checked={policy.tratarSinSenalComoRiesgo}
            onChange={(v) => set({ tratarSinSenalComoRiesgo: v })}
          />
        </div>
      </div>
      {live && (
        <p className="border-t border-line px-5 py-3 text-[13px] text-ink-muted">
          El puntaje sale del historial de pagos. El GPS no lo cambia: entra solo en las reglas de caída de actividad y
          de falta de señal, y como evidencia en la ficha.
        </p>
      )}
    </section>
  );
}

function Control({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-medium text-ink">{label}</span>
        <span className="tabular text-[14px] font-semibold text-ink">{value}</span>
      </div>
      {children}
    </div>
  );
}

function Scale({ left, right }: { left: string; right: string }) {
  return (
    <div className="tabular mt-2 flex justify-between text-[12px] text-ink-muted" aria-hidden="true">
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
  disabled = false,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3", disabled && "opacity-60")}>
      <label htmlFor={id} className={disabled ? "cursor-default" : "cursor-pointer"}>
        <span className="block text-[14px] font-medium text-ink">{label}</span>
        <span className="block text-[12px] text-ink-muted">{hint}</span>
      </label>
      <Switch id={id} checked={checked && !disabled} disabled={disabled} onCheckedChange={onChange} className="mt-0.5" />
    </div>
  );
}
