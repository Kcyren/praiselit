/** App updates: the service worker downloads a new version in the background; we ask before switching. */
import { create } from 'zustand';
import { registerSW } from 'virtual:pwa-register';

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
