/** Per-device settings & per-song preferences (localStorage, survives offline). */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'system' | 'dark' | 'light' | 'stage' | 'bonfire';
export type ChordMode = 'chords' | 'nashville' | 'lyrics';
export type LyricFont = 'serif' | 'sans' | 'mono';
/** Size of all text and controls across the app (song lyrics keep their own size). */
export type TextSize = 'small' | 'medium' | 'large';

export interface SongPrefs {
  transpose: number;
}

interface SettingsState {
  theme: Theme;
  textSize: TextSize;
  fontSize: number;
  lyricFont: LyricFont;
  chordMode: ChordMode;
  showSectionLabels: boolean;
  keepAwake: boolean;
  /** Beats per lyric line for BPM auto-scroll. */
  beatsPerLine: number;
  onboarded: boolean;
  /** User acknowledged they are responsible for rights to songs they add. */
  rightsAcknowledged: boolean;
  role: 'musician' | 'leader' | 'media' | 'member';
  songPrefs: Record<string, SongPrefs>;
  /** Helpful tip cards across the app. */
  showTips: boolean;
  dismissedTips: string[];
  set: (patch: Partial<Omit<SettingsState, 'set' | 'setSongPref' | 'dismissTip'>>) => void;
  setSongPref: (songId: string, patch: Partial<SongPrefs>) => void;
  dismissTip: (id: string) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      textSize: 'medium',
      fontSize: 20,
      lyricFont: 'serif',
      chordMode: 'chords',
      showSectionLabels: true,
      keepAwake: true,
      beatsPerLine: 8,
      onboarded: false,
      rightsAcknowledged: false,
      role: 'musician',
      songPrefs: {},
      showTips: true,
      dismissedTips: [],
      set: (patch) => set(patch),
      dismissTip: (id) => set((s) => ({ dismissedTips: s.dismissedTips.includes(id) ? s.dismissedTips : [...s.dismissedTips, id] })),
      setSongPref: (songId, patch) =>
        set((s) => ({
          songPrefs: { ...s.songPrefs, [songId]: { transpose: 0, ...s.songPrefs[songId], ...patch } },
        })),
    }),
    { name: 'psalter-settings' },
  ),
);

export function resolvedTheme(theme: Theme): Exclude<Theme, 'system'> {
  if (theme !== 'system') return theme;
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export const FONT_CLASS: Record<LyricFont, string> = {
  serif: 'font-serif',
  sans: 'font-sans',
  mono: 'font-mono',
};
