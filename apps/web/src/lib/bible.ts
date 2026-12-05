/**
 * Offline Bible: public-domain translations downloaded once (about 4–5 MB each) and kept on this
 * device. Source: github.com/thiagobodruk/bible (JSON: [{abbrev, name, chapters: [[verse…]]}]).
 * The Tagalog ULB is converted from eBible.org (CC BY-SA 4.0) and served by the app itself
 * (public/bibles/), because eBible.org does not allow browser downloads.
 */
import { create } from 'zustand';
import { BIBLE_BOOKS, cleanVerse, formatBibleRef, type BibleRef } from '@psalter/core';
import { db } from './db';

export interface Translation {
  id: string;
  short: string;
  name: string;
  lang: 'en' | 'tl';
  file: string;
  /** Download size in MB (approx.). */
  mb: number;
  /** Full download address when not from the thiagobodruk repo. */
  url?: string;
  /** Required credit line (open-licence translations). */
  credit?: string;
  /** One plain line: what it is like and who it suits. */
  about: string;
  /** Shown as "Suggested" (best first choice in its language). */
  suggested?: boolean;
}

const RAW = 'https://raw.githubusercontent.com/thiagobodruk/bible/master/json/';

/** All public domain, except the Tagalog ULB (free to use with credit, CC BY-SA 4.0). */
export const TRANSLATIONS: Translation[] = [
  {
    id: 'tlulb',
    short: 'TLULB',
    name: 'Tagalog Unlocked Literal Bible (2018)',
    lang: 'tl',
    file: 'tl_ulb',
    mb: 5.0,
    url: '/bibles/tl_ulb.json',
    credit: 'Tagalog Unlocked Literal Bible © 2018 Door43 World Missions Community, CC BY-SA 4.0 (eBible.org)',
    about: 'Modern, everyday Tagalog. The closest free Bible to Magandang Balita (MBBTAG).',
    suggested: true,
  },
  { id: 'tl1905', short: 'ADB', name: 'Ang Biblia (1905), Tagalog', lang: 'tl', file: 'tl_abtag', mb: 5.0, about: 'Classic Tagalog (1905), the old church Bible wording.' },
  { id: 'web', short: 'WEB', name: 'World English Bible', lang: 'en', file: 'en_web', mb: 4.2, about: 'Modern, easy English. Good for slides.', suggested: true },
  { id: 'kjv', short: 'KJV', name: 'King James Version', lang: 'en', file: 'en_kjv', mb: 4.2, about: 'Classic English with thee and thou (1611/1769).' },
  { id: 'webbe', short: 'WEBBE', name: 'World English Bible (British)', lang: 'en', file: 'en_webbe', mb: 4.2, about: 'Same as WEB, with British spelling.' },
  { id: 'asv', short: 'ASV', name: 'American Standard Version (1901)', lang: 'en', file: 'en_asv', mb: 4.2, about: 'Classic, word-for-word English (1901).' },
  { id: 'bbe', short: 'BBE', name: 'Bible in Basic English', lang: 'en', file: 'en_bbe', mb: 4.1, about: 'Very simple English, using about 1,000 basic words.' },
  { id: 'dra', short: 'DRA', name: 'Douay-Rheims (1899)', lang: 'en', file: 'en_dra', mb: 4.2, about: 'Catholic English Bible (1899).' },
  { id: 'darby', short: 'DARBY', name: 'Darby Translation', lang: 'en', file: 'en_darby', mb: 4.2, about: 'Word-for-word English (1890).' },
  { id: 'ylt', short: 'YLT', name: "Young's Literal Translation", lang: 'en', file: 'en_ylt98', mb: 4.3, about: 'Very literal, word-for-word English (1898).' },
];

export const translationById = (id: string) => TRANSLATIONS.find((t) => t.id === id);

interface StoredBible {
  id: string;
  /** Book names as written in this translation. */
  names: string[];
  chapters: string[][][];
  savedAt: string;
}

const loaded = new Map<string, StoredBible>();

async function getBible(id: string): Promise<StoredBible | undefined> {
  const hit = loaded.get(id);
  if (hit) return hit;
  const b = (await db.bibles.get(id)) as StoredBible | undefined;
  if (b) loaded.set(id, b);
  return b;
}

export interface Verse {
  n: number;
  text: string;
}

export interface Passage {
  ref: string;
  translation: Translation;
  chapter: number;
  verses: Verse[];
}

/** The verses of a reference in one translation (the whole chapter when no verse is given). */
export async function getPassage(id: string, r: Pick<BibleRef, 'book' | 'chapter' | 'from' | 'to'>): Promise<Passage | null> {
  const t = translationById(id);
  const b = await getBible(id);
  if (!t || !b) return null;
  const ch = b.chapters[r.book]?.[r.chapter - 1];
  if (!ch) return null;
  const from = r.from ?? 1;
  const to = Math.min(r.to ?? (r.from ?? ch.length), ch.length);
  const verses: Verse[] = [];
  for (let n = from; n <= to; n++) if (ch[n - 1] !== undefined) verses.push({ n, text: ch[n - 1]! });
  if (!verses.length) return null;
  return { ref: formatBibleRef(r, t.lang), translation: t, chapter: r.chapter, verses };
}

export async function chapterCount(id: string, book: number): Promise<number> {
  return (await getBible(id))?.chapters[book]?.length ?? 0;
}

/** Slide lines for a passage: "16 For God so loved…" (one verse per line). */
export function passageLines(p: Passage, numbers = true): string[] {
  return p.verses.map((v) => (numbers ? `${v.n} ${v.text}` : v.text));
}

interface BibleState {
  installed: string[];
  ready: boolean;
  /** Translation being downloaded and how far (0–1). */
  downloading: { id: string; progress: number } | null;
  error: string | null;
  /** Main translation and the one shown next to it (optional). */
  main: string;
  second: string | null;
  load: () => Promise<void>;
  download: (id: string) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
  choose: (patch: { main?: string; second?: string | null }) => void;
}

const PREF = 'psalter-bible';

export const useBible = create<BibleState>()((set, get) => ({
  installed: [],
  ready: false,
  downloading: null,
  error: null,
  main: 'kjv',
  second: null,
  load: async () => {
    if (get().ready) return;
    const keys = (await db.bibles.toCollection().primaryKeys()) as string[];
    let pref: { main?: string; second?: string | null } = {};
    try {
      pref = JSON.parse(localStorage.getItem(PREF) ?? '{}');
    } catch {
      /* ignore */
    }
    const main = pref.main && keys.includes(pref.main) ? pref.main : keys[0] ?? 'kjv';
    const second = pref.second && keys.includes(pref.second) && pref.second !== main ? pref.second : null;
    set({ installed: keys, ready: true, main, second });
  },
  download: async (id) => {
    const t = translationById(id);
    if (!t || get().downloading) return false;
    set({ downloading: { id, progress: 0 }, error: null });
    try {
      const res = await fetch(t.url ?? `${RAW}${t.file}.json`);
      if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
      const total = Number(res.headers.get('content-length')) || t.mb * 1024 * 1024;
      const reader = res.body.getReader();
      const parts: BlobPart[] = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value as Uint8Array<ArrayBuffer>);
        got += value.length;
        set({ downloading: { id, progress: Math.min(0.99, got / total) } });
      }
      const text = new TextDecoder('utf-8').decode(await new Blob(parts).arrayBuffer()).replace(/^\uFEFF/, '');
      const data = JSON.parse(text) as { name: string; chapters: string[][] }[];
      if (!Array.isArray(data) || data.length < 66) throw new Error('This file does not look like a whole Bible.');
      const rec: StoredBible = {
        id,
        names: data.map((b) => b.name),
        chapters: data.map((b) => b.chapters.map((c) => c.map(cleanVerse))),
        savedAt: new Date().toISOString(),
      };
      await db.bibles.put(rec);
      loaded.set(id, rec);
      const installed = [...new Set([...get().installed, id])];
      const patch: Partial<BibleState> = { installed, downloading: null };
      if (!get().installed.includes(get().main)) patch.main = id;
      set(patch);
      localStorage.setItem(PREF, JSON.stringify({ main: get().main, second: get().second }));
      return true;
    } catch (e) {
      set({ downloading: null, error: navigator.onLine ? (e instanceof Error ? e.message : String(e)) : 'No internet. Connect once to download; after that it works offline.' });
      return false;
    }
  },
  remove: async (id) => {
    await db.bibles.delete(id);
    loaded.delete(id);
    const installed = get().installed.filter((x) => x !== id);
    const main = installed.includes(get().main) ? get().main : installed[0] ?? 'kjv';
    const second = get().second && installed.includes(get().second!) && get().second !== main ? get().second : null;
    set({ installed, main, second });
    localStorage.setItem(PREF, JSON.stringify({ main, second }));
  },
  choose: (patch) => {
    set(patch);
    localStorage.setItem(PREF, JSON.stringify({ main: get().main, second: get().second }));
  },
}));

export const bookName = (book: number, lang: 'en' | 'tl' = 'en') => BIBLE_BOOKS[book]?.[lang === 'tl' ? 1 : 0] ?? '';

export interface SearchHit {
  translation: Translation;
  book: number;
  chapter: number;
  verse: number;
  text: string;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The words of a search ("love one another" → love, one, another), at least 2 letters each. */
export function searchWords(q: string): string[] {
  return [...new Set(fold(q).split(/[^\p{L}\p{N}'-]+/u).filter((w) => w.length >= 2))];
}

/** Finds a word anywhere it starts a word ("love" also finds "loved", "loveth"). */
export function wordRegex(words: string[]): RegExp {
  return new RegExp(`(^|[^\\p{L}\\p{N}])(${words.map(escapeRe).join('|')})`, 'giu');
}

/**
 * Word search through one translation: verses that contain every word (in any order).
 * Returns the first `limit` hits in Bible order and the total count.
 */
export async function searchBible(id: string, q: string, limit = 200): Promise<{ hits: SearchHit[]; total: number }> {
  const t = translationById(id);
  const b = await getBible(id);
  const words = searchWords(q);
  if (!t || !b || !words.length) return { hits: [], total: 0 };
  const res = words.map((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(w)}`, 'u'));
  const hits: SearchHit[] = [];
  let total = 0;
  b.chapters.forEach((chs, book) =>
    chs.forEach((vs, c) =>
      vs.forEach((text, v) => {
        if (!text) return;
        const f = fold(text);
        if (!res.every((re) => re.test(f))) return;
        total++;
        if (hits.length < limit) hits.push({ translation: t, book, chapter: c + 1, verse: v + 1, text });
      }),
    ),
  );
  return { hits, total };
}
