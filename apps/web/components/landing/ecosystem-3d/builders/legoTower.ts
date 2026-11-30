import * as THREE from "three";
import { TOWER, TOWER_LEVELS } from "../core/constants";
import { roundedRectPoints, shapeFromPoints } from "../core/geometry";
import { createTowerFace } from "../core/textures";

export const TOWER_RAY_LAYER = 1;

export type TowerBlock = {
  group: THREE.Group;
  body: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  baseY: number;
  z: number;
  glow: number;
};

/** Cinco bloques biselados idénticos en geometría, separación vertical estricta y cara frontal nítida. */
export function buildLegoTower(renderer: THREE.WebGLRenderer) {
  const group = new THREE.Group();
  group.name = "legoTower";
  const [x, y, z] = TOWER.position;
  group.position.set(x, y, z);
  group.scale.setScalar(TOWER.scale);

  const coreDepth = TOWER.depth - TOWER.bevel * 2;
  const geo = new THREE.ExtrudeGeometry(
    shapeFromPoints(roundedRectPoints(TOWER.blockW - TOWER.bevel * 2, TOWER.blockH - TOWER.bevel * 2, TOWER.blockR, 8)),
    {
      depth: coreDepth,
      bevelEnabled: true,
      bevelThickness: TOWER.bevel,
      bevelSize: TOWER.bevel,
      bevelSegments: 4,
      curveSegments: 8,
    },
  );
  geo.translate(0, 0, -coreDepth / 2);
  const faceGeo = new THREE.PlaneGeometry(2.96, 0.74);

  const redraws: (() => void)[] = [];
  const blocks: TowerBlock[] = TOWER_LEVELS.map((level, i) => {
    const material = new THREE.MeshStandardMaterial({
      color: level.block,
      emissive: level.block,
      emissiveIntensity: 0.08,
      roughness: 0.32,
      metalness: 0.35,
    });
    const body = new THREE.Mesh(geo, material);
    body.castShadow = true;
    body.receiveShadow = true;
    body.layers.enable(TOWER_RAY_LAYER);
    body.userData.blockIndex = i;

    const face = createTowerFace(renderer, level);
    redraws.push(face.redraw);
    const label = new THREE.Mesh(
      faceGeo,
      new THREE.MeshBasicMaterial({ map: face.texture, transparent: true, toneMapped: false, depthWrite: false }),
    );
    label.position.z = TOWER.depth / 2 + 0.006;
    label.renderOrder = 2;

    const block = new THREE.Group();
    const baseY = i * TOWER.stepY;
    block.position.y = baseY;
    block.add(body, label);
    group.add(block);
    return { group: block, body, material, baseY, z: 0, glow: 0.08 };
  });

  return { group, blocks, redrawLabels: () => redraws.forEach((r) => r()) };
}

export type LegoTower = ReturnType<typeof buildLegoTower>;
