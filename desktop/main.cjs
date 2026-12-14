/**
 * Psalter for Windows: the whole web app packed inside an .exe (Electron).
 * It needs no website: pages are served from the files in ./app through the app://psalter address,
 * so songs, lineups and settings (IndexedDB / localStorage) live on this computer.
 * Built by .github/workflows/apps.yml.
 */
const { app, BrowserWindow, protocol, net, shell, session, screen, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_DIR = path.join(__dirname, 'app');
const ORIGIN = 'app://psalter';

// A "real" origin, so storage, fetch, workers, microphone and fullscreen behave like a normal https site.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// "Add a phone" (no internet) links this laptop and a phone directly (WebRTC). Chromium normally hides the
// laptop's Wi-Fi address behind a random "….local" name that phones often can't look up on church Wi-Fi or a
// hotspot, so the link never forms. The app shows its real address instead (it's only shared with paired phones).
//
// CalculateNativeWinOcclusion: a projector window covered by the leader's window must keep drawing, because it
// may be the window being shared in a call. Chromium would otherwise freeze it.
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns,CalculateNativeWinOcclusion');

// One window set per computer: opening the app again focuses it.
if (!app.requestSingleInstanceLock()) app.quit();

/** The projector window: full screen on the other monitor when there is one, otherwise a normal window. */
function projectorOptions(parent) {
  const here = screen.getDisplayMatching(parent.getBounds());
  const other = screen.getAllDisplays().find((d) => d.id !== here.id);
  const base = { title: 'Psalter projector', minWidth: 320, minHeight: 180, webPreferences: { backgroundThrottling: false } };
  return other ? { ...base, ...other.bounds, fullscreen: true } : { ...base, width: 1280, height: 720, fullscreen: false };
}

function createWindow(url = `${ORIGIN}/`) {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 500,
    backgroundColor: '#14233D',
    title: 'Psalter',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    // allowRunningInsecureContent: the laptop hub on the church Wi-Fi talks plain http/ws (no internet, no certificates).
    webPreferences: { contextIsolation: true, sandbox: true, allowRunningInsecureContent: true },
  });
  win.loadURL(url);

  // Psalter pages (Present, audience screen…) open in new app windows; web links open in the browser.
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith(ORIGIN)) {
      const projector = /[?&]win=1(&|$)/.test(target);
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { backgroundColor: '#000000', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'), ...(projector ? projectorOptions(win) : {}) },
      };
    }
    if (/^(https?|mailto):/.test(target)) void shell.openExternal(target);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, target) => {
    if (!target.startsWith(ORIGIN)) {
      e.preventDefault();
      void shell.openExternal(target);
    }
  });
  return win;
}

/**
 * The church laptop hub (tools/psalter-hub/hub.mjs), built in: Electron already contains Node.js, so there is
 * nothing extra to download or install. Phones on the same Wi-Fi/hotspot open http://<this laptop>:8090.
 * If port 8090 is taken (e.g. the separate hub is already running) the app simply carries on without it.
 */
async function startHub() {
  const hubFile = path.join(__dirname, 'hub.mjs');
  if (!fs.existsSync(hubFile)) return;
  try {
    process.env.APP_DIR = APP_DIR;
    const hub = await import(pathToFileURL(hubFile).href);
    const server = hub.start();
    server.on('error', (e) => console.warn('Psalter Hub not started:', e.code || e.message));
  } catch (e) {
    console.warn('Psalter Hub failed:', e);
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);

  // Serve the built app; any other path is a page of the app (it has its own router).
  protocol.handle('app', (req) => {
    const { pathname } = new URL(req.url);
    let file = path.normalize(path.join(APP_DIR, decodeURIComponent(pathname)));
    if (!file.startsWith(APP_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(APP_DIR, 'index.html');
    }
    return net.fetch(pathToFileURL(file).toString());
  });

  // Tuner (microphone), QR scanner (camera), fullscreen for Present, clipboard for share links.
  const allowed = new Set(['media', 'fullscreen', 'clipboard-read', 'clipboard-sanitized-write', 'wake-lock', 'notifications', 'window-management']);
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));

  createWindow();
  void startHub();
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
});

app.on('window-all-closed', () => app.quit());
