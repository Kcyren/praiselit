import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Mic, Music, Plus, Tv, X, ClipboardPaste } from 'lucide-react';
import type { SharedSet } from '../lib/share';
import type { LivePos } from '../lib/live';
import type { SlideStyle } from '../lib/sets';
import { moveTo, slideAt, type LivePart } from '../lib/liveDeck';
import { MSG_KINDS, isMessage, msgLabel, type MessageDraft, type MsgKind } from '../lib/message';
import { usePedalKeys, useWakeLock } from '../lib/hooks';
import { MessageSheet, MsgIcon } from './MessageSheet';
import { SermonSheet } from './SermonSheet';
import { SlideView } from './SlideView';

/** Quick words from the pastor to the band and the song leader (never on the projector). */
const CALLS = ['Band, please come up', 'Play softly', 'Get ready', 'Stop the music', 'Next song, please'];

/**
 * The pastor's own remote: only the Message. It never moves the songs, and the song leader keeps theirs;
 * both are connected at the same time and whoever taps shows their slide.
 */
export function PastorView({ set, parts, pos, style, title, onLeave, send, add, onProjector }: {
  onProjector: () => void;
  set: SharedSet; parts: LivePart[]; pos: LivePos; style: SlideStyle;
  /** The song showing now, if any. */
  title?: string;
  onLeave: () => void; send: (patch: Partial<LivePos>) => void; add: (d: MessageDraft, show: boolean) => void;
}) {
  useWakeLock(true);
  const [form, setForm] = useState<MsgKind | null>(null);
  const [paste, setPaste] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 3000);
    return () => clearTimeout(t);
  }, [note]);
  // What's on the screens is more important than the last note.
  useEffect(() => setNote(''), [pos.item, pos.slide, pos.black]);
  const mine = parts.flatMap((p, i) => (isMessage(set.items[p.item]) ? [i] : []));
  const at = parts.length ? slideAt(parts, pos) : -1;
  const on = !pos.loop && mine.includes(at);
  // While the songs are on: where the message starts or goes on.
  const last = useRef<number>();
  if (on) last.current = mine.indexOf(at);
  const here = on ? mine.indexOf(at) : Math.min(last.current ?? 0, Math.max(0, mine.length - 1));
  const show = (n: number) => {
    const m = moveTo(parts, mine[n] ?? -1);
    if (m) send(m);
  };
  const step = (d: 1 | -1) => (on ? show(here + d) : d === 1 ? show(here) : undefined);
  usePedalKeys({ next: () => step(1), prev: () => step(-1), black: () => send({ black: !pos.black }) });
  const listBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (on) listBtn.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [on, here]);
  const slide = parts[mine[here] ?? -1]?.slide;
  const after = on ? parts[mine[here + 1] ?? -1]?.slide : undefined;

  return (
    <div className="min-h-screen pb-40">
      <header className="sticky top-0 z-30 glass border-b border-line/60">
        <div className="max-w-3xl mx-auto px-3 h-14 flex items-center gap-2">
          <button className="icon-btn" onClick={onLeave} aria-label="Leave"><X size={20} /></button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate flex items-center gap-1.5"><Mic size={16} className="text-accent shrink-0" /> Message · {set.name || set.service}</div>
            <div className="text-xs text-muted truncate" role="status">
              {note || (pos.loop ? 'On the screens: the welcome loop' : pos.black ? 'The screens are black' : on ? `Your slide ${here + 1} of ${mine.length} is on the screens` : `On the screens: ${title ?? 'songs'}`)}
            </div>
          </div>
          <button className="h-11 w-11 shrink-0 grid place-items-center rounded-xl bg-raised" onClick={onProjector} aria-label="Projector: only the slides, full screen" title="Only the slides, full screen"><Tv size={18} /></button>
          <button className={`h-11 px-3 rounded-xl text-sm font-semibold flex items-center gap-1.5 ${pos.black ? 'bg-ink text-bg' : 'bg-raised'}`} onClick={() => send({ black: !pos.black })}>
            {pos.black ? <Eye size={17} /> : <EyeOff size={17} />} {pos.black ? 'Show' : 'Black'}
          </button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-3 pt-3 space-y-3">
        {slide ? (
          <div className="flex items-center gap-3">
            <div className={`w-[56%] shrink-0 rounded-xl overflow-hidden ring-2 ${on ? 'ring-ok' : 'ring-line/60 opacity-70'}`}><SlideView slide={slide} style={style} black={on && pos.black} /></div>
            <div className="min-w-0 text-xs text-muted space-y-1">
              <div className={`font-bold uppercase tracking-wider ${on ? 'text-ok' : 'text-praise'}`}>{on ? 'Showing now' : 'Not showing yet'}</div>
              {after && <div className="line-clamp-3"><b className="text-ink">Next:</b> {after.title || after.lines[0]}</div>}
              {on && !after && <div>Last slide of the message</div>}
            </div>
          </div>
        ) : (
          <div className="card p-5 text-center space-y-1">
            <p className="font-semibold">No message slides yet</p>
            <p className="text-sm text-muted">Add your topic, points and Bible verses here. Nothing shows until you tap <b>Show</b>.</p>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Add to the message">
          {MSG_KINDS.map((k) => (
            <button key={k.kind} className="btn-soft h-11 px-1 text-xs !gap-1" onClick={() => setForm(k.kind)}><Plus size={14} className="shrink-0" /> {k.kind === 'verse' ? 'Verse' : k.label}</button>
          ))}
        </div>
        <button className="btn-soft h-11 w-full text-sm" onClick={() => setPaste(true)}><ClipboardPaste size={16} /> Paste sermon notes</button>

        <ol className="space-y-1.5" aria-label="Message slides">
          {mine.map((i, n) => {
            const p = parts[i]!, now = on && n === here;
            const kind = set.items[p.item]?.msg;
            return (
              <li key={i}>
                <button ref={now ? listBtn : undefined} onClick={() => show(n)} aria-current={now || undefined} style={{ scrollMarginTop: 70, scrollMarginBottom: 170 }}
                  className={`w-full min-h-14 rounded-xl px-3 py-2 border-2 flex items-center gap-3 text-left active:scale-[0.99] ${now ? 'border-accent bg-accent text-accent-ink' : 'border-line/60 bg-surface'}`}>
                  <span className={`shrink-0 ${now ? '' : 'text-accent'}`}><MsgIcon kind={kind} size={18} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug line-clamp-2">{p.slide.title || msgLabel(kind)}</span>
                    {p.slide.lines[0] && <span className={`block text-xs line-clamp-2 ${now ? 'opacity-85' : 'text-muted'}`}>{p.slide.lines.join(' ')}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-line/60 safe-bottom">
        <div className="max-w-3xl mx-auto px-3 py-2 space-y-2">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar" role="group" aria-label="Tell the band">
            {CALLS.map((t) => (
              <button key={t} className="shrink-0 h-9 px-3 rounded-full text-xs font-semibold border border-line/70 bg-surface whitespace-nowrap flex items-center gap-1.5"
                onClick={() => { send({ band: { text: t, at: Date.now() } }); setNote(`Sent to the band: ${t}`); }}><Music size={13} className="text-accent" /> {t}</button>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn-soft h-14 flex-1" disabled={!on || here === 0} onClick={() => step(-1)}><ChevronLeft size={22} /> Back</button>
            {on
              ? <button className="btn-primary h-14 flex-[2]" disabled={here >= mine.length - 1} onClick={() => step(1)}>Next <ChevronRight size={22} /></button>
              : <button className="btn-primary h-14 flex-[2]" disabled={!mine.length} onClick={() => show(here)}>{last.current === undefined ? 'Show the message' : 'Back to the message'}</button>}
          </div>
        </div>
      </div>

      {paste && (
        <SermonSheet hasMessage={false} onClose={() => setPaste(false)}
          onAdd={(ds) => { ds.forEach((d) => add(d, false)); setPaste(false); setNote(`Added ${ds.length} slides to the message`); }} />
      )}
      {form && (
        <MessageSheet kind={form} onClose={() => setForm(null)}
          onSave={(d) => { add(d, false); setForm(null); setNote('Added to the message'); }}
          onShow={(d) => { add(d, true); setForm(null); setNote('Showing it now…'); }} />
      )}
    </div>
  );
}
