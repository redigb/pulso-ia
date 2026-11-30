import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { PALETTE } from "./constants";

/** Entorno PBR procedural (sin HDR): RoomEnvironment → PMREM. Libera la escena temporal al terminar. */
export function createRoomEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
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
 * Materiales compartidos: una sola instancia por acabado.
 * Los neones no pasan por el tone mapping para conservar el #00DCEB exacto.
 */
export function createMaterials() {
  const neon = (color: string, opacity = 1) =>
    new THREE.MeshBasicMaterial({
      color,
      toneMapped: false,
      transparent: opacity < 1,
      opacity,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

  return {
    // Asfalto satinado: poco entorno para que la losa siga leyéndose azul marino y no gris claro.
    roadTop: new THREE.MeshStandardMaterial({ color: PALETTE.roadSurface, roughness: 0.62, metalness: 0.2, envMapIntensity: 0.35 }),
    roadSide: new THREE.MeshStandardMaterial({ color: PALETTE.roadSlabSide, roughness: 0.7, metalness: 0.2, envMapIntensity: 0.4 }),
    platformSide: new THREE.MeshStandardMaterial({ color: PALETTE.platformDeck, roughness: 0.45, metalness: 0.4, envMapIntensity: 0.6 }),
    cyanLine: neon(PALETTE.cyanNeon, 0.95),
    dash: neon("#DCEEFF", 0.72),
    neon,
  };
}

export type SceneMaterials = ReturnType<typeof createMaterials>;
