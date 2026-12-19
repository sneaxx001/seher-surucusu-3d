import { CELL, CITY_MIN, CITY_MAX, COAST_Z, GRID, PROMENADE_Z1, roadLine } from './constants';
import type { World, BlockType } from './world';

const HALF = 560;
const SIZE = 1024;
const SCALE = SIZE / (HALF * 2);

const BLOCK_COL: Record<BlockType, string> = {
  downtown: '#4a5468', commercial: '#586172', apartments: '#5d6573', houses: '#5d6b58', park: '#2f6b37',
  fountain: '#6d7a8a', flame: '#c2562f', maiden: '#a3895a', oldcity: '#a3895a', tvtower: '#2f6b37', stunt: '#c47f17', gas: '#7a5a8a',
};

export class Minimap {
  map: HTMLCanvasElement;

  constructor(world: World) {
    const c = document.createElement('canvas');
    c.width = SIZE;
    c.height = SIZE;
    const ctx = c.getContext('2d')!;
    const X = (x: number) => (x + HALF) * SCALE;
    const Z = (z: number) => (z + HALF) * SCALE;
    const rect = (x0: number, z0: number, x1: number, z1: number, col: string) => {
      ctx.fillStyle = col;
      ctx.fillRect(X(x0), Z(z0), (x1 - x0) * SCALE, (z1 - z0) * SCALE);
    };
    rect(-HALF, -HALF, HALF, HALF, '#2b4a2c');
    rect(-HALF, PROMENADE_Z1, HALF, COAST_Z, '#cbb57e');
    rect(-HALF, COAST_Z, HALF, HALF, '#1b4f7d');
    rect(CITY_MIN - 8, PROMENADE_Z1, CITY_MAX + 8, COAST_Z, '#9c968a');
    rect(CITY_MIN - 8, CITY_MIN - 8, CITY_MAX + 8, CITY_MAX + 8, '#a7adb5');
    for (let i = 0; i < GRID; i++)
      for (let j = 0; j < GRID; j++) {
        const x0 = roadLine(i) + 8, z0 = roadLine(j) + 8;
        rect(x0, z0, x0 + CELL - 16, z0 + CELL - 16, BLOCK_COL[world.blockTypes[i][j]]);
      }
    for (const e of world.extRoads) rect(e.minX, e.minZ, e.maxX, e.maxZ, '#a7adb5');
    const st = world.stadium;
    ctx.fillStyle = '#7d8391';
    ctx.beginPath();
    ctx.ellipse(X(st.x), Z(st.z), st.a * SCALE, st.b * SCALE, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f9b46';
    ctx.beginPath();
    ctx.ellipse(X(st.x), Z(st.z), (st.a - 11) * SCALE, (st.b - 11) * SCALE, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    for (const t of world.traps) {
      ctx.beginPath();
      ctx.arc(X(t.x), Z(t.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }
    this.map = c;
  }

  draw(ctx: CanvasRenderingContext2D, W: number, px: number, pz: number, heading: number, speed: number, markers: { x: number; z: number; color: string; r: number }[]) {
    const R = W / 2;
    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath();
    ctx.arc(R, R, R - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#1b4f7d';
    ctx.fillRect(0, 0, W, W);
    const meters = 130 + Math.min(130, Math.abs(speed) * 2);
    const z = R / (meters * SCALE);
    const th = heading - Math.PI;
    ctx.translate(R, R);
    ctx.rotate(th);
    ctx.scale(z, z);
    ctx.drawImage(this.map, -(px + HALF) * SCALE, -(pz + HALF) * SCALE);
    ctx.restore();
    const c = Math.cos(th), s = Math.sin(th);
    const k = SCALE * z;
    for (const m of markers) {
      const dx = m.x - px, dy = m.z - pz;
      let sx = (dx * c - dy * s) * k, sy = (dx * s + dy * c) * k;
      const len = Math.hypot(sx, sy), max = R - m.r - 3;
      if (len > max) {
        sx *= max / len;
        sy *= max / len;
      }
      ctx.fillStyle = m.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(R + sx, R + sy, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // north marker
    {
      const dx = 0, dy = -1;
      const sx = (dx * c - dy * s) * (R - 10), sy = (dx * s + dy * c) * (R - 10);
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', R + sx, R + sy);
    }
    ctx.save();
    ctx.translate(R, R);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(R, R, R - 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}
