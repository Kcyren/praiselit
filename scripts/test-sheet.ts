/**
 * Dev check for the song-sheet importer:
 *   node scripts/.out/test-sheet.mjs <a.pdf> [b.pdf …]   songs found, and duplicates/variants across the files
 *   node scripts/.out/test-sheet.mjs <a.pdf> --text      the aligned text
 *   node scripts/.out/test-sheet.mjs <a.pdf> --songs     every song's ChordPro
 * Build: npx esbuild scripts/test-sheet.ts --bundle --platform=node --format=esm --outfile=scripts/.out/test-sheet.mjs --external:pdfjs-dist/* --external:tesseract.js --external:mammoth/*
 */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';
import { pdfToLines } from '../apps/web/src/lib/docread';
import { fingerprint, guessSongType, layoutLines, matchAgainstLibrary, splitSongSheet, type SongRecord } from '../packages/core/src';

const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const mode = process.argv.find((a) => a.startsWith('--'));
const library: { song: SongRecord; fp: ReturnType<typeof fingerprint> }[] = [];

for (const file of files) {
  const doc = await getDocument({ data: new Uint8Array(fs.readFileSync(file)) }).promise;
  const text = layoutLines(await pdfToLines(doc as never));
  if (mode === '--text') {
    console.log(text);
    continue;
  }
  const songs = splitSongSheet(text);
  console.log(`\n=== ${file}: ${songs.length} songs`);
  for (const s of songs) {
    if (mode === '--types') {
      const g = guessSongType(s);
      console.log(`${g.type.padEnd(8)} ${(g.confidence * 100).toFixed(0).padStart(3)}%  ${s.title}  (${g.because.join(', ')})`);
      continue;
    }
    if (mode === '--songs') {
      console.log(`\n##### ${s.title}  [key ${s.key}]\n${s.body}`);
      continue;
    }
    const m = matchAgainstLibrary(s.body, s.title, library);
    console.log(`${m.status.padEnd(9)} ${s.title}${m.match ? `  →  ${m.match.title} (${m.match.id})` : ''}${m.sameTitle ? `  (same title as ${m.sameTitle.id})` : ''}`);
    if (m.status !== 'duplicate') {
      const song: SongRecord = { id: `${library.length + 1}`, title: s.title, artist: '', type: 'worship', key: s.key, body: s.body, source: 'mine', updatedAt: '' };
      library.push({ song, fp: fingerprint(s.body) });
    }
  }
}
