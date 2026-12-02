"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatInt } from "./presenters";

export const TAMANOS = [10, 25, 50] as const;
export const POR_PAGINA_INICIAL = 10;

/** Pie de una lista: «1–10 de 589», filas por página (combo) y Anterior / Siguiente. */
export function Paginador({
  pagina,
  porPagina,
  total,
  desactivado = false,
  etiqueta,
  onPagina,
  onPorPagina,
}: {
  pagina: number;
  porPagina: number;
  total: number;
  desactivado?: boolean;
  /** Para lectores de pantalla, p. ej. "Páginas de cuotas". */
  etiqueta: string;
  onPagina: (p: number) => void;
  onPorPagina: (n: number) => void;
}) {
  if (total === 0) return null;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = pagina * porPagina + 1;
  const hasta = Math.min(total, (pagina + 1) * porPagina);
  const boton =
    "inline-flex min-h-[36px] items-center gap-1 rounded-[8px] border border-line bg-white px-3 text-[13px] font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label={etiqueta} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
      <div className="flex items-center gap-3">
        <p className="tabular text-[13px] text-ink-muted">
          {formatInt(desde)}–{formatInt(hasta)} de {formatInt(total)}
        </p>
        <label className="flex items-center gap-2 text-[13px] text-ink-muted">
          Mostrar
          <select
            value={porPagina}
            disabled={desactivado}
            onChange={(e) => onPorPagina(Number(e.target.value))}
            className="min-h-[36px] rounded-[8px] border border-line bg-white px-2 text-[13px] font-semibold text-ink focus-visible:border-brand-blue"
          >
            {TAMANOS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={boton} disabled={desactivado || pagina === 0} onClick={() => onPagina(pagina - 1)}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          Anterior
        </button>
        <span className="tabular text-[13px] text-ink-muted">
          {pagina + 1} / {paginas}
        </span>
        <button
          type="button"
          className={boton}
          disabled={desactivado || pagina >= paginas - 1}
          onClick={() => onPagina(pagina + 1)}
        >
          Siguiente
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
