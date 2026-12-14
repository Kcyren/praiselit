/** Saves a file the person asked to download: the browser's Downloads, or the phone's Downloads in the Android app. */
import { IS_ANDROID_APP } from './platform';

type FilesPlugin = { save: (o: { name: string; mime: string; data: string }) => Promise<unknown> };

const base64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(r.error ?? new Error('Could not read the file.'));
    r.readAsDataURL(b);
  });

export const safeName = (n: string) => n.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Lineup';

export async function saveFile(blob: Blob, name: string): Promise<void> {
  if (IS_ANDROID_APP) {
    // A web page inside the app has no downloads of its own: the app writes the file.
    const files = (window as unknown as { Capacitor?: { Plugins?: { PsalterFiles?: FilesPlugin } } }).Capacitor?.Plugins?.PsalterFiles;
    if (!files) throw new Error('This app version can’t save files yet. Update the app, or use the website.');
    await files.save({ name, mime: blob.type || 'application/octet-stream', data: await base64(blob) });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
