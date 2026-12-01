"use client";

import { useEffect, useRef, type ElementType, type HTMLAttributes, type ReactNode } from "react";

const ITEMS = ".sr, .sr-scale";

/**
 * Coreografía de entrada al hacer scroll para todo lo que contiene.
 * Un solo IntersectionObserver vigila cada `.sr` (sube 18 px) y `.sr-scale` (escala 0.97) por separado,
 * así una columna apilada en móvil entra cuando llega a pantalla y no antes. El retraso escalonado
 * viene de `--sr-d` (helper `revealDelay`). Solo opacity + transform; estilos en globals.css (`.sr`).
 *
 * Sin JS el contenido queda visible: el estado oculto solo existe con `data-sr="on"`, que se activa al montar.
 * Lo que ya está en pantalla (o por encima) al montar se marca visible en el mismo frame: nunca parpadea.
 */
export function ScrollReveal({
  as: Tag = "div",
  children,
  ...rest
}: { as?: ElementType; children: ReactNode } & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>(ITEMS));
    const show = (el: Element) => el.setAttribute("data-sr-in", "");

    if (typeof IntersectionObserver === "undefined") {
      items.forEach(show);
      return;
    }

    const limit = window.innerHeight * 0.92;
    const pending = items.filter((el) => {
      if (el.getBoundingClientRect().top < limit) {
        show(el);
        return false;
      }
      return true;
    });
    root.setAttribute("data-sr", "on");

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          show(entry.target);
          io.unobserve(entry.target);
        }
      },
      // El margen superior enorme cuenta como "visto" todo lo que ya quedó por encima de la pantalla:
      // un salto por ancla o un scroll muy rápido nunca deja tarjetas ocultas a medio camino.
      // Sin margen inferior: lo último de la página (barra legal) también llega a revelarse.
      { threshold: 0.15, rootMargin: "100000px 0px 0px 0px" },
    );
    pending.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <Tag ref={ref} {...rest}>
      {children}
    </Tag>
  );
}
