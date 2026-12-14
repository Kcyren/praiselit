import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { goBack } from '../lib/backStack';
import { ArrowLeft, Minus, Plus, Link2, Printer } from 'lucide-react';
import { toNashville } from '@psalter/core';
import { useLibrary } from '../lib/library';
import { useSets, resolveItems } from '../lib/sets';
import { FONT_CLASS, useSettings, type ChordMode } from '../lib/settings';
import { ChordChart } from '../components/ChordChart';
import { ChordDiagramPopover } from '../components/ChordDiagram';
import { usePedalKeys, useWakeLock } from '../lib/hooks';
import { creditLine } from '../lib/credits';
import { useChurch } from '../lib/church';
import { isMessage } from '../lib/message';

/** Musician guide: the whole set as one big-font chart, song after song. No searching mid-service. */
export function GuidePage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { sets, loaded, load } = useSets();
  const byId = useLibrary((s) => s.byId);
  const settings = useSettings();
  const folder = sets.find((s) => s.id === id);
  const [mode, setMode] = useState<ChordMode>(settings.chordMode);
  const [current, setCurrent] = useState(0);
  const [chord, setChord] = useState<string | null>(null);

  useWakeLock(settings.keepAwake);
  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const resolved = useMemo(() => (folder ? resolveItems(folder.items, byId) : []), [folder, byId]);

  useEffect(() => {
    if (params.get('print') === '1' && resolved.length) {
      const t = setTimeout(() => window.print(), 600);
      return () => clearTimeout(t);
    }
  }, [params, resolved.length]);

  useEffect(() => {
    const onScroll = () => {
      let c = 0;
      document.querySelectorAll<HTMLElement>('[data-item]').forEach((el, i) => {
        if (el.getBoundingClientRect().top - 120 <= 0) c = i;
      });
      setCurrent(c);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const jump = (i: number) => document.getElementById(`item-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  usePedalKeys({
    next: () => window.scrollBy({ top: window.innerHeight * 0.8, behavior: 'smooth' }),
    prev: () => window.scrollBy({ top: -window.innerHeight * 0.8, behavior: 'smooth' }),
  });

  if (!folder) return null;
  const church = useChurch.getState().profile;

  return (
    <div className="min-h-screen pb-24">
      <div className="no-print sticky top-0 z-30 glass border-b border-line/50">
        <div className="max-w-4xl mx-auto px-2 h-14 flex items-center gap-1">
          <button className="icon-btn" onClick={() => goBack(nav, `/lineups/${id}`)} aria-label="Back"><ArrowLeft size={22} /></button>
          <div className="flex-1 font-semibold truncate">{folder.name || folder.service || 'Lineup'}</div>
          <button className="h-10 px-3 rounded-xl bg-raised text-sm font-semibold" onClick={() => setMode(mode === 'chords' ? 'nashville' : mode === 'nashville' ? 'lyrics' : 'chords')}>
            {mode === 'chords' ? 'Chords' : mode === 'nashville' ? '1·4·5' : 'Lyrics'}
          </button>
          <button className="icon-btn" aria-label="Smaller" onClick={() => settings.set({ fontSize: Math.max(12, settings.fontSize - 2) })}><Minus size={18} /></button>
          <button className="icon-btn" aria-label="Larger" onClick={() => settings.set({ fontSize: Math.min(56, settings.fontSize + 2) })}><Plus size={18} /></button>
          <button className="icon-btn hidden sm:inline-flex" aria-label="Print" onClick={() => window.print()}><Printer size={18} /></button>
        </div>
        <div className="max-w-4xl mx-auto px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
          {resolved.map((r, i) => !(isMessage(r.item) && isMessage(resolved[i - 1]?.item)) && (
            <button key={i} onClick={() => jump(i)} className={`shrink-0 h-8 px-3 rounded-full text-sm font-semibold transition ${i === current ? 'bg-accent text-accent-ink' : 'bg-raised text-muted'}`}>
              {i + 1}. {isMessage(r.item) ? 'Message' : r.song?.title ?? r.item.title}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-5 md:px-8">
        {/* Printed sheets only: church name/logo + lineup name and date. */}
        <div className="print-only items-center gap-3 border-b border-black/30 pb-2 pt-2">
          {church.logo && <img src={church.logo} alt="" className="h-10 w-auto object-contain" />}
          <div className="flex-1">
            <div className="font-semibold">{church.name || 'Psalter'}</div>
            <div className="text-sm">{folder.name}{folder.scheduledAt ? ` · ${new Date(folder.scheduledAt).toLocaleDateString()}` : ''}</div>
          </div>
        </div>
        {resolved.map((r, i) => !(isMessage(r.item) && isMessage(resolved[i - 1]?.item)) && (
          <section key={i} id={`item-${i}`} data-item={i} className="pt-8 scroll-mt-28 break-before-page">
            {isMessage(r.item) ? (
              <div className="card p-5 border-dashed">
                <div className="section-title">Message</div>
                <ul className="mt-1 space-y-1">
                  {resolved.slice(i).slice(0, Math.max(1, ((n) => (n < 0 ? resolved.length : n))(resolved.slice(i).findIndex((x) => !isMessage(x.item))))).map((x, n) => (
                    <li key={n} className={x.item.msg === 'topic' ? 'font-serif text-2xl font-semibold' : 'text-muted'}>{x.item.title || x.item.text?.split('\n')[0]}</li>
                  ))}
                </ul>
              </div>
            ) : r.item.kind === 'note' ? (
              <div className="card p-5 border-dashed">
                <div className="section-title">Service item</div>
                <div className="font-serif text-2xl font-semibold mt-1">{r.item.title}</div>
                {r.item.text && <p className="text-muted mt-1 whitespace-pre-wrap">{r.item.text}</p>}
              </div>
            ) : r.song && r.parsed ? (
              <>
                <header className="mb-5 flex items-end gap-3 flex-wrap">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-muted">{i + 1} of {resolved.length}</div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight">{r.song.title}</h2>
                    <div className="text-muted">{r.song.artist}</div>
                  </div>
                  <div className="flex gap-2 text-sm">
                    <span className="h-8 px-3 rounded-lg bg-accent/15 text-accent font-mono font-bold grid place-items-center">Key {r.key}</span>
                    {r.song.tempo && <span className="h-8 px-3 rounded-lg bg-raised grid place-items-center">{r.song.tempo} BPM</span>}
                    {r.song.capoNeeded && <span className="h-8 px-3 rounded-lg bg-raised grid place-items-center">Capo {r.song.capoFret}</span>}
                  </div>
                </header>
                {r.song.arrangement && <p className="text-sm font-mono text-muted mb-4">{r.song.arrangement.replace(/,\s*/g, ' → ')}</p>}
                <ChordChart
                  song={mode === 'nashville' ? toNashville(r.parsed) : r.parsed}
                  showChords={mode !== 'lyrics' && r.item.showChords !== false}
                  showLabels={settings.showSectionLabels}
                  fontSize={settings.fontSize}
                  fontClass={FONT_CLASS[settings.lyricFont]}
                  onChordTap={mode === 'chords' ? setChord : undefined}
                />
                <p className="text-xs text-muted mt-2">{creditLine(r.song)}</p>
              </>
            ) : null}
            {r.item.transition && (
              <div className="mt-6 flex items-center gap-2 text-accent font-semibold">
                <Link2 size={16} /> {r.item.transition}
              </div>
            )}
          </section>
        ))}
      </div>
      {chord && <ChordDiagramPopover chord={chord} onClose={() => setChord(null)} />}
    </div>
  );
}
