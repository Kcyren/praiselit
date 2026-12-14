import { useEffect, useRef, useState } from 'react';

/** Keep the screen on while mounted (Wake Lock API; silently ignored where unsupported). */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        /* user gesture / battery saver — ignore */
      }
    };
    void acquire();
    const onVis = () => document.visibilityState === 'visible' && !cancelled && void acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => {});
    };
  }, [enabled]);
}

/**
 * Smooth hands-free scrolling. `pxPerSecond` is derived from the song's BPM;
 * stops automatically at the bottom of the page.
 */
export function useAutoScroll(active: boolean, pxPerSecond: number, onEnd: () => void): void {
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      carry += pxPerSecond * dt;
      const whole = Math.floor(carry);
      if (whole >= 1) {
        window.scrollBy(0, whole);
        carry -= whole;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        endRef.current();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, pxPerSecond]);
}

/** Which `[data-section]` element is currently nearest the top of the viewport. */
export function useActiveSection(count: number, offset = 140): number {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const els = document.querySelectorAll<HTMLElement>('[data-section]');
      let current = 0;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top - offset <= 0) current = i;
      });
      setActive(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [count, offset]);
  return active;
}

/** `instant`: jump straight there (band phones following a leader must not lag behind). */
export function scrollToSection(index: number, instant = false): void {
  document.getElementById(`sec-${index}`)?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
}

/**
 * Foot pedals (AirTurn, PageFlip) and keyboards send PageUp/PageDown/arrow keys.
 */
/** Also `<` and `>` (with or without Shift), and B for a black screen when `black` is given. */
export function usePedalKeys(handlers: { next: () => void; prev: () => void; toggle?: () => void; black?: () => void }): void {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t instanceof Element && t.closest('input, textarea, select, [contenteditable]')) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (['PageDown', 'ArrowRight', 'ArrowDown', '>', '.'].includes(e.key)) {
        e.preventDefault();
        ref.current.next();
      } else if (['PageUp', 'ArrowLeft', 'ArrowUp', '<', ','].includes(e.key)) {
        e.preventDefault();
        ref.current.prev();
      } else if (e.key === ' ' && ref.current.toggle) {
        e.preventDefault();
        ref.current.toggle();
      } else if (e.key.toLowerCase() === 'b' && ref.current.black && !e.repeat) {
        e.preventDefault();
        ref.current.black();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** True while a CSS media query matches (e.g. landscape / wide screens). */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}
