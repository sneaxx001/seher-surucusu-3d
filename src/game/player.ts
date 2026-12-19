import * as THREE from 'three';
import { GRAVITY, G_GRASS, G_SAND, G_ROAD, WORLD_LIMIT, type CarSpec } from './constants';
import type { World, Collider } from './world';
import { buildPlayerCar, type PlayerCarModel } from './carModels';
import type { InputState } from './input';
import { clamp, damp, lerp } from './utils';

const OFFS = [1.2, -1.2];

export class PlayerCar {
  spec: CarSpec;
  model: PlayerCarModel;
  pos = new THREE.Vector3();
  heading = 0;
  vel = new THREE.Vector2();
  vy = 0;
  grounded = true;
  steer = 0;
  fwd = 0;
  lat = 0;
  yawRate = 0;
  nitro = 1;
  nitroOn = false;
  airTime = 0;
  lastAir = 0;
  pitch = 0;
  roll = 0;
  bodyPitch = 0;
  braking = false;
  drifting = false;
  skid = 0;
  inWater = false;
  impact = 0;
  landed = 0;
  wheelRot = 0;
  private prevFwd = 0;
  private lastRate = 0;
  private cols: Collider[] = [];

  constructor(spec: CarSpec, color: number, shadows: boolean) {
    this.spec = spec;
    this.model = buildPlayerCar(spec.model, color, shadows);
  }

  place(x: number, z: number, heading: number, world: World) {
    this.pos.set(x, world.heightAt(x, z), z);
    this.heading = heading;
    this.vel.set(0, 0);
    this.vy = 0;
    this.grounded = true;
    this.steer = 0;
    this.fwd = 0;
    this.lat = 0;
    this.inWater = false;
    this.pitch = 0;
    this.airTime = 0;
    this.lastRate = 0;
    this.syncModel();
  }

  get speed() {
    return this.vel.length();
  }

  update(dt: number, inp: InputState, world: World) {
    this.impact = 0;
    this.landed = 0;
    const sp = Math.abs(this.fwd);
    const steerLim = this.spec.turn / (1 + sp * 0.03);
    this.steer = damp(this.steer, inp.steer * steerLim, inp.steer !== 0 ? 7 : 12, dt);
    const steps = dt > 1 / 45 ? 2 : 1;
    const h = dt / steps;
    for (let s = 0; s < steps; s++) this.step(h, inp, world);

    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let tp: number;
    if (this.grounded) {
      const hf = world.heightAt(this.pos.x + fx * 1.3, this.pos.z + fz * 1.3);
      const hb = world.heightAt(this.pos.x - fx * 1.3, this.pos.z - fz * 1.3);
      tp = Math.atan2(hf - hb, 2.6);
    } else {
      tp = clamp(Math.atan2(this.vy, Math.max(8, Math.abs(this.fwd))) * 0.8, -0.6, 0.5);
    }
    this.pitch = damp(this.pitch, tp, this.grounded ? 14 : 3, dt);
    const accel = dt > 0 ? (this.fwd - this.prevFwd) / dt : 0;
    this.prevFwd = this.fwd;
    this.bodyPitch = damp(this.bodyPitch, clamp(accel * 0.0035, -0.06, 0.06), 6, dt);
    this.roll = damp(this.roll, clamp(-this.yawRate * this.fwd * 0.0035, -0.09, 0.09), 6, dt);
    this.drifting = this.grounded && Math.abs(this.lat) > 4 && Math.abs(this.fwd) > 7;
    this.skid = this.grounded
      ? clamp((Math.abs(this.lat) - 2.5) / 8, 0, 1) + (inp.brake > 0 && this.fwd > 8 ? 0.45 : 0) + (inp.handbrake && sp > 5 ? 0.4 : 0)
      : 0;
    this.wheelRot += (this.fwd * dt) / this.model.def.wheelR;
    this.syncModel();
  }

  private syncModel() {
    const m = this.model;
    m.root.position.copy(this.pos);
    m.root.rotation.set(-this.pitch, this.heading, 0);
    m.body.rotation.set(-this.bodyPitch, 0, this.roll);
    m.body.position.y = 0;
    for (const w of m.wheels) {
      w.spin.rotation.x = this.wheelRot;
      if (w.front) w.pivot.rotation.y = -this.steer;
    }
    m.tailMat.color.setScalar(this.braking ? 1 : 0.5);
  }

  private step(dt: number, inp: InputState, world: World) {
    const s = this.spec;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -fz, rz = fx;
    let vf = this.vel.x * fx + this.vel.y * fz;
    let vl = this.vel.x * rx + this.vel.y * rz;
    const gt = this.pos.y > 0.4 ? G_ROAD : world.groundType(this.pos.x, this.pos.z);
    const off = gt === G_GRASS || gt === G_SAND;
    const gripMul = off ? lerp(0.6, 0.95, s.offroad) : 1;
    const speedMul = off ? lerp(0.5, 0.95, s.offroad) : 1;
    this.nitroOn = false;
    this.braking = false;

    if (this.grounded) {
      if (inp.nitro && this.nitro > 0.02) {
        this.nitroOn = true;
        this.nitro = Math.max(0, this.nitro - dt * 0.22);
      }
      const throttle = this.nitroOn ? 1 : inp.throttle;
      const maxF = s.maxSpeed * speedMul * (this.nitroOn ? 1.3 : 1);
      if (throttle > 0) {
        if (vf < -0.5) {
          vf += 30 * dt;
          this.braking = true;
        } else if (vf < maxF) {
          const a = s.accel * throttle * (this.nitroOn ? 1.7 * s.nitro : 1) * (1 - 0.6 * clamp(vf / maxF, 0, 1));
          vf = Math.min(maxF, vf + a * dt);
        } else vf = damp(vf, maxF, 1.2, dt);
      }
      if (inp.brake > 0) {
        if (vf > 0.5) {
          vf = Math.max(0, vf - 32 * inp.brake * dt);
          this.braking = true;
        } else vf = Math.max(-15, vf - s.accel * 0.7 * inp.brake * dt);
      }
      const rollRes = (throttle === 0 && inp.brake === 0 ? 3.0 : 0.4) + (off ? 2.5 * (1 - s.offroad) : 0);
      vf -= (0.0016 * vf * Math.abs(vf) + rollRes * Math.sign(vf)) * dt;
      if (Math.abs(vf) < 0.25 && throttle === 0 && inp.brake === 0) vf = 0;
      if (inp.handbrake) {
        vf = damp(vf, 0, 0.9, dt);
        this.braking = true;
      }
      const grip = s.grip * gripMul * (inp.handbrake ? 0.16 : 1);
      vl = damp(vl, 0, grip, dt);
      let yaw = (vf / 2.65) * Math.tan(this.steer);
      const maxYaw = (s.grip * 3 * gripMul) / Math.max(4, Math.abs(vf));
      const lim = inp.handbrake ? maxYaw * 1.8 : maxYaw;
      yaw = clamp(yaw, -lim, lim);
      this.yawRate = yaw;
      this.vel.set(fx * vf + rx * vl, fz * vf + rz * vl);
      this.heading -= yaw * dt;
    } else {
      this.vel.multiplyScalar(1 - 0.05 * dt);
      this.heading -= this.yawRate * dt * 0.5;
      this.yawRate *= 1 - dt;
      this.vy -= GRAVITY * dt;
    }
    if (!this.nitroOn) this.nitro = Math.min(1, this.nitro + dt * (this.drifting ? 0.12 : 0.035));
    this.fwd = vf;
    this.lat = vl;

    const ox = this.pos.x, oz = this.pos.z, oy = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;
    const L = WORLD_LIMIT;
    if (this.pos.x < -L) { this.pos.x = -L; this.impact = Math.max(this.impact, Math.abs(this.vel.x)); this.vel.x = Math.abs(this.vel.x) * 0.3; }
    if (this.pos.x > L) { this.pos.x = L; this.impact = Math.max(this.impact, Math.abs(this.vel.x)); this.vel.x = -Math.abs(this.vel.x) * 0.3; }
    if (this.pos.z < -L) { this.pos.z = -L; this.impact = Math.max(this.impact, Math.abs(this.vel.y)); this.vel.y = Math.abs(this.vel.y) * 0.3; }
    if (this.pos.z > 600) { this.pos.z = 600; this.vel.y = -Math.abs(this.vel.y) * 0.3; }

    let g = world.heightAt(this.pos.x, this.pos.z);
    if (g > oy + 0.75) {
      this.pos.x = ox;
      this.pos.z = oz;
      this.impact = Math.max(this.impact, this.vel.length());
      this.vel.multiplyScalar(-0.25);
    }
    this.collide(world);
    g = world.heightAt(this.pos.x, this.pos.z);

    if (this.grounded) {
      const rate = world.slopeRate(this.pos.x, this.pos.z, this.vel.x, this.vel.y);
      const crest = this.lastRate > 2.5 && this.lastRate - rate > 3;
      if (g < this.pos.y - 0.4 || crest) {
        this.grounded = false;
        this.airTime = 0;
        this.vy = Math.max(0, this.lastRate);
        this.lastRate = 0;
      } else {
        this.vy = rate;
        this.pos.y = g;
        this.lastRate = rate;
      }
    } else {
      this.pos.y += this.vy * dt;
      this.airTime += dt;
      if (this.pos.y <= g) {
        this.pos.y = g;
        this.landed = Math.max(this.landed, -this.vy);
        this.lastAir = this.airTime;
        this.vy = 0;
        this.grounded = true;
      }
    }
    if (this.pos.y < -0.6) this.inWater = true;
  }

  private collide(world: World) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const R = 1.05;
    for (const off of OFFS) {
      let cx = this.pos.x + fx * off, cz = this.pos.z + fz * off;
      world.colliders.query(cx - R, cz - R, cx + R, cz + R, this.cols);
      for (const c of this.cols) {
        if (c.h < this.pos.y + 0.25) continue;
        cx = this.pos.x + fx * off;
        cz = this.pos.z + fz * off;
        let nx = 0, nz = 0, pen = 0;
        if (c.box) {
          const qx = clamp(cx, c.minX, c.maxX), qz = clamp(cz, c.minZ, c.maxZ);
          const dx = cx - qx, dz = cz - qz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= R * R) continue;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            nx = dx / d;
            nz = dz / d;
            pen = R - d;
          } else {
            const l = cx - c.minX, r = c.maxX - cx, t = cz - c.minZ, b = c.maxZ - cz;
            const m = Math.min(l, r, t, b);
            if (m === l) { nx = -1; pen = l + R; }
            else if (m === r) { nx = 1; pen = r + R; }
            else if (m === t) { nz = -1; pen = t + R; }
            else { nz = 1; pen = b + R; }
          }
        } else {
          const dx = cx - c.x, dz = cz - c.z;
          const rad = R + c.r;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rad * rad) continue;
          const d = Math.sqrt(d2) || 1e-4;
          nx = dx / d;
          nz = dz / d;
          pen = rad - d;
        }
        this.pos.x += nx * pen;
        this.pos.z += nz * pen;
        const vn = this.vel.x * nx + this.vel.y * nz;
        if (vn < 0) {
          this.vel.x -= vn * nx * 1.3;
          this.vel.y -= vn * nz * 1.3;
          this.vel.multiplyScalar(clamp(1 - -vn * 0.02, 0.6, 0.98));
          this.impact = Math.max(this.impact, -vn);
        }
      }
    }
  }
}
