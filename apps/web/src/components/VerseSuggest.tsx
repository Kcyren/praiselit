import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Plus } from 'lucide-react';
import { findBibleRefs, formatBibleRef, type BibleRef } from '@psalter/core';
import { getPassage, passageLines, translationById, useBible } from '../lib/bible';

/**
 * Spots Bible references in what someone typed ("John 3:16-18", "Juan 3:16") and offers to put the
 * verses in. With two translations chosen (e.g. KJV + Tagalog) both can be inserted.
 */
export function VerseSuggest({ text, onInsert, className = '' }: {
  text: string;
  /** Lines to add, and the reference text that was typed (so it can be replaced). */
  onInsert: (lines: string[], typed: string) => void;
  className?: string;
}) {
  const { installed, ready, load, main, second } = useBible();
  useEffect(() => {
    void load();
  }, [load]);
  const refs = useMemo(() => {
    const seen = new Set<string>();
    return findBibleRefs(text).filter((r) => {
      const k = formatBibleRef(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 3);
  }, [text]);
  const [busy, setBusy] = useState<string | null>(null);
  if (!refs.length || !ready) return null;

  if (!installed.length) {
    return (
      <div className={`flex flex-wrap items-center gap-2 text-sm ${className}`}>
        <BookOpen size={15} className="text-accent" />
        <span className="text-muted">Found {formatBibleRef(refs[0]!)}.</span>
        <Link to="/bible" className="text-accent font-medium">Get a Bible to insert the verses</Link>
      </div>
    );
  }

  const insert = async (r: BibleRef, ids: string[]) => {
    const key = `${formatBibleRef(r)}|${ids.join()}`;
    setBusy(key);
    try {
      const lines: string[] = [];
      for (const id of ids) {
        const p = await getPassage(id, r);
        if (!p) continue;
        if (ids.length > 1) lines.push(`${p.ref} (${p.translation.short})`);
        lines.push(...passageLines(p));
      }
      if (lines.length) onInsert(lines, r.text);
    } finally {
      setBusy(null);
    }
  };

  const mainT = translationById(main);
  const secondT = second ? translationById(second) : undefined;
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <BookOpen size={15} className="text-accent shrink-0" />
      {refs.map((r) => (
        <span key={formatBibleRef(r)} className="contents">
          <button className="chip h-8 px-2.5 text-xs" disabled={!!busy} onClick={() => void insert(r, [main])}>
            <Plus size={13} /> Insert {formatBibleRef(r)} ({mainT?.short})
          </button>
          {secondT && (
            <button className="chip h-8 px-2.5 text-xs" disabled={!!busy} onClick={() => void insert(r, [main, secondT.id])}>
              <Plus size={13} /> {mainT?.short} + {secondT.short}
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

/** Put verses into a text box: the typed reference line is replaced, otherwise they go at the end. */
export function withVerses(text: string, lines: string[], typed: string): string {
  const rows = text.split('\n');
  const i = rows.findIndex((l) => l.trim() === typed.trim());
  if (i >= 0) {
    rows.splice(i, 1, ...lines);
    return rows.join('\n');
  }
  return [text.trimEnd(), ...lines].filter((l, k) => k > 0 || l).join('\n');
}
