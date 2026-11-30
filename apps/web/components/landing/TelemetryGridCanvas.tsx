"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { cn } from "@/lib/utils";

/**
 * Fondo ambiental: red de nodos y trazos de telemetría en perspectiva, con un
 * frente de señal que barre la grilla de izquierda a derecha. Todo el movimiento
 * vive en los shaders (un uniform de tiempo por frame): cero re-renders de React.
 *
 * - "light": opacidad 8–18 % sobre blanco para preservar contraste AA del texto.
 * - "dark": más presente sobre Midnight Navy.
 */

type Tone = "light" | "dark";

const TONES: Record<
  Tone,
  { a: number; b: number; line: number; pointOpacity: number; lineOpacity: number; size: number }
> = {
  light: { a: 0x0069d9, b: 0x00dceb, line: 0x0069d9, pointOpacity: 0.18, lineOpacity: 0.08, size: 2.2 },
  dark: { a: 0xb8c7e0, b: 0x00dceb, line: 0x00dceb, pointOpacity: 0.5, lineOpacity: 0.14, size: 2.4 },
};

const COLS = 64;
const ROWS = 36;

const DISPLACE = /* glsl */ `
  uniform float uTime;
  float wave(vec2 p, float t) {
    return sin(p.x * 0.32 + t * 0.55) * cos(p.y * 0.38 + t * 0.4) * 0.55
         + sin((p.x + p.y) * 0.18 - t * 0.3) * 0.35;
  }
  // Frente de señal que recorre la grilla de izquierda a derecha.
  float band(vec2 p, float t) {
    float span = ${(COLS + 16).toFixed(1)};
    float x = mod(t * 4.2, span) - span * 0.5;
    float d = (p.x - x + sin(p.y * 0.35) * 1.6) / 2.4;
    return exp(-d * d);
  }
`;

const POINT_VERT = /* glsl */ `
  ${DISPLACE}
  uniform float uPx;
  uniform float uSize;
  attribute float aSeed;
  varying float vSeed;
  varying float vGlow;
  void main() {
    vec3 pos = position;
    pos.z += wave(pos.xy, uTime);
    vGlow = band(pos.xy, uTime);
    vSeed = aSeed;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPx * (1.0 + vGlow * 1.3) * (16.0 / -mv.z);
  }
`;

const POINT_FRAG = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;
  varying float vSeed;
  varying float vGlow;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.12, d);
    vec3 col = mix(uColorA, uColorB, max(step(0.84, vSeed), vGlow));
    gl_FragColor = vec4(col, a * uOpacity * (0.6 + vGlow * 0.9));
  }
`;

const LINE_VERT = /* glsl */ `
  ${DISPLACE}
  varying float vGlow;
  void main() {
    vec3 pos = position;
    pos.z += wave(pos.xy, uTime);
    vGlow = band(pos.xy, uTime);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const LINE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uGlowColor;
  uniform float uOpacity;
  varying float vGlow;
  void main() {
    gl_FragColor = vec4(mix(uColor, uGlowColor, vGlow), uOpacity * (1.0 + vGlow * 2.2));
  }
`;

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildGrid() {
  const rand = seeded(20261129);
  const points = new Float32Array(COLS * ROWS * 3);
  const seeds = new Float32Array(COLS * ROWS);
  const at = (c: number, r: number) => [c - (COLS - 1) / 2, r - (ROWS - 1) / 2, 0] as const;

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      points.set(at(c, r), i * 3);
      seeds[i] = rand();
    }
  }

  // Trazos: vecinos horizontales en todas las filas, verticales cada dos columnas.
  const segs: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (c < COLS - 1) segs.push(...at(c, r), ...at(c + 1, r));
      if (r < ROWS - 1 && c % 2 === 0) segs.push(...at(c, r), ...at(c, r + 1));
    }
  }
  return { points, seeds, lines: new Float32Array(segs) };
}

export function TelemetryGridCanvas({ tone = "light", className }: { tone?: Tone; className?: string }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    } catch {
      return; // Sin WebGL: queda la grilla CSS de respaldo del contenedor.
    }

    const palette = TONES[tone];
    const px = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(px);
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    camera.position.set(0, 0, 24);

    const grid = buildGrid();
    const time = { value: 0 };

    const pointGeo = new THREE.BufferGeometry();
    pointGeo.setAttribute("position", new THREE.BufferAttribute(grid.points, 3));
    pointGeo.setAttribute("aSeed", new THREE.BufferAttribute(grid.seeds, 1));
    const pointMat = new THREE.ShaderMaterial({
      vertexShader: POINT_VERT,
      fragmentShader: POINT_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: time,
        uPx: { value: px },
        uSize: { value: palette.size },
        uColorA: { value: new THREE.Color(palette.a) },
        uColorB: { value: new THREE.Color(palette.b) },
        uOpacity: { value: palette.pointOpacity },
      },
    });

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(grid.lines, 3));
    const lineMat = new THREE.ShaderMaterial({
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: time,
        uColor: { value: new THREE.Color(palette.line) },
        uGlowColor: { value: new THREE.Color(palette.b) },
        uOpacity: { value: palette.lineOpacity },
      },
    });

    const field = new THREE.Group();
    field.add(new THREE.LineSegments(lineGeo, lineMat), new THREE.Points(pointGeo, pointMat));
    field.rotation.x = -1.02;
    field.position.y = -1.5;
    scene.add(field);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // En pantallas estrechas acercamos la cámara para que la grilla no se vea diminuta.
      camera.position.z = w / h < 1 ? 17 : 24;
      camera.updateProjectionMatrix();
    };
    resize();

    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let visible = true;
    let last = performance.now();

    const draw = () => renderer.render(scene, camera);
    const frame = (now: number) => {
      time.value += Math.min(now - last, 64) / 1000;
      last = now;
      draw();
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (raf || reduceQuery.matches || !visible || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const sync = () => {
      if (reduceQuery.matches) {
        stop();
        time.value = 3.2; // fotograma fijo y legible
        draw();
      } else if (!visible || document.hidden) {
        stop();
      } else {
        start();
      }
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (!raf) draw();
    });
    ro.observe(host);

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(host);

    document.addEventListener("visibilitychange", sync);
    reduceQuery.addEventListener("change", sync);
    sync();

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduceQuery.removeEventListener("change", sync);
      pointGeo.dispose();
      lineGeo.dispose();
      pointMat.dispose();
      lineMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, [tone]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    />
  );
}
