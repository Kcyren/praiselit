/**
 * Keeps every open window of the app on this device in step (editor, live page, projector window).
 * When one window saves a lineup, the slide style or a song, the others read it again.
 */
export type SyncMsg = { what: 'lineup'; id: string } | { what: 'style' } | { what: 'songs' };

const ch = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('psalter-data');
const subs = new Set<(m: SyncMsg) => void>();
if (ch) ch.onmessage = (e: MessageEvent<SyncMsg>) => subs.forEach((f) => f(e.data));

/** Tell the other windows something was saved. */
export const tellOthers = (m: SyncMsg): void => ch?.postMessage(m);

/** Called when another window saved something. Returns the unsubscribe function. */
export function onOthers(f: (m: SyncMsg) => void): () => void {
  subs.add(f);
  return () => void subs.delete(f);
}
