/**
 * Reads a PowerPoint file (.pptx) on this device: the text of every slide in order, which text
 * box is the slide title, and (optionally) each slide's background picture.
 * A .pptx is a zip of XML files: ppt/presentation.xml lists the slides, ppt/slides/slideN.xml
 * holds each slide's text boxes (<a:p> = paragraph, <a:br/> = line break, <a:t> = text).
 */
import type JSZipType from 'jszip';

export interface PptSlide {
  /** 1-based position in the presentation. */
  n: number;
  /** Text of the slide's title placeholder, if it has one. */
  title?: string;
  /** Every other line of text on the slide, top to bottom. */
  lines: string[];
  /** Background picture as a data: URL (only when asked for). */
  background?: string;
  /** Speaker notes are ignored, but hidden slides are marked. */
  hidden?: boolean;
}

const P_NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function xml(text: string): Document {
  return new DOMParser().parseFromString(text, 'application/xml');
}

/** Relationship id → target path, resolved against the part's folder. */
async function rels(zip: JSZipType, partPath: string): Promise<Map<string, string>> {
  const dir = partPath.slice(0, partPath.lastIndexOf('/'));
  const relPath = `${dir}/_rels/${partPath.slice(dir.length + 1)}.rels`;
  const file = zip.file(relPath);
  const map = new Map<string, string>();
  if (!file) return map;
  const doc = xml(await file.async('text'));
  for (const r of Array.from(doc.getElementsByTagName('Relationship'))) {
    const target = r.getAttribute('Target') ?? '';
    map.set(r.getAttribute('Id') ?? '', target.startsWith('/') ? target.slice(1) : resolvePath(dir, target));
  }
  return map;
}

function resolvePath(dir: string, target: string): string {
  const parts = dir.split('/');
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

/** Lines of one text body: paragraphs, with soft line breaks (Shift+Enter) as their own lines. */
function textLines(txBody: Element): string[] {
  const out: string[] = [];
  for (const p of Array.from(txBody.getElementsByTagNameNS(A_NS, 'p'))) {
    let line = '';
    for (const node of Array.from(p.childNodes)) {
      const el = node as Element;
      if (el.namespaceURI !== A_NS) continue;
      if (el.localName === 'br') {
        out.push(line);
        line = '';
      } else if (el.localName === 'r' || el.localName === 'fld') {
        line += el.getElementsByTagNameNS(A_NS, 't')[0]?.textContent ?? '';
      }
    }
    out.push(line);
  }
  // Vertical tabs inside a run are line breaks too.
  return out.flatMap((l) => l.split(/[\v\u2028]/)).map((l) => l.replace(/\s+$/, ''));
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };

async function imageData(zip: JSZipType, path: string): Promise<string | undefined> {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  const file = zip.file(path);
  if (!file || !MIME[ext]) return undefined; // .emf/.wmf/.svg can't be shown as slide backgrounds
  return `data:${MIME[ext]};base64,${await file.async('base64')}`;
}

/** The picture behind a slide: its own background, a full-slide picture, or the layout/master's. */
async function backgroundOf(zip: JSZipType, partPath: string, doc: Document, depth = 0): Promise<string | undefined> {
  const r = await rels(zip, partPath);
  const bg = doc.getElementsByTagNameNS(P_NS, 'bg')[0];
  const blip = bg?.getElementsByTagNameNS(A_NS, 'blip')[0];
  const embed = blip?.getAttributeNS(R_NS, 'embed');
  if (embed && r.get(embed)) return imageData(zip, r.get(embed)!);
  // A picture stretched over the whole slide works as a background too.
  for (const pic of Array.from(doc.getElementsByTagNameNS(P_NS, 'pic'))) {
    const ext = pic.getElementsByTagNameNS(A_NS, 'ext')[0];
    const cx = Number(ext?.getAttribute('cx') ?? 0);
    if (cx < 8_000_000) continue; // narrower than ~80% of a widescreen slide
    const id = pic.getElementsByTagNameNS(A_NS, 'blip')[0]?.getAttributeNS(R_NS, 'embed');
    if (id && r.get(id)) return imageData(zip, r.get(id)!);
  }
  if (depth >= 2) return undefined;
  // Slide → its layout → the master.
  for (const target of r.values()) {
    if (/slideLayouts\/|slideMasters\//.test(target) && zip.file(target)) {
      const parent = xml(await zip.file(target)!.async('text'));
      const found = await backgroundOf(zip, target, parent, depth + 1);
      if (found) return found;
    }
  }
  return undefined;
}

export async function readPptx(file: Blob, opts: { backgrounds?: boolean } = {}): Promise<PptSlide[]> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(file);
  const presPath = 'ppt/presentation.xml';
  const pres = zip.file(presPath);
  if (!pres) throw new Error('This doesn’t look like a PowerPoint file. Save it as .pptx (PowerPoint › File › Save As) and try again.');
  const presDoc = xml(await pres.async('text'));
  const presRels = await rels(zip, presPath);
  const order = Array.from(presDoc.getElementsByTagNameNS(P_NS, 'sldId'))
    .map((s) => presRels.get(s.getAttributeNS(R_NS, 'id') ?? ''))
    .filter((p): p is string => !!p && !!zip.file(p));

  const slides: PptSlide[] = [];
  for (const [i, path] of order.entries()) {
    const doc = xml(await zip.file(path)!.async('text'));
    let title: string | undefined;
    const lines: string[] = [];
    const shapes = Array.from(doc.getElementsByTagNameNS(P_NS, 'sp'))
      .map((sp) => {
        const off = sp.getElementsByTagNameNS(A_NS, 'off')[0];
        return { sp, y: Number(off?.getAttribute('y') ?? 0), x: Number(off?.getAttribute('x') ?? 0) };
      })
      // Read text boxes top to bottom, then left to right.
      .sort((a, b) => a.y - b.y || a.x - b.x);
    for (const { sp } of shapes) {
      const body = sp.getElementsByTagNameNS(P_NS, 'txBody')[0];
      if (!body) continue;
      const text = textLines(body);
      const ph = sp.getElementsByTagNameNS(P_NS, 'ph')[0]?.getAttribute('type');
      if ((ph === 'title' || ph === 'ctrTitle') && !title) {
        const t = text.filter((l) => l.trim()).join(' ').trim();
        if (t) {
          title = t;
          continue;
        }
      }
      if (ph === 'sldNum' || ph === 'dt' || ph === 'ftr') continue;
      if (lines.length && text.some((l) => l.trim())) lines.push('');
      lines.push(...text);
    }
    // Trim empty lines at both ends.
    while (lines.length && !lines[0]!.trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1]!.trim()) lines.pop();
    const slide: PptSlide = { n: i + 1, title, lines, hidden: doc.documentElement.getAttribute('show') === '0' || undefined };
    if (opts.backgrounds) slide.background = await backgroundOf(zip, path, doc).catch(() => undefined);
    slides.push(slide);
  }
  return slides;
}

/** All slides as one text (title lines kept), for quick single-song paste. */
export function pptText(slides: PptSlide[]): string {
  return slides
    .filter((s) => !s.hidden)
    .map((s) => [...(s.title ? [s.title] : []), ...s.lines].join('\n'))
    .filter((t) => t.trim())
    .join('\n\n');
}

/**
 * Does this slide look like a song's title slide? One or two short lines, often in CAPS,
 * or a slide whose only text is in the title box.
 */
/** "Words & music: …", "© 2004 …", "CCLI Song #…", "Public Domain", "by Chris Tomlin": a song credit, not lyrics. */
export function isCreditLine(line: string): boolean {
  return /^(words\s*(&|and)\s*music|words\s+by|music\s+by|lyrics\s+by|by\s+[A-Z]|©|\(c\)|copyright|ccli|public domain)/i.test(line.trim());
}

/** The slide's text without credit lines. */
export function slideTextLines(s: PptSlide): string[] {
  return s.lines.filter((l) => l.trim() && !isCreditLine(l));
}

export function looksLikeTitleSlide(s: PptSlide): boolean {
  const all = s.lines.filter((l) => l.trim());
  const text = slideTextLines(s);
  const hasCredit = text.length < all.length;
  if (s.title && text.length === 0) return true;
  if (text.length === 0 || text.length > 2) return false;
  const first = text[0]!.trim();
  if (first.length > 40 || /[.,;!?]$/.test(first)) return false;
  const caps = first === first.toUpperCase() && /[A-Z]/.test(first);
  // A short line with a songwriter credit under it is a title slide even in Title Case
  // (that's how Psalter's own PowerPoint export looks).
  return caps || (hasCredit && text.length === 1);
}
