import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, ChevronsDown, ChevronsUp, Copy, Eye, EyeOff, FlipHorizontal2, FlipVertical2, Lock, Trash2, Unlock,
  AlignStartVertical, AlignCenterVertical, AlignEndVertical, AlignStartHorizontal, AlignCenterHorizontal, AlignEndHorizontal, ImageUp,
} from 'lucide-react';
import { useEditor } from '../../lib/create/store';
import { compressImage } from '../../lib/sets';
import {
  ANIMS, BLENDS, IMAGE_FILTERS, LOOP_ANIMS, NO_ADJUST, SHAPES, TEXT_EFFECTS, TRANSITIONS, sceneAt,
  type ImageAdjust, type Layer, type LoopAnim, type TextLayer as TextLayerT, type ShapeKind, type TextEffect, type TransitionKind,
} from '../../lib/create/model';
import { FONT_LIST } from '../../lib/create/library';
import { getImage } from '../../lib/create/render';

export type InspectSection = 'edit' | 'effects' | 'animate' | 'position';
/** Show only these sections (the editor's Details tabs). */
export const InspectOnly = createContext<InspectSection[] | null>(null);

// ------------------------------------------------------------------ small controls

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 text-sm min-h-9">
      <span className="w-24 shrink-0 text-muted">{label}</span>
      <div className="flex-1 min-w-0 flex items-center gap-2">{children}</div>
    </label>
  );
}
export function Slider({ value, min, max, step = 1, onChange, suffix = '' }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 accent-[rgb(var(--accent))]" />
      <span className="w-12 text-right tabular-nums text-xs text-muted">{Math.round(value * 100) / 100}{suffix}</span>
    </>
  );
}
export function ColorInput({ value, onChange, allowNone, label }: { value: string; onChange: (v: string) => void; allowNone?: boolean; label?: string }) {
  return (
    <span className="flex items-center gap-2">
      <input type="color" aria-label={label ?? 'Colour'} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-10 rounded-lg border border-line bg-transparent cursor-pointer" />
      <input className="input h-8 w-24 text-xs font-mono" value={value} placeholder={allowNone ? 'none' : ''} onChange={(e) => onChange(e.target.value.trim())} aria-label={`${label ?? 'Colour'} code`} />
      {allowNone && value && <button type="button" className="text-xs text-muted underline" onClick={() => onChange('')}>None</button>}
    </span>
  );
}
function Section({ id, title, focus, children }: { id: InspectSection; title: string; focus?: InspectSection; children: ReactNode }) {
  const only = useContext(InspectOnly);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus === id) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [focus, id]);
  if (only && !only.includes(id)) return null;
  return (
    <section ref={ref} className={`space-y-2 scroll-mt-2 rounded-2xl p-3 ${focus === id ? 'bg-accent/5 ring-1 ring-accent/30' : ''}`}>
      <h3 className="section-title">{title}</h3>
      {children}
    </section>
  );
}
const num = (v: string, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ------------------------------------------------------------------ the panel

export function Inspector({ focus, textRef }: { focus?: InspectSection; textRef?: React.RefObject<HTMLTextAreaElement> }) {
  const project = useEditor((s) => s.project)!;
  const sel = useEditor((s) => s.sel);
  const sceneId = useEditor((s) => s.sceneId);
  const st = useEditor.getState();
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const l = scene.layers.find((x) => x.id === sel);

  if (!l) return <PageSettings />;
  const set = (patch: Partial<Layer>, key?: string) => st.patchLayer(l.id, patch, key);

  return (
    <div className="space-y-2 pb-6">
      <input className="input h-9 font-semibold" value={l.name} onChange={(e) => set({ name: e.target.value }, 'name')} aria-label="Layer name" />

      {l.kind === 'text' && (
        <>
          <Section id="edit" title="Text" focus={focus}>
            <textarea ref={textRef} className="input min-h-[88px] py-2 leading-snug" value={l.text} onChange={(e) => set({ text: e.target.value }, 'text')} aria-label="Text" />
            <Row label="Font">
              <select className="input h-9 flex-1" value={FONT_LIST.includes(l.font) ? l.font : '__custom'} onChange={(e) => e.target.value !== '__custom' && set({ font: e.target.value })}>
                {FONT_LIST.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                <option value="__custom">Other ({l.font})…</option>
              </select>
            </Row>
            <Row label="Other font">
              <input
                key={l.id}
                className="input h-9"
                placeholder="Type any font on this device"
                defaultValue={FONT_LIST.includes(l.font) ? '' : l.font}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                onBlur={(e) => e.target.value.trim() && set({ font: e.target.value.trim() })}
              />
            </Row>
            <Row label="Size"><Slider value={l.size} min={8} max={Math.round(Math.min(project.w, project.h) * 0.4)} onChange={(v) => set({ size: v }, 'size')} suffix="px" /></Row>
            <Row label="Weight">
              <select className="input h-9" value={l.weight} onChange={(e) => set({ weight: Number(e.target.value) })}>
                {[300, 400, 500, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
              <button type="button" className={`chip ${l.italic ? 'chip-on' : ''}`} onClick={() => set({ italic: !l.italic })}><i>I</i></button>
              <button type="button" aria-label="Underline" className={`chip ${l.underline ? 'chip-on' : ''}`} onClick={() => set({ underline: !l.underline })}><u>U</u></button>
              <button type="button" className={`chip ${l.uppercase ? 'chip-on' : ''}`} onClick={() => set({ uppercase: !l.uppercase })}>AA</button>
            </Row>
            <Row label="Align">
              {(['left', 'center', 'right'] as const).map((a) => {
                const I = a === 'left' ? AlignLeft : a === 'right' ? AlignRight : AlignCenter;
                return <button type="button" key={a} aria-label={`Align ${a}`} className={`icon-btn h-9 w-9 ${l.align === a ? 'bg-accent text-accent-ink' : 'bg-raised'}`} onClick={() => set({ align: a })}><I size={16} /></button>;
              })}
            </Row>
            <Row label="Colour"><ColorInput value={l.color} onChange={(v) => set({ color: v }, 'color')} /></Row>
            <Row label="Line height"><Slider value={l.lineHeight} min={0.7} max={2.5} step={0.05} onChange={(v) => set({ lineHeight: v }, 'lh')} /></Row>
            <Row label="Spacing"><Slider value={l.letterSpacing} min={-10} max={80} onChange={(v) => set({ letterSpacing: v }, 'ls')} /></Row>
            <Row label="Curve"><Slider value={l.curve} min={-100} max={100} onChange={(v) => set({ curve: v }, 'curve')} /></Row>
            <TextStyleTools l={l} />
          </Section>
          <Section id="effects" title="Effects" focus={focus}>
            <div className="grid grid-cols-5 gap-1.5">
              {TEXT_EFFECTS.map((fx) => (
                <button type="button" key={fx.id} onClick={() => set({ effect: fx.id as TextEffect })} className={`rounded-xl py-2 text-[11px] font-semibold ${l.effect === fx.id ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line/60'}`}>{fx.name}</button>
              ))}
            </div>
            {l.effect !== 'none' && l.effect !== 'hollow' && <Row label="Effect colour"><ColorInput value={l.effectColor} onChange={(v) => set({ effectColor: v }, 'fxc')} /></Row>}
            {l.effect !== 'none' && <Row label="Strength"><Slider value={l.effectAmount} min={0} max={100} onChange={(v) => set({ effectAmount: v }, 'fxa')} /></Row>}
          </Section>
        </>
      )}

      {l.kind === 'shape' && (
        <Section id="edit" title="Shape" focus={focus}>
          <Row label="Shape">
            <select className="input h-9" value={l.shape} onChange={(e) => set({ shape: e.target.value as ShapeKind })}>
              {SHAPES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Row>
          {l.shape !== 'line' && l.shape !== 'arrow' && <Row label="Fill"><ColorInput value={l.fill} allowNone onChange={(v) => set({ fill: v }, 'fill')} /></Row>}
          {l.shape !== 'line' && l.shape !== 'arrow' && l.shape !== 'dove' && <Row label="Gradient to"><ColorInput value={l.fill2} allowNone onChange={(v) => set({ fill2: v }, 'fill2')} /></Row>}
          {l.shape !== 'dove' && (
            <>
              <Row label="Border"><ColorInput value={l.stroke} allowNone onChange={(v) => set({ stroke: v, strokeWidth: l.strokeWidth || 6 }, 'stroke')} /></Row>
              <Row label="Border width"><Slider value={l.strokeWidth} min={0} max={80} onChange={(v) => set({ strokeWidth: v }, 'sw')} /></Row>
              <Row label="Style">
                {(['solid', 'dashed', 'dotted'] as const).map((d) => <button type="button" key={d} className={`chip ${l.dash === d ? 'chip-on' : ''}`} onClick={() => set({ dash: d })}>{d}</button>)}
              </Row>
            </>
          )}
          {l.shape === 'rect' && <Row label="Corners"><Slider value={l.radius} min={0} max={Math.round(Math.min(l.w, l.h) / 2)} onChange={(v) => set({ radius: v }, 'radius')} /></Row>}
          {(l.shape === 'polygon' || l.shape === 'star') && <Row label={l.shape === 'star' ? 'Points' : 'Sides'}><Slider value={l.sides} min={3} max={16} onChange={(v) => set({ sides: v }, 'sides')} /></Row>}
        </Section>
      )}

      {l.kind === 'image' && <ImageEdit l={l} set={set} focus={focus} />}

      {l.kind === 'qr' && (
        <Section id="edit" title="QR code" focus={focus}>
          <Row label="Link or text"><input className="input h-9" value={l.value} onChange={(e) => set({ value: e.target.value }, 'qr')} placeholder="https://…" /></Row>
          <Row label="Colour"><ColorInput value={l.color} onChange={(v) => set({ color: v }, 'qrc')} /></Row>
          <Row label="Background"><ColorInput value={l.bg} allowNone onChange={(v) => set({ bg: v }, 'qrb')} /></Row>
          <p className="text-xs text-muted">Scan it with a phone camera to check it before printing.</p>
        </Section>
      )}

      <Section id="animate" title="Animate" focus={focus}>
        <Row label="In">
          <select className="input h-9" value={l.anim.in} onChange={(e) => set({ anim: { ...l.anim, in: e.target.value as Layer['anim']['in'] } })}>
            {ANIMS.filter((a) => !a.text || l.kind === 'text').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Row>
        {l.anim.in !== 'none' && <Row label="In speed"><Slider value={l.anim.inDur} min={0.1} max={3} step={0.1} onChange={(v) => set({ anim: { ...l.anim, inDur: v } }, 'ind')} suffix="s" /></Row>}
        <Row label="Out">
          <select className="input h-9" value={l.anim.out} onChange={(e) => set({ anim: { ...l.anim, out: e.target.value as Layer['anim']['out'] } })}>
            {ANIMS.filter((a) => !a.text || l.kind === 'text').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Row>
        {l.anim.out !== 'none' && <Row label="Out speed"><Slider value={l.anim.outDur} min={0.1} max={3} step={0.1} onChange={(v) => set({ anim: { ...l.anim, outDur: v } }, 'outd')} suffix="s" /></Row>}
        <Row label="Loop">
          <select className="input h-9" value={l.loop ?? 'none'} onChange={(e) => set({ loop: e.target.value as LoopAnim })}>
            {LOOP_ANIMS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Row>
        {l.loop && l.loop !== 'none' && <Row label="Loop speed"><Slider value={l.loopSpeed ?? 1.6} min={0.3} max={6} step={0.1} onChange={(v) => set({ loopSpeed: v }, 'lsp')} suffix="s" /></Row>}
        <Row label="Shows from"><Slider value={l.start} min={0} max={Math.max(0, scene.duration - 0.2)} step={0.1} onChange={(v) => set({ start: Math.min(v, l.end - 0.2) }, 'start')} suffix="s" /></Row>
        <Row label="Until"><Slider value={l.end} min={0.2} max={scene.duration} step={0.1} onChange={(v) => set({ end: Math.max(v, l.start + 0.2) }, 'end')} suffix="s" /></Row>
        <button type="button" className="btn-soft h-9 text-sm w-full" onClick={() => preview(l)}>Preview this animation</button>
      </Section>

      <Section id="position" title="Position" focus={focus}>
        <div className="grid grid-cols-6 gap-1.5">
          {[
            ['Left', AlignStartVertical, { x: l.w / 2 }], ['Centre', AlignCenterVertical, { x: project.w / 2 }], ['Right', AlignEndVertical, { x: project.w - l.w / 2 }],
            ['Top', AlignStartHorizontal, { y: l.h / 2 }], ['Middle', AlignCenterHorizontal, { y: project.h / 2 }], ['Bottom', AlignEndHorizontal, { y: project.h - l.h / 2 }],
          ].map(([name, I, patch]) => {
            const Icon = I as typeof AlignLeft;
            return <button type="button" key={name as string} title={`Align to page ${String(name).toLowerCase()}`} aria-label={`Align ${name}`} className="icon-btn bg-raised h-9 w-full" onClick={() => set(patch as Partial<Layer>)}><Icon size={16} /></button>;
          })}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => st.orderLayer(l.id, 'top')}><ChevronsUp size={14} /> Front</button>
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => st.orderLayer(l.id, 'up')}><ArrowUp size={14} /> Forward</button>
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => st.orderLayer(l.id, 'down')}><ArrowDown size={14} /> Back</button>
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => st.orderLayer(l.id, 'bottom')}><ChevronsDown size={14} /> To back</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['x', 'y', 'w', 'h'] as const).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <span className="w-5 text-muted uppercase">{k}</span>
              <input type="number" className="input h-9" value={Math.round(l[k])} onChange={(e) => set({ [k]: num(e.target.value, l[k]) } as Partial<Layer>, `num-${k}`)} disabled={k === 'h' && l.kind === 'text'} />
            </label>
          ))}
        </div>
        <Row label="Rotate"><Slider value={l.rotation} min={0} max={360} onChange={(v) => set({ rotation: v }, 'rot')} suffix="°" /></Row>
        <Row label="Transparency"><Slider value={Math.round(l.opacity * 100)} min={0} max={100} onChange={(v) => set({ opacity: v / 100 }, 'op')} suffix="%" /></Row>
        <Row label="Blend">
          <select className="input h-9" value={l.blend} onChange={(e) => set({ blend: e.target.value as Layer['blend'] })}>
            {BLENDS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Row>
        <div className="grid grid-cols-4 gap-1.5">
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => set({ locked: !l.locked })}>{l.locked ? <><Unlock size={14} /> Unlock</> : <><Lock size={14} /> Lock</>}</button>
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => set({ hidden: !l.hidden })}>{l.hidden ? <><Eye size={14} /> Show</> : <><EyeOff size={14} /> Hide</>}</button>
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => st.duplicateLayer(l.id)}><Copy size={14} /> Copy</button>
          <button type="button" className="btn-soft h-9 text-xs text-danger" onClick={() => st.removeLayer(l.id)}><Trash2 size={14} /> Delete</button>
        </div>
        <LayersList />
      </Section>
    </div>
  );
}

/** Play from just before the layer comes in. */
function preview(l: Layer) {
  const st = useEditor.getState();
  const p = st.project!;
  const sc = p.scenes.find((s) => s.layers.some((x) => x.id === l.id))!;
  let start = 0;
  for (const s of p.scenes) {
    if (s === sc) break;
    start += s.duration;
  }
  st.setTime(start + Math.max(0, l.start - 0.05));
  st.setPlaying(true);
}

const TEXT_STYLE_KEYS = ['font', 'size', 'weight', 'italic', 'underline', 'color', 'align', 'lineHeight', 'letterSpacing', 'uppercase', 'effect', 'effectColor', 'effectAmount'] as const;
const PRESET_KEY = 'psalter.create.textPresets';
type TextPreset = { name: string } & Partial<Pick<TextLayerT, (typeof TEXT_STYLE_KEYS)[number]>>;
const loadPresets = (): TextPreset[] => { try { return JSON.parse(localStorage.getItem(PRESET_KEY) ?? '[]'); } catch { return []; } };
const styleOf = (l: TextLayerT) => Object.fromEntries(TEXT_STYLE_KEYS.map((k) => [k, l[k]])) as Partial<TextLayerT>;
/** Copy this text's look to every caption, and keep looks as presets for later. */
function TextStyleTools({ l }: { l: TextLayerT }) {
  const [presets, setPresets] = useState(loadPresets);
  const st = useEditor.getState();
  const save = (list: TextPreset[]) => { setPresets(list); try { localStorage.setItem(PRESET_KEY, JSON.stringify(list)); } catch { /* full */ } };
  return (
    <div className="space-y-2 pt-1">
      {l.caption && (
        <button type="button" className="btn-soft w-full h-9 text-sm" onClick={() => { const p = st.project!; const s = styleOf(l); delete s.size; st.commit({ ...p, scenes: p.scenes.map((sc) => ({ ...sc, layers: sc.layers.map((x) => (x.kind === 'text' && x.caption && x.id !== l.id ? ({ ...x, ...s, y: l.y } as Layer) : x)) })) }); }}>Use this style on every caption</button>
      )}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted flex-1">My text styles</span>
        <button type="button" className="chip text-[12px]" onClick={() => { const name = prompt('Name this text style', `${l.font} ${l.weight}`)?.trim(); if (name) save([{ name, ...styleOf(l) }, ...presets.filter((x) => x.name !== name)].slice(0, 30)); }}>Save as preset</button>
      </div>
      {!!presets.length && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((pr) => (
            <span key={pr.name} className="chip text-[12px] pr-1">
              <button type="button" style={{ fontFamily: pr.font, fontWeight: pr.weight, color: pr.color }} className="[text-shadow:0_0_2px_rgba(0,0,0,.6)]" onClick={() => { const { name: _n, ...s } = pr; st.patchLayer(l.id, s); }}>{pr.name}</button>
              <button type="button" aria-label={`Delete ${pr.name}`} className="text-muted hover:text-danger px-1" onClick={() => save(presets.filter((x) => x !== pr))}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export const MASKS: ShapeKind[] = SHAPES.map((s) => s.id).filter((id) => id !== 'line' && id !== 'arrow' && id !== 'ring');
/** The colour in the picture's top-left corner: usually its plain background. */
export function cornerColor(src: string): string {
  const im = getImage(src);
  if (!im) return '#FFFFFF';
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const x = c.getContext('2d')!;
    x.drawImage(im, 0, 0, 4, 4, 0, 0, 1, 1);
    const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    return '#' + [r, g, b].map((v) => (v ?? 0).toString(16).padStart(2, '0')).join('').toUpperCase();
  } catch {
    return '#FFFFFF';
  }
}

function ImageEdit({ l, set, focus }: { l: Extract<Layer, { kind: 'image' }>; set: (p: Partial<Layer>, k?: string) => void; focus?: InspectSection }) {
  const file = useRef<HTMLInputElement>(null);
  const adj = (patch: Partial<ImageAdjust>, key: string) => set({ adjust: { ...l.adjust, ...patch } }, key);
  return (
    <>
      <Section id="edit" title="Picture" focus={focus}>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn-soft h-9 text-xs" onClick={() => file.current?.click()}><ImageUp size={14} /> Replace</button>
          <button type="button" className={`btn-soft h-9 text-xs ${l.flipX ? 'ring-2 ring-accent' : ''}`} onClick={() => set({ flipX: !l.flipX })}><FlipHorizontal2 size={14} /> Flip ↔</button>
          <button type="button" className={`btn-soft h-9 text-xs ${l.flipY ? 'ring-2 ring-accent' : ''}`} onClick={() => set({ flipY: !l.flipY })}><FlipVertical2 size={14} /> Flip ↕</button>
          <button type="button" className={`chip ${l.fit === 'cover' ? 'chip-on' : ''}`} onClick={() => set({ fit: 'cover' })}>Fill (crop)</button>
          <button type="button" className={`chip ${l.fit === 'contain' ? 'chip-on' : ''}`} onClick={() => set({ fit: 'contain' })}>Fit</button>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) set({ src: await compressImage(f) });
          }}
        />
        <Row label="Corners">
          <Slider value={l.radius >= 9999 ? Math.round(Math.min(l.w, l.h) / 2) : l.radius} min={0} max={Math.round(Math.min(l.w, l.h) / 2)} onChange={(v) => set({ radius: v }, 'irad')} />
          <button type="button" className={`chip ${l.radius >= 9999 ? 'chip-on' : ''}`} onClick={() => set({ radius: l.radius >= 9999 ? 0 : 9999 })}>Circle</button>
        </Row>
        <Row label="Mask">
          <select className="input h-9" value={l.mask ?? 'none'} onChange={(e) => set({ mask: e.target.value as ShapeKind | 'none' })}>
            <option value="none">None (its own box)</option>
            {MASKS.map((m) => <option key={m} value={m}>{SHAPES.find((s) => s.id === m)?.name ?? m}</option>)}
          </select>
        </Row>
        <Row label="Remove background">
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!!l.keyColor} onChange={(e) => set({ keyColor: e.target.checked ? cornerColor(l.src) : '', keyTol: l.keyTol ?? 30 })} className="h-4 w-4 accent-[rgb(var(--accent))]" /> Plain colour</label>
        </Row>
        {!!l.keyColor && (
          <>
            <Row label="Colour taken out"><ColorInput value={l.keyColor} onChange={(v) => set({ keyColor: v }, 'kc')} /></Row>
            <Row label="Closeness"><Slider value={l.keyTol ?? 30} min={1} max={90} onChange={(v) => set({ keyTol: v }, 'kt')} /></Row>
          </>
        )}
        <Row label="Border"><Slider value={l.border} min={0} max={80} onChange={(v) => set({ border: v }, 'ib')} /></Row>
        {l.border > 0 && <Row label="Border colour"><ColorInput value={l.borderColor} onChange={(v) => set({ borderColor: v }, 'ibc')} /></Row>}
        <button
          type="button"
          className="btn-soft h-9 text-xs w-full"
          onClick={() => {
            const im = getImage(l.src);
            if (im) set({ h: Math.round((l.w * im.naturalHeight) / im.naturalWidth) });
          }}
        >
          Match the picture's shape
        </button>
      </Section>
      <Section id="effects" title="Filters & adjust" focus={focus}>
        <div className="grid grid-cols-3 gap-1.5">
          {IMAGE_FILTERS.map((f) => (
            <button type="button" key={f.id} onClick={() => set({ filter: f.id, adjust: { ...NO_ADJUST, ...f.adjust } })} className={`rounded-xl py-2 text-[11px] font-semibold ${l.filter === f.id ? 'bg-accent text-accent-ink' : 'bg-raised hover:bg-line/60'}`}>{f.name}</button>
          ))}
        </div>
        <Row label="Brightness"><Slider value={l.adjust.brightness} min={0} max={200} onChange={(v) => adj({ brightness: v }, 'ab')} suffix="%" /></Row>
        <Row label="Contrast"><Slider value={l.adjust.contrast} min={0} max={200} onChange={(v) => adj({ contrast: v }, 'ac')} suffix="%" /></Row>
        <Row label="Saturation"><Slider value={l.adjust.saturation} min={0} max={200} onChange={(v) => adj({ saturation: v }, 'as')} suffix="%" /></Row>
        <Row label="Warmth"><Slider value={l.adjust.warmth} min={-100} max={100} onChange={(v) => adj({ warmth: v }, 'aw')} /></Row>
        <Row label="Tint (hue)"><Slider value={l.adjust.hue} min={-180} max={180} onChange={(v) => adj({ hue: v }, 'ah')} suffix="°" /></Row>
        <Row label="Blur"><Slider value={l.adjust.blur} min={0} max={30} step={0.5} onChange={(v) => adj({ blur: v }, 'abl')} suffix="px" /></Row>
        <Row label="Old photo"><Slider value={l.adjust.sepia ?? 0} min={0} max={100} onChange={(v) => adj({ sepia: v }, 'ase')} /></Row>
        <Row label="Fade"><Slider value={l.adjust.fade ?? 0} min={0} max={100} onChange={(v) => adj({ fade: v }, 'afa')} /></Row>
        <Row label="Colour wash"><ColorInput value={l.adjust.tint ?? ''} allowNone onChange={(v) => adj({ tint: v, tintAmount: l.adjust.tintAmount || 40 }, 'ati')} /></Row>
        {!!l.adjust.tint && <Row label="Wash strength"><Slider value={l.adjust.tintAmount ?? 0} min={0} max={100} onChange={(v) => adj({ tintAmount: v }, 'atia')} /></Row>}
        <Row label="Vignette"><Slider value={l.adjust.vignette} min={0} max={100} onChange={(v) => adj({ vignette: v }, 'av')} /></Row>
        <button type="button" className="btn-ghost h-9 text-xs w-full" onClick={() => set({ filter: 'none', adjust: { ...NO_ADJUST } })}>Reset</button>
      </Section>
    </>
  );
}

/** Every layer on this page, top first: pick, hide, lock, reorder. */
export function LayersList() {
  const project = useEditor((s) => s.project)!;
  const sceneId = useEditor((s) => s.sceneId);
  const sel = useEditor((s) => s.sel);
  const st = useEditor.getState();
  const scene = project.scenes.find((s) => s.id === sceneId) ?? project.scenes[0]!;
  const list = [...scene.layers].reverse();
  if (!list.length) return <p className="text-sm text-muted">Nothing on this page yet.</p>;
  return (
    <div className="space-y-1 pt-2">
      <h4 className="text-xs font-semibold text-muted uppercase tracking-wide">Layers</h4>
      {list.map((l, i) => (
        <div key={l.id} className={`flex items-center gap-1 rounded-xl pl-3 pr-1 h-10 ${l.id === sel ? 'bg-accent/15 ring-1 ring-accent/40' : 'bg-raised'}`}>
          <button type="button" className="flex-1 text-left text-sm truncate" onClick={() => selectLayer(l.id)}>{l.kind === 'text' ? l.text.split('\n')[0] || l.name : l.name}</button>
          <button type="button" aria-label="Move up" className="icon-btn h-8 w-8" disabled={i === 0} onClick={() => st.orderLayer(l.id, 'up')}><ArrowUp size={14} /></button>
          <button type="button" aria-label="Move down" className="icon-btn h-8 w-8" disabled={i === list.length - 1} onClick={() => st.orderLayer(l.id, 'down')}><ArrowDown size={14} /></button>
          <button type="button" aria-label={l.hidden ? 'Show' : 'Hide'} className="icon-btn h-8 w-8" onClick={() => st.patchLayer(l.id, { hidden: !l.hidden })}>{l.hidden ? <EyeOff size={14} /> : <Eye size={14} />}</button>
          <button type="button" aria-label={l.locked ? 'Unlock' : 'Lock'} className="icon-btn h-8 w-8" onClick={() => st.patchLayer(l.id, { locked: !l.locked })}>{l.locked ? <Lock size={14} /> : <Unlock size={14} className="opacity-40" />}</button>
        </div>
      ))}
    </div>
  );
}

/** Select a layer and move the playhead to where it shows. */
export function selectLayer(id: string) {
  const st = useEditor.getState();
  const p = st.project!;
  let start = 0;
  for (const s of p.scenes) {
    const l = s.layers.find((x) => x.id === id);
    if (l) {
      const { index, local } = sceneAt(p, st.time);
      const inThis = p.scenes[index] === s && local >= l.start && local <= l.end;
      if (!inThis) st.setTime(start + Math.min(l.end - 0.01, l.start + (l.anim.in === 'none' ? 0.05 : l.anim.inDur + 0.05)));
      st.select(id);
      return;
    }
    start += s.duration;
  }
}

function PageSettings() {
  const project = useEditor((s) => s.project)!;
  const sceneId = useEditor((s) => s.sceneId);
  const st = useEditor.getState();
  const i = Math.max(0, project.scenes.findIndex((s) => s.id === sceneId));
  const s = project.scenes[i]!;
  return (
    <div className="space-y-2 pb-6">
      <section className="space-y-2 p-3">
        <h3 className="section-title">Page {i + 1}</h3>
        <Row label="Title"><input className="input h-9" value={s.name} onChange={(e) => st.patchScene(s.id, { name: e.target.value }, 'sname')} /></Row>
        <Row label="Duration"><Slider value={s.duration} min={0.5} max={60} step={0.5} onChange={(v) => st.patchScene(s.id, { duration: v }, 'dur')} suffix="s" /></Row>
        {i > 0 && (
          <>
            <Row label="Transition">
              <select className="input h-9" value={s.transition.kind} onChange={(e) => st.patchScene(s.id, { transition: { ...s.transition, kind: e.target.value as TransitionKind } })}>
                {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Row>
            {s.transition.kind !== 'cut' && <Row label="Speed"><Slider value={s.transition.dur} min={0.2} max={Math.min(3, s.duration)} step={0.1} onChange={(v) => st.patchScene(s.id, { transition: { ...s.transition, dur: v } }, 'trd')} suffix="s" /></Row>}
          </>
        )}
        {s.background.kind !== 'none' && 'dim' in s.background && (
          <Row label="Darken background"><Slider value={Math.round(s.background.dim * 100)} min={0} max={90} onChange={(v) => st.patchScene(s.id, { background: { ...s.background, dim: v / 100 } as typeof s.background }, 'dim')} suffix="%" /></Row>
        )}
        <p className="text-xs text-muted">Tap something on the page to edit it. Change the background in <b>Backgrounds</b>.</p>
      </section>
      <section className="p-3"><LayersList /></section>
    </div>
  );
}
