import * as THREE from "three";
import { PALETTE } from "../core/constants";

/** Pin de ubicación: gota invertida con perforación central, extruida con bisel. */
function pinGeometry() {
  const r = 0.26;
  const tip = 0.6;
  const spread = Math.acos(r / tip);
  const a0 = -Math.PI / 2 + spread;
  const a1 = -Math.PI / 2 - spread + Math.PI * 2;

  const shape = new THREE.Shape();
  shape.moveTo(0, -tip);
  shape.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
  shape.absarc(0, 0, r, a0, a1, false);
  shape.lineTo(0, -tip);

  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.1, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 32,
  });
  geo.center();
  // La punta queda a la altura del origen del grupo levitante.
  geo.translate(0, 0.17, 0);
  return geo;
}

export function buildGpsPin() {
  const group = new THREE.Group();
  group.name = "gpsPin";

  const pin = new THREE.Mesh(
    pinGeometry(),
    new THREE.MeshStandardMaterial({
      color: PALETTE.cyanNeon,
      emissive: "#00A8C6",
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.3,
    }),
  );
  pin.castShadow = true;
  group.add(pin);

  // Dos anillos concéntricos bajo el auto, desfasados medio ciclo.
  const ringGeo = new THREE.RingGeometry(0.45, 0.56, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = [0, 0.5].map((offset) => {
    const mat = new THREE.MeshBasicMaterial({
      color: PALETTE.cyanNeon,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.y = 0.022;
    mesh.renderOrder = 2;
    group.add(mesh);
    return { mesh, mat, offset };
  });

  return { group, pin, rings };
}

export type GpsPin = ReturnType<typeof buildGpsPin>;
