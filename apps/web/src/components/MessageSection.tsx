import { useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ClipboardPaste, GripVertical, Mic, Plus, X } from 'lucide-react';
import type { FolderItem } from '../lib/db';
import { MSG_KINDS, addToMessage, insertMessage, messageItem, messageSlides, msgLabel, type MsgKind } from '../lib/message';
import { MessageSheet, MsgIcon } from './MessageSheet';
import { SermonSheet } from './SermonSheet';

/** The Message in the lineup: one block (drag it as a whole), with its topic, points and verses inside. */
export function MessageSection({ entries, index, onItems }: {
  entries: FolderItem[]; index: number; onItems: (fn: (items: FolderItem[]) => FolderItem[]) => void;
}) {
  const id = entries[0]!.uid;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const [add, setAdd] = useState<MsgKind | null>(null);
  const [edit, setEdit] = useState<FolderItem | null>(null);
  const [paste, setPaste] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const count = entries.reduce((n, i) => n + messageSlides(i, 0).length, 0);
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    onItems((l) => arrayMove(l, l.findIndex((i) => i.uid === e.active.id), l.findIndex((i) => i.uid === e.over!.id)));
  };
  return (
    <section ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} aria-label="Message"
      className={`card border-accent/50 p-2 ${isDragging ? 'z-10 relative ring-2 ring-accent shadow-2xl' : ''}`}>
      <div className="flex items-center gap-2 pr-1">
        <button className="h-11 w-8 grid place-items-center text-muted cursor-grab active:cursor-grabbing touch-none" aria-label="Drag the message" {...attributes} {...listeners}><GripVertical size={20} /></button>
        <span className="w-6 text-center text-sm font-semibold text-muted">{index + 1}</span>
        <Mic size={18} className="text-accent shrink-0" />
        <span className="flex-1 min-w-0"><span className="block font-semibold">Message</span><span className="block text-xs text-muted">{count} slide{count === 1 ? '' : 's'} · the pastor can lead this part</span></span>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={entries.map((i) => i.uid)} strategy={verticalListSortingStrategy}>
          <ol className="mt-1 space-y-1">
            {entries.map((i) => (
              <Row key={i.uid} item={i} onEdit={() => setEdit(i)} onRemove={() => onItems((l) => l.filter((x) => x.uid !== i.uid))} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap gap-1.5 mt-2">
        {MSG_KINDS.map((k) => (
          <button key={k.kind} className="btn-soft h-10 px-3 text-sm flex-1 whitespace-nowrap" onClick={() => setAdd(k.kind)}><Plus size={15} /> {k.label}</button>
        ))}
        <button className="btn-soft h-10 px-3 text-sm w-full" onClick={() => setPaste(true)}><ClipboardPaste size={15} /> Paste sermon notes</button>
      </div>
      {paste && <SermonSheet hasMessage onClose={() => setPaste(false)} onAdd={(d, replace) => { onItems((l) => addToMessage(l, d, replace)); setPaste(false); }} />}
      {add && <MessageSheet kind={add} onClose={() => setAdd(null)} onSave={(d) => { onItems((l) => insertMessage(l, messageItem(d))); setAdd(null); }} />}
      {edit && (
        <MessageSheet initial={{ msg: edit.msg!, title: edit.title ?? '', text: edit.text ?? '' }} onClose={() => setEdit(null)}
          onSave={(d) => { onItems((l) => l.map((i) => (i.uid === edit.uid ? { ...i, ...d } : i))); setEdit(null); }} />
      )}
    </section>
  );
}

function Row({ item, onEdit, onRemove }: { item: FolderItem; onEdit: () => void; onRemove: () => void }) {
  // Its own id, so the first entry isn't mistaken for the whole block.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.uid });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={`rounded-xl bg-raised flex items-center gap-1 ${isDragging ? 'z-10 relative ring-2 ring-accent' : ''}`}>
      <button className="h-11 w-8 shrink-0 grid place-items-center text-muted cursor-grab touch-none" aria-label="Drag to reorder" {...attributes} {...listeners}><GripVertical size={17} /></button>
      <button className="flex-1 min-w-0 py-2 flex items-center gap-2.5 text-left" onClick={onEdit} aria-label={`Change ${item.title || msgLabel(item.msg)}`}>
        <span className="text-accent shrink-0"><MsgIcon kind={item.msg} /></span>
        <span className="min-w-0">
          <span className="block text-sm font-medium truncate">{item.title || msgLabel(item.msg)}</span>
          {item.text && <span className="block text-xs text-muted truncate">{item.text.split('\n')[0]}</span>}
        </span>
      </button>
      <button className="h-11 w-9 shrink-0 grid place-items-center text-muted hover:text-danger" aria-label={`Remove ${item.title || msgLabel(item.msg)}`} onClick={onRemove}><X size={17} /></button>
    </li>
  );
}
