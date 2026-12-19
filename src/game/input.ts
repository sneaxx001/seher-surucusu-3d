import { clamp } from './utils';

export interface InputState {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  nitro: boolean;
  horn: boolean;
}

export type InputAction = 'camera' | 'reset' | 'pause' | 'siren';

export class Input {
  state: InputState = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false, horn: false };
  touch = { left: false, right: false, gas: false, brake: false, hand: false, nitro: false, horn: false };
  useTilt = false;
  tilt = 0;
  onAction: ((a: InputAction) => void) | null = null;
  private keys = new Set<string>();

  private kd = (e: KeyboardEvent) => {
    const k = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
    if (this.keys.has(k)) return;
    this.keys.add(k);
    if (k === 'KeyC') this.onAction?.('camera');
    if (k === 'KeyR') this.onAction?.('reset');
    if (k === 'Escape' || k === 'KeyP') this.onAction?.('pause');
    if (k === 'KeyL') this.onAction?.('siren');
  };
  private ku = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  private blur = () => {
    this.keys.clear();
  };
  private motion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null) return;
    const so = (typeof screen !== 'undefined' && screen.orientation) ? screen.orientation.angle : 90;
    let v: number;
    if (so === 90) v = a.y / 4.5;
    else if (so === 270 || so === -90) v = -a.y / 4.5;
    else v = -a.x / 4.5;
    this.tilt = this.tilt * 0.6 + v * 0.4;
  };

  attach() {
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.blur);
    window.addEventListener('devicemotion', this.motion);
  }
  detach() {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.blur);
    window.removeEventListener('devicemotion', this.motion);
  }

  update() {
    const k = this.keys;
    const t = this.touch;
    const up = k.has('KeyW') || k.has('ArrowUp') || t.gas;
    const down = k.has('KeyS') || k.has('ArrowDown') || t.brake;
    const left = k.has('KeyA') || k.has('ArrowLeft') || t.left;
    const right = k.has('KeyD') || k.has('ArrowRight') || t.right;
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (this.useTilt && steer === 0) {
      let tv = this.tilt;
      if (Math.abs(tv) < 0.07) tv = 0;
      steer = clamp(tv, -1, 1);
    }
    this.state.throttle = up ? 1 : 0;
    this.state.brake = down ? 1 : 0;
    this.state.steer = steer;
    this.state.handbrake = k.has('Space') || t.hand;
    this.state.nitro = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyN') || t.nitro;
    this.state.horn = k.has('KeyH') || t.horn;
  }
}
