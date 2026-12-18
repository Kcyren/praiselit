/**
 * The welcome loop made in the slide editor (like PowerPoint): its slides live in a hidden lineup of
 * their own (WELCOME_ID), with their own look, so designing them never changes the lineups' slides.
 * Until it is designed, the loop plays the simple announcement slides.
 */
import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { db, type Folder, type FolderItem } from './db';
import { useChurch, type Announcement } from './church';
import { DEFAULT_STYLE, buildDeck, effectiveDeck, itemsSignature, resolveItems, useSets, type DeckSlide, type SlideStyle } from './sets';
import { useLibrary } from './library';
import { onOthers, tellOthers } from './sync';

export const WELCOME_ID = 'welcome-loop';
export const isWelcomeDeck = (f?: { id: string } | null) => f?.id === WELCOME_ID;
/** Lineup lists leave the welcome slides out. */
export const realLineups = <T extends { id: string }>(sets: T[]) => sets.filter((s) => s.id !== WELCOME_ID);

/** A slide of the welcome loop: the church welcome (null), an announcement, or a designed slide. */
export type LoopSlide = Announcement | null | { id: string; deck: DeckSlide; style: SlideStyle };
export const isDesigned = (s: LoopSlide): s is { id: string; deck: DeckSlide; style: SlideStyle } => !!s && 'deck' in s;

// ---------------- the look of the welcome slides (kept apart from the lineups' look)

const STYLE_KEY = 'slideStyleWelcome';
interface LookState { style: SlideStyle; loaded: boolean; load: () => Promise<SlideStyle>; save: (s: SlideStyle) => Promise<void> }
export const useWelcomeLook = create<LookState>()((set) => ({
  style: DEFAULT_STYLE,
  loaded: false,
  load: async () => {
    const saved = (await db.meta.get(STYLE_KEY))?.value as Partial<SlideStyle> | undefined;
    const style = { ...DEFAULT_STYLE, ...saved };
    set({ style, loaded: true });
    return style;
  },
  save: async (style) => {
    set({ style, loaded: true });
    await db.meta.put({ key: STYLE_KEY, value: style });
    tellOthers({ what: 'style' });
  },
}));
if (typeof window !== 'undefined') onOthers((m) => m.what === 'style' && useWelcomeLook.getState().loaded && void useWelcomeLook.getState().load());

/** The designed slides to play, or null when the loop plays the announcement slides. */
export function designedSlides(folder: Folder | undefined, style: SlideStyle, byId = useLibrary.getState().byId): LoopSlide[] | null {
  if (!folder || !useChurch.getState().loop.designed) return null;
  const deck = effectiveDeck(folder, buildDeck(resolveItems(folder.items, byId), style, () => ''));
  return deck.map((d, i) => ({ id: `d${i}`, deck: d, style }));
}

/** Everything the loop plays now (outside React, e.g. for the live lineup). */
export function loopSlidesNow(): LoopSlide[] {
  const { announcements, loop } = useChurch.getState();
  const designed = designedSlides(useSets.getState().sets.find(isWelcomeDeck), useWelcomeLook.getState().style);
  if (designed?.length) return designed;
  return [...(loop.showWelcome ? [null] : []), ...announcements.filter((a) => !a.hidden)];
}

/** Everything the loop plays, kept up to date. */
export function useLoopSlides(): LoopSlide[] {
  const sig = useLoopSignature();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => loopSlidesNow(), [sig]);
}

/** Changes whenever anything shown in the welcome loop changes. Loads what it needs. */
export function useLoopSignature(): string {
  const { announcements, loop, profile, loaded } = useChurch();
  const folder = useSets((s) => s.sets.find(isWelcomeDeck));
  const setsLoaded = useSets((s) => s.loaded);
  const look = useWelcomeLook();
  useEffect(() => {
    if (!loaded) void useChurch.getState().load();
    if (!setsLoaded) void useSets.getState().load();
    if (!look.loaded) void look.load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, setsLoaded, look.loaded]);
  return useMemo(
    () => JSON.stringify([announcements.length, loop, profile.name, profile.color, profile.welcome, folder?.updatedAt, folder?.items.length]) + announcements.map((a) => a.id + a.title + a.body + a.hidden + (a.image?.length ?? 0)).join() + JSON.stringify(look.style).length + look.style.background.kind,
    [announcements, loop, profile, folder, look.style],
  );
}

/**
 * Opens the welcome slides in the slide editor. The first time, they start as the announcement slides
 * (pictures included), so nothing has to be typed again.
 */
export async function ensureWelcomeDeck(): Promise<void> {
  const sets = useSets.getState();
  if (!sets.loaded) await sets.load();
  if (useSets.getState().sets.some(isWelcomeDeck)) return;
  const { announcements, loop, profile } = useChurch.getState();
  const style = useWelcomeLook.getState().loaded ? useWelcomeLook.getState().style : await useWelcomeLook.getState().load();
  const uid = () => Math.random().toString(36).slice(2, 10);
  const shown = announcements.filter((a) => !a.hidden);
  const welcome: FolderItem[] = loop.showWelcome ? [{ uid: uid(), kind: 'note', title: profile.name || 'Welcome', text: profile.welcome || profile.tagline || '' }] : [];
  const items: FolderItem[] = [...welcome, ...shown.map((a) => ({ uid: uid(), kind: 'note' as const, title: a.title, text: a.body }))];
  if (!items.length) items.push({ uid: uid(), kind: 'note', title: 'Welcome!', text: 'We are glad you are here.' });
  const now = new Date().toISOString();
  const folder: Folder = { id: WELCOME_ID, name: 'Welcome loop', items, createdAt: now, updatedAt: now };
  await db.folders.put(folder);
  useSets.setState({ sets: [...useSets.getState().sets, folder] });
  // Pictures of the announcements become the background of their slide.
  const pics = [...welcome.map(() => undefined), ...shown.map((a) => a.image)];
  if (pics.some(Boolean)) {
    const auto = buildDeck(resolveItems(items, useLibrary.getState().byId), style, () => '');
    const deck = auto.map((d) => {
      const img = pics[d.itemIndex];
      return img ? { ...d, style: { background: { kind: 'image' as const, dataUrl: img }, dim: 0.35 } } : d;
    });
    await useSets.getState().update(WELCOME_ID, { deck, deckSig: itemsSignature(items) });
  }
}

/** One Welcome loop slide, ready to add to a lineup as its own section. */
export interface LoopPick { key: string; name: string; sub: string; item: FolderItem; look?: { deck: DeckSlide; style: SlideStyle } }

/**
 * The slides the Welcome loop plays now, each as a lineup item. A designed slide is copied with its
 * look (background, boxes, shapes), an announcement with its picture, so it shows the same in the lineup.
 */
export function loopPicks(): LoopPick[] {
  const { profile } = useChurch.getState();
  const id = () => Math.random().toString(36).slice(2, 10);
  return loopSlidesNow().map((s, k): LoopPick => {
    if (isDesigned(s)) {
      const d = s.deck;
      const first = (d.title || d.lines.find((l) => l.trim()) || d.boxes?.find((b) => b.text.trim())?.text || '').split('\n')[0]!.trim();
      const name = first.slice(0, 60) || `Welcome slide ${k + 1}`;
      const slide: DeckSlide = { ...d, itemIndex: 0, style: { ...s.style, ...d.style } };
      return { key: s.id, name, sub: 'Designed slide', look: s, item: { uid: id(), kind: 'note', title: name, text: d.lines.join('\n'), slides: [slide] } };
    }
    if (!s) {
      const name = profile.name || 'Welcome';
      return { key: 'welcome', name, sub: 'Church welcome', item: { uid: id(), kind: 'note', title: name, text: profile.welcome || profile.tagline || '' } };
    }
    const item: FolderItem = { uid: id(), kind: 'note', title: s.title, text: s.body };
    if (s.image) item.slides = [{ kind: 'note', title: s.title, lines: s.body ? s.body.split('\n') : [], itemIndex: 0, style: { background: { kind: 'image', dataUrl: s.image }, dim: 0.35 } }];
    return { key: s.id, name: s.title || 'Announcement', sub: s.image ? 'Announcement with picture' : 'Announcement', item };
  });
}
