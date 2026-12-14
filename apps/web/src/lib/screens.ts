/**
 * Putting slides on another screen (projector, 2nd monitor, the screen TranScreen shares).
 * Chrome / Edge on laptops can place a window on a chosen screen (Window Management API);
 * elsewhere a normal window opens that you drag over and make full screen (F11).
 */

interface ScreenDetailed {
  isPrimary: boolean;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  label?: string;
}
interface ScreenDetails {
  screens: ScreenDetailed[];
  currentScreen: ScreenDetailed;
}
type WithScreens = Window & { getScreenDetails?: () => Promise<ScreenDetails> };

export function canPlaceWindows(): boolean {
  return typeof (window as WithScreens).getScreenDetails === 'function';
}

/** True when the computer has more than one screen (or null when the browser can't tell). */
export function hasSecondScreen(): boolean | null {
  const ext = (screen as Screen & { isExtended?: boolean }).isExtended;
  return typeof ext === 'boolean' ? ext : null;
}

export type OpenResult = 'second-screen' | 'window' | 'blocked';

/**
 * Open `url` as a slides window: on the other screen when there is one (asks permission once),
 * otherwise a normal window. `name` keeps one window per purpose (re-uses it when open).
 */
export async function openOnSecondScreen(url: string, name: string): Promise<OpenResult> {
  const w = window as WithScreens;
  if (w.getScreenDetails && hasSecondScreen() !== false) {
    try {
      const d = await w.getScreenDetails();
      const other = d.screens.find((s) => s !== d.currentScreen) ?? d.screens.find((s) => !s.isPrimary);
      if (other) {
        const win = window.open(
          url,
          name,
          `popup,left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight},fullscreen`,
        );
        if (!win) return 'blocked';
        return 'second-screen';
      }
    } catch {
      /* permission refused: fall back to a normal window */
    }
  }
  const win = window.open(url, name, 'popup,width=1280,height=720');
  return win ? 'window' : 'blocked';
}

/**
 * The projector window: only the slides, following the leader. It is a window of its own, so it can be
 * picked in a screen share. With `key` (the leader and helpers) its keys move the slides too.
 * Returns what to tell the person.
 */
export async function openProjector(code: string, key?: string): Promise<{ result: OpenResult; say: string }> {
  const url = `${location.origin}/live/${code}?role=display&win=1${key ? `&key=${encodeURIComponent(key)}` : ''}`;
  const result = await openOnSecondScreen(url, 'psalter-display');
  const keys = key ? 'Keys: < > move the slides, B black screen, Esc closes it.' : 'B = black screen, Esc closes it.';
  return {
    result,
    say: result === 'second-screen' ? `Projector opened on the other screen. ${keys}`
      : result === 'window' ? `Projector window opened. Choose it in your screen share, or press F in it for full screen. ${keys}`
        : 'The projector window was blocked: allow pop-ups for Psalter and try again.',
  };
}

/** Device type, to show the connection options that fit. */
export function deviceKind(): 'android' | 'iphone' | 'laptop' {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
  return 'laptop';
}
