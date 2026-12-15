/** PowerPoint (.pptx) export, same layout as the on-screen slides. Loaded on demand. */
import { renderLoopStill } from './loops';
import { boxText, freeText, linePieces, richOf, styleFor, withLook, type Align, type BoxKey, type DeckSlide, type Rich, type SlideBackground, type SlideStyle, type TextLook } from './sets';
import { renderDesign } from './designs';
import { safeName, saveFile } from './saveFile';
import { textOn, type ChurchProfile } from './church';

function gradientPicture(bg: Extract<SlideBackground, { kind: 'gradient' }>): string {
  const c = document.createElement('canvas');
  c.width = 1920;
  c.height = 1080;
  const ctx = c.getContext('2d')!;
  const a = ((bg.angle - 90) * Math.PI) / 180;
  const cx = 960, cy = 540, r = Math.hypot(960, 540);
  const g = ctx.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  g.addColorStop(0, bg.from);
  g.addColorStop(1, bg.to);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1920, 1080);
  // JPEG: a full-screen gradient as PNG made the file more than 1 MB bigger per slide.
  return c.toDataURL('image/jpeg', 0.95);
}

const hex = (c: string) => c.replace('#', '').toUpperCase();

export async function exportPptx(deck: DeckSlide[], mainStyle: SlideStyle, fileName: string, church?: ChurchProfile): Promise<void> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in
  pres.title = fileName;
  pres.company = 'Psalter';

  // Background images are rendered once per distinct background (lyrics vs cover theme).
  const bgCache = new Map<string, string | null>();
  const bgDataFor = (bg: SlideBackground) => {
    const key = JSON.stringify(bg);
    if (!bgCache.has(key)) {
      bgCache.set(key,
        bg.kind === 'gradient' ? gradientPicture(bg)
          : bg.kind === 'image' ? bg.dataUrl
          : bg.kind === 'design' ? renderDesign(bg.id, 1920) // live designs export as a still frame
          : bg.kind === 'loop' ? renderLoopStill(bg.id, bg.params, 1920) // loops export as a still frame
          : bg.kind === 'video' ? bg.thumb
          : null);
    }
    return bgCache.get(key)!;
  };
  const W = 13.33, H = 7.5;

  // Church welcome slide first (Church profile → "Welcome slide in PowerPoint").
  if (church?.pptWelcome && (church.name || church.logo)) {
    const slide = pres.addSlide();
    slide.background = { color: hex(church.color || '#14233D') };
    const ink = hex(textOn(church.color || '#14233D'));
    let y = 1.2;
    if (church.logo) {
      // A logo that can't be read must not stop the export.
      const img = await new Promise<HTMLImageElement>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => res(i);
        setTimeout(() => res(i), 4000);
        i.src = church.logo!;
      });
      const h = 2, w = Math.min(5, (img.width / Math.max(1, img.height)) * h);
      slide.addImage({ data: church.logo, x: (W - w) / 2, y: 0.9, w, h });
      y = 3.1;
    }
    slide.addText(
      [
        { text: church.name, options: { fontSize: 44, bold: true, breakLine: true } },
        ...(church.tagline ? [{ text: church.tagline, options: { fontSize: 20, breakLine: true } }] : []),
        ...(church.welcome ? [{ text: church.welcome, options: { fontSize: 24 } }] : []),
      ],
      { x: 0.8, w: W - 1.6, y, h: H - y - 0.6, align: 'center', valign: 'top', color: ink, fontFace: 'Georgia' },
    );
  }

  // Song title slides use a real PowerPoint title box (like PowerPoint's own "Title Slide"), so
  // PowerPoint's outline, screen readers and Psalter's PowerPoint import all know where each song starts.
  pres.defineSlideMaster({
    title: 'PSALTER_SONG_TITLE',
    objects: [{ placeholder: { options: { name: 'songTitle', type: 'title', x: 0.8, y: 2.2, w: W - 1.6, h: 1.9 }, text: '' } }],
  });

  for (const s of deck) {
    const slide = pres.addSlide(s.kind === 'title' ? { masterName: 'PSALTER_SONG_TITLE' } : undefined);
    if (s.hidden) slide.hidden = true;
    if (s.notes?.trim()) slide.addNotes(s.notes);
    if (s.kind === 'blank') {
      slide.background = { color: '000000' };
      continue;
    }
    const style = styleFor(mainStyle, s);
    const shadow = style.shadow
      ? ({ type: 'outer', blur: 4, offset: 2, angle: 90, color: '000000', opacity: 0.6 } as const)
      : undefined;
    const bgData = bgDataFor(style.background);
    if (bgData?.startsWith('http')) slide.background = { path: bgData };
    else if (bgData) slide.background = { data: bgData };
    else if (style.background.kind === 'color') slide.background = { color: hex(style.background.color) };
    if (style.dim > 0) {
      slide.addShape(pres.ShapeType.rect, {
        x: 0, y: 0, w: W, h: H,
        fill: { color: style.fade === 'white' ? 'FFFFFF' : '000000', transparency: Math.round((1 - style.dim) * 100) },
        line: { type: 'none' },
      });
    }
    const base = {
      x: 0.8, w: W - 1.6, fontFace: style.font, color: hex(style.color), align: style.align, shadow,
      italic: !!style.italic, underline: style.underline ? ({ style: 'sng' } as const) : undefined,
    } as const;

    /** Size, bold, italic, underline, colour and font of one box (the same as on screen). */
    const box = (b: BoxKey) => {
      const t = boxText(style, s.kind, b);
      return {
        fontSize: Math.round(t.size * (s.fontScale ?? 1)), bold: t.bold, italic: t.italic, underline: t.underline ? ({ style: 'sng' } as const) : undefined, color: hex(t.color),
        fontFace: t.font ?? style.font, ...(style[b]?.align ? { align: style[b]!.align } : {}),
      };
    };
    /**
     * Lines as PowerPoint paragraphs: each with its own alignment, highlighted words with their own size, bold,
     * font, colour, raised (x²) or lowered (x₂). The last piece of each line ends it.
     */
    const paras = (lines: string[], r: Rich, t0: TextLook, align: Align | undefined, endLast = false) =>
      lines.flatMap((l, i) => {
        const look = r.looks?.[i], t = withLook(t0, look);
        const parts = linePieces(l, r.spans?.[i]);
        return parts.map(([text, sl], k) => {
          const u = withLook(t, sl);
          return {
            text,
            options: {
              fontSize: Math.round(u.size * (s.fontScale ?? 1)), bold: u.bold, italic: u.italic, underline: u.underline ? ({ style: 'sng' } as const) : undefined, color: hex(u.color),
              fontFace: u.font ?? style.font, superscript: u.script === 'super' || undefined, subscript: u.script === 'sub' || undefined,
              align: look?.align ?? align, breakLine: k === parts.length - 1 && (endLast || i < lines.length - 1),
            },
          };
        });
      });
    const has = (r: Rich) => !!(r.looks?.some(Boolean) || r.spans?.some(Boolean));
    const words = (text: string, r: Rich, b: BoxKey) => (has(r) ? paras(text.split('\n'), r, boxText(style, s.kind, b), style[b]?.align) : text);
    if (s.kind === 'title') {
      slide.addText(words(s.title ?? '', richOf(s, 'title'), 'head'), { ...base, placeholder: 'songTitle', y: 2.2, h: 1.9, valign: 'bottom', ...box('head') });
      if (s.subtitle?.trim()) {
        slide.addText(words(s.subtitle, richOf(s, 'subtitle'), 'body'), { ...base, y: 4.2, h: 1.2, valign: 'top', ...box('body') });
      }
    } else if (s.kind === 'note') {
      slide.addText(
        [
          ...paras((s.title ?? '').split('\n'), richOf(s, 'title'), boxText(style, s.kind, 'head'), style.head?.align, true),
          ...paras(s.lines, richOf(s, 'lines'), boxText(style, s.kind, 'body'), style.body?.align, true),
        ],
        { ...base, y: 0.5, h: H - 1.5, valign: 'middle' },
      );
    } else {
      const chordMode = s.lines.some((l) => l.includes('\n'));
      slide.addText(chordMode ? s.lines.join('\n') : words(s.lines.join('\n'), richOf(s, 'lines'), 'body'), {
        ...base,
        y: style.valign === 'bottom' ? H * 0.45 : 0.5,
        h: style.valign === 'bottom' ? H * 0.45 : H - 1.4,
        valign: style.valign === 'bottom' ? 'bottom' : 'middle',
        ...box('body'),
        fontFace: chordMode ? 'Consolas' : style.font,
        lineSpacingMultiple: (style.lineSpacing ?? 1.3) - 0.2,
      });
    }
    // Text boxes placed anywhere on the slide.
    for (const b of s.boxes ?? []) {
      if (!b.text.trim()) continue;
      const r = { looks: b.looks, spans: b.spans };
      slide.addText(has(r) ? paras(b.text.split('\n'), r, { ...freeText(style, b), size: b.size / (s.fontScale ?? 1) }, b.align ?? 'center') : b.text, {
        x: b.x * W, y: b.y * H, w: b.w * W, h: Math.min(H, (b.text.split('\n').length * b.size * (style.lineSpacing ?? 1.3)) / 72 + 0.2),
        fontFace: b.font ?? style.font, fontSize: Math.round(b.size), bold: !!b.bold, italic: !!b.italic, underline: b.underline ? { style: 'sng' } : undefined,
        color: hex(b.color ?? style.color), align: b.align ?? 'center', valign: 'top', shadow, margin: 0,
      });
    }
    if (s.credit) {
      slide.addText(s.credit, { x: 0.5, y: H - 0.55, w: W - 1, h: 0.35, fontSize: 11, color: hex(style.color), align: 'center', fontFace: 'Arial', transparency: 30 });
    }
  }
  const blob = (await pres.write({ outputType: 'blob' })) as Blob;
  await saveFile(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), `${safeName(fileName)}.pptx`);
}
