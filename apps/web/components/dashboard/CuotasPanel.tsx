"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarClock, Search } from "lucide-react";
import {
  ApiError,
  getCuotas,
  RESULTADO_LABEL,
  type CuotaEnRiesgo,
  type EstadoPago,
  type FiltroCuotas,
  type ListaCuotas,
  type ResultadoGestion,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { DataUnavailable } from "./DataUnavailable";
import { RiskPill } from "./labels";
import { Paginador, POR_PAGINA_INICIAL } from "./Paginador";
import { formatInt, type RiskLevel } from "./presenters";

/**
 * Entregable 2 · Cuotas por vencer (GET /alertas/cuotas). Responde lo que pidió Cobranzas en el
 * cambio de regla: no solo qué cliente va a fallar, sino QUÉ cuota y CUÁNDO. Por defecto muestra
 * a quienes hoy pagan bien (sin mora), que es donde está la prevención.
 */

const NIVEL: Record<NonNullable<CuotaEnRiesgo["risk_level"]>, RiskLevel> = {
  high: "alto",
  medium: "medio",
  low: "bajo",
};

const PAGO_LABEL: Record<EstadoPago, string> = {
  pagada_a_tiempo: "Pagada a tiempo",
  pagada_con_atraso: "Pagada con atraso",
  pago_parcial: "Pago parcial",
  sin_pago: "Sin pago",
  sin_dato: "Sin registro de pago",
};

/** "2026-11-04" → "mié 4 nov" (armado en UTC, sin desfase de zona). */
function dia(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-PE", { ...opts, timeZone: "UTC" });
}

/** Días entre la fecha de corte y el vencimiento (positivo = vence después del corte). */
function diasDesdeCorte(corte: string, vence: string) {
  const a = Date.parse(`${corte.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${vence.slice(0, 10)}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

const pct = (p: number) => `${Math.round(p * 100)} %`;

type Estado = { status: "loading" } | { status: "empty" } | { status: "error"; reason: string } | { status: "ok"; data: ListaCuotas };

/** 404 = el modelo aún no publicó la corrida por cuota (estado vacío, no error). */
async function consultar(filtro: FiltroCuotas): Promise<Estado> {
  try {
    return { status: "ok", data: await getCuotas(filtro) };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { status: "empty" };
    return { status: "error", reason: e instanceof Error && e.message ? e.message : "La API no respondió." };
  }
}

export function CuotasPanel({
  canOpen,
  onOpenContract,
}: {
  /** Contratos que están en la corrida por contrato cargada (para abrir su ficha). */
  canOpen: (clientCode: string) => boolean;
  onOpenContract: (clientCode: string) => void;
}) {
  const [estado, setEstado] = useState<Estado>({ status: "loading" });
  const [soloAlDia, setSoloAlDia] = useState(true);
  const [soloTop, setSoloTop] = useState(false);
  const [diaSel, setDiaSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [buscar, setBuscar] = useState(""); // `q` con espera, para no consultar en cada tecla
  const [pagina, setPagina] = useState(0);
  // El servidor filtra y pagina; el resumen y el calendario son de toda la corrida.
  const [porPagina, setPorPagina] = useState(POR_PAGINA_INICIAL);
  const [intento, setIntento] = useState(0);
  const [cargada, setCargada] = useState(""); // clave de la última respuesta recibida

  useEffect(() => {
    const t = setTimeout(() => setBuscar(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  const filtro = useMemo<FiltroCuotas>(
    () => ({ soloAlDia, soloTop, dia: diaSel, buscar, limite: porPagina, offset: pagina * porPagina }),
    [soloAlDia, soloTop, diaSel, buscar, pagina, porPagina],
  );
  const clave = `${JSON.stringify(filtro)}#${intento}`;
  const buscando = cargada !== clave;

  useEffect(() => {
    let vivo = true;
    void consultar(filtro).then((e) => {
      if (!vivo) return;
      setEstado(e);
      setCargada(clave);
    });
    return () => {
      vivo = false;
    };
  }, [filtro, clave]);

  const load = useCallback(() => {
    setEstado({ status: "loading" });
    setIntento((i) => i + 1);
  }, []);

  /** Cualquier cambio de filtro vuelve a la primera página. */
  const conFiltro =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPagina(0);
    };

  const data = estado.status === "ok" ? estado.data : null;
  const items = data?.items ?? [];

  if (estado.status === "loading" || estado.status === "error") {
    return (
      <DataUnavailable
        status={estado.status}
        reason={estado.status === "error" ? estado.reason : undefined}
        busy={estado.status === "loading"}
        onRetry={load}
        shape="table"
      />
    );
  }

  if (estado.status === "empty" || !data) {
    return (
      <section className="rounded-[12px] border border-line bg-white p-6">
        <div className="flex items-start gap-3">
          <CalendarClock className="mt-0.5 size-5 shrink-0 text-brand-blue" aria-hidden="true" />
          <div>
            <h2 className="text-[17px] font-semibold text-ink">El modelo aún no publicó el riesgo por cuota</h2>
            <p className="mt-1 max-w-[65ch] text-[14px] text-ink-muted">
              Cuando el equipo de ML cargue la corrida del Entregable 2, aquí verás cada cuota que vence en los próximos
              14 días con su probabilidad de atraso (7+ días o impaga al 30/11), ordenada para actuar antes del vencimiento.
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 inline-flex min-h-[40px] items-center rounded-[8px] border border-line bg-white px-3 text-[13px] font-semibold text-ink hover:bg-surface"
            >
              Volver a consultar
            </button>
          </div>
        </div>
      </section>
    );
  }

  const maxDia = Math.max(1, ...data.por_dia.map((d) => d.cuotas));
  const enMora = data.total - data.al_dia;
  const semana = data.por_dia
    .filter((d) => {
      const o = diasDesdeCorte(data.fecha_corte, d.fecha);
      return o >= 1 && o <= 7;
    })
    .reduce((a, d) => ({ cuotas: a.cuotas + d.cuotas, priorizadas: a.priorizadas + d.priorizadas }), { cuotas: 0, priorizadas: 0 });
  // Día pico de la ventana de 14 días: dónde concentrar llamadas.
  const pico = data.por_dia.reduce<(typeof data.por_dia)[number] | null>((m, d) => (!m || d.cuotas > m.cuotas ? d : m), null);

  return (
    <div className="flex flex-col gap-4">
      {/* Resumen de la corrida */}
      <section aria-label="Resumen de cuotas" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Cuotas evaluadas" value={formatInt(data.total)} hint={`Corte al ${dia(data.fecha_corte, { day: "numeric", month: "long" })}`} />
        <Kpi label="Top 20 % a priorizar" value={formatInt(data.priorizadas)} hint="Recall@20 %, métrica oficial" accent />
        <Kpi
          label="Vencen en 7 días"
          value={formatInt(semana.cuotas)}
          hint={`${formatInt(semana.priorizadas)} en el top 20 % · primera semana tras el corte`}
        />
        {enMora > 0 ? (
          <Kpi label="Ya en mora" value={formatInt(enMora)} hint="Su contrato ya está en gestión" />
        ) : pico ? (
          <Kpi
            label="Día con más vencimientos"
            value={dia(pico.fecha, { weekday: "short", day: "numeric", month: "short" })}
            hint={`${formatInt(pico.cuotas)} cuotas · ${formatInt(pico.priorizadas)} en el top 20 %`}
          />
        ) : null}
      </section>

      {/* Calendario de vencimientos */}
      <section aria-labelledby="venc-title" className="rounded-[12px] border border-line bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="venc-title" className="text-[17px] font-semibold text-ink">
            Vencimientos por día
          </h2>
          <p className="text-[13px] text-ink-muted">
            {diaSel ? (
              <button type="button" onClick={() => conFiltro(setDiaSel)(null)} className="font-semibold text-brand-blue hover:underline">
                Ver todos los días
              </button>
            ) : (
              "Toca un día para filtrar la lista"
            )}
          </p>
        </div>
        <ol className="mt-4 flex gap-2 overflow-x-auto pb-1" role="list">
          {data.por_dia.map((d) => {
            const activo = diaSel === d.fecha;
            const offset = diasDesdeCorte(data.fecha_corte, d.fecha);
            return (
              <li key={d.fecha} className="min-w-[76px] flex-1">
                <button
                  type="button"
                  aria-pressed={activo}
                  onClick={() => conFiltro(setDiaSel)(activo ? null : d.fecha)}
                  className={cn(
                    "flex h-full w-full flex-col rounded-[10px] border px-2.5 pt-2.5 pb-2 text-left transition-colors",
                    activo ? "border-brand-blue bg-blue-soft" : "border-line hover:bg-surface",
                  )}
                >
                  <span className="text-[12px] font-semibold text-ink capitalize">{dia(d.fecha)}</span>
                  <span className="text-[11px] text-ink-muted">{offset <= 0 ? "antes del corte" : `+${offset} d`}</span>
                  <span className="mt-3 flex h-14 items-end gap-1" aria-hidden="true">
                    <span
                      className="flex w-full flex-col justify-end overflow-hidden rounded-t-[3px] bg-[#CFE3F7]"
                      style={{ height: `${(d.cuotas / maxDia) * 100}%` }}
                    >
                      <span
                        className="block w-full bg-[#FFD000]"
                        style={{ height: `${d.cuotas ? (d.priorizadas / d.cuotas) * 100 : 0}%` }}
                      />
                    </span>
                  </span>
                  <span className="tabular mt-2 text-[13px] font-semibold text-ink">
                    {d.cuotas} <span className="font-normal text-ink-muted">· {d.priorizadas} top</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Lista */}
      <section aria-labelledby="cuotas-title" className="rounded-[12px] border border-line bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <h2 id="cuotas-title" className="mr-auto text-[17px] font-semibold text-ink">
            Cuotas por riesgo <span className="tabular font-normal text-ink-muted">· {formatInt(data.filtradas)}</span>
          </h2>
          <Toggle on={soloAlDia} onChange={conFiltro(setSoloAlDia)} label="Solo clientes al día" />
          <Toggle on={soloTop} onChange={conFiltro(setSoloTop)} label="Solo top 20 %" />
          <label className="relative">
            <span className="sr-only">Buscar cliente o placa</span>
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => conFiltro(setQ)(e.target.value)}
              maxLength={20}
              placeholder="Cliente o placa"
              className="min-h-[36px] w-[170px] rounded-[8px] border border-line bg-white pr-3 pl-8 text-[13px] text-ink focus-visible:border-brand-blue"
            />
          </label>
        </div>

        {items.length === 0 ? (
          <p className="p-6 text-[14px] text-ink-muted">
            {buscando ? "Buscando…" : "Ninguna cuota cumple estos filtros."}
          </p>
        ) : (
          <div className={cn("overflow-x-auto transition-opacity", buscando && "opacity-60")} aria-busy={buscando}>
            <table className="w-full min-w-[760px] text-[13px]">
              <thead>
                <tr className="text-left text-[12px] tracking-wide text-ink-muted uppercase">
                  <th scope="col" className="px-4 py-2.5 font-medium">#</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Cliente</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Cuota</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Vence</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Prob. de atraso</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Nivel</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Estado</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <Fila
                    key={`${c.client_code}-${c.installment_number}`}
                    c={c}
                    fechaCorte={data.fecha_corte}
                    puedeAbrir={canOpen(c.client_code)}
                    onOpen={() => onOpenContract(c.client_code)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Paginador
          etiqueta="Páginas de cuotas"
          pagina={pagina}
          porPagina={porPagina}
          total={data.filtradas}
          desactivado={buscando}
          onPagina={setPagina}
          onPorPagina={conFiltro(setPorPagina)}
        />
      </section>
    </div>
  );
}

function Fila({
  c,
  fechaCorte,
  puedeAbrir,
  onOpen,
}: {
  c: CuotaEnRiesgo;
  fechaCorte: string;
  puedeAbrir: boolean;
  onOpen: () => void;
}) {
  // Sin dato de pago: si vence después del corte aún no corresponde pagarla.
  const estado =
    // Sin pago registrado y vence después del corte: todavía no correspondía pagarla.
    (c.estado_pago === "sin_dato" || c.estado_pago === "sin_pago") && diasDesdeCorte(fechaCorte, c.due_date) > 0
      ? "Por vencer"
      : PAGO_LABEL[c.estado_pago];
  const gestion = c.ultima_gestion_resultado
    ? RESULTADO_LABEL[c.ultima_gestion_resultado as ResultadoGestion] ?? c.ultima_gestion_resultado
    : null;
  return (
    <tr className={cn("border-t border-line", c.is_prioritized && "bg-[#FFFBEA]")}>
      <td className="tabular px-4 py-3 text-ink-muted">{c.risk_rank ?? "—"}</td>
      <td className="px-2 py-3">
        <div className="font-semibold text-ink">{c.client_code}</div>
        <div className="text-[12px] text-ink-muted">
          {c.vehicle_code}
          {c.en_mora && <span className="ml-1.5 font-semibold text-danger">· en mora</span>}
        </div>
      </td>
      <td className="tabular px-2 py-3 text-ink">N.º {c.installment_number}</td>
      <td className="px-2 py-3 text-ink capitalize">{dia(c.due_date)}</td>
      <td className="px-2 py-3">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-track" aria-hidden="true">
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.round(c.probability * 100)}%`, background: c.is_prioritized ? "#FFD000" : "#0069D9" }}
            />
          </span>
          <span className="tabular font-semibold text-ink">{pct(c.probability)}</span>
        </div>
      </td>
      <td className="px-2 py-3">
        {c.risk_level ? <RiskPill level={NIVEL[c.risk_level]} /> : <span className="text-ink-muted">—</span>}
      </td>
      <td className="px-2 py-3">
        <div className="text-ink">{estado}</div>
        {gestion && <div className="text-[12px] text-ink-muted">Última gestión: {gestion}</div>}
      </td>
      <td className="px-4 py-3 text-right">
        {puedeAbrir && (
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Abrir la ficha de ${c.client_code}`}
            className="inline-flex size-8 items-center justify-center rounded-[6px] text-ink-muted hover:bg-surface hover:text-ink"
          >
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </button>
        )}
      </td>
    </tr>
  );
}

function Kpi({ label, value, hint, accent }: { label: string; value: string; hint: string; accent?: boolean }) {
  return (
    <div className={cn("rounded-[12px] border bg-white p-4", accent ? "border-[#FFD000]" : "border-line")}>
      <p className="text-[12px] tracking-wide text-ink-muted uppercase">{label}</p>
      <p className="tabular mt-1 text-[26px] leading-none font-semibold text-ink">{value}</p>
      <p className="mt-1.5 text-[12px] text-ink-muted">{hint}</p>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn(
        "inline-flex min-h-[36px] items-center gap-2 rounded-full border px-3 text-[13px] font-semibold transition-colors",
        on ? "border-brand-blue bg-blue-soft text-brand-blue" : "border-line bg-white text-ink-muted hover:text-ink",
      )}
    >
      <span className={cn("size-2 rounded-full", on ? "bg-brand-blue" : "bg-track")} aria-hidden="true" />
      {label}
    </button>
  );
}
