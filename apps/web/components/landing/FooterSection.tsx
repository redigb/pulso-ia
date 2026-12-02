import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { PX_FOCUS_DARK, PX_PRESS } from "./bentoTokens";
import { PANEL_ITEM, SECTION_ITEMS } from "./navItems";
import { revealDelay } from "./reveal";
import { jakarta, jetbrains } from "./sectionFonts";
import { ScrollReveal } from "./ScrollReveal";

const MODULES = [
  {
    name: "Modelo de riesgo",
    role: "Predice el atraso con el historial de pagos.",
  },
  {
    name: "Reglas Lego",
    role: "Umbrales y pesos ajustables por campaña.",
  },
  {
    name: "Agente Explicador",
    role: "Evidencia y borrador con firma humana.",
  },
] as const;

const LINK = `inline-flex min-h-11 items-center rounded-md text-[15px] transition-colors duration-150 ${PX_FOCUS_DARK}`;

/**
 * Pie editorial sobre Midnight Navy: marca · navegación · gobernanza, y barra legal.
 * Las columnas emergen con el mismo `.sr` de la landing; las anclas usan el scroll suave global de <html>.
 */
export function FooterSection() {
  return (
    <ScrollReveal
      as="footer"
      className={`${jakarta.variable} ${jetbrains.variable} font-display bg-[#101F50] text-white`}
    >
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="border-t border-white/10 pt-14 lg:pt-16">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12 lg:gap-12">
            {/* Marca */}
            <div className="sr md:col-span-2 lg:col-span-5">
              <PulseLogo variant="dark" layout="full" className="max-w-[340px]" />
              <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-pretty text-[#C9D6EA]">
                Inteligencia financiera preventiva que anticipa el atraso con los pagos
                y usa el GPS como evidencia para proteger el crédito y la herramienta de trabajo.
              </p>
              <p className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#00DCEB]/35 bg-white/5 px-3.5 py-1.5 text-[13px] font-medium text-[#DCE4EF]">
                <span
                  className="size-1.5 rounded-full bg-[#FFD000]"
                  aria-hidden="true"
                />
                Hack[CIS] UNI 2026 · Track Fintech
              </p>
            </div>

            {/* Navegación rápida */}
            <nav
              aria-label="Navegación del pie"
              className="sr lg:col-span-3"
              style={revealDelay(1)}
            >
              <h2 className="text-sm font-semibold text-white">Recorrido</h2>
              <ul className="mt-3 space-y-0.5">
                {SECTION_ITEMS.map((item) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      className={`${LINK} text-[#C9D6EA] hover:text-white`}
                    >
                      {item.section === "solucion"
                        ? "La Solución"
                        : item.section === "tecnologia"
                          ? "La Tecnología"
                          : "El Impacto"}
                    </a>
                  </li>
                ))}
                <li>
                  <Link
                    href={PANEL_ITEM.href}
                    className={`${LINK} font-semibold text-[#FFD000] hover:text-[#FFE047]`}
                  >
                    Panel Operativo
                  </Link>
                </li>
              </ul>
            </nav>

            {/* Gobernanza e integración */}
            <div className="sr lg:col-span-4" style={revealDelay(2)}>
              <h2 className="text-sm font-semibold text-white">
                Gobernanza e integración
              </h2>
              <ul className="mt-4 space-y-3">
                {MODULES.map((m) => (
                  <li key={m.name} className="flex gap-3">
                    <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[#00DCEB]" />
                    <span className="text-[15px] leading-snug">
                      <span className="font-semibold text-white">{m.name}</span>
                      <span className="block text-sm text-[#C9D6EA]">
                        {m.role}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/dashboard"
                className={`mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 text-[15px] font-semibold text-white hover:border-[#00DCEB]/60 hover:bg-white/10 ${PX_PRESS} ${PX_FOCUS_DARK}`}
              >
                Ingresar al panel
                <ArrowRight
                  className="size-4"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>
        </div>

        {/* Barra legal */}
        <div
          className="sr mt-14 flex flex-col gap-2 border-t border-white/10 pt-6 text-[13px] text-[#9FB0CC] md:flex-row md:items-center md:justify-between md:gap-6"
          style={revealDelay(3)}
        >
          <p className="text-pretty">
            Prototipo con datos 100% simulados · Ningún mensaje se envía sin
            aprobación humana del analista.
          </p>
          <p className="shrink-0">Equipo Pulso IA · Reto Millennium</p>
        </div>
      </div>
    </ScrollReveal>
  );
}
