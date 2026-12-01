"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Se vuelve `true` la primera vez que el elemento entra en pantalla y se queda así (reveal de una sola vez).
 * Sin IntersectionObserver (navegadores muy antiguos) muestra el contenido de inmediato.
 */
export function useInView<T extends Element>(options: { threshold?: number; rootMargin?: string } = {}) {
  const { threshold = 0.3, rootMargin = "0px 0px -8% 0px" } = options;
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- respaldo único sin observer
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold, rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, rootMargin]);

  return [ref, inView] as const;
}
