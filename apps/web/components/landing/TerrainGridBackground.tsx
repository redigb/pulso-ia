"use client";

import { useEffect, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Fog,
  LineBasicMaterial,
  LineSegments,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import { clamp, lerp, rgbString, sampleScrollTheme, smoothstep } from "@/lib/scroll-theme";

/** Terreno: tamaño en unidades de mundo y resolución de la cuadrícula. */
const WIDTH = 150;
const DEPTH = 130;
const SEG_X = 110;
const SEG_Z = 90;
const SMOOTHING = 0.085;

/** Cámara en scroll 0 → 1: baja y se acerca sobre la malla para ganar profundidad. */
const CAM_FROM = { y: 7.5, z: 26, lookY: -1, lookZ: -24 };
const CAM_TO = { y: 4.2, z: 17, lookY: -2.4, lookZ: -14 };

const CSS_VARS = ["--pulse-bg", "--pulse-fg", "--pulse-fg-muted", "--pulse-accent-text", "--pulse-surface-border"];

const computeTargetProgress = () => {
  const doc = document.documentElement;
  const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
  return clamp(window.scrollY / maxScroll);
};

/**
 * Índices de líneas de la cuadrícula (solo aristas horizontales y verticales,
 * sin las diagonales que dibuja `wireframe: true` sobre triángulos).
 */
function gridIndex(cols: number, rows: number) {
  const vx = cols + 1;
  const edges = rows * vx + cols * (rows + 1);
  const index = new Uint32Array(edges * 2);
  let n = 0;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const i = r * vx + c;
      if (c < cols) {
        index[n++] = i;
        index[n++] = i + 1;
      }
      if (r < rows) {
        index[n++] = i;
        index[n++] = i + vx;
      }
    }
  }
  return index;
}

/**
 * Fondo de la landing: terreno topográfico en cuadrícula 3D (Three.js) a
 * pantalla completa. El color recorre marino → blanco con el 100% del scroll,
 * la malla invierte su tinta de blanco/cian a marino/azul y la cámara desciende.
 * Publica la tinta legible del texto como variables CSS en :root.
 */
export function TerrainGridBackground() {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const root = document.documentElement;
    const written: Record<string, string> = {};
    const setVar = (name: string, value: string) => {
      if (written[name] !== value) {
        written[name] = value;
        root.style.setProperty(name, value);
      }
    };

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    } catch {
      // Sin WebGL: queda el color de fondo del contenedor y la tinta por defecto.
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.display = "block";
    wrap.appendChild(renderer.domElement);

    const scene = new Scene();
    const bgColor = new Color("#101F50");
    scene.background = bgColor;
    scene.fog = new Fog(bgColor, 22, 105);

    const camera = new PerspectiveCamera(52, 1, 0.1, 200);

    // Geometría: posiciones del PlaneGeometry, aristas propias en LineSegments.
    const plane = new PlaneGeometry(WIDTH, DEPTH, SEG_X, SEG_Z);
    plane.rotateX(-Math.PI / 2);
    const base = (plane.getAttribute("position").array as Float32Array).slice();
    plane.dispose();

    const count = base.length / 3;
    const positions = new Float32Array(base);
    const colors = new Float32Array(count * 3);
    const geometry = new BufferGeometry();
    const posAttr = new BufferAttribute(positions, 3);
    const colAttr = new BufferAttribute(colors, 3);
    geometry.setAttribute("position", posAttr);
    geometry.setAttribute("color", colAttr);
    geometry.setIndex(new BufferAttribute(gridIndex(SEG_X, SEG_Z), 1));

    const material = new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, fog: true });
    const terrain = new LineSegments(geometry, material);
    terrain.frustumCulled = false;
    scene.add(terrain);

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = motionQuery.matches;
    let targetProgress = computeTargetProgress();
    let progress = targetProgress;
    let lastDrawnProgress = -1;
    let raf = 0;
    const start = performance.now();

    const lineColor = new Color();
    const accentColor = new Color();

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h, true);
      camera.aspect = w / h;
      // En retrato se abre el campo para que el horizonte siga cubriendo el ancho.
      camera.fov = w / h < 0.9 ? 68 : 52;
      camera.updateProjectionMatrix();
      targetProgress = computeTargetProgress();
      lastDrawnProgress = -1;
    };

    const draw = (time: number) => {
      const p = progress;
      const theme = sampleScrollTheme(p);
      const bg = rgbString(theme.bg);

      wrap.style.backgroundColor = bg;
      setVar("--pulse-bg", bg);
      setVar("--pulse-fg", theme.fg);
      setVar("--pulse-fg-muted", theme.fgMuted);
      setVar("--pulse-accent-text", theme.accentText);
      setVar("--pulse-surface-border", theme.surfaceBorder);

      bgColor.setRGB(theme.bg.r / 255, theme.bg.g / 255, theme.bg.b / 255, "srgb");
      lineColor.setRGB(theme.waveBase.r / 255, theme.waveBase.g / 255, theme.waveBase.b / 255, "srgb");
      accentColor.setRGB(theme.waveAccent.r / 255, theme.waveAccent.g / 255, theme.waveAccent.b / 255, "srgb");
      // Sobre marino la malla brilla; sobre blanco baja para quedar como textura.
      material.opacity = lerp(0.62, 0.32, smoothstep(0.3, 1, p));

      // Cámara: desciende y se acerca con el scroll.
      const e = smoothstep(0, 1, p);
      camera.position.set(0, lerp(CAM_FROM.y, CAM_TO.y, e), lerp(CAM_FROM.z, CAM_TO.z, e));
      camera.lookAt(0, lerp(CAM_FROM.lookY, CAM_TO.lookY, e), lerp(CAM_FROM.lookZ, CAM_TO.lookZ, e));

      const t = time;
      const swell = 1 + 0.25 * Math.sin(p * Math.PI);
      // Frente de señal: una banda que viaja del horizonte hacia la cámara.
      const half = DEPTH / 2;
      const front = time > 0 ? -half - 20 + ((t * 9) % (DEPTH + 40)) : 1e6;
      const lr = lineColor.r, lg = lineColor.g, lb = lineColor.b;
      const ar = accentColor.r, ag = accentColor.g, ab = accentColor.b;
      const br = bgColor.r, bgG = bgColor.g, bb = bgColor.b;

      for (let i = 0; i < count; i++) {
        const k = i * 3;
        const x = base[k];
        const z = base[k + 2];
        const d = (z - front) / 3.2;
        const pulse = Math.exp(-d * d);
        const y =
          Math.sin(x * 0.11 + t * 0.55) * Math.cos(z * 0.09 + t * 0.35) * 1.7 * swell +
          Math.sin((x + z) * 0.19 - t * 0.85) * 0.45 +
          Math.sin(x * 0.045 - z * 0.06 + t * 0.28) * 2.3 * swell +
          pulse * 0.9 -
          3;
        positions[k + 1] = y;
        // Las crestas toman algo de acento; el frente de señal, por completo.
        const mix = Math.min(1, pulse * 0.95 + smoothstep(0.6, 3.4, y + 3) * 0.35);
        // Las filas cercanas a la cámara se funden con el fondo: el texto queda limpio
        // y el brillo se concentra hacia el horizonte.
        const keep = 1 - smoothstep(-32, 14, z) * 0.8;
        colors[k] = br + (lr + (ar - lr) * mix - br) * keep;
        colors[k + 1] = bgG + (lg + (ag - lg) * mix - bgG) * keep;
        colors[k + 2] = bb + (lb + (ab - lb) * mix - bb) * keep;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      renderer.render(scene, camera);
      lastDrawnProgress = p;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const delta = targetProgress - progress;
      progress = Math.abs(delta) < 0.0002 ? targetProgress : progress + delta * SMOOTHING;
      // Movimiento reducido: terreno quieto; solo se redibuja si cambia el color o la cámara.
      if (reduceMotion) {
        if (progress !== lastDrawnProgress) draw(0);
        return;
      }
      draw((now - start) / 1000);
    };

    const onScroll = () => {
      targetProgress = computeTargetProgress();
    };
    const onMotionChange = () => {
      reduceMotion = motionQuery.matches;
      lastDrawnProgress = -1;
    };

    resize();
    draw(0);
    raf = requestAnimationFrame(frame);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    motionQuery.addEventListener("change", onMotionChange);
    const observer = new ResizeObserver(onScroll);
    observer.observe(document.body);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      motionQuery.removeEventListener("change", onMotionChange);
      observer.disconnect();
      scene.remove(terrain);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      for (const name of CSS_VARS) root.style.removeProperty(name);
    };
  }, []);

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
      style={{ backgroundColor: "#101F50" }}
    />
  );
}
