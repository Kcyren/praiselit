import { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ClipboardPaste, Merge, Trash2 } from 'lucide-react';
import { findBibleRefs } from '@psalter/core';
import { MSG_KINDS, messageSlides, type MessageDraft, type MsgKind } from '../lib/message';
import { parseSermon, type SermonDraft } from '../lib/sermon';
import { getPassage, passageLines, useBible } from '../lib/bible';
import { DEFAULT_STYLE, loadSlideStyle, type SlideStyle } from '../lib/sets';
import { Sheet } from '../pages/SongPage';
import { SlideView } from './SlideView';
import { MsgIcon } from './MessageSheet';

/**
 * Paste the pastor's sermon notes: they become the Message slides. First a check list of every slide
 * found (fix, change its kind, join or remove), then they are added at once.
 */
export function SermonSheet({ hasMessage, onAdd, onClose }: {
  /** The Message already has slides: ask whether to add after them or replace them. */
  hasMessage: boolean;
  onAdd: (drafts: MessageDraft[], replace: boolean) => void;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [drafts, setDrafts] = useState<SermonDraft[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  useEffect(() => void loadSlideStyle().then(setStyle), []);
  const bible = useBible();
  const { load } = bible;
  useEffect(() => void load(), [load]);

  // A verse written as a reference only: its words come from the Bible on this device.
  useEffect(() => {
    if (!drafts || !bible.ready || !bible.installed.includes(bible.main)) return;
    const empty = drafts.map((d, k) => (d.msg === 'verse' && !d.text.trim() ? k : -1)).filter((k) => k >= 0);
    if (!empty.length) return;
    let live = true;
    void (async () => {
      const found = await Promise.all(empty.map(async (k) => {
        const ref = findBibleRefs(drafts[k]!.title)[0];
        const p = ref ? await getPassage(bible.main, ref) : null;
        return p?.verses.length ? passageLines(p, p.verses.length > 1).join('\n') : '';
      }));
      if (live && found.some(Boolean)) setDrafts((ds) => ds && ds.map((d, k) => { const n = empty.indexOf(k); return n >= 0 && found[n] && !d.text.trim() ? { ...d, text: found[n]! } : d; }));
    })();
    return () => { live = false; };
  }, [drafts, bible.ready, bible.main, bible.installed]);

  const slides = useMemo(() => drafts?.map((d) => messageSlides(d, 0)) ?? [], [drafts]);
  const total = slides.reduce((n, s) => n + s.length, 0);
  const set = (k: number, patch: Partial<SermonDraft>) => setDrafts((ds) => ds && ds.map((d, i) => (i === k ? { ...d, ...patch } : d)));
  const join = (k: number) => setDrafts((ds) => {
    if (!ds?.[k + 1]) return ds;
    const a = ds[k]!, b = ds[k + 1]!;
    const text = [a.text, b.title, b.text].filter((x) => x.trim()).join('\n');
    return [...ds.slice(0, k), { ...a, text }, ...ds.slice(k + 2)];
  });
  const add = (replace: boolean) => drafts && onAdd(drafts.map(({ msg, title, text }) => ({ msg, title: title.trim(), text: text.trim() })), replace);

  if (!drafts)
    return (
      <Sheet title="Paste sermon notes" onClose={onClose}>
        <div className="px-3 pb-3 space-y-3">
          <p className="text-sm text-muted">Paste the pastor's notes as they are. <b>TITLE</b>, <b>POINT 1</b>, <b>POINT 1 VERSE</b>, <b>MAIN VERSE</b>, the <b>*reference*</b> and the <b>"verse"</b> each become the right slide. You check them before anything is added.</p>
          <textarea className="input min-h-[240px] py-2 text-sm font-mono" autoFocus value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Sermon notes"
            placeholder={'TITLE\nTHE GOD WHO ANSWERS BY FIRE\nANG DIYOS NA SUMASAGOT SA PAMAMAGITAN NG APOY\n1 Hari 18:1-46\n\nPOINT 1\nSTOP WAVERING BETWEEN TWO SIDES\n\nPOINT 1 VERSE\n*1 Hari 18:21*\n"Hanggang kailan kayo…"'} />
          <div className="flex gap-2">
            {'clipboard' in navigator && (
              <button className="btn-soft flex-1" onClick={() => void navigator.clipboard.readText().then(setNotes).catch(() => undefined)}><ClipboardPaste size={16} /> Paste</button>
            )}
            <button className="btn-primary flex-1" disabled={!notes.trim()} onClick={() => { const d = parseSermon(notes); setDrafts(d); setOpen(null); }}>Make the slides</button>
          </div>
        </div>
      </Sheet>
    );

  return (
    <Sheet title={`Check the slides (${total})`} onClose={onClose}>
      <div className="px-3 pb-3 space-y-2">
        {!drafts.length && <p className="text-sm text-muted">No slides found in those notes. Go back and check them.</p>}
        <p className="text-xs text-muted">Tap one to fix its words or change its kind. Long verses continue on the next slide by themselves.</p>
        <ol className="space-y-1.5" aria-label="Slides found">
          {drafts.map((d, k) => (
            <li key={k} className={`rounded-xl border-2 ${open === k ? 'border-accent' : 'border-transparent'} bg-raised`}>
              <button className="w-full flex items-center gap-2.5 p-2 text-left" onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k}>
                <span className="w-5 text-xs text-muted text-right shrink-0">{k + 1}</span>
                <div className="w-24 shrink-0 rounded-md overflow-hidden"><SlideView slide={slides[k]![0]!} style={style} /></div>
                <span className="min-w-0 flex-1">
                  <span className={`text-[0.6875rem] font-bold uppercase tracking-wider flex items-center gap-1 ${d.main ? 'text-praise' : 'text-accent'}`}><MsgIcon kind={d.msg} size={12} /> {d.label}{slides[k]!.length > 1 ? ` · ${slides[k]!.length} slides` : ''}</span>
                  <span className="block text-sm font-medium truncate">{d.title || d.text.split('\n')[0]}</span>
                </span>
              </button>
              {open === k && (
                <div className="px-2 pb-2 space-y-2">
                  <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Kind of slide">
                    {MSG_KINDS.map((x) => (
                      <button key={x.kind} role="radio" aria-checked={x.kind === d.msg} onClick={() => set(k, { msg: x.kind as MsgKind })}
                        className={`h-9 rounded-lg text-xs font-semibold ${x.kind === d.msg ? 'bg-accent text-accent-ink' : 'bg-surface'}`}>{x.label}</button>
                    ))}
                  </div>
                  <input className="input text-sm" value={d.title} onChange={(e) => set(k, { title: e.target.value })} aria-label="Heading" placeholder="Heading" />
                  <textarea className="input min-h-[90px] py-2 text-sm" value={d.text} onChange={(e) => set(k, { text: e.target.value })} aria-label="Words" placeholder="Words" />
                  <div className="flex gap-2">
                    <button className="btn-soft h-9 px-3 text-sm flex-1" disabled={k === drafts.length - 1} onClick={() => { join(k); }}><Merge size={15} /> Join with next</button>
                    <button className="btn-soft h-9 px-3 text-sm flex-1 text-danger" onClick={() => { setDrafts(drafts.filter((_, i) => i !== k)); setOpen(null); }}><Trash2 size={15} /> Remove</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
        <button className="btn-ghost w-full text-sm" onClick={() => setDrafts(null)}>Back to the notes</button>
        {hasMessage ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-soft" disabled={!drafts.length} onClick={() => add(false)}><ArrowDownToLine size={16} /> Add after</button>
            <button className="btn-primary" disabled={!drafts.length} onClick={() => add(true)}>Replace the Message</button>
          </div>
        ) : (
          <button className="btn-primary w-full" disabled={!drafts.length} onClick={() => add(false)}>Add {total} slides to the Message</button>
        )}
      </div>
    </Sheet>
  );
}
