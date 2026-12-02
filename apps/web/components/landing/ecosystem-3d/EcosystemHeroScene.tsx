"use client";

import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import * as THREE from "three";
import { createEcosystem } from "./animation/sceneAnimator";
import { AgenteIACard } from "./AgenteIACard";
import { RENDER } from "./core/constants";

type Props = {
  /** Sección hero: fuera de viewport, el loop se detiene por completo. */
  heroRef: RefObject<HTMLElement | null>;
  /** Progreso global de scroll (0 → 1) escrito por la página sin re-render. */
  scrollProgressRef: { current: number };
};

function probeWebGl() {
  try {
    const probe = document.createElement("canvas");
    const gl = (probe.getContext("webgl2") ?? probe.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { supported: false, software: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { supported: true, software: /SwiftShader|llvmpipe|softpipe/i.test(name) };
  } catch {
    return { supported: false, software: false };
  }
}

/** Fotograma estático legible para movimiento reducido: auto antes del cruce, scout en la curva alta. */
const STATIC_T = 1.6;

export function EcosystemHeroScene({ heroRef, scrollProgressRef }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    const hero = heroRef.current;
    if (!mount || !hero) return;

    const { supported, software } = probeWebGl();
    if (!supported) {
      mount.dataset.webgl = "unsupported";
      return;
    }
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    const renderer = new THREE.WebGLRenderer({
      antialias: !software,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = RENDER.exposure;
    renderer.setPixelRatio(software ? 1 : Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
    renderer.shadowMap.enabled = !software;
    // three r187 retiró PCFSoftShadowMap: PCFShadowMap ya filtra suave.
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = renderer.domElement;
    canvas.className = "ecosystem-canvas";
    canvas.setAttribute("aria-hidden", "true");
    mount.prepend(canvas);

    const eco = createEcosystem(renderer, { software, reduceMotion });

    const timer = new THREE.Timer();
    timer.connect(document);
    let t = 0;
    let rafId = 0;
    let running = false;
    let shown = false;
    const reveal = () => {
      if (shown) return;
      shown = true;
      canvas.dataset.ready = "true";
    };

    const renderStatic = () => {
      eco.renderStatic(STATIC_T);
      reveal();
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      timer.update(now);
      // Delta acotado: volver de otra pestaña no teletransporta a los autos.
      const dt = Math.min(timer.getDelta(), 0.05);
      t += dt;
      eco.tick(t, dt, scrollProgressRef.current, finePointer);
      reveal();
    };
    const start = () => {
      if (running || reduceMotion) return;
      running = true;
      timer.reset();
      rafId = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
    };

    const resize = () => {
      eco.resize(mount.clientWidth, mount.clientHeight);
      if (reduceMotion) renderStatic();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    /* Puntero: coordenadas relativas al lienzo; el hover solo cuenta dentro de él. */
    const onPointerMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;
      const y = -((e.clientY - r.top) / r.height) * 2 + 1;
      const inside = e.target === mount || e.target === canvas;
      eco.setPointer(x, y, inside);
      if (reduceMotion) {
        const before = eco.getHovered();
        if (eco.castHover() !== before) renderStatic();
      }
      mount.style.cursor = eco.getHovered() >= 0 ? "pointer" : "";
    };
    const onPointerLeave = () => {
      eco.setPointer(0, 0, false);
      mount.style.cursor = "";
      if (reduceMotion) {
        eco.castHover();
        renderStatic();
      }
    };
    // Un bloque de la torre lleva a la explicación de cada capacidad.
    const onClick = () => {
      if (eco.getHovered() < 0) return;
      document.getElementById("solucion")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    };
    if (finePointer) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      mount.addEventListener("pointerleave", onPointerLeave);
      mount.addEventListener("click", onClick);
    }

    // Las etiquetas 3D usan Inter: se redibujan cuando la fuente termina de cargar.
    let alive = true;
    document.fonts?.ready.then(() => {
      if (!alive) return;
      eco.redrawLabels();
      if (reduceMotion) renderStatic();
    });

    /* Pausa total fuera del hero: 0 % GPU mientras se leen las secciones blancas. */
    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()), { threshold: 0 });
    io.observe(hero);
    if (reduceMotion) renderStatic();
    else start();

    return () => {
      alive = false;
      stop();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      mount.removeEventListener("pointerleave", onPointerLeave);
      mount.removeEventListener("click", onClick);
      timer.dispose();
      eco.dispose();
    };
  }, [heroRef, scrollProgressRef]);

  return (
    <>
      <div
        ref={mountRef}
        role="img"
        aria-label="Diorama de Pulso IA: un auto con ubicación GPS recorre una autopista, una plataforma de monitoreo envía datos al cruce y una torre muestra las capas Detección, Puntuación, Cumplimiento, Fraude y Riesgo."
        className="ecosystem-layer absolute inset-x-0 bottom-0 h-[62svh] lg:inset-0 lg:h-auto"
      />
      <div className="pointer-events-none absolute right-4 bottom-8 z-20 hidden sm:block lg:right-10 lg:bottom-12">
        <AgenteIACard />
      </div>
    </>
  );
}

export default EcosystemHeroScene;
