"use client";

import { Fragment, useState, type KeyboardEvent } from "react";
import { ArrowDown, ArrowUp, ChevronRight, Search } from "lucide-react";
import type { LegoPolicyConfig, RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { GpsBadge, RiskPill, StatusText } from "./labels";
import { Paginador, POR_PAGINA_INICIAL } from "./Paginador";
import { RISK_META, riskLevel, signedPct, type RiskLevel } from "./presenters";

export type AlertFilter = "todos" | "top" | "sin_senal" | "acuerdo" | "soporte";

type Props = {
  ranked: RankedContract[];
  policy: LegoPolicyConfig;
  filter: AlertFilter;
  query: string;
  selectedId: string | null;
  onFilter: (f: AlertFilter) => void;
  onQuery: (q: string) => void;
  onSelect: (id: string) => void;
};

export function matchesFilter(r: RankedContract, filter: AlertFilter) {
  switch (filter) {
    case "top":
      return r.inTop;
    case "sin_senal":
      return r.snapshot.gpsQualityStatus === "SIN_SENAL";
    case "acuerdo":
      return r.contract.workflowStatus === "ACUERDO";
    case "soporte":
      return r.contract.workflowStatus === "SOPORTE_TECNICO" || r.snapshot.gpsQualityStatus === "FALLA_BATERIA";
    default:
      return true;
  }
}

/** Contratos en riesgo (E1): ranking completo con filtros, búsqueda y corte de capacidad. */
export function AlertsList({ ranked, policy, filter, query, selectedId, onFilter, onQuery, onSelect }: Props) {
  const topPct = policy.capacidadTopPct;
  const [nivel, setNivel] = useState<RiskLevel | "todos">("todos");
  const [porPagina, setPorPagina] = useState(POR_PAGINA_INICIAL);
  // La página vuelve a 1 cuando cambia cualquier filtro (se guarda junto a la clave de filtros).
  const [pag, setPag] = useState({ clave: "", n: 0 });
  const q = query.trim().toLowerCase();
  const filtrados = ranked.filter(
    (r) =>
      matchesFilter(r, filter) &&
      (nivel === "todos" || riskLevel(r) === nivel) &&
      (!q || r.contract.contractId.toLowerCase().includes(q) || r.contract.unitId.toLowerCase().includes(q)),
  );
  const clave = `${filter}|${nivel}|${q}|${porPagina}`;
  const ultima = Math.max(0, Math.ceil(filtrados.length / porPagina) - 1);
  const pagina = pag.clave === clave ? Math.min(pag.n, ultima) : 0;
  const rows = filtrados.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const lastTopRank = ranked.filter((r) => r.inTop).length;
  // Sin una medición real de km 7d/28d en la corrida, la columna Δ actividad no aporta: se oculta.
  const conActividad = ranked.some((r) => !r.contract.model || r.contract.model.distanceRatio7d28d != null);

  const filters: { id: AlertFilter; label: string }[] = [
    { id: "todos", label: "Todos" },
    { id: "top", label: `Top ${topPct}%` },
    { id: "sin_senal", label: "Sin señal GPS" },
    { id: "acuerdo", label: "Con acuerdo" },
    { id: "soporte", label: "Soporte técnico" },
  ];

  const onRowKey = (e: KeyboardEvent<HTMLElement>, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(id);
    }
  };

  const reset = () => {
    onFilter("todos");
    onQuery("");
    setNivel("todos");
  };

  return (
    <section aria-labelledby="cola-title" className="min-w-0 rounded-[12px] border border-line bg-white">
      <div className="flex flex-col gap-4 border-b border-line px-5 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="cola-title" className="text-[17px] font-semibold text-ink">
            Ranking de riesgo
          </h2>
          <p className="tabular text-[13px] text-ink-muted" aria-live="polite">
            {filtrados.length} de {ranked.length} contratos
          </p>
        </div>

        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div
            role="group"
            aria-label="Filtrar contratos"
            className="flex gap-1 overflow-x-auto rounded-[8px] border border-line bg-surface p-1"
          >
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => onFilter(f.id)}
                className={cn(
                  "min-h-[40px] shrink-0 rounded-[6px] px-3 text-[14px] font-medium whitespace-nowrap transition-colors duration-150",
                  filter === f.id ? "bg-brand-navy text-white" : "text-ink-muted hover:bg-white hover:text-ink",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[13px] text-ink-muted">
            Nivel
            <select
              value={nivel}
              onChange={(e) => setNivel(e.target.value as RiskLevel | "todos")}
              className="min-h-[44px] rounded-[8px] border border-line bg-white px-2 text-[14px] font-medium text-ink focus-visible:border-brand-blue"
            >
              <option value="todos">Todos</option>
              {(Object.keys(RISK_META) as RiskLevel[]).map((l) => (
                <option key={l} value={l}>
                  {RISK_META[l].label}
                </option>
              ))}
            </select>
          </label>
          <label className="relative block min-w-[220px] flex-1 xl:w-72 xl:flex-none">
            <span className="sr-only">Buscar por contrato o unidad</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Contrato o unidad, ej. ML-0241"
              className="min-h-[44px] w-full rounded-[8px] border border-line bg-white pr-3 pl-9 text-[14px] text-ink placeholder:text-ink-muted focus-visible:border-brand-blue"
            />
          </label>
          </div>
        </div>
      </div>

      {rows.length === 0 && (
        <div className="px-5 py-12 text-center text-[14px] text-ink-muted">
          Ningún contrato coincide con este filtro.{" "}
          <button type="button" onClick={reset} className="font-semibold text-brand-blue underline underline-offset-4">
            Ver todos
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[620px] border-collapse text-[14px] xl:min-w-[760px]">
              <caption className="sr-only">
                Contratos ordenados por riesgo final. Selecciona una fila para abrir su ficha.
              </caption>
              <thead>
                <tr className="border-b border-line bg-surface text-left">
                  {[
                    ["Puesto", ""],
                    ["Contrato", ""],
                    ["Riesgo", ""],
                    ["Puntaje", "text-right"],
                    ["Atraso", "text-right"],
                    ...(conActividad ? [["Δ actividad", "hidden text-right xl:table-cell"]] : []),
                    ["Telemetría", ""],
                    ["Estado", ""],
                  ].map(([h, cls]) => (
                    <th
                      key={h}
                      scope="col"
                      className={cn("type-caption px-3 py-2.5 tracking-wide text-ink-muted uppercase first:pl-5", cls)}
                    >
                      {h}
                    </th>
                  ))}
                  <th scope="col" className="w-10 pr-4">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const id = r.contract.contractId;
                  const selected = id === selectedId;
                  const unreliable = r.snapshot.gpsQualityStatus !== "CONFIABLE";
                  const showCut = filter === "todos" && !q && r.rank === lastTopRank;
                  return (
                    <Fragment key={id}>
                      <tr
                        tabIndex={0}
                        aria-current={selected ? "true" : undefined}
                        onClick={() => onSelect(id)}
                        onKeyDown={(e) => onRowKey(e, id)}
                        className={cn(
                          "cursor-pointer border-b border-line transition-colors duration-150 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-blue",
                          selected ? "bg-blue-soft" : "hover:bg-surface",
                        )}
                      >
                        <td className="py-3 pr-3 pl-5">
                          <span className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "tabular inline-flex size-7 items-center justify-center rounded-[6px] text-[13px] font-bold",
                                r.inTop ? "bg-brand-navy text-white" : "bg-track text-ink",
                              )}
                            >
                              {r.rank}
                            </span>
                            <RankDelta delta={r.rankDelta} />
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <span className="tabular block font-semibold text-ink">{id}</span>
                          <span className="tabular block text-[12px] text-ink-muted">
                            {r.contract.unitId}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <RiskPill level={riskLevel(r)} />
                        </td>
                        <td className="tabular px-3 py-3 text-right font-semibold text-ink">
                          {r.finalRiskScore}
                        </td>
                        <td
                          className={cn(
                            "tabular px-3 py-3 text-right",
                            r.snapshot.daysPastDue > 0 ? "font-semibold text-warn" : "text-ink-muted",
                          )}
                        >
                          {r.snapshot.daysPastDue > 0 ? `${r.snapshot.daysPastDue} d` : "Al día"}
                        </td>
                        {conActividad && (
                        <td
                          className={cn(
                            // Columna secundaria: debajo de 1280 px la tabla no cabe junto al menú y se oculta.
                            "tabular hidden px-3 py-3 text-right xl:table-cell",
                            unreliable ? "text-ink-muted line-through decoration-ink-muted/60" : "text-ink",
                          )}
                          title={unreliable ? "Kilómetros no confiables: cobertura GPS baja" : undefined}
                        >
                          {r.contract.model && r.contract.model.distanceRatio7d28d == null
                            ? "—"
                            : signedPct(r.snapshot.activityChangePct)}
                        </td>
                        )}
                        <td className="px-3 py-3">
                          <GpsBadge status={r.snapshot.gpsQualityStatus} />
                        </td>
                        <td className="px-3 py-3">
                          <StatusText status={r.contract.workflowStatus} />
                        </td>
                        <td className="pr-4 text-ink-muted">
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </td>
                      </tr>
                      {showCut && <CutRow topPct={topPct} count={lastTopRank} />}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="md:hidden">
            {rows.map((r) => {
              const id = r.contract.contractId;
              const selected = id === selectedId;
              return (
                <li key={id} className="border-b border-line last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onSelect(id)}
                    aria-pressed={selected}
                    className={cn(
                      "flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150",
                      selected ? "bg-blue-soft" : "active:bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "tabular inline-flex size-7 shrink-0 items-center justify-center rounded-[6px] text-[13px] font-bold",
                        r.inTop ? "bg-brand-navy text-white" : "bg-track text-ink",
                      )}
                    >
                      {r.rank}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="tabular text-[15px] font-semibold text-ink">{id}</span>
                        <RiskPill level={riskLevel(r)} />
                      </span>
                      <span className="tabular mt-0.5 block truncate text-[13px] text-ink-muted">
                        {r.finalRiskScore} pts · {r.snapshot.daysPastDue > 0 ? `${r.snapshot.daysPastDue} d de atraso` : "al día"} · GPS {r.snapshot.gpsCoveragePct}%
                      </span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          <Paginador
            etiqueta="Páginas del ranking"
            pagina={pagina}
            porPagina={porPagina}
            total={filtrados.length}
            onPagina={(n) => setPag({ clave, n })}
            onPorPagina={setPorPagina}
          />
        </>
      )}
    </section>
  );
}

function CutRow({ topPct, count }: { topPct: number; count: number }) {
  return (
    <tr aria-hidden="true">
      <td colSpan={9} className="px-5 py-0">
        <div className="tabular flex items-center gap-3 py-1.5 text-[12px] font-medium text-ink-muted">
          <span className="h-px flex-1 border-t border-dashed border-line-strong" />
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-brand-yellow" />
            Corte de capacidad · Top {topPct}% · {count} contratos
          </span>
          <span className="h-px flex-1 border-t border-dashed border-line-strong" />
        </div>
      </td>
    </tr>
  );
}

function RankDelta({ delta }: { delta: number }) {
  if (delta === 0) return <span className="w-7" aria-hidden="true" />;
  const up = delta > 0;
  const n = Math.abs(delta);
  return (
    <span
      className={cn("tabular inline-flex w-7 items-center text-[12px] font-semibold", up ? "text-warn" : "text-ink-muted")}
      title={`${up ? "Sube" : "Baja"} ${n} ${n === 1 ? "puesto" : "puestos"} frente a la política base`}
    >
      {up ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />}
      {n}
      <span className="sr-only">
        {up ? "sube" : "baja"} {n} frente a la política base
      </span>
    </span>
  );
}
