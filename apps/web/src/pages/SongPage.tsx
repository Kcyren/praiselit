import { useEffect, useMemo, useState } from 'react';
import { goBack, useBackCloses } from '../lib/backStack';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Heart, Minus, Plus, Pause, Play, MoreHorizontal, Printer, Pencil, Youtube, Music2,
  Guitar, Gauge, Copy, Trash2, X, ExternalLink, Columns2, Share2,
} from 'lucide-react';
import {
  capoOptions, parseChordPro, resolveArrangement, toNashville, transposeKey, transposeSong, youtubeId,
  youtubeWatchUrl, hasChords,
} from '@psalter/core';
import { useLibrary } from '../lib/library';
import { FONT_CLASS, useSettings, type ChordMode } from '../lib/settings';
import { useUserData } from '../lib/userdata';
import { ChordChart } from '../components/ChordChart';
import { ChordDiagramPopover } from '../components/ChordDiagram';
import { KeyButton, KeyGrid } from '../components/KeySheet';
import { Segmented, TypeBadge } from '../components/ui';
import { scrollToSection, useActiveSection, useAutoScroll, usePedalKeys, useWakeLock } from '../lib/hooks';
import { creditLine } from '../lib/credits';
import { ShareSetSheet } from '../components/ShareSet';
import { Tip } from '../components/Tip';

export function SongPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const song = useLibrary((s) => s.byId.get(id));
  const ready = useLibrary((s) => s.ready);
  const removeMine = useLibrary((s) => s.removeMine);
  const settings = useSettings();
  const [keyOpen, setKeyOpen] = useState(false);
  const transpose = settings.songPrefs[id]?.transpose ?? 0;
  const { favorites, toggleFavorite, recordOpen } = useUserData();
  const [mode, setMode] = useState<ChordMode>(settings.chordMode);
  const [scrolling, setScrolling] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [chord, setChord] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [video, setVideo] = useState(false);
  const [columns, setColumns] = useState<1 | 2>(1);
  const [sharing, setSharing] = useState(false);
  const [playAlong, setPlayAlong] = useState(false);
  const [followAudio, setFollowAudio] = useState(true);

  useEffect(() => {
    if (song) void recordOpen(song.id);
    window.scrollTo(0, 0);
  }, [song?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useWakeLock(settings.keepAwake);

  const parsed = useMemo(() => {
    if (!song) return null;
    const p = parseChordPro(song.body);
    p.meta.key ??= song.key;
    p.meta.arrangement ??= song.arrangement;
    return p;
  }, [song]);

  const display = useMemo(() => {
    if (!parsed) return null;
    const t = transposeSong(parsed, transpose);
    return mode === 'nashville' ? toNashville(t) : t;
  }, [parsed, transpose, mode]);

  const steps = useMemo(() => (parsed ? resolveArrangement(parsed) : []), [parsed]);
  const active = useActiveSection(display?.sections.length ?? 0);

  // BPM auto-scroll: one lyric line per `beatsPerLine` beats.
  const lineHeight = settings.fontSize * (mode === 'lyrics' ? 1.6 : 2.7);
  const bpm = song?.tempo ?? 80;
  const pxPerSecond = ((lineHeight * bpm) / (settings.beatsPerLine * 60)) * speed;
  useAutoScroll(scrolling, pxPerSecond, () => setScrolling(false));

  const sectionCount = display?.sections.length ?? 0;
  usePedalKeys({
    next: () => scrollToSection(Math.min(active + 1, sectionCount - 1)),
    prev: () => scrollToSection(Math.max(active - 1, 0)),
    toggle: () => setScrolling((s) => !s),
  });

  if (!ready) return null;
  if (!song || !parsed || !display)
    return (
      <div className="p-8 text-center">
        <p className="text-muted">Song not found.</p>
        <Link to="/library" className="btn-soft mt-4">Back to library</Link>
      </div>
    );

  const currentKey = transposeKey(song.key, transpose);
  const capos = capoOptions(currentKey).filter((c) => c.capo > 0).slice(0, 3);
  const pickKey = (v: number) => { setT(v); setKeyOpen(false); };
  const setT = (v: number) => settings.setSongPref(song.id, { transpose: ((v % 12) + 18) % 12 - 6 });
  const songHasChords = hasChords(parsed);
  const showChords = mode !== 'lyrics' && songHasChords;
  const yt = youtubeId(song.youtubeUrl);
  const fav = favorites.has(song.id);

  // Unique sections, in written order, for the quick-jump bar.
  const jump = display.sections.map((s, i) => ({ code: s.code, i }));

  return (
    <div className="min-h-screen pb-44">
      {/* Top bar */}
      <div className="no-print sticky top-0 z-30 glass border-b border-line/40">
        <div className="max-w-4xl mx-auto px-2 md:px-6 h-14 flex items-center gap-1">
          <button className="icon-btn" aria-label="Back" onClick={() => goBack(nav, '/library')}>
            <ArrowLeft size={22} />
          </button>
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate leading-tight">{song.title}</div>
            <div className="text-xs text-muted truncate">{song.artist}</div>
          </div>
          {song.audioUrl && (
            <button
              className={`h-10 px-3 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition ${playAlong ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line/60'}`}
              aria-label="Play along with piano" title="Play along with a piano recording"
              onClick={() => setPlayAlong((v) => !v)}
            >
              <Music2 size={16} /> <span className="hidden sm:inline">Play along</span>
            </button>
          )}
          {yt && (
            <button className={`flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition ${video ? 'text-accent' : ''}`} aria-label="Play with video" onClick={() => setVideo((v) => !v)}>
              <Youtube size={20} /><span className="text-[0.625rem] font-medium leading-none">Video</span>
            </button>
          )}
          <button className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label={fav ? 'Remove favorite' : 'Add favorite'} onClick={() => toggleFavorite(song.id)}>
            <Heart size={19} className={fav ? 'fill-accent text-accent' : ''} /><span className="text-[0.625rem] font-medium leading-none">Favorite</span>
          </button>
          <button className="flex flex-col items-center justify-center gap-0.5 min-w-[2.75rem] h-12 px-1.5 rounded-xl text-muted hover:text-ink hover:bg-raised transition" aria-label="More" onClick={() => setMenu(true)}>
            <MoreHorizontal size={20} /><span className="text-[0.625rem] font-medium leading-none">More</span>
          </button>
        </div>
        {/* Arrangement roadmap */}
        {song.arrangement && (
          <div className="max-w-4xl mx-auto px-4 md:px-8 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {steps.map((s, i) => (
              <button
                key={i}
                onClick={() => scrollToSection(s.sectionIndex)}
                className={`shrink-0 h-7 px-2.5 rounded-lg text-xs font-semibold transition ${
                  s.sectionIndex === active ? 'bg-accent text-accent-ink' : 'bg-raised text-muted hover:text-ink'
                }`}
              >
                {s.code}
                {s.repeat > 1 && <span className="opacity-70"> ×{s.repeat}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Play along: a piano recording (streams from its source; needs internet). Lyrics scroll with it if wanted. */}
      {playAlong && song.audioUrl && (
        <div className="no-print sticky top-14 z-20 glass border-b border-line/40">
          <div className="max-w-4xl mx-auto px-4 md:px-8 py-2.5 flex items-center gap-3 flex-wrap">
            <audio
              src={song.audioUrl}
              controls
              autoPlay
              preload="none"
              className="h-10 flex-1 min-w-[220px]"
              onPlay={() => followAudio && setScrolling(true)}
              onPause={() => setScrolling(false)}
              onEnded={() => setScrolling(false)}
            />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent))]" checked={followAudio} onChange={(e) => setFollowAudio(e.target.checked)} />
              Scroll lyrics with the music
            </label>
            <span className="text-xs text-muted w-full">Piano accompaniment from The Open Hymnal Project (free to use). Needs internet.</span>
          </div>
        </div>
      )}

      {/* YouTube: official upload, always a visible player (YouTube terms). */}
      {video && yt && (
        <div className="no-print sticky top-14 z-20 glass border-b border-line/40">
          <div className="max-w-4xl mx-auto px-4 md:px-8 py-3 flex gap-3 items-start">
            <div className="w-56 sm:w-72 aspect-video rounded-xl overflow-hidden bg-black shrink-0">
              <iframe
                className="w-full h-full"
                src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`}
                title={`${song.title}: YouTube`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
            <div className="text-sm space-y-2 min-w-0">
              <p className="text-muted">Playing the official video. Scroll along, or tap <b>Auto-scroll</b>.</p>
              <a className="btn-soft h-9 text-sm" href={youtubeWatchUrl(yt)} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> Watch on YouTube
              </a>
            </div>
            <button className="icon-btn ml-auto" aria-label="Close video" onClick={() => setVideo(false)}>
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <article className="max-w-4xl mx-auto px-5 md:px-8 pt-6">
        {/* Song header */}
        <header className="mb-8">
          <div className="flex items-center gap-2 mb-2">
            <TypeBadge type={song.type} />
            {song.source === 'mine' && <span className="pill bg-accent/15 text-accent">My version</span>}
            {song.variantName && <span className="pill bg-raised text-muted">{song.variantName}</span>}
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl md:text-4xl font-semibold leading-tight">{song.title}</h1>
          <p className="text-muted mt-1">{song.artist}</p>
          <div className="flex flex-wrap gap-2 mt-4 text-sm">
            <Meta label="Key">
              <span className="font-mono font-semibold">{currentKey}</span>
              {transpose !== 0 && <span className="text-muted"> (orig. {song.key})</span>}
            </Meta>
            {song.tempo && <Meta label="BPM">{song.tempo}</Meta>}
            {song.timeSig && <Meta label="Time">{song.timeSig}</Meta>}
            {song.capoNeeded && <Meta label="Capo">Fret {song.capoFret ?? '?'}</Meta>}
            {song.strumming && <Meta label="Strum"><span className="font-mono">{song.strumming.replace(/D/g, '↓').replace(/U/g, '↑')}</span></Meta>}
            {!!song.instruments?.length && <Meta label="For">{song.instruments.join(', ')}</Meta>}
          </div>
          {showChords && mode === 'chords' && capos.length > 0 && (
            <p className="no-print text-sm text-muted mt-3">
              <Guitar size={15} className="inline -mt-0.5 mr-1.5" />Easier on guitar:{' '}
              {capos.map((c, i) => (
                <span key={c.capo}>
                  {i > 0 && ' · '}capo {c.capo}, play <b className="text-ink font-mono">{c.shapeKey}</b> shapes
                </span>
              ))}
            </p>
          )}
        </header>

        {!songHasChords && (
          <div className="no-print card p-4 mb-6 flex items-center gap-3">
            <div className="h-10 w-10 icon-tile shrink-0"><Guitar size={18} /></div>
            <div className="flex-1 min-w-0 text-sm">
              <div className="font-semibold">Lyrics only. No chords yet.</div>
              <div className="text-muted">Musicians can add chords by tapping the words. It saves a copy on your device.</div>
            </div>
            <button className="btn-primary h-10 text-sm shrink-0" onClick={() => nav(`/song/${song.id}/edit?tab=tap`)}>Add chords</button>
          </div>
        )}
        <Tip id="song-controls" title="Make this song yours" className="mb-6">
          Use <b>− key +</b> to transpose, <b>Chords / 1·4·5 / Lyrics</b> to change the view, and <b>▶</b> to auto-scroll.
          <b> Tap a chord</b> to see how to play it. The round buttons at the bottom jump to a section.
        </Tip>

        <ChordChart
          song={display}
          showChords={showChords}
          showLabels={settings.showSectionLabels}
          fontSize={settings.fontSize}
          fontClass={FONT_CLASS[settings.lyricFont]}
          columns={columns}
          activeSection={scrolling ? active : undefined}
          onChordTap={mode === 'chords' ? setChord : undefined}
        />

        <footer className="mt-12 pt-6 border-t border-line/50 text-sm text-muted space-y-1">
          <p>{creditLine(song)}</p>
          {song.credits && (
            <ul className="text-xs space-y-0.5 pt-1">
              {song.credits.split('|').map((c) => c.trim()).filter(Boolean).map((c) => <li key={c}>{c}</li>)}
            </ul>
          )}
          {song.scripture?.length ? <p>Scripture: {song.scripture.join(' · ')}</p> : null}
          {song.themes?.length ? <p>Themes: {song.themes.join(', ')}</p> : null}
          <p className="pt-2">
            All songs remain the property of their respective authors and publishers.{' '}
            <Link to="/credits" className="underline hover:text-ink">Credits & copyright</Link>
          </p>
        </footer>
      </article>

      {/* Quick-jump section bar + control dock */}
      <div className="no-print fixed bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 safe-bottom">
        <div className="max-w-4xl mx-auto px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
          {jump.map((j) => (
            <button
              key={j.i}
              onClick={() => scrollToSection(j.i)}
              className={`shrink-0 h-9 min-w-[2.75rem] px-3 rounded-full text-sm font-bold shadow-card border transition ${
                j.i === active ? 'bg-accent text-accent-ink border-accent' : 'glass border-line text-ink'
              }`}
            >
              {j.code}
            </button>
          ))}
        </div>
        <div className="glass-bar border-t border-line/60 shadow-dock">
          <div className="max-w-4xl mx-auto px-2 py-2 flex items-center justify-between sm:justify-start gap-1 overflow-x-auto no-scrollbar">
            {/* Transpose */}
            <div className="flex items-center rounded-xl bg-raised shrink-0">
              <button className="icon-btn" aria-label="Transpose down" onClick={() => setT(transpose - 1)}>
                <Minus size={18} />
              </button>
              <div className="min-w-[3.25rem] text-center">
                <KeyButton label={currentKey} onClick={() => setKeyOpen(true)} />
                {transpose !== 0 && <div className="text-[0.625rem] text-muted -mt-0.5">{transpose > 0 ? '+' : ''}{transpose}</div>}
              </div>
              <button className="icon-btn" aria-label="Transpose up" onClick={() => setT(transpose + 1)}>
                <Plus size={18} />
              </button>
            </div>

            {/* A lyrics-only song: say so plainly and offer to add chords. */}
            {!songHasChords && (
              <button
                className="shrink-0 h-11 px-3 rounded-xl bg-raised text-sm font-semibold flex items-center gap-1.5"
                onClick={() => nav(`/song/${song.id}/edit?tab=tap`)}
                title="This song has lyrics only. Tap to add chords."
              >
                <span className="text-muted font-normal">No chords yet ·</span> <span className="text-accent">Add</span>
              </button>
            )}
            {/* Phones: one compact button cycling the view mode */}
            <button
              className={`${songHasChords ? 'sm:hidden' : 'hidden'} shrink-0 h-11 px-3 rounded-xl bg-raised font-semibold text-sm min-w-[4.5rem]`}
              onClick={() => setMode(mode === 'chords' ? 'nashville' : mode === 'nashville' ? 'lyrics' : 'chords')}
              aria-label="Change view: chords, numbers or lyrics"
            >
              {mode === 'chords' ? 'Chords' : mode === 'nashville' ? '1·4·5' : 'Lyrics'}
            </button>
            <div className={`shrink-0 ${songHasChords ? 'hidden sm:block' : 'hidden'}`}>
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'chords', label: 'Chords' },
                  { value: 'nashville', label: '1·4·5' },
                  { value: 'lyrics', label: 'Lyrics' },
                ]}
              />
            </div>

            {/* Auto-scroll */}
            <div className="flex items-center rounded-xl bg-raised shrink-0">
              <button
                className={`icon-btn ${scrolling ? 'text-accent' : ''}`}
                aria-label={scrolling ? 'Pause auto-scroll' : 'Start auto-scroll'}
                onClick={() => setScrolling((s) => !s)}
                title={`Auto-scroll at ${bpm} BPM (Space)`}
              >
                {scrolling ? <Pause size={20} /> : <Play size={20} />}
              </button>
              {scrolling && (
                <>
                  <button className="h-11 w-8 text-muted hover:text-ink" onClick={() => setSpeed((s) => Math.max(0.25, s - 0.1))} aria-label="Slower">
                    <Minus size={14} className="mx-auto" />
                  </button>
                  <span className="text-xs font-mono w-9 text-center">{speed.toFixed(1)}×</span>
                  <button className="h-11 w-8 text-muted hover:text-ink" onClick={() => setSpeed((s) => Math.min(3, s + 0.1))} aria-label="Faster">
                    <Plus size={14} className="mx-auto" />
                  </button>
                </>
              )}
            </div>

            {/* Font size */}
            <div className="flex items-center rounded-xl bg-raised shrink-0">
              <button className="icon-btn text-sm font-semibold" aria-label="Smaller text" onClick={() => settings.set({ fontSize: Math.max(12, settings.fontSize - 2) })}>
                A−
              </button>
              <button className="icon-btn text-lg font-semibold" aria-label="Larger text" onClick={() => settings.set({ fontSize: Math.min(56, settings.fontSize + 2) })}>
                A+
              </button>
            </div>
            <button
              className={`icon-btn shrink-0 hidden md:inline-flex ${columns === 2 ? 'text-accent' : ''}`}
              aria-label="Two-column view"
              title="2-column compact view"
              onClick={() => setColumns((c) => (c === 1 ? 2 : 1))}
            >
              <Columns2 size={20} />
            </button>
          </div>
        </div>
      </div>

      {chord && <ChordDiagramPopover chord={chord} capo={song.capoNeeded ? song.capoFret ?? 0 : 0} onClose={() => setChord(null)} />}
      {sharing && <ShareSetSheet song={song} onClose={() => setSharing(false)} />}

      {keyOpen && (
        <Sheet title="Choose a key" onClose={() => setKeyOpen(false)}>
          <div className="px-3 pb-2 space-y-2">
            <KeyGrid songKey={song.key} now={transpose} value={transpose} onPick={pickKey} />
            <p className="text-xs text-muted">Only for you, on this device. To change the key for the band, tap the key in the lineup.</p>
          </div>
        </Sheet>
      )}

      {menu && (
        <Sheet onClose={() => setMenu(false)} title={song.title}>
          <MenuItem icon={<Pencil size={18} />} label={song.source === 'mine' ? 'Edit my version' : 'Edit (saves a copy to My Songs)'} onClick={() => nav(`/song/${song.id}/edit`)} />
          <MenuItem icon={<Copy size={18} />} label="New chord version (same lyrics)" onClick={() => nav(`/song/${song.id}/edit?variant=1`)} />
          <MenuItem icon={<Printer size={18} />} label="Print / Save as PDF" onClick={() => { setMenu(false); setTimeout(() => window.print(), 50); }} />
          <MenuItem icon={<Gauge size={18} />} label={`Metronome at ${bpm} BPM`} onClick={() => nav(`/studio?bpm=${bpm}&sig=${encodeURIComponent(song.timeSig ?? '4/4')}`)} />
          {yt && <MenuItem icon={<Youtube size={18} />} label="Open on YouTube" onClick={() => window.open(youtubeWatchUrl(yt), '_blank')} />}
          <MenuItem icon={<Music2 size={18} />} label="Add to a lineup" onClick={() => nav(`/lineups?add=${song.id}`)} />
          <MenuItem icon={<Share2 size={18} />} label="Share this song (QR / file, works offline)" onClick={() => { setMenu(false); setSharing(true); }} />
          {song.source === 'mine' && (
            <MenuItem
              icon={<Trash2 size={18} />}
              label="Delete my version"
              danger
              onClick={async () => {
                await removeMine(song.id);
                nav(song.forkedFrom ? `/song/${song.forkedFrom}` : '/library', { replace: true });
              }}
            />
          )}
        </Sheet>
      )}
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-raised">
      <span className="text-muted text-xs uppercase tracking-wider">{label}</span>
      <span>{children}</span>
    </span>
  );
}

export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: React.ReactNode }) {
  useBackCloses(onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-end sm:place-items-center no-print" onClick={onClose}>
      <div className="card w-full sm:max-w-md rounded-b-none sm:rounded-2xl p-2 safe-bottom max-h-[92vh] overflow-y-auto overscroll-contain" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        {title && <div className="px-4 pt-3 pb-2 font-semibold text-lg truncate">{title}</div>}
        {children}
        <button className="btn-ghost w-full mt-1 text-muted" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

export function MenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center gap-3 h-12 px-4 rounded-xl hover:bg-raised text-left ${danger ? 'text-danger' : ''}`}>
      <span className={danger ? '' : 'text-muted'}>{icon}</span>
      {label}
    </button>
  );
}
