/** PowerPoint (.pptx) export, same layout as the on-screen slides. Loaded on demand. */
import { renderLoopStill } from './loops';
import { boxText, freeText, holdsPicture, pictureCrop, linePieces, richOf, styleFor, withLook, type SlideShape, type Align, type BoxKey, type DeckSlide, type Rich, type SlideBackground, type SlideStyle, type TextLook } from './sets';
import { renderDesign } from './designs';
import { SHADOW, drawShapeOn } from './shapeDraw';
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

/** PowerPoint's outline dashes. */
const DASH_PPT = { solid: 'solid', dot: 'sysDot', dash: 'dash', dashdot: 'dashDot', long: 'lgDash' } as const;
/** A shadow as PowerPoint wants it (points), or undefined. */
function pptShadow(d: { shadow?: 'br' | 'b' | 'c' | 'inner'; shadowColor?: string }) {
  if (!d.shadow) return undefined;
  const [x, y, b] = SHADOW[d.shadow];
  const color = d.shadowColor && /^#/.test(d.shadowColor) ? hex(d.shadowColor) : '000000';
  return { type: d.shadow === 'inner' ? ('inner' as const) : ('outer' as const), angle: Math.round((Math.atan2(y, x || 0.0001) * 180) / Math.PI + 360) % 360, blur: b, offset: Math.hypot(x, y), color, opacity: 0.6 };
}
/** Shapes PowerPoint has no match for (library shapes, icons, gradients): drawn as a picture, with room for shadows and arrow heads. */
const PIC_PAD = 0.12;
function shapePicture(sh: SlideShape): string {
  const k = 1920 / 13.333, W = 13.333, H = 7.5, pad = PIC_PAD * k;
  const c = document.createElement('canvas');
  c.width = Math.max(4, Math.round(sh.w * W * k + pad * 2));
  c.height = Math.max(4, Math.round(sh.h * H * k + pad * 2));
  const ctx = c.getContext('2d')!;
  drawShapeOn(ctx, { ...sh, rot: undefined, flipH: undefined, flipV: undefined }, pad, pad, sh.w * W * k, sh.h * H * k, (p) => (p / 72) * k);
  return c.toDataURL('image/png');
}

/** A cropped picture: just the part kept, as its own picture (PowerPoint then shows it as cropped in Psalter). */
async function cropPicture(src: string, cr: [number, number, number, number]): Promise<string> {
  const img = await new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  if (!img || !img.width) return src;
  const sx = cr[0] * img.width, sy = cr[1] * img.height;
  const sw = Math.max(1, (1 - cr[0] - cr[2]) * img.width), sh = Math.max(1, (1 - cr[1] - cr[3]) * img.height);
  const c = document.createElement('canvas');
  c.width = Math.round(sw);
  c.height = Math.round(sh);
  c.getContext('2d')!.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return src.startsWith('data:image/png') ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.92);
}

export async function exportPptx(deck: DeckSlide[], mainStyle: SlideStyle, fileName: string, church?: ChurchProfile): Promise<void> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pres = new PptxGenJS();
  pres.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5 in
  pres.title = fileName;
  pres.company = 'Psalter';

  // Cropped pictures in frames: cut once, before the slides are made.
  const cropped = new Map<SlideShape, string>();
  for (const sl of deck) for (const sh of (sl.shapes ?? []) as SlideShape[]) {
    const cr = holdsPicture(sh.kind) ? pictureCrop(sh) : null;
    if (cr && sh.image) cropped.set(sh, await cropPicture(sh.image, cr));
  }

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
    // A blank slide is a black screen, unless words, shapes or pictures were put on it.
    if (s.kind === 'blank' && !s.boxes?.length && !s.shapes?.length) {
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
    /** Shapes and picture frames: behind the words, or in front of them. */
    const kinds = {
      rect: pres.ShapeType.rect, round: pres.ShapeType.roundRect, ellipse: pres.ShapeType.ellipse, triangle: pres.ShapeType.triangle,
      arrow: pres.ShapeType.rightArrow, star: pres.ShapeType.star5, line: pres.ShapeType.line, frame: pres.ShapeType.rect,
    } as const;
    const addShapes = (front: boolean) => {
      for (const sh of (s.shapes ?? []) as SlideShape[]) {
        if (!!sh.front !== front) continue;
        const pos = { x: sh.x * W, y: sh.y * H, w: sh.w * W, h: sh.h * H };
        const turn = { ...(sh.rot ? { rotate: sh.rot } : {}), ...(sh.flipH ? { flipH: true } : {}), ...(sh.flipV ? { flipV: true } : {}) };
        const line = sh.line ? { color: hex(sh.line), width: sh.lineW ?? 2, dashType: DASH_PPT[sh.dash ?? 'solid'] } : ({ type: 'none' } as const);
        if (sh.kind === 'line') {
          slide.addShape(kinds.line, {
            x: pos.x, y: pos.y + pos.h / 2, w: pos.w, h: 0, ...turn,
            line: { color: hex(sh.line ?? sh.fill ?? '#FFFFFF'), width: sh.lineW ?? 3, dashType: DASH_PPT[sh.dash ?? 'solid'], ...(sh.head === 'arrow' ? { beginArrowType: 'triangle' as const } : {}), ...(sh.tail === 'arrow' ? { endArrowType: 'triangle' as const } : {}) },
          });
          continue;
        }
        if (sh.kind === 'path' || sh.kind === 'icon' || (sh.grad && !sh.image)) {
          slide.addImage({ data: shapePicture(sh), x: pos.x - PIC_PAD, y: pos.y - PIC_PAD, w: pos.w + PIC_PAD * 2, h: pos.h + PIC_PAD * 2, ...turn });
          continue;
        }
        if (sh.image && holdsPicture(sh.kind)) {
          const cut = cropped.get(sh);
          if (cut) slide.addImage({ data: cut, ...pos, ...turn, rounding: sh.kind === 'ellipse' || undefined });
          else slide.addImage({ data: sh.image, ...pos, ...turn, sizing: { type: sh.fit === 'contain' ? 'contain' : 'cover', w: pos.w, h: pos.h }, rounding: sh.kind === 'ellipse' || undefined });
          if (sh.line) slide.addShape(sh.kind === 'ellipse' ? kinds.ellipse : kinds.rect, { ...pos, ...turn, fill: { type: 'none' }, line });
          continue;
        }
        if (sh.kind === 'frame' && !sh.fill && !sh.line) continue;
        slide.addShape(kinds[sh.kind as keyof typeof kinds], {
          ...pos, ...turn, fill: sh.fill ? { color: hex(sh.fill), ...(sh.clear ? { transparency: Math.round(sh.clear * 100) } : {}) } : { type: 'none' }, line, shadow: pptShadow(sh),
          ...(sh.kind === 'round' ? { rectRadius: Math.min(pos.w, pos.h) * 0.18 } : {}),
        });
      }
    };
    addShapes(false);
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
        strike: t.strike ? ('sngStrike' as const) : undefined, highlight: t.mark ? hex(t.mark) : undefined,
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
              strike: u.strike ? ('sngStrike' as const) : undefined, highlight: u.mark ? hex(u.mark) : undefined,
              bullet: look?.list === 'number' ? { type: 'number' as const } : look?.list === 'bullet' ? true : undefined,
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
    } else if (s.kind === 'lyrics') {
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
        strike: b.strike ? 'sngStrike' : undefined, highlight: b.mark ? hex(b.mark) : undefined,
        color: hex(b.color ?? style.color), align: b.align ?? 'center', valign: 'top', shadow: pptShadow(b) ?? shadow, margin: b.fill || b.line ? [6, 9, 6, 9] : 0,
        ...(b.fill ? { fill: { color: hex(b.fill), ...(b.clear ? { transparency: Math.round(b.clear * 100) } : {}) } } : {}),
        ...(b.line ? { line: { color: hex(b.line), width: b.lineW ?? 1.5, dashType: DASH_PPT[b.dash ?? 'solid'] } } : {}),
        ...(b.radius && (b.fill || b.line) ? { shape: pres.ShapeType.roundRect, rectRadius: Math.min(0.5, b.radius * 0.55) } : {}),
        ...(b.glow ? { glow: { size: b.glow.size, opacity: 0.75, color: hex(b.glow.color) } } : {}),
        ...(b.rot ? { rotate: b.rot } : {}),
        ...(b.dir === 'v90' ? { vert: 'vert' as const } : b.dir === 'v270' ? { vert: 'vert270' as const } : b.dir === 'stack' ? { vert: 'wordArtVert' as const } : {}),
      });
    }
    addShapes(true);
    if (s.credit) {
      slide.addText(s.credit, { x: 0.5, y: H - 0.55, w: W - 1, h: 0.35, fontSize: 11, color: hex(style.color), align: 'center', fontFace: 'Arial', transparency: 30 });
    }
  }
  const blob = (await pres.write({ outputType: 'blob' })) as Blob;
  await saveFile(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), `${safeName(fileName)}.pptx`);
}
