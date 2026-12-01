import * as THREE from "three";
import { PALETTE } from "../core/constants";
import { createHoloCardTexture } from "../core/textures";

/** Cortina vertical bajo la tendencia: degradado cian 0.32 → 0 hacia el relieve. */
function curtainMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { uColor: { value: new THREE.Color(PALETTE.cyanNeon) } },
    vertexShader: /* glsl */ `
      varying float vH;
      void main() {
        vH = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vH;
      void main() {
        gl_FragColor = vec4(uColor, 0.32 * vH * vH);
      }
    `,
  });
}

/**
 * Gráficos holográficos auxiliares. `facing` es el rumbo (en el espacio del diorama)
 * que mira a la cámara: se calcula una vez y no se actualiza por frame.
 */
export function buildHologramCharts(renderer: THREE.WebGLRenderer, facing: number) {
  const group = new THREE.Group();
  group.name = "hologramCharts";

  /* 1 · Tendencia sobre la cresta izquierda. */
  const trend = new THREE.Group();
  trend.position.set(-2.8, 1.4, -3.6);
  trend.rotation.y = facing;
  const values = [0.18, 0.34, 0.27, 0.52, 0.46, 0.7, 0.82];
  const width = 2.4;
  const pts = values.map((v, i) => new THREE.Vector3((i / (values.length - 1) - 0.5) * width, v * 0.9, 0));
  const lineCurve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const line = new THREE.Mesh(
    new THREE.TubeGeometry(lineCurve, 64, 0.022, 6, false),
    new THREE.MeshBasicMaterial({ color: PALETTE.cyanNeon, toneMapped: false }),
  );
  trend.add(line);

  // Cortina: tira vertical desde la línea hasta su base (uv.y = 1 en la línea).
  const samples = lineCurve.getSpacedPoints(64);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  samples.forEach((p, i) => {
    pos.push(p.x, p.y, 0, p.x, -0.15, 0);
    uv.push(i / (samples.length - 1), 1, i / (samples.length - 1), 0);
    if (i > 0) {
      const a = (i - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const curtainGeo = new THREE.BufferGeometry();
  curtainGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  curtainGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  curtainGeo.setIndex(idx);
  const curtain = new THREE.Mesh(curtainGeo, curtainMaterial());
  curtain.renderOrder = 2;
  trend.add(curtain);
  group.add(trend);

  /* 2 · Tarjeta de barras + curva entre el auto y la torre. */
  const card = createHoloCardTexture(renderer);
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.6),
    new THREE.MeshBasicMaterial({
      map: card.texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  panel.position.set(1.4, 2.2, -3.5);
  panel.rotation.y = facing;
  panel.renderOrder = 4;
  group.add(panel);

  return { group, panel, panelBaseY: panel.position.y, redraw: card.redraw };
}
