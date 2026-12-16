import { useFullScreen, useSlidesExit } from '../lib/fullscreen';
import { SlidesHint } from '../components/SlidesHint';
import { useLoopSlides, useWelcomeLook, WELCOME_ID, type LoopSlide } from '../lib/welcomeDeck';
import { webOrigin } from '../lib/platform';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  X, ChevronLeft, ChevronRight, Monitor, Square, Maximize, MoreHorizontal, Smartphone, Play, Clock, Presentation, Radio, Eye,
  Copy, Check, Image as ImageIcon, Type, Timer as TimerIcon, Sparkles,
} from 'lucide-react';
import { useLibrary } from '../lib/library';
import {
  useSets, buildDeck, effectiveDeck, resolveItems, loadSlideStyle, saveSlideStyle, DEFAULT_STYLE, TRANSITIONS,
  type DeckSlide, type SlideStyle, type SlideTransition,
} from '../lib/sets';
import { slideCredit } from '../lib/credits';
import { parseLocalDateTime, useChurch, type Announcement } from '../lib/church';
import { usePages } from '../lib/pages';
import { SlideView } from '../components/SlideView';
import { SlideStage } from '../components/SlideStage';
import { SlideRail, type RailItem } from '../components/SlideRail';
import { WelcomeLoop, fmtCountdown, useAutoStart } from '../components/WelcomeLoop';
import { useMedia, useWakeLock } from '../lib/hooks';
import { useLongPress, useSwipe } from '../lib/swipe';
import { partLabel } from '../lib/songSlides';
import { isMessage, sectionOf } from '../lib/message';
import { openOnSecondScreen } from '../lib/screens';
import { Sheet } from './SongPage';
import { goBack, useBackCloses } from '../lib/backStack';

/** What one output screen shows. */
type Show = 'slide' | 'black' | 'logo' | 'clear';

interface PresentState {
  index: number;
  dir: 1 | -1;
  black: boolean;
  loop: boolean;
  audience: Show;
  stream: Show;
}

const INITIAL: PresentState = { index: 0, dir: 1, black: false, loop: false, audience: 'slide', stream: 'slide' };

/** Present a lineup. ?view=projector|stream = an output window; ?mode=presenter = PowerPoint-style operator view. */
export function PresentPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const view = params.get('view');
  const nav = useNavigate();
  const { sets, loaded, load } = useSets();
  const byId = useLibrary((s) => s.byId);
  const pagesVersion = usePages((s) => s.byId);
  const folder = sets.find((s) => s.id === id);
  const [style, setStyle] = useState<SlideStyle | null>(null);
  const church = useChurch();

  useEffect(() => {
    if (!loaded) void load();
    // The welcome loop slides have a look of their own.
    void (id === WELCOME_ID ? useWelcomeLook.getState().load() : loadSlideStyle()).then(setStyle);
    if (!church.loaded) void church.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, load]);

  const ccli = church.profile.ccli;
  const deck = useMemo(
    () => (folder && style ? effectiveDeck(folder, buildDeck(resolveItems(folder.items, byId), style, (song) => slideCredit(song, ccli))) : []),
    // pagesVersion: linked slide pages changed → rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [folder, byId, style, ccli, pagesVersion],
  );
  const loopSlides = useLoopSlides();

  // Deleted lineup or an old link: say so, with a way out (not an endless black screen).
  if (loaded && !folder && !view)
    return (
      <div className="fixed inset-0 bg-[#05070c] text-white grid place-items-center p-6 text-center">
        <div className="space-y-4 max-w-xs">
          <p className="text-lg font-semibold">This lineup isn't on this device</p>
          <p className="text-sm text-white/60">It may have been deleted, or the link is from another phone.</p>
          <a href="/lineups" className="btn-primary inline-flex" onClick={(e) => { e.preventDefault(); goBack(nav, '/lineups'); }}>
            <ChevronLeft size={18} /> Back to Lineups
          </a>
        </div>
      </div>
    );
  if (!folder || !style) return <div className="fixed inset-0 bg-black" />;
  if (view === 'projector' || view === 'stream')
    return <OutputWindow id={id} deck={deck} style={style} kind={view === 'stream' ? 'stream' : 'audience'} look={params.get('look') ?? 'bar'} loopSlides={loopSlides} />;
  return <Operator id={id} deck={deck} style={style} setStyle={setStyle} loopSlides={loopSlides} presenter={params.get('mode') === 'presenter'} />;
}

// ------------------------------------------------------------------ shared state across windows

function useSharedState(id: string, isOperator: boolean) {
  const [state, setState] = useState<PresentState>(INITIAL);
  const ref = useRef(state);
  ref.current = state;
  const ch = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    const c = new BroadcastChannel(`psalter-present-${id}`);
    ch.current = c;
    c.onmessage = (e: MessageEvent<PresentState | 'hello'>) => {
      if (e.data === 'hello') {
        if (isOperator) c.postMessage(ref.current);
      } else if (!isOperator) setState(e.data);
    };
    if (!isOperator) c.postMessage('hello');
    return () => c.close();
  }, [id, isOperator]);
  useEffect(() => {
    if (isOperator) ch.current?.postMessage(state);
  }, [state, isOperator]);
  return [state, setState] as const;
}

/** "Verse 1", "Chorus", "Title", … for a slide. */
export function partName(d?: DeckSlide): string {
  if (!d) return '';
  if (d.kind === 'title') return 'Title';
  if (d.kind === 'blank') return 'Blank';
  if (d.kind === 'note') return d.title || 'Text';
  return partLabel(d) || d.sectionCode || 'Lyrics';
}

function PartLabel({ title, slide, song }: { title: string; slide?: DeckSlide; song: string }) {
  const code = slide?.kind === 'lyrics' ? slide.sectionCode : slide?.kind === 'title' ? 'T' : undefined;
  return (
    <div className="flex items-center gap-2 min-w-0 text-xs">
      <span className="uppercase tracking-wider text-white/50 shrink-0">{title}</span>
      {code && code !== '+' && !/^P\d/.test(code) && <span className="rounded bg-accent text-accent-ink font-bold px-1.5 py-0.5 shrink-0">{code}</span>}
      {slide && <span className="text-white/80 font-medium truncate">{partName(slide)}{song ? <span className="text-white/45 font-normal"> · {song}</span> : null}</span>}
    </div>
  );
}

/** The order of the current song (V1 C V2 C…) with where you are, and the song after it. */
function SongFlow({ deck, secOf, index, titleOf, onPick }: { secOf: (item: number) => number; deck: DeckSlide[]; index: number; titleOf: (i?: number) => string; onPick: (i: number) => void }) {
  if (!deck[index]) return null;
  const item = secOf(deck[index]!.itemIndex);
  const parts: { at: number; code: string; name: string; to: number }[] = [];
  deck.forEach((d, k) => {
    if (secOf(d.itemIndex) !== item || d.kind === 'blank') return;
    const code = d.kind === 'title' ? 'T' : d.kind === 'note' ? 'Txt' : d.sectionCode && d.sectionCode !== '+' && !/^P\d/.test(d.sectionCode) ? d.sectionCode : '•';
    const last = parts[parts.length - 1];
    // A part over several slides shows once (it's "the chorus", not "chorus slide 2").
    if (last && last.code === code && last.name === partName(d) && last.to === k - 1) last.to = k;
    else parts.push({ at: k, code, name: partName(d), to: k });
  });
  const nextSong = deck.slice(index + 1).find((d) => secOf(d.itemIndex) !== item);
  if (parts.length < 2 && !nextSong) return null;
  return (
    <div className="hidden sm:block pt-2 space-y-2">
      <div className="text-xs uppercase tracking-wider text-white/50">Song order <span className="normal-case tracking-normal text-white/35">· tap a part to jump to it</span></div>
      <div className="flex flex-wrap gap-1.5">
        {parts.map((p) => {
          const now = index >= p.at && index <= p.to;
          const done = index > p.to;
          return (
            <button key={p.at} title={p.name} onClick={() => onPick(p.at)} aria-current={now || undefined}
              className={`h-10 pl-1.5 pr-3 rounded-lg flex items-center gap-2 text-sm transition ${now ? 'bg-accent text-accent-ink' : done ? 'bg-white/5 text-white/40 hover:bg-white/10' : 'bg-white/10 text-white/90 hover:bg-white/20'}`}>
              <span className={`min-w-7 h-7 px-1 rounded-md grid place-items-center text-xs font-bold ${now ? 'bg-black/15' : 'bg-white/10'}`}>{p.code}</span>
              <span className="font-medium whitespace-nowrap">{p.code === 'T' ? 'Title' : p.name}</span>
            </button>
          );
        })}
      </div>
      {nextSong && (
        <button className="w-full text-left rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 transition" onClick={() => onPick(deck.indexOf(nextSong))}>
          <div className="text-[11px] uppercase tracking-wider text-white/45">Next song</div>
          <div className="text-sm font-medium truncate">{titleOf(nextSong.itemIndex) || partName(nextSong)}</div>
        </button>
      )}
    </div>
  );
}

function railItems(deck: DeckSlide[], titles: (i: number) => string): RailItem[] {
  return deck.map((d, i) => ({
    key: `${i}`,
    badge: d.kind === 'title' ? 'Title' : d.kind === 'note' ? '' : d.kind === 'blank' ? '' : d.sectionCode === '+' || /^P\d/.test(d.sectionCode ?? '') ? '' : d.sectionCode,
    text: d.kind === 'title' ? d.title ?? '' : d.kind === 'blank' ? '(blank)' : d.kind === 'note' ? `${d.title ?? ''} ${d.lines[0] ?? ''}` : d.lines.join(' / '),
    group: titles(d.itemIndex),
    dim: d.kind === 'blank',
  }));
}

// ------------------------------------------------------------------ operator (phone, laptop, presenter)

function Operator({ id, deck, style, setStyle, loopSlides, presenter }: {
  id: string; deck: DeckSlide[]; style: SlideStyle; setStyle: (s: SlideStyle) => void; loopSlides: LoopSlide[]; presenter: boolean;
}) {
  const nav = useNavigate();
  const [, setParams] = useSearchParams();
  const folder = useSets((s) => s.sets.find((x) => x.id === id))!;
  const update = useSets((s) => s.update);
  const byId = useLibrary((s) => s.byId);
  const church = useChurch();
  const [state, setState] = useSharedState(id, true);
  // ?start=N (editor: "From Current Slide") opens on that slide.
  const startAt0 = useRef(Number(new URLSearchParams(window.location.search).get('start')) || 0);
  useEffect(() => {
    const n = startAt0.current;
    if (n > 0 && deck.length) {
      startAt0.current = 0;
      setState((s) => ({ ...s, index: Math.min(n, deck.length - 1) }));
    }
  }, [deck.length, setState]);
  const [sheet, setSheet] = useState<null | 'more' | 'transition'>(null);
  const [clean, setClean] = useState(false);
  const [instant, setInstant] = useState(false);
  const wide = useMedia('(min-width: 1024px), (orientation: landscape) and (min-width: 640px)');
  useWakeLock(true);

  // Auto-start: the welcome loop shows until the lineup's start time, then slide 1 (and it stays there).
  const startAt = useMemo(() => parseLocalDateTime(folder.scheduledAt), [folder.scheduledAt]);
  const autoStart = folder.autoStart !== false && !!startAt;
  const soon = !!startAt && startAt.getTime() > Date.now() && startAt.getTime() - Date.now() < 12 * 3600_000;
  const auto = useAutoStart(startAt, autoStart, autoStart && soon);
  useEffect(() => {
    setState((s) => (s.loop === auto.looping ? s : { ...s, loop: auto.looping, ...(auto.looping ? {} : { index: 0, black: false }) }));
  }, [auto.looping, setState]);
  const stopLoop = () => {
    auto.setLooping(false);
    setState((s) => ({ ...s, loop: false }));
  };

  // Keep the slide number valid if the deck gets shorter.
  useEffect(() => {
    if (deck.length && state.index > deck.length - 1) setState((s) => ({ ...s, index: deck.length - 1 }));
  }, [deck.length, state.index, setState]);

  const go = useCallback((d: number, fromSwipe = false) => {
    setInstant(fromSwipe);
    setState((s) => {
      if (s.loop) return { ...s, loop: false }; // first tap ends the welcome loop
      const index = Math.max(0, Math.min(deck.length - 1, s.index + d));
      return { ...s, index, dir: d >= 0 ? 1 : -1 };
    });
    if (state.loop) auto.setLooping(false);
  }, [deck.length, setState, state.loop, auto]);
  const jump = useCallback((i: number) => {
    setInstant(false);
    auto.setLooping(false);
    setState((s) => ({ ...s, loop: false, index: i, dir: i >= s.index ? 1 : -1 }));
  }, [setState, auto]);
  const toggleBlack = () => setState((s) => ({ ...s, black: !s.black, audience: 'slide', stream: 'slide' }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', '>', '.'].includes(e.key)) { e.preventDefault(); go(1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', '<', ','].includes(e.key)) { e.preventDefault(); go(-1); }
      else if (e.key.toLowerCase() === 'b') toggleBlack();
      else if (e.key.toLowerCase() === 'f') void document.documentElement.requestFullscreen?.().catch(() => {});
      else if (e.key === 'Home') jump(0);
      else if (e.key === 'End') jump(deck.length - 1);
      else if (e.key === 'Escape' && !document.fullscreenElement) clean ? setClean(false) : goBack(nav, `/lineups/${id}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, jump, deck.length, nav, clean]);

  const titles = useCallback((i: number) => {
    const it = folder.items[i];
    if (isMessage(it)) return 'Message';
    return (it?.kind === 'note' ? it.title : byId.get(it?.songId ?? '')?.title) ?? '';
  }, [folder.items, byId]);
  const rail = useMemo(() => railItems(deck, titles), [deck, titles]);
  const titleOf = (i?: number) => (i === undefined ? '' : titles(i));

  const stage = useRef<HTMLDivElement>(null);
  useSwipe(stage, { onNext: () => go(1, true), onPrev: () => go(-1, true) });
  const slide = deck[state.index];
  // The lineup's own time while it is ahead, otherwise the church's next service this week.
  const loopCountdown = startAt;
  const loopSchedule = church.loop.showCountdown ? church.profile : null;

  const openOutput = (kind: 'projector' | 'stream', look?: string) =>
    openOnSecondScreen(`/present/${id}?view=${kind}${look ? `&look=${look}` : ''}`, `psalter-${kind}-${id}`);

  const main = (
    <div ref={stage} className="relative w-full mx-auto touch-pan-y select-none" style={{ maxWidth: presenter ? 'min(100%, calc((100vh - 18rem) * 16 / 9))' : 'min(100%, calc((100vh - 13rem) * 16 / 9))' }}>
      <div>
        {state.loop ? (
          <div className="relative rounded-lg overflow-hidden ring-1 ring-white/10" onClick={stopLoop}>
            <WelcomeLoop slides={loopSlides} church={church.profile} seconds={church.loop.seconds} countdownTo={loopCountdown} schedule={loopSchedule} />
            <div className="absolute top-2 left-2 pill bg-accent text-accent-ink">Welcome loop · tap to start</div>
          </div>
        ) : (
          <SlideStage slide={slide} slideKey={`${state.index}`} style={style} black={state.black} dir={state.dir} instant={instant} className="rounded-lg ring-1 ring-white/10" />
        )}
      </div>
      {!state.loop && (
        <>
          <button className="absolute inset-y-0 left-0 w-1/3" aria-label="Previous slide" onClick={() => go(-1)} />
          <button className="absolute inset-y-0 right-0 w-2/3" aria-label="Next slide" onClick={() => go(1)} />
        </>
      )}
    </div>
  );

  if (clean)
    return (
      <CleanPresent onExit={() => setClean(false)} onNext={() => go(1, true)} onPrev={() => go(-1, true)} onBlack={toggleBlack} black={state.black}>
        {state.loop ? (
          <div className="h-full w-full" onClick={stopLoop}><WelcomeLoop fill slides={loopSlides} church={church.profile} seconds={church.loop.seconds} countdownTo={loopCountdown} schedule={loopSchedule} /></div>
        ) : (
          <SlideStage fill slide={slide} slideKey={`${state.index}`} style={style} black={state.black} dir={state.dir} instant={instant} />
        )}
      </CleanPresent>
    );

  const moreSheet = sheet === 'more' && (
    <Sheet title="More" onClose={() => setSheet(null)}>
      <div className="px-2 pb-2 grid gap-1.5">
        <MoreItem icon={<Square size={18} />} title={state.black ? 'Show the slides again' : 'Black screen'} sub="Hide the words (prayer, preaching)" onClick={() => { toggleBlack(); setSheet(null); }} />
        <MoreItem icon={<Smartphone size={18} />} title="Clean mode" sub="Only the slide shows: for mirroring this phone (TranScreen). Swipe to move." onClick={() => { setSheet(null); setClean(true); }} />
        <MoreItem icon={<Play size={18} />} title={state.loop ? 'Stop the welcome loop' : 'Play the welcome loop'} sub="Welcome + announcement slides, before the service" onClick={() => { if (state.loop) stopLoop(); else { auto.setLooping(true); setState((s) => ({ ...s, loop: true })); } setSheet(null); }} />
        <label className="flex items-center gap-3 rounded-xl p-3 hover:bg-raised">
          <span className="h-10 w-10 icon-tile shrink-0"><Clock size={18} /></span>
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-sm">Auto-start at service time</span>
            <span className="block text-xs text-muted">{startAt ? `At ${startAt.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} the loop stops and slide 1 shows.` : 'Set a date & time on the lineup first.'}</span>
          </span>
          <input type="checkbox" className="h-5 w-5" disabled={!startAt} checked={autoStart} onChange={(e) => void update(folder.id, { autoStart: e.target.checked })} />
        </label>
        <MoreItem icon={<Sparkles size={18} />} title="Transition" sub={`Now: ${TRANSITIONS.find((t) => t.value === (style.transition ?? 'fade'))?.label}`} onClick={() => setSheet('transition')} />
        {presenter ? (
          <MoreItem icon={<Smartphone size={18} />} title="Simple view" sub="Just the slide, big, with swipe and tap (phones, one screen)" onClick={() => { setSheet(null); setParams({}, { replace: true }); }} />
        ) : (
          <MoreItem icon={<Presentation size={18} />} title="Presenter view (like PowerPoint)" sub="Your screen: next slide, song order, notes, timer. Projector & livestream: only slides." onClick={() => { setSheet(null); setParams({ mode: 'presenter' }, { replace: true }); }} />
        )}
        <MoreItem icon={<Monitor size={18} />} title="Send slides to 2nd screen" sub="Laptop + projector cable or 2nd monitor (Windows + P → Extend)" onClick={() => { void openOutput('projector'); setSheet(null); }} />
        <MoreItem icon={<Maximize size={18} />} title="Full screen" sub="Hide the browser bars" onClick={() => { void document.documentElement.requestFullscreen?.().catch(() => {}); setSheet(null); }} />
      </div>
    </Sheet>
  );
  const transitionSheet = sheet === 'transition' && (
    <Sheet title="Slide transition" onClose={() => setSheet(null)}>
      <div className="px-2 pb-2 space-y-3">
        {[...new Set(TRANSITIONS.map((t) => t.group))].map((g) => (
          <section key={g}>
            <h5 className="text-[11px] font-semibold uppercase tracking-wide text-muted px-1 pb-1.5">{g}</h5>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TRANSITIONS.filter((t) => t.group === g).map((t) => (
                <button key={t.value} onClick={() => { const next = { ...style, transition: t.value as SlideTransition }; setStyle(next); void (id === WELCOME_ID ? useWelcomeLook.getState().save(next) : saveSlideStyle(next)); }}
                  className={`rounded-xl p-2.5 text-left border-2 min-w-0 ${(style.transition ?? 'fade') === t.value ? 'border-accent bg-accent/10' : 'border-line/60'}`}>
                  <div className="font-semibold text-sm truncate">{t.label}</div>
                  <div className="text-xs text-muted line-clamp-2">{t.hint}</div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Sheet>
  );

  // ---------------- Presenter view (PowerPoint-style)
  if (presenter)
    return (
      <div className="fixed inset-0 bg-[#05070c] text-white flex flex-col">
        <header className="h-14 px-2 sm:px-3 flex items-center gap-2 border-b border-white/10 shrink-0">
          <button className="btn h-10 px-3 bg-white/10 hover:bg-white/20 text-white text-sm shrink-0" onClick={() => goBack(nav, `/lineups/${id}`)} title="Leave the slideshow"><X size={18} /> Exit</button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{[folder.service, folder.name].filter(Boolean).join(' · ') || 'Lineup'}</div>
            <div className="text-xs text-white/50 truncate">Slide {state.index + 1} / {deck.length}<span className="hidden sm:inline"> · ← → or clicker · B black</span></div>
          </div>
          <div className="hidden sm:block"><Clocks /></div>
        </header>
        <div className="flex-1 min-h-0 flex flex-col md:grid md:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[210px_minmax(0,1fr)_320px] gap-0">
          <SlideRail items={rail} active={state.index} onPick={jump} vertical dark className="hidden md:flex p-2 border-r border-white/10" />
          <div className="min-w-0 flex-1 min-h-0 p-3 sm:p-4 flex flex-col gap-3 overflow-y-auto">
            {/* Now and next, side by side (stacked on narrow screens) */}
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] gap-3 items-start">
              <div className="min-w-0 space-y-1.5">
                <PartLabel title="Now showing" slide={deck[state.index]} song={titleOf(deck[state.index]?.itemIndex)} />
                {main}
                <SongFlow deck={deck} secOf={(i) => sectionOf(folder.items, i)} index={state.index} titleOf={titleOf} onPick={jump} />
              </div>
              <div className="min-w-0 space-y-1.5">
                <PartLabel title="Next" slide={deck[state.index + 1]} song={titleOf(deck[state.index + 1]?.itemIndex)} />
                {deck[state.index + 1] ? (
                  <button className="block w-full rounded-lg overflow-hidden ring-1 ring-white/15 hover:ring-accent transition" onClick={() => go(1)} aria-label="Go to the next slide">
                    <SlideView slide={deck[state.index + 1]} style={style} />
                  </button>
                ) : (
                  <div className="aspect-video rounded-lg bg-white/5 grid place-items-center text-sm text-white/50">End of the lineup</div>
                )}
                {deck[state.index + 2] && (
                  <div className="hidden sm:block space-y-1.5 pt-1">
                    <PartLabel title="Then" slide={deck[state.index + 2]} song={titleOf(deck[state.index + 2]?.itemIndex)} />
                    <button className="block w-3/4 rounded-md overflow-hidden ring-1 ring-white/10 hover:ring-accent opacity-75 hover:opacity-100 transition" onClick={() => jump(state.index + 2)} aria-label="Go to the slide after next">
                      <SlideView slide={deck[state.index + 2]} style={style} />
                    </button>
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-4 sm:flex items-center gap-2 sm:gap-3">
              <button className="btn h-12 px-3 sm:px-5 bg-white/10 hover:bg-white/20 text-white" onClick={() => go(-1)}><ChevronLeft size={20} /> <span className="hidden sm:inline">Back</span></button>
              <button className="btn h-12 px-3 sm:px-8 bg-accent text-accent-ink sm:flex-1 sm:max-w-xs" onClick={() => go(1)}>Next <ChevronRight size={20} /></button>
              <button className={`btn h-12 px-3 sm:px-4 ${state.black ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'}`} onClick={toggleBlack}><Square size={16} /> Black</button>
              <button className="btn h-12 px-3 sm:px-4 bg-white/10 text-white hover:bg-white/20" onClick={() => setSheet('more')}><MoreHorizontal size={18} /> <span className="hidden sm:inline">More</span></button>
            </div>
            <SlideRail items={rail} active={state.index} onPick={jump} vertical={false} dark className="md:hidden shrink-0 -mx-1 px-1 pb-1 min-h-[5.5rem]" />
            {deck[state.index]?.notes && (
              <div className="rounded-xl bg-white/5 p-3">
                <div className="text-xs uppercase tracking-wider text-white/50 mb-1">Notes</div>
                <p className="text-base whitespace-pre-wrap leading-relaxed">{deck[state.index]!.notes}</p>
              </div>
            )}
            <div className="xl:hidden"><Outputs id={id} state={state} setState={setState} openOutput={openOutput} /></div>
          </div>
          <div className="hidden xl:block p-3 border-l border-white/10 overflow-y-auto">
            <Outputs id={id} state={state} setState={setState} openOutput={openOutput} />
          </div>
        </div>
        {moreSheet}
        {transitionSheet}
      </div>
    );

  // ---------------- Present (phone first)
  return (
    <div className="fixed inset-0 bg-[#05070c] text-white flex flex-col">
      <header className="h-14 px-2 flex items-center gap-1.5 border-b border-white/10 shrink-0">
        <button className="btn h-10 px-2.5 bg-transparent hover:bg-white/10 text-white text-sm" onClick={() => goBack(nav, `/lineups/${id}`)}><X size={20} /> Exit</button>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate text-sm sm:text-base">{folder.name || folder.service || 'Lineup'}</div>
          <div className="text-xs text-white/50 truncate">{state.loop ? 'Welcome loop' : `Slide ${state.index + 1} of ${deck.length}`}{wide ? ' · swipe, tap or ← →' : ' · swipe to move'}</div>
        </div>
        <button className={`btn h-10 px-3 text-sm ${state.black ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'}`} onClick={toggleBlack}><Square size={15} /> Black</button>
        {wide && <button className="btn h-10 px-3 text-sm bg-white/10 hover:bg-white/20 text-white" onClick={() => setParams({ mode: 'presenter' }, { replace: true })} title="Switch to Presenter view: next slide, song order, notes and timer on your screen"><Presentation size={16} /> Presenter view</button>}
        <button className="btn h-10 px-3 text-sm bg-white/10 hover:bg-white/20 text-white" onClick={() => setSheet('more')}><MoreHorizontal size={18} /> More</button>
      </header>

      {state.loop && (
        <div className="bg-accent/20 text-sm py-1.5 px-3 flex items-center justify-center gap-2 flex-wrap">
          Welcome loop{autoStart && startAt ? ` until ${startAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.
          <button className="underline font-semibold" onClick={stopLoop}>Start now</button>
        </div>
      )}

      <div className={`flex-1 min-h-0 flex ${wide ? 'flex-row' : 'flex-col'}`}>
        {wide && <SlideRail items={rail} active={state.index} onPick={jump} vertical dark className="w-48 p-2 border-r border-white/10" />}
        <div className="flex-1 min-h-0 p-3 lg:p-6 flex flex-col justify-center gap-3">
          {main}
          {wide && deck[state.index + 1] && (
            <div className="flex items-center gap-3 mx-auto text-sm text-white/60">
              <span>Next:</span>
              <div className="w-44"><SlideView slide={deck[state.index + 1]} style={style} className="rounded" /></div>
            </div>
          )}
        </div>
      </div>

      {!wide && (
        <div className="border-t border-white/10 bg-black/40 safe-bottom">
          <SlideRail items={rail} active={state.index} onPick={jump} vertical={false} dark className="px-2 pt-2 pb-1" />
          <div className="flex gap-2 p-2">
            <button className="btn h-14 w-20 bg-white/10 text-white" onClick={() => go(-1)}><ChevronLeft size={22} /> Back</button>
            <button className="btn h-14 flex-1 bg-accent text-accent-ink text-base" onClick={() => go(1)}>Next <ChevronRight size={22} /></button>
          </div>
        </div>
      )}
      {moreSheet}
      {transitionSheet}
    </div>
  );
}

function MoreItem({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-3 rounded-xl p-3 text-left hover:bg-raised">
      <span className="h-10 w-10 icon-tile shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block font-semibold text-sm">{title}</span>
        <span className="block text-xs text-muted">{sub}</span>
      </span>
    </button>
  );
}

function Clocks() {
  const [now, setNow] = useState(() => new Date());
  const [start] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hidden sm:flex items-center gap-3 text-sm tabular-nums">
      <span className="flex items-center gap-1 text-white/70"><TimerIcon size={14} /> {fmtCountdown(now.getTime() - start)}</span>
      <span className="font-semibold">{now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
    </div>
  );
}

/** The two outputs of Presenter view: the room (projector) and the livestream (OBS). */
function Outputs({ id, state, setState, openOutput }: {
  id: string; state: PresentState; setState: React.Dispatch<React.SetStateAction<PresentState>>;
  openOutput: (kind: 'projector' | 'stream', look?: string) => Promise<unknown>;
}) {
  const [look, setLook] = useState('bar');
  const [copied, setCopied] = useState(false);
  const shows: { v: Show; label: string; icon: React.ReactNode }[] = [
    { v: 'slide', label: 'Slides', icon: <Eye size={14} /> },
    { v: 'black', label: 'Black', icon: <Square size={14} /> },
    { v: 'logo', label: 'Logo', icon: <ImageIcon size={14} /> },
    { v: 'clear', label: 'No words', icon: <Type size={14} /> },
  ];
  const picker = (which: 'audience' | 'stream') => (
    <div className="grid grid-cols-4 gap-1">
      {shows.map((s) => (
        <button key={s.v} onClick={() => setState((x) => ({ ...x, [which]: s.v }))}
          className={`rounded-lg py-1.5 text-[0.6875rem] font-semibold flex flex-col items-center gap-0.5 ${state[which] === s.v ? 'bg-accent text-accent-ink' : 'bg-white/10 hover:bg-white/20'}`}>
          {s.icon}{s.label}
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-3">
      <section className="rounded-xl bg-white/5 p-3 space-y-2">
        <div className="font-semibold flex items-center gap-2"><Monitor size={16} /> Room (projector)</div>
        <p className="text-xs text-white/60">Cable or 2nd monitor: Windows + P → Extend, then open it. With TranScreen: share that screen.</p>
        <button className="btn h-10 w-full bg-white/10 hover:bg-white/20 text-white text-sm" onClick={() => void openOutput('projector')}><Monitor size={15} /> Open on 2nd screen</button>
        {picker('audience')}
      </section>
      <section className="rounded-xl bg-white/5 p-3 space-y-2">
        <div className="font-semibold flex items-center gap-2"><Radio size={16} /> Livestream (OBS)</div>
        <div className="grid grid-cols-2 gap-1">
          {([['bar', 'Lyrics bar'], ['green', 'Green screen'], ['transparent', 'Words only'], ['slides', 'Full slides']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setLook(v)} className={`rounded-lg py-1.5 text-xs font-semibold ${look === v ? 'bg-white text-black' : 'bg-white/10 hover:bg-white/20'}`}>{l}</button>
          ))}
        </div>
        <button className="btn h-10 w-full bg-white/10 hover:bg-white/20 text-white text-sm" onClick={() => void openOutput('stream', look)}><Radio size={15} /> Open livestream window</button>
        <p className="text-xs text-white/60">In OBS: Sources → <b>+</b> → <b>Window Capture</b> → pick the “Psalter livestream” window. Works with no internet.</p>
        <button className="btn h-9 w-full bg-transparent hover:bg-white/10 text-white/80 text-xs" onClick={async () => {
          await navigator.clipboard.writeText(`${webOrigin()}/present/${id}?view=stream&look=${look}`).catch(() => undefined);
          setCopied(true);
        }}>{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy window link'}</button>
        {picker('stream')}
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ output windows

function OutputWindow({ id, deck, style, kind, look, loopSlides }: {
  id: string; deck: DeckSlide[]; style: SlideStyle; kind: 'audience' | 'stream'; look: string; loopSlides: LoopSlide[];
}) {
  const [state] = useSharedState(id, false);
  const church = useChurch();
  const folder = useSets((s) => s.sets.find((x) => x.id === id));
  const show = kind === 'audience' ? state.audience : state.stream;
  const slide = deck[Math.min(state.index, deck.length - 1)];
  const startAt = useMemo(() => parseLocalDateTime(folder?.scheduledAt), [folder?.scheduledAt]);
  useWakeLock(true);
  useEffect(() => {
    document.title = kind === 'stream' ? 'Psalter livestream' : 'Psalter projector';
    if (kind === 'stream' && look !== 'slides') {
      // OBS: a see-through page (or green) behind the words.
      document.documentElement.style.background = look === 'green' ? '#00b140' : 'transparent';
      document.body.style.background = look === 'green' ? '#00b140' : 'transparent';
    }
  }, [kind, look]);

  const blank = show === 'black' || state.black;
  const clear = show === 'clear';
  const logo = show === 'logo' || state.loop;

  // Livestream lyrics bar / words only / green screen.
  if (kind === 'stream' && look !== 'slides') {
    const lines = !blank && !clear && !logo && slide?.kind === 'lyrics' ? slide.lines : [];
    return (
      <div className="fixed inset-0 flex items-end justify-center pb-[6vh] cursor-none" style={{ background: look === 'green' ? '#00b140' : 'transparent' }}>
        {lines.length > 0 && (
          <div key={state.index} className="max-w-[86vw] text-center px-[3vw] py-[1.6vh] rounded-2xl" style={{
            animation: 'ps-fade-in 300ms ease both',
            background: look === 'bar' ? 'rgba(10,14,24,0.72)' : 'transparent',
            color: '#fff',
            textShadow: look === 'bar' ? 'none' : '0 2px 8px rgba(0,0,0,.9), 0 0 2px rgba(0,0,0,.9)',
            fontFamily: 'Inter, system-ui, sans-serif',
            fontWeight: 700,
            // Every line of the slide shows; longer slides use smaller words.
            fontSize: lines.length <= 2 ? '4.2vh' : lines.length <= 4 ? '3.6vh' : lines.length <= 6 ? '2.9vh' : '2.4vh',
            lineHeight: 1.3,
          }}>
            {lines.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black cursor-none" onDoubleClick={() => void document.documentElement.requestFullscreen?.()}>
      <div className="h-full w-full">
        {logo ? (
          <WelcomeLoop fill slides={state.loop ? loopSlides : [null]} church={church.profile} seconds={church.loop.seconds} countdownTo={state.loop ? startAt : null} schedule={state.loop && church.loop.showCountdown ? church.profile : null} />
        ) : clear ? (
          <SlideView fill slide={{ kind: 'blank', lines: [], itemIndex: 0 }} style={style} />
        ) : (
          <SlideStage fill slide={slide} slideKey={`${state.index}`} style={style} black={blank} dir={state.dir} animate />
        )}
      </div>
    </div>
  );
}

/** Present in Clean mode: only the slide (for mirroring this phone). */
function CleanPresent({ children, onExit, onNext, onPrev, onBlack, black }: {
  children: React.ReactNode; onExit: () => void; onNext: () => void; onPrev: () => void; onBlack: () => void; black: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [chrome, setChrome] = useState(false);
  useSlidesExit(onExit);
  useSwipe(box, { onNext, onPrev });
  useLongPress(box, () => setChrome(true));
  useEffect(() => {
    if (!chrome) return;
    const t = setTimeout(() => setChrome(false), 3500);
    return () => clearTimeout(t);
  }, [chrome]);
  useFullScreen();
  return (
    <div className="fixed inset-0 z-[70] bg-black select-none touch-pan-y">
      <div ref={box} className="w-full h-full grid place-items-center" onClick={(e) => {
        if (chrome) return;
        const x = e.clientX / window.innerWidth;
        if (x > 0.6) onNext();
        else if (x < 0.4) onPrev();
      }}>
        <div className="h-full w-full">{children}</div>
      </div>
      <div className={`absolute inset-x-0 bottom-0 p-3 flex justify-center transition-opacity ${chrome ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="flex gap-1.5 rounded-2xl bg-black/80 text-white p-1.5">
          <button className="h-12 px-3 rounded-xl hover:bg-white/10 flex items-center gap-1 text-sm" onClick={onPrev}><ChevronLeft size={18} /> Back</button>
          <button className="h-12 px-3 rounded-xl hover:bg-white/10 flex items-center gap-1 text-sm" onClick={onBlack}><Square size={16} /> {black ? 'Show' : 'Black'}</button>
          <button className="h-12 px-3 rounded-xl hover:bg-white/10 flex items-center gap-1 text-sm" onClick={onNext}>Next <ChevronRight size={18} /></button>
          <button className="h-12 px-3 rounded-xl bg-white/15 hover:bg-white/25 flex items-center gap-1 text-sm font-semibold" onClick={onExit}><X size={16} /> Exit</button>
        </div>
      </div>
      <SlidesHint />
    </div>
  );
}
