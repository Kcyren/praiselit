import { Link, useNavigate } from 'react-router-dom';
import { goBack } from '../lib/backStack';
import { ArrowLeft, Heart } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SongRecord } from '@psalter/core';
import { useUserData } from '../lib/userdata';
import { useSettings, type TextSize } from '../lib/settings';

export function PageHeader({
  title,
  subtitle,
  back,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: boolean | string | (() => void);
  actions?: ReactNode;
}) {
  const nav = useNavigate();
  return (
    <header className="px-4 md:px-8 pt-4 sm:pt-6 md:pt-10 pb-3 sm:pb-4 flex flex-wrap items-start gap-x-3 gap-y-2">
      {back && (
        <button
          className="icon-btn -ml-2 shrink-0"
          aria-label="Back"
          onClick={() => (typeof back === 'function' ? back() : typeof back === 'string' ? nav(back) : goBack(nav, '/'))}
        >
          <ArrowLeft size={22} />
        </button>
      )}
      <div className="flex-1 min-w-[11rem]">
        <h1 className="font-serif text-xl sm:text-2xl md:text-3xl font-semibold leading-tight truncate">{title}</h1>
        {subtitle && <p className="text-sm sm:text-base text-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1 ml-auto max-w-full">{actions}</div>}
    </header>
  );
}

export function TypeBadge({ type }: { type: SongRecord['type'] }) {
  return (
    <span
      className={`pill ${type === 'praise' ? 'bg-praise/15 text-praise' : 'bg-worship/15 text-worship'}`}
    >
      {type === 'praise' ? 'Praise' : 'Worship'}
    </span>
  );
}

export function KeyPill({ k, className = '' }: { k: string; className?: string }) {
  return <span className={`pill bg-raised text-ink font-mono ${className}`}>{k}</span>;
}

export function SongRow({
  song,
  hint,
  right,
  to,
}: {
  song: SongRecord;
  hint?: ReactNode;
  right?: ReactNode;
  to?: string;
}) {
  const fav = useUserData((s) => s.favorites.has(song.id));
  return (
    <Link
      to={to ?? `/song/${song.id}`}
      className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-raised/70 active:bg-raised transition"
    >
      <div
        className="h-11 w-11 shrink-0 rounded-xl grid place-items-center font-serif text-lg font-semibold text-white"
        style={{
          background: `linear-gradient(145deg, rgb(var(--${song.type}) / 0.8), rgb(var(--${song.type})))`,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,.3), 0 6px 14px -6px rgb(var(--${song.type}) / .7)`,
        }}
        aria-hidden
      >
        {song.title.replace(/^[^A-Za-z]+/, '').charAt(0)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium truncate">{song.title}</span>
          {fav && <Heart size={14} className="text-accent fill-accent shrink-0" />}
          {song.source === 'mine' && <span className="pill bg-accent/15 text-accent">Mine</span>}
        </div>
        <div className="text-sm text-muted truncate">{hint ?? song.artist}</div>
      </div>
      {right ?? (
        <div className="flex items-center gap-2 shrink-0">
          <KeyPill k={song.key} />
          <TypeBadge type={song.type} />
        </div>
      )}
    </Link>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-16">
      <div className="h-16 w-16 rounded-2xl bg-raised grid place-items-center text-accent mb-4">{icon}</div>
      <h3 className="font-serif text-xl font-semibold">{title}</h3>
      {body && <p className="text-muted mt-2 max-w-sm">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 rounded-full transition ${checked ? 'bg-accent' : 'bg-line'}`}
    >
      <span
        className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-6' : 'left-1'}`}
      />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  full = false,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  /** Stretch to the field's width with equal-width choices (form fields). */
  full?: boolean;
}) {
  return (
    <div className={`${full ? 'flex w-full h-12 items-stretch' : 'inline-flex max-w-full overflow-x-auto no-scrollbar'} p-1 rounded-xl bg-raised`}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`${full ? 'flex-1 min-w-0 px-2' : size === 'sm' ? 'h-8 px-2.5 text-sm' : 'h-9 px-3.5'} whitespace-nowrap rounded-lg font-medium transition ${
            value === o.value ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Small / Medium / Large text for the whole app. Each "A" is drawn at its own size so the choice is visible. */
export function TextSizePicker({ className = '' }: { className?: string }) {
  const textSize = useSettings((s) => s.textSize ?? 'medium');
  const set = useSettings((s) => s.set);
  const opts: { value: TextSize; label: string; px: number }[] = [
    { value: 'small', label: 'Small', px: 12 },
    { value: 'medium', label: 'Medium', px: 15 },
    { value: 'large', label: 'Large', px: 18 },
  ];
  return (
    <div role="radiogroup" aria-label="Text size" className={`inline-flex p-1 rounded-xl bg-raised ${className}`}>
      {opts.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={textSize === o.value}
          aria-label={o.label}
          title={o.label}
          onClick={() => set({ textSize: o.value })}
          className={`flex-1 min-w-[3.25rem] h-10 px-2 rounded-lg flex flex-col items-center justify-center leading-none transition ${
            textSize === o.value ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'
          }`}
        >
          <span className="font-serif font-semibold" style={{ fontSize: o.px }}>A</span>
          <span className="text-[0.625rem] font-medium mt-0.5">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** An icon button that always shows a short word under (phones) or beside (wider) the icon. */
export function IconLabel({ icon, label, title, onClick, to, disabled, className = '' }: {
  icon: ReactNode;
  label: string;
  title?: string;
  onClick?: () => void;
  to?: string;
  disabled?: boolean;
  className?: string;
}) {
  const cls = `inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 min-w-[3rem] h-12 sm:h-10 px-2 sm:px-3 rounded-xl text-[0.6875rem] sm:text-sm font-medium text-muted hover:text-ink hover:bg-raised transition disabled:opacity-40 ${className}`;
  if (to) return <Link to={to} className={cls} title={title}>{icon}<span className="leading-none">{label}</span></Link>;
  return <button type="button" className={cls} title={title} onClick={onClick} disabled={disabled}>{icon}<span className="leading-none">{label}</span></button>;
}
