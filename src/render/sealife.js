// Dolphins and whales, now and then, somewhere in the sea around the place the player looks at. Only for the eye: the rules know nothing of them and nothing is saved.
// Dolphins leap in small groups not far from the coast, a whale comes up in deep water, blows a few times and dives with its tail in the air. The opaque sea hides whatever is below it.
import * as THREE from 'three';
import { seaDepth } from '../map/surge.js';
import { WATER } from '../map/mapData.js';
import { kit, merge } from './houseModels.js';
import { Batch, materials } from './people.js';

const REST = { dolphins: [14, 34], whale: [35, 80] }, NEAR = 5, FAR = 20; // seconds between two visits; how far around the middle of the view; from further away nobody would see them
const DOLPHIN = 0.095, WHALE = 0.36, LEAP = 0.72, DIP = 0.75, HOP = 0.052, SPEED = 0.2; // lengths; seconds in the air and under water; height of a leap; map units per second
const VISIT = 15, BLOWS = [2.2, 5.2, 8.2], DIVE = 10.2; // the whale's timetable in seconds
let made = null;
/** A body along Z, nose at +0.5: rings of [z, half width, half height, middle height], dark above and light below. */
function body(K, rings, back, belly, line) {
  const N = 16, up = [], low = [], at = ([z, w, h, y], k) => { const a = k / N * Math.PI * 2; return [Math.cos(a) * w, y + Math.sin(a) * h, z]; }, round = (i, k) => { const p = rings[Math.max(0, i - 1)], q = rings[Math.min(rings.length - 1, i + 1)], [, w, h] = rings[i], a = k / N * Math.PI * 2, s = -(q[1] + q[2] - p[1] - p[2]) / 2 / (q[0] - p[0] || 1), n = new THREE.Vector3(Math.cos(a) * h, Math.sin(a) * w, 0).normalize(); n.z = s; return n.normalize().toArray(); };
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < N; k++) { const a = at(rings[i - 1], k), b = at(rings[i - 1], k + 1), c = at(rings[i], k), d = at(rings[i], k + 1), side = Math.sin((k + 0.5) / N * Math.PI * 2) < line ? low : up; side.push([a, i - 1, k], [c, i, k], [b, i - 1, k + 1], [b, i - 1, k + 1], [c, i, k], [d, i, k + 1]); }
  for (const [list, color] of [[up, back], [low, belly]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((v) => v[0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap((v) => round(v[1], v[2])), 3)); K.add(g, color, 0, 0, 0, { jitter: 0.03 }); }
}
/** A flat fin seen from both sides: corners in the order of its outline. */
function fin(K, color, ...p) { const list = []; for (let i = 2; i < p.length; i++) list.push(...p[0], ...p[i - 1], ...p[i], ...p[0], ...p[i], ...p[i - 1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.computeVertexNormals(); K.add(g, color, 0, 0, 0, { jitter: 0.08 }); }
function models() {
  if (made) return made;
  const D = kit(51), GREY = '#5f7486';
  body(D, [[0.5, 0.004, 0.004, -0.05], [0.4, 0.024, 0.02, -0.04], [0.37, 0.05, 0.05, -0.02], [0.25, 0.082, 0.088, 0.01], [0.05, 0.092, 0.1, 0.03], [-0.15, 0.066, 0.076, 0.022], [-0.33, 0.03, 0.038, -0.01], [-0.44, 0.012, 0.016, -0.05]], GREY, '#dfe6ea', -0.25);
  fin(D, GREY, [0, 0.12, 0.08], [0, 0.23, -0.06], [0, 0.11, -0.06]); for (const e of [-1, 1]) { fin(D, GREY, [e * 0.07, -0.02, 0.2], [e * 0.19, -0.09, 0.08], [e * 0.07, -0.03, 0.1]); fin(D, GREY, [0, -0.045, -0.4], [e * 0.13, -0.075, -0.52], [0, -0.06, -0.47]); }
  const W = kit(53), BLUE = '#4a6479';
  body(W, [[0.5, 0.01, 0.01, -0.02], [0.47, 0.075, 0.05, -0.02], [0.38, 0.115, 0.085, -0.01], [0.2, 0.13, 0.11, 0], [0, 0.118, 0.105, 0.005], [-0.2, 0.075, 0.07, 0.005], [-0.36, 0.034, 0.036, 0], [-0.46, 0.014, 0.016, 0]], BLUE, '#a9b7c0', -0.45);
  fin(W, BLUE, [0, 0.09, -0.12], [0, 0.125, -0.19], [0, 0.07, -0.2]); for (const [x, z, s] of [[0.03, 0.36, 0.01], [-0.045, 0.3, 0.013], [0.06, 0.22, 0.009], [-0.02, 0.42, 0.008], [0.012, 0.16, 0.007]]) W.add(new THREE.IcosahedronGeometry(s, 0), '#9fb0ba', x, 0.1 - Math.abs(x) * 0.35 - Math.max(0, z - 0.3) * 0.32, z);
  for (const e of [-1, 1]) { fin(W, BLUE, [e * 0.11, -0.04, 0.22], [e * 0.3, -0.09, 0.06], [e * 0.27, -0.09, 0.02], [e * 0.1, -0.05, 0.12]); fin(W, BLUE, [0, 0.004, -0.42], [e * 0.1, 0.01, -0.5], [e * 0.21, 0.02, -0.58], [e * 0.1, 0.008, -0.555], [0, 0.004, -0.5]); }
  return (made = { dolphin: merge(D.solid), whale: merge(W.solid) });
}

/**
 * @param effects splash(x, z, much) and spout(x, y, z), see effects.js; open(x, z): has this place been explored?; ships(): [{ x, z }] to keep clear of; rough(x, z): are there high waves?
 */
export function createSealife(map, { effects, open = () => true, ships = () => [], rough = () => false }) {
  const { grid } = map, group = new THREE.Group(), M = models(), X = materials(), depth = seaDepth(map), o = new THREE.Object3D();
  const batch = { dolphins: new Batch(group, M.dolphin, X.solid, { shadow: false }), whale: new Batch(group, M.whale, X.solid, { shadow: false }) }, visits = { dolphins: null, whale: null }, rest = { dolphins: 6 + Math.random() * 12, whale: 15 + Math.random() * 30 };
  const between = ([a, b]) => a + Math.random() * (b - a);
  /** Is there free, explored water of this depth, clear of rocks, ships and high waves? */
  function free(x, z, min, max, room) {
    const i = grid.cellAt(x, z); if (i < 0 || map.terrain[i] !== WATER || depth[i] < min || depth[i] > max || !open(x, z) || rough(x, z)) return false;
    return !(map.rock && grid.within(i, room).some((j) => map.rock[j])) && !ships().some((s) => Math.hypot(s.x - x, s.z - z) < room + 0.12);
  }
  /** A place and a direction with enough free water all along the way, or null. */
  function place(kind, cx, cz) {
    const whale = kind === 'whale', long = whale ? 0.95 : (LEAP + DIP) * SPEED * 5;
    for (let t = 0; t < 40; t++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * NEAR, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, yaw = Math.random() * 6.283; let ok = true;
      for (let k = 0; ok && k <= 6; k++) ok = free(x + Math.sin(yaw) * long * k / 6, z + Math.cos(yaw) * long * k / 6, whale ? 1.0 : 0.3, whale ? 9 : 1.3, whale ? 0.35 : 0.2);
      if (ok) return { x, z, yaw, t: 0 };
    }
    return null;
  }
  function begin(kind, at) {
    if (kind === 'dolphins') at.pod = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, (_, k) => ({ side: (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.062 + (Math.random() - 0.5) * 0.02, late: k * 0.19 + Math.random() * 0.1, size: 0.82 + Math.random() * 0.3, n: 3 + Math.floor(Math.random() * 3), was: false }));
    else at.blown = 0; visits[kind] = at;
  }
  function dolphins(v) {
    const b = batch.dolphins, sx = Math.sin(v.yaw), sz = Math.cos(v.yaw); let left = false; b.begin(v.pod.length);
    for (const d of v.pod) {
      const t = v.t - d.late, n = Math.floor(t / (LEAP + DIP)); if (n < d.n) left = true; if (t < 0 || n >= d.n) continue;
      const u = (t - n * (LEAP + DIP)) / LEAP, x = v.x + sx * t * SPEED + sz * d.side, z = v.z + sz * t * SPEED - sx * d.side, air = u < 1; if (air !== d.was) { d.was = air; effects.splash(x, z, 0.5); } if (!air) continue;
      const y = HOP * 4 * u * (1 - u) * d.size - 0.012, rise = HOP * 4 * (1 - 2 * u) / LEAP; o.position.set(x, y, z); o.rotation.set(-Math.atan2(rise, SPEED) * 1.15, v.yaw, 0, 'YXZ'); o.scale.setScalar(DOLPHIN * d.size); o.updateMatrix(); b.add(o.matrix);
    }
    b.end(); return left;
  }
  function whale(v) {
    const b = batch.whale, t = v.t, ease = (a, e) => { const u = Math.min(1, Math.max(0, (t - a) / (e - a))); return u * u * (3 - 2 * u); }, up = ease(0, 2), dive = ease(DIVE, DIVE + 2.6), gone = ease(DIVE + 2, VISIT), go = 0.045 * t, sx = Math.sin(v.yaw), sz = Math.cos(v.yaw), x = v.x + sx * go, z = v.z + sz * go;
    b.begin(1); const nod = Math.sin(t * 1.15) * 0.05 * (1 - dive), y = -0.085 + 0.064 * up + Math.sin(t * 1.15 + 1) * 0.004 - 0.062 * dive - 0.2 * gone; // level at first, then the nose goes down and the tail comes up
    o.position.set(x, y, z); o.rotation.set(nod + dive * 1.02, v.yaw, 0, 'YXZ'); o.scale.setScalar(WHALE); o.updateMatrix(); b.add(o.matrix); b.end();
    if (v.blown < BLOWS.length && t > BLOWS[v.blown]) { v.blown++; effects.spout(x + sx * 0.27 * WHALE, y + 0.1 * WHALE, z + sz * 0.27 * WHALE); }
    if (t > 0.9 && t < VISIT - 0.8 && t - (v.foam ?? 0) > 0.05) { // small bubbles along the line where the body meets the water
      v.foam = t; for (const e of [-1, 1]) { const s = (Math.random() - 0.5) * 0.8 * (1 - dive * 0.8) - 0.05 * dive, w = 0.115 * Math.sqrt(1 - Math.min(0.92, 4.6 * s * s)); effects.foam(x + (sx * s + sz * e * w) * WHALE, z + (sz * s - sx * e * w) * WHALE, 0.009 + Math.random() * 0.009); }
    }
    if (t > VISIT - 1.2 && !v.splashed) { v.splashed = true; effects.splash(x - sx * 0.05, z - sz * 0.05, 1.6); }
    return t < VISIT;
  }
  return {
    group,
    /** Lets them appear right away around this place, for looking at them: kind 'dolphins' | 'whale'. False if there is no room. */
    show(kind, x, z) { const at = place(kind, x, z); if (at) begin(kind, at); return at; },
    /** (x, z): the middle of the view, dist: how far away the camera is. */
    update(dt, x, z, dist) {
      for (const [kind, draw] of [['dolphins', dolphins], ['whale', whale]]) {
        const v = visits[kind];
        if (v) { v.t += dt; if (!draw(v)) { visits[kind] = null; rest[kind] = between(REST[kind]); batch[kind].begin(0); batch[kind].end(); } }
        else if (dist < FAR && (rest[kind] -= dt) <= 0) { const at = place(kind, x, z); if (at) begin(kind, at); else rest[kind] = 4; }
      }
    },
    dispose() { for (const b of Object.values(batch)) b.dispose(); },
  };
}
