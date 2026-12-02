"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "#solucion", label: "Solución" },
  { href: "#tecnologia", label: "Tecnología" },
  { href: "#impacto", label: "Impacto" },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);

  // Cerrar el menú móvil con Escape o al pasar a escritorio.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const mq = window.matchMedia("(min-width: 768px)");
    const onMq = () => mq.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [open]);

  return (
    <header
      className="sticky top-0 z-40 border-b border-line bg-white/95 supports-[backdrop-filter]:bg-white/85 supports-[backdrop-filter]:backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <nav
        aria-label="Principal"
        className="mx-auto grid h-[72px] max-w-[1200px] grid-cols-[auto_1fr_auto] items-center gap-4 px-4 sm:px-6"
      >
        <Link href="/" aria-label="Pulso IA, inicio" className="rounded-[8px]">
          <PulseLogo variant="light" />
        </Link>

        <ul className="hidden items-center justify-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className="inline-flex min-h-[44px] items-center rounded-[8px] px-4 text-[15px] font-medium text-ink-muted transition-colors duration-200 hover:bg-surface hover:text-ink"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="col-start-3 flex items-center gap-2">
          <Link
            href="/dashboard"
            className="hidden min-h-[44px] items-center rounded-[8px] border border-line bg-white px-4 text-[15px] font-semibold text-ink transition-colors duration-200 hover:border-line-strong hover:bg-surface sm:inline-flex"
          >
            Ver demo →
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="menu-movil"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex size-11 items-center justify-center rounded-[8px] border border-line bg-white text-ink transition-colors duration-200 hover:bg-surface md:hidden"
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      <div
        id="menu-movil"
        hidden={!open}
        className={cn("border-t border-line bg-white px-4 pt-2 pb-4 md:hidden")}
      >
        <ul className="flex flex-col">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                onClick={() => setOpen(false)}
                className="flex min-h-[48px] items-center rounded-[8px] px-3 text-base font-medium text-ink hover:bg-surface"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <Link
          href="/dashboard"
          className="mt-2 flex min-h-[48px] items-center justify-center rounded-[8px] bg-brand-blue text-base font-semibold text-white hover:bg-blue-hover"
        >
          Ver demo →
        </Link>
      </div>
    </header>
  );
}
