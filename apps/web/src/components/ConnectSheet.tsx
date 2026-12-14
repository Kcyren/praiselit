import { webOrigin, IS_DESKTOP_APP, IS_ANDROID_APP, DOWNLOADS_URL } from '../lib/platform';
import { tabletHubWanted } from '../lib/nativeHub';
import { TabletHubSwitch } from './TabletHub';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import {
  Smartphone, Tv, Radio, KeyRound, Mic, Sun, ChevronLeft, Copy, Check, WifiOff, Wifi, Laptop, UserPlus, Monitor, Maximize, ShieldAlert, BookOpen,
} from 'lucide-react';
import { controlUrl, hubEnabled, hubInfo, joinUrl, setHubEnabled, type HubInfo, type LiveStatus, type Transport } from '../lib/live';
import { deviceKind, openOnSecondScreen } from '../lib/screens';
import { AddPersonSheet } from './PairSheet';
import { Sheet } from '../pages/SongPage';

type Topic = 'pastor' | 'phones' | 'screen' | 'stream' | 'helper' | 'sunday';

function useQr(text: string) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    void QRCode.toDataURL(text, { margin: 1, width: 480, color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setSrc);
  }, [text]);
  return src;
}

function CopyLink({ url, label }: { url: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="btn-soft w-full" onClick={async () => { await navigator.clipboard.writeText(url).catch(() => undefined); setDone(true); }}>
      {done ? <Check size={16} /> : <Copy size={16} />} {done ? 'Copied' : label}
    </button>
  );
}

/**
 * One place for every way to connect, asked as a simple question:
 * "How do you want to connect?" → phones · projector/TV · livestream · a helper.
 */
export function ConnectSheet({
  transport, status, code, ctlKey, onClose, onCleanMode, startTopic,
}: {
  transport: Transport | null;
  status: LiveStatus | null;
  code: string;
  ctlKey: string;
  onClose: () => void;
  /** Lead's own screen becomes slides only (for mirroring this phone). */
  onCleanMode?: () => void;
  startTopic?: Topic;
}) {
  const [topic, setTopic] = useState<Topic | null>(startTopic ?? null);
  const [pairing, setPairing] = useState(false);
  const online = status?.online === 'on';
  const titles: Record<Topic, string> = {
    phones: 'Phones & tablets follow along',
    screen: 'Projector or TV',
    stream: 'Livestream (OBS)',
    helper: 'Let a helper control the slides',
    pastor: 'The pastor leads the message',
    sunday: 'Sunday setup',
  };

  if (pairing && transport) return <AddPersonSheet transport={transport} onClose={() => setPairing(false)} />;

  return (
    <Sheet title={topic ? titles[topic] : 'How do you want to connect?'} onClose={onClose}>
      <div className="px-3 pb-3 space-y-4">
        {topic && (
          <button className="text-sm text-accent font-semibold flex items-center gap-1" onClick={() => setTopic(null)}>
            <ChevronLeft size={16} /> All ways to connect
          </button>
        )}
        {!topic && (
          <>
            <div className="text-xs text-muted flex items-center gap-1.5">
              {online ? <Wifi size={13} className="text-ok" /> : <WifiOff size={13} className="text-praise" />}
              {online ? 'Online' : 'No internet'}
              {status?.hub ? (IS_ANDROID_APP ? ' · this tablet is the hub' : ' · church laptop hub connected') : ''}
              {status?.peers.length ? ` · ${status.peers.length} phone${status.peers.length === 1 ? '' : 's'} linked directly` : ''}
            </div>
            <div className="grid gap-2">
              {deviceKind() === 'laptop' && <Choice icon={<Sun size={22} />} title="Sunday setup (all in one)" sub="Slides on the monitor, the address for phones, the helper QR" onClick={() => setTopic('sunday')} />}
              <Choice icon={<Smartphone size={22} />} title="Phones & tablets" sub="Musicians, singers, congregation follow along" onClick={() => setTopic('phones')} />
              <Choice icon={<Tv size={22} />} title="Projector or TV" sub="Cable, TranScreen, another phone or laptop as the screen" onClick={() => setTopic('screen')} />
              <Choice icon={<Radio size={22} />} title="Livestream (OBS)" sub="Lyrics on your Facebook / YouTube Live" onClick={() => setTopic('stream')} />
              <Choice icon={<Mic size={22} />} title="The pastor leads the message" sub="Their own phone moves the topic, points and verses. You keep the songs" onClick={() => setTopic('pastor')} />
              <Choice icon={<KeyRound size={22} />} title="A helper controls the slides" sub="e.g. the media person moves the slides for you" onClick={() => setTopic('helper')} />
            </div>
            <Link to="/help/connect" className="text-sm text-accent font-semibold flex items-center gap-1.5 px-1"><BookOpen size={15} /> Not sure? Read “How to connect”</Link>
          </>
        )}
        {topic === 'phones' && <Phones code={code} online={online} onPair={() => setPairing(true)} canPair={!!transport} />}
        {topic === 'screen' && <Screens code={code} ctlKey={ctlKey} onCleanMode={onCleanMode} onPair={() => setPairing(true)} />}
        {topic === 'stream' && <Stream code={code} />}
        {topic === 'helper' && <Helper code={code} ctlKey={ctlKey} />}
        {topic === 'pastor' && <Helper code={code} ctlKey={ctlKey} message />}
        {topic === 'sunday' && <Sunday code={code} ctlKey={ctlKey} />}
      </div>
    </Sheet>
  );
}

function Choice({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="card p-3.5 flex items-center gap-3 text-left hover:border-accent/50 active:scale-[0.99] transition">
      <span className="h-11 w-11 icon-tile shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
    </button>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="step-dot mt-0.5">{n}</span>
      <span className="text-sm">{children}</span>
    </li>
  );
}

function Phones({ code, online, onPair, canPair }: { code: string; online: boolean; onPair: () => void; canPair: boolean }) {
  const qr = useQr(joinUrl(code));
  const hubFirst = IS_DESKTOP_APP || location.port === '8090' || tabletHubWanted();
  return (
    <div className="space-y-5">
      {/* Windows app (or a page opened from the hub): the hub is the easy way, so it comes first. */}
      {hubFirst && <HubPanel code={code} />}
      <section className={`space-y-3 ${online ? '' : 'opacity-60'}`}>
        <h3 className="font-semibold flex items-center gap-2"><Wifi size={17} className="text-ok" /> With internet</h3>
        <div className="text-center">
          {qr && <img src={qr} alt="Join QR code" className="w-44 h-44 mx-auto rounded-2xl bg-white p-2" />}
          <div className="font-mono text-4xl font-bold tracking-[0.3em] mt-2">{code}</div>
          <p className="text-sm text-muted mt-1">Scan, or open Psalter → <b>Lead</b> → type the code.</p>
        </div>
        {!online && <p className="text-xs text-praise">You're offline right now, so this only works once there's internet.</p>}
      </section>
      <section className="card p-4 space-y-3">
        <h3 className="font-semibold flex items-center gap-2"><WifiOff size={17} className="text-accent" /> No internet (hotspot / Wi-Fi only)</h3>
        <ol className="space-y-2">
          <Step n={1}>Everyone joins the same hotspot or Wi-Fi.</Step>
          <Step n={2}>Tap <b>Add a phone</b> below. They open <b>Lead → Join without internet</b> and scan your code.</Step>
          <Step n={3}>You scan the reply code on their screen. Done: songs and slides come from you.</Step>
        </ol>
        <button className="btn-primary w-full h-12" disabled={!canPair} onClick={onPair}><UserPlus size={18} /> Add a phone</button>
        <p className="text-xs text-muted">Bad camera? Use <b>Send the code</b> (text message, Quick Share, Bluetooth). Anyone already connected can add the next person.</p>
      </section>
      {!hubFirst && <HubPanel code={code} />}
    </div>
  );
}

/** Info about the Psalter Hub on this laptop (or the hub this page was opened from). */
function useHub(enabled: boolean) {
  const [info, setInfo] = useState<HubInfo | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return setInfo(null);
    let live = true;
    const check = () => void hubInfo().then((i) => live && setInfo(i));
    check();
    const t = setInterval(check, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [enabled]);
  return info;
}

/**
 * Where other devices should open links: the laptop hub's address when this laptop runs one
 * (same Wi-Fi/hotspot, no internet needed), otherwise the public website.
 */
function useLinkBase(): { base: string; viaHub: boolean } {
  const info = useHub(IS_DESKTOP_APP || hubEnabled() || location.port === '8090');
  const ip = info?.ips[0];
  return ip ? { base: `http://${ip}:${info!.port}`, viaHub: true } : { base: webOrigin(), viaHub: false };
}

function HubPanel({ code }: { code: string }) {
  const fromHub = location.port === '8090';
  const laptop = deviceKind() === 'laptop' && !IS_DESKTOP_APP;
  const [on, setOn] = useState(fromHub || IS_DESKTOP_APP || hubEnabled());
  const info = useHub(on);
  const ip = info?.ips[0];
  const url = ip ? `http://${ip}:${info!.port}/live/${code}` : '';
  const qr = useQr(url || 'about:blank');
  return (
    <section className="card p-4 space-y-3">
      <h3 className="font-semibold flex items-center gap-2"><Laptop size={17} className="text-accent" /> Many people, no internet: {IS_ANDROID_APP ? 'this tablet as the hub' : 'church laptop hub'}</h3>
      <p className="text-sm text-muted">
        {IS_ANDROID_APP ? 'This tablet (or phone) becomes the meeting point.' : 'The church laptop becomes the meeting point.'} Everyone scans <b>one</b> QR and they're in (no scanning back). Also needed for OBS without internet.
      </p>
      {IS_DESKTOP_APP && (
        <p className="text-sm rounded-xl bg-ok/10 text-ink p-3">
          <b>Built into this app.</b> The hub starts when Psalter opens. The first time, Windows asks about the
          firewall: tick <b>Private networks</b> and click <b>Allow</b>, so phones can connect.
        </p>
      )}
      {IS_ANDROID_APP && !fromHub && <TabletHubSwitch code={code} showAddress={false} onChange={setOn} />}
      {laptop && !fromHub && (
        <label className="flex items-center gap-3 rounded-xl bg-raised p-3 cursor-pointer">
          <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={on} onChange={(e) => { setHubEnabled(e.target.checked); setOn(e.target.checked); }} />
          <span className="text-sm"><b>This laptop runs Psalter Hub</b><span className="block text-xs text-muted">If the browser asks to “access other apps on this device”, tap Allow.</span></span>
        </label>
      )}
      {on && info === undefined && <p className="text-sm text-muted">Looking for the hub…</p>}
      {on && info === null && (
        <p className="text-sm text-praise">{IS_DESKTOP_APP ? <>The hub couldn&apos;t start. Another hub may already be running on this laptop: close it and restart Psalter.</> : IS_ANDROID_APP ? <>The hub isn&apos;t answering. Switch it off and on again.</> : <>Hub not found. Double-click <b>Start Psalter Hub</b> on this laptop, then wait a few seconds.</>}</p>
      )}
      {url && (
        <div className="text-center space-y-2">
          {qr && <img src={qr} alt="Hub QR code" className="w-44 h-44 mx-auto rounded-2xl bg-white p-2" />}
          <p className="text-xs text-muted">Phones on the same hotspot/Wi-Fi scan this with the camera app.</p>
          {/* No camera needed: someone nearby can just be told this. */}
          <div className="rounded-2xl bg-raised p-3 text-left space-y-1">
            <div className="text-xs font-semibold text-muted uppercase tracking-wider">Or tell them</div>
            <p className="text-sm">Open the browser and type:</p>
            <div className="font-mono text-2xl font-bold tracking-wide break-all">{ip}:{info!.port}</div>
            <p className="text-sm">Then tap <b>Lead</b> and type the code <span className="font-mono text-xl font-bold tracking-[0.2em]">{code}</span></p>
          </div>
          {!IS_ANDROID_APP && <p className="text-xs text-muted">Lead from this laptop, or add this laptop to your phone with <b>Add a phone</b>.</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {laptop && !fromHub && <a href={DOWNLOADS_URL} target="_blank" rel="noreferrer" className="text-sm text-accent font-semibold">Get the Windows app (hub built in)</a>}
        {laptop && !fromHub && <a href="/psalter-hub.zip" download className="text-sm text-muted font-semibold">Hub only (.zip, needs Node.js)</a>}
        <Link to="/help/connect#hub" className="text-sm text-accent font-semibold">How to set up the hub</Link>
      </div>
    </section>
  );
}

function Screens({ code, ctlKey, onCleanMode, onPair }: { code: string; ctlKey: string; onCleanMode?: () => void; onPair: () => void }) {
  const path = `/live/${code}?role=display&key=${encodeURIComponent(ctlKey)}&lock=1`;
  const { base } = useLinkBase();
  const url = base + path;
  // The 2nd-screen window is on THIS device: open it from here (the Windows app has no internet then).
  const here = location.origin + path;
  const qr = useQr(url);
  const [opened, setOpened] = useState<string | null>(null);
  const kind = deviceKind();
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        The projector should show <b>only the slides</b>, never your buttons. Pick how the projector is connected:
      </p>
      {kind === 'laptop' && (
        <section className="card p-4 space-y-2">
          <h3 className="font-semibold flex items-center gap-2"><Monitor size={17} className="text-accent" /> This laptop, by cable or 2nd monitor</h3>
          <ol className="space-y-1.5">
            <Step n={1}>Plug in the projector. Press <b>Windows + P</b> → <b>Extend</b>.</Step>
            <Step n={2}>Tap the button: slides open full-screen on the other screen. Your controls stay here.</Step>
          </ol>
          <button className="btn-primary w-full" onClick={async () => {
            const r = await openOnSecondScreen(here, 'psalter-display');
            setOpened(r === 'second-screen' ? 'Opened on the other screen. Double-click it for full screen if needed.' : r === 'window' ? 'Opened a window: drag it to the projector, then press F11 (or double-click) for full screen.' : 'Your browser blocked the window: allow pop-ups for Psalter and try again.');
          }}><Maximize size={16} /> Send slides to 2nd screen</button>
          {opened && <p className="text-xs text-muted">{opened}</p>}
        </section>
      )}
      <section className="card p-4 space-y-2">
        <h3 className="font-semibold flex items-center gap-2"><Tv size={17} className="text-accent" /> TranScreen or screen mirroring</h3>
        <p className="text-sm text-muted">TranScreen shows <b>everything</b> on the device it mirrors. So mirror a device that shows only the slides:</p>
        <ol className="space-y-1.5">
          <Step n={1}>On the laptop, spare phone or tablet: scan this QR (or open the link). It becomes a <b>Projector screen</b>: full screen, no buttons.</Step>
          <Step n={2}>Connect that device to TranScreen (PIN or IP) as usual.</Step>
          <Step n={3}>You lead from your own phone; the projector follows.</Step>
        </ol>
        {qr && <img src={qr} alt="Projector screen QR code" className="w-40 h-40 mx-auto rounded-2xl bg-white p-2" />}
        <CopyLink url={url} label="Copy projector link" />
        <button className="btn-ghost w-full text-sm" onClick={onPair}><WifiOff size={15} /> No internet? Pair that device first (Add a phone)</button>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Laptop also runs OBS? / Only one phone?</summary>
          <ul className="list-disc pl-5 mt-2 space-y-1.5 text-muted">
            <li><b>Laptop with OBS:</b> Windows + P → <b>Extend</b> (a 2nd monitor or a cheap HDMI dummy plug), make that screen the <b>main display</b> in Display settings, put the Projector screen there. TranScreen shares only that screen.</li>
            <li><b>Android 14+:</b> if TranScreen offers “Share one app”, open the projector link in Chrome in split screen and share only Chrome.</li>
            <li><b>Only your phone:</b> use <b>Clean mode</b>: your screen shows only the slide, you swipe or tap the edges to move.</li>
            <li><b>A phone that joined:</b> tap <b>Slides only</b> on it, then share its screen. The time, battery and bottom bar are hidden too (Android app).</li>
          </ul>
        </details>
      </section>
      {onCleanMode && (
        <button className="card p-4 w-full text-left flex items-center gap-3 hover:border-accent/50" onClick={onCleanMode}>
          <span className="h-10 w-10 icon-tile shrink-0"><Smartphone size={18} /></span>
          <span>
            <span className="block font-semibold">Mirroring this phone? Use Clean mode</span>
            <span className="block text-xs text-muted">Only the slide shows, full screen, without the time and battery. Swipe or tap the sides to move. Press and hold for controls.</span>
          </span>
        </button>
      )}
    </div>
  );
}

function Stream({ code }: { code: string }) {
  const [look, setLook] = useState<'bar' | 'shadow' | 'green' | 'slides'>('bar');
  const hub = useHub(hubEnabled() || location.port === '8090');
  const [offline, setOffline] = useState(false);
  const base = offline && hub ? 'http://localhost:8090' : webOrigin();
  const url = look === 'slides' ? `${base}/live/${code}?role=display&stream=1` : `${base}/live/${code}?role=overlay&look=${look}`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {([['bar', 'Lyrics bar', 'Soft bar at the bottom'], ['shadow', 'Text only', 'See-through, words only'], ['green', 'Green screen', 'For ATEM / switchers'], ['slides', 'Full slides', 'Your slide design']] as const).map(([v, label, sub]) => (
          <button key={v} onClick={() => setLook(v)} className={`rounded-xl px-3 py-2 text-left border-2 ${look === v ? 'border-accent bg-accent/10' : 'border-line/60'}`}>
            <div className="text-sm font-semibold">{label}</div>
            <div className="text-xs text-muted">{sub}</div>
          </button>
        ))}
      </div>
      {hub && (
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={offline} onChange={(e) => setOffline(e.target.checked)} /> No internet: use the laptop hub link
        </label>
      )}
      <div className="rounded-xl bg-raised p-3 font-mono text-xs break-all">{url}</div>
      <CopyLink url={url} label="Copy link for OBS" />
      <ol className="space-y-1.5">
        <Step n={1}>In <b>OBS Studio</b>: Sources → <b>+</b> → <b>Browser</b>.</Step>
        <Step n={2}>Paste the link. Width <b>1920</b>, height <b>1080</b>.</Step>
        <Step n={3}>Put it above your camera in each scene. Switch scenes freely: it keeps following the slides.</Step>
      </ol>
      <p className="text-xs text-muted flex gap-1.5"><ShieldAlert size={14} className="shrink-0 mt-0.5" /> No internet at church? OBS needs the <b>Psalter Hub</b> running on the same laptop; then the link starts with <span className="font-mono">http://localhost:8090</span>.</p>
    </div>
  );
}

/** Everything for a Sunday on the church laptop, on one screen. */
function Sunday({ code, ctlKey }: { code: string; ctlKey: string }) {
  const [opened, setOpened] = useState<string | null>(null);
  const here = `${location.origin}/live/${code}?role=display&key=${encodeURIComponent(ctlKey)}&lock=1`;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Everyone on the <b>same hotspot or Wi-Fi</b> as this laptop (no internet needed). Then:</p>
      <section className="card p-4 space-y-2">
        <h3 className="font-semibold flex items-center gap-2"><span className="step-dot">1</span> Slides on the monitor / projector</h3>
        <p className="text-sm text-muted">Monitor plugged in? Press <b>Windows + P → Extend</b> first.</p>
        <button className="btn-primary w-full" onClick={async () => {
          const r = await openOnSecondScreen(here, 'psalter-display');
          setOpened(r === 'second-screen' ? 'Opened on the other screen. Double-click it for full screen.' : r === 'window' ? 'Opened a window: drag it to the monitor, then double-click for full screen.' : 'The window was blocked: allow pop-ups and try again.');
        }}><Maximize size={16} /> Send slides to 2nd screen</button>
        {opened && <p className="text-xs text-muted">{opened}</p>}
      </section>
      <div className="flex items-center gap-2 font-semibold"><span className="step-dot">2</span> Phones join (band, congregation)</div>
      <HubPanel code={code} />
      <section className="card p-4 space-y-2">
        <h3 className="font-semibold flex items-center gap-2"><span className="step-dot">3</span> Worship leader moves the slides (optional)</h3>
        <Helper code={code} ctlKey={ctlKey} />
      </section>
    </div>
  );
}

function Helper({ code, ctlKey, message = false }: { code: string; ctlKey: string; message?: boolean }) {
  const { base, viaHub } = useLinkBase();
  const url = viaHub ? `${base}/live/${code}?role=controller&key=${encodeURIComponent(ctlKey)}${message ? '&part=message' : ''}` : controlUrl(code, ctlKey, message);
  const qr = useQr(url);
  return (
    <div className="space-y-3 text-center">
      {qr && <img src={qr} alt="Control QR code" className="w-48 h-48 mx-auto rounded-2xl bg-white p-2" />}
      <p className="text-sm">
        {message
          ? <>The pastor scans this with the phone camera, or opens the link. {viaHub ? <>Use the <b>same Wi-Fi or hotspot</b> as this laptop; no internet needed.</> : <>With internet it works from anywhere, also on other mobile data or Wi-Fi.</>} Their phone shows only the <b>Message</b>: topic, points and verses. They can add a verse while preaching. You keep leading the songs on yours.</>
          : viaHub
          ? <>Your helper (e.g. the worship leader) joins the <b>same Wi-Fi or hotspot</b> as this laptop, then scans this with the phone camera. <b>No internet needed.</b> Their phone gets Next / Back and every part, and moves the slides for everyone.</>
          : <>Your helper scans this with the phone camera. Their phone gets Next / Back and every part, and moves the slides for everyone.</>}
      </p>
      <div className="rounded-xl bg-praise/10 text-sm p-3 text-left flex gap-2">
        <ShieldAlert size={18} className="text-praise shrink-0 mt-0.5" />
        <span>Anyone with this code can move the slides. Share it only with {message ? 'the pastor' : 'your helper (e.g. the media person)'}.</span>
      </div>
      <CopyLink url={url} label="Copy control link" />
    </div>
  );
}
