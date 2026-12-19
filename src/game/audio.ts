import type { SoundName } from './missions';

export class AudioSys {
  ctx: AudioContext | null = null;
  enabled = true;
  private master!: GainNode;
  private eng1!: OscillatorNode;
  private eng2!: OscillatorNode;
  private engFilter!: BiquadFilterNode;
  private engGain!: GainNode;
  private skidGain!: GainNode;
  private windGain!: GainNode;
  private hornGain!: GainNode;
  private sirenGain!: GainNode;
  private noiseBuf!: AudioBuffer;
  private hornOn = false;
  private sirenOn = false;

  init(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled || this.ctx) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      this.eng1 = ctx.createOscillator();
      this.eng1.type = 'sawtooth';
      this.eng2 = ctx.createOscillator();
      this.eng2.type = 'square';
      this.engFilter = ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 600;
      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0;
      const g2 = ctx.createGain();
      g2.gain.value = 0.5;
      this.eng1.connect(this.engFilter);
      this.eng2.connect(g2).connect(this.engFilter);
      this.engFilter.connect(this.engGain).connect(this.master);
      this.eng1.start();
      this.eng2.start();

      this.skidGain = this.loopNoise('bandpass', 1300, 1.2);
      this.windGain = this.loopNoise('lowpass', 420, 0.7);

      this.hornGain = ctx.createGain();
      this.hornGain.gain.value = 0;
      const hf = ctx.createBiquadFilter();
      hf.type = 'lowpass';
      hf.frequency.value = 1800;
      for (const f of [392, 494]) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.connect(hf);
        o.start();
      }
      hf.connect(this.hornGain).connect(this.master);

      this.sirenGain = ctx.createGain();
      this.sirenGain.gain.value = 0;
      const so = ctx.createOscillator();
      so.type = 'sawtooth';
      so.frequency.value = 950;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.55;
      const lg = ctx.createGain();
      lg.gain.value = 320;
      lfo.connect(lg).connect(so.frequency);
      const sf = ctx.createBiquadFilter();
      sf.type = 'lowpass';
      sf.frequency.value = 2200;
      so.connect(sf).connect(this.sirenGain).connect(this.master);
      so.start();
      lfo.start();
    } catch {
      this.ctx = null;
    }
  }

  private loopNoise(type: BiquadFilterType, freq: number, q: number): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return g;
  }

  update(rpm: number, throttle: number, skid: number, speed: number, nitro: boolean) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = 48 + rpm * 120 + (nitro ? 18 : 0);
    this.eng1.frequency.setTargetAtTime(f, t, 0.05);
    this.eng2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(380 + rpm * 1700 + throttle * 500, t, 0.08);
    this.engGain.gain.setTargetAtTime(0.05 + throttle * 0.05 + rpm * 0.03, t, 0.08);
    this.skidGain.gain.setTargetAtTime(Math.min(1, skid) * 0.16, t, 0.05);
    this.windGain.gain.setTargetAtTime(Math.min(1, speed / 70) * 0.12 + (nitro ? 0.08 : 0), t, 0.1);
    this.hornGain.gain.setTargetAtTime(this.hornOn ? 0.1 : 0, t, 0.02);
    this.sirenGain.gain.setTargetAtTime(this.sirenOn ? 0.07 : 0, t, 0.05);
  }

  setHorn(on: boolean) {
    this.hornOn = on;
  }
  setSiren(on: boolean) {
    this.sirenOn = on;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number, delay = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, freq: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  crash(strength: number) {
    this.burst(0.45, Math.min(1, strength / 18) * 0.6, 900);
    this.tone(90, 0.25, 'square', Math.min(1, strength / 25) * 0.15, 40);
  }
  thud(strength: number) {
    this.burst(0.25, Math.min(1, strength / 14) * 0.4, 400);
  }
  splash() {
    this.burst(1.2, 0.5, 1600);
  }

  play(s: SoundName) {
    switch (s) {
      case 'coin':
        this.tone(988, 0.08, 'square', 0.06);
        this.tone(1319, 0.18, 'square', 0.06, undefined, 0.07);
        break;
      case 'checkpoint':
        this.tone(660, 0.12, 'triangle', 0.18);
        this.tone(880, 0.2, 'triangle', 0.18, undefined, 0.1);
        break;
      case 'pickup':
        this.tone(523, 0.12, 'triangle', 0.16);
        this.tone(784, 0.25, 'triangle', 0.16, undefined, 0.1);
        break;
      case 'success':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.16, undefined, i * 0.11));
        break;
      case 'fail':
        this.tone(400, 0.5, 'sawtooth', 0.12, 120);
        break;
      case 'camera':
        this.tone(1800, 0.06, 'square', 0.08);
        this.burst(0.15, 0.2, 5000);
        break;
    }
  }

  suspend() {
    this.ctx?.suspend().catch(() => undefined);
  }
  resume() {
    this.ctx?.resume().catch(() => undefined);
  }
  dispose() {
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
