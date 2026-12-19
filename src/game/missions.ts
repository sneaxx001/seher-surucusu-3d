import * as THREE from 'three';
import { CELL, CITY_MIN, GRID, COIN_VALUE, roadLine } from './constants';
import type { World } from './world';
import type { PlayerCar } from './player';
import { clamp, mulberry32, ri, rr } from './utils';

export type MissionType = 'none' | 'race' | 'taxi';
export type SoundName = 'coin' | 'checkpoint' | 'success' | 'fail' | 'camera' | 'pickup';

export interface MissionEvents {
  coins: (amount: number) => void;
  toast: (text: string, color?: string) => void;
  sound: (s: SoundName) => void;
}

export interface MissionHud {
  title: string;
  info: string;
  time: number;
}

interface Coin { p: THREE.Vector3; active: boolean; timer: number; }

export class Missions {
  group = new THREE.Group();
  type: MissionType = 'none';
  hud: MissionHud | null = null;
  driftScore = 0;
  private coins: Coin[] = [];
  private coinMesh: THREE.InstancedMesh;
  private beacon: THREE.Mesh;
  private beacon2: THREE.Mesh;
  private ring: THREE.Mesh;
  private arrow: THREE.Group;
  private passenger: THREE.Group;
  private checkpoints: THREE.Vector2[] = [];
  private cp = 0;
  private timeLeft = 0;
  private taxiStage = 0;
  private pickup = new THREE.Vector2();
  private dest = new THREE.Vector2();
  private taxiDist = 0;
  private trapCd: number[];
  private driftTimer = 0;
  private rng = mulberry32(Date.now() & 0xffff);
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private zero = new THREE.Vector3(0, 0, 0);
  private world: World;
  private ev: MissionEvents;
  private beaconMat: THREE.MeshBasicMaterial;
  private beacon2Mat: THREE.MeshBasicMaterial;
  private ringMat: THREE.MeshBasicMaterial;

  constructor(world: World, beamTex: THREE.Texture, ev: MissionEvents) {
    this.world = world;
    this.ev = ev;
    this.coins = world.coinSpots.map((p) => ({ p, active: true, timer: 0 }));
    const cg = new THREE.CylinderGeometry(0.9, 0.9, 0.18, 18);
    cg.rotateX(Math.PI / 2);
    const cm = new THREE.MeshLambertMaterial({ color: 0xffc83d, emissive: 0x8a5a00 });
    this.coinMesh = new THREE.InstancedMesh(cg, cm, this.coins.length);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.coinMesh);

    const bg = new THREE.CylinderGeometry(7, 7, 70, 24, 1, true);
    bg.translate(0, 35, 0);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0x33ff99, map: beamTex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    this.beacon2Mat = this.beaconMat.clone();
    this.beacon2Mat.opacity = 0.2;
    this.beacon = new THREE.Mesh(bg, this.beaconMat);
    this.beacon2 = new THREE.Mesh(bg, this.beacon2Mat);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(6.2, 7.4, 40), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    for (const o of [this.beacon, this.beacon2, this.ring]) {
      o.visible = false;
      o.frustumCulled = false;
      this.group.add(o);
    }
    this.arrow = new THREE.Group();
    const am = new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true, opacity: 0.95 });
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 4), am);
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.9;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.18, 1.2), am);
    shaft.position.z = -0.1;
    this.arrow.add(head, shaft);
    this.arrow.renderOrder = 10;
    head.renderOrder = 10;
    shaft.renderOrder = 10;
    this.arrow.visible = false;
    this.group.add(this.arrow);

    this.passenger = new THREE.Group();
    const pm = new THREE.MeshLambertMaterial({ color: 0x2f7de1 });
    const skin = new THREE.MeshLambertMaterial({ color: 0xe0b48a });
    const bodyM = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.2, 8), pm);
    bodyM.position.y = 0.95;
    const headM = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), skin);
    headM.position.y = 1.8;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.3), new THREE.MeshLambertMaterial({ color: 0x2b2d42 }));
    legs.position.y = 0.2;
    this.passenger.add(bodyM, headM, legs);
    this.passenger.visible = false;
    this.group.add(this.passenger);
    this.trapCd = world.traps.map(() => 0);
  }

  // ---------- missions ----------
  private nearestNode(x: number, z: number): [number, number] {
    return [clamp(Math.round((x - CITY_MIN) / CELL), 0, GRID), clamp(Math.round((z - CITY_MIN) / CELL), 0, GRID)];
  }

  startRace(p: PlayerCar) {
    this.cancel(true);
    let [ix, iz] = this.nearestNode(p.pos.x, p.pos.z);
    const pts: THREE.Vector2[] = [];
    let dir = -1;
    let last = new THREE.Vector2(p.pos.x, p.pos.z);
    let total = 0;
    const D: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let k = 0; k < 8; k++) {
      for (let tries = 0; tries < 20; tries++) {
        const d = ri(this.rng, 0, 3);
        if (dir >= 0 && d === (dir + 2) % 4) continue;
        const steps = ri(this.rng, 1, 3);
        const nx = ix + D[d][0] * steps, nz = iz + D[d][1] * steps;
        if (nx < 0 || nx > GRID || nz < 0 || nz > GRID) continue;
        ix = nx;
        iz = nz;
        dir = d;
        break;
      }
      const pt = new THREE.Vector2(roadLine(ix), roadLine(iz));
      total += pt.distanceTo(last);
      last = pt;
      pts.push(pt);
    }
    this.checkpoints = pts;
    this.cp = 0;
    this.timeLeft = Math.round(total / 18 + 14);
    this.type = 'race';
    this.setBeaconColor(0x33ff99);
    this.ev.toast('🏁 Yarış başladı! Yaşıl işıqları izlə', '#4ade80');
    this.ev.sound('checkpoint');
  }

  private randomSpot(x: number, z: number, min: number, max: number): THREE.Vector2 {
    let best = new THREE.Vector2(roadLine(5), roadLine(5) + 32);
    for (let k = 0; k < 80; k++) {
      const vert = this.rng() < 0.5;
      const line = ri(this.rng, 0, GRID);
      const seg = ri(this.rng, 0, GRID - 1);
      const along = roadLine(seg) + rr(this.rng, 18, 46);
      const side = this.rng() < 0.5 ? -6 : 6;
      const px = vert ? roadLine(line) + side : along;
      const pz = vert ? along : roadLine(line) + side;
      const d = Math.hypot(px - x, pz - z);
      best = new THREE.Vector2(px, pz);
      if (d >= min && d <= max) return best;
    }
    return best;
  }

  startTaxi(p: PlayerCar) {
    this.cancel(true);
    this.pickup = this.randomSpot(p.pos.x, p.pos.z, 70, 220);
    this.taxiStage = 0;
    this.timeLeft = Math.round(this.pickup.distanceTo(new THREE.Vector2(p.pos.x, p.pos.z)) / 12 + 25);
    this.type = 'taxi';
    this.setBeaconColor(0x38bdf8);
    this.passenger.visible = true;
    this.passenger.position.set(this.pickup.x, this.world.heightAt(this.pickup.x, this.pickup.y), this.pickup.y);
    this.ev.toast('🚕 Sərnişin səni gözləyir! Mavi işığa sür', '#38bdf8');
    this.ev.sound('checkpoint');
  }

  cancel(silent = false) {
    if (this.type !== 'none' && !silent) this.ev.toast('Missiya ləğv edildi', '#f87171');
    this.type = 'none';
    this.hud = null;
    this.beacon.visible = false;
    this.beacon2.visible = false;
    this.ring.visible = false;
    this.arrow.visible = false;
    this.passenger.visible = false;
  }

  private setBeaconColor(c: number) {
    this.beaconMat.color.setHex(c);
    this.beacon2Mat.color.setHex(c);
    this.ringMat.color.setHex(c);
  }

  target(): THREE.Vector2 | null {
    if (this.type === 'race') return this.checkpoints[this.cp] ?? null;
    if (this.type === 'taxi') return this.taxiStage === 0 ? this.pickup : this.dest;
    return null;
  }

  markers(): { x: number; z: number; color: string; r: number }[] {
    const t = this.target();
    if (!t) return [];
    const col = this.type === 'race' ? '#33ff99' : this.taxiStage === 0 ? '#38bdf8' : '#facc15';
    const out = [{ x: t.x, z: t.y, color: col, r: 6 }];
    if (this.type === 'race' && this.checkpoints[this.cp + 1]) {
      const n = this.checkpoints[this.cp + 1];
      out.push({ x: n.x, z: n.y, color: 'rgba(51,255,153,0.5)', r: 4 });
    }
    return out;
  }

  private fail(text: string) {
    this.ev.toast(text, '#f87171');
    this.ev.sound('fail');
    this.cancel(true);
  }

  update(dt: number, p: PlayerCar, time: number) {
    // coins
    const px = p.pos.x, py = p.pos.y, pz = p.pos.z;
    const spin = time * 3;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.active) {
        c.timer -= dt;
        if (c.timer <= 0) c.active = true;
        else {
          this.m.compose(c.p, this.q.identity(), this.zero);
          this.coinMesh.setMatrixAt(i, this.m);
          continue;
        }
      }
      const dx = c.p.x - px, dz = c.p.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < 7 && Math.abs(c.p.y - (py + 0.8)) < 2.4) {
        c.active = false;
        c.timer = 45;
        this.ev.coins(COIN_VALUE);
        this.ev.sound('coin');
        p.nitro = Math.min(1, p.nitro + 0.05);
        this.m.compose(c.p, this.q.identity(), this.zero);
        this.coinMesh.setMatrixAt(i, this.m);
        continue;
      }
      if (d2 > 40000) continue;
      this.e.set(0, spin + i, 0);
      this.q.setFromEuler(this.e);
      this.v.set(c.p.x, c.p.y + Math.sin(time * 2 + i) * 0.2, c.p.z);
      this.m.compose(this.v, this.q, this.one);
      this.coinMesh.setMatrixAt(i, this.m);
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;

    // speed traps
    const kmh = Math.abs(p.fwd) * 3.6;
    this.world.traps.forEach((t, i) => {
      if (this.trapCd[i] > 0) {
        this.trapCd[i] -= dt;
        return;
      }
      const dx = t.x - px, dz = t.z - pz;
      if (dx * dx + dz * dz < 110) {
        this.trapCd[i] = 8;
        if (kmh > 70) {
          const reward = Math.floor((kmh - 70) * 0.8);
          this.ev.coins(reward);
          this.ev.toast(`📸 Sürət kamerası: ${Math.round(kmh)} km/saat  +${reward}`, '#fbbf24');
          this.ev.sound('camera');
        }
      }
    });

    // drift
    if (p.drifting) {
      this.driftScore += Math.abs(p.lat) * dt * 12;
      this.driftTimer = 0.9;
    } else if (this.driftScore > 0) {
      this.driftTimer -= dt;
      if (this.driftTimer <= 0) {
        if (this.driftScore >= 40) {
          const reward = Math.floor(this.driftScore / 8);
          this.ev.coins(reward);
          this.ev.toast(`🔥 Drift! ${Math.floor(this.driftScore)} xal  +${reward}`, '#fb923c');
        }
        this.driftScore = 0;
      }
    }
    if (p.impact > 7 && this.driftScore > 0) {
      if (this.driftScore > 40) this.ev.toast('Drift pozuldu!', '#f87171');
      this.driftScore = 0;
    }
    // jump
    if (p.landed > 0 && p.lastAir > 0.9) {
      const reward = Math.floor(p.lastAir * 30);
      this.ev.coins(reward);
      this.ev.toast(`🚀 Uçuş! ${p.lastAir.toFixed(1)} san  +${reward}`, '#a78bfa');
    }

    // missions
    if (this.type !== 'none') {
      this.timeLeft -= dt;
      const t = this.target();
      if (this.timeLeft <= 0) {
        this.fail('⏰ Vaxt bitdi! Missiya uğursuz oldu');
      } else if (t) {
        const dist = Math.hypot(t.x - px, t.y - pz);
        if (this.type === 'race') {
          if (dist < 10) {
            this.cp++;
            this.ev.sound('checkpoint');
            if (this.cp >= this.checkpoints.length) {
              const reward = 450 + Math.floor(this.timeLeft) * 10;
              this.ev.coins(reward);
              this.ev.toast(`🏆 Yarış bitdi! +${reward} sikkə`, '#4ade80');
              this.ev.sound('success');
              this.cancel(true);
            } else this.timeLeft += 3;
          }
        } else if (this.type === 'taxi') {
          if (dist < 8 && p.speed < 4) {
            if (this.taxiStage === 0) {
              this.taxiStage = 1;
              this.passenger.visible = false;
              this.dest = this.randomSpot(px, pz, 260, 600);
              this.taxiDist = this.dest.distanceTo(this.pickup);
              this.timeLeft = Math.round(this.taxiDist / 14 + 20);
              this.setBeaconColor(0xfacc15);
              this.ev.toast('🧍 Sərnişin mindi! Sarı nöqtəyə çatdır', '#facc15');
              this.ev.sound('pickup');
            } else {
              const reward = 120 + Math.floor(this.taxiDist * 0.6) + Math.floor(this.timeLeft) * 5;
              this.ev.coins(reward);
              this.ev.toast(`💰 Sərnişin çatdırıldı! +${reward} sikkə`, '#4ade80');
              this.ev.sound('success');
              this.cancel(true);
            }
          }
        }
      }
    }
    const tg = this.target();
    if (tg && this.type !== 'none') {
      const gh = this.world.heightAt(tg.x, tg.y);
      this.beacon.visible = true;
      this.beacon.position.set(tg.x, gh, tg.y);
      this.ring.visible = true;
      this.ring.position.set(tg.x, gh + 0.12, tg.y);
      this.ring.scale.setScalar(1 + Math.sin(time * 4) * 0.06);
      const nx = this.type === 'race' ? this.checkpoints[this.cp + 1] : undefined;
      this.beacon2.visible = !!nx;
      if (nx) this.beacon2.position.set(nx.x, this.world.heightAt(nx.x, nx.y), nx.y);
      this.arrow.visible = true;
      this.arrow.position.set(px, py + 3.6, pz);
      this.arrow.rotation.y = Math.atan2(tg.x - px, tg.y - pz);
      const dist = Math.hypot(tg.x - px, tg.y - pz);
      const title = this.type === 'race' ? `🏁 Yarış  ${this.cp + 1}/${this.checkpoints.length}` : this.taxiStage === 0 ? '🚕 Sərnişini götür' : '🚕 Sərnişini çatdır';
      const info = this.type === 'taxi' ? `${Math.round(dist)} m · işığın içində dayan` : `${Math.round(dist)} m`;
      this.hud = { title, info, time: Math.max(0, this.timeLeft) };
      if (this.passenger.visible) this.passenger.rotation.y = time * 1.5;
    } else {
      this.hud = null;
    }
  }
}
