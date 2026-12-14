/**
 * Create (video & design maker): the project data model.
 *
 * A project is a list of scenes played one after another (the main track). Each scene has a
 * background and layers (text, shapes, pictures, QR codes) that each have their own time range
 * and in/out animation (the overlay tracks). Music clips sit on the audio track.
 * Everything is plain JSON, so a project saves to IndexedDB, exports to a file and imports back.
 */
import { uid } from '../db';
import type { LoopParams } from '../loops';

export const PROJECT_VERSION = 1;

// ------------------------------------------------------------------ formats

export interface FormatPreset {
  id: string;
  name: string;
  group: 'Video' | 'Social' | 'Print';
  w: number;
  h: number;
  /** Starts as a video (several scenes, music) or a single design. */
  video: boolean;
  hint: string;
}

export const FORMATS: FormatPreset[] = [
  { id: 'video', name: 'Video (16:9)', group: 'Video', w: 1920, h: 1080, video: true, hint: 'Projector, YouTube, Facebook' },
  { id: 'reel', name: 'Reel / Story', group: 'Video', w: 1080, h: 1920, video: true, hint: 'TikTok, Reels, Stories' },
  { id: 'square-video', name: 'Square video', group: 'Video', w: 1080, h: 1080, video: true, hint: 'Facebook and Instagram feed' },
  { id: 'post', name: 'Square post', group: 'Social', w: 1080, h: 1080, video: false, hint: 'Instagram, Facebook' },
  { id: 'portrait', name: 'Portrait post', group: 'Social', w: 1080, h: 1350, video: false, hint: 'Instagram 4:5' },
  { id: 'story', name: 'Story graphic', group: 'Social', w: 1080, h: 1920, video: false, hint: 'Stories, phone wallpaper' },
  { id: 'cover', name: 'Facebook cover', group: 'Social', w: 1640, h: 624, video: false, hint: 'Page or group cover' },
  { id: 'slide', name: 'Presentation slide', group: 'Social', w: 1920, h: 1080, video: false, hint: 'Projector, announcements' },
  { id: 'invite', name: 'Invitation 5×7 in', group: 'Print', w: 1500, h: 2100, video: false, hint: 'Print at 300 dpi' },
  { id: 'flyer', name: 'Flyer A5', group: 'Print', w: 1748, h: 2480, video: false, hint: 'Print at 300 dpi' },
  { id: 'poster', name: 'Poster A4', group: 'Print', w: 2480, h: 3508, video: false, hint: 'Print at 300 dpi' },
];

// ------------------------------------------------------------------ backgrounds

export type SceneBg =
  | { kind: 'none' }
  | { kind: 'color'; color: string }
  | { kind: 'gradient'; from: string; to: string; angle: number }
  | { kind: 'image'; src: string; dim: number }
  | { kind: 'loop'; id: string; params: LoopParams; dim: number }
  | { kind: 'design'; id: string; dim: number };

// ------------------------------------------------------------------ layers

export type AnimIn = 'none' | 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'zoom-in' | 'zoom-out' | 'pop' | 'blur' | 'wipe' | 'typewriter' | 'rise';
export const ANIMS: { id: AnimIn; name: string; text?: boolean }[] = [
  { id: 'none', name: 'None' }, { id: 'fade', name: 'Fade' }, { id: 'rise', name: 'Rise' }, { id: 'slide-up', name: 'Slide up' },
  { id: 'slide-down', name: 'Slide down' }, { id: 'slide-left', name: 'Slide left' }, { id: 'slide-right', name: 'Slide right' },
  { id: 'zoom-in', name: 'Zoom in' }, { id: 'zoom-out', name: 'Zoom out' }, { id: 'pop', name: 'Pop' }, { id: 'blur', name: 'Blur' },
  { id: 'wipe', name: 'Wipe' }, { id: 'typewriter', name: 'Typewriter', text: true },
];

export type Blend = 'source-over' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'lighter' | 'color-dodge' | 'soft-light' | 'difference';
export const BLENDS: { id: Blend; name: string }[] = [
  { id: 'source-over', name: 'Normal' }, { id: 'multiply', name: 'Multiply' }, { id: 'screen', name: 'Screen' }, { id: 'overlay', name: 'Overlay' },
  { id: 'darken', name: 'Darken' }, { id: 'lighten', name: 'Lighten' }, { id: 'lighter', name: 'Add' }, { id: 'color-dodge', name: 'Color dodge' },
  { id: 'soft-light', name: 'Soft light' }, { id: 'difference', name: 'Difference' },
];

interface LayerBase {
  id: string;
  name: string;
  /** Centre, size and turn, in project pixels and degrees. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  /** 0 … 1 */
  opacity: number;
  blend: Blend;
  hidden: boolean;
  locked: boolean;
  /** Seconds from the start of its scene. */
  start: number;
  end: number;
  anim: { in: AnimIn; out: AnimIn; inDur: number; outDur: number };
  /** Keeps moving while it is on screen (after coming in). */
  loop?: LoopAnim;
  /** Seconds per loop cycle. */
  loopSpeed?: number;
}

export type LoopAnim = 'none' | 'pulse' | 'float' | 'swing' | 'spin' | 'shake' | 'blink' | 'breathe' | 'heartbeat' | 'wobble' | 'bounce' | 'drift';
export const LOOP_ANIMS: { id: LoopAnim; name: string }[] = [
  { id: 'none', name: 'None' }, { id: 'pulse', name: 'Pulse' }, { id: 'float', name: 'Float' }, { id: 'swing', name: 'Swing' },
  { id: 'spin', name: 'Spin' }, { id: 'shake', name: 'Shake' }, { id: 'blink', name: 'Blink' }, { id: 'breathe', name: 'Breathe' },
  { id: 'heartbeat', name: 'Heartbeat' }, { id: 'wobble', name: 'Wobble' }, { id: 'bounce', name: 'Bounce' }, { id: 'drift', name: 'Drift' },
];

export type TextEffect = 'none' | 'shadow' | 'lift' | 'hollow' | 'splice' | 'echo' | 'outline' | 'neon' | 'glitch' | 'pill';
export const TEXT_EFFECTS: { id: TextEffect; name: string }[] = [
  { id: 'none', name: 'None' }, { id: 'shadow', name: 'Shadow' }, { id: 'lift', name: 'Lift' }, { id: 'hollow', name: 'Hollow' },
  { id: 'splice', name: 'Splice' }, { id: 'echo', name: 'Echo' }, { id: 'outline', name: 'Outline' }, { id: 'neon', name: 'Neon' },
  { id: 'glitch', name: 'Glitch' }, { id: 'pill', name: 'Background' },
];

export interface TextLayer extends LayerBase {
  kind: 'text';
  text: string;
  font: string;
  /** Pixels at project size. */
  size: number;
  weight: number;
  italic: boolean;
  color: string;
  align: 'left' | 'center' | 'right';
  /** Multiple of the font size. */
  lineHeight: number;
  /** Ems × 100 (e.g. 10 = 0.1 em). */
  letterSpacing: number;
  uppercase: boolean;
  /** -100 … 100: bends the text into an arc (0 = straight). */
  curve: number;
  effect: TextEffect;
  effectColor: string;
  /** 0 … 100 */
  effectAmount: number;
  underline?: boolean;
  /** Part of the captions / lyrics track (edited together in the Captions list). */
  caption?: boolean;
}

export type ShapeKind = 'rect' | 'ellipse' | 'triangle' | 'star' | 'polygon' | 'line' | 'arrow' | 'heart' | 'cross' | 'dove' | 'crown' | 'diamond' | 'bubble' | 'ribbon' | 'badge' | 'ring' | 'flame' | 'arch'
  | 'flower' | 'daisy' | 'tulip' | 'leaf' | 'rose' | 'blossom' | 'sprig' | 'wreath'
  | 'sunburst' | 'book' | 'church' | 'candle' | 'chalice' | 'cloud' | 'blob' | 'wave' | 'tag' | 'seal'
  | 'note' | 'notes' | 'mic' | 'guitar' | 'speaker' | 'headphones' | 'equalizer' | 'soundwave' | 'spotlight' | 'ticket' | 'lightning' | 'drum' | 'piano'
  | 'megaphone' | 'curtain' | 'hand' | 'vinyl';
export interface ShapeLayer extends LayerBase {
  kind: 'shape';
  shape: ShapeKind;
  fill: string;
  /** Second colour for a gradient fill ('' = solid). */
  fill2: string;
  stroke: string;
  strokeWidth: number;
  dash: 'solid' | 'dashed' | 'dotted';
  /** Rounded corners (rect), in px. */
  radius: number;
  /** Polygon sides / star points. */
  sides: number;
}

export interface ImageAdjust {
  brightness: number;
  contrast: number;
  saturation: number;
  /** Degrees. */
  hue: number;
  blur: number;
  /** 0 … 100 dark edges. */
  vignette: number;
  /** 0 … 100 warm (+) / cool (−) */
  warmth: number;
  /** 0 … 100 old-photo brown. */
  sepia?: number;
  /** 0 … 100 lifted, washed-out blacks. */
  fade?: number;
  /** A colour wash over the picture, and how strong (0 … 100). */
  tint?: string;
  tintAmount?: number;
}
export const NO_ADJUST: ImageAdjust = { brightness: 100, contrast: 100, saturation: 100, hue: 0, blur: 0, vignette: 0, warmth: 0, sepia: 0, fade: 0, tint: '', tintAmount: 0 };

export const IMAGE_FILTERS: { id: string; name: string; adjust: Partial<ImageAdjust> }[] = [
  { id: 'none', name: 'Original', adjust: {} },
  { id: 'vivid', name: 'Vivid', adjust: { saturation: 140, contrast: 112 } },
  { id: 'warm', name: 'Warm', adjust: { warmth: 35, saturation: 110 } },
  { id: 'cool', name: 'Cool', adjust: { warmth: -35 } },
  { id: 'mono', name: 'Black & white', adjust: { saturation: 0, contrast: 115 } },
  { id: 'fade', name: 'Faded', adjust: { contrast: 80, brightness: 110, saturation: 80 } },
  { id: 'drama', name: 'Drama', adjust: { contrast: 135, brightness: 92, vignette: 45 } },
  { id: 'dream', name: 'Dreamy', adjust: { brightness: 112, contrast: 90, blur: 1, saturation: 115 } },
  { id: 'gold', name: 'Golden hour', adjust: { warmth: 50, saturation: 120, contrast: 105, vignette: 25 } },
];

export interface ImageLayer extends LayerBase {
  kind: 'image';
  src: string;
  /** Fill the box (cropping) or fit inside it. */
  fit: 'cover' | 'contain';
  flipX: boolean;
  flipY: boolean;
  /** Rounded corners in px; 9999 = circle/ellipse. */
  radius: number;
  filter: string;
  adjust: ImageAdjust;
  /** Frame line around the picture. */
  border: number;
  borderColor: string;
  /** Cut the picture to a shape (none = its own box). */
  mask?: ShapeKind | 'none';
  /** Remove a plain background: the colour to take out and how close a colour must be (0 … 100). */
  keyColor?: string;
  keyTol?: number;
}

export interface QrLayer extends LayerBase {
  kind: 'qr';
  value: string;
  color: string;
  /** '' = see-through. */
  bg: string;
}

export type Layer = TextLayer | ShapeLayer | ImageLayer | QrLayer;

// ------------------------------------------------------------------ scenes, audio, project

export type TransitionKind =
  | 'cut' | 'fade' | 'fade-black' | 'fade-white' | 'slide-left' | 'slide-right' | 'slide-up' | 'slide-down' | 'cover-left' | 'cover-up'
  | 'wipe' | 'wipe-rtl' | 'wipe-up' | 'wipe-down' | 'zoom' | 'zoom-out' | 'blur' | 'iris' | 'spin' | 'doors' | 'clock';
export const TRANSITIONS: { id: TransitionKind; name: string; group: string }[] = [
  { id: 'cut', name: 'Cut', group: 'Basic' }, { id: 'fade', name: 'Dissolve', group: 'Basic' }, { id: 'fade-black', name: 'Dip to black', group: 'Basic' },
  { id: 'fade-white', name: 'Dip to white', group: 'Light' }, { id: 'slide-left', name: 'Push left', group: 'Slide' }, { id: 'slide-right', name: 'Push right', group: 'Slide' },
  { id: 'slide-up', name: 'Push up', group: 'Slide' }, { id: 'slide-down', name: 'Push down', group: 'Slide' }, { id: 'cover-left', name: 'Cover left', group: 'Slide' },
  { id: 'cover-up', name: 'Cover up', group: 'Slide' }, { id: 'wipe', name: 'Wipe right', group: 'Wipe' }, { id: 'wipe-rtl', name: 'Wipe left', group: 'Wipe' },
  { id: 'wipe-up', name: 'Wipe up', group: 'Wipe' }, { id: 'wipe-down', name: 'Wipe down', group: 'Wipe' }, { id: 'zoom', name: 'Zoom in', group: 'Camera' },
  { id: 'zoom-out', name: 'Zoom out', group: 'Camera' }, { id: 'blur', name: 'Blur', group: 'Camera' }, { id: 'iris', name: 'Circle reveal', group: 'Shape' },
  { id: 'spin', name: 'Spin', group: 'Camera' }, { id: 'doors', name: 'Doors', group: 'Shape' }, { id: 'clock', name: 'Clock wipe', group: 'Shape' },
];
export type Ease = 'smooth' | 'linear' | 'out' | 'in' | 'back';
export const EASES: { id: Ease; name: string }[] = [{ id: 'smooth', name: 'Smooth' }, { id: 'out', name: 'Snappy' }, { id: 'in', name: 'Build' }, { id: 'linear', name: 'Even' }, { id: 'back', name: 'Bounce' }];

export interface Scene {
  id: string;
  name: string;
  /** Seconds. */
  duration: number;
  background: SceneBg;
  /** How this scene comes in from the one before it. */
  transition: { kind: TransitionKind; dur: number; ease?: Ease };
  /** Bottom to top. */
  layers: Layer[];
  /** Design pages: left out of downloads and presenting. */
  hidden?: boolean;
  /** Design pages: nothing on it can be moved or changed. */
  locked?: boolean;
  /** Speaker notes for presenting. */
  notes?: string;
  /** An adjustment over the whole clip (colour, light, blur). */
  adjust?: ImageAdjust;
}

export interface AudioClip {
  id: string;
  name: string;
  /** Where the audio file is kept on this device (db.meta key). */
  key: string;
  /** Seconds on the timeline. */
  start: number;
  /** Seconds skipped at the start of the file. */
  trimStart: number;
  /** Seconds used. */
  duration: number;
  /** Length of the whole file. */
  fileDuration: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  /** Silenced on the timeline (kept, not mixed in). */
  muted?: boolean;
}

export interface Project {
  v: number;
  id: string;
  name: string;
  format: string;
  w: number;
  h: number;
  fps: number;
  video: boolean;
  scenes: Scene[];
  audio: AudioClip[];
  /** Small preview for the projects list. */
  thumb?: string;
  /** Timeline markers, seconds. */
  markers?: number[];
  /** The moment (seconds) used as the cover picture in the projects list. */
  cover?: number;
  /** Folder in the projects list ('' = none). */
  folder?: string;
  createdAt: string;
  updatedAt: string;
}

// ------------------------------------------------------------------ helpers

export const totalDuration = (p: Project) => p.scenes.reduce((s, sc) => s + sc.duration, 0);
/** Seconds where each scene starts. */
export const sceneStarts = (p: Project) => {
  const out: number[] = [];
  let t = 0;
  for (const s of p.scenes) {
    out.push(t);
    t += s.duration;
  }
  return out;
};
/** The scene playing at time t and how far into it. */
export function sceneAt(p: Project, t: number): { index: number; local: number } {
  let acc = 0;
  for (let i = 0; i < p.scenes.length; i++) {
    const d = p.scenes[i]!.duration;
    if (t < acc + d || i === p.scenes.length - 1) return { index: i, local: Math.max(0, Math.min(d, t - acc)) };
    acc += d;
  }
  return { index: 0, local: 0 };
}

const base = (p: { w: number; h: number }, name: string, sceneDur: number, over: Partial<LayerBase> = {}): LayerBase => ({
  id: uid(), name, x: p.w / 2, y: p.h / 2, w: p.w * 0.6, h: p.h * 0.2, rotation: 0, opacity: 1, blend: 'source-over',
  hidden: false, locked: false, start: 0, end: sceneDur, anim: { in: 'fade', out: 'none', inDur: 0.6, outDur: 0.5 }, ...over,
});

export function newText(p: { w: number; h: number }, sceneDur: number, over: Partial<TextLayer> = {}): TextLayer {
  const s = Math.min(p.w, p.h);
  return {
    ...base(p, 'Text', sceneDur, { w: p.w * 0.8, h: s * 0.2 }), kind: 'text', text: 'Your text', font: 'Montserrat', size: Math.round(s * 0.09),
    weight: 700, italic: false, color: '#FFFFFF', align: 'center', lineHeight: 1.15, letterSpacing: 0, uppercase: false, curve: 0,
    effect: 'none', effectColor: '#000000', effectAmount: 50, ...over,
  };
}
export function newShape(p: { w: number; h: number }, sceneDur: number, shape: ShapeKind, over: Partial<ShapeLayer> = {}): ShapeLayer {
  const s = Math.min(p.w, p.h) * 0.35;
  const line = shape === 'line' || shape === 'arrow';
  return {
    ...base(p, SHAPES.find((x) => x.id === shape)?.name ?? 'Shape', sceneDur, { w: line ? s * 1.6 : s, h: line ? s * 0.12 : s }), kind: 'shape', shape,
    fill: line ? '' : '#D4A64A', fill2: '', stroke: line ? '#FFFFFF' : '', strokeWidth: line ? Math.max(4, s * 0.03) : 0, dash: 'solid',
    radius: 0, sides: shape === 'star' ? 5 : 6, ...over,
  };
}
export function newImage(p: { w: number; h: number }, sceneDur: number, src: string, iw: number, ih: number): ImageLayer {
  const k = Math.min((p.w * 0.6) / iw, (p.h * 0.6) / ih);
  return {
    ...base(p, 'Picture', sceneDur, { w: Math.round(iw * k), h: Math.round(ih * k) }), kind: 'image', src, fit: 'cover', flipX: false, flipY: false,
    radius: 0, filter: 'none', adjust: { ...NO_ADJUST }, border: 0, borderColor: '#FFFFFF',
  };
}
export function newQr(p: { w: number; h: number }, sceneDur: number, value: string): QrLayer {
  const s = Math.min(p.w, p.h) * 0.28;
  return { ...base(p, 'QR code', sceneDur, { w: s, h: s }), kind: 'qr', value, color: '#000000', bg: '#FFFFFF' };
}
export const SHAPES: { id: ShapeKind; name: string }[] = [
  { id: 'rect', name: 'Rectangle' }, { id: 'ellipse', name: 'Circle' }, { id: 'triangle', name: 'Triangle' }, { id: 'star', name: 'Star' },
  { id: 'polygon', name: 'Polygon' }, { id: 'heart', name: 'Heart' }, { id: 'line', name: 'Line' }, { id: 'arrow', name: 'Arrow' },
  { id: 'cross', name: 'Cross' }, { id: 'dove', name: 'Dove' }, { id: 'crown', name: 'Crown' }, { id: 'diamond', name: 'Diamond' },
  { id: 'bubble', name: 'Speech bubble' }, { id: 'ribbon', name: 'Ribbon banner' }, { id: 'badge', name: 'Badge' }, { id: 'ring', name: 'Ring' },
  { id: 'flame', name: 'Flame' }, { id: 'arch', name: 'Chapel arch' },
  { id: 'flower', name: 'Flower' }, { id: 'daisy', name: 'Daisy' }, { id: 'tulip', name: 'Tulip' }, { id: 'leaf', name: 'Leaf' },
  { id: 'rose', name: 'Rose' }, { id: 'blossom', name: 'Blossom' }, { id: 'sprig', name: 'Olive sprig' }, { id: 'wreath', name: 'Wreath' },
  { id: 'sunburst', name: 'Sunburst' }, { id: 'book', name: 'Open Bible' }, { id: 'church', name: 'Church' }, { id: 'candle', name: 'Candle' },
  { id: 'chalice', name: 'Communion cup' }, { id: 'cloud', name: 'Cloud' }, { id: 'blob', name: 'Blob' }, { id: 'wave', name: 'Wave' },
  { id: 'tag', name: 'Tag' }, { id: 'seal', name: 'Seal' },
  { id: 'note', name: 'Music note' }, { id: 'notes', name: 'Two notes' }, { id: 'mic', name: 'Microphone' }, { id: 'guitar', name: 'Guitar' },
  { id: 'speaker', name: 'Speaker' }, { id: 'headphones', name: 'Headphones' }, { id: 'equalizer', name: 'Equalizer' }, { id: 'soundwave', name: 'Sound wave' },
  { id: 'spotlight', name: 'Spotlight' }, { id: 'ticket', name: 'Ticket' }, { id: 'lightning', name: 'Lightning' }, { id: 'drum', name: 'Drum' },
  { id: 'piano', name: 'Keyboard' }, { id: 'megaphone', name: 'Megaphone' }, { id: 'curtain', name: 'Stage curtain' }, { id: 'hand', name: 'Raised hand' },
  { id: 'vinyl', name: 'Record' },
];

export function newScene(name: string, duration: number, background: SceneBg = { kind: 'color', color: '#0E1A33' }): Scene {
  return { id: uid(), name, duration, background, transition: { kind: 'fade', dur: 0.6 }, layers: [] };
}

export function newProject(format: FormatPreset | { id: string; w: number; h: number; video: boolean }, name = 'Untitled design'): Project {
  const now = new Date().toISOString();
  return {
    v: PROJECT_VERSION, id: uid(), name, format: format.id, w: format.w, h: format.h, fps: 30, video: format.video,
    scenes: [newScene('Scene 1', format.video ? 5 : 6)], audio: [], createdAt: now, updatedAt: now,
  };
}

/** Fresh ids everywhere (duplicating a scene or importing a project). */
export function reId<T extends Scene | Layer>(x: T): T {
  if ('layers' in x) return { ...x, id: uid(), layers: x.layers.map((l) => ({ ...l, id: uid() })) };
  return { ...x, id: uid() };
}

/** Clean up a project read from a file or an older version (missing fields get defaults). */
export function normalizeProject(raw: unknown): Project {
  const p = raw as Partial<Project>;
  if (!p || typeof p !== 'object' || !Array.isArray(p.scenes) || !p.w || !p.h) throw new Error('This file is not a Psalter Create project.');
  const now = new Date().toISOString();
  return {
    v: PROJECT_VERSION, id: p.id ?? uid(), name: p.name ?? 'Imported design', format: p.format ?? 'custom', w: p.w, h: p.h, fps: p.fps ?? 30,
    video: p.video ?? true, audio: Array.isArray(p.audio) ? p.audio : [], thumb: p.thumb, markers: p.markers, cover: p.cover, folder: p.folder, createdAt: p.createdAt ?? now, updatedAt: p.updatedAt ?? now,
    scenes: p.scenes.map((s, i) => ({
      id: s.id ?? uid(), name: s.name ?? `Scene ${i + 1}`, duration: Math.max(0.5, Number(s.duration) || 5), background: s.background ?? { kind: 'color', color: '#000000' },
      transition: s.transition ?? { kind: 'cut', dur: 0.5 }, hidden: s.hidden, locked: s.locked, notes: s.notes, adjust: s.adjust,
      layers: (s.layers ?? []).map((l) => ({ ...l, anim: l.anim ?? { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 }, blend: l.blend ?? 'source-over' })) as Layer[],
    })),
  };
}
