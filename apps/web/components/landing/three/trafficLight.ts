import * as THREE from "three";
import { PULSE_PALETTE, ROAD, SIGNAL } from "./constants";

/*
 * Semáforo minimalista. Espacio local: +Z = sentido de la marcha, +Y arriba, origen en la cara superior del bordillo.
 * La lente mira a −Z (hacia los coches que se acercan) y asoma por la parte superior del cabezal,
 * de modo que el color se lee también desde la cámara elevada.
 */

export type TrafficLightRig = {
  group: THREE.Group;
  /** 0 = cian (paso), 1 = amarillo preventivo. */
  setSignal: (mix: number) => void;
};

const CYAN = new THREE.Color(PULSE_PALETTE.neonCyan);
const YELLOW = new THREE.Color(PULSE_PALETTE.pulseYellow);

export function buildTrafficLight(): TrafficLightRig {
  const group = new THREE.Group();
  group.name = "traffic-light";

  const metal = new THREE.MeshStandardMaterial({ color: "#141C30", metalness: 0.65, roughness: 0.34 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: CYAN.clone(),
    emissive: CYAN.clone(),
    emissiveIntensity: 1.5,
    roughness: 0.25,
    metalness: 0,
  });

  // Base y poste.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.05, 24), metal);
  base.position.y = 0.025;
  group.add(base);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, SIGNAL.postHeight, 16), metal);
  post.position.y = SIGNAL.postHeight / 2;
  post.castShadow = true;
  group.add(post);

  // Cabezal: cápsula estrecha sobre el poste.
  const headH = 0.46;
  const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, headH - 0.24, 6, 18), metal);
  head.position.y = SIGNAL.postHeight + headH / 2 - 0.04;
  head.castShadow = true;
  group.add(head);

  // Lente: semiesfera que sobresale hacia el tráfico.
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), lensMat);
  lens.position.set(0, SIGNAL.postHeight + headH * 0.62, -0.075);
  group.add(lens);

  // Corona luminosa en la cara superior: el estado se lee también desde la cámara elevada.
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.03, 24), lensMat);
  crown.position.y = head.position.y + headH / 2 - 0.02;
  group.add(crown);

  // Luz de bajo alcance: tiñe la calzada junto a la línea de detención, sin halo.
  const glow = new THREE.PointLight(CYAN.clone(), 10, 9, 2);
  glow.position.set(0, SIGNAL.postHeight + 0.2, -0.45);
  group.add(glow);

  // El poste se apoya en la cara superior del bordillo.
  group.position.y = ROAD.curbHeight;
  group.scale.setScalar(SIGNAL.scale);

  const tmp = new THREE.Color();
  return {
    group,
    setSignal: (mix) => {
      tmp.copy(CYAN).lerp(YELLOW, mix);
      lensMat.color.copy(tmp);
      lensMat.emissive.copy(tmp);
      glow.color.copy(tmp);
    },
  };
}
