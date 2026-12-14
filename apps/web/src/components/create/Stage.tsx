import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { useEditor } from '../../lib/create/store';
import { assetListeners, hitTest, renderFrame } from '../../lib/create/render';
import { sceneAt, type Layer } from '../../lib/create/model';

type Drag =
  | { kind: 'move'; id: string; dx: number; dy: number }
  | { kind: 'resize'; id: string; sx: number; sy: number; start: Layer }
  | { kind: 'rotate'; id: string };

const SNAP = 8; // screen pixels

/** The page being edited: the live drawing plus selection handles on top. */
export function Stage({ zoom, onEditText }: { zoom: number; onEditText: () => void }) {
  const project = useEditor((s) => s.project)!;
  const time = useEditor((s) => s.time);
  const sel = useEditor((s) => s.sel);
  const playing = useEditor((s) => s.playing);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [tick, setTick] = useState(0);

  const dw = Math.round(project.w * zoom), dh = Math.round(project.h * zoom);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = Math.min(1, zoom * dpr);

  useEffect(() => {
    const f = () => setTick((n) => n + 1);
    assetListeners.add(f);
    return () => void assetListeners.delete(f);
  }, []);

  // Draw: every frame while playing, otherwise whenever something changes.
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.width = Math.round(project.w * scale);
    c.height = Math.round(project.h * scale);
  }, [project.w, project.h, scale]);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const draw = () => renderFrame(ctx, useEditor.getState().project!, useEditor.getState().time, { scale, loopScale: playing ? 0.75 : 1 });
    if (!playing) {
      draw();
      return;
    }
    let raf = 0;
    const loop = () => {
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // While playing, the loop reads the time itself: depending on it here would restart (and starve) the loop every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, playing ? -1 : time, playing, scale, tick]);

  const { index, local } = sceneAt(project, time);
  const scene = project.scenes[index]!;
  const selLayer = scene.layers.find((l) => l.id === sel);
  const showSel = selLayer && !playing && local >= selLayer.start && local <= selLayer.end && !selLayer.hidden;

  const toProject = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * project.w, y: ((e.clientY - r.top) / r.height) * project.h };
  };

  const snapTargets = (id: string) => {
    const xs = [0, project.w / 2, project.w], ys = [0, project.h / 2, project.h];
    for (const l of scene.layers) if (l.id !== id && !l.hidden) {
      xs.push(l.x, l.x - l.w / 2, l.x + l.w / 2);
      ys.push(l.y, l.y - l.h / 2, l.y + l.h / 2);
    }
    return { xs, ys };
  };

  const down = (e: React.PointerEvent) => {
    if (playing || e.button !== 0) return;
    const pt = toProject(e);
    const hit = hitTest(scene, local, pt.x, pt.y);
    const st = useEditor.getState();
    if (!hit) {
      st.select(null);
      return;
    }
    st.select(hit.id);
    if (hit.locked) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { kind: 'move', id: hit.id, dx: pt.x - hit.x, dy: pt.y - hit.y };
  };
  const startHandle = (e: React.PointerEvent, d: Drag) => {
    e.stopPropagation();
    if (selLayer?.locked) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = d;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const st = useEditor.getState();
    const l = st.project!.scenes.flatMap((s) => s.layers).find((x) => x.id === d.id);
    if (!l) return;
    const pt = toProject(e);
    if (d.kind === 'move') {
      let x = pt.x - d.dx, y = pt.y - d.dy;
      const { xs, ys } = snapTargets(l.id), tol = SNAP / zoom, gx: number[] = [], gy: number[] = [];
      if (!e.altKey) {
        for (const [edge, off] of [[0, 0], [-l.w / 2, -l.w / 2], [l.w / 2, l.w / 2]] as const) {
          const hitX = xs.find((t) => Math.abs(x + edge - t) < tol);
          if (hitX !== undefined && !gx.length) { x = hitX - off; gx.push(hitX); }
        }
        for (const [edge, off] of [[0, 0], [-l.h / 2, -l.h / 2], [l.h / 2, l.h / 2]] as const) {
          const hitY = ys.find((t) => Math.abs(y + edge - t) < tol);
          if (hitY !== undefined && !gy.length) { y = hitY - off; gy.push(hitY); }
        }
      }
      setGuides({ x: gx, y: gy });
      st.patchLayer(l.id, { x: Math.round(x), y: Math.round(y) }, 'move');
    } else if (d.kind === 'rotate') {
      let deg = (Math.atan2(pt.y - l.y, pt.x - l.x) * 180) / Math.PI + 90;
      deg = ((deg % 360) + 360) % 360;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      else for (const s of [0, 90, 180, 270, 360]) if (Math.abs(deg - s) < 4) deg = s % 360;
      st.patchLayer(l.id, { rotation: Math.round(deg * 10) / 10 }, 'rotate');
    } else {
      const s0 = d.start, a = (s0.rotation * Math.PI) / 180;
      const vx = pt.x - s0.x, vy = pt.y - s0.y;
      const lx = vx * Math.cos(-a) - vy * Math.sin(-a), ly = vx * Math.sin(-a) + vy * Math.cos(-a);
      let w = s0.w, h = s0.h, cx = 0, cy = 0;
      const patch: Partial<Layer> = {};
      if (d.sx && d.sy) {
        // Corner: scale evenly, the opposite corner stays put.
        const ox = (-d.sx * s0.w) / 2, oy = (-d.sy * s0.h) / 2, d0x = d.sx * s0.w, d0y = d.sy * s0.h;
        const f = Math.max(0.05, ((lx - ox) * d0x + (ly - oy) * d0y) / (d0x * d0x + d0y * d0y));
        w = s0.w * f;
        h = s0.h * f;
        cx = ox + (d0x * f) / 2;
        cy = oy + (d0y * f) / 2;
        if (s0.kind === 'text') (patch as Partial<Layer & { size: number }>).size = Math.max(4, Math.round(s0.size * f));
        if (s0.kind === 'shape') Object.assign(patch, { strokeWidth: s0.strokeWidth * f });
      } else if (d.sx) {
        const ox = (-d.sx * s0.w) / 2;
        w = Math.max(10, d.sx * (lx - ox));
        cx = ox + (d.sx * w) / 2;
      } else {
        const oy = (-d.sy * s0.h) / 2;
        h = Math.max(4, d.sy * (ly - oy));
        cy = oy + (d.sy * h) / 2;
      }
      const wx = s0.x + cx * Math.cos(a) - cy * Math.sin(a), wy = s0.y + cx * Math.sin(a) + cy * Math.cos(a);
      Object.assign(patch, { w: Math.round(w), x: Math.round(wx), y: Math.round(wy) });
      if (s0.kind !== 'text' || d.sy) Object.assign(patch, { h: Math.round(h) });
      st.patchLayer(l.id, patch, 'resize');
    }
  };
  const up = () => {
    drag.current = null;
    setGuides({ x: [], y: [] });
  };

  const handles: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];
  return (
    <div className="relative shadow-2xl" style={{ width: dw, height: dh }}>
      <div className="absolute inset-0" style={{ background: 'repeating-conic-gradient(#d4d4d8 0% 25%, #f4f4f5 0% 50%) 50% / 20px 20px' }} />
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" />
      <div
        className="absolute inset-0 touch-none"
        style={{ cursor: playing ? 'default' : 'default' }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={(e) => {
          const pt = toProject(e);
          const hit = hitTest(scene, local, pt.x, pt.y);
          if (hit?.kind === 'text') onEditText();
        }}
      >
        {guides.x.map((x, i) => <div key={`x${i}`} className="absolute top-0 bottom-0 w-px bg-[#FF2E97] pointer-events-none" style={{ left: x * zoom }} />)}
        {guides.y.map((y, i) => <div key={`y${i}`} className="absolute left-0 right-0 h-px bg-[#FF2E97] pointer-events-none" style={{ top: y * zoom }} />)}
        {showSel && selLayer && (
          <div
            className="absolute pointer-events-none"
            style={{ left: (selLayer.x - selLayer.w / 2) * zoom, top: (selLayer.y - selLayer.h / 2) * zoom, width: selLayer.w * zoom, height: Math.max(2, selLayer.h * zoom), transform: `rotate(${selLayer.rotation}deg)` }}
          >
            <div className={`absolute inset-0 border-2 ${selLayer.locked ? 'border-dashed border-[#F59E0B]' : 'border-[#7B5CFF]'}`} />
            {!selLayer.locked && (
              <>
                {handles.map(([sx, sy]) => (
                  <div
                    key={`${sx},${sy}`}
                    onPointerDown={(e) => startHandle(e, { kind: 'resize', id: selLayer.id, sx, sy, start: selLayer })}
                    className={`absolute pointer-events-auto bg-white border border-[#7B5CFF] shadow ${sx && sy ? 'h-3.5 w-3.5 rounded-full' : sx ? 'h-6 w-2 rounded-full' : 'h-2 w-6 rounded-full'}`}
                    style={{ left: `${50 + sx * 50}%`, top: `${50 + sy * 50}%`, transform: 'translate(-50%,-50%)', cursor: sx && sy ? (sx === sy ? 'nwse-resize' : 'nesw-resize') : sx ? 'ew-resize' : 'ns-resize' }}
                  />
                ))}
                <button
                  aria-label="Rotate"
                  onPointerDown={(e) => startHandle(e, { kind: 'rotate', id: selLayer.id })}
                  className="absolute pointer-events-auto left-1/2 -translate-x-1/2 h-7 w-7 rounded-full bg-white text-[#7B5CFF] shadow grid place-items-center cursor-grab"
                  style={{ top: `calc(100% + 14px)` }}
                >
                  <RotateCw size={14} />
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
