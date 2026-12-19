import { useState } from 'react';
import type { Settings } from '../game/constants';
import { resetSave, type SaveData } from '../store';

interface Props {
  save: SaveData;
  setSave: (f: (s: SaveData) => SaveData) => void;
  onBack: () => void;
}

function Seg<T extends string | boolean>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="rounded-xl bg-white/5 p-3">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div className="text-sm font-bold">{label}</div>
        {hint && <div className="text-[11px] text-slate-400">{hint}</div>}
      </div>
      <div className="flex gap-1 rounded-lg bg-black/30 p-1">
        {options.map(([v, t]) => (
          <button
            key={String(v)}
            onClick={() => onChange(v)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-bold transition sm:text-sm ${value === v ? 'bg-orange-500 text-white shadow' : 'text-slate-300 hover:bg-white/10'}`}
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SettingsScreen({ save, setSave, onBack }: Props) {
  const [confirm, setConfirm] = useState(false);
  const s = save.settings;
  const set = (patch: Partial<Settings>) => setSave((x) => ({ ...x, settings: { ...x.settings, ...patch } }));
  return (
    <div className="absolute inset-0 overflow-y-auto bg-gradient-to-br from-slate-900 via-slate-950 to-black">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="btn btn-ghost px-4 py-2 text-sm">
            ← Geri
          </button>
          <h2 className="title text-3xl">AYARLAR</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Seg label="Qrafika" hint="Yüksək = real kölgələr" value={s.quality} options={[['low', 'Aşağı'], ['medium', 'Orta'], ['high', 'Yüksək']]} onChange={(v) => set({ quality: v })} />
          <Seg label="Günün vaxtı" hint="Dövr = gecə-gündüz" value={s.timeMode} options={[['day', '☀️ Gündüz'], ['night', '🌙 Gecə'], ['cycle', '🔄 Dövr']]} onChange={(v) => set({ timeMode: v })} />
          <Seg label="Səs" value={s.sound} options={[[true, '🔊 Açıq'], [false, '🔇 Bağlı']]} onChange={(v) => set({ sound: v })} />
          <Seg label="Sükan idarəsi" hint="Əyilmə = telefonu çevir" value={s.steering} options={[['buttons', '◀ ▶ Düymələr'], ['tilt', '📱 Əyilmə']]} onChange={(v) => set({ steering: v })} />
        </div>
        <div className="rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
          <div className="mb-1 font-bold text-white">🎮 İdarəetmə</div>
          <div>📱 Telefon: sol tərəfdə ◀ ▶ sükan, sağda QAZ və ƏYLƏC pedalları, 🔥 nitro, 🅿️ əl əyləci (drift), 📯 siqnal.</div>
          <div>⌨️ Klaviatura: W/↑ qaz · S/↓ əyləc · A/D sükan · Space əl əyləci · Shift nitro · H siqnal · C kamera · R bərpa · L sirena · P fasilə</div>
          <div className="mt-1">💡 Sikkə qazan: yollardakı sikkələr, drift, tramplin uçuşları, sürət kameraları (70+ km/saat), yarış və taksi missiyaları.</div>
        </div>
        <div className="rounded-xl bg-red-500/10 p-3">
          {!confirm ? (
            <button onClick={() => setConfirm(true)} className="text-sm font-bold text-red-300">
              🗑️ Bütün proqresi sıfırla
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Əminsən? Bütün sikkələr və maşınlar silinəcək.</span>
              <button
                onClick={() => {
                  const d = resetSave();
                  setSave(() => d);
                  setConfirm(false);
                }}
                className="rounded-lg bg-red-500 px-3 py-1 font-bold"
              >
                Bəli, sıfırla
              </button>
              <button onClick={() => setConfirm(false)} className="rounded-lg bg-white/10 px-3 py-1">
                Xeyr
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
