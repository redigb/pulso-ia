import { useState, type KeyboardEvent } from "react";
import { ChevronRight } from "lucide-react";
import type { LegoPolicyConfig, RankedContract } from "@/lib/risk";
import { cn } from "@/lib/utils";
import { RiskPill } from "./labels";
import { Paginador, POR_PAGINA_INICIAL } from "./Paginador";
import { actionOf, riskLevel, signalOf } from "./presenters";

type Props = {
  ranked: RankedContract[];
  policy: LegoPolicyConfig;
  selectedId: string | null;
  limit?: number;
  title?: string;
  onSelect: (id: string) => void;
  onSeeAll?: () => void;
};

export function PriorityTable({
  ranked,
  policy,
  selectedId,
  limit = 5,
  title = "Contratos prioritarios",
  onSelect,
  onSeeAll,
}: Props) {
  // Listas largas (p. ej. los priorizados en el Policy Lab) se paginan; las cortas se muestran enteras.
  const visibles = ranked.slice(0, limit);
  const paginar = visibles.length > POR_PAGINA_INICIAL;
  const [porPagina, setPorPagina] = useState(POR_PAGINA_INICIAL);
  const [pag, setPag] = useState({ clave: "", n: 0 });
  const clave = `${visibles.length}|${porPagina}`;
  const ultima = Math.max(0, Math.ceil(visibles.length / porPagina) - 1);
  const pagina = pag.clave === clave ? Math.min(pag.n, ultima) : 0;
  const rows = paginar ? visibles.slice(pagina * porPagina, (pagina + 1) * porPagina) : visibles;
  const prioritized = ranked.filter((r) => r.inTop);
  const open = prioritized.filter((r) => r.contract.workflowStatus === "PENDIENTE").length;

  const onKey = (e: KeyboardEvent<HTMLElement>, id: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect(id);
    }
  };

  return (
    <section aria-labelledby="prioritarios-title" className="min-w-0 rounded-[12px] border border-line bg-white">
      <header className="flex items-baseline justify-between gap-3 px-5 pt-5 pb-4">
        <h2 id="prioritarios-title" className="text-[17px] font-semibold text-ink">
          {title}
        </h2>
        <p className="tabular shrink-0 text-[13px] whitespace-nowrap text-ink-muted" aria-live="polite">
          {open} {open === 1 ? "tarea abierta" : "tareas abiertas"}
        </p>
      </header>

      {/* Escritorio / tablet: tabla */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse text-[14px]">
          <caption className="sr-only">
            Contratos ordenados por riesgo estimado. Selecciona una fila para inspeccionarla en AI Investigator.
          </caption>
          <thead>
            <tr className="border-y border-line bg-surface text-left">
              {["Contrato", "Riesgo", "Señal", "Acción sugerida"].map((h) => (
                <th key={h} scope="col" className="type-caption px-5 py-2.5 tracking-wide text-ink-muted uppercase first:pl-5">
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
              const action = actionOf(r, policy);
              return (
                <tr
                  key={id}
                  tabIndex={0}
                  aria-current={selected ? "true" : undefined}
                  onClick={() => onSelect(id)}
                  onKeyDown={(e) => onKey(e, id)}
                  className={cn(
                    "cursor-pointer border-b border-line transition-colors duration-150 outline-none last:border-b-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-blue",
                    selected ? "bg-blue-soft" : "hover:bg-surface",
                  )}
                >
                  <td className="tabular px-5 py-3.5 font-semibold text-ink">{id}</td>
                  <td className="px-5 py-3.5">
                    <RiskPill level={riskLevel(r)} />
                  </td>
                  <td className="px-5 py-3.5 text-ink">{signalOf(r, policy).label}</td>
                  <td
                    className={cn(
                      "px-5 py-3.5 font-medium",
                      action.primary ? "text-brand-blue" : "text-ink-muted",
                    )}
                  >
                    {action.label}
                  </td>
                  <td className="pr-4 text-ink-muted">
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Móvil: tarjetas apiladas */}
      <ul className="border-t border-line sm:hidden">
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
                  "flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-150",
                  selected ? "bg-blue-soft" : "active:bg-surface",
                )}
              >
                <RiskPill level={riskLevel(r)} className="w-[104px] justify-center" />
                <span className="min-w-0 flex-1">
                  <span className="tabular block text-[15px] font-semibold text-ink">{id}</span>
                  <span className="block truncate text-[13px] text-ink-muted">{signalOf(r, policy).label}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      {paginar && (
        <Paginador
          etiqueta={`Páginas de ${title.toLowerCase()}`}
          pagina={pagina}
          porPagina={porPagina}
          total={visibles.length}
          onPagina={(n) => setPag({ clave, n })}
          onPorPagina={setPorPagina}
        />
      )}
      <footer className="flex items-center justify-between gap-3 border-t border-line px-5 py-2">
        <p className="tabular text-[13px] text-ink-muted">
          Mostrando {rows.length} de {ranked.length} · {prioritized.length} priorizados
        </p>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex min-h-[44px] items-center rounded-[8px] px-2 text-[14px] font-semibold text-brand-blue hover:underline hover:underline-offset-4"
          >
            Ver todos
          </button>
        )}
      </footer>
    </section>
  );
}
