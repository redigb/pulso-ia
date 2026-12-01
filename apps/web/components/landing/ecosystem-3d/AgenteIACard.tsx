"use client";

import { useEffect, useRef } from "react";

/** Latido compuesto: complejo P-QRS-T cada 1.6 s sobre micro-ruido de mercado suavizado (determinista). */
function waveAt(x: number) {
  const beat = ((x % 1.6) + 1.6) % 1.6;
  const g = (c: number, w: number, a: number) => a * Math.exp(-((beat - c) ** 2) / (2 * w * w));
  const pqrst = g(0.28, 0.035, 0.16) + g(0.5, 0.012, -0.22) + g(0.54, 0.016, 1) + g(0.58, 0.014, -0.34) + g(0.86, 0.06, 0.3);
  const market = Math.sin(x * 4.1) * 0.05 + Math.sin(x * 9.7 + 1.3) * 0.03 + Math.sin(x * 1.3) * 0.06;
  return pqrst + market;
}

/** Tarjeta "Agente IA": vidrio compacto (el único blur sobre el WebGL) y onda en <canvas> 2D sin estado de React. */
export function AgenteIACard() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const span = 4.8; // segundos de señal visibles
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const mid = h * 0.62;
      ctx.strokeStyle = "rgba(0, 220, 235, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, mid + 0.5);
      ctx.lineTo(w, mid + 0.5);
      ctx.stroke();

      // El frente de onda está a la derecha; la señal fluye hacia la izquierda.
      const head = w - 10;
      const amp = h * 0.5;
      const grad = ctx.createLinearGradient(0, 0, head, 0);
      grad.addColorStop(0, "rgba(0, 220, 235, 0)");
      grad.addColorStop(0.55, "#00DCEB");
      grad.addColorStop(1, "#E0FFFF");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.75;
      ctx.lineJoin = "round";
      ctx.beginPath();
      let yHead = mid;
      for (let px = 0; px <= head; px += 1.5) {
        const y = mid - waveAt(t - ((head - px) / head) * span) * amp;
        if (px === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
        yHead = y;
      }
      ctx.stroke();

      ctx.fillStyle = "rgba(0, 220, 235, 0.25)";
      ctx.beginPath();
      ctx.arc(head, yHead, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#E0FFFF";
      ctx.beginPath();
      ctx.arc(head, yHead, 2.25, 0, Math.PI * 2);
      ctx.fill();
    };

    let raf = 0;
    let running = false;
    const start0 = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      draw((now - start0) / 1000);
    };
    const play = () => {
      if (running || reduceMotion) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };
    const pause = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    draw(1.1);
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? play() : pause()), { threshold: 0 });
    io.observe(canvas);
    const ro = new ResizeObserver(() => {
      resize();
      draw(running ? (performance.now() - start0) / 1000 : 1.1);
    });
    ro.observe(canvas);
    return () => {
      pause();
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  return (
    <div className="agent-card pointer-events-auto w-[330px] rounded-2xl border border-[#00DCEB]/55 bg-[#071230]/65 px-5 py-4 shadow-[0_8px_32px_rgba(0,10,30,0.6),0_0_20px_rgba(0,220,235,0.16)] backdrop-blur-xl md:w-[370px]">
      <div className="flex items-center gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-[#00DCEB]/35 bg-[#00DCEB]/10">
          <svg
            viewBox="0 0 24 24"
            className="size-[22px]"
            fill="none"
            stroke="#00DCEB"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4.5a3 3 0 0 0-5.6 1.4A3 3 0 0 0 4.5 11a3 3 0 0 0 1 4.6A3 3 0 0 0 9 19.5a3 3 0 0 0 3-1.5" />
            <path d="M12 4.5a3 3 0 0 1 5.6 1.4A3 3 0 0 1 19.5 11a3 3 0 0 1-1 4.6A3 3 0 0 1 15 19.5a3 3 0 0 1-3-1.5" />
            <path d="M12 4.5v13.5" />
            <path d="M8.5 9.5h1.5l1 1.5M15.5 9.5H14l-1 1.5M8.5 14.5H10M15.5 14.5H14" />
            <circle cx="8" cy="9.5" r="0.6" fill="#00DCEB" />
            <circle cx="16" cy="9.5" r="0.6" fill="#00DCEB" />
          </svg>
        </span>
        <div>
          <p className="text-lg leading-tight font-semibold tracking-tight text-white">Agente IA</p>
          <p className="mt-0.5 text-xs text-slate-300">Análisis en tiempo real</p>
        </div>
      </div>
      <canvas ref={canvasRef} aria-hidden="true" className="mt-3 block h-11 w-full" />
    </div>
  );
}
