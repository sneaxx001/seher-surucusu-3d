import * as THREE from 'three';
import { CARS, type CarId, type Settings } from './constants';
import { createTextures, type Textures } from './textures';
import { World } from './world';
import { merge } from './geo';
import { PlayerCar } from './player';
import { Traffic } from './traffic';
import { Missions, type MissionHud, type SoundName } from './missions';
import { Sky } from './sky';
import { AudioSys } from './audio';
import { Input, type InputAction } from './input';
import { Minimap } from './minimap';
import { createFerris, createTurbine, createFountain, type Animated } from './landmarks';
import { clamp, damp, dampAngle } from './utils';

export interface GameCallbacks {
  onCoins: (delta: number) => void;
  onToast: (text: string, color?: string) => void;
  onPauseRequest: () => void;
}

export interface GameOptions {
  carId: CarId;
  color: number;
  settings: Settings;
}

export interface HudData {
  kmh: number;
  gear: string;
  nitro: number;
  nitroOn: boolean;
  drift: number;
  mission: MissionHud | null;
  time: string;
  isPolice: boolean;
  siren: boolean;
}

const SKID_MAX = 500;

export class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  input = new Input();
  audio = new AudioSys();
  hud: HudData = { kmh: 0, gear: 'N', nitro: 1, nitroOn: false, drift: 0, mission: null, time: '', isPolice: false, siren: false };
  paused = false;
  camMode = 0;
  world!: World;
  player!: PlayerCar;
  traffic!: Traffic;
  missions!: Missions;
  sky!: Sky;
  minimap!: Minimap;
  private tex!: Textures;
  private fog: THREE.Fog;
  private container: HTMLElement;
  private opts: GameOptions;
  private cb: GameCallbacks;
  private raf = 0;
  private last = 0;
  private time = 0;
  private disposed = false;
  private viewDist: number;
  private chunks: { mesh: THREE.Mesh; c: THREE.Vector3; r: number }[] = [];
  private animated: Animated[] = [];
  private mats: Record<string, THREE.Material> = {};
  private camOff = new THREE.Vector3(0, 3.4, -8.5);
  private camHeading = 0;
  private camY = 3;
  private shake = 0;
  private waterT = 0;
  private siren = false;
  private skidMesh!: THREE.InstancedMesh;
  private skidIdx = 0;
  private skidDist = 0;
  private blob!: THREE.Mesh;
  private headBeam!: THREE.Mesh;
  private flames: THREE.Mesh[] = [];
  private spot: THREE.SpotLight | null = null;
  private tmpM = new THREE.Matrix4();
  private tmpQ = new THREE.Quaternion();
  private tmpE = new THREE.Euler();
  private tmpV = new THREE.Vector3();
  private tmpS = new THREE.Vector3(1, 1, 1);
  private lookAt = new THREE.Vector3();
  private onResize = () => this.resize();
  private onVis = () => {
    if (document.hidden && !this.paused) this.cb.onPauseRequest();
  };

  constructor(container: HTMLElement, opts: GameOptions, cb: GameCallbacks) {
    this.container = container;
    this.opts = opts;
    this.cb = cb;
    const q = opts.settings.quality;
    this.viewDist = q === 'low' ? 210 : q === 'medium' ? 290 : 380;
    this.renderer = new THREE.WebGLRenderer({ antialias: q !== 'low', powerPreference: 'high-performance' });
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) : q === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = q === 'high';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.4, 2200);
    this.fog = new THREE.Fog(0xaed4f2, this.viewDist * 0.35, this.viewDist * 0.95);
    this.scene.fog = this.fog;
  }

  /** Heavy initialization (world generation) */
  init() {
    const s = this.opts.settings;
    const shadows = s.quality === 'high';
    const tex = (this.tex = createTextures());
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    for (const t of [tex.road, tex.asphalt, tex.grass, tex.windows, tex.crosswalk]) t.anisotropy = aniso;

    const world = (this.world = new World());
    const M = this.mats;
    M.building = new THREE.MeshLambertMaterial({ map: tex.windows, vertexColors: true, emissive: 0xffffff, emissiveMap: tex.windowsEmissive, emissiveIntensity: 0 });
    M.props = new THREE.MeshLambertMaterial({ vertexColors: true });
    M.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    tex.flame.repeat.set(2, 3);
    M.flame = new THREE.MeshLambertMaterial({ color: 0x86a9c9, map: null, emissive: 0xffffff, emissiveMap: tex.flame, emissiveIntensity: 0 });
    M.road = new THREE.MeshLambertMaterial({ map: tex.road, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    M.asphalt = new THREE.MeshLambertMaterial({ map: tex.asphalt, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    M.cross = new THREE.MeshLambertMaterial({ map: tex.crosswalk, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    M.pool = new THREE.MeshBasicMaterial({ map: tex.glow, color: 0xffc870, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    tex.grass.repeat.set(300, 190);
    M.ground = new THREE.MeshLambertMaterial({ map: tex.grass });
    tex.water.repeat.set(60, 30);
    M.water = new THREE.MeshPhongMaterial({ color: 0x1f6f9f, specular: 0x9fc7e0, shininess: 70, bumpMap: tex.water, bumpScale: 0.8 });
    M.billboard = new THREE.MeshLambertMaterial({ map: tex.billboards, vertexColors: true, emissive: 0xffffff, emissiveMap: tex.billboards, emissiveIntensity: 0 });
    M.mountain = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    M.tBody = new THREE.MeshLambertMaterial({ color: 0xffffff });
    M.tDetail = new THREE.MeshLambertMaterial({ vertexColors: true });
    M.tLight = new THREE.MeshBasicMaterial({ vertexColors: true });

    const add = (g: THREE.BufferGeometry | null, m: THREE.Material, cast: boolean, recv: boolean, chunked = true) => {
      if (!g) return;
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = shadows && cast;
      mesh.receiveShadow = shadows && recv;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.scene.add(mesh);
      if (chunked && g.boundingSphere) this.chunks.push({ mesh, c: g.boundingSphere.center.clone(), r: g.boundingSphere.radius });
      return mesh;
    };
    for (const b of world.buckets.values()) {
      add(merge(b.buildings), M.building, true, true);
      add(merge(b.props), M.props, true, true);
      add(merge(b.glow), M.glow, false, false);
    }
    const flameG = merge(world.flameGeos);
    add(flameG, M.flame, true, false, false);
    add(merge(world.billboardGeos), M.billboard, true, false, false);
    add(merge(world.mountainGeos), M.mountain, false, false, false);
    add(world.asphaltGeo, M.asphalt, false, true, false);
    add(world.roadGeo, M.road, false, true, false);
    add(world.crossGeo, M.cross, false, false, false);
    add(world.poolGeo, M.pool, false, false, false);
    const ground = new THREE.PlaneGeometry(3000, 1862);
    ground.rotateX(-Math.PI / 2);
    ground.translate(0, 0, -569);
    add(ground, M.ground, false, true, false);
    const water = new THREE.PlaneGeometry(3400, 1500);
    water.rotateX(-Math.PI / 2);
    water.translate(0, -0.7, 362 + 750);
    add(water, M.water, false, false, false);

    // animated landmarks
    this.animated.push(createFerris(world.ferris.x, world.ferris.z));
    world.turbines.forEach((t, i) => this.animated.push(createTurbine(t.x, t.z, t.h, i * 1.7)));
    world.fountains.forEach((f) => this.animated.push(createFountain(f.x, f.z)));
    for (const a of this.animated) this.scene.add(a.object);

    // sky
    this.sky = new Sky(this.scene, s.timeMode, shadows);

    // player
    const spec = CARS.find((c) => c.id === this.opts.carId) ?? CARS[0];
    this.player = new PlayerCar(spec, this.opts.color, shadows);
    this.scene.add(this.player.model.root);
    this.player.place(world.spawn.x, world.spawn.z, world.spawn.heading, world);
    this.camHeading = world.spawn.heading;
    this.hud.isPolice = spec.model === 'police';

    // car fx
    const blobMat = new THREE.MeshBasicMaterial({ map: tex.shadow, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    const bg = new THREE.PlaneGeometry(2.6, 5.2);
    bg.rotateX(-Math.PI / 2);
    this.blob = new THREE.Mesh(bg, blobMat);
    this.blob.renderOrder = 1;
    this.scene.add(this.blob);
    const beamMat = new THREE.MeshBasicMaterial({ map: tex.glow, color: 0xfff0c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const hb = new THREE.PlaneGeometry(9, 20);
    hb.rotateX(-Math.PI / 2);
    this.headBeam = new THREE.Mesh(hb, beamMat);
    this.headBeam.position.set(0, 0.12, 11);
    this.player.model.root.add(this.headBeam);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x66ccff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const fg = new THREE.ConeGeometry(0.16, 1.1, 8);
    fg.rotateX(-Math.PI / 2);
    fg.translate(0, 0, -0.55);
    const ex = this.player.model.exhaust;
    for (const sx of [1, -1]) {
      const f = new THREE.Mesh(fg, flameMat);
      f.position.set(ex.x * sx, ex.y, ex.z);
      f.visible = false;
      this.player.model.body.add(f);
      this.flames.push(f);
    }
    if (shadows) {
      this.spot = new THREE.SpotLight(0xfff2d0, 0, 70, 0.55, 0.5, 1.2);
      this.spot.position.set(0, 1.2, 2.2);
      this.spot.target.position.set(0, 0, 14);
      this.player.model.root.add(this.spot);
      this.player.model.root.add(this.spot.target);
    }
    const sg = new THREE.PlaneGeometry(0.32, 0.7);
    sg.rotateX(-Math.PI / 2);
    this.skidMesh = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), SKID_MAX);
    this.skidMesh.frustumCulled = false;
    this.tmpM.makeScale(0, 0, 0);
    for (let i = 0; i < SKID_MAX; i++) this.skidMesh.setMatrixAt(i, this.tmpM);
    this.scene.add(this.skidMesh);

    // traffic
    const tcount = s.quality === 'low' ? 18 : s.quality === 'medium' ? 30 : 42;
    this.traffic = new Traffic(tcount, M.tBody, M.tDetail, M.tLight, shadows);
    this.scene.add(this.traffic.group);

    // missions
    this.missions = new Missions(world, tex.beam, {
      coins: (n) => this.cb.onCoins(n),
      toast: (t, c) => this.cb.onToast(t, c),
      sound: (n: SoundName) => this.audio.play(n),
    });
    this.scene.add(this.missions.group);

    this.minimap = new Minimap(world);
    this.input.useTilt = s.steering === 'tilt';
    this.input.onAction = (a: InputAction) => this.action(a);
    this.input.attach();
    this.audio.init(s.sound);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVis);
    this.resize();
    this.sky.update(0, this.camera.position, this.player.pos, this.fog);
    this.updateCamera(1);
    this.raf = requestAnimationFrame(this.loop);
  }

  action(a: InputAction) {
    if (a === 'camera') this.cycleCamera();
    else if (a === 'reset') this.resetCar();
    else if (a === 'pause') this.cb.onPauseRequest();
    else if (a === 'siren') this.toggleSiren();
  }

  cycleCamera() {
    this.camMode = (this.camMode + 1) % 4;
  }

  toggleSiren() {
    if (!this.hud.isPolice) return;
    this.siren = !this.siren;
    this.hud.siren = this.siren;
    this.audio.setSiren(this.siren);
  }

  resetCar() {
    const p = this.player;
    const r = this.world.nearestRoad(p.pos.x, p.pos.z, p.heading);
    p.place(r.x, r.z, r.heading, this.world);
    this.camHeading = r.heading;
    this.waterT = 0;
  }

  startMission(t: 'race' | 'taxi') {
    if (t === 'race') this.missions.startRace(this.player);
    else this.missions.startTaxi(this.player);
  }

  cancelMission() {
    this.missions.cancel();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) this.audio.suspend();
    else {
      this.audio.resume();
      this.last = 0;
    }
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  drawMinimap(ctx: CanvasRenderingContext2D, W: number) {
    if (!this.minimap || !this.player) return;
    const p = this.player;
    this.minimap.draw(ctx, W, p.pos.x, p.pos.z, p.heading, p.fwd, this.missions.markers());
  }

  private loop = (t: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = t / 1000;
    let dt = this.last ? now - this.last : 1 / 60;
    this.last = now;
    dt = Math.min(Math.max(dt, 0), 0.05);
    if (!this.paused) this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number) {
    this.time += dt;
    const p = this.player;
    this.input.update();
    const inp = this.input.state;
    p.update(dt, inp, this.world);
    const ti = this.traffic.update(dt, p);
    const impact = Math.max(p.impact, ti);
    if (impact > 5) {
      this.audio.crash(impact);
      this.shake = Math.max(this.shake, Math.min(1, impact / 22));
      if (impact > 9 && navigator.vibrate) {
        try {
          navigator.vibrate(Math.min(160, impact * 6));
        } catch {
          /* ignore */
        }
      }
    }
    if (p.landed > 5) {
      this.audio.thud(p.landed);
      this.shake = Math.max(this.shake, Math.min(0.7, p.landed / 25));
    }
    if (p.inWater) {
      if (this.waterT === 0) {
        this.cb.onToast('🌊 Xəzər dənizinə düşdün!', '#38bdf8');
        this.audio.splash();
      }
      this.waterT += dt;
      if (this.waterT > 1.6) this.resetCar();
    }
    this.missions.update(dt, p, this.time);
    this.sky.update(dt, this.camera.position, p.pos, this.fog);
    const night = this.sky.night;
    const M = this.mats;
    (M.building as THREE.MeshLambertMaterial).emissiveIntensity = night * 1.0;
    (M.billboard as THREE.MeshLambertMaterial).emissiveIntensity = night * 0.7;
    (M.flame as THREE.MeshLambertMaterial).emissiveIntensity = 0.15 + night * 1.25;
    this.tex.flame.offset.y -= dt * 0.25;
    (M.glow as THREE.MeshBasicMaterial).color.setScalar(0.55 + night * 0.45);
    (M.pool as THREE.MeshBasicMaterial).opacity = night * 0.55;
    (M.tLight as THREE.MeshBasicMaterial).color.setScalar(0.7 + night * 0.3);
    (M.mountain as THREE.MeshBasicMaterial).color.copy(this.sky.horizon).lerp(new THREE.Color(0xffffff), 0.25 + this.sky.day * 0.3);
    this.tex.water.offset.x += dt * 0.01;
    this.tex.water.offset.y += dt * 0.006;
    for (const a of this.animated) a.update(dt, this.time, night);

    const m = p.model;
    m.headMat.color.setScalar(0.7 + night * 0.3);
    (this.headBeam.material as THREE.MeshBasicMaterial).opacity = night * 0.55;
    if (this.spot) this.spot.intensity = night * 60;
    if (m.sirenR && m.sirenB) {
      const ph = Math.floor(this.time * 7) % 2 === 0;
      m.sirenR.color.setScalar(this.siren ? (ph ? 1.4 : 0.25) : 0.45);
      m.sirenB.color.setScalar(this.siren ? (ph ? 0.25 : 1.4) : 0.45);
    }
    for (const f of this.flames) {
      f.visible = p.nitroOn;
      if (p.nitroOn) f.scale.set(1, 1, 0.7 + Math.random() * 0.6);
    }
    // blob shadow
    const gh = this.world.heightAt(p.pos.x, p.pos.z);
    const hAbove = Math.max(0, p.pos.y - gh);
    this.blob.position.set(p.pos.x, gh + 0.06, p.pos.z);
    this.blob.rotation.y = p.heading;
    const bs = clamp(1 - hAbove * 0.08, 0.4, 1);
    this.blob.scale.set(bs, 1, bs);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = bs;
    this.updateSkids(dt);
    this.audio.setHorn(inp.horn);
    const spec = p.spec;
    const ratio = Math.abs(p.fwd) / spec.maxSpeed;
    const th = [0, 0.14, 0.3, 0.48, 0.66, 0.84, 10];
    let gear = 1;
    while (gear < 6 && ratio >= th[gear]) gear++;
    const lo = th[gear - 1], hi = Math.min(th[gear], 1.15);
    const rpm = clamp(0.25 + ((ratio - lo) / (hi - lo)) * 0.75, 0.2, 1);
    this.audio.update(p.grounded ? rpm : 0.9, inp.throttle || (p.nitroOn ? 1 : 0), p.skid, p.speed, p.nitroOn);
    this.updateCamera(dt);
    const cx = this.camera.position.x, cz = this.camera.position.z, vd = this.viewDist;
    for (const ch of this.chunks) {
      const dx = ch.c.x - cx, dz = ch.c.z - cz;
      ch.mesh.visible = Math.sqrt(dx * dx + dz * dz) - ch.r < vd;
    }
    const h = this.hud;
    h.kmh = Math.round(Math.abs(p.fwd) * 3.6);
    h.gear = p.fwd < -0.5 ? 'R' : Math.abs(p.fwd) < 0.5 ? 'N' : String(gear);
    h.nitro = p.nitro;
    h.nitroOn = p.nitroOn;
    h.drift = this.missions.driftScore;
    h.mission = this.missions.hud;
    h.time = this.sky.timeString();
  }

  private updateSkids(dt: number) {
    const p = this.player;
    if (p.skid > 0.35 && p.grounded) {
      this.skidDist += p.speed * dt;
      if (this.skidDist > 0.55) {
        this.skidDist = 0;
        const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
        const rx = -fz, rz = fx;
        const w = this.player.model.def.wheels[2];
        for (const s of [1, -1]) {
          const x = p.pos.x + fx * w.z + rx * w.x * s;
          const z = p.pos.z + fz * w.z + rz * w.x * s;
          this.tmpV.set(x, p.pos.y + 0.07, z);
          this.tmpE.set(0, Math.atan2(p.vel.x, p.vel.y) || p.heading, 0);
          this.tmpQ.setFromEuler(this.tmpE);
          this.tmpM.compose(this.tmpV, this.tmpQ, this.tmpS);
          this.skidMesh.setMatrixAt(this.skidIdx, this.tmpM);
          this.skidIdx = (this.skidIdx + 1) % SKID_MAX;
        }
        this.skidMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private updateCamera(dt: number) {
    const p = this.player;
    const cam = this.camera;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    let targetFov = 62 + Math.min(Math.abs(p.fwd), 80) * 0.22 + (p.nitroOn ? 7 : 0);
    if (this.camMode === 2) {
      cam.position.set(p.pos.x + fx * 0.3, p.pos.y + 1.32, p.pos.z + fz * 0.3);
      this.lookAt.set(p.pos.x + fx * 12, p.pos.y + 1.1 + Math.sin(p.pitch) * 12, p.pos.z + fz * 12);
      cam.lookAt(this.lookAt);
      p.model.root.visible = false;
      targetFov += 6;
    } else {
      p.model.root.visible = true;
      if (this.camMode === 3) {
        this.camHeading = dampAngle(this.camHeading, p.heading, 2, dt);
        const bx = Math.sin(this.camHeading), bz = Math.cos(this.camHeading);
        cam.position.set(p.pos.x - bx * 14, p.pos.y + 32, p.pos.z - bz * 14);
        this.lookAt.set(p.pos.x + bx * 6, p.pos.y, p.pos.z + bz * 6);
        targetFov = 55;
      } else {
        const far = this.camMode === 0;
        const back = far ? 8.6 : 5.8;
        const up = far ? 3.3 : 2.1;
        const reverse = p.fwd < -4 && this.camMode === 0;
        const tgtHeading = reverse ? p.heading : p.drifting ? Math.atan2(p.vel.x, p.vel.y) * 0.4 + p.heading * 0.6 : p.heading;
        this.camHeading = dampAngle(this.camHeading, tgtHeading, far ? 4.5 : 6, dt);
        const bx = Math.sin(this.camHeading), bz = Math.cos(this.camHeading);
        this.camOff.set(-bx * back, 0, -bz * back);
        this.camY = damp(this.camY, p.pos.y + up, 7, dt);
        cam.position.set(p.pos.x + this.camOff.x, this.camY, p.pos.z + this.camOff.z);
        const gh = this.world.heightAt(cam.position.x, cam.position.z);
        if (cam.position.y < gh + 0.7) cam.position.y = gh + 0.7;
        this.lookAt.set(p.pos.x + fx * 2.5, p.pos.y + (far ? 1.3 : 1.05), p.pos.z + fz * 2.5);
      }
      if (this.shake > 0) {
        const s = this.shake * 0.35;
        cam.position.x += (Math.random() - 0.5) * s;
        cam.position.y += (Math.random() - 0.5) * s;
        cam.position.z += (Math.random() - 0.5) * s;
        this.shake = Math.max(0, this.shake - dt * 2.5);
      }
      cam.lookAt(this.lookAt);
    }
    const nf = damp(cam.fov, targetFov, 3, dt);
    if (Math.abs(nf - cam.fov) > 0.01) {
      cam.fov = nf;
      cam.updateProjectionMatrix();
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.input.detach();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    this.audio.dispose();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else if (mat) mat.dispose();
    });
    if (this.tex) Object.values(this.tex).forEach((t) => (t as THREE.Texture).dispose());
    this.traffic?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
