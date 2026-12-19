import * as THREE from 'three';
import {
  CELL, GRID, CITY_MIN, CITY_MAX, CURB_H, CHUNK, COAST_Z, PROMENADE_Z1, RAIL_Z, LOOP,
  G_ROAD, G_GRASS, G_SAND, G_WATER, roadLine,
} from './constants';
import { prep, mat, windowBox, slopedBox, gableRoof, taperedBox, flameTowerGeo, QuadBuf } from './geo';
import { mulberry32, rr, ri, pick, clamp } from './utils';

export type BlockType =
  | 'downtown' | 'commercial' | 'apartments' | 'houses' | 'park' | 'fountain'
  | 'flame' | 'maiden' | 'oldcity' | 'tvtower' | 'stunt' | 'gas';

export interface Collider { box: boolean; minX: number; maxX: number; minZ: number; maxZ: number; x: number; z: number; r: number; h: number; q: number; }
export interface Surface { minX: number; maxX: number; minZ: number; maxZ: number; axis: 0 | 1; h0: number; h1: number; q: number; }
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number; }
export interface Bucket { buildings: THREE.BufferGeometry[]; props: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[]; }
interface Bounded { minX: number; maxX: number; minZ: number; maxZ: number; q: number; }

export class SpatialHash<T extends Bounded> {
  private map = new Map<number, T[]>();
  private stamp = 1;
  private size: number;
  constructor(size: number) {
    this.size = size;
  }
  private key(ix: number, iz: number) {
    return (ix + 2048) * 4096 + (iz + 2048);
  }
  insert(o: T) {
    const s = this.size;
    const x0 = Math.floor(o.minX / s), x1 = Math.floor(o.maxX / s), z0 = Math.floor(o.minZ / s), z1 = Math.floor(o.maxZ / s);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const k = this.key(ix, iz);
        const arr = this.map.get(k);
        if (arr) arr.push(o);
        else this.map.set(k, [o]);
      }
  }
  query(minX: number, minZ: number, maxX: number, maxZ: number, out: T[]): T[] {
    out.length = 0;
    const st = ++this.stamp;
    const s = this.size;
    const x0 = Math.floor(minX / s), x1 = Math.floor(maxX / s), z0 = Math.floor(minZ / s), z1 = Math.floor(maxZ / s);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const arr = this.map.get(this.key(ix, iz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const o = arr[i];
          if (o.q === st) continue;
          o.q = st;
          if (o.maxX < minX || o.minX > maxX || o.maxZ < minZ || o.minZ > maxZ) continue;
          out.push(o);
        }
      }
    return out;
  }
}

const SPECIAL: Record<string, BlockType> = {
  '4,4': 'fountain', '3,8': 'flame', '5,9': 'maiden', '4,9': 'oldcity', '6,9': 'oldcity',
  '1,1': 'tvtower', '1,6': 'park', '7,3': 'park', '8,7': 'park', '2,3': 'park',
  '8,1': 'stunt', '0,5': 'gas',
};

function blockTypeFor(i: number, j: number): BlockType {
  const s = SPECIAL[`${i},${j}`];
  if (s) return s;
  if (i >= 3 && i <= 6 && j >= 3 && j <= 7) return 'downtown';
  if (j <= 2 || i <= 1 || i >= 8) return (i * 7 + j * 3) % 4 === 0 ? 'apartments' : 'houses';
  return (i + j) % 3 === 0 ? 'apartments' : 'commercial';
}

const GLASS = [0x8fb3d1, 0x6f9fc0, 0x55779a, 0x9fb7c7, 0xc9d6df, 0x7aa6b8, 0xd9c7a0, 0x4f6a86];
const SAND = [0xd8c39a, 0xe3d3b0, 0xcbb994, 0xbfc3c7, 0xeee3c8, 0xd9b8a3, 0xa9c2b0, 0xc8b28a];
const HOUSE = [0xf2efe6, 0xefe3c8, 0xe8d5b5, 0xdfe7e0, 0xf0d9cf, 0xd8e0ea];
const ROOF = [0xb5523b, 0x9c3d2e, 0x55595e, 0x7a5236, 0x8b4a3a];
const GREENS = [0x3f7d32, 0x4c8f3a, 0x2f6b2a, 0x5a9e3f, 0x6aa84f];
const SIDEWALK = 0xb3aea5;
const INNER: Record<BlockType, number> = {
  downtown: 0xa9a59c, commercial: 0xa9a59c, apartments: 0x6f9a4f, houses: 0x6a9a4a, park: 0x5f9446,
  fountain: 0xd3c9b5, flame: 0x9fa59a, maiden: 0xcdb98f, oldcity: 0xcdb98f, tvtower: 0x5f9446, stunt: 0x4a4d52, gas: 0x8e8e8e,
};

export class World {
  colliders = new SpatialHash<Collider>(16);
  surfaces = new SpatialHash<Surface>(16);
  buckets = new Map<string, Bucket>();
  blockTypes: BlockType[][] = [];
  extRoads: Rect[] = [];
  lampSpots: { x: number; z: number; y: number }[] = [];
  coinSpots: THREE.Vector3[] = [];
  traps: { x: number; z: number }[] = [];
  turbines: { x: number; z: number; h: number }[] = [];
  fountains: { x: number; z: number }[] = [];
  ferris = { x: 160, z: 344 };
  stadium = { x: 392, z: -200, a: 40, b: 52 };
  flameGeos: THREE.BufferGeometry[] = [];
  billboardGeos: THREE.BufferGeometry[] = [];
  mountainGeos: THREE.BufferGeometry[] = [];
  roadGeo!: THREE.BufferGeometry;
  asphaltGeo!: THREE.BufferGeometry;
  crossGeo!: THREE.BufferGeometry;
  poolGeo!: THREE.BufferGeometry;
  spawn = { x: 4, z: 285, heading: Math.PI };
  private rng = mulberry32(20260101);
  private tmpS: Surface[] = [];

  constructor() {
    this.buildRoads();
    for (let i = 0; i < GRID; i++) {
      this.blockTypes.push([]);
      for (let j = 0; j < GRID; j++) {
        const t = blockTypeFor(i, j);
        this.blockTypes[i].push(t);
        this.buildBlock(i, j, t);
      }
    }
    this.buildLamps();
    this.buildPromenade();
    this.buildCountryside();
    this.buildMountains();
    this.buildCoins();
    this.buildTraps();
    this.buildPools();
  }

  // ---------- helpers ----------
  private bucket(x: number, z: number): Bucket {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    let b = this.buckets.get(key);
    if (!b) {
      b = { buildings: [], props: [], glow: [] };
      this.buckets.set(key, b);
    }
    return b;
  }
  private box(x0: number, z0: number, x1: number, z1: number, y0: number, h: number, color: number, glow = false) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const g = prep(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), color, mat(cx, y0 + h / 2, cz));
    const b = this.bucket(cx, cz);
    (glow ? b.glow : b.props).push(g);
  }
  private add(g: THREE.BufferGeometry, color: number, m: THREE.Matrix4, x: number, z: number, glow = false) {
    const b = this.bucket(x, z);
    (glow ? b.glow : b.props).push(prep(g, color, m));
  }
  private colBox(minX: number, minZ: number, maxX: number, maxZ: number, h: number) {
    this.colliders.insert({ box: true, minX, minZ, maxX, maxZ, x: 0, z: 0, r: 0, h, q: 0 });
  }
  private colCircle(x: number, z: number, r: number, h: number) {
    this.colliders.insert({ box: false, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, x, z, r, h, q: 0 });
  }
  private surface(minX: number, minZ: number, maxX: number, maxZ: number, axis: 0 | 1, h0: number, h1: number, color: number) {
    this.surfaces.insert({ minX, maxX, minZ, maxZ, axis, h0, h1, q: 0 });
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const g = axis === 1 ? slopedBox(maxX - minX, maxZ - minZ, h0, h1) : slopedBox(maxZ - minZ, maxX - minX, h0, h1);
    this.add(g, color, mat(cx, 0, cz, axis === 1 ? 0 : Math.PI / 2), cx, cz);
  }

  tree(x: number, z: number, y0: number, s: number, kind: 'round' | 'pine' | 'palm') {
    const r = this.rng;
    if (kind === 'palm') {
      const lean = rr(r, -0.12, 0.12);
      this.add(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 6.5 * s, 6, 1, true), 0x8b6b45, mat(x, y0 + 3.25 * s, z, 0, 0, lean), x, z);
      const tx = x - Math.sin(lean) * 6.5 * s;
      const ty = y0 + 6.4 * s;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + r();
        this.add(new THREE.BoxGeometry(0.7 * s, 0.08, 3.2 * s), pick(r, [0x3e8e41, 0x2f7a35, 0x4d9a3f]),
          mat(tx + Math.sin(a) * 1.5 * s, ty - 0.4 * s, z + Math.cos(a) * 1.5 * s, a, 0.35), x, z);
      }
      this.colCircle(x, z, 0.35 * s, 7);
      return;
    }
    if (kind === 'pine') {
      const th = 1.3 * s;
      this.add(new THREE.CylinderGeometry(0.15 * s, 0.22 * s, th, 5, 1, true), 0x5b3f26, mat(x, y0 + th / 2, z), x, z);
      const col = pick(r, [0x2d5e2e, 0x2a5a35, 0x356b38]);
      this.add(new THREE.ConeGeometry(1.7 * s, 3.6 * s, 7), col, mat(x, y0 + th + 1.8 * s, z, r() * 3), x, z);
      this.add(new THREE.ConeGeometry(1.15 * s, 2.6 * s, 7), col, mat(x, y0 + th + 3.9 * s, z, r() * 3), x, z);
      this.colCircle(x, z, 0.4 * s, 6);
      return;
    }
    const th = 2.2 * s;
    this.add(new THREE.CylinderGeometry(0.17 * s, 0.26 * s, th, 5, 1, true), 0x6b4a2b, mat(x, y0 + th / 2, z), x, z);
    this.add(new THREE.IcosahedronGeometry(1.7 * s, 0), pick(r, GREENS), mat(x, y0 + th + 1.2 * s, z, r() * 6, 0, 0, 1, rr(r, 0.9, 1.25), 1), x, z);
    this.colCircle(x, z, 0.4 * s, 5);
  }

  // ---------- roads ----------
  private buildRoads() {
    const road = new QuadBuf(), asph = new QuadBuf(), cross = new QuadBuf();
    const wuv = (x: number, z: number): [number, number] => [x / 16, z / 16];
    asph.add(CITY_MIN - 8, CITY_MIN - 8, CITY_MAX + 8, CITY_MAX + 8, 0.02, wuv);
    const Y = 0.035, YC = 0.05;
    const segZ = (x: number, z0: number, z1: number, cw: boolean) => {
      road.add(x - 8, z0, x + 8, z1, Y, (px, pz) => [(px - x + 8) / 16, (pz - z0) / 32]);
      if (cw) {
        cross.add(x - 8, z0 + 0.6, x + 8, z0 + 4.6, YC, (px, pz) => [(px - x + 8) / 16, (pz - z0 - 0.6) / 4]);
        cross.add(x - 8, z1 - 4.6, x + 8, z1 - 0.6, YC, (px, pz) => [(px - x + 8) / 16, (pz - z1 + 4.6) / 4]);
      }
    };
    const segX = (z: number, x0: number, x1: number, cw: boolean) => {
      road.add(x0, z - 8, x1, z + 8, Y, (px, pz) => [(pz - z + 8) / 16, (px - x0) / 32]);
      if (cw) {
        cross.add(x0 + 0.6, z - 8, x0 + 4.6, z + 8, YC, (px, pz) => [(pz - z + 8) / 16, (px - x0 - 0.6) / 4]);
        cross.add(x1 - 4.6, z - 8, x1 - 0.6, z + 8, YC, (px, pz) => [(pz - z + 8) / 16, (px - x1 + 4.6) / 4]);
      }
    };
    for (let i = 0; i <= GRID; i++) for (let j = 0; j < GRID; j++) segZ(roadLine(i), roadLine(j) + 8, roadLine(j + 1) - 8, true);
    for (let j = 0; j <= GRID; j++) for (let i = 0; i < GRID; i++) segX(roadLine(j), roadLine(i) + 8, roadLine(i + 1) - 8, true);
    const L = LOOP;
    segZ(0, -L + 8, CITY_MIN - 8, false);
    segX(0, -L + 8, CITY_MIN - 8, false);
    segX(0, CITY_MAX + 8, L - 8, false);
    segX(CITY_MAX, -L + 8, CITY_MIN - 8, false);
    segX(CITY_MAX, CITY_MAX + 8, L - 8, false);
    segX(-L, -L + 8, -8, false);
    segX(-L, 8, L - 8, false);
    segZ(-L, -L + 8, -8, false);
    segZ(-L, 8, CITY_MAX - 8, false);
    segZ(L, -L + 8, -8, false);
    segZ(L, 8, CITY_MAX - 8, false);
    const sq = (x: number, z: number) => asph.add(x - 8, z - 8, x + 8, z + 8, 0.02, wuv);
    sq(-L, -L); sq(0, -L); sq(L, -L); sq(-L, 0); sq(L, 0); sq(-L, CITY_MAX); sq(L, CITY_MAX);
    const R = (a: number, b: number, c: number, d: number) => this.extRoads.push({ minX: a, minZ: b, maxX: c, maxZ: d });
    R(-8, -L - 8, 8, CITY_MIN - 8);
    R(-L - 8, -8, CITY_MIN - 8, 8);
    R(CITY_MAX + 8, -8, L + 8, 8);
    R(-L - 8, CITY_MAX - 8, CITY_MIN - 8, CITY_MAX + 8);
    R(CITY_MAX + 8, CITY_MAX - 8, L + 8, CITY_MAX + 8);
    R(-L - 8, -L - 8, L + 8, -L + 8);
    R(-L - 8, -L - 8, -L + 8, CITY_MAX + 8);
    R(L - 8, -L - 8, L + 8, CITY_MAX + 8);
    this.roadGeo = road.build();
    this.asphaltGeo = asph.build();
    this.crossGeo = cross.build();
  }

  // ---------- blocks ----------
  private buildBlock(i: number, j: number, t: BlockType) {
    const x0 = roadLine(i) + 8, z0 = roadLine(j) + 8, h = CURB_H;
    this.box(x0, z0, x0 + 48, z0 + 3, 0, h, SIDEWALK);
    this.box(x0, z0 + 45, x0 + 48, z0 + 48, 0, h, SIDEWALK);
    this.box(x0, z0 + 3, x0 + 3, z0 + 45, 0, h, SIDEWALK);
    this.box(x0 + 45, z0 + 3, x0 + 48, z0 + 45, 0, h, SIDEWALK);
    this.box(x0 + 3, z0 + 3, x0 + 45, z0 + 45, 0, h, INNER[t]);
    switch (t) {
      case 'downtown': this.downtown(x0, z0, i, j); break;
      case 'commercial': this.commercial(x0, z0); break;
      case 'apartments': this.apartments(x0, z0); break;
      case 'houses': this.houses(x0, z0); break;
      case 'park': this.park(x0, z0); break;
      case 'fountain': this.fountainSquare(x0, z0); break;
      case 'flame': this.flameBlock(x0, z0); break;
      case 'maiden': this.maidenBlock(x0, z0); break;
      case 'oldcity': this.oldCity(x0, z0); break;
      case 'tvtower': this.tvTower(x0, z0); break;
      case 'stunt': this.stuntPark(x0, z0); break;
      case 'gas': this.gasStation(x0, z0); break;
    }
  }

  private sidewalkTrees(x0: number, z0: number, p: number) {
    const r = this.rng;
    for (const o of [7, 17, 31, 41]) {
      if (r() < p) this.tree(x0 + o, z0 + 1.5, CURB_H, 0.75, 'round');
      if (r() < p) this.tree(x0 + o, z0 + 46.5, CURB_H, 0.75, 'round');
      if (r() < p) this.tree(x0 + 1.5, z0 + o, CURB_H, 0.75, 'round');
      if (r() < p) this.tree(x0 + 46.5, z0 + o, CURB_H, 0.75, 'round');
    }
  }

  private downtown(x0: number, z0: number, i: number, j: number) {
    const r = this.rng;
    const dc = Math.max(Math.abs(i - 4.5), Math.abs(j - 5));
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 2; b++) {
        const w = rr(r, 12, 17.5), d = rr(r, 12, 17.5);
        const cx = x0 + 3 + a * 21 + 10.5 + rr(r, -0.8, 0.8);
        const cz = z0 + 3 + b * 21 + 10.5 + rr(r, -0.8, 0.8);
        const H = rr(r, 38, 100) * (1.3 - dc * 0.2);
        this.tower(cx, cz, w, d, H, pick(r, GLASS));
      }
    this.sidewalkTrees(x0, z0, 0.45);
  }

  private tower(cx: number, cz: number, w: number, d: number, H: number, col: number) {
    const r = this.rng, b = this.bucket(cx, cz), y = CURB_H;
    const style = r();
    let roofW = w, roofD = d, top = y + H;
    if (style < 0.4) {
      const h1 = H * rr(r, 0.5, 0.7);
      b.buildings.push(windowBox(w, h1, d, col, cx, y, cz, r));
      b.buildings.push(windowBox(w * 0.72, H - h1, d * 0.72, col, cx, y + h1, cz, r));
      this.add(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5), 0x8a9099, mat(cx, y + h1, cz), cx, cz);
      roofW = w * 0.72;
      roofD = d * 0.72;
    } else if (style < 0.58) {
      b.buildings.push(windowBox(w, H, d, col, cx, y, cz, r));
      this.add(taperedBox(w, 7, d, w * 0.35, d * 0.35), 0x9aa3ad, mat(cx, y + H + 3.5, cz), cx, cz);
      top = -1;
    } else {
      b.buildings.push(windowBox(w, H, d, col, cx, y, cz, r));
    }
    if (top > 0) {
      this.add(new THREE.BoxGeometry(roofW + 0.4, 0.8, roofD + 0.4), 0x7d848c, mat(cx, top + 0.4, cz), cx, cz);
      const n = ri(r, 1, 3);
      for (let k = 0; k < n; k++)
        this.add(new THREE.BoxGeometry(rr(r, 1.5, 3), rr(r, 1, 1.8), rr(r, 1.5, 3)), 0x9b9b9b,
          mat(cx + rr(r, -roofW / 2 + 2, roofW / 2 - 2), top + 1.3, cz + rr(r, -roofD / 2 + 2, roofD / 2 - 2)), cx, cz);
      if (r() < 0.4) {
        this.add(new THREE.CylinderGeometry(0.12, 0.2, 9, 5), 0xb0b0b0, mat(cx, top + 5.3, cz), cx, cz);
        this.add(new THREE.BoxGeometry(0.5, 0.5, 0.5), 0xff2a2a, mat(cx, top + 10, cz), cx, cz, true);
      }
    }
    this.colBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y + H + 1);
  }

  private midrise(cx: number, cz: number, w: number, d: number, H: number) {
    const r = this.rng, y = CURB_H, col = pick(r, SAND);
    this.bucket(cx, cz).buildings.push(windowBox(w, H, d, col, cx, y, cz, r));
    this.add(new THREE.BoxGeometry(w + 0.4, 0.6, d + 0.4), 0x8f8778, mat(cx, y + H + 0.3, cz), cx, cz);
    if (r() < 0.6)
      this.add(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 8), 0xd0d0d0, mat(cx + rr(r, -w / 4, w / 4), y + H + 1.5, cz + rr(r, -d / 4, d / 4)), cx, cz);
    this.colBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y + H + 1);
  }

  private commercial(x0: number, z0: number) {
    const r = this.rng;
    if (r() < 0.5) {
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++)
          this.midrise(x0 + 13.5 + a * 21, z0 + 13.5 + b * 21, rr(r, 14, 19), rr(r, 14, 19), rr(r, 10, 30));
    } else {
      const alongX = r() < 0.5;
      for (let k = 0; k < 3; k++) {
        const c = 10 + k * 14;
        const H = rr(r, 9, 26);
        if (alongX) this.midrise(x0 + c, z0 + 24, 13, rr(r, 30, 38), H);
        else this.midrise(x0 + 24, z0 + c, rr(r, 30, 38), 13, H);
      }
    }
    this.sidewalkTrees(x0, z0, 0.6);
  }

  private apartments(x0: number, z0: number) {
    const r = this.rng, y = CURB_H;
    const alongX = r() < 0.5;
    const H = ri(r, 5, 9) * 3.2;
    const col = pick(r, [0xd9d4c7, 0xc7c0b0, 0xe0d6c0, 0xb8b2a6, 0xd4c4a8]);
    const tp = (u: number, v: number): [number, number] => (alongX ? [x0 + u, z0 + v] : [x0 + v, z0 + u]);
    for (const off of [8.5, 39.5]) {
      const [cx, cz] = tp(24, off);
      const w = alongX ? 38 : 11, d = alongX ? 11 : 38;
      this.bucket(cx, cz).buildings.push(windowBox(w, H, d, col, cx, y, cz, r));
      this.add(new THREE.BoxGeometry(w + 0.3, 0.5, d + 0.3), 0x8d8a82, mat(cx, y + H + 0.25, cz), cx, cz);
      this.colBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y + H + 0.5);
    }
    for (let k = 0; k < 6; k++) {
      const [tx, tz] = tp(rr(r, 6, 42), k < 3 ? rr(r, 17, 20) : rr(r, 28, 31));
      this.tree(tx, tz, y, rr(r, 0.8, 1.1), 'round');
    }
    const [px, pz] = tp(24, 24);
    this.add(new THREE.BoxGeometry(3, 2.2, 0.2), 0xe63946, mat(px, y + 1.1, pz), px, pz);
    this.add(new THREE.BoxGeometry(0.2, 2.5, 3), 0x2a9d8f, mat(px + 3, y + 1.25, pz), px, pz);
    this.add(new THREE.BoxGeometry(2.4, 0.3, 2.4), 0xf4c542, mat(px - 3, y + 0.15, pz), px, pz);
    this.colCircle(px + 1.5, pz, 2, 2.5);
    this.sidewalkTrees(x0, z0, 0.3);
  }

  private houses(x0: number, z0: number) {
    const r = this.rng, y = CURB_H;
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < 3; b++) {
        const lx = x0 + 3 + a * 14, lz = z0 + 3 + b * 14;
        const cx = lx + 7, cz = lz + 7;
        if (r() < 0.12) {
          this.tree(cx, cz, y, rr(r, 1, 1.3), 'round');
          continue;
        }
        const w = rr(r, 7, 9.5), d = rr(r, 7, 9.5), wh = r() < 0.6 ? 3.6 : 6.6;
        this.bucket(cx, cz).buildings.push(windowBox(w, wh, d, pick(r, HOUSE), cx, y, cz, r));
        const rh = rr(r, 1.8, 2.8);
        const rot = r() < 0.5;
        this.add(rot ? gableRoof(d + 0.7, w + 0.7, rh) : gableRoof(w + 0.7, d + 0.7, rh), pick(r, ROOF), mat(cx, y + wh, cz, rot ? Math.PI / 2 : 0), cx, cz);
        this.colBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y + wh + rh);
        if (r() < 0.6) this.tree(lx + 1.3, lz + 1.3, y, rr(r, 0.6, 0.85), r() < 0.3 ? 'pine' : 'round');
      }
  }

  private park(x0: number, z0: number) {
    const r = this.rng, y = CURB_H, c = 24;
    const pc = 0xd6ccb8;
    this.box(x0 + 3, z0 + c - 1.5, x0 + 45, z0 + c + 1.5, y, 0.05, pc);
    this.box(x0 + c - 1.5, z0 + 3, x0 + c + 1.5, z0 + 45, y, 0.05, pc);
    const cx = x0 + c, cz = z0 + c;
    this.add(new THREE.CylinderGeometry(2.2, 2.4, 0.8, 12), 0xcfc6b4, mat(cx, y + 0.4, cz), cx, cz);
    this.add(new THREE.BoxGeometry(1, 2.5, 1), 0x8a8f96, mat(cx, y + 2.05, cz), cx, cz);
    this.add(new THREE.IcosahedronGeometry(0.8, 0), 0xb08d57, mat(cx, y + 3.9, cz), cx, cz);
    this.colCircle(cx, cz, 2.4, 4.5);
    let n = 0;
    for (let k = 0; k < 80 && n < 16; k++) {
      const tx = rr(r, 5, 43), tz = rr(r, 5, 43);
      if (Math.abs(tx - c) < 3.5 || Math.abs(tz - c) < 3.5) continue;
      this.tree(x0 + tx, z0 + tz, y, rr(r, 0.9, 1.4), r() < 0.25 ? 'pine' : 'round');
      n++;
    }
    const benches: [number, number, boolean][] = [[c - 6, c + 2.6, false], [c + 6, c - 2.6, false], [c + 2.6, c - 8, true], [c - 2.6, c + 8, true]];
    for (const [bx, bz, rot] of benches)
      this.add(new THREE.BoxGeometry(rot ? 0.5 : 1.8, 0.45, rot ? 1.8 : 0.5), 0x7a5236, mat(x0 + bx, y + 0.45, z0 + bz), x0 + bx, z0 + bz);
  }

  private fountainSquare(x0: number, z0: number) {
    const y = CURB_H, cx = x0 + 24, cz = z0 + 24;
    this.add(new THREE.CylinderGeometry(7.5, 7.8, 0.9, 28), 0xd9d2c3, mat(cx, y + 0.45, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(7, 7, 0.1, 28), 0x4aa3df, mat(cx, y + 0.82, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(0.6, 0.8, 3, 10), 0xd9d2c3, mat(cx, y + 1.5, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(2.4, 0.8, 0.6, 16), 0xd9d2c3, mat(cx, y + 3.1, cz), cx, cz);
    this.fountains.push({ x: cx, z: cz });
    this.colCircle(cx, cz, 7.8, 3.5);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      this.tree(cx + Math.sin(a) * 15, cz + Math.cos(a) * 15, y, 1.0, 'round');
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      this.parkLamp(cx + Math.sin(a) * 10.5, cz + Math.cos(a) * 10.5, y);
    }
  }

  private flameBlock(x0: number, z0: number) {
    const y = CURB_H, cx = x0 + 24, cz = z0 + 24;
    this.surface(x0 + 5, z0 + 5, x0 + 43, z0 + 43, 0, y + 0.45, y + 0.45, 0x8d969e);
    const T: [number, number, number, number, number, number][] = [
      [cx - 11, cz + 9, 7.5, 128, -0.35, 0.1],
      [cx + 11, cz + 9, 7.5, 112, 0.3, 0.1],
      [cx, cz - 9, 8, 152, 0, -0.3],
    ];
    for (const [x, z, R, H, bx, bz] of T) {
      const g = flameTowerGeo(R, H, bx, bz);
      g.translate(x, y + 0.45, z);
      this.flameGeos.push(g);
      this.colBox(x - R, z - R * 1.35, x + R, z + R * 1.35, H);
    }
  }

  private oldWalls(x0: number, z0: number) {
    const y = CURB_H, t = 1.6, h = 6, S = 0xc2a46f;
    const a = 3, b = 45, g0 = 19, g1 = 29;
    const segs: [number, number, number, number][] = [
      [a, a, g0, a + t], [g1, a, b, a + t],
      [a, b - t, g0, b], [g1, b - t, b, b],
      [a, a + t, a + t, g0], [a, g1, a + t, b - t],
      [b - t, a + t, b, g0], [b - t, g1, b, b - t],
    ];
    for (const [u0, v0, u1, v1] of segs) {
      const X0 = x0 + u0, Z0 = z0 + v0, X1 = x0 + u1, Z1 = z0 + v1;
      this.box(X0, Z0, X1, Z1, y, h, S);
      this.colBox(X0, Z0, X1, Z1, y + h + 1.2);
      if (X1 - X0 > Z1 - Z0) for (let x = X0 + 0.6; x < X1 - 0.6; x += 2.2) this.box(x, Z0, x + 1.1, Z1, y + h, 1.1, S);
      else for (let z = Z0 + 0.6; z < Z1 - 0.6; z += 2.2) this.box(X0, z, X1, z + 1.1, y + h, 1.1, S);
    }
  }

  private maidenBlock(x0: number, z0: number) {
    const y = CURB_H, cx = x0 + 22, cz = z0 + 24, S = 0xc9ad7a;
    this.add(new THREE.CylinderGeometry(7.4, 8.2, 29, 22), S, mat(cx, y + 14.5, cz), cx, cz);
    this.add(new THREE.BoxGeometry(6, 26, 7), S, mat(cx + 9.5, y + 13, cz), cx, cz);
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      this.add(new THREE.BoxGeometry(1.3, 1.4, 1.1), S, mat(cx + Math.sin(a) * 7, y + 29.7, cz + Math.cos(a) * 7, a), cx, cz);
    }
    this.add(new THREE.BoxGeometry(2.4, 3.6, 0.6), 0x3b2a1a, mat(cx, y + 1.8, cz + 8.05), cx, cz);
    for (let k = 0; k < 5; k++) this.add(new THREE.BoxGeometry(0.8, 1.4, 0.3), 0x2a2018, mat(cx, y + 8 + k * 4.5, cz + 7.75), cx, cz);
    this.colCircle(cx, cz, 8.3, 30);
    this.colBox(cx + 6.5, cz - 3.5, cx + 12.5, cz + 3.5, 27);
    this.oldWalls(x0, z0);
  }

  private oldCity(x0: number, z0: number) {
    const r = this.rng, y = CURB_H;
    this.oldWalls(x0, z0);
    for (const [u, v] of [[11, 11], [37, 11], [11, 37], [37, 37]]) {
      const w = rr(r, 7, 9), d = rr(r, 7, 9), H = rr(r, 5, 9);
      const cx = x0 + u, cz = z0 + v;
      this.add(new THREE.BoxGeometry(w, H, d), pick(r, [0xd8c08f, 0xcfb582, 0xe0caa0]), mat(cx, y + H / 2, cz), cx, cz);
      this.add(new THREE.BoxGeometry(w + 0.3, 0.6, d + 0.3), 0xbfa574, mat(cx, y + H + 0.3, cz), cx, cz);
      for (let k = -1; k <= 1; k += 2) this.add(new THREE.BoxGeometry(1, 1.4, d + 0.1), 0x3b2f22, mat(cx + k * w * 0.25, y + H * 0.6, cz), cx, cz);
      this.colBox(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y + H + 1);
    }
    const mx = x0 + 24, mz = z0 + 24;
    this.add(new THREE.BoxGeometry(8, 6, 8), 0xd8c08f, mat(mx, y + 3, mz), mx, mz);
    this.add(new THREE.SphereGeometry(3.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x6aa5a0, mat(mx, y + 6, mz), mx, mz);
    this.add(new THREE.CylinderGeometry(0.9, 1.1, 18, 8), 0xd8c08f, mat(mx + 5.5, y + 9, mz + 5.5), mx, mz);
    this.add(new THREE.CylinderGeometry(1.5, 1.5, 0.6, 8), 0xcfb582, mat(mx + 5.5, y + 15, mz + 5.5), mx, mz);
    this.add(new THREE.ConeGeometry(1.0, 3, 8), 0x6aa5a0, mat(mx + 5.5, y + 19.5, mz + 5.5), mx, mz);
    this.colBox(mx - 4, mz - 4, mx + 4, mz + 4, y + 10);
    this.colCircle(mx + 5.5, mz + 5.5, 1.2, 20);
  }

  private tvTower(x0: number, z0: number) {
    const r = this.rng, y = CURB_H, cx = x0 + 24, cz = z0 + 24;
    this.add(new THREE.CylinderGeometry(2.2, 4.2, 70, 10), 0xe9e9e9, mat(cx, y + 35, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(7, 5.5, 7, 16), 0x5f7f99, mat(cx, y + 73.5, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(7.5, 7.5, 0.9, 16), 0xc0392b, mat(cx, y + 77.4, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(1.3, 2.1, 30, 8), 0xe9e9e9, mat(cx, y + 93, cz), cx, cz);
    this.add(new THREE.CylinderGeometry(0.25, 0.6, 28, 6), 0xd64541, mat(cx, y + 122, cz), cx, cz);
    this.add(new THREE.BoxGeometry(0.9, 0.9, 0.9), 0xff2a2a, mat(cx, y + 136.4, cz), cx, cz, true);
    this.colCircle(cx, cz, 4.4, 140);
    for (let k = 0; k < 12; k++) {
      const a = r() * Math.PI * 2, d = rr(r, 9, 19);
      this.tree(cx + Math.sin(a) * d, cz + Math.cos(a) * d, y, rr(r, 0.9, 1.3), 'round');
    }
  }

  private stuntPark(x0: number, z0: number) {
    const y = CURB_H;
    // table top (west)
    this.surface(x0 + 6, z0 + 5, x0 + 14, z0 + 14, 1, y, 3.2, 0xf4a300);
    this.surface(x0 + 6, z0 + 14, x0 + 14, z0 + 22, 1, 3.2, 3.2, 0x8d99ae);
    this.surface(x0 + 6, z0 + 22, x0 + 14, z0 + 31, 1, 3.2, y, 0xf4a300);
    // big red ramp launching north
    this.surface(x0 + 33, z0 + 10, x0 + 41, z0 + 30, 1, 4.5, y, 0xe63946);
    // middle kicker launching north
    this.surface(x0 + 20, z0 + 18, x0 + 27, z0 + 28, 1, 2.4, y, 0xe85d04);
    // south kicker launching east
    this.surface(x0 + 5, z0 + 38, x0 + 16, z0 + 44, 0, y, 2.6, 0xf4a300);
    const V = (x: number, yy: number, z: number) => this.coinSpots.push(new THREE.Vector3(x, yy, z));
    V(x0 + 10, 5.2, z0 + 18);
    V(x0 + 37, 7, z0 + 5);
    V(x0 + 37, 7.5, z0 - 2);
    V(x0 + 23.5, 4.5, z0 + 12);
    V(x0 + 24, 4.5, z0 + 41);
    V(x0 + 31, 4, z0 + 41);
  }

  private gasStation(x0: number, z0: number) {
    const y = CURB_H, cx = x0 + 18, cz = z0 + 18;
    this.box(cx - 9, cz - 6, cx + 9, cz + 6, y + 5, 0.7, 0xf4f4f4);
    this.box(cx - 9.1, cz - 6.1, cx + 9.1, cz + 6.1, y + 4.8, 0.3, 0xd62828);
    for (const [px, pz] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) {
      this.box(cx + px - 0.3, cz + pz - 0.3, cx + px + 0.3, cz + pz + 0.3, y, 4.8, 0xdadada);
      this.colCircle(cx + px, cz + pz, 0.45, 5);
    }
    for (const px of [-3.5, 3.5]) {
      this.box(cx + px - 0.6, cz - 0.35, cx + px + 0.6, cz + 0.35, y, 1.7, 0xd62828);
      this.colBox(cx + px - 0.6, cz - 0.35, cx + px + 0.6, cz + 0.35, 2);
    }
    this.bucket(x0 + 36, z0 + 37).buildings.push(windowBox(14, 4.6, 9, 0xf1f1f1, x0 + 36, y, z0 + 37, this.rng));
    this.colBox(x0 + 29, z0 + 32.5, x0 + 43, z0 + 41.5, y + 4.6);
    this.box(x0 + 5.6, z0 + 5.6, x0 + 6.4, z0 + 6.4, y, 8, 0x555555);
    this.box(x0 + 4, z0 + 5.7, x0 + 8, z0 + 6.3, y + 8, 2.5, 0xd62828);
    this.colCircle(x0 + 6, z0 + 6, 0.6, 10);
  }

  // ---------- lamps ----------
  private lamp(x: number, z: number, dx: number, dz: number) {
    const y = CURB_H;
    this.add(new THREE.CylinderGeometry(0.1, 0.15, 7, 6, 1, true), 0x4a4f57, mat(x, y + 3.5, z), x, z);
    this.add(new THREE.BoxGeometry(dx !== 0 ? 2.2 : 0.12, 0.12, dz !== 0 ? 2.2 : 0.12), 0x4a4f57, mat(x + dx * 1.1, y + 7, z + dz * 1.1), x, z);
    this.add(new THREE.BoxGeometry(dx !== 0 ? 0.9 : 0.45, 0.18, dz !== 0 ? 0.9 : 0.45), 0xffe2a0, mat(x + dx * 2.1, y + 6.88, z + dz * 2.1), x, z, true);
    this.lampSpots.push({ x: x + dx * 3.2, z: z + dz * 3.2, y: 0.07 });
    this.colCircle(x, z, 0.3, 7);
  }
  private parkLamp(x: number, z: number, y: number) {
    this.add(new THREE.CylinderGeometry(0.08, 0.12, 4.2, 6, 1, true), 0x2f3439, mat(x, y + 2.1, z), x, z);
    this.add(new THREE.IcosahedronGeometry(0.4, 0), 0xfff0c0, mat(x, y + 4.4, z), x, z, true);
    this.lampSpots.push({ x, z, y: y + 0.06 });
    this.colCircle(x, z, 0.25, 4.5);
  }
  private buildLamps() {
    for (let i = 0; i <= GRID; i++)
      for (let j = 0; j < GRID; j++) {
        const x = roadLine(i), zm = roadLine(j) + 32;
        if (i > 0) this.lamp(x - 9.6, zm, 1, 0);
        if (i < GRID) this.lamp(x + 9.6, zm, -1, 0);
      }
    for (let j = 0; j <= GRID; j++)
      for (let i = 0; i < GRID; i++) {
        const z = roadLine(j), xm = roadLine(i) + 32;
        if (j > 0) this.lamp(xm, z - 9.6, 0, 1);
        if (j < GRID) this.lamp(xm, z + 9.6, 0, -1);
      }
  }

  // ---------- promenade (Bulvar) ----------
  private buildPromenade() {
    const y = CURB_H, z0 = PROMENADE_Z1, z1 = COAST_Z, fx = this.ferris.x;
    for (let x = -328; x < 328; x += 82) this.box(x, z0, x + 82, z1, 0, y, 0xd8cdb6);
    this.box(-760, z0, -328, z1, 0, 0.06, 0xd9c48f);
    this.box(328, z0, 760, z1, 0, 0.06, 0xd9c48f);
    for (let x = -1500; x < 1500; x += 300) this.box(x, z1, x + 300, z1 + 1, -5, 5.06, 0xa8946a);
    for (let x = -320; x <= 320; x += 16) {
      if (Math.abs(x - fx) >= 14) this.tree(x, 333, y, 1, 'palm');
      if (Math.abs(x + 8 - fx) >= 14 && x + 8 <= 324) this.tree(x + 8, 355, y, 1, 'palm');
    }
    for (let x = -312; x <= 312; x += 32) {
      if (Math.abs(x - fx) < 18) continue;
      this.add(new THREE.BoxGeometry(1.8, 0.45, 0.5), 0x7a5236, mat(x, y + 0.45, 351), x, 351);
      this.parkLamp(x + 16, 344, y);
    }
    for (let x = -328; x < 328; x += 82) this.box(x, RAIL_Z - 0.1, x + 82, RAIL_Z + 0.1, y + 1.0, 0.12, 0x6c757d);
    for (let x = -328; x <= 328; x += 4) this.box(x - 0.08, RAIL_Z - 0.08, x + 0.08, RAIL_Z + 0.08, y, 1.05, 0x6c757d);
    this.colBox(-328, RAIL_Z - 0.3, 328, RAIL_Z + 0.4, 1.4);
    const fz = this.ferris.z;
    for (const sx of [-7, 7]) for (const sz of [-2.4, 2.4]) this.colCircle(fx + sx, fz + sz, 0.9, 30);
  }

  // ---------- countryside ----------
  private nearRoad(x: number, z: number, m: number) {
    for (const e of this.extRoads) if (x > e.minX - m && x < e.maxX + m && z > e.minZ - m && z < e.maxZ + m) return true;
    return false;
  }

  private buildCountryside() {
    const r = this.rng, st = this.stadium;
    this.buildStadium();
    this.buildFarm();
    for (let x = -400; x <= 400; x += 100) this.turbine(x, -482);
    // table-top jump on north loop road (south half)
    const zA = -447.5, zB = -440.5;
    this.surface(-130, zA, -110, zB, 0, 0.02, 6, 0xf4a300);
    this.surface(-110, zA, -50, zB, 0, 6, 6, 0x8d99ae);
    this.surface(-50, zA, -10, zB, 0, 6, 0.02, 0xf4a300);
    // west loop kicker
    this.surface(-446.5, 120, -440.5, 140, 1, 0.02, 3, 0xe85d04);
    // beach jump into the sea
    this.surface(395, 334, 405, 352, 1, 0.02, 3.5, 0xe63946);
    // billboards
    this.billboard(-200, -468, 0, 0);
    this.billboard(200, -468, 0, 1);
    this.billboard(-468, -200, Math.PI / 2, 2);
    this.billboard(468, 150, -Math.PI / 2, 3);
    this.billboard(-390, -22, 0, 1);
    this.billboard(390, 22, Math.PI, 0);
    this.billboard(-380, 298, 0, 3);
    this.billboard(380, 298, 0, 2);
    let placed = 0;
    for (let k = 0; k < 6000 && placed < 650; k++) {
      const x = rr(r, -500, 500), z = rr(r, -500, 300);
      if (x > -345 && x < 345 && z > -345) continue;
      if (z < -458) continue;
      if (this.nearRoad(x, z, 13)) continue;
      if (Math.abs(x - st.x) < st.a + 10 && Math.abs(z - st.z) < st.b + 10) continue;
      if (x > -445 && x < -345 && z > -445 && z < -345) continue;
      if (Math.abs(z + 22) < 8 && Math.abs(Math.abs(x) - 390) < 10) continue;
      const n = Math.sin(x * 0.023 + 1.3) * Math.cos(z * 0.019) + Math.sin((x - z) * 0.009) * 0.7;
      if (n < 0.2 && r() > 0.1) continue;
      const pine = z < -360 || r() < 0.3;
      this.tree(x, z, 0, rr(r, 0.9, 1.6), pine ? 'pine' : 'round');
      placed++;
    }
  }

  private buildStadium() {
    const { x: cx, z: cz, a, b } = this.stadium;
    this.box(cx - a + 11, cz - b + 11, cx + a - 11, cz + b - 11, 0, 0.06, 0x3f9b46);
    this.box(cx - a + 15, cz - 0.15, cx + a - 15, cz + 0.15, 0.06, 0.02, 0xf2f2f2);
    const N = 32;
    for (let k = 0; k < N; k++) {
      if (k === 0 || k === N / 2) continue;
      const th = (k / N) * Math.PI * 2;
      const px = cx + Math.sin(th) * (a - 5), pz = cz + Math.cos(th) * (b - 5);
      const seg = (2 * Math.PI * ((a + b) / 2 - 5)) / N + 0.8;
      this.add(slopedBox(seg, 10, 2, 13), k % 2 ? 0xd6dbe0 : 0xc9cfd6, mat(px, 0, pz, th), px, pz);
      this.add(new THREE.BoxGeometry(seg, 0.6, 8), 0xf2f2f2, mat(cx + Math.sin(th) * (a - 6), 16, cz + Math.cos(th) * (b - 6), th), px, pz);
      this.colCircle(px, pz, 5.2, 14);
    }
    for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const fx = cx + dx * (a - 1), fz = cz + dz * (b - 1);
      this.add(new THREE.CylinderGeometry(0.3, 0.5, 26, 6), 0x8a8f96, mat(fx, 13, fz), fx, fz);
      this.add(new THREE.BoxGeometry(3, 1.6, 0.6), 0xfffbe0, mat(fx, 26, fz, Math.atan2(-dx, -dz)), fx, fz, true);
      this.colCircle(fx, fz, 0.6, 26);
    }
  }

  private buildFarm() {
    const cols = [0xd8c15a, 0x8fbf5a, 0x8a6a3f, 0xc9b04a];
    for (let k = 0; k < 4; k++) this.box(-436 + k * 20, -436, -420 + k * 20, -392, 0, 0.05, cols[k]);
    const bx = -372, bz = -372;
    this.add(new THREE.BoxGeometry(12, 7, 9), 0xa4302a, mat(bx, 3.5, bz), bx, bz);
    this.add(gableRoof(12.8, 9.8, 3.5), 0x4b4f55, mat(bx, 7, bz, Math.PI / 2), bx, bz);
    this.add(new THREE.BoxGeometry(4, 5, 0.2), 0xf2f2f2, mat(bx, 2.5, bz + 4.55), bx, bz);
    this.colBox(bx - 6, bz - 4.5, bx + 6, bz + 4.5, 10);
    const sx = -390, sz = -366;
    this.add(new THREE.CylinderGeometry(3, 3, 14, 12), 0xbfc5cc, mat(sx, 7, sz), sx, sz);
    this.add(new THREE.SphereGeometry(3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x8d99ae, mat(sx, 14, sz), sx, sz);
    this.colCircle(sx, sz, 3.1, 17);
  }

  private turbine(x: number, z: number) {
    const h = 38;
    this.add(new THREE.CylinderGeometry(0.7, 1.4, h, 8), 0xf2f4f5, mat(x, h / 2, z), x, z);
    this.add(new THREE.BoxGeometry(1.6, 1.6, 4), 0xe6e9eb, mat(x, h + 0.6, z - 0.4), x, z);
    this.turbines.push({ x, z: z + 1.8, h: h + 0.6 });
    this.colCircle(x, z, 1.5, h);
  }

  private billboard(x: number, z: number, ry: number, ad: number) {
    const ox = Math.cos(ry) * 4, oz = -Math.sin(ry) * 4;
    for (const s of [1, -1]) {
      this.add(new THREE.CylinderGeometry(0.25, 0.3, 7.5, 6), 0x5b6068, mat(x + ox * s, 3.75, z + oz * s), x, z);
      this.colCircle(x + ox * s, z + oz * s, 0.4, 7);
    }
    const g = new THREE.BoxGeometry(12, 5, 0.4);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const u0 = (ad % 2) * 0.5, v0 = ad < 2 ? 0.5 : 0;
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        if (f === 4 || f === 5) uv.setXY(i, u0 + uv.getX(i) * 0.5, v0 + uv.getY(i) * 0.5);
        else uv.setXY(i, u0 + 0.004, v0 + 0.004);
      }
    this.billboardGeos.push(prep(g, 0xffffff, mat(x, 9.5, z, ry)));
  }

  private buildMountains() {
    const r = this.rng;
    for (let k = 0; k < 46; k++) {
      const a = -Math.PI * 0.62 + (k / 45) * Math.PI * 1.24;
      const R = rr(r, 780, 980);
      const x = Math.sin(a) * R, z = -Math.cos(a) * R - 100;
      const rad = rr(r, 130, 230), h = rr(r, 110, 260), ry = r() * 3;
      this.mountainGeos.push(prep(new THREE.ConeGeometry(rad, h, 7), pick(r, [0x4d6150, 0x56664e, 0x5d6b58, 0x4a5a52]), mat(x, h / 2 - 5, z, ry)));
      if (h > 170) this.mountainGeos.push(prep(new THREE.ConeGeometry(rad * 0.34, h * 0.34, 7), 0xeef2f5, mat(x, h - 5 - h * 0.17 + 0.4, z, ry)));
    }
  }

  // ---------- coins / traps / pools ----------
  private buildCoins() {
    const r = this.rng;
    const V = (x: number, y: number, z: number) => this.coinSpots.push(new THREE.Vector3(x, y, z));
    for (let k = 0; k < 42; k++) {
      const vert = r() < 0.5, line = ri(r, 0, GRID), seg = ri(r, 0, GRID - 1), lane = pick(r, [-6, -2, 2, 6]);
      for (let c = 0; c < 4; c++) {
        const al = roadLine(seg) + 17 + c * 10;
        if (vert) V(roadLine(line) + lane, 1.3, al);
        else V(al, 1.3, roadLine(line) + lane);
      }
    }
    for (let x = -400; x <= 400; x += 100) for (let c = 0; c < 4; c++) V(x + c * 8, 1.3, -452);
    for (let z = -400; z <= 280; z += 110)
      for (let c = 0; c < 4; c++) {
        V(-452, 1.3, z + c * 8);
        V(452, 1.3, z + c * 8);
      }
    for (let c = 0; c < 6; c++) V(-100 + c * 12, 9.5, -444);
    for (let x = -300; x <= 300; x += 25) if (Math.abs(x - this.ferris.x) > 20) V(x, 1.5, 344);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      V(this.stadium.x + Math.sin(a) * 16, 1.3, this.stadium.z + Math.cos(a) * 24);
    }
    for (let c = 0; c < 4; c++) V(400, 4.5 + c * 0.6, 357 + c * 6);
    for (let c = 0; c < 3; c++) V(-443.5, 5 + c, 146 + c * 7);
  }

  private buildTraps() {
    const T: [number, number, number, number][] = [
      [0, -160, 9.6, 0], [200, 0, 0, 9.6], [150, -448, 0, 9.6], [-448, -120, 9.6, 0], [448, 140, -9.6, 0], [-220, 320, 0, 9.6],
    ];
    for (const [x, z, ox, oz] of T) {
      this.traps.push({ x, z });
      const px = x + ox, pz = z + oz;
      this.add(new THREE.CylinderGeometry(0.12, 0.15, 5, 6), 0x555b63, mat(px, 2.5, pz), px, pz);
      this.add(new THREE.BoxGeometry(0.8, 0.6, 0.8), 0x2b2f36, mat(px, 5.2, pz), px, pz);
      this.add(new THREE.BoxGeometry(0.3, 0.3, 0.3), 0xff3b3b, mat(px, 5.65, pz), px, pz, true);
      this.colCircle(px, pz, 0.35, 5.5);
    }
  }

  private buildPools() {
    const q = new QuadBuf();
    for (const s of this.lampSpots) q.add(s.x - 5, s.z - 5, s.x + 5, s.z + 5, s.y, (x, z) => [(x - s.x + 5) / 10, (z - s.z + 5) / 10]);
    this.poolGeo = q.build();
  }

  // ---------- queries ----------
  onCityRoad(x: number, z: number) {
    const lx = (((x - CITY_MIN) % CELL) + CELL) % CELL;
    const lz = (((z - CITY_MIN) % CELL) + CELL) % CELL;
    return lx <= 8 || lx >= 56 || lz <= 8 || lz >= 56;
  }

  inCity(x: number, z: number) {
    return x >= CITY_MIN - 8 && x <= CITY_MAX + 8 && z >= CITY_MIN - 8 && z <= CITY_MAX + 8;
  }

  heightAt(x: number, z: number): number {
    let h = 0;
    if (z > COAST_Z) h = -4;
    else if (this.inCity(x, z)) {
      if (!this.onCityRoad(x, z)) h = CURB_H;
    } else if (z >= PROMENADE_Z1 && x > CITY_MIN - 8 && x < CITY_MAX + 8) h = CURB_H;
    const list = this.surfaces.query(x, z, x, z, this.tmpS);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const t = s.axis === 0 ? (x - s.minX) / (s.maxX - s.minX) : (z - s.minZ) / (s.maxZ - s.minZ);
      const hs = s.h0 + (s.h1 - s.h0) * t;
      if (hs > h) h = hs;
    }
    return h;
  }

  /** vertical rate (m/s) of the ramp surface under (x,z) when moving with velocity (vx,vz) */
  slopeRate(x: number, z: number, vx: number, vz: number): number {
    const list = this.surfaces.query(x, z, x, z, this.tmpS);
    let best = -1, rate = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const len = s.axis === 0 ? s.maxX - s.minX : s.maxZ - s.minZ;
      const t = s.axis === 0 ? (x - s.minX) / len : (z - s.minZ) / len;
      const hs = s.h0 + (s.h1 - s.h0) * t;
      if (hs > best) {
        best = hs;
        rate = ((s.h1 - s.h0) / len) * (s.axis === 0 ? vx : vz);
      }
    }
    return best > 0.2 || rate !== 0 ? rate : 0;
  }

  groundType(x: number, z: number): number {
    if (z > COAST_Z) return G_WATER;
    if (this.inCity(x, z)) {
      if (this.onCityRoad(x, z)) return G_ROAD;
      const i = Math.floor((x - CITY_MIN) / CELL), j = Math.floor((z - CITY_MIN) / CELL);
      const t = this.blockTypes[i]?.[j];
      if (t === 'park' || t === 'houses' || t === 'tvtower' || t === 'apartments') {
        const lx = x - CITY_MIN - i * CELL, lz = z - CITY_MIN - j * CELL;
        if (lx > 11 && lx < 53 && lz > 11 && lz < 53) return G_GRASS;
      }
      return G_ROAD;
    }
    if (z >= PROMENADE_Z1) return x > CITY_MIN - 8 && x < CITY_MAX + 8 ? G_ROAD : G_SAND;
    for (const e of this.extRoads) if (x >= e.minX && x <= e.maxX && z >= e.minZ && z <= e.maxZ) return G_ROAD;
    return G_GRASS;
  }

  nearestRoad(x: number, z: number, pref: number): { x: number; z: number; heading: number } {
    let best = { x: this.spawn.x, z: this.spawn.z, heading: this.spawn.heading };
    let bd = Infinity;
    const consider = (px: number, pz: number, alongZ: boolean) => {
      const d = (px - x) ** 2 + (pz - z) ** 2;
      if (d >= bd) return;
      bd = d;
      const heading = alongZ ? (Math.cos(pref) >= 0 ? 0 : Math.PI) : Math.sin(pref) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      best = { x: px, z: pz, heading };
    };
    const ci = clamp(Math.round((x - CITY_MIN) / CELL), 0, GRID);
    const cj = clamp(Math.round((z - CITY_MIN) / CELL), 0, GRID);
    consider(roadLine(ci), clamp(z, CITY_MIN + 12, CITY_MAX - 12), true);
    consider(clamp(x, CITY_MIN + 12, CITY_MAX - 12), roadLine(cj), false);
    for (const e of this.extRoads) {
      const w = e.maxX - e.minX, d = e.maxZ - e.minZ;
      if (w > d) consider(clamp(x, e.minX + 10, e.maxX - 10), (e.minZ + e.maxZ) / 2, false);
      else consider((e.minX + e.maxX) / 2, clamp(z, e.minZ + 10, e.maxZ - 10), true);
    }
    const place = (h: number) => ({ x: best.x - Math.cos(h) * 4, z: best.z + Math.sin(h) * 4, heading: h });
    let res = place(best.heading);
    if (this.heightAt(res.x, res.z) > 0.3) res = place(best.heading + Math.PI);
    return res;
  }
}
