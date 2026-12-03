import { useMemo, useRef, useState } from 'react';
import { Lightbulb, X, Type, Rows3, KeyRound, CornerDownLeft, Repeat } from 'lucide-react';
import {
  SECTION_CHOICES, canonicalHeader, detectTitleLine, findRepeatedPart, guessKey, headerCompletions, isDoubleSpacedText,
  nextVerseNumber, readChordLine, removeTitleLine, sheetToChordPro, tightenSpacing,
} from '@psalter/core';

const HEADER_LINE = /^\s*\[([^\]]+)\]\s*$/;
const isHeader = (l: string | undefined) => l !== undefined && (HEADER_LINE.test(l) || canonicalHeader(l) !== null);

/** Index of the line that contains character offset `pos`. */
function lineAt(text: string, pos: number): number {
  return text.slice(0, pos).split('\n').length - 1;
}
function lineStart(lines: string[], index: number): number {
  return lines.slice(0, index).reduce((n, l) => n + l.length + 1, 0);
}

/**
 * Label a part of the song: the selected lines (or the line with the cursor) start a new section.
 * Tapping on lines right under a label replaces that label instead of adding another.
 */
export function applySection(text: string, selStart: number, selEnd: number, header: string): { text: string; caret: number } {
  const lines = text.split('\n');
  let start = lineAt(text, selStart);
  const end = Math.max(start, lineAt(text, Math.max(selStart, selEnd - 1)));
  // Cursor on a lyric: its chord line above belongs to it.
  if (start > 0 && !readChordLine(lines[start] ?? '') && lines[start]?.trim() && readChordLine(lines[start - 1] ?? '')) start--;

  let headerIndex: number;
  if (isHeader(lines[start])) {
    lines[start] = header;
    headerIndex = start;
  } else if (start > 0 && isHeader(lines[start - 1])) {
    lines[start - 1] = header;
    headerIndex = start - 1;
  } else {
    // A multi-line selection ends its section where the selection ends.
    if (end > start && lines[end + 1]?.trim()) lines.splice(end + 1, 0, '');
    const before = start > 0 && lines[start - 1]?.trim() ? [''] : [];
    lines.splice(start, 0, ...before, header);
    headerIndex = start + before.length;
  }
  const out = lines.join('\n');
  return { text: out, caret: lineStart(lines, headerIndex) + header.length };
}

export function AboveEditor({
  value,
  onChange,
  title,
  onUseTitle,
  songKey,
  onUseKey,
}: {
  value: string;
  onChange: (text: string) => void;
  title: string;
  onUseTitle: (title: string) => void;
  songKey: string;
  onUseKey: (key: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caretLine, setCaretLine] = useState(0);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const lines = value.split('\n');
  const verseN = nextVerseNumber(value);

  const setText = (text: string, caret?: number) => {
    onChange(text);
    if (caret !== undefined) {
      requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(caret, caret);
        setCaretLine(lineAt(text, caret));
      });
    }
  };

  const tapSection = (header: string) => {
    const el = ref.current;
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? s;
    const r = applySection(value, s, e, header);
    setText(r.text, r.caret);
  };

  const trackCaret = () => {
    const el = ref.current;
    if (el) setCaretLine(lineAt(el.value, el.selectionStart));
  };

  // What's typed on the cursor's line: offer section names ("ch" → Chorus).
  const current = lines[caretLine] ?? '';
  const completions = useMemo(() => (isHeader(current) ? [] : headerCompletions(current, value)), [current, value]);
  const replaceCurrentLine = (header: string) => {
    const next = [...lines];
    next[caretLine] = header;
    setText(next.join('\n'), lineStart(next, caretLine) + header.length);
  };

  // Typing "verse 2" / "chorus:" then Enter turns it into a proper [Verse 2] label.
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey) return;
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) return;
    const i = lineAt(el.value, el.selectionStart);
    const ls = el.value.split('\n');
    const canon = canonicalHeader(ls[i] ?? '');
    if (!canon || canon === ls[i]!.trim()) return;
    if (el.selectionStart !== lineStart(ls, i) + ls[i]!.length) return;
    e.preventDefault();
    ls[i] = canon;
    ls.splice(i + 1, 0, '');
    setText(ls.join('\n'), lineStart(ls, i + 1));
  };

  // Whole-song suggestions.
  const titleLine = useMemo(() => detectTitleLine(value), [value]);
  const doubleSpaced = useMemo(() => isDoubleSpacedText(value), [value]);
  const keyGuess = useMemo(() => guessKey(sheetToChordPro(value)), [value]);
  const repeated = useMemo(() => findRepeatedPart(value), [value]);
  const outline = useMemo(
    () =>
      value
        .split('\n')
        .map((l, i) => ({ i, label: HEADER_LINE.exec(l)?.[1] ?? canonicalHeader(l)?.slice(1, -1) }))
        .filter((x): x is { i: number; label: string } => !!x.label),
    [value],
  );
  const lyricLines = lines.filter((l) => l.trim() && !readChordLine(l) && !isHeader(l)).length;

  const suggestions: { id: string; icon: React.ReactNode; text: React.ReactNode; action: string; run: () => void }[] = [];
  if (titleLine && !dismissed.has(`title:${titleLine.title}`)) {
    suggestions.push({
      id: `title:${titleLine.title}`,
      icon: <Type size={16} />,
      text: <>“{titleLine.title}” looks like the song title{titleLine.intro ? ', with intro chords' : ''}.</>,
      action: title.trim() ? 'Move it to Title' : 'Use as title',
      run: () => {
        onUseTitle(titleLine.title);
        setText(removeTitleLine(value, titleLine));
      },
    });
  }
  if (doubleSpaced && !dismissed.has('spacing')) {
    suggestions.push({
      id: 'spacing',
      icon: <Rows3 size={16} />,
      text: 'There’s an empty line after every line (common when copying from Google Docs), so chords can’t reach their words.',
      action: 'Remove extra lines',
      run: () => setText(tightenSpacing(value)),
    });
  }
  if (repeated && !dismissed.has(`chorus:${repeated.firstLine}`)) {
    const n = repeated.occurrences.length;
    suggestions.push({
      id: `chorus:${repeated.firstLine}`,
      icon: <Repeat size={16} />,
      text: <>“{repeated.firstLine}” and the {repeated.lineCount - 1} line{repeated.lineCount === 2 ? '' : 's'} after it come back {n === 2 ? 'twice' : `${n} times`}. That's usually the chorus.</>,
      action: 'Label as Chorus',
      run: () => {
        // Last place first, so earlier line numbers stay valid while labels are added.
        let text = value;
        let caret = 0;
        for (const o of [...repeated.occurrences].reverse()) {
          const ls = text.split('\n');
          const r = applySection(text, lineStart(ls, o.start), lineStart(ls, o.end) + ls[o.end]!.length, '[Chorus]');
          text = r.text;
          caret = r.caret;
        }
        setText(text, caret);
      },
    });
  }
  if (keyGuess && keyGuess !== songKey && !dismissed.has(`key:${keyGuess}`)) {
    suggestions.push({
      id: `key:${keyGuess}`,
      icon: <KeyRound size={16} />,
      text: <>The chords start on <b className="font-mono">{keyGuess}</b>, but the key is set to <b className="font-mono">{songKey}</b>.</>,
      action: `Set key to ${keyGuess}`,
      run: () => onUseKey(keyGuess),
    });
  }

  return (
    <div className="space-y-3">
      {suggestions.length > 0 && (
        <div className="space-y-2">
          {suggestions.map((s) => (
            <div key={s.id} className="card p-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-l-4 border-accent">
              <span className="text-accent shrink-0">{s.icon}</span>
              <p className="text-sm flex-1 min-w-[12rem]">{s.text}</p>
              <button className="btn-primary h-8 px-3 text-sm" onClick={s.run}>{s.action}</button>
              <button className="icon-btn h-8 w-8" aria-label="Dismiss suggestion" onClick={() => setDismissed((d) => new Set(d).add(s.id))}><X size={16} /></button>
            </div>
          ))}
        </div>
      )}

      {/* Section bar: highlight lines (or put the cursor on a line), then tap what that part is. */}
      <div className="card p-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
          <span className="text-xs text-muted px-1.5 shrink-0">Mark part:</span>
          {SECTION_CHOICES.map((c) => {
            const label = c.numbered ? `Verse ${verseN}` : c.label;
            return (
              <button
                key={c.type}
                className="chip h-8 px-3 shrink-0"
                // Keep the textarea's selection when the button is pressed.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => tapSection(`[${label}]`)}
                title={`Make the highlighted lines (or the line with the cursor) the ${label}`}
              >
                {c.numbered ? `V${verseN}` : c.label}
              </button>
            );
          })}
        </div>
        {completions.length > 0 && (
          <div className="flex items-center gap-1.5 mt-2 pt-2 border-t border-line/60 overflow-x-auto no-scrollbar">
            <Lightbulb size={15} className="text-accent shrink-0 ml-1" />
            <span className="text-xs text-muted shrink-0">Make this line a label:</span>
            {completions.map((c) => (
              <button key={c} className="chip chip-on h-8 px-3 shrink-0" onMouseDown={(e) => e.preventDefault()} onClick={() => replaceCurrentLine(`[${c}]`)}>
                {c} <CornerDownLeft size={13} />
              </button>
            ))}
          </div>
        )}
      </div>

      <textarea
        ref={ref}
        className="w-full min-h-[60vh] rounded-2xl bg-raised p-4 font-mono text-[15px] leading-relaxed outline-none border border-transparent focus:border-accent/60 resize-y whitespace-pre overflow-x-auto"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setCaretLine(lineAt(e.target.value, e.target.selectionStart));
        }}
        onKeyDown={onKeyDown}
        onKeyUp={trackCaret}
        onClick={trackCaret}
        onSelect={trackCaret}
        spellCheck={false}
        wrap="off"
        aria-label="Lyrics with chords above"
      />

      <div className="text-sm text-muted space-y-2">
        {outline.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Parts:</span>
            {outline.map((o) => (
              <button
                key={o.i}
                className="pill bg-raised text-ink hover:bg-accent/15"
                onClick={() => {
                  const pos = lineStart(lines, o.i);
                  ref.current?.focus();
                  ref.current?.setSelectionRange(pos, pos + (lines[o.i]?.length ?? 0));
                  setCaretLine(o.i);
                }}
              >
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          lyricLines >= 4 && <p className="flex gap-1.5"><Lightbulb size={15} className="text-accent shrink-0 mt-0.5" /> Label the parts: put the cursor on the first line of the chorus (or highlight its lines) and tap <b className="text-ink">Chorus</b> above.</p>
        )}
        <p>
          Chords go on the line <b className="text-ink">above</b> the words. Labels: tap a part above, or type <code className="text-ink">verse 2</code> / <code className="text-ink">chorus</code> on its own line and press Enter.
        </p>
      </div>
    </div>
  );
}
