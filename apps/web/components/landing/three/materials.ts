import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { PULSE_PALETTE, RENDER } from "./constants";

/**
 * Mapa de entorno procedural (sin HDR): RoomEnvironment → PMREM.
 * El generador y la escena temporal se liberan en cuanto existe la textura.
 */
export function createRoomEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, RENDER.envSigma);
  room.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m: THREE.Material) => m.dispose());
    }
  });
  pmrem.dispose();
  return target;
}

/**
 * Acento emisivo satinado: color propio con una emisión baja y tone mapping activo,
 * para que se lea nítido sobre el fondo oscuro sin generar halo.
 */
export function neonMaterial(color: string, intensity: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.55,
    metalness: 0,
    ...opts,
  });
}

/* ───────────── Asfalto procedural ───────────── */

function seededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Micro-grano + fresado longitudinal. El canal se usa a la vez como roughnessMap
 * (≈0.53–0.74 tras multiplicar por roughness: satinado) y bumpMap.
 */
export function createAsphaltTextures(renderer: THREE.WebGLRenderer) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D no disponible");

  const rand = seededRandom(7);
  const img = ctx.createImageData(size, size);
  // Fresado: bandas longitudinales (a lo largo de V = eje Y del canvas).
  const grooves = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    grooves[x] = Math.sin(x * 0.9) * 0.35 + Math.sin(x * 0.23 + 1.7) * 0.25 + (rand() - 0.5) * 0.3;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain = rand();
      // 0.85 … 1.2 → roughness 0.62 * v ≈ 0.53 … 0.74
      const v = 0.85 + grain * 0.22 + grooves[x] * 0.06 + 0.06;
      const c = Math.max(0, Math.min(255, Math.round(v * 200)));
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = c;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;
  return tex;
}

export function createAsphaltMaterial(renderer: THREE.WebGLRenderer) {
  const grain = createAsphaltTextures(renderer);
  return new THREE.MeshStandardMaterial({
    color: PULSE_PALETTE.asphaltDark,
    metalness: 0.12,
    roughness: 0.62 / 0.92,
    roughnessMap: grain,
    bumpMap: grain,
    bumpScale: 0.012,
    envMapIntensity: 0.55,
  });
}
