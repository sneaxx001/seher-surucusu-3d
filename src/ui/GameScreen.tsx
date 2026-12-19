import { useCallback, useEffect, useRef, useState } from 'react';
import { Game } from '../game/Game';
import type { CarId, Settings } from '../game/constants';
import { isTouch } from '../store';
import { Hud } from './Hud';

interface Props {
  carId: CarId;
  color: number;
  settings: Settings;
  coins: number;
  onCoins: (d: number) => void;
  onExit: () => void;
}

interface Toast {
  id: number;
  text: string;
  color: string;
}

const TIPS = [
  'İpucu: 🅿️ əl əyləci ilə döngələrdə drift et və bonus qazan!',
  'İpucu: Şimal yolundakı nəhəng tramplindən nitro ilə uç!',
  'İpucu: Sürət kameralarının yanından 70+ km/saat keç — sikkə qazan.',
  'İpucu: 🎯 düyməsi ilə yarış və taksi missiyalarına başla.',
  'İpucu: Gecə Alov Qüllələri alovlanır — Bulvara get!',
];

export function GameScreen({ carId, color, settings, coins, onCoins, onExit }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [panel, setPanel] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [isPolice, setIsPolice] = useState(false);
  const [siren, setSiren] = useState(false);
  const [session, setSession] = useState(0);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const onCoinsRef = useRef(onCoins);
  onCoinsRef.current = onCoins;
  const toastId = useRef(0);
  const touch = useRef(isTouch()).current;

  const pushToast = useCallback((text: string, color = '#ffffff') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, text, color }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let game: Game | null = null;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        game = new Game(el, { carId, color, settings }, {
          onCoins: (d) => {
            onCoinsRef.current(d);
            setSession((s) => s + d);
          },
          onToast: pushToast,
          onPauseRequest: () => setPaused(true),
        });
        game.init();
        gameRef.current = game;
        setIsPolice(game.hud.isPolice);
        setLoading(false);
        pushToast('🌆 Xoş gəldin! Şəhər sənindir', '#fdba74');
      } catch (e) {
        console.error(e);
        game?.dispose();
        game = null;
        setError('3D qrafika başladıla bilmədi. Cihazınız WebGL dəstəkləmir və ya yaddaş çatmır. Ayarlarda qrafikanı "Aşağı" seçin.');
      }
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      game?.dispose();
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    gameRef.current?.setPaused(paused || panel);
  }, [paused, panel]);

  const missionActive = !!gameRef.current && gameRef.current.missions?.type !== 'none';

  return (
    <div className="absolute inset-0 touch-none" onPointerDown={() => gameRef.current?.audio.resume()}>
      <div ref={hostRef} className="absolute inset-0" />

      {!loading && !error && (
        <Hud
          gameRef={gameRef}
          coins={coins}
          touch={touch}
          isPolice={isPolice}
          siren={siren}
          onSiren={() => {
            gameRef.current?.toggleSiren();
            setSiren((s) => !s);
          }}
          onPause={() => setPaused(true)}
          onMissions={() => setPanel(true)}
          onCamera={() => gameRef.current?.cycleCamera()}
        />
      )}

      {/* toasts */}
      <div className="pointer-events-none absolute left-1/2 top-16 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:top-20">
        {toasts.map((t) => (
          <div key={t.id} className="toast rounded-full bg-slate-900/85 px-4 py-1.5 text-center text-xs font-bold shadow-lg sm:text-sm" style={{ color: t.color }}>
            {t.text}
          </div>
        ))}
      </div>

      {loading && !error && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-950">
          <img src="/images/menu-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
          <div className="relative h-14 w-14 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
          <div className="title relative text-2xl">Şəhər qurulur...</div>
          <div className="relative max-w-md px-6 text-center text-sm text-slate-300">{tip}</div>
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center">
          <div className="text-4xl">⚠️</div>
          <div className="max-w-md text-slate-200">{error}</div>
          <button onClick={onExit} className="btn btn-primary">Əsas menyu</button>
        </div>
      )}

      {paused && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
          <div className="panel flex w-[min(92vw,380px)] flex-col gap-2 p-5">
            <h2 className="title text-center text-3xl">FASİLƏ</h2>
            <div className="mb-1 text-center text-sm text-amber-300">Bu sürüşdə qazanc: +{session} 🪙</div>
            <button onClick={() => setPaused(false)} className="btn btn-primary">▶ Davam et</button>
            <button
              onClick={() => {
                gameRef.current?.resetCar();
                setPaused(false);
              }}
              className="btn btn-ghost"
            >
              🔄 Maşını yola qaytar
            </button>
            <button
              onClick={() => {
                setPaused(false);
                setPanel(true);
              }}
              className="btn btn-ghost"
            >
              🎯 Missiyalar
            </button>
            <button onClick={onExit} className="btn btn-ghost">🏠 Əsas menyu</button>
          </div>
        </div>
      )}

      {panel && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm">
          <div className="panel flex max-h-full w-[min(94vw,560px)] flex-col gap-3 overflow-y-auto p-4">
            <h2 className="title text-center text-2xl sm:text-3xl">MİSSİYALAR</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  gameRef.current?.startMission('race');
                  setPanel(false);
                }}
                className="mission-card"
              >
                <div className="text-3xl">🏁</div>
                <div className="font-black">Küçə Yarışı</div>
                <div className="text-[11px] text-slate-300">8 yoxlama nöqtəsini vaxta qarşı keç</div>
                <div className="text-xs font-bold text-amber-300">450+ 🪙</div>
              </button>
              <button
                onClick={() => {
                  gameRef.current?.startMission('taxi');
                  setPanel(false);
                }}
                className="mission-card"
              >
                <div className="text-3xl">🚕</div>
                <div className="font-black">Taksi Sifarişi</div>
                <div className="text-[11px] text-slate-300">Sərnişini götür və ünvana çatdır</div>
                <div className="text-xs font-bold text-amber-300">200–700 🪙</div>
              </button>
            </div>
            <div className="rounded-xl bg-white/5 p-2.5 text-[11px] leading-relaxed text-slate-300 sm:text-xs">
              <b className="text-white">Bonuslar:</b> 🔥 Drift · 🚀 Tramplin uçuşları · 📸 Sürət kameraları (70+ km/saat) · 🪙 Yollardakı sikkələr ·
              🌊 Çimərlik tramplini · 🏟️ Stadion
            </div>
            {missionActive && (
              <button
                onClick={() => {
                  gameRef.current?.cancelMission();
                  setPanel(false);
                }}
                className="btn btn-ghost text-red-300"
              >
                ✖ Aktiv missiyanı ləğv et
              </button>
            )}
            <button onClick={() => setPanel(false)} className="btn btn-ghost">Bağla</button>
          </div>
        </div>
      )}

      <div className="rotate-hint absolute inset-0 z-[60] flex-col items-center justify-center gap-3 bg-slate-950 text-center">
        <div className="text-5xl">📱↻</div>
        <div className="title text-xl">Telefonu üfüqi çevirin</div>
        <div className="text-sm text-slate-400">Oyun landşaft rejimində oynanılır</div>
      </div>
    </div>
  );
}
