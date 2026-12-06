/**
 * Back always has somewhere to go.
 *
 * When Psalter opens straight onto an inner screen (a scanned join QR or a shared link opening /live/1234,
 * or the app reopening where it was), there is no earlier page, so the phone's back button or back swipe
 * would close the app or the tab. This puts the screen's parent behind it in the history before the
 * router starts: /live/1234 → /live, /song/abc/edit → /song/abc, /lineups/x → /lineups, /library → /.
 */
import { IS_APP } from './platform';

function parentOf(path: string): string | null {
  if (path === '/' || path === '') return null;
  // /live/join#… is only a hop to /live/<code>; its parent is the join screen.
  if (path.startsWith('/live/')) return '/live';
  const parts = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (parts.length <= 1) return '/';
  return '/' + parts.slice(0, -1).join('/');
}

export function seedBackStack() {
  if (typeof window === 'undefined') return;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  // Only when this is the first page of the tab or app: a normal browser history is left alone.
  if (!IS_APP && !standalone && history.length > 1) return;
  // Already seeded (a reload keeps the history and its state).
  if (history.state && (history.state as { idx?: number }).idx) return;
  const parent = parentOf(location.pathname);
  if (!parent) return;
  const here = location.pathname + location.search + location.hash;
  history.replaceState(null, '', parent);
  history.pushState(null, '', here);
}
