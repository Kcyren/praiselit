import { useCallback, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';

export interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'warn';
}

/** Short notices during a live session ("Musician joined", "Connected to the leader"). */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = next.current++;
    setToasts((l) => [...l.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((l) => l.filter((t) => t.id !== id)), 4500);
  }, []);
  return { toasts, push };
}

/** Shown above everything, sheets included, so the leader sees it while pairing. */
export function Toasts({ toasts: all, compact = false }: { toasts: Toast[]; /** Only the newest, over the title: never over the leader's buttons. */ compact?: boolean }) {
  const toasts = compact ? all.slice(-1) : all;
  if (!toasts.length) return null;
  return (
    <div className={`fixed ${compact ? 'top-1.5' : 'top-3'} inset-x-0 z-[110] flex flex-col items-center gap-2 px-3 pointer-events-none`} role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id}
          className={`max-w-md w-auto rounded-2xl ${compact ? 'px-3 py-2 leading-tight' : 'px-4 py-3'} shadow-2xl text-sm font-semibold flex items-center gap-2 ${t.tone === 'ok' ? 'bg-ok text-white' : 'bg-praise text-white'}`}
          style={{ animation: 'toast-in .25s ease both' }}>
          {t.tone === 'ok' ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertTriangle size={18} className="shrink-0" />}
          {t.text}
        </div>
      ))}
      <style>{'@keyframes toast-in{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}'}</style>
    </div>
  );
}
