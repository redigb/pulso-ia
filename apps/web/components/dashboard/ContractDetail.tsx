"use client";

import { forwardRef, useState, type FormEvent, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Handshake, Loader2, MessageSquareText, Wrench } from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import type { Agreement, FaultType, TechSupport } from "@/data/mockContracts";
import { todayLima } from "@/lib/api";
import type { RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { GpsBadge, RiskPill, StatusText } from "./labels";
import { defaultDraftOf, nextStepOf, riskLevel, signedPct } from "./presenters";
import { GpsCoverageBar, WeeklyKmChart } from "./WeeklyKmChart";

const card = "rounded-[12px] border border-line bg-white";

/** Las acciones pueden ser locales (demo) o ir a la API; en ese caso devuelven una promesa. */
type Action<T> = (value: T) => void | Promise<void>;

const messageOf = (e: unknown) =>
  e instanceof Error && e.message ? e.message : "No se pudo guardar. Inténtalo de nuevo.";

function ActionError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 text-[13px] text-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

/**
 * Cabecera del contrato: identidad, puntaje y composición del riesgo.
 * Una sola escala (puntos 0–100) para que coincida con el Resumen y el ranking.
 */
export const ContractProfile = forwardRef<HTMLHeadingElement, { item: RankedContract; topPct: number }>(
  function ContractProfile({ item, topPct }, headingRef) {
    const { contract: c, snapshot: s } = item;
    const parts = scoreParts(item);
    // Solo el alias del conductor: tipo de vehículo, turnos y cuota no se muestran (el dato de origen no es fiable).
    const identity = c.driverAlias.startsWith("Contrato ") ? null : c.driverAlias;
    const gpsOk = s.gpsQualityStatus === "CONFIABLE";

    return (
      <section aria-labelledby="ficha-title" className={cn(card, "p-5")}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h2
              id="ficha-title"
              ref={headingRef}
              tabIndex={-1}
              className="tabular text-[22px] font-bold tracking-[-0.01em] text-ink outline-none"
            >
              {c.contractId}
              <span className="font-medium text-ink-muted"> · {c.unitId}</span>
            </h2>
            {identity && <p className="mt-1 text-[14px] text-ink-muted">{identity}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RiskPill level={riskLevel(item)} />
              {item.inTop ? (
                <span className="tabular rounded-full bg-brand-navy px-2.5 py-0.5 text-[12px] font-semibold text-white">
                  Top {topPct}% · puesto {item.rank}
                </span>
              ) : (
                <span className="tabular rounded-full border border-line px-2.5 py-0.5 text-[12px] font-medium text-ink-muted">
                  Puesto {item.rank}
                </span>
              )}
              <GpsBadge status={s.gpsQualityStatus} />
              <StatusText status={c.workflowStatus} />
            </div>
          </div>

          <div className="w-full sm:w-[280px]">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] font-medium text-ink-muted">Puntaje de riesgo</p>
              <p className="tabular leading-none text-ink">
                <span className="text-[34px] font-bold">{item.finalRiskScore}</span>
                <span className="text-[15px] font-medium text-ink-muted"> / 100</span>
              </p>
            </div>
            <ScoreBar parts={parts} total={item.finalRiskScore} />
            <ul className="mt-2 space-y-1 text-[13px]" aria-label="Composición del puntaje">
              {parts.map((p, i) => (
                <li key={p.label} className="tabular flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-ink-muted">
                    <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden="true" />
                    {p.label}
                  </span>
                  <span className="font-semibold text-ink">
                    {p.pts < 0 ? "−" : i > 0 ? "+" : ""}
                    {Math.abs(p.pts)} pts
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
          <Fact
            label="Atraso actual"
            value={s.daysPastDue > 0 ? `${s.daysPastDue} ${s.daysPastDue === 1 ? "día" : "días"}` : "Al día"}
            tone={s.daysPastDue > 0 ? "warn" : undefined}
          />
          <Fact label="Cobertura GPS 7 días" value={`${s.gpsCoveragePct}%`} tone={gpsOk ? undefined : "muted"} />
          <Fact
            label="Actividad vs. línea base"
            value={gpsOk ? signedPct(s.activityChangePct) : "Sin señal"}
            tone={gpsOk ? undefined : "muted"}
          />
        </dl>

        <p className="mt-4 max-w-[80ch] text-[13px] leading-[1.5] text-ink-muted">{scoreNote(item)}</p>
      </section>
    );
  },
);

type ScorePart = { label: string; pts: number; color: string };

/** Piezas del puntaje en la misma escala 0–100 que el resto del panel. */
function scoreParts(item: RankedContract): ScorePart[] {
  if (item.contract.model) {
    const parts: ScorePart[] = [{ label: "Modelo · historial de pagos", pts: item.paymentPts, color: "#0069D9" }];
    if (item.bonusPts !== 0) parts.push({ label: "Reglas Lego", pts: item.bonusPts, color: "#FFD000" });
    return parts;
  }
  const parts: ScorePart[] = [{ label: "Pagos", pts: item.paymentPts, color: "#0069D9" }];
  if (item.mobilityCounted) parts.push({ label: "Movilidad", pts: item.mobilityPts, color: "#00DCEB" });
  if (item.bonusPts > 0) parts.push({ label: "Ajustes de política", pts: item.bonusPts, color: "#FFD000" });
  return parts;
}

function ScoreBar({ parts, total }: { parts: ScorePart[]; total: number }) {
  const positive = parts.filter((p) => p.pts > 0);
  const sum = positive.reduce((a, p) => a + p.pts, 0) || 1;
  // Las piezas se escalan al total final (tope 99) para que la barra nunca pase de 100.
  const scale = Math.min(1, total / sum);
  return (
    <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-surface" role="img" aria-label={`Puntaje ${total} de 100`}>
      {positive.map((p) => (
        <span key={p.label} style={{ width: `${p.pts * scale}%`, background: p.color }} />
      ))}
    </div>
  );
}

/** Una frase que explica el puntaje con datos del contrato, sin nombres de variables del modelo. */
function scoreNote(item: RankedContract): string {
  const { contract: c, snapshot: s } = item;
  const atraso =
    s.daysPastDue > 0 ? `${s.daysPastDue} ${s.daysPastDue === 1 ? "día" : "días"} de atraso` : "pagos al día";
  if (c.model) {
    const fuera = c.model.excluded
      ? ` Queda fuera de la cola por ${c.model.rulesApplied.join(", ").toLowerCase() || "una regla activa"}.`
      : "";
    const gps =
      s.gpsQualityStatus === "CONFIABLE"
        ? "El GPS se muestra como evidencia y no suma al puntaje."
        : "Sin señal GPS fiable: no significa que el vehículo esté parado, y no cambia el puntaje.";
    return `El puntaje sale del historial de pagos (${atraso}).${fuera} ${gps}`;
  }
  return item.mobilityCounted
    ? `Suma pagos (${atraso}), kilómetros frente a su línea base y los ajustes de la política activa.`
    : `Solo cuenta pagos (${atraso}): la movilidad queda fuera por falta de señal GPS.`;
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: "warn" | "muted" }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-muted">{label}</dt>
      <dd
        className={cn(
          "tabular mt-0.5 text-[15px] font-semibold",
          tone === "warn" ? "text-warn" : tone === "muted" ? "text-ink-muted" : "text-ink",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Huella de movilidad: huella semanal, cobertura y tabla de lecturas. */
export function MobilityFootprint({ item }: { item: RankedContract }) {
  const s = item.snapshot;
  const unreliable = s.gpsQualityStatus !== "CONFIABLE";
  return (
    <section aria-label="Huella del vehículo" className={cn(card, "space-y-6 p-5")}>
      <WeeklyKmChart weeks={s.window} unreliable={unreliable} height={180} />
      <GpsCoverageBar pct={s.gpsCoveragePct} />
      <div className="overflow-x-auto">
        <table className="tabular w-full min-w-[360px] border-collapse text-[14px]">
          <caption className="sr-only">Lecturas semanales del vehículo hasta el último día con GPS (8 nov)</caption>
          <thead>
            <tr className="border-b border-line text-left">
              {["Semana", "Km", "Meta", "Cumplimiento", "GPS"].map((h) => (
                <th key={h} scope="col" className="type-caption py-2 pr-3 tracking-wide text-ink-muted uppercase">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.window.map((w) => (
              <tr key={w.week} className="border-b border-line last:border-b-0">
                <td className="py-2 pr-3 font-medium text-ink">{w.week}</td>
                <td className="py-2 pr-3 text-ink">{w.km.toLocaleString("es-PE")}</td>
                <td className="py-2 pr-3 text-ink-muted">{w.meta.toLocaleString("es-PE")}</td>
                <td className="py-2 pr-3 text-ink">{Math.round((w.km / w.meta) * 100)}%</td>
                <td className={cn("py-2 pr-3", w.gpsPct < 60 ? "text-ink-muted" : "text-ink")}>
                  {w.gpsPct}%{w.gpsPct < 60 && " · insuficiente"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function AgentExplainer({
  item,
  approved,
  isCurrentCut,
  diagnosisCut,
  onApprove,
}: {
  item: RankedContract;
  approved: boolean;
  isCurrentCut: boolean;
  /** Semana del diagnóstico del agente (el corte más reciente). */
  diagnosisCut: string;
  onApprove: Action<string>;
}) {
  const c = item.contract;
  // Sin borrador del agente se parte de una plantilla con los datos del contrato.
  const [draft, setDraft] = useState(() => c.whatsappDraft.trim() || defaultDraftOf(item));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const empty = draft.trim().length === 0;

  const approve = async () => {
    setBusy(true);
    setError("");
    try {
      await onApprove(draft.trim());
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="agente-title" className={cn(card, "p-5")}>
      <h3 id="agente-title" className="flex items-center gap-2 text-[17px] font-semibold text-ink">
        <MessageSquareText className="size-[18px] text-brand-blue" aria-hidden="true" />
        Explicación y mensaje
      </h3>
      {!isCurrentCut && (
        <p className="mt-2 text-[13px] text-ink-muted">
          Diagnóstico generado al corte {diagnosisCut}. Los puntajes usan solo datos hasta el corte elegido.
        </p>
      )}
      <p className="mt-3 max-w-[70ch] text-[15px] leading-[1.6] text-ink">{c.agentReason}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Etiquetas de evidencia">
        {c.agentEvidenceTags.map((t) => (
          <li key={t} className="tabular rounded-full border border-line bg-surface px-2.5 py-0.5 text-[12px] text-ink">
            {t}
          </li>
        ))}
      </ul>

      <div className="mt-4 rounded-[8px] border border-line bg-surface p-3">
        <p className="text-[12px] font-medium text-ink-muted">Siguiente paso</p>
        <p className="mt-0.5 text-[14px] font-medium text-ink">{nextStepOf(item)}</p>
      </div>

      <label htmlFor="whatsapp-draft" className="mt-5 block text-[14px] font-medium text-ink">
        Borrador de WhatsApp
      </label>
      <textarea
        id="whatsapp-draft"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={5}
        disabled={approved || busy}
        aria-invalid={empty || undefined}
        aria-describedby={empty && !approved ? "whatsapp-draft-error" : undefined}
        className="mt-1.5 w-full resize-y rounded-[8px] border border-line bg-white px-3 py-2.5 text-[14px] leading-[1.55] text-ink focus-visible:border-brand-blue disabled:bg-surface disabled:text-ink-muted aria-[invalid=true]:border-danger"
      />
      {empty && !approved && (
        <p id="whatsapp-draft-error" className="mt-1 text-[13px] text-danger">
          Escribe el mensaje antes de aprobarlo.
        </p>
      )}

      {approved ? (
        <p role="status" className="mt-3 flex items-start gap-2 text-[14px] text-ok">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Mensaje aprobado y registrado. El envío queda a cargo del analista; nada sale automáticamente.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {error && <ActionError id="whatsapp-approve-error" message={error} />}
          <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-muted">Nada se envía sin tu aprobación.</p>
          <button
            type="button"
            disabled={empty || busy}
            aria-busy={busy || undefined}
            onClick={approve}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Aprobar y registrar
          </button>
          </div>
        </div>
      )}
    </section>
  );
}

const FAULTS: FaultType[] = ["Batería", "GPS desconectado", "Motor o mecánica", "Llantas o frenos", "Otro"];

export function ManagerActions({
  item,
  onAgreement,
  onTechSupport,
}: {
  item: RankedContract;
  onAgreement: Action<Agreement>;
  onTechSupport: Action<TechSupport>;
}) {
  const { agreement, techSupport } = item.contract;
  const suggestSupport = item.snapshot.gpsQualityStatus === "FALLA_BATERIA";
  const [tab, setTab] = useState(suggestSupport || techSupport ? "soporte" : "acuerdo");

  return (
    <section aria-labelledby="gestion-title" className={cn(card, "p-5")}>
      <h3 id="gestion-title" className="text-[17px] font-semibold text-ink">
        Acciones del gestor
      </h3>
      <TabsPrimitive.Root value={tab} onValueChange={setTab} className="mt-3">
        <TabsPrimitive.List
          aria-label="Tipo de gestión"
          className="grid grid-cols-2 gap-1 rounded-[8px] border border-line bg-surface p-1"
        >
          <TabTrigger value="acuerdo" icon={<Handshake className="size-4" aria-hidden="true" />}>
            Acuerdo y seguimiento
          </TabTrigger>
          <TabTrigger value="soporte" icon={<Wrench className="size-4" aria-hidden="true" />}>
            Apoyo técnico
          </TabTrigger>
        </TabsPrimitive.List>

        <TabsPrimitive.Content value="acuerdo" className="mt-4 outline-none">
          <AgreementForm initial={agreement} onSave={onAgreement} />
        </TabsPrimitive.Content>
        <TabsPrimitive.Content value="soporte" className="mt-4 outline-none">
          <SupportForm initial={techSupport} suggested={suggestSupport} onSave={onTechSupport} />
        </TabsPrimitive.Content>
      </TabsPrimitive.Root>
    </section>
  );
}

function TabTrigger({ value, icon, children }: { value: string; icon: ReactNode; children: ReactNode }) {
  return (
    <TabsPrimitive.Trigger
      value={value}
      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[6px] px-2 py-1.5 text-center text-[14px] leading-tight font-medium text-ink-muted transition-colors duration-150 hover:text-ink data-[state=active]:bg-brand-navy data-[state=active]:text-white"
    >
      {icon}
      {children}
    </TabsPrimitive.Trigger>
  );
}

const inputCls =
  "mt-1.5 min-h-[44px] w-full rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink placeholder:text-ink-muted focus-visible:border-brand-blue aria-[invalid=true]:border-danger";

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-[14px] font-medium text-ink">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function SubmitRow({
  saved,
  savedText,
  tone,
  label,
  busy,
  error,
  errorId,
}: {
  saved: boolean;
  savedText: string;
  tone: string;
  label: string;
  busy: boolean;
  error: string;
  errorId: string;
}) {
  return (
    <div className="space-y-2">
    {error && <ActionError id={errorId} message={error} />}
    <div className="flex flex-wrap items-center justify-between gap-3">
      {saved ? (
        <p role="status" className={cn("flex items-center gap-2 text-[14px]", tone)}>
          <CheckCircle2 className="size-4" aria-hidden="true" /> {savedText}
        </p>
      ) : (
        <span />
      )}
      <button
        type="submit"
        disabled={busy}
        aria-busy={busy || undefined}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        {label}
      </button>
    </div>
    </div>
  );
}

/** Ejecuta la acción (local o en la API) y expone ocupado / error / guardado. */
function useSave<T>(onSave: Action<T>, initiallySaved: boolean) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(initiallySaved);
  const run = async (value: T) => {
    setBusy(true);
    setError("");
    try {
      await onSave(value);
      setSaved(true);
    } catch (e) {
      setSaved(false);
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, saved, setSaved, run };
}

function AgreementForm({ initial, onSave }: { initial?: Agreement; onSave: Action<Agreement> }) {
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [promiseDate, setPromiseDate] = useState(initial?.promiseDate ?? "");
  const [followUpDate, setFollowUpDate] = useState(initial?.followUpDate ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { busy, error, saved, setSaved, run } = useSave(onSave, Boolean(initial));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const value = Number(amount.replace(",", "."));
    if (!amount || !Number.isFinite(value) || value <= 0) next.amount = "Ingresa un monto mayor a 0.";
    if (!promiseDate) next.promiseDate = "Elige la fecha en que el conductor se compromete a pagar.";
    if (!followUpDate) next.followUpDate = "Elige cuándo harás el seguimiento.";
    else if (promiseDate && followUpDate < promiseDate)
      next.followUpDate = "El seguimiento debe ser el mismo día o después del compromiso.";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setSaved(false);
      return;
    }
    void run({ amount: value, promiseDate, followUpDate, note: note.trim() });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="acuerdo-monto" label="Monto (S/)" error={errors.amount}>
          <input
            id="acuerdo-monto"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="210"
            aria-invalid={Boolean(errors.amount)}
            aria-describedby={errors.amount ? "acuerdo-monto-error" : undefined}
            className={cn(inputCls, "tabular")}
          />
        </Field>
        <Field id="acuerdo-fecha" label="Compromiso" error={errors.promiseDate}>
          <input
            id="acuerdo-fecha"
            type="date"
            min={todayLima()}
            value={promiseDate}
            onChange={(e) => setPromiseDate(e.target.value)}
            aria-invalid={Boolean(errors.promiseDate)}
            aria-describedby={errors.promiseDate ? "acuerdo-fecha-error" : undefined}
            className={inputCls}
          />
        </Field>
        <Field id="acuerdo-seguimiento" label="Seguimiento" error={errors.followUpDate}>
          <input
            id="acuerdo-seguimiento"
            type="date"
            min={promiseDate || todayLima()}
            value={followUpDate}
            onChange={(e) => setFollowUpDate(e.target.value)}
            aria-invalid={Boolean(errors.followUpDate)}
            aria-describedby={errors.followUpDate ? "acuerdo-seguimiento-error" : undefined}
            className={inputCls}
          />
        </Field>
      </div>
      <Field id="acuerdo-nota" label="Nota del acuerdo">
        <textarea
          id="acuerdo-nota"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ej. paga la mitad el miércoles y el resto con la cuota del lunes."
          className={cn(inputCls, "py-2.5")}
        />
      </Field>
      <SubmitRow
        saved={saved}
        savedText="Acuerdo guardado. Estado: Acuerdo."
        tone="text-ok"
        label={saved ? "Actualizar acuerdo" : "Guardar acuerdo"}
        busy={busy}
        error={error}
        errorId="acuerdo-error"
      />
    </form>
  );
}

function SupportForm({
  initial,
  suggested,
  onSave,
}: {
  initial?: TechSupport;
  suggested: boolean;
  onSave: Action<TechSupport>;
}) {
  const [faultType, setFaultType] = useState<FaultType | "">(initial?.faultType ?? (suggested ? "Batería" : ""));
  const [confirmed, setConfirmed] = useState(initial?.driverConfirmed ?? false);
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const save = useSave(onSave, Boolean(initial));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const faultMsg = faultType ? "" : "Elige el tipo de avería para derivar al taller correcto.";
    // La API rechaza (422) una derivación sin confirmación del conductor: lo exigimos antes de enviar.
    const confirmMsg = confirmed ? "" : "Confirma la avería con el conductor antes de derivar al taller.";
    setError(faultMsg);
    setConfirmError(confirmMsg);
    if (!faultType || confirmMsg) {
      save.setSaved(false);
      return;
    }
    void save.run({ faultType, driverConfirmed: true, note: note.trim() });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {suggested && !save.saved && (
        <p className="flex items-start gap-2 rounded-[8px] bg-risk-high-bg px-3 py-2 text-[14px] text-ink">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-yellow" aria-hidden="true" />
          La telemetría reporta bajo voltaje. El agente sugiere revisar la batería.
        </p>
      )}
      <Field id="soporte-tipo" label="Tipo de avería" error={error}>
        <select
          id="soporte-tipo"
          value={faultType}
          onChange={(e) => setFaultType(e.target.value as FaultType)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "soporte-tipo-error" : undefined}
          className={inputCls}
        >
          <option value="">Selecciona una opción</option>
          {FAULTS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </Field>
      <div>
        <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-ink">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => {
              setConfirmed(e.target.checked);
              if (e.target.checked) setConfirmError("");
            }}
            aria-required="true"
            aria-invalid={Boolean(confirmError)}
            aria-describedby={confirmError ? "soporte-confirmado-error" : undefined}
            className="size-4 accent-[var(--brand-blue)]"
          />
          El conductor confirmó la avería por teléfono o WhatsApp
        </label>
        {confirmError && (
          <p id="soporte-confirmado-error" className="text-[13px] text-danger">
            {confirmError}
          </p>
        )}
      </div>
      <Field id="soporte-nota" label="Nota para el taller">
        <textarea
          id="soporte-nota"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ej. la moto no enciende desde el martes por la noche."
          className={cn(inputCls, "py-2.5")}
        />
      </Field>
      <SubmitRow
        saved={save.saved}
        savedText="Derivado a taller. Estado: Soporte técnico."
        tone="text-ink"
        label={save.saved ? "Actualizar derivación" : "Derivar a soporte técnico"}
        busy={save.busy}
        error={save.error}
        errorId="soporte-error"
      />
    </form>
  );
}
