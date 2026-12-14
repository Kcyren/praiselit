import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { textFxEase } from '../lib/fx';
import { cssBackground, styleFor, type DeckSlide, type SlideStyle } from '../lib/sets';
import { isLive, renderDesign } from '../lib/designs';
import { LiveBackground } from './LiveBackground';
import { LoopCanvas, VideoBackground } from './LoopCanvas';

const FONT_STACK: Record<string, string> = {
  Inter: 'Inter, system-ui, sans-serif',
  Lora: 'Lora, Georgia, serif',
  Montserrat: 'Montserrat, Inter, sans-serif',
  Arial: 'Arial, Helvetica, sans-serif',
};

/** CSS font-family for a slide font (any installed font name works; falls back to a sans-serif). */
export function fontStack(font: string): string {
  return FONT_STACK[font] ?? `"${font.replace(/"/g, '')}", Inter, system-ui, sans-serif`;
}

/** Words animation (Animations tab). Keyframes come from lib/fx.ts (ps-t-*). */
function textAnimation(style: SlideStyle, order: number): CSSProperties | undefined {
  const a = style.textAnim ?? 'none';
  if (a === 'none') return undefined;
  const ms = style.textAnimMs ?? (a === 'appear' ? 1 : 600);
  const delay = (style.textAnimDelay ?? 0) + (style.textAnimBy === 'line' ? order * Math.max(180, ms * 0.6) : 0);
  const ease = textFxEase(a);
  return { animation: `ps-t-${a} ${ms}ms ${ease} ${delay}ms both` };
}

/** The text being typed right now, if it isn't saved yet. */
let unsaved: (() => void) | null = null;
/** Save what is being typed this moment (before leaving, presenting, closing the window…). */
export function flushTyping(): void {
  const f = unsaved;
  unsaved = null;
  f?.();
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushTyping);
  document.addEventListener('visibilitychange', () => document.hidden && flushTyping());
}

/**
 * Text typed on the slide itself (editor). Uncontrolled while typing. Saved by itself a moment after
 * each change, when the box loses focus, and when the slide goes away (the phone's back button…).
 * `done`: the person left the box (not just a pause in typing).
 */
function EditText({ value, onSave, className, style, placeholder }: {
  value: string; onSave: (v: string, done: boolean) => void; className?: string; style?: CSSProperties; placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const save = useRef(onSave);
  save.current = onSave;
  const text = useRef(value);
  const dirty = useRef(false);
  const timer = useRef(0);
  const pending = useRef<() => void>(() => save.current(text.current, false));
  const finish = useRef(() => {
    window.clearTimeout(timer.current);
    if (unsaved === pending.current) unsaved = null;
    if (!dirty.current) return;
    dirty.current = false;
    save.current(text.current, true);
  });
  useEffect(() => () => finish.current(), []);
  useEffect(() => {
    if (ref.current && document.activeElement !== ref.current && ref.current.innerText !== value) ref.current.innerText = value;
  }, [value]);
  return (
    <div
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline
      spellCheck
      data-placeholder={placeholder}
      className={`ps-edit outline-none cursor-text select-text rounded-sm hover:outline-dashed hover:outline-1 hover:outline-white/40 focus:outline-dashed focus:outline-1 focus:outline-white/70 min-w-[2em] ${className ?? ''}`}
      style={{ whiteSpace: 'pre-wrap', ...style }}
      onInput={(e) => {
        text.current = e.currentTarget.innerText.replace(/\n$/, '');
        dirty.current = true;
        unsaved = pending.current;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => unsaved === pending.current && flushTyping(), 500);
      }}
      onBlur={() => finish.current()}
      onKeyDown={(e) => e.stopPropagation()}
    />
  );
}

/** 16:9 slide rendered with the same proportions as the exported PPTX (13.33in wide). */
export function SlideView({ slide, style: baseStyle, black, className = '', animate = false, liveBg, onEdit, playKey, fill = false }: {
  slide?: DeckSlide;
  style: SlideStyle;
  black?: boolean;
  className?: string;
  /** Play live (moving) backgrounds and word animations. Off for thumbnails. */
  animate?: boolean;
  /** Editor: type right on the slide. Called with the changed fields while typing; `done` when a text box loses focus. */
  onEdit?: (patch: Partial<DeckSlide>, done: boolean) => void;
  /** Change to replay the word animation (editor Preview). */
  playKey?: number;
  /** Play moving backgrounds (loops, videos) without animating the words. Defaults to `animate`. */
  liveBg?: boolean;
  /** Full screen: the background covers the whole parent (any shape); the words keep their 16:9 place in the middle. */
  fill?: boolean;
}) {
  const style = styleFor(baseStyle, slide);
  const bg = style.background;
  const moving = (liveBg ?? animate) && !black;
  const live = moving && bg.kind === 'design' && isLive(bg.id);
  const background = black ? '#000' : live && bg.kind === 'design' ? `center / cover no-repeat url(${renderDesign(bg.id, 1280, true)})` : cssBackground(bg);
  const fade = style.fade === 'white' ? '255,255,255' : '0,0,0';
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const w = fill ? Math.min(box.w, (box.h * 16) / 9) : box.w;
  // Measure before the first paint, so a new slide (transitions, thumbnails) never flashes giant words.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const size = (bw: number, bh: number) => bw && setBox((b) => (b.w === bw && b.h === bh ? b : { w: bw, h: bh }));
    size(el.clientWidth, el.clientHeight);
    const ro = new ResizeObserver(([e]) => size(e!.contentRect.width, e!.contentRect.height));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const scale = slide?.fontScale ?? 1;
  const pt = (size: number) => (size / (13.33 * 72)) * w; // points → px at this width
  const fs = (size: number) => pt(size * scale);
  const shadow = style.shadow ? `0 ${pt(2)}px ${pt(6)}px rgba(0,0,0,.65)` : 'none';
  // Words wait until the slide's size is known (one layout pass, never visible).
  const showBg = slide && !black && w > 0;
  const editing = !!onEdit;
  const anim = (order: number) => (animate && !editing ? textAnimation(style, order) : undefined);
  const textDeco: CSSProperties = { fontStyle: style.italic ? 'italic' : undefined, textDecoration: style.underline ? 'underline' : undefined };
  const lh = style.lineSpacing ?? 1.3;
  const chords = !!slide?.lines.some((l) => l.includes('\n'));
  // Full screen: where the 16:9 slide sits. A picture with no words on it may have its own words: show all of it.
  const frame: CSSProperties | undefined = fill ? { inset: 'auto', left: (box.w - w) / 2, top: (box.h - (w * 9) / 16) / 2, width: w, height: (w * 9) / 16 } : undefined;
  const wholePicture = fill && !black && bg.kind === 'image' && !!slide && !slide.title && !slide.lines.some((l) => l.trim());

  return (
    <div
      ref={ref}
      className={`relative ${fill ? 'h-full w-full' : 'aspect-video'} overflow-hidden ${editing ? '' : 'select-none'} ${className}`}
      style={{ background }}
    >
      {!black && live && bg.kind === 'design' && <LiveBackground id={bg.id} />}
      {moving && bg.kind === 'loop' && <LoopCanvas id={bg.id} params={bg.params} />}
      {moving && bg.kind === 'video' && <VideoBackground id={bg.id} thumb={bg.thumb} />}
      {wholePicture && bg.kind === 'image' && (
        <>
          <div className="absolute -inset-8" style={{ background, filter: 'blur(22px)' }} />
          <img src={bg.dataUrl} alt="" className="absolute inset-0 h-full w-full object-contain" />
        </>
      )}
      {slide && !black && style.dim > 0 && (
        <div className="absolute inset-0" style={{ background: `rgba(${fade},${style.dim})` }} />
      )}
      {showBg && (
        <div className="absolute inset-0" style={frame}>
        <div
          key={playKey}
          className={`absolute inset-0 flex flex-col px-[6%] ${style.valign === 'bottom' ? 'justify-end pb-[7%]' : 'justify-center'} ${
            style.align === 'center' ? 'items-center text-center' : style.align === 'right' ? 'items-end text-right' : 'items-start text-left'
          }`}
          style={{ color: style.color, fontFamily: fontStack(style.font), textShadow: shadow, ...textDeco }}
        >
          {slide.kind === 'title' ? (
            style.titleBox ? (
              <div
                className="text-center"
                style={{
                  background: 'rgba(30,30,34,0.86)',
                  padding: `${pt(28)}px ${pt(44)}px`,
                  outline: `${Math.max(1, pt(1.5))}px solid rgba(255,255,255,0.55)`,
                  outlineOffset: -pt(10),
                  maxWidth: '78%',
                  color: '#FFFFFF',
                  textShadow: 'none',
                  boxShadow: `0 ${pt(10)}px ${pt(40)}px rgba(0,0,0,0.45)`,
                  ...anim(0),
                }}
              >
                <Txt edit={editing} value={slide.title ?? ''} placeholder="Click to add title" onSave={(v, done) => onEdit?.({ title: v }, done)}
                  style={{ fontSize: fs(style.fontSize * 1.2), fontWeight: style.bold ? 600 : 400, lineHeight: 1.1, letterSpacing: '0.01em', textTransform: 'uppercase' }} />
                {(slide.subtitle || editing) && (
                  <Txt edit={editing} value={slide.subtitle ?? ''} placeholder="Click to add subtitle" onSave={(v, done) => onEdit?.({ subtitle: v }, done)}
                    style={{ fontSize: fs(style.fontSize * 0.55), opacity: 0.9, marginTop: pt(14) }} />
                )}
              </div>
            ) : (
              <>
                <Txt edit={editing} value={slide.title ?? ''} placeholder="Click to add title" onSave={(v, done) => onEdit?.({ title: v }, done)}
                  style={{ fontSize: fs(style.fontSize * 1.35), fontWeight: style.bold ? 700 : 400, lineHeight: 1.15, ...anim(0) }} />
                {(slide.subtitle || editing) && (
                  <Txt edit={editing} value={slide.subtitle ?? ''} placeholder="Click to add subtitle" onSave={(v, done) => onEdit?.({ subtitle: v }, done)}
                    style={{ fontSize: fs(style.fontSize * 0.6), opacity: 0.85, marginTop: pt(10), ...anim(1) }} />
                )}
              </>
            )
          ) : slide.kind === 'note' ? (
            <>
              <Txt edit={editing} value={slide.title ?? ''} placeholder="Click to add heading" onSave={(v, done) => onEdit?.({ title: v }, done)}
                style={{ fontSize: fs(style.fontSize * 1.2), fontWeight: style.bold ? 700 : 400, ...anim(0) }} />
              {editing ? (
                <EditText value={slide.lines.join('\n')} placeholder="Click to add text" onSave={(v, done) => onEdit?.({ lines: v.split('\n') }, done)}
                  style={{ fontSize: fs(style.fontSize * 0.75), marginTop: pt(6), lineHeight: lh }} />
              ) : (
                slide.lines.map((l, i) => (
                  <div key={i} style={{ fontSize: fs(style.fontSize * 0.75), marginTop: pt(6), ...anim(i + 1) }}>{l}</div>
                ))
              )}
            </>
          ) : slide.kind === 'lyrics' ? (
            editing && !chords ? (
              <EditText value={slide.lines.join('\n')} placeholder="Click to add text" onSave={(v, done) => onEdit?.({ lines: v.split('\n') }, done)}
                style={{ fontSize: fs(style.fontSize), fontWeight: style.bold ? 700 : 400, lineHeight: lh }} />
            ) : (
              slide.lines.map((l, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: fs(style.fontSize),
                    fontWeight: style.bold ? 700 : 400,
                    lineHeight: lh,
                    whiteSpace: l.includes('\n') ? 'pre' : 'normal',
                    fontFamily: l.includes('\n') ? '"JetBrains Mono", monospace' : undefined,
                    ...anim(i),
                  }}
                >
                  {l}
                </div>
              ))
            )
          ) : null}
        </div>
        {slide.credit && (
          <div className="absolute bottom-[3%] inset-x-0 text-center" style={{ color: style.color, opacity: 0.7, fontSize: pt(11), fontFamily: fontStack('Inter') }}>
            {slide.credit}
          </div>
        )}
        </div>
      )}
    </div>
  );
}

function Txt({ edit, value, onSave, style, placeholder }: { edit: boolean; value: string; onSave: (v: string, done: boolean) => void; style: CSSProperties; placeholder: string }) {
  return edit ? <EditText value={value} onSave={onSave} style={style} placeholder={placeholder} /> : <div style={style}>{value}</div>;
}
