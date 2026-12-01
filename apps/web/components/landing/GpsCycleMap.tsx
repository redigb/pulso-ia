"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";
import { PX_FOCUS_DARK, PX_PRESS } from "./bentoTokens";

/**
 * Telemetría en mapa urbano: un vehículo de la flota recorre su ciclo de cuota (día 1 → día 30) sobre una
 * avenida real del mapa. El avance del auto gobierna el HUD y la línea de tiempo inferior.
 *
 * Rendimiento: la geometría de la ruta se muestrea una vez en el módulo (sin DOM, apto para SSR) y el bucle rAF
 * escribe atributos directamente en el SVG. React solo re-renderiza cuando cambia el día entero o el tramo.
 */

/* ───────────── Geometría ───────────── */

const W = 800;
const H = 400;
type Pt = readonly [number, number];
type Seg = readonly [Pt, Pt, Pt, Pt];

/** Avenida principal: entra abajo a la izquierda, cruza el río y sube hacia el noreste. */
const SEGS: readonly Seg[] = [
  [[18, 356], [130, 356], [196, 300], [272, 290]],
  [[272, 290], [350, 280], [392, 320], [470, 302]],
  [[470, 302], [556, 282], [552, 204], [618, 172]],
  [[618, 172], [670, 146], [688, 104], [748, 88]],
];
const ROUTE_D =
  `M${SEGS[0][0].join(" ")} ` + SEGS.map((s) => `C${s[1].join(" ")} ${s[2].join(" ")} ${s[3].join(" ")}`).join(" ");

const bez = (s: Seg, t: number): Pt => {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * s[0][0] + b * s[1][0] + c * s[2][0] + d * s[3][0], a * s[0][1] + b * s[1][1] + c * s[2][1] + d * s[3][1]];
};

/** Tabla de búsqueda por longitud de arco: posición uniforme a lo largo de la curva. */
const LUT: { x: number; y: number; l: number }[] = (() => {
  const out: { x: number; y: number; l: number }[] = [];
  let l = 0;
  let prev: Pt | null = null;
  for (const s of SEGS) {
    for (let i = prev ? 1 : 0; i <= 80; i++) {
      const p = bez(s, i / 80);
      if (prev) l += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      out.push({ x: p[0], y: p[1], l });
      prev = p;
    }
  }
  return out;
})();
const TOTAL = LUT[LUT.length - 1].l;

function pointAtLen(l: number) {
  const target = Math.max(0, Math.min(TOTAL, l));
  let lo = 0, hi = LUT.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (LUT[mid].l < target) lo = mid;
    else hi = mid;
  }
  const a = LUT[lo], b = LUT[hi];
  const k = b.l === a.l ? 0 : (target - a.l) / (b.l - a.l);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/** Día del ciclo (1–30) → fracción de la ruta. */
const frac = (day: number) => (Math.max(1, Math.min(30, day)) - 1) / 29;

/** Posición y rumbo (tangente exacta) del vehículo en un día dado. */
function poseAt(day: number) {
  const l = frac(day) * TOTAL;
  const p = pointAtLen(l);
  const a = pointAtLen(l - 3);
  const b = pointAtLen(l + 3);
  return { x: p.x, y: p.y, deg: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
}
const carTransform = (day: number) => {
  const p = poseAt(day);
  return `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)}) rotate(${p.deg.toFixed(2)})`;
};

/* ───────────── Ciclo de cuota ───────────── */

const CYAN = "#00DCEB";
const YELLOW = "#FFD000";
const MINT = "#3DEBB8";

type Phase = 0 | 1 | 2;
const phaseOf = (day: number): Phase => (day < 15 ? 0 : day < 23 ? 1 : 2);

const PHASES = [
  { badge: "Operación normal", line: "Flota activa · 142 km/día · Pago al día", tone: CYAN, range: "Día 1 – 14" },
  {
    badge: "Ventana preventiva 14d",
    line: "Caída de movilidad −42% · Alerta temprana activada (14 días antes)",
    tone: YELLOW,
    range: "Día 15 – 22",
  },
  {
    badge: "Mora evitada",
    line: "Acuerdo preventivo registrado · Cuota protegida antes del vencimiento",
    tone: MINT,
    range: "Día 23 – 30",
  },
] as const;

const STOPS = [
  { day: 1, label: "Día 1", sub: "Inicio", align: "start" },
  { day: 16, label: "Día 16", sub: "Intervención", align: "center" },
  { day: 30, label: "Día 30", sub: "Vence", align: "end" },
] as const;

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
/** Días por segundo: crucero, frenada dentro de la ventana preventiva y recuperación tras el acuerdo. */
const speedAt = (d: number) => {
  const slow = smooth(14, 15.4, d) * (1 - smooth(22.2, 23.4, d));
  const base = d < 18 ? 2.8 : 2.3;
  return base + (1.15 - base) * slow;
};
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ───────────── Ciudad (estática, generada una sola vez) ───────────── */

const XS = [0, 74, 152, 226, 300, 386, 460, 538, 614, 696, 800];
const YS = [0, 60, 126, 192, 256, 324, 400];

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const BLOCKS: { x: number; y: number; w: number; h: number }[] = [];
const BUILDINGS: { x: number; y: number; w: number; h: number; o: number }[] = [];
(() => {
  const r = seeded(11);
  for (let i = 0; i < XS.length - 1; i++) {
    for (let j = 0; j < YS.length - 1; j++) {
      const x0 = XS[i] + 5, x1 = XS[i + 1] - 5, y0 = YS[j] + 5, y1 = YS[j + 1] - 5;
      BLOCKS.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      const cols = x1 - x0 > 70 ? 3 : 2;
      const rows = 2;
      const g = 3, pad = 4;
      const cw = (x1 - x0 - pad * 2 - g * (cols - 1)) / cols;
      const ch = (y1 - y0 - pad * 2 - g * (rows - 1)) / rows;
      for (let c = 0; c < cols; c++) {
        for (let k = 0; k < rows; k++) {
          if (r() < 0.14) continue; // patio interior
          const shrinkW = r() < 0.3 ? cw * 0.35 * r() : 0;
          const shrinkH = r() < 0.3 ? ch * 0.35 * r() : 0;
          BUILDINGS.push({
            x: x0 + pad + c * (cw + g),
            y: y0 + pad + k * (ch + g),
            w: cw - shrinkW,
            h: ch - shrinkH,
            o: 0.35 + r() * 0.65,
          });
        }
      }
    }
  }
})();

const TREES: { x: number; y: number; r: number }[] = (() => {
  const r = seeded(5);
  const out: { x: number; y: number; r: number }[] = [];
  for (let n = 0; n < 46; n++) {
    const x = 600 + r() * 180;
    const y = 262 + r() * 124;
    // Solo dentro del óvalo del parque.
    if (((x - 690) / 92) ** 2 + ((y - 326) / 62) ** 2 < 0.8) out.push({ x, y, r: 2.4 + r() * 3.2 });
  }
  return out;
})();

const RIVER_D = "M246 -20 C 300 90, 248 196, 330 270 S 392 372, 418 430";
const PARK_D = "M604 300 C 600 268, 652 258, 704 262 S 790 282, 786 330 S 744 392, 690 390 S 608 360, 604 300 Z";

/** Lecturas GPS: densas mientras la flota opera normal, espaciadas cuando cae la movilidad. */
const PINGS = [3, 5, 7, 9, 11, 13, 18, 21, 26].map((d) => {
  const p = poseAt(d);
  return { d, x: p.x, y: p.y, deg: p.deg };
});
const START = poseAt(1);
const ALERT = poseAt(16);
const DUE = poseAt(30);

/** La capa urbana nunca cambia: se crea una vez y React no la vuelve a comparar. */
const CITY = (
  <g aria-hidden="true">
    <rect width={W} height={H} fill="#0B163A" />
    {/* Avenidas secundarias */}
    <g stroke="#14265C" strokeWidth="10">
      {XS.slice(1, -1).map((x) => (
        <line key={`v${x}`} x1={x} y1={0} x2={x} y2={H} />
      ))}
      {YS.slice(1, -1).map((y) => (
        <line key={`h${y}`} x1={0} y1={y} x2={W} y2={y} />
      ))}
    </g>
    {/* Manzanas y huellas de edificios */}
    <g fill="#0E1B46">
      {BLOCKS.map((b) => (
        <rect key={`${b.x}-${b.y}`} x={b.x} y={b.y} width={b.w} height={b.h} rx="3" />
      ))}
    </g>
    <g fill="#16295F">
      {BUILDINGS.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="1.5" fillOpacity={b.o} />
      ))}
    </g>
    {/* Diagonal secundaria */}
    <path d="M0 214 L 260 150 L 800 22" fill="none" stroke="#14265C" strokeWidth="9" />
    <path d="M0 214 L 260 150 L 800 22" fill="none" stroke="#FFFFFF" strokeOpacity="0.05" strokeWidth="1" strokeDasharray="4 6" />

    {/* Río */}
    <path d={RIVER_D} fill="none" stroke="#0A1A45" strokeWidth="40" strokeLinecap="round" />
    <path d={RIVER_D} fill="none" stroke="#0C2865" strokeWidth="30" strokeLinecap="round" />
    <path d={RIVER_D} fill="none" stroke="#0069D9" strokeOpacity="0.22" strokeWidth="18" strokeLinecap="round" />
    <path d={RIVER_D} fill="none" stroke={CYAN} strokeOpacity="0.16" strokeWidth="1" strokeDasharray="10 14" />

    {/* Parque */}
    <path d={PARK_D} fill="#0B2A48" stroke="#00DCEB" strokeOpacity="0.12" strokeWidth="1.5" />
    <path d="M622 352 C 660 330, 700 350, 760 300" fill="none" stroke="#14265C" strokeWidth="3" strokeDasharray="1 4" strokeLinecap="round" />
    <g fill="#0F3A57">
      {TREES.map((t, i) => (
        <circle key={i} cx={t.x} cy={t.y} r={t.r} />
      ))}
    </g>

    {/* Avenida principal: berma, asfalto y eje central */}
    <path d={ROUTE_D} fill="none" stroke="#0A1433" strokeWidth="27" strokeLinecap="round" strokeOpacity="0.8" />
    <path d={ROUTE_D} fill="none" stroke="#25427F" strokeWidth="23" strokeLinecap="round" />
    <path d={ROUTE_D} fill="none" stroke="#182E6B" strokeWidth="19" strokeLinecap="round" />
    <path d={ROUTE_D} fill="none" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="7 7" />

    {/* Rótulos del mapa: solo cuando hay espacio para leerlos */}
    <g className="max-sm:hidden" fill="#8EA3D1" fontSize="11" fontWeight="600" letterSpacing="0.04em">
      <text x="276" y="74" transform="rotate(62 276 74)" fillOpacity="0.55">
        Río
      </text>
      <text x="664" y="372" fillOpacity="0.6">
        Parque
      </text>
      <text x="96" y="344" transform="rotate(-6 96 344)" fillOpacity="0.55">
        Av. Principal
      </text>
    </g>

    {/* Escala y norte */}
    <g className="max-sm:hidden" stroke="#8EA3D1" strokeOpacity="0.6" fill="none">
      <path d="M24 384 v-4 h60 v4" strokeWidth="1.2" />
      <path d="M772 362 l6 -16 l6 16 l-6 -4 z" fill="#8EA3D1" fillOpacity="0.55" stroke="none" />
    </g>
    <g className="max-sm:hidden" fill="#8EA3D1" fillOpacity="0.7" fontSize="10" fontWeight="600">
      <text x="90" y="384">500 m</text>
      <text x="774" y="376">N</text>
    </g>

    {/* Viñeta: concentra la mirada en la ruta */}
    <rect width={W} height={H} fill="url(#gm-vignette)" />
  </g>
);

/* ───────────── Movimiento reducido ───────────── */

const RM = "(prefers-reduced-motion: reduce)";
const subscribeRM = (cb: () => void) => {
  const m = window.matchMedia(RM);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);

/* ───────────── Componente ───────────── */

type Mode =
  | { kind: "drive" }
  | { kind: "hold"; t: number }
  | { kind: "fade"; t: number; reset: boolean }
  | { kind: "tween"; from: number; to: number; t: number; dur: number };

export function GpsCycleMap() {
  const reduced = useReducedMotion();
  /** null = el usuario no ha decidido: reproduce salvo con movimiento reducido. */
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const playing = userPaused === null ? !reduced : !userPaused;

  const [dayInt, setDayInt] = useState(1);
  const [announce, setAnnounce] = useState("");
  const phase = phaseOf(dayInt);
  const info = PHASES[phase];

  const rootRef = useRef<HTMLElement>(null);
  const carRef = useRef<SVGGElement>(null);
  const travelRef = useRef<SVGPathElement>(null);
  const trailRefs = useRef<(SVGPathElement | null)[]>([]);
  const fillRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);

  const dayRef = useRef(1);
  const modeRef = useRef<Mode>({ kind: "drive" });
  const rafRef = useRef(0);
  const visibleRef = useRef(false);
  const playingRef = useRef(playing);
  const dayIntRef = useRef(1);

  /** Escribe la pose del vehículo y el progreso en el DOM, sin pasar por React. */
  const paint = useCallback((day: number, opacity = 1) => {
    const f = frac(day);
    const car = carRef.current;
    if (car) {
      car.setAttribute("transform", carTransform(day));
      car.style.opacity = String(opacity);
    }
    travelRef.current?.setAttribute("stroke-dasharray", `${f} 2`);
    const lens = [0.075, 0.045, 0.02];
    trailRefs.current.forEach((el, i) => {
      if (!el) return;
      el.setAttribute("stroke-dasharray", `${lens[i]} 3`);
      el.setAttribute("stroke-dashoffset", String(-(f - lens[i])));
      el.style.opacity = String(opacity);
    });
    if (fillRef.current) fillRef.current.style.clipPath = `inset(0 ${((1 - f) * 100).toFixed(2)}% 0 0)`;
    if (knobRef.current) knobRef.current.style.transform = `translateX(${(f * 100).toFixed(2)}%)`;
    const di = Math.min(30, Math.max(1, Math.floor(day + 1e-6)));
    if (di !== dayIntRef.current) {
      dayIntRef.current = di;
      setDayInt(di);
    }
  }, []);

  const loopRef = useRef<(now: number) => void>(() => {});
  const lastRef = useRef(0);

  const start = useCallback(() => {
    if (rafRef.current || !visibleRef.current) return;
    lastRef.current = performance.now();
    rafRef.current = requestAnimationFrame((n) => loopRef.current(n));
  }, []);
  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
  }, []);

  useEffect(() => {
    loopRef.current = (now: number) => {
      const dt = Math.min(0.05, (now - lastRef.current) / 1000);
      lastRef.current = now;
      const m = modeRef.current;
      let opacity = 1;

      if (m.kind === "tween") {
        m.t += dt * 1000;
        const k = Math.min(1, m.t / m.dur);
        dayRef.current = m.from + (m.to - m.from) * easeInOut(k);
        if (k >= 1) modeRef.current = { kind: "drive" };
      } else if (!playingRef.current) {
        rafRef.current = 0;
        return;
      } else if (m.kind === "drive") {
        dayRef.current += speedAt(dayRef.current) * dt;
        if (dayRef.current >= 30) {
          dayRef.current = 30;
          modeRef.current = { kind: "hold", t: 0 };
        }
      } else if (m.kind === "hold") {
        m.t += dt;
        if (m.t > 1.8) modeRef.current = { kind: "fade", t: 0, reset: false };
      } else {
        // Salida y reaparición en el día 1: el auto no "teletransporta" a la vista.
        m.t += dt;
        if (m.t >= 0.28 && !m.reset) {
          m.reset = true;
          dayRef.current = 1;
        }
        opacity = m.t < 0.28 ? 1 - m.t / 0.28 : Math.min(1, (m.t - 0.28) / 0.28);
        if (m.t >= 0.56) modeRef.current = { kind: "drive" };
      }

      paint(dayRef.current, opacity);
      const busy = playingRef.current || modeRef.current.kind === "tween";
      rafRef.current = busy && visibleRef.current ? requestAnimationFrame((n) => loopRef.current(n)) : 0;
    };
  }, [paint]);

  // Reproducir / pausar.
  useEffect(() => {
    playingRef.current = playing;
    if (playing) start();
  }, [playing, start]);

  // Solo anima mientras el mapa está en pantalla.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      visibleRef.current = true;
      start();
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        visibleRef.current = e.isIntersecting;
        if (e.isIntersecting) start();
        else stop();
      },
      { threshold: 0.1 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      stop();
    };
  }, [start, stop]);

  /** Lleva el auto a un día concreto y deja el recorrido en pausa para leer el contexto. */
  const jumpTo = (day: number) => {
    setUserPaused(true);
    playingRef.current = false;
    setAnnounce(`Día ${day}: ${PHASES[phaseOf(day)].badge}. ${PHASES[phaseOf(day)].line}`);
    const from = dayRef.current;
    if (reduced) {
      modeRef.current = { kind: "drive" };
      dayRef.current = day;
      paint(day);
      return;
    }
    const dist = Math.abs(day - from);
    modeRef.current = { kind: "tween", from, to: day, t: 0, dur: Math.min(1100, Math.max(420, dist * 42)) };
    start();
  };

  const toggle = () => {
    const next = !playing;
    setUserPaused(!next);
    playingRef.current = next;
    if (next) {
      if (dayRef.current >= 30) modeRef.current = { kind: "hold", t: 1.2 };
      start();
    }
  };

  const tone = info.tone;

  return (
    <figure ref={rootRef} className="sr-scale gm rounded-3xl border border-white/15 bg-[#0B173D]/80 p-3 sm:p-6">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span>
          <span className="font-display block text-base font-bold text-white sm:text-lg">Ruta GPS + ciclo de cuota</span>
          <span className="block text-sm text-slate-300">Mismo vehículo, mismo calendario de pago</span>
        </span>
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pausar recorrido" : "Reanudar recorrido"}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 text-sm font-semibold text-white hover:bg-white/[0.12] ${PX_PRESS} ${PX_FOCUS_DARK}`}
        >
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {playing ? "Pausar" : "Reanudar"}
        </button>
      </figcaption>

      <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-[#0B163A]">
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-labelledby="gm-desc">
          <desc id="gm-desc">
            Mapa urbano con la ruta GPS de un vehículo de la flota. Del día 1 al 14 circula con normalidad; entre el
            día 15 y el 22 reduce su movilidad dentro de la geocerca de alerta, donde PULSE AI interviene el día 16; el
            día 30 la cuota vence protegida por un acuerdo preventivo.
          </desc>
          <defs>
            <radialGradient id="gm-vignette" cx="50%" cy="55%" r="75%">
              <stop offset="60%" stopColor="#0B163A" stopOpacity="0" />
              <stop offset="100%" stopColor="#060D26" stopOpacity="0.75" />
            </radialGradient>
            <linearGradient id="gm-beam" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#E8FBFF" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#E8FBFF" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="gm-body" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2A8CF0" />
              <stop offset="50%" stopColor="#0069D9" />
              <stop offset="100%" stopColor="#0052AD" />
            </linearGradient>
            <filter id="gm-soft" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="2.2" />
            </filter>
          </defs>

          {CITY}

          {/* Ruta pendiente y ruta recorrida */}
          <path d={ROUTE_D} fill="none" stroke={CYAN} strokeOpacity="0.32" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
          <path d={ROUTE_D} pathLength={1} fill="none" stroke={CYAN} strokeOpacity="0.14" strokeWidth="9" strokeDasharray="0 2" ref={travelRef} className="gm-travel" />

          {/* Geocerca de inicio */}
          <g>
            <circle cx={START.x} cy={START.y} r="26" fill={CYAN} fillOpacity="0.08" stroke={CYAN} strokeOpacity="0.7" strokeWidth="1.5" strokeDasharray="4 4" />
            <circle cx={START.x} cy={START.y} r="5" fill="#0B163A" stroke={CYAN} strokeWidth="2.5" />
          </g>

          {/* Checkpoints GPS a lo largo de la vía */}
          {PINGS.map((p) => (
            <g key={p.d} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.deg.toFixed(1)})`}>
              <rect
                x="-2.5"
                y="-15.5"
                width="5"
                height="5"
                rx="1"
                transform="rotate(45 0 -13)"
                fill={p.d > 16 ? YELLOW : CYAN}
                fillOpacity={p.d > 16 ? 0.55 : 0.9}
              />
            </g>
          ))}

          {/* Zona de alerta geocercada: día 16 · intervención */}
          <g className="gm-zone" data-on={phase === 1}>
            <circle cx={ALERT.x} cy={ALERT.y} r="56" fill={YELLOW} className="gm-zone-fill" />
            <circle
              cx={ALERT.x}
              cy={ALERT.y}
              r="56"
              fill="none"
              stroke={YELLOW}
              strokeOpacity="0.85"
              strokeWidth="1.5"
              strokeDasharray="6 5"
              className="gm-zone-ring"
            />
            <g className="max-sm:hidden" transform={`translate(${ALERT.x - 56} ${ALERT.y - 64})`}>
              <rect width="112" height="20" rx="10" fill="#101F50" stroke={YELLOW} strokeOpacity="0.6" />
              <text x="56" y="13.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill={YELLOW}>
                Geocerca de alerta
              </text>
            </g>
          </g>

          {/* Vencimiento: día 30 */}
          <g transform={`translate(${DUE.x} ${DUE.y})`}>
            <circle r="16" fill={phase === 2 ? MINT : "#FFFFFF"} fillOpacity="0.12" className="gm-tone" />
            <circle r="6" fill="#0B163A" stroke={phase === 2 ? MINT : "#FFFFFF"} strokeWidth="2.5" className="gm-tone" />
            <path d="M0 -6 V -30" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.5" />
            <path d="M0 -30 h14 l-4 5 l4 5 h-14 z" fill={phase === 2 ? MINT : "#FFFFFF"} className="gm-tone" />
          </g>

          {/* Estela luminosa detrás del auto (tres capas que se suman cerca del vehículo) */}
          {[10, 6, 3].map((w, i) => (
            <path
              key={w}
              ref={(el) => {
                trailRefs.current[i] = el;
              }}
              d={ROUTE_D}
              pathLength={1}
              fill="none"
              stroke={tone}
              strokeOpacity={[0.12, 0.22, 0.6][i]}
              strokeWidth={w}
              strokeLinecap="round"
              strokeDasharray="0 3"
              className="gm-tone"
            />
          ))}

          {/* Vehículo, visto desde arriba. Apunta a +x: el grupo rota con la tangente de la vía. */}
          <g ref={carRef} transform={carTransform(1)}>
            <g className="gm-car">
            <circle r="15" fill="none" stroke={tone} strokeWidth="2" className="gm-pulse gm-tone" data-fast={phase === 1} />
            {/* Haz de los faros proyectado sobre el asfalto */}
            <path d="M15 -5.5 L 78 -24 Q 88 0 78 24 L 15 5.5 Z" fill="url(#gm-beam)" />
            {/* Sombra */}
            <rect x="-17" y="-8" width="36" height="18" rx="7" fill="#000" opacity="0.45" filter="url(#gm-soft)" />
            {/* Carrocería */}
            <path
              d="M-17 -4.5 C -17 -7.4 -15 -8.2 -11.5 -8.2 L 8.5 -8.2 C 13.8 -8.2 17.2 -6.2 17.8 -2.6 L 17.8 2.6 C 17.2 6.2 13.8 8.2 8.5 8.2 L -11.5 8.2 C -15 8.2 -17 7.4 -17 4.5 Z"
              fill="url(#gm-body)"
              stroke="#00DCEB"
              strokeOpacity="0.55"
              strokeWidth="0.8"
            />
            {/* Espejos */}
            <ellipse cx="5" cy="-9" rx="1.8" ry="1.1" fill="#0052AD" />
            <ellipse cx="5" cy="9" rx="1.8" ry="1.1" fill="#0052AD" />
            {/* Parabrisas, techo y luneta */}
            <path d="M3.6 -6.4 L 9.6 -5.6 Q 11.4 0 9.6 5.6 L 3.6 6.4 Q 4.8 0 3.6 -6.4 Z" fill="#081233" />
            <path d="M4.6 -5 L 8.4 -4.5" stroke="#CFF9FC" strokeOpacity="0.35" strokeWidth="0.7" />
            <rect x="-7.4" y="-6.2" width="10.6" height="12.4" rx="2.4" fill="#1677E0" />
            <path d="M-7.6 -5.8 L -11.8 -5.2 Q -12.8 0 -11.8 5.2 L -7.6 5.8 Q -8.6 0 -7.6 -5.8 Z" fill="#081233" />
            {/* Faros y luces traseras (más intensas al frenar en la ventana preventiva) */}
            <rect x="15.6" y="-6.6" width="2.4" height="3" rx="1" fill="#F4FDFF" />
            <rect x="15.6" y="3.6" width="2.4" height="3" rx="1" fill="#F4FDFF" />
            <rect x="-17.6" y="-6.6" width="1.8" height="3" rx="0.8" fill={YELLOW} />
            <rect x="-17.6" y="3.6" width="1.8" height="3" rx="0.8" fill={YELLOW} />
            <g className="gm-brake" data-on={phase === 1} filter="url(#gm-soft)">
              <circle cx="-19" cy="-5" r="3.2" fill={YELLOW} />
              <circle cx="-19" cy="5" r="3.2" fill={YELLOW} />
            </g>
            </g>
          </g>
        </svg>

        {/* HUD: flota sobre el mapa desde sm; en móvil va debajo para no tapar la ruta */}
        <div
          className="gm-hud max-sm:hidden absolute top-4 left-4 w-[min(320px,42%)] rounded-2xl border bg-[#101F50]/95 p-4 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)]"
          style={{ borderColor: `${tone}66` }}
        >
          <Hud phase={phase} day={dayInt} />
        </div>
      </div>

      <div
        className="gm-hud mt-3 rounded-2xl border bg-[#101F50] p-4 sm:hidden"
        style={{ borderColor: `${tone}66` }}
      >
        <Hud phase={phase} day={dayInt} />
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {/* Línea de tiempo: el auto y la barra avanzan juntos */}
      <div className="mt-5 px-1">
        <div aria-hidden="true" className="relative mb-2 hidden h-4 text-[11px] font-semibold text-slate-400 sm:block">
          {PHASES.map((p, i) => {
            const [a, b] = [[1, 14.5], [14.5, 22.5], [22.5, 30]][i];
            return (
              <span
                key={p.badge}
                className={`absolute text-center transition-colors duration-200 ${phase === i ? "text-white" : ""}`}
                style={{ left: `${frac(a) * 100}%`, width: `${(frac(b) - frac(a)) * 100}%` }}
              >
                {p.badge}
              </span>
            );
          })}
        </div>
        <div className="relative h-2">
          <div aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-full bg-white/10">
            <Segments opacity={0.28} />
          </div>
          <div ref={fillRef} aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-full" style={{ clipPath: "inset(0 100% 0 0)" }}>
            <Segments opacity={1} />
          </div>
          <div ref={knobRef} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ transform: "translateX(0%)" }}>
            <span
              className="gm-tone absolute top-1/2 left-0 block size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#101F50]"
              style={{ backgroundColor: tone, boxShadow: `0 0 0 4px ${tone}33` }}
            />
          </div>
        </div>

        <div className="relative mt-2 h-12">
          {STOPS.map((s) => {
            const on = phaseOf(s.day) === phase;
            const pos =
              s.align === "start"
                ? { left: 0 }
                : s.align === "end"
                  ? { right: 0 }
                  : { left: `${frac(s.day) * 100}%`, transform: "translateX(-50%)" };
            return (
              <button
                key={s.day}
                type="button"
                onClick={() => jumpTo(s.day)}
                aria-label={`Mover el vehículo al ${s.label}, ${s.sub}`}
                className={`absolute top-0 flex min-h-11 min-w-11 cursor-pointer flex-col justify-center rounded-lg px-2 leading-tight ${s.align === "start" ? "-ml-2 items-start" : s.align === "end" ? "-mr-2 items-end" : "items-center"} ${PX_FOCUS_DARK}`}
                style={pos}
              >
                <span className={`gm-stop text-xs font-bold transition-colors duration-200 sm:text-[13px] ${on ? "text-white" : "text-slate-300"}`}>
                  {s.label}
                  {s.day === 16 ? <span className="max-sm:hidden"> · Intervención</span> : null}
                  {s.day === 30 ? <span className="max-sm:hidden"> · Vence</span> : null}
                </span>
                <span className="text-[11px] font-medium sm:hidden" style={{ color: on ? PHASES[phaseOf(s.day)].tone : "#94A3B8" }}>
                  {s.sub}
                </span>
                <span
                  aria-hidden="true"
                  className="mt-1 hidden h-0.5 w-6 rounded-full transition-opacity duration-200 sm:block"
                  style={{ backgroundColor: PHASES[phaseOf(s.day)].tone, opacity: on ? 1 : 0 }}
                />
              </button>
            );
          })}
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-slate-200">
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-full border-[1.5px] border-dashed border-[#00DCEB] bg-[#00DCEB]/15" aria-hidden="true" />
          Geocerca de inicio
        </li>
        <li className="flex items-center gap-2">
          <span className="size-2 rotate-45 rounded-[1px] bg-[#00DCEB]" aria-hidden="true" />
          Lecturas GPS
        </li>
        <li className="flex items-center gap-2">
          <span className="size-3 rounded-full border-[1.5px] border-dashed border-[#FFD000] bg-[#FFD000]/15" aria-hidden="true" />
          Zona de alerta (día 16)
        </li>
      </ul>
    </figure>
  );
}

function Segments({ opacity }: { opacity: number }) {
  return (
    <>
      {[
        [1, 14.5, CYAN],
        [14.5, 22.5, YELLOW],
        [22.5, 30, MINT],
      ].map(([a, b, c]) => (
        <span
          key={String(c)}
          className="absolute inset-y-0"
          style={{
            left: `${frac(a as number) * 100}%`,
            width: `${(frac(b as number) - frac(a as number)) * 100}%`,
            backgroundColor: c as string,
            opacity,
          }}
        />
      ))}
    </>
  );
}

function Hud({ phase, day }: { phase: Phase; day: number }) {
  const p = PHASES[phase];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span
          className="gm-tone inline-flex items-center whitespace-nowrap gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold"
          style={{ backgroundColor: `${p.tone}22`, color: p.tone }}
        >
          <span className="relative flex size-2" aria-hidden="true">
            <span className="gm-dot absolute inset-0 rounded-full" style={{ backgroundColor: p.tone }} />
            <span className="relative size-2 rounded-full" style={{ backgroundColor: p.tone }} />
          </span>
          {p.badge}
        </span>
        <span className="font-data text-xs text-slate-300 tabular-nums">
          Día <span className="text-sm font-bold text-white">{String(day).padStart(2, "0")}</span>/30
        </span>
      </div>
      <p key={phase} className="px-swap mt-2.5 text-sm leading-snug font-semibold text-pretty text-white">
        {p.line}
      </p>
      <p className="mt-1.5 text-xs text-slate-400">{p.range}</p>
    </>
  );
}
