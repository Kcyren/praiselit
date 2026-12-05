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
          `popup,left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`,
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

/** Device type, to show the connection options that fit. */
export function deviceKind(): 'android' | 'iphone' | 'laptop' {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
  return 'laptop';
}
