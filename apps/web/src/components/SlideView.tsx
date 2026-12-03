import { useEffect, useRef, useState } from 'react';
import { cssBackground, styleFor, type DeckSlide, type SlideStyle } from '../lib/sets';
import { isLive, renderDesign } from '../lib/designs';
import { LiveBackground } from './LiveBackground';

const FONT_STACK: Record<SlideStyle['font'], string> = {
  Inter: 'Inter, system-ui, sans-serif',
  Lora: 'Lora, Georgia, serif',
  Montserrat: 'Montserrat, Inter, sans-serif',
  Arial: 'Arial, Helvetica, sans-serif',
};

/** 16:9 slide rendered with the same proportions as the exported PPTX (13.33in wide). */
export function SlideView({ slide, style: baseStyle, black, className = '', animate = false }: {
  slide?: DeckSlide;
  style: SlideStyle;
  black?: boolean;
  className?: string;
  /** Play live (moving) backgrounds. Off for thumbnails. */
  animate?: boolean;
}) {
  const style = styleFor(baseStyle, slide);
  const bg = style.background;
  const live = animate && bg.kind === 'design' && isLive(bg.id);
  const background = black ? '#000' : live && bg.kind === 'design' ? `center / cover no-repeat url(${renderDesign(bg.id, 1280, true)})` : cssBackground(bg);
  const fade = style.fade === 'white' ? '255,255,255' : '0,0,0';
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e!.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const scale = slide?.fontScale ?? 1;
  const pt = (size: number) => (size / (13.33 * 72)) * w; // points → px at this width
  const fs = (size: number) => pt(size * scale);
  const shadow = style.shadow ? `0 ${pt(2)}px ${pt(6)}px rgba(0,0,0,.65)` : 'none';
  const showBg = slide && !black;

  return (
    <div
      ref={ref}
      className={`relative aspect-video overflow-hidden select-none ${className}`}
      style={{ background }}
    >
      {!black && live && bg.kind === 'design' && <LiveBackground id={bg.id} />}
      {showBg && style.dim > 0 && (
        <div className="absolute inset-0" style={{ background: `rgba(${fade},${style.dim})` }} />
      )}
      {showBg && (
        <div
          className={`absolute inset-0 flex flex-col px-[6%] ${style.valign === 'bottom' ? 'justify-end pb-[7%]' : 'justify-center'} ${
            style.align === 'center' ? 'items-center text-center' : 'items-start text-left'
          }`}
          style={{ color: style.color, fontFamily: FONT_STACK[style.font], textShadow: shadow }}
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
                }}
              >
                <div style={{ fontSize: fs(style.fontSize * 1.2), fontWeight: 600, lineHeight: 1.1, letterSpacing: '0.01em', textTransform: 'uppercase' }}>{slide.title}</div>
                {slide.subtitle && <div style={{ fontSize: fs(style.fontSize * 0.55), opacity: 0.9, marginTop: pt(14) }}>{slide.subtitle}</div>}
              </div>
            ) : (
              <>
                <div style={{ fontSize: fs(style.fontSize * 1.35), fontWeight: 700, lineHeight: 1.15 }}>{slide.title}</div>
                {slide.subtitle && <div style={{ fontSize: fs(style.fontSize * 0.6), opacity: 0.85, marginTop: pt(10) }}>{slide.subtitle}</div>}
              </>
            )
          ) : slide.kind === 'note' ? (
            <>
              <div style={{ fontSize: fs(style.fontSize * 1.2), fontWeight: 700 }}>{slide.title}</div>
              {slide.lines.map((l, i) => (
                <div key={i} style={{ fontSize: fs(style.fontSize * 0.75), marginTop: pt(6) }}>{l}</div>
              ))}
            </>
          ) : slide.kind === 'lyrics' ? (
            slide.lines.map((l, i) => (
              <div
                key={i}
                style={{
                  fontSize: fs(style.fontSize),
                  fontWeight: style.bold ? 700 : 500,
                  lineHeight: 1.3,
                  whiteSpace: l.includes('\n') ? 'pre' : 'normal',
                  fontFamily: l.includes('\n') ? '"JetBrains Mono", monospace' : undefined,
                }}
              >
                {l}
              </div>
            ))
          ) : null}
        </div>
      )}
      {showBg && slide.credit && (
        <div className="absolute bottom-[3%] inset-x-0 text-center" style={{ color: style.color, opacity: 0.7, fontSize: pt(11), fontFamily: FONT_STACK.Inter }}>
          {slide.credit}
        </div>
      )}
    </div>
  );
}
