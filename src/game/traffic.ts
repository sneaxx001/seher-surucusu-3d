import * as THREE from 'three';
import { GRID, roadLine, type CarModelType } from './constants';
import { buildTrafficGeos } from './carModels';
import type { PlayerCar } from './player';
import { mulberry32, rr, ri } from './utils';

const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const HEAD = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];
const TYPES: CarModelType[] = ['sedan', 'taxi', 'suv', 'van'];
const WEIGHTS = [0.45, 0.2, 0.2, 0.15];
const COLORS = [0xf2f2f2, 0xbfc5cc, 0x1f2328, 0xb3202a, 0x1e4f9c, 0x2e5e3b, 0xd9c7a0, 0xe7b416, 0x5a6470, 0x8a1f3d];
const POFF = [1.2, -1.2];
const COFF = [1.3, -1.3];

interface AI {
  type: number;
  idx: number;
  ix: number;
  iz: number;
  dir: number;
  ndir: number;
  lane: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  cruise: number;
  turning: boolean;
  t: number;
  len: number;
  p0x: number; p0z: number; p1x: number; p1z: number; p2x: number; p2z: number;
  stun: number;
  wait: number;
  ghost: number;
}

export class Traffic {
  cars: AI[] = [];
  group = new THREE.Group();
  meshes: { body: THREE.InstancedMesh; detail: THREE.InstancedMesh; lights: THREE.InstancedMesh }[] = [];
  private rng = mulberry32(99);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private e = new THREE.Euler();
  private respawnT = 0;
  private geos: THREE.BufferGeometry[] = [];

  constructor(count: number, bodyMat: THREE.Material, detailMat: THREE.Material, lightMat: THREE.Material, shadows: boolean) {
    const counts = WEIGHTS.map((w) => Math.max(1, Math.round(count * w)));
    const c = new THREE.Color();
    TYPES.forEach((type, ti) => {
      const g = buildTrafficGeos(type);
      this.geos.push(g.body, g.detail, g.lights);
      const n = counts[ti];
      const body = new THREE.InstancedMesh(g.body, bodyMat, n);
      const detail = new THREE.InstancedMesh(g.detail, detailMat, n);
      const lights = new THREE.InstancedMesh(g.lights, lightMat, n);
      for (const im of [body, detail, lights]) {
        im.frustumCulled = false;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(im);
      }
      body.castShadow = shadows;
      for (let k = 0; k < n; k++) {
        c.setHex(type === 'taxi' ? 0x6b2fa0 : COLORS[Math.floor(this.rng() * COLORS.length)]);
        body.setColorAt(k, c);
        const ai: AI = {
          type: ti, idx: k, ix: 0, iz: 0, dir: 0, ndir: 0, lane: this.rng() < 0.5 ? 2.2 : 5.8,
          x: 0, z: 0, heading: 0, speed: 0, cruise: rr(this.rng, 9, 15) * (type === 'van' ? 0.85 : 1),
          turning: false, t: 0, len: 1, p0x: 0, p0z: 0, p1x: 0, p1z: 0, p2x: 0, p2z: 0, stun: 0, wait: 0, ghost: 0,
        };
        this.cars.push(ai);
      }
      if (body.instanceColor) body.instanceColor.needsUpdate = true;
      this.meshes.push({ body, detail, lights });
    });
    for (const a of this.cars) this.spawn(a);
    this.updateMatrices();
  }

  private spawn(c: AI, nearX?: number, nearZ?: number) {
    const r = this.rng;
    for (let tries = 0; tries < 40; tries++) {
      const ix = ri(r, 0, GRID), iz = ri(r, 0, GRID), dir = ri(r, 0, 3);
      const [dx, dz] = DIRS[dir];
      const fx = ix - dx, fz = iz - dz;
      if (fx < 0 || fx > GRID || fz < 0 || fz > GRID) continue;
      const s = rr(r, 14, 48);
      const nx = roadLine(ix), nz = roadLine(iz);
      const px = nx - dx * (64 - s) - dz * c.lane;
      const pz = nz - dz * (64 - s) + dx * c.lane;
      if (nearX !== undefined && nearZ !== undefined) {
        const d = Math.hypot(px - nearX, pz - nearZ);
        if (d < 120 || d > 290) continue;
      }
      if (this.cars.some((o) => o !== c && Math.abs(o.x - px) < 9 && Math.abs(o.z - pz) < 9)) continue;
      c.ix = ix; c.iz = iz; c.dir = dir; c.x = px; c.z = pz; c.heading = HEAD[dir];
      c.turning = false; c.speed = c.cruise * 0.7; c.stun = 0; c.wait = 0; c.ghost = 0;
      return;
    }
  }

  private beginTurn(c: AI) {
    const opts: number[] = [];
    const cand: [number, number][] = [[c.dir, 10], [(c.dir + 1) % 4, 5], [(c.dir + 3) % 4, 4]];
    for (const [d, w] of cand) {
      const [dx, dz] = DIRS[d];
      const nix = c.ix + dx, niz = c.iz + dz;
      if (nix < 0 || nix > GRID || niz < 0 || niz > GRID) continue;
      for (let k = 0; k < w; k++) opts.push(d);
    }
    const nd = opts.length ? opts[Math.floor(this.rng() * opts.length)] : (c.dir + 2) % 4;
    const T = 10, ln = c.lane;
    const nx = roadLine(c.ix), nz = roadLine(c.iz);
    const [dx, dz] = DIRS[c.dir];
    const [ex, ez] = DIRS[nd];
    c.p0x = nx - dx * T - dz * ln;
    c.p0z = nz - dz * T + dx * ln;
    c.p2x = nx + ex * T - ez * ln;
    c.p2z = nz + ez * T + ex * ln;
    if (nd === c.dir) {
      c.p1x = (c.p0x + c.p2x) / 2;
      c.p1z = (c.p0z + c.p2z) / 2;
    } else if (nd === (c.dir + 2) % 4) {
      c.p1x = nx + dx * 4;
      c.p1z = nz + dz * 4;
    } else {
      c.p1x = nx - dz * ln - ez * ln;
      c.p1z = nz + dx * ln + ex * ln;
    }
    let len = 0, px = c.p0x, pz = c.p0z;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8, u = 1 - t;
      const x = u * u * c.p0x + 2 * u * t * c.p1x + t * t * c.p2x;
      const z = u * u * c.p0z + 2 * u * t * c.p1z + t * t * c.p2z;
      len += Math.hypot(x - px, z - pz);
      px = x;
      pz = z;
    }
    c.len = Math.max(1, len);
    c.t = 0;
    c.ndir = nd;
    c.turning = true;
  }

  private move(c: AI, d: number) {
    if (!c.turning) {
      const [dx, dz] = DIRS[c.dir];
      c.x += dx * d;
      c.z += dz * d;
      const rem = (roadLine(c.ix) - c.x) * dx + (roadLine(c.iz) - c.z) * dz;
      if (rem <= 10) this.beginTurn(c);
      return;
    }
    c.t += d / c.len;
    if (c.t >= 1) {
      c.turning = false;
      c.dir = c.ndir;
      const [dx, dz] = DIRS[c.dir];
      c.x = c.p2x;
      c.z = c.p2z;
      c.heading = HEAD[c.dir];
      c.ix += dx;
      c.iz += dz;
      return;
    }
    const t = c.t, u = 1 - t;
    c.x = u * u * c.p0x + 2 * u * t * c.p1x + t * t * c.p2x;
    c.z = u * u * c.p0z + 2 * u * t * c.p1z + t * t * c.p2z;
    const tx = 2 * u * (c.p1x - c.p0x) + 2 * t * (c.p2x - c.p1x);
    const tz = 2 * u * (c.p1z - c.p0z) + 2 * t * (c.p2z - c.p1z);
    c.heading = Math.atan2(tx, tz);
  }

  update(dt: number, player: PlayerCar): number {
    const cars = this.cars;
    for (const c of cars) {
      let target = c.turning ? Math.min(c.cruise, 7.5) : c.cruise;
      if (c.stun > 0) {
        c.stun -= dt;
        target = 0;
      }
      if (c.ghost > 0) c.ghost -= dt;
      else {
        const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
        let minD = 99;
        for (const o of cars) {
          if (o === c) continue;
          const dx = o.x - c.x, dz = o.z - c.z;
          if (dx > 14 || dx < -14 || dz > 14 || dz < -14) continue;
          const along = dx * fx + dz * fz;
          if (along <= 0 || along > 13) continue;
          if (Math.abs(dx * fz - dz * fx) < 2.4) minD = Math.min(minD, along);
        }
        const pdx = player.pos.x - c.x, pdz = player.pos.z - c.z;
        const pal = pdx * fx + pdz * fz;
        if (pal > 0 && pal < 15 && Math.abs(pdx * fz - pdz * fx) < 2.8 && player.pos.y < 2) minD = Math.min(minD, pal);
        if (minD < 13) target = Math.min(target, Math.max(0, (minD - 6) * 1.6));
      }
      c.speed = c.speed < target ? Math.min(target, c.speed + 4 * dt) : Math.max(target, c.speed - 12 * dt);
      if (c.speed < 0.3 && c.stun <= 0) {
        c.wait += dt;
        if (c.wait > 4) {
          c.ghost = 2;
          c.wait = 0;
        }
      } else c.wait = 0;
      this.move(c, c.speed * dt);
    }
    this.respawnT -= dt;
    if (this.respawnT <= 0) {
      this.respawnT = 0.5;
      for (const c of cars) if (Math.hypot(c.x - player.pos.x, c.z - player.pos.z) > 330) this.spawn(c, player.pos.x, player.pos.z);
    }
    const impact = this.collidePlayer(player);
    this.updateMatrices();
    return impact;
  }

  private collidePlayer(p: PlayerCar): number {
    if (p.pos.y > 1.8) return 0;
    let impact = 0;
    const pfx = Math.sin(p.heading), pfz = Math.cos(p.heading);
    for (const c of this.cars) {
      const dx0 = p.pos.x - c.x, dz0 = p.pos.z - c.z;
      if (dx0 * dx0 + dz0 * dz0 > 49) continue;
      const cfx = Math.sin(c.heading), cfz = Math.cos(c.heading);
      for (const po of POFF)
        for (const co of COFF) {
          const px = p.pos.x + pfx * po, pz = p.pos.z + pfz * po;
          const qx = c.x + cfx * co, qz = c.z + cfz * co;
          const dx = px - qx, dz = pz - qz;
          const d2 = dx * dx + dz * dz;
          const R = 2.1;
          if (d2 >= R * R) continue;
          const d = Math.sqrt(d2) || 1e-3;
          const nx = dx / d, nz = dz / d;
          const pen = R - d;
          p.pos.x += nx * pen;
          p.pos.z += nz * pen;
          const rvx = p.vel.x - cfx * c.speed, rvz = p.vel.y - cfz * c.speed;
          const vn = rvx * nx + rvz * nz;
          if (vn < 0) {
            p.vel.x -= vn * nx * 1.25;
            p.vel.y -= vn * nz * 1.25;
            p.vel.multiplyScalar(0.92);
            impact = Math.max(impact, -vn);
            c.stun = Math.max(c.stun, 1.5 + Math.min(2, -vn * 0.1));
            c.speed = 0;
          }
        }
    }
    return impact;
  }

  private updateMatrices() {
    for (const c of this.cars) {
      const wob = c.stun > 0 ? Math.sin(c.stun * 30) * 0.04 * Math.min(1, c.stun) : 0;
      this.p.set(c.x, 0, c.z);
      this.e.set(0, c.heading + wob, 0);
      this.q.setFromEuler(this.e);
      this.m.compose(this.p, this.q, this.s);
      const ms = this.meshes[c.type];
      ms.body.setMatrixAt(c.idx, this.m);
      ms.detail.setMatrixAt(c.idx, this.m);
      ms.lights.setMatrixAt(c.idx, this.m);
    }
    for (const ms of this.meshes) {
      ms.body.instanceMatrix.needsUpdate = true;
      ms.detail.instanceMatrix.needsUpdate = true;
      ms.lights.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.geos.forEach((g) => g.dispose());
  }
}
