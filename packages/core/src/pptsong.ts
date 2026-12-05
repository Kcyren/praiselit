/**
 * Slides → one song. Used by the PowerPoint import: each slide is one part of the song, unless it is
 * marked "continues the previous slide". Labels are only added where the person chose one; the
 * numbering (Verse / Verse 1, 2…) is tidied automatically.
 */
import { renumberSections, sheetToChordPro, SECTION_CHOICES } from './docimport';
import type { SectionType } from './types';

export interface SlidePart {
  lines: string[];
  /** A part name chosen by the person (verse, chorus…); none = an unnamed part. */
  label?: SectionType;
  /** Join onto the previous slide's part (a long verse split over two slides). */
  continues?: boolean;
}

export function slidesToSongBody(parts: SlidePart[]): string {
  const blocks: string[][] = [];
  for (const p of parts) {
    const lines = p.lines.map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (p.continues && blocks.length) {
      blocks[blocks.length - 1]!.push(...lines);
      continue;
    }
    const name = p.label ? SECTION_CHOICES.find((c) => c.type === p.label)?.label : undefined;
    blocks.push(name ? [`[${name}]`, ...lines] : lines);
  }
  const text = renumberSections(blocks.map((b) => b.join('\n')).join('\n\n'));
  return sheetToChordPro(text);
}
