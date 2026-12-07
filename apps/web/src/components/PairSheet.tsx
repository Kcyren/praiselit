import { webOrigin } from '../lib/platform';
import { useEffect, useRef, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import QRCode from 'qrcode';
import { Check, Loader2, ScanLine, UserPlus, AlertTriangle, ArrowRight, Send, Maximize2, X, Copy } from 'lucide-react';
import type { Role, Transport } from '../lib/live';
import { createInvite, joinInvite, type Invite, type Joining } from '../lib/peer';
import { QrScanner } from './QrScanner';
import { Sheet } from '../pages/SongPage';

function useQr(text: string | null, width = 420) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!text) return setSrc('');
    void QRCode.toDataURL(text, { margin: 1, width, errorCorrectionLevel: 'L', color: { dark: '#0E1726', light: '#FFFFFF' } }).then(setSrc);
  }, [text, width]);
  return src;
}

/** Send a pairing code without a camera: SMS, Quick Share / Nearby Share, Bluetooth, chat… */
async function sendCode(text: string, what: string): Promise<'shared' | 'copied' | 'failed'> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  try {
    if (nav.share) {
      await nav.share({ title: `Psalter ${what}`, text });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * No camera? The same code as the QR, as text: visible on screen, copy it, or send it
 * (Quick Share, Bluetooth, text message). The other phone pastes it.
 */
function CodeBox({ code, message, what, pasteWhere }: { code: string; message: string; what: string; pasteWhere: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!open)
    return (
      <button className="btn-soft w-full" onClick={() => setOpen(true)}>
        <Send size={16} /> No camera? Use the code instead
      </button>
    );
  return (
    <div className="rounded-2xl bg-raised p-3 space-y-2 text-left">
      <div className="text-sm font-semibold">Your {what}</div>
      <div className="rounded-xl bg-surface border border-line/60 p-2 font-mono text-[0.6875rem] leading-snug break-all select-all max-h-28 overflow-y-auto">{code}</div>
      <p className="text-xs text-muted">It's too long to read out, so copy or send it. The other phone pastes it in {pasteWhere}.</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-soft text-sm" onClick={async () => {
          const ok = await navigator.clipboard.writeText(code).then(() => true, () => false);
          setMsg(ok ? 'Copied.' : 'Couldn’t copy: press and hold the code above, then Copy.');
        }}><Copy size={15} /> Copy code</button>
        <button className="btn-soft text-sm" onClick={async () => {
          const r = await sendCode(message, what);
          setMsg(r === 'copied' ? 'Copied: paste it in Quick Share, Bluetooth or a text message.' : r === 'failed' ? 'Couldn’t share: use Copy code instead.' : null);
        }}><Send size={15} /> Send it</button>
      </div>
      {msg && <p className="text-xs text-muted">{msg}</p>}
    </div>
  );
}

/**
 * Full-screen QR (when the user asks for it): easier for a weak camera.
 * Only the Close button closes it, so a stray tap while they scan doesn't hide it.
 */
function BigQr({ src, title, sub, onClose, action }: {
  src: string;
  title: string;
  sub?: string;
  onClose: () => void;
  action?: { label: string; onClick: () => void };
}) {
  useBackCloses(onClose);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[100] bg-white text-[#0E1726] flex flex-col items-center p-3 gap-2" role="dialog" aria-label={title}>
      <div className="w-full flex items-start gap-2">
        <div className="flex-1 min-w-0 pt-1">
          <div className="font-semibold text-lg leading-tight">{title}</div>
          {sub && <div className="text-sm opacity-70 leading-snug">{sub}</div>}
        </div>
        <button className="h-11 px-4 rounded-full bg-black text-white flex items-center gap-1.5 text-sm font-semibold shrink-0" onClick={onClose}><X size={16} /> Close</button>
      </div>
      <div className="flex-1 min-h-0 w-full flex items-center justify-center">
        {/* Square that fits the screen both ways (landscape tablets: the height is the limit). */}
        <img src={src} alt="Pairing QR code, large" className="aspect-square object-contain"
          style={{ width: `min(100%, calc(100dvh - ${action ? '10.5rem' : '6.5rem'}))` }} />
      </div>
      {action && (
        <button className="w-full max-w-md h-14 rounded-2xl bg-[#14233D] text-white font-semibold flex items-center justify-center gap-2" onClick={action.onClick}>
          <ScanLine size={18} /> {action.label} <ArrowRight size={16} />
        </button>
      )}
    </div>
  );
}

/**
 * "Add a person without internet": shows this phone's QR, then scans the other phone's reply.
 * Works for the leader and for anyone already connected (chain joining).
 */
export function AddPersonSheet({ transport, onClose }: { transport: Transport; onClose: () => void }) {
  const [invite, setInvite] = useState<Invite | null>(null);
  const [step, setStep] = useState<'show' | 'scan' | 'linking' | 'done'>('show');
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(0);
  const qr = useQr(invite?.qr ?? null, 900);
  const [big, setBig] = useState(false);
  const live = useRef<Invite | null>(null);

  const fresh = async () => {
    setError(null);
    setStep('show');
    live.current?.cancel();
    const inv = await createInvite(transport.code, transport.role, transport.deliver);
    live.current = inv;
    setInvite(inv);
  };

  useEffect(() => {
    void fresh().catch((e) => setError(String(e?.message ?? e)));
    return () => {
      // Only cancel a pairing that never finished.
      if (live.current && step !== 'done') live.current.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onReply = async (text: string) => {
    if (!invite) return;
    setStep('linking');
    try {
      const link = await invite.accept(text);
      live.current = null;
      transport.attach(link);
      setAdded((n) => n + 1);
      setStep('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStep('scan');
    }
  };

  return (
    <Sheet title="Add a phone (no internet)" onClose={onClose}>
      <div className="px-3 pb-3 space-y-4">
        <Steps step={step === 'show' ? 1 : step === 'done' ? 3 : 2} />
        {error && (
          <div className="card p-3 text-sm flex gap-2 border-l-4 border-danger">
            <AlertTriangle size={16} className="text-danger shrink-0 mt-0.5" /> {error}
          </div>
        )}
        {step === 'show' && (
          <div className="text-center space-y-3">
            {qr ? <img src={qr} alt="Pairing QR code" className="w-64 h-64 mx-auto rounded-2xl bg-white p-2" /> : <Loader2 className="animate-spin mx-auto my-24" />}
            <p className="text-sm">
              On the other phone: open Psalter → <b>Lead</b> → <b>Join without internet</b>, and scan this.
            </p>
            {qr && <button className="btn-ghost w-full text-sm" onClick={() => setBig(true)}><Maximize2 size={16} /> Full screen QR (easier to scan)</button>}
            {invite && <CodeBox code={invite.qr} what="invite code" pasteWhere={<>Psalter → <b>Lead</b> → <b>Join without internet</b> → <b>Paste the code</b></>}
              message={`Psalter invite code (no internet needed).
On your phone: Psalter → Lead → Join without internet → Paste the code, and paste this:

${invite.qr}

Or tap: ${webOrigin()}/live/join#${invite.qr}`} />}
            <button className="btn-primary w-full h-12" disabled={!invite} onClick={() => setStep('scan')}>
              <ScanLine size={18} /> Next: scan their reply <ArrowRight size={16} />
            </button>
          </div>
        )}
        {step === 'scan' && (
          <QrScanner onResult={(t) => void onReply(t)} hint="Point at the reply QR on the other phone's screen, or paste the reply code they sent you." />
        )}
        {big && qr && step === 'show' && (
          <BigQr
            src={qr}
            title="Let the other phone scan this"
            sub="On their phone: Lead → Join without internet → Scan. Then tap the button below."
            onClose={() => setBig(false)}
            action={{ label: 'Next: scan their reply', onClick: () => { setBig(false); setStep('scan'); } }}
          />
        )}
        {step === 'linking' && (
          <div className="text-center py-10 space-y-3">
            <Loader2 className="animate-spin mx-auto text-accent" size={32} />
            <p className="text-sm text-muted">Linking the phones…</p>
          </div>
        )}
        {step === 'done' && (
          <div className="text-center py-6 space-y-3">
            <div className="h-14 w-14 rounded-full bg-ok/15 text-ok grid place-items-center mx-auto"><Check size={28} /></div>
            <p className="font-semibold">Connected! {added > 1 ? `${added} phones added.` : 'They now follow along.'}</p>
            <p className="text-sm text-muted">Tip: they can add the next person themselves, so you don't have to do everyone.</p>
            <div className="flex gap-2">
              <button className="btn-soft flex-1" onClick={() => void fresh()}><UserPlus size={16} /> Add another</button>
              <button className="btn-primary flex-1" onClick={onClose}>Done</button>
            </div>
          </div>
        )}
        <details className="text-sm text-muted">
          <summary className="cursor-pointer font-semibold text-ink">Why two scans?</summary>
          <p className="mt-2">
            Without internet, phones can only talk if both know each other's address. Your QR gives them yours; their reply QR gives you theirs.
            Both phones must be on the <b>same Wi-Fi or hotspot</b>. Anyone already connected can add the next person.
            With a church laptop you can use the <b>Psalter Hub</b> instead: everyone scans just once.
          </p>
        </details>
      </div>
    </Sheet>
  );
}

function Steps({ step }: { step: 1 | 2 | 3 }) {
  const items = ['They scan your code', 'You scan their reply', 'Connected'];
  return (
    <ol className="flex items-center gap-2 text-xs">
      {items.map((t, i) => (
        <li key={t} className={`flex-1 flex items-center gap-1.5 ${i + 1 <= step ? 'text-ink font-semibold' : 'text-muted'}`}>
          <span className={`h-5 w-5 rounded-full grid place-items-center shrink-0 ${i + 1 < step ? 'bg-ok text-white' : i + 1 === step ? 'bg-accent text-accent-ink' : 'bg-raised'}`}>
            {i + 1 < step ? <Check size={12} /> : i + 1}
          </span>
          <span className="leading-tight">{t}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The joining phone: after scanning the invite, show the reply QR until the inviter scans it.
 * `transport` must already be connected to the invite's session code.
 */
export function ReplyPanel({ invite, transport, otherWay, onLinked, onCancel }: {
  invite: string;
  transport: Transport;
  /** This phone is already in the session through the internet or the hub: the lineup is on its way. */
  otherWay?: boolean;
  onLinked: () => void;
  onCancel: () => void;
}) {
  const [joining, setJoining] = useState<Joining | null>(null);
  const [error, setError] = useState<string | null>(null);
  const qr = useQr(joining?.reply ?? null, 900);
  const [big, setBig] = useState(false);
  useEffect(() => {
    let j: Joining | null = null;
    let cancelled = false;
    let linked = false;
    void joinInvite(invite, transport.role as Role, transport.deliver)
      .then((x) => {
        if (cancelled) return x.cancel();
        j = x;
        setJoining(x);
        return x.link.then((link) => {
          // The link belongs to the live session now: this panel closing must not cut it.
          linked = true;
          transport.attach(link);
          if (!cancelled) onLinked();
        });
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      // Only drop a pairing that never finished. (This panel also closes the moment the
      // leader's lineup arrives, which used to hang up the brand-new connection.)
      if (!linked) j?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite]);
  return (
    <div className="max-w-md mx-auto px-4 py-8 text-center space-y-4">
      <Steps step={2} />
      <h1 className="font-serif text-2xl font-semibold">Show this to the person who invited you</h1>
      {error && otherWay ? (
        // The direct link didn't work, but this phone is connected another way: no need to alarm anyone.
        <div className="py-10 space-y-3">
          <Loader2 className="animate-spin mx-auto text-accent" size={32} />
          <p className="text-sm text-muted">Connecting through the {transport.status().hub ? 'church hub' : 'internet'}…</p>
        </div>
      ) : error ? (
        <div className="card p-3 text-sm flex gap-2 text-left"><AlertTriangle size={16} className="text-danger shrink-0 mt-0.5" /> {error}</div>
      ) : qr ? (
        <img src={qr} alt="Reply QR code" className="w-72 h-72 mx-auto rounded-2xl bg-white p-2" />
      ) : (
        <Loader2 className="animate-spin mx-auto my-24" />
      )}
      <p className="text-sm text-muted">They tap <b>Next: scan their reply</b> and point their camera here. This screen changes by itself when you're connected.</p>
      {qr && <button className="btn-ghost w-full text-sm" onClick={() => setBig(true)}><Maximize2 size={16} /> Full screen QR (easier to scan)</button>}
      {joining && <CodeBox code={joining.reply} what="reply code" pasteWhere={<>the leader's phone: <b>Next: scan their reply</b> → <b>Paste the code</b></>}
        message={`Psalter reply code. Leader: tap Next: scan their reply → Paste the code, and paste this:

${joining.reply}`} />}
      <button className="btn-ghost" onClick={onCancel}>Cancel</button>
      {big && qr && (
        <BigQr
          src={qr}
          title="Show this to the person who invited you"
          sub="They tap “Next: scan their reply” and point their camera here. This closes by itself when you're connected."
          onClose={() => setBig(false)}
        />
      )}
    </div>
  );
}
