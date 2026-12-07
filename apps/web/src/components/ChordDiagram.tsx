import { useMemo, useState } from 'react';
import { useBackCloses } from '../lib/backStack';
import { X, ChevronLeft, ChevronRight, Minus, Plus, Info } from 'lucide-react';
import {
  GUITAR_STRINGS, bassPositions, guitarVoicings, noteName, spellChord, transposeChord, type NamedVoicing,
} from '@psalter/core';
import { Segmented } from './ui';

type Inst = 'guitar' | 'bass' | 'piano';

// ------------------------------------------------------------------ guitar

function GuitarDiagram({ v }: { v: NamedVoicing }) {
  const frets = 5;
  const W = 210, H = 236, x0 = 40, y0 = 46, sx = 26, sy = 30;
  const top = v.baseFret <= 1 ? 1 : v.baseFret;
  const row = (f: number) => f - top + 1; // 1-based row in the 5-fret window
  const barreStrings = v.barre ? v.frets.map((f, i) => (f === v.barre ? i : -1)).filter((i) => i >= 0) : [];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-52 h-auto" role="img" aria-label="Guitar chord diagram">
      {top <= 1 ? (
        <rect x={x0 - 2} y={y0 - 6} width={sx * 5 + 4} height={6} rx={2} className="fill-ink" />
      ) : (
        <text x={x0 - 10} y={y0 + sy / 2 + 5} textAnchor="end" className="fill-accent text-[0.8125rem] font-bold">{top}fr</text>
      )}
      {Array.from({ length: frets + 1 }, (_, i) => (
        <line key={`f${i}`} x1={x0} x2={x0 + sx * 5} y1={y0 + i * sy} y2={y0 + i * sy} className="stroke-line" strokeWidth={1.6} />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={`s${i}`} x1={x0 + i * sx} x2={x0 + i * sx} y1={y0} y2={y0 + frets * sy} className="stroke-muted" strokeWidth={2.4 - i * 0.3} />
      ))}
      {barreStrings.length >= 2 && (
        <rect x={x0 + barreStrings[0]! * sx - 9} y={y0 + (row(v.barre!) - 0.5) * sy - 9} width={(barreStrings[barreStrings.length - 1]! - barreStrings[0]!) * sx + 18} height={18} rx={9} className="fill-accent" />
      )}
      {v.frets.map((f, i) => {
        const x = x0 + i * sx;
        if (f === -1) return <text key={i} x={x} y={y0 - 14} textAnchor="middle" className="fill-muted text-[0.875rem] font-bold">×</text>;
        if (f === 0) return <circle key={i} cx={x} cy={y0 - 18} r={6} className="stroke-ink fill-none" strokeWidth={1.8} />;
        if (barreStrings.length >= 2 && f === v.barre) return null;
        return <circle key={i} cx={x} cy={y0 + (row(f) - 0.5) * sy} r={9.5} className="fill-accent" />;
      })}
      {/* string names under the diagram */}
      {GUITAR_STRINGS.map((s, i) => (
        <text key={i} x={x0 + i * sx} y={y0 + frets * sy + 22} textAnchor="middle" className={`text-[0.8125rem] font-bold ${i === 0 || i === 5 ? 'fill-accent' : 'fill-muted'}`}>{s.name}</text>
      ))}
      <text x={x0} y={y0 + frets * sy + 38} textAnchor="middle" className="fill-muted text-[0.5625rem]">low</text>
      <text x={x0 + 5 * sx} y={y0 + frets * sy + 38} textAnchor="middle" className="fill-muted text-[0.5625rem]">high</text>
    </svg>
  );
}

// ------------------------------------------------------------------ bass

function BassDiagram({ chord }: { chord: string }) {
  const b = bassPositions(chord);
  if (!b) return null;
  // Show a 5-fret window around the easy pattern.
  const start = Math.max(1, Math.min(...b.pattern.map((p) => p.fret)) - 1);
  const frets = 5;
  const W = 170, H = 236, x0 = 40, y0 = 46, sx = 30, sy = 30;
  const names = ['E', 'A', 'D', 'G'];
  const inWindow = (f: number) => f >= start && f < start + frets;
  const patternKey = new Set(b.pattern.map((p) => `${p.string}:${p.fret}`));
  const extraRoots = b.roots.filter((r) => inWindow(r.fret) && r.fret > 0 && !patternKey.has(`${r.string}:${r.fret}`));
  const openRoots = b.roots.filter((r) => r.fret === 0);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-44 h-auto" role="img" aria-label="Bass diagram">
        <text x={x0 - 10} y={y0 + sy / 2 + 5} textAnchor="end" className="fill-accent text-[0.8125rem] font-bold">{start}fr</text>
        {Array.from({ length: frets + 1 }, (_, i) => (
          <line key={i} x1={x0} x2={x0 + sx * 3} y1={y0 + i * sy} y2={y0 + i * sy} className="stroke-line" strokeWidth={1.6} />
        ))}
        {names.map((_, i) => <line key={i} x1={x0 + i * sx} x2={x0 + i * sx} y1={y0} y2={y0 + frets * sy} className="stroke-muted" strokeWidth={3.2 - i * 0.5} />)}
        {openRoots.map((r) => <circle key={`o${r.string}`} cx={x0 + r.string * sx} cy={y0 - 16} r={6} className="stroke-accent fill-none" strokeWidth={2} />)}
        {extraRoots.map((r) => (
          <g key={`x${r.string}${r.fret}`}>
            <circle cx={x0 + r.string * sx} cy={y0 + (r.fret - start + 0.5) * sy} r={10} className="fill-accent/30 stroke-accent" strokeWidth={1.5} />
            <text x={x0 + r.string * sx} y={y0 + (r.fret - start + 0.5) * sy + 4} textAnchor="middle" className="fill-ink text-[0.625rem] font-bold">R</text>
          </g>
        ))}
        {b.pattern.filter((p) => inWindow(p.fret)).map((p) => (
          <g key={`p${p.string}${p.fret}`}>
            <circle cx={x0 + p.string * sx} cy={y0 + (p.fret - start + 0.5) * sy} r={11} className={p.role === 'R' ? 'fill-accent' : 'fill-worship'} />
            <text x={x0 + p.string * sx} y={y0 + (p.fret - start + 0.5) * sy + 4} textAnchor="middle" className="fill-white text-[0.6875rem] font-bold">{p.role === '8' ? '8va' : p.role}</text>
          </g>
        ))}
        {names.map((n, i) => (
          <text key={n} x={x0 + i * sx} y={y0 + frets * sy + 22} textAnchor="middle" className={`text-[0.8125rem] font-bold ${i === 0 ? 'fill-accent' : 'fill-muted'}`}>{n}</text>
        ))}
        <text x={x0} y={y0 + frets * sy + 38} textAnchor="middle" className="fill-muted text-[0.5625rem]">low</text>
      </svg>
      <p className="text-sm text-center">Play <b className="text-accent">{b.root}</b> (the root{chord.includes('/') ? ' from the slash chord' : ''})</p>
      <div className="flex gap-3 text-xs text-muted mt-1">
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-accent" /> R = root</span>
        <span className="flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-worship" /> 5 / 8va = fifth, octave</span>
      </div>
      <p className="text-xs text-muted mt-1 text-center">
        {b.root} on each string: {['E', 'A', 'D', 'G'].map((n, s) => `${n} fret ${b.roots.filter((r) => r.string === s).map((r) => r.fret).join(' & ')}`).join(' · ')}
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ piano

function Piano({ chord }: { chord: string }) {
  const s = spellChord(chord);
  if (!s) return null;
  const start = s.notes[0]!;
  const lit = new Set<number>([start]);
  let prev = start;
  for (const n of s.notes.slice(1)) {
    let abs = n;
    while (abs <= prev) abs += 12;
    lit.add(abs);
    prev = abs;
  }
  const WHITE = [0, 2, 4, 5, 7, 9, 11];
  const whites: number[] = [];
  for (let o = 0; o < 2; o++) for (const w of WHITE) whites.push(w + o * 12);
  const ww = 16, wh = 80;
  const blackX = (n: number) => whites.indexOf(n - 1) * ww + ww - 5;
  return (
    <div className="flex flex-col items-center">
      <svg viewBox={`0 0 ${whites.length * ww} ${wh}`} className="w-72 h-auto" role="img" aria-label="Piano diagram">
        {whites.map((n, i) => <rect key={n} x={i * ww} y={0} width={ww - 1} height={wh} rx={2} className={lit.has(n) ? 'fill-accent' : 'fill-[#f6f1e7] stroke-[#d8cfbd]'} />)}
        {Array.from({ length: 24 }, (_, n) => n).filter((n) => !WHITE.includes(n % 12)).map((n) => (
          <rect key={n} x={blackX(n)} y={0} width={10} height={wh * 0.6} rx={1.5} className={lit.has(n) ? 'fill-accent stroke-[#111]' : 'fill-[#1a1a1a]'} strokeWidth={1} />
        ))}
      </svg>
      <p className="text-sm text-muted mt-2 font-mono">{s.notes.map((n) => noteName(n, chord.includes('b'))).join(' · ')}</p>
    </div>
  );
}

// ------------------------------------------------------------------ popover

export function ChordDiagramPopover({ chord, onClose, capo: songCapo = 0 }: { chord: string; onClose: () => void; capo?: number }) {
  const [inst, setInst] = useState<Inst>(() => (localStorage.getItem('psalter-diagram-inst') as Inst) ?? 'guitar');
  const [capo, setCapo] = useState(songCapo);
  const [vi, setVi] = useState(0);
  const [help, setHelp] = useState(false);
  // With a capo, the guitarist plays a different shape that sounds like `chord`.
  const shape = capo > 0 ? transposeChord(chord, -capo) : chord;
  const voicings = useMemo(() => guitarVoicings(shape), [shape]);
  const v = voicings[Math.min(vi, voicings.length - 1)];
  const simplified = spellChord(chord)?.simplified;
  const pick = (i: Inst) => {
    setInst(i);
    localStorage.setItem('psalter-diagram-inst', i);
  };

  useBackCloses(onClose);
  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center bg-black/50 no-print" onClick={onClose}>
      <div className="card w-full sm:w-[400px] rounded-b-none sm:rounded-2xl p-5 safe-bottom max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Chord ${chord}`}>
        <div className="flex items-start justify-between mb-3">
          <div>
            <div className="font-mono text-4xl font-bold text-chord leading-none">{chord}</div>
            {inst === 'guitar' && capo > 0 && (
              <div className="text-sm mt-1.5">Capo {capo} → play the <b className="font-mono text-accent">{shape}</b> shape</div>
            )}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>

        <div className="flex justify-center mb-4">
          <Segmented value={inst} onChange={pick} size="sm" options={[{ value: 'guitar', label: 'Guitar' }, { value: 'bass', label: 'Bass' }, { value: 'piano', label: 'Piano' }]} />
        </div>

        {inst === 'guitar' && (
          <>
            {/* Capo */}
            <div className="flex items-center justify-between rounded-xl bg-raised px-3 h-11 mb-3">
              <span className="text-sm font-medium">Capo</span>
              <div className="flex items-center">
                <button className="h-9 w-9 grid place-items-center text-muted hover:text-ink" onClick={() => { setCapo((c) => Math.max(0, c - 1)); setVi(0); }} aria-label="Capo down"><Minus size={15} /></button>
                <span className="w-20 text-center text-sm font-semibold">{capo === 0 ? 'None' : `Fret ${capo}`}</span>
                <button className="h-9 w-9 grid place-items-center text-muted hover:text-ink" onClick={() => { setCapo((c) => Math.min(9, c + 1)); setVi(0); }} aria-label="Capo up"><Plus size={15} /></button>
              </div>
            </div>

            {v ? (
              <>
                {/* Voicing picker */}
                <div className="flex items-center justify-between">
                  <button className="icon-btn" disabled={vi === 0} onClick={() => setVi((x) => x - 1)} aria-label="Previous shape"><ChevronLeft size={20} /></button>
                  <div className="text-center">
                    <div className="font-semibold text-sm">{v.label}</div>
                    <div className="text-xs text-muted">Shape {Math.min(vi, voicings.length - 1) + 1} of {voicings.length}{v.position > 0 ? ` · around fret ${v.position}` : ''}</div>
                  </div>
                  <button className="icon-btn" disabled={vi >= voicings.length - 1} onClick={() => setVi((x) => x + 1)} aria-label="Next shape"><ChevronRight size={20} /></button>
                </div>
                <div className="flex justify-center mt-1"><GuitarDiagram v={v} /></div>
                {capo > 0 && <p className="text-xs text-center text-muted -mt-1 mb-1">Fret numbers count from the capo (capo = fret 0).</p>}
                <div className="flex justify-center gap-1.5 mt-1">
                  {voicings.map((_, i) => <button key={i} onClick={() => setVi(i)} className={`h-2 rounded-full transition-all ${i === vi ? 'w-6 bg-accent' : 'w-2 bg-line'}`} aria-label={`Shape ${i + 1}`} />)}
                </div>
              </>
            ) : (
              <p className="text-muted text-sm text-center py-8">No diagram for this chord yet.</p>
            )}

            <button className="mt-4 w-full flex items-center gap-2 text-sm text-muted hover:text-ink" onClick={() => setHelp((h) => !h)}>
              <Info size={15} /> How to read this diagram
            </button>
            {help && (
              <div className="mt-2 rounded-xl bg-raised p-3 text-sm space-y-1.5">
                <p>Imagine the guitar standing up, facing you. The lines going down are the <b>6 strings</b>:</p>
                <ul className="space-y-0.5 text-[0.8125rem]">
                  {GUITAR_STRINGS.map((s) => <li key={s.long}><b className="font-mono inline-block w-4">{s.name}</b> {s.long}</li>)}
                </ul>
                <p>The <b>low E</b> is the thickest string, nearest your face when you hold the guitar. The <b>high e</b> is the thinnest, nearest the floor.</p>
                <p><b>●</b> press here · <b>○</b> play open · <b>×</b> don't play · a long bar = <b>barre</b> (one finger across) · <b>3fr</b> = start at fret 3.</p>
              </div>
            )}
          </>
        )}
        {inst === 'bass' && <BassDiagram chord={chord} />}
        {inst === 'piano' && <div className="flex justify-center"><Piano chord={chord} /></div>}
        {simplified && <p className="text-xs text-muted text-center mt-2">Showing a simplified shape for this chord.</p>}
      </div>
    </div>
  );
}
