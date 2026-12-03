import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, FileUp, FolderOpen, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { saveSong, slugify, type AdminSong } from '../lib/admin';
import { toRecords } from '../lib/songimport';
import { CandidateCard, Pickers, ReadingScreen, ReviewSummary, useSongImport } from './ImportSongsPage';
import { Segmented } from '../components/ui';

/**
 * Admin: add songs to the official (public) library from song sheets.
 * Public domain only: each song must be confirmed (words AND music) before it can be saved,
 * and is saved as a draft unless the admin chooses to publish.
 */
export function AdminImport({ songs, verifier, onClose }: { songs: AdminSong[]; verifier: string; onClose: (changed: boolean) => void }) {
  const imp = useSongImport(songs);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [publish, setPublish] = useState<'draft' | 'published'>('draft');
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState<number | null>(null);

  const ready = useMemo(() => imp.checked.map((c) => ({ ...c, included: c.included && !!c.publicDomain })), [imp.checked]);
  const count = ready.filter((c) => c.included).length;
  const waiting = imp.checked.filter((c) => c.included && !c.publicDomain).length;

  const save = async () => {
    const taken = new Set(songs.map((s) => s.id));
    const uniqueId = (title: string) => {
      const base = slugify(title) || 'song';
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      taken.add(id);
      return id;
    };
    const { records } = toRecords(ready, (c) => uniqueId(c.title), 'official');
    const byKey = new Map(ready.filter((c) => c.included).map((c, i) => [records[i]!.id, c]));
    setSaving({ done: 0, total: records.length });
    const errs: string[] = [];
    let ok = 0;
    for (const [i, rec] of records.entries()) {
      const c = byKey.get(rec.id);
      try {
        await saveSong(
          {
            ...rec,
            status: publish,
            rightsStatus: 'public_domain',
            copyright: 'Public Domain',
            rightsNote: c?.credits?.trim() || undefined,
          },
          verifier,
        );
        ok++;
      } catch (e) {
        errs.push(`${rec.title}: ${e instanceof Error ? e.message : String(e)}`);
      }
      setSaving({ done: i + 1, total: records.length });
    }
    setSaving(null);
    setErrors(errs);
    setSaved(ok);
  };

  if (saved !== null) {
    return (
      <div className="max-w-xl space-y-4">
        <h1 className="font-serif text-3xl font-semibold">{saved} song{saved === 1 ? '' : 's'} saved</h1>
        <p className="text-muted">{publish === 'draft' ? 'Saved as drafts: open each one, check it, then publish.' : 'Published to everyone’s free hymn pack.'}</p>
        {errors.map((e) => <p key={e} className="text-sm text-danger">{e}</p>)}
        <button className="btn-primary" onClick={() => onClose(saved > 0)}><Check size={18} /> Back to songs</button>
      </div>
    );
  }
  if (imp.reading) return <ReadingScreen progress={imp.progress} />;

  return (
    <div className="max-w-4xl space-y-5 pb-28">
      <Pickers imp={imp} fileRef={fileRef} folderRef={folderRef} />
      <div className="flex items-center gap-3">
        <button className="icon-btn -ml-2" aria-label="Back" onClick={() => onClose(false)}><ArrowLeft size={22} /></button>
        <h1 className="font-serif text-3xl font-semibold flex-1">Import public-domain songs</h1>
      </div>

      <div className="card p-4 flex gap-3 text-sm border-l-4 border-praise">
        <ShieldAlert className="text-praise shrink-0" size={22} />
        <div className="space-y-1">
          <p><b>Public domain only.</b> The official library is public: only add songs whose <b>words and music</b> are out of copyright (generally the writers died more than 70 years ago, or published in the US before 1930). Check the translation and arrangement too.</p>
          <p className="text-muted">Modern worship songs (even if your church sings them) belong in each church’s own My Songs, not here. Each song must be confirmed below.</p>
        </div>
      </div>

      {!imp.candidates.length && !imp.reports.length ? (
        <div className="grid sm:grid-cols-2 gap-3">
          <button className="card p-8 border-2 border-dashed border-line hover:border-accent/60 text-center" onClick={() => fileRef.current?.click()}>
            <FileUp size={32} className="mx-auto text-accent" />
            <div className="font-semibold mt-2">Choose files</div>
            <div className="text-sm text-muted">PDF, Word, photos, text or .zip</div>
          </button>
          <button className="card p-8 border-2 border-dashed border-line hover:border-accent/60 text-center" onClick={() => folderRef.current?.click()}>
            <FolderOpen size={32} className="mx-auto text-accent" />
            <div className="font-semibold mt-2">Choose a folder</div>
            <div className="text-sm text-muted">“Fast” / “Slow” folders set praise / worship</div>
          </button>
        </div>
      ) : (
        <>
          <ReviewSummary imp={imp} onAddFiles={() => fileRef.current?.click()} onAddFolder={() => folderRef.current?.click()} />
          <ol className="space-y-3">
            {imp.checked.map((c, i) => (
              <CandidateCard
                key={c.key}
                c={c}
                canMerge={i > 0}
                where="in the official library"
                onChange={(p) => imp.update(c.key, p)}
                onMerge={() => imp.merge(i)}
                blocked={c.publicDomain ? undefined : 'Confirm it’s public domain to add it.'}
                extra={
                  <div className="space-y-2 rounded-xl bg-raised/60 p-3">
                    <label className="flex items-start gap-2 text-sm cursor-pointer">
                      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[rgb(var(--accent))]" checked={!!c.publicDomain} onChange={(e) => imp.update(c.key, { publicDomain: e.target.checked })} />
                      <span>I checked: the <b>words and music</b> of this song are public domain.</span>
                    </label>
                    <input
                      className="input h-8 text-sm w-full"
                      placeholder="Credits, e.g. Words: John Newton (1779) · Music: traditional American melody"
                      value={c.credits ?? ''}
                      onChange={(e) => imp.update(c.key, { credits: e.target.value })}
                    />
                  </div>
                }
              />
            ))}
          </ol>
        </>
      )}

      {imp.checked.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 md:left-60 z-30 glass-bar border-t border-line/60">
          <div className="max-w-4xl px-4 md:px-8 py-3 flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted flex-1 min-w-[10rem]">
              {waiting > 0 ? <><ShieldAlert size={14} className="inline text-praise" /> {waiting} ticked song{waiting === 1 ? '' : 's'} still need the public-domain check.</> : <><ShieldCheck size={14} className="inline text-ok" /> All ticked songs confirmed.</>}
            </p>
            <Segmented size="sm" value={publish} onChange={setPublish} options={[{ value: 'draft', label: 'Save as drafts' }, { value: 'published', label: 'Publish now' }]} />
            <button className="btn-primary" disabled={!count || !!saving} onClick={save}>
              {saving ? <><Loader2 size={18} className="animate-spin" /> {saving.done}/{saving.total}</> : <><Check size={18} /> Save {count} song{count === 1 ? '' : 's'}</>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
