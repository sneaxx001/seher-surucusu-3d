import * as THREE from 'three';
import type { TimeMode } from './constants';
import { lerp, smoothstep } from './utils';

const C = (h: number) => new THREE.Color(h);
const NIGHT_TOP = C(0x050915), DAY_TOP = C(0x2f7fd8);
const NIGHT_HOR = C(0x131b33), DAY_HOR = C(0xaed4f2), SUNSET = C(0xff9a5c);
const WHITE = C(0xffffff), ORANGE = C(0xffb27a), MOON = C(0x9fb4ff);

export class Sky {
  hemi = new THREE.HemisphereLight(0xcfe5ff, 0x5a6a48, 1.2);
  sun = new THREE.DirectionalLight(0xffffff, 2.4);
  dome: THREE.Mesh;
  stars: THREE.Points;
  hours: number;
  mode: TimeMode;
  day = 1;
  night = 0;
  horizon = new THREE.Color();
  private top = new THREE.Color();
  private uniforms: Record<string, THREE.IUniform>;
  private sunDir = new THREE.Vector3();
  private starMat: THREE.PointsMaterial;

  constructor(scene: THREE.Scene, mode: TimeMode, shadows: boolean) {
    this.mode = mode;
    this.hours = mode === 'night' ? 22.5 : mode === 'day' ? 12.5 : 17.2;
    scene.add(this.hemi);
    scene.add(this.sun);
    scene.add(this.sun.target);
    if (shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const cam = this.sun.shadow.camera;
      cam.left = -70;
      cam.right = 70;
      cam.top = 70;
      cam.bottom = -70;
      cam.near = 10;
      cam.far = 500;
      this.sun.shadow.bias = -0.0005;
      this.sun.shadow.normalBias = 0.04;
    }
    this.uniforms = {
      top: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunCol: { value: new THREE.Color() },
      night: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float night; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = h > 0.0 ? mix(horizon, top, pow(min(h*1.5,1.0),0.65)) : horizon*0.85;
          float s = max(dot(d, sunDir), 0.0);
          col += sunCol * (pow(s, 900.0)*3.0 + pow(s, 12.0)*0.35);
          vec3 md = normalize(vec3(-sunDir.x, -sunDir.y, sunDir.z));
          float m = max(dot(d, md), 0.0);
          col += vec3(0.85,0.9,1.0) * (smoothstep(0.9993,0.9996,m)*1.2 + pow(m,60.0)*0.12) * night;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 14), mat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2;
      const v = Math.random() * 0.9 + 0.08;
      const r = 1300;
      pos[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r;
      pos[i * 3 + 1] = v * r;
      pos[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    scene.add(this.stars);
  }

  update(dt: number, camPos: THREE.Vector3, focus: THREE.Vector3, fog: THREE.Fog) {
    if (this.mode === 'cycle') this.hours = (this.hours + (dt * 24) / 480) % 24;
    const ang = ((this.hours - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(ang);
    this.sunDir.set(Math.cos(ang) * 0.75, elev, 0.45).normalize();
    this.day = smoothstep(-0.1, 0.22, elev);
    this.night = 1 - this.day;
    const sunset = Math.exp(-Math.pow(elev / 0.17, 2));
    this.top.copy(NIGHT_TOP).lerp(DAY_TOP, this.day);
    this.horizon.copy(NIGHT_HOR).lerp(DAY_HOR, this.day).lerp(SUNSET, sunset * 0.7);
    (this.uniforms.top.value as THREE.Color).copy(this.top);
    (this.uniforms.horizon.value as THREE.Color).copy(this.horizon);
    (this.uniforms.sunDir.value as THREE.Vector3).copy(this.sunDir);
    (this.uniforms.sunCol.value as THREE.Color).copy(WHITE).lerp(ORANGE, sunset).multiplyScalar(this.day);
    this.uniforms.night.value = this.night;
    fog.color.copy(this.horizon);
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.starMat.opacity = Math.max(0, this.night * 1.1 - 0.15);

    const lightDir = elev > -0.02 ? this.sunDir : new THREE.Vector3(-this.sunDir.x, 0.8, this.sunDir.z).normalize();
    this.sun.position.copy(focus).addScaledVector(lightDir, 220);
    this.sun.target.position.copy(focus);
    this.sun.intensity = this.day * 2.5 + this.night * 0.32;
    this.sun.color.copy(WHITE).lerp(ORANGE, sunset * 0.8).lerp(MOON, this.night);
    this.hemi.intensity = lerp(0.42, 1.25, this.day);
    this.hemi.color.setHex(0x3a4a7a).lerp(C(0xcfe5ff), this.day);
    this.hemi.groundColor.setHex(0x1a1a24).lerp(C(0x5a6a48), this.day);
  }

  timeString() {
    const h = Math.floor(this.hours);
    const m = Math.floor((this.hours - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
