/** Pitch detection (YIN) and note math for the tuner. */
import { noteName } from './music';

/**
 * YIN fundamental-frequency estimator. Returns Hz, or null when the signal is
 * too quiet / not periodic enough. Works well for guitar, bass, voice, ukulele.
 */
export function detectPitch(buf: Float32Array, sampleRate: number, threshold = 0.12): number | null {
  // Ignore silence.
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i]! * buf[i]!;
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.01) return null;

  const half = Math.floor(buf.length / 2);
  const minTau = Math.floor(sampleRate / 1400); // highest ~1400 Hz
  const maxTau = Math.min(half, Math.floor(sampleRate / 27)); // lowest ~27 Hz (5-string low B is 31 Hz)
  const d = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const diff = buf[i]! - buf[i + tau]!;
      sum += diff * diff;
    }
    d[tau] = sum;
  }
  // Cumulative mean normalized difference.
  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += d[tau]!;
    cmnd[tau] = running === 0 ? 1 : (d[tau]! * tau) / running;
  }
  let tau = -1;
  for (let t = minTau; t <= maxTau; t++) {
    if (cmnd[t]! < threshold) {
      while (t + 1 <= maxTau && cmnd[t + 1]! < cmnd[t]!) t++;
      tau = t;
      break;
    }
  }
  if (tau === -1) return null;
  // Parabolic interpolation for sub-sample accuracy.
  const x0 = tau > 1 ? cmnd[tau - 1]! : cmnd[tau]!;
  const x2 = tau + 1 <= maxTau ? cmnd[tau + 1]! : cmnd[tau]!;
  const denom = 2 * (2 * cmnd[tau]! - x2 - x0);
  const better = denom !== 0 ? tau + (x2 - x0) / denom : tau;
  return sampleRate / better;
}

export interface NoteReading {
  midi: number;
  name: string;
  octave: number;
  /** -50..+50 cents from the nearest note. */
  cents: number;
  frequency: number;
}

export function frequencyToNote(freq: number, a4 = 440, preferFlats = false): NoteReading {
  const midiFloat = 69 + 12 * Math.log2(freq / a4);
  const midi = Math.round(midiFloat);
  return {
    midi,
    name: noteName(midi % 12, preferFlats),
    octave: Math.floor(midi / 12) - 1,
    cents: Math.round((midiFloat - midi) * 100),
    frequency: freq,
  };
}

export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

/** Parse "E2" / "F#3" / "Bb1" → midi number. */
export function noteToMidi(note: string): number {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Bad note ${note}`);
  const pcs: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  return (Number(m[2]) + 1) * 12 + pcs[m[1]!]!;
}

export interface Tuning {
  id: string;
  instrument: string;
  name: string;
  /** Strings low → high. */
  strings: string[];
}

export const TUNINGS: Tuning[] = [
  { id: 'chromatic', instrument: 'Chromatic', name: 'Any instrument / voice', strings: [] },
  { id: 'guitar-standard', instrument: 'Guitar', name: 'Standard (E A D G B E)', strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'guitar-dropd', instrument: 'Guitar', name: 'Drop D', strings: ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
  { id: 'guitar-halfdown', instrument: 'Guitar', name: 'Half-step down', strings: ['Eb2', 'Ab2', 'Db3', 'Gb3', 'Bb3', 'Eb4'] },
  { id: 'guitar-dadgad', instrument: 'Guitar', name: 'DADGAD', strings: ['D2', 'A2', 'D3', 'G3', 'A3', 'D4'] },
  { id: 'bass-4', instrument: 'Bass', name: '4-string (E A D G)', strings: ['E1', 'A1', 'D2', 'G2'] },
  { id: 'bass-5', instrument: 'Bass', name: '5-string (B E A D G)', strings: ['B0', 'E1', 'A1', 'D2', 'G2'] },
  { id: 'ukulele', instrument: 'Ukulele', name: 'Standard (G C E A)', strings: ['G4', 'C4', 'E4', 'A4'] },
  { id: 'violin', instrument: 'Violin', name: 'Standard (G D A E)', strings: ['G3', 'D4', 'A4', 'E5'] },
];

/** Closest string (by cents) for a detected frequency, in a given tuning. */
export function nearestString(tuning: Tuning, freq: number, a4 = 440): { index: number; cents: number } | null {
  if (!tuning.strings.length) return null;
  let best = { index: 0, cents: Infinity };
  tuning.strings.forEach((s, index) => {
    const cents = 1200 * Math.log2(freq / midiToFrequency(noteToMidi(s), a4));
    if (Math.abs(cents) < Math.abs(best.cents)) best = { index, cents };
  });
  return { index: best.index, cents: Math.round(best.cents) };
}
