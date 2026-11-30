import * as THREE from "three";
import { PALETTE, PLATFORM } from "../core/constants";
import { flatRibbon, roundedRectPoints, shapeFromPoints } from "../core/geometry";
import type { SceneMaterials } from "../core/materials";
import { createPlatformMap, routeCurve } from "../core/textures";

/** Estela de monitoreo: cinta sobre la ruta cuyo alfa decae detrás de la cabeza (`uHead`, 0 → 1). */
function trailMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { uHead: { value: 0 }, uColor: { value: new THREE.Color(PALETTE.cyanNeon) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uHead;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float behind = fract(uHead - vUv.x);
        float tail = 1.0 - smoothstep(0.0, 0.22, behind);
        float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
        gl_FragColor = vec4(uColor * 1.4, tail * across * 0.95);
      }
    `,
  });
}

export function buildFloatingPlatform(renderer: THREE.WebGLRenderer, materials: SceneMaterials) {
  const group = new THREE.Group();
  group.name = "floatingPlatform";
  const [px, py, pz] = PLATFORM.position;
  group.position.set(px, py, pz);

  const outline = roundedRectPoints(PLATFORM.size, PLATFORM.size, PLATFORM.radius, 12);
  const shape = shapeFromPoints(outline);

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: PLATFORM.depth - PLATFORM.bevel * 2,
    bevelEnabled: true,
    bevelThickness: PLATFORM.bevel,
    bevelSize: PLATFORM.bevel,
    bevelSegments: 3,
    curveSegments: 12,
  });
  body.rotateX(Math.PI / 2);
  body.translate(0, -PLATFORM.bevel, 0);
  const slab = new THREE.Mesh(body, materials.platformSide);
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  /* Tablero superior con el mapa urbano; UV recalculados desde la forma para que ruta y textura coincidan. */
  const route = routeCurve();
  const deckGeo = new THREE.ShapeGeometry(shape, 12);
  const pos = deckGeo.attributes.position as THREE.BufferAttribute;
  const uv = deckGeo.attributes.uv as THREE.BufferAttribute;
  const s = PLATFORM.size;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + s / 2) / s, (pos.getY(i) + s / 2) / s);
  }
  deckGeo.rotateX(-Math.PI / 2);
  const map = createPlatformMap(renderer, route);
  const deck = new THREE.Mesh(
    deckGeo,
    new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.3, emissive: "#FFFFFF", emissiveMap: map, emissiveIntensity: 0.18 }),
  );
  deck.position.y = 0.004;
  deck.receiveShadow = true;
  group.add(deck);

  /* Perímetro cian fino. Coordenadas de forma (x, y) → plano (x, −y). */
  const rim = roundedRectPoints(PLATFORM.size - 0.12, PLATFORM.size - 0.12, PLATFORM.radius - 0.06, 12).map(
    ([x, y]) => [x, -y] as const,
  );
  const rimMesh = new THREE.Mesh(flatRibbon(rim, 0.018 * 2, 0.02, true), materials.cyanLine);
  group.add(rimMesh);

  /* Estela del auto secundario sobre la ruta. */
  const routePts = route.getSpacedPoints(260).slice(0, -1).map((p) => [p.x, p.z] as const);
  const trailMat = trailMaterial();
  const trail = new THREE.Mesh(flatRibbon(routePts, 0.07, 0.016, true), trailMat);
  trail.renderOrder = 2;
  group.add(trail);

  return { group, route, trailMat, baseY: py };
}
