"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, CalendarCheck, CalendarClock, Check, ChevronRight, Loader2, RefreshCw, X } from "lucide-react";
import {
  CANAL_LABEL,
  RESULTADO_LABEL,
  TIPO_ACUERDO_LABEL,
  getSeguimientos,
  registerGestion,
  todayLima,
  updateAcuerdo,
  type Canal,
  type EstadoAcuerdo,
  type GestionIn,
  type ResultadoGestion,
  type Seguimiento,
  type TipoAcuerdo,
  type Usuario,
} from "@/lib/api";
import { cn } from "@/lib/utils";

const inputCls =
  "mt-1.5 min-h-[44px] w-full rounded-[8px] border border-line bg-white px-3 text-[14px] text-ink focus-visible:border-brand-blue aria-[invalid=true]:border-danger";

const btnCls =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-line bg-white px-2.5 text-[13px] font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50";

const describe = (e: unknown) => (e instanceof Error && e.message ? e.message : "Error inesperado de la API.");

const RANGOS = [
  { dias: 7, label: "7 días" },
  { dias: 30, label: "30 días" },
] as const;

/** "2026-12-04" → "jue 4 dic" (sin desfase de zona: se arma en UTC). */
function dia(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-PE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function soles(monto: Seguimiento["monto"]): string | null {
  if (monto === null || monto === "") return null;
  const n = Number(monto);
  return Number.isFinite(n) ? n.toLocaleString("es-PE", { style: "currency", currency: "PEN" }) : null;
}

// --- Fila de la agenda -----------------------------------------------------------------------

function SeguimientoRow({
  item,
  showGestor,
  onDone,
  onOpen,
}: {
  item: Seguimiento;
  showGestor: boolean;
  onDone: (id: number, message: string) => void;
  /** Abre la ficha del contrato (solo si está en la corrida cargada). */
  onOpen?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reprogramando, setReprogramando] = useState(false);
  const [fecha, setFecha] = useState(todayLima(1));

  const act = async (body: { estado?: EstadoAcuerdo; fecha_seguimiento?: string }, message: string) => {
    setBusy(true);
    setError("");
    try {
      await updateAcuerdo(item.id, body);
      onDone(item.id, message);
    } catch (e) {
      setError(describe(e));
      setBusy(false);
    }
  };

  const cerrar = (estado: EstadoAcuerdo, verbo: string) => {
    if (estado === "cancelado" && !window.confirm(`¿Cancelar el acuerdo de ${item.client_code}? Sale de la agenda.`)) return;
    void act({ estado }, `${item.client_code}: acuerdo ${verbo}.`);
  };

  const reprogramar = (e: FormEvent) => {
    e.preventDefault();
    void act({ fecha_seguimiento: fecha }, `${item.client_code}: seguimiento movido al ${dia(fecha)}.`);
  };

  const monto = soles(item.monto);

  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className="tabular font-semibold text-ink">{item.client_code}</span>
          <span className="text-[13px] text-ink-muted">{item.vehicle_code}</span>
          {item.vencido && (
            <span className="rounded-full bg-risk-high-bg px-2 py-0.5 text-[12px] font-semibold text-warn">Vencido</span>
          )}
        </p>
        <p className="mt-1 text-[14px] text-ink">
          {TIPO_ACUERDO_LABEL[item.tipo]}
          {monto && <> · {monto}</>}
          {item.fecha_compromiso && <> · paga el {dia(item.fecha_compromiso)}</>}
        </p>
        <p className="tabular mt-0.5 text-[13px] text-ink-muted">
          Revisar el {dia(item.fecha_seguimiento)}
          {showGestor && <> · {item.gestor}</>}
        </p>
        {item.detalle && <p className="mt-1 max-w-[60ch] text-[13px] text-ink-muted">“{item.detalle}”</p>}
        {error && (
          <p role="alert" className="mt-2 flex items-start gap-2 text-[13px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
      </div>

      {reprogramando ? (
        <form onSubmit={reprogramar} className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`rep-${item.id}`}>
            Nueva fecha de seguimiento
          </label>
          <input
            id={`rep-${item.id}`}
            type="date"
            min={todayLima()}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="min-h-[36px] rounded-[6px] border border-line px-2 text-[13px]"
          />
          <button type="submit" disabled={busy || !fecha} className={cn(btnCls, "border-brand-blue text-brand-blue")}>
            {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            Guardar
          </button>
          <button type="button" disabled={busy} onClick={() => setReprogramando(false)} className={btnCls}>
            Volver
          </button>
        </form>
      ) : (
        <div className="flex shrink-0 flex-wrap gap-1.5">
          <button type="button" disabled={busy} onClick={() => cerrar("cumplido", "cumplido")} className={btnCls}>
            <Check className="size-3.5 text-ok" aria-hidden="true" />
            Cumplió
          </button>
          <button type="button" disabled={busy} onClick={() => cerrar("incumplido", "incumplido")} className={btnCls}>
            <X className="size-3.5 text-danger" aria-hidden="true" />
            No cumplió
          </button>
          <button type="button" disabled={busy} onClick={() => setReprogramando(true)} className={btnCls}>
            <CalendarClock className="size-3.5" aria-hidden="true" />
            Reprogramar
          </button>
          <button type="button" disabled={busy} onClick={() => cerrar("cancelado", "cancelado")} className={cn(btnCls, "text-ink-muted")}>
            Cancelar
          </button>
          {onOpen && (
            <button type="button" onClick={onOpen} className={cn(btnCls, "border-brand-blue text-brand-blue")}>
              Abrir ficha
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </li>
  );
}

// --- Registrar gestión -----------------------------------------------------------------------

const CANALES = Object.keys(CANAL_LABEL) as Canal[];
const RESULTADOS = Object.keys(RESULTADO_LABEL) as ResultadoGestion[];
const TIPOS = Object.keys(TIPO_ACUERDO_LABEL) as TipoAcuerdo[];

/**
 * Registro de un contacto con el cliente (POST /gestiones). Vive en la ficha del contrato:
 * `clientCode` fija el cliente y `resultados` limita las opciones (en la ficha, el acuerdo y la
 * avería tienen sus propias pestañas).
 */
export function GestionForm({
  clientCode: fixedCode,
  resultados = RESULTADOS,
  onSaved,
}: {
  clientCode?: string;
  resultados?: ResultadoGestion[];
  onSaved: (message: string, conAcuerdo: boolean) => void;
}) {
  const [clientCode, setClientCode] = useState(fixedCode ?? "");
  const [canal, setCanal] = useState<Canal>("llamada");
  const [resultado, setResultado] = useState<ResultadoGestion>(resultados[0] ?? "contactado");
  const [comentario, setComentario] = useState("");
  const [tipo, setTipo] = useState<TipoAcuerdo>("pago_parcial");
  const [monto, setMonto] = useState("");
  const [compromiso, setCompromiso] = useState("");
  const [seguimiento, setSeguimiento] = useState(todayLima(3));
  const [averia, setAveria] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const code = clientCode.trim().toUpperCase();
  const codeOk = /^CLI\d{5}$/.test(code);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!codeOk) return setError("El código de cliente tiene el formato CLI00000.");
    if (resultado === "acuerdo" && !seguimiento) return setError("El acuerdo necesita una fecha de seguimiento.");
    if (resultado === "acuerdo" && monto && !(Number(monto) > 0)) return setError("El monto debe ser mayor que cero.");

    const body: GestionIn = {
      client_code: code,
      canal,
      resultado,
      comentario: comentario.trim() || null,
      acuerdo:
        resultado === "acuerdo"
          ? {
              tipo,
              monto: monto ? Number(monto) : null,
              fecha_compromiso: compromiso || null,
              fecha_seguimiento: seguimiento,
            }
          : null,
      soporte: resultado === "averia_confirmada" && averia.trim() ? { descripcion: averia.trim() } : null,
    };

    setBusy(true);
    setError("");
    try {
      await registerGestion(body);
      onSaved(`Gestión registrada para ${code}: ${RESULTADO_LABEL[resultado].toLowerCase()}.`, resultado === "acuerdo");
      setComentario("");
      setMonto("");
      setCompromiso("");
      setAveria("");
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className={cn("grid gap-4", fixedCode ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
        {!fixedCode && <div>
          <label htmlFor="g-cliente" className="text-[14px] font-medium text-ink">
            Cliente
          </label>
          <input
            id="g-cliente"
            value={clientCode}
            onChange={(e) => setClientCode(e.target.value)}
            placeholder="CLI00000"
            autoComplete="off"
            aria-invalid={Boolean(error) && !codeOk}
            className={cn(inputCls, "tabular uppercase")}
          />
        </div>}
        <div>
          <label htmlFor="g-canal" className="text-[14px] font-medium text-ink">
            Canal
          </label>
          <select id="g-canal" value={canal} onChange={(e) => setCanal(e.target.value as Canal)} className={inputCls}>
            {CANALES.map((c) => (
              <option key={c} value={c}>
                {CANAL_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="g-resultado" className="text-[14px] font-medium text-ink">
            Resultado
          </label>
          <select
            id="g-resultado"
            value={resultado}
            onChange={(e) => setResultado(e.target.value as ResultadoGestion)}
            className={inputCls}
          >
            {resultados.map((r) => (
              <option key={r} value={r}>
                {RESULTADO_LABEL[r]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {resultado === "acuerdo" && (
        <fieldset className="grid gap-4 rounded-[8px] border border-line bg-surface p-4 sm:grid-cols-2">
          <legend className="px-1 text-[13px] font-semibold text-ink">Acuerdo con el cliente</legend>
          <div>
            <label htmlFor="g-tipo" className="text-[14px] font-medium text-ink">
              Tipo
            </label>
            <select id="g-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as TipoAcuerdo)} className={inputCls}>
              {TIPOS.map((t) => (
                <option key={t} value={t}>
                  {TIPO_ACUERDO_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="g-monto" className="text-[14px] font-medium text-ink">
              Monto (S/) <span className="font-normal text-ink-muted">opcional</span>
            </label>
            <input
              id="g-monto"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              className={cn(inputCls, "tabular")}
            />
          </div>
          <div>
            <label htmlFor="g-compromiso" className="text-[14px] font-medium text-ink">
              Paga el <span className="font-normal text-ink-muted">opcional</span>
            </label>
            <input
              id="g-compromiso"
              type="date"
              min={todayLima()}
              value={compromiso}
              onChange={(e) => setCompromiso(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="g-seguimiento" className="text-[14px] font-medium text-ink">
              Revisar el
            </label>
            <input
              id="g-seguimiento"
              type="date"
              min={todayLima()}
              value={seguimiento}
              onChange={(e) => setSeguimiento(e.target.value)}
              className={inputCls}
            />
          </div>
        </fieldset>
      )}

      {resultado === "averia_confirmada" && (
        <div>
          <label htmlFor="g-averia" className="text-[14px] font-medium text-ink">
            Pedido de soporte técnico <span className="font-normal text-ink-muted">opcional</span>
          </label>
          <input
            id="g-averia"
            value={averia}
            onChange={(e) => setAveria(e.target.value)}
            placeholder="Qué falla reporta el conductor"
            className={inputCls}
          />
        </div>
      )}

      <div>
        <label htmlFor="g-comentario" className="text-[14px] font-medium text-ink">
          Comentario <span className="font-normal text-ink-muted">opcional</span>
        </label>
        <textarea
          id="g-comentario"
          rows={2}
          maxLength={2000}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          className={cn(inputCls, "py-2")}
        />
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover disabled:opacity-60"
      >
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
        Registrar contacto
      </button>
    </form>
  );
}

// --- Vista -----------------------------------------------------------------------------------

export function AgendaPanel({
  me,
  canOpen,
  onOpenContract,
  topContract,
}: {
  me: Usuario;
  canOpen: (clientCode: string) => boolean;
  onOpenContract: (clientCode: string) => void;
  /** Primer contrato del ranking: el estado vacío lleva directo a registrar su acuerdo. */
  topContract?: string;
}) {
  const [dias, setDias] = useState<number>(7);
  const [items, setItems] = useState<Seguimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getSeguimientos({ desde: todayLima(), hasta: todayLima(dias), incluirVencidos: true })
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        setError("");
      })
      .catch((e) => !cancelled && setError(describe(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [dias, tick]);

  const reload = () => {
    setLoading(true);
    setTick((t) => t + 1);
  };

  const today = todayLima();
  const groups = useMemo(
    () => [
      { id: "vencidos", title: "Vencidos", items: items.filter((i) => i.vencido) },
      { id: "hoy", title: "Hoy", items: items.filter((i) => !i.vencido && i.fecha_seguimiento === today) },
      { id: "proximos", title: "Próximos", items: items.filter((i) => !i.vencido && i.fecha_seguimiento > today) },
    ],
    [items, today],
  );

  const showGestor = me.rol !== "analista";

  return (
    <div className="grid gap-4">
      <section aria-labelledby="agenda-title" className="rounded-[12px] border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id="agenda-title" className="text-[17px] font-semibold text-ink">
              Acuerdos por revisar
            </h2>
            <p className="tabular text-[13px] text-ink-muted">
              {groups[0].items.length} vencidos · {groups[1].items.length} hoy · {groups[2].items.length} próximos
              {me.rol === "analista" ? " · solo tus acuerdos" : " · acuerdos de todo el equipo"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Rango de la agenda" className="flex rounded-[8px] border border-line p-1">
              {RANGOS.map((r) => (
                <button
                  key={r.dias}
                  type="button"
                  aria-pressed={dias === r.dias}
                  onClick={() => {
                    setLoading(true);
                    setDias(r.dias);
                  }}
                  className={cn(
                    "min-h-[32px] rounded-[6px] px-3 text-[13px] font-medium",
                    dias === r.dias ? "bg-brand-navy text-white" : "text-ink-muted hover:text-ink",
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <button type="button" onClick={reload} disabled={loading} className={btnCls} aria-label="Actualizar agenda">
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} aria-hidden="true" />
            </button>
          </div>
        </div>

        {notice && (
          <p role="status" className="flex items-start gap-2 border-b border-line bg-risk-low-bg px-5 py-3 text-[13px] text-ok">
            <Check className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 border-b border-line px-5 py-3 text-[13px] text-danger">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}

        {loading && items.length === 0 ? (
          <p className="px-5 py-10 text-center text-[14px] text-ink-muted">
            <Loader2 className="mr-2 inline size-4 animate-spin" aria-hidden="true" />
            Cargando agenda…
          </p>
        ) : items.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <CalendarCheck className="mx-auto size-8 text-brand-blue" strokeWidth={1.75} aria-hidden="true" />
            <p className="mt-3 text-[15px] font-semibold text-ink">Sin acuerdos pendientes en los próximos {dias} días</p>
            <p className="mx-auto mt-1 max-w-[52ch] text-[13px] text-ink-muted">
              Cuando un gestor pacta una fecha de pago con el cliente, la registra en la ficha del contrato (pestaña
              “Acuerdo y apoyo técnico”) y el seguimiento aparece aquí ese día, para todo el equipo.
            </p>
            <ol className="mx-auto mt-4 grid max-w-[560px] gap-2 text-left text-[13px] text-ink sm:grid-cols-3">
              {["Abre la ficha del contrato", "Registra el acuerdo y su fecha", "Vuelve aquí el día del seguimiento"].map((paso, i) => (
                <li key={paso} className="flex items-start gap-2 rounded-[10px] border border-line bg-surface px-3 py-2">
                  <span className="tabular grid size-5 shrink-0 place-items-center rounded-full bg-brand-navy text-[11px] font-semibold text-white">
                    {i + 1}
                  </span>
                  {paso}
                </li>
              ))}
            </ol>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {topContract && canOpen(topContract) && (
                <button
                  type="button"
                  onClick={() => onOpenContract(topContract)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-[8px] bg-brand-blue px-4 text-[14px] font-semibold text-white hover:bg-blue-hover"
                >
                  Registrar acuerdo en {topContract}
                </button>
              )}
              {dias < 90 && (
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setDias(90);
                  }}
                  className="inline-flex min-h-[40px] items-center rounded-[8px] border border-line bg-white px-4 text-[14px] font-semibold text-ink hover:bg-surface"
                >
                  Ver próximos 90 días
                </button>
              )}
            </div>
          </div>
        ) : (
          groups
            .filter((g) => g.items.length > 0)
            .map((g) => (
              <div key={g.id}>
                <h3
                  className={cn(
                    "border-b border-line bg-surface px-5 py-2 text-[12px] font-semibold tracking-wide uppercase",
                    g.id === "vencidos" ? "text-warn" : "text-ink-muted",
                  )}
                >
                  {g.title} · {g.items.length}
                </h3>
                <ul className="divide-y divide-line border-b border-line last:border-0">
                  {g.items.map((item) => (
                    <SeguimientoRow
                      key={item.id}
                      item={item}
                      showGestor={showGestor}
                      onOpen={canOpen(item.client_code) ? () => onOpenContract(item.client_code) : undefined}
                      onDone={(id, message) => {
                        setItems((prev) => prev.filter((x) => x.id !== id));
                        setNotice(message);
                        // Reprogramar no saca el acuerdo de la agenda: recargamos para verlo en su nueva fecha.
                        if (message.includes("movido")) reload();
                      }}
                    />
                  ))}
                </ul>
              </div>
            ))
        )}
      </section>

    </div>
  );
}
