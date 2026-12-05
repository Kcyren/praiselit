import { useState, type ReactNode } from 'react';
import { HelpCircle, Lightbulb, X } from 'lucide-react';
import { useSettings } from '../lib/settings';

/**
 * A small, friendly tip card. Dismissed tips stay hidden (per device), but leave a small
 * "? title" link behind, so help is always one tap away, even with tips turned off.
 * Settings → Help & tips brings them all back.
 */
export function Tip({ id, title, children, className = '' }: { id: string; title: string; children: ReactNode; className?: string }) {
  const hidden = useSettings((s) => !s.showTips || s.dismissedTips.includes(id));
  const dismiss = useSettings((s) => s.dismissTip);
  const [closing, setClosing] = useState(false);
  const [peek, setPeek] = useState(false);
  if (hidden && !peek) {
    return (
      <button className={`no-print inline-flex items-center gap-1.5 text-xs text-muted hover:text-accent ${className}`} onClick={() => setPeek(true)}>
        <HelpCircle size={14} /> {title}
      </button>
    );
  }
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
        className="absolute top-2.5 right-2.5 h-8 px-2 rounded-lg flex items-center gap-1 text-xs text-muted hover:text-ink hover:bg-raised"
        aria-label="Hide this tip"
        onClick={() => {
          if (peek) return setPeek(false);
          setClosing(true);
          setTimeout(() => dismiss(id), 180);
        }}
      >
        <X size={15} /> <span className="hidden sm:inline">Got it</span>
      </button>
    </aside>
  );
}
