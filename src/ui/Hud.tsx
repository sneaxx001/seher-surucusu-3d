import { useEffect, useRef, type ReactNode, type RefObject, type PointerEvent as RPointerEvent } from 'react';
import type { Game } from '../game/Game';
import type { Input } from '../game/input';

type TouchKey = keyof Input['touch'];

function TBtn({ gameRef, k, className, children }: { gameRef: RefObject<Game | null>; k: TouchKey; className?: string; children: ReactNode }) {
  const set = (v: boolean) => (e: RPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const g = gameRef.current;
    if (g) g.input.touch[k] = v;
    if (v) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    e.currentTarget.dataset.on = v ? '1' : '0';
  };
  return (
    <div
      className={`tbtn ${className ?? ''}`}
      onPointerDown={set(true)}
      onPointerUp={set(false)}
      onPointerCancel={set(false)}
      onLostPointerCapture={set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
}

interface Props {
  gameRef: RefObject<Game | null>;
  coins: number;
  touch: boolean;
  isPolice: boolean;
  siren: boolean;
  onSiren: () => void;
  onPause: () => void;
  onMissions: () => void;
  onCamera: () => void;
}

export function Hud({ gameRef, coins, touch, isPolice, siren, onSiren, onPause, onMissions, onCamera }: Props) {
  const speedRef = useRef<HTMLSpanElement>(null);
  const gearRef = useRef<HTMLSpanElement>(null);
  const nitroRef = useRef<HTMLDivElement>(null);
  const missionRef = useRef<HTMLDivElement>(null);
  const mTitleRef = useRef<HTMLDivElement>(null);
  const mInfoRef = useRef<HTMLDivElement>(null);
  const mTimeRef = useRef<HTMLDivElement>(null);
  const driftRef = useRef<HTMLDivElement>(null);
  const driftValRef = useRef<HTMLSpanElement>(null);
  const timeRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let raf = 0;
    let frame = 0;
    const last = { kmh: -1, gear: '', nitro: -1, nitroOn: false, title: '', info: '', mt: -1, mission: false, drift: -1, time: '' };
    const canvas = mapRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    let size = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const g = gameRef.current;
      if (!g || !g.player) return;
      const h = g.hud;
      if (h.kmh !== last.kmh && speedRef.current) {
        speedRef.current.textContent = String(h.kmh);
        last.kmh = h.kmh;
      }
      if (h.gear !== last.gear && gearRef.current) {
        gearRef.current.textContent = h.gear;
        last.gear = h.gear;
      }
      const n = Math.round(h.nitro * 100);
      if ((n !== last.nitro || h.nitroOn !== last.nitroOn) && nitroRef.current) {
        nitroRef.current.style.width = `${n}%`;
        nitroRef.current.style.background = h.nitroOn ? 'linear-gradient(90deg,#38bdf8,#e0f2fe)' : 'linear-gradient(90deg,#0ea5e9,#22d3ee)';
        last.nitro = n;
        last.nitroOn = h.nitroOn;
      }
      const m = h.mission;
      if (!!m !== last.mission && missionRef.current) {
        missionRef.current.style.display = m ? 'block' : 'none';
        last.mission = !!m;
      }
      if (m) {
        if (m.title !== last.title && mTitleRef.current) {
          mTitleRef.current.textContent = m.title;
          last.title = m.title;
        }
        if (m.info !== last.info && mInfoRef.current) {
          mInfoRef.current.textContent = m.info;
          last.info = m.info;
        }
        const t = Math.ceil(m.time);
        if (t !== last.mt && mTimeRef.current) {
          mTimeRef.current.textContent = `⏱ ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
          mTimeRef.current.style.color = t <= 10 ? '#f87171' : '#fde68a';
          last.mt = t;
        }
      }
      const d = Math.floor(h.drift);
      if (d !== last.drift && driftRef.current && driftValRef.current) {
        driftRef.current.style.opacity = d > 5 ? '1' : '0';
        driftValRef.current.textContent = String(d);
        last.drift = d;
      }
      if (h.time !== last.time && timeRef.current) {
        timeRef.current.textContent = `🕒 ${h.time}`;
        last.time = h.time;
      }
      if (canvas && ctx && frame++ % 2 === 0) {
        const cs = canvas.clientWidth;
        if (cs !== size) {
          size = cs;
          canvas.width = cs * dpr;
          canvas.height = cs * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.drawMinimap(ctx, size);
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gameRef]);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none">
      {/* minimap */}
      <div className="absolute left-3 top-3 flex flex-col items-center gap-1">
        <canvas ref={mapRef} className="h-[104px] w-[104px] rounded-full shadow-lg shadow-black/50 sm:h-[136px] sm:w-[136px]" />
        <div ref={timeRef} className="rounded-full bg-slate-900/70 px-2 py-0.5 text-[10px] font-bold text-slate-200" />
      </div>

      {/* mission */}
      <div ref={missionRef} style={{ display: 'none' }} className="absolute left-1/2 top-2 -translate-x-1/2 rounded-2xl border border-white/15 bg-slate-900/75 px-4 py-1.5 text-center shadow-xl backdrop-blur">
        <div ref={mTitleRef} className="text-sm font-black sm:text-base" />
        <div className="flex items-center justify-center gap-3 text-xs">
          <div ref={mInfoRef} className="text-slate-300" />
          <div ref={mTimeRef} className="font-black tabular-nums" />
        </div>
      </div>

      {/* top-right */}
      <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-2">
        <div className="rounded-full border border-amber-300/40 bg-slate-900/75 px-3 py-1.5 text-sm font-black text-amber-300 tabular-nums">🪙 {coins.toLocaleString('az')}</div>
        <button onClick={onMissions} className="hud-btn" aria-label="Missiyalar">🎯</button>
        <button onClick={onCamera} className="hud-btn" aria-label="Kamera">🎥</button>
        {isPolice && (
          <button onClick={onSiren} className={`hud-btn ${siren ? 'bg-blue-600/80' : ''}`} aria-label="Sirena">🚨</button>
        )}
        <button onClick={onPause} className="hud-btn" aria-label="Fasilə">⏸</button>
      </div>

      {/* drift */}
      <div ref={driftRef} style={{ opacity: 0 }} className="absolute left-1/2 top-[22%] -translate-x-1/2 text-center transition-opacity duration-300">
        <div className="title text-2xl text-orange-400 sm:text-3xl">DRIFT</div>
        <span ref={driftValRef} className="title text-xl text-white" />
      </div>

      {/* speedometer */}
      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <div className="flex items-end gap-2">
          <span ref={speedRef} className="title text-5xl tabular-nums leading-none sm:text-6xl">0</span>
          <div className="mb-1 flex flex-col items-start">
            <span ref={gearRef} className="rounded bg-orange-500 px-1.5 text-sm font-black leading-5">N</span>
            <span className="text-[10px] font-bold text-slate-300">km/saat</span>
          </div>
        </div>
        <div className="mt-1 h-2 w-36 overflow-hidden rounded-full border border-white/20 bg-black/40 sm:w-44">
          <div ref={nitroRef} className="h-full rounded-full" style={{ width: '100%' }} />
        </div>
        <div className="text-[9px] font-bold tracking-widest text-sky-300">NİTRO</div>
      </div>

      {/* touch controls */}
      {touch ? (
        <div className="pointer-events-auto">
          <div className="absolute bottom-4 left-4 flex gap-3">
            <TBtn gameRef={gameRef} k="left" className="h-[84px] w-[84px] text-4xl">◀</TBtn>
            <TBtn gameRef={gameRef} k="right" className="h-[84px] w-[84px] text-4xl">▶</TBtn>
          </div>
          <div className="absolute bottom-4 right-4 flex items-end gap-3">
            <div className="flex flex-col items-center gap-3">
              <div className="flex gap-2">
                <TBtn gameRef={gameRef} k="horn" className="h-12 w-12 text-xl">📯</TBtn>
                <TBtn gameRef={gameRef} k="hand" className="h-12 w-12 text-sm font-black">🅿️</TBtn>
              </div>
              <TBtn gameRef={gameRef} k="brake" className="pedal h-[78px] w-[70px] text-xs font-black">ƏYLƏC</TBtn>
            </div>
            <div className="flex flex-col items-center gap-3">
              <TBtn gameRef={gameRef} k="nitro" className="h-14 w-14 border-sky-300/60 bg-sky-500/30 text-2xl">🔥</TBtn>
              <TBtn gameRef={gameRef} k="gas" className="pedal pedal-gas h-[104px] w-[78px] text-sm font-black">QAZ</TBtn>
            </div>
          </div>
        </div>
      ) : (
        <div className="absolute bottom-3 left-3 max-w-[38%] rounded-xl bg-slate-900/60 px-3 py-2 text-[11px] leading-relaxed text-slate-300">
          <b className="text-white">W/↑</b> qaz · <b className="text-white">S/↓</b> əyləc · <b className="text-white">A/D</b> sükan · <b className="text-white">Space</b> drift ·{' '}
          <b className="text-white">Shift</b> nitro · <b className="text-white">H</b> siqnal · <b className="text-white">C</b> kamera · <b className="text-white">R</b> bərpa ·{' '}
          <b className="text-white">P</b> fasilə
        </div>
      )}
    </div>
  );
}
