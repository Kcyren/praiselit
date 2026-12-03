import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SongRecord } from '@psalter/core';
import { useUserData } from '../lib/userdata';

export function PageHeader({
  title,
  subtitle,
  back,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: boolean | string;
  actions?: ReactNode;
}) {
  const nav = useNavigate();
  return (
    <header className="px-4 md:px-8 pt-6 md:pt-10 pb-4 flex items-start gap-3">
      {back && (
        <button
          className="icon-btn -ml-2 shrink-0"
          aria-label="Back"
          onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}
        >
          <ArrowLeft size={22} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="font-serif text-2xl md:text-3xl font-semibold truncate">{title}</h1>
        {subtitle && <p className="text-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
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
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex p-1 rounded-xl bg-raised max-w-full overflow-x-auto no-scrollbar">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`${size === 'sm' ? 'h-8 px-2.5 text-sm' : 'h-9 px-3.5'} whitespace-nowrap rounded-lg font-medium transition ${
            value === o.value ? 'bg-surface text-ink shadow-card' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
