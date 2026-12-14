/**
 * Back always has somewhere to go.
 *
 * When Psalter opens straight onto an inner screen (a scanned join QR or a shared link opening /live/1234,
 * or the app reopening where it was), there is no earlier page, so the phone's back button or back swipe
 * would close the app or the tab. This puts the screen's parent behind it in the history before the
 * router starts: /live/1234 → /live, /song/abc/edit → /song/abc, /lineups/x → /lineups, /library → /.
 */
import { useEffect, useRef } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { IS_APP, IS_DESKTOP_APP } from './platform';

function parentOf(path: string): string | null {
  if (path === '/' || path === '') return null;
  // /live/join#… is only a hop to /live/<code>; its parent is the join screen.
  if (path.startsWith('/live/')) return '/live';
  if (path === '/announcements/play') return '/announcements';
  const parts = path.replace(/\/+$/, '').split('/').filter(Boolean);
  // Screens whose "folder" isn't a screen of its own.
  if (parts[0] === 'present' && parts[1]) return `/lineups/${parts[1]}`;
  if (parts[0] === 'song' && parts.length === 2) return '/library';
  if (parts[0] === 'guide') return '/';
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

/** True when there is an earlier Psalter screen in this tab / app to go back to. */
function canGoBackInApp(): boolean {
  return ((history.state as { idx?: number } | null)?.idx ?? 0) > 0;
}

/** Back to the previous screen, or to `fallback` when there is none (never out of the app). */
export function goBack(nav: NavigateFunction, fallback: string) {
  if (canGoBackInApp()) nav(-1);
  else nav(fallback, { replace: true });
}

/**
 * Phones, tablets and the Android app show a full-screen page (slideshow, projector view) in place:
 * a separate window there can't be closed by the page, and back would leave the app.
 */
export function opensInPlace(): boolean {
  if (IS_DESKTOP_APP) return false;
  if (IS_APP) return true;
  const touch = window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia?.('(any-pointer: fine)').matches;
  return touch || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/** Open a full-screen page: its own window on a computer, in place on a phone. */
export function openFullPage(nav: NavigateFunction, path: string, windowName: string) {
  if (opensInPlace() || !window.open(path, windowName, 'popup')) nav(path);
}

/**
 * Close a full-screen page: close its window when it is one, otherwise go back.
 * If the browser won't close the window (it often won't on phones), go back anyway.
 */
export function closeFullPage(nav: NavigateFunction, fallback: string) {
  if (window.opener && window.opener !== window) {
    window.close();
    setTimeout(() => {
      if (!window.closed) goBack(nav, fallback);
    }, 250);
  } else goBack(nav, fallback);
}

// ------------------------------------------------------------------ back closes the open pop-up first

/** Close handlers of the open pop-ups (sheets, pickers, editors, clean mode), newest last. */
const closers: { current: () => void }[] = [];

/**
 * Android back button / back swipe: close the top pop-up instead of leaving the screen.
 * The Android app calls this before going back; it returns true when it closed something.
 */
export function closeTopPopup(): boolean {
  const top = closers.pop();
  if (!top) return false;
  top.current();
  return true;
}
if (typeof window !== 'undefined') (window as unknown as { __psalterBack?: () => boolean }).__psalterBack = closeTopPopup;

/**
 * Only slides show: one back does nothing (an accidental touch during the service), two quick ones
 * close it. Nothing pops up on the screen people see.
 */
export function useDoubleBack(onClose: () => void, active = true) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    let last = 0;
    const entry = {
      current: () => {
        if (Date.now() - last < 2000) return ref.current();
        last = Date.now();
        closers.push(entry); // stay on top, waiting for the second back
      },
    };
    closers.push(entry);
    return () => {
      const i = closers.indexOf(entry);
      if (i >= 0) closers.splice(i, 1);
    };
  }, [active]);
}

/** While `active`, the phone's back closes this pop-up (calls `onClose`) before it leaves the screen. */
export function useBackCloses(onClose: () => void, active = true) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    const entry = { current: () => ref.current() };
    closers.push(entry);
    return () => {
      const i = closers.indexOf(entry);
      if (i >= 0) closers.splice(i, 1);
    };
  }, [active]);
}
