import * as THREE from 'three';
import { CURB_H } from './constants';
import { merge, prep, mat } from './geo';

export interface Animated {
  object: THREE.Object3D;
  update: (dt: number, time: number, night: number) => void;
}

export function createFerris(x: number, z: number): Animated {
  const g = new THREE.Group();
  g.position.set(x, CURB_H, z);
  const R = 17, cy = R + 4.5;
  const legs: THREE.BufferGeometry[] = [];
  for (const sz of [-2.4, 2.4])
    for (const sx of [-1, 1]) {
      const ang = Math.atan2(7, cy);
      const len = Math.hypot(7, cy);
      legs.push(prep(new THREE.BoxGeometry(0.6, len, 0.6), 0xdfe3e8, mat(sx * 3.5, cy / 2, sz, 0, 0, sx * ang)));
    }
  legs.push(prep(new THREE.CylinderGeometry(0.5, 0.5, 6, 8), 0xb8bec6, mat(0, cy, 0, 0, Math.PI / 2)));
  legs.push(prep(new THREE.BoxGeometry(6, 2.6, 3), 0x2a9d8f, mat(0, 1.3, 6)));
  const legMesh = new THREE.Mesh(merge(legs)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
  g.add(legMesh);

  const wheel = new THREE.Group();
  wheel.position.y = cy;
  g.add(wheel);
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xf2f2f2, emissive: 0xff4fb4, emissiveIntensity: 0 });
  const parts: THREE.BufferGeometry[] = [];
  for (const sz of [-1.2, 1.2]) {
    const t = new THREE.TorusGeometry(R, 0.32, 6, 56);
    t.translate(0, 0, sz);
    parts.push(t);
    const t2 = new THREE.TorusGeometry(R * 0.55, 0.18, 5, 40);
    t2.translate(0, 0, sz);
    parts.push(t2);
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (const sz of [-1.2, 1.2]) {
      const s = new THREE.BoxGeometry(0.14, R, 0.14);
      s.translate(0, R / 2, sz);
      s.rotateZ(a);
      parts.push(s);
    }
  }
  const hub = new THREE.CylinderGeometry(1.3, 1.3, 3, 14);
  hub.rotateX(Math.PI / 2);
  parts.push(hub);
  const nonIdx = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const wheelGeo = new THREE.BufferGeometry();
  {
    const merged = nonIdx.map((p) => {
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', p.attributes.position);
      q.setAttribute('normal', p.attributes.normal);
      return q;
    });
    let n = 0;
    merged.forEach((m) => (n += m.attributes.position.count));
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    let o = 0;
    for (const m of merged) {
      pos.set(m.attributes.position.array as Float32Array, o * 3);
      nor.set(m.attributes.normal.array as Float32Array, o * 3);
      o += m.attributes.position.count;
    }
    wheelGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    wheelGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    wheelGeo.computeBoundingSphere();
  }
  wheel.add(new THREE.Mesh(wheelGeo, rimMat));

  const cabins: THREE.Mesh[] = [];
  const cg = new THREE.BoxGeometry(1.9, 1.7, 1.9);
  const colors = [0xe63946, 0xf4a261, 0xe9c46a, 0x2a9d8f, 0x457b9d, 0x9b5de5, 0xf15bb5, 0x00bbf9];
  for (let k = 0; k < 16; k++) {
    const m = new THREE.Mesh(cg, new THREE.MeshLambertMaterial({ color: colors[k % colors.length] }));
    g.add(m);
    cabins.push(m);
  }
  const col = new THREE.Color();
  return {
    object: g,
    update: (dt, time, night) => {
      wheel.rotation.z += dt * 0.07;
      for (let k = 0; k < 16; k++) {
        const a = wheel.rotation.z + (k / 16) * Math.PI * 2;
        cabins[k].position.set(-Math.sin(a) * R, cy + Math.cos(a) * R - 1.3, 0);
      }
      rimMat.emissiveIntensity = night * 1.1;
      col.setHSL((time * 0.05) % 1, 0.85, 0.55);
      rimMat.emissive.copy(col);
    },
  };
}

export function createTurbine(x: number, z: number, h: number, phase: number): Animated {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(prep(new THREE.SphereGeometry(0.9, 10, 8), 0xf5f5f5));
  for (let k = 0; k < 3; k++) {
    const b = new THREE.BoxGeometry(0.7, 17, 0.18);
    b.translate(0, 9, 0);
    b.rotateZ((k / 3) * Math.PI * 2);
    parts.push(prep(b, 0xf5f5f5));
  }
  const rotor = new THREE.Mesh(merge(parts)!, new THREE.MeshLambertMaterial({ vertexColors: true }));
  rotor.position.set(x, h, z);
  rotor.rotation.z = phase;
  const speed = 0.7 + (phase % 1) * 0.5;
  return {
    object: rotor,
    update: (dt) => {
      rotor.rotation.z += dt * speed;
    },
  };
}

export function createFountain(x: number, z: number): Animated {
  const g = new THREE.Group();
  g.position.set(x, CURB_H, z);
  const m = new THREE.MeshBasicMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.55, depthWrite: false });
  const main = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.7, 7, 10, 1, true), m);
  main.position.y = 3.4 + 3.5;
  g.add(main);
  const jets: THREE.Mesh[] = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 3, 6, 1, true), m);
    j.position.set(Math.sin(a) * 5.2, 2.3, Math.cos(a) * 5.2);
    j.rotation.set(Math.cos(a) * -0.35, 0, Math.sin(a) * 0.35);
    g.add(j);
    jets.push(j);
  }
  return {
    object: g,
    update: (_dt, time) => {
      main.scale.y = 0.85 + Math.sin(time * 3) * 0.15;
      jets.forEach((j, i) => (j.scale.y = 0.8 + Math.sin(time * 4 + i) * 0.25));
    },
  };
}
