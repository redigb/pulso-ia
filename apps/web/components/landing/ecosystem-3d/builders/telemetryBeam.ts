import * as THREE from "three";
import { PALETTE } from "../core/constants";

/**
 * Haz conector entre la plataforma y el cruce: un conducto curvo con dos paquetes de datos
 * que bajan en tiempo real, y un anillo emisor que pulsa cuando cada paquete aterriza.
 */
export function buildTelemetryBeam(start: THREE.Vector3, end: THREE.Vector3) {
  const group = new THREE.Group();
  group.name = "telemetryBeam";

  // Caída en S suave: sale casi vertical de la plataforma y entra tendida sobre el cruce.
  const curve = new THREE.CatmullRomCurve3([
    start.clone(),
    new THREE.Vector3(start.x + 0.15, start.y - 1.4, start.z + 0.2),
    new THREE.Vector3(end.x - 0.55, end.y + 1.05, end.z - 0.6),
    end.clone(),
  ]);

  const uniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(PALETTE.cyanNeon) },
  };
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float f = fract(vUv.x * 2.0 - uTime * 0.65);
        float packet = smoothstep(0.78, 0.96, f) * (1.0 - smoothstep(0.96, 1.0, f));
        float alpha = 0.22 + packet * 0.78;
        gl_FragColor = vec4(uColor * (1.0 + packet * 0.8), alpha);
      }
    `,
  });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.032, 8, false), beamMat);
  group.add(tube);

  // Anillo de aterrizaje sobre el cruce.
  const ringMat = new THREE.MeshBasicMaterial({
    color: PALETTE.cyanNeon,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 48), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(end.x, 0.018, end.z);
  group.add(ring);

  const update = (t: number) => {
    uniforms.uTime.value = t;
    // En u = 1 el paquete (f ≈ 0.9) llega cada 1/0.65 s: el anillo nace en ese instante.
    const phase = (((t * 0.65 - 0.1) % 1) + 1) % 1;
    const k = 1 - (1 - phase) ** 2;
    ring.scale.setScalar(0.8 + k * 1.6);
    ringMat.opacity = (1 - phase) * 0.85;
  };

  return { group, update };
}
