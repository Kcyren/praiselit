import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { X, ChevronLeft, ChevronRight, Monitor, Square, Maximize } from 'lucide-react';
import { useLibrary } from '../lib/library';
import { useSets, buildDeck, effectiveDeck, resolveItems, loadSlideStyle, DEFAULT_STYLE, type SlideStyle } from '../lib/sets';
import { slideCredit } from '../lib/credits';
import { useChurch } from '../lib/church';
import { SlideView } from '../components/SlideView';
import { useWakeLock } from '../lib/hooks';

type Msg = { index: number; black: boolean };

/** Operator view (default) or a clean projector window (?view=projector) synced over BroadcastChannel. */
export function PresentPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const projector = params.get('view') === 'projector';
  const nav = useNavigate();
  const { sets, loaded, load } = useSets();
  const byId = useLibrary((s) => s.byId);
  const folder = sets.find((s) => s.id === id);
  const [style, setStyle] = useState<SlideStyle>(DEFAULT_STYLE);
  const [index, setIndex] = useState(0);
  const [black, setBlack] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const touchX = useRef<number | null>(null);

  useWakeLock(true);
  useEffect(() => {
    if (!loaded) void load();
    void loadSlideStyle().then(setStyle);
  }, [loaded, load]);

  const ccli = useChurch((s) => s.profile.ccli);
  const deck = useMemo(() => (folder ? effectiveDeck(folder, buildDeck(resolveItems(folder.items, byId), style, (song) => slideCredit(song, ccli))) : []), [folder, byId, style, ccli]);

  useEffect(() => {
    const ch = new BroadcastChannel(`psalter-present-${id}`);
    channel.current = ch;
    ch.onmessage = (e: MessageEvent<Msg | 'hello'>) => {
      if (e.data === 'hello') {
        if (!projector) ch.postMessage({ index: indexRef.current, black: blackRef.current });
      } else if (projector) {
        setIndex(e.data.index);
        setBlack(e.data.black);
      }
    };
    if (projector) ch.postMessage('hello');
    return () => ch.close();
  }, [id, projector]);

  const indexRef = useRef(index);
  const blackRef = useRef(black);
  indexRef.current = index;
  blackRef.current = black;
  useEffect(() => {
    if (!projector) channel.current?.postMessage({ index, black } satisfies Msg);
  }, [index, black, projector]);

  const go = useCallback((d: number) => setIndex((i) => Math.max(0, Math.min(deck.length - 1, i + d))), [deck.length]);

  useEffect(() => {
    if (projector) return;
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); }
      else if (e.key.toLowerCase() === 'b' || e.key === '.') setBlack((b) => !b);
      else if (e.key.toLowerCase() === 'f') void document.documentElement.requestFullscreen?.().catch(() => {});
      else if (e.key === 'Home') setIndex(0);
      else if (e.key === 'End') setIndex(deck.length - 1);
      else if (e.key === 'Escape' && !document.fullscreenElement) nav(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, deck.length, nav, projector]);

  if (!folder) return null;
  const slide = deck[index];

  if (projector)
    return (
      <div className="fixed inset-0 bg-black grid place-items-center cursor-none" onDoubleClick={() => void document.documentElement.requestFullscreen?.()}>
        <div className="w-full max-h-screen" style={{ maxWidth: 'calc(100vh * 16 / 9)' }}>
          <SlideView slide={slide} style={style} black={black} />
        </div>
      </div>
    );

  // Song boundaries for the jump list.
  const songStarts = deck.map((d, i) => ({ d, i })).filter(({ d, i }) => i === 0 || deck[i - 1]!.itemIndex !== d.itemIndex);

  return (
    <div className="fixed inset-0 bg-[#05070c] text-white flex flex-col">
      <header className="h-14 px-3 flex items-center gap-2 border-b border-white/10 shrink-0">
        <button className="icon-btn text-white hover:bg-white/10" onClick={() => nav(-1)} aria-label="Exit"><X size={22} /></button>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">{folder.name}</div>
          <div className="text-xs text-white/50">Slide {index + 1} / {deck.length} · ← → or clicker · B black · F fullscreen</div>
        </div>
        <button className={`btn h-10 ${black ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'}`} onClick={() => setBlack((b) => !b)}>
          <Square size={16} /> Black
        </button>
        <button className="btn h-10 bg-white/10 hover:bg-white/20 text-white hidden sm:inline-flex" onClick={() => window.open(`/present/${id}?view=projector`, 'psalter-projector', 'popup,width=1280,height=720')}>
          <Monitor size={16} /> Projector window
        </button>
        <button className="icon-btn text-white hover:bg-white/10" aria-label="Fullscreen" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})}><Maximize size={20} /></button>
      </header>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div
          className="flex-1 min-h-0 p-3 lg:p-6 flex flex-col gap-4"
          onTouchStart={(e) => (touchX.current = e.touches[0]!.clientX)}
          onTouchEnd={(e) => {
            if (touchX.current === null) return;
            const dx = e.changedTouches[0]!.clientX - touchX.current;
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
            touchX.current = null;
          }}
        >
          <div className="relative w-full mx-auto" style={{ maxWidth: 'min(100%, calc((100vh - 15rem) * 16 / 9))' }}>
            <SlideView slide={slide} style={style} black={black} className="rounded-lg ring-1 ring-white/10" />
            <button className="absolute inset-y-0 left-0 w-1/3" aria-label="Previous" onClick={() => go(-1)} />
            <button className="absolute inset-y-0 right-0 w-2/3" aria-label="Next" onClick={() => go(1)} />
          </div>
          <div className="flex items-center gap-3 justify-center">
            <button className="btn h-12 px-6 bg-white/10 hover:bg-white/20 text-white" onClick={() => go(-1)}><ChevronLeft size={20} /> Prev</button>
            <button className="btn h-12 px-8 bg-accent text-accent-ink" onClick={() => go(1)}>Next <ChevronRight size={20} /></button>
          </div>
          {deck[index + 1] && (
            <div className="hidden md:flex items-center gap-3 mx-auto text-sm text-white/60">
              <span>Next:</span>
              <div className="w-44"><SlideView slide={deck[index + 1]} style={style} className="rounded" /></div>
            </div>
          )}
        </div>

        <aside className="lg:w-80 border-t lg:border-t-0 lg:border-l border-white/10 overflow-y-auto max-h-[35vh] lg:max-h-none">
          {songStarts.map(({ d, i: start }) => {
            const end = deck.findIndex((x, k) => k > start && x.itemIndex !== d.itemIndex);
            const slides = deck.slice(start, end === -1 ? undefined : end);
            const r = folder.items[d.itemIndex];
            const title = r?.kind === 'note' ? r.title : byId.get(r?.songId ?? '')?.title;
            return (
              <div key={start} className="p-3 border-b border-white/5">
                <div className="text-xs font-semibold uppercase tracking-wider text-white/50 mb-2">{title}</div>
                <div className="flex flex-wrap gap-1.5">
                  {slides.map((s, k) => {
                    const idx = start + k;
                    return (
                      <button key={idx} onClick={() => setIndex(idx)} className={`h-8 px-2.5 rounded-md text-xs font-semibold ${idx === index ? 'bg-accent text-accent-ink' : 'bg-white/10 hover:bg-white/20'}`}>
                        {s.kind === 'title' ? 'Title' : s.kind === 'blank' ? '—' : s.kind === 'note' ? 'Slide' : s.sectionCode}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
