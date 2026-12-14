/**
 * Ready-made presets in the editor's library: text effects, picture filters, page transitions and
 * animations. Each tab has categories down the side and a grid of previews; transitions and
 * animations play when you point at them.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useEditor } from '../../lib/create/store';
import { loadImage, renderFrame } from '../../lib/create/render';
import { animPresets, filters, textEffects, transitionPresets, type AnimItem, type FilterItem, type TransitionItem } from '../../lib/create/library';
import { LOOP_ANIMS, newImage, newProject, newScene, newShape, newText, type Layer, type LoopAnim, type Project } from '../../lib/create/model';
import { defaultParams, renderLoopStill } from '../../lib/loops';
import { LazyThumb, MoreButton, SearchBox, currentScene, layerThumb } from './Panels';
import { selectLayer } from './Inspector';

// ------------------------------------------------------------------ layout pieces

/** Categories on the left, grid on the right (stacked on narrow screens). */
function Sidebar({ groups, value, onChange, children }: { groups: { id: string; label: string; count: number }[]; value: string; onChange: (id: string) => void; children: ReactNode }) {
  return (
    <div className="flex gap-2 min-h-0">
      <nav className="w-[92px] shrink-0 space-y-0.5 sticky top-0 self-start max-h-[70vh] overflow-y-auto no-scrollbar">
        {groups.map((g) => (
          <button
            type="button"
            key={g.id}
            onClick={() => onChange(g.id)}
            className={`w-full text-left px-2 py-1.5 rounded-lg text-[12px] leading-tight ${value === g.id ? 'bg-raised text-ink font-semibold' : 'text-muted hover:text-ink'}`}
          >
            {g.label}
            <span className="block text-[10px] text-muted font-normal">{g.count}</span>
          </button>
        ))}
      </nav>
      <div className="flex-1 min-w-0 space-y-2">{children}</div>
    </div>
  );
}
function groupsOf<T extends { group: string }>(list: T[], allLabel = 'All') {
  const m = new Map<string, number>();
  for (const x of list) m.set(x.group, (m.get(x.group) ?? 0) + 1);
  return [{ id: '', label: allLabel, count: list.length }, ...[...m].map(([id, count]) => ({ id, label: id, count }))];
}
// ------------------------------------------------------------------ favourites (kept on this device)

const FAV = '★';
function useFavs(kind: string) {
  const key = `psalter.create.fav.${kind}`;
  const [ids, setIds] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { return new Set(); } });
  const toggle = (id: string) => setIds((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id); else next.add(id);
    try { localStorage.setItem(key, JSON.stringify([...next])); } catch { /* full */ }
    return next;
  });
  return { ids, has: (id: string) => ids.has(id), toggle };
}
/** Adds a Favourites group at the top when there are any. */
function withFavs(groups: { id: string; label: string; count: number }[], n: number) {
  return n ? [groups[0]!, { id: FAV, label: '★ Favourites', count: n }, ...groups.slice(1)] : groups;
}
function Star({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={on ? 'Remove from favourites' : 'Add to favourites'} title={on ? 'Remove from favourites' : 'Add to favourites'} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`absolute top-1 right-1 z-10 h-6 w-6 rounded-full grid place-items-center text-[13px] leading-none bg-black/55 ${on ? 'text-amber-300' : 'text-white/80 opacity-0 group-hover/fav:opacity-100 focus:opacity-100'}`}>
      {on ? '★' : '☆'}
    </button>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-[12px] text-muted rounded-lg bg-raised/60 px-3 py-2">{children}</p>;
}

/** A still preview that plays a short loop while the pointer is over it. */
function HoverPlay({ id, project, still, from, to, label, active, onClick, fav, onFav }: { id: string; project: () => Project; still: number; from: number; to: number; label: string; active?: boolean; onClick: () => void; fav?: boolean; onFav?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const raf = useRef(0);
  const [on, setOn] = useState(false);
  const projRef = useRef(project);
  projRef.current = project;
  const stillUrl = () => {
    const p = project();
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 90;
    renderFrame(c.getContext('2d')!, p, still, { scale: 160 / p.w });
    return c.toDataURL('image/jpeg', 0.8);
  };
  useEffect(() => {
    if (!on || !canvas.current) return;
    const p = projRef.current();
    const ctx = canvas.current.getContext('2d')!;
    const t0 = performance.now();
    const loop = () => {
      const t = from + (((performance.now() - t0) / 1000) % Math.max(0.2, to - from));
      renderFrame(ctx, p, t, { scale: 160 / p.w });
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [on, from, to]);
  return (
    <div className="relative group/fav" onPointerEnter={() => setOn(true)} onPointerLeave={() => setOn(false)}>
      {onFav && <Star on={!!fav} onClick={onFav} />}
      <button type="button" title={label} onClick={onClick} className="group text-left w-full">
        <div className={`relative rounded-lg overflow-hidden aspect-video ring-1 ${active ? 'ring-2 ring-accent' : 'ring-line group-hover:ring-accent'}`}>
          <LazyThumb id={id} make={stillUrl} alt={label} className="absolute inset-0" />
          {on && <canvas ref={canvas} width={160} height={90} className="absolute inset-0 w-full h-full" />}
        </div>
        <div className="text-[11px] text-muted mt-1 truncate">{label}</div>
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ Effects (text)

export function EffectsPanel() {
  const project = useEditor((s) => s.project)!;
  const sel = useEditor((s) => s.sel);
  const [group, setGroup] = useState('');
  const [q, setQ] = useState('');
  const [n, setN] = useState(60);
  const all = textEffects();
  const favs = useFavs('fx');
  const list = all.filter((e) => (!group || (group === FAV ? favs.has(e.id) : e.group === group)) && e.name.toLowerCase().includes(q.toLowerCase()));
  const layer = currentScene().layers.find((l) => l.id === sel);
  const text = layer?.kind === 'text' ? layer : null;
  const apply = (e: (typeof all)[number]) => {
    const st = useEditor.getState();
    if (text) st.patchLayer(text.id, { effect: e.effect, effectColor: e.color, effectAmount: e.amount });
    else {
      const s = Math.min(project.w, project.h);
      st.addLayer(newText(project, currentScene().duration, { name: e.name, text: 'Your text', size: Math.round(s * 0.12), weight: 800, effect: e.effect, effectColor: e.color, effectAmount: e.amount, uppercase: true }));
    }
  };
  return (
    <div className="space-y-2">
      <SearchBox value={q} onChange={(v) => { setQ(v); setN(60); }} placeholder="Search effects (neon pink, glitch…)" />
      <Hint>{text ? <>Tap an effect to put it on <b>“{text.text.split('\n')[0]}”</b>.</> : 'Select a text on the page to change its effect, or tap one to add new text with it.'}</Hint>
      <Sidebar groups={withFavs(groupsOf(all), all.filter((e) => favs.has(e.id)).length)} value={group} onChange={(g) => { setGroup(g); setN(60); }}>
        <div className="grid grid-cols-3 gap-2">
          {list.slice(0, n).map((e) => (
            <div key={e.id} className="relative group/fav"><Star on={favs.has(e.id)} onClick={() => favs.toggle(e.id)} />
            <button type="button" title={e.name} onClick={() => apply(e)} className="group text-left w-full">
              <LazyThumb
                id={`fx:${e.id}`}
                alt={e.name}
                className={`rounded-lg aspect-square ring-1 ${text && text.effect === e.effect && text.effectColor === e.color && text.effectAmount === e.amount ? 'ring-2 ring-accent' : 'ring-line group-hover:ring-accent'}`}
                make={() => layerThumb({ ...newText({ w: 200, h: 200 }, 5, { text: 'Aa', size: 92, weight: 900, font: 'Arial Black', effect: e.effect, effectColor: e.color, effectAmount: e.amount, color: e.effect === 'pill' ? '#FFFFFF' : '#FFFFFF' }), x: 100, y: 100, w: 190, h: 140, anim: { in: 'none', out: 'none', inDur: 0, outDur: 0 } } as Layer)}
              />
              <div className="text-[10px] text-muted mt-0.5 truncate">{e.name}</div>
            </button></div>
          ))}
        </div>
        <MoreButton shown={n} total={list.length} onMore={() => setN((x) => x + 60)} />
      </Sidebar>
    </div>
  );
}

// ------------------------------------------------------------------ Filters (pictures)

const SAMPLE_LOOP = 'mountain-majesty';
let sampleSrc = '';
export function FiltersPanel() {
  const project = useEditor((s) => s.project)!;
  const sel = useEditor((s) => s.sel);
  const [group, setGroup] = useState('');
  const [n, setN] = useState(60);
  const [ready, setReady] = useState('');
  const [msg, setMsg] = useState('');
  const all = filters();
  const scene = currentScene();
  const picked = scene.layers.find((l) => l.id === sel && l.kind === 'image') as Extract<Layer, { kind: 'image' }> | undefined;
  const pics = scene.layers.filter((l) => l.kind === 'image') as Extract<Layer, { kind: 'image' }>[];
  const src = picked?.src ?? pics[0]?.src ?? (sampleSrc ||= renderLoopStill(SAMPLE_LOOP, defaultParams(SAMPLE_LOOP), 320));
  useEffect(() => {
    let live = true;
    void loadImage(src).then(() => live && setReady(src));
    return () => { live = false; };
  }, [src]);
  const key = useMemo(() => { let h = 0; for (let i = 0; i < src.length; i += 97) h = (h * 31 + src.charCodeAt(i)) | 0; return `${src.length}:${h}`; }, [src]);
  const favs = useFavs('flt');
  const list = all.filter((f) => !group || (group === FAV ? favs.has(f.id) : f.group === group));
  const apply = (f: FilterItem) => {
    const st = useEditor.getState();
    const targets = picked ? [picked] : pics;
    if (!targets.length) {
      setMsg('Add a picture first (Media tab), then pick a filter for it.');
      return;
    }
    setMsg(picked ? '' : `Applied to ${targets.length === 1 ? 'the picture' : `all ${targets.length} pictures`} on this page.`);
    let p = st.project!;
    p = { ...p, scenes: p.scenes.map((s) => (s.id !== scene.id ? s : { ...s, layers: s.layers.map((l) => (targets.some((t) => t.id === l.id) && l.kind === 'image' ? { ...l, filter: f.id, adjust: { ...f.adjust } } : l)) })) };
    st.commit(p);
  };
  const thumb = (f: FilterItem) => {
    const l = { ...newImage({ w: 200, h: 200 }, 5, src, 200, 200), x: 100, y: 100, w: 200, h: 200, adjust: f.adjust, anim: { in: 'none', out: 'none', inDur: 0, outDur: 0 } } as Layer;
    return layerThumb(l);
  };
  return (
    <div className="space-y-2">
      <Hint>{picked ? 'Tap a filter for the selected picture. Fine-tune it under Adjust on the right.' : pics.length ? 'Select a picture, or tap a filter to use it on every picture on this page.' : 'Filters are for pictures. Add one from Media; until then the previews use a sample.'}</Hint>
      {msg && <p className="text-[12px] text-accent">{msg}</p>}
      <Sidebar groups={withFavs(groupsOf(all), all.filter((f) => favs.has(f.id)).length)} value={group} onChange={(g) => { setGroup(g); setN(60); }}>
        {ready === src ? (
          <div className="grid grid-cols-3 gap-2">
            {list.slice(0, n).map((f) => (
              <div key={f.id} className="relative group/fav"><Star on={favs.has(f.id)} onClick={() => favs.toggle(f.id)} />
              <button type="button" title={f.name} onClick={() => apply(f)} className="group text-left w-full">
                <LazyThumb id={`flt:${key}:${f.id}`} make={() => thumb(f)} alt={f.name} className={`rounded-lg aspect-square ring-1 ${picked?.filter === f.id ? 'ring-2 ring-accent' : 'ring-line group-hover:ring-accent'}`} />
                <div className="text-[10px] text-muted mt-0.5 truncate">{f.name}</div>
              </button></div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">{Array.from({ length: 9 }, (_, i) => <div key={i} className="rounded-lg aspect-square bg-raised animate-pulse" />)}</div>
        )}
        <MoreButton shown={n} total={list.length} onMore={() => setN((x) => x + 60)} />
        <p className="text-[11px] text-muted">{all.length} filters · {project.w}×{project.h}</p>
      </Sidebar>
    </div>
  );
}

// ------------------------------------------------------------------ Transitions

const MINI = { id: 'mini', w: 320, h: 180, video: true };
function sampleScene(label: string, from: string, to: string, d: number) {
  const s = newScene(label, d, { kind: 'gradient', from, to, angle: 150 });
  s.layers = [newText(MINI, d, { text: label, size: 84, weight: 900, font: 'Arial Black', y: 90, anim: { in: 'none', out: 'none', inDur: 0, outDur: 0 } })];
  return s;
}
function transitionProject(t: TransitionItem): Project {
  const p = newProject(MINI);
  const b = sampleScene('B', '#0891B2', '#22D3EE', 1.2 + t.dur);
  b.transition = { kind: t.kind, dur: t.dur, ease: t.ease };
  p.scenes = [sampleScene('A', '#3F3F46', '#18181B', 1), b];
  return p;
}
export function TransitionsPanel() {
  const project = useEditor((s) => s.project)!;
  const sceneId = useEditor((s) => s.sceneId);
  const [group, setGroup] = useState('');
  const [n, setN] = useState(48);
  const [all, setAll] = useState(false);
  const list0 = transitionPresets();
  const favs = useFavs('tr');
  const list = list0.filter((t) => !group || (group === FAV ? favs.has(t.id) : t.group === group));
  const i = Math.max(0, project.scenes.findIndex((s) => s.id === sceneId));
  const target = project.scenes[i > 0 ? i : 1];
  const apply = (t: TransitionItem) => {
    const st = useEditor.getState();
    const p = st.project!;
    if (p.scenes.length < 2) return;
    const tr = { kind: t.kind, dur: t.dur, ease: t.ease };
    st.commit({ ...p, scenes: p.scenes.map((s, k) => (k > 0 && (all || s.id === target?.id) ? { ...s, transition: { ...tr, dur: Math.min(tr.dur, s.duration) } } : s)) });
    const start = p.scenes.slice(0, p.scenes.findIndex((s) => s.id === target?.id)).reduce((a, s) => a + s.duration, 0);
    if (!all && target) { st.setTime(Math.max(0, start - 0.6)); st.setPlaying(true); }
  };
  const cur = target?.transition;
  return (
    <div className="space-y-2">
      {project.scenes.length < 2 ? (
        <Hint>Transitions go between clips. Add a second clip with <b>+</b> on the timeline first.</Hint>
      ) : (
        <Hint>Tap to use it going into <b>{target?.name}</b> (clip {i > 0 ? i + 1 : 2}). Point at a preview to play it.</Hint>
      )}
      <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" /> Apply to every clip</label>
      <Sidebar groups={withFavs(groupsOf(list0), list0.filter((t) => favs.has(t.id)).length)} value={group} onChange={(g) => { setGroup(g); setN(48); }}>
        <div className="grid grid-cols-2 gap-2">
          {list.slice(0, n).map((t) => (
            <HoverPlay key={t.id} id={`tr:${t.id}`} label={t.name} project={() => transitionProject(t)} still={1 + t.dur * 0.5} from={0.5} to={1.9 + t.dur} active={cur?.kind === t.kind && cur.dur === t.dur && (cur.ease ?? 'smooth') === t.ease} onClick={() => apply(t)} fav={favs.has(t.id)} onFav={() => favs.toggle(t.id)} />
          ))}
        </div>
        <MoreButton shown={n} total={list.length} onMore={() => setN((x) => x + 48)} />
      </Sidebar>
    </div>
  );
}

// ------------------------------------------------------------------ Animations

function animProject(a: AnimItem): Project {
  const p = newProject(MINI);
  const s = newScene('Anim', 3, { kind: 'gradient', from: '#27272A', to: '#09090B', angle: 160 });
  const anim = { in: a.in, out: a.out, inDur: a.inDur, outDur: a.outDur };
  s.layers = [
    a.text
      ? newText(MINI, 3, { text: 'Hello', size: 64, weight: 900, color: '#22D3EE', y: 90, start: 0.2, end: 2.8, anim })
      : { ...newShape(MINI, 3, 'star', { fill: '#22D3EE', fill2: '#A5F3FC', w: 90, h: 90, x: 160, y: 90 }), start: 0.2, end: 2.8, anim },
  ];
  p.scenes = [s];
  return p;
}
function loopProject(id: LoopAnim): Project {
  const p = newProject(MINI);
  const s = newScene('Loop', 4, { kind: 'gradient', from: '#27272A', to: '#09090B', angle: 160 });
  s.layers = [{ ...newShape(MINI, 4, 'heart', { fill: '#F472B6', fill2: '#FBCFE8', w: 80, h: 80, x: 160, y: 90 }), start: 0, end: 4, anim: { in: 'none', out: 'none', inDur: 0, outDur: 0 }, loop: id, loopSpeed: 1.4 }];
  p.scenes = [s];
  return p;
}
function LoopTab({ layer }: { layer: Layer | undefined }) {
  const st = useEditor.getState();
  return (
    <div className="space-y-2">
      <Hint>{layer ? 'A loop keeps moving for as long as the item is on screen, after it has come in.' : 'Select something on the page (or on the timeline) to give it a loop.'}</Hint>
      <div className="grid grid-cols-2 gap-2">
        {LOOP_ANIMS.map((a) => (
          <HoverPlay key={a.id} id={`loop-an:${a.id}`} label={a.name} project={() => loopProject(a.id)} still={0.6} from={0} to={4} active={(layer?.loop ?? 'none') === a.id} onClick={() => { if (!layer) return; st.patchLayer(layer.id, { loop: a.id }); st.setPlaying(true); }} />
        ))}
      </div>
      {layer && layer.loop && layer.loop !== 'none' && (
        <label className="flex items-center gap-2 text-[12px]">Speed
          <input type="range" min={0.3} max={6} step={0.1} value={layer.loopSpeed ?? 1.6} onChange={(e) => st.patchLayer(layer.id, { loopSpeed: Number(e.target.value) }, 'lsp')} className="flex-1 accent-[rgb(var(--accent))]" />
          <span className="tabular-nums w-10 text-right">{(layer.loopSpeed ?? 1.6).toFixed(1)}s</span>
        </label>
      )}
    </div>
  );
}
export function AnimationsPanel() {
  const sel = useEditor((s) => s.sel);
  const [tab, setTab] = useState<AnimItem['group'] | 'Loop'>('In');
  const [group, setGroup] = useState('');
  const [n, setN] = useState(48);
  const scene = currentScene();
  const layer = scene.layers.find((l) => l.id === sel);
  const all = tab === 'Loop' ? [] : animPresets().filter((a) => a.group === tab && (!a.text || !layer || layer.kind === 'text'));
  const kindName = (a: AnimItem) => (tab === 'Out' ? a.name.split(' · ')[0]! : a.name.split(' → ')[0]!.split(' · ')[0]!);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of all) m.set(kindName(a), (m.get(kindName(a)) ?? 0) + 1);
    return [{ id: '', label: 'All', count: all.length }, ...[...m].map(([id, count]) => ({ id, label: id, count }))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, all.length]);
  const favs = useFavs('an');
  const list = all.filter((a) => !group || (group === FAV ? favs.has(a.id) : kindName(a) === group));
  const apply = (a: AnimItem) => {
    if (!layer) return;
    const st = useEditor.getState();
    const anim = tab === 'In' ? { ...layer.anim, in: a.in, inDur: a.inDur } : tab === 'Out' ? { ...layer.anim, out: a.out, outDur: a.outDur } : { in: a.in, out: a.out, inDur: a.inDur, outDur: a.outDur };
    st.patchLayer(layer.id, { anim });
    selectLayer(layer.id);
    const p = st.project!;
    const start = p.scenes.slice(0, p.scenes.findIndex((s) => s.id === scene.id)).reduce((x, s) => x + s.duration, 0);
    st.setTime(start + (tab === 'Out' ? Math.max(layer.start, layer.end - a.outDur - 0.4) : layer.start));
    st.setPlaying(true);
  };
  const isOn = (a: AnimItem) => !!layer && (tab === 'In' ? layer.anim.in === a.in && layer.anim.inDur === a.inDur : tab === 'Out' ? layer.anim.out === a.out && layer.anim.outDur === a.outDur : layer.anim.in === a.in && layer.anim.out === a.out && layer.anim.inDur === a.inDur);
  return (
    <div className="space-y-2">
      <div className="flex gap-1 p-1 rounded-lg bg-raised">
        {(['In', 'Out', 'Combo', 'Loop'] as const).map((t) => (
          <button type="button" key={t} className={`flex-1 h-8 rounded-md text-[13px] font-semibold ${tab === t ? 'bg-bg text-ink' : 'text-muted'}`} onClick={() => { setTab(t); setGroup(''); setN(48); }}>{t}</button>
        ))}
      </div>
      {tab === 'Loop' ? <LoopTab layer={layer} /> : <>
      <Hint>{layer ? <>Tap to animate <b>{layer.kind === 'text' ? `“${layer.text.split('\n')[0]}”` : layer.name}</b>. Point at a preview to play it.</> : 'Select a text, sticker or picture on the page (or on the timeline) to animate it.'}</Hint>
      <Sidebar groups={withFavs(groups, all.filter((a) => favs.has(a.id)).length)} value={group} onChange={(g) => { setGroup(g); setN(48); }}>
        <div className="grid grid-cols-2 gap-2">
          {list.slice(0, n).map((a) => (
            <HoverPlay
              key={a.id}
              id={`an:${a.id}`}
              label={a.name}
              project={() => animProject(a)}
              still={a.group === 'Out' ? 2.8 - a.outDur * 0.5 : 0.2 + a.inDur * 0.5}
              from={0}
              to={3}
              active={isOn(a)}
              onClick={() => (layer ? apply(a) : undefined)}
              fav={favs.has(a.id)}
              onFav={() => favs.toggle(a.id)}
            />
          ))}
        </div>
        <MoreButton shown={n} total={list.length} onMore={() => setN((x) => x + 48)} />
      </Sidebar>
      </>}
    </div>
  );
}

