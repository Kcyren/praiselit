import { useEffect, useRef } from 'react';
import { DESIGNS, seedOf } from '../lib/designs';

/**
 * The moving layer of a live design (gold dust, embers, rays…), drawn on a transparent canvas
 * over the still background. Pauses when the tab is hidden and respects "reduce motion".
 */
export function LiveBackground({ id, className = '' }: { id: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const d = DESIGNS.find((x) => x.id === id);
    const canvas = ref.current;
    if (!d?.live || !canvas) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d')!;
    let state: unknown = null;
    let w = 0;
    let h = 0;
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      w = Math.max(1, Math.round(canvas.clientWidth * scale));
      h = Math.max(1, Math.round(canvas.clientHeight * scale));
      canvas.width = w;
      canvas.height = h;
      state = d.live!.init(w, h, seedOf(id + ':live'));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const start = performance.now();
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 33) return; // ~30 fps is plenty for gentle motion
      last = now;
      ctx.clearRect(0, 0, w, h);
      d.live!.frame(ctx, w, h, (now - start) / 1000, state);
    };
    raf = requestAnimationFrame(loop);
    const onVis = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else raf = requestAnimationFrame(loop);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [id]);
  return <canvas ref={ref} className={`absolute inset-0 w-full h-full pointer-events-none ${className}`} aria-hidden />;
}
