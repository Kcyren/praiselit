import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileUp, Camera, ClipboardPaste, Loader2, Check, CopyCheck, GitBranch, Sparkles, ChevronDown, Pencil, Merge,
  AlertTriangle, ShieldCheck, WifiOff, ArrowRight, X, FolderOpen, Wand2, Presentation, ImageUp,
} from 'lucide-react';
import { parseChordPro, sheetToChordPro, toChordsAboveText, type SongRecord } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { useSettings } from '../lib/settings';
import { ACCEPT } from '../lib/docread';
import { takeHandedOffFiles } from '../lib/importHandoff';
import {
  check, expandFiles, fromText, libraryTypeModel, mergeIntoPrevious, readFiles, saveChecked,
  type Candidate, type Checked, type FileReport, type TypeChoice,
} from '../lib/songimport';
import { PageHeader, Segmented } from '../components/ui';
import { ChordChart } from '../components/ChordChart';
import { AboveEditor } from '../components/AboveEditor';
import { Tip } from '../components/Tip';

export const IMPORT_ACCEPT = `${ACCEPT},.zip`;

type Progress = { file: string; label: string; fraction?: number; index: number; total: number };

/**
 * Shared by My Songs import and the admin import: picking files/folders/zips, reading them,
 * and the list of found songs (with merge/edit/tick).
 */
export function useSongImport(library: SongRecord[]) {
  const [choice, setChoice] = useState<TypeChoice>('auto');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [reading, setReading] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [reports, setReports] = useState<FileReport[]>([]);
  const model = useMemo(() => libraryTypeModel(library), [library]);
  const checked = useMemo(() => check(candidates, library), [candidates, library]);

  const addFiles = async (files: File[]) => {
    if (!files.length) return;
    setReading(true);
    try {
      const sources = await expandFiles(files);
      const shortcuts = files.filter((f) => /\.(gdoc|gsheet|gslides)$/i.test(f.name)).length;
      if (!sources.length) {
        const error = shortcuts
          ? 'These are Google Docs shortcuts (.gdoc), not the documents. On drive.google.com, right-click the folder › Download: you get a .zip with every doc as Word. Add that .zip here.'
          : 'No PDF, Word, photo or text files in there.';
        setReports((r) => [...r, { file: files.length > 1 ? `${files.length} files` : files[0]!.name, songs: 0, error }]);
        return;
      }
      const { candidates: found, reports: rep } = await readFiles(
        sources,
        (file, index, label, fraction) => setProgress({ file, label, fraction, index, total: sources.length }),
        choice,
        model,
      );
      setReports((r) => [...r, ...rep]);
      setCandidates((c) => [...c, ...found]);
    } catch (e) {
      setReports((r) => [...r, { file: files.map((f) => f.name).join(', '), songs: 0, error: e instanceof Error ? e.message : String(e) }]);
    } finally {
      setProgress(null);
      setReading(false);
    }
  };

  const addText = (text: string) => {
    const found = fromText(text, choice, model);
    setCandidates((c) => [...c, ...found]);
    setReports((r) => [...r, { file: 'Pasted text', songs: found.length, via: 'text' }]);
  };

  const update = (key: string, patch: Partial<Candidate>) => setCandidates((list) => list.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  const merge = (index: number) => setCandidates((l) => mergeIntoPrevious(l, index));
  const setAll = (patch: Partial<Candidate>) => setCandidates((l) => l.map((c) => ({ ...c, ...patch })));
  const reset = () => {
    setCandidates([]);
    setReports([]);
  };

  return { choice, setChoice, progress, reading, candidates, checked, reports, addFiles, addText, update, merge, setAll, reset };
}

export type SongImport = ReturnType<typeof useSongImport>;

/** Hidden pickers: files (many), a folder, a camera photo. */
export function Pickers({ imp, fileRef, folderRef, cameraRef, photoRef }: {
  imp: SongImport;
  fileRef: React.RefObject<HTMLInputElement>;
  folderRef: React.RefObject<HTMLInputElement>;
  cameraRef?: React.RefObject<HTMLInputElement>;
  photoRef?: React.RefObject<HTMLInputElement>;
}) {
  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    void imp.addFiles([...(e.target.files ?? [])]);
    e.target.value = '';
  };
  return (
    <>
      <input ref={fileRef} type="file" multiple accept={IMPORT_ACCEPT} hidden onChange={take} />
      <input ref={folderRef} type="file" multiple hidden onChange={take} {...{ webkitdirectory: '', directory: '' }} />
      {cameraRef && <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={take} />}
      {photoRef && <input ref={photoRef} type="file" multiple accept="image/*" hidden onChange={take} />}
    </>
  );
}

export function ReadingScreen({ progress }: { progress: Progress | null }) {
  const pct = progress ? Math.round(((progress.index + (progress.fraction ?? 0)) / progress.total) * 100) : 0;
  return (
    <div className="max-w-xl mx-auto px-4 md:px-8 py-20 text-center">
      <Loader2 size={36} className="animate-spin mx-auto text-accent" />
      <h1 className="font-serif text-2xl font-semibold mt-5">Finding your songs…</h1>
      <p className="text-muted mt-2 truncate">
        {progress ? `${progress.total > 1 ? `File ${progress.index + 1} of ${progress.total} · ` : ''}${progress.file} · ${progress.label}` : 'Opening'}
      </p>
      <div className="h-2 rounded-full bg-raised mt-6 overflow-hidden">
        <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-muted mt-4">Everything is read on this device. Nothing is uploaded.</p>
    </div>
  );
}

/** The new / version / already-have counts, file problems and "set all" controls above the list. */
export function ReviewSummary({ imp, onAddFiles, onAddFolder }: { imp: SongImport; onAddFiles: () => void; onAddFolder: () => void }) {
  const c = { new: 0, variant: 0, duplicate: 0, unsure: 0 };
  for (const x of imp.checked) {
    c[x.status]++;
    if (x.typeUnsure) c.unsure++;
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="pill bg-accent/15 text-accent gap-1"><Sparkles size={14} /> {c.new} new</span>
        {c.variant > 0 && <span className="pill bg-raised gap-1"><GitBranch size={14} /> {c.variant} new chord version{c.variant === 1 ? '' : 's'}</span>}
        {c.duplicate > 0 && <span className="pill bg-raised text-muted gap-1"><CopyCheck size={14} /> {c.duplicate} already have</span>}
        {c.unsure > 0 && <span className="pill bg-praise/15 text-praise gap-1"><AlertTriangle size={14} /> {c.unsure} to check: praise or worship?</span>}
      </div>
      {imp.reports.map((r, i) => (r.error || r.songs === 0) && (
        <div key={i} className="card p-3 flex gap-2 text-sm">
          <AlertTriangle size={16} className="text-praise shrink-0 mt-0.5" />
          <span><b>{r.file}:</b> {r.error ?? 'no songs found. If it’s a picture, try a clearer photo, or paste the text.'}</span>
        </div>
      ))}
      {imp.reports.some((r) => r.via === 'ocr') && (
        <p className="text-sm text-muted flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> Songs read from photos are a best guess: open a preview and fix any words or chords before adding.</p>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">Set all to</span>
        <button className="chip" onClick={() => imp.setAll({ type: 'praise', typeNote: undefined, typeUnsure: false })}>Praise</button>
        <button className="chip" onClick={() => imp.setAll({ type: 'worship', typeNote: undefined, typeUnsure: false })}>Worship</button>
        <span className="flex-1" />
        <button className="chip" onClick={onAddFiles}><FileUp size={14} /> More files</button>
        <button className="chip hidden md:inline-flex" onClick={onAddFolder}><FolderOpen size={14} /> Folder</button>
      </div>
    </div>
  );
}

/** Add songs from song sheets (PDF, Word, photos, text, folders, .zip) to My Songs on this device. */
export function ImportSongsPage() {
  const nav = useNavigate();
  const library = useLibrary((s) => s.songs);
  const imp = useSongImport(library);
  const [paste, setPaste] = useState<string | null>(null);
  const [result, setResult] = useState<{ added: number; versions: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const adding = imp.checked.filter((c) => c.included).length;
  // A file handed over by the song editor (it had many songs): read it straight away.
  useEffect(() => {
    const files = takeHandedOffFiles();
    if (files) void imp.addFiles(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    useSettings.getState().set({ rightsAcknowledged: true });
    setSaving(true);
    try {
      setResult(await saveChecked(imp.checked));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const pickers = <Pickers imp={imp} fileRef={fileRef} folderRef={folderRef} cameraRef={cameraRef} photoRef={photoRef} />;

  if (result) {
    return (
      <div className="max-w-xl mx-auto px-4 md:px-8 py-16 text-center">
        <div className="mx-auto h-16 w-16 rounded-full bg-ok/15 text-ok grid place-items-center mb-5"><Check size={32} /></div>
        <h1 className="font-serif text-2xl sm:text-3xl font-semibold">{result.added} song{result.added === 1 ? '' : 's'} added</h1>
        <p className="text-muted mt-2">
          {result.versions > 0 && <>{result.versions} of them {result.versions === 1 ? 'is a new chord version' : 'are new chord versions'} of songs you already had. </>}
          They're saved on this device and work offline.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          <Link to="/library?f=mine" className="btn-primary">Open My Songs <ArrowRight size={18} /></Link>
          <button className="btn-soft" onClick={() => { imp.reset(); setResult(null); }}>Add more files</button>
        </div>
      </div>
    );
  }

  if (imp.reading) return <ReadingScreen progress={imp.progress} />;

  if (!imp.candidates.length && !imp.reports.length) {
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
            onDrop={(e) => { e.preventDefault(); setDragging(false); void imp.addFiles([...e.dataTransfer.files]); }}
          >
            <FileUp size={36} className="mx-auto text-accent" />
            <div className="font-semibold text-lg mt-3">Choose files</div>
            <div className="text-muted text-sm mt-1">PDF, Word (.docx), PowerPoint (.pptx), pictures, text, or a .zip. You can pick many at once.</div>
            <div className="text-muted text-xs mt-3 hidden md:block">or drop them here</div>
          </button>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Link to="/library/import/ppt" className="card p-4 flex items-center gap-3 text-left hover:shadow-lift transition col-span-2 md:col-span-3 border-accent/40">
              <Presentation className="text-accent shrink-0" />
              <span><span className="font-semibold block">From the pastor's PowerPoint</span><span className="text-xs text-muted">Split the slides into songs, name the parts, and make a lineup</span></span>
            </Link>
            <button className="card p-4 flex items-center gap-3 text-left hover:shadow-lift transition" onClick={() => photoRef.current?.click()}>
              <ImageUp className="text-accent shrink-0" />
              <span><span className="font-semibold block">Upload picture</span><span className="text-xs text-muted">photos or screenshots you have</span></span>
            </button>
            <button className="card p-4 flex items-center gap-3 text-left hover:shadow-lift transition" onClick={() => cameraRef.current?.click()}>
              <Camera className="text-accent shrink-0" />
              <span><span className="font-semibold block">Take a photo</span><span className="text-xs text-muted">of a printed sheet, now</span></span>
            </button>
            <button className="card p-4 flex items-center gap-3 text-left hover:shadow-lift transition" onClick={() => setPaste('')}>
              <ClipboardPaste className="text-accent shrink-0" />
              <span><span className="font-semibold block">Paste text</span><span className="text-xs text-muted">copied from a doc or slides</span></span>
            </button>
            <button className="card p-4 hidden md:flex items-center gap-3 text-left hover:shadow-lift transition" onClick={() => folderRef.current?.click()}>
              <FolderOpen className="text-accent shrink-0" />
              <span><span className="font-semibold block">Choose a folder</span><span className="text-xs text-muted">e.g. “Fast Song”</span></span>
            </button>
          </div>

          <div className="card p-4 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium flex-1 min-w-[10rem]">Praise or worship?</span>
              <Segmented
                size="sm"
                value={imp.choice}
                onChange={imp.setChoice}
                options={[
                  { value: 'auto', label: <span className="flex items-center gap-1"><Wand2 size={14} />Auto</span> },
                  { value: 'praise', label: 'All praise' },
                  { value: 'worship', label: 'All worship' },
                ]}
              />
            </div>
            <p className="text-xs text-muted">
              {imp.choice === 'auto'
                ? 'Folders named like “Fast Song” or “Slow Song” decide it. Otherwise Psalter guesses from the words, learning from the songs you already sorted.'
                : 'Folders named like “Fast Song” / “Slow Song” still win.'}
            </p>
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
              <button className="btn-primary w-full" disabled={!paste.trim()} onClick={() => { imp.addText(paste); setPaste(null); }}>Find songs</button>
            </div>
          )}

          <Tip id="import-files-how" title="Works best with">
            Titles in CAPITALS (one song after another is fine), chords on the line above the words, and labels like “Chorus:” or “Verse 2:”.
            From Google Drive: open the folder, <b>Download</b> it (you get a .zip with every doc as Word) and add the .zip here, or use <b>File › Download › PDF</b> for one doc.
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
      <PageHeader back="/library" title="Check your songs" subtitle={`${imp.checked.length} found in ${imp.reports.length} file${imp.reports.length === 1 ? '' : 's'}`} />
      {pickers}
      <div className="px-4 md:px-8 space-y-4">
        <ReviewSummary imp={imp} onAddFiles={() => fileRef.current?.click()} onAddFolder={() => folderRef.current?.click()} />
        {imp.checked.length === 0 && (
          <div className="card p-8 text-center text-muted">
            No songs found. <button className="underline text-accent" onClick={imp.reset}>Try another file</button>
          </div>
        )}
        <ol className="space-y-3">
          {imp.checked.map((c, i) => (
            <CandidateCard key={c.key} c={c} canMerge={i > 0} onChange={(p) => imp.update(c.key, p)} onMerge={() => imp.merge(i)} />
          ))}
        </ol>
      </div>

      <div className="fixed bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60 safe-bottom">
        {error && <p className="max-w-4xl mx-auto px-4 md:px-8 pt-3 text-sm text-danger" role="alert">{error}</p>}
        <div className="max-w-4xl mx-auto px-4 md:px-8 py-3 flex items-center gap-3">
          <p className="text-sm text-muted flex-1 hidden sm:block">Saved only on this device. You're responsible for the rights to songs you add.</p>
          <span className="flex-1 sm:hidden" />
          <button className="btn-ghost" onClick={() => nav('/library')}>Cancel</button>
          <button className="btn-primary" disabled={!adding || saving} onClick={save}>
            {saving ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Add {adding} song{adding === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusLine({ c, where }: { c: Checked; where: string }) {
  const place = c.matchInBatch ? 'earlier in these files' : where;
  if (c.status === 'duplicate')
    return <p className="text-sm text-muted flex gap-1.5"><CopyCheck size={15} className="shrink-0 mt-0.5 text-ok" /> Same words and chords as “{c.match?.title}” {place}. Skipped.</p>;
  if (c.status === 'variant')
    return <p className="text-sm flex gap-1.5"><GitBranch size={15} className="shrink-0 mt-0.5 text-accent" /> Same words as “{c.match?.title}” {place}, different chords: adds a new chord version.</p>;
  if (c.sameTitle)
    return <p className="text-sm text-muted flex gap-1.5"><AlertTriangle size={15} className="shrink-0 mt-0.5 text-praise" /> There's another “{c.sameTitle.title}” {where} with different words.</p>;
  return <p className="text-sm text-muted flex gap-1.5"><Sparkles size={15} className="shrink-0 mt-0.5 text-accent" /> New song</p>;
}

/** One found song: tick, title, status, key/type/artist, preview, smart editor, join with the song above. */
export function CandidateCard({ c, canMerge, onChange, onMerge, extra, where = 'in your library', blocked }: {
  c: Checked;
  canMerge: boolean;
  onChange: (p: Partial<Candidate>) => void;
  onMerge: () => void;
  /** Extra controls under the fields (the admin's public-domain check). */
  extra?: ReactNode;
  where?: string;
  /** Why this song can't be added yet (shown instead of a tick). */
  blocked?: string;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const parsed = useMemo(() => parseChordPro(c.body), [c.body]);
  const firstLine = parsed.sections.flatMap((s) => s.lines).find((l) => l.kind === 'lyric' && /\p{L}{2,}/u.test(l.text));
  const on = c.included && !blocked;

  return (
    <li className={`card p-4 transition ${on ? '' : 'opacity-70'}`}>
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
          <StatusLine c={c} where={where} />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">Key</span>
              <input className="input h-8 w-16 text-center font-mono px-1" value={c.songKey} onChange={(e) => onChange({ songKey: e.target.value.trim() })} aria-label="Key" />
            </label>
            <Segmented size="sm" value={c.type} onChange={(type) => onChange({ type, typeNote: undefined, typeUnsure: false })} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} />
            <input className="input h-8 text-sm flex-1 min-w-[9rem]" placeholder="Artist (optional)" value={c.artist} onChange={(e) => onChange({ artist: e.target.value })} />
          </div>
          {c.typeNote && (
            <p className={`text-xs flex items-center gap-1 ${c.typeUnsure ? 'text-praise font-medium' : 'text-muted'}`}>
              {c.typeUnsure ? <AlertTriangle size={13} /> : <Wand2 size={13} />} {c.typeUnsure ? `Praise or worship? ${c.typeNote}` : `${c.type === 'praise' ? 'Praise' : 'Worship'}: ${c.typeNote}`}
            </p>
          )}
          {extra}
          {blocked && c.included && <p className="text-xs text-praise font-medium flex items-center gap-1"><AlertTriangle size={13} /> {blocked}</p>}
          <div className="flex flex-wrap items-center gap-1 -ml-2 text-sm">
            <button className="btn-ghost h-8 px-2" onClick={() => { setOpen((o) => !o); setEditing(null); }} aria-expanded={open}>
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
              <AboveEditor
                value={editing}
                onChange={setEditing}
                title={c.title}
                onUseTitle={(title) => onChange({ title })}
                songKey={c.songKey}
                onUseKey={(songKey) => onChange({ songKey })}
              />
              <div className="flex gap-2 justify-end">
                <button className="btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                <button className="btn-primary" onClick={() => { onChange({ body: sheetToChordPro(editing) }); setEditing(null); }}>Done</button>
              </div>
            </div>
          ) : c.sourceImage ? (
            <div className="grid md:grid-cols-2 gap-3">
              <figure className="max-h-[28rem] overflow-auto rounded-xl bg-raised">
                <figcaption className="text-xs text-muted px-2 pt-1.5">Your photo: compare the words and chords</figcaption>
                <img src={c.sourceImage} alt="The photo this song was read from" className="w-full" />
              </figure>
              <div className="max-h-[28rem] overflow-auto">
                <div className="text-xs text-muted pb-1">What Psalter read (use <b>Fix words or chords</b> to correct)</div>
                <ChordChart song={parsed} showChords showLabels fontSize={15} fontClass="font-sans" />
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
