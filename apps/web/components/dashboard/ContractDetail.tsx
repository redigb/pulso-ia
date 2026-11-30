"use client";

import { forwardRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, Handshake, MessageSquareText, Wrench } from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import type { Agreement, FaultType, TechSupport } from "@/data/mockContracts";
import type { RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { GpsBadge, RiskPill, StatusText, soles } from "./labels";
import { asProbability, riskLevel } from "./presenters";
import { GpsCoverageBar, WeeklyKmChart } from "./WeeklyKmChart";

const card = "rounded-[12px] border border-line bg-white";

/** Cabecera del contrato: identidad, puntaje y composición del riesgo. */
export const ContractProfile = forwardRef<HTMLHeadingElement, { item: RankedContract; topPct: number }>(
  function ContractProfile({ item, topPct }, headingRef) {
    const { contract: c, snapshot: s } = item;
    return (
      <section aria-labelledby="ficha-title" className={cn(card, "p-5")}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2
              id="ficha-title"
              ref={headingRef}
              tabIndex={-1}
              className="tabular text-[22px] font-bold tracking-[-0.01em] text-ink outline-none"
            >
              {c.contractId}
              <span className="font-medium text-ink-muted"> · {c.unitId}</span>
            </h2>
            <p className="mt-1 text-[14px] text-ink-muted">
              {c.vehicleType} · {c.shifts} {c.shifts === 1 ? "turno" : "turnos"} ({c.shiftLabel.toLowerCase()}) ·{" "}
              {c.driverAlias}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RiskPill level={riskLevel(item)} />
              {item.inTop && (
                <span className="tabular rounded-full bg-brand-navy px-2.5 py-0.5 text-[12px] font-semibold text-white">
                  Top {topPct}% · puesto {item.rank}
                </span>
              )}
              <GpsBadge status={s.gpsQualityStatus} />
              <StatusText status={c.workflowStatus} />
            </div>
          </div>
          <div className="text-right">
            <p className="type-caption tracking-wide text-ink-muted uppercase">Riesgo estimado</p>
            <p className="tabular mt-1 text-[34px] leading-none font-bold text-ink">
              {asProbability(item.finalRiskScore)}
            </p>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
          <Fact label="Cuota semanal" value={soles(c.weeklyInstallment)} />
          <Fact label="Atraso actual" value={`${s.daysPastDue} ${s.daysPastDue === 1 ? "día" : "días"}`} />
          <Fact label="Riesgo pagos" value={`${Math.round(s.paymentScore * 100)}/100`} />
        </dl>

        <p className="mt-4 text-[13px] leading-[1.5] text-ink-muted">
          Composición: pagos <span className="tabular font-semibold text-ink">{item.paymentPts}</span>
          {item.mobilityCounted ? (
            <>
              {" "}+ movilidad <span className="tabular font-semibold text-ink">{item.mobilityPts}</span>
            </>
          ) : (
            <> · movilidad excluida por falta de señal GPS</>
          )}
          {item.bonusPts > 0 && (
            <>
              {" "}+ ajustes <span className="tabular font-semibold text-ink">{item.bonusPts}</span>
            </>
          )}
          {" "}= <span className="tabular font-semibold text-ink">{item.finalRiskScore}</span> pts
        </p>
      </section>
    );
  },
);

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-muted">{label}</dt>
      <dd className="tabular mt-0.5 text-[15px] font-semibold text-ink">{value}</dd>
    </div>
  );
}

/** Mobility DNA: huella semanal, cobertura y tabla de lecturas. */
export function MobilityFootprint({ item }: { item: RankedContract }) {
  const s = item.snapshot;
  const unreliable = s.gpsQualityStatus !== "CONFIABLE";
  return (
    <section aria-label="Huella del vehículo" className={cn(card, "space-y-6 p-5")}>
      <WeeklyKmChart weeks={s.window} unreliable={unreliable} height={180} />
      <GpsCoverageBar pct={s.gpsCoveragePct} />
      <div className="overflow-x-auto">
        <table className="tabular w-full min-w-[360px] border-collapse text-[14px]">
          <caption className="sr-only">Lecturas semanales del vehículo hasta el corte</caption>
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
  onApprove,
}: {
  item: RankedContract;
  approved: boolean;
  isCurrentCut: boolean;
  onApprove: (draft: string) => void;
}) {
  const c = item.contract;
  const [draft, setDraft] = useState(c.whatsappDraft);
  const empty = draft.trim().length === 0;

  return (
    <section aria-labelledby="agente-title" className={cn(card, "p-5")}>
      <h3 id="agente-title" className="flex items-center gap-2 text-[17px] font-semibold text-ink">
        <MessageSquareText className="size-[18px] text-brand-blue" aria-hidden="true" />
        Explicación y mensaje
      </h3>
      {!isCurrentCut && (
        <p className="mt-2 text-[13px] text-ink-muted">
          Diagnóstico generado al corte S48. Los puntajes usan solo datos hasta el corte elegido.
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
        <p className="text-[12px] font-medium text-ink-muted">Acción sugerida</p>
        <p className="mt-0.5 text-[14px] font-medium text-ink">{c.agentSuggestedAction}</p>
      </div>

      <label htmlFor="whatsapp-draft" className="mt-5 block text-[14px] font-medium text-ink">
        Borrador de WhatsApp
      </label>
      <textarea
        id="whatsapp-draft"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={5}
        disabled={approved}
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
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-ink-muted">Nada se envía sin tu aprobación.</p>
          <button
            type="button"
            disabled={empty}
            onClick={() => onApprove(draft.trim())}
            className="inline-flex min-h-[44px] items-center rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            Aprobar y registrar
          </button>
        </div>
      )}
    </section>
  );
}

const FAULTS: FaultType[] = ["Batería", "GPS desconectado", "Motor o mecánica", "Llantas o frenos", "Otro"];
const TODAY = "2026-11-29";

export function ManagerActions({
  item,
  onAgreement,
  onTechSupport,
}: {
  item: RankedContract;
  onAgreement: (a: Agreement) => void;
  onTechSupport: (t: TechSupport) => void;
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

function SubmitRow({ saved, savedText, tone, label }: { saved: boolean; savedText: string; tone: string; label: string }) {
  return (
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
        className="inline-flex min-h-[44px] items-center rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-blue-hover"
      >
        {label}
      </button>
    </div>
  );
}

function AgreementForm({ initial, onSave }: { initial?: Agreement; onSave: (a: Agreement) => void }) {
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [promiseDate, setPromiseDate] = useState(initial?.promiseDate ?? "");
  const [followUpDate, setFollowUpDate] = useState(initial?.followUpDate ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(Boolean(initial));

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
    onSave({ amount: value, promiseDate, followUpDate, note: note.trim() });
    setSaved(true);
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
            min={TODAY}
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
            min={promiseDate || TODAY}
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
  onSave: (t: TechSupport) => void;
}) {
  const [faultType, setFaultType] = useState<FaultType | "">(initial?.faultType ?? (suggested ? "Batería" : ""));
  const [confirmed, setConfirmed] = useState(initial?.driverConfirmed ?? false);
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(Boolean(initial));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!faultType) {
      setError("Elige el tipo de avería para derivar al taller correcto.");
      setSaved(false);
      return;
    }
    setError("");
    onSave({ faultType, driverConfirmed: confirmed, note: note.trim() });
    setSaved(true);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {suggested && !saved && (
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
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[14px] text-ink">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="size-4 accent-[var(--brand-blue)]"
        />
        El conductor confirmó la avería por teléfono o WhatsApp
      </label>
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
        saved={saved}
        savedText="Derivado a taller. Estado: Soporte técnico."
        tone="text-ink"
        label={saved ? "Actualizar derivación" : "Derivar a soporte técnico"}
      />
    </form>
  );
}
