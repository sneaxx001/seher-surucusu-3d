import { CARS } from '../game/constants';
import type { SaveData } from '../store';

interface Props {
  save: SaveData;
  onPlay: () => void;
  onGarage: () => void;
  onSettings: () => void;
}

export function Menu({ save, onPlay, onGarage, onSettings }: Props) {
  const spec = CARS.find((c) => c.id === save.selected) ?? CARS[0];
  return (
    <div className="absolute inset-0">
      <img src="/images/menu-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/60 to-slate-950/10" />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/80 to-transparent" />

      <div className="absolute right-4 top-4 z-10 flex items-center gap-2 rounded-full border border-amber-300/40 bg-slate-900/70 px-4 py-1.5 font-bold text-amber-300 backdrop-blur">
        <span>🪙</span>
        <span className="tabular-nums">{save.coins.toLocaleString('az')}</span>
      </div>

      <div className="relative z-10 flex h-full max-w-2xl flex-col justify-center gap-3 px-6 py-4 sm:px-12 [@media(max-height:430px)]:gap-2">
        <div className="text-[11px] font-bold tracking-[0.35em] text-orange-400 sm:text-sm">AÇIQ DÜNYA · 3D · MOBİL</div>
        <h1 className="title text-5xl leading-[0.9] sm:text-7xl [@media(max-height:430px)]:text-4xl">
          ŞƏHƏR
          <br />
          <span className="bg-gradient-to-r from-orange-400 via-amber-300 to-red-500 bg-clip-text text-transparent">SÜRÜCÜSÜ</span>
        </h1>
        <p className="max-w-md text-sm text-slate-300 [@media(max-height:430px)]:hidden">
          Bakıdan ilhamlanan nəhəng şəhərdə sərbəst sür: göydələnlər, Alov Qüllələri, Qız Qalası, Bulvar, stadion,
          tramplinlər, yarışlar və taksi missiyaları səni gözləyir!
        </p>
        <div className="flex items-center gap-2 text-xs text-slate-300 sm:text-sm">
          <span className="rounded-md bg-white/10 px-2 py-1">🚗 {spec.name}</span>
          <span className="rounded-md bg-white/10 px-2 py-1">⚡ {Math.round(spec.maxSpeed * 3.6)} km/saat</span>
        </div>
        <div className="mt-1 flex flex-wrap gap-2">
          <button onClick={onPlay} className="btn btn-primary min-w-44 text-lg">
            ▶ SÜR
          </button>
          <button onClick={onGarage} className="btn btn-ghost">
            🚘 QARAJ
          </button>
          <button onClick={onSettings} className="btn btn-ghost">
            ⚙️ AYARLAR
          </button>
        </div>
      </div>
      <div className="absolute bottom-2 right-4 z-10 text-[10px] text-slate-400">v1.0 · Şəhər Sürücüsü 3D</div>
    </div>
  );
}
