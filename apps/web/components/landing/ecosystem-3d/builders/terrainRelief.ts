import * as THREE from "three";
import { PALETTE, ROAD, TERRAIN, TOWER } from "../core/constants";
import { smoothstep } from "../core/geometry";

/** Ruido determinista por suma de ondas (sin Math.random): mismas crestas en cada carga. */
function ridgeNoise(x: number, z: number) {
  const a = Math.sin(x * 0.55 + 1.3) * Math.cos(z * 0.62 - 0.4);
  const b = Math.sin(x * 1.31 + z * 0.93 + 2.1);
  const c = Math.cos(x * 0.27 - z * 1.71 + 0.6);
  // 1 − |·| afila las cumbres en crestas, al estilo low-poly facetado.
  const ridged = 1 - Math.abs(a * 0.55 + b * 0.3 + c * 0.15);
  return ridged * ridged;
}

/**
 * Relieve facetado en los cuadrantes exteriores de la cruz. Nunca invade la calzada:
 * la altura se multiplica por smoothstep sobre la distancia al corredor vial.
 * El cuadrante de la torre queda llano para que los bloques se lean limpios.
 */
export function buildTerrainRelief() {
  const geo = new THREE.PlaneGeometry(TERRAIN.width, TERRAIN.depth, TERRAIN.segX, TERRAIN.segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfX = TERRAIN.width / 2;
  const halfZ = TERRAIN.depth / 2;
  const [tx, , tz] = TOWER.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const d = Math.min(Math.abs(x) - ROAD.halfW, Math.abs(z) - ROAD.halfW);
    const corridor = smoothstep(0.65, 2.8, d);
    // Isla: el relieve se apaga hacia el borde para que el diorama no termine en un corte.
    const island = smoothstep(0, 3.5, halfX - Math.abs(x)) * smoothstep(0, 2.5, halfZ - Math.abs(z));
    const towerClear = 1 - 0.85 * (1 - smoothstep(2.2, 4.6, Math.hypot(x - tx, z - tz)));
    const h = (0.9 + 1.2 * ridgeNoise(x, z)) * corridor * island * towerClear;
    pos.setY(i, TERRAIN.baseY + h * smoothstep(0.08, 0.35, ridgeNoise(x * 0.7 + 3, z * 0.7 - 1) + 0.15));
  }

  const flat = geo.toNonIndexed();
  geo.dispose();
  flat.computeVertexNormals();

  // Gradiente por altura: bases hacia el fondo profundo, crestas hacia el azul medio.
  const p = flat.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(p.count * 3);
  const low = new THREE.Color(PALETTE.bgDeep);
  const mid = new THREE.Color("#0A1638");
  const high = new THREE.Color("#132B66");
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((p.getY(i) - TERRAIN.baseY) / 2.1, 0, 1);
    if (t < 0.4) c.lerpColors(low, mid, t / 0.4);
    else c.lerpColors(mid, high, (t - 0.4) / 0.6);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(
    flat,
    new THREE.MeshStandardMaterial({ color: "#FFFFFF", vertexColors: true, roughness: 0.78, metalness: 0.25, flatShading: true }),
  );
  mesh.receiveShadow = true;
  mesh.name = "terrain";
  return mesh;
}
