// Dev helper: open a URL in headless Chrome, print console output/errors, optionally screenshot.
// Usage: node scripts/cdp-check.mjs <url> [screenshot.png] [width] [height] [jsToEvalAfterLoad]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, shot, w = '400', h = '860', evalJs] = process.argv.slice(2);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(join(tmpdir(), 'psalter-cdp-'));
const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m.error); pending.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled') console.log(`[console.${m.params.type}]`, m.params.args.map((a) => a.value ?? a.description).join(' '));
  if (m.method === 'Runtime.exceptionThrown') console.log('[exception]', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
});
await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 700 });
await send('Page.navigate', { url });
await sleep(3500);
// Multiple steps separated by "|||"; a screenshot is saved after each step (name-1.png, name-2.png…).
const steps = evalJs ? evalJs.split('|||') : [];
for (const [k, step] of steps.entries()) {
  const r = await send('Runtime.evaluate', { expression: step, awaitPromise: true, returnByValue: true });
  console.log(`[eval ${k + 1}]`, JSON.stringify(r?.result?.value ?? r?.exceptionDetails?.exception?.description ?? r?.exceptionDetails?.text ?? r));
  await sleep(1500);
  if (shot && steps.length > 1) {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(shot.replace(/\.png$/, `-${k + 1}.png`), Buffer.from(s.data, 'base64'));
  }
}
const text = await send('Runtime.evaluate', { expression: 'document.body.innerText.slice(0, 300)', returnByValue: true });
console.log('[text]', JSON.stringify(text.result.value));
if (shot) {
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shot, Buffer.from(s.data, 'base64'));
  console.log('[screenshot]', shot);
}
ws.close(); proc.kill();
process.exit(0);
