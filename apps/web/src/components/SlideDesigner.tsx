import { useEffect, useMemo, useRef, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import {
  X, Upload, Download, ChevronLeft, ChevronRight, Loader2, Palette, Type, Scissors, Merge, Plus, Copy, Trash2,
  ArrowUp, ArrowDown, AlertTriangle, Wand2, RotateCcw, Minus, Presentation, Share2,
} from 'lucide-react';
import { balancedChunks, breakLongLine } from '@psalter/core';
import type { Folder } from '../lib/db';
import { useLibrary } from '../lib/library';
import { slideCredit } from '../lib/credits';
import { useChurch } from '../lib/church';
import {
  BG_PRESETS, DEFAULT_STYLE, TRANSITIONS, buildDeck, compressImage, cssBackground, effectiveDeck, itemsSignature, loadSlideStyle,
  resolveItems, saveSlideStyle, slideTooFull, useSets, type DeckSlide, type SlideStyle,
  loadMyThemes, saveMyThemes, themeFile, readThemeFile, styleFor, type MyTheme,
} from '../lib/sets';
import { SlideView } from './SlideView';
import { DESIGNS, renderDesign } from '../lib/designs';
import { Tip } from './Tip';
import { InfoDot } from './InfoDot';
import { fetchBackgrounds, type PublicBackground } from '../lib/supabase';
import { Segmented, Toggle } from './ui';
import { useNavigate } from 'react-router-dom';

/** Slide designer: style the deck, then preview and hand-edit every slide before exporting. */
export function SlideDesigner({ folder, onClose }: { folder: Folder; onClose: () => void }) {
  const byId = useLibrary((s) => s.byId);
  const update = useSets((s) => s.update);
  const nav = useNavigate();
  useBackCloses(onClose);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<'design' | 'edit'>('design');
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadSlideStyle().then((s) => {
      setStyle(s);
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) void saveSlideStyle(style);
  }, [style, loaded]);

  const ccli = useChurch((s) => s.profile.ccli);
  const auto = useMemo(() => buildDeck(resolveItems(folder.items, byId), style, (song) => slideCredit(song, ccli)), [folder.items, byId, style, ccli]);
  const deck = effectiveDeck(folder, auto, { withHidden: true });
  const pendingRef = useRef<DeckSlide[] | null>(null);
  // Once the store has caught up with our latest edit, drop the pending copy.
  if (pendingRef.current && folder.deck === pendingRef.current) pendingRef.current = null;
  const edited = !!folder.deck?.length;
  const stale = edited && folder.deckSig !== itemsSignature(folder.items);
  const idx = Math.min(i, Math.max(0, deck.length - 1));
  const slide = deck[idx];
  const tooFull = deck.map((d) => slideTooFull(d, style));
  const fullCount = tooFull.filter(Boolean).length;

  // "Mix themes": the Design panel edits either the lyric slides or the title/cover slides.
  const [target, setTarget] = useState<'lyrics' | 'cover'>('lyrics');
  const editStyle = target === 'cover' ? styleFor(style, { kind: 'title' }) : style;
  const setStyleT: React.Dispatch<React.SetStateAction<SlideStyle>> = (u) =>
    setStyle((s) => {
      if (target === 'lyrics') return typeof u === 'function' ? u(s) : u;
      const cur = styleFor(s, { kind: 'title' });
      const next = typeof u === 'function' ? u(cur) : u;
      const { cover: _ignored, ...rest } = next;
      return { ...s, cover: rest };
    });
  const up = <K extends keyof SlideStyle>(k: K, v: SlideStyle[K]) => setStyleT((s) => ({ ...s, [k]: v }));
  const chooseTarget = (t: 'lyrics' | 'cover') => {
    setTarget(t);
    const k = deck.findIndex((d) => d.kind === (t === 'cover' ? 'title' : 'lyrics'));
    if (k >= 0) setI(k);
  };
  const saveDeck = (next: DeckSlide[]) => void update(folder.id, { deck: next, deckSig: itemsSignature(folder.items) });
  const reset = () => {
    pendingRef.current = null;
    void update(folder.id, { deck: undefined, deckSig: undefined });
  };

  useEffect(() => {
    const first = deck.findIndex((d) => d.kind === 'lyrics');
    if (first >= 0) setI(first);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- slide edit operations (always on a copy of the current deck) ----
  // Keep the latest deck in a ref so rapid edits build on each other before the store re-renders.
  const deckRef = useRef(deck);
  deckRef.current = pendingRef.current ?? deck;
  const edit = (fn: (d: DeckSlide[]) => DeckSlide[], select?: number) => {
    const next = fn(deckRef.current.map((s) => ({ ...s, lines: [...s.lines] })));
    pendingRef.current = next;
    deckRef.current = next;
    saveDeck(next);
    if (select !== undefined) setI(select);
  };
  const fit = (s: DeckSlide): DeckSlide[] => {
    const lines = s.lines.flatMap((l) => (l.includes('\n') ? [l] : breakLongLine(l, 42)));
    return balancedChunks(lines, style.maxLines).map((chunk, k) => ({ ...s, lines: chunk, credit: k === 0 ? s.credit : undefined, fontScale: undefined }));
  };
  const ops = {
    setLines: (k: number, text: string) => edit((d) => { d[k] = { ...d[k]!, lines: text.split('\n') }; return d; }),
    setTitle: (k: number, patch: Partial<DeckSlide>) => edit((d) => { d[k] = { ...d[k]!, ...patch }; return d; }),
    split: (k: number, at: number, current?: string[]) =>
      edit((d) => {
        const s = { ...d[k]!, lines: current ?? d[k]!.lines };
        const cut = Math.max(1, Math.min(at, s.lines.length - 1));
        d.splice(k, 1, { ...s, lines: s.lines.slice(0, cut) }, { ...s, lines: s.lines.slice(cut), credit: undefined });
        return d;
      }, k + 1),
    merge: (k: number) =>
      edit((d) => {
        const a = d[k]!, b = d[k + 1];
        if (!b) return d;
        d.splice(k, 2, { ...a, lines: [...a.lines, ...b.lines] });
        return d;
      }, k),
    add: (k: number) =>
      edit((d) => {
        const s = d[k]!;
        d.splice(k + 1, 0, { kind: 'lyrics', lines: ['New lyrics'], itemIndex: s.itemIndex, label: 'Custom', sectionCode: '+' });
        return d;
      }, k + 1),
    duplicate: (k: number) => edit((d) => { d.splice(k + 1, 0, { ...d[k]!, lines: [...d[k]!.lines] }); return d; }, k + 1),
    remove: (k: number) => edit((d) => { d.splice(k, 1); return d; }, Math.max(0, k - 1)),
    move: (k: number, dir: -1 | 1) =>
      edit((d) => {
        const j = k + dir;
        if (j < 0 || j >= d.length) return d;
        [d[k], d[j]] = [d[j]!, d[k]!];
        return d;
      }, k + dir),
    scale: (k: number, delta: number) =>
      edit((d) => {
        const cur = d[k]!.fontScale ?? 1;
        d[k] = { ...d[k]!, fontScale: Math.round(Math.min(1.6, Math.max(0.6, cur + delta)) * 10) / 10 };
        return d;
      }),
    fit: (k: number) => edit((d) => { d.splice(k, 1, ...fit(d[k]!)); return d; }, k),
    fitAll: () => edit((d) => d.flatMap((s) => (slideTooFull(s, style) ? fit(s) : [s]))),
  };

  return (
    <div className="fixed inset-0 z-50 bg-bg flex flex-col">
      <header className="h-14 px-3 flex items-center gap-2 border-b border-line/60 shrink-0">
        <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={22} /></button>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">Slides · {folder.name}</div>
          <div className="text-xs text-muted">{deck.length} slides{edited ? ' · edited by hand' : ''}</div>
        </div>
        <button className="btn-soft h-10 hidden sm:inline-flex" onClick={() => nav(`/present/${folder.id}`)}><Presentation size={18} /> Present</button>
        <button
          className="btn-primary h-10"
          disabled={busy || deck.length === 0}
          onClick={async () => {
            setBusy(true);
            try {
              const { exportPptx } = await import('../lib/ppt');
              await exportPptx(deck, style, folder.name, useChurch.getState().profile);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} <span className="hidden sm:inline">PowerPoint</span><span className="sm:hidden">.pptx</span>
        </button>
      </header>

      {/* Small screens: one scrolling page (preview, then controls). Large screens: side by side. */}
      <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row">
        {/* Preview */}
        <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto p-3 lg:p-8 bg-raised/40 border-b lg:border-b-0 border-line/60">
          <div className="mx-auto max-w-[min(100%,calc(40vh*16/9))] lg:max-w-3xl">
            <div className="relative">
              <SlideView slide={slide} style={style} animate className="rounded-xl shadow-2xl" />
              {tooFull[idx] && (
                <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/70 text-amber-300 text-xs font-semibold px-2 py-1">
                  <AlertTriangle size={14} /> Too much text
                </div>
              )}
            </div>
            <div className="flex items-center justify-between mt-2 text-sm text-muted">
              <button className="icon-btn" onClick={() => setI(Math.max(0, idx - 1))} aria-label="Previous slide"><ChevronLeft size={20} /></button>
              <span>Slide {deck.length ? idx + 1 : 0} of {deck.length}{slide?.label ? ` · ${slide.label}` : ''}</span>
              <button className="icon-btn" onClick={() => setI(Math.min(deck.length - 1, idx + 1))} aria-label="Next slide"><ChevronRight size={20} /></button>
            </div>
            {/* Quick controls: always visible under the preview */}
            <div className="flex items-center gap-2 flex-wrap justify-center mb-2">
              <select className="h-10 rounded-xl bg-surface border border-line/70 px-2 text-sm font-medium shadow-soft outline-none" value={style.font} onChange={(e) => up('font', e.target.value)} aria-label="Font"
                style={{ fontFamily: style.font === 'Lora' ? 'Lora, serif' : style.font }}>
                {(['Inter', 'Montserrat', 'Lora', 'Arial'] as const).map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
              <div className="flex items-center h-10 rounded-xl bg-surface border border-line/70 shadow-soft">
                <button className="h-10 w-9 grid place-items-center text-muted hover:text-ink" onClick={() => up('fontSize', Math.max(20, style.fontSize - 2))} aria-label="Smaller text"><Minus size={15} /></button>
                <span className="text-sm font-mono font-semibold w-12 text-center" title="Text size">{style.fontSize}pt</span>
                <button className="h-10 w-9 grid place-items-center text-muted hover:text-ink" onClick={() => up('fontSize', Math.min(80, style.fontSize + 2))} aria-label="Bigger text"><Plus size={15} /></button>
              </div>
              <button className="btn-soft h-10 text-sm" onClick={() => { setTab('design'); setTimeout(() => document.getElementById('designs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }}>
                <Palette size={16} /> Backgrounds
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {deck.map((d, k) => (
                <button key={k} onClick={() => setI(k)} className={`relative shrink-0 w-24 sm:w-28 rounded-md overflow-hidden ring-2 transition ${k === idx ? 'ring-accent' : 'ring-transparent opacity-80 hover:opacity-100'}`} aria-label={`Slide ${k + 1}`}>
                  <SlideView slide={d} style={style} />
                  {tooFull[k] && <span className="absolute top-1 right-1 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-black/40" />}
                  <span className="absolute bottom-0.5 left-1 text-[0.625rem] font-semibold text-white/80 drop-shadow">{k + 1}</span>
                </button>
              ))}
              {deck.length > 0 && (
                <button onClick={() => { ops.add(deck.length - 1); setTab('edit'); }} className="shrink-0 w-24 sm:w-28 aspect-video rounded-md border-2 border-dashed border-line text-muted hover:text-ink hover:border-accent/60 flex flex-col items-center justify-center text-xs font-medium">
                  <Plus size={16} /> New slide
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Panel */}
        <aside className="lg:min-h-0 lg:flex-none lg:w-[420px] lg:border-l border-line/60 flex flex-col">
          <div className="sticky top-0 z-10 glass-bar lg:static p-3 border-b border-line/60 flex items-center gap-2">
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: 'design', label: <span className="flex items-center gap-1.5"><Palette size={15} />Design</span> },
                { value: 'edit', label: <span className="flex items-center gap-1.5"><Type size={15} />Edit text{fullCount ? <span className="h-5 min-w-5 px-1 rounded-full bg-amber-400 text-black text-[0.6875rem] grid place-items-center">{fullCount}</span> : null}</span> },
              ]}
            />
          </div>

          <div className="lg:flex-1 lg:overflow-y-auto p-4 space-y-6 w-full max-w-3xl mx-auto lg:max-w-none">
            {tab === 'design' ? (
              <>
                {/* Mix themes: choose which slides the controls below change */}
                <div className="card p-3 space-y-2">
                  <div className="text-sm font-semibold flex items-center gap-1.5">
                    Style for
                    <InfoDot label="About mixing themes">
                      You can give the <b>title slide</b> (song name, shown first) a different look from the <b>lyrics slides</b>.
                      Choose which one you are changing, then pick a theme, background, font or colour below.
                    </InfoDot>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([['lyrics', 'Lyrics slides', 'All the song words'], ['cover', 'Title (cover) slide', 'Song name + artist']] as const).map(([v, label, sub]) => (
                      <button key={v} onClick={() => chooseTarget(v)} className={`rounded-xl p-2.5 text-left border-2 transition ${target === v ? 'border-accent bg-accent/10' : 'border-line/60 hover:border-line'}`}>
                        <div className="text-sm font-semibold">{label}</div>
                        <div className="text-xs text-muted">{sub}</div>
                      </button>
                    ))}
                  </div>
                  {target === 'cover' && (
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">{style.cover ? 'The cover has its own theme.' : 'Pick any theme below to give the cover its own look.'}</span>
                      {style.cover && <button className="font-semibold text-accent hover:underline" onClick={() => setStyle((s) => ({ ...s, cover: undefined }))}>Same as lyrics</button>}
                    </div>
                  )}
                </div>
                <DesignPanel style={editStyle} up={up} setStyle={setStyleT} fileRef={fileRef} />
              </>
            ) : (
              <div className="space-y-3">
                {stale && (
                  <div className="card p-3 text-sm flex gap-2 border-amber-400/50">
                    <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                    <div className="flex-1">The songs in this set changed after you edited the slides. <button className="underline font-semibold" onClick={reset}>Rebuild slides</button> to include the changes.</div>
                  </div>
                )}
                <div className="flex gap-2">
                  <button className="btn-soft h-10 text-sm flex-1" disabled={!fullCount} onClick={ops.fitAll}><Wand2 size={16} /> Auto-fit {fullCount || ''} crowded</button>
                  <button className="btn-soft h-10 text-sm" disabled={!edited} onClick={() => confirm('Discard your slide edits and rebuild automatically?') && reset()} title="Reset to automatic slides">
                    <RotateCcw size={16} /> Reset
                  </button>
                </div>
                <Tip id="slides-edit" title="Edit any slide">
                  Change the words right in the box. To <b>cut a slide in two</b>, click where the new slide should start and tap ✂.
                  Use <b>− +</b> to make one slide's text bigger or smaller. A <span className="text-amber-500 font-semibold">yellow dot</span> means too much text.
                </Tip>
                {deck.map((s, k) => (
                  <SlideEditorCard key={k} index={k} slide={s} style={style} selected={k === idx} tooFull={tooFull[k]!} isLast={k === deck.length - 1}
                    onSelect={() => setI(k)} ops={ops} />
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) up('background', { kind: 'image', dataUrl: await compressImage(f) });
          e.target.value = '';
        }}
      />
    </div>
  );
}

type Ops = {
  setLines: (k: number, text: string) => void;
  setTitle: (k: number, patch: Partial<DeckSlide>) => void;
  split: (k: number, at: number, current?: string[]) => void;
  merge: (k: number) => void;
  add: (k: number) => void;
  duplicate: (k: number) => void;
  remove: (k: number) => void;
  move: (k: number, dir: -1 | 1) => void;
  scale: (k: number, d: number) => void;
  fit: (k: number) => void;
};

function SlideEditorCard({ index, slide, style, selected, tooFull, isLast, onSelect, ops }: {
  index: number; slide: DeckSlide; style: SlideStyle; selected: boolean; tooFull: boolean; isLast: boolean; onSelect: () => void; ops: Ops;
}) {
  const caretLine = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(slide.lines.join('\n'));
  useEffect(() => setText(slide.lines.join('\n')), [slide.lines]);
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  const hasChords = slide.lines.some((l) => l.includes('\n'));
  const scale = slide.fontScale ?? 1;

  return (
    <div ref={ref} onClick={onSelect} className={`rounded-2xl border transition ${selected ? 'border-accent bg-accent/5 shadow-card' : 'border-line/60 bg-surface'}`}>
      <div className="flex items-center gap-2 px-3 pt-2.5">
        <span className={`h-6 min-w-6 px-1.5 rounded-md text-xs font-bold grid place-items-center ${selected ? 'bg-accent text-accent-ink' : 'bg-raised text-muted'}`}>{index + 1}</span>
        <span className="text-sm font-semibold truncate flex-1">
          {slide.kind === 'title' ? 'Title slide' : slide.kind === 'blank' ? 'Blank' : slide.kind === 'note' ? slide.title : slide.label ?? 'Lyrics'}
        </span>
        {tooFull && (
          <button className="h-7 px-2 rounded-lg bg-amber-400/15 text-amber-400 text-xs font-semibold flex items-center gap-1" onClick={(e) => { e.stopPropagation(); ops.fit(index); }} title="Split into readable slides">
            <Wand2 size={13} /> Auto-fit
          </button>
        )}
      </div>

      <div className="p-3 pt-2">
        {slide.kind === 'title' ? (
          <div className="space-y-2">
            <input className="input h-10 text-sm" value={slide.title ?? ''} onChange={(e) => ops.setTitle(index, { title: e.target.value })} placeholder="Title" />
            <input className="input h-10 text-sm" value={slide.subtitle ?? ''} onChange={(e) => ops.setTitle(index, { subtitle: e.target.value })} placeholder="Subtitle" />
          </div>
        ) : slide.kind === 'note' ? (
          <div className="space-y-2">
            <input className="input h-10 text-sm" value={slide.title ?? ''} onChange={(e) => ops.setTitle(index, { title: e.target.value })} placeholder="Heading" />
            <textarea className="w-full rounded-xl bg-raised px-3 py-2 text-sm outline-none border border-transparent focus:border-accent/60 resize-none" rows={Math.max(2, slide.lines.length)}
              value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text !== slide.lines.join('\n') && ops.setLines(index, text)} />
          </div>
        ) : slide.kind === 'blank' ? (
          <p className="text-sm text-muted">A black slide between songs.</p>
        ) : hasChords ? (
          <p className="text-sm text-muted">This slide shows chords. Turn off “Include chords” in Design to edit its words.</p>
        ) : (
          <textarea
            className="w-full rounded-xl bg-raised px-3 py-2 text-[0.9375rem] leading-relaxed outline-none border border-transparent focus:border-accent/60 resize-none"
            rows={Math.max(2, text.split('\n').length)}
            value={text}
            spellCheck={false}
            onChange={(e) => setText(e.target.value)}
            onSelect={(e) => {
              // Cursor at the start of a line → that line begins the new slide; anywhere else → cut after it.
              const t = e.currentTarget;
              const before = t.value.slice(0, t.selectionStart);
              const line = before.split('\n').length - 1;
              caretLine.current = before.length === 0 || before.endsWith('\n') ? line : line + 1;
            }}
            onBlur={() => text !== slide.lines.join('\n') && ops.setLines(index, text.replace(/\n+$/, ''))}
            aria-label={`Slide ${index + 1} text`}
          />
        )}

        {/* Toolbar */}
        <div className="flex items-center gap-0.5 mt-2 -mx-1 overflow-x-auto no-scrollbar" onClick={(e) => e.stopPropagation()}>
          {slide.kind === 'lyrics' && !hasChords && (
            <>
              <Tool label="Split at cursor (cut to a new slide)" short="Split" onClick={() => {
                const lines = text.replace(/\n+$/, '').split('\n');
                ops.split(index, caretLine.current || Math.ceil(lines.length / 2), lines);
              }} disabled={text.split('\n').length < 2}><Scissors size={16} /></Tool>
              <Tool label="Merge with next slide" short="Merge" onClick={() => ops.merge(index)} disabled={isLast}><Merge size={16} /></Tool>
            </>
          )}
          <Tool label="Add a new slide after" short="New" onClick={() => ops.add(index)}><Plus size={16} /></Tool>
          <Tool label="Duplicate" short="Copy" onClick={() => ops.duplicate(index)}><Copy size={16} /></Tool>
          <Tool label="Move up" short="Up" onClick={() => ops.move(index, -1)} disabled={index === 0}><ArrowUp size={16} /></Tool>
          <Tool label="Move down" short="Down" onClick={() => ops.move(index, 1)} disabled={isLast}><ArrowDown size={16} /></Tool>
          <span className="w-px h-6 bg-line mx-1 shrink-0" />
          <Tool label="Smaller text on this slide" short="Smaller" onClick={() => ops.scale(index, -0.1)}><Minus size={14} /></Tool>
          <span className="text-xs font-mono text-muted w-10 text-center shrink-0">{Math.round(scale * style.fontSize)}pt</span>
          <Tool label="Bigger text on this slide" short="Bigger" onClick={() => ops.scale(index, 0.1)}><Plus size={14} /></Tool>
          <span className="flex-1" />
          <Tool label="Delete slide" short="Delete" onClick={() => ops.remove(index)} danger><Trash2 size={16} /></Tool>
        </div>
      </div>
    </div>
  );
}

function Tool({ label, short, onClick, disabled, danger, children }: { label: string; short: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}
      className={`h-11 min-w-[2.6rem] px-1 shrink-0 rounded-lg flex flex-col items-center justify-center gap-0.5 transition disabled:opacity-30 ${danger ? 'text-muted hover:text-danger hover:bg-danger/10' : 'text-muted hover:text-ink hover:bg-raised'}`}>
      {children}
      <span className="text-[0.625rem] leading-none font-medium">{short}</span>
    </button>
  );
}

function ChurchBackgrounds({ style, up }: { style: SlideStyle; up: <K extends keyof SlideStyle>(k: K, v: SlideStyle[K]) => void }) {
  const [list, setList] = useState<PublicBackground[]>([]);
  useEffect(() => {
    void fetchBackgrounds().then(setList);
  }, []);
  if (!list.length) return null;
  return (
    <div className="mt-3">
      <div className="text-xs text-muted mb-1.5">Psalter gallery</div>
      <div className="grid grid-cols-4 gap-2">
        {list.map((b) => (
          <button key={b.id} title={b.name} onClick={() => up('background', { kind: 'image', dataUrl: b.url })}
            className={`aspect-video rounded-lg ring-2 bg-cover bg-center ${style.background.kind === 'image' && style.background.dataUrl === b.url ? 'ring-accent' : 'ring-line/60'}`}
            style={{ backgroundImage: `url(${b.thumb_url ?? b.url})` }} />
        ))}
      </div>
    </div>
  );
}

/** Complete looks: background + font + colour + layout. */
const THEMES: { name: string; style: Partial<SlideStyle> }[] = [
  { name: 'Classic Navy', style: { background: { kind: 'gradient', from: '#0E1726', to: '#24324D', angle: 135 }, font: 'Inter', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle' } },
  { name: 'Modern Aurora', style: { background: { kind: 'design', id: 'aurora' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: true, align: 'center', valign: 'middle' } },
  { name: 'Heavenly Light', style: { background: { kind: 'design', id: 'light-rays' }, font: 'Lora', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle' } },
  { name: 'Sunrise Praise', style: { background: { kind: 'design', id: 'sunrise' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle' } },
  { name: 'Night Worship', style: { background: { kind: 'design', id: 'starry' }, font: 'Lora', color: '#FFFFFF', bold: false, shadow: false, uppercase: false, align: 'center', valign: 'middle' } },
  { name: 'Elegant Paper', style: { background: { kind: 'design', id: 'paper' }, font: 'Lora', color: '#2A2118', bold: false, shadow: false, uppercase: false, align: 'center', valign: 'middle' } },
  { name: 'Youth Night', style: { background: { kind: 'design', id: 'rose' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: true, align: 'center', valign: 'middle' } },
  { name: 'Livestream', style: { background: { kind: 'design', id: 'charcoal' }, font: 'Inter', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'bottom', maxLines: 2 } },
  { name: 'Golden Stage · Moving', style: { background: { kind: 'design', id: 'golden-stage' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: true, align: 'center', valign: 'middle', dim: 0.15 } },
  { name: 'Fire & Embers · Moving', style: { background: { kind: 'design', id: 'embers' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0 } },
  { name: 'Gold Rain · Moving', style: { background: { kind: 'design', id: 'gold-rain' }, font: 'Lora', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0 } },
  { name: 'Heaven Rays · Moving', style: { background: { kind: 'design', id: 'heaven-rays' }, font: 'Lora', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0.1 } },
  { name: 'Twinkling Night · Moving', style: { background: { kind: 'design', id: 'twinkle-night' }, font: 'Lora', color: '#FFFFFF', bold: false, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0 } },
  { name: 'Amber Cross · Moving', style: { background: { kind: 'design', id: 'amber-bokeh-cross' }, font: 'Inter', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0.1 } },
  { name: 'Blue Bokeh Cross', style: { background: { kind: 'design', id: 'blue-bokeh-cross' }, font: 'Inter', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0.1 } },
  { name: 'Three Crosses', style: { background: { kind: 'design', id: 'parchment-crosses' }, font: 'Lora', color: '#3A1F0A', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0 } },
  { name: 'Light on Stone', style: { background: { kind: 'design', id: 'stone-cross' }, font: 'Lora', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'left', valign: 'middle', dim: 0 } },
  { name: 'Purple Haze', style: { background: { kind: 'design', id: 'purple-haze' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0.1 } },
  { name: 'Red Glory', style: { background: { kind: 'design', id: 'red-glory' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: true, align: 'center', valign: 'middle', dim: 0.1 } },
  { name: 'Sunset Cross', style: { background: { kind: 'design', id: 'sunset-cross' }, font: 'Lora', color: '#3A2410', bold: true, shadow: false, uppercase: false, align: 'center', valign: 'middle', dim: 0 } },
  { name: 'Neon Youth', style: { background: { kind: 'design', id: 'neon-chevrons' }, font: 'Montserrat', color: '#FFFFFF', bold: true, shadow: false, uppercase: true, align: 'center', valign: 'middle', dim: 0.35 } },
  { name: 'Smoke & Cross', style: { background: { kind: 'design', id: 'smoke-cross' }, font: 'Inter', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'left', valign: 'middle', dim: 0.1 } },
  { name: 'Golden Path', style: { background: { kind: 'design', id: 'golden-path' }, font: 'Lora', color: '#FFFFFF', bold: true, shadow: false, uppercase: false, align: 'left', valign: 'middle', dim: 0 } },
];

/** The user's own saved themes: stored on this device only, shareable as a .psaltertheme file. */
function MyThemes({ style, setStyle }: { style: SlideStyle; setStyle: React.Dispatch<React.SetStateAction<SlideStyle>> }) {
  const [themes, setThemes] = useState<MyTheme[]>([]);
  const [naming, setNaming] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void loadMyThemes().then(setThemes);
  }, []);
  const persist = (next: MyTheme[]) => {
    setThemes(next);
    void saveMyThemes(next);
  };
  const share = async (t: MyTheme) => {
    const f = themeFile(t);
    if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], title: t.name }).catch(() => {});
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      a.click();
      URL.revokeObjectURL(a.href);
    }
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-1">
        <h3 className="section-title">My themes</h3>
        <button className="text-xs font-semibold text-accent hover:underline flex items-center gap-1" onClick={() => importRef.current?.click()}>
          <Upload size={13} /> Import
        </button>
      </div>
      <p className="text-xs text-muted mb-2">Saved on this device only. Works offline.</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
        {themes.map((t) => (
          <div key={t.id} className="group relative rounded-xl p-1.5 border-2 border-transparent hover:border-line">
            <button className="w-full text-left" onClick={() => setStyle({ ...t.style })} title={`Use “${t.name}”`}>
              <SlideView slide={{ kind: 'lyrics', lines: ['How great is our God', 'Sing with me'], itemIndex: 0 }} style={t.style} className="rounded-lg shadow-soft" />
              <div className="text-xs font-semibold mt-1.5 px-0.5 truncate">{t.name}</div>
            </button>
            <div className="absolute top-2.5 right-2.5 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
              <button className="h-7 w-7 rounded-md bg-black/60 text-white grid place-items-center" aria-label={`Share ${t.name}`} onClick={() => void share(t)}><Share2 size={13} /></button>
              <button className="h-7 w-7 rounded-md bg-black/60 text-white grid place-items-center" aria-label={`Delete ${t.name}`}
                onClick={() => confirm(`Delete the theme “${t.name}”?`) && persist(themes.filter((x) => x.id !== t.id))}><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
        <button onClick={() => setNaming('')} className="aspect-video rounded-xl border-2 border-dashed border-line hover:border-accent/60 text-muted hover:text-ink flex flex-col items-center justify-center gap-1 text-xs font-semibold">
          <Plus size={18} /> Save current as theme
        </button>
      </div>
      {naming !== null && (
        <form className="flex gap-2 mt-2" onSubmit={(e) => {
          e.preventDefault();
          const name = naming.trim() || `My theme ${themes.length + 1}`;
          persist([...themes, { id: crypto.randomUUID?.() ?? String(Date.now()), name, style: { ...style }, createdAt: new Date().toISOString() }]);
          setNaming(null);
        }}>
          <input autoFocus className="input h-10 text-sm" placeholder="Theme name, e.g. Easter Sunday" value={naming} onChange={(e) => setNaming(e.target.value)} />
          <button className="btn-primary h-10 text-sm">Save</button>
          <button type="button" className="btn-ghost h-10 text-sm" onClick={() => setNaming(null)}>Cancel</button>
        </form>
      )}
      {err && <p className="text-danger text-xs mt-1">{err}</p>}
      <input ref={importRef} type="file" accept=".psaltertheme,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        try {
          const t = await readThemeFile(f);
          persist([...themes, t]);
          setStyle({ ...t.style });
          setErr('');
        } catch (x) {
          setErr((x as Error).message);
        }
      }} />
    </section>
  );
}

export function DesignPanel({ style, up, setStyle, fileRef }: {
  style: SlideStyle;
  up: <K extends keyof SlideStyle>(k: K, v: SlideStyle[K]) => void;
  setStyle: React.Dispatch<React.SetStateAction<SlideStyle>>;
  fileRef: React.RefObject<HTMLInputElement>;
}) {
  const designCls = (on: boolean) => `relative aspect-video rounded-lg overflow-hidden ring-2 transition hover:scale-[1.03] ${on ? 'ring-accent shadow-lift' : 'ring-line/40'}`;
  return (
    <>
      <section>
        <h3 className="section-title mb-1">Transition</h3>
        <p className="text-xs text-muted mb-2">How one slide changes to the next, like PowerPoint. Used by Present, Lead and every screen.</p>
        <div className="grid grid-cols-3 gap-2">
          {TRANSITIONS.map((t) => (
            <button key={t.value} title={t.hint} onClick={() => up('transition', t.value)} className={`rounded-xl px-2 py-2 text-left border-2 transition ${(style.transition ?? 'fade') === t.value ? 'border-accent bg-accent/10' : 'border-line/60 hover:border-line'}`}>
              <div className="text-sm font-semibold">{t.label}</div>
              <div className="text-[0.6875rem] text-muted leading-tight">{t.hint}</div>
            </button>
          ))}
        </div>
      </section>

      <MyThemes style={style} setStyle={setStyle} />

      <section>
        <h3 className="section-title mb-1">Themes</h3>
        <p className="text-xs text-muted mb-2">One tap sets the background, font and colours together.</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
          {THEMES.map((t) => {
            const preview = { ...style, ...t.style };
            const on = JSON.stringify(style.background) === JSON.stringify(t.style.background) && style.font === t.style.font;
            return (
              <button key={t.name} onClick={() => setStyle((s) => ({ ...s, ...t.style }))} className={`rounded-xl p-1.5 text-left transition border-2 ${on ? 'border-accent bg-accent/10' : 'border-transparent hover:border-line'}`}>
                <SlideView slide={{ kind: 'lyrics', lines: ['How great is our God', 'Sing with me'], itemIndex: 0 }} style={preview} className="rounded-lg shadow-soft" />
                <div className="text-xs font-semibold mt-1.5 px-0.5">{t.name}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section id="designs" className="scroll-mt-20">
        <h3 className="section-title mb-2 flex items-center gap-1.5">
          Artistic backgrounds
          <InfoDot label="About live backgrounds">
            Designs marked <b className="text-red-500">MOVING</b> gently move (falling gold, rising embers, light rays) when you present
            or lead. PowerPoint downloads get a still picture of them.
          </InfoDot>
        </h3>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 gap-2">
          {DESIGNS.filter((d) => !d.cat).map((d) => {
            const on = style.background.kind === 'design' && style.background.id === d.id;
            return (
              <button key={d.id} title={d.name} onClick={() => setStyle((s) => ({ ...s, background: { kind: 'design', id: d.id }, color: d.text, shadow: d.text === '#FFFFFF' }))}
                className={designCls(on)} style={{ background: `center / cover url(${renderDesign(d.id, 320)})` }}>
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent text-[0.625rem] font-semibold text-white px-1.5 pt-3 pb-1 text-left">{d.name}</span>
                {d.live && <span className="absolute top-1 left-1 rounded px-1 py-px text-[0.5625rem] font-bold bg-red-500 text-white tracking-wide">MOVING</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className="section-title mb-2">Simple colours & your photo</h3>
        <div className="grid grid-cols-4 gap-2">
          {BG_PRESETS.map((p) => (
            <button
              key={p.name}
              title={p.name}
              onClick={() => setStyle((s) => ({ ...s, background: p.bg, color: p.name === 'White' ? '#111111' : s.color === '#111111' ? '#FFFFFF' : s.color }))}
              className={`aspect-video rounded-lg ring-2 ${JSON.stringify(style.background) === JSON.stringify(p.bg) ? 'ring-accent' : 'ring-line/60'}`}
              style={{ background: cssBackground(p.bg) }}
            />
          ))}
          <button onClick={() => fileRef.current?.click()} className={`aspect-video rounded-lg ring-2 grid place-items-center text-muted ${style.background.kind === 'image' ? 'ring-accent' : 'ring-line/60'}`} style={style.background.kind === 'image' ? { background: cssBackground(style.background) } : undefined} title="Upload your own image">
            <Upload size={18} className={style.background.kind === 'image' ? 'text-white drop-shadow' : ''} />
          </button>
          <label className="aspect-video rounded-lg ring-2 ring-line/60 overflow-hidden cursor-pointer" title="Solid color">
            <input type="color" className="w-[200%] h-[200%] -m-2 cursor-pointer" value={style.background.kind === 'color' ? style.background.color : '#203050'} onChange={(e) => up('background', { kind: 'color', color: e.target.value })} />
          </label>
        </div>
        <ChurchBackgrounds style={style} up={up} />
      </section>

      <section className="space-y-2">
        <h3 className="section-title flex items-center gap-1.5">
          Background transparency
          <InfoDot label="About transparency">
            Makes the picture behind the words fainter, so the lyrics are easier to read from the back of the church.
            0% = full picture. Higher = the picture fades away.
          </InfoDot>
        </h3>
        <label className="block text-sm">
          <span className="flex justify-between"><span>Fade the background so words stand out</span><span className="text-muted font-mono">{Math.round(style.dim * 100)}%</span></span>
          <input type="range" min={0} max={0.9} step={0.05} value={style.dim} onChange={(e) => up('dim', Number(e.target.value))} className="w-full accent-[rgb(var(--accent))]" aria-label="Background transparency" />
        </label>
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5">
            Fade into
            <InfoDot label="About fade colour">
              <b>Black</b> darkens the picture: best with white words. <b>White</b> lightens it: best with dark words.
            </InfoDot>
          </span>
          <Segmented size="sm" value={style.fade ?? 'black'} onChange={(v) => up('fade', v)} options={[{ value: 'black', label: 'Black' }, { value: 'white', label: 'White' }]} />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="section-title">Text</h3>
        <div className="grid grid-cols-4 gap-2">
          {(['Inter', 'Montserrat', 'Lora', 'Arial'] as const).map((f) => (
            <button key={f} onClick={() => up('font', f)} className={`h-14 rounded-xl border-2 transition ${style.font === f ? 'border-accent bg-accent/10' : 'border-line/60 hover:border-line'}`}
              style={{ fontFamily: f === 'Lora' ? 'Lora, serif' : f === 'Arial' ? 'Arial' : f }}>
              <div className="text-lg font-bold leading-none">Aa</div>
              <div className="text-[0.625rem] text-muted mt-1 font-sans">{f}</div>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <label className="flex-1 block text-sm">
            <span className="flex justify-between"><span>Size</span><span className="text-muted">{style.fontSize}pt</span></span>
            <input type="range" min={24} max={72} value={style.fontSize} onChange={(e) => up('fontSize', Number(e.target.value))} className="w-full accent-[rgb(var(--accent))]" />
          </label>
          <label className="h-11 w-11 rounded-xl overflow-hidden ring-1 ring-line cursor-pointer shrink-0" title="Text color">
            <input type="color" className="w-[200%] h-[200%] -m-2 cursor-pointer" value={style.color} onChange={(e) => up('color', e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented size="sm" value={style.align} onChange={(v) => up('align', v)} options={[{ value: 'center', label: 'Center' }, { value: 'left', label: 'Left' }]} />
          <Segmented size="sm" value={style.valign} onChange={(v) => up('valign', v)} options={[{ value: 'middle', label: 'Middle' }, { value: 'bottom', label: 'Lower third' }]} />
        </div>
        <div className="flex items-center justify-between text-sm"><span>Lines per slide</span>
          <Segmented size="sm" value={String(style.maxLines)} onChange={(v) => up('maxLines', Number(v))} options={['2', '3', '4', '6'].map((n) => ({ value: n, label: n }))} />
        </div>
      </section>

      <section className="space-y-1">
        <h3 className="section-title mb-1">Options</h3>
        {([
          ['bold', 'Bold text'],
          ['shadow', 'Text shadow (readability)'],
          ['uppercase', 'ALL CAPS'],
          ['titleSlides', 'Title slide for each song'],
          ['blankBetween', 'Blank slide between songs'],
          ['includeChords', 'Include chords (for band screens)'],
          ['credits', 'Songwriter & copyright credit'],
          ['titleBox', 'Song title in a framed box'],
        ] as const).map(([k, label]) => (
          <div key={k} className="flex items-center justify-between py-2">
            <span className="text-sm">{label}</span>
            <Toggle label={label} checked={!!style[k]} onChange={(v) => up(k, v)} />
          </div>
        ))}
      </section>
    </>
  );
}
