import { useEffect, useRef, useState } from 'react';
import type { DeckSlide, SlideStyle, SlideTransition } from '../lib/sets';
import { SlideView } from './SlideView';

const DURATION: Record<SlideTransition, number> = { none: 0, fade: 350, push: 320, wipe: 420, zoom: 380, morph: 520 };

function anim(t: SlideTransition, dir: 1 | -1, role: 'in' | 'out'): string | undefined {
  const d = DURATION[t];
  const ease = 'cubic-bezier(.2,.8,.2,1)';
  const side = dir > 0 ? 'next' : 'prev';
  switch (t) {
    case 'fade':
      return `ps-fade-${role} ${d}ms ease both`;
    case 'push':
      return `ps-push-${role}-${side} ${d}ms ${ease} both`;
    case 'wipe':
      return role === 'in' ? `ps-wipe-in-${side} ${d}ms ease-in-out both` : undefined;
    case 'zoom':
      return `ps-zoom-${role} ${d}ms ${ease} both`;
    case 'morph':
      return `ps-morph-${role} ${d}ms ${ease} both`;
    default:
      return undefined;
  }
}

interface Layer {
  key: string;
  slide?: DeckSlide;
  black: boolean;
  role: 'in' | 'out' | 'still';
}

/**
 * A slide that changes with a PowerPoint-style transition. The old slide stays underneath until
 * the new one has finished coming in. `slideKey` must change when the slide changes.
 */
export function SlideStage({
  slide, slideKey, style, black = false, dir = 1, instant = false, className = '', animate = false,
}: {
  slide?: DeckSlide;
  slideKey: string;
  style: SlideStyle;
  black?: boolean;
  /** 1 = moving forward, -1 = back (push/wipe direction). */
  dir?: 1 | -1;
  /** Skip the transition (e.g. the swipe already animated it). */
  instant?: boolean;
  className?: string;
  animate?: boolean;
}) {
  const t: SlideTransition = style.transition ?? 'fade';
  const key = `${slideKey}|${black ? 'b' : ''}`;
  const [layers, setLayers] = useState<Layer[]>([{ key, slide, black, role: 'still' }]);
  const last = useRef(key);
  useEffect(() => {
    if (key === last.current) {
      // Same slide, new content (e.g. edited text): just update it.
      setLayers((ls) => ls.map((l) => (l.key === key ? { ...l, slide, black } : l)));
      return;
    }
    last.current = key;
    if (instant || t === 'none') {
      setLayers([{ key, slide, black, role: 'still' }]);
      return;
    }
    setLayers((ls) => [{ ...ls[ls.length - 1]!, role: 'out' }, { key, slide, black, role: 'in' }]);
    const timer = setTimeout(() => setLayers((ls) => ls.filter((l) => l.key === key).map((l) => ({ ...l, role: 'still' }))), DURATION[t] + 40);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, slide, black]);

  return (
    <div className={`relative aspect-video overflow-hidden ${className}`}>
      {layers.map((l) => (
        <div key={l.key} className="ps-layer" style={{ animation: l.role === 'still' ? undefined : anim(t, dir, l.role), zIndex: l.role === 'in' ? 2 : 1 }}>
          <SlideView slide={l.slide} style={style} black={l.black} animate={animate} />
        </div>
      ))}
    </div>
  );
}
