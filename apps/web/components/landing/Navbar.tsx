"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { PulseLogo } from "@/components/brand/PulseLogo";

const LINKS = [
  { href: "#solucion", label: "Solución" },
  { href: "#tecnologia", label: "Tecnología" },
  { href: "#impacto", label: "Impacto" },
];

/** Barra flotante en vidrio: su tinta y superficie siguen las variables que escribe la página con el scroll. */
export function Navbar() {
  const [open, setOpen] = useState(false);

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
      className={[
        "fixed left-1/2 z-50 -translate-x-1/2",
        "top-[calc(env(safe-area-inset-top,0px)+1rem)]",
        "w-[calc(100%-2rem)] max-w-6xl rounded-2xl",
        "backdrop-blur-xl backdrop-saturate-150",
        "border transition-[background-color,border-color,box-shadow] duration-500",
        "ease-[cubic-bezier(0.22,1,0.36,1)]",
        "border-(--glass-border) bg-(--nav-glass-bg)",
        "shadow-[0_8px_32px_-8px_rgba(2,8,28,0.45),inset_0_1px_0_0_var(--glass-specular)]",
      ].join(" ")}
    >
      <nav aria-label="Principal" className="flex h-[60px] items-center justify-between gap-4 pr-2.5 pl-4 sm:pl-5">
        <Link href="/" aria-label="PULSE AI, inicio" className="rounded-[8px]">
          <PulseLogo variant="dark" className="ink-on-dark" />
          <PulseLogo variant="light" className="ink-on-light" />
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="nav-link">
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <Link href="/dashboard" className="btn-press btn-cyan hidden min-h-[42px] px-4 text-[15px] sm:inline-flex">
            Ver demo
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="menu-movil"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setOpen((o) => !o)}
            className="btn-press inline-flex size-11 items-center justify-center rounded-xl border border-(--glass-border) bg-(--chip-bg) text-(--fg-primary) md:hidden"
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      <div id="menu-movil" hidden={!open} className="border-t border-(--glass-border) px-3 pt-2 pb-3 md:hidden">
        <ul className="flex flex-col">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} onClick={() => setOpen(false)} className="nav-link flex min-h-[48px] w-full text-base">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <Link href="/dashboard" className="btn-press btn-cyan mt-2 flex min-h-[48px] w-full text-base">
          Ver demo
        </Link>
      </div>
    </header>
  );
}
