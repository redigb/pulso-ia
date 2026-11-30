"use client";

import type { ReactNode } from "react";
import { useInView } from "./useInView";

/**
 * Lista ordenada con entrada escalonada al hacer scroll.
 * Cada hijo directo `.reveal-item` sube 16 px → 0 con opacidad, separados por `--reveal-i` (ver globals.css).
 */
export function RevealList({ className, children }: { className?: string; children: ReactNode }) {
  const [ref, inView] = useInView<HTMLOListElement>({ threshold: 0.2 });
  return (
    <ol ref={ref} data-reveal={inView ? "in" : "pending"} className={className}>
      {children}
    </ol>
  );
}
