/**
 * Reads song sheets on this device (nothing is uploaded): PDF, Word (.docx), photos/screenshots
 * and plain text → aligned text for the song-sheet parser in @psalter/core.
 * The PDF, Word and OCR libraries are loaded only when someone actually imports a file.
 */
import { itemsToChars, layoutLines, type PosChar, type PosLine } from '@psalter/core';

export type Progress = (label: string, fraction?: number) => void;

export interface ReadResult {
  text: string;
  /** How the text was read: shown so people know photos are a best guess. */
  via: 'pdf' | 'ocr' | 'word' | 'text' | 'ppt';
}

// ---------------------------------------------------------------- measuring glyphs

let ctx: CanvasRenderingContext2D | null | undefined;
function measurer(font: string): ((s: string) => number) | undefined {
  if (ctx === undefined) ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
  if (!ctx) return undefined;
  const c = ctx;
  return (s: string) => {
    c.font = font;
    return c.measureText(s).width;
  };
}

// ---------------------------------------------------------------- PDF

interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
}

/** Minimal shape of a pdf.js document, so tests can pass one in directly. */
export interface PdfDocLike {
  numPages: number;
  getPage(n: number): Promise<{
    view: number[];
    getTextContent(): Promise<{ items: unknown[]; styles: Record<string, { fontFamily?: string }> }>;
  }>;
}

/** Group a page's text runs into lines, in the order the PDF stores them (keeps columns apart). */
export async function pdfToLines(doc: PdfDocLike, onProgress?: Progress): Promise<PosLine[]> {
  const lines: PosLine[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    onProgress?.(`Reading page ${p} of ${doc.numPages}`, p / doc.numPages);
    const page = await doc.getPage(p);
    const pageH = page.view[3] ?? 792;
    const tc = await page.getTextContent();
    let cur: { y: number; h: number; items: { str: string; x: number; w: number }[]; font?: string } | null = null;
    const flush = () => {
      if (!cur) return;
      const family = cur.font ? tc.styles[cur.font]?.fontFamily : undefined;
      const measure = measurer(`${Math.round(cur.h) || 10}px ${family ?? 'serif'}`);
      lines.push({ chars: itemsToChars(cur.items, cur.h, measure), top: pageH - cur.y, h: cur.h, page: p });
      cur = null;
    };
    for (const raw of tc.items as PdfTextItem[]) {
      if (typeof raw.str !== 'string' || !raw.transform) continue;
      const x = raw.transform[4]!;
      const y = raw.transform[5]!;
      const h = raw.height || Math.abs(raw.transform[3]!) || 10;
      if (!raw.str.length) continue;
      if (cur && Math.abs(y - cur.y) > Math.max(2, cur.h * 0.4)) flush();
      if (!cur) cur = { y, h, items: [] };
      if (raw.str.trim()) {
        cur.h = Math.max(cur.h, h);
        cur.font ??= raw.fontName;
      }
      cur.items.push({ str: raw.str, x, w: raw.width });
    }
    flush();
  }
  return lines;
}

async function loadPdf(data: ArrayBuffer) {
  // The "legacy" build supports older phones' browsers too.
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const worker = await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false }).promise;
}

async function readPdf(file: File, onProgress?: Progress): Promise<ReadResult> {
  const doc = await loadPdf(await file.arrayBuffer());
  const lines = await pdfToLines(doc as unknown as PdfDocLike, onProgress);
  const chars = lines.reduce((n, l) => n + l.chars.length, 0);
  if (chars > 40) return { text: layoutLines(lines), via: 'pdf' };

  // A scanned PDF (pictures of pages): read the words from each page image.
  const ocrLines: PosLine[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 2.5 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
    const got = await ocrCanvas(canvas, (label, f) => onProgress?.(`Page ${p} of ${doc.numPages}: ${label}`, ((p - 1) + (f ?? 0)) / doc.numPages));
    ocrLines.push(...got.map((l) => ({ ...l, page: p })));
  }
  return { text: layoutLines(ocrLines), via: 'ocr' };
}

// ---------------------------------------------------------------- photos (OCR)

interface OcrWord {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

/** Words → lines by their vertical position (OCR's own line order isn't reliable on chord sheets). */
export function wordsToLines(words: OcrWord[]): PosLine[] {
  const ws = words.filter((w) => w.text.trim());
  if (!ws.length) return [];
  const heights = ws.map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
  const mh = heights[Math.floor(heights.length / 2)]!;
  const sorted = [...ws].sort((a, b) => (a.bbox.y0 + a.bbox.y1) / 2 - (b.bbox.y0 + b.bbox.y1) / 2);
  const groups: OcrWord[][] = [];
  let center = -Infinity;
  for (const w of sorted) {
    const c = (w.bbox.y0 + w.bbox.y1) / 2;
    if (!groups.length || c - center > mh * 0.6) {
      groups.push([w]);
      center = c;
    } else {
      const g = groups[groups.length - 1]!;
      g.push(w);
      center = g.reduce((a, x) => a + (x.bbox.y0 + x.bbox.y1) / 2, 0) / g.length;
    }
  }
  return groups.map((g) => {
    const top = Math.min(...g.map((w) => w.bbox.y0));
    const h = Math.max(...g.map((w) => w.bbox.y1 - w.bbox.y0));
    const chars: PosChar[] = itemsToChars(
      g.map((w) => ({ str: w.text, x: w.bbox.x0, w: w.bbox.x1 - w.bbox.x0 })),
      mh,
    );
    return { chars, top, h };
  });
}

type OcrWorker = { recognize(img: unknown): Promise<{ data: { words: OcrWord[] } }>; setParameters(p: Record<string, string>): Promise<unknown> };
let workerPromise: Promise<OcrWorker> | null = null;
let progressSink: Progress | undefined;

async function ocrWorker(): Promise<OcrWorker> {
  workerPromise ??= (async () => {
    const { createWorker, PSM } = await import('tesseract.js');
    const w = await createWorker('eng', 1, {
      // Served from our own site (see vite.config.ts) so it's cached for offline use after the first time.
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      workerBlobURL: false,
      logger: (m: { status: string; progress: number }) => {
        const label = m.status === 'recognizing text' ? 'Reading the words' : 'Getting the text reader ready (first time needs internet)';
        progressSink?.(label, m.progress);
      },
    });
    // Sparse text: finds lone chord letters that "page" mode skips.
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, preserve_interword_spaces: '1' });
    return w as unknown as OcrWorker;
  })();
  try {
    return await workerPromise;
  } catch (e) {
    workerPromise = null;
    throw e;
  }
}

async function ocrCanvas(canvas: HTMLCanvasElement, onProgress?: Progress): Promise<PosLine[]> {
  progressSink = onProgress;
  const w = await ocrWorker();
  const { data } = await w.recognize(canvas);
  return wordsToLines(data.words ?? []);
}

/** Draw the photo bigger (small screenshots read badly) and in grey, so red/blue chords stay dark. */
async function imageToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const scale = bmp.width < 1600 ? Math.min(3, 1600 / bmp.width) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const c = canvas.getContext('2d')!;
  c.filter = 'grayscale(1) contrast(1.4)';
  c.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function readImage(file: File, onProgress?: Progress): Promise<ReadResult> {
  const lines = await ocrCanvas(await imageToCanvas(file), onProgress);
  return { text: layoutLines(lines), via: 'ocr' };
}

// ---------------------------------------------------------------- Word

async function readWord(file: File): Promise<ReadResult> {
  const mammoth = (await import('mammoth/mammoth.browser.js')).default;
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  // Word lays chords out in a proportional font: measure each line so chords land on the right letter.
  const size = 11;
  const measure = measurer(`${size}px Arial, sans-serif`);
  const tabStop = size * 3.27; // Word's default 0.5" tab stops at 11pt.
  const lines: PosLine[] = [];
  let top = 0;
  for (const para of value.replace(/\r/g, '').split('\n\n')) {
    for (const raw of para.split('\n')) {
      const chars: PosChar[] = [];
      let x = 0;
      for (const ch of raw) {
        if (ch === '\t') {
          chars.push({ ch: ' ', x });
          x = (Math.floor(x / tabStop) + 1) * tabStop;
          continue;
        }
        chars.push({ ch, x });
        x += measure ? measure(ch) : size * 0.5;
      }
      while (chars.length && !chars[0]!.ch.trim()) chars.shift();
      lines.push({ chars: chars.filter((c, i) => !(c.ch === ' ' && chars[i - 1]?.ch === ' ')), top, h: size, page: 1 });
      top += size * 1.2;
    }
  }
  return { text: layoutLines(lines), via: 'word' };
}

// ---------------------------------------------------------------- entry

export const ACCEPT = '.pdf,.docx,.pptx,.txt,.text,.cho,.chopro,.chordpro,image/*';

export async function readSongFile(file: File, onProgress?: Progress): Promise<ReadResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return readPdf(file, onProgress);
  if (name.endsWith('.docx')) return readWord(file);
  if (name.endsWith('.pptx')) return readPowerPoint(file);
  if (name.endsWith('.ppt')) throw new Error('Old .ppt files can’t be read. In PowerPoint, use File › Save As › PowerPoint Presentation (.pptx).');
  if (name.endsWith('.doc')) throw new Error('Old .doc files can’t be read. In Word, use File › Save As › Word Document (.docx), or save as PDF.');
  if (name.endsWith('.gdoc')) throw new Error('A .gdoc file is only a shortcut. Open it in Google Docs and use File › Download › PDF Document, then add that PDF.');
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|heic|bmp|gif)$/.test(name)) return readImage(file, onProgress);
  return { text: await file.text(), via: 'text' };
}

/**
 * PowerPoint for the bulk importer: title slides become CAPS title lines, so the sheet splitter
 * starts a new song there. (Library › Add songs › PowerPoint gives full slide-by-slide control.)
 */
async function readPowerPoint(file: File): Promise<ReadResult> {
  const { readPptx, looksLikeTitleSlide } = await import('./pptread');
  const slides = (await readPptx(file)).filter((sl) => !sl.hidden);
  const parts: string[] = [];
  for (const sl of slides) {
    if (looksLikeTitleSlide(sl)) parts.push('\n' + (sl.title ?? sl.lines.filter((l) => l.trim()).join(' ')).toUpperCase());
    else parts.push([...(sl.title ? [sl.title] : []), ...sl.lines].join('\n'));
  }
  return { text: parts.join('\n\n'), via: 'ppt' };
}
