import * as THREE from "three";
import { buildFloatingPlatform } from "../builders/floatingPlatform";
import { buildGpsPin } from "../builders/gpsPin";
import { buildHologramCharts } from "../builders/hologramCharts";
import { buildLegoTower, TOWER_RAY_LAYER } from "../builders/legoTower";
import { buildRoadSystem } from "../builders/roadSystem";
import { buildTelemetryBeam } from "../builders/telemetryBeam";
import { buildTerrainRelief } from "../builders/terrainRelief";
import { createProceduralSedan, type SedanRig } from "../builders/vehicleBuilder";
import { CAMERA, CAR, PALETTE, PLATFORM, RENDER, TOWER, WORLD_YAW } from "../core/constants";
import { disposeEcosystemScene } from "../core/dispose";
import { createMaterials, createRoomEnvironment } from "../core/materials";
import { createContactShadow } from "../core/textures";

/* Temporales de módulo: tick() no asigna memoria (zero-GC). */
const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _tanNext = new THREE.Vector3();
const _cross = new THREE.Vector3();
const _look = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _colorA = new THREE.Color(PALETTE.cyanNeon);
const _colorB = new THREE.Color(PALETTE.goldRisk);
const _ndc = new THREE.Vector2();
const _hits: THREE.Intersection[] = [];

const { damp, clamp } = THREE.MathUtils;

/** Avenida principal por el carril derecho, con un leve ajuste de trayectoria al cruzar la intersección. */
function mainCarCurve() {
  const z = CAR.laneZ;
  const zc = CAR.laneZCross;
  return new THREE.CatmullRomCurve3(
    [
      [-21, z],
      [-12, z],
      [-6, z],
      [-3.4, (z + zc) / 2],
      [0, zc],
      [3.4, (z + zc) / 2],
      [6, z],
      [12, z],
      [21, z],
    ].map(([x, zz]) => new THREE.Vector3(x, 0, zz)),
    false,
    "centripetal",
  );
}

type CarMotion = {
  rig: SedanRig;
  curve: THREE.Curve<THREE.Vector3>;
  length: number;
  speed: number; // vueltas por segundo
  offset: number;
  roll: number;
  wheelAngle: number;
  fadeEdges: boolean;
};

export type EcosystemOptions = {
  software: boolean;
  reduceMotion: boolean;
};

export function createEcosystem(renderer: THREE.WebGLRenderer, opts: EcosystemOptions) {
  const scene = new THREE.Scene();
  const env = createRoomEnvironment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = RENDER.envIntensity;
  scene.environmentRotation.set(0, Math.PI * 0.35, 0);

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);

  /* ── Luces: relleno frío, clave con sombra y contraluz cian ── */
  scene.add(new THREE.HemisphereLight("#2949A8", "#050B1D", 0.95));
  const key = new THREE.DirectionalLight("#DCEBFF", 1.85);
  key.position.set(-8, 16, 10);
  key.castShadow = !opts.software;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(PALETTE.cyanNeon, 1.15);
  rim.position.set(10, 6, -9);
  scene.add(rim);

  /* ── Diorama: se construye en ejes ortogonales y se gira como un todo ── */
  const world = new THREE.Group();
  world.rotation.y = WORLD_YAW;
  scene.add(world);

  const materials = createMaterials();
  const roads = buildRoadSystem(materials);
  world.add(roads.group, buildTerrainRelief());

  const platform = buildFloatingPlatform(renderer, materials);
  world.add(platform.group);

  const [px, py, pz] = PLATFORM.position;
  const half = PLATFORM.size / 2 - 0.45;
  // El haz sale de la esquina del tablero más cercana al cruce.
  const beam = buildTelemetryBeam(
    new THREE.Vector3(px - Math.sign(px) * half, py - 0.12, pz - Math.sign(pz) * half),
    new THREE.Vector3(0.9, 0.05, -0.9),
  );
  world.add(beam.group);

  const shadowTex = createContactShadow(renderer);
  const hero = createProceduralSedan({ scale: 1, bodyColor: PALETTE.blueCarMain, isHero: true, shadowTexture: shadowTex });
  world.add(hero.root);
  const pin = buildGpsPin();
  hero.root.add(pin.group);

  const scout = createProceduralSedan({
    scale: CAR.platformScale,
    bodyColor: PALETTE.blueCarLight,
    isHero: false,
    shadowTexture: shadowTex,
  });
  scout.beamUniforms.uOpacity.value = 0.55;
  platform.group.add(scout.root);

  const tower = buildLegoTower(renderer);
  world.add(tower.group);

  // Rumbo (en el espacio del diorama) que encara la cámara de escritorio: los paneles se leen de frente.
  const [cx, , cz] = CAMERA.desktop.dir;
  const towardCamera = Math.atan2(cx, cz) - WORLD_YAW;
  tower.group.rotation.y = towardCamera + 0.28;
  const holo = buildHologramCharts(renderer, towardCamera);
  world.add(holo.group);

  const mainCurve = mainCarCurve();
  const cars: CarMotion[] = [
    {
      rig: hero,
      curve: mainCurve,
      length: mainCurve.getLength(),
      speed: CAR.mainSpeed,
      offset: 0.34,
      roll: 0,
      wheelAngle: 0,
      fadeEdges: true,
    },
    {
      rig: scout,
      curve: platform.route,
      length: platform.route.getLength(),
      speed: CAR.platformLapsPerSec,
      offset: 0,
      roll: 0,
      wheelAngle: 0,
      fadeEdges: false,
    },
  ];

  /* ── Encuadre ── */
  let width = 1;
  let height = 1;
  let frame: (typeof CAMERA)["desktop"] | (typeof CAMERA)["compact"] = CAMERA.desktop;
  const basePos = new THREE.Vector3();
  const placeBase = () => {
    const [dx, dy, dz] = frame.dir;
    const [tx, ty, tz] = frame.target;
    basePos.set(dx, dy, dz).normalize().multiplyScalar(frame.dist).add(_look.set(tx, ty, tz));
  };
  placeBase();
  const resize = (w: number, h: number) => {
    width = Math.max(1, w);
    height = Math.max(1, h);
    renderer.setSize(width, height, false);
    frame = window.innerWidth >= 1024 ? CAMERA.desktop : CAMERA.compact;
    placeBase();
    camera.aspect = width / height;
    // Desplaza la proyección (no la cámara): el diorama se corre a la derecha sin deformar la perspectiva.
    camera.setViewOffset(width, height, frame.shift * width, 0, width, height);
    camera.updateProjectionMatrix();
  };

  /* ── Puntero: paralaje + hover de la torre ── */
  const raycaster = new THREE.Raycaster();
  raycaster.layers.set(TOWER_RAY_LAYER);
  const towerBodies = tower.blocks.map((b) => b.body);
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, inside: false, dirty: false, lastCast: 0 };
  let hovered = -1;

  const setPointer = (ndcX: number, ndcY: number, inside: boolean) => {
    pointer.x = clamp(ndcX, -1, 1);
    pointer.y = clamp(ndcY, -1, 1);
    pointer.inside = inside;
    pointer.dirty = true;
  };

  const castHover = () => {
    pointer.dirty = false;
    if (!pointer.inside) {
      hovered = -1;
      return hovered;
    }
    _ndc.set(pointer.x, pointer.y);
    raycaster.setFromCamera(_ndc, camera);
    _hits.length = 0;
    raycaster.intersectObjects(towerBodies, false, _hits);
    hovered = _hits.length > 0 ? (_hits[0].object.userData.blockIndex as number) : -1;
    return hovered;
  };

  /* ── Coreografía ── */
  const placeCar = (car: CarMotion, t: number, dt: number) => {
    const u = (((t * car.speed + car.offset) % 1) + 1) % 1;
    car.curve.getPointAt(u, _pos);
    car.curve.getTangentAt(u, _tan);
    const ahead = car.fadeEdges ? Math.min(u + 0.015, 1) : (u + 0.015) % 1;
    car.curve.getTangentAt(ahead, _tanNext);
    const root = car.rig.root;
    root.position.copy(_pos);
    root.rotation.y = Math.atan2(_tan.x, _tan.z);

    // Alabeo hacia el exterior de la curva + micro-suspensión.
    const curvature = _cross.crossVectors(_tan, _tanNext).y;
    car.roll = damp(car.roll, clamp(curvature * 6, -0.09, 0.09), 6, dt);
    car.rig.bodyPivot.rotation.z = car.roll;
    car.rig.bodyPivot.position.y = Math.sin(t * 9) * 0.008;

    // Giro real de ruedas: distancia recorrida / radio (en unidades locales del auto).
    car.wheelAngle += (dt * car.speed * car.length) / (CAR.wheelRadius * car.rig.scale);
    for (const w of car.rig.wheels) w.rotation.x = car.wheelAngle;

    if (car.fadeEdges) {
      const edge = Math.min(u / 0.08, (1 - u) / 0.08, 1);
      car.rig.setOpacity(Math.round(edge * edge * (3 - 2 * edge) * 100) / 100);
    }
    return u;
  };

  const tick = (t: number, dt: number, scroll: number, parallax: boolean) => {
    placeCar(cars[0], t, dt);
    const scoutU = placeCar(cars[1], t, dt);
    platform.trailMat.uniforms.uHead.value = scoutU;
    platform.group.position.y = platform.baseY + Math.sin(t * 0.9) * PLATFORM.floatAmp;

    beam.update(t);

    // Pin GPS: levita y gira sin heredar el alabeo; anillos cian → oro.
    pin.pin.position.y = 1.55 + Math.sin(t * 2.6) * 0.11;
    pin.pin.rotation.y = t * 1.15;
    for (const r of pin.rings) {
      const phase = (t * 0.85 + r.offset) % 1;
      r.mesh.scale.setScalar(0.8 + phase * 1.5);
      r.mat.color.lerpColors(_colorA, _colorB, phase);
      r.mat.opacity = (1 - phase) * (1 - phase);
    }

    holo.panel.position.y = holo.panelBaseY + Math.sin(t * 1.1) * 0.06;

    // Hover a ~30 Hz como máximo.
    if (pointer.dirty && t - pointer.lastCast > 1 / 30) {
      pointer.lastCast = t;
      castHover();
    }
    tower.blocks.forEach((b, i) => {
      const on = i === hovered;
      b.z = damp(b.z, on ? TOWER.hoverZ : 0, 8, dt);
      b.glow = damp(b.glow, on ? 0.38 : 0.08, 8, dt);
      b.material.emissiveIntensity = b.glow;
      b.group.position.set(0, b.baseY + Math.sin(t * 1.55 + i * 0.55) * 0.055, b.z);
    });

    // Cámara con paralaje amortiguado y descenso suave con el scroll.
    if (parallax) {
      pointer.sx = damp(pointer.sx, pointer.x, CAMERA.parallax.lambda, dt);
      pointer.sy = damp(pointer.sy, pointer.y, CAMERA.parallax.lambda, dt);
    }
    const [lx, ly, lz] = frame.target;
    const drop = scroll * CAMERA.scrollDrop;
    _camPos.set(basePos.x + pointer.sx * CAMERA.parallax.x, basePos.y + pointer.sy * CAMERA.parallax.y - drop, basePos.z);
    camera.position.copy(_camPos);
    camera.lookAt(_look.set(lx, ly - drop * 0.6, lz));

    renderer.render(scene, camera);
  };

  /** Estado estático legible (movimiento reducido): hover instantáneo, sin amortiguar. */
  const renderStatic = (t: number) => {
    placeCar(cars[0], t, 0);
    placeCar(cars[1], t, 0);
    tower.blocks.forEach((b, i) => {
      const on = i === hovered;
      b.z = on ? TOWER.hoverZ : 0;
      b.material.emissiveIntensity = on ? 0.38 : 0.08;
      b.group.position.set(0, b.baseY, b.z);
    });
    beam.update(t);
    for (const r of pin.rings) {
      r.mesh.scale.setScalar(0.8 + r.offset * 1.5);
      r.mat.opacity = (1 - r.offset) * (1 - r.offset);
    }
    pin.pin.position.y = 1.55;
    pin.pin.rotation.y = 0.6;
    const [lx, ly, lz] = frame.target;
    camera.position.copy(basePos);
    camera.lookAt(_look.set(lx, ly, lz));
    renderer.render(scene, camera);
  };

  const redrawLabels = () => {
    tower.redrawLabels();
    holo.redraw();
  };

  const dispose = () => disposeEcosystemScene(scene, renderer, env);

  return {
    tick,
    renderStatic,
    resize,
    setPointer,
    castHover,
    getHovered: () => hovered,
    redrawLabels,
    dispose,
  };
}

export type Ecosystem = ReturnType<typeof createEcosystem>;
