import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

/** A small ⓘ button that explains a control in plain words. Tap to open, tap anywhere to close. */
export function InfoDot({ children, label = 'What is this?', className = '' }: { children: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <span ref={ref} className={`relative inline-flex align-middle ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className={`h-5 w-5 rounded-full grid place-items-center transition ${open ? 'bg-accent text-accent-ink' : 'text-muted hover:text-accent'}`}
      >
        <Info size={15} />
      </button>
      {open && (
        <span role="tooltip" className="absolute z-50 top-6 left-1/2 -translate-x-1/2 w-64 card p-3 text-xs font-normal normal-case tracking-normal text-left text-ink leading-relaxed shadow-lift">
          {children}
        </span>
      )}
    </span>
  );
}
