import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { loopPicks, useLoopSignature, type LoopPick } from '../lib/welcomeDeck';
import { DEFAULT_STYLE, type SlideStyle } from '../lib/sets';
import { SlideView } from './SlideView';

/**
 * The Welcome loop's slides, to add one (or all) to a lineup as a section of its own.
 * `style` is the lineup's look, for slides that have no look of their own (announcements).
 */
export function WelcomePicks({ onPick, style = DEFAULT_STYLE }: { onPick: (picks: LoopPick[]) => void; style?: SlideStyle }) {
  const sig = useLoopSignature();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const picks = useMemo(() => loopPicks(), [sig]);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="section-title flex-1">Welcome loop slides</div>
        <Link to="/announcements" className="text-sm text-accent font-medium">Manage</Link>
      </div>
      {picks.length === 0 ? (
        <p className="text-sm text-muted">No Welcome loop slides yet. Make them in Welcome loop, then add any of them here.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="list" aria-label="Welcome loop slides">
            {picks.map((p) => (
              <button key={p.key} type="button" role="listitem" className="rounded-xl bg-raised hover:ring-2 hover:ring-accent/60 p-1.5 text-left transition" onClick={() => onPick([p])} title={`Add “${p.name}” to this lineup`}>
                <div className="rounded-md overflow-hidden pointer-events-none">
                  <SlideView slide={p.look?.deck ?? p.item.slides?.[0] ?? { kind: 'note', title: p.item.title, lines: (p.item.text ?? '').split('\n').filter(Boolean), itemIndex: 0 }} style={p.look?.style ?? style} />
                </div>
                <div className="text-sm font-semibold truncate mt-1">{p.name}</div>
                <div className="text-[0.6875rem] text-muted truncate">{p.sub}</div>
              </button>
            ))}
          </div>
          {picks.length > 1 && (
            <button type="button" className="btn-soft w-full" onClick={() => onPick(picks)}><Plus size={16} /> Add all {picks.length} Welcome loop slides</button>
          )}
        </>
      )}
    </div>
  );
}
