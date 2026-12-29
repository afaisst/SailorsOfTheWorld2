// Plays what place.js hears: loops that swell and fade, and single sounds now and then. Loops nobody hears are stopped,
// and a hidden window, or one that is muted, uses no sound hardware at all.
import { SOUNDS, RATE } from './synth.js';

/** Loudness of each sound in the mix, and for single sounds the pause between two, in seconds, when much of it is around. */
export const MIX = {
  waves: { gain: 0.8 }, highwaves: { gain: 1 }, wind: { gain: 0.7 }, blizzard: { gain: 0.9 }, tornado: { gain: 1 }, rain: { gain: 0.75 }, river: { gain: 0.6 }, flood: { gain: 0.9 }, fire: { gain: 0.8 }, quake: { gain: 1 }, town: { gain: 0.45 }, bees: { gain: 0.3 }, meadow: { gain: 0.66 },
  birds: { gain: 0.32, pause: [0.7, 3.5] }, cows: { gain: 0.4, pause: [4, 11] }, mining: { gain: 0.6, pause: [1.8, 4.5] }, chopping: { gain: 0.7, pause: [2.5, 6] }, hammering: { gain: 0.5, pause: [1.5, 4] },
  thunder: { gain: 0.9, pause: [5, 15] }, gulls: { gain: 0.22, pause: [6, 18] }, crickets: { gain: 0.14, pause: [1.5, 5] }, bell: { gain: 0.3, pause: [22, 45] }, callbell: { gain: 0.85, pause: [1e9, 1e9] }, whale: { gain: 0.45, pause: [30, 60] },
};
const between = (a, b) => a + Math.random() * (b - a);

/** The last step: up to 0.7 nothing changes, louder peaks are rounded off below 1, so that many sounds at once don't crackle. */
export function soften(ctx, from) {
  const TOP = 4, n = 4097, curve = new Float32Array(n), down = ctx.createGain(), shape = ctx.createWaveShaper(); down.gain.value = 1 / TOP;
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * TOP, a = Math.abs(x); curve[i] = a <= 0.7 ? x : Math.sign(x) * (0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29)); }
  shape.curve = curve; from.connect(down).connect(shape); return shape;
}

export function createMixer({ volume = 0.6, muted = false } = {}) {
  let ctx = null, master = null, worker = null, state = { volume, muted }, levels = {}, rest = null;
  const buffers = new Map(), waiting = new Map(), loops = new Map(), next = new Map();
  /** The samples of a sound, computed the first time it is needed. */
  function buffer(name, k) {
    const id = `${name},${k}`; if (buffers.has(id)) return Promise.resolve(buffers.get(id)); if (waiting.has(id)) return waiting.get(id).promise;
    let done; const promise = new Promise((r) => { done = r; }); waiting.set(id, { promise, done }); worker.postMessage({ name, k }); return promise;
  }
  function start() { // only after a click or a key: browsers forbid sound before
    if (ctx) return; ctx = new AudioContext({ latencyHint: 'playback' }); master = ctx.createGain(); master.gain.value = 0;
    const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 6; master.connect(limit); soften(ctx, limit).connect(ctx.destination);
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { name, k, a } }) => { const id = `${name},${k}`, sides = SOUNDS[name].stereo ? 2 : 1, n = a.length / sides, b = ctx.createBuffer(sides, n, RATE); for (let c = 0; c < sides; c++) b.copyToChannel(a.subarray(c * n, (c + 1) * n), c); buffers.set(id, b); waiting.get(id).done(b); waiting.delete(id); };
    document.addEventListener('visibilitychange', tune); tune();
  }
  function tune() {
    if (!ctx) return; const on = !state.muted && state.volume > 0 && !document.hidden; clearTimeout(rest);
    if (on) ctx.resume(); else rest = setTimeout(() => ctx.suspend(), 600);
    master.gain.setTargetAtTime(on ? state.volume ** 1.5 * 1.6 : 0, ctx.currentTime, 0.12);
  }
  function voice(b, gain, pan, loop) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); src.buffer = b; src.loop = loop; g.gain.value = gain; p.pan.value = pan; src.connect(g).connect(p).connect(master);
    src.onended = () => { g.disconnect(); p.disconnect(); }; return { src, g, p };
  }
  async function loop(name, o) {
    const level = (o?.level ?? 0) * MIX[name].gain; let l = loops.get(name);
    if (level < 0.004) { if (l?.g && !l.ending) { l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.5); l.ending = ctx.currentTime + 3; } else if (l?.ending && ctx.currentTime > l.ending) { l.src.stop(); loops.delete(name); } return; }
    if (!l) { loops.set(name, l = {}); const b = await buffer(name, 0); Object.assign(l, voice(b, 0, o.pan, true)); l.src.start(0, Math.random() * b.duration); }
    if (!l.g) return; l.ending = 0; const now = levels[name]; // (it may have changed while the sound was computed)
    l.g.gain.setTargetAtTime((now?.level ?? 0) * MIX[name].gain, ctx.currentTime, 0.5); l.p.pan.setTargetAtTime(now?.pan ?? 0, ctx.currentTime, 0.4);
  }
  async function once(name, level = 1, pan = 0) {
    const b = await buffer(name, Math.random() * SOUNDS[name].variants | 0); if (ctx.state !== 'running') return null;
    const v = voice(b, level * MIX[name].gain * between(0.75, 1), pan, false); v.src.playbackRate.value = between(0.94, 1.06); v.src.start(); return v;
  }
  function single(name, o) {
    if (!o || o.level < 0.01) { next.delete(name); return; } const [a, b] = MIX[name].pause, wait = () => between(a, b) / Math.min(2, Math.max(0.35, Math.sqrt(o.many) * (0.5 + 0.5 * o.level)));
    if (!next.has(name)) next.set(name, ctx.currentTime + wait() * 0.4); if (ctx.currentTime < next.get(name)) return;
    next.set(name, ctx.currentTime + wait()); once(name, o.level * between(0.6, 1), Math.max(-1, Math.min(1, o.pan + between(-0.35, 0.35))));
  }
  return {
    start, get running() { return ctx?.state === 'running'; }, get playing() { return [...loops.keys()]; },
    /** What listen() returned. Call it about five times a second. */
    update(heard) { levels = heard; if (ctx?.state !== 'running') return; for (const n in SOUNDS) (SOUNDS[n].loop ? loop : single)(n, heard[n]); },
    /** One sound that is heard everywhere, at every zoom. */
    play(name) { if (ctx?.state === 'running') once(name); },
    /** One sound by itself, to try it. Returns a function that ends it. */
    async sample(name) { start(); await ctx.resume(); const b = SOUNDS[name].loop && await buffer(name, 0), v = b ? voice(b, 0.9 * MIX[name].gain, 0, true) : await once(name); if (b) v.src.start(); return { ended: new Promise((r) => v?.src.addEventListener('ended', r)), stop: () => { if (v) { v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.08); v.src.stop(ctx.currentTime + 0.4); } } }; },
    set(change) { state = { ...state, ...change }; tune(); }, get state() { return state; },
  };
}
