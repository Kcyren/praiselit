import { useState } from 'react';
import { ArrowDown, ArrowUp, Music, Plus, Trash2 } from 'lucide-react';
import { Sheet } from '../pages/SongPage';
import { Segmented } from './ui';
import { PARTS, partFields, partKey, partOf, type Part } from '../lib/songSlides';
import type { DeckSlide } from '../lib/sets';

type SongType = 'praise' | 'worship';
type Lang = 'en' | 'tl';

const TYPE_OPTS = [{ value: 'praise' as const, label: 'Praise' }, { value: 'worship' as const, label: 'Worship' }];
const LANG_OPTS = [{ value: 'en' as const, label: 'English' }, { value: 'tl' as const, label: 'Tagalog' }];

/** Asked when a title slide is added: is this a new song for My Songs? */
export function NewSongPrompt({ initialTitle, onSave, onSkip }: {
  initialTitle: string;
  onSave: (v: { title: string; type: SongType; language: Lang }) => void;
  onSkip: () => void;
}) {
  const [title, setTitle] = useState(initialTitle);
  const [type, setType] = useState<SongType>('praise');
  const [language, setLanguage] = useState<Lang>('en');
  return (
    <Sheet title="Is this a new song?" onClose={onSkip}>
      <div className="px-3 pb-2 space-y-3">
        <p className="text-sm text-muted">
          Save it to <b className="text-ink">My Songs</b> as you type. This title slide and the slides after it (up to the next title slide) become the song. Mark each slide as Verse 1, Chorus, Intro… with the part button above the slide.
        </p>
        <label className="block">
          <span className="text-sm font-medium">Song title</span>
          <input autoFocus className="input mt-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Goodness of God"
            onKeyDown={(e) => e.key === 'Enter' && title.trim() && onSave({ title: title.trim(), type, language })} />
        </label>
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
          <div>
            <span className="text-sm font-medium">Praise or worship?</span>
            <div className="mt-1"><Segmented full value={type} onChange={setType} options={TYPE_OPTS} /></div>
          </div>
          <div>
            <span className="text-sm font-medium">Language</span>
            <div className="mt-1"><Segmented full value={language} onChange={setLanguage} options={LANG_OPTS} /></div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button className="btn-soft" onClick={onSkip}>Just a title slide</button>
          <button className="btn-primary" disabled={!title.trim()} onClick={() => onSave({ title: title.trim(), type, language })}>
            <Music size={17} /> <span className="sm:hidden">Save song</span><span className="hidden sm:inline">Save to My Songs</span>
          </button>
        </div>
      </div>
    </Sheet>
  );
}

const PART_OPTIONS: Part[] = PARTS.flatMap((p): Part[] => (p.numbered ? [1, 2, 3, 4, 5, 6].map((n) => ({ type: p.type, number: n })) : [{ type: p.type }]));
const optValue = (p: Part) => `${p.type}|${p.number ?? ''}`;
const fromValue = (v: string): Part => { const [type, n] = v.split('|'); return { type: type as Part['type'], number: n ? Number(n) : undefined }; };
const optLabel = (p: Part) => partFields(p).label!;

export interface SongEdit {
  title: string;
  artist: string;
  type: SongType;
  language: Lang;
  parts: { part: Part; text: string }[];
}

/** The song's details and its parts (one row per slide), with the words to edit. */
export function SongPartsSheet({ title, artist, type, language, slides, focus, onSave, onClose }: {
  title: string; artist: string; type: SongType; language: Lang;
  /** The song's slides after its title slide. */
  slides: DeckSlide[];
  /** Row to scroll to first (the slide that was selected). */
  focus?: number;
  onSave: (v: SongEdit) => void;
  onClose: () => void;
}) {
  const [t, setT] = useState(title);
  const [a, setA] = useState(artist);
  const [ty, setTy] = useState<SongType>(type);
  const [lang, setLang] = useState<Lang>(language);
  const [rows, setRows] = useState(() => {
    let last: Part | undefined;
    return slides
      .filter((s) => s.kind === 'lyrics' || s.kind === 'note')
      .map((s) => {
        const part = partOf(s) ?? last ?? { type: 'verse' as const, number: 1 };
        last = part;
        return { id: Math.random().toString(36).slice(2), part, text: s.lines.map((l) => (l.includes('\n') ? l.split('\n').pop()! : l)).join('\n') };
      });
  });
  const add = (type: Part['type']) => {
    let part: Part = { type, number: PARTS.find((p) => p.type === type)?.numbered ? 1 : undefined };
    if (type === 'verse' || type === 'pre-chorus' || type === 'bridge') {
      const n = rows.reduce((m, r) => (r.part.type === type ? Math.max(m, r.part.number ?? 1) : m), 0);
      part = { type, number: n + 1 };
    }
    // A repeat of a part already written (e.g. the chorus again) starts with its words.
    const again = rows.find((r) => partKey(r.part) === partKey(part));
    setRows((rs) => [...rs, { id: Math.random().toString(36).slice(2), part, text: again?.text ?? '' }]);
  };
  const set = (id: string, patch: Partial<(typeof rows)[number]>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) => setRows((rs) => { const n = [...rs]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x!); return n; });

  return (
    <Sheet title="Song in My Songs" onClose={onClose}>
      <div className="px-3 pb-2 space-y-3">
        <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium">Title</span>
            <input className="input mt-1" value={t} onChange={(e) => setT(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Artist (optional)</span>
            <input className="input mt-1" value={a} onChange={(e) => setA(e.target.value)} />
          </label>
          <div>
            <span className="text-sm font-medium">Praise or worship?</span>
            <div className="mt-1"><Segmented full value={ty} onChange={setTy} options={TYPE_OPTS} /></div>
          </div>
          <div>
            <span className="text-sm font-medium">Language</span>
            <div className="mt-1"><Segmented full value={lang} onChange={setLang} options={LANG_OPTS} /></div>
          </div>
        </div>

        <div>
          <div className="text-sm font-medium">Parts <span className="text-muted font-normal">· each is a slide</span></div>
          {!rows.length && <p className="text-sm text-muted mt-1">No parts yet. Add a verse, chorus, intro… below.</p>}
          <ol className="mt-2 space-y-2">
            {rows.map((r, i) => (
              <li key={r.id} className="rounded-lg border border-line/70 bg-raised/40 p-2" ref={i === focus ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}>
                <div className="flex items-center gap-1">
                  <select className="h-9 rounded-md bg-raised px-2 text-sm font-semibold flex-1 min-w-0" value={optValue(r.part)} onChange={(e) => set(r.id, { part: fromValue(e.target.value) })} aria-label="Part">
                    {PART_OPTIONS.map((p) => <option key={optValue(p)} value={optValue(p)}>{optLabel(p)}</option>)}
                  </select>
                  <button className="icon-btn h-9 w-9" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={16} /></button>
                  <button className="icon-btn h-9 w-9" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={16} /></button>
                  <button className="icon-btn h-9 w-9 text-red-400" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} aria-label="Remove part"><Trash2 size={16} /></button>
                </div>
                <textarea className="input mt-1.5 h-24 py-2 text-sm" value={r.text} onChange={(e) => set(r.id, { text: e.target.value })} placeholder="Type the words for this part (one line per row)" />
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {(['intro', 'verse', 'pre-chorus', 'chorus', 'bridge', 'tag', 'interlude', 'ending', 'outro'] as const).map((type) => (
              <button key={type} className="h-8 px-2.5 rounded-full bg-raised hover:bg-line/60 text-xs font-medium flex items-center gap-1" onClick={() => add(type)}>
                <Plus size={13} /> {PARTS.find((p) => p.type === type)!.label}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-muted">Saved to My Songs on this device and kept in step with these slides.</p>
        <button className="btn-primary w-full" disabled={!t.trim()} onClick={() => onSave({ title: t.trim(), artist: a.trim(), type: ty, language: lang, parts: rows.map(({ part, text }) => ({ part, text })) })}>
          <Music size={18} /> Save song
        </button>
      </div>
    </Sheet>
  );
}
