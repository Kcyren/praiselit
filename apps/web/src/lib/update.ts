/** App updates: the service worker downloads a new version in the background; we ask before switching. */
import { create } from 'zustand';
import { registerSW } from 'virtual:pwa-register';
import { IS_APP } from './platform';

interface UpdateState {
  available: boolean;
  offlineReady: boolean;
  apply: () => void;
  dismiss: () => void;
}

let updateSW: ((reload?: boolean) => Promise<void>) | null = null;

export const useUpdate = create<UpdateState>()((set) => ({
  available: false,
  offlineReady: false,
  apply: () => void updateSW?.(true),
  dismiss: () => set({ available: false, offlineReady: false }),
}));

export function startUpdates(): void {
  // The Android / Windows apps carry their own files; a new version is a new download (Install page).
  if (IS_APP || !/^https?:$/.test(location.protocol)) return;
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => useUpdate.setState({ available: true }),
    onOfflineReady: () => useUpdate.setState({ offlineReady: true }),
    // Check for a new version every hour while the app stays open (e.g. on a stage laptop).
    onRegisteredSW: (_url, reg) => {
      if (reg) setInterval(() => void reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });
}
