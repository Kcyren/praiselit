import { Moon, Sun } from 'lucide-react';
import { resolvedTheme, useSettings } from '../lib/settings';

/** One-tap light/dark switch (Stage & Bonfire themes stay available in Settings). */
export function ThemeToggle({ withLabel = false, className = '' }: { withLabel?: boolean; className?: string }) {
  const theme = useSettings((s) => s.theme);
  const set = useSettings((s) => s.set);
  const isLight = ['light', 'bonfire'].includes(resolvedTheme(theme));
  return (
    <button
      onClick={() => set({ theme: isLight ? 'dark' : 'light' })}
      className={`${withLabel ? 'flex items-center gap-3 h-11 px-3 rounded-xl font-medium text-muted hover:text-ink hover:bg-raised w-full' : 'icon-btn'} ${className}`}
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      title={isLight ? 'Dark mode' : 'Light mode'}
    >
      <span className="relative h-5 w-5 grid place-items-center">
        <Sun size={withLabel ? 20 : 21} className={`absolute transition-all duration-300 ${isLight ? 'opacity-0 rotate-90 scale-50' : 'opacity-100'}`} />
        <Moon size={withLabel ? 20 : 21} className={`absolute transition-all duration-300 ${isLight ? 'opacity-100' : 'opacity-0 -rotate-90 scale-50'}`} />
      </span>
      {withLabel && (isLight ? 'Dark mode' : 'Light mode')}
    </button>
  );
}
