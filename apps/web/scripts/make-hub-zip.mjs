// After `vite build`: dist/psalter-hub.zip = the hub (tools/psalter-hub) + the built app in app/.
// The church laptop downloads it once (Settings / Connect → "Download Psalter Hub"), unzips, double-clicks.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(web, 'dist');
const hubDir = path.resolve(web, '..', '..', 'tools', 'psalter-hub');
const OUT = 'psalter-hub.zip';

if (!fs.existsSync(path.join(hubDir, 'hub.mjs')) || !fs.existsSync(path.join(dist, 'index.html'))) {
  console.warn('make-hub-zip: hub or dist not found, skipped');
  process.exit(0);
}

const zip = new JSZip();
const root = zip.folder('Psalter Hub');
for (const f of fs.readdirSync(hubDir)) {
  const p = path.join(hubDir, f);
  if (fs.statSync(p).isFile()) root.file(f, fs.readFileSync(p));
}
const app = root.folder('app');
const walk = (dir, rel = '') => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const r = rel ? `${rel}/${f}` : f;
    if (r === OUT) continue;
    if (fs.statSync(p).isDirectory()) walk(p, r);
    else app.file(r, fs.readFileSync(p));
  }
};
walk(dist);
const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
fs.writeFileSync(path.join(dist, OUT), buf);
console.log(`psalter-hub.zip: ${(buf.length / 1024 / 1024).toFixed(1)} MB`);
