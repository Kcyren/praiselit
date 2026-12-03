import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileUp, Camera, ClipboardPaste, Loader2, Check, CopyCheck, GitBranch, Sparkles, ChevronDown, Pencil, Merge,
  AlertTriangle, ShieldCheck, WifiOff, ArrowRight, X,
} from 'lucide-react';
import { importChordsOverLyrics, parseChordPro, toChordsAboveText, type SongType } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { useSettings } from '../lib/settings';
import { ACCEPT } from '../lib/docread';
import { check, fromText, mergeIntoPrevious, readFiles, saveChecked, type Candidate, type Checked, type FileReport } from '../lib/songimport';
import { PageHeader, Segmented } from '../components/ui';
import { ChordChart } from '../components/ChordChart';
import { Tip } from '../components/Tip';

type Stage = 'pick' | 'reading' | 'review' | 'done';

/** Add many songs at once from song sheets (PDF, Word, photos, text): found, split, checked for duplicates. */
export function ImportSongsPage() {
  const nav = useNavigate();
  const library = useLibrary((s) => s.songs);
  const [stage, setStage] = useState<Stage>('pick');
  const [defaultType, setDefaultType] = useState<SongType>('praise');
  const [progress, setProgress] = useState<{ file: string; label: string; fraction?: number; index: number; total: number } | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [reports, setReports] = useState<FileReport[]>([]);
  const [paste, setPaste] = useState<string | null>(null);
  const [result, setResult] = useState<{ added: number; versions: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const rightsAcknowledged = useSettings((s) => s.rightsAcknowledged);

  const checked = useMemo(() => check(candidates, library), [candidates, library]);
  const counts = useMemo(() => {
    const c = { new: 0, variant: 0, duplicate: 0, adding: 0 };
    for (const x of checked) {
      c[x.status]++;
      if (x.included) c.adding++;
    }
    return c;
  }, [checked]);

  const start = async (files: File[]) => {
    if (!files.length) return;
    setStage('reading');
    const names = files.map((f) => f.name);
    const { candidates: found, reports: rep } = await readFiles(
      files,
      (file, label, fraction) => setProgress({ file, label, fraction, index: names.indexOf(file), total: files.length }),
      defaultType,
    );
    setProgress(null);
    setReports((r) => [...r, ...rep]);
    setCandidates((c) => [...c, ...found]);
    setStage('review');
  };

  const addPasted = () => {
    if (!paste?.trim()) return;
    setCandidates((c) => [...c, ...fromText(paste, defaultType)]);
    setReports((r) => [...r, { file: 'Pasted text', songs: fromText(paste, defaultType).length, via: 'text' }]);
    setPaste(null);
    setStage('review');
  };

  const update = (key: string, patch: Partial<Candidate>) => setCandidates((list) => list.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  const save = async () => {
    if (!rightsAcknowledged) useSettings.getState().set({ rightsAcknowledged: true });
    setSaving(true);
    try {
      setResult(await saveChecked(checked));
      setStage('done');
    } finally {
      setSaving(false);
    }
  };

  const pickers = (
    <>
      <input ref={fileRef} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { void start([...(e.target.files ?? [])]); e.target.value = ''; }} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void start([...(e.target.files ?? [])]); e.target.value = ''; }} />
    </>
  );

  if (stage === 'done' && result) {
    return (
      <div className="max-w-xl mx-auto px-4 md:px-8 py-16 text-center">
        <div className="mx-auto h-16 w-16 rounded-full bg-ok/15 text-ok grid place-items-center mb-5"><Check size={32} /></div>
        <h1 className="font-serif text-3xl font-semibold">{result.added} song{result.added === 1 ? '' : 's'} added</h1>
        <p className="text-muted mt-2">
          {result.versions > 0 && <>{result.versions} of them {result.versions === 1 ? 'is a new chord version' : 'are new chord versions'} of songs you already had. </>}
          They're saved on this device and work offline.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link to="/library?f=mine" className="btn-primary">Open My Songs <ArrowRight size={18} /></Link>
          <button className="btn-soft" onClick={() => { setCandidates([]); setReports([]); setResult(null); setStage('pick'); }}>Add more files</button>
        </div>
      </div>
    );
  }

  if (stage === 'reading') {
    const pct = progress ? Math.round(((progress.index + (progress.fraction ?? 0)) / progress.total) * 100) : 0;
    return (
      <div className="max-w-xl mx-auto px-4 md:px-8 py-20 text-center">
        <Loader2 size={36} className="animate-spin mx-auto text-accent" />
        <h1 className="font-serif text-2xl font-semibold mt-5">Finding your songs…</h1>
        <p className="text-muted mt-2 truncate">{progress ? `${progress.file} · ${progress.label}` : 'Opening'}</p>
        <div className="h-2 rounded-full bg-raised mt-6 overflow-hidden">
          <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-muted mt-4">Everything is read on this device. Nothing is uploaded.</p>
      </div>
    );
  }

  if (stage === 'pick') {
    return (
      <div className="max-w-3xl mx-auto pb-16">
        <PageHeader back="/library" title="Add songs from files" subtitle="Song sheets with chords: we find each song, line up the chords, and skip the ones you already have." />
        <div className="px-4 md:px-8 space-y-5">
          {pickers}
          <button
            className={`w-full card p-8 md:p-12 border-2 border-dashed text-center transition ${dragging ? 'border-accent bg-accent/5' : 'border-line hover:border-accent/60'}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); void start([...e.dataTransfer.files]); }}
          >
            <FileUp size={36} className="mx-auto text-accent" />
            <div className="font-semibold text-lg mt-3">Choose files</div>
            <div className="text-muted text-sm mt-1">PDF, Word (.docx), photos or screenshots, text. You can pick many at once.</div>
            <div className="text-muted text-xs mt-3 hidden md:block">or drop them here</div>
          </button>
          <div className="grid grid-cols-2 gap-3">
            <button className="card p-4 flex items-center gap-3 text-left hover:shadow-lift transition" onClick={() => cameraRef.current?.click()}>
              <Camera className="text-accent shrink-0" />
              <span><span className="font-semibold block">Take a photo</span><span className="text-xs text-muted">of a printed sheet</span></span>
            </button>
            <button className="card p-4 flex items-center gap-3 text-left hover:shadow-lift transition" onClick={() => setPaste('')}>
              <ClipboardPaste className="text-accent shrink-0" />
              <span><span className="font-semibold block">Paste text</span><span className="text-xs text-muted">copied from a doc</span></span>
            </button>
          </div>

          <div className="card p-4 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium flex-1 min-w-[12rem]">Mark these songs as</span>
            <Segmented size="sm" value={defaultType} onChange={setDefaultType} options={[{ value: 'praise', label: 'Praise (fast)' }, { value: 'worship', label: 'Worship (slow)' }]} />
          </div>

          {paste !== null && (
            <div className="card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Paste song sheet</span>
                <button className="icon-btn" aria-label="Close" onClick={() => setPaste(null)}><X size={18} /></button>
              </div>
              <textarea
                autoFocus
                className="w-full h-64 rounded-xl bg-raised p-3 font-mono text-sm outline-none"
                placeholder={'AMAZING GRACE\nG        C       G\nAmazing grace how sweet the sound'}
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
              />
              <button className="btn-primary w-full" disabled={!paste.trim()} onClick={addPasted}>Find songs</button>
            </div>
          )}

          <Tip id="import-files-how" title="Works best with">
            Titles in CAPITALS (one song after another is fine), chords on the line above the words, and labels like “Chorus:” or “Verse 2:”.
            From Google Docs, use <b>File › Download › PDF</b>: PDFs line chords up most accurately.
          </Tip>

          <ul className="text-sm text-muted space-y-2 px-1">
            <li className="flex gap-2"><CopyCheck size={16} className="shrink-0 mt-0.5 text-ok" /> Same words and same chords as a song you have: skipped, no duplicates.</li>
            <li className="flex gap-2"><GitBranch size={16} className="shrink-0 mt-0.5 text-accent" /> Same words, different chords or key: added as another chord version of that song.</li>
            <li className="flex gap-2"><WifiOff size={16} className="shrink-0 mt-0.5" /> PDF, Word and text work offline. Photos need internet the first time only, to download the text reader.</li>
            <li className="flex gap-2"><ShieldCheck size={16} className="shrink-0 mt-0.5" /> Songs stay on this device, never on the Psalter server. For copyrighted songs, your church needs a licence (e.g. CCLI) to project or print them.</li>
          </ul>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- review
  return (
    <div className="max-w-4xl mx-auto pb-32">
      <PageHeader back="/library" title="Check your songs" subtitle={`${checked.length} found in ${reports.length} file${reports.length === 1 ? '' : 's'}`} />
      {pickers}
      <div className="px-4 md:px-8 space-y-4">
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="pill bg-accent/15 text-accent"><Sparkles size={14} /> {counts.new} new</span>
          {counts.variant > 0 && <span className="pill bg-raised"><GitBranch size={14} /> {counts.variant} new chord version{counts.variant === 1 ? '' : 's'}</span>}
          {counts.duplicate > 0 && <span className="pill bg-raised text-muted"><CopyCheck size={14} /> {counts.duplicate} already have</span>}
        </div>

        {reports.filter((r) => r.error || r.songs === 0).map((r) => (
          <div key={r.file} className="card p-3 flex gap-2 text-sm">
            <AlertTriangle size={16} className="text-praise shrink-0 mt-0.5" />
            <span><b>{r.file}:</b> {r.error ?? 'no songs found. Is it a picture? Try a clearer photo, or paste the text.'}</span>
          </div>
        ))}
        {reports.some((r) => r.via === 'ocr') && (
          <p className="text-sm text-muted flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> Songs read from photos are a best guess: open a preview and fix any words or chords before adding.</p>
        )}

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Set all to</span>
          <button className="chip" onClick={() => setCandidates((l) => l.map((c) => ({ ...c, type: 'praise' })))}>Praise</button>
          <button className="chip" onClick={() => setCandidates((l) => l.map((c) => ({ ...c, type: 'worship' })))}>Worship</button>
          <span className="flex-1" />
          <button className="chip" onClick={() => fileRef.current?.click()}><FileUp size={14} /> Add more files</button>
        </div>

        {checked.length === 0 && (
          <div className="card p-8 text-center text-muted">
            No songs found. <button className="underline text-accent" onClick={() => setStage('pick')}>Try another file</button>
          </div>
        )}

        <ol className="space-y-3">
          {checked.map((c, i) => (
            <CandidateCard
              key={c.key}
              c={c}
              canMerge={i > 0}
              onChange={(p) => update(c.key, p)}
              onMerge={() => setCandidates((l) => mergeIntoPrevious(l, i))}
            />
          ))}
        </ol>
      </div>

      <div className="fixed bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60 safe-bottom">
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-3 flex items-center gap-3">
          <p className="text-sm text-muted flex-1 hidden sm:block">Saved only on this device. You're responsible for the rights to songs you add.</p>
          <span className="flex-1 sm:hidden" />
          <button className="btn-ghost" onClick={() => nav('/library')}>Cancel</button>
          <button className="btn-primary" disabled={!counts.adding || saving} onClick={save}>
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Add {counts.adding} song{counts.adding === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusLine({ c }: { c: Checked }) {
  const where = c.matchInBatch ? 'earlier in these files' : 'in your library';
  if (c.status === 'duplicate')
    return <p className="text-sm text-muted flex gap-1.5"><CopyCheck size={15} className="shrink-0 mt-0.5 text-ok" /> Same words and chords as “{c.match?.title}” {where}. Skipped.</p>;
  if (c.status === 'variant')
    return <p className="text-sm flex gap-1.5"><GitBranch size={15} className="shrink-0 mt-0.5 text-accent" /> Same words as “{c.match?.title}” {where}, different chords: adds a new chord version.</p>;
  if (c.sameTitle)
    return <p className="text-sm text-muted flex gap-1.5"><AlertTriangle size={15} className="shrink-0 mt-0.5 text-praise" /> You have another “{c.sameTitle.title}” with different words.</p>;
  return <p className="text-sm text-muted flex gap-1.5"><Sparkles size={15} className="shrink-0 mt-0.5 text-accent" /> New song</p>;
}

function CandidateCard({ c, canMerge, onChange, onMerge }: { c: Checked; canMerge: boolean; onChange: (p: Partial<Candidate>) => void; onMerge: () => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const parsed = useMemo(() => parseChordPro(c.body), [c.body]);
  const firstLine = parsed.sections.flatMap((s) => s.lines).find((l) => l.kind === 'lyric' && /\p{L}{2,}/u.test(l.text));

  return (
    <li className={`card p-4 transition ${c.included ? '' : 'opacity-60'}`}>
      <div className="flex items-start gap-3">
        <button
          role="checkbox"
          aria-checked={c.included}
          aria-label={c.included ? `Don't add ${c.title}` : `Add ${c.title}`}
          onClick={() => onChange({ include: !c.included })}
          className={`mt-1.5 h-6 w-6 rounded-md border-2 grid place-items-center shrink-0 transition ${c.included ? 'bg-accent border-accent text-accent-ink' : 'border-line'}`}
        >
          {c.included && <Check size={16} strokeWidth={3} />}
        </button>
        <div className="flex-1 min-w-0 space-y-2">
          <input
            className="w-full bg-transparent font-serif text-xl font-semibold outline-none border-b border-transparent focus:border-accent"
            value={c.title}
            aria-label="Song title"
            onChange={(e) => onChange({ title: e.target.value })}
          />
          {firstLine && firstLine.kind === 'lyric' && <p className="text-sm text-muted truncate">“{firstLine.text.trim()}”</p>}
          <StatusLine c={c} />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">Key</span>
              <input className="input h-8 w-16 text-center font-mono px-1" value={c.songKey} onChange={(e) => onChange({ songKey: e.target.value.trim() })} aria-label="Key" />
            </label>
            <Segmented size="sm" value={c.type} onChange={(type) => onChange({ type })} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} />
            <input className="input h-8 text-sm flex-1 min-w-[9rem]" placeholder="Artist (optional)" value={c.artist} onChange={(e) => onChange({ artist: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-1 -ml-2 text-sm">
            <button className="btn-ghost h-8 px-2" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              <ChevronDown size={16} className={`transition ${open ? 'rotate-180' : ''}`} /> {open ? 'Hide' : 'Preview'}
            </button>
            <button className="btn-ghost h-8 px-2" onClick={() => { setOpen(true); setEditing(toChordsAboveText(parsed)); }}><Pencil size={15} /> Fix words or chords</button>
            {canMerge && <button className="btn-ghost h-8 px-2" onClick={onMerge} title="This is part of the song above"><Merge size={15} /> Join with song above</button>}
            <span className="text-xs text-muted ml-auto truncate max-w-[12rem]">{c.file}</span>
          </div>
        </div>
      </div>
      {open && (
        <div className="mt-3 pt-3 border-t border-line/60">
          {editing !== null ? (
            <div className="space-y-2">
              <textarea
                className="w-full h-80 rounded-xl bg-raised p-3 font-mono text-sm outline-none"
                value={editing}
                onChange={(e) => setEditing(e.target.value)}
                spellCheck={false}
              />
              <div className="flex gap-2 justify-end">
                <button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                <button className="btn-primary" onClick={() => { onChange({ body: importChordsOverLyrics(editing).chordpro }); setEditing(null); }}>Done</button>
              </div>
            </div>
          ) : (
            <div className="max-h-[28rem] overflow-auto">
              <ChordChart song={parsed} showChords showLabels fontSize={15} fontClass="font-sans" />
            </div>
          )}
        </div>
      )}
    </li>
  );
}
