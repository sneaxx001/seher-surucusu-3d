import * as THREE from 'three';
import type { CarModelType } from './constants';
import { prep, mat, taperedBox, slopedBox, merge } from './geo';

export type PartKind = 'body' | 'detail' | 'head' | 'tail' | 'sirenR' | 'sirenB';
interface Part { g: THREE.BufferGeometry; kind: PartKind; }
export interface WheelDef { x: number; y: number; z: number; front: boolean; }
export interface CarDef { parts: Part[]; wheels: WheelDef[]; wheelR: number; wheelW: number; length: number; }

const GLASS = 0x18222e, DARK = 0x24272c, CHROME = 0xc7ccd1, HEAD = 0xfff4d6, TAIL = 0xe01b1b, BLACK = 0x111214, WHITE = 0xffffff;

export function carDef(type: CarModelType): CarDef {
  const P: Part[] = [];
  const add = (g: THREE.BufferGeometry, kind: PartKind, x: number, y: number, z: number, color = WHITE, ry = 0, rx = 0) =>
    P.push({ g: prep(g, kind === 'body' ? WHITE : color, mat(x, y, z, ry, rx)), kind });
  const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  let wheelR = 0.36, wheelW = 0.28, wx = 0.82, wzF = 1.35, wzR = -1.35, L = 4.4;

  const lights = (y: number, zf: number, zr: number, xs = 0.62, w = 0.42) => {
    for (const s of [1, -1]) {
      add(B(w, 0.14, 0.05), 'head', s * xs, y, zf, HEAD);
      add(B(w, 0.14, 0.05), 'tail', s * xs, y + 0.02, zr, TAIL);
    }
  };

  switch (type) {
    case 'sedan':
    case 'police': {
      add(taperedBox(1.9, 0.6, 4.4, 1.86, 4.3), 'body', 0, 0.65, 0);
      add(taperedBox(1.74, 0.56, 2.2, 1.48, 1.5, -0.12), 'detail', 0, 1.23, -0.25, GLASS);
      add(B(1.5, 0.07, 1.56), 'body', 0, 1.545, -0.37);
      add(B(1.94, 0.24, 0.22), 'detail', 0, 0.47, 2.2, DARK);
      add(B(1.94, 0.24, 0.22), 'detail', 0, 0.47, -2.2, DARK);
      add(B(0.9, 0.16, 0.04), 'detail', 0, 0.76, 2.2, BLACK);
      for (const s of [1, -1]) add(B(0.2, 0.12, 0.14), 'body', s * 1.0, 1.02, 0.72);
      lights(0.8, 2.2, -2.2);
      if (type === 'police') {
        add(B(1.92, 0.22, 2.0), 'detail', 0, 0.74, -0.1, 0x1d3b8b);
        add(B(1.1, 0.1, 0.32), 'detail', 0, 1.62, -0.37, BLACK);
        add(B(0.5, 0.14, 0.3), 'sirenR', 0.28, 1.73, -0.37, 0xff2020);
        add(B(0.5, 0.14, 0.3), 'sirenB', -0.28, 1.73, -0.37, 0x2050ff);
      }
      break;
    }
    case 'taxi': {
      L = 4.5;
      wheelR = 0.37;
      add(taperedBox(1.9, 0.66, 4.5, 1.86, 4.4), 'body', 0, 0.68, 0);
      add(taperedBox(1.78, 0.78, 2.5, 1.62, 2.1, -0.05), 'detail', 0, 1.4, -0.2, GLASS);
      add(B(1.66, 0.08, 2.2), 'body', 0, 1.83, -0.22);
      add(B(0.66, 0.22, 0.28), 'head', 0, 1.98, 0.25, 0xffd23f);
      add(B(1.94, 0.26, 0.22), 'detail', 0, 0.48, 2.25, CHROME);
      add(B(1.94, 0.26, 0.22), 'detail', 0, 0.48, -2.25, DARK);
      add(B(0.8, 0.34, 0.05), 'detail', 0, 0.8, 2.26, CHROME);
      for (const s of [1, -1]) {
        add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), 'head', s * 0.68, 0.86, 2.24, HEAD, 0, Math.PI / 2);
        add(B(0.3, 0.2, 0.05), 'tail', s * 0.66, 0.85, -2.25, TAIL);
        add(B(0.2, 0.12, 0.14), 'body', s * 1.0, 1.12, 0.9);
      }
      break;
    }
    case 'suv': {
      L = 4.7;
      wheelR = 0.46; wheelW = 0.34; wx = 0.86; wzF = 1.5; wzR = -1.5;
      add(taperedBox(2.0, 0.85, 4.7, 1.96, 4.6), 'body', 0, 0.88, 0);
      add(taperedBox(1.9, 0.7, 2.9, 1.78, 2.6, -0.05), 'detail', 0, 1.655, -0.3, GLASS);
      add(B(1.82, 0.08, 2.65), 'body', 0, 2.04, -0.32);
      for (const z of [-1.1, 0.4]) add(B(1.7, 0.06, 0.08), 'detail', 0, 2.13, z, BLACK);
      for (const s of [1, -1]) {
        add(B(0.06, 0.06, 2.4), 'detail', s * 0.8, 2.13, -0.35, BLACK);
        add(B(0.25, 0.22, 1.2), 'detail', s * 1.01, 0.95, 1.5, BLACK);
        add(B(0.25, 0.22, 1.2), 'detail', s * 1.01, 0.95, -1.5, BLACK);
        add(B(0.22, 0.14, 0.16), 'body', s * 1.06, 1.42, 0.85);
      }
      add(B(1.5, 0.45, 0.12), 'detail', 0, 0.78, 2.42, DARK);
      add(B(2.04, 0.28, 0.24), 'detail', 0, 0.55, -2.36, DARK);
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 14), 'detail', 0, 1.15, -2.47, BLACK, 0, Math.PI / 2);
      lights(1.08, 2.36, -2.36, 0.66, 0.4);
      break;
    }
    case 'sport': {
      L = 4.5;
      wheelR = 0.37; wheelW = 0.3; wx = 0.85; wzF = 1.38; wzR = -1.38;
      add(taperedBox(1.95, 0.5, 4.5, 1.84, 4.1), 'body', 0, 0.55, 0);
      add(taperedBox(1.72, 0.44, 2.0, 1.3, 1.05, -0.28), 'detail', 0, 1.02, -0.35, GLASS);
      add(B(1.28, 0.05, 1.0), 'body', 0, 1.265, -0.63);
      for (const s of [1, -1]) {
        add(B(0.08, 0.3, 0.1), 'detail', s * 0.6, 0.95, -2.05, BLACK);
        add(B(0.05, 0.2, 0.7), 'detail', s * 0.98, 0.58, -0.6, BLACK);
        add(B(0.16, 0.1, 0.12), 'body', s * 0.95, 0.92, 0.45);
      }
      add(B(1.8, 0.06, 0.45), 'body', 0, 1.12, -2.1);
      add(B(1.6, 0.12, 0.16), 'detail', 0, 0.36, -2.2, DARK);
      add(B(1.2, 0.1, 0.06), 'detail', 0, 0.5, 2.22, BLACK);
      lights(0.68, 2.2, -2.22, 0.62, 0.5);
      break;
    }
    case 'super': {
      L = 4.6;
      wheelR = 0.37; wheelW = 0.34; wx = 0.88; wzF = 1.42; wzR = -1.42;
      add(slopedBox(2.05, 4.6, 0.62, 0.3), 'body', 0, 0.25, 0);
      add(taperedBox(1.6, 0.36, 1.9, 1.12, 1.0, -0.3), 'detail', 0, 0.91, -0.2, GLASS);
      add(B(1.7, 0.1, 1.2), 'detail', 0, 0.86, -1.6, BLACK);
      for (const s of [1, -1]) {
        add(B(0.06, 0.3, 1.0), 'detail', s * 1.03, 0.6, -0.7, BLACK);
        add(B(0.06, 0.4, 0.5), 'body', s * 1.0, 1.08, -2.12);
        add(B(0.08, 0.32, 0.1), 'detail', s * 0.55, 0.98, -2.1, BLACK);
        add(B(0.55, 0.06, 0.05), 'head', s * 0.65, 0.58, 2.29, HEAD);
      }
      add(B(2.0, 0.07, 0.5), 'body', 0, 1.25, -2.12);
      add(B(1.7, 0.06, 0.05), 'tail', 0, 0.82, -2.31, TAIL);
      add(B(1.8, 0.12, 0.2), 'detail', 0, 0.32, -2.25, DARK);
      add(B(1.9, 0.08, 0.3), 'detail', 0, 0.28, 2.2, BLACK);
      break;
    }
    case 'van': {
      L = 5.0;
      wheelR = 0.38; wx = 0.86; wzF = 1.75; wzR = -1.7;
      add(B(2.0, 1.75, 5.0), 'body', 0, 1.23, 0);
      add(B(1.84, 0.62, 0.06), 'detail', 0, 1.6, 2.51, GLASS);
      add(B(2.02, 0.5, 1.2), 'detail', 0, 1.62, 1.7, GLASS);
      add(B(2.04, 0.28, 0.24), 'detail', 0, 0.5, 2.5, DARK);
      add(B(2.04, 0.28, 0.24), 'detail', 0, 0.5, -2.5, DARK);
      add(B(2.02, 0.12, 3.2), 'detail', 0, 1.1, -0.7, 0xd62828);
      lights(0.85, 2.51, -2.51, 0.7, 0.36);
      break;
    }
  }
  const y = wheelR;
  const wheels: WheelDef[] = [
    { x: wx, y, z: wzF, front: true },
    { x: -wx, y, z: wzF, front: true },
    { x: wx, y, z: wzR, front: false },
    { x: -wx, y, z: wzR, front: false },
  ];
  return { parts: P, wheels, wheelR, wheelW, length: L };
}

export function wheelGeometry(r: number, w: number): THREE.BufferGeometry {
  const list = [
    prep(new THREE.CylinderGeometry(r, r, w, 14), BLACK, mat(0, 0, 0, 0, 0, Math.PI / 2)),
    prep(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.02, 10), CHROME, mat(0, 0, 0, 0, 0, Math.PI / 2)),
    prep(new THREE.BoxGeometry(w + 0.04, r * 1.15, 0.1), DARK),
    prep(new THREE.BoxGeometry(w + 0.04, 0.1, r * 1.15), DARK),
  ];
  return merge(list)!;
}

export interface PlayerCarModel {
  root: THREE.Group;
  body: THREE.Group;
  wheels: { pivot: THREE.Group; spin: THREE.Mesh; front: boolean }[];
  bodyMat: THREE.MeshPhongMaterial;
  headMat: THREE.MeshBasicMaterial;
  tailMat: THREE.MeshBasicMaterial;
  sirenR: THREE.MeshBasicMaterial | null;
  sirenB: THREE.MeshBasicMaterial | null;
  exhaust: THREE.Vector3;
  def: CarDef;
  dispose: () => void;
}

export function buildPlayerCar(type: CarModelType, color: number, shadows = false): PlayerCarModel {
  const def = carDef(type);
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  body.rotation.order = 'YXZ';
  root.add(body);
  const by = new Map<PartKind, THREE.BufferGeometry[]>();
  for (const p of def.parts) {
    const arr = by.get(p.kind);
    if (arr) arr.push(p.g);
    else by.set(p.kind, [p.g]);
  }
  const bodyMat = new THREE.MeshPhongMaterial({ color, shininess: 90, specular: 0x666666 });
  const detailMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const headMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const tailMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const wheelMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  let sirenR: THREE.MeshBasicMaterial | null = null;
  let sirenB: THREE.MeshBasicMaterial | null = null;
  const geos: THREE.BufferGeometry[] = [];
  const mk = (kind: PartKind, m: THREE.Material) => {
    const list = by.get(kind);
    if (!list) return;
    const g = merge(list);
    if (!g) return;
    geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = shadows;
    body.add(mesh);
  };
  mk('body', bodyMat);
  mk('detail', detailMat);
  mk('head', headMat);
  mk('tail', tailMat);
  if (by.has('sirenR')) {
    sirenR = new THREE.MeshBasicMaterial({ vertexColors: true });
    sirenB = new THREE.MeshBasicMaterial({ vertexColors: true });
    mk('sirenR', sirenR);
    mk('sirenB', sirenB);
  }
  const wg = wheelGeometry(def.wheelR, def.wheelW);
  geos.push(wg);
  const wheels = def.wheels.map((w) => {
    const pivot = new THREE.Group();
    pivot.position.set(w.x, w.y, w.z);
    const spin = new THREE.Mesh(wg, wheelMat);
    spin.castShadow = shadows;
    pivot.add(spin);
    root.add(pivot);
    return { pivot, spin, front: w.front };
  });
  return {
    root, body, wheels, bodyMat, headMat, tailMat, sirenR, sirenB,
    exhaust: new THREE.Vector3(0.45, 0.35, -def.length / 2 - 0.05),
    def,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      [bodyMat, detailMat, headMat, tailMat, wheelMat, sirenR, sirenB].forEach((m) => m?.dispose());
    },
  };
}

export function buildTrafficGeos(type: CarModelType) {
  const def = carDef(type);
  const body: THREE.BufferGeometry[] = [];
  const detail: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  for (const p of def.parts) {
    if (p.kind === 'body') body.push(p.g);
    else if (p.kind === 'head' || p.kind === 'tail') lights.push(p.g);
    else detail.push(p.g);
  }
  for (const w of def.wheels) {
    const g = wheelGeometry(def.wheelR, def.wheelW);
    g.translate(w.x, w.y, w.z);
    detail.push(g);
  }
  return { body: merge(body)!, detail: merge(detail)!, lights: merge(lights)!, length: def.length };
}
