import * as THREE from "three";

export type P2 = readonly [number, number];

/** Arco muestreado de `a0` a `a1` (radianes) alrededor de (cx, cy), sin incluir el punto inicial. */
export function arcPoints(cx: number, cy: number, r: number, a0: number, a1: number, segments: number): P2[] {
  const out: P2[] = [];
  for (let i = 1; i <= segments; i++) {
    const a = a0 + ((a1 - a0) * i) / segments;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

/** Diferencia angular con signo, siempre en (−π, π]. */
function sweep(a0: number, a1: number) {
  let d = a1 - a0;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Borde de un cuadrante de la cruz (x = eje principal, y = eje transversal en el plano de la forma):
 * desde el extremo del brazo principal, por el chaflán cóncavo, hasta el extremo del transversal.
 * Un inset `d` reduce el medio ancho y agranda el radio con el mismo centro: el offset es exacto.
 */
export function crossQuadrant(
  sx: 1 | -1,
  sy: 1 | -1,
  halfW: number,
  cornerR: number,
  mainEnd: number,
  crossEnd: number,
  segments = 24,
): P2[] {
  const cx = sx * (halfW + cornerR);
  const cy = sy * (halfW + cornerR);
  const a0 = Math.atan2(-sy, 0);
  const a1 = a0 + sweep(a0, Math.atan2(0, -sx));
  return [[sx * mainEnd, sy * halfW], [cx, sy * halfW], ...arcPoints(cx, cy, cornerR, a0, a1, segments), [sx * halfW, sy * crossEnd]];
}

/** Rectángulo redondeado cerrado centrado en el origen (sentido antihorario). */
export function roundedRectPoints(w: number, h: number, r: number, segments = 10): P2[] {
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  const corners: [number, number, number][] = [
    [hw, -hh, -Math.PI / 2],
    [hw, hh, 0],
    [-hw, hh, Math.PI / 2],
    [-hw, -hh, Math.PI],
  ];
  const out: P2[] = [];
  for (const [cx, cy, a] of corners) {
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    out.push(...arcPoints(cx, cy, r, a, a + Math.PI / 2, segments));
  }
  return out;
}

export function shapeFromPoints(points: readonly P2[]): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  return shape;
}

/**
 * Cinta plana de ancho constante en XZ (y fija) a partir de una polilínea (x, z).
 * Uniones a inglete limitadas: grosor uniforme en curvas, sin halos ni dependencia del driver.
 * `u` (0 → 1) recorre la longitud para shaders de pulso o estela.
 */
export function flatRibbon(points: readonly P2[], width: number, y: number, closed = false): THREE.BufferGeometry {
  const n = points.length;
  const half = width / 2;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const lengths = [0];
  for (let i = 1; i < n; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(bx - ax, bz - az));
  }
  const total = lengths[n - 1] + (closed ? Math.hypot(points[0][0] - points[n - 1][0], points[0][1] - points[n - 1][1]) : 0);

  const dir = (i: number): [number, number] => {
    const a = points[(i + n) % n];
    const b = points[(i + 1 + n) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  };

  const count = closed ? n + 1 : n;
  for (let k = 0; k < count; k++) {
    const i = k % n;
    let tx: number;
    let tz: number;
    if (!closed && i === 0) [tx, tz] = dir(0);
    else if (!closed && i === n - 1) [tx, tz] = dir(n - 2);
    else {
      const [px, pz] = dir(i - 1);
      const [qx, qz] = dir(i);
      tx = px + qx;
      tz = pz + qz;
      const l = Math.hypot(tx, tz) || 1;
      tx /= l;
      tz /= l;
    }
    // Normal y escala de inglete (acotada para esquinas cerradas).
    const nx = -tz;
    const nz = tx;
    let miter = 1;
    if (closed || (i > 0 && i < n - 1)) {
      const [qx, qz] = dir(i);
      miter = Math.min(2, 1 / Math.max(0.3, nx * -qz + nz * qx));
    }
    const [x, z] = points[i];
    pos.push(x + nx * half * miter, y, z + nz * half * miter, x - nx * half * miter, y, z - nz * half * miter);
    const u = (k === n ? total : lengths[i]) / total;
    uv.push(u, 0, u, 1);
  }
  for (let k = 0; k < count - 1; k++) {
    const a = k * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
