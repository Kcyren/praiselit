import { useEffect, useRef, useState } from 'react';
import { makeLoopRenderer, type LoopParams } from '../lib/loops';
import { videoUrl } from '../lib/media';

/** A motion loop playing on a canvas that fills its parent. Settings can change while it plays. */
export function LoopCanvas({ id, params, paused = false, className = '' }: { id: string; params: LoopParams; paused?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = useRef<ReturnType<typeof makeLoopRenderer> | null>(null);
  const pRef = useRef(params);
  pRef.current = params;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    r.current?.setParams(params);
  }, [params]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(16, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(9, Math.round(canvas.clientHeight * scale));
    };
    resize();
    r.current = makeLoopRenderer(id, canvas, pRef.current);
    let t = 4;
    let last = performance.now();
    let raf = 0;
    let lastDraw = 0;
    r.current.draw(t);
    const ro = new ResizeObserver(() => {
      resize();
      r.current?.draw(t);
    });
    ro.observe(canvas);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (pausedRef.current || reduce || document.hidden) return;
      t += dt;
      if (now - lastDraw < 30) return; // ~30 fps
      lastDraw = now;
      r.current?.draw(t);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [id]);

  // Redraw a paused loop when settings change.
  useEffect(() => {
    if (paused) r.current?.draw(4);
  }, [paused, params]);

  return <canvas ref={ref} className={`absolute inset-0 w-full h-full ${className}`} aria-hidden />;
}

/** A stored video playing silently on repeat (falls back to its still on devices that don't have it). */
export function VideoBackground({ id, thumb }: { id: string; thumb: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    void videoUrl(id).then((u) => on && setSrc(u));
    return () => {
      on = false;
    };
  }, [id]);
  if (!src) return null;
  return <video className="absolute inset-0 w-full h-full object-cover" src={src} poster={thumb} autoPlay loop muted playsInline aria-hidden />;
}
