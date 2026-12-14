import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Download, Loader2, Type, Heading, ListOrdered } from 'lucide-react';
import { findBibleRefs, formatBibleRef } from '@psalter/core';
import { getPassage, passageLines, translationById, useBible, TRANSLATIONS } from '../lib/bible';
import { MSG_KINDS, type MessageDraft, type MsgKind } from '../lib/message';
import { Sheet } from '../pages/SongPage';

export const MsgIcon = ({ kind, size = 16 }: { kind?: MsgKind; size?: number }) =>
  kind === 'topic' ? <Heading size={size} /> : kind === 'point' ? <ListOrdered size={size} /> : kind === 'verse' ? <BookOpen size={size} /> : <Type size={size} />;

/** Add or change one slide of the Message: topic, point, Bible verse (looked up by its reference) or text. */
export function MessageSheet({ initial, kind: first = 'point', onSave, onShow, onClose }: {
  initial?: MessageDraft;
  kind?: MsgKind;
  onSave: (d: MessageDraft) => void;
  /** While leading: also put it on the screens now. */
  onShow?: (d: MessageDraft) => void;
  onClose: () => void;
}) {
  const [msg, setMsg] = useState<MsgKind>(initial?.msg ?? first);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [text, setText] = useState(initial?.text ?? '');
  const [missing, setMissing] = useState(false);
  const k = MSG_KINDS.find((x) => x.kind === msg)!;
  const bible = useBible();
  const { load } = bible;
  useEffect(() => void load(), [load]);

  const ref = useMemo(() => (msg === 'verse' ? findBibleRefs(title)[0] : undefined), [msg, title]);
  const refKey = ref ? `${ref.book}:${ref.chapter}:${ref.from ?? ''}:${ref.to ?? ''}` : '';
  /** The words last looked up: they may be replaced by the next verse, words typed by hand are kept. */
  const looked = useRef(initial?.msg === 'verse' ? null : '');
  const ids = [bible.main, ...(bible.second ? [bible.second] : [])].filter((id) => bible.installed.includes(id));
  const idKey = ids.join();
  useEffect(() => {
    if (!ref || !bible.ready || !idKey) return void setMissing(false);
    if (looked.current === null) { looked.current = text; return; } // opened to edit: keep its words
    if (text.trim() && text !== looked.current) return;
    let live = true;
    void (async () => {
      const lines: string[] = [];
      for (const id of idKey.split(',')) {
        const p = await getPassage(id, ref);
        if (!p?.verses.length) continue;
        if (idKey.includes(',')) lines.push(`${p.ref} (${p.translation.short})`);
        lines.push(...passageLines(p, p.verses.length > 1));
      }
      if (!live) return;
      setMissing(!lines.length);
      looked.current = lines.join('\n');
      setText(looked.current);
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refKey, idKey, bible.ready]);

  const draft = (): MessageDraft => {
    let t = title.trim();
    // "john 3:16" → "John 3:16 (KJV)"
    if (ref && msg === 'verse' && text === looked.current && text && !initial && t.toLowerCase() === ref.text.trim().toLowerCase())
      t = `${formatBibleRef(ref, translationById(ids[0] ?? '')?.lang)}${ids.length === 1 ? ` (${translationById(ids[0]!)!.short})` : ''}`;
    return { msg, title: t, text: text.trim() };
  };
  const ready = !!(title.trim() || text.trim());
  const offer = TRANSLATIONS.filter((t) => t.suggested);

  return (
    <Sheet title={initial ? 'Change this slide' : 'Add to the Message'} onClose={onClose}>
      <div className="px-3 pb-3 space-y-3">
        <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Kind of slide">
          {MSG_KINDS.map((x) => (
            <button key={x.kind} role="radio" aria-checked={x.kind === msg} onClick={() => setMsg(x.kind)}
              className={`h-14 rounded-xl text-xs font-semibold flex flex-col items-center justify-center gap-1 border-2 ${x.kind === msg ? 'border-accent bg-accent/15 text-accent' : 'border-transparent bg-raised'}`}>
              <MsgIcon kind={x.kind} size={18} /> {x.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{k.hint}.</p>
        <input className="input text-base" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={k.heading} aria-label={msg === 'verse' ? 'Bible verse' : 'Heading'} maxLength={200} />
        {msg === 'verse' && bible.ready && !bible.installed.length && (
          <div className="rounded-xl bg-raised p-3 space-y-2 text-sm">
            <p>Get a Bible once (needs internet) and the words come in by themselves. Or type the words below.</p>
            <div className="flex flex-wrap gap-2">
              {offer.map((t) => (
                <button key={t.id} className="btn-soft h-10 px-3 text-sm bg-surface" disabled={!!bible.downloading} onClick={() => void bible.download(t.id)}>
                  {bible.downloading?.id === t.id ? <><Loader2 size={15} className="animate-spin" /> {Math.round(bible.downloading.progress * 100)}%</> : <><Download size={15} /> {t.short} · {t.mb} MB</>}
                </button>
              ))}
            </div>
            {bible.error && <p className="text-danger">{bible.error}</p>}
          </div>
        )}
        {missing && <p className="text-sm text-praise">That verse isn&apos;t in your Bible. Check the number, or type the words.</p>}
        <textarea className="input min-h-[130px] py-2 text-base" value={text} onChange={(e) => setText(e.target.value)} placeholder={k.words} aria-label="Words" maxLength={6000} />
        <p className="text-xs text-muted">Long words continue on the next slide by themselves.</p>
        {onShow && <button className="btn-primary w-full" disabled={!ready} onClick={() => onShow(draft())}>Show it now</button>}
        <button className={`${onShow ? 'btn-soft' : 'btn-primary'} w-full`} disabled={!ready} onClick={() => onSave(draft())}>{initial ? 'Save' : onShow ? 'Add for later' : 'Add slide'}</button>
      </div>
    </Sheet>
  );
}
