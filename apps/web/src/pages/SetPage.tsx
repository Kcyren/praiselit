import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical, Plus, Minus, Trash2, Presentation, BookOpen, Radio, MoreHorizontal, Printer, Copy, CheckCheck,
  Music, MessageSquareText, AlertTriangle, CheckCircle2, Info, CalendarDays, Link2, X, Guitar, Download, QrCode,
  FileText, Pencil, BookmarkPlus, Check, Megaphone, CalendarPlus, MonitorPlay, Timer,
  ClipboardPaste,
} from 'lucide-react';
import { checkFlow, transposeKey } from '@psalter/core';
import type { FolderItem } from '../lib/db';
import { useSets, songItem, noteItem, pageItem, NOTE_PRESETS, itemsSignature } from '../lib/sets';
import { SERVICE_CHOICES, lineupTitle, formatSchedule } from './SetsPage';
import { chunkLines, newPageId, usePages } from '../lib/pages';
import { useLibrary } from '../lib/library';
import { useUserData } from '../lib/userdata';
import { PageHeader, TypeBadge, EmptyState } from '../components/ui';
import { SongPicker } from '../components/SongPicker';
import { KeyButton, KeySheet } from '../components/KeySheet';
import { AddSongByTitle } from '../components/AddSongByTitle';
import { ShareSetSheet } from '../components/ShareSet';
import { MenuItem, Sheet } from './SongPage';
import { Tip } from '../components/Tip';
import { openFullPage } from '../lib/backStack';
import { VerseSuggest, withVerses } from '../components/VerseSuggest';
import { addToMessage, beforeMessage, insertMessage, isMessage, lineupBlocks, messageItem } from '../lib/message';
import { MessageSection } from '../components/MessageSection';
import { MessageSheet } from '../components/MessageSheet';
import { SermonSheet } from '../components/SermonSheet';
import { WelcomePicks } from '../components/WelcomePicks';

export function SetPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { sets, loaded, load, update, updateItems, remove, duplicate } = useSets();
  const byId = useLibrary((s) => s.byId);
  const logPlayed = useUserData((s) => s.logPlayed);
  const folder = sets.find((s) => s.id === id);
  const [picker, setPicker] = useState<null | { type?: 'praise' | 'worship'; inLineup?: Set<string> }>(null);
  const [notePicker, setNotePicker] = useState(false);
  const [newMessage, setNewMessage] = useState(false);
  const [pasteSermon, setPasteSermon] = useState(false);
  const pages = usePages((s) => s.pages);
  const [menu, setMenu] = useState(false);
  const [byTitle, setByTitle] = useState(false);
  const openEditor = () => nav(`/lineups/${id}/slides`);
  const [share, setShare] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const hasFolder = !!folder;
  const undated = hasFolder && !folder!.scheduledAt;
  // A new lineup without a date opens its details once.
  useEffect(() => {
    if (undated) setDetails(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasFolder]);

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const [keyFor, setKeyFor] = useState<string | null>(null);
  const items = folder?.items ?? [];
  const blocks = lineupBlocks(items);
  const songCount = items.filter((i) => i.kind === 'song').length;
  const lineupSongIds = () => new Set(items.flatMap((i) => (i.songId ? [i.songId] : [])));
  const totals = useMemo(() => {
    let praise = 0, worship = 0;
    for (const i of items) {
      const s = i.songId ? byId.get(i.songId) : undefined;
      if (s?.type === 'praise') praise++;
      else if (s?.type === 'worship') worship++;
    }
    return { praise, worship };
  }, [items, byId]);

  const staleDeck = !!folder?.deck?.length && folder.deckSig !== itemsSignature(items);

  if (!loaded) return null;
  if (!folder)
    return (
      <div className="p-8 text-center">
        <p className="text-muted">Lineup not found.</p>
        <Link to="/lineups" className="btn-soft mt-4">All lineups</Link>
      </div>
    );

  const setItem = (uid: string, patch: Partial<FolderItem>) =>
    updateItems(folder.id, (list) => list.map((i) => (i.uid === uid ? { ...i, ...patch } : i)));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    void updateItems(folder.id, (list) => {
      // The message moves as one block.
      const groups = lineupBlocks(list).map((b) => list.slice(b.first, b.first + b.count));
      const from = groups.findIndex((g) => g[0]!.uid === e.active.id), to = groups.findIndex((g) => g[0]!.uid === e.over!.id);
      return from < 0 || to < 0 ? list : arrayMove(groups, from, to).flat();
    });
  };

  return (
    <div className="max-w-3xl mx-auto pb-32">
      <PageHeader
        back="/lineups"
        title={lineupTitle(folder).main}
        subtitle={<span className="text-sm">{songCount} song{songCount === 1 ? '' : 's'} · {totals.praise} praise · {totals.worship} worship</span>}
        actions={items.length === 0 ? <button className="btn-soft h-10 px-3" onClick={() => setMenu(true)}><MoreHorizontal size={18} /> More</button> : undefined}
      />

      <div className="px-4 md:px-8 mb-4">
        {!details ? (
          <button className="card w-full p-3 flex items-center gap-3 text-left hover:border-accent/50" onClick={() => setDetails(true)}>
            <CalendarDays size={18} className="text-accent shrink-0" />
            <span className="flex-1 min-w-0 text-sm">
              <span className="block font-medium truncate">{[folder.service, folder.name].filter(Boolean).join(' · ') || 'Lineup'}</span>
              <span className="block text-muted truncate">{formatSchedule(folder.scheduledAt)}{folder.autoStart !== false ? ' · Auto-start on' : ''}</span>
            </span>
            <span className="text-sm text-accent font-medium shrink-0 flex items-center gap-1"><Pencil size={14} /> Edit</span>
          </button>
        ) : (
        <div className="card p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-muted">Service</span>
            <input className="input mt-1" list="service-choices" value={folder.service ?? ''} placeholder="Sunday Service" onChange={(e) => void update(folder.id, { service: e.target.value || undefined })} />
            <datalist id="service-choices">{SERVICE_CHOICES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">Title or theme (optional)</span>
            <input className="input mt-1" value={folder.name} placeholder="e.g. Great Is Thy Faithfulness" onChange={(e) => void update(folder.id, { name: e.target.value })} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted flex items-center gap-1"><CalendarDays size={13} /> Date & start time</span>
            <input type="datetime-local" className="input mt-1" value={folder.scheduledAt ?? ''} onChange={(e) => void update(folder.id, { scheduledAt: e.target.value || undefined })} />
          </label>
          <label className={`flex items-start gap-3 rounded-xl p-2 -m-1 ${folder.scheduledAt ? 'cursor-pointer' : 'opacity-60'}`}>
            <input type="checkbox" className="mt-1 h-5 w-5 accent-[rgb(var(--accent))]" disabled={!folder.scheduledAt} checked={!!folder.scheduledAt && folder.autoStart !== false} onChange={(e) => void update(folder.id, { autoStart: e.target.checked })} />
            <span className="text-sm">
              <span className="font-medium flex items-center gap-1"><Timer size={14} /> Auto-start at service time</span>
              <span className="block text-xs text-muted">{folder.scheduledAt ? 'Screens show the welcome loop, then the first slide at the start time.' : 'Set a date & time first.'}</span>
            </span>
          </label>
          {details && <button className="btn-soft h-10 sm:col-span-2" onClick={() => setDetails(false)}><Check size={16} /> Done</button>}
        </div>
        )}
        {!!folder.deck?.length && !staleDeck && (
          <button className="mt-3 w-full text-left text-sm flex items-center gap-2 px-1 text-muted hover:text-ink" onClick={openEditor}>
            <CheckCircle2 size={16} className="text-ok shrink-0" />
            <span>Your edited slides are saved. Present and LIVE use them.</span>
          </button>
        )}
        {staleDeck && (
          <div className="mt-3 card p-3 border-praise/60 flex items-start gap-2 text-sm">
            <AlertTriangle size={18} className="text-praise shrink-0 mt-0.5" />
            <span className="flex-1">You changed the songs after editing the slides by hand. The slides may be out of date.</span>
            <button className="btn-soft h-9 px-3 text-sm shrink-0" onClick={openEditor}>Check slides</button>
          </div>
        )}
      </div>

      <div className="px-4 md:px-8">
        {items.length > 0 && (
          <Tip id="lineup-edit" title="Arrange your lineup" className="mb-4">
            <b>Hold and drag ⋮⋮</b> to reorder. Change each song's key with <b>− +</b>. A coloured line between songs means a big
            key or tempo jump; tap <b>try …</b> for a smoother key. Add notes like “drums build in” between songs.
          </Tip>
        )}
        {items.length === 0 ? (
          <div className="card p-2">
            <EmptyState
              icon={<Music size={28} />}
              title="Build your lineup"
              body="A common flow is 3 praise songs to lift up, then 1 worship song to go deeper. Use the buttons below."
            />
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={blocks.map((b) => items[b.first]!.uid)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-0">
                {blocks.map((b, idx) => {
                  const item = items[b.first]!, last = items[b.first + b.count - 1]!, next = items[b.first + b.count];
                  const link = next && <Connector a={last} b={next} onNote={(t) => setItem(last.uid, { transition: t })} onUseKey={() => undefined} />;
                  if (b.message) return (
                    <li key="message">
                      <MessageSection entries={items.slice(b.first, b.first + b.count)} index={idx} onItems={(fn) => void updateItems(folder.id, fn)} />
                      {link}
                    </li>
                  );
                  return (
                    <li key={item.uid}>
                      <SortableItem item={item} index={idx} onKey={() => setKeyFor(item.uid)} onChange={(p) => setItem(item.uid, p)} onRemove={() => updateItems(folder.id, (l) => l.filter((i) => i.uid !== item.uid))} />
                      {next && <Connector a={item} b={next} onNote={(t) => setItem(item.uid, { transition: t })} onUseKey={(k) => {
                        const s = next.songId ? byId.get(next.songId) : undefined;
                        if (!s) return;
                        let t = 0;
                        while (transposeKey(s.key, t) !== k && t < 12) t++;
                        setItem(next.uid, { transpose: t > 6 ? t - 12 : t });
                      }} />}
                    </li>
                  );
                })}
              </ol>
            </SortableContext>
          </DndContext>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          <AddBtn tone="praise" label="Praise song" sub={`${totals.praise} added`} onClick={() => setPicker({ type: 'praise', inLineup: lineupSongIds() })} />
          <AddBtn tone="worship" label="Worship song" sub={`${totals.worship} added`} onClick={() => setPicker({ type: 'worship', inLineup: lineupSongIds() })} />
          <AddBtn label="Song by title" sub="Not in the Library" onClick={() => setByTitle(true)} />
          <AddBtn label="Other item" sub="Prayer, offering…" onClick={() => setNotePicker(true)} />
        </div>
        {!items.some(isMessage) && (
          <div className="mt-2 grid sm:grid-cols-2 gap-2">
          <button onClick={() => setNewMessage(true)} className="w-full min-h-[64px] rounded-xl border-2 border-dashed border-accent/50 hover:bg-raised transition flex flex-col items-center justify-center gap-0.5 px-3 text-center">
            <span className="flex items-center gap-1 text-sm font-semibold"><Plus size={16} /> Message (for the pastor)</span>
            <span className="text-[0.6875rem] text-muted">Topic, points and Bible verses in their own section, apart from the songs</span>
          </button>
          <button onClick={() => setPasteSermon(true)} className="w-full min-h-[64px] rounded-xl border-2 border-dashed border-accent/50 hover:bg-raised transition flex flex-col items-center justify-center gap-0.5 px-3 text-center">
            <span className="flex items-center gap-1 text-sm font-semibold"><ClipboardPaste size={16} /> Paste sermon notes</span>
            <span className="text-[0.6875rem] text-muted">The pastor's notes become the Message slides. You check them first.</span>
          </button>
          </div>
        )}
        <p className="text-xs text-muted mt-2 px-1">Praise songs go after the other praise songs, worship songs after worship. A song added by title shows as a title slide until you add its words. Hold and drag ⋮⋮ to change the order.</p>
      </div>

      {/* Primary actions */}
      {items.length > 0 && (
        <div className="fixed bottom-16 md:bottom-0 inset-x-0 md:left-64 lg:left-72 z-30 glass-bar border-t border-line/60">
          <div className="max-w-3xl mx-auto px-3 py-2.5 grid grid-cols-4 gap-2">
            <ActionBtn icon={<Presentation size={20} />} label="Present" onClick={() => nav(`/present/${folder.id}`)} primary />
            <ActionBtn icon={<Pencil size={20} />} label="Edit slides" onClick={openEditor} />
            <ActionBtn icon={<Radio size={20} />} label="Lead live" onClick={() => nav(`/live?set=${folder.id}`)} />
            <ActionBtn icon={<MoreHorizontal size={20} />} label="More" onClick={() => setMenu(true)} />
          </div>
        </div>
      )}

      {picker && (
        <SongPicker
          type={picker.type}
          onClose={() => setPicker(null)}
          inLineup={picker.inLineup}
          onPick={(s) => updateItems(folder.id, (l) => insertByType(l, songItem(s.id), s.type, byId))}
          onUnpick={(s) =>
            updateItems(folder.id, (l) => {
              // Take back the copy just added (the last one with this song).
              const at = l.map((i) => i.songId).lastIndexOf(s.id);
              return at < 0 ? l : [...l.slice(0, at), ...l.slice(at + 1)];
            })
          }
        />
      )}

      {pasteSermon && <SermonSheet hasMessage={items.some(isMessage)} onClose={() => setPasteSermon(false)} onAdd={(d, replace) => { void updateItems(folder.id, (l) => addToMessage(l, d, replace)); setPasteSermon(false); }} />}
      {newMessage && <MessageSheet kind="topic" onClose={() => setNewMessage(false)} onSave={(d) => { void updateItems(folder.id, (l) => insertMessage(l, messageItem(d))); setNewMessage(false); }} />}

      {notePicker && (
        <Sheet title="Add a service item" onClose={() => setNotePicker(false)}>
          <div className="px-2 pb-3 space-y-2">
            <div className="flex items-center gap-2">
              <div className="section-title flex-1">My slide pages</div>
              <Link to="/slides" className="text-sm text-accent font-medium">Manage</Link>
            </div>
            {pages.length === 0 ? (
              <p className="text-sm text-muted">Type a list once (prayer list, offering…) and reuse it in every lineup.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pages.map((p) => (
                  <button key={p.id} className="btn-soft justify-start h-auto py-2 text-left" onClick={() => { void updateItems(folder.id, (l) => [...l.slice(0, beforeMessage(l)), pageItem(p), ...l.slice(beforeMessage(l))]); setNotePicker(false); }}>
                    <FileText size={16} className="shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate">{p.title}</span>
                      <span className="block text-xs text-muted font-normal">{chunkLines(p.text, p.perSlide).length} slide(s)</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <Link to="/slides?new=1" className="btn-soft w-full"><Plus size={16} /> New slide page</Link>
          </div>
          <div className="px-2 pb-3">
            <WelcomePicks onPick={(picks) => {
              setNotePicker(false);
              void updateItems(folder.id, (l) => [...l.slice(0, beforeMessage(l)), ...picks.map((p) => p.item), ...l.slice(beforeMessage(l))]);
              setToast(picks.length > 1 ? `Added ${picks.length} Welcome loop slides.` : `Added “${picks[0]!.name}”.`);
            }} />
          </div>
          <div className="section-title px-2 pb-2 pt-1">Quick items</div>
          <div className="grid grid-cols-2 gap-2 px-2">
            {NOTE_PRESETS.map((p) => (
              <button key={p} className="btn-soft justify-start" onClick={() => {
                setNotePicker(false);
                if (p === 'Sermon') return setNewMessage(true);
                const at = (l: FolderItem[]) => (['Communion', 'Altar Call', 'Benediction'].includes(p) ? l.length : beforeMessage(l));
                void updateItems(folder.id, (l) => [...l.slice(0, at(l)), noteItem(p), ...l.slice(at(l))]);
              }}>
                {p}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {menu && (
        <Sheet title={lineupTitle(folder).main} onClose={() => setMenu(false)}>
          <MenuItem icon={<MonitorPlay size={18} />} label="Presenter view (laptop + projector, like PowerPoint)" onClick={() => nav(`/present/${folder.id}?mode=presenter`)} />
          <MenuItem icon={<BookOpen size={18} />} label="Guide for musicians (chords, keys, order)" onClick={() => nav(`/guide/${folder.id}`)} />
          <MenuItem icon={<Download size={18} />} label="Edit slides / download PowerPoint or PDF" onClick={() => { setMenu(false); openEditor(); }} />
          <MenuItem icon={<CalendarPlus size={18} />} label="Copy for next week (same songs)" onClick={async () => { const c = await duplicate(folder.id, { nextWeek: true }); setMenu(false); if (c) nav(`/lineups/${c.id}`); }} />
          <MenuItem icon={<QrCode size={18} />} label="Share with the team (QR / file)" onClick={() => { setMenu(false); setShare(true); }} />
          <MenuItem icon={<CheckCheck size={18} />} label="Mark as used today (rotation tracker)" onClick={async () => {
            await logPlayed(items.filter((i) => i.songId).map((i) => i.songId!));
            setMenu(false);
            setToast('Logged. These songs now show as played today.');
          }} />
          <MenuItem icon={<Printer size={18} />} label="Print chord sheets" onClick={() => nav(`/guide/${folder.id}?print=1`)} />
          <MenuItem icon={<Megaphone size={18} />} label="Play the welcome loop (before the service)" onClick={() => { setMenu(false); openFullPage(nav, "/announcements/play", "psalter-announcements"); }} />
          <MenuItem icon={<Copy size={18} />} label="Make a copy" onClick={async () => { const c = await duplicate(folder.id); setMenu(false); if (c) nav(`/lineups/${c.id}`); }} />
          <MenuItem icon={<Trash2 size={18} />} label="Delete lineup" danger onClick={async () => { if (confirm(`Delete “${lineupTitle(folder).main}”?`)) { await remove(folder.id); nav('/lineups', { replace: true }); } }} />
        </Sheet>
      )}

      {keyFor && items.some((i) => i.uid === keyFor) && <KeySheet folder={folder} item={items.find((i) => i.uid === keyFor)!} onClose={() => setKeyFor(null)} onDone={(text) => setToast(text)} />}
      {byTitle && <AddSongByTitle onClose={() => setByTitle(false)} onAdded={(s) => void updateItems(folder.id, (l) => insertByType(l, songItem(s.id), s.type, new Map([...byId, [s.id, s]])))} />}
      {share && <ShareSetSheet folder={folder} onClose={() => setShare(false)} />}

      {toast && (
        <div className="fixed bottom-36 md:bottom-24 left-1/2 -translate-x-1/2 z-50 card px-4 py-3 text-sm flex items-center gap-2" role="status">
          <CheckCircle2 size={18} className="text-ok" /> {toast}
        </div>
      )}
    </div>
  );
}

function AddBtn({ label, sub, onClick, tone }: { label: string; sub: string; onClick: () => void; tone?: 'praise' | 'worship' }) {
  const color = tone === 'praise' ? 'text-praise border-praise/40' : tone === 'worship' ? 'text-worship border-worship/40' : 'text-muted border-line';
  return (
    <button onClick={onClick} className={`min-h-[64px] rounded-xl border-2 border-dashed ${color} hover:bg-raised transition flex flex-col items-center justify-center gap-0.5 px-1 text-center`}>
      <span className="flex items-center gap-1 text-sm font-semibold text-ink"><Plus size={16} /> {label}</span>
      <span className="text-[0.6875rem] text-muted">{sub}</span>
    </button>
  );
}

/** Put a picked song where it belongs: after the last song of the same type (praise before worship). */
function insertByType(list: FolderItem[], item: FolderItem, type: string | undefined, byId: Map<string, { type?: string }>): FolderItem[] {
  const typeOf = (i: FolderItem) => (i.songId ? byId.get(i.songId)?.type : undefined);
  let at = -1;
  for (let k = list.length - 1; k >= 0; k--) if (typeOf(list[k]!) === type) { at = k + 1; break; }
  if (at < 0 && type === 'praise') {
    const w = list.findIndex((i) => typeOf(i) === 'worship');
    if (w >= 0) at = w;
  }
  if (at < 0) at = beforeMessage(list);
  return [...list.slice(0, at), item, ...list.slice(at)];
}

function ActionBtn({ icon, label, onClick, primary }: { icon: React.ReactNode; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button onClick={onClick} className={`h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-semibold transition active:scale-95 ${primary ? 'bg-accent text-accent-ink' : 'bg-raised text-ink hover:bg-line/60'}`}>
      {icon}
      {label}
    </button>
  );
}

function SortableItem({ item, index, onKey, onChange, onRemove }: { item: FolderItem; index: number; onKey: () => void; onChange: (p: Partial<FolderItem>) => void; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.uid });
  const song = useLibrary((s) => (item.songId ? s.byId.get(item.songId) : undefined));
  const style = { transform: CSS.Transform.toString(transform), transition };
  const t = item.transpose ?? 0;
  const key = song ? transposeKey(song.key, t) : undefined;

  return (
    <div ref={setNodeRef} style={style} className={`card flex items-center gap-2 p-2 pr-3 ${isDragging ? 'z-10 relative ring-2 ring-accent shadow-2xl' : ''}`}>
      <button className="h-11 w-8 grid place-items-center text-muted cursor-grab active:cursor-grabbing touch-none" aria-label="Drag to reorder" {...attributes} {...listeners}>
        <GripVertical size={20} />
      </button>
      <span className="w-6 text-center text-sm font-semibold text-muted">{index + 1}</span>
      {item.kind === 'note' ? (
        <NoteItem item={item} onChange={onChange} />
      ) : song ? (
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 py-1">
          <Link to={`/song/${song.id}`} className="flex-1 min-w-0">
            <div className="font-medium leading-snug line-clamp-2 sm:truncate">{song.title}</div>
            <div className="flex items-center gap-2 text-xs text-muted mt-0.5">
              <TypeBadge type={song.type} />
              <span className="truncate">{song.artist}</span>
              {song.tempo && <span className="shrink-0">· {song.tempo} bpm</span>}
            </div>
          </Link>
          {!song.body.trim() && (
            <Link to={`/song/${song.id}/edit`} className="text-xs text-praise font-medium shrink-0 underline">No words yet · add</Link>
          )}
          <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-raised">
            <button className="h-9 w-8 grid place-items-center text-muted hover:text-ink" aria-label="Key down" onClick={() => onChange({ transpose: ((t - 1 + 18) % 12) - 6 })}><Minus size={14} /></button>
            <KeyButton label={key} onClick={onKey} className="h-9 text-sm min-w-[2.75rem]" />
            <button className="h-9 w-8 grid place-items-center text-muted hover:text-ink" aria-label="Key up" onClick={() => onChange({ transpose: ((t + 1 + 18) % 12) - 6 })}><Plus size={14} /></button>
          </div>
          <button
            className={`h-9 w-9 rounded-lg grid place-items-center ${item.showChords !== false ? 'text-accent bg-accent/10' : 'text-muted bg-raised'}`}
            aria-label={item.showChords !== false ? 'Chords on' : 'Chords off'}
            title="Chords on/off for this song"
            onClick={() => onChange({ showChords: item.showChords === false })}
          >
            <Guitar size={16} />
          </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 text-muted text-sm">Song not available</div>
      )}
      <button className="h-9 w-9 rounded-lg grid place-items-center text-muted hover:text-danger" aria-label="Remove" onClick={onRemove}>
        <X size={18} />
      </button>
    </div>
  );
}

function Connector({ a, b, onNote, onUseKey }: { a: FolderItem; b: FolderItem; onNote: (t: string) => void; onUseKey: (k: string) => void }) {
  const byId = useLibrary((s) => s.byId);
  const [editing, setEditing] = useState(false);
  const sa = a.songId ? byId.get(a.songId) : undefined;
  const sb = b.songId ? byId.get(b.songId) : undefined;
  const advice = sa && sb ? checkFlow({ key: transposeKey(sa.key, a.transpose ?? 0), tempo: sa.tempo }, { key: transposeKey(sb.key, b.transpose ?? 0), tempo: sb.tempo }) : null;
  const color = advice?.level === 'rough' ? 'text-danger' : advice?.level === 'ok' ? 'text-praise' : 'text-ok';
  const line = advice?.level === 'rough' ? 'bg-danger/50' : advice?.level === 'ok' ? 'bg-praise/50' : 'bg-line';

  return (
    <div className="flex gap-3 pl-[3.25rem] py-1.5 min-h-[2.25rem]">
      <div className={`w-0.5 rounded-full ${line}`} />
      <div className="flex-1 text-xs space-y-1 py-0.5">
        {advice && advice.level !== 'smooth' && (
          <div className={`flex items-start gap-1.5 ${color}`}>
            {advice.level === 'rough' ? <AlertTriangle size={14} className="shrink-0 mt-px" /> : <Info size={14} className="shrink-0 mt-px" />}
            <span>
              {advice.message}
              {advice.pivot && <> · bridge with <b className="font-mono">{advice.pivot[0]}</b></>}
              {advice.suggestKey && (
                <> · <button className="underline font-semibold" onClick={() => onUseKey(advice.suggestKey!)}>try {advice.suggestKey}</button></>
              )}
            </span>
          </div>
        )}
        {editing ? (
          <input
            autoFocus
            className="w-full bg-raised rounded-lg px-2 h-8 outline-none text-sm"
            defaultValue={a.transition ?? ''}
            placeholder="e.g. Hold G pad 4 bars, drums build into next song"
            onBlur={(e) => { onNote(e.target.value); setEditing(false); }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        ) : a.transition ? (
          <button className="flex items-center gap-1.5 text-accent text-left" onClick={() => setEditing(true)}>
            <Link2 size={13} /> {a.transition}
          </button>
        ) : (
          <button className="flex items-center gap-1.5 text-muted hover:text-ink" onClick={() => setEditing(true)}>
            <Link2 size={13} /> Add transition note
          </button>
        )}
      </div>
    </div>
  );
}

/** A service item in the lineup: either linked to a saved slide page, or typed just for this lineup. */
function NoteItem({ item, onChange }: { item: FolderItem; onChange: (p: Partial<FolderItem>) => void }) {
  const page = usePages((s) => (item.pageId ? s.byId.get(item.pageId) : undefined));
  const savePage = usePages((s) => s.save);
  const [open, setOpen] = useState(false);

  if (page) {
    const slides = chunkLines(page.text, page.perSlide).length;
    return (
      <div className="flex-1 min-w-0 py-1 flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <div className="font-medium truncate flex items-center gap-1.5"><FileText size={15} className="text-accent shrink-0" /> {page.title}</div>
          <div className="text-xs text-muted">Saved page · {slides} slide{slides === 1 ? '' : 's'} · edits update every lineup</div>
        </div>
        <Link to={`/slides?edit=${page.id}`} className="btn-soft h-9 px-3 text-sm"><Pencil size={14} /> Edit page</Link>
      </div>
    );
  }

  const lines = (item.text ?? '').split('\n').filter((l) => l.trim()).length;
  return (
    <div className="flex-1 min-w-0 py-1 space-y-1.5">
      <div className="flex items-center gap-1">
        <input className="bg-transparent font-medium outline-none w-full" value={item.title ?? ''} onChange={(e) => onChange({ title: e.target.value })} aria-label="Item title" />
        <button className="h-8 px-2 rounded-lg text-xs text-muted hover:text-ink bg-raised shrink-0" onClick={() => setOpen((o) => !o)}>
          {open ? 'Done' : lines ? `${lines} line${lines === 1 ? '' : 's'}` : 'Add text'}
        </button>
      </div>
      {open && (
        <>
          <textarea
            className="input min-h-[110px] py-2 text-sm"
            value={item.text ?? ''}
            placeholder={'One line each, e.g.\nFor the Santos family\nFor our youth camp'}
            onChange={(e) => onChange({ text: e.target.value })}
            aria-label="Slide text"
          />
          <VerseSuggest text={`${item.title ?? ''} ${item.text ?? ''}`} onInsert={(lines, typed) => onChange({ text: withVerses(item.text ?? '', lines, typed), perSlide: item.perSlide ?? 2 })} />
          <button
            className="btn-soft h-9 px-3 text-sm"
            disabled={!(item.title ?? '').trim()}
            title="Keep this as a page you can add to other lineups"
            onClick={async () => {
              const id = newPageId();
              await savePage({ id, title: (item.title ?? '').trim(), text: item.text ?? '', perSlide: item.perSlide ?? 5, updatedAt: '' });
              onChange({ pageId: id });
              setOpen(false);
            }}
          >
            <BookmarkPlus size={15} /> Save as reusable page
          </button>
        </>
      )}
      {!open && item.pageId && <div className="text-xs text-muted">The saved page was deleted. This is its last version.</div>}
    </div>
  );
}
