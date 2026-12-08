/**
 * Files picked on one screen and read on another: the song editor found a file with many songs
 * (a PDF or PowerPoint song book), so it hands the file to "Add songs from files", which lists them all.
 * Kept in memory only (Files can't go in a URL); taken once.
 */
let pending: File[] | null = null;

export function handOffFiles(files: File[]): void {
  pending = files.length ? files : null;
}

export function takeHandedOffFiles(): File[] | null {
  const f = pending;
  pending = null;
  return f;
}
