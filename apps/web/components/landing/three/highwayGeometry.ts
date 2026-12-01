import * as THREE from "three";
import { CAR, DASHES, EDGE, HIGHWAY_SEGMENTS, PULSE_PALETTE, ROAD, ROUTE, SIGNAL, UP } from "./constants";
import { createAsphaltMaterial, neonMaterial } from "./materials";

/** Recorre los tramos rectos y arcos de ROUTE y devuelve puntos de control equiespaciados. */
function routeControlPoints() {
  const step = 0.05;
  let x = ROUTE.start.x;
  let z = ROUTE.start.z;
  let heading = THREE.MathUtils.degToRad(ROUTE.heading);
  const poly: [number, number][] = [[x, z]];
  const advance = (length: number, curvature: number) => {
    for (let s = 0; s < length; s += step) {
      heading += curvature * step;
      x += Math.cos(heading) * step;
      z += Math.sin(heading) * step;
      poly.push([x, z]);
    }
  };
  for (const seg of ROUTE.segments) {
    if (seg.length === 1) advance(seg[0], 0);
    else {
      const [radius, turnDeg] = seg;
      advance(Math.abs(THREE.MathUtils.degToRad(turnDeg)) * radius, Math.sign(turnDeg) / radius);
    }
  }
  const total = (poly.length - 1) * step;
  const n = Math.round(total / ROUTE.spacing);
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const k = Math.round((i / n) * (poly.length - 1));
    const y = THREE.MathUtils.lerp(ROUTE.heightStart, ROUTE.heightEnd, i / n);
    points.push(new THREE.Vector3(poly[k][0], y, poly[k][1]));
  }
  return points;
}

export function createHighwayCurve() {
  const curve = new THREE.CatmullRomCurve3(routeControlPoints(), false, "centripetal");
  curve.arcLengthDivisions = 600;
  curve.updateArcLengths();
  return curve;
}

/**
 * Marco de Frenet estabilizado con UP constante: R siempre horizontal, N perpendicular a la calzada.
 * Escribe en los vectores de salida (sin asignaciones nuevas, apto para el loop).
 */
export function sampleFrame(
  curve: THREE.Curve<THREE.Vector3>,
  u: number,
  outP: THREE.Vector3,
  outT: THREE.Vector3,
  outR: THREE.Vector3,
  outN: THREE.Vector3,
) {
  curve.getPointAt(u, outP);
  curve.getTangentAt(u, outT).normalize();
  outR.crossVectors(outT, UP).normalize();
  outN.crossVectors(outR, outT).normalize();
}

/**
 * Perfil transversal (r, n) recorrido en sentido horario visto con T hacia el espectador:
 * calzada → lateral derecho → fondo → lateral izquierdo. Bordillos elevados con chaflán.
 */
function roadProfile(): [number, number][] {
  const h = ROAD.width / 2;
  const c = ROAD.chamfer;
  const cw = ROAD.curbWidth;
  const ch = ROAD.curbHeight;
  const t = ROAD.thickness;
  const slope = 0.07;
  return [
    [-h + c, ch],
    [-h + cw, ch],
    [-h + cw + slope, 0],
    [h - cw - slope, 0],
    [h - cw, ch],
    [h - c, ch],
    [h, ch - c],
    [h, -t + c],
    [h - c, -t],
    [-h + c, -t],
    [-h, -t + c],
    [-h, ch - c],
  ];
}

/** Cinta paramétrica sin torsión: cada tramo del perfil es una tira propia (aristas nítidas, normales suaves a lo largo). */
function buildRoadGeometry(curve: THREE.Curve<THREE.Vector3>) {
  const profile = roadProfile();
  const segs = profile.length;
  const n = HIGHWAY_SEGMENTS;

  const profileLen: number[] = [0];
  for (let k = 0; k < segs; k++) {
    const a = profile[k];
    const b = profile[(k + 1) % segs];
    profileLen.push(profileLen[k] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalProfile = profileLen[segs];

  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const N = new THREE.Vector3();
  const frames: { p: THREE.Vector3; r: THREE.Vector3; nn: THREE.Vector3; dist: number }[] = [];
  let dist = 0;
  const prev = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    sampleFrame(curve, u, P, T, R, N);
    if (i > 0) dist += P.distanceTo(prev);
    prev.copy(P);
    frames.push({ p: P.clone(), r: R.clone(), nn: N.clone(), dist });
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let base = 0;
  for (let k = 0; k < segs; k++) {
    const a = profile[k];
    const b = profile[(k + 1) % segs];
    const ua = profileLen[k] / totalProfile;
    const ub = profileLen[k + 1] / totalProfile;
    for (let i = 0; i <= n; i++) {
      const f = frames[i];
      const v = f.dist / ROAD.textureRepeatLength;
      for (const [pt, uu] of [
        [a, ua],
        [b, ub],
      ] as const) {
        positions.push(
          f.p.x + f.r.x * pt[0] + f.nn.x * pt[1],
          f.p.y + f.r.y * pt[0] + f.nn.y * pt[1],
          f.p.z + f.r.z * pt[0] + f.nn.z * pt[1],
        );
        uvs.push(uu, v);
      }
    }
    for (let i = 0; i < n; i++) {
      const a0 = base + i * 2;
      const b0 = a0 + 1;
      const a1 = a0 + 2;
      const b1 = a0 + 3;
      indices.push(a0, b0, a1, b0, b1, a1);
    }
    base += (n + 1) * 2;
  }

  // Tapas en los extremos (fuera de cámara, pero cierran el sólido).
  const capCenter = (i: number, flip: boolean) => {
    const f = frames[i];
    const start = positions.length / 3;
    for (const pt of profile) {
      positions.push(
        f.p.x + f.r.x * pt[0] + f.nn.x * pt[1],
        f.p.y + f.r.y * pt[0] + f.nn.y * pt[1],
        f.p.z + f.r.z * pt[0] + f.nn.z * pt[1],
      );
      uvs.push(0, 0);
    }
    for (let k = 1; k < segs - 1; k++) {
      if (flip) indices.push(start, start + k + 1, start + k);
      else indices.push(start, start + k, start + k + 1);
    }
  };
  // El perfil es horario en (r, n) y R × N = −T: el abanico directo mira hacia +T.
  capCenter(0, true);
  capCenter(n, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Cinta plana de ancho constante que sigue la curva a una distancia lateral fija.
 * Al compartir el mismo marco que la calzada, el borde no se ensancha ni se deforma en las curvas.
 */
function buildEdgeRibbon(curve: THREE.Curve<THREE.Vector3>, lateral: number, width: number, lift: number) {
  const n = HIGHWAY_SEGMENTS;
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const N = new THREE.Vector3();
  const positions = new Float32Array((n + 1) * 2 * 3);
  const normals = new Float32Array((n + 1) * 2 * 3);
  const indices: number[] = [];
  for (let i = 0; i <= n; i++) {
    sampleFrame(curve, i / n, P, T, R, N);
    for (let e = 0; e < 2; e++) {
      const r = lateral + (e === 0 ? -width / 2 : width / 2);
      const k = (i * 2 + e) * 3;
      positions[k] = P.x + R.x * r + N.x * lift;
      positions[k + 1] = P.y + R.y * r + N.y * lift;
      positions[k + 2] = P.z + R.z * r + N.z * lift;
      normals[k] = N.x;
      normals[k + 1] = N.y;
      normals[k + 2] = N.z;
    }
    if (i < n) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

export type Highway = {
  group: THREE.Group;
  road: THREE.Mesh;
};

export function buildHighway(renderer: THREE.WebGLRenderer, curve: THREE.Curve<THREE.Vector3>): Highway {
  const group = new THREE.Group();
  group.name = "highway";

  const road = new THREE.Mesh(buildRoadGeometry(curve), createAsphaltMaterial(renderer));
  road.receiveShadow = true;
  road.name = "road";
  group.add(road);

  // Bordes: una línea cian fina sobre cada bordillo, a la misma altura que su cara superior.
  const edgeMat = neonMaterial(PULSE_PALETTE.neonCyan, 0.45, {
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const side of [-1, 1]) {
    const edge = new THREE.Mesh(
      buildEdgeRibbon(curve, side * EDGE.offset, EDGE.width, ROAD.curbHeight + EDGE.lift),
      edgeMat,
    );
    edge.name = `edge-${side}`;
    group.add(edge);
  }

  // Línea central discontinua: un único InstancedMesh orientado con (−R, N, T).
  const dashGeo = new THREE.BoxGeometry(...DASHES.size);
  const dashMat = neonMaterial("#BFF7FB", 0.35, { roughness: 0.6 });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, DASHES.count);
  dashes.name = "center-dashes";
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const N = new THREE.Vector3();
  const X = new THREE.Vector3();
  const m = new THREE.Matrix4();
  for (let i = 0; i < DASHES.count; i++) {
    sampleFrame(curve, (i + 0.5) / DASHES.count, P, T, R, N);
    X.copy(R).negate();
    m.makeBasis(X, N, T);
    P.addScaledVector(N, DASHES.lift);
    m.setPosition(P);
    dashes.setMatrixAt(i, m);
  }
  dashes.instanceMatrix.needsUpdate = true;
  dashes.computeBoundingSphere();
  group.add(dashes);

  // Línea de detención: solo en el carril que regula el semáforo.
  const length = curve.getLength();
  const stopGeo = new THREE.BoxGeometry(ROAD.width / 2 - ROAD.curbWidth - 0.12, 0.006, 0.16);
  const stopMat = new THREE.MeshStandardMaterial({ color: "#E8F2FF", roughness: 0.55, metalness: 0 });
  const stop = new THREE.Mesh(stopGeo, stopMat);
  stop.name = "stop-line";
  sampleFrame(curve, SIGNAL.stopS / length, P, T, R, N);
  X.copy(R).negate();
  m.makeBasis(X, N, T);
  P.addScaledVector(R, CAR.laneOffset).addScaledVector(N, DASHES.lift);
  m.setPosition(P);
  stop.applyMatrix4(m);
  stop.receiveShadow = true;
  group.add(stop);

  return { group, road };
}
