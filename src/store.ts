import { useEffect, useState } from 'react';
import { CARS, type CarId, type Settings } from './game/constants';

export interface SaveData {
  coins: number;
  owned: CarId[];
  selected: CarId;
  colors: Partial<Record<CarId, number>>;
  settings: Settings;
  totalEarned: number;
}

const KEY = 'seher-surucusu-3d-v1';

export const isTouch = () =>
  typeof window !== 'undefined' && ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0);

export const isNative = () =>
  typeof window !== 'undefined' &&
  !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

function defaults(): SaveData {
  return {
    coins: 500,
    owned: ['seyyah'],
    selected: 'seyyah',
    colors: {},
    settings: { quality: isTouch() ? 'medium' : 'high', sound: true, timeMode: 'cycle', steering: 'buttons' },
    totalEarned: 0,
  };
}

export function loadSave(): SaveData {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<SaveData>;
    const owned = Array.isArray(s.owned) ? s.owned.filter((id) => CARS.some((c) => c.id === id)) : [...d.owned];
    if (!owned.includes('seyyah')) owned.unshift('seyyah');
    const selected = s.selected && owned.includes(s.selected) ? s.selected : 'seyyah';
    return {
      ...d,
      ...s,
      owned,
      selected,
      coins: typeof s.coins === 'number' && isFinite(s.coins) ? Math.floor(s.coins) : d.coins,
      colors: { ...(s.colors ?? {}) },
      settings: { ...d.settings, ...(s.settings ?? {}) },
      totalEarned: typeof s.totalEarned === 'number' ? s.totalEarned : 0,
    };
  } catch {
    return d;
  }
}

export function resetSave(): SaveData {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  return defaults();
}

export function useSave() {
  const [save, setSave] = useState<SaveData>(loadSave);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch {
      /* ignore */
    }
  }, [save]);
  return [save, setSave] as const;
}
