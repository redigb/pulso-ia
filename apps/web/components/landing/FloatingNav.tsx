"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { CTA_YELLOW, FOCUS_DARK } from "./bentoTokens";
import { PANEL_ITEM, SECTION_ITEMS } from "./navItems";
import { jakarta, jetbrains } from "./sectionFonts";

type SectionId = (typeof SECTION_ITEMS)[number]["section"];

/**
 * Barra Midnight Navy anclada justo debajo de la portada (flujo normal del documento) que, al hacer
 * scroll, se queda pegada arriba (`sticky top-4`) hasta el final de la página: una sola instancia,
 * nunca oculta ni duplicada. Resalta la sección activa (IntersectionObserver) con subrayado cian +
 * aria-current. En móvil: CTA compacto "Panel →" y una fila de chips desplazable con las 3 secciones.
 */
export function FloatingNav() {
  const [active, setActive] = useState<SectionId | null>(null);

  // Sección activa: la que cruza una franja horizontal en el 40–45 % superior del viewport.
  useEffect(() => {
    const els = SECTION_ITEMS.map((i) => document.getElementById(i.section)).filter((el): el is HTMLElement => !!el);
    if (!els.length) return;
    const inBand = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) inBand.add(e.target.id);
          else inBand.delete(e.target.id);
        }
        const current = [...SECTION_ITEMS].reverse().find((i) => inBand.has(i.section));
        if (current) setActive(current.section);
        // Por encima de la primera sección (portada / ejes) no hay sección activa.
        else if (els[0].getBoundingClientRect().top > window.innerHeight * 0.45) setActive(null);
      },
      { rootMargin: "-40% 0px -55% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const toTop = (e: React.MouseEvent) => {
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <header className={`${jakarta.variable} ${jetbrains.variable} font-display sticky top-[calc(env(safe-area-inset-top,0px)+1rem)] z-50 mt-4 px-4 sm:mt-6 sm:px-6 lg:px-8`}>
      <nav
        aria-label="Secciones"
        className="mx-auto max-w-7xl rounded-2xl border border-[#00DCEB]/25 bg-gradient-to-r from-[#101F50] via-[#132663] to-[#101F50] px-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_12px_30px_-10px_rgba(16,31,80,0.35)] backdrop-blur-xl sm:px-5"
      >
        <div className="flex h-14 items-center justify-between gap-4 md:h-16 md:gap-6">
          <a href="#top" onClick={toTop} aria-label="Pulso IA, volver al inicio" className={`shrink-0 rounded-lg ${FOCUS_DARK}`}>
            <PulseLogo variant="dark" className="whitespace-nowrap" />
          </a>

          <ul className="hidden items-center gap-7 md:flex">
            {SECTION_ITEMS.map((l, i) => {
              const on = active === l.section;
              return (
                <li key={l.href} className="shrink-0">
                  <a
                    href={l.href}
                    aria-current={on ? "true" : undefined}
                    className={`group relative inline-flex min-h-11 items-center rounded-md text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-out ${on ? "text-white" : "text-[#C9D6EA] hover:text-white"} ${FOCUS_DARK}`}
                  >
                    <span aria-hidden="true" className={`font-data mr-2 text-xs tabular-nums ${on ? "text-[#00DCEB]" : "text-[#7F93B8]"}`}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {l.label}
                    <span
                      aria-hidden="true"
                      className={`nav-underline absolute inset-x-0 bottom-2 h-[2px] rounded-full bg-[#00DCEB] ${on ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0 group-hover:scale-x-100 group-hover:opacity-60"}`}
                    />
                  </a>
                </li>
              );
            })}
          </ul>

          <Link href={PANEL_ITEM.href} className={`${CTA_YELLOW} ${FOCUS_DARK} min-h-11 shrink-0 px-4 text-sm`}>
            <span className="md:hidden">Panel</span>
            <span className="hidden md:inline">{PANEL_ITEM.label}</span>
            <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>

        {/* Móvil: chips de sección desplazables */}
        <ul className="nav-chips -mx-1 flex gap-2 overflow-x-auto px-1 pb-2 md:hidden">
          {SECTION_ITEMS.map((l) => {
            const on = active === l.section;
            return (
              <li key={l.href} className="shrink-0">
                <a
                  href={l.href}
                  aria-current={on ? "true" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold whitespace-nowrap transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 ${on ? "border-[#00DCEB] bg-[#00DCEB]/15 text-white" : "border-white/20 bg-white/5 text-[#C9D6EA]"} ${FOCUS_DARK}`}
                >
                  {l.label}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
