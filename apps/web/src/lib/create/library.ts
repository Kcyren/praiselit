/**
 * The Create library: elements (shapes, church symbols, lines, badges, frames, QR), text styles,
 * and templates in many colour themes. All generated from a few building blocks, so the library is
 * large but costs nothing to download and works offline.
 */
import { defaultParams, loopById, LOOP_PALETTES } from '../loops';
import { uid } from '../db';
import {
  ANIMS, EASES, NO_ADJUST, TEXT_EFFECTS, TRANSITIONS, newQr, newShape, newText,
  type AnimIn, type Ease, type ImageAdjust, type ImageLayer, type Layer, type Project, type Scene, type ShapeKind, type ShapeLayer, type TextEffect, type TextLayer, type TransitionKind,
} from './model';
import { TEMPLATES, type Template } from './templates';
import { designedTemplates } from './designer';

type Size = { w: number; h: number };

// ------------------------------------------------------------------ elements

export type ElementCat = 'Concert' | 'Symbols' | 'Flowers' | 'Shapes' | 'Badges' | 'Lines' | 'Frames' | 'QR codes';
export interface ElementItem {
  id: string;
  name: string;
  cat: ElementCat;
  tags: string;
  /** Frames need a picture first; this is how the picture is framed. */
  needsImage?: boolean;
  frame?: Partial<ImageLayer>;
  make: (p: Size, dur: number) => Layer;
  /** For the picker preview. */
  preview: Layer;
}

/** Name, main colour, second colour. */
type Col = [string, string, string];
const COLORS: Col[] = [
  ['Gold', '#D4A64A', '#FFF1C1'], ['White', '#FFFFFF', '#E5E7EB'], ['Black', '#111111', '#3A3A3A'], ['Royal', '#7B5CFF', '#E0C3FF'],
  ['Fire', '#FF5A1F', '#FFC94A'], ['Ocean', '#1FA2FF', '#A6FFCB'], ['Rose', '#FF5C8A', '#FFD1DC'], ['Forest', '#10B981', '#C8FF9E'],
  ['Navy', '#14233D', '#4C6FA8'], ['Crimson', '#D7263D', '#F46036'], ['Sky', '#7DD3FC', '#FFFFFF'], ['Cream', '#F5E6C8', '#D4A64A'],
  ['Brown', '#8B5A2B', '#D2A679'], ['Teal', '#14B8A6', '#99F6E4'], ['Plum', '#8E4585', '#F0B6E5'], ['Coral', '#FF6F61', '#FFE0B2'],
  ['Mint', '#2EE6A6', '#E0FFF4'], ['Indigo', '#4F46E5', '#C7D2FE'], ['Silver', '#C0C4CC', '#F3F4F6'], ['Wine', '#7F1D3A', '#E8A0B4'],
  ['Sunflower', '#FACC15', '#FFF7AE'], ['Olive', '#7C8B3B', '#E3E8B8'], ['Neon pink', '#FF2E97', '#2EF2FF'], ['Copper', '#C8743B', '#FFD8A8'],
  ['Lavender', '#B794F4', '#FBD38D'],
];
/** Flower colours, from soft wedding tones to rich browns. */
const FLORAL: Col[] = [
  ['Blush', '#F4B6C2', '#FFE4EA'], ['Peony', '#E86A92', '#FFC2D4'], ['Dusty rose', '#C9848F', '#EED2D6'], ['Red rose', '#C8102E', '#FF6B81'],
  ['Burgundy', '#7A1F33', '#C2495E'], ['Lilac', '#C8A2C8', '#F1E4F1'], ['Lavender', '#9F86C0', '#E0D4F0'], ['Sky', '#8EC5FF', '#E6F2FF'],
  ['White', '#FFFFFF', '#F3F4F6'], ['Ivory', '#FFF8E7', '#E9D8B4'], ['Cream', '#F5E6C8', '#D4B483'], ['Gold', '#D4A64A', '#FFF1C1'],
  ['Sunflower', '#FFC93C', '#FF8C00'], ['Peach', '#FFB4A2', '#FFE5D9'], ['Coral', '#FF7F6E', '#FFD0C2'], ['Terracotta', '#C8664B', '#F0B49E'],
  ['Brown', '#8B5A2B', '#C69C6D'], ['Chocolate', '#5C3A21', '#A0714F'], ['Tan', '#C8A27A', '#EEDBC4'], ['Coffee', '#6F4E37', '#B08968'],
  ['Sage', '#9CAF88', '#DCE5D2'], ['Olive', '#708238', '#C5D08A'], ['Eucalyptus', '#5F8575', '#B5D3C5'], ['Forest', '#2F6B3B', '#8FC79A'],
  ['Black', '#1A1A1A', '#4A4A4A'],
];

interface Spec { id: string; shape: ShapeKind; name: string; k?: [number, number]; patch?: (s: number) => Partial<ShapeLayer>; solidOnly?: boolean; tags?: string }
interface Style { key: string; name: string; patch: (c: Col, s: number) => Partial<ShapeLayer> }
const ST: Record<string, Style> = {
  solid: { key: 'solid', name: '', patch: (c) => ({ fill: c[1] }) },
  gradient: { key: 'gradient', name: 'gradient', patch: (c) => ({ fill: c[1], fill2: c[2] }) },
  outline: { key: 'outline', name: 'outline', patch: (c, s) => ({ fill: '', stroke: c[1], strokeWidth: s * 0.04 }) },
  soft: { key: 'soft', name: 'soft', patch: (c) => ({ fill: c[1], opacity: 0.55 }) },
  duo: { key: 'duo', name: 'two-tone', patch: (c, s) => ({ fill: c[2], stroke: c[1], strokeWidth: s * 0.035 }) },
  bold: { key: 'bold', name: 'bold outline', patch: (c, s) => ({ fill: '', stroke: c[1], strokeWidth: s * 0.08 }) },
  glow: { key: 'glow', name: 'glow', patch: (c) => ({ fill: c[2], fill2: c[1] }) },
};
const PREVIEW = { w: 200, h: 200 };

/** Every spec in every colour and style, mixed so each screenful shows many shapes and colours. */
function build(cat: ElementCat, specs: Spec[], colors: Col[], styles: Style[], max: number): ElementItem[] {
  const out: ElementItem[] = [], seen = new Set<string>(), C = colors.length, S = styles.length;
  for (let r = 0; out.length < max && r < C * S * S; r++)
    specs.forEach((sp, si) => {
      if (out.length >= max) return;
      const col = colors[(r + si * 3) % C]!, st = styles[(Math.floor(r / C) + r) % S]!;
      if (sp.solidOnly && st.key !== 'solid' && st.key !== 'soft') return;
      const id = `${cat === 'Flowers' ? 'fl-' : ''}${sp.id}-${col[0].toLowerCase().replace(/\s+/g, '-')}${st.key === 'solid' ? '' : `-${st.key}`}`;
      if (seen.has(id)) return;
      seen.add(id);
      const mk = (p: Size, dur: number) => {
        const s = Math.min(p.w, p.h) * 0.35, k = sp.k ?? [1, 1];
        const base = newShape(p, dur, sp.shape, { ...(sp.patch?.(s) ?? {}), ...st.patch(col, s) });
        return { ...base, w: base.w * k[0], h: base.h * k[1], name: sp.name } as Layer;
      };
      const vn = `${col[0]}${st.name ? ` ${st.name}` : ''}`;
      out.push({ id, name: `${sp.name} · ${vn}`, cat, tags: `${sp.name} ${vn} ${cat} ${sp.tags ?? ''}`.toLowerCase(), make: mk, preview: placeAt(mk(PREVIEW, 5)) });
    });
  return out;
}

const CONCERT_SPECS: Spec[] = [
  { id: 'note', shape: 'note', name: 'Music note', k: [0.75, 1], tags: 'music song worship sing melody' },
  { id: 'notes', shape: 'notes', name: 'Two notes', k: [1, 0.9], tags: 'music song worship sing melody' },
  { id: 'mic', shape: 'mic', name: 'Microphone', k: [0.42, 1], tags: 'sing singer vocals karaoke concert' },
  { id: 'guitar', shape: 'guitar', name: 'Guitar', k: [0.55, 1.1], tags: 'band acoustic worship music' },
  { id: 'speaker', shape: 'speaker', name: 'Speaker', k: [0.7, 1], tags: 'sound loud music concert' },
  { id: 'headphones', shape: 'headphones', name: 'Headphones', k: [1, 0.85], tags: 'listen music podcast' },
  { id: 'eq5', shape: 'equalizer', name: 'Equalizer', k: [1, 0.8], patch: () => ({ sides: 5 }), tags: 'music sound bars beat' },
  { id: 'eq9', shape: 'equalizer', name: 'Wide equalizer', k: [1.5, 0.7], patch: () => ({ sides: 9 }), tags: 'music sound bars beat' },
  { id: 'wave4', shape: 'soundwave', name: 'Sound wave', k: [1.4, 0.7], patch: () => ({ sides: 4 }), tags: 'audio voice music podcast' },
  { id: 'wave8', shape: 'soundwave', name: 'Long sound wave', k: [1.8, 0.6], patch: () => ({ sides: 8 }), tags: 'audio voice music podcast' },
  { id: 'spotlight', shape: 'spotlight', name: 'Spotlight', k: [0.9, 1], tags: 'stage light show concert' },
  { id: 'ticket', shape: 'ticket', name: 'Ticket', k: [1.6, 0.75], tags: 'admit entry event concert pass' },
  { id: 'lightning', shape: 'lightning', name: 'Lightning bolt', k: [0.65, 1], tags: 'power energy youth' },
  { id: 'drum', shape: 'drum', name: 'Drum', k: [1, 0.9], tags: 'band beat percussion' },
  { id: 'piano', shape: 'piano', name: 'Keyboard', k: [1.6, 0.6], tags: 'piano keys band music' },
  { id: 'megaphone', shape: 'megaphone', name: 'Megaphone', k: [1.1, 0.8], tags: 'announce shout event news' },
  { id: 'curtain', shape: 'curtain', name: 'Stage curtain', k: [1.3, 1], tags: 'stage theatre play show drama' },
  { id: 'hand', shape: 'hand', name: 'Raised hand', k: [0.75, 1], tags: 'worship praise surrender lift' },
  { id: 'vinyl', shape: 'vinyl', name: 'Record', tags: 'music album vinyl' },
  { id: 'burst', shape: 'star', name: 'Starburst', patch: () => ({ sides: 14 }), tags: 'sale new burst pop' },
  { id: 'sparkle', shape: 'star', name: 'Sparkle', patch: () => ({ sides: 4 }), tags: 'shine glitter' },
];
const SYMBOL_SPECS: Spec[] = [
  { id: 'cross', shape: 'cross', name: 'Cross', k: [0.62, 0.9], tags: 'jesus easter faith' }, { id: 'greek-cross', shape: 'cross', name: 'Wide cross', k: [0.8, 0.8] },
  { id: 'dove', shape: 'dove', name: 'Dove', k: [1.2, 0.85], solidOnly: true, tags: 'holy spirit peace pentecost' },
  { id: 'crown', shape: 'crown', name: 'Crown', k: [1, 0.75], tags: 'king royal' }, { id: 'heart', shape: 'heart', name: 'Heart', tags: 'love' },
  { id: 'flame', shape: 'flame', name: 'Flame', k: [0.75, 1], tags: 'fire pentecost revival' }, { id: 'star', shape: 'star', name: 'Star', tags: 'christmas' },
  { id: 'bethlehem', shape: 'star', name: 'Star of Bethlehem', patch: () => ({ sides: 8 }), tags: 'christmas nativity' },
  { id: 'arch', shape: 'arch', name: 'Chapel arch', k: [0.7, 1] }, { id: 'bible', shape: 'book', name: 'Open Bible', k: [1.3, 0.8], tags: 'word scripture book' },
  { id: 'church', shape: 'church', name: 'Church', tags: 'building chapel' }, { id: 'candle', shape: 'candle', name: 'Candle', k: [0.6, 1], tags: 'light vigil advent' },
  { id: 'chalice', shape: 'chalice', name: 'Communion cup', k: [0.75, 1], tags: 'communion lord supper' }, { id: 'sunburst', shape: 'sunburst', name: 'Sunburst', patch: () => ({ sides: 8 }), tags: 'glory light' },
];
const FLOWER_SPECS: Spec[] = [
  { id: 'flower5', shape: 'flower', name: 'Flower', patch: () => ({ sides: 5 }) }, { id: 'flower6', shape: 'flower', name: 'Six-petal flower', patch: () => ({ sides: 6 }) },
  { id: 'flower8', shape: 'flower', name: 'Eight-petal flower', patch: () => ({ sides: 8 }) }, { id: 'daisy', shape: 'daisy', name: 'Daisy', patch: () => ({ sides: 12 }) },
  { id: 'aster', shape: 'daisy', name: 'Aster', patch: () => ({ sides: 18 }) }, { id: 'tulip', shape: 'tulip', name: 'Tulip', k: [0.8, 1] },
  { id: 'leaf', shape: 'leaf', name: 'Leaf', k: [0.6, 1] }, { id: 'rose', shape: 'rose', name: 'Rose' }, { id: 'blossom', shape: 'blossom', name: 'Blossom' },
  { id: 'sprig', shape: 'sprig', name: 'Olive sprig', k: [0.55, 1], patch: () => ({ sides: 7 }) }, { id: 'fern', shape: 'sprig', name: 'Fern', k: [0.5, 1.1], patch: () => ({ sides: 12 }) },
  { id: 'wreath', shape: 'wreath', name: 'Wreath', patch: () => ({ sides: 6 }) },
];
const SHAPE_SPECS: Spec[] = [
  { id: 'square', shape: 'rect', name: 'Square' }, { id: 'rounded', shape: 'rect', name: 'Rounded square', patch: (s) => ({ radius: s * 0.18 }) },
  { id: 'pill', shape: 'rect', name: 'Pill', k: [1.6, 0.55], patch: (s) => ({ radius: s }) }, { id: 'banner', shape: 'rect', name: 'Banner', k: [1.8, 0.45] },
  { id: 'circle', shape: 'ellipse', name: 'Circle' }, { id: 'oval', shape: 'ellipse', name: 'Oval', k: [1.4, 0.9] }, { id: 'triangle', shape: 'triangle', name: 'Triangle' },
  { id: 'pentagon', shape: 'polygon', name: 'Pentagon', patch: () => ({ sides: 5 }) }, { id: 'hexagon', shape: 'polygon', name: 'Hexagon', patch: () => ({ sides: 6 }) },
  { id: 'octagon', shape: 'polygon', name: 'Octagon', patch: () => ({ sides: 8 }) }, { id: 'diamond', shape: 'diamond', name: 'Diamond', k: [0.8, 1] },
  { id: 'cloud', shape: 'cloud', name: 'Cloud', k: [1.4, 0.85] }, { id: 'blob1', shape: 'blob', name: 'Blob', patch: () => ({ sides: 1 }) },
  { id: 'blob2', shape: 'blob', name: 'Pebble', patch: () => ({ sides: 2 }) }, { id: 'blob3', shape: 'blob', name: 'Splash', patch: () => ({ sides: 5 }) },
  { id: 'wave', shape: 'wave', name: 'Wave', k: [1.8, 0.6], patch: () => ({ sides: 2 }) }, { id: 'waves', shape: 'wave', name: 'Ripples', k: [1.8, 0.6], patch: () => ({ sides: 5 }) },
  { id: 'star4', shape: 'star', name: 'Sparkle', patch: () => ({ sides: 4 }) },
];
const BADGE_SPECS: Spec[] = [
  { id: 'badge', shape: 'badge', name: 'Badge' }, { id: 'seal', shape: 'seal', name: 'Seal', patch: () => ({ sides: 8 }) },
  { id: 'seal12', shape: 'seal', name: 'Scalloped seal', patch: () => ({ sides: 14 }) }, { id: 'ribbon', shape: 'ribbon', name: 'Ribbon banner', k: [1.6, 0.4] },
  { id: 'bubble', shape: 'bubble', name: 'Speech bubble', k: [1.2, 0.9] }, { id: 'ring', shape: 'ring', name: 'Ring' },
  { id: 'tag', shape: 'tag', name: 'Tag', k: [1.4, 0.6] }, { id: 'label', shape: 'rect', name: 'Label', k: [1.5, 0.42], patch: (s) => ({ radius: s * 0.08 }) },
];

function lineItems(max: number): ElementItem[] {
  const out: ElementItem[] = [], seen = new Set<string>();
  const WIDTHS: [string, number][] = [['hairline', 0.003], ['thin', 0.006], ['regular', 0.01], ['thick', 0.016], ['heavy', 0.024], ['bold', 0.034]];
  const combos: [('line' | 'arrow'), 'solid' | 'dashed' | 'dotted'][] = [['line', 'solid'], ['arrow', 'solid'], ['line', 'dashed'], ['line', 'dotted'], ['arrow', 'dashed'], ['arrow', 'dotted']];
  const C = COLORS.length, W = WIDTHS.length;
  for (let r = 0; out.length < max && r < C * W * W; r++)
    combos.forEach(([shape, dash], ci) => {
      if (out.length >= max) return;
      const [cn, c] = COLORS[(r + ci * 4) % C]!, [wn, wk] = WIDTHS[(Math.floor(r / C) + r) % W]!;
      const id = `${shape}-${dash}-${cn.toLowerCase().replace(/\s+/g, '-')}-${wn}`;
      if (seen.has(id)) return;
      seen.add(id);
      const mk = (p: Size, dur: number) => ({ ...newShape(p, dur, shape, { stroke: c, dash }), strokeWidth: Math.max(2, Math.min(p.w, p.h) * wk) }) as Layer;
      out.push({ id, name: `${shape === 'line' ? 'Line' : 'Arrow'} · ${dash} ${wn} ${cn}`, cat: 'Lines', tags: `line arrow divider ${dash} ${wn} ${cn}`.toLowerCase(), make: mk, preview: placeAt(mk(PREVIEW, 5)) });
    });
  return out;
}

function frameItems(): ElementItem[] {
  const out: ElementItem[] = [];
  const TYPES: [string, string, number][] = [['square', 'Square', 0], ['rounded', 'Rounded', 40], ['soft', 'Soft corner', 120], ['circle', 'Circle', 9999]];
  const WIDTHS = [4, 8, 14, 20, 28, 36, 48, 64];
  for (const w of WIDTHS)
    for (const [cn, c] of COLORS)
      for (const [tid, tn, radius] of TYPES) {
        const patch: Partial<ImageLayer> = { radius, border: w, borderColor: c };
        const mk = (p: Size, dur: number) => {
          const s = Math.min(p.w, p.h) * 0.5;
          const l = newShape(p, dur, radius === 9999 ? 'ellipse' : 'rect', { fill: '#9CA3AF', fill2: '#4B5563', radius: radius === 9999 ? 0 : (radius * s) / 600, w: s, h: s, stroke: c, strokeWidth: (w * s) / 600 });
          return { ...l, name: `${tn} frame` } as Layer;
        };
        out.push({ id: `frame-${tid}-${cn.toLowerCase().replace(/\s+/g, '-')}-${w}`, name: `${tn} frame · ${cn} ${w}px`, cat: 'Frames', tags: `frame photo picture border ${tn} ${cn}`.toLowerCase(), needsImage: true, frame: patch, make: mk, preview: placeAt(mk(PREVIEW, 5)) });
      }
  return out;
}

function qrItems(): ElementItem[] {
  const out: ElementItem[] = [];
  for (const withBg of [true, false])
    for (const [cn, c] of COLORS) {
      if (!withBg && cn === 'White') continue;
      const color = withBg && (cn === 'White' || cn === 'Cream' || cn === 'Silver' || cn === 'Sky' || cn === 'Sunflower') ? '#14233D' : c;
      const mk = (p: Size, dur: number) => ({ ...newQr(p, dur, 'https://psalter-eosin.vercel.app'), color, bg: withBg ? (cn === 'White' ? '#FFFFFF' : '#FFFFFF') : '' }) as Layer;
      out.push({ id: `qr-${cn.toLowerCase().replace(/\s+/g, '-')}${withBg ? '' : '-clear'}`, name: `QR code · ${cn}${withBg ? '' : ' (no background)'}`, cat: 'QR codes', tags: 'qr code link website register rsvp', make: mk, preview: placeAt(mk(PREVIEW, 5)) });
    }
  return out;
}
/** Centre a preview layer in the 200×200 preview box. */
function placeAt(l: Layer): Layer {
  const k = Math.min(170 / l.w, 170 / Math.max(l.h, 1), 1.5);
  const out = { ...l, x: 100, y: 100, w: l.w * k, h: Math.max(l.h * k, l.kind === 'shape' && (l.shape === 'line' || l.shape === 'arrow') ? 30 : 1), anim: { in: 'none', out: 'none', inDur: 0, outDur: 0 }, start: 0, end: 99 } as Layer;
  if (out.kind === 'shape') return { ...out, strokeWidth: out.strokeWidth * k, radius: out.radius * k };
  return out;
}

let elementCache: ElementItem[] | undefined;
export const ELEMENT_CATS: ElementCat[] = ['Concert', 'Symbols', 'Flowers', 'Shapes', 'Badges', 'Lines', 'Frames', 'QR codes'];
export function elements(): ElementItem[] {
  return (elementCache ??= [
    ...build('Concert', CONCERT_SPECS, COLORS, [ST.solid!, ST.gradient!, ST.outline!, ST.soft!, ST.duo!, ST.glow!], 1000),
    ...build('Symbols', SYMBOL_SPECS, COLORS, [ST.solid!, ST.gradient!, ST.outline!, ST.soft!, ST.duo!], 800),
    ...build('Flowers', FLOWER_SPECS, FLORAL, [ST.solid!, ST.gradient!, ST.outline!, ST.soft!, ST.duo!], 600),
    ...build('Shapes', SHAPE_SPECS, COLORS, [ST.solid!, ST.gradient!, ST.outline!, ST.soft!, ST.duo!, ST.bold!, ST.glow!], 800),
    ...build('Badges', BADGE_SPECS, COLORS, [ST.solid!, ST.gradient!, ST.outline!, ST.duo!, ST.glow!], 800),
    ...lineItems(800), ...frameItems(), ...qrItems(),
  ]);
}
/** The frame settings for a picture added through a frame element. */
export const framePatch = (id: string) => elements().find((e) => e.id === id)?.frame ?? {};

// ------------------------------------------------------------------ text styles

export interface TextStyleItem {
  id: string;
  name: string;
  group: string;
  /** One or two text layers. */
  make: (p: Size, dur: number) => TextLayer[];
}
const FONTS = ['Montserrat', 'Lora', 'Inter', 'Georgia', 'Arial Black', 'JetBrains Mono', 'Trebuchet MS', 'Palatino Linotype', 'Impact', 'Segoe UI', 'Times New Roman', 'Verdana', 'Courier New', 'Garamond', 'Tahoma'];
export const FONT_LIST = FONTS;
const PAIRS: [string, string, string][] = [
  ['Lora', 'Montserrat', 'Classic'], ['Montserrat', 'Lora', 'Modern'], ['Arial Black', 'Inter', 'Bold'], ['Georgia', 'Georgia', 'Elegant'],
  ['Impact', 'Montserrat', 'Loud'], ['Palatino Linotype', 'Inter', 'Hymnal'], ['JetBrains Mono', 'Inter', 'Tech'], ['Trebuchet MS', 'Lora', 'Friendly'],
  ['Garamond', 'Montserrat', 'Scripture'], ['Verdana', 'Georgia', 'Clean'],
];
const LOOKS: { name: string; color: string; effect: TextEffect; effectColor: string; upper: boolean; spacing: number }[] = [
  { name: 'Plain', color: '#FFFFFF', effect: 'none', effectColor: '#000000', upper: false, spacing: 0 },
  { name: 'Gold lift', color: '#FFE3A3', effect: 'lift', effectColor: '#000000', upper: false, spacing: 2 },
  { name: 'Neon', color: '#FFFFFF', effect: 'neon', effectColor: '#FF2E97', upper: true, spacing: 4 },
  { name: 'Fire', color: '#FFD23F', effect: 'neon', effectColor: '#FF4500', upper: true, spacing: 2 },
  { name: 'Glitch', color: '#FFFFFF', effect: 'glitch', effectColor: '#2EF2FF', upper: true, spacing: 2 },
  { name: 'Outline', color: '#FFFFFF', effect: 'hollow', effectColor: '#000000', upper: true, spacing: 6 },
  { name: 'Splice', color: '#FFFFFF', effect: 'splice', effectColor: '#7B5CFF', upper: true, spacing: 2 },
  { name: 'Echo', color: '#FFFFFF', effect: 'echo', effectColor: '#1FA2FF', upper: true, spacing: 0 },
  { name: 'Shadow', color: '#FFFFFF', effect: 'shadow', effectColor: '#000000', upper: false, spacing: 0 },
  { name: 'Label', color: '#14233D', effect: 'pill', effectColor: '#FFD66B', upper: true, spacing: 8 },
];
/** Colour sets for each look: text colour (for white text) and glow / label colour. */
const TINTS: [string, string, string][] = [
  ['', '', ''], ['Gold', '#FFD66B', '#FF9F1C'], ['Ice', '#D6F1FF', '#1FA2FF'], ['Rose', '#FFD1DC', '#FF5C8A'], ['Mint', '#D1FFE8', '#10B981'],
];
const SAMPLE = [
  ['WORSHIP NIGHT', 'Friday · 7 PM'], ['You are invited', 'to celebrate with us'], ['HE IS RISEN', 'Easter Sunday Service'], ['Youth Camp', 'Register now'],
  ['Merry Christmas', 'from our church family'], ['WELCOME HOME', 'We are glad you are here'], ['Prayer Meeting', 'Wednesday · 6 PM'], ['Thank You, Lord', 'Thanksgiving Service'],
  ['Revival Week', 'Come expecting'], ['Baptism Sunday', 'New life in Christ'], ['Grace & Peace', 'Romans 1:7'], ['Sunday Service', '9 AM & 11 AM'],
];

export function textStyles(): TextStyleItem[] {
  const out: TextStyleItem[] = [
    { id: 'heading', name: 'Add a heading', group: 'Basic', make: (p, d) => [newText(p, d, { name: 'Heading', text: 'Add a heading', size: Math.round(Math.min(p.w, p.h) * 0.1), weight: 800 })] },
    { id: 'subheading', name: 'Add a subheading', group: 'Basic', make: (p, d) => [newText(p, d, { name: 'Subheading', text: 'Add a subheading', size: Math.round(Math.min(p.w, p.h) * 0.06), weight: 600 })] },
    { id: 'body', name: 'Add a little bit of body text', group: 'Basic', make: (p, d) => [newText(p, d, { name: 'Body', text: 'Add a little bit of body text', size: Math.round(Math.min(p.w, p.h) * 0.035), weight: 400, font: 'Inter' })] },
  ];
  TINTS.forEach(([tn, tc, te], ti) =>
    PAIRS.forEach(([f1, f2, pn], pi) =>
      LOOKS.forEach((lk, li) => {
        const [t1, t2] = SAMPLE[(pi + li + ti * 3) % SAMPLE.length]!;
        const color = tc && lk.color === '#FFFFFF' ? tc : tc && lk.name === 'Fire' ? (ti % 2 ? '#FFE08A' : '#FFC94A') : lk.color;
        const effectColor = tc && lk.effect !== 'none' && lk.effect !== 'lift' && lk.effect !== 'shadow' && lk.effect !== 'hollow' ? te : lk.effectColor;
        const serif = f1 === 'Lora' || f1 === 'Georgia' || f1 === 'Palatino Linotype' || f1 === 'Garamond';
        out.push({
          id: `combo-${pi}-${li}${ti ? `-${ti}` : ''}`, name: `${pn} · ${lk.name}${tn ? ` ${tn}` : ''}`, group: lk.name,
          make: (p, d) => {
            const s = Math.min(p.w, p.h);
            const head = newText(p, d, {
              name: 'Title', text: t1, font: f1, size: Math.round(s * 0.11), weight: serif ? 600 : 800,
              color, effect: lk.effect, effectColor, uppercase: lk.upper, letterSpacing: lk.spacing, y: p.h / 2 - s * 0.05,
            });
            const sub = newText(p, d, {
              name: 'Subtitle', text: t2, font: f2, size: Math.round(s * 0.045), weight: 500, color: lk.effect === 'pill' ? '#FFFFFF' : color === '#FFFFFF' ? '#E5E7EB' : color,
              letterSpacing: 4, y: p.h / 2 + s * 0.1, start: 0.3,
            });
            return [head, sub];
          },
        });
      }),
    ),
  );
  return out;
}

// ------------------------------------------------------------------ effects, filters, transitions, animations (ready-made presets)

export interface EffectItem { id: string; name: string; group: string; effect: TextEffect; color: string; amount: number }
const FX_COLORS: [string, string][] = [
  ['Pink', '#FF2E97'], ['Cyan', '#2EF2FF'], ['Gold', '#FFD66B'], ['Orange', '#FF7A1A'], ['Red', '#FF2E2E'], ['Purple', '#7B5CFF'], ['Blue', '#1FA2FF'],
  ['Green', '#10B981'], ['Lime', '#A3E635'], ['White', '#FFFFFF'], ['Black', '#000000'], ['Navy', '#14233D'], ['Rose', '#FF5C8A'], ['Teal', '#14B8A6'],
  ['Amber', '#F59E0B'], ['Crimson', '#D7263D'], ['Lavender', '#B794F4'], ['Sky', '#7DD3FC'], ['Mint', '#2EE6A6'], ['Coral', '#FF6F61'],
  ['Brown', '#8B5A2B'], ['Plum', '#8E4585'], ['Indigo', '#4F46E5'], ['Silver', '#C0C4CC'], ['Wine', '#7F1D3A'], ['Peach', '#FFB4A2'],
  ['Emerald', '#047857'], ['Sunflower', '#FACC15'],
];
let fxCache: EffectItem[] | undefined;
export function textEffects(): EffectItem[] {
  if (fxCache) return fxCache;
  const out: EffectItem[] = [];
  const kinds = TEXT_EFFECTS.filter((e) => e.id !== 'none');
  // Four strengths × 28 colours × every effect: 1000 ready-made looks.
  for (const [an, amount] of [['', 55], [' strong', 90], [' soft', 30], [' bold', 75]] as const)
    for (const [cn, c] of FX_COLORS)
      for (const k of kinds) if (out.length < 1000) out.push({ id: `fx-${k.id}-${cn.toLowerCase()}${an ? `-${an.trim()}` : ''}`, name: `${k.name} · ${cn}${an}`, group: k.name, effect: k.id, color: c, amount });
  return (fxCache = out);
}

export interface FilterItem { id: string; name: string; group: string; adjust: ImageAdjust }
const FILTER_GROUPS: { name: string; base: Partial<ImageAdjust>; tint: string }[] = [
  { name: 'Life', base: { contrast: 108, saturation: 112, brightness: 103 }, tint: '#FFE8C2' },
  { name: 'Vivid', base: { saturation: 150, contrast: 115 }, tint: '#FF2E97' },
  { name: 'Warm', base: { warmth: 40, saturation: 110 }, tint: '#FF9F1C' },
  { name: 'Cool', base: { warmth: -40, saturation: 95 }, tint: '#1FA2FF' },
  { name: 'Golden', base: { warmth: 55, saturation: 120, contrast: 106, vignette: 20 }, tint: '#D4A64A' },
  { name: 'Film', base: { contrast: 92, saturation: 88, fade: 30, warmth: 10 }, tint: '#B08968' },
  { name: 'Vintage', base: { sepia: 45, contrast: 95, fade: 25, vignette: 30 }, tint: '#C8A27A' },
  { name: 'Mono', base: { saturation: 0, contrast: 118 }, tint: '#9CA3AF' },
  { name: 'Moody', base: { contrast: 128, brightness: 88, saturation: 80, vignette: 45 }, tint: '#14233D' },
  { name: 'Dreamy', base: { brightness: 112, contrast: 88, saturation: 112, blur: 0.6 }, tint: '#F0B6E5' },
  { name: 'Pastel', base: { brightness: 110, contrast: 85, saturation: 75, fade: 20 }, tint: '#C7D2FE' },
  { name: 'Night', base: { brightness: 85, contrast: 115, warmth: -30, saturation: 85, vignette: 35 }, tint: '#4361EE' },
];
const TWEAKS: { name: string; add: Partial<Omit<ImageAdjust, 'tint'>> & { wash?: true } }[] = [
  { name: '', add: {} }, { name: 'edge', add: { vignette: 35 } }, { name: 'matte', add: { fade: 25 } }, { name: 'punch', add: { contrast: 15, saturation: 10 } }, { name: 'tone', add: { wash: true } },
];
let filterCache: FilterItem[] | undefined;
export function filters(): FilterItem[] {
  if (filterCache) return filterCache;
  const out: FilterItem[] = [];
  for (const g of FILTER_GROUPS)
    for (let i = 0; i < 50; i++) {
      const strength = 0.45 + ((i % 10) / 9) * 0.85, tw = TWEAKS[Math.floor(i / 10)]!;
      const a: ImageAdjust = { ...NO_ADJUST };
      for (const [k, v] of Object.entries(g.base) as [keyof ImageAdjust, number][]) {
        const n = (NO_ADJUST[k] as number) ?? 0;
        (a as unknown as Record<string, number>)[k] = Math.round((n + (v - n) * strength) * 10) / 10;
      }
      for (const [k, v] of Object.entries(tw.add)) if (k !== 'wash') (a as unknown as Record<string, number>)[k] = ((a as unknown as Record<string, number>)[k] ?? 0) + (v as number);
      if (tw.add.wash) { a.tint = g.tint; a.tintAmount = Math.round(20 + strength * 25); }
      out.push({ id: `f-${g.name.toLowerCase()}-${i + 1}`, name: `${g.name} ${String(i + 1).padStart(2, '0')}${tw.name ? ` ${tw.name}` : ''}`, group: g.name, adjust: a });
    }
  return (filterCache = out);
}

export interface TransitionItem { id: string; name: string; group: string; kind: TransitionKind; dur: number; ease: Ease }
let trCache: TransitionItem[] | undefined;
export function transitionPresets(): TransitionItem[] {
  if (trCache) return trCache;
  const out: TransitionItem[] = [];
  const DURS: [string, number][] = [['Quick', 0.3], ['Short', 0.5], ['', 0.8], ['Long', 1.2], ['Slow', 1.6]];
  for (const e of EASES)
    for (const [dn, dur] of DURS)
      for (const t of TRANSITIONS) if (t.id !== 'cut')
        out.push({ id: `tr-${t.id}-${dur}-${e.id}`, name: `${t.name}${dn ? ` · ${dn}` : ''}${e.id === 'smooth' ? '' : ` · ${e.name}`}`, group: t.group, kind: t.id, dur, ease: e.id });
  return (trCache = out);
}

export interface AnimItem { id: string; name: string; group: 'In' | 'Out' | 'Combo'; in: AnimIn; out: AnimIn; inDur: number; outDur: number; text?: boolean }
let animCache: AnimItem[] | undefined;
export function animPresets(): AnimItem[] {
  if (animCache) return animCache;
  const out: AnimItem[] = [];
  // Six speeds: 144 in / out and 864 combos (1008 in all).
  const SPEEDS: [string, number][] = [['Fast', 0.4], ['', 0.8], ['Slow', 1.4], ['Very fast', 0.25], ['Quick', 0.6], ['Very slow', 2]];
  const kinds = ANIMS.filter((a) => a.id !== 'none');
  for (const [sn, d] of SPEEDS)
    for (const a of kinds) {
      out.push({ id: `in-${a.id}-${d}`, name: `${a.name}${sn ? ` · ${sn}` : ''}`, group: 'In', in: a.id, out: 'none', inDur: d, outDur: 0.5, text: a.text });
      out.push({ id: `out-${a.id}-${d}`, name: `${a.name}${sn ? ` · ${sn}` : ''}`, group: 'Out', in: 'none', out: a.id, inDur: 0.5, outDur: d, text: a.text });
    }
  for (const [sn, d] of SPEEDS)
    for (const a of kinds)
      for (const b of kinds)
        out.push({ id: `combo-${a.id}-${b.id}-${d}`, name: `${a.name} → ${b.name}${sn ? ` · ${sn}` : ''}`, group: 'Combo', in: a.id, out: b.id, inDur: d, outDur: d, text: a.text || b.text });
  return (animCache = out);
}

// ------------------------------------------------------------------ resize / adapt

/** Fit scenes made for one size into another (keeps the layout centred and in proportion). */
export function adaptScenes(scenes: Scene[], from: Size, to: Size): Scene[] {
  const k = Math.min(to.w / from.w, to.h / from.h);
  return scenes.map((s) => ({
    ...s,
    layers: s.layers.map((l) => {
      const base = { ...l, x: to.w / 2 + (l.x - from.w / 2) * k, y: to.h / 2 + (l.y - from.h / 2) * k, w: l.w * k, h: l.h * k };
      if (l.kind === 'text') return { ...base, size: Math.max(4, Math.round(l.size * k)) } as Layer;
      if (l.kind === 'shape') return { ...base, strokeWidth: l.strokeWidth * k, radius: l.radius * k } as Layer;
      if (l.kind === 'image') return { ...base, border: l.border * k, radius: l.radius >= 9999 ? 9999 : l.radius * k } as Layer;
      return base as Layer;
    }),
  }));
}

// ------------------------------------------------------------------ templates × themes

interface Theme { name: string; loop: string; accent: string; glow: string; text: string; bg?: string; light?: boolean; from?: string; to?: string }
const ORIGINAL: Theme = { name: 'Original', loop: '', accent: '', glow: '', text: '' };
/** Moving backgrounds with no words of their own, good behind a template's text. */
const THEME_LOOPS = [
  'heaven-rays', 'galaxy-drift', 'ember-flare', 'living-water', 'bokeh-rise', 'starry-host', 'aurora-veil', 'glory-clouds', 'silk-waves', 'colour-haze',
  'iridescent', 'smoke-wisps', 'light-shafts', 'cloudy-sky', 'pulse-rings', 'star-warp', 'river-of-life', 'holy-glow', 'sky-lanterns', 'mountain-majesty', 'rain-drops',
];
const lum = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114; };
const THEMES_PER_TEMPLATE = 43;
let darkThemes: Theme[] | undefined;
function DARK(): Theme[] {
  if (darkThemes) return darkThemes;
  const out: Theme[] = [ORIGINAL];
  const P = LOOP_PALETTES.length;
  for (let i = 0; out.length < THEMES_PER_TEMPLATE; i++) {
    const loop = THEME_LOOPS[i % THEME_LOOPS.length]!;
    const [pn, main, accent, bg] = LOOP_PALETTES[(i * 7 + Math.floor(i / THEME_LOOPS.length) * 3) % P]!;
    const light = lum(accent) >= lum(main) ? accent : main;
    out.push({ name: `${pn} ${loopById(loop).name}`, loop, accent: lum(light) < 140 ? '#FFFFFF' : light, glow: main, text: '#FFFFFF', bg });
  }
  return (darkThemes = out);
}
/** Light papers (dark text) and rich dark papers (gold text), for printed cards. */
const PAPERS: [name: string, from: string, to: string, accent: string, text: string][] = [
  ['Blush', '#FFF5F7', '#F8DCE3', '#C2697F', '#3A1F27'], ['Sage', '#F7FAF5', '#DCE8D6', '#5E7C5A', '#1F2A1E'], ['Sky', '#F5F9FF', '#D6E4FF', '#2E5BFF', '#0B1530'],
  ['Lavender', '#FBF8FF', '#E6DCFF', '#7B5CFF', '#2A2140'], ['Ivory', '#FFFDF7', '#F3E9D2', '#B8892F', '#2C2418'], ['Peach', '#FFF8F3', '#FFDCC8', '#D9653B', '#3B1E12'],
  ['Mint', '#F4FFFA', '#CFF5E5', '#0F9F6E', '#0E2A20'], ['Linen', '#FBF7F0', '#E9DFCF', '#8B5A2B', '#2E2015'], ['Kraft', '#F2E6D3', '#D9C3A0', '#6F4E37', '#2B1D12'],
  ['Rose gold', '#FFF6F2', '#F2D3C9', '#B76E79', '#3A2226'], ['Lilac', '#FCF7FF', '#EBDDF5', '#8E4585', '#2E1530'], ['Dove grey', '#FAFAFA', '#E2E4E8', '#4B5563', '#111827'],
  ['Lemon', '#FFFEF2', '#FFF1B8', '#B7791F', '#2D230A'], ['Coral', '#FFF7F5', '#FFD5CC', '#E0533D', '#3A140E'], ['Eucalyptus', '#F5FAF8', '#D5E6DE', '#5F8575', '#1B2B25'],
  ['Terracotta', '#FFF6F0', '#F1D2C0', '#C8664B', '#3A1C12'], ['Ocean mist', '#F3FBFF', '#CDEBF5', '#0E7490', '#0B2530'], ['Cream gold', '#FFFBEF', '#F5E6C8', '#D4A64A', '#2C2418'],
  ['Pearl', '#FFFFFF', '#EEF0F5', '#6366F1', '#1E1B4B'], ['Olive', '#FAFBF3', '#E3E8C8', '#708238', '#22270F'], ['Wine', '#FFF6F8', '#F2D0DA', '#7F1D3A', '#2E0B16'],
];
const DARK_PAPERS: [string, string, string, string][] = [
  ['Midnight gold', '#0B1530', '#1F2E52', '#D4A64A'], ['Emerald gold', '#04261B', '#0B4232', '#E9C46A'], ['Burgundy', '#2A0712', '#4E1124', '#F5E6C8'],
  ['Navy silver', '#0A1428', '#22314F', '#E5E7EB'], ['Plum', '#1C0A1F', '#3B1845', '#F0B6E5'], ['Chocolate', '#1F130B', '#3D2716', '#E9C46A'],
  ['Forest', '#0B1F14', '#1E3B2A', '#C8FF9E'], ['Charcoal', '#111111', '#2A2A2A', '#D4A64A'], ['Royal', '#120B33', '#2B1D6B', '#FFD66B'],
  ['Teal', '#032A2A', '#0B4A4A', '#99F6E4'], ['Black rose', '#0F0A0C', '#2B1820', '#FF8FAB'], ['Espresso', '#1A0F0A', '#352017', '#FFD8A8'],
  ['Ink', '#05070F', '#151B2E', '#8EC5FF'], ['Wine gold', '#1E0610', '#3E0E22', '#FFD66B'], ['Slate', '#0F172A', '#334155', '#FDE68A'],
  ['Mocha', '#2B1B14', '#4A3328', '#F5E6C8'], ['Pine', '#06120B', '#173524', '#F6E05E'], ['Aubergine', '#1A0B24', '#33154A', '#C4B5FD'],
  ['Obsidian', '#000000', '#1A1A1A', '#FFFFFF'], ['Copper night', '#140A04', '#33190A', '#FFB070'], ['Deep sea', '#01111F', '#0A2E4A', '#A6FFCB'],
];
let lightThemes: Theme[] | undefined;
function LIGHT(): Theme[] {
  if (lightThemes) return lightThemes;
  const out: Theme[] = [ORIGINAL];
  for (const [name, from, to, accent, text] of PAPERS) out.push({ name, loop: '', accent, glow: accent, text, light: true, from, to });
  for (const [name, from, to, accent] of DARK_PAPERS) out.push({ name, loop: '', accent, glow: accent, text: '#FFFFFF', from, to });
  return (lightThemes = out.slice(0, THEMES_PER_TEMPLATE));
}

export interface TemplateItem extends Template {
  theme: string;
}
function applyTheme(p: Project, th: Theme): Project {
  if (!th.text) return p;
  const scenes = p.scenes.map((s) => {
    let background = s.background;
    if (th.loop && (background.kind === 'loop' || background.kind === 'gradient' || background.kind === 'color')) {
      const params = { ...defaultParams(th.loop), main: th.glow, accent: th.accent, ...(th.bg ? { bg: th.bg } : {}) };
      background = { kind: 'loop', id: th.loop, params, dim: background.kind === 'loop' ? background.dim : 0.2 };
    } else if (th.from && th.to) background = { kind: 'gradient', from: th.from, to: th.to, angle: 160 };
    const layers = s.layers.map((l): Layer => {
      if (l.kind === 'text') {
        const neutral = /^#(F|E)/i.test(l.color) && !/^#FFD|^#FFE|^#F5E/i.test(l.color);
        const dark = /^#[0-4]/.test(l.color);
        const color = th.light ? (neutral || dark ? th.text : th.accent) : neutral || dark ? th.text : th.accent;
        return { ...l, color, effectColor: l.effect === 'pill' ? th.glow : l.effect === 'none' || l.effect === 'lift' || l.effect === 'shadow' ? l.effectColor : th.glow };
      }
      if (l.kind === 'shape') return { ...l, stroke: l.stroke ? th.accent : '', fill: l.fill && /^#(D4|C9|7B|FF|F4|9C)/i.test(l.fill) ? (th.light ? th.accent : th.glow) : l.fill, fill2: l.fill2 ? th.accent : '' };
      if (l.kind === 'qr') return { ...l, color: th.light ? th.text : l.color };
      return l;
    });
    return { ...s, background, layers };
  });
  return { ...p, scenes };
}
let tplCache: TemplateItem[] | undefined;
/** The hand-made templates first, then ~800 designed ones (each its own layout, style and words). */
export function templates(): TemplateItem[] {
  if (tplCache) return tplCache;
  const hand = TEMPLATES.map((t) => ({ ...t, theme: 'Original' }));
  const made = designedTemplates(800 - hand.length).map((t) => ({ ...t, theme: t.desc.split(' · ')[1] ?? '' }));
  // Mix them so the gallery starts varied.
  const out: TemplateItem[] = [];
  for (let i = 0; i < Math.max(hand.length, made.length); i++) {
    if (made[i]) out.push(made[i]!);
    if (hand[i]) out.push(hand[i]!);
  }
  return (tplCache = out);
}

/** Template scenes ready to drop into a project of another size (fresh ids). */
export function templateScenes(t: Template, to: Size): Scene[] {
  const src = t.make();
  return adaptScenes(src.scenes, src, to).map((s) => ({ ...s, id: uid(), layers: s.layers.map((l) => ({ ...l, id: uid() })) }));
}
