"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { CTA_YELLOW, EASE, FOCUS_DARK } from "./bentoTokens";

const LINKS = [
  { href: "#evidencia", label: "Evidencia" },
  { href: "#capacidades", label: "Capacidades" },
  { href: "#flujo", label: "Flujo" },
  { href: "#impacto", label: "Impacto" },
];

/**
 * Barra Midnight Navy con blur que solo existe fuera de la portada: desciende al pasar el 85 % del
 * viewport (280 ms, solo transform + opacity) y se retira algo más rápido al volver a la portada.
 */
export function FloatingNav() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setVisible(window.scrollY > window.innerHeight * 0.85);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const toTop = (e: React.MouseEvent) => {
    e.preventDefault();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <header
      inert={!visible}
      className={[
        "fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+1rem)] z-50 px-4 sm:px-6 lg:px-8",
        `transition-[transform,opacity] ${EASE} motion-reduce:translate-y-0 motion-reduce:transition-opacity`,
        visible
          ? "pointer-events-auto translate-y-0 opacity-100 duration-[280ms]"
          : "pointer-events-none -translate-y-full opacity-0 duration-200",
      ].join(" ")}
    >
      <nav
        aria-label="Secciones"
        className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-6 rounded-2xl border border-white/15 bg-[#101F50]/85 px-3 shadow-[0_8px_24px_-8px_rgba(16,31,80,0.45)] backdrop-blur-xl sm:px-5 md:h-16"
      >
        <a href="#top" onClick={toTop} aria-label="PULSE AI, volver al inicio" className={`shrink-0 rounded-lg ${FOCUS_DARK}`}>
          <PulseLogo variant="dark" className="whitespace-nowrap" />
        </a>

        <ul className="hidden items-center gap-7 md:flex">
          {LINKS.map((l) => (
            <li key={l.href} className="shrink-0">
              <a
                href={l.href}
                className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-md text-sm font-medium text-white/80 underline decoration-transparent decoration-[1.5px] underline-offset-[6px] transition-[color,text-decoration-color] duration-150 ${EASE} hover:text-white hover:decoration-[#00DCEB] ${FOCUS_DARK}`}
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <Link href="/dashboard" className={`${CTA_YELLOW} ${FOCUS_DARK} min-h-10 shrink-0 px-4 text-xs sm:text-sm`}>
          Abrir Panel Operativo
          <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
        </Link>
      </nav>
    </header>
  );
}
