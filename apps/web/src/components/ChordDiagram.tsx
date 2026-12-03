import { useState } from 'react';
import { X } from 'lucide-react';
import { guitarVoicing, noteName, spellChord } from '@psalter/core';
import { Segmented } from './ui';

function Guitar({ chord }: { chord: string }) {
  const v = guitarVoicing(chord);
  if (!v) return <p className="text-muted text-sm">No diagram for this chord yet.</p>;
  const frets = 5;
  const W = 150, H = 170, x0 = 25, y0 = 30, sx = 20, sy = 26;
  const pos = (f: number) => (v.baseFret > 1 ? f - v.baseFret + 1 : f);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-44 h-auto" role="img" aria-label={`Guitar diagram for ${chord}`}>
      {/* nut or base fret label */}
      {v.baseFret <= 1 ? (
        <rect x={x0} y={y0 - 4} width={sx * 5} height={4} rx={1} className="fill-ink" />
      ) : (
        <text x={x0 - 8} y={y0 + sy / 2 + 4} textAnchor="end" className="fill-muted text-[11px] font-semibold">
          {v.baseFret}fr
        </text>
      )}
      {Array.from({ length: frets + 1 }, (_, i) => (
        <line key={`f${i}`} x1={x0} x2={x0 + sx * 5} y1={y0 + i * sy} y2={y0 + i * sy} className="stroke-line" strokeWidth={1.5} />
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={`s${i}`} x1={x0 + i * sx} x2={x0 + i * sx} y1={y0} y2={y0 + frets * sy} className="stroke-muted" strokeWidth={1.2} />
      ))}
      {v.barre && v.baseFret > 0 && (() => {
        const strings = v.frets.map((f, i) => (f === v.barre ? i : -1)).filter((i) => i >= 0);
        if (strings.length < 2) return null;
        const y = y0 + (pos(v.barre!) - 0.5) * sy;
        return <rect x={x0 + strings[0]! * sx - 7} y={y - 7} width={(strings[strings.length - 1]! - strings[0]!) * sx + 14} height={14} rx={7} className="fill-accent" />;
      })()}
      {v.frets.map((f, i) => {
        const x = x0 + i * sx;
        if (f === -1) return <text key={i} x={x} y={y0 - 10} textAnchor="middle" className="fill-muted text-[12px]">×</text>;
        if (f === 0) return <circle key={i} cx={x} cy={y0 - 14} r={5} className="stroke-ink fill-none" strokeWidth={1.5} />;
        if (v.barre === f) return null;
        return <circle key={i} cx={x} cy={y0 + (pos(f) - 0.5) * sy} r={7.5} className="fill-accent" />;
      })}
    </svg>
  );
}

function Piano({ chord }: { chord: string }) {
  const s = spellChord(chord);
  if (!s) return null;
  // Two octaves starting at C; highlight a close-position voicing from the bass/root.
  const start = s.notes[0]!;
  const lit = new Set<number>();
  let prev = start;
  lit.add(start);
  for (const n of s.notes.slice(1)) {
    let abs = n;
    while (abs <= prev) abs += 12;
    lit.add(abs);
    prev = abs;
  }
  const WHITE = [0, 2, 4, 5, 7, 9, 11];
  const whites: number[] = [];
  for (let o = 0; o < 2; o++) for (const w of WHITE) whites.push(w + o * 12);
  const ww = 14, wh = 70;
  const blackX = (n: number) => {
    const idx = whites.indexOf(n - 1);
    return idx * ww + ww - 4.5;
  };
  return (
    <div>
      <svg viewBox={`0 0 ${whites.length * ww} ${wh}`} className="w-64 h-auto" role="img" aria-label={`Piano diagram for ${chord}`}>
        {whites.map((n, i) => (
          <rect key={n} x={i * ww} y={0} width={ww - 1} height={wh} rx={2}
            className={lit.has(n) ? 'fill-accent' : 'fill-[#f6f1e7]'} />
        ))}
        {Array.from({ length: 24 }, (_, n) => n)
          .filter((n) => !WHITE.includes(n % 12))
          .map((n) => (
            <rect key={n} x={blackX(n)} y={0} width={9} height={wh * 0.6} rx={1.5}
              className={lit.has(n) ? 'fill-accent stroke-[#111]' : 'fill-[#1a1a1a]'} strokeWidth={1} />
          ))}
      </svg>
      <p className="text-sm text-muted mt-2 text-center font-mono">
        {s.notes.map((n) => noteName(n, chord.includes('b'))).join(' · ')}
      </p>
    </div>
  );
}

export function ChordDiagramPopover({ chord, onClose }: { chord: string; onClose: () => void }) {
  const [inst, setInst] = useState<'guitar' | 'piano'>('guitar');
  const simplified = spellChord(chord)?.simplified;
  return (
    <div className="fixed inset-0 z-50 grid place-items-end sm:place-items-center bg-black/50 no-print" onClick={onClose}>
      <div
        className="card w-full sm:w-auto sm:min-w-[320px] rounded-b-none sm:rounded-2xl p-5 safe-bottom"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Chord ${chord}`}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="font-mono text-3xl font-bold text-chord">{chord}</div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="flex justify-center mb-4">
          <Segmented value={inst} onChange={setInst} options={[{ value: 'guitar', label: 'Guitar' }, { value: 'piano', label: 'Piano' }]} size="sm" />
        </div>
        <div className="flex justify-center min-h-[180px] items-center">
          {inst === 'guitar' ? <Guitar chord={chord} /> : <Piano chord={chord} />}
        </div>
        {simplified && <p className="text-xs text-muted text-center mt-2">Showing a simplified shape for this chord.</p>}
      </div>
    </div>
  );
}
