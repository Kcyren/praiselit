import { useEffect, useRef, useState } from 'react';
import { styleFor, type DeckSlide, type SlideStyle, type SlideTransition } from '../lib/sets';
import { SlideView } from './SlideView';
import { transitionAnim, transitionFx } from '../lib/fx';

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
  slide, slideKey, style, black = false, dir = 1, instant = false, className = '', animate = false, fill = false,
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
  /** Full screen: cover the whole parent instead of a 16:9 box. */
  fill?: boolean;
}) {
  // The incoming slide decides the transition (slides can have their own).
  const own = styleFor(style, slide);
  const t: SlideTransition = own.transition ?? 'fade';
  const fx = transitionFx(t);
  const ms = own.transitionMs ?? fx.ms;
  const key = `${slideKey}|${black ? 'b' : ''}`;
  const [layers, setLayers] = useState<Layer[]>([{ key, slide, black, role: 'still' }]);
  const last = useRef(key);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (key === last.current) {
      // Same slide, new content (e.g. edited text): just update it.
      setLayers((ls) => ls.map((l) => (l.key === key ? { ...l, slide, black } : l)));
      return;
    }
    last.current = key;
    // Only a new slide ends the running transition; a refresh of the same slide must not.
    window.clearTimeout(timer.current);
    if (instant || t === 'none') {
      setLayers([{ key, slide, black, role: 'still' }]);
      return;
    }
    setLayers((ls) => [{ ...ls[ls.length - 1]!, role: 'out' }, { key, slide, black, role: 'in' }]);
    timer.current = window.setTimeout(() => setLayers((ls) => ls.filter((l) => l.key === key).map((l) => ({ ...l, role: 'still' }))), ms + 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, slide, black]);

  return (
    <div className={`relative ${fill ? 'h-full w-full' : 'aspect-video'} isolate overflow-hidden ${className}`}>
      {layers.map((l) => (
        <div key={l.key} className="ps-layer" style={{ animation: l.role === 'still' ? undefined : transitionAnim(t, dir, l.role, ms), zIndex: (l.role === 'in') !== !!fx.outOnTop ? 2 : 1 }}>
          <SlideView slide={l.slide} style={style} black={l.black} animate={animate} fill={fill} />
        </div>
      ))}
    </div>
  );
}
