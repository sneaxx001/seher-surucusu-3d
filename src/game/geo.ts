import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const KEEP = ['position', 'normal', 'uv', 'color'];

/** Compose a transform matrix (Euler order YXZ) */
export function mat(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

/** Convert to non-indexed, transform, add a solid vertex color. */
export function prep(g: THREE.BufferGeometry, color: number, m?: THREE.Matrix4): THREE.BufferGeometry {
  let geo = g;
  if (g.index) {
    geo = g.toNonIndexed();
    g.dispose();
  }
  if (m) geo.applyMatrix4(m);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  _c.setHex(color);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  for (const name of Object.keys(geo.attributes)) if (!KEEP.includes(name)) geo.deleteAttribute(name);
  return geo;
}

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!list.length) return null;
  const g = mergeGeometries(list, false);
  for (const l of list) l.dispose();
  if (g) {
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
  return g;
}

/** Building box with window UVs (repeating 8x8 cell texture). Roof/floor faces map to a wall texel. */
export function windowBox(w: number, h: number, d: number, color: number, x: number, y0: number, z: number, rng: () => number, ry = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const ou = Math.floor(rng() * 8) / 8;
  const ov = Math.floor(rng() * 8) / 8;
  const floors = Math.max(1, Math.round(h / 3.4));
  for (let f = 0; f < 6; f++) {
    const fw = f < 2 ? d : w;
    const cols = Math.max(1, Math.round(fw / 4));
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 2 || f === 3) uv.setXY(i, 0.006, 0.006);
      else uv.setXY(i, (uv.getX(i) * cols) / 8 + ou, (uv.getY(i) * floors) / 8 + ov);
    }
  }
  return prep(g, color, mat(x, y0 + h / 2, z, ry));
}

/** Box whose top slopes along local z: height h0 at -l/2, h1 at +l/2, bottom at y=0 */
export function slopedBox(w: number, l: number, h0: number, h1: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, 1, l);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) pos.setY(i, pos.getZ(i) < 0 ? h0 : h1);
    else pos.setY(i, 0);
  }
  g.computeVertexNormals();
  return g;
}

/** Box with scaled/offset top face */
export function taperedBox(w: number, h: number, d: number, topW: number, topD: number, topOffZ = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * (topW / w));
      pos.setZ(i, pos.getZ(i) * (topD / d) + topOffZ);
    }
  }
  g.computeVertexNormals();
  return g;
}

/** Gable roof: width W along x, length L along z, height H, base y=0 */
export function gableRoof(W: number, L: number, H: number): THREE.BufferGeometry {
  const w = W / 2;
  const l = L / 2;
  const A = [-w, 0, -l], B = [w, 0, -l], C = [0, H, -l], D = [-w, 0, l], E = [w, 0, l], F = [0, H, l];
  const tris = [A, C, B, D, E, F, A, D, F, A, F, C, B, C, F, B, F, E];
  const pos = new Float32Array(tris.length * 3);
  tris.forEach((p, i) => {
    pos[i * 3] = p[0];
    pos[i * 3 + 1] = p[1];
    pos[i * 3 + 2] = p[2];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Flame-shaped tower (indexed, with uv) */
export function flameTowerGeo(R: number, H: number, bendX: number, bendZ: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 1, 1, 18, 24, false);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5;
    const prof = Math.pow(Math.max(0, 1 - Math.pow(t, 2.4)), 0.55) * (1 - 0.15 * t) + 0.002;
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x * R * prof + bendX * t * t * R, t * H, z * R * prof * 1.35 + bendZ * t * t * R);
  }
  g.computeVertexNormals();
  return g;
}

/** Simple quad batch for flat horizontal quads */
export class QuadBuf {
  pos: number[] = [];
  uv: number[] = [];
  add(x0: number, z0: number, x1: number, z1: number, y: number, f: (x: number, z: number) => [number, number]) {
    const P: [number, number][] = [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]];
    for (const [x, z] of P) {
      this.pos.push(x, y, z);
      const [u, v] = f(x, z);
      this.uv.push(u, v);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const n = new Float32Array(this.pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.computeBoundingSphere();
    return g;
  }
}
