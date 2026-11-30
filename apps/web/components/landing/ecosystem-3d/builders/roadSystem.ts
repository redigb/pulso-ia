import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ROAD } from "../core/constants";
import { crossQuadrant, flatRibbon, shapeFromPoints, type P2 } from "../core/geometry";
import type { SceneMaterials } from "../core/materials";

const QUADRANTS: [1 | -1, 1 | -1][] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

/**
 * Silueta única de la cruz: los cuatro cuadrantes unidos por los extremos de cada brazo.
 * Ancho constante, chaflanes tangentes exactos y ninguna costura interior.
 */
function crossOutline(inset: number): P2[] {
  const hw = ROAD.halfW - inset;
  const r = ROAD.cornerR + inset;
  const mainEnd = ROAD.mainHalfLen - inset;
  const crossEnd = ROAD.crossHalfLen - inset;
  // Recorrido continuo: cada cuadrante empalma con el siguiente cruzando el extremo de un brazo.
  const q1 = crossQuadrant(1, 1, hw, r, mainEnd, crossEnd).reverse(); // (hw, crossEnd) → (mainEnd, hw)
  const q4 = crossQuadrant(1, -1, hw, r, mainEnd, crossEnd); // (mainEnd, −hw) → (hw, −crossEnd)
  const q3 = crossQuadrant(-1, -1, hw, r, mainEnd, crossEnd).reverse(); // (−hw, −crossEnd) → (−mainEnd, −hw)
  const q2 = crossQuadrant(-1, 1, hw, r, mainEnd, crossEnd); // (−mainEnd, hw) → (−hw, crossEnd)
  return [...q1, ...q4, ...q3, ...q2];
}

export function buildRoadSystem(materials: SceneMaterials) {
  const group = new THREE.Group();
  group.name = "roadSystem";

  /* Losa extruida: el plano superior queda exactamente en Y = 0. */
  const shape = shapeFromPoints(crossOutline(0));
  const slab = new THREE.ExtrudeGeometry(shape, {
    depth: ROAD.slabDepth - ROAD.bevel * 2,
    bevelEnabled: true,
    bevelThickness: ROAD.bevel,
    bevelSize: ROAD.bevel,
    bevelSegments: 3,
    curveSegments: 24,
  });
  // Forma en XY → plano XZ (y de la forma pasa a z del mundo); la extrusión baja hacia −Y.
  slab.rotateX(Math.PI / 2);
  slab.translate(0, -ROAD.bevel, 0);
  // Grupo 0 = tapas (superior/inferior), grupo 1 = cantos.
  const road = new THREE.Mesh(slab, [materials.roadTop, materials.roadSide]);
  road.receiveShadow = true;
  road.castShadow = true;
  group.add(road);

  /* Bordes cian: cuatro trazos abiertos a offset fijo, unidos en una geometría (1 draw call). */
  const edgeParts = QUADRANTS.map(([sx, sy]) => {
    const pts = crossQuadrant(sx, sy, ROAD.halfW - ROAD.edgeInset, ROAD.cornerR + ROAD.edgeInset, ROAD.mainHalfLen - 0.3, ROAD.crossHalfLen - 0.3, 32);
    // La forma usa (x, y); el mundo, (x, z) con z = y tras rotar la losa.
    return flatRibbon(pts, ROAD.edgeWidth, ROAD.edgeY);
  });
  const edgeGeo = mergeGeometries(edgeParts);
  edgeParts.forEach((g) => g.dispose());
  const edges = new THREE.Mesh(edgeGeo ?? undefined, materials.cyanLine);
  edges.renderOrder = 1;
  group.add(edges);

  /* Líneas discontinuas: paso constante, el cuadro central del cruce queda limpio. */
  const dashGeo = new THREE.BoxGeometry(ROAD.dashLen, 0.008, ROAD.dashWidth);
  const mainCount = Math.floor((ROAD.mainHalfLen - 1 - ROAD.dashStart) / ROAD.dashPitch);
  const crossCount = 7;
  const dashes = new THREE.InstancedMesh(dashGeo, materials.dash, (mainCount + crossCount) * 2);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qCross = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const s = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  let i = 0;
  for (const sign of [1, -1]) {
    for (let k = 0; k < mainCount; k++) {
      dashes.setMatrixAt(i++, m.compose(p.set(sign * (ROAD.dashStart + k * ROAD.dashPitch), 0.01, 0), q, s));
    }
    for (let k = 0; k < crossCount; k++) {
      dashes.setMatrixAt(i++, m.compose(p.set(0, 0.01, sign * (ROAD.dashStart + k * ROAD.dashPitch)), qCross, s));
    }
  }
  dashes.instanceMatrix.needsUpdate = true;
  dashes.computeBoundingSphere();
  group.add(dashes);

  return { group, road };
}
