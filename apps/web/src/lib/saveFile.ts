/** Saves a file the person asked to download: the browser's Downloads, or the phone's Downloads in the Android app. */
import { IS_ANDROID_APP } from './platform';

type FilesPlugin = { share?: (o: { name: string; mime: string; data: string; title: string }) => Promise<unknown>; save: (o: { name: string; mime: string; data: string }) => Promise<unknown> };

const base64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(r.error ?? new Error('Could not read the file.'));
    r.readAsDataURL(b);
  });

export const safeName = (n: string) => n.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Lineup';

const plugin = () => (window as unknown as { Capacitor?: { Plugins?: { PsalterFiles?: FilesPlugin } } }).Capacitor?.Plugins?.PsalterFiles;

/** Opens the phone's or computer's Share menu with the file. False when there is none. */
export async function shareFile(file: File, title: string): Promise<boolean> {
  if (IS_ANDROID_APP) {
    const files = plugin();
    if (!files?.share) return false;
    await files.share({ name: file.name, mime: file.type || 'application/octet-stream', data: await base64(file), title });
    return true;
  }
  // Some computers refuse unknown file types: then the file is saved instead.
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], title });
    return true;
  } catch (e) {
    return (e as Error).name === 'AbortError';
  }
}

export async function saveFile(blob: Blob, name: string): Promise<void> {
  if (IS_ANDROID_APP) {
    // A web page inside the app has no downloads of its own: the app writes the file.
    const files = plugin();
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
