import { ArrowDown } from "lucide-react";
import { PX_FOCUS_LIGHT } from "./bentoTokens";
import { revealDelay } from "./reveal";
import { SECTION_ITEMS } from "./navItems";

const SUMMARY: Record<(typeof SECTION_ITEMS)[number]["section"], string> = {
  solucion: "Anticipa el atraso 14 días antes del vencimiento.",
  tecnologia: "GPS consciente, reglas ajustables y agente auditado.",
  impacto: "Foco en el 20 % crítico con revisión humana.",
};

/**
 * Los 3 ejes de la landing como tarjetas-enlace grandes, al inicio del contenido.
 * Hover: borde cian (capa ::after por opacidad) + translateY(-2px) en 150 ms; solo transform y opacity.
 */
export function AxisNav() {
  return (
    <nav aria-label="Ejes de PULSE AI" className="mx-auto max-w-7xl">
      <ol className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
        {SECTION_ITEMS.map((item, i) => (
          <li key={item.href} className="sr" style={revealDelay(i)}>
            <a
              href={item.href}
              className={`axis-card px-card px-card--lift px-press group relative flex min-h-16 items-center gap-4 rounded-2xl px-5 py-4 text-[#101F50] md:min-h-[88px] ${PX_FOCUS_LIGHT}`}
            >
              <span className="font-data text-sm font-bold text-[#0069D9] tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl leading-tight font-semibold lg:text-2xl">{item.label}</span>
                <span className="mt-1 block text-[15px] leading-snug text-[#475569]">{SUMMARY[item.section]}</span>
              </span>
              <ArrowDown className="size-5 shrink-0 text-[#0069D9]" strokeWidth={2} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
