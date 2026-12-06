import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, RotateCcw, Minus, Plus, Check, Drum, Sparkles } from 'lucide-react';
import { TUNINGS, detectPitch, frequencyToNote, midiToFrequency, noteToMidi, type Tuning } from '@psalter/core';
import { audio, playTone } from '../lib/audio';
import { useWakeLock } from '../lib/hooks';
import { Tip } from './Tip';

// ------------------------------------------------------------------ data

type Instrument = 'Guitar' | 'Bass' | 'Ukulele' | 'Violin' | 'Chromatic' | 'Drums';
const INSTRUMENTS: Instrument[] = ['Guitar', 'Bass', 'Ukulele', 'Violin', 'Chromatic', 'Drums'];

const DRUM_REFS = [
  { name: 'Kick', hz: 55 },
  { name: 'Floor tom', hz: 82 },
  { name: 'Rack tom 2', hz: 110 },
  { name: 'Rack tom 1', hz: 147 },
  { name: 'Snare', hz: 196 },
];

const IN_TUNE_CENTS = 4;
const HOLD_MS = 600; // must stay in tune this long to earn the ✓
const SILENCE_FADE_MS = 1500;

const label = (s: string) => s.replace(/-?\d+$/, '');
const octave = (s: string) => s.match(/-?\d+$/)?.[0] ?? '';

// ------------------------------------------------------------------ engine

interface Reading {
  freq: number;
  note: string;
  octave: number;
  /** cents relative to the target (string or nearest note) */
  cents: number;
  /** index of the target string, or -1 in chromatic mode */
  string: number;
}

type MicState = 'idle' | 'starting' | 'listening' | 'needs-tap' | 'denied';

function useTunerEngine(tuning: Tuning, a4: number, lockedString: number | null) {
  const [mic, setMic] = useState<MicState>('idle');
  const [reading, setReading] = useState<Reading | null>(null);
  const [level, setLevel] = useState(0);
  const [tuned, setTuned] = useState<Set<number>>(new Set());
  const stopRef = useRef<() => void>(() => {});
  const cfg = useRef({ tuning, a4, lockedString });
  cfg.current = { tuning, a4, lockedString };

  const start = useCallback(async () => {
    stopRef.current();
    setMic('starting');
    try {
      const ac = audio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const src = ac.createMediaStreamSource(stream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 8192;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);

      const recent: number[] = [];
      let candidate = -1;
      let candidateFrames = 0;
      let currentString = -1;
      let inTuneSince = 0;
      let lastHeard = 0;
      let smoothCents = 0;
      let raf = 0;
      let lastTick = 0;

      const loop = (t: number) => {
        raf = requestAnimationFrame(loop);
        if (t - lastTick < 45) return;
        lastTick = t;
        if (ac.state !== 'running') {
          setMic('needs-tap');
          return;
        }
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 4) sum += buf[i]! * buf[i]!;
        setLevel(Math.min(1, Math.sqrt(sum / (buf.length / 4)) * 8));

        const f = detectPitch(buf, ac.sampleRate);
        if (!f) {
          if (lastHeard && t - lastHeard > SILENCE_FADE_MS) {
            setReading(null);
            lastHeard = 0;
            recent.length = 0;
            inTuneSince = 0;
          }
          return;
        }
        lastHeard = t;
        recent.push(f);
        if (recent.length > 5) recent.shift();
        const freq = [...recent].sort((x, y) => x - y)[Math.floor(recent.length / 2)]!;
        const { tuning: tun, a4: ref, lockedString: lock } = cfg.current;

        let stringIdx = -1;
        let cents: number;
        if (tun.strings.length) {
          // Nearest string (by cents), with hysteresis so the target doesn't flicker between strings.
          const dist = tun.strings.map((s) => 1200 * Math.log2(freq / midiToFrequency(noteToMidi(s), ref)));
          const nearest = dist.reduce((best, d, i) => (Math.abs(d) < Math.abs(dist[best]!) ? i : best), 0);
          if (lock !== null) stringIdx = lock;
          else {
            if (nearest === candidate) candidateFrames++;
            else {
              candidate = nearest;
              candidateFrames = 1;
            }
            if (currentString === -1 || candidateFrames >= 3) currentString = nearest;
            stringIdx = currentString;
          }
          cents = dist[stringIdx]!;
        } else {
          cents = frequencyToNote(freq, ref).cents;
        }
        // Smooth the needle without lagging big changes.
        smoothCents = Math.abs(cents - smoothCents) > 30 ? cents : smoothCents * 0.6 + cents * 0.4;
        const n = frequencyToNote(freq, ref);
        setReading({ freq, note: n.name, octave: n.octave, cents: Math.round(smoothCents), string: stringIdx });

        if (stringIdx >= 0 && Math.abs(cents) <= IN_TUNE_CENTS) {
          if (!inTuneSince) inTuneSince = t;
          else if (t - inTuneSince > HOLD_MS) {
            setTuned((prev) => {
              if (prev.has(stringIdx)) return prev;
              navigator.vibrate?.(35);
              return new Set(prev).add(stringIdx);
            });
          }
        } else inTuneSince = 0;
      };
      raf = requestAnimationFrame(loop);
      stopRef.current = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((tr) => tr.stop());
        src.disconnect();
      };
      setMic(ac.state === 'running' ? 'listening' : 'needs-tap');
    } catch {
      setMic('denied');
    }
  }, []);

  const resume = useCallback(async () => {
    await audio().resume();
    setMic('listening');
  }, []);

  const stop = useCallback(() => {
    stopRef.current();
    stopRef.current = () => {};
    setMic('idle');
    setReading(null);
    setLevel(0);
  }, []);

  useEffect(() => () => stopRef.current(), []);
  return { mic, reading, level, tuned, setTuned, start, stop, resume };
}

// ------------------------------------------------------------------ UI

export function Tuner() {
  const [instrument, setInstrument] = useState<Instrument>(() => (localStorage.getItem('psalter-tuner-inst') as Instrument) ?? 'Guitar');
  const options = useMemo(() => TUNINGS.filter((t) => t.instrument === instrument), [instrument]);
  const [tuningId, setTuningId] = useState(() => localStorage.getItem('psalter-tuner-tuning') ?? 'guitar-standard');
  const tuning = options.find((t) => t.id === tuningId) ?? options[0] ?? TUNINGS[0]!;
  const [a4, setA4] = useState(440);
  const [locked, setLocked] = useState<number | null>(null);
  const engine = useTunerEngine(tuning, a4, locked);
  const { mic, reading, level, tuned, setTuned, start, stop, resume } = engine;
  useWakeLock(mic === 'listening');

  // Start listening as soon as the tuner opens (like a real clip-on tuner).
  useEffect(() => {
    if (instrument !== 'Drums') void start();
    else stop();
  }, [instrument]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    localStorage.setItem('psalter-tuner-inst', instrument);
    localStorage.setItem('psalter-tuner-tuning', tuning.id);
    setTuned(new Set());
    setLocked(null);
  }, [instrument, tuning.id, setTuned]);

  const cents = reading?.cents ?? 0;
  const inTune = !!reading && Math.abs(cents) <= IN_TUNE_CENTS;
  const allTuned = tuning.strings.length > 0 && tuned.size === tuning.strings.length;
  const target = reading && reading.string >= 0 ? tuning.strings[reading.string] : undefined;
  const status = !reading
    ? mic === 'listening' ? (tuning.strings.length ? 'Play any string' : 'Play a note') : ''
    : inTune ? 'In tune' : cents < 0 ? 'Tune up' : 'Tune down';

  return (
    <div className="space-y-4">
      {/* Instrument picker */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
        {INSTRUMENTS.map((i) => (
          <button key={i} onClick={() => setInstrument(i)} className={`chip h-10 px-4 ${instrument === i ? 'chip-on' : ''}`}>{i}</button>
        ))}
      </div>

      {instrument === 'Drums' ? (
        <DrumRefs a4={a4} />
      ) : (
        <div className={`card relative overflow-hidden transition-colors duration-300 ${inTune ? 'border-ok/70' : ''}`}>
          {/* glow */}
          <div className={`pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-64 rounded-full blur-3xl transition-colors duration-300 ${inTune ? 'bg-ok/25' : reading ? 'bg-accent/15' : 'bg-transparent'}`} />

          {/* Top bar: tuning + mode + mic */}
          <div className="relative flex flex-wrap items-center gap-2 p-3 sm:p-4">
            {options.length > 1 ? (
              <select className="h-9 rounded-lg bg-raised px-2 text-sm font-medium outline-none max-w-[55%] min-w-0" value={tuning.id} onChange={(e) => setTuningId(e.target.value)} aria-label="Tuning">
                {options.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            ) : (
              <span className="text-sm font-medium text-muted px-1">{tuning.name}</span>
            )}
            <div className="flex-1" />
            {tuning.strings.length > 0 && (
              <button
                onClick={() => setLocked(null)}
                className={`h-9 px-3 rounded-full text-sm font-semibold flex items-center gap-1.5 transition ${locked === null ? 'bg-accent text-accent-ink' : 'bg-raised text-muted'}`}
                title="Auto: the tuner detects which string you play"
              >
                <Sparkles size={14} /> Auto
              </button>
            )}
            <MicLevel state={mic} level={level} onToggle={() => (mic === 'listening' ? stop() : void start())} />
          </div>

          {/* Gauge + note */}
          <div className="relative px-4">
            <Gauge cents={reading ? cents : null} inTune={inTune} />
            <div className="-mt-[22%] sm:-mt-24 flex flex-col items-center relative">
              <div className={`h-28 w-28 sm:h-32 sm:w-32 rounded-full grid place-items-center border-4 transition-all duration-200 ${
                inTune ? 'border-ok bg-ok/15 scale-105' : reading ? 'border-accent bg-accent/10' : 'border-line bg-raised'}`}>
                <div className="flex items-start leading-none">
                  <span className={`font-serif font-semibold text-6xl sm:text-7xl ${inTune ? 'text-ok' : ''}`}>{target ? label(target) : reading?.note ?? '–'}</span>
                  {(target || reading) && <span className="text-lg text-muted mt-1 ml-0.5">{target ? octave(target) : reading?.octave}</span>}
                </div>
              </div>
              <div className={`mt-3 text-lg font-semibold flex items-center gap-1.5 ${inTune ? 'text-ok' : reading ? 'text-accent' : 'text-muted'}`}>
                {inTune && <Check size={20} />}
                {status}
                {reading && !inTune && <span>{cents < 0 ? '↑' : '↓'}</span>}
              </div>
              <div className="text-sm text-muted font-mono h-5">
                {reading ? `${cents > 0 ? '+' : ''}${cents} cents · ${reading.freq.toFixed(1)} Hz` : ''}
              </div>
            </div>
          </div>

          {/* Headstock */}
          {tuning.strings.length > 0 && (
            <Headstock
              tuning={tuning}
              active={reading?.string ?? -1}
              inTune={inTune}
              tuned={tuned}
              locked={locked}
              onPeg={(i) => {
                setLocked(i);
                playTone(midiToFrequency(noteToMidi(tuning.strings[i]!), a4), 2.2);
              }}
            />
          )}

          {allTuned && (
            <div className="mx-4 mb-4 rounded-xl bg-ok/15 text-ok text-center py-3 font-semibold flex items-center justify-center gap-2">
              <Check size={18} /> All strings in tune. Ready to worship!
            </div>
          )}

          {/* Mic states */}
          {mic === 'needs-tap' && (
            <button onClick={resume} className="absolute inset-0 z-10 bg-bg/80 backdrop-blur-sm grid place-items-center">
              <span className="btn-primary h-14 px-8 text-base"><Mic size={20} /> Tap to start listening</span>
            </button>
          )}
          {mic === 'denied' && (
            <div className="absolute inset-0 z-10 glass-sm grid place-items-center p-6 text-center">
              <div className="space-y-3 max-w-xs">
                <MicOff className="mx-auto text-danger" size={32} />
                <p className="font-semibold">Microphone is blocked</p>
                <p className="text-sm text-muted">Allow microphone access for this site in your browser settings, then try again. You can still tap a string to hear its note.</p>
                <button className="btn-primary" onClick={() => void start()}><Mic size={18} /> Try again</button>
              </div>
            </div>
          )}

          {/* Footer: calibration + reset */}
          <div className="relative flex items-center gap-2 px-4 pb-4 text-sm">
            <div className="flex items-center rounded-lg bg-raised h-9">
              <button className="h-9 w-8 grid place-items-center text-muted hover:text-ink" onClick={() => setA4((v) => Math.max(415, v - 1))} aria-label="Lower reference pitch"><Minus size={13} /></button>
              <span className="font-mono text-xs w-[4.5rem] text-center" title="Reference pitch">A4 = {a4} Hz</span>
              <button className="h-9 w-8 grid place-items-center text-muted hover:text-ink" onClick={() => setA4((v) => Math.min(466, v + 1))} aria-label="Raise reference pitch"><Plus size={13} /></button>
            </div>
            <div className="flex-1" />
            {tuned.size > 0 && (
              <button className="h-9 px-3 rounded-lg text-muted hover:text-ink flex items-center gap-1.5" onClick={() => setTuned(new Set())}>
                <RotateCcw size={14} /> Reset
              </button>
            )}
          </div>
        </div>
      )}

      {instrument !== 'Drums' && (
        <Tip id="tuner-how" title="How to tune">
          Pluck <b>one string at a time</b> and let it ring. The tuner finds the string by itself (<b>Auto</b>) and shows
          <b> Tune up ↑</b> or <b>Tune down ↓</b>. When the circle turns <span className="text-ok font-semibold">green</span>, the string gets a ✓.
          Tap a peg to lock onto one string and hear its note.
        </Tip>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function MicLevel({ state, level, onToggle }: { state: MicState; level: number; onToggle: () => void }) {
  const on = state === 'listening';
  return (
    <button onClick={onToggle} className={`h-9 pl-2.5 pr-3 rounded-full flex items-center gap-2 text-sm font-medium transition ${on ? 'bg-ok/15 text-ok' : 'bg-raised text-muted'}`}
      aria-label={on ? 'Stop listening' : 'Start listening'} title={on ? 'Listening… tap to stop' : 'Start listening'}>
      {on ? <Mic size={15} /> : <MicOff size={15} />}
      <span className="flex items-end gap-[2px] h-3.5" aria-hidden>
        {[0.15, 0.35, 0.55, 0.75].map((th, i) => (
          <span key={i} className={`w-[3px] rounded-full transition-all duration-100 ${on && level > th ? 'bg-ok' : 'bg-line'}`} style={{ height: `${40 + i * 20}%` }} />
        ))}
      </span>
      <span className="hidden sm:inline">{on ? 'Listening' : state === 'starting' ? '…' : 'Off'}</span>
    </button>
  );
}

const CX = 160, CY = 170, R = 135, SPAN = 70; // degrees each side
const polar = (deg: number, r = R) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [CX + Math.cos(a) * r, CY + Math.sin(a) * r] as const;
};
const arc = (from: number, to: number, r = R) => {
  const [x1, y1] = polar(from, r), [x2, y2] = polar(to, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
};
const centsDeg = (c: number) => (Math.max(-50, Math.min(50, c)) / 50) * SPAN;

function Gauge({ cents, inTune }: { cents: number | null; inTune: boolean }) {
  const deg = cents === null ? 0 : centsDeg(cents);
  const zone = (a: number, b: number, cls: string) => <path d={arc(centsDeg(a), centsDeg(b))} className={cls} strokeWidth={10} fill="none" strokeLinecap="butt" />;
  return (
    <svg viewBox="0 0 320 180" className="w-full max-w-md mx-auto block" aria-hidden>
      <path d={arc(-SPAN, SPAN)} className="stroke-raised" strokeWidth={10} fill="none" strokeLinecap="round" />
      {zone(-50, -20, 'stroke-danger/35')}
      {zone(-20, -IN_TUNE_CENTS, 'stroke-praise/45')}
      {zone(-IN_TUNE_CENTS, IN_TUNE_CENTS, 'stroke-ok')}
      {zone(IN_TUNE_CENTS, 20, 'stroke-praise/45')}
      {zone(20, 50, 'stroke-danger/35')}
      {Array.from({ length: 21 }, (_, i) => {
        const c = -50 + i * 5;
        const big = c % 25 === 0;
        const [x1, y1] = polar(centsDeg(c), R - 14);
        const [x2, y2] = polar(centsDeg(c), R - (big ? 26 : 20));
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={c === 0 ? 'stroke-ok' : 'stroke-muted/50'} strokeWidth={big ? 2.5 : 1.5} strokeLinecap="round" />;
      })}
      <text x={polar(-SPAN - 8, R - 2)[0]} y={polar(-SPAN, R)[1] + 18} className="fill-muted text-[0.9375rem] font-semibold" textAnchor="middle">♭</text>
      <text x={polar(SPAN + 8, R - 2)[0]} y={polar(SPAN, R)[1] + 18} className="fill-muted text-[0.9375rem] font-semibold" textAnchor="middle">♯</text>
      {/* needle */}
      <g style={{ transform: `rotate(${deg}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: 'transform 140ms cubic-bezier(.2,.8,.2,1)' }}>
        <line x1={CX} y1={CY - 40} x2={CX} y2={CY - R + 2} className={cents === null ? 'stroke-line' : inTune ? 'stroke-ok' : 'stroke-accent'} strokeWidth={3.5} strokeLinecap="round" />
        <circle cx={CX} cy={CY - R} r={9} className={cents === null ? 'fill-line' : inTune ? 'fill-ok' : 'fill-accent'} />
        {cents !== null && <circle cx={CX} cy={CY - R} r={15} className={inTune ? 'fill-ok/25' : 'fill-accent/20'} />}
      </g>
    </svg>
  );
}

/** Guitar-style headstock with tappable tuning pegs (3+3, 2+2, 2+3…). */
function Headstock({ tuning, active, inTune, tuned, locked, onPeg }: {
  tuning: Tuning; active: number; inTune: boolean; tuned: Set<number>; locked: number | null; onPeg: (i: number) => void;
}) {
  const n = tuning.strings.length;
  const leftCount = Math.ceil(n / 2);
  // Like a real 3+3 headstock: left column top→bottom D A E (lowest string nearest the nut),
  // right column top→bottom G B e (highest string nearest the nut).
  const left = Array.from({ length: leftCount }, (_, k) => leftCount - 1 - k);
  const rightTopDown = Array.from({ length: n - leftCount }, (_, k) => leftCount + k);
  const rows = Math.max(left.length, rightTopDown.length);
  const rowH = 58;
  const H = rows * rowH + 40;
  const W = 300;
  const headL = 105, headR = 195;
  const nutY = H - 8;
  const pegY = (row: number, count: number) => 28 + (rows - count) * rowH + row * rowH;

  const Peg = ({ i, x, y, side }: { i: number; x: number; y: number; side: 'l' | 'r' }) => {
    const isActive = i === active;
    const isTuned = tuned.has(i);
    const isLocked = locked === i;
    const cls = isActive && inTune ? 'bg-ok text-black border-ok shadow-[0_0_24px_rgb(var(--ok)/0.6)]'
      : isActive ? 'bg-accent text-accent-ink border-accent shadow-[0_0_24px_rgb(var(--accent)/0.55)]'
        : isTuned ? 'bg-ok/15 text-ok border-ok/60'
          : 'bg-surface text-ink border-line';
    return (
      <button
        onClick={() => onPeg(i)}
        className={`absolute -translate-x-1/2 -translate-y-1/2 h-12 w-12 rounded-full border-2 font-bold text-lg transition-all duration-150 active:scale-90 ${cls} ${isLocked ? 'ring-4 ring-accent/40' : ''}`}
        style={{ left: `${(x / W) * 100}%`, top: y }}
        aria-label={`String ${tuning.strings[i]}${isTuned ? ', in tune' : ''}. Tap to lock and hear the note`}
      >
        {label(tuning.strings[i]!)}
        {isTuned && (
          <span className={`absolute -top-1 ${side === 'l' ? '-left-1' : '-right-1'} h-5 w-5 rounded-full bg-ok text-black grid place-items-center`}>
            <Check size={12} strokeWidth={3} />
          </span>
        )}
      </button>
    );
  };

  const postX = (i: number) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return headL + 18 + t * (headR - headL - 36);
  };

  return (
    <div className="relative mx-auto mt-2 mb-3" style={{ width: '100%', maxWidth: 340, height: H }}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" preserveAspectRatio="none" aria-hidden>
        {/* headstock body */}
        <path d={`M ${headL + 6} 10 Q ${W / 2} -2 ${headR - 6} 10 L ${headR + 6} ${nutY} L ${headL - 6} ${nutY} Z`} className="fill-raised stroke-line" strokeWidth={1.5} />
        <rect x={headL - 8} y={nutY - 4} width={headR - headL + 16} height={8} rx={3} className="fill-ink/80" />
        {/* strings: peg post → down past the nut */}
        {[...left.map((i, row) => ({ i, y: pegY(row, left.length), side: 'l' as const })), ...rightTopDown.map((i, row) => ({ i, y: pegY(row, rightTopDown.length), side: 'r' as const }))].map(({ i, y, side }) => {
          const px = side === 'l' ? headL + 12 : headR - 12;
          const isA = i === active;
          return (
            <g key={i}>
              <circle cx={px} cy={y} r={4} className="fill-muted/60" />
              <path d={`M ${px} ${y} L ${postX(i)} ${nutY} L ${postX(i)} ${H}`} fill="none"
                className={isA ? (inTune ? 'stroke-ok' : 'stroke-accent') : 'stroke-muted/50'} strokeWidth={isA ? 2.6 : 1.2 + (n - i) * 0.25} />
              {/* peg shaft */}
              <line x1={side === 'l' ? headL - 6 : headR + 6} y1={y} x2={side === 'l' ? 52 : W - 52} y2={y} className="stroke-line" strokeWidth={5} strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      {left.map((i, row) => <Peg key={i} i={i} x={34} y={pegY(row, left.length)} side="l" />)}
      {rightTopDown.map((i, row) => <Peg key={i} i={i} x={W - 34} y={pegY(row, rightTopDown.length)} side="r" />)}
    </div>
  );
}

function DrumRefs({ a4 }: { a4: number }) {
  return (
    <div className="card p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 icon-tile shrink-0"><Drum size={20} /></div>
        <p className="text-sm text-muted">Drums aren't tuned to exact notes, but a reference tone helps you match each drum by ear. Tap a tone, then tighten or loosen the head until the drum's ring blends with it.</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {DRUM_REFS.map((d) => {
          const nn = frequencyToNote(d.hz, a4);
          return (
            <button key={d.name} className="btn-soft h-16 flex-col gap-0" onClick={() => playTone(d.hz, 2.5, 'sine', 0.6)}>
              <span className="font-semibold">{d.name}</span>
              <span className="text-xs text-muted font-mono">{nn.name}{nn.octave} · {d.hz} Hz</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
