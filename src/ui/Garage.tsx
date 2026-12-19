import { useState } from 'react';
import { CARS, PAINTS, type CarId } from '../game/constants';
import type { SaveData } from '../store';
import { CarPreview } from './CarPreview';

interface Props {
  save: SaveData;
  setSave: (f: (s: SaveData) => SaveData) => void;
  onBack: () => void;
  onPlay: () => void;
}

function Bar({ label, value, text }: { label: string; value: number; text?: string }) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[11px] text-slate-300">
        <span>{label}</span>
        {text && <span className="font-bold text-white">{text}</span>}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300 transition-all duration-500" style={{ width: `${Math.round(Math.min(1, value) * 100)}%` }} />
      </div>
    </div>
  );
}

export function Garage({ save, setSave, onBack, onPlay }: Props) {
  const [sel, setSel] = useState<CarId>(save.selected);
  const [msg, setMsg] = useState<string | null>(null);
  const spec = CARS.find((c) => c.id === sel) ?? CARS[0];
  const owned = save.owned.includes(sel);
  const color = save.colors[sel] ?? spec.color;
  const selected = save.selected === sel;

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2000);
  };
  const buy = () => {
    if (save.coins < spec.price) {
      flash(`Kifayət qədər sikkə yoxdur (${spec.price - save.coins} çatmır)`);
      return;
    }
    setSave((s) => ({ ...s, coins: s.coins - spec.price, owned: [...s.owned, sel], selected: sel }));
    flash(`🎉 ${spec.name} sənindir!`);
  };
  const paint = (c: number) => {
    if (!owned) {
      flash('Rəngləmək üçün əvvəlcə maşını al');
      return;
    }
    setSave((s) => ({ ...s, colors: { ...s.colors, [sel]: c } }));
  };

  return (
    <div className="absolute inset-0 flex bg-gradient-to-br from-slate-900 via-slate-950 to-black">
      <div className="relative flex-1">
        <CarPreview model={spec.model} color={color} className="absolute inset-0" />
        <button onClick={onBack} className="btn btn-ghost absolute left-3 top-3 px-4 py-2 text-sm">
          ← Geri
        </button>
        <div className="pointer-events-none absolute bottom-3 left-4">
          <div className="title text-3xl sm:text-4xl">{spec.name}</div>
          <div className="text-xs text-slate-300 sm:text-sm">{spec.desc}</div>
        </div>
        {msg && (
          <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-xl bg-slate-900/90 px-4 py-2 text-sm font-bold shadow-xl">{msg}</div>
        )}
      </div>
      <div className="flex w-[46%] max-w-md flex-col gap-3 overflow-y-auto border-l border-white/10 bg-slate-950/70 p-3 backdrop-blur sm:p-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-black tracking-widest text-orange-400">QARAJ</div>
          <div className="rounded-full bg-amber-400/15 px-3 py-1 text-sm font-bold text-amber-300">🪙 {save.coins.toLocaleString('az')}</div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {CARS.map((c) => {
            const own = save.owned.includes(c.id);
            return (
              <button
                key={c.id}
                onClick={() => setSel(c.id)}
                className={`rounded-xl border px-2 py-2 text-left transition ${sel === c.id ? 'border-orange-400 bg-orange-500/20' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border border-white/40" style={{ background: `#${(save.colors[c.id] ?? c.color).toString(16).padStart(6, '0')}` }} />
                  <span className="truncate text-sm font-bold">{c.name}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {save.selected === c.id ? '✅ Seçilib' : own ? 'Sənindir' : `🔒 ${c.price.toLocaleString('az')} 🪙`}
                </div>
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-2 rounded-xl bg-white/5 p-3">
          <Bar label="Maks. sürət" value={spec.maxSpeed / 80} text={`${Math.round(spec.maxSpeed * 3.6)} km/saat`} />
          <Bar label="Sürətlənmə" value={spec.accel / 27} />
          <Bar label="İdarəetmə" value={(spec.grip / 10.5) * 0.8 + 0.15} />
          <Bar label="Nitro gücü" value={spec.nitro / 1.35} />
          <Bar label="Yolsuzluq" value={spec.offroad} />
        </div>
        <div>
          <div className="mb-1 text-[11px] text-slate-300">Rəng</div>
          <div className="flex flex-wrap gap-1.5">
            {[spec.color, ...PAINTS.filter((p) => p !== spec.color)].map((p) => (
              <button
                key={p}
                onClick={() => paint(p)}
                className={`h-7 w-7 rounded-full border-2 transition ${color === p ? 'scale-110 border-white' : 'border-white/20'}`}
                style={{ background: `#${p.toString(16).padStart(6, '0')}` }}
                aria-label="rəng"
              />
            ))}
          </div>
        </div>
        <div className="mt-auto flex gap-2">
          {!owned ? (
            <button onClick={buy} className={`btn flex-1 ${save.coins >= spec.price ? 'btn-primary' : 'btn-ghost opacity-70'}`}>
              AL · {spec.price.toLocaleString('az')} 🪙
            </button>
          ) : selected ? (
            <button onClick={onPlay} className="btn btn-primary flex-1">
              ▶ SÜR
            </button>
          ) : (
            <button onClick={() => setSave((s) => ({ ...s, selected: sel }))} className="btn btn-primary flex-1">
              SEÇ
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
