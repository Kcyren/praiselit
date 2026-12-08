/**
 * Where this copy of Psalter is running.
 *
 * The same code ships three ways:
 *  - the website (Vercel), and the PWA installed from it;
 *  - the Android app (Capacitor): the whole app is inside the APK, so it keeps working even if the website is gone;
 *  - the Windows app (Electron): same, as an .exe.
 * One build serves all three (and the laptop hub serves that same build to phones), so it's detected at
 * run time: the Windows app loads pages from app://psalter, and the Android app injects window.Capacitor.
 * VITE_APP_SHELL ('android' | 'desktop') can still force it at build time.
 */
export type AppShell = 'android' | 'desktop' | null;

function detectShell(): AppShell {
  const forced = import.meta.env.VITE_APP_SHELL as string | undefined;
  if (forced === 'android' || forced === 'desktop') return forced;
  if (typeof window === 'undefined') return null;
  if (location.protocol === 'app:') return 'desktop';
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return 'android';
  return null;
}

export const APP_SHELL: AppShell = detectShell();

/** The Windows app: it runs the church laptop hub itself (no separate download, no Node.js install). */
export const IS_DESKTOP_APP = APP_SHELL === 'desktop';

/** The Android app: it can run the hub itself (a tablet or phone as the meeting point). */
export const IS_ANDROID_APP = APP_SHELL === 'android';

/** True inside the downloaded Android / Windows app. */
export const IS_APP = APP_SHELL !== null;

/** The public website, used for links other people open (live join links, share links, QR codes). */
export const PUBLIC_URL = ((import.meta.env.VITE_PUBLIC_URL as string | undefined) || 'https://psalter-eosin.vercel.app').replace(/\/$/, '');

/** Where the downloadable apps live. GitHub keeps them even if the website stops working. */
/** The README's Download section: newest Android + Windows files, with how to install them. */
export const DOWNLOADS_URL = 'https://github.com/Kcyren/praiselit#download';

/**
 * Base address for links that someone else will open. Inside the apps the page address is
 * local to this device (https://localhost, app://psalter), so links point at the public website instead.
 */
export function webOrigin(): string {
  if (IS_APP || !/^https?:$/.test(location.protocol)) return PUBLIC_URL;
  return location.origin;
}
