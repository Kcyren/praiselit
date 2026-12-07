/**
 * Thumbnails for big galleries (thousands of loops and looks): each picture is drawn only once its
 * tile is near the screen, a few at a time, so scrolling stays smooth on phones.
 */
import { useEffect, useRef, useState } from 'react';

const queue: (() => void)[] = [];
let busy = false;
function pump() {
  busy = true;
  const t0 = performance.now();
  while (queue.length && performance.now() - t0 < 14) queue.shift()!();
  if (queue.length) setTimeout(pump, 16);
  else busy = false;
}

/** [ref for the tile, picture URL once drawn]. `key` says when the picture must be redrawn. */
export function useLazyImage(key: string, render: () => string) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const renderRef = useRef(render);
  renderRef.current = render;

  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { rootMargin: '400px' });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  useEffect(() => {
    if (!seen) return;
    let live = true;
    const job = () => {
      if (!live) return;
      try { setUrl(renderRef.current()); } catch { /* a drawing that fails leaves the tile blank */ }
    };
    queue.push(job);
    if (!busy) pump();
    return () => {
      live = false;
      const i = queue.indexOf(job);
      if (i >= 0) queue.splice(i, 1);
    };
  }, [seen, key]);

  return [ref, url] as const;
}

/** Shows more of a long list when scrolled to (or tapped). */
export function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const cb = useRef(onMore);
  cb.current = onMore;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && cb.current(), { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [shown]);
  if (shown >= total) return null;
  return (
    <button ref={ref} onClick={onMore} className="btn-soft w-full h-10 text-sm">
      Show more ({total - shown} more)
    </button>
  );
}
