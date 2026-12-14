import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, EyeOff, FileUp, Loader2, Presentation, Sparkles, ListMusic, ChevronLeft } from 'lucide-react';
import { canonicalHeader, guessKey, guessSongType, isPlainTitle, slidesToSongBody, type SectionType } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { useSettings } from '../lib/settings';
import { useSets, songItem, weekAfter } from '../lib/sets';
import { looksLikeTitleSlide, readPptx, slideTextLines, type PptSlide } from '../lib/pptread';
import { check, libraryTypeModel, saveChecked, type Candidate } from '../lib/songimport';
import { uid } from '../lib/db';
import { PageHeader } from '../components/ui';
import { Tip } from '../components/Tip';
import { CandidateCard } from './ImportSongsPage';

type Label = SectionType | 'cont' | '';

interface Mark {
  /** A new song starts on this slide. */
  start: boolean;
  /** The song's title (when start). */
  title: string;
  /** This slide only shows the title: its words are not lyrics. */
  titleOnly: boolean;
  label: Label;
  skip: boolean;
}

const LABELS: { v: Label; label: string; short: string }[] = [
  { v: '', label: 'No name', short: '—' },
  { v: 'verse', label: 'Verse', short: 'V' },
  { v: 'chorus', label: 'Chorus', short: 'C' },
  { v: 'pre-chorus', label: 'Pre-Chorus', short: 'Pre' },
  { v: 'bridge', label: 'Bridge', short: 'B' },
  { v: 'tag', label: 'Tag', short: 'Tag' },
  { v: 'cont', label: 'Continues ↑', short: '↑' },
];

const smart = (t: string) => t.trim().toLowerCase().replace(/(^|[\s(“"'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());

/** "Verse 1" / "Chorus:" typed as the first line of a slide names its part; it isn't sung. */
function partOnSlide(s: PptSlide): { label: Label; lines: string[] } {
  const lines = slideTextLines(s);
  const type = lines.length > 1 ? canonicalHeader(lines[0]!)?.replace(/^\[|\]$|\s*\d+/g, '').toLowerCase() : undefined;
  return type ? { label: type as Label, lines: lines.slice(1) } : { label: '', lines };
}

/** Slides holding nothing but a song's name in plain text ("Way Maker"), right before its words. */
function plainTitleSlides(slides: PptSlide[]): Set<number> {
  const filled = slides.map((s, i) => ({ i, lines: slideTextLines(s) })).filter((s) => s.lines.length);
  const single = filled.filter((s) => s.lines.length === 1);
  // Decks that show one line at a time: a short line is probably sung.
  if (single.length > filled.length * 0.45) return new Set();
  return new Set(filled.filter((s, n) => s.lines.length === 1 && isPlainTitle(s.lines[0]!) && !canonicalHeader(s.lines[0]!)
    && (filled[n + 1]?.lines.length ?? 0) > 1
    && single.filter((o) => o.lines[0]!.toLowerCase() === s.lines[0]!.toLowerCase()).length === 1).map((s) => s.i));
}

function initialMarks(slides: PptSlide[]): Mark[] {
  const plain = plainTitleSlides(slides);
  return slides.map((s, i) => {
    const title = looksLikeTitleSlide(s) || plain.has(i);
    return {
      start: i === 0 || title,
      title: title ? smart(s.title || slideTextLines(s).join(' ')) : '',
      titleOnly: title,
      label: partOnSlide(s).label,
      skip: !!s.hidden,
    };
  });
}

interface Group {
  title: string;
  slides: number[];
}

function groupSongs(slides: PptSlide[], marks: Mark[]): Group[] {
  const out: Group[] = [];
  slides.forEach((_, i) => {
    const m = marks[i]!;
    if (m.skip) return;
    if (m.start || !out.length) out.push({ title: m.title, slides: [] });
    if (!m.titleOnly) out[out.length - 1]!.slides.push(i);
  });
  return out.filter((g) => g.slides.length);
}

/** Add songs from the pastor's PowerPoint: split it into songs, name the parts (optional), save. */
export function PptImportPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const library = useLibrary((s) => s.songs);
  const model = useMemo(() => libraryTypeModel(library), [library]);
  const createSet = useSets((s) => s.create);
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [slides, setSlides] = useState<PptSlide[] | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [step, setStep] = useState<'slides' | 'check'>('slides');
  const [cands, setCands] = useState<Candidate[]>([]);
  const [makeLineup, setMakeLineup] = useState(params.get('lineup') === '1');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ added: number; lineupId?: string } | null>(null);

  const open = async (f: File | undefined) => {
    if (!f) return;
    setError(null);
    if (!/\.pptx$/i.test(f.name)) {
      setError(/\.ppt$/i.test(f.name) ? 'This is an old .ppt file. Open it in PowerPoint and use File › Save As › PowerPoint Presentation (.pptx), then add it here.' : 'Please choose a PowerPoint file (.pptx).');
      return;
    }
    setReading(true);
    try {
      const s = await readPptx(f);
      if (!s.some((x) => x.lines.length || x.title)) throw new Error('No words found in this PowerPoint. If the words are pictures, use “Take a photo” or “Upload picture” instead.');
      setFileName(f.name.replace(/\.pptx$/i, ''));
      setSlides(s);
      setMarks(initialMarks(s));
      setStep('slides');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
    }
  };

  const groups = useMemo(() => (slides ? groupSongs(slides, marks) : []), [slides, marks]);
  const setMark = (i: number, p: Partial<Mark>) => setMarks((ms) => ms.map((m, k) => (k === i ? { ...m, ...p } : m)));

  const toCheck = () => {
    if (!slides) return;
    const list: Candidate[] = groups.map((g, n) => {
      const body = slidesToSongBody(g.slides.map((i) => {
        const l = marks[i]!.label;
        return { lines: partOnSlide(slides[i]!).lines, label: l && l !== 'cont' ? l : undefined, continues: l === 'cont' };
      }));
      const first = slideTextLines(slides[g.slides[0]!]!)[0] ?? '';
      const title = g.title.trim() || smart(first.slice(0, 40)) || `Song ${n + 1}`;
      const guess = guessSongType({ title, body }, model);
      return {
        key: uid(), file: fileName, title, body, songKey: guessKey(body), artist: '',
        type: guess.type, typeUnsure: guess.confidence < 0.65, typeNote: guess.confidence < 0.65 ? 'Not sure: please check' : 'Guessed from the words',
      };
    });
    setCands(list);
    setStep('check');
  };

  const checked = useMemo(() => check(cands, library), [cands, library]);
  const adding = checked.filter((c) => c.included).length;

  const save = async () => {
    useSettings.getState().set({ rightsAcknowledged: true });
    setSaving(true);
    try {
      const r = await saveChecked(checked);
      let lineupId: string | undefined;
      if (makeLineup) {
        // Songs in PowerPoint order: new ones just saved, or the song you already had.
        const ids: string[] = [];
        let k = 0;
        for (const c of checked) {
          if (c.included) ids.push(r.ids[k++]!);
          else if (c.match && !c.match.id.startsWith('batch:')) ids.push(c.match.id);
        }
        const f = await createSet(fileName || 'From PowerPoint', { service: 'Sunday Service', scheduledAt: weekAfter(undefined), items: ids.map(songItem) });
        lineupId = f.id;
      }
      setDone({ added: r.added, lineupId });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const picker = <input ref={fileRef} type="file" accept=".pptx,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />;

  if (done) {
    return (
      <div className="max-w-xl mx-auto px-4 md:px-8 py-16 text-center">
        <div className="mx-auto h-16 w-16 rounded-full bg-ok/15 text-ok grid place-items-center mb-5"><Check size={32} /></div>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold">{done.added} song{done.added === 1 ? '' : 's'} added</h1>
        <p className="text-muted mt-2">Saved on this device and ready offline.{done.lineupId ? ' A lineup with these songs is ready too.' : ''}</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          {done.lineupId && <Link to={`/lineups/${done.lineupId}`} className="btn-primary"><ListMusic size={18} /> Open the lineup</Link>}
          <Link to="/library?f=mine" className={done.lineupId ? 'btn-soft' : 'btn-primary'}>Open My Songs <ArrowRight size={18} /></Link>
        </div>
      </div>
    );
  }

  if (reading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <Loader2 size={36} className="animate-spin mx-auto text-accent" />
        <h1 className="font-serif text-2xl font-semibold mt-5">Reading the slides…</h1>
      </div>
    );
  }

  if (!slides) {
    return (
      <div className="max-w-3xl mx-auto pb-16">
        <PageHeader back="/library/import" title="Songs from a PowerPoint" subtitle="Your pastor's slides become songs (and a lineup) in a few taps." />
        <div className="px-4 md:px-8 space-y-5">
          {picker}
          <button className="w-full card p-8 md:p-12 border-2 border-dashed border-line hover:border-accent/60 text-center" onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void open(e.dataTransfer.files[0]); }}>
            <Presentation size={36} className="mx-auto text-accent" />
            <div className="font-semibold text-lg mt-3">Choose a PowerPoint (.pptx)</div>
            <div className="text-muted text-sm mt-1">Read on this device. Nothing is uploaded.</div>
          </button>
          {error && <div className="card p-3 text-sm border-danger/50 text-danger">{error}</div>}
          <ol className="card p-4 space-y-2 text-sm list-decimal pl-8">
            <li>Pick the file. Each slide is shown in order.</li>
            <li>Check where each <b>song starts</b> and its <b>title</b> (we guess from title slides).</li>
            <li><b>Optional:</b> name the parts (Verse, Chorus…). Leave them blank if you like: numbering is automatic.</li>
            <li>Choose Praise or Worship, then save. Tick “Also make a lineup” to get this Sunday's order too.</li>
          </ol>
        </div>
      </div>
    );
  }

  if (step === 'check') {
    return (
      <div className="max-w-4xl mx-auto pb-32">
        <PageHeader back={() => setStep('slides')} title="Check the songs" subtitle={`${checked.length} song${checked.length === 1 ? '' : 's'} from “${fileName}”`} />
        <div className="px-4 md:px-8 space-y-3">
          <label className="card p-3 flex items-center gap-3 cursor-pointer">
            <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={makeLineup} onChange={(e) => setMakeLineup(e.target.checked)} />
            <span className="text-sm"><b>Also make a lineup</b> with these songs in this order (for next Sunday; you can change the date).</span>
          </label>
          <ol className="space-y-3">
            {checked.map((c) => (
              <CandidateCard key={c.key} c={c} canMerge={false} onMerge={() => undefined} onChange={(p) => setCands((l) => l.map((x) => (x.key === c.key ? { ...x, ...p } : x)))} />
            ))}
          </ol>
        </div>
        <div className="fixed bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60 safe-bottom">
          <div className="max-w-4xl mx-auto px-4 md:px-8 py-3 flex items-center gap-3">
            <button className="btn-ghost" onClick={() => setStep('slides')}><ChevronLeft size={18} /> Slides</button>
            <span className="flex-1" />
            <button className="btn-primary" disabled={(!adding && !makeLineup) || saving} onClick={save}>
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} {adding ? `Add ${adding} song${adding === 1 ? '' : 's'}` : 'Make lineup'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- slides
  let songNo = 0;
  return (
    <div className="max-w-5xl mx-auto pb-32">
      {picker}
      <PageHeader back="/library/import" title={fileName} subtitle={`${slides.length} slides · ${groups.length} song${groups.length === 1 ? '' : 's'} found`}
        actions={<button className="btn-soft h-10 px-3" onClick={() => fileRef.current?.click()}><FileUp size={16} /> Other file</button>} />
      <div className="px-4 md:px-8 md:grid md:grid-cols-[13rem_1fr] md:gap-6">
        <aside className="hidden md:block">
          <div className="sticky top-4 card p-3 space-y-1">
            <div className="section-title mb-1">Songs</div>
            {groups.map((g, i) => (
              <a key={i} href={`#ppt-${g.slides[0]}`} className="block text-sm truncate rounded-lg px-2 py-1.5 hover:bg-raised">{i + 1}. {g.title || 'Untitled'}</a>
            ))}
          </div>
        </aside>
        <div className="space-y-3">
          <Tip id="ppt-import-how" title="How this works">
            Tap <b>New song starts here</b> on the first slide of each song and type its title. Parts are optional: tap <b>V</b>, <b>C</b>… to name them,
            or <b>↑</b> when a slide continues the slide before it. Numbering (Verse 1, Verse 2) is automatic.
          </Tip>
          {slides.map((s, i) => {
            const m = marks[i]!;
            if (m.start && !m.skip) songNo++;
            return (
              <div key={i} id={`ppt-${i}`} className={`card p-3 scroll-mt-20 ${m.skip ? 'opacity-50' : ''} ${m.start && !m.skip ? 'border-accent/60' : ''}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="pill bg-raised text-xs">Slide {s.n}</span>
                  <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                    <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={m.start} disabled={i === 0} onChange={(e) => setMark(i, { start: e.target.checked })} />
                    New song starts here
                  </label>
                  <span className="flex-1" />
                  <button className={`btn-ghost h-8 px-2 text-xs ${m.skip ? 'text-accent' : ''}`} onClick={() => setMark(i, { skip: !m.skip })}><EyeOff size={14} /> {m.skip ? 'Skipped' : 'Skip slide'}</button>
                </div>
                {m.start && !m.skip && (
                  <div className="mt-2 flex flex-col sm:flex-row sm:items-center gap-2">
                    <span className="text-xs font-semibold text-accent shrink-0">Song {songNo}</span>
                    <input className="input h-10 sm:flex-1 shrink-0" value={m.title} placeholder="Song title" onChange={(e) => setMark(i, { title: e.target.value })} />
                    <label className="flex items-center gap-2 text-xs text-muted cursor-pointer shrink-0">
                      <input type="checkbox" checked={m.titleOnly} onChange={(e) => setMark(i, { titleOnly: e.target.checked })} /> This slide is only the title
                    </label>
                  </div>
                )}
                <div className={`mt-2 rounded-xl bg-raised px-3 py-2 text-sm whitespace-pre-line leading-snug ${m.titleOnly ? 'italic text-muted' : ''}`}>
                  {s.title && <div className="font-semibold">{s.title}</div>}
                  {s.lines.join('\n') || <span className="text-muted">(no words)</span>}
                </div>
                {!m.skip && !m.titleOnly && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted mr-1">Part:</span>
                    {LABELS.map((l) => (
                      <button key={l.v} title={l.label} onClick={() => setMark(i, { label: l.v })} className={`chip h-8 px-2.5 text-xs ${m.label === l.v ? 'chip-on' : ''}`}>
                        {l.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div className="fixed bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60 safe-bottom">
        <div className="max-w-5xl mx-auto px-4 md:px-8 py-3 flex items-center gap-3">
          <span className="text-sm text-muted flex-1 truncate"><Sparkles size={14} className="inline -mt-0.5" /> {groups.length} song{groups.length === 1 ? '' : 's'}: {groups.map((g) => g.title || 'Untitled').join(' · ')}</span>
          <button className="btn-primary shrink-0" disabled={!groups.length} onClick={toCheck}>Next <ArrowRight size={18} /></button>
        </div>
      </div>
    </div>
  );
}
