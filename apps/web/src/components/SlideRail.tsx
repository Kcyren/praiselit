import { memo, useEffect, useRef } from 'react';

export interface RailItem {
  key: string;
  /** Badge: V1, C, B, PC… (empty for unnamed parts and plain slides). */
  badge?: string;
  /** First line(s) of text, shown small. */
  text: string;
  /** Song or item title: a heading is shown where it changes. */
  group?: string;
  /** Faded (e.g. blank slide). */
  dim?: boolean;
}

/**
 * A PowerPoint-style strip of small slides. Vertical on the left (laptop / phone in landscape),
 * horizontal along the bottom (phone held upright). Tap a slide to jump to it.
 * Thumbnails are plain text on the theme colours, so they stay fast with many slides.
 */
export const SlideRail = memo(function SlideRail({
  items,
  active,
  onPick,
  vertical,
  className = '',
  dark = false,
}: {
  items: RailItem[];
  active: number;
  onPick: (index: number) => void;
  vertical: boolean;
  className?: string;
  /** On a black presentation background. */
  dark?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${active}"]`);
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  const tone = dark
    ? { card: 'bg-white/10 text-white border-white/10', on: 'border-accent ring-2 ring-accent/60 bg-white/15', head: 'text-white/60', badge: 'bg-white/15 text-white' }
    : { card: 'bg-surface border-line/60', on: 'border-accent ring-2 ring-accent/40 bg-accent/10', head: 'text-muted', badge: 'bg-raised text-ink' };

  return (
    <div
      ref={box}
      className={`${vertical ? 'flex flex-col gap-2 overflow-y-auto overflow-x-hidden' : 'flex gap-2 overflow-x-auto overflow-y-hidden no-scrollbar'} ${className}`}
      role="listbox"
      aria-label="Slides"
    >
      {items.map((it, i) => {
        const head = it.group && it.group !== items[i - 1]?.group;
        return (
          <div key={it.key} className={vertical ? '' : 'flex items-end gap-2 shrink-0'}>
            {head && (
              <div className={`text-[0.6875rem] font-semibold uppercase tracking-wide truncate ${tone.head} ${vertical ? 'px-1 pt-2 pb-1' : 'w-20 pb-1 leading-tight whitespace-normal line-clamp-3 self-center'}`}>
                {it.group}
              </div>
            )}
            <button
              data-i={i}
              role="option"
              aria-selected={i === active}
              onClick={() => onPick(i)}
              className={`relative text-left rounded-lg border-2 transition ${vertical ? 'w-full' : 'w-32 shrink-0'} aspect-video p-1.5 overflow-hidden ${tone.card} ${i === active ? tone.on : 'hover:border-accent/50'} ${it.dim ? 'opacity-50' : ''}`}
            >
              <span className="absolute top-1 left-1 text-[0.625rem] font-mono opacity-60">{i + 1}</span>
              {it.badge && <span className={`absolute top-1 right-1 rounded px-1 text-[0.625rem] font-bold ${tone.badge}`}>{it.badge}</span>}
              <span className="block mt-3 text-[0.625rem] leading-snug line-clamp-3">{it.text}</span>
            </button>
          </div>
        );
      })}
    </div>
  );
});
