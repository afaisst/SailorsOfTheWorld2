// Every sound of the game, computed in code: no recordings, so no files to load and nobody's rights to respect.
// Plain arithmetic on arrays, without the browser's audio, so it runs in a worker and in Node alike.
// Loops have no seam: noise filters run twice around the same circle, and single events wrap around the end.
export const RATE = 32000;
const TAU = Math.PI * 2;
let seed = 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const between = (a, b) => a + rnd() * (b - a), pick = (list) => list[Math.floor(rnd() * list.length)];
const make = (seconds) => new Float32Array(Math.round(seconds * RATE));
const white = (n) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = rnd() * 2 - 1; return a; };

/** Filter (state variable). freq: number or function of the time from 0 to 1. type: low, band, high. laps: 2 for loops. */
function filter(src, type, freq, q = 0.7, laps = 1) {
  const n = src.length, out = new Float32Array(n), k = 1 / q; let a = 0, b = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
  const tune = (f) => { g = Math.tan(Math.PI * Math.min(f, RATE * 0.45) / RATE); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; };
  const moving = typeof freq === 'function'; if (!moving) tune(freq);
  for (let lap = 0; lap < laps; lap++) for (let i = 0; i < n; i++) {
    if (moving && !(i & 31)) tune(freq(i / n));
    const v0 = src[i] + 1e-15, v3 = v0 - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b;
    out[i] = type === 'low' ? v2 : type === 'band' ? k * v1 : v0 - k * v1 - v2;
  }
  return out;
}
const loopNoise = (n, type, freq, q) => filter(white(n), type, freq, q, 2);
/** Adds src to out from second t on, around the end of a loop if needed. gain: number or function of 0 to 1. */
function add(out, src, t = 0, gain = 1, wrap = false) {
  const n = out.length, m = src.length, o = Math.round(t * RATE), f = typeof gain === 'function';
  for (let i = 0; i < m; i++) { let j = o + i; if (j >= n) { if (!wrap) return out; j %= n; } out[j] += src[i] * (f ? gain(i / m) : gain); }
  return out;
}
/** Smooth ups and downs between 0 and 1 that fit the circle of a loop: whole numbers of waves only. */
function sway(...waves) { const p = waves.map((w) => [w, rnd() * TAU, 1 / Math.sqrt(w)]), all = p.reduce((s, x) => s + x[2], 0); return (t) => 0.5 + 0.5 * p.reduce((s, [w, a, g]) => s + g * Math.sin(TAU * w * t + a), 0) / all; }
/** Loudness: all loops equally loud, all single sounds with the same peak. */
function loud(a, rms) { let s = 0; for (const v of a) s += v * v; const g = rms / Math.sqrt(s / a.length); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * g); return a; }
function peak(a, top = 0.8) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); const end = Math.min(a.length, RATE * 0.02 | 0); for (let i = 0; i < a.length; i++) a[i] *= top / m * Math.min(1, (a.length - i) / end); return a; }
/** A few soft echoes, as between trees or rocks. */
function echo(a, tail, amount, dark = 2500) {
  const out = new Float32Array(a.length + tail * RATE | 0); add(out, a); const wet = filter(a, 'low', dark);
  for (let k = 0; k < 14; k++) { const t = tail * (0.06 + 0.8 * Math.pow(rnd(), 1.3)); add(out, wet, t, amount * Math.exp(-3.5 * t / tail) * (k & 1 ? -1 : 1)); }
  return out;
}
/** A tone from a list of harmonics. pitch and level: functions of 0 to 1. */
function tone(seconds, pitch, level, harmonics = [1]) {
  const a = make(seconds), n = a.length; let p = 0;
  for (let i = 0; i < n; i++) { const t = i / n, f = pitch(t); p += TAU * f / RATE; let v = 0; for (let h = 0; h < harmonics.length; h++) if (f * (h + 1) < RATE * 0.45) v += harmonics[h] * Math.sin(p * (h + 1)); a[i] = v * level(t); }
  return a;
}
/** A struck thing: modes = [[Hz, loudness, seconds until it fades]]. */
function struck(seconds, modes) {
  const a = make(seconds);
  for (const [f, g, d] of modes) { const w = TAU * f / RATE, k = Math.exp(-1 / (d * RATE)), p = rnd() * 0.5; let e = g; for (let i = 0; i < a.length && e > 1e-5; i++, e *= k) a[i] += e * Math.sin(w * i + p); }
  for (let i = 0; i < 24; i++) a[i] *= i / 24; return a;
}
const click = (seconds, type, f, q = 0.7) => { const a = filter(white(seconds * 6 * RATE | 0), type, f, q), k = seconds * RATE; for (let i = 0; i < a.length; i++) a[i] *= Math.exp(-i / k); return a; };
const bump = (t) => Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
const curve = (...p) => (t) => { const x = t * (p.length - 1), i = Math.min(p.length - 2, x | 0), f = x - i, s = f * f * (3 - 2 * f); return p[i] + (p[i + 1] - p[i]) * s; };

// ---- loops ----------------------------------------------------------------------------------------------------------
function surf(seconds, count, { low, hiss, boom }) {
  const out = make(seconds), n = out.length;
  add(out, loopNoise(n, 'low', low * 0.7), 0, 0.6); add(out, loopNoise(n, 'band', hiss * 0.6, 0.5), 0, 0.07); // the sea is never quite still
  for (let k = 0; k < count; k++) { // each wave swells, breaks, and runs back with a hiss
    const t = (k + between(-0.18, 0.18) + 1) * seconds / count, size = between(0.65, 1), long = between(4.2, 6.2), m = long * RATE | 0, at = between(0.28, 0.36);
    const env = (x) => (x < at ? Math.pow(x / at, 2.4) : Math.exp(-(x - at) * 4.2) * (1 - Math.pow(x, 6)));
    add(out, filter(white(m), 'low', (x) => low * (0.7 + 2.2 * env(x))), t, (x) => 2.4 * size * env(x), true);
    add(out, filter(white(m), 'band', (x) => hiss * (1.25 - 0.55 * x), 0.5), t, (x) => 0.55 * size * Math.pow(env(Math.max(0, x - 0.05)), 1.25), true);
    if (boom) add(out, filter(white(1.6 * RATE | 0), 'low', 150, 1), t + at * long - 0.1, (x) => boom * size * Math.min(1, x * 20) * Math.exp(-5 * x), true);
  }
  return out;
}
function blow(seconds, from, to, q, parts, gust) {
  const out = make(seconds), n = out.length;
  for (let k = 0; k < parts; k++) { const h = sway(2 + k, 3 + k * 2, 5 + k), v = sway(1 + k, 3, 4 + k), s = 1 + k * 0.45; add(out, loopNoise(n, 'band', (t) => s * from * Math.pow(to / from, h(t)), q), 0, (t) => (1 - gust + gust * Math.pow(v(t), 1.6) * 2) / (1 + k * 0.7)); }
  return out;
}
function drops(out, perSecond, from, to, length, gain, rise = 0) {
  const count = out.length / RATE * perSecond | 0;
  for (let k = 0; k < count; k++) { const f = from * Math.pow(to / from, rnd()), d = length * between(0.5, 1.5), g = gain * Math.pow(rnd(), 2.2); add(out, tone(d, (t) => f * (1 + rise * t), (t) => Math.min(1, t * 12) * Math.exp(-5 * t) * (1 - t)), rnd() * out.length / RATE, g, true); }
  return out;
}
const VOWELS = [[700, 1150], [480, 1700], [330, 2100], [520, 950], [350, 800]];
function voices(seconds, count) { // people talking in the distance: syllables without words
  const out = make(seconds);
  for (let k = 0; k < count; k++) {
    const base = k % 2 ? between(165, 225) : between(95, 135); let t = rnd() * 2;
    while (t < seconds) {
      const words = 3 + rnd() * 7 | 0, lift = between(0.9, 1.15), g = between(0.4, 1);
      for (let w = 0; w < words; w++) {
        const d = between(0.11, 0.26), f = base * lift * (1.12 - 0.22 * w / words) * between(0.94, 1.08), [a, b] = pick(VOWELS), src = tone(d, (x) => f * (1 + 0.05 * bump(x)), (x) => Math.pow(bump(x), 0.6), [1, 0.7, 0.55, 0.45, 0.38, 0.32, 0.28, 0.24, 0.2, 0.17, 0.15, 0.13]);
        add(out, filter(src, 'band', a, 4), t, g, true); add(out, filter(src, 'band', b, 6), t, g * 0.45, true); t += d * between(0.85, 1.25);
      }
      t += between(0.5, 2.6);
    }
  }
  return out;
}

// ---- single sounds --------------------------------------------------------------------------------------------------
const whistle = (d, pitch, soft = 1) => tone(d, pitch, (t) => Math.pow(bump(t), 0.7 * soft), [1, 0.08, 0.03]);
const BIRDS = [
  () => { const a = make(1.5), f = between(4200, 4900); for (let k = 0; k < 3; k++) { add(a, whistle(0.13, () => f), k * 0.42); add(a, whistle(0.19, () => f * 0.79), k * 0.42 + 0.16, 0.8); } return a; }, // a tit: high low, high low
  () => { const a = make(1.7), f = between(3000, 3600); let t = 0; for (let k = 0; k < 13; k++) { const d = 0.05 + k * 0.004; add(a, whistle(d, (x) => f * (1.45 - 0.5 * x - k * 0.018)), t, 0.4 + k * 0.045); t += d + 0.05; } return a; }, // a finch: a falling trill
  () => { const a = make(1.9); let t = 0; for (let k = 0; k < 6; k++) { const d = between(0.12, 0.3), p = [0, 0, 0, 0].map(() => between(1700, 2900)), c = curve(...p); add(a, whistle(d, c), t, between(0.6, 1)); t += d + between(0.03, 0.09); } return a; }, // a blackbird: calm, fluted
  () => { const a = make(0.9), f = between(4300, 5600); let t = 0; for (let k = 0; k < 4; k++) { add(a, whistle(0.07, (x) => f * (0.75 + 0.5 * bump(x * 0.9))), t, between(0.6, 1)); t += between(0.12, 0.22); } return a; }, // short chirps
  () => { const a = make(1.1), f = between(640, 700); add(a, tone(0.24, (t) => f * (1.02 - 0.04 * t), (t) => Math.pow(bump(t), 0.6), [1, 0.12]), 0); add(a, tone(0.36, (t) => f * (0.8 - 0.02 * t), (t) => Math.pow(bump(t), 0.6), [1, 0.12]), 0.42); return a; }, // a cuckoo, far away
];
const bird = (k) => echo(BIRDS[k](), 0.9, 0.16, 3800);
function moo(base, long) {
  const n = long * RATE | 0, wob = curve(...Array.from({ length: 14 }, () => between(0.985, 1.015))), rise = curve(0.82, 1, 1.12, 1.1, 1.02, 0.78);
  const src = tone(long, (t) => base * rise(t) * wob(t), () => 1, Array.from({ length: 22 }, (_, h) => 1 / Math.pow(h + 1, 0.85))), air = white(n); for (let i = 0; i < n; i++) src[i] += air[i] * 0.12;
  const open = curve(0, 0.15, 0.8, 1, 1, 0.75, 0.35), out = new Float32Array(n); // the mouth opens: mmm-ooo-uh
  add(out, filter(src, 'band', (t) => 230 + 330 * open(t), 3.5)); add(out, filter(src, 'band', (t) => 620 + 420 * open(t), 5), 0, (t) => 0.7 * open(t)); add(out, filter(src, 'band', 2300, 5), 0, (t) => 0.12 * open(t)); add(out, filter(src, 'low', 220), 0, 0.35);
  const env = curve(0, 0.55, 0.9, 1, 0.95, 0.7, 0); for (let i = 0; i < n; i++) out[i] *= env(i / n); return echo(out, 0.5, 0.1, 900);
}
const cowbell = () => { const a = make(1.6); let t = 0; for (let k = 0; k < 4; k++) { const g = between(0.5, 1), f = between(0.99, 1.01); add(a, struck(0.6, [[562 * f, 0.8, 0.09], [845 * f, 1, 0.12], [1370 * f, 0.35, 0.05], [2210 * f, 0.25, 0.03], [3120 * f, 0.12, 0.02]]), t, g); t += between(0.16, 0.42); } return echo(a, 0.4, 0.08); };
function hits(count, gap, one, tail, wet, dark) { const a = make(count * gap + 0.7); for (let k = 0; k < count; k++) add(a, one(between(0.96, 1.04)), k * gap + (k ? between(-0.03, 0.03) : 0), between(0.75, 1)); return echo(a, tail, wet, dark); }
const pickaxe = (p) => { const a = struck(0.6, [[930 * p, 0.9, 0.05], [1480 * p, 0.8, 0.09], [2390 * p, 0.5, 0.11], [3870 * p, 0.28, 0.08], [5650 * p, 0.12, 0.05], [310 * p, 1.1, 0.03]]); add(a, click(0.012, 'band', 2600, 0.8), 0, 0.9); add(a, click(0.05, 'band', 900), 0.02, 0.14); return a; };
const tap = (p) => { const a = struck(0.3, [[410 * p, 1, 0.03], [790 * p, 0.8, 0.022], [1240 * p, 0.5, 0.016], [2150 * p, 0.25, 0.012]]); add(a, click(0.005, 'band', 3000), 0, 0.7); return a; }; // light knocks inside a town
const hammer = (p) => { const a = struck(0.45, [[118 * p, 1, 0.07], [196 * p, 1, 0.055], [318 * p, 0.55, 0.035], [505 * p, 0.22, 0.02]]); add(a, click(0.008, 'low', 900), 0, 0.8); return a; }; // a heavy hammer on a beam
const axe = (p) => { const a = struck(0.4, [[165 * p, 1, 0.05], [285 * p, 0.9, 0.04], [520 * p, 0.6, 0.025], [910 * p, 0.3, 0.015]]); add(a, click(0.012, 'band', 1500), 0, 0.9); return a; };
function thunder(near) {
  const long = near ? 7 : 8.5, out = make(long), n = out.length, start = near ? 0.05 : 0.5, rolls = Array.from({ length: near ? 9 : 12 }, (_, k) => [k ? start + Math.pow(rnd(), 1.4) * long * 0.62 : start, k ? between(0.25, 0.8) : 1, between(0.35, 1.1)]);
  const env = new Float32Array(n); for (const [t, g, d] of rolls) for (let i = t * RATE | 0; i < n; i++) { const x = (i / RATE - t) / d; if (x > 6) break; env[i] += g * Math.min(1, x * (near ? 18 : 5)) * Math.exp(-x * 1.4); }
  const low = filter(white(n), 'low', (t) => (near ? 420 : 260) * Math.exp(-1.6 * t) + 70, 0.9), mid = filter(white(n), 'band', (t) => (near ? 700 : 380) * Math.exp(-2 * t) + 120, 0.7);
  for (let i = 0; i < n; i++) out[i] = env[i] * (low[i] * 2 + mid[i] * 0.7) * (1 - Math.pow(i / n, 4));
  if (near) for (let k = 0; k < 9; k++) add(out, click(between(0.01, 0.05), 'high', between(500, 1600)), 0.02 + Math.pow(rnd(), 2) * 0.4, between(0.15, 0.6)); return out;
}
function gull(kind) {
  const calls = kind ? [0.34, 0.2, 0.18, 0.17, 0.17, 0.2] : [0.42, 0.5, 0.38], a = make(3), f = between(820, 940); let t = 0;
  for (const d of calls) { const g = between(0.7, 1), top = f * between(1.35, 1.55), c = curve(f, top, top * 0.97, f * 1.1, f * 0.85), v = tone(d, (x) => c(x) * (1 + 0.012 * Math.sin(x * d * 260)), (x) => Math.pow(bump(x), 0.5), [0.5, 1, 0.8, 0.42, 0.25, 0.12]); add(a, filter(v, 'band', 2100, 0.8), t, g); t += d + (kind ? 0.06 : 0.17); }
  return echo(a, 0.5, 0.08);
}
const bell = (seconds, strokes) => { const a = make(seconds), f = 587; for (const [t, g] of strokes) add(a, struck(3.9, [[f * 0.5, 0.45, 1.5], [f, 1, 1.1], [f * 1.19, 0.6, 0.8], [f * 1.5, 0.35, 0.6], [f * 2, 0.6, 0.55], [f * 2.52, 0.22, 0.3], [f * 3.01, 0.2, 0.22], [f * 4.1, 0.12, 0.12]]), t, g); return a; };
function whale() {
  const a = make(7), m = 1.5 * RATE | 0; add(a, filter(white(m), 'band', (t) => 1300 - 600 * t, 0.6), 0, (t) => 1.1 * Math.min(1, t * 14) * Math.exp(-3.4 * t) * (1 - t)); // the blow, then a song
  const w = [curve(170, 240, 330, 250), curve(300, 390, 210, 160)]; add(a, tone(2, w[0], (t) => Math.pow(bump(t), 1.2), [1, 0.5, 0.25, 0.1]), 1.8, 0.4); add(a, tone(2.4, w[1], (t) => Math.pow(bump(t), 1.2), [1, 0.5, 0.25, 0.1]), 4, 0.36); return echo(a, 1.6, 0.2, 900);
}
/** A few bees: each hums with many harmonics, comes near and flies off again. Whole laps, so that the loop has no seam. */
function hum(seconds, many) {
  const a = make(seconds), n = a.length;
  for (let b = 0; b < many; b++) { const f = between(185, 245), near = sway(1, 2, 3, 5), bend = sway(2, 3, 7), g = between(0.5, 1); let p = rnd(), laps = 0; for (let i = 0; i < n; i++) laps += f * (0.93 + 0.14 * bend(i / n)) / RATE; const fit = Math.round(laps) / laps;
    for (let i = 0; i < n; i++) { const t = i / n, l = near(t); p += fit * f * (0.93 + 0.14 * bend(t)) / RATE; const x = TAU * p; a[i] += g * l * l * l * (Math.sin(x) + 0.6 * Math.sin(2 * x) + 0.45 * Math.sin(3 * x) + 0.22 * Math.sin(4 * x) + 0.12 * Math.sin(5 * x) + 0.06 * Math.sin(7 * x)); } }
  return a;
}
const cricket = () => { const a = make(1.4), f = between(4100, 4600); for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) add(a, whistle(0.022, () => f), k * 0.42 + j * 0.034, 0.5 + j * 0.16); return a; };
/** A summer meadow: many crickets at once, each with its own pitch, rhythm and place. A stereo loop: first all samples of the left side, then all of the right one. */
function meadow(seconds, count) {
  const left = make(seconds), right = make(seconds);
  const sing = (src, t, g, side) => { add(left, src, t, g * Math.cos((side + 1) * Math.PI / 4), true); add(right, src, t + side * 0.0004 + 0.0004, g * Math.sin((side + 1) * Math.PI / 4), true); };
  for (let k = 0; k < count; k++) {
    const side = -0.95 + 1.9 * ((k * 0.618) % 1), near = k < 5 ? between(0.75, 1) : k < 14 ? between(0.35, 0.6) : between(0.14, 0.28), f = between(3700, 5100) * (near > 0.6 ? 0.95 : 1), beat = between(0.027, 0.038);
    if (k % 6 === 5) { // one that trills without a pause, swelling a little
      const n = Math.round(seconds / beat), one = whistle(beat * 0.8, () => f), s = sway(2, 3, 5); for (let j = 0; j < n; j++) sing(one, j * seconds / n, near * 0.5 * (0.55 + 0.6 * s(j / n)), side); continue;
    }
    const n = Math.round(seconds / between(0.38, 0.72)), pulses = 3 + rnd() * 3 | 0, s = sway(1, 2, 3), one = Array.from({ length: 3 }, () => { const p = f * between(0.992, 1.008); return whistle(beat * 0.75, (x) => p * (1.012 - 0.024 * x)); }), start = rnd();
    for (let j = 0; j < n; j++) { const g = near * Math.min(1, Math.max(0, s(j / n) * 2.6 - 0.45)); if (g > 0.02) for (let i = 0; i < pulses; i++) sing(one[j % 3], (j + start) * seconds / n + between(-0.012, 0.012) * (i ? 0 : 1) + i * beat, g * (0.6 + 0.4 * i / pulses), side); }
  }
  const both = new Float32Array(left.length * 2); both.set(left); both.set(right, left.length); return both;
}

// ---- the list -------------------------------------------------------------------------------------------------------
/** name → { loop, stereo, variants, make(k) }. */
export const SOUNDS = {
  waves: { loop: true, make: () => loud(surf(19, 5, { low: 420, hiss: 2300, boom: 0 }), 0.13) },
  highwaves: { loop: true, make: () => loud(surf(17, 6, { low: 520, hiss: 1700, boom: 3 }), 0.19) },
  wind: { loop: true, make: () => loud(blow(15, 260, 620, 2.2, 2, 0.6), 0.13) },
  blizzard: { loop: true, make: () => { const a = blow(16, 380, 1250, 4.5, 3, 0.8), g = sway(2, 5, 7); return loud(add(a, loopNoise(a.length, 'high', 3800), 0, (t) => 0.05 + 0.12 * g(t)), 0.17); } },
  tornado: { loop: true, make: () => { const s = 12, a = blow(s, 300, 900, 5, 3, 0.7), n = a.length; return loud(add(add(a, loopNoise(n, 'low', 190, 1.1), 0, (t) => 1.3 * (0.65 + 0.35 * Math.sin(TAU * 17 * t))), loopNoise(n, 'band', 520, 0.8), 0, (t) => 0.5 * (0.6 + 0.4 * Math.sin(TAU * 17 * t + 1))), 0.2); } },
  rain: { loop: true, make: () => { const a = make(9), n = a.length; add(a, loopNoise(n, 'high', 1500), 0, 0.09); add(a, loopNoise(n, 'band', 750, 0.6), 0, 0.12); return loud(drops(a, 420, 1200, 6000, 0.012, 0.75), 0.12); } },
  river: { loop: true, make: () => { const a = make(10), n = a.length, g = sway(3, 5, 8); add(a, loopNoise(n, 'band', (t) => 480 + 260 * g(t), 0.7), 0, 0.3); add(a, loopNoise(n, 'band', 1900, 0.6), 0, 0.08); return loud(drops(a, 75, 350, 1500, 0.06, 0.55, 0.5), 0.11); } },
  flood: { loop: true, make: () => { const a = make(11), n = a.length, g = sway(2, 5, 7); add(a, loopNoise(n, 'low', 300, 0.8), 0, (t) => 1 + 0.6 * g(t)); add(a, loopNoise(n, 'band', (t) => 600 + 400 * g(t), 0.6), 0, 0.5); return loud(drops(a, 40, 200, 700, 0.09, 0.5, 0.4), 0.18); } },
  fire: { loop: true, make: () => { const a = make(9), n = a.length, g = sway(3, 7, 11); add(a, loopNoise(n, 'band', 210, 0.7), 0, (t) => 0.35 + 0.35 * g(t)); for (let k = 0; k < 260; k++) add(a, click(between(0.0008, 0.005), 'band', between(900, 5000), 0.8), rnd() * 9, 2.6 * Math.pow(rnd(), 2.5), true); return loud(a, 0.12); } },
  quake: { loop: true, make: () => { const a = make(8), n = a.length, g = sway(3, 5, 9, 14); add(a, loopNoise(n, 'low', 120, 1.2), 0, (t) => 0.5 + 1.2 * g(t)); for (let k = 0; k < 90; k++) add(a, click(between(0.01, 0.04), 'band', between(200, 900)), rnd() * 8, 0.9 * Math.pow(rnd(), 2), true); return loud(a, 0.2); } },
  town: { loop: true, make: () => { const a = filter(voices(13, 9), 'low', 1500, 0.7, 2); for (let k = 0; k < 7; k++) add(a, tap(between(0.8, 1.3)), rnd() * 13, 0.12, true); return loud(a, 0.1); } },
  bees: { loop: true, make: () => loud(hum(12, 5), 0.09) },
  birds: { variants: BIRDS.length, make: (k) => peak(bird(k), 0.5) },
  cows: { variants: 4, make: (k) => peak(k === 3 ? cowbell() : moo([98, 118, 86][k], [1.7, 1.4, 2.1][k]), k === 3 ? 0.35 : 0.8) },
  mining: { variants: 4, make: (k) => peak(hits(2 + k % 2, 0.62, pickaxe, 0.8, 0.13, 2600), 0.7) },
  chopping: { variants: 3, make: (k) => peak(hits(2 + k % 2, 0.85, axe, 0.7, 0.16, 1400), 0.8) },
  hammering: { variants: 3, make: (k) => peak(hits(3 + k % 2, 0.5, hammer, 0.4, 0.1, 900), 0.8) },
  thunder: { variants: 4, make: (k) => peak(thunder(k < 2), 0.95) },
  gulls: { variants: 2, make: (k) => peak(gull(k), 0.5) },
  crickets: { variants: 2, make: () => peak(cricket(), 0.3) },
  meadow: { loop: true, stereo: true, make: () => loud(meadow(17, 30), 0.1) }, // the crickets of summer
  bell: { variants: 1, make: () => peak(bell(5.2, [[0, 1], [1.25, 0.8]]), 0.5) },
  callbell: { variants: 1, make: () => peak(bell(8, Array.from({ length: 7 }, (_, k) => [k * 0.62, k % 2 ? 0.85 : 1])), 0.8) }, // the bell that calls the fishing boats home
  whale: { variants: 1, make: () => peak(whale(), 0.7) },
};
/** The samples of one sound, always the same for the same name and variant. */
export function render(name, k = 0) { seed = [...name].reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0) | 0, 7 + k * 977); return SOUNDS[name].make(k); }
