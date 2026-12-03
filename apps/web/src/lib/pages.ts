/**
 * Reusable slide pages ("Prayer list", "Offering", "Church vision"…): typed once, used in any lineup.
 * A lineup item links to a page by id, so editing the page updates every lineup that uses it.
 * Saved on this device (IndexedDB meta table, included in backups).
 */
import { create } from 'zustand';
import { db } from './db';

export interface SlidePage {
  id: string;
  title: string;
  /** One item per line (names, prayer requests, points…). Blank lines are ignored. */
  text: string;
  /** How many lines fit on one slide before it continues on the next. */
  perSlide: number;
  updatedAt: string;
}

export const PAGE_TEMPLATES: { title: string; text: string; perSlide: number }[] = [
  { title: 'Prayer list', text: 'For our church family\nFor the sick and those who are grieving\nFor our nation and leaders\nFor our missionaries', perSlide: 5 },
  { title: 'Tithes & Offering', text: '“God loves a cheerful giver.” 2 Corinthians 9:7\nOffering boxes are at the back', perSlide: 4 },
  { title: 'Church vision', text: 'Love God\nLove people\nMake disciples', perSlide: 4 },
  { title: 'Birthdays this month', text: '', perSlide: 6 },
  { title: 'Benediction', text: 'The Lord bless you and keep you;\nthe Lord make his face shine on you and be gracious to you;\nthe Lord turn his face toward you and give you peace.\nNumbers 6:24–26', perSlide: 4 },
];

interface PagesState {
  loaded: boolean;
  pages: SlidePage[];
  byId: Map<string, SlidePage>;
  load: () => Promise<void>;
  save: (page: SlidePage) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const index = (pages: SlidePage[]) => {
  const sorted = [...pages].sort((a, b) => a.title.localeCompare(b.title));
  return { pages: sorted, byId: new Map(sorted.map((p) => [p.id, p])) };
};

export const usePages = create<PagesState>()((set, get) => ({
  loaded: false,
  pages: [],
  byId: new Map(),
  load: async () => {
    try {
      const v = (await db.meta.get('slidePages'))?.value as SlidePage[] | undefined;
      set({ loaded: true, ...index(v ?? []) });
    } catch {
      set({ loaded: true });
    }
  },
  save: async (page) => {
    const next = [...get().pages.filter((p) => p.id !== page.id), { ...page, updatedAt: new Date().toISOString() }];
    set(index(next));
    await db.meta.put({ key: 'slidePages', value: next });
  },
  remove: async (id) => {
    const next = get().pages.filter((p) => p.id !== id);
    set(index(next));
    await db.meta.put({ key: 'slidePages', value: next });
  },
}));

export const newPageId = () => `pg-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Lines of a page/list, cut into slides of `perSlide` lines each. */
export function chunkLines(text: string, perSlide: number): string[][] {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const n = Math.max(1, perSlide || 6);
  const out: string[][] = [];
  for (let i = 0; i < lines.length; i += n) out.push(lines.slice(i, i + n));
  return out.length ? out : [[]];
}
