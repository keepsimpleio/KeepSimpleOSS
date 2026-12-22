import { useSyncExternalStore } from 'react';

const key = 'keepsimple.snowfall';
const motion = '(prefers-reduced-motion: reduce)';
let preference: boolean | undefined;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  const media = window.matchMedia(motion);
  listeners.add(listener);
  media.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    media.removeEventListener('change', listener);
  };
}

function enabled() {
  if (preference === undefined) {
    try {
      const value = localStorage.getItem(key);
      if (value !== null) preference = value === 'on';
    } catch {
      // Storage can be disabled.
    }
  }
  return preference ?? !window.matchMedia(motion).matches;
}

function toggle() {
  preference = !enabled();
  try {
    localStorage.setItem(key, preference ? 'on' : 'off');
  } catch {
    // The preference still applies for this visit.
  }
  notify();
}

export default function useSnowfall() {
  return [
    useSyncExternalStore(subscribe, enabled, () => false),
    toggle,
  ] as const;
}
