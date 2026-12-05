import { useEffect, useRef } from 'react';

/**
 * Swipe left/right on an element to go next/previous, with the content following the finger
 * (like flicking through photos). Vertical scrolling still works. Taps are left alone.
 *
 * `follow`: the element that moves with the finger (defaults to the swiped element's first child).
 */
export function useSwipe(
  ref: React.RefObject<HTMLElement>,
  { onNext, onPrev, follow = true, threshold = 48 }: { onNext: () => void; onPrev: () => void; follow?: boolean; threshold?: number },
) {
  const cbs = useRef({ onNext, onPrev });
  cbs.current = { onNext, onPrev };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let x0 = 0;
    let y0 = 0;
    let t0 = 0;
    let dragging: boolean | null = null;
    let moved = 0;
    const target = () => (follow ? ((el.firstElementChild as HTMLElement | null) ?? el) : null);
    const setX = (x: number, animate: boolean) => {
      const t = target();
      if (!t) return;
      t.style.transition = animate ? 'transform 180ms cubic-bezier(.2,.8,.2,1)' : 'none';
      t.style.transform = x ? `translate3d(${x}px,0,0)` : '';
    };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      x0 = e.touches[0]!.clientX;
      y0 = e.touches[0]!.clientY;
      t0 = performance.now();
      dragging = null;
      moved = 0;
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const dx = e.touches[0]!.clientX - x0;
      const dy = e.touches[0]!.clientY - y0;
      if (dragging === null && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) dragging = Math.abs(dx) > Math.abs(dy);
      if (!dragging) return;
      e.preventDefault();
      moved = dx;
      // Resist a little so it feels attached, not loose.
      setX(dx * 0.85, false);
    };
    const end = () => {
      if (!dragging) return;
      const fast = Math.abs(moved) > 24 && performance.now() - t0 < 250;
      const go = Math.abs(moved) > threshold || fast;
      if (go) {
        const w = el.clientWidth || 300;
        // Slide out in the swipe direction, change slide, slide the new one in from the other side.
        setX(moved < 0 ? -w * 0.35 : w * 0.35, true);
        setTimeout(() => {
          if (moved < 0) cbs.current.onNext();
          else cbs.current.onPrev();
          setX(moved < 0 ? w * 0.2 : -w * 0.2, false);
          requestAnimationFrame(() => requestAnimationFrame(() => setX(0, true)));
        }, 90);
      } else setX(0, true);
      dragging = null;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [ref, follow, threshold]);
}

/** Long-press (default 550 ms) without moving: e.g. show hidden controls in Clean mode. */
export function useLongPress(ref: React.RefObject<HTMLElement>, onLong: () => void, ms = 550) {
  const cb = useRef(onLong);
  cb.current = onLong;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let x = 0;
    let y = 0;
    const down = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      timer = setTimeout(() => cb.current(), ms);
    };
    const moveP = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > 12) clearTimeout(timer);
    };
    const up = () => clearTimeout(timer);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', moveP);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return () => {
      clearTimeout(timer);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', moveP);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [ref, ms]);
}
