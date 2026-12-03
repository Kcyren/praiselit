import { useState, type ReactNode } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { useSettings } from '../lib/settings';

/**
 * A small, friendly tip card. Dismissed tips stay hidden (per device);
 * Settings → "Show tips again" brings them all back.
 */
export function Tip({ id, title, children, className = '' }: { id: string; title: string; children: ReactNode; className?: string }) {
  const hidden = useSettings((s) => !s.showTips || s.dismissedTips.includes(id));
  const dismiss = useSettings((s) => s.dismissTip);
  const [closing, setClosing] = useState(false);
  if (hidden) return null;
  return (
    <aside
      role="note"
      className={`no-print relative card border-l-4 border-l-accent p-4 pr-11 transition-all duration-200 ${closing ? 'opacity-0 -translate-y-1' : 'opacity-100'} ${className}`}
    >
      <div className="flex gap-3">
        <div className="h-8 w-8 shrink-0 icon-tile">
          <Lightbulb size={17} />
        </div>
        <div className="text-sm leading-relaxed">
          <div className="font-semibold mb-0.5">{title}</div>
          <div className="text-ink/80">{children}</div>
        </div>
      </div>
      <button
        className="absolute top-2.5 right-2.5 h-8 w-8 rounded-lg grid place-items-center text-muted hover:text-ink hover:bg-raised"
        aria-label="Hide this tip"
        onClick={() => {
          setClosing(true);
          setTimeout(() => dismiss(id), 180);
        }}
      >
        <X size={16} />
      </button>
    </aside>
  );
}
