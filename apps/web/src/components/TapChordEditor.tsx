import { useMemo, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import { Trash2, X } from 'lucide-react';
import { keyDistance, parseKey, setChordAt, transposeChord, type ParsedSong } from '@psalter/core';

/** Chords that belong to a key (diatonic + common worship colours), spelled for that key. */
export function chordsForKey(key: string): string[] {
  const k = parseKey(key);
  const major = k?.minor ? transposeChord(key.replace(/m$/, ''), 3, undefined) : key;
  const shift = keyDistance('C', major);
  const base = ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'G7', 'Csus4', 'Gsus4', 'Dm7', 'Am7', 'Fmaj7', 'C/E', 'G/B', 'F/A', 'Cadd9', 'Bb', 'E'];
  return base.map((c) => transposeChord(c, shift, major));
}

interface Target {
  section: number;
  line: number;
  pos: number;
  current?: string;
  word: string;
}

/** Tap any word to put a chord right above it: chords live on top of the lyrics while you edit. */
export function TapChordEditor({ song, songKey, onChange }: { song: ParsedSong; songKey: string; onChange: (s: ParsedSong) => void }) {
  const [target, setTarget] = useState<Target | null>(null);
  useBackCloses(() => setTarget(null), !!target);
  const [custom, setCustom] = useState('');
  const palette = useMemo(() => chordsForKey(songKey), [songKey]);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    for (const s of song.sections) for (const l of s.lines) if (l.kind === 'lyric') l.chords.forEach((c) => seen.add(c.chord));
    return [...seen];
  }, [song]);

  const apply = (chord: string | null) => {
    if (!target) return;
    onChange(setChordAt(song, target.section, target.line, target.pos, chord));
    setTarget(null);
    setCustom('');
  };

  return (
    <div className="card p-4 md:p-6 font-serif text-lg">
      <p className="font-sans text-sm text-muted mb-4">Tap a word to add or change the chord above it.</p>
      {song.sections.map((s, si) => (
        <section key={si} className="mb-6">
          <div className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-muted mb-1">{s.label}</div>
          {s.lines.map((l, li) => {
            if (l.kind !== 'lyric') return <div key={li} className="font-sans text-sm italic text-muted">{l.kind === 'comment' ? l.text : `Key change → ${l.key}`}</div>;
            const words = [...l.text.matchAll(/\S+/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length }));
            const trailing = l.chords.filter((c) => c.pos >= l.text.length);
            return (
              <div key={li} className="flex flex-wrap items-end gap-x-[0.35em] mb-1.5">
                {words.map((w, wi) => {
                  const chord = l.chords.find((c) => c.pos >= w.start && c.pos < (words[wi + 1]?.start ?? w.end + 1));
                  const active = target && target.section === si && target.line === li && target.pos === (chord?.pos ?? w.start);
                  return (
                    <button
                      key={wi}
                      type="button"
                      onClick={() => setTarget({ section: si, line: li, pos: chord?.pos ?? w.start, current: chord?.chord, word: w.text })}
                      className={`flex flex-col items-start rounded-md px-0.5 -mx-0.5 transition ${active ? 'bg-accent/20' : 'hover:bg-raised'}`}
                    >
                      <span className={`font-sans text-[0.8em] font-bold leading-tight min-h-[1.3em] ${chord ? 'text-chord' : 'text-transparent'}`}>{chord?.chord ?? '·'}</span>
                      <span className="leading-tight">{w.text}</span>
                    </button>
                  );
                })}
                {trailing.map((c) => (
                  <button key={c.pos} type="button" onClick={() => setTarget({ section: si, line: li, pos: c.pos, current: c.chord, word: '(end)' })} className="flex flex-col items-start rounded-md hover:bg-raised">
                    <span className="font-sans text-[0.8em] font-bold leading-tight text-chord">{c.chord}</span>
                    <span className="leading-tight">&nbsp;</span>
                  </button>
                ))}
              </div>
            );
          })}
        </section>
      ))}

      {target && (
        <div className="fixed inset-0 z-50 bg-black/40 grid place-items-end sm:place-items-center font-sans" onClick={() => setTarget(null)}>
          <div className="card w-full sm:max-w-md rounded-b-none sm:rounded-2xl p-4 safe-bottom" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Choose chord">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-sm text-muted">Chord above</div>
                <div className="font-serif text-xl">“{target.word}”</div>
              </div>
              <button className="icon-btn" onClick={() => setTarget(null)} aria-label="Close"><X size={20} /></button>
            </div>
            {recent.length > 0 && (
              <>
                <div className="section-title mb-1.5">Used in this song</div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {recent.map((c) => <ChordChip key={c} chord={c} active={c === target.current} onClick={() => apply(c)} />)}
                </div>
              </>
            )}
            <div className="section-title mb-1.5">In the key of {songKey}</div>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {palette.map((c) => <ChordChip key={c} chord={c} active={c === target.current} onClick={() => apply(c)} />)}
            </div>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (custom.trim()) apply(custom.trim()); }}>
              <input className="input h-11 font-mono" placeholder="Other chord, e.g. F#m7" value={custom} onChange={(e) => setCustom(e.target.value)} />
              <button className="btn-primary h-11" disabled={!custom.trim()}>Set</button>
            </form>
            {target.current && (
              <button className="btn-ghost w-full mt-2 text-danger" onClick={() => apply(null)}><Trash2 size={16} /> Remove {target.current}</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ChordChip({ chord, active, onClick }: { chord: string; active?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`h-10 min-w-[3rem] px-3 rounded-xl font-mono font-bold transition ${active ? 'bg-accent text-accent-ink' : 'bg-raised text-chord hover:bg-line/60'}`}>
      {chord}
    </button>
  );
}
