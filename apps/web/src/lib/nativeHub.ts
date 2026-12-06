/**
 * Tablet / phone as the hub (Android app only).
 *
 * The Android app has a small server built in (mobile/native/HubServer.java): the same job as the
 * laptop hub (tools/psalter-hub/hub.mjs). It serves Psalter to phones on the same hotspot / Wi-Fi at
 * http://<tablet-ip>:8090 and relays the live slides. No internet needed.
 */
import { IS_ANDROID_APP } from './platform';

export interface NativeHub {
  running: boolean;
  ips: string[];
  port: number;
}

type Cap = {
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: Record<string, Record<string, (o?: object) => Promise<NativeHub>> | undefined>;
  nativePromise?: (plugin: string, method: string, o?: object) => Promise<NativeHub>;
};

const KEY = 'psalter-tablet-hub';

function cap(): Cap | null {
  if (!IS_ANDROID_APP) return null;
  return (window as unknown as { Capacitor?: Cap }).Capacitor ?? null;
}

/** This Android app has the hub built in (older app versions don't). */
export function canBeHub(): boolean {
  const c = cap();
  return !!c && (c.isPluginAvailable ? c.isPluginAvailable('PsalterHub') : !!c.Plugins?.PsalterHub);
}

function call(method: 'start' | 'stop' | 'status'): Promise<NativeHub> {
  const c = cap();
  const p = c?.Plugins?.PsalterHub;
  if (p?.[method]) return p[method]!({});
  if (c?.nativePromise) return c.nativePromise('PsalterHub', method, {});
  return Promise.reject(new Error('This app version has no hub. Update the app.'));
}

/** The person switched "This tablet is the hub" on (remembered, so it starts again with the app). */
export const tabletHubWanted = () => IS_ANDROID_APP && localStorage.getItem(KEY) === '1';

export async function startTabletHub(): Promise<NativeHub> {
  const r = await call('start');
  localStorage.setItem(KEY, '1');
  return r;
}

export async function stopTabletHub(): Promise<void> {
  localStorage.removeItem(KEY);
  try {
    await call('stop');
  } catch {
    /* not running */
  }
}

export function tabletHubStatus(): Promise<NativeHub | null> {
  return canBeHub() ? call('status').catch(() => null) : Promise.resolve(null);
}

/** On app start: bring the hub back if it was on. */
export function resumeTabletHub(): void {
  if (tabletHubWanted() && canBeHub()) void call('start').catch(() => {});
}
