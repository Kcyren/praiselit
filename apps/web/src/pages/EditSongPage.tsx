import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Wand2, Copy, Save, Eye, Pencil, Info, MousePointerClick, Code2, Check, X, ClipboardPaste, FileUp, Camera, ChevronDown, Loader2, AlertTriangle, Presentation } from 'lucide-react';
import { TapChordEditor } from '../components/TapChordEditor';
import { AboveEditor } from '../components/AboveEditor';
import {
  ALL_MAJOR_KEYS, ALL_MINOR_KEYS, guessLanguage, fillChordsFromFirst, formatPastedSong, parseChordPro, serializeChordPro, sheetToChordPro, toChordsAboveText,
  type SongRecord,
} from '@psalter/core';
import { useLibrary } from '../lib/library';
import { useSettings } from '../lib/settings';
import { Link } from 'react-router-dom';
import { goBack } from '../lib/backStack';
import { ShieldCheck } from 'lucide-react';
import { uid } from '../lib/db';
import { PageHeader, Segmented, Toggle } from '../components/ui';
import { ChordChart } from '../components/ChordChart';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';
import { ACCEPT, readSongFile } from '../lib/docread';
import { handOffFiles } from '../lib/importHandoff';

export function EditSongPage() {
  const { id = 'new' } = useParams();
  const [params] = useSearchParams();
  const asVariant = params.get('variant') === '1';
  const nav = useNavigate();
  const original = useLibrary((s) => s.byId.get(id));
  const saveMine = useLibrary((s) => s.saveMine);
  const isNew = id === 'new' || !original;

  const [form, setForm] = useState<SongRecord>(() =>
    original
      ? { ...original, title: original.title, variantName: asVariant ? 'Alternate chords' : original.variantName }
      : {
          id: 'new',
          title: '',
          artist: '',
          type: 'praise',
          key: 'G',
          body: '',
          source: 'mine',
          updatedAt: new Date().toISOString(),
        },
  );
  const [tab, setTab] = useState<'above' | 'tap' | 'code' | 'preview'>(() => (params.get('tab') === 'tap' ? 'tap' : 'above'));
  // The "chords above" text is its own editable view; regenerated from the song when you switch to it.
  const [above, setAbove] = useState(() => toChordsAboveText(parseChordPro(form.body)));
  const setBody = (body: string) => {
    up('body', body);
    setAbove(toChordsAboveText(parseChordPro(body)));
  };
  const switchTab = (t: typeof tab) => {
    if (t === 'above') setAbove(toChordsAboveText(parseChordPro(form.body)));
    setTab(t);
  };
  const [paste, setPaste] = useState<string | null>(null);
  const [notice, setNotice] = useState<React.ReactNode>(null);
  const [error, setError] = useState<string | null>(null);
  const [rightsPrompt, setRightsPrompt] = useState(false);

  const parsed = useMemo(() => parseChordPro(form.body), [form.body]);
  const up = <K extends keyof SongRecord>(k: K, v: SongRecord[K]) => setForm((f) => ({ ...f, [k]: v }));
  const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

  const save = async () => {
    if (!form.title.trim()) return setError('Please add a title.');
    if (!parsed.sections.length) return setError('Add some lyrics first (type, paste or upload them).');
    if (!useSettings.getState().rightsAcknowledged) return setRightsPrompt(true);
    let record: SongRecord;
    const language = form.language || guessLanguage(`${form.title} ${form.body}`);
    if (isNew) {
      record = { ...form, language, id: `mine-${uid()}`, source: 'mine' };
    } else if (original!.source === 'mine' && !asVariant) {
      record = { ...form, language };
    } else {
      // Official songs are never modified: save a personal copy or a chord variant.
      const baseId = original!.forkedFrom ?? original!.id;
      record = {
        ...form,
        id: `mine-${uid()}`,
        source: 'mine',
        forkedFrom: baseId,
        variantOf: asVariant ? baseId : form.variantOf,
      };
    }
    await saveMine(record);
    nav(`/song/${record.id}`, { replace: true });
  };

  const sectionCount = parsed.sections.length;
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const empty = !form.body.trim() && !above.trim();
  /** New songs lead with importing; kept steady so the page doesn't jump once words arrive. */
  const importFirst = isNew;

  /** Use pasted / read text as this song's lyrics (title and key filled in when found). */
  /** The last file read, so "Review all N songs" can hand it to the import list. */
  const lastFile = useRef<File | null>(null);
  const useText = (text: string, from: string) => {
    const r = formatPastedSong(text);
    setBody(r.body);
    const filled: string[] = [];
    if (r.title && !form.title.trim()) {
      up('title', r.title);
      filled.push(`title “${r.title}”`);
    }
    if (r.key && r.key !== form.key) {
      up('key', r.key);
      filled.push(`key ${r.key}`);
    }
    const n = parseChordPro(r.body).sections.length;
    setNotice(
      <>
        Added {n} part{n === 1 ? '' : 's'} from {from}{filled.length ? ` and filled in the ${filled.join(' and ')}` : ''}. Check the words below, then name each part (Verse, Chorus…) by tapping its first line.
        {r.otherSongs > 0 && (
          <>
            {' '}It had {r.otherSongs} more song{r.otherSongs === 1 ? '' : 's'}:{' '}
            <Link
              to="/library/import"
              className="underline text-accent font-semibold"
              onClick={() => lastFile.current && handOffFiles([lastFile.current])}
            >
              Review all {r.otherSongs + 1} songs
            </Link>{' '}
            (check, fix and add them in one go).
          </>
        )}
      </>,
    );
    setTab('above');
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    lastFile.current = file;
    setError(null);
    setReading(`Reading ${file.name}…`);
    try {
      const r = await readSongFile(file, (label) => setReading(label));
      if (!r.text.trim()) throw new Error('No words were found. If it’s a picture, try a clearer photo, or paste the text.');
      // A song book (many songs in one PDF / PowerPoint): list them all, ready to add in one tap.
      if (isNew && empty && formatPastedSong(r.text).otherSongs > 0) {
        handOffFiles([file]);
        nav('/library/import', { replace: true });
        return;
      }
      useText(r.text, r.via === 'ocr' ? 'the picture (a best guess: please check it)' : file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(null);
    }
  };

  const importButtons = (big: boolean) =>
    reading ? (
      <div className="card p-5 flex items-center gap-3"><Loader2 className="animate-spin text-accent" size={22} /> <span className="text-sm">{reading}</span></div>
    ) : (
      <div className={`grid gap-2 ${big ? 'grid-cols-1 sm:grid-cols-3 gap-3' : 'grid-cols-3'}`}>
        <StartButton icon={<ClipboardPaste size={20} />} label="Paste lyrics" sub="From a website, Docs or PowerPoint" big={big} onClick={() => setPaste('')} />
        <StartButton icon={<FileUp size={20} />} label="Upload a file" sub="Picture, PDF, Word or PowerPoint" big={big} onClick={() => fileRef.current?.click()} />
        <StartButton icon={<Camera size={20} />} label="Take a photo" sub="Of a printed song sheet" big={big} onClick={() => photoRef.current?.click()} />
      </div>
    );

  return (
    <div className="max-w-6xl mx-auto pb-28">
      <PageHeader
        back
        title={isNew ? 'New song' : asVariant ? 'New chord version' : original!.source === 'mine' ? 'Edit my version' : 'Edit song'}
        subtitle={
          !isNew && original!.source === 'official' ? (
            <span className="flex items-center gap-1.5 text-sm">
              <Info size={14} /> The official song stays unchanged. Your edit is saved to My Songs on this device.
            </span>
          ) : undefined
        }
      />

      <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ''; }} />

      {/* New song: bringing the words in is the quickest start, so it comes first. */}
      {importFirst && (
        <section className="px-4 md:px-8 mb-6 space-y-3">
          <div>
            <h2 className="font-semibold flex items-center gap-2"><span className="step-dot">1</span> Bring in the lyrics</h2>
            <p className="text-sm text-muted mt-1 ml-8">The fastest way to start. The title and key are filled in for you when found.</p>
          </div>
          {importButtons(empty)}
          <p className="text-sm text-muted flex flex-wrap items-center gap-x-2 gap-y-1">
            <Presentation size={16} className="shrink-0" /> Many songs in one file?
            <Link to="/library/import/ppt" className="underline text-accent">Import a PowerPoint</Link>
            <span aria-hidden>·</span>
            <Link to="/library/import" className="underline text-accent">Import PDFs or other files</Link>
            <span aria-hidden>·</span>
            <span>Or just type it in step 3 below.</span>
          </p>
        </section>
      )}

      <div className="px-4 md:px-8 grid lg:grid-cols-[minmax(0,420px)_1fr] gap-6">
        {/* Details */}
        <div className="space-y-4">
          <div className="card p-4 space-y-4">
          <h2 className="font-semibold flex items-center gap-2"><span className="step-dot">{importFirst ? 2 : 1}</span> Song details</h2>
          <Field label="Title">
            <input className="input" value={form.title} onChange={(e) => up('title', e.target.value)} placeholder="e.g. Great Things" />
          </Field>
          <Field label="Artist or songwriter">
            <input className="input" value={form.artist} onChange={(e) => up('artist', e.target.value)} placeholder="Optional, e.g. Phil Wickham" />
          </Field>
          {asVariant && (
            <Field label="Version name">
              <input className="input" value={form.variantName ?? ''} onChange={(e) => up('variantName', e.target.value)} placeholder="e.g. Acoustic in D" />
            </Field>
          )}
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
            <Field label="Praise or worship?">
              <Segmented full value={form.type} onChange={(v) => up('type', v)} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} />
            </Field>
            <Field label="Language">
              <Segmented full value={(form.language ?? guessLanguage(`${form.title} ${form.body}`) ?? 'en') as string} onChange={(v) => up('language', v)} options={[{ value: 'en', label: 'English' }, { value: 'tl', label: 'Tagalog' }]} />
            </Field>
          </div>
          <Field label="Key">
            <select className="input" value={form.key} onChange={(e) => up('key', e.target.value)}>
              <optgroup label="Major">{ALL_MAJOR_KEYS.map((k) => <option key={k}>{k}</option>)}</optgroup>
              <optgroup label="Minor">{ALL_MINOR_KEYS.map((k) => <option key={k}>{k}</option>)}</optgroup>
            </select>
          </Field>
          </div>

          <button
            type="button"
            className="card w-full p-4 flex items-center gap-3 text-left hover:border-accent/50"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((o) => !o)}
          >
            <div className="flex-1">
              <div className="font-semibold">More details <span className="text-muted font-normal">(optional)</span></div>
              <div className="text-sm text-muted">Tempo, capo, song order, YouTube, copyright…</div>
            </div>
            <ChevronDown size={20} className={`transition ${moreOpen ? 'rotate-180' : ''}`} />
          </button>
          {moreOpen && (
          <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tempo (BPM)">
              <input className="input" type="number" min={30} max={250} value={form.tempo ?? ''} onChange={(e) => up('tempo', e.target.value ? Number(e.target.value) : undefined)} placeholder="e.g. 72" />
            </Field>
            <Field label="Time signature">
              <select className="input" value={form.timeSig ?? '4/4'} onChange={(e) => up('timeSig', e.target.value)}>
                {['4/4', '3/4', '6/8', '2/4', '12/8', '9/8'].map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
          </div>
          <div className="card p-4 flex items-center gap-4">
            <div className="flex-1">
              <div className="font-medium">Capo needed</div>
              <div className="text-sm text-muted">Shown as a badge for guitarists</div>
            </div>
            {form.capoNeeded && (
              <select className="h-10 rounded-lg bg-raised px-2" value={form.capoFret ?? 1} onChange={(e) => up('capoFret', Number(e.target.value))} aria-label="Capo fret">
                {Array.from({ length: 11 }, (_, i) => i + 1).map((f) => <option key={f} value={f}>Fret {f}</option>)}
              </select>
            )}
            <Toggle label="Capo needed" checked={!!form.capoNeeded} onChange={(v) => up('capoNeeded', v)} />
          </div>
          <Field label="Instruments (comma separated)">
            <input className="input" value={(form.instruments ?? []).join(', ')} onChange={(e) => up('instruments', list(e.target.value))} placeholder="Guitar, Piano, Drums, Bass" />
          </Field>
          <Field label="Themes">
            <input className="input" value={(form.themes ?? []).join(', ')} onChange={(e) => up('themes', list(e.target.value))} placeholder="Grace, Cross, Healing" />
          </Field>
          <Field label="Song order (optional)" hint={`Use the part codes: ${parsed.sections.map((s) => s.code).join(', ') || '…'}`}>
            <input className="input" value={form.arrangement ?? ''} onChange={(e) => up('arrangement', e.target.value)} placeholder="Intro, V1, C, V2, C, B x2, C" />
          </Field>
          <Field label="Strumming pattern">
            <input className="input font-mono" value={form.strumming ?? ''} onChange={(e) => up('strumming', e.target.value)} placeholder="D - D U - U D U" />
          </Field>
          <Field label="Official YouTube link (optional)" hint="Use the artist's or label's own upload.">
            <input className="input" value={form.youtubeUrl ?? ''} onChange={(e) => up('youtubeUrl', e.target.value || undefined)} placeholder="https://youtube.com/watch?v=…" />
          </Field>
          <Field label="Copyright / CCLI #">
            <div className="grid grid-cols-2 gap-3">
              <input className="input" value={form.copyright ?? ''} onChange={(e) => up('copyright', e.target.value || undefined)} placeholder="© 2020 Publisher" />
              <input className="input" value={form.ccli ?? ''} onChange={(e) => up('ccli', e.target.value || undefined)} placeholder="CCLI song #" />
            </div>
          </Field>
          </div>
          )}
        </div>

        {/* Lyrics & chords */}
        <div className="space-y-3 min-w-0">
          <h2 className="font-semibold flex items-center gap-2"><span className="step-dot">{importFirst ? 3 : 2}</span> Lyrics & chords</h2>
          {!importFirst && importButtons(false)}
          <Tip id="editor-modes" title="How to add chords">
            <b>Type it</b>: chords on the line above the words, like a chord sheet. <b>Tap to add chords</b>: tap a word, pick a chord.
            <b> Advanced</b>: for experts, e.g. A[G]mazing. Then name each part (Verse, Chorus…) with the buttons above the lyrics.
          </Tip>
          <div className="flex items-center gap-2 flex-wrap">
            <Segmented
              value={tab}
              onChange={switchTab}
              options={[
                { value: 'above', label: <span className="flex items-center gap-1.5"><Pencil size={15} />Type it</span> },
                { value: 'tap', label: <span className="flex items-center gap-1.5"><MousePointerClick size={15} />Tap to add chords</span> },
                { value: 'code', label: <span className="flex items-center gap-1.5"><Code2 size={15} />Advanced</span> },
                { value: 'preview', label: <span className="flex items-center gap-1.5"><Eye size={15} />Preview</span> },
              ]}
            />
            <button
              className="btn-soft h-10 text-sm"
              hidden={empty}
              title="Fill chord-less verses/choruses using the first one"
              onClick={() => setBody(serializeChordPro(fillChordsFromFirst(parsed), { includeMeta: false }))}
            >
              <Copy size={16} /> Copy chords to other verses
            </button>
          </div>
          {tab === 'above' ? (
            <>
              {notice && (
                <div className="card p-3 flex items-start gap-2 text-sm border-l-4 border-ok">
                  <Check size={16} className="text-ok shrink-0 mt-0.5" />
                  <p className="flex-1">{notice}</p>
                  <button className="icon-btn h-7 w-7" aria-label="Close" onClick={() => setNotice(null)}><X size={15} /></button>
                </div>
              )}
              <AboveEditor
                value={above}
                onChange={(text) => {
                  setAbove(text);
                  up('body', sheetToChordPro(text));
                }}
                title={form.title}
                onUseTitle={(t) => up('title', t)}
                songKey={form.key}
                onUseKey={(k) => up('key', k)}
              />
              <p className="text-sm text-muted">{sectionCount} section{sectionCount === 1 ? '' : 's'}: {parsed.sections.map((s) => s.label).join(' · ')}</p>
            </>
          ) : tab === 'tap' ? (
            <TapChordEditor song={parsed} songKey={form.key} onChange={(s) => setBody(serializeChordPro(s, { includeMeta: false }))} />
          ) : tab === 'code' ? (
            <>
              <textarea
                className="w-full min-h-[60vh] rounded-2xl bg-raised p-4 font-mono text-[0.9375rem] leading-relaxed outline-none border border-transparent focus:border-accent/60 resize-y"
                value={form.body}
                onChange={(e) => up('body', e.target.value)}
                spellCheck={false}
                aria-label="Lyrics and chords"
              />
              <div className="text-sm text-muted space-y-1">
                <p>
                  Put chords in brackets right before the syllable: <code className="text-chord">A[G]mazing [C]grace</code>. Start sections with{' '}
                  <code className="text-ink">{'{verse 1}'}</code>, <code className="text-ink">{'{chorus}'}</code>, <code className="text-ink">{'{bridge}'}</code>,{' '}
                  <code className="text-ink">{'{pre-chorus}'}</code>, <code className="text-ink">{'{tag}'}</code>. Key change: <code className="text-ink">{'{key: A}'}</code>.
                </p>
                <p>{sectionCount} section{sectionCount === 1 ? '' : 's'} detected: {parsed.sections.map((s) => s.label).join(' · ')}</p>
              </div>
            </>
          ) : (
            <div className="card p-6">
              <ChordChart song={parsed} showChords showLabels fontSize={18} fontClass="font-serif" />
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60 safe-bottom">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-3 flex items-center gap-3">
          {error && <p className="text-danger text-sm flex-1 flex items-center gap-1.5"><AlertTriangle size={16} className="shrink-0" /> {error}</p>}
          <div className="flex-1" />
          <button className="btn-ghost" onClick={() => goBack(nav, '/library')}>Cancel</button>
          <button className="btn-primary" onClick={save}><Save size={18} /> Save</button>
        </div>
      </div>

      {rightsPrompt && (
        <Sheet title="Before you save" onClose={() => setRightsPrompt(false)}>
          <div className="px-3 pb-2 space-y-4">
            <div className="flex gap-3">
              <ShieldCheck className="text-accent shrink-0" size={24} />
              <div className="text-sm space-y-2">
                <p>Songs you add are saved <b>only on this device</b>, for your personal or local ministry use.</p>
                <p>
                  You are responsible for having the rights or licence (for example a CCLI Church Copyright Licence) for any
                  copyrighted song you add, project, print or share.
                </p>
                <Link to="/terms" className="underline text-accent">Read the Terms of Use</Link>
              </div>
            </div>
            <button
              className="btn-primary w-full"
              onClick={() => {
                useSettings.getState().set({ rightsAcknowledged: true });
                setRightsPrompt(false);
                setTimeout(() => void save(), 0);
              }}
            >
              I understand, save
            </button>
          </div>
        </Sheet>
      )}

      {paste !== null && (
        <Sheet title="Paste lyrics" onClose={() => setPaste(null)}>
          <div className="px-2 space-y-3">
            <p className="text-sm text-muted px-2">
Paste the words (with or without chords above them) from a website, Google Docs, Word or PowerPoint. The title, key and labels like “Chorus:” are picked up for you.
            </p>
            <textarea
              autoFocus
              className="w-full h-64 rounded-xl bg-raised p-3 font-mono text-sm outline-none"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Paste here…'}
            />
            <button
              className="btn-primary w-full"
              disabled={!paste.trim()}
              onClick={() => {
                useText(paste, 'your paste');
                setPaste(null);
              }}
            >
              <Wand2 size={18} /> Use these lyrics
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}

function StartButton({ icon, label, sub, big, onClick }: { icon: React.ReactNode; label: string; sub: string; big: boolean; onClick: () => void }) {
  return big ? (
    <button type="button" className="card p-4 flex items-center gap-3 text-left hover:border-accent/50 active:scale-[0.98] transition" onClick={onClick}>
      <span className="h-10 w-10 icon-tile shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
    </button>
  ) : (
    <button type="button" className="btn-soft h-auto min-h-10 py-2 sm:py-0 sm:h-10 flex-col sm:flex-row gap-1 sm:gap-2 text-xs sm:text-sm justify-center px-1.5 sm:px-2 leading-tight" onClick={onClick} title={sub}>
      {icon} <span className="text-center">{label}</span>
    </button>
  );
}
