/** "Install the app" support: Android/desktop native prompt, iPhone instructions, installed detection. */
import { IS_APP } from './platform';
import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Platform = 'ios' | 'android' | 'desktop';

export function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

export function isInstalled(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iOS only allows "Add to Home Screen" from Safari. */
export function isIosNonSafari(): boolean {
  return detectPlatform() === 'ios' && /CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|Messenger/i.test(navigator.userAgent);
}

interface InstallState {
  deferred: BeforeInstallPromptEvent | null;
  installed: boolean;
  promptInstall: () => Promise<boolean>;
}

export const useInstall = create<InstallState>()((set, get) => ({
  deferred: null,
  installed: IS_APP || (typeof window !== 'undefined' && isInstalled()),
  promptInstall: async () => {
    const e = get().deferred;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    set({ deferred: null, installed: outcome === 'accepted' });
    return outcome === 'accepted';
  },
}));

// Chrome/Edge/Samsung Internet fire this when the app can be installed.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  useInstall.setState({ deferred: e as BeforeInstallPromptEvent });
});
window.addEventListener('appinstalled', () => useInstall.setState({ installed: true, deferred: null }));
