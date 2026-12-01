import * as THREE from "three";
import { PALETTE, PLATFORM, PLATFORM_ROUTE, type TowerLevel } from "./constants";

function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D no disponible");
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, renderer: THREE.WebGLRenderer, color = true) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;
  return tex;
}

/** Familia tipográfica real de la página (Inter de next/font), para que el 3D hable igual que el HTML. */
export function pageFont() {
  const family = getComputedStyle(document.body).fontFamily;
  return family && family.length > 0 ? family : "Inter, system-ui, sans-serif";
}

/** Coordenadas de la forma del tablero (−size/2 … size/2) → píxeles del lienzo (flipY de Three incluido). */
function deckToCanvas(x: number, y: number, px: number) {
  const s = PLATFORM.size;
  return [((x + s / 2) / s) * px, (1 - (y + s / 2) / s) * px] as const;
}

/**
 * Mapa urbano de la plataforma: retícula ortogonal limpia + diagonales a 30°, sin grietas orgánicas.
 * La ruta activa en cian coincide punto a punto con la curva del auto secundario.
 */
export function createPlatformMap(renderer: THREE.WebGLRenderer, route: THREE.CatmullRomCurve3) {
  const px = 1024;
  const { c, ctx } = canvas2d(px, px);
  ctx.fillStyle = "#0B173B";
  ctx.fillRect(0, 0, px, px);

  ctx.lineCap = "round";
  // Calles secundarias diagonales.
  ctx.strokeStyle = "#13265A";
  ctx.lineWidth = 2;
  const tan30 = Math.tan(Math.PI / 6);
  for (let i = -6; i <= 10; i++) {
    const x0 = i * 128;
    ctx.beginPath();
    ctx.moveTo(x0, px);
    ctx.lineTo(x0 + px * tan30, 0);
    ctx.stroke();
  }
  // Retícula: calles a cada octavo, avenidas a ±25 % y al centro.
  ctx.strokeStyle = "#152C6B";
  for (let i = 1; i < 8; i++) {
    const p = (i / 8) * px;
    const avenue = i % 2 === 0;
    ctx.lineWidth = avenue ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, px);
    ctx.moveTo(0, p);
    ctx.lineTo(px, p);
    ctx.stroke();
  }
  // Manzanas: bloques sutiles en algunas celdas para dar escala urbana.
  ctx.fillStyle = "rgba(21, 44, 107, 0.45)";
  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      if ((gx * 7 + gy * 3) % 5 !== 0) continue;
      ctx.fillRect(gx * 128 + 16, gy * 128 + 16, 96, 96);
    }
  }

  // Ruta activa: halo suave + trazo nítido.
  const pts = route.getSpacedPoints(240);
  const path = () => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = deckToCanvas(p.x, -p.z, px);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  };
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(0, 220, 235, 0.25)";
  ctx.lineWidth = 10;
  path();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.cyanNeon;
  ctx.lineWidth = 4;
  path();
  ctx.stroke();

  return finish(c, renderer);
}

/** Sombra de contacto radial (canal alfa). */
export function createContactShadow(renderer: THREE.WebGLRenderer) {
  const { c, ctx } = canvas2d(128, 256);
  const g = ctx.createRadialGradient(64, 128, 4, 64, 128, 124);
  g.addColorStop(0, "rgba(0,0,0,1)");
  g.addColorStop(0.55, "rgba(0,0,0,0.55)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.translate(64, 128);
  ctx.scale(0.5, 1);
  ctx.translate(-64, -128);
  ctx.fillStyle = g;
  ctx.fillRect(-64, 0, 256, 256);
  ctx.restore();
  return finish(c, renderer);
}

/* ───────────── Iconografía vectorial de la torre ───────────── */

function drawGlyph(ctx: CanvasRenderingContext2D, glyph: TowerLevel["glyph"], cx: number, cy: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  switch (glyph) {
    case "bars": {
      [
        [-34, 18],
        [-6, -4],
        [22, -30],
      ].forEach(([x, top]) => {
        ctx.beginPath();
        ctx.roundRect(x, top, 20, 46 - top - 8, 4);
        ctx.fill();
      });
      break;
    }
    case "shield": {
      ctx.beginPath();
      ctx.moveTo(0, -46);
      ctx.lineTo(38, -32);
      ctx.bezierCurveTo(38, 6, 22, 32, 0, 46);
      ctx.bezierCurveTo(-22, 32, -38, 6, -38, -32);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.lineTo(-3, 12);
      ctx.lineTo(18, -12);
      ctx.stroke();
      break;
    }
    case "check": {
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-18, 1);
      ctx.lineTo(-5, 15);
      ctx.lineTo(20, -13);
      ctx.stroke();
      break;
    }
    case "gauge": {
      ctx.beginPath();
      ctx.arc(0, 16, 42, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(22, -14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 16, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "target": {
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

/** Cara frontal de un bloque: ícono + etiqueta en 1024×256, nítida con anisotropía máxima. */
export function createTowerFace(renderer: THREE.WebGLRenderer, level: TowerLevel) {
  const { c, ctx } = canvas2d(1024, 256);
  const tex = finish(c, renderer);
  const draw = () => {
    ctx.clearRect(0, 0, 1024, 256);
    drawGlyph(ctx, level.glyph, 120, 128, level.icon);
    ctx.fillStyle = level.ink;
    ctx.font = `600 68px ${pageFont()}`;
    ctx.textBaseline = "middle";
    ctx.fillText(level.label, 225, 132);
    tex.needsUpdate = true;
  };
  draw();
  return { texture: tex, redraw: draw };
}

/** Tarjeta holográfica: borde fino, 5 barras translúcidas y tendencia ascendente con flecha. */
export function createHoloCardTexture(renderer: THREE.WebGLRenderer) {
  const w = 704;
  const h = 512;
  const { c, ctx } = canvas2d(w, h);
  const tex = finish(c, renderer);
  const draw = () => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(7, 18, 48, 0.55)";
    ctx.strokeStyle = "rgba(0, 220, 235, 0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#F0F7FF";
    ctx.font = `600 34px ${pageFont()}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Riesgo de atraso", 44, 78);
    ctx.fillStyle = "rgba(197, 211, 234, 0.85)";
    ctx.font = `400 24px ${pageFont()}`;
    ctx.fillText("Últimas 5 semanas", 44, 114);

    const base = 438;
    const bars = [0.32, 0.45, 0.4, 0.62, 0.78];
    bars.forEach((v, i) => {
      const x = 60 + i * 120;
      const bh = v * 250;
      const g = ctx.createLinearGradient(0, base - bh, 0, base);
      g.addColorStop(0, "rgba(0, 220, 235, 0.55)");
      g.addColorStop(1, "rgba(0, 220, 235, 0.08)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, base - bh, 64, bh, 8);
      ctx.fill();
    });

    ctx.strokeStyle = PALETTE.goldRisk;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const line = bars.map((v, i) => [92 + i * 120, base - v * 250 - 34] as const);
    ctx.beginPath();
    line.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    const [ex, ey] = line[line.length - 1];
    const [px, py] = line[line.length - 2];
    const a = Math.atan2(ey - py, ex - px);
    ctx.fillStyle = PALETTE.goldRisk;
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(a) * 22, ey + Math.sin(a) * 22);
    ctx.lineTo(ex + Math.cos(a + 2.4) * 18, ey + Math.sin(a + 2.4) * 18);
    ctx.lineTo(ex + Math.cos(a - 2.4) * 18, ey + Math.sin(a - 2.4) * 18);
    ctx.closePath();
    ctx.fill();
    tex.needsUpdate = true;
  };
  draw();
  return { texture: tex, redraw: draw };
}

export function routeCurve() {
  return new THREE.CatmullRomCurve3(
    PLATFORM_ROUTE.map(([x, y]) => new THREE.Vector3(x, 0, -y)),
    true,
    "centripetal",
  );
}
