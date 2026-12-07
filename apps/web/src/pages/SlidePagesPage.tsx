import { useEffect, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import { useSearchParams } from 'react-router-dom';
import { Copy, FileText, Pencil, Plus, Trash2, X } from 'lucide-react';
import { EmptyState, PageHeader, Segmented } from '../components/ui';
import { SlideView } from '../components/SlideView';
import { Tip } from '../components/Tip';
import { chunkLines, newPageId, PAGE_TEMPLATES, usePages, type SlidePage } from '../lib/pages';
import { DEFAULT_STYLE, loadSlideStyle, useSets, type SlideStyle } from '../lib/sets';
import { VerseSuggest, withVerses } from '../components/VerseSuggest';

/** "My slide pages": reusable lists (prayer list, offering, vision…) to add to any lineup. */
export function SlidePagesPage() {
  const { pages, save, remove } = usePages();
  const sets = useSets((s) => s.sets);
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<SlidePage | null>(null);

  // /slides?edit=<id> opens that page (from a lineup's "Edit page" button); ?new=1 starts a new one.
  useEffect(() => {
    const id = params.get('edit');
    if (id) {
      const p = usePages.getState().byId.get(id);
      if (p) setEditing(p);
    } else if (params.get('new')) setEditing(blank());
  }, [params]);
  const close = () => {
    setEditing(null);
    if (params.has('edit') || params.has('new')) setParams({}, { replace: true });
  };

  const usedIn = (id: string) => sets.filter((f) => f.items.some((i) => i.pageId === id)).length;

  return (
    <div className="max-w-3xl mx-auto pb-16">
      <PageHeader
        back
        title="My slide pages"
        subtitle="Type a list once, use it in any lineup"
        actions={<button className="btn-primary h-10 px-3" onClick={() => setEditing(blank())}><Plus size={18} /> New page</button>}
      />
      <div className="px-4 md:px-8 space-y-5">
        <Tip id="slide-pages" title="Type it once, reuse it every Sunday">
          Make a page like <b>Prayer list</b> with one item per line. Psalter turns it into slides (long lists continue on the next slide).
          Add it to any lineup with <b>Service item → My slide pages</b>. When you edit the page, <b>every lineup that uses it updates</b>.
        </Tip>

        {pages.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<FileText size={28} />}
              title="No slide pages yet"
              body="Start from an example, or make your own."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {PAGE_TEMPLATES.map((t) => (
                    <button key={t.title} className="btn-soft" onClick={() => setEditing({ ...blank(), ...t })}>
                      <Plus size={15} /> {t.title}
                    </button>
                  ))}
                </div>
              }
            />
          </div>
        ) : (
          <ul className="card divide-y divide-line/50 overflow-hidden">
            {pages.map((p) => {
              const lines = p.text.split('\n').filter((l) => l.trim()).length;
              const slides = chunkLines(p.text, p.perSlide).length;
              const used = usedIn(p.id);
              return (
                <li key={p.id} className="flex items-center gap-2 pl-4 pr-2 py-3">
                  <button className="flex-1 min-w-0 text-left" onClick={() => setEditing(p)}>
                    <div className="font-medium truncate">{p.title || 'Untitled'}</div>
                    <div className="text-sm text-muted">
                      {lines} line{lines === 1 ? '' : 's'} · {slides} slide{slides === 1 ? '' : 's'}
                      {used ? ` · in ${used} lineup${used === 1 ? '' : 's'}` : ''}
                    </div>
                  </button>
                  <button className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label={`Edit ${p.title}`} onClick={() => setEditing(p)}><Pencil size={16} /><span className="text-[0.625rem] font-medium leading-none">Edit</span></button>
                  <button className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label={`Copy ${p.title}`} title="Make a copy" onClick={() => void save({ ...p, id: newPageId(), title: `${p.title} (copy)` })}><Copy size={16} /><span className="text-[0.625rem] font-medium leading-none">Copy</span></button>
                  <button
                    className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition hover:text-danger"
                    aria-label={`Delete ${p.title}`}
                    onClick={() => {
                      const msg = used
                        ? `Delete “${p.title}”? It's used in ${used} lineup(s). They keep the last version as a normal service item.`
                        : `Delete “${p.title}”?`;
                      if (confirm(msg)) void remove(p.id);
                    }}
                  >
                    <Trash2 size={16} />
                    <span className="text-[0.625rem] font-medium leading-none">Delete</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {pages.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <span className="text-sm text-muted self-center">Quick start:</span>
            {PAGE_TEMPLATES.filter((t) => !pages.some((p) => p.title === t.title)).map((t) => (
              <button key={t.title} className="btn-soft h-9 px-3 text-sm" onClick={() => setEditing({ ...blank(), ...t })}><Plus size={14} /> {t.title}</button>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <PageEditor
          initial={editing}
          usedIn={usedIn(editing.id)}
          onClose={close}
          onSave={async (p) => {
            await save(p);
            close();
          }}
        />
      )}
    </div>
  );
}

const blank = (): SlidePage => ({ id: newPageId(), title: '', text: '', perSlide: 5, updatedAt: '' });

/** Edit a slide page with a live preview of the slides it makes. */
export function PageEditor({ initial, usedIn = 0, onClose, onSave }: {
  initial: SlidePage;
  usedIn?: number;
  onClose: () => void;
  onSave: (p: SlidePage) => void | Promise<void>;
}) {
  const [p, setP] = useState(initial);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  useEffect(() => void loadSlideStyle().then(setStyle), []);
  const parts = chunkLines(p.text, p.perSlide);
  const lines = p.text.split('\n').filter((l) => l.trim()).length;

  useBackCloses(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-surface w-full sm:max-w-2xl max-h-[94vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-4 space-y-4 safe-bottom" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Edit slide page">
        <div className="flex items-center">
          <h2 className="font-semibold text-lg flex-1">{initial.updatedAt ? 'Edit slide page' : 'New slide page'}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        {usedIn > 0 && <p className="text-sm rounded-xl bg-accent/10 p-3">Used in <b>{usedIn} lineup{usedIn === 1 ? '' : 's'}</b>. Your changes update all of them.</p>}

        <input className="input text-base font-medium" placeholder="Title, e.g. Prayer list" value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} autoFocus={!initial.title} />
        <div className="space-y-1.5">
          <textarea
            className="input min-h-[160px] py-2 leading-relaxed"
            placeholder={'One item per line, e.g.\nFor the Santos family\nFor our youth camp\nFor healing for Lola Rosa'}
            value={p.text}
            onChange={(e) => setP({ ...p, text: e.target.value })}
          />
          <VerseSuggest text={`${p.title} ${p.text}`} onInsert={(lines, typed) => setP({ ...p, text: withVerses(p.text, lines, typed) })} />
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>{lines} line{lines === 1 ? '' : 's'} → {parts.length} slide{parts.length === 1 ? '' : 's'}</span>
            <span className="flex-1" />
            <span>Lines per slide</span>
            <Segmented size="sm" value={String(p.perSlide)} options={['3', '4', '5', '6', '8'].map((v) => ({ value: v, label: v }))} onChange={(v) => setP({ ...p, perSlide: Number(v) })} />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="section-title">Preview (your slide look)</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {parts.map((ls, k) => (
              <SlideView
                key={k}
                style={style}
                className="rounded-lg"
                slide={{ kind: 'note', title: parts.length > 1 ? `${p.title} (${k + 1}/${parts.length})` : p.title, lines: ls, itemIndex: 0 }}
              />
            ))}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <div className="flex-1" />
          <button className="btn-soft" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={!p.title.trim()} onClick={() => void onSave({ ...p, title: p.title.trim() })}>Save page</button>
        </div>
      </div>
    </div>
  );
}
