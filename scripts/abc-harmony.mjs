// Chords from four-part (SATB) hymn harmony written in ABC notation.
// 1) Parse each voice's notes with exact start times. 2) For every beat, weigh the pitch classes that
// sound (bass counts extra) and pick the best-fitting diatonic triad/seventh. 3) Attach chord changes
// to the lyric syllables that start on those beats.

const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLAT_ORDER = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
const MAJOR_SIG = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
const NAME_PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11, Cb: 11 };
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Key field ("Bb", "Gm", "Dmix", "Ador") → { tonic pc of the major scale used for the signature, sig count, minor? } */
export function parseKeyField(k) {
  const m = /^\s*([A-G])([#b]?)\s*(m(?!ix|aj)|min|minor|aeo|dor|mix|lyd|phr|loc|maj|major)?/i.exec(k ?? 'C');
  if (!m) return { sig: 0, tonic: 0, minor: false, flats: false };
  const root = m[1].toUpperCase() + (m[2] ?? '');
  const mode = (m[3] ?? '').toLowerCase();
  const rootPc = NAME_PC[root] ?? 0;
  // Semitone offset from the mode's root to its relative major tonic.
  const toMajor = { m: 3, min: 3, minor: 3, aeo: 3, dor: -2, mix: 5, lyd: -5, phr: -4, loc: 1 }[mode] ?? 0;
  const majorPc = (((rootPc + toMajor) % 12) + 12) % 12;
  const majorName = Object.keys(MAJOR_SIG).find((n) => NAME_PC[n] === majorPc && Math.abs(MAJOR_SIG[n]) <= 6) ?? 'C';
  const sig = MAJOR_SIG[majorName];
  return { sig, tonic: majorPc, minor: ['m', 'min', 'minor', 'aeo'].includes(mode), flats: sig < 0, rootPc };
}

function keyAccidentals(sig) {
  const acc = {};
  if (sig > 0) SHARP_ORDER.slice(0, sig).forEach((l) => (acc[l] = 1));
  if (sig < 0) FLAT_ORDER.slice(0, -sig).forEach((l) => (acc[l] = -1));
  return acc;
}

function parseLen(s) {
  if (!s) return 1;
  const m = /^(\d*)(\/*)(\d*)$/.exec(s);
  if (!m) return 1;
  const num = m[1] ? Number(m[1]) : 1;
  const slashes = m[2].length;
  if (!slashes) return num;
  const den = m[3] ? Number(m[3]) : 2 ** slashes;
  return num / den;
}

/**
 * Parse one voice's music text into notes: { t, d, pc, midi, rest, tieCont, lyric } with times in whole notes.
 * state carries time, key accidentals and tie status across lines.
 */
export function parseVoiceLine(text, state) {
  const notes = [];
  let s = text
    .replace(/%.*$/, '')
    .replace(/![^!]*!/g, ' ')
    .replace(/"[^"]*"/g, ' ')
    .replace(/\{[^}]*\}/g, ' ');
  let i = 0;
  let barAcc = {};
  let tuplet = 0;
  let tupletRatio = 1;
  let broken = null; // pending '>' or '<' adjustment for next note
  while (i < s.length) {
    const ch = s[i];
    if (ch === '[' && /^\[[A-Za-z]:/.test(s.slice(i))) {
      const end = s.indexOf(']', i);
      const field = s.slice(i + 1, end);
      if (/^K:/.test(field)) state.acc = keyAccidentals(parseKeyField(field.slice(2)).sig);
      if (/^L:/.test(field)) state.L = parseLen(field.slice(2).trim().replace(/^1\//, '/')) || state.L;
      i = end + 1;
      continue;
    }
    if (ch === '|' || ch === ':' ) {
      barAcc = {};
      i++;
      while (i < s.length && /[|:\]\d]/.test(s[i])) i++;
      continue;
    }
    if (ch === '(' && /\d/.test(s[i + 1] ?? '')) {
      const n = Number(s[i + 1]);
      tuplet = n;
      tupletRatio = n === 3 ? 2 / 3 : n === 2 ? 3 / 2 : n === 4 ? 3 / 4 : 2 / n;
      i += 2;
      continue;
    }
    if (ch === '>' || ch === '<') {
      broken = ch;
      const last = notes[notes.length - 1];
      if (last) {
        const f = ch === '>' ? 1.5 : 0.5;
        const delta = last.d * (f - 1);
        last.d *= f;
        state.t += delta;
      }
      i++;
      continue;
    }
    // chord in brackets: take its lowest note as this voice's pitch (rare in hymn voices)
    let m = /^\[((?:[\^_=]*[A-Ga-g][,']*)+)\]([\d/]*)(-?)/.exec(s.slice(i));
    if (m) {
      const first = /([\^_=]*)([A-Ga-g])([,']*)/.exec(m[1]);
      i += m[0].length;
      pushNote(first[1], first[2], first[3], m[2], m[3]);
      continue;
    }
    m = /^([\^_=]{0,2})([A-Ga-gzxZ])([,']*)([\d/]*)(-?)/.exec(s.slice(i));
    if (m) {
      i += m[0].length;
      pushNote(m[1], m[2], m[3], m[4], m[5]);
      continue;
    }
    i++;
  }
  return notes;

  function pushNote(accTxt, letter, oct, lenTxt, tie) {
    let d = parseLen(lenTxt) * state.L;
    if (tuplet > 0) {
      d *= tupletRatio;
      tuplet--;
    }
    if (broken) {
      d *= broken === '>' ? 0.5 : 1.5;
      broken = null;
    }
    const rest = /[zxZ]/.test(letter);
    let note = { t: state.t, d, rest, tieCont: false, pc: -1, midi: -1 };
    if (!rest) {
      const L = letter.toUpperCase();
      let octave = letter === L ? 4 : 5;
      for (const o of oct) octave += o === ',' ? -1 : 1;
      const keyName = L + octave;
      let alter;
      if (accTxt) {
        alter = accTxt === '^' ? 1 : accTxt === '^^' ? 2 : accTxt === '_' ? -1 : accTxt === '__' ? -2 : 0;
        barAcc[keyName] = alter;
      } else alter = barAcc[keyName] ?? state.acc[L] ?? 0;
      const midi = 12 * (octave + 1) + LETTER_PC[L] + alter;
      note = { ...note, midi, pc: ((midi % 12) + 12) % 12, tieCont: state.tiePending && state.lastMidi === midi };
      state.lastMidi = midi;
      state.tiePending = tie === '-';
    }
    notes.push(note);
    state.t += d;
  }
}

const QUALITIES = [
  { q: '', iv: [0, 4, 7] },
  { q: 'm', iv: [0, 3, 7] },
  { q: '7', iv: [0, 4, 7, 10] },
  { q: 'dim', iv: [0, 3, 6] },
];

/** Choose the chord for one window of time. weights: pc → seconds sounding; bassPc: lowest note's pc. */
function bestChord(weights, bassPc, key) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0) return null;
  const major = [0, 2, 4, 5, 7, 9, 11].map((x) => (x + key.tonic) % 12);
  const diatonic = { ['0']: '', ['2']: 'm', ['4']: 'm', ['5']: '', ['7']: '', ['9']: 'm', ['11']: 'dim' };
  let best = null;
  for (let root = 0; root < 12; root++) {
    for (const { q, iv } of QUALITIES) {
      const pcs = iv.map((x) => (x + root) % 12);
      let score = 0;
      for (let pc = 0; pc < 12; pc++) score += pcs.includes(pc) ? weights[pc] : -0.7 * weights[pc];
      score /= total;
      if (bassPc === root) score += 0.35;
      else if (pcs.includes(bassPc)) score += 0.08;
      const deg = (((root - key.tonic) % 12) + 12) % 12;
      if (major.includes(root) && diatonic[String(deg)] === q) score += 0.2; // fits the key
      if (q === '7') score -= weights[(root + 10) % 12] / total > 0.15 ? 0 : 0.5; // only call it a 7th if the 7th really sounds
      if (q === 'dim') score -= 0.25;
      // A missing 3rd (open fifth) shouldn't decide major vs minor: lean to the key's diatonic quality.
      if (!best || score > best.score) best = { root, q, score };
    }
  }
  return best;
}

export function chordName(root, q, flats) {
  return (flats ? FLATS : SHARPS)[root] + q;
}

/**
 * Chord timeline for a tune: [{ t, chord }] with a new entry only where the chord changes.
 * voices: array of note arrays (soprano…bass), key from parseKeyField, beat length in whole notes.
 */
export function chordTimeline(voices, key, beat) {
  const end = Math.max(...voices.map((v) => (v.length ? v[v.length - 1].t + v[v.length - 1].d : 0)));
  const out = [];
  let prev = '';
  for (let t0 = 0; t0 < end - 1e-9; t0 += beat) {
    const t1 = t0 + beat;
    const weights = new Array(12).fill(0);
    let bassPc = -1;
    let bassMidi = 999;
    voices.forEach((v, vi) => {
      for (const n of v) {
        if (n.rest || n.t >= t1 || n.t + n.d <= t0) continue;
        const overlap = Math.min(t1, n.t + n.d) - Math.max(t0, n.t);
        // Notes on the beat matter more than passing notes; the bass line matters most.
        const onBeat = Math.abs(n.t - t0) < 1e-6 || n.t < t0 ? 1.3 : 1;
        weights[n.pc] += overlap * onBeat * (vi === voices.length - 1 ? 1.4 : 1);
        if (vi === voices.length - 1 && n.midi < bassMidi && n.t <= t0 + 1e-6) {
          bassMidi = n.midi;
          bassPc = n.pc;
        }
      }
    });
    const best = bestChord(weights, bassPc, key);
    if (!best) continue;
    const name = chordName(best.root, best.q, key.flats);
    if (name !== prev) out.push({ t: t0, chord: name });
    prev = name;
  }
  return out;
}

/**
 * How often a guitarist's chord changes: half a bar in 4/4 and 2/2, a whole bar in 3/4 and 6/4,
 * a dotted quarter in compound time. Simpler than the beat-by-beat organ harmony, which is too busy for strumming.
 */
export function chordWindowFor(meter) {
  const m = /^(\d+)\/(\d+)/.exec(meter ?? '4/4');
  if (!m) return 1 / 2;
  const [num, den] = [Number(m[1]), Number(m[2])];
  if (den === 8 && num % 3 === 0) return 3 / 8;
  if (num === 3 && den === 4) return 3 / 4;
  if (num === 6 && den === 4) return 3 / 4;
  if (num === 3 && den === 2) return 3 / 2;
  return 1 / 2;
}

export function beatFor(meter) {
  const m = /^(\d+)\/(\d+)/.exec(meter ?? '4/4');
  if (!m) return 1 / 4;
  const [num, den] = [Number(m[1]), Number(m[2])];
  if (den === 8 && num % 3 === 0 && num > 3) return 3 / 8; // compound time: dotted quarter
  if (den === 2) return 1 / 2;
  return 1 / den >= 1 / 4 ? 1 / den : 1 / 4;
}
