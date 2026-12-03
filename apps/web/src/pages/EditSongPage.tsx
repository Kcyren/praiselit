import { useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Wand2, Copy, Save, Eye, Pencil, Info, MousePointerClick, Code2, Check, X } from 'lucide-react';
import { TapChordEditor } from '../components/TapChordEditor';
import { AboveEditor } from '../components/AboveEditor';
import {
  ALL_MAJOR_KEYS, ALL_MINOR_KEYS, fillChordsFromFirst, formatPastedSong, parseChordPro, serializeChordPro, sheetToChordPro, toChordsAboveText,
  type SongRecord,
} from '@psalter/core';
import { useLibrary } from '../lib/library';
import { useSettings } from '../lib/settings';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { uid } from '../lib/db';
import { PageHeader, Segmented, Toggle } from '../components/ui';
import { ChordChart } from '../components/ChordChart';
import { Sheet } from './SongPage';
import { Tip } from '../components/Tip';

const TEMPLATE = `{verse 1}
[G]Type your lyrics here with [C]chords in [D]brackets
Or paste chords-over-lyrics and tap Auto-format

{chorus}
[G]Chorus line one
`;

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
          body: TEMPLATE,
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
    if (!parsed.sections.length) return setError('Please add some lyrics.');
    if (!useSettings.getState().rightsAcknowledged) return setRightsPrompt(true);
    let record: SongRecord;
    if (isNew) {
      record = { ...form, id: `mine-${uid()}`, source: 'mine' };
    } else if (original!.source === 'mine' && !asVariant) {
      record = { ...form };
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

      <div className="px-4 md:px-8 grid lg:grid-cols-[minmax(0,420px)_1fr] gap-6">
        {/* Details */}
        <div className="space-y-4">
          <Field label="Title">
            <input className="input" value={form.title} onChange={(e) => up('title', e.target.value)} placeholder="Song title" />
          </Field>
          <Field label="Artist / songwriter">
            <input className="input" value={form.artist} onChange={(e) => up('artist', e.target.value)} placeholder="Who wrote it" />
          </Field>
          {asVariant && (
            <Field label="Version name">
              <input className="input" value={form.variantName ?? ''} onChange={(e) => up('variantName', e.target.value)} placeholder="e.g. Acoustic in D" />
            </Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <Segmented value={form.type} onChange={(v) => up('type', v)} options={[{ value: 'praise', label: 'Praise' }, { value: 'worship', label: 'Worship' }]} />
            </Field>
            <Field label="Key">
              <select className="input" value={form.key} onChange={(e) => up('key', e.target.value)}>
                <optgroup label="Major">{ALL_MAJOR_KEYS.map((k) => <option key={k}>{k}</option>)}</optgroup>
                <optgroup label="Minor">{ALL_MINOR_KEYS.map((k) => <option key={k}>{k}</option>)}</optgroup>
              </select>
            </Field>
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
          <Field label="Arrangement / song order" hint={`Section codes: ${parsed.sections.map((s) => s.code).join(', ') || '…'}`}>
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

        {/* Lyrics & chords */}
        <div className="space-y-3 min-w-0">
          <Tip id="editor-modes" title="Three ways to add chords">
            <b>Chords above</b>: type chords on the line over the words, like a chord sheet. <b>Tap chords</b>: tap a word and pick a chord.
            <b> Inline</b>: for experts, e.g. A[G]mazing. Copied lyrics from a website? Use <b>Paste & auto-format</b>.
          </Tip>
          <div className="flex items-center gap-2 flex-wrap">
            <Segmented
              value={tab}
              onChange={switchTab}
              options={[
                { value: 'above', label: <span className="flex items-center gap-1.5"><Pencil size={15} />Chords above</span> },
                { value: 'tap', label: <span className="flex items-center gap-1.5"><MousePointerClick size={15} />Tap chords</span> },
                { value: 'code', label: <span className="flex items-center gap-1.5"><Code2 size={15} />Inline</span> },
                { value: 'preview', label: <span className="flex items-center gap-1.5"><Eye size={15} />Preview</span> },
              ]}
            />
            <button className="btn-soft h-10 text-sm" onClick={() => setPaste('')}>
              <Wand2 size={16} /> Paste & auto-format
            </button>
            <button
              className="btn-soft h-10 text-sm"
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
                className="w-full min-h-[60vh] rounded-2xl bg-raised p-4 font-mono text-[15px] leading-relaxed outline-none border border-transparent focus:border-accent/60 resize-y"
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
          {error && <p className="text-danger text-sm flex-1">{error}</p>}
          <div className="flex-1" />
          <button className="btn-ghost" onClick={() => nav(-1)}>Cancel</button>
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
        <Sheet title="Paste & auto-format" onClose={() => setPaste(null)}>
          <div className="px-2 space-y-3">
            <p className="text-sm text-muted px-2">
              Paste lyrics with chords on the line above (from a website or a document). Headers like “Verse 1:” or “Chorus” are detected automatically.
            </p>
            <textarea
              autoFocus
              className="w-full h-64 rounded-xl bg-raised p-3 font-mono text-sm outline-none"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Verse 1:\nG          C        G\nAmazing grace how sweet the sound'}
            />
            <button
              className="btn-primary w-full"
              disabled={!paste.trim()}
              onClick={() => {
                const r = formatPastedSong(paste);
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
                    Formatted into {n} part{n === 1 ? '' : 's'}{filled.length ? ` and filled in the ${filled.join(' and ')}` : ''}. You can keep editing below: tap a part name to relabel lines.
                    {r.otherSongs > 0 && <> The paste had {r.otherSongs} more song{r.otherSongs === 1 ? '' : 's'}: use <Link to="/library/import" className="underline text-accent">Add songs from files</Link> to add them all at once.</>}
                  </>,
                );
                setPaste(null);
                setTab('above');
              }}
            >
              <Wand2 size={18} /> Convert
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
