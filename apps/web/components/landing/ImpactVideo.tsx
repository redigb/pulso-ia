"use client";

import { useEffect, useRef } from "react";

/**
 * Video ambiental de 03 · El Impacto: bucle silencioso y decorativo.
 * Con `prefers-reduced-motion` se detiene en su primer cuadro (queda como imagen fija).
 */
export function ImpactVideo() {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (mq.matches) video.pause();
      else void video.play().catch(() => {});
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <video
      ref={ref}
      src="/impact-driver.mp4"
      autoPlay
      loop
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      className="w-full h-full object-cover"
    />
  );
}
