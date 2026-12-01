import type { GpsQualityStatus, WorkflowStatus } from "@/data/mockContracts";
import { cn } from "@/lib/utils";
import { RISK_META, type RiskLevel } from "./presenters";

export const GPS_LABEL: Record<GpsQualityStatus, string> = {
  CONFIABLE: "GPS confiable",
  SIN_SENAL: "Sin señal ≠ inactividad",
  FALLA_BATERIA: "Falla batería",
};

export const STATUS_LABEL: Record<WorkflowStatus, string> = {
  PENDIENTE: "Pendiente",
  MENSAJE_APROBADO: "Mensaje aprobado",
  ACUERDO: "Acuerdo",
  SOPORTE_TECNICO: "Soporte técnico",
};

/** Estado semántico de riesgo: punto + etiqueta, nunca solo color. */
export function RiskPill({ level, className }: { level: RiskLevel; className?: string }) {
  const m = RISK_META[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap",
        m.bg,
        m.text,
        className,
      )}
      title={m.hint}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", m.dot)} aria-hidden="true" />
      {m.label}
    </span>
  );
}

export function GpsBadge({ status, className }: { status: GpsQualityStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap",
        status === "CONFIABLE" && "bg-risk-low-bg text-ink",
        status === "SIN_SENAL" && "bg-risk-none-bg text-ink-muted",
        status === "FALLA_BATERIA" && "bg-risk-high-bg text-ink",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          status === "CONFIABLE" && "bg-risk-low-dot",
          status === "SIN_SENAL" && "bg-risk-none-dot",
          status === "FALLA_BATERIA" && "bg-risk-high-dot",
        )}
      />
      {GPS_LABEL[status]}
    </span>
  );
}

export function StatusText({ status }: { status: WorkflowStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap text-ink-muted">
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          status === "PENDIENTE" && "bg-risk-none-dot/50",
          status === "MENSAJE_APROBADO" && "bg-brand-blue",
          status === "ACUERDO" && "bg-ok",
          status === "SOPORTE_TECNICO" && "bg-brand-yellow",
        )}
      />
      <span className={status === "PENDIENTE" ? undefined : "text-ink"}>{STATUS_LABEL[status]}</span>
    </span>
  );
}

export const soles = (n: number) =>
  `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export { signedPct } from "./presenters";
