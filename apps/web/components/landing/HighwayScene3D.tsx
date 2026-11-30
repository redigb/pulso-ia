"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { buildCar, type CarRig } from "./three/carModel";
import { BANK, CAMERA, CAR, FLEET, PAUSE_SCROLL_THRESHOLD, PULSE_PALETTE, RENDER, SIGNAL } from "./three/constants";
import { disposeThreeScene } from "./three/disposeScene";
import { buildHighway, createHighwayCurve, sampleFrame } from "./three/highwayGeometry";
import { createRoomEnvironment } from "./three/materials";
import {
  alertLevel,
  edgeLevel,
  normalMotion,
  oncomingMotion,
  preventiveMotion,
  signalMix,
  type Motion,
} from "./three/traffic";
import { buildTrafficLight } from "./three/trafficLight";

type Props = {
  /** Progreso global de scroll (0 → 1), escrito por la página sin re-render. */
  scrollProgressRef: { current: number };
  className?: string;
};

/* Temporales de módulo: el loop no asigna memoria (zero-GC). */
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _r = new THREE.Vector3();
const _n = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _t2 = new THREE.Vector3();
const _r2 = new THREE.Vector3();
const _n2 = new THREE.Vector3();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _look = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _quatLocal = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");

function isSoftwareRenderer() {
  try {
    const probe = document.createElement("canvas");
    const gl = (probe.getContext("webgl2") ?? probe.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { supported: false, software: false };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { supported: true, software: /SwiftShader|llvmpipe|softpipe/i.test(name) };
  } catch {
    return { supported: false, software: false };
  }
}

type Vehicle = {
  rig: CarRig;
  motion: Motion;
  plan: (t: number, length: number, out: Motion) => Motion;
  /** +1 baja con la curva (carril derecho), −1 sube por el carril contrario. */
  dir: 1 | -1;
  bank: number;
  brakes: boolean;
};

/** Campo de visión vertical que conserva el horizontal de referencia en cualquier formato. */
function fovForAspect(aspect: number) {
  const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(CAMERA.fov) / 2) * CAMERA.refAspect);
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hHalf) / aspect));
}

export function HighwayScene3D({ scrollProgressRef, className }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    const chip = chipRef.current;
    if (!mount || !chip) return;

    const { supported, software } = isSoftwareRenderer();
    if (!supported) {
      mount.dataset.webgl = "unsupported";
      return;
    }

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarsePointer = window.matchMedia("(pointer: coarse)").matches;

    /* ── Renderer ── */
    const renderer = new THREE.WebGLRenderer({
      antialias: !software,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = RENDER.exposure;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, software ? 1 : RENDER.maxPixelRatio));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.opacity = "0";
    canvas.style.transition = "opacity 600ms cubic-bezier(0.22, 1, 0.36, 1)";
    canvas.setAttribute("aria-hidden", "true");
    mount.prepend(canvas);

    /* ── Escena y entorno procedural ── */
    const scene = new THREE.Scene();
    const envTarget = createRoomEnvironment(renderer);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = RENDER.envIntensity;

    const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);
    camera.position.copy(CAMERA.basePos);
    camera.lookAt(CAMERA.target);

    /* ── Contenido ── */
    const curve = createHighwayCurve();
    const length = curve.getLength();
    const highway = buildHighway(renderer, curve);
    scene.add(highway.group);

    /* ── Luces: cielo difuso, una clave neutra fija con sombra que cubre todo el trazado y un contraluz ── */
    scene.add(new THREE.HemisphereLight("#5A78C0", "#060D22", 0.7));
    const box = new THREE.Box3().setFromObject(highway.road);
    const center = box.getCenter(new THREE.Vector3());
    const key = new THREE.DirectionalLight("#EEF3FF", 1.35);
    key.position.copy(center).add(new THREE.Vector3(10, 26, 12));
    key.target.position.copy(center);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 1;
    key.shadow.camera.left = -half;
    key.shadow.camera.right = half;
    key.shadow.camera.top = half;
    key.shadow.camera.bottom = -half;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 90;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.03;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight("#B9C9EC", 0.35);
    rim.position.set(-8, 4, -10);
    scene.add(rim);

    // Semáforo en el borde exterior de la curva principal.
    const signal = buildTrafficLight();
    sampleFrame(curve, SIGNAL.s / length, _p, _t, _r, _n);
    _x.copy(_r).negate();
    _mat4.makeBasis(_x, _n, _t);
    signal.group.quaternion.setFromRotationMatrix(_mat4);
    signal.group.position.add(_p.addScaledVector(_r, SIGNAL.lateral));
    scene.add(signal.group);

    // Flota.
    const makeVehicle = (
      look: (typeof FLEET)[keyof typeof FLEET],
      plan: Vehicle["plan"],
      dir: 1 | -1,
      brakes: boolean,
    ): Vehicle => {
      const rig = buildCar(look);
      rig.group.visible = false;
      scene.add(rig.group);
      return { rig, plan, dir, brakes, bank: 0, motion: { s: 0, speed: 0, accel: 0, active: false } };
    };
    const normal = makeVehicle(FLEET.normal, normalMotion, 1, false);
    const preventive = makeVehicle(FLEET.preventive, preventiveMotion, 1, true);
    const oncoming = makeVehicle(FLEET.oncoming, oncomingMotion, -1, false);
    const fleet = [normal, preventive, oncoming];

    // Pulso de caída de actividad: un anillo fijo y uno que se expande, ambos discretos.
    const pulseColor = new THREE.Color(PULSE_PALETTE.pulseYellow);
    const ringMat = new THREE.MeshStandardMaterial({
      color: pulseColor,
      emissive: pulseColor,
      emissiveIntensity: 0.6,
      roughness: 0.4,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const waveMat = ringMat.clone();
    const ringGeo = new THREE.TorusGeometry(0.95, 0.03, 8, 64);
    ringGeo.rotateX(Math.PI / 2);
    const pulse = new THREE.Group();
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const wave = new THREE.Mesh(ringGeo, waveMat);
    pulse.add(ring, wave);
    pulse.visible = false;
    scene.add(pulse);

    const renderFrame = () => renderer.render(scene, camera);

    /* ── Tamaño ── */
    let width = 1;
    let height = 1;
    const resize = () => {
      width = Math.max(1, mount.clientWidth);
      height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = fovForAspect(camera.aspect);
      camera.updateProjectionMatrix();
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);

    /* ── Puntero (paralaje) ── */
    const targetPointer = { x: 0, y: 0 };
    const smoothPointer = { x: 0, y: 0 };
    const parallaxEnabled = !reduceMotion && !coarsePointer;
    const onPointerMove = (e: PointerEvent) => {
      targetPointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      targetPointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    if (parallaxEnabled) window.addEventListener("pointermove", onPointerMove, { passive: true });

    /* ── Reloj de la coreografía ── */
    // Con movimiento reducido todo sucede más despacio y el pulso no se expande.
    const timeScale = reduceMotion ? 0.55 : 1;
    // Arranca con el vehículo 1 ya en cuadro: no hay un primer instante vacío.
    let clock = 2.4;
    let firstFrame = true;
    let chipShown = -1;
    const timer = new THREE.Timer();
    timer.connect(document);

    const placeVehicle = (v: Vehicle, dt: number) => {
      const m = v.plan(clock, length, v.motion);
      v.rig.group.visible = m.active;
      if (!m.active) return;

      const s = THREE.MathUtils.clamp(m.s, 0, length);
      sampleFrame(curve, s / length, _p, _t, _r, _n);
      // Curvatura lateral firmada (κ) para el alabeo: v²·κ es la aceleración lateral.
      const ahead = Math.min(s + 0.4, length);
      const back = Math.max(ahead - 0.4, 0);
      sampleFrame(curve, ahead / length, _p2, _t2, _r2, _n2);
      sampleFrame(curve, back / length, _p2, _x, _r2, _n2);
      const kappa = _t2.sub(_x).dot(_r) / Math.max(ahead - back, 1e-3);

      _p.addScaledVector(_r, CAR.laneOffset * v.dir);
      if (v.dir === 1) {
        _x.copy(_r).negate();
        _z.copy(_t);
      } else {
        _x.copy(_r);
        _z.copy(_t).negate();
      }
      _mat4.makeBasis(_x, _n, _z);
      _quat.setFromRotationMatrix(_mat4);

      const lateral = m.speed * m.speed * kappa * v.dir;
      const targetBank = THREE.MathUtils.clamp(lateral * BANK.gain, -BANK.max, BANK.max);
      v.bank = THREE.MathUtils.damp(v.bank, targetBank, BANK.lambda, dt);
      const pitch = THREE.MathUtils.clamp(-m.accel * BANK.pitchGain, -BANK.pitchMax, BANK.pitchMax);
      _euler.set(pitch, 0, v.bank);
      _quatLocal.setFromEuler(_euler);
      v.rig.group.quaternion.copy(_quat).multiply(_quatLocal);
      v.rig.group.position.copy(_p);

      // Giro de ruedas proporcional a la distancia recorrida (determinista).
      const travelled = v.dir === 1 ? s : length - s;
      const wheelAngle = travelled / CAR.wheelRadius;
      for (const w of v.rig.wheels) w.rotation.x = wheelAngle;

      v.rig.setLightLevel(edgeLevel(s, length));
      if (v.brakes) v.rig.setBrake(THREE.MathUtils.clamp(-m.accel / 1.2, 0, 1) + (m.speed < 0.05 ? 0.35 : 0));
    };

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      timer.update();
      const dt = Math.min(timer.getDelta(), 0.05);
      clock += dt * timeScale;
      const scroll = scrollProgressRef.current;

      for (const v of fleet) placeVehicle(v, dt);
      signal.setSignal(signalMix(clock));

      // Pulso sobre el vehículo preventivo mientras espera.
      const alert = preventive.motion.active ? alertLevel(clock) : 0;
      pulse.visible = alert > 0.002;
      if (pulse.visible) {
        pulse.position.copy(preventive.rig.group.position);
        pulse.position.y += 0.9;
        ringMat.opacity = 0.9 * alert;
        if (reduceMotion) {
          wave.visible = false;
        } else {
          const phase = (clock % 1.4) / 1.4;
          const k = 1 - (1 - phase) ** 3;
          wave.scale.setScalar(1 + k * 0.7);
          waveMat.opacity = 0.7 * (1 - phase) * alert;
        }
      }

      // Cámara: paralaje amortiguado + descenso con el scroll.
      if (parallaxEnabled) {
        smoothPointer.x = THREE.MathUtils.damp(smoothPointer.x, targetPointer.x, CAMERA.parallax.lambda, dt);
        smoothPointer.y = THREE.MathUtils.damp(smoothPointer.y, targetPointer.y, CAMERA.parallax.lambda, dt);
      }
      camera.position.set(
        CAMERA.basePos.x + smoothPointer.x * CAMERA.parallax.x,
        CAMERA.basePos.y + smoothPointer.y * CAMERA.parallax.y - scroll * CAMERA.scrollDrop,
        CAMERA.basePos.z - smoothPointer.x * CAMERA.parallax.z,
      );
      camera.lookAt(
        _look.set(
          CAMERA.target.x + smoothPointer.x * CAMERA.parallax.lookX,
          CAMERA.target.y + smoothPointer.y * CAMERA.parallax.lookY - scroll * CAMERA.scrollDrop,
          CAMERA.target.z,
        ),
      );
      camera.updateMatrixWorld();

      // Etiqueta HTML anclada sobre el pulso (nítida a cualquier resolución).
      const shown = Math.round(alert * 100) / 100;
      if (shown > 0) {
        _proj.copy(preventive.rig.group.position);
        _proj.y += 0.6;
        _proj.project(camera);
        const px = (_proj.x * 0.5 + 0.5) * width;
        const py = (-_proj.y * 0.5 + 0.5) * height;
        chip.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(28px, -50%) translateX(${((1 - alert) * -6).toFixed(1)}px)`;
      }
      if (shown !== chipShown) {
        chipShown = shown;
        chip.style.opacity = String(shown);
      }

      renderFrame();

      if (firstFrame) {
        firstFrame = false;
        canvas.style.opacity = "1";
      }
    };

    /* ── Pausa inteligente fuera del hero ── */
    let rafId = 0;
    let running = false;
    let heroVisible = true;
    const start = () => {
      if (running) return;
      running = true;
      timer.reset();
      rafId = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
    };
    const evaluate = () => {
      if (!heroVisible && scrollProgressRef.current > PAUSE_SCROLL_THRESHOLD) stop();
      else if (heroVisible) start();
    };
    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        heroVisible = entry.isIntersecting;
        evaluate();
      },
      { threshold: 0 },
    );
    intersectionObserver.observe(mount);
    start();

    return () => {
      stop();
      timer.dispose();
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      disposeThreeScene(scene, renderer, null, envTarget);
    };
  }, [scrollProgressRef]);

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="Tres vehículos recorren una autopista. Cuando se detecta una caída de actividad 14 días antes del atraso, el semáforo pasa a amarillo y uno de ellos se detiene de forma preventiva."
      className={`relative overflow-hidden ${className ?? ""}`}
    >
      <div
        ref={chipRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 rounded-[10px] border border-[#FFD000]/35 bg-[#0A1538]/90 px-3 py-2 whitespace-nowrap opacity-0 shadow-[0_6px_18px_rgba(2,6,23,0.45)] will-change-transform"
      >
        <p className="flex items-center gap-2 text-[12.5px] leading-none font-semibold text-white">
          <span className="size-1.5 rounded-full bg-[#FFD000]" />
          Caída de actividad
        </p>
        <p className="mt-1.5 text-[11.5px] leading-none text-[#C9D3EA]">Detectada 14 días antes del atraso</p>
      </div>
    </div>
  );
}

export default HighwayScene3D;
