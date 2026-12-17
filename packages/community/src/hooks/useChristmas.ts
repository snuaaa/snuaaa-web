import { useCallback, useSyncExternalStore } from 'react';
import { daysUntilChristmas, isChristmasSeason } from '~/lib/christmas';

/** Rechecked every minute, so an open tab follows the window and the date. */
const TICK = 60 * 1000;

const clockListeners = new Set<() => void>();
let now = Date.now();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribeClock(listener: () => void) {
  clockListeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      clockListeners.forEach((l) => l());
    }, TICK);
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** The 크리스마스 테마 window (`lib/christmas.ts`) and the days to the 25th. */
export function useChristmas() {
  const time = useSyncExternalStore(
    subscribeClock,
    () => now,
    () => now,
  );
  return {
    active: isChristmasSeason(time),
    daysLeft: daysUntilChristmas(time),
  };
}

/** Remembered per device, like 관측 모드. Snow is on unless turned off. */
const SNOW_KEY = 'aaa:snow';
const snowListeners = new Set<() => void>();

function readSnowOn() {
  try {
    return window.localStorage.getItem(SNOW_KEY) !== 'off';
  } catch {
    return true;
  }
}

let snowOn = typeof window === 'undefined' ? true : readSnowOn();

function subscribeSnow(listener: () => void) {
  snowListeners.add(listener);
  return () => {
    snowListeners.delete(listener);
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== SNOW_KEY) return;
    snowOn = event.newValue !== 'off';
    snowListeners.forEach((l) => l());
  });
}

export function useSnowSetting() {
  const on = useSyncExternalStore(
    subscribeSnow,
    () => snowOn,
    () => true,
  );
  const toggle = useCallback(() => {
    snowOn = !snowOn;
    try {
      if (snowOn) window.localStorage.removeItem(SNOW_KEY);
      else window.localStorage.setItem(SNOW_KEY, 'off');
    } catch {
      // Blocked storage: the choice lasts until reload.
    }
    snowListeners.forEach((l) => l());
  }, []);
  return { on, toggle };
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(listener: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
}
