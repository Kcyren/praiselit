import { useEffect, useState } from 'react';
import { opensInPlace } from '../lib/backStack';

/** When only the slides show: how to leave, for 3 seconds. After that nothing pops up by itself. */
export function SlidesHint({ move = true }: { move?: boolean }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setOn(false), 3000);
    return () => clearTimeout(t);
  }, []);
  if (!on) return null;
  return (
    <div className="absolute top-3 inset-x-0 px-4 text-center text-white/70 text-xs pointer-events-none" role="status">
      {move && (opensInPlace() ? 'Swipe or tap the sides to move · ' : '< > move · B black · ')}
      {opensInPlace() ? 'Back twice closes · press and hold for buttons' : 'Esc closes'}
    </div>
  );
}
