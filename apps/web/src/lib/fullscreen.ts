import { useEffect, useRef, useState } from 'react';
import { useDoubleBack } from './backStack';
import { IS_ANDROID_APP } from './platform';

/**
 * Full screen without the phone's own bars (time, battery, navigation), so a shared or mirrored
 * screen shows only the slides. The Android app does it with its PsalterScreen plugin; browsers and
 * the Windows app use the browser's full screen.
 */
type Mode = 'slides' | 'bars';
type Cap = {
  Plugins?: Record<string, Record<string, (o?: object) => Promise<unknown>> | undefined>;
  nativePromise?: (plugin: string, method: string, o?: object) => Promise<unknown>;
};

const wanted = new Map<number, Mode>();
let nextId = 1;
let last = 'off';

/** "#rrggbb" of the page behind the app, for the strip beside the camera. */
function pageColor(): string | undefined {
  const m = getComputedStyle(document.body).backgroundColor.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  return m ? `#${m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}` : undefined;
}

function applyNative() {
  const modes = [...wanted.values()];
  const mode = modes.includes('slides') ? 'slides' : modes.includes('bars') ? 'bars' : 'off';
  if (mode === last) return;
  last = mode;
  const c = (window as unknown as { Capacitor?: Cap }).Capacitor;
  const args = { mode, color: pageColor() };
  const p = c?.Plugins?.PsalterScreen;
  // An older app version has no such plugin: the bars just stay.
  void Promise.resolve(p?.set ? p.set(args) : c?.nativePromise?.('PsalterScreen', 'set', args)).catch(() => undefined);
}

function request(mode: Mode): () => void {
  const id = nextId++;
  wanted.set(id, mode);
  // Wait a moment, so going from one full screen to another doesn't flash the bars.
  queueMicrotask(applyNative);
  return () => {
    wanted.delete(id);
    setTimeout(applyNative, 0);
  };
}

/** Only slides show while `on`: hide everything that isn't the slide. `web: false`: only in the Android app. */
export function useFullScreen(on = true, web = true): void {
  useEffect(() => {
    if (!on) return;
    if (IS_ANDROID_APP) return request('slides');
    if (!web) return;
    const mine = !document.fullscreenElement;
    if (mine) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => {
      if (mine && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [on, web]);
}

let switching = false;
/** Full screen on / off, staying on the slides (F or double-click). */
export function toggleFullScreen(): void {
  if (!document.fullscreenElement) return void document.documentElement.requestFullscreen?.().catch(() => undefined);
  switching = true;
  void document.exitFullscreen().catch(() => undefined);
}

/**
 * Leaving a slides-only screen: Esc, leaving the browser's full screen (it keeps Esc to itself), or
 * the phone's back twice.
 */
export function useSlidesExit(onExit: () => void, active = true): void {
  const ref = useRef(onExit);
  ref.current = onExit;
  useDoubleBack(onExit, active);
  useEffect(() => {
    if (!active) return;
    let was = !!document.fullscreenElement;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && ref.current();
    const onFull = () => {
      const now = !!document.fullscreenElement;
      if (was && !now && !switching) ref.current();
      switching = false;
      was = now;
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFull);
    };
  }, [active]);
}

/** Android app: a phone held sideways has little height, so its bars are hidden on every screen. */
export function useSidewaysFullScreen(): void {
  const sideways = () =>
    Math.min(screen.width, screen.height) < 600 && (screen.orientation?.type ?? '').startsWith('landscape');
  const [on, setOn] = useState(() => IS_ANDROID_APP && sideways());
  useEffect(() => {
    if (!IS_ANDROID_APP) return;
    const f = () => setOn(sideways());
    f();
    screen.orientation?.addEventListener?.('change', f);
    window.addEventListener('resize', f);
    return () => {
      screen.orientation?.removeEventListener?.('change', f);
      window.removeEventListener('resize', f);
    };
  }, []);
  useEffect(() => (on ? request('bars') : undefined), [on]);
}
