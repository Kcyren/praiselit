/**
 * Slide transitions and word animations (like PowerPoint's). Each one is a few CSS keyframes,
 * written here and added to the page once, so they work offline and on every screen.
 */

// ------------------------------------------------------------------ transitions

export type FxGroup = 'Subtle' | 'Exciting' | 'Dynamic' | 'Glory';
export const FX_GROUPS: FxGroup[] = ['Subtle', 'Exciting', 'Dynamic', 'Glory'];

interface TransitionFx {
  value: string;
  label: string;
  group: FxGroup;
  hint: string;
  /** Default length in ms. */
  ms: number;
  /** Keyframes for the incoming slide; s = 1 going forward, -1 going back. */
  in?: (s: number) => string;
  /** Keyframes for the outgoing slide. */
  out?: (s: number) => string;
  /** The old slide moves away on top of the new one (Reveal, Uncover, Curtains…). */
  outOnTop?: boolean;
  ease?: string;
}

const P = 'perspective(1400px)';
/** Stripes (blinds) as one clip-path polygon; k = 0 … 1 how open. */
function blinds(n: number, k: number, vertical: boolean): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 100, b = a + (100 / n) * k;
    if (vertical) pts.push(`${a}% 0%`, `${a}% 100%`, `${b}% 100%`, `${b}% 0%`, `${a}% 0%`);
    else pts.push(`0% ${a}%`, `100% ${a}%`, `100% ${b}%`, `0% ${b}%`, `0% ${a}%`);
  }
  return `polygon(${pts.join(',')})`;
}
const from = (css: string) => `from { ${css} } to { transform: none; opacity: 1; filter: none; clip-path: none }`;
const to = (css: string) => `from { transform: none; opacity: 1; filter: none } to { ${css} }`;

export const TRANSITION_FX: TransitionFx[] = [
  // Subtle
  { value: 'none', label: 'None', group: 'Subtle', hint: 'Changes instantly', ms: 0 },
  { value: 'fade', label: 'Fade', group: 'Subtle', hint: 'Gently fades to the next slide', ms: 350, in: () => from('opacity: 0'), out: () => to('opacity: 0'), ease: 'ease' },
  { value: 'fade-black', label: 'Through Black', group: 'Subtle', hint: 'Fades out to black, then in', ms: 700, in: () => 'from { opacity: 0 } 50% { opacity: 0 } to { opacity: 1 }', out: () => 'from { opacity: 1 } 50% { opacity: 0 } to { opacity: 0 }', ease: 'ease' },
  { value: 'fade-white', label: 'Through White', group: 'Subtle', hint: 'A soft white flash between slides', ms: 700, in: () => from('opacity: 0; filter: brightness(4)'), out: () => to('opacity: 0; filter: brightness(4)'), ease: 'ease' },
  { value: 'morph', label: 'Morph', group: 'Subtle', hint: 'Words blend smoothly into the next slide', ms: 520, in: () => from('opacity: 0; filter: blur(6px); transform: translate3d(0, 2%, 0)'), out: () => to('opacity: 0; filter: blur(6px); transform: translate3d(0, -2%, 0)') },
  { value: 'dissolve', label: 'Dissolve', group: 'Subtle', hint: 'A grainy cross-fade', ms: 600, in: () => from('opacity: 0; filter: contrast(2) blur(1.5px)'), out: () => to('opacity: 0; filter: contrast(2) blur(1.5px)'), ease: 'ease' },
  { value: 'soft-focus', label: 'Soft Focus', group: 'Subtle', hint: 'Out of focus, into focus', ms: 650, in: () => from('opacity: 0; filter: blur(18px)'), out: () => to('opacity: 0; filter: blur(18px)'), ease: 'ease' },
  { value: 'push', label: 'Push', group: 'Subtle', hint: 'Slides in from the side', ms: 320, in: (s) => from(`transform: translate3d(${s * 100}%, 0, 0)`), out: (s) => to(`transform: translate3d(${-s * 100}%, 0, 0)`) },
  { value: 'push-up', label: 'Push Up', group: 'Subtle', hint: 'Pushes the old slide up', ms: 380, in: (s) => from(`transform: translate3d(0, ${s * 100}%, 0)`), out: (s) => to(`transform: translate3d(0, ${-s * 100}%, 0)`) },
  { value: 'push-down', label: 'Push Down', group: 'Subtle', hint: 'Pushes the old slide down', ms: 380, in: (s) => from(`transform: translate3d(0, ${-s * 100}%, 0)`), out: (s) => to(`transform: translate3d(0, ${s * 100}%, 0)`) },
  { value: 'wipe', label: 'Wipe', group: 'Subtle', hint: 'Wipes across like a curtain', ms: 420, in: (s) => from(`clip-path: ${s > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)'}`), ease: 'ease-in-out' },
  { value: 'wipe-up', label: 'Wipe Up', group: 'Subtle', hint: 'Wipes from the bottom up', ms: 450, in: () => from('clip-path: inset(100% 0 0 0)'), ease: 'ease-in-out' },
  { value: 'wipe-down', label: 'Wipe Down', group: 'Subtle', hint: 'Wipes from the top down', ms: 450, in: () => from('clip-path: inset(0 0 100% 0)'), ease: 'ease-in-out' },
  { value: 'wipe-corner', label: 'Corner Wipe', group: 'Subtle', hint: 'Wipes in from a corner', ms: 550, in: () => 'from { clip-path: polygon(0 0, 0 0, 0 0) } to { clip-path: polygon(0 0, 200% 0, 0 200%) }', ease: 'ease-in-out' },
  { value: 'split', label: 'Split', group: 'Subtle', hint: 'Opens from the middle, side to side', ms: 500, in: () => from('clip-path: inset(0 50% 0 50%)'), ease: 'ease-in-out' },
  { value: 'split-h', label: 'Split Across', group: 'Subtle', hint: 'Opens from the middle, top and bottom', ms: 500, in: () => from('clip-path: inset(50% 0 50% 0)'), ease: 'ease-in-out' },
  { value: 'reveal', label: 'Reveal', group: 'Subtle', hint: 'The old slide slides away to show the new one', ms: 500, out: (s) => to(`transform: translate3d(${-s * 100}%, 0, 0); opacity: 0.4`), outOnTop: true },
  { value: 'cover', label: 'Cover', group: 'Subtle', hint: 'The new slide slides over the old one', ms: 420, in: (s) => from(`transform: translate3d(${s * 100}%, 0, 0)`) },
  { value: 'cover-up', label: 'Cover Up', group: 'Subtle', hint: 'The new slide rises over the old one', ms: 450, in: () => from('transform: translate3d(0, 100%, 0)') },
  { value: 'uncover', label: 'Uncover', group: 'Subtle', hint: 'The old slide drops away', ms: 500, out: () => to('transform: translate3d(0, 100%, 0)'), outOnTop: true },
  { value: 'float-in', label: 'Float', group: 'Subtle', hint: 'Floats up softly', ms: 600, in: () => from('opacity: 0; transform: translate3d(0, 6%, 0)'), out: () => to('opacity: 0') },
  { value: 'pan', label: 'Pan', group: 'Subtle', hint: 'Drifts in from the side', ms: 650, in: (s) => from(`opacity: 0; transform: translate3d(${s * 12}%, 0, 0)`), out: (s) => to(`opacity: 0; transform: translate3d(${-s * 12}%, 0, 0)`) },

  // Exciting
  { value: 'zoom', label: 'Zoom', group: 'Exciting', hint: 'Grows in softly', ms: 380, in: () => from('opacity: 0; transform: scale(0.92)'), out: () => to('opacity: 0; transform: scale(1.06)') },
  { value: 'zoom-out', label: 'Zoom Out', group: 'Exciting', hint: 'Comes in from big to normal', ms: 450, in: () => from('opacity: 0; transform: scale(1.25)'), out: () => to('opacity: 0; transform: scale(0.85)') },
  { value: 'zoom-blur', label: 'Zoom Blur', group: 'Exciting', hint: 'Rushes in with motion blur', ms: 550, in: () => from('opacity: 0; transform: scale(1.4); filter: blur(10px)'), out: () => to('opacity: 0; transform: scale(0.7); filter: blur(10px)') },
  { value: 'circle', label: 'Circle', group: 'Exciting', hint: 'Opens in a growing circle', ms: 600, in: () => 'from { clip-path: circle(0% at 50% 50%) } to { clip-path: circle(75% at 50% 50%) }', ease: 'ease-in-out' },
  { value: 'iris', label: 'Iris Close', group: 'Exciting', hint: 'The old slide closes to a circle', ms: 600, out: () => 'from { clip-path: circle(75% at 50% 50%) } to { clip-path: circle(0% at 50% 50%) }', outOnTop: true, ease: 'ease-in-out' },
  { value: 'diamond', label: 'Diamond', group: 'Exciting', hint: 'Opens in a diamond', ms: 600, in: () => 'from { clip-path: polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%) } to { clip-path: polygon(50% -60%, 160% 50%, 50% 160%, -60% 50%) }', ease: 'ease-in-out' },
  { value: 'sunrise', label: 'Sunrise', group: 'Exciting', hint: 'Rises from the bottom like the sun', ms: 800, in: () => 'from { clip-path: circle(0% at 50% 100%) } to { clip-path: circle(130% at 50% 100%) }', ease: 'ease-in-out' },
  { value: 'curtains', label: 'Curtains', group: 'Exciting', hint: 'The old slide parts like curtains', ms: 800, out: () => 'from { clip-path: inset(0 0 0 0) } to { clip-path: inset(0 50% 0 50%) }', outOnTop: true, ease: 'ease-in-out' },
  { value: 'blinds', label: 'Blinds', group: 'Exciting', hint: 'Opens like window blinds', ms: 650, in: () => `from { clip-path: ${blinds(8, 0, false)} } to { clip-path: ${blinds(8, 1.001, false)} }`, ease: 'ease-in-out' },
  { value: 'blinds-v', label: 'Shutters', group: 'Exciting', hint: 'Opens like vertical shutters', ms: 650, in: () => `from { clip-path: ${blinds(10, 0, true)} } to { clip-path: ${blinds(10, 1.001, true)} }`, ease: 'ease-in-out' },
  { value: 'flip', label: 'Flip', group: 'Exciting', hint: 'Turns over like a card', ms: 700, in: (s) => `from { transform: ${P} rotateY(${-s * 90}deg); opacity: 0 } 50% { transform: ${P} rotateY(${-s * 90}deg); opacity: 0 } 50.1% { opacity: 1 } to { transform: none; opacity: 1 }`, out: (s) => `from { transform: none } 50% { transform: ${P} rotateY(${s * 90}deg); opacity: 1 } 50.1% { opacity: 0 } to { transform: ${P} rotateY(${s * 90}deg); opacity: 0 }`, ease: 'linear' },
  { value: 'flip-v', label: 'Flip Up', group: 'Exciting', hint: 'Flips over top to bottom', ms: 700, in: (s) => `from { transform: ${P} rotateX(${s * 90}deg); opacity: 0 } 50% { transform: ${P} rotateX(${s * 90}deg); opacity: 0 } 50.1% { opacity: 1 } to { transform: none; opacity: 1 }`, out: (s) => `from { transform: none } 50% { transform: ${P} rotateX(${-s * 90}deg); opacity: 1 } 50.1% { opacity: 0 } to { transform: ${P} rotateX(${-s * 90}deg); opacity: 0 }`, ease: 'linear' },
  { value: 'cube', label: 'Cube', group: 'Exciting', hint: 'Turns like the side of a cube', ms: 700, in: (s) => `from { transform-origin: ${s > 0 ? '0%' : '100%'} 50%; transform: ${P} translate3d(${s * 100}%, 0, 0) rotateY(${s * 90}deg) } to { transform-origin: ${s > 0 ? '0%' : '100%'} 50%; transform: ${P} translate3d(0, 0, 0) rotateY(0deg) }`, out: (s) => `from { transform-origin: ${s > 0 ? '100%' : '0%'} 50%; transform: ${P} translate3d(0, 0, 0) rotateY(0deg) } to { transform-origin: ${s > 0 ? '100%' : '0%'} 50%; transform: ${P} translate3d(${-s * 100}%, 0, 0) rotateY(${-s * 90}deg) }` },
  { value: 'gallery', label: 'Gallery', group: 'Exciting', hint: 'Slides along like pictures on a wall', ms: 850, in: (s) => `from { transform: translate3d(${s * 110}%, 0, 0) scale(0.8) } 60% { transform: translate3d(0, 0, 0) scale(0.8) } to { transform: none }`, out: (s) => `from { transform: none } 40% { transform: scale(0.8) } to { transform: translate3d(${-s * 110}%, 0, 0) scale(0.8) }`, ease: 'ease-in-out' },
  { value: 'conveyor', label: 'Conveyor', group: 'Exciting', hint: 'Moves along a turning belt', ms: 800, in: (s) => from(`transform: ${P} translate3d(${s * 90}%, 0, 0) rotateY(${-s * 35}deg) scale(0.85)`), out: (s) => to(`transform: ${P} translate3d(${-s * 90}%, 0, 0) rotateY(${s * 35}deg) scale(0.85)`) },
  { value: 'stretch', label: 'Stretch', group: 'Exciting', hint: 'Stretches open from the middle', ms: 500, in: () => from('transform: scaleX(0)') },
  { value: 'squeeze', label: 'Squeeze', group: 'Exciting', hint: 'Opens top and bottom from the middle', ms: 500, in: () => from('transform: scaleY(0)') },

  // Dynamic
  { value: 'spin', label: 'Spin', group: 'Dynamic', hint: 'Spins in', ms: 700, in: (s) => from(`opacity: 0; transform: rotate(${-s * 180}deg) scale(0.2)`), out: () => to('opacity: 0') },
  { value: 'vortex', label: 'Vortex', group: 'Dynamic', hint: 'Whirls in from the centre', ms: 900, in: (s) => from(`opacity: 0; transform: rotate(${-s * 720}deg) scale(0)`), out: () => to('opacity: 0; transform: scale(1.3)') },
  { value: 'swirl', label: 'Swirl', group: 'Dynamic', hint: 'Swirls in with a blur', ms: 800, in: (s) => from(`opacity: 0; transform: rotate(${s * 360}deg) scale(0.3); filter: blur(8px)`), out: () => to('opacity: 0; filter: blur(8px)') },
  { value: 'drop', label: 'Drop', group: 'Dynamic', hint: 'Drops in from above', ms: 650, in: () => from('transform: translate3d(0, -100%, 0) rotate(-4deg)'), ease: 'cubic-bezier(.3,1.4,.5,1)' },
  { value: 'bounce', label: 'Bounce', group: 'Dynamic', hint: 'Falls in and bounces', ms: 900, in: () => 'from { transform: translate3d(0, -100%, 0) } 55% { transform: translate3d(0, 0, 0) } 70% { transform: translate3d(0, -8%, 0) } 85% { transform: translate3d(0, 0, 0) } 93% { transform: translate3d(0, -2%, 0) } to { transform: none }', ease: 'ease-in' },
  { value: 'fall-over', label: 'Fall Over', group: 'Dynamic', hint: 'The old slide tips over backwards', ms: 750, out: () => `from { transform-origin: 50% 100%; transform: ${P} rotateX(0deg); opacity: 1 } to { transform-origin: 50% 100%; transform: ${P} rotateX(-90deg); opacity: 0 }`, outOnTop: true, ease: 'ease-in' },
  { value: 'peel', label: 'Peel Off', group: 'Dynamic', hint: 'The old slide peels off to the corner', ms: 750, out: () => to('transform: translate3d(-70%, -70%, 0) rotate(-25deg); opacity: 0'), outOnTop: true, ease: 'ease-in' },
  { value: 'airplane', label: 'Airplane', group: 'Dynamic', hint: 'The old slide flies away', ms: 900, out: (s) => `from { transform: none } 30% { transform: rotate(${-s * 6}deg) scale(0.9) } to { transform: translate3d(${-s * 130}%, -45%, 0) rotate(${-s * 25}deg) scale(0.5); opacity: 0 }`, outOnTop: true, ease: 'ease-in' },
  { value: 'crush', label: 'Crush', group: 'Dynamic', hint: 'The old slide crumples away', ms: 700, out: () => to('transform: scale(0.15) rotate(14deg); filter: blur(4px) contrast(1.5); opacity: 0'), outOnTop: true, ease: 'ease-in' },
  { value: 'ferris', label: 'Ferris Wheel', group: 'Dynamic', hint: 'Swings round like a wheel', ms: 800, in: (s) => from(`transform-origin: 50% 300%; transform: rotate(${s * 25}deg)`), out: (s) => to(`transform-origin: 50% 300%; transform: rotate(${-s * 25}deg)`) },
  { value: 'wave', label: 'Wave', group: 'Dynamic', hint: 'Sweeps in with a lean', ms: 600, in: (s) => from(`transform: translate3d(${s * 100}%, 0, 0) skewX(${-s * 20}deg)`), out: (s) => to(`transform: translate3d(${-s * 100}%, 0, 0) skewX(${s * 20}deg)`) },
  { value: 'shake', label: 'Earthquake', group: 'Dynamic', hint: 'Shakes in (youth nights)', ms: 650, in: () => 'from { opacity: 0; transform: translate3d(-4%, 0, 0) } 15% { opacity: 1; transform: translate3d(4%, 1%, 0) } 30% { transform: translate3d(-3%, -1%, 0) } 45% { transform: translate3d(3%, 1%, 0) } 60% { transform: translate3d(-2%, 0, 0) } 80% { transform: translate3d(1%, 0, 0) } to { transform: none; opacity: 1 }', ease: 'linear' },
  { value: 'glitch', label: 'Glitch', group: 'Dynamic', hint: 'A digital glitch', ms: 500, in: () => 'from { opacity: 0; transform: translate3d(-3%, 0, 0); filter: hue-rotate(90deg) saturate(3) } 20% { opacity: 1; clip-path: inset(10% 0 60% 0); transform: translate3d(3%, 0, 0) } 40% { clip-path: inset(50% 0 20% 0); transform: translate3d(-2%, 0, 0) } 60% { clip-path: inset(0 0 0 0); filter: hue-rotate(-60deg) saturate(2) } to { transform: none; filter: none; opacity: 1 }', ease: 'steps(1, end)' },
  { value: 'news', label: 'Newsflash', group: 'Dynamic', hint: 'Spins in big, like a news headline', ms: 800, in: () => from('opacity: 0; transform: rotate(720deg) scale(0)'), out: () => to('opacity: 0') },

  // Glory (church favourites)
  { value: 'glory', label: 'Glory', group: 'Glory', hint: 'Comes in with a burst of light', ms: 900, in: () => from('opacity: 0; filter: brightness(3.5) blur(10px)'), out: () => to('opacity: 0; filter: brightness(2.5)'), ease: 'ease' },
  { value: 'ascend', label: 'Ascend', group: 'Glory', hint: 'Rises gently upwards', ms: 800, in: () => from('opacity: 0; transform: translate3d(0, 12%, 0) scale(0.97); filter: blur(4px)'), out: () => to('opacity: 0; transform: translate3d(0, -12%, 0); filter: blur(4px)') },
  { value: 'descend', label: 'Descend', group: 'Glory', hint: 'Comes down from above', ms: 800, in: () => from('opacity: 0; transform: translate3d(0, -12%, 0) scale(1.03); filter: blur(4px)'), out: () => to('opacity: 0; transform: translate3d(0, 12%, 0); filter: blur(4px)') },
  { value: 'heaven', label: 'Heavenly', group: 'Glory', hint: 'A soft white glow, then the new slide', ms: 1100, in: () => 'from { opacity: 0; filter: brightness(5) } 40% { opacity: 0.6; filter: brightness(3) } to { opacity: 1; filter: none }', out: () => to('opacity: 0; filter: brightness(5)'), ease: 'ease' },
  { value: 'sparkle', label: 'Sparkle', group: 'Glory', hint: 'Twinkles in', ms: 800, in: () => 'from { opacity: 0; filter: brightness(3) saturate(0) } 30% { opacity: 0.5; filter: brightness(2) } 50% { opacity: 0.3 } 70% { opacity: 0.9; filter: brightness(1.6) } to { opacity: 1; filter: none }', out: () => to('opacity: 0'), ease: 'linear' },
  { value: 'flash', label: 'Flash', group: 'Glory', hint: 'A bright flash', ms: 450, in: () => from('filter: brightness(6)'), ease: 'ease-out' },
  { value: 'prism', label: 'Prism', group: 'Glory', hint: 'Colours shift into place', ms: 800, in: () => from('opacity: 0; filter: hue-rotate(180deg) saturate(3)'), out: () => to('opacity: 0; filter: hue-rotate(-180deg) saturate(3)'), ease: 'ease' },
  { value: 'ripple', label: 'Ripple', group: 'Glory', hint: 'Spreads like a ripple on water', ms: 900, in: () => 'from { clip-path: circle(0% at 50% 50%); transform: scale(1.08); filter: blur(3px) } to { clip-path: circle(75% at 50% 50%); transform: none; filter: none }', ease: 'ease-out' },
];

export const TRANSITIONS = TRANSITION_FX.map(({ value, label, hint, group }) => ({ value, label, hint, group }));
export const transitionFx = (v: string | undefined) => TRANSITION_FX.find((t) => t.value === v) ?? TRANSITION_FX[1]!;

/** The CSS animation for one layer of a slide change (undefined = it doesn't move). */
export function transitionAnim(v: string, dir: 1 | -1, role: 'in' | 'out', ms?: number): string | undefined {
  const fx = transitionFx(v);
  if (!(role === 'in' ? fx.in : fx.out)) return undefined;
  const d = ms ?? fx.ms;
  return `ps-x-${fx.value}-${role}-${dir > 0 ? 'n' : 'p'} ${d}ms ${fx.ease ?? 'cubic-bezier(.2,.8,.2,1)'} both`;
}

// ------------------------------------------------------------------ word animations

interface TextFx { value: string; label: string; group: 'Basic' | 'Subtle' | 'Moderate' | 'Exciting' | 'Emphasis'; frames: string; ease?: string }

const fromT = (css: string) => `from { ${css} } to { opacity: 1; transform: none; filter: none; clip-path: none; letter-spacing: inherit }`;
export const TEXT_FX: TextFx[] = [
  { value: 'none', label: 'None', group: 'Basic', frames: '' },
  { value: 'appear', label: 'Appear', group: 'Basic', frames: fromT('opacity: 0') },
  { value: 'fade', label: 'Fade', group: 'Basic', frames: fromT('opacity: 0') },
  { value: 'fly', label: 'Fly In', group: 'Basic', frames: fromT('opacity: 0; transform: translate3d(0, 60%, 0)') },
  { value: 'float', label: 'Float In', group: 'Basic', frames: fromT('opacity: 0; transform: translate3d(0, 18%, 0)') },
  { value: 'rise', label: 'Rise Up', group: 'Basic', frames: fromT('opacity: 0; transform: translate3d(0, 40px, 0)') },
  { value: 'wipe', label: 'Wipe', group: 'Basic', frames: fromT('clip-path: inset(0 100% 0 0)') },
  { value: 'zoom', label: 'Zoom', group: 'Basic', frames: fromT('opacity: 0; transform: scale(0.6)') },
  { value: 'bounce', label: 'Bounce', group: 'Basic', frames: 'from { opacity: 0; transform: translate3d(0, -50%, 0) } 60% { opacity: 1 } to { opacity: 1; transform: none }' },
  { value: 'blur', label: 'Soft Focus', group: 'Basic', frames: fromT('opacity: 0; filter: blur(10px)') },

  { value: 'drop', label: 'Drop', group: 'Subtle', frames: fromT('opacity: 0; transform: translate3d(0, -40%, 0)') },
  { value: 'slide-left', label: 'Slide Left', group: 'Subtle', frames: fromT('opacity: 0; transform: translate3d(25%, 0, 0)') },
  { value: 'slide-right', label: 'Slide Right', group: 'Subtle', frames: fromT('opacity: 0; transform: translate3d(-25%, 0, 0)') },
  { value: 'float-down', label: 'Float Down', group: 'Subtle', frames: fromT('opacity: 0; transform: translate3d(0, -18%, 0)') },
  { value: 'wipe-down', label: 'Wipe Down', group: 'Subtle', frames: fromT('clip-path: inset(0 0 100% 0)') },
  { value: 'wipe-up', label: 'Wipe Up', group: 'Subtle', frames: fromT('clip-path: inset(100% 0 0 0)') },
  { value: 'wipe-left', label: 'Wipe Left', group: 'Subtle', frames: fromT('clip-path: inset(0 0 0 100%)') },
  { value: 'split', label: 'Split', group: 'Subtle', frames: fromT('clip-path: inset(0 50% 0 50%)') },
  { value: 'split-h', label: 'Split Across', group: 'Subtle', frames: fromT('clip-path: inset(50% 0 50% 0)') },
  { value: 'circle', label: 'Circle', group: 'Subtle', frames: 'from { clip-path: circle(0% at 50% 50%) } to { clip-path: circle(80% at 50% 50%) }' },
  { value: 'ascend', label: 'Ascend', group: 'Subtle', frames: fromT('opacity: 0; transform: translate3d(0, 30%, 0); filter: blur(6px)') },
  { value: 'focus', label: 'Focus', group: 'Subtle', frames: fromT('opacity: 0; transform: scale(1.25); filter: blur(14px)') },
  { value: 'typewriter', label: 'Typewriter', group: 'Subtle', frames: 'from { clip-path: inset(0 100% 0 0); animation-timing-function: steps(24, end) } to { clip-path: inset(0 0 0 0) }' },

  { value: 'grow', label: 'Grow', group: 'Moderate', frames: fromT('opacity: 0; transform: scale(0.2)') },
  { value: 'shrink', label: 'Zoom Down', group: 'Moderate', frames: fromT('opacity: 0; transform: scale(1.9)') },
  { value: 'expand', label: 'Expand', group: 'Moderate', frames: fromT('opacity: 0; letter-spacing: 0.6em') },
  { value: 'compress', label: 'Compress', group: 'Moderate', frames: fromT('opacity: 0; letter-spacing: -0.3em') },
  { value: 'unfold', label: 'Unfold', group: 'Moderate', frames: fromT('opacity: 0; transform: scaleY(0)') },
  { value: 'stretch', label: 'Stretch', group: 'Moderate', frames: fromT('opacity: 0; transform: scaleX(0)') },
  { value: 'swivel', label: 'Swivel', group: 'Moderate', frames: fromT('opacity: 0; transform: perspective(600px) rotateY(90deg)') },
  { value: 'flip', label: 'Flip', group: 'Moderate', frames: fromT('opacity: 0; transform: perspective(600px) rotateX(90deg)') },
  { value: 'skew', label: 'Lean In', group: 'Moderate', frames: fromT('opacity: 0; transform: translate3d(-20%, 0, 0) skewX(-25deg)') },
  { value: 'curve', label: 'Curve Up', group: 'Moderate', frames: fromT('opacity: 0; transform: translate3d(-15%, 40%, 0) rotate(-12deg)') },
  { value: 'back-in', label: 'Back In', group: 'Moderate', frames: 'from { opacity: 0; transform: translate3d(0, 60%, 0) scale(0.7) } 70% { opacity: 1; transform: translate3d(0, 0, 0) scale(0.7) } to { opacity: 1; transform: none }' },
  { value: 'glory', label: 'Glory', group: 'Moderate', frames: fromT('opacity: 0; filter: brightness(3) blur(8px)') },
  { value: 'colour', label: 'Colour Wave', group: 'Moderate', frames: fromT('opacity: 0; filter: hue-rotate(180deg) saturate(3)') },

  { value: 'spin', label: 'Spin', group: 'Exciting', frames: fromT('opacity: 0; transform: rotate(-360deg) scale(0.3)') },
  { value: 'pinwheel', label: 'Pinwheel', group: 'Exciting', frames: fromT('opacity: 0; transform: rotate(720deg) scale(0)') },
  { value: 'roll', label: 'Roll In', group: 'Exciting', frames: fromT('opacity: 0; transform: translate3d(-60%, 0, 0) rotate(-120deg)') },
  { value: 'boomerang', label: 'Boomerang', group: 'Exciting', frames: 'from { opacity: 0; transform: perspective(600px) translate3d(-60%, 0, 0) rotateY(-80deg) } 70% { opacity: 1; transform: perspective(600px) translate3d(6%, 0, 0) rotateY(10deg) } to { opacity: 1; transform: none }' },
  { value: 'light-speed', label: 'Light Speed', group: 'Exciting', frames: 'from { opacity: 0; transform: translate3d(70%, 0, 0) skewX(-30deg) } 60% { opacity: 1; transform: skewX(20deg) } 80% { transform: skewX(-5deg) } to { opacity: 1; transform: none }' },
  { value: 'elastic', label: 'Elastic', group: 'Exciting', frames: 'from { opacity: 0; transform: scale(0.3) } 40% { opacity: 1; transform: scale(1.15) } 60% { transform: scale(0.92) } 80% { transform: scale(1.04) } to { opacity: 1; transform: none }' },
  { value: 'rubber', label: 'Rubber Band', group: 'Exciting', frames: 'from { opacity: 0; transform: scale(1, 1) } 30% { opacity: 1; transform: scale(1.25, 0.75) } 40% { transform: scale(0.75, 1.25) } 50% { transform: scale(1.15, 0.85) } 65% { transform: scale(0.95, 1.05) } 75% { transform: scale(1.05, 0.95) } to { opacity: 1; transform: none }' },
  { value: 'drop-bounce', label: 'Drop Bounce', group: 'Exciting', frames: 'from { opacity: 0; transform: translate3d(0, -120%, 0) } 50% { opacity: 1; transform: translate3d(0, 0, 0) } 65% { transform: translate3d(0, -15%, 0) } 80% { transform: translate3d(0, 0, 0) } 90% { transform: translate3d(0, -4%, 0) } to { opacity: 1; transform: none }' },
  { value: 'glitch', label: 'Glitch', group: 'Exciting', frames: 'from { opacity: 0; transform: translate3d(-6%, 0, 0); filter: hue-rotate(90deg) } 20% { opacity: 1; transform: translate3d(5%, 0, 0); clip-path: inset(20% 0 40% 0) } 40% { transform: translate3d(-3%, 0, 0); clip-path: inset(60% 0 5% 0) } 60% { transform: translate3d(2%, 0, 0); clip-path: inset(0 0 0 0); filter: hue-rotate(-90deg) } to { opacity: 1; transform: none; filter: none }' },
  { value: 'flicker', label: 'Neon Flicker', group: 'Exciting', frames: 'from { opacity: 0 } 10% { opacity: 1 } 15% { opacity: 0.1 } 25% { opacity: 1 } 30% { opacity: 0.2 } 45% { opacity: 1 } 50% { opacity: 0.5 } to { opacity: 1 }', ease: 'linear' },

  { value: 'pulse', label: 'Pulse', group: 'Emphasis', frames: 'from { opacity: 0; transform: scale(0.9) } 50% { opacity: 1; transform: scale(1.08) } to { opacity: 1; transform: none }' },
  { value: 'heartbeat', label: 'Heartbeat', group: 'Emphasis', frames: 'from { opacity: 0; transform: scale(1) } 14% { opacity: 1; transform: scale(1.15) } 28% { transform: scale(1) } 42% { transform: scale(1.15) } 70% { transform: scale(1) } to { opacity: 1; transform: none }' },
  { value: 'tada', label: 'Ta-da', group: 'Emphasis', frames: 'from { opacity: 0; transform: scale(1) } 10% { opacity: 1; transform: scale(0.9) rotate(-3deg) } 30%, 50%, 70% { transform: scale(1.1) rotate(3deg) } 40%, 60%, 80% { transform: scale(1.1) rotate(-3deg) } to { opacity: 1; transform: none }' },
  { value: 'swing', label: 'Swing', group: 'Emphasis', frames: 'from { opacity: 0; transform-origin: top center; transform: rotate(0) } 20% { opacity: 1; transform: rotate(12deg) } 40% { transform: rotate(-8deg) } 60% { transform: rotate(5deg) } 80% { transform: rotate(-3deg) } to { opacity: 1; transform: none }' },
  { value: 'wobble', label: 'Wobble', group: 'Emphasis', frames: 'from { opacity: 0; transform: none } 15% { opacity: 1; transform: translate3d(-20%, 0, 0) rotate(-5deg) } 30% { transform: translate3d(15%, 0, 0) rotate(3deg) } 45% { transform: translate3d(-10%, 0, 0) rotate(-3deg) } 60% { transform: translate3d(6%, 0, 0) rotate(2deg) } 75% { transform: translate3d(-3%, 0, 0) rotate(-1deg) } to { opacity: 1; transform: none }' },
  { value: 'jello', label: 'Jello', group: 'Emphasis', frames: 'from { opacity: 0; transform: none } 20% { opacity: 1; transform: skew(-12deg, -12deg) } 40% { transform: skew(6deg, 6deg) } 60% { transform: skew(-3deg, -3deg) } 80% { transform: skew(1.5deg, 1.5deg) } to { opacity: 1; transform: none }' },
  { value: 'shake', label: 'Shake', group: 'Emphasis', frames: 'from { opacity: 0; transform: none } 10%, 30%, 50%, 70%, 90% { opacity: 1; transform: translate3d(-4%, 0, 0) } 20%, 40%, 60%, 80% { transform: translate3d(4%, 0, 0) } to { opacity: 1; transform: none }' },
  { value: 'shine', label: 'Shine', group: 'Emphasis', frames: 'from { opacity: 0; filter: brightness(1) } 40% { opacity: 1; filter: brightness(2.2) drop-shadow(0 0 12px rgba(255,255,255,.9)) } to { opacity: 1; filter: none }' },
];

/** Timing curve for a word animation. */
export function textFxEase(v: string): string {
  const fx = TEXT_FX.find((x) => x.value === v);
  if (fx?.ease) return fx.ease;
  if (v === 'bounce') return 'cubic-bezier(.34,1.56,.64,1)';
  return fx && (fx.group === 'Emphasis' || fx.frames.includes('%')) ? 'ease-out' : 'cubic-bezier(.2,.8,.2,1)';
}

export const TEXT_ANIMS = TEXT_FX.map(({ value, label, group }) => ({ value, label, group }));

// ------------------------------------------------------------------ keyframes, added to the page once

let added = false;
export function ensureFxCss() {
  if (added || typeof document === 'undefined') return;
  added = true;
  const css: string[] = [];
  for (const fx of TRANSITION_FX)
    for (const [d, s] of [['n', 1], ['p', -1]] as const) {
      if (fx.in) css.push(`@keyframes ps-x-${fx.value}-in-${d} { ${fx.in(s)} }`);
      if (fx.out) css.push(`@keyframes ps-x-${fx.value}-out-${d} { ${fx.out(s)} }`);
    }
  for (const fx of TEXT_FX) if (fx.frames) css.push(`@keyframes ps-t-${fx.value} { ${fx.frames} }`);
  const el = document.createElement('style');
  el.id = 'ps-fx';
  el.textContent = css.join('\n');
  document.head.appendChild(el);
}
ensureFxCss();
