/** PDF of the slides: each slide is painted like it looks on screen, one per page. No print window, works offline. */
import { renderDesign } from './designs';
import { renderLoopStill } from './loops';
import { SHADOW, dashArray, drawShapeOn } from './shapeDraw';
import { boxText, freeText, holdsPicture, pictureCrop, withAlpha, linePieces, richOf, styleFor, withLook, type SlideShape, type Align, type BoxKey, type BoxLook, type DeckSlide, type Rich, type SlideBackground, type SlideStyle, type Span, type TextLook } from './sets';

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
interface Run { text: string; size: number; weight: number; italic?: boolean; underline?: boolean; color?: string; font?: string; script?: 'super' | 'sub'; w?: number; strike?: boolean; mark?: string }
interface Row {
  runs?: Run[]; text: string; size: number; weight: number; lh: number; gap: number; pre?: boolean; alpha?: number; italic?: boolean; underline?: boolean; color?: string; max?: number;
  font?: string; align?: Align; strike?: boolean; mark?: string;
  /** The last piece of a line that wrapped (justified lines leave it as it is). */
  last?: boolean;
}

/** A line cut into its pieces, each with its look (the same numbers as SlideView). */
function runsOf(line: string, sp: Span[] | null | undefined, t: TextLook, look: BoxLook | null | undefined, color: string | undefined, weight: number, fs: (n: number) => number): Run[] {
  return linePieces(line, sp).map(([text, sl]) => {
    const u = withLook(t, sl);
    return { text, size: fs(u.size) * (u.script ? 0.62 : 1), weight: u.bold ? weight : 400, italic: u.italic, underline: u.underline, color: sl?.color ?? look?.color ?? color, font: u.font, script: u.script, strike: u.strike, mark: u.mark };
  });
}

/** One line as a row: its look, and its highlighted words as runs. */
function lineRow(line: string, look: BoxLook | null | undefined, sp: Span[] | null | undefined, t: TextLook, color: string | undefined, weight: number, fs: (n: number) => number, o: Partial<Row> & { lh: number; gap: number }): Row {
  return {
    runs: sp?.length ? runsOf(line, sp, t, look, color, weight, fs) : undefined, text: line, size: fs(t.size), weight: t.bold ? weight : 400, italic: t.italic, underline: t.underline,
    color: look?.color ?? color, font: t.font, strike: t.strike, mark: t.mark, ...o,
  };
}
/** A bullet (•) or number in front of a line in a list. */
function listed(r: Row, look: BoxLook | null | undefined, n: number): Row {
  if (!look?.list) return r;
  const mark = look.list === 'number' ? `${n}. ` : '• ';
  return r.runs ? { ...r, text: mark + r.text, runs: [{ text: mark, size: r.size, weight: r.weight, italic: r.italic, color: r.color, font: r.font }, ...r.runs] } : { ...r, text: mark + r.text };
}

/** The lines of a slide with their sizes (the same numbers as SlideView). */
function rowsOf(slide: DeckSlide, style: SlideStyle, boxed: boolean): Row[] {
  const fs = (n: number) => pt(n * (slide.fontScale ?? 1));
  /** The lines of one box, each with its own look. */
  const rows = (lines: string[], r: Rich, b: BoxKey, o: { weight?: number; lh: number; gap: number; each?: number; alpha?: number; upper?: boolean }): Row[] => {
    const base = boxText(style, slide.kind, b), weight = o.weight ?? 700, color = style[b]?.color;
    const max = style[b]?.width ? style[b]!.width! * W : undefined;
    let n = 0;
    return lines.map((line0, i) => {
      const look = r.looks?.[i];
      n = look?.list === 'number' ? n + 1 : 0;
      const line = o.upper ? line0.toUpperCase() : line0;
      return listed(lineRow(line, look, r.spans?.[i], withLook(base, look), color, weight, fs, { align: look?.align ?? style[b]?.align, max, lh: o.lh, gap: i === 0 ? o.gap : o.each ?? 0, alpha: o.alpha }), look, n);
    });
  };
  if (slide.kind === 'title') {
    const out = rows((slide.title ?? '').split('\n'), richOf(slide, 'title'), 'head', { weight: boxed ? 600 : 700, lh: boxed ? 1.1 : 1.15, gap: 0, upper: boxed });
    if (slide.subtitle?.trim()) out.push(...rows(slide.subtitle.split('\n'), richOf(slide, 'subtitle'), 'body', { lh: 1.5, gap: pt(boxed ? 14 : 10), alpha: 0.88 }));
    return out;
  }
  if (slide.kind === 'note')
    return [...rows((slide.title ?? '').split('\n'), richOf(slide, 'title'), 'head', { lh: 1.5, gap: 0 }), ...rows(slide.lines, richOf(slide, 'lines'), 'body', { lh: 1.5, gap: pt(6), each: pt(6) })];
  if (slide.kind === 'lyrics') {
    const lh = style.lineSpacing ?? 1.3;
    const words = rows(slide.lines, richOf(slide, 'lines'), 'body', { lh, gap: 0 });
    // Lines with chords above the words are drawn as they are (no looks of their own).
    return slide.lines.map((text, i) => (text.includes('\n') ? { ...words[i]!, runs: undefined, text, pre: true, font: undefined, align: style.body?.align } : words[i]!));
  }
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
  const font = (r: { italic?: boolean; weight: number; size: number; pre?: boolean; font?: string }) =>
    `${r.italic ? 'italic ' : ''}${r.weight} ${r.size}px ${r.pre ? '"JetBrains Mono", monospace' : family(r.font ?? style.font)}`;
  const max = boxed ? W * 0.78 - pt(88) : W * 0.88;
  const out = await layout(c, rowsOf(slide, style, boxed), max, font);
  c.save();
  paintBackground(c, style, img);
  const shapes = await shapeImages(slide, cache);
  for (const sh of slide.shapes ?? []) if (!sh.front) drawShape(c, sh, shapes);
  const total = out.reduce((n, r) => n + r.gap + r.size * r.lh, 0);
  let y = style.valign === 'bottom' ? H - W * 0.07 - total : (H - total) / 2;
  let left = W * 0.06, right = W * 0.94;
  if (boxed) {
    const bw = Math.min(W * 0.78, Math.max(...out.map((r) => r.w)) + pt(88)), bh = total + pt(56);
    const bx = style.align === 'left' ? W * 0.06 : style.align === 'right' ? W * 0.94 - bw : (W - bw) / 2;
    if (style.valign === 'bottom') y -= pt(28);
    c.fillStyle = 'rgba(30,30,34,0.86)';
    c.fillRect(bx, y - pt(28), bw, bh);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = pt(1.5);
    c.strokeRect(bx + pt(10), y - pt(18), bw - pt(20), bh - pt(20));
    c.translate(bx + bw / 2 - W / 2, 0);
    left = (W - bw) / 2 + pt(44);
    right = (W + bw) / 2 - pt(44);
  }
  c.textBaseline = 'middle';
  c.textAlign = 'left';
  if (style.shadow && !boxed) {
    c.shadowColor = 'rgba(0,0,0,.65)';
    c.shadowBlur = pt(6);
    c.shadowOffsetY = pt(2);
  }
  for (const r of out) {
    y += r.gap;
    c.globalAlpha = r.alpha ?? 1;
    drawRow(c, r, r.align ?? (boxed ? 'center' : style.align), left, right, y, boxed ? '#FFFFFF' : style.color, font);
    y += r.size * r.lh;
  }
  c.restore();
  // Text boxes placed anywhere on the slide.
  for (const b of slide.boxes ?? []) {
    if (!b.text.trim()) continue;
    const lh = style.lineSpacing ?? 1.3, fs = (n: number) => pt(n * (slide.fontScale ?? 1));
    const t0 = freeText(style, b);
    let n = 0;
    const lines: Row[] = b.text.split('\n').map((line, i) => {
      const look = b.looks?.[i];
      n = look?.list === 'number' ? n + 1 : 0;
      return listed(lineRow(line, look, b.spans?.[i], withLook(t0, look), b.color, 700, fs, { align: look?.align ?? b.align ?? 'center', max: b.w * W - (b.fill || b.line ? pt(24) : 0), lh, gap: 0 }), look, n);
    });
    // A box with a fill or border: room inside, the box drawn first (with its shadow), turned with the words.
    const boxed = !!(b.fill || b.line), px = boxed ? pt(12) : 0, py = boxed ? pt(8) : 0;
    const rows = await layout(c, lines, b.w * W - px * 2, font);
    const bw = b.w * W, bh = rows.reduce((n, r) => n + r.size * r.lh, 0) + py * 2, bx = b.x * W, by0 = b.y * H;
    c.save();
    const turn = (b.rot ?? 0) + (b.dir === 'v90' ? 90 : b.dir === 'v270' ? -90 : 0);
    if (turn || b.flipH || b.flipV) {
      c.translate(bx + bw / 2, by0 + bh / 2);
      c.rotate((turn * Math.PI) / 180);
      c.scale(b.flipH ? -1 : 1, b.flipV ? -1 : 1);
      c.translate(-(bx + bw / 2), -(by0 + bh / 2));
    }
    const shade = () => {
      if (b.shadow && b.shadow !== 'inner') { const [ox, oy, bl] = SHADOW[b.shadow]; c.shadowColor = b.shadowColor ?? 'rgba(0,0,0,.6)'; c.shadowOffsetX = pt(ox); c.shadowOffsetY = pt(oy); c.shadowBlur = pt(bl); }
      else if (b.glow) { c.shadowColor = b.glow.color; c.shadowBlur = pt(b.glow.size) * 1.5; }
    };
    if (boxed) {
      const p = new Path2D();
      p.roundRect(bx, by0, bw, bh, b.radius ? pt(b.radius * 40) : 0);
      shade();
      if (b.fill) {
        if (b.grad) {
          const a = ((b.grad.angle - 90) * Math.PI) / 180, r = Math.hypot(bw, bh) / 2, cx = bx + bw / 2, cy = by0 + bh / 2;
          const g = c.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          g.addColorStop(0, withAlpha(b.fill, b.clear)); g.addColorStop(1, withAlpha(b.grad.to, b.clear));
          c.fillStyle = g;
        } else c.fillStyle = withAlpha(b.fill, b.clear);
        c.fill(p);
      }
      c.shadowColor = 'transparent';
      if (b.line) {
        const lw = Math.max(1, pt(b.lineW ?? 1.5));
        c.strokeStyle = b.line; c.lineWidth = lw;
        const da = dashArray(b.dash, lw);
        if (da) c.setLineDash(da);
        c.stroke(p);
        c.setLineDash([]);
      }
    }
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    if (!boxed && (b.shadow || b.glow)) shade();
    else if (!boxed && style.shadow) { c.shadowColor = 'rgba(0,0,0,.65)'; c.shadowBlur = pt(6); c.shadowOffsetY = pt(2); }
    let by = by0 + py;
    for (const r of rows) {
      drawRow(c, r, r.align ?? 'center', bx + px, bx + bw - px, by, b.color ?? style.color, font);
      by += r.size * r.lh;
    }
    c.restore();
  }
  for (const sh of slide.shapes ?? []) if (sh.front) drawShape(c, sh, shapes);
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

type FontOf = (r: { italic?: boolean; weight: number; size: number; pre?: boolean; font?: string }) => string;

/** Rows measured: plain lines wrap where they no longer fit; lines with highlighted words stay one line (smaller if too wide). */
async function layout(c: CanvasRenderingContext2D, rows: Row[], max: number, font: FontOf): Promise<(Row & { w: number })[]> {
  const out: (Row & { w: number })[] = [];
  for (const r of rows) {
    if (r.runs) {
      for (const u of r.runs) await document.fonts?.load(font({ ...r, ...u }), u.text || 'a').catch(() => undefined);
      const widths = r.runs.map((u) => { c.font = font({ ...r, ...u }); return c.measureText(u.text).width; });
      const total = widths.reduce((a, b) => a + b, 0), lim = r.max ?? max;
      const k = total > lim ? lim / total : 1;
      const runs = r.runs.map((u, i) => ({ ...u, size: u.size * k, w: widths[i]! * k }));
      out.push({ ...r, runs, size: Math.max(...runs.filter((u) => !u.script).map((u) => u.size), r.size * k), w: total * k });
      continue;
    }
    await document.fonts?.load(font(r), r.text || 'a').catch(() => undefined);
    c.font = font(r);
    r.text.split('\n').forEach((line, n) => {
      const pieces = r.pre ? [line] : wrap(c, line, r.max ?? max);
      pieces.forEach((text, k) => out.push({ ...r, text, gap: n || k ? 0 : r.gap, w: c.measureText(text).width, last: k === pieces.length - 1 }));
    });
  }
  return out;
}

/** One row of words between two edges, placed by its alignment. */
function drawRow(c: CanvasRenderingContext2D, r: Row & { w: number }, align: Align, left: number, right: number, y: number, ink: string, font: FontOf) {
  const x = align === 'left' || align === 'justify' ? left : align === 'right' ? right - r.w : (left + right - r.w) / 2;
  const mid = y + (r.size * r.lh) / 2;
  if (r.runs) {
    let rx = x;
    for (const u of r.runs) {
      c.font = font({ ...r, ...u });
      c.fillStyle = u.color ?? r.color ?? ink;
      const uy = u.script === 'super' ? mid - r.size * 0.3 : u.script === 'sub' ? mid + r.size * 0.2 : mid;
      if (u.mark) marker(c, u.mark, rx, uy, u.w ?? 0, u.size);
      c.fillStyle = u.color ?? r.color ?? ink;
      c.fillText(u.text, rx, uy);
      if (u.underline && u.text.trim()) c.fillRect(rx, uy + u.size * 0.42, u.w ?? 0, Math.max(1, u.size * 0.05));
      if (u.strike && u.text.trim()) c.fillRect(rx, uy - u.size * 0.02, u.w ?? 0, Math.max(1, u.size * 0.05));
      rx += u.w ?? 0;
    }
    return;
  }
  c.font = font(r);
  c.fillStyle = r.color ?? ink;
  const words = r.text.split(' ');
  const room = Math.min(r.max ?? right - left, right - left);
  if (align === 'justify' && !r.last && words.length > 1 && r.w < room) {
    // Both edges even: the space left over goes between the words.
    const gap = (room - words.reduce((n, w) => n + c.measureText(w).width, 0)) / (words.length - 1);
    let wx = x;
    for (const w of words) { c.fillText(w, wx, mid); wx += c.measureText(w).width + gap; }
    if (r.underline) c.fillRect(x, mid + r.size * 0.42, room, Math.max(1, r.size * 0.05));
    return;
  }
  if (r.mark) { marker(c, r.mark, x, mid, r.w, r.size); c.fillStyle = r.color ?? ink; }
  c.fillText(r.text, x, mid);
  if (r.underline && r.text.trim()) c.fillRect(x, mid + r.size * 0.42, r.w, Math.max(1, r.size * 0.05));
  if (r.strike && r.text.trim()) c.fillRect(x, mid - r.size * 0.02, r.w, Math.max(1, r.size * 0.05));
}

/** The highlight colour behind words (no shadow). */
function marker(c: CanvasRenderingContext2D, color: string, x: number, mid: number, w: number, size: number) {
  c.save();
  c.shadowColor = 'transparent';
  c.fillStyle = color;
  c.fillRect(x, mid - size * 0.62, w, size * 1.24);
  c.restore();
}

/** The pictures in a slide's shapes, loaded. */
async function shapeImages(slide: DeckSlide, cache: Pictures): Promise<Pictures> {
  for (const sh of slide.shapes ?? []) if (sh.image && !cache.has(sh.image)) cache.set(sh.image, await load(sh.image));
  return cache;
}

/** A shape or picture frame, the same as on screen. */
function drawShape(c: CanvasRenderingContext2D, sh: SlideShape, pics: Pictures) {
  const x = sh.x * W, y = sh.y * H, w = sh.w * W, h = sh.h * H;
  const img = sh.image && holdsPicture(sh.kind) ? pics.get(sh.image) : null;
  drawShapeOn(c, sh, x, y, w, h, pt, img ? () => {
    const cr = pictureCrop(sh);
    if (cr) {
      // Cropped: the kept part of the picture fills the frame.
      const fw = 1 - cr[0] - cr[2], fh = 1 - cr[1] - cr[3];
      c.drawImage(img, x - (cr[0] / fw) * w, y - (cr[1] / fh) * h, w / fw, h / fh);
    } else {
      const k = sh.fit === 'contain' ? Math.min(w / img.width, h / img.height) : Math.max(w / img.width, h / img.height);
      c.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
    }
  } : undefined);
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
