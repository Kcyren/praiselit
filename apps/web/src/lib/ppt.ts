/** PowerPoint (.pptx) export, same layout as the on-screen slides. Loaded on demand. */
import { styleFor, type DeckSlide, type SlideBackground, type SlideStyle } from './sets';
import { renderDesign } from './designs';

function gradientPng(bg: Extract<SlideBackground, { kind: 'gradient' }>): string {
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
  return c.toDataURL('image/png');
}

const hex = (c: string) => c.replace('#', '').toUpperCase();

export async function exportPptx(deck: DeckSlide[], mainStyle: SlideStyle, fileName: string): Promise<void> {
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
        bg.kind === 'gradient' ? gradientPng(bg)
          : bg.kind === 'image' ? bg.dataUrl
          : bg.kind === 'design' ? renderDesign(bg.id, 1920) // live designs export as a still frame
          : null);
    }
    return bgCache.get(key)!;
  };
  const W = 13.33, H = 7.5;

  for (const s of deck) {
    const slide = pres.addSlide();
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
    } as const;

    if (s.kind === 'title') {
      slide.addText(
        [
          { text: s.title ?? '', options: { fontSize: Math.round(style.fontSize * (s.fontScale ?? 1) * 1.35), bold: true, breakLine: true } },
          { text: s.subtitle ?? '', options: { fontSize: Math.round(style.fontSize * (s.fontScale ?? 1) * 0.6) } },
        ],
        { ...base, y: 0.5, h: H - 1.5, valign: 'middle' },
      );
    } else if (s.kind === 'note') {
      slide.addText(
        [
          { text: s.title ?? '', options: { fontSize: Math.round(style.fontSize * (s.fontScale ?? 1) * 1.2), bold: true, breakLine: true } },
          ...s.lines.map((l) => ({ text: l, options: { fontSize: Math.round(style.fontSize * (s.fontScale ?? 1) * 0.75), breakLine: true } })),
        ],
        { ...base, y: 0.5, h: H - 1.5, valign: 'middle' },
      );
    } else {
      const chordMode = s.lines.some((l) => l.includes('\n'));
      slide.addText(s.lines.join('\n'), {
        ...base,
        y: style.valign === 'bottom' ? H * 0.45 : 0.5,
        h: style.valign === 'bottom' ? H * 0.45 : H - 1.4,
        valign: style.valign === 'bottom' ? 'bottom' : 'middle',
        fontSize: Math.round(style.fontSize * (s.fontScale ?? 1)),
        bold: style.bold,
        fontFace: chordMode ? 'Consolas' : style.font,
        lineSpacingMultiple: 1.1,
      });
    }
    if (s.credit) {
      slide.addText(s.credit, { x: 0.5, y: H - 0.55, w: W - 1, h: 0.35, fontSize: 11, color: hex(style.color), align: 'center', fontFace: 'Arial', transparency: 30 });
    }
  }
  await pres.writeFile({ fileName: `${fileName.replace(/[\\/:*?"<>|]+/g, '-')}.pptx` });
}
