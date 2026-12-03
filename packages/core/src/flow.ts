/**
 * Set-list flow checker: flags jarring key/tempo jumps between consecutive songs
 * and suggests a smoother key or a pivot chord.
 */
import { keyDistance, parseKey, transposeChord, transposeKey } from './music';

export interface FlowSong {
  key: string;
  tempo?: number;
}

export interface FlowAdvice {
  level: 'smooth' | 'ok' | 'rough';
  /** Short human message for the connector between songs. */
  message: string;
  /** Pivot chord(s) to bridge from song A into song B. */
  pivot?: string[];
  /** Alternative key for song B that flows better from song A (within ±2 semitones). */
  suggestKey?: string;
}

/** Circle-of-fifths distance (0..6) between two key tonics. */
function fifthsDistance(a: number, b: number): number {
  const posA = (a * 7) % 12;
  const posB = (b * 7) % 12;
  const d = Math.abs(posA - posB);
  return Math.min(d, 12 - d);
}

function majorTonic(key: string): number | null {
  const k = parseKey(key);
  if (!k) return null;
  return k.minor ? (k.tonic + 3) % 12 : k.tonic; // relative major
}

function keyScore(a: string, b: string): number {
  const ta = majorTonic(a);
  const tb = majorTonic(b);
  if (ta === null || tb === null) return 0;
  return fifthsDistance(ta, tb);
}

export function checkFlow(a: FlowSong, b: FlowSong): FlowAdvice {
  const dist = keyScore(a.key, b.key);
  const semis = keyDistance(a.key, b.key);
  const tempoJump = a.tempo && b.tempo ? Math.abs(a.tempo - b.tempo) : 0;

  const notes: string[] = [];
  let level: FlowAdvice['level'] = dist === 0 ? 'smooth' : dist <= 1 ? 'smooth' : dist <= 2 ? 'ok' : 'rough';
  if (semis === 1 || semis === 2) {
    // Stepping up a half/whole step is a classic, intentional lift.
    level = level === 'rough' ? 'ok' : level;
    notes.push(`Lift up ${semis === 1 ? 'a half' : 'a whole'} step`);
  }
  if (dist === 0) notes.push('Same key');
  else if (dist === 1) notes.push('Closely related keys');
  else if (dist === 2 && notes.length === 0) notes.push(`Keys a little apart (${a.key} → ${b.key})`);
  else if (level === 'rough') notes.push(`Big key jump (${a.key} → ${b.key})`);
  if (tempoJump >= 25) {
    notes.push(`Tempo change ${a.tempo}→${b.tempo} BPM`);
    if (level === 'smooth') level = 'ok';
  }

  const advice: FlowAdvice = { level, message: notes.join(' · ') || 'Fine' };

  if (level !== 'smooth') {
    // Pivot: V chord of the new key leads naturally into it.
    const bk = parseKey(b.key);
    if (bk) {
      const five = transposeChord(b.key.replace(/m$/, ''), 7, b.key);
      advice.pivot = [`${five}`, `${five}sus4`];
    }
    // Suggest a nearby key (±2 semitones) for song B that is closer to song A.
    let best: { key: string; score: number } | undefined;
    for (const shift of [-2, -1, 1, 2]) {
      const cand = transposeKey(b.key, shift);
      const s = keyScore(a.key, cand);
      if (s < dist && (!best || s < best.score)) best = { key: cand, score: s };
    }
    if (best) advice.suggestKey = best.key;
  }
  return advice;
}
