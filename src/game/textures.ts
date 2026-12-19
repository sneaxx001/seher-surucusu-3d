import * as THREE from 'three';
import { mulberry32 } from './utils';

function mk(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function toTex(c: HTMLCanvasElement, repeat: boolean, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, base: [number, number, number], amp: number, count: number, seed: number, size = 2) {
  ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  ctx.fillRect(0, 0, w, h);
  const r = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const d = (r() - 0.5) * amp;
    ctx.fillStyle = `rgb(${(base[0] + d) | 0},${(base[1] + d) | 0},${(base[2] + d) | 0})`;
    ctx.fillRect(r() * w, r() * h, size, size);
  }
}

export interface Textures {
  windows: THREE.Texture;
  windowsEmissive: THREE.Texture;
  flame: THREE.Texture;
  glow: THREE.Texture;
  shadow: THREE.Texture;
  beam: THREE.Texture;
  grass: THREE.Texture;
  asphalt: THREE.Texture;
  road: THREE.Texture;
  crosswalk: THREE.Texture;
  billboards: THREE.Texture;
  water: THREE.Texture;
}

function windowTextures() {
  const rng = mulberry32(42);
  const a = mk(256, 256);
  const e = mk(256, 256);
  a.ctx.fillStyle = '#e8e6e1';
  a.ctx.fillRect(0, 0, 256, 256);
  e.ctx.fillStyle = '#000';
  e.ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const x = i * 32;
      const y = j * 32;
      const s = 38 + Math.floor(rng() * 34);
      const g = a.ctx.createLinearGradient(x, y + 6, x, y + 26);
      g.addColorStop(0, `rgb(${s + 50},${s + 72},${s + 98})`);
      g.addColorStop(1, `rgb(${s},${s + 12},${s + 30})`);
      a.ctx.fillStyle = g;
      a.ctx.fillRect(x + 5, y + 6, 22, 20);
      a.ctx.fillStyle = 'rgba(255,255,255,0.22)';
      a.ctx.fillRect(x + 5, y + 6, 22, 3);
      a.ctx.fillStyle = '#b9b6b0';
      a.ctx.fillRect(x + 15, y + 6, 2, 20);
      if (rng() < 0.45) {
        const w = rng();
        e.ctx.globalAlpha = 0.55 + rng() * 0.45;
        e.ctx.fillStyle = w < 0.6 ? '#ffd27a' : w < 0.85 ? '#fff0c8' : '#bfe0ff';
        e.ctx.fillRect(x + 5, y + 6, 22, 20);
        e.ctx.globalAlpha = 1;
      }
    }
  }
  return { map: toTex(a.c, true), emissive: toTex(e.c, true) };
}

function flameTexture() {
  const { c, ctx } = mk(128, 256);
  ctx.fillStyle = '#5a0c00';
  ctx.fillRect(0, 0, 128, 256);
  const r = mulberry32(7);
  const cols = ['#ff3d00', '#ff7b00', '#ffb300', '#ffd54f', '#ff5722'];
  for (let k = 0; k < 26; k++) {
    const x = r() * 128;
    const y0 = r() * 256;
    const w = 14 + r() * 26;
    const h = 70 + r() * 120;
    ctx.globalAlpha = 0.45 + r() * 0.5;
    ctx.fillStyle = cols[k % cols.length];
    for (const ox of [-128, 0, 128]) {
      for (const oy of [-256, 0, 256]) {
        const bx = x + ox;
        const by = y0 + oy;
        ctx.beginPath();
        ctx.moveTo(bx - w / 2, by);
        ctx.bezierCurveTo(bx - w / 2, by - h * 0.5, bx + w * 0.35, by - h * 0.62, bx, by - h);
        ctx.bezierCurveTo(bx + w * 0.12, by - h * 0.6, bx + w / 2, by - h * 0.45, bx + w / 2, by);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  return toTex(c, true);
}

function radial(inner: string, outer: string, mid = 0.45) {
  const { c, ctx } = mk(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(mid, inner.replace(/[\d.]+\)$/, '0.45)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return toTex(c, false);
}

function beamTexture() {
  const { c, ctx } = mk(4, 128);
  const g = ctx.createLinearGradient(0, 128, 0, 0);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  return toTex(c, false);
}

function roadTexture() {
  const { c, ctx } = mk(256, 512);
  noise(ctx, 256, 512, [62, 65, 70], 24, 9000, 3);
  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(7, 0, 3, 512);
  ctx.fillRect(246, 0, 3, 512);
  ctx.fillStyle = '#f2c230';
  ctx.fillRect(121, 0, 4, 512);
  ctx.fillRect(131, 0, 4, 512);
  ctx.fillStyle = '#e6e6e6';
  for (let y = 0; y < 512; y += 128) {
    ctx.fillRect(62, y + 32, 3, 64);
    ctx.fillRect(191, y + 32, 3, 64);
  }
  return toTex(c, true);
}

function crosswalkTexture() {
  const { c, ctx } = mk(256, 64);
  ctx.clearRect(0, 0, 256, 64);
  ctx.fillStyle = '#f0f0f0';
  for (let x = 14; x < 242; x += 20) ctx.fillRect(x, 0, 10, 64);
  return toTex(c, false);
}

function billboardTexture() {
  const { c, ctx } = mk(1024, 512);
  const ads = [
    { a: '#d62828', b: '#7a0000', t: 'XƏZƏR COLA', s: 'Sərinliyin dadı!' },
    { a: '#ff8c00', b: '#b33f00', t: 'ALOV X', s: 'Sürətin yeni adı' },
    { a: '#0077b6', b: '#023e8a', t: 'BAKI 2026', s: 'Küləklər şəhəri' },
    { a: '#2a9d8f', b: '#14532d', t: 'ŞƏHƏR SÜRÜCÜSÜ', s: 'Açıq dünyada sür!' },
  ];
  ads.forEach((ad, k) => {
    const x = (k % 2) * 512;
    const y = Math.floor(k / 2) * 256;
    ctx.fillStyle = '#15171a';
    ctx.fillRect(x, y, 512, 256);
    const g = ctx.createLinearGradient(x, y, x + 512, y + 256);
    g.addColorStop(0, ad.a);
    g.addColorStop(1, ad.b);
    ctx.fillStyle = g;
    ctx.fillRect(x + 10, y + 10, 492, 236);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 6; i++) ctx.fillRect(x + 10 + i * 90, y + 10, 30, 236);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText(ad.t, x + 256, y + 110, 470);
    ctx.font = '600 34px sans-serif';
    ctx.fillText(ad.s, x + 256, y + 185, 470);
  });
  return toTex(c, false);
}

export function createTextures(): Textures {
  const w = windowTextures();
  const grassC = mk(256, 256);
  noise(grassC.ctx, 256, 256, [92, 136, 66], 34, 7000, 11, 3);
  const asphC = mk(256, 256);
  noise(asphC.ctx, 256, 256, [64, 67, 72], 22, 8000, 5);
  const waterC = mk(256, 256);
  {
    const ctx = waterC.ctx;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    const r = mulberry32(21);
    for (let i = 0; i < 260; i++) {
      const x = r() * 256;
      const y = r() * 256;
      const rad = 6 + r() * 22;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const v = r() < 0.5 ? 255 : 0;
      g.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      ctx.fillStyle = g;
      for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        ctx.restore();
      }
    }
  }
  return {
    windows: w.map,
    windowsEmissive: w.emissive,
    flame: flameTexture(),
    glow: radial('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
    shadow: radial('rgba(0,0,0,0.75)', 'rgba(0,0,0,0)', 0.55),
    beam: beamTexture(),
    grass: toTex(grassC.c, true),
    asphalt: toTex(asphC.c, true),
    road: roadTexture(),
    crosswalk: crosswalkTexture(),
    billboards: billboardTexture(),
    water: toTex(waterC.c, true, false),
  };
}
