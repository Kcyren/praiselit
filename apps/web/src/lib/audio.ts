/** Offline audio engine: metronome, worship pads, reference tones. Pure Web Audio, no files. */
import { midiToFrequency } from '@psalter/core';

let ctx: AudioContext | null = null;
export function audio(): AudioContext {
  // 'balanced': a slightly bigger buffer, so phones don't run short and crackle (the metronome is
  // scheduled ahead, so its timing stays exact).
  if (!ctx) ctx = new AudioContext({ latencyHint: 'balanced' });
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// ---------------- Metronome (look-ahead scheduler) ----------------

export interface MetronomeOptions {
  bpm: number;
  beatsPerBar: number;
  /** 8 for compound meters like 6/8 (click on eighth notes, accent dotted-quarter groups). */
  noteValue: 4 | 8;
  accent: boolean;
  volume: number;
  onBeat?: (beat: number) => void;
}

export class Metronome {
  private timer: number | null = null;
  private nextTime = 0;
  private beat = 0;
  private gain: GainNode | null = null;
  opts: MetronomeOptions;

  constructor(opts: MetronomeOptions) {
    this.opts = opts;
  }

  get running(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer !== null) return;
    const ac = audio();
    this.gain = ac.createGain();
    this.gain.connect(ac.destination);
    this.beat = 0;
    this.nextTime = ac.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.gain?.disconnect();
  }

  private schedule(): void {
    const ac = audio();
    const secondsPerBeat = 60 / this.opts.bpm / (this.opts.noteValue === 8 ? 2 : 1);
    while (this.nextTime < ac.currentTime + 0.12) {
      const beat = this.beat;
      const isDownbeat = beat === 0;
      const isGroup = this.opts.noteValue === 8 && beat % 3 === 0;
      this.click(this.nextTime, this.opts.accent && isDownbeat ? 'accent' : isGroup ? 'mid' : 'normal');
      const delay = Math.max(0, (this.nextTime - ac.currentTime) * 1000);
      window.setTimeout(() => this.opts.onBeat?.(beat), delay);
      this.nextTime += secondsPerBeat;
      this.beat = (this.beat + 1) % this.opts.beatsPerBar;
    }
  }

  private click(time: number, kind: 'accent' | 'mid' | 'normal'): void {
    const ac = audio();
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = 'square';
    osc.frequency.value = kind === 'accent' ? 1760 : kind === 'mid' ? 1320 : 990;
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(this.opts.volume * (kind === 'accent' ? 0.5 : 0.32), time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(env).connect(this.gain!);
    osc.start(time);
    osc.stop(time + 0.06);
  }
}

// ---------------- Reverb ----------------

// 2.8 s tail: sounds the same in a room, and is much lighter for phones (less crackle).
function impulse(ac: AudioContext, seconds = 2.8, decay = 2.5): AudioBuffer {
  const len = Math.floor(ac.sampleRate * seconds);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

// ---------------- Worship pad ----------------

/** Warm evolving pad: detuned saws + sine sub + slow filter sweep + long reverb. */
export class PadSynth {
  private out: GainNode | null = null;
  private voices: { stop: (t: number, fade?: number) => void }[] = [];
  /** Keys still fading out (at most one is kept, so quick key changes don't pile up and distort). */
  private fading: { stop: (t: number, fade?: number) => void }[] = [];
  private master: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  key: number | null = null;
  volume = 0.6;

  private ensure(): { ac: AudioContext; master: GainNode } {
    const ac = audio();
    if (!this.master) {
      this.master = ac.createGain();
      this.master.gain.value = this.volume;
      this.reverb = ac.createConvolver();
      this.reverb.buffer = impulse(ac);
      const wet = ac.createGain();
      wet.gain.value = 0.55;
      const dry = ac.createGain();
      dry.gain.value = 0.6;
      this.out = ac.createGain();
      this.out.connect(dry).connect(this.master);
      this.out.connect(this.reverb).connect(wet).connect(this.master);
      // Limiter: catches peaks (two keys crossfading, reverb build-up) before they crackle.
      const limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 8;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.3;
      this.master.connect(limiter).connect(ac.destination);
    }
    return { ac, master: this.master };
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, audio().currentTime, 0.1);
  }

  /** Play a pad on `pitchClass` (0 = C … 11 = B); crossfades from the previous key. */
  play(pitchClass: number, minor = false): void {
    const { ac } = this.ensure();
    const now = ac.currentTime;
    // Crossfade: the old key fades out over 3 s. Anything older than that is faded quickly.
    this.fading.forEach((v) => v.stop(now, 0.25));
    this.voices.forEach((v) => v.stop(now));
    this.fading = this.voices;
    this.voices = [];
    this.key = pitchClass;

    const root = 48 + pitchClass; // C3..B3
    const notes = [root - 12, root, root + 7, root + 12, root + (minor ? 15 : 16)];
    const voiceGain = ac.createGain();
    voiceGain.gain.setValueAtTime(0, now);
    // Peak 0.55, so the old and new key together stay below clipping.
    voiceGain.gain.linearRampToValueAtTime(0.55, now + 3.5);

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 450;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start(now);

    const oscs: OscillatorNode[] = [lfo];
    notes.forEach((m, i) => {
      const f = midiToFrequency(m);
      const layers = i === 0 ? [{ type: 'sine' as OscillatorType, detune: 0, g: 0.35 }] : [
        { type: 'sawtooth' as OscillatorType, detune: -7, g: 0.05 },
        { type: 'sawtooth' as OscillatorType, detune: 7, g: 0.05 },
        { type: 'triangle' as OscillatorType, detune: 0, g: 0.08 },
      ];
      for (const l of layers) {
        const o = ac.createOscillator();
        o.type = l.type;
        o.frequency.value = f;
        o.detune.value = l.detune;
        const g = ac.createGain();
        g.gain.value = l.g;
        o.connect(g).connect(filter);
        o.start(now);
        oscs.push(o);
      }
    });
    filter.connect(voiceGain).connect(this.out!);

    let stopped = false;
    this.voices.push({
      stop: (t: number, fade = 3) => {
        const g = voiceGain.gain as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
        // Hold the level it really has right now (even mid fade-in), so the fade-out starts without a jump.
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
        else {
          g.cancelScheduledValues(t);
          g.setValueAtTime(g.value, t);
        }
        g.linearRampToValueAtTime(0, t + fade);
        oscs.forEach((o) => {
          try {
            o.stop(t + fade + 0.1);
          } catch {
            /* already stopped */
          }
        });
        if (!stopped) {
          stopped = true;
          // Free the nodes once silent.
          setTimeout(() => {
            try {
              filter.disconnect();
              voiceGain.disconnect();
            } catch {
              /* ignore */
            }
          }, (fade + 0.3) * 1000);
        }
      },
    });
  }

  stop(): void {
    const ac = audio();
    this.fading.forEach((v) => v.stop(ac.currentTime, 0.25));
    this.voices.forEach((v) => v.stop(ac.currentTime));
    this.fading = this.voices;
    this.voices = [];
    this.key = null;
  }
}

// ---------------- Reference tones (pitch pipe, tuner strings, drums) ----------------

export function playTone(freq: number, seconds = 2, type: OscillatorType = 'triangle', volume = 0.35): () => void {
  const ac = audio();
  const o = ac.createOscillator();
  const g = ac.createGain();
  const now = ac.currentTime;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(volume, now + 0.02);
  g.gain.setValueAtTime(volume, now + seconds - 0.3);
  g.gain.linearRampToValueAtTime(0, now + seconds);
  o.connect(g).connect(ac.destination);
  o.start(now);
  o.stop(now + seconds + 0.05);
  return () => {
    try {
      g.gain.cancelScheduledValues(ac.currentTime);
      g.gain.setTargetAtTime(0, ac.currentTime, 0.03);
      o.stop(ac.currentTime + 0.1);
    } catch {
      /* already stopped */
    }
  };
}
