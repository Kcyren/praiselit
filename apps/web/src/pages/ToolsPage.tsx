import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Play, Square, Minus, Plus, Volume2, Hand, Gauge, Timer, Waves, Music2 } from 'lucide-react';
import { Tuner } from '../components/Tuner';
import { Tip } from '../components/Tip';
import { midiToFrequency, noteName } from '@psalter/core';
import { Metronome, PadSynth, playTone } from '../lib/audio';
import { PageHeader, Segmented } from '../components/ui';
import { useWakeLock } from '../lib/hooks';

type Tab = 'tuner' | 'metronome' | 'pads' | 'pipe';

export function ToolsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) ?? (params.get('bpm') ? 'metronome' : 'tuner');
  const setTab = (t: Tab) => setParams((p) => { const n = new URLSearchParams(p); n.set('tab', t); return n; }, { replace: true });

  return (
    <div className="max-w-3xl mx-auto pb-10">
      <PageHeader title="Studio" subtitle="Your band room: tune, keep time and set the atmosphere. Works offline." />
      <div className="px-4 md:px-8">
        <div className="mb-6">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'tuner', label: <span className="flex items-center gap-1.5"><Gauge size={15} />Tuner</span> },
              { value: 'metronome', label: <span className="flex items-center gap-1.5"><Timer size={15} />Metronome</span> },
              { value: 'pads', label: <span className="flex items-center gap-1.5"><Waves size={15} />Pads</span> },
              { value: 'pipe', label: <span className="flex items-center gap-1.5"><Music2 size={15} />Pitch pipe</span> },
            ]}
          />
        </div>
        {tab === 'tuner' && <Tuner />}
        {tab === 'metronome' && <MetronomeTool initialBpm={Number(params.get('bpm')) || 72} initialSig={params.get('sig') ?? '4/4'} />}
        {tab === 'pads' && <Pads />}
        {tab === 'pipe' && <PitchPipe />}
      </div>
    </div>
  );
}

// ======================= Metronome =======================

const SIGS: Record<string, { beats: number; note: 4 | 8 }> = {
  '2/4': { beats: 2, note: 4 }, '3/4': { beats: 3, note: 4 }, '4/4': { beats: 4, note: 4 },
  '6/8': { beats: 6, note: 8 }, '9/8': { beats: 9, note: 8 }, '12/8': { beats: 12, note: 8 },
};

function MetronomeTool({ initialBpm, initialSig }: { initialBpm: number; initialSig: string }) {
  const [bpm, setBpm] = useState(Math.min(240, Math.max(30, initialBpm)));
  const [sig, setSig] = useState(SIGS[initialSig] ? initialSig : '4/4');
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [accent, setAccent] = useState(true);
  const met = useRef<Metronome | null>(null);
  const taps = useRef<number[]>([]);
  useWakeLock(running);

  useEffect(() => {
    if (!met.current) met.current = new Metronome({ bpm, beatsPerBar: 4, noteValue: 4, accent, volume: 0.9, onBeat: setBeat });
    const s = SIGS[sig]!;
    Object.assign(met.current.opts, { bpm, beatsPerBar: s.beats, noteValue: s.note, accent });
  }, [bpm, sig, accent]);
  useEffect(() => () => met.current?.stop(), []);

  const toggle = () => {
    if (!met.current) return;
    if (met.current.running) {
      met.current.stop();
      setRunning(false);
      setBeat(-1);
    } else {
      met.current.start();
      setRunning(true);
    }
  };
  const tap = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    if (taps.current.length >= 2) {
      const gaps = taps.current.slice(1).map((t, i) => t - taps.current[i]!);
      setBpm(Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)));
    }
  };
  const beats = SIGS[sig]!.beats;

  return (
    <div className="space-y-4">
    <div className="card p-6 md:p-8 text-center space-y-6">
      <div className="flex justify-center gap-2.5 flex-wrap">
        {Array.from({ length: beats }, (_, i) => (
          <span key={i} className={`h-5 w-5 rounded-full transition-all duration-75 ${beat === i ? (i === 0 && accent ? 'bg-accent scale-125' : 'bg-ink scale-110') : 'bg-raised'}`} />
        ))}
      </div>
      <div>
        <div className="font-serif text-7xl font-semibold tabular-nums">{bpm}</div>
        <div className="text-muted text-sm">beats per minute</div>
      </div>
      <div className="flex items-center gap-3 max-w-md mx-auto">
        <button className="icon-btn bg-raised" onClick={() => setBpm((b) => Math.max(30, b - 1))} aria-label="Slower"><Minus size={18} /></button>
        <input type="range" min={30} max={240} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} className="flex-1 accent-[rgb(var(--accent))]" aria-label="Tempo" />
        <button className="icon-btn bg-raised" onClick={() => setBpm((b) => Math.min(240, b + 1))} aria-label="Faster"><Plus size={18} /></button>
      </div>
      <div className="flex justify-center flex-wrap gap-2">
        <Segmented size="sm" value={sig} onChange={setSig} options={Object.keys(SIGS).map((s) => ({ value: s, label: s }))} />
      </div>
      <div className="flex justify-center gap-3">
        <button className="btn-soft h-14 px-6" onClick={tap}><Hand size={18} /> Tap tempo</button>
        <button className={`h-14 px-10 btn ${running ? 'bg-danger text-white' : 'btn-primary'}`} onClick={toggle}>
          {running ? <><Square size={18} /> Stop</> : <><Play size={18} /> Start</>}
        </button>
      </div>
      <label className="flex items-center justify-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={accent} onChange={(e) => setAccent(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--accent))]" /> Accent beat 1
      </label>
    </div>
    <Tip id="metronome-how" title="Find the tempo fast">
      Don't know the BPM? Tap <b>Tap tempo</b> along with the song 4 or more times. Opening the metronome from a song's menu sets that song's tempo automatically.
    </Tip>
    </div>
  );
}

// ======================= Pads =======================

const pad = new PadSynth();

function Pads() {
  const [key, setKey] = useState<number | null>(pad.key);
  const [minor, setMinor] = useState(false);
  const [vol, setVol] = useState(pad.volume);
  const flats = [1, 3, 8, 10];

  return (
    <div className="space-y-5">
      <div className="card p-5 md:p-6">
        <p className="text-sm text-muted mb-4">A soft, continuous pad for prayer, altar calls and transitions between songs. Tap a key; tap another to crossfade.</p>
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
          {Array.from({ length: 12 }, (_, pc) => (
            <button
              key={pc}
              onClick={() => {
                if (key === pc) {
                  pad.stop();
                  setKey(null);
                } else {
                  pad.play(pc, minor);
                  setKey(pc);
                }
              }}
              className={`h-20 rounded-2xl font-serif text-2xl font-semibold transition relative overflow-hidden ${key === pc ? 'bg-accent text-accent-ink shadow-[0_0_30px_rgb(var(--accent)/0.45)]' : 'bg-raised hover:bg-line/60'}`}
            >
              {noteName(pc, flats.includes(pc))}{minor ? 'm' : ''}
              {key === pc && <span className="absolute inset-0 animate-pulse bg-white/10" />}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4 mt-5 flex-wrap">
          <Segmented size="sm" value={minor ? 'minor' : 'major'} onChange={(v) => { setMinor(v === 'minor'); if (key !== null) pad.play(key, v === 'minor'); }} options={[{ value: 'major', label: 'Major' }, { value: 'minor', label: 'Minor' }]} />
          <label className="flex items-center gap-3 flex-1 min-w-[180px]">
            <Volume2 size={18} className="text-muted" />
            <input type="range" min={0} max={1} step={0.01} value={vol} onChange={(e) => { setVol(Number(e.target.value)); pad.setVolume(Number(e.target.value)); }} className="flex-1 accent-[rgb(var(--accent))]" aria-label="Pad volume" />
          </label>
          {key !== null && <button className="btn-soft h-10" onClick={() => { pad.stop(); setKey(null); }}><Square size={16} /> Fade out</button>}
        </div>
      </div>
      <p className="text-xs text-muted px-1">Tip: the pad keeps playing while you browse other songs. Fade out when you're done.</p>
    </div>
  );
}

// ======================= Pitch pipe =======================

function PitchPipe() {
  const flats = [1, 3, 8, 10];
  const stopRef = useRef<(() => void) | null>(null);
  const [active, setActive] = useState<number | null>(null);
  return (
    <div className="card p-5 md:p-6">
      <p className="text-sm text-muted mb-4">Give singers their starting note without instruments. Great for a cappella moments, bonfires and cell groups.</p>
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {Array.from({ length: 12 }, (_, pc) => (
          <button
            key={pc}
            onClick={() => {
              stopRef.current?.();
              stopRef.current = playTone(midiToFrequency(60 + pc), 2.2, 'triangle', 0.45);
              setActive(pc);
              setTimeout(() => setActive((a) => (a === pc ? null : a)), 2200);
            }}
            className={`h-20 rounded-2xl font-serif text-2xl font-semibold transition ${active === pc ? 'bg-accent text-accent-ink scale-95' : 'bg-raised hover:bg-line/60'}`}
          >
            {noteName(pc, flats.includes(pc))}
          </button>
        ))}
      </div>
    </div>
  );
}
