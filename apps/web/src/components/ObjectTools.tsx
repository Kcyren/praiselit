/**
 * Pop-up panels for shapes, icons and box looks in the slide editor (the buttons that open them live in the ribbon):
 * the shapes gallery, the icon picker, a PowerPoint-style colour panel and Quick Styles.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pipette, Search } from 'lucide-react';
import { SHAPE_CATS, SHAPE_LIB, type LibShape } from '../lib/shapeLib';
import { FAITH_ICONS, loadIcons, type IconDef } from '../lib/icons';
import { STANDARD_COLORS, THEME_COLORS, shade, themeShades } from '../lib/shapeDraw';
import type { BoxDeco } from '../lib/sets';

/** Buttons in pop-ups keep the cursor where it was in the slide (so formatting still knows what is highlighted). */
const keep = (e: React.MouseEvent) => e.preventDefault();

const RECENT_KEY = 'psalter-recent-shapes';
export function rememberShape(id: string) {
  try {
    const list = [id, ...(JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[]).filter((x) => x !== id)].slice(0, 16);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* private mode */ }
}
const recentShapes = (): LibShape[] => {
  try { return (JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[]).map((id) => SHAPE_LIB.find((s) => s.id === id)).filter((s): s is LibShape => !!s); } catch { return []; }
};

function ShapeThumb({ s }: { s: LibShape }) {
  return (
    <svg viewBox="-6 -6 112 112" className="h-[22px] w-[22px]" aria-hidden>
      <path d={s.d} fill={s.open ? 'none' : 'currentColor'} fillOpacity={s.open ? undefined : 0.18} fillRule="evenodd" stroke="currentColor" strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Insert → Shapes: every shape, in groups, with a search box and the ones used lately first. */
export function ShapeGallery({ onPick }: { onPick: (s: LibShape) => void }) {
  const [q, setQ] = useState('');
  const recent = useMemo(recentShapes, []);
  const hits = q.trim() ? SHAPE_LIB.filter((s) => `${s.name} ${s.cat}`.toLowerCase().includes(q.trim().toLowerCase())) : null;
  const grid = (list: LibShape[]) => (
    <div className="grid grid-cols-10 gap-0.5">
      {list.map((s) => (
        <button key={s.id} type="button" title={s.name} aria-label={s.name} onMouseDown={keep} onClick={() => { rememberShape(s.id); onPick(s); }}
          className="h-8 w-8 grid place-items-center rounded hover:bg-raised text-ink">
          <ShapeThumb s={s} />
        </button>
      ))}
    </div>
  );
  return (
    <div className="w-[360px] max-w-[calc(100vw-24px)]">
      <div className="sticky top-0 z-10 bg-surface p-2 border-b border-line/50">
        <label className="flex items-center gap-2 rounded-md bg-raised px-2 h-8">
          <Search size={14} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${SHAPE_LIB.length} shapes (cross, arrow, star…)`} aria-label="Search shapes" className="bg-transparent outline-none text-sm flex-1 min-w-0" />
        </label>
      </div>
      <div className="p-2 space-y-3">
        {hits ? (hits.length ? grid(hits) : <p className="text-sm text-muted px-1">No shape called that.</p>) : (
          <>
            {recent.length > 0 && <section><h4 className="text-xs font-semibold mb-1">Recently Used Shapes</h4>{grid(recent)}</section>}
            {SHAPE_CATS.map((c) => (
              <section key={c}>
                <h4 className="text-xs font-semibold mb-1">{c}</h4>
                {grid(SHAPE_LIB.filter((s) => s.cat === c))}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

/** Insert → Icons: church and sermon icons first, then the whole Lucide set, with search. Colour them after placing. */
export function IconPicker({ onPick }: { onPick: (i: IconDef) => void }) {
  const [all, setAll] = useState<IconDef[] | null>(null);
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  useEffect(() => { let on = true; void loadIcons().then((l) => on && setAll(l)); return () => { on = false; }; }, []);
  const list = all ?? FAITH_ICONS;
  const hits = q.trim() ? list.filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase())) : null;
  const grid = (l: IconDef[]) => (
    <div className="grid grid-cols-9 gap-0.5">
      {l.map((i) => (
        <button key={`${i.cat}-${i.name}`} type="button" title={i.name} aria-label={i.name} onMouseDown={keep} onClick={() => onPick(i)}
          className="h-9 w-9 grid place-items-center rounded hover:bg-raised text-ink">
          <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden><path d={i.d} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      ))}
    </div>
  );
  const church = list.filter((i) => i.cat === 'Church & Sermon');
  const rest = list.filter((i) => i.cat !== 'Church & Sermon');
  return (
    <div className="w-[370px] max-w-[calc(100vw-24px)]">
      <div className="sticky top-0 z-10 bg-surface p-2 border-b border-line/50">
        <label className="flex items-center gap-2 rounded-md bg-raised px-2 h-8">
          <Search size={14} className="text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${list.length} icons (pray, cross, phone…)`} aria-label="Search icons" className="bg-transparent outline-none text-sm flex-1 min-w-0" />
        </label>
      </div>
      <div className="p-2 space-y-3">
        {hits ? (hits.length ? grid(hits.slice(0, 400)) : <p className="text-sm text-muted px-1">No icon called that.</p>) : (
          <>
            <section><h4 className="text-xs font-semibold mb-1">Church &amp; Sermon</h4>{grid(church)}</section>
            <section>
              <h4 className="text-xs font-semibold mb-1">All icons {all ? `(${rest.length})` : '(loading…)'}</h4>
              {grid(more ? rest : rest.slice(0, 180))}
              {!more && rest.length > 180 && <button type="button" onMouseDown={keep} onClick={() => setMore(true)} className="btn-soft w-full mt-2 h-8 text-sm">Show all {rest.length} icons</button>}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

/** A PowerPoint-style colour panel: theme colours with shades, standard colours, none, more colours and the eyedropper. */
export function ColorPanel({ value, onPick, onNone, noneLabel, children }: {
  value?: string; onPick: (c: string) => void; onNone?: () => void; noneLabel?: string; children?: ReactNode;
}) {
  const sw = (c: string, k: string) => (
    <button key={k} type="button" aria-label={c} title={c} onMouseDown={keep} onClick={() => onPick(c)}
      className={`h-[18px] w-[18px] ring-1 ${value?.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-accent' : 'ring-line/60'}`} style={{ background: c }} />
  );
  const dropper = typeof window !== 'undefined' && 'EyeDropper' in window;
  return (
    <div className="p-2 w-[248px] space-y-2 text-sm">
      <div className="text-xs font-semibold">Theme Colours</div>
      <div className="grid grid-cols-10 gap-[3px]">{THEME_COLORS.map((c) => sw(c, c))}</div>
      <div className="grid grid-cols-10 gap-[3px]">{[0, 1, 2, 3, 4].flatMap((r) => THEME_COLORS.map((c) => sw(themeShades(c)[r]!, `${c}-${r}`)))}</div>
      <div className="text-xs font-semibold pt-1">Standard Colours</div>
      <div className="grid grid-cols-10 gap-[3px]">{STANDARD_COLORS.map((c) => sw(c, c))}</div>
      <div className="border-t border-line/50 pt-1 space-y-0.5">
        {onNone && <button type="button" onMouseDown={keep} onClick={onNone} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-raised">{noneLabel ?? 'None'}</button>}
        <label className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-raised cursor-pointer">
          <input type="color" value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : '#4472C4'} onChange={(e) => onPick(e.target.value.toUpperCase())} className="h-5 w-6 bg-transparent" aria-label="More colours" /> More Colours…
        </label>
        {dropper && (
          <button type="button" onMouseDown={keep} className="w-full text-left px-2 py-1.5 rounded-md hover:bg-raised flex items-center gap-2"
            onClick={async () => {
              try {
                const r = await new (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper().open();
                onPick(r.sRGBHex.toUpperCase());
              } catch { /* cancelled */ }
            }}>
            <Pipette size={14} /> Eyedropper
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/** Gradients made from a colour (lighter to darker, four ways), for the Fill panel. */
export function GradientRow({ base, onPick }: { base: string; onPick: (g: { fill: string; grad: { to: string; angle: number } }) => void }) {
  const ways: [string, number, string, string][] = [
    ['Light to dark, top to bottom', 180, shade(base, 0.45), shade(base, -0.35)],
    ['Light to dark, left to right', 90, shade(base, 0.45), shade(base, -0.35)],
    ['Dark to light, top to bottom', 180, shade(base, -0.35), shade(base, 0.45)],
    ['Corner to corner', 135, shade(base, 0.5), shade(base, -0.45)],
    ['Soft glow', 180, shade(base, 0.7), base],
  ];
  return (
    <div className="border-t border-line/50 pt-2">
      <div className="text-xs font-semibold mb-1">Gradient</div>
      <div className="flex gap-1.5">
        {ways.map(([label, angle, a, b]) => (
          <button key={label} type="button" title={label} aria-label={`Gradient: ${label}`} onMouseDown={keep} onClick={() => onPick({ fill: a, grad: { to: b, angle } })}
            className="h-7 w-7 rounded ring-1 ring-line/60 hover:ring-accent" style={{ background: `linear-gradient(${angle}deg, ${a}, ${b})` }} />
        ))}
      </div>
    </div>
  );
}

/** Quick Styles: ready-made looks (fill, outline, gradient, shadow) in seven colours, like PowerPoint's gallery. */
export interface QuickStyle { name: string; deco: BoxDeco; text?: string }
const QS_COLORS: [string, string][] = [['Black', '#000000'], ['Blue', '#4F81BD'], ['Red', '#C0504D'], ['Green', '#9BBB59'], ['Purple', '#8064A2'], ['Teal', '#4BACC6'], ['Orange', '#F79646']];
const clean = (d: BoxDeco): BoxDeco => ({ fill: undefined, grad: undefined, line: undefined, lineW: undefined, dash: undefined, clear: undefined, shadow: undefined, glow: undefined, ...d });
export const QUICK_STYLES: { group: string; rows: QuickStyle[][] }[] = [
  {
    group: 'Theme Styles',
    rows: [
      QS_COLORS.map(([n, c]) => ({ name: `Coloured outline – ${n}`, deco: clean({ fill: '#FFFFFF', line: c, lineW: 2 }), text: '#000000' })),
      QS_COLORS.map(([n, c]) => ({ name: `Coloured fill – ${n}`, deco: clean({ fill: c, line: shade(c, -0.5), lineW: 2 }), text: '#FFFFFF' })),
      QS_COLORS.map(([n, c]) => ({ name: `Colour fill, white outline – ${n}`, deco: clean({ fill: c, line: '#FFFFFF', lineW: 2.5, shadow: 'b' }), text: '#FFFFFF' })),
      QS_COLORS.map(([n, c]) => ({ name: `Light gradient – ${n}`, deco: clean({ fill: shade(c, 0.75), grad: { to: shade(c, 0.5), angle: 180 }, line: shade(c, 0.2), lineW: 1 }), text: '#000000' })),
      QS_COLORS.map(([n, c]) => ({ name: `Moderate gradient – ${n}`, deco: clean({ fill: shade(c, 0.35), grad: { to: shade(c, -0.15), angle: 180 }, shadow: 'b' }), text: '#FFFFFF' })),
      QS_COLORS.map(([n, c]) => ({ name: `Intense effect – ${n}`, deco: clean({ fill: shade(c, 0.15), grad: { to: shade(c, -0.4), angle: 180 }, line: shade(c, -0.5), lineW: 1, shadow: 'br' }), text: '#FFFFFF' })),
    ],
  },
  {
    group: 'Presets',
    rows: [
      QS_COLORS.map(([n, c]) => ({ name: `See-through – ${n}`, deco: clean({ fill: c, clear: 0.65 }), text: n === 'Black' ? '#FFFFFF' : c })),
      QS_COLORS.map(([n, c]) => ({ name: `See-through, outlined – ${n}`, deco: clean({ fill: c, clear: 0.7, line: c, lineW: 2 }), text: n === 'Black' ? '#FFFFFF' : c })),
      QS_COLORS.map(([n, c]) => ({ name: `Dark see-through – ${n}`, deco: clean({ fill: shade(c, -0.4), clear: 0.35 }), text: '#FFFFFF' })),
    ],
  },
];

export function QuickStylesPanel({ onPick }: { onPick: (s: QuickStyle) => void }) {
  return (
    <div className="p-2 w-[330px] max-w-[calc(100vw-24px)] space-y-2">
      {QUICK_STYLES.map((g) => (
        <section key={g.group}>
          <h4 className="text-xs font-semibold mb-1">{g.group}</h4>
          <div className="space-y-1.5">
            {g.rows.map((row, i) => (
              <div key={i} className="grid grid-cols-7 gap-1.5">
                {row.map((q) => (
                  <button key={q.name} type="button" title={q.name} aria-label={q.name} onMouseDown={keep} onClick={() => onPick(q)}
                    className="h-9 rounded-md grid place-items-center text-[11px] font-medium hover:scale-105 transition-transform"
                    style={{
                      background: q.deco.grad ? `linear-gradient(${q.deco.grad.angle}deg, ${q.deco.fill}, ${q.deco.grad.to})` : q.deco.fill,
                      opacity: 1, border: q.deco.line ? `${Math.min(3, q.deco.lineW ?? 1)}px solid ${q.deco.line}` : '1px solid transparent', color: q.text,
                      boxShadow: q.deco.shadow ? '0 2px 4px rgba(0,0,0,.45)' : undefined,
                      backgroundImage: q.deco.clear ? `linear-gradient(${hexA(q.deco.fill!, 1 - q.deco.clear)}, ${hexA(q.deco.fill!, 1 - q.deco.clear)}), repeating-conic-gradient(#bbb 0 25%, #fff 0 50%)` : undefined,
                      backgroundSize: q.deco.clear ? 'auto, 8px 8px' : undefined,
                    }}>Abc</button>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};
