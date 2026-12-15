/** PDF of the slides: each slide is painted like it looks on screen, one per page. No print window, works offline. */
import { renderDesign } from './designs';
import { renderLoopStill } from './loops';
import { boxText, linePieces, lineText, spanText, styleFor, type BoxKey, type DeckSlide, type SlideBackground, type SlideStyle } from './sets';

const W = 1600, H = 900;
const pt = (n: number) => (n / (13.33 * 72)) * W;
const FAMILY: Record<string, string> = { Inter: 'Inter, sans-serif', Lora: 'Lora, Georgia, serif', Montserrat: 'Montserrat, sans-serif', Arial: 'Arial, sans-serif' };
const family = (f: string) => FAMILY[f] ?? `"${f.replace(/"/g, '')}", Inter, sans-serif`;

type Pictures = Map<string, HTMLImageElement | null>;

const load = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = src;
  });

async function picture(bg: SlideBackground, cache: Pictures): Promise<HTMLImageElement | null> {
  if (bg.kind === 'color' || bg.kind === 'gradient') return null;
  const key = JSON.stringify(bg);
  if (!cache.has(key)) {
    const src = bg.kind === 'image' ? bg.dataUrl : bg.kind === 'video' ? bg.thumb : bg.kind === 'design' ? renderDesign(bg.id, W) : renderLoopStill(bg.id, bg.params, W);
    cache.set(key, await load(src));
  }
  return cache.get(key)!;
}

/** Words of a line drawn with their own look (highlighted words). */
interface Run { text: string; size: number; weight: number; italic?: boolean; underline?: boolean; color?: string; w?: number }
interface Row { runs?: Run[]; text: string; size: number; weight: number; lh: number; gap: number; pre?: boolean; alpha?: number; italic?: boolean; underline?: boolean; color?: string; max?: number }

/** The lines of a slide with their sizes (the same numbers as SlideView). */
function rowsOf(slide: DeckSlide, style: SlideStyle, boxed: boolean): Row[] {
  const fs = (n: number) => pt(n * (slide.fontScale ?? 1));
  /** Size, weight, italic, underline and colour of one box (the same as SlideView). */
  const box = (b: BoxKey, weight = 700) => {
    const t = boxText(style, slide.kind, b);
    return { size: fs(t.size), weight: t.bold ? weight : 400, italic: t.italic, underline: t.underline, color: style[b]?.color, max: style[b]?.width ? style[b]!.width! * W : undefined };
  };
  if (slide.kind === 'title') {
    const rows: Row[] = [{ text: boxed ? (slide.title ?? '').toUpperCase() : slide.title ?? '', ...box('head', boxed ? 600 : 700), lh: boxed ? 1.1 : 1.15, gap: 0 }];
    if (slide.subtitle?.trim()) rows.push({ text: slide.subtitle, ...box('body'), lh: 1.5, gap: pt(boxed ? 14 : 10), alpha: 0.88 });
    return rows;
  }
  if (slide.kind === 'note')
    return [
      { text: slide.title ?? '', ...box('head'), lh: 1.5, gap: 0 },
      ...slide.lines.map((text, i) => {
        const l = slide.lineLooks?.[i];
        const t = lineText(style, slide.kind, l);
        const sp = slide.lineSpans?.[i];
        const runs: Run[] | undefined = sp?.length
          ? linePieces(text, sp).map(([tx, sl]) => {
              const u = spanText(style, slide.kind, l, sl);
              return { text: tx, size: fs(u.size), weight: u.bold ? 700 : 400, italic: u.italic, underline: u.underline, color: sl?.color ?? l?.color ?? style.body?.color };
            })
          : undefined;
        return {
          runs, text, size: fs(t.size), weight: t.bold ? 700 : 400, italic: t.italic, underline: t.underline, color: l?.color ?? style.body?.color, max: style.body?.width ? style.body.width * W : undefined, lh: 1.5, gap: pt(6) };
      }),
    ];
  if (slide.kind === 'lyrics')
    return slide.lines.map((text) => ({ text, ...box('body'), lh: style.lineSpacing ?? 1.3, gap: 0, pre: text.includes('\n') }));
  return [];
}

function paintBackground(c: CanvasRenderingContext2D, style: SlideStyle, img: HTMLImageElement | null) {
  const bg = style.background;
  c.fillStyle = bg.kind === 'color' ? bg.color : '#000';
  if (bg.kind === 'gradient') {
    const a = ((bg.angle - 90) * Math.PI) / 180;
    const r = (Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a))) / 2;
    const g = c.createLinearGradient(W / 2 - Math.cos(a) * r, H / 2 - Math.sin(a) * r, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
    g.addColorStop(0, bg.from);
    g.addColorStop(1, bg.to);
    c.fillStyle = g;
  }
  c.fillRect(0, 0, W, H);
  if (img) {
    const k = Math.max(W / img.width, H / img.height);
    c.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
  }
  if (style.dim > 0) {
    c.fillStyle = `rgba(${style.fade === 'white' ? '255,255,255' : '0,0,0'},${style.dim})`;
    c.fillRect(0, 0, W, H);
  }
}

/** Break a line where it no longer fits, like the screen does. */
function wrap(c: CanvasRenderingContext2D, line: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of line.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && c.measureText(next).width > max) {
      out.push(cur);
      cur = word;
    } else cur = next;
  }
  return [...out, cur];
}

async function paint(c: CanvasRenderingContext2D, slide: DeckSlide, base: SlideStyle, cache: Pictures) {
  const style = styleFor(base, slide);
  const img = await picture(style.background, cache);
  const boxed = slide.kind === 'title' && !!style.titleBox;
  const font = (r: Row) => `${r.italic ? 'italic ' : ''}${r.weight} ${r.size}px ${r.pre ? '"JetBrains Mono", monospace' : family(style.font)}`;
  const max = boxed ? W * 0.78 - pt(88) : W * 0.88;
  const out: (Row & { w: number })[] = [];
  for (const r of rowsOf(slide, style, boxed)) {
    if (r.runs) {
      // Highlighted words keep their own look on one line (made a little smaller if the line is too wide).
      for (const u of r.runs) await document.fonts?.load(font({ ...r, ...u }), u.text || 'a').catch(() => undefined);
      const widths = r.runs.map((u) => { c.font = font({ ...r, ...u }); return c.measureText(u.text).width; });
      const total = widths.reduce((a, b) => a + b, 0), lim = r.max ?? max;
      const k = total > lim ? lim / total : 1;
      const runs = r.runs.map((u, i) => ({ ...u, size: u.size * k, w: widths[i]! * k }));
      out.push({ ...r, runs, size: Math.max(...runs.map((u) => u.size)), w: total * k });
      continue;
    }
    await document.fonts?.load(font(r), r.text || 'a').catch(() => undefined);
    c.font = font(r);
    r.text.split('\n').forEach((line, n) => {
      const pieces = r.pre ? [line] : wrap(c, line, r.max ?? max);
      pieces.forEach((text, k) => out.push({ ...r, text, gap: n || k ? 0 : r.gap, w: c.measureText(text).width }));
    });
  }
  c.save();
  paintBackground(c, style, img);
  const total = out.reduce((n, r) => n + r.gap + r.size * r.lh, 0);
  let y = style.valign === 'bottom' ? H - W * 0.07 - total : (H - total) / 2;
  if (boxed) {
    const bw = Math.min(W * 0.78, Math.max(...out.map((r) => r.w)) + pt(88)), bh = total + pt(56);
    const left = style.align === 'left' ? W * 0.06 : style.align === 'right' ? W * 0.94 - bw : (W - bw) / 2;
    if (style.valign === 'bottom') y -= pt(28);
    c.fillStyle = 'rgba(30,30,34,0.86)';
    c.fillRect(left, y - pt(28), bw, bh);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = pt(1.5);
    c.strokeRect(left + pt(10), y - pt(18), bw - pt(20), bh - pt(20));
    c.translate(left + bw / 2 - W / 2, 0);
  }
  const align = boxed ? 'center' : style.align;
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  c.fillStyle = boxed ? '#FFFFFF' : style.color;
  if (style.shadow && !boxed) {
    c.shadowColor = 'rgba(0,0,0,.65)';
    c.shadowBlur = pt(6);
    c.shadowOffsetY = pt(2);
  }
  for (const r of out) {
    y += r.gap;
    c.font = font(r);
    c.globalAlpha = r.alpha ?? 1;
    c.fillStyle = r.color ?? (boxed ? '#FFFFFF' : style.color);
    const x = align === 'left' ? W * 0.06 : align === 'right' ? W * 0.94 - r.w : (W - r.w) / 2;
    const mid = y + (r.size * r.lh) / 2;
    if (r.runs) {
      let rx = x;
      for (const u of r.runs) {
        c.font = font({ ...r, ...u });
        c.fillStyle = u.color ?? r.color ?? style.color;
        c.fillText(u.text, rx, mid);
        if (u.underline && u.text.trim()) c.fillRect(rx, mid + u.size * 0.42, u.w ?? 0, Math.max(1, u.size * 0.05));
        rx += u.w ?? 0;
      }
      y += r.size * r.lh;
      continue;
    }
    c.fillText(r.text, x, mid);
    if (r.underline && r.text.trim()) c.fillRect(x, mid + r.size * 0.42, r.w, Math.max(1, r.size * 0.05));
    y += r.size * r.lh;
  }
  c.restore();
  // Text boxes placed anywhere on the slide.
  for (const b of slide.boxes ?? []) {
    if (!b.text.trim()) continue;
    const size = pt(b.size), lh = style.lineSpacing ?? 1.3;
    const f = `${b.italic ? 'italic ' : ''}${b.bold ? 700 : 400} ${size}px ${family(style.font)}`;
    await document.fonts?.load(f, b.text).catch(() => undefined);
    c.save();
    c.font = f;
    c.fillStyle = b.color ?? style.color;
    c.textBaseline = 'middle';
    if (style.shadow) { c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = pt(6); c.shadowOffsetY = pt(2); }
    let y = b.y * H;
    for (const line of b.text.split('\n')) for (const t of wrap(c, line, b.w * W)) {
      const tw = c.measureText(t).width;
      const x = b.align === 'left' ? b.x * W : b.align === 'right' ? (b.x + b.w) * W - tw : b.x * W + (b.w * W - tw) / 2;
      const mid = y + (size * lh) / 2;
      c.fillText(t, x, mid);
      if (b.underline && t.trim()) c.fillRect(x, mid + size * 0.42, tw, Math.max(1, size * 0.05));
      y += size * lh;
    }
    c.restore();
  }
  if (slide.credit) {
    c.save();
    c.globalAlpha = 0.7;
    c.fillStyle = style.color;
    c.font = `400 ${pt(11)}px Inter, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    c.fillText(slide.credit, W / 2, H * 0.97, W * 0.94);
    c.restore();
  }
}

/** One PDF page (16:9) per picture. */
function pdfOf(pages: Uint8Array[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const at: number[] = [];
  let size = 0;
  const add = (d: string | Uint8Array) => {
    const b = typeof d === 'string' ? enc.encode(d) : d;
    parts.push(b);
    size += b.length;
  };
  const obj = (n: number, body: () => void) => {
    at[n] = size;
    add(`${n} 0 obj\n`);
    body();
    add('\nendobj\n');
  };
  add('%PDF-1.4\n');
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`));
  pages.forEach((jpg, i) => {
    const n = 3 + i * 3, draw = 'q 960 0 0 540 0 0 cm /S Do Q';
    obj(n, () => add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /XObject << /S ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`));
    obj(n + 1, () => add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    obj(n + 2, () => {
      add(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
      add(jpg);
      add('\nendstream');
    });
  });
  const xref = size;
  add(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  add(`trailer\n<< /Size ${at.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}

/** The slides as a PDF (hidden slides are left out). */
export async function deckPdf(deck: DeckSlide[], style: SlideStyle, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const shown = deck.filter((d) => !d.hidden);
  if (!shown.length) throw new Error('There are no slides to save.');
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('This device could not draw the slides.');
  const cache: Pictures = new Map();
  const pages: Uint8Array[] = [];
  for (const [i, s] of shown.entries()) {
    await paint(c, s, style, cache);
    const jpg = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.9));
    if (!jpg) throw new Error('This device could not draw the slides.');
    pages.push(new Uint8Array(await jpg.arrayBuffer()));
    onProgress?.(i + 1, shown.length);
  }
  return pdfOf(pages);
}
