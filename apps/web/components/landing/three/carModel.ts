import * as THREE from "three";
import { CAR, PULSE_PALETTE } from "./constants";
import { neonMaterial } from "./materials";

/*
 * Espacio local del vehículo: +Z hacia delante, +Y arriba, pivote en el contacto de los neumáticos (y = 0).
 * Los perfiles laterales se dibujan en (x = longitudinal, y = altura) y se extruyen a lo ancho.
 */

type ProfileOpts = { width: number; bevelThickness: number; bevelSize: number; bevelSegments?: number };

function sideProfileGeometry(shape: THREE.Shape, { width, bevelThickness, bevelSize, bevelSegments = 5 }: ProfileOpts) {
  const depth = Math.max(0.01, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2); // longitudinal X → Z
  geo.computeVertexNormals();
  return geo;
}

function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Perfil coupé: capó afilado, pasos de rueda moldeados, cintura alta y trasera fastback. */
function bodyShape() {
  const wb = CAR.wheelBase;
  const archR = 0.3;
  const archY = CAR.wheelRadius;
  const bottom = 0.26;
  const dx = Math.sqrt(archR * archR - (bottom - archY) ** 2);
  const a0 = Math.PI - Math.atan2(bottom - archY, dx);
  const a1 = Math.atan2(bottom - archY, dx);

  const s = new THREE.Shape();
  s.moveTo(-0.975, 0.31);
  s.lineTo(-wb - dx, bottom);
  s.absarc(-wb, archY, archR, a0, a1, true);
  s.lineTo(wb - dx, bottom);
  s.absarc(wb, archY, archR, a0, a1, true);
  s.lineTo(0.965, 0.27);
  s.bezierCurveTo(1.0, 0.29, 1.0, 0.36, 0.95, 0.4); // morro
  s.bezierCurveTo(0.72, 0.45, 0.46, 0.5, 0.24, 0.52); // capó descendente
  s.lineTo(-0.68, 0.545); // cintura
  s.bezierCurveTo(-0.88, 0.55, -0.975, 0.5, -0.99, 0.42); // cola fastback
  s.lineTo(-0.975, 0.31);
  return s;
}

function canopyShape() {
  const s = new THREE.Shape();
  s.moveTo(0.3, 0.5);
  s.bezierCurveTo(0.16, 0.6, 0.06, 0.7, -0.08, 0.735); // parabrisas
  s.bezierCurveTo(-0.24, 0.755, -0.4, 0.75, -0.52, 0.72); // techo
  s.bezierCurveTo(-0.7, 0.66, -0.82, 0.56, -0.88, 0.5); // luneta fastback
  s.lineTo(0.3, 0.5);
  return s;
}

function buildWheel(side: 1 | -1, tire: THREE.Material, rim: THREE.Material, ring: THREE.Material) {
  const wheel = new THREE.Group();
  const r = CAR.wheelRadius;

  const lathePts = [
    new THREE.Vector2(0.12, -0.08),
    new THREE.Vector2(0.178, -0.086),
    new THREE.Vector2(0.198, -0.064),
    new THREE.Vector2(r, 0),
    new THREE.Vector2(0.198, 0.064),
    new THREE.Vector2(0.178, 0.086),
    new THREE.Vector2(0.12, 0.08),
  ];
  const tireGeo = new THREE.LatheGeometry(lathePts, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, tire);
  tireMesh.castShadow = true;
  wheel.add(tireMesh);

  const rimGeo = new THREE.CylinderGeometry(0.128, 0.128, 0.15, 28);
  rimGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(rimGeo, rim));

  // Radios: hacen legible el giro de la rueda.
  const spokeGeo = new THREE.BoxGeometry(0.02, 0.2, 0.03);
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(spokeGeo, rim);
    spoke.position.x = side * 0.078;
    spoke.rotation.x = (i / 5) * Math.PI * 2;
    spoke.translateY(0.05);
    wheel.add(spoke);
  }

  const ringGeo = new THREE.TorusGeometry(0.145, 0.012, 10, 28);
  ringGeo.rotateY(Math.PI / 2);
  const ringMesh = new THREE.Mesh(ringGeo, ring);
  ringMesh.position.x = side * 0.082;
  wheel.add(ringMesh);
  return wheel;
}

export type CarRig = {
  group: THREE.Group;
  wheels: THREE.Group[];
  /** Atenúa faros y pilotos (0 = apagado, 1 = pleno) para el reinicio del bucle. */
  setLightLevel: (level: number) => void;
  /** Intensidad de las luces de freno (0 = circulando, 1 = frenada plena). */
  setBrake: (amount: number) => void;
};

export type CarLook = {
  body: string;
  headlight: string;
  accent: string;
};

const DEFAULT_LOOK: CarLook = {
  body: PULSE_PALETTE.carBody,
  headlight: "#B8FBFF",
  accent: PULSE_PALETTE.neonCyan,
};

export function buildCar(look: CarLook = DEFAULT_LOOK): CarRig {
  const group = new THREE.Group();
  group.name = "car";

  // Satinado: metal medio y rugosidad suave, reflejos amplios en lugar de destellos.
  const bodyMat = new THREE.MeshStandardMaterial({
    color: look.body,
    metalness: 0.55,
    roughness: 0.3,
    envMapIntensity: 1.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: "#050B1C",
    metalness: 0.3,
    roughness: 0.12,
    envMapIntensity: 1.5,
  });
  const underMat = new THREE.MeshStandardMaterial({ color: "#070D1F", roughness: 0.72, metalness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: "#0B0F1A", roughness: 0.86, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: "#1A2233", roughness: 0.25, metalness: 0.85 });
  const ringMat = neonMaterial(look.accent, 0.35);
  const skirtThreadMat = neonMaterial(look.accent, 0.25);

  // 1 · Base / difusor.
  const underGeo = new THREE.ExtrudeGeometry(roundedRect(CAR.length - 0.2, CAR.width - 0.12, 0.16), {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  underGeo.rotateX(-Math.PI / 2);
  underGeo.rotateY(-Math.PI / 2);
  const under = new THREE.Mesh(underGeo, underMat);
  under.position.y = 0.13;
  under.name = "chassisUnderbody";
  group.add(under);

  // 2 · Carrocería esculpida.
  const shell = new THREE.Mesh(
    sideProfileGeometry(bodyShape(), { width: CAR.width, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 5 }),
    bodyMat,
  );
  shell.castShadow = true;
  shell.name = "bodyShell";
  group.add(shell);

  // 3 · Faldones laterales con hilo cian.
  const skirtLen = CAR.wheelBase * 2 - 0.7;
  const skirtGeo = new THREE.BoxGeometry(0.05, 0.07, skirtLen);
  const threadGeo = new THREE.BoxGeometry(0.014, 0.012, skirtLen - 0.06);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, underMat);
    skirt.position.set(side * (CAR.width / 2 - 0.02), 0.2, 0);
    skirt.name = "sideSkirt";
    group.add(skirt);
    const thread = new THREE.Mesh(threadGeo, skirtThreadMat);
    thread.position.set(side * (CAR.width / 2 + 0.006), 0.17, 0);
    group.add(thread);
  }

  // 4 · Cabina panorámica.
  const canopy = new THREE.Mesh(
    sideProfileGeometry(canopyShape(), { width: CAR.width * 0.78, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 4 }),
    glassMat,
  );
  canopy.castShadow = true;
  canopy.name = "glassCanopy";
  group.add(canopy);

  // 5 · Ruedas multipieza.
  const wheels: THREE.Group[] = [];
  for (const [x, z, name] of [
    [1, 1, "wheelFL"],
    [-1, 1, "wheelFR"],
    [1, -1, "wheelRL"],
    [-1, -1, "wheelRR"],
  ] as const) {
    const w = buildWheel(x, tireMat, rimMat, ringMat);
    w.position.set(x * CAR.track, CAR.wheelRadius, z * CAR.wheelBase);
    w.name = name;
    wheels.push(w);
    group.add(w);
  }

  // 6 · Faros LED afilados (sin conos ni luz proyectada: acabado mate).
  const headMat = new THREE.MeshStandardMaterial({
    color: "#FFFFFF",
    emissive: look.headlight,
    emissiveIntensity: 0.9,
    side: THREE.DoubleSide,
  });
  const headShape = new THREE.Shape();
  headShape.moveTo(0, 0);
  headShape.lineTo(0.27, 0.025);
  headShape.lineTo(0.235, 0.07);
  headShape.lineTo(0.02, 0.048);
  headShape.lineTo(0, 0);
  const headGeo = new THREE.ExtrudeGeometry(headShape, { depth: 0.03, bevelEnabled: false });
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(headGeo, headMat);
    head.scale.x = side;
    head.position.set(side * 0.13, 0.385, 1.045);
    head.rotation.x = -0.55;
    head.rotation.y = side * 0.18;
    head.name = "headlight";
    group.add(head);
  }

  // 7 · Pilotos traseros: barra continua con extremos rojos y acento central cian.
  const tailRedMat = neonMaterial(PULSE_PALETTE.tailLight, 0.8);
  const tailCyanMat = neonMaterial(look.accent, 0.4);
  const tailEnd = new THREE.BoxGeometry(0.2, 0.04, 0.02);
  for (const side of [-1, 1]) {
    const t = new THREE.Mesh(tailEnd, tailRedMat);
    t.position.set(side * 0.31, 0.5, -1.085);
    group.add(t);
  }
  const tailCenter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.014, 0.016), tailCyanMat);
  tailCenter.position.set(0, 0.5, -1.088);
  group.add(tailCenter);

  const base = {
    head: headMat.emissiveIntensity,
    red: tailRedMat.emissiveIntensity,
    cyan: tailCyanMat.emissiveIntensity,
  };

  let lightLevel = 1;
  let brake = 0;

  return {
    group,
    wheels,
    setLightLevel: (level) => {
      lightLevel = level;
      headMat.emissiveIntensity = base.head * level;
      tailRedMat.emissiveIntensity = (base.red + brake * 1.6) * level;
      tailCyanMat.emissiveIntensity = base.cyan * level;
    },
    setBrake: (amount) => {
      brake = amount;
      tailRedMat.emissiveIntensity = (base.red + brake * 1.6) * lightLevel;
    },
  };
}
