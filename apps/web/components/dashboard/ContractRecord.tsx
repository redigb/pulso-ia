"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  History,
  Loader2,
  MapPinned,
  MessagesSquare,
  ReceiptText,
  RefreshCw,
  Wrench,
} from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import type { ContractAlert } from "@/data/mockContracts";
import {
  ApiError,
  CANAL_LABEL,
  ESTADO_ACUERDO_LABEL,
  ESTADO_SOPORTE_LABEL,
  RESULTADO_LABEL,
  TIPO_ACUERDO_LABEL,
  getFicha,
  updateAcuerdo,
  updateSoporte,
  type AcuerdoServidor,
  type EstadoAcuerdo,
  type EstadoSoporte,
  type Ficha,
  type GestionFicha,
  type SoporteServidor,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Props = {
  contract: ContractAlert;
  runId?: number;
  /** Se cerró un soporte o un acuerdo: el panel actualiza el estado del contrato. */
  onClosed: () => Promise<void> | void;
};

type Load = { key: string; ficha: Ficha | null; error: string | null };

const card = "rounded-[12px] border border-line bg-white";
const btnCls =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-line bg-white px-3 text-[13px] font-semibold text-ink transition-colors hover:border-line-strong hover:bg-surface disabled:opacity-50";

const dateFmt = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const fecha = (d: string | null) => (d ? dateFmt.format(new Date(d.length === 10 ? `${d}T00:00:00Z` : d)) : "—");
const fechaHora = (d: string) =>
  new Date(d).toLocaleString("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  });
const num = (v: number | null, digits = 0) =>
  v === null ? "—" : v.toLocaleString("es-PE", { maximumFractionDigits: digits });
const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const soles = (v: string | number | null) =>
  v === null ? "—" : `S/ ${Number(v).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const errorText = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : "No se pudo guardar.");

const signature = (c: ContractAlert) => JSON.stringify([c.agreement ?? null, c.techSupport ?? null]);

/** Expediente del contrato: gestiones (con soportes y acuerdos que se pueden cerrar), cuotas, GPS e historial. */
export function ContractRecord({ contract, runId, onClosed }: Props) {
  const key = `${contract.contractId}:${runId ?? "-"}:${signature(contract)}`;

  // GET /contratos/{code}. Se vuelve a pedir si cambian el acuerdo o el soporte del contrato.
  const [load, setLoad] = useState<Load | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    getFicha(contract.contractId, runId)
      .then((ficha) => !cancelled && setLoad({ key, ficha, error: null }))
      .catch((e) => !cancelled && setLoad({ key, ficha: null, error: errorText(e) }));
    return () => {
      cancelled = true;
    };
    // key ya incluye contrato, corrida y firma del acuerdo/soporte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reloadTick]);

  const current = load?.key === key ? load : null;
  const ficha = current?.ficha ?? null;

  const [tab, setTab] = useState("gestiones");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function act(id: string, fn: () => Promise<void>) {
    setBusy(id);
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const changeSoporte = (s: SoporteServidor, estado: EstadoSoporte) =>
    act(`soporte-${s.id}`, async () => {
      await updateSoporte(s.id, estado);
      setReloadTick((t) => t + 1);
      if (estado === "resuelto" || estado === "descartado") await onClosed();
    });

  const changeAcuerdo = (a: AcuerdoServidor, estado: EstadoAcuerdo) =>
    act(`acuerdo-${a.id}`, async () => {
      await updateAcuerdo(a.id, { estado });
      setReloadTick((t) => t + 1);
      if (estado !== "pendiente") await onClosed();
    });

  const openItems = ficha
    ? ficha.gestiones.filter(
        (g) =>
          g.soporte?.estado === "solicitado" ||
          g.soporte?.estado === "en_atencion" ||
          g.acuerdo?.estado === "pendiente",
      ).length
    : 0;
  const overdue = ficha ? ficha.cuotas.filter((q) => !q.completed_date).length : 0;

  return (
    <section aria-labelledby="expediente-title" className={cn(card, "p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="expediente-title" className="text-[17px] font-semibold text-ink">
            Expediente del contrato
          </h3>
          <p className="text-[13px] text-ink-muted">Gestiones, cuotas y GPS del servidor para el corte cargado.</p>
        </div>
        <button
          type="button"
          className={btnCls}
          onClick={() => setReloadTick((t) => t + 1)}
          disabled={!current}
          aria-label="Actualizar expediente"
        >
          <RefreshCw className={cn("size-3.5", !current && "animate-spin")} aria-hidden="true" />
          Actualizar
        </button>
      </div>

      {!current && (
        <p className="mt-4 flex items-center gap-2 text-[14px] text-ink-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Cargando expediente…
        </p>
      )}
      {current?.error && (
        <p role="alert" className="mt-4 flex items-start gap-2 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {current.error}
        </p>
      )}

      {ficha && (
        <TabsPrimitive.Root value={tab} onValueChange={setTab} className="mt-4">
          <TabsPrimitive.List
            aria-label="Secciones del expediente"
            className="flex flex-wrap gap-1 rounded-[8px] border border-line bg-surface p-1"
          >
            <Trigger
              value="gestiones"
              icon={<MessagesSquare className="size-4" aria-hidden="true" />}
              badge={openItems}
            >
              Gestiones
            </Trigger>
            <Trigger value="cuotas" icon={<ReceiptText className="size-4" aria-hidden="true" />} badge={overdue}>
              Cuotas
            </Trigger>
            <Trigger value="gps" icon={<MapPinned className="size-4" aria-hidden="true" />}>
              GPS 28 días
            </Trigger>
            {ficha.historial.length > 0 && (
              <Trigger value="historial" icon={<History className="size-4" aria-hidden="true" />}>
                Cortes anteriores
              </Trigger>
            )}
          </TabsPrimitive.List>

          {actionError && (
            <p role="alert" className="mt-3 flex items-start gap-2 text-[13px] text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {actionError}
            </p>
          )}

          <TabsPrimitive.Content value="gestiones" className="mt-4 outline-none">
            <Gestiones gestiones={ficha.gestiones} busy={busy} onSoporte={changeSoporte} onAcuerdo={changeAcuerdo} />
          </TabsPrimitive.Content>
          <TabsPrimitive.Content value="cuotas" className="mt-4 outline-none">
            <Cuotas ficha={ficha} />
          </TabsPrimitive.Content>
          <TabsPrimitive.Content value="gps" className="mt-4 outline-none">
            <Gps ficha={ficha} />
          </TabsPrimitive.Content>
          <TabsPrimitive.Content value="historial" className="mt-4 outline-none">
            <Historial ficha={ficha} />
          </TabsPrimitive.Content>
        </TabsPrimitive.Root>
      )}
    </section>
  );
}

function Trigger({
  value,
  icon,
  badge,
  children,
}: {
  value: string;
  icon: ReactNode;
  badge?: number;
  children: ReactNode;
}) {
  return (
    <TabsPrimitive.Trigger
      value={value}
      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[6px] px-3 text-[14px] font-medium whitespace-nowrap text-ink-muted transition-colors duration-150 hover:text-ink data-[state=active]:bg-brand-navy data-[state=active]:text-white"
    >
      {icon}
      {children}
      {badge ? (
        <span className="tabular rounded-full bg-brand-yellow px-1.5 text-[11px] font-bold text-brand-navy">
          {badge}
        </span>
      ) : null}
    </TabsPrimitive.Trigger>
  );
}

const SOPORTE_CLS: Record<EstadoSoporte, string> = {
  solicitado: "bg-risk-high-bg text-ink",
  en_atencion: "bg-brand-yellow/30 text-ink",
  resuelto: "bg-risk-low-bg text-ok",
  descartado: "bg-surface text-ink-muted",
};
const ACUERDO_CLS: Record<EstadoAcuerdo, string> = {
  pendiente: "bg-brand-yellow/30 text-ink",
  cumplido: "bg-risk-low-bg text-ok",
  incumplido: "bg-risk-high-bg text-danger",
  cancelado: "bg-surface text-ink-muted",
};

function Pill({ cls, children }: { cls: string; children: ReactNode }) {
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[12px] font-semibold", cls)}>{children}</span>;
}

function Gestiones({
  gestiones,
  busy,
  onSoporte,
  onAcuerdo,
}: {
  gestiones: GestionFicha[];
  busy: string | null;
  onSoporte: (s: SoporteServidor, estado: EstadoSoporte) => void;
  onAcuerdo: (a: AcuerdoServidor, estado: EstadoAcuerdo) => void;
}) {
  if (gestiones.length === 0) {
    return (
      <p className="rounded-[8px] bg-surface px-4 py-6 text-center text-[14px] text-ink-muted">
        Aún no hay gestiones. Registra un acuerdo o un apoyo técnico en “Acciones del gestor”.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-3">
      {gestiones.map((g) => (
        <li key={g.id} className="rounded-[8px] border border-line p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[14px] font-semibold text-ink">
              {RESULTADO_LABEL[g.resultado]}{" "}
              <span className="font-normal text-ink-muted">· {CANAL_LABEL[g.canal]}</span>
            </span>
            <span className="text-[12px] text-ink-muted">
              {fechaHora(g.creado_en)} · {g.gestor}
            </span>
          </div>
          {g.comentario && <p className="mt-1 text-[13px] text-ink">{g.comentario}</p>}

          {g.acuerdo && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-surface px-3 py-2">
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-ink">
                <CalendarClock className="size-4 text-ink-muted" aria-hidden="true" />
                {TIPO_ACUERDO_LABEL[g.acuerdo.tipo]} · {soles(g.acuerdo.monto)} · seguimiento{" "}
                {fecha(g.acuerdo.fecha_seguimiento)}
                <Pill cls={ACUERDO_CLS[g.acuerdo.estado]}>{ESTADO_ACUERDO_LABEL[g.acuerdo.estado]}</Pill>
              </span>
              {g.acuerdo.estado === "pendiente" && (
                <span className="flex flex-wrap gap-1.5">
                  {(["cumplido", "incumplido", "cancelado"] as const).map((estado) => (
                    <button
                      key={estado}
                      type="button"
                      className={cn(btnCls, estado === "incumplido" && "text-danger")}
                      disabled={busy === `acuerdo-${g.acuerdo!.id}`}
                      onClick={() => onAcuerdo(g.acuerdo!, estado)}
                    >
                      {estado === "cumplido" && <CheckCircle2 className="size-3.5" aria-hidden="true" />}
                      {estado === "cumplido" ? "Cumplió" : estado === "incumplido" ? "No cumplió" : "Cancelar"}
                    </button>
                  ))}
                </span>
              )}
            </div>
          )}

          {g.soporte && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-surface px-3 py-2">
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-ink">
                <Wrench className="size-4 text-ink-muted" aria-hidden="true" />
                {g.soporte.descripcion}
                <Pill cls={SOPORTE_CLS[g.soporte.estado]}>{ESTADO_SOPORTE_LABEL[g.soporte.estado]}</Pill>
                {g.soporte.resuelto_en && (
                  <span className="text-ink-muted">cerrado {fechaHora(g.soporte.resuelto_en)}</span>
                )}
              </span>
              <SoporteActions soporte={g.soporte} busy={busy === `soporte-${g.soporte.id}`} onChange={onSoporte} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Flujo del taller: solicitado → en atención → resuelto (o descartado en cualquier punto abierto). */
function SoporteActions({
  soporte,
  busy,
  onChange,
}: {
  soporte: SoporteServidor;
  busy: boolean;
  onChange: (s: SoporteServidor, estado: EstadoSoporte) => void;
}) {
  if (soporte.estado === "resuelto" || soporte.estado === "descartado") return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {soporte.estado === "solicitado" && (
        <button type="button" className={btnCls} disabled={busy} onClick={() => onChange(soporte, "en_atencion")}>
          {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          Pasar a atención
        </button>
      )}
      <button type="button" className={btnCls} disabled={busy} onClick={() => onChange(soporte, "resuelto")}>
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        Resuelto
      </button>
      <button
        type="button"
        className={cn(btnCls, "text-ink-muted")}
        disabled={busy}
        onClick={() => onChange(soporte, "descartado")}
      >
        Descartar
      </button>
    </span>
  );
}

function Cuotas({ ficha }: { ficha: Ficha }) {
  if (ficha.cuotas.length === 0) return <p className="text-[14px] text-ink-muted">Sin cuotas registradas al corte.</p>;
  const cuotas = [...ficha.cuotas].sort((a, b) => b.due_date.localeCompare(a.due_date));
  const pending = cuotas.filter((q) => !q.completed_date).length;
  const paid = cuotas.filter((q) => q.completed_date);
  const late = paid.filter((q) => (q.delay_days ?? 0) > 0).length;
  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="Pendientes" value={String(pending)} tone={pending ? "danger" : undefined} />
        <Stat label="Pagadas con atraso" value={`${late} de ${paid.length}`} />
        <Stat
          label="Atraso promedio"
          value={paid.length ? `${num(paid.reduce((s, q) => s + (q.delay_days ?? 0), 0) / paid.length, 1)} d` : "—"}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line text-[12px] font-semibold tracking-wide text-ink-muted uppercase">
              <th className="py-2 pr-3">Cuota</th>
              <th className="py-2 pr-3">Vence</th>
              <th className="py-2 pr-3">Pagada</th>
              <th className="py-2 text-right">Atraso</th>
            </tr>
          </thead>
          <tbody>
            {cuotas.map((q) => (
              <tr key={q.installment_number} className="border-b border-line last:border-0">
                <td className="tabular py-2 pr-3 font-medium text-ink">#{q.installment_number}</td>
                <td className="tabular py-2 pr-3 text-ink">{fecha(q.due_date)}</td>
                <td className="tabular py-2 pr-3">
                  {q.completed_date ? (
                    fecha(q.completed_date)
                  ) : (
                    <span className="font-semibold text-danger">Pendiente</span>
                  )}
                </td>
                <td
                  className={cn("tabular py-2 text-right", (q.delay_days ?? 0) > 0 ? "text-danger" : "text-ink-muted")}
                >
                  {q.delay_days ? `${q.delay_days} d` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "danger" }) {
  return (
    <div className="rounded-[8px] bg-surface px-2 py-2">
      <div className={cn("tabular text-[17px] font-semibold", tone === "danger" ? "text-danger" : "text-ink")}>
        {value}
      </div>
      <div className="text-[12px] text-ink-muted">{label}</div>
    </div>
  );
}

function Gps({ ficha }: { ficha: Ficha }) {
  const g = ficha.gps;
  const change =
    g.km_por_dia_ultimos_7 !== null && g.km_por_dia_previos_21
      ? Math.round(((g.km_por_dia_ultimos_7 - g.km_por_dia_previos_21) / g.km_por_dia_previos_21) * 100)
      : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="km/día (28 d)" value={num(g.km_por_dia, 1)} />
        <Stat
          label="Últimos 7 vs. 21 previos"
          value={change === null ? "—" : `${change > 0 ? "+" : ""}${change}%`.replace("-", "−")}
          tone={change !== null && change <= -30 ? "danger" : undefined}
        />
        <Stat label="Cobertura GPS" value={pct(g.cobertura_promedio)} />
        <Stat label="Días con datos" value={`${g.dias_con_datos} de 28`} />
      </div>
      <ul className="grid gap-1.5 text-[13px] sm:grid-cols-2">
        <Indicator
          label="Días casi sin señal (< 25 %)"
          value={g.dias_casi_sin_senal}
          warn={g.dias_casi_sin_senal >= 5}
        />
        <Indicator
          label="Posible manipulación o energía cortada"
          value={g.eventos_manipulacion}
          warn={g.eventos_manipulacion > 0}
        />
        <Indicator label="Eventos fuera de línea" value={g.eventos_fuera_de_linea} />
        <Indicator label="Excesos de velocidad" value={g.eventos_exceso_velocidad} />
      </ul>
      {g.minutos_manejo_por_dia !== null && (
        <p className="text-[13px] text-ink-muted">Manejo promedio: {num(g.minutos_manejo_por_dia)} min/día.</p>
      )}
    </div>
  );
}

function Indicator({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-[6px] border border-line px-3 py-2">
      <span className="text-ink">{label}</span>
      <span className={cn("tabular font-semibold", warn ? "text-danger" : "text-ink")}>{value}</span>
    </li>
  );
}

function Historial({ ficha }: { ficha: Ficha }) {
  return (
    <table className="w-full text-left text-[13px]">
      <thead>
        <tr className="border-b border-line text-[12px] font-semibold tracking-wide text-ink-muted uppercase">
          <th className="py-2 pr-3">Corte</th>
          <th className="py-2 pr-3">Prob. modelo</th>
          <th className="py-2 pr-3">Puesto</th>
          <th className="py-2">Señal</th>
        </tr>
      </thead>
      <tbody>
        {ficha.historial.map((h) => (
          <tr key={h.prediction_id} className="border-b border-line last:border-0">
            <td className="tabular py-2 pr-3 text-ink">{fecha(h.fecha_corte)}</td>
            <td className="tabular py-2 pr-3 font-semibold text-ink">{pct(h.final_probability)}</td>
            <td className="tabular py-2 pr-3 text-ink">{h.risk_rank ?? "—"}</td>
            <td className="py-2 text-ink-muted">{h.estado_senal.replace("_", " ")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
