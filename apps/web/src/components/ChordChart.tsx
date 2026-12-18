import { memo } from 'react';
import { toSegments, type ParsedSong } from '@psalter/core';

export interface ChordChartProps {
  song: ParsedSong;
  showChords: boolean;
  showLabels: boolean;
  fontSize: number;
  fontClass: string;
  columns?: 1 | 2;
  activeSection?: number;
  onChordTap?: (chord: string) => void;
  /** Hide the words: each part shows only its chords, one row per lyric line (for musicians). */
  chordsOnly?: boolean;
}

type Seg = { chord: string | null; text: string };

/**
 * Split segments into word-sized pieces and group pieces of the same word together,
 * so wrapping happens only between words (never "at / tendeth") and chords stay on their syllable.
 */
function wordGroups(line: Parameters<typeof toSegments>[0]): Seg[][] {
  const pieces: Seg[] = [];
  for (const seg of toSegments(line)) {
    const parts = seg.text.match(/\S*\s*/g)?.filter(Boolean) ?? [];
    if (parts.length === 0) pieces.push({ chord: seg.chord, text: '' });
    parts.forEach((p, i) => pieces.push({ chord: i === 0 ? seg.chord : null, text: p }));
  }
  const groups: Seg[][] = [];
  let current: Seg[] = [];
  for (const p of pieces) {
    current.push(p);
    if (/\s$/.test(p.text)) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length) groups.push(current);
  return groups;
}

/** Renders a parsed song: chords stacked above syllables, sections with anchors for quick-jump. */
export const ChordChart = memo(function ChordChart({
  song,
  showChords,
  showLabels,
  fontSize,
  fontClass,
  columns = 1,
  activeSection,
  onChordTap,
  chordsOnly = false,
}: ChordChartProps) {
  if (chordsOnly) return <ChordsOnly song={song} showLabels={showLabels} fontSize={fontSize} activeSection={activeSection} onChordTap={onChordTap} />;
  return (
    <div
      className={`${fontClass} ${columns === 2 ? 'md:columns-2 md:gap-12' : ''}`}
      style={{ fontSize, lineHeight: showChords ? 1.35 : 1.6 }}
    >
      {song.sections.map((section, si) => {
        const isChorus = section.type === 'chorus';
        return (
          <section
            key={si}
            id={`sec-${si}`}
            data-section={si}
            className={`break-inside-avoid mb-[1.2em] scroll-mt-28 rounded-xl ${
              activeSection === si ? 'bg-accent/15 ring-1 ring-accent/40 -mx-3 px-3 py-1' : ''
            }`}
          >
            {showLabels && (
              <div className="flex items-center gap-2 mb-[0.3em]" style={{ fontSize: Math.max(12, fontSize * 0.6) }}>
                <span className="font-sans font-semibold uppercase tracking-[0.12em] text-muted">{section.label}</span>
              </div>
            )}
            <div className={isChorus ? 'border-l-2 border-accent/50 pl-[0.8em]' : ''}>
              {section.lines.map((line, li) => {
                if (line.kind === 'comment')
                  return (
                    <div key={li} className="font-sans italic text-muted" style={{ fontSize: fontSize * 0.75 }}>
                      {line.text}
                    </div>
                  );
                if (line.kind === 'key')
                  return showChords ? (
                    <div key={li} className="my-[0.4em] font-sans text-sm font-semibold text-accent">
                      ↑ Key change → {line.key}
                    </div>
                  ) : null;
                if (!showChords || line.chords.length === 0)
                  return (
                    <div key={li} className="whitespace-pre-wrap">
                      {line.text || ' '}
                    </div>
                  );
                return (
                  <div key={li} className="chart-line mb-[0.15em]">
                    {wordGroups(line).map((group, gi) => (
                      <span key={gi} className="inline-flex items-end whitespace-nowrap">
                        {group.map((seg, si2) => (
                          <span key={si2} className="seg">
                            {seg.chord ? (
                              <button
                                type="button"
                                className="seg-chord seg-chord-btn font-sans text-left"
                                onClick={() => onChordTap?.(seg.chord!)}
                              >
                                {seg.chord}
                              </button>
                            ) : (
                              <span className="seg-chord" />
                            )}
                            <span>{seg.text || (seg.chord ? ' ' : '')}</span>
                          </span>
                        ))}
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
});

/** Just the chords of each part, a row per lyric line, words hidden: what the band reads while playing. */
function ChordsOnly({ song, showLabels, fontSize, activeSection, onChordTap }: Pick<ChordChartProps, 'song' | 'showLabels' | 'fontSize' | 'activeSection' | 'onChordTap'>) {
  return (
    <div className="font-sans" style={{ fontSize, lineHeight: 1.5 }} data-chords-only>
      {song.sections.map((section, si) => {
        const rows: { key?: string; chords?: string[] }[] = [];
        for (const line of section.lines) {
          if (line.kind === 'key') rows.push({ key: line.key });
          else if (line.kind === 'lyric' && line.chords.length) rows.push({ chords: line.chords.map((c) => c.chord) });
        }
        return (
          <section
            key={si}
            id={`sec-${si}`}
            data-section={si}
            className={`mb-[0.9em] scroll-mt-28 rounded-xl ${activeSection === si ? 'bg-accent/15 ring-1 ring-accent/40 -mx-3 px-3 py-1' : ''}`}
          >
            {showLabels && (
              <div className="font-semibold uppercase tracking-[0.12em] text-muted mb-[0.2em]" style={{ fontSize: Math.max(12, fontSize * 0.6) }}>
                {section.label}
              </div>
            )}
            <div className={section.type === 'chorus' ? 'border-l-2 border-accent/50 pl-[0.8em]' : ''}>
              {rows.length === 0 && <div className="italic text-muted" style={{ fontSize: fontSize * 0.75 }}>No chords</div>}
              {rows.map((r, ri) =>
                r.key ? (
                  <div key={ri} className="my-[0.3em] text-sm font-semibold text-accent">↑ Key change → {r.key}</div>
                ) : (
                  <div key={ri} className="flex flex-wrap gap-x-[1.1em] font-bold text-accent">
                    {r.chords!.map((c, ci) => (
                      <button key={ci} type="button" className="text-left" onClick={() => onChordTap?.(c)}>{c}</button>
                    ))}
                  </div>
                ),
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
