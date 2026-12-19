import { useCallback, useState } from 'react';
import '@fontsource/montserrat/latin-700.css';
import '@fontsource/montserrat/latin-ext-700.css';
import '@fontsource/montserrat/latin-900-italic.css';
import '@fontsource/montserrat/latin-ext-900-italic.css';
import { CARS } from './game/constants';
import { useSave, isTouch, isNative } from './store';
import { Menu } from './ui/Menu';
import { Garage } from './ui/Garage';
import { SettingsScreen } from './ui/SettingsScreen';
import { GameScreen } from './ui/GameScreen';

type Screen = 'menu' | 'garage' | 'settings' | 'game';

function tryFullscreen() {
  if (isNative() || !isTouch()) return;
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
  try {
    const p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen?.();
    const lock = () => {
      const so = screen.orientation as unknown as { lock?: (o: string) => Promise<void> };
      so?.lock?.('landscape').catch(() => undefined);
    };
    if (p && typeof (p as Promise<void>).then === 'function') (p as Promise<void>).then(lock).catch(() => undefined);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [save, setSave] = useSave();
  const [screen, setScreen] = useState<Screen>('menu');
  const [session, setSession] = useState(0);
  const spec = CARS.find((c) => c.id === save.selected) ?? CARS[0];
  const color = save.colors[spec.id] ?? spec.color;

  const play = () => {
    tryFullscreen();
    setSession((s) => s + 1);
    setScreen('game');
  };

  const onCoins = useCallback(
    (d: number) => setSave((s) => ({ ...s, coins: s.coins + d, totalEarned: s.totalEarned + d })),
    [setSave],
  );

  return (
    <div className="fixed inset-0 overflow-hidden bg-slate-950 font-game text-white" onContextMenu={(e) => e.preventDefault()}>
      {screen === 'menu' && <Menu save={save} onPlay={play} onGarage={() => setScreen('garage')} onSettings={() => setScreen('settings')} />}
      {screen === 'garage' && <Garage save={save} setSave={setSave} onBack={() => setScreen('menu')} onPlay={play} />}
      {screen === 'settings' && <SettingsScreen save={save} setSave={setSave} onBack={() => setScreen('menu')} />}
      {screen === 'game' && (
        <GameScreen
          key={session}
          carId={spec.id}
          color={color}
          settings={save.settings}
          coins={save.coins}
          onCoins={onCoins}
          onExit={() => setScreen('menu')}
        />
      )}
    </div>
  );
}
