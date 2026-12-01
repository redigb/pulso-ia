import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CAR, PALETTE } from "../core/constants";
import { arcPoints, type P2 } from "../core/geometry";

export type SedanRig = {
  /** Posición y rumbo (sin alabeo). El frente del auto es +Z local. */
  root: THREE.Group;
  /** Alabeo y suspensión de la carrocería. */
  bodyPivot: THREE.Group;
  wheels: THREE.Group[];
  beamUniforms: { uOpacity: { value: number } };
  scale: number;
  /** Desvanece el auto completo (entrada/salida por los extremos de la vía, sin saltos). */
  setOpacity: (o: number) => void;
};

/* Perfil lateral fastback (x = largo, y = alto), sin el invernadero. */
function bodyProfile(): P2[] {
  // El bisel (0.05) cierra el paso de rueda: 0.29 deja ≈0.24 libres sobre un neumático de 0.20.
  const archR = 0.29;
  const sill = 0.17;
  const front = 0.62;
  const rear = -0.62;
  return [
    [-0.98, sill + 0.02],
    [-1.02, 0.36],
    [-0.99, 0.5],
    [-0.88, 0.56],
    [-0.55, 0.58],
    [0.4, 0.6],
    [0.78, 0.53],
    [0.98, 0.43],
    [1.03, 0.32],
    [1.0, 0.2],
    [0.94, sill],
    [front + archR, sill],
    ...arcPoints(front, sill, archR, 0, Math.PI, 14),
    [rear + archR, sill],
    ...arcPoints(rear, sill, archR, 0, Math.PI, 14),
    [-0.94, sill],
  ];
}

/* Invernadero: parabrisas tendido, techo continuo y caída fastback hacia un maletero corto. */
function cabinProfile(): P2[] {
  return [
    [-0.78, 0.56],
    [-0.42, 0.8],
    [0.02, 0.86],
    [0.2, 0.84],
    [0.52, 0.6],
    [0.4, 0.56],
  ];
}

function extrudeProfile(points: P2[], width: number, bevel: number) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  // +X del perfil → +Z (frente) del auto.
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function paint(geo: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Rueda completa (neumático + rin de 5 radios) en una sola malla con color por vértice: 1 draw call. */
function wheelGeometry() {
  const r = CAR.wheelRadius;
  const tire = paint(new THREE.CylinderGeometry(r, r, 0.16, 28).rotateZ(Math.PI / 2), "#0B101D");
  const rim = paint(new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.165, 28).rotateZ(Math.PI / 2), "#2B3D66");
  const hub = paint(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 12).rotateZ(Math.PI / 2), "#8FB4FF");
  const spokes = Array.from({ length: 5 }, (_, k) =>
    paint(
      new THREE.BoxGeometry(0.02, r * 0.6, 0.032)
        .translate(0, r * 0.32, 0)
        .rotateX((k / 5) * Math.PI * 2)
        .translate(0.083, 0, 0),
      "#8FB4FF",
    ),
  );
  const parts = [tire, rim, hub, ...spokes];
  for (const p of parts) p.deleteAttribute("uv");
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error("No se pudo construir la rueda");
  return merged;
}

/** Conos de haz de faros: gradiente alfa 0.26 → 0 a lo largo del haz, aditivos y sin escribir profundidad. */
function headlightBeams(uniforms: { uOpacity: { value: number } }) {
  const len = 2.6;
  const cones = [-0.3, 0.3].map((x) => {
    const g = new THREE.ConeGeometry(0.55, len, 20, 1, true);
    g.rotateX(-Math.PI / 2); // vértice hacia −Z
    g.translate(0, 0, len / 2); // vértice en el faro, base hacia adelante
    const pos = g.attributes.position as THREE.BufferAttribute;
    const t = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) t[i] = pos.getZ(i) / len;
    g.setAttribute("aT", new THREE.BufferAttribute(t, 1));
    g.rotateX(0.09); // cabeceo hacia el asfalto
    g.translate(x, 0.38, 0.98);
    return g;
  });
  const geo = mergeGeometries(cones);
  cones.forEach((c) => c.dispose());
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { ...uniforms, uColor: { value: new THREE.Color("#BFF6FF") } },
    vertexShader: /* glsl */ `
      attribute float aT;
      varying float vT;
      void main() {
        vT = aT;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying float vT;
      void main() {
        float a = 0.26 * pow(1.0 - vT, 1.6) * smoothstep(0.0, 0.06, vT);
        gl_FragColor = vec4(uColor, a * uOpacity);
      }
    `,
  });
  return new THREE.Mesh(geo ?? undefined, mat);
}

export function createProceduralSedan(options: {
  scale: number;
  bodyColor: string;
  isHero: boolean;
  shadowTexture: THREE.Texture;
}): SedanRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: options.bodyColor,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: "#060E24", metalness: 0.1, roughness: 0.06, clearcoat: 1 });
  const trimMat = new THREE.MeshStandardMaterial({ color: "#070D1E", roughness: 0.65, metalness: 0.2 });

  const body = new THREE.Mesh(extrudeProfile(bodyProfile(), 0.86, 0.05), bodyMat);
  const cabin = new THREE.Mesh(extrudeProfile(cabinProfile(), 0.74, 0.03), glassMat);
  // Techo en color carrocería sobre el cristal: lee como sedán y no como burbuja.
  const roof = new THREE.Mesh(
    extrudeProfile(
      [
        [-0.36, 0.805],
        [0.02, 0.862],
        [0.18, 0.845],
        [0.14, 0.83],
        [0.02, 0.84],
        [-0.36, 0.79],
      ],
      0.66,
      0.02,
    ),
    bodyMat,
  );

  // Parrilla + splitter en una pieza mate.
  const grilleGeo = mergeGeometries([
    new THREE.BoxGeometry(0.56, 0.08, 0.04).translate(0, 0.28, 1.04),
    new THREE.BoxGeometry(0.8, 0.03, 0.12).translate(0, 0.17, 0.99),
  ]);
  const grille = new THREE.Mesh(grilleGeo ?? undefined, trimMat);

  const lamps = mergeGeometries([
    new THREE.BoxGeometry(0.24, 0.035, 0.04).rotateY(0.25).translate(0.29, 0.41, 0.99),
    new THREE.BoxGeometry(0.24, 0.035, 0.04).rotateY(-0.25).translate(-0.29, 0.41, 0.99),
  ]);
  const headlights = new THREE.Mesh(lamps ?? undefined, new THREE.MeshBasicMaterial({ color: "#D8FFFF", toneMapped: false }));
  const taillights = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.035, 0.03).translate(0, 0.47, -1.03),
    new THREE.MeshBasicMaterial({ color: PALETTE.tailRed, toneMapped: false }),
  );

  const beamUniforms = { uOpacity: { value: 1 } };
  const beams = headlightBeams(beamUniforms);
  beams.renderOrder = 3;

  for (const m of [body, cabin, roof, grille]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  bodyPivot.add(body, cabin, roof, grille, headlights, taillights, beams);

  // Ruedas: pivote de giro por esquina; las izquierdas se voltean para mostrar el rin hacia fuera.
  const wheelGeo = wheelGeometry();
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4 });
  const wheels: THREE.Group[] = [];
  for (const [x, z] of [
    [0.37, 0.62],
    [-0.37, 0.62],
    [0.37, -0.62],
    [-0.37, -0.62],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(x, CAR.wheelRadius, z);
    const mesh = new THREE.Mesh(wheelGeo, wheelMat);
    if (x < 0) mesh.rotation.y = Math.PI;
    mesh.castShadow = options.isHero;
    pivot.add(mesh);
    root.add(pivot);
    wheels.push(pivot);
  }

  // Sombra de contacto: ancla el auto al asfalto aunque la sombra direccional sea suave.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 2.5).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: options.shadowTexture, transparent: true, opacity: 0.55, depthWrite: false, color: "#000000" }),
  );
  shadow.position.y = 0.015;
  shadow.renderOrder = 1;
  root.add(shadow);

  root.scale.setScalar(options.scale);

  const fading: { mat: THREE.Material; base: number }[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj === beams) return;
    const mat = obj.material as THREE.Material;
    if (!fading.some((f) => f.mat === mat)) fading.push({ mat, base: mat.opacity });
  });
  let current = 1;
  const setOpacity = (o: number) => {
    if (o === current) return;
    current = o;
    for (const { mat, base } of fading) {
      mat.transparent = o < 1 || base < 1;
      mat.opacity = base * o;
      mat.depthWrite = o >= 1 && base >= 1 && mat !== shadow.material;
    }
    beamUniforms.uOpacity.value = o;
  };
  return { root, bodyPivot, wheels, beamUniforms, scale: options.scale, setOpacity };
}
