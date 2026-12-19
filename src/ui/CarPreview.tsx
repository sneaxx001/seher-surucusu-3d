import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildPlayerCar, type PlayerCarModel } from '../game/carModels';
import type { CarModelType } from '../game/constants';

interface Props {
  model: CarModelType;
  color: number;
  className?: string;
}

export function CarPreview({ model, color, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const api = useRef<{ setCar: (m: CarModelType, c: number) => void } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.display = 'block';
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(6.8, 2.9, 7.6);
    camera.lookAt(0, 0.55, 0);
    scene.add(new THREE.HemisphereLight(0xdfefff, 0x334455, 1.7));
    const dl = new THREE.DirectionalLight(0xffffff, 2.3);
    dl.position.set(5, 8, 4);
    scene.add(dl);
    const rim = new THREE.DirectionalLight(0xff9a5c, 1.4);
    rim.position.set(-6, 3, -5);
    scene.add(rim);
    const discGeo = new THREE.CylinderGeometry(3.4, 3.4, 0.12, 48);
    const discMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.06;
    scene.add(disc);
    const ringGeo = new THREE.TorusGeometry(3.4, 0.05, 8, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff7a00 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    scene.add(ring);
    const turn = new THREE.Group();
    scene.add(turn);
    let car: PlayerCarModel | null = null;
    api.current = {
      setCar: (m, c) => {
        if (car) {
          turn.remove(car.root);
          car.dispose();
        }
        car = buildPlayerCar(m, c);
        car.headMat.color.setScalar(1);
        car.tailMat.color.setScalar(0.8);
        turn.add(car.root);
      },
    };
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.position.setLength(w / h < 1 ? 15.5 : 12.8);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      turn.rotation.y += dt * 0.6;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      car?.dispose();
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.setCar(model, color);
  }, [model, color]);

  return <div ref={ref} className={className} />;
}
