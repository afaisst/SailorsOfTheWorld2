// Broken piers of damaged harbors and fishing houses: planks, pieces of the deck and piles that float on the water. They break away when the damage happens, bob on the waves, give way to ships, and are gone after the repair.
// What still stands belongs to the models of the buildings: brokenJetty.js.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { QUAY } from '../map/shore.js';
import { Batch, materials } from './people.js';
import { kit, merge, lathe, HOUSE_SIZE } from './houseModels.js';

const FAR = 13, SETTLED = 4, GONE = 0.9; // from further away nobody sees them move; seconds until all pieces lie still; seconds in which they vanish
const HULL = [0.13, 0.055], BERTH = [0.13, 0.35, 0.04, 0.115]; // ships push the pieces aside; where a fishing boat lies (along, across)
const MANY = { harbor: { plank: 13, half: 11, deck: 4, pile: 5, barrel: 1, crate: 1 }, fishing: { plank: 9, half: 8, deck: 2, pile: 4 } };
let models = null;
function pieces() {
  if (models) return models; const DECK = '#b58d59', RAW = '#dcc091', BEAM = '#6a4a2e', PILE = '#5f452c', make = (seed, f) => { const K = kit(seed); f(K); return merge(K.solid); };
  return models = { // lying flat, the long side along x, the water at y = 0
    plank: make(3, (K) => K.box(0.5, 0.045, 0.14, DECK, 0, 0.012, 0, { jitter: 0.3 })),
    half: make(5, (K) => { K.box(0.27, 0.045, 0.13, DECK, 0, 0.012, 0, { jitter: 0.3 }); K.box(0.08, 0.04, 0.05, RAW, 0.16, 0.012, -0.035); K.box(0.13, 0.036, 0.035, RAW, 0.17, 0.012, 0.035); }), // snapped off
    deck: make(7, (K) => { for (let i = 0; i < 4; i++) K.box(i === 3 ? 0.3 : 0.5, 0.04, 0.15, DECK, i === 3 ? -0.09 : (i % 2) * 0.03, 0.035, (i - 1.5) * 0.17, { jitter: 0.3, ry: i === 3 ? 0.12 : 0 }); for (const s of [-1, 1]) K.box(0.05, 0.055, 0.78 - (s > 0 ? 0.16 : 0), BEAM, s * 0.19, -0.01, s > 0 ? -0.06 : 0.03); }),
    pile: make(9, (K) => { K.cyl(0.048, 0.055, 0.72, PILE, 0, 0.012, 0, { rz: Math.PI / 2, seg: 7 }); K.cyl(0.05, 0.05, 0.02, '#cbb48a', 0.365, 0.012, 0, { rz: Math.PI / 2, seg: 7 }); K.cyl(0.004, 0.045, 0.14, RAW, -0.42, 0.012, 0, { rz: Math.PI / 2, seg: 5 }); }),
    barrel: make(11, (K) => { K.add(lathe([[0.001, 0], [0.065, 0], [0.085, 0.08], [0.065, 0.17], [0.001, 0.17]], 9), '#8a6038', 0.085, 0.03, 0, { rz: Math.PI / 2 }); for (const h of [0.045, 0.125]) K.cyl(0.083, 0.083, 0.014, '#4b4641', 0.085 - h, 0.03, 0, { seg: 9, rz: Math.PI / 2 }); }),
    crate: make(13, (K) => { K.box(0.16, 0.16, 0.16, '#b58a55', 0, 0.02, 0, { jitter: 0.25, rz: 0.35 }); }),
  };
}

export function createWrecks(map, R, { sea = () => null, effects = () => null, ships = () => [] } = {}) {
  const group = new THREE.Group(), batches = new Map(), all = new Map(), o = new THREE.Object3D(); let clock = 0, foam = 0;

  /** Where the pieces of one pier end up: { kind, side, out, yaw, from: where on the pier they were, … }, measured from the building towards the sea. */
  function scatter(w) {
    const rand = mulberry32(w.cell * 31 + (w.kind === 'harbor' ? 7 : 3)), [c, s] = w.dir, long = QUAY[w.kind].jetty, list = [], bell = () => (rand() + rand() + rand()) / 1.5 - 1;
    for (const [kind, n] of Object.entries(MANY[w.kind])) for (let i = 0; i < n; i++) for (let k = 0; k < 40; k++) {
      const out = 0.1 + rand() * (long + 0.1), side = bell() * (0.13 + out * 0.22), x = w.x + c * out - s * side, z = w.z + s * out + c * side, room = kind === 'deck' ? 0.055 : 0.034;
      if (R.shoreAt(x, z) > -0.035 || map.rock?.[map.grid.cellAt(x, z)] || list.some((q) => Math.hypot(q.side - side, q.out - out) < room)) continue;
      if (w.kind === 'fishing' && out > BERTH[0] && out < BERTH[1] && side > BERTH[2] && side < BERTH[3]) continue;
      const from = Math.min(long, 0.1 + (i + rand()) / n * (long - 0.1)); list.push({ kind, side, out, x, z, from, yaw: rand() * 6.28, turn: rand() < 0.5 ? -1 : 1, late: (1 - from / long) * 1.1 + rand() * 0.25, fly: 0.7 + rand() * 0.4, ph: rand() * 6.28, slow: 0.7 + rand() * 0.6, down: false }); break;
    }
    return list;
  }
  function draw() {
    const M = pieces(), near = all.size ? ships() : [], shown = [...all.values()].filter((w) => w.broken || w.gone < 1); if (!shown.length && !batches.size) return;
    for (const [k, geo] of Object.entries(M)) { if (!batches.has(k)) batches.set(k, new Batch(group, geo, materials().ship, { shadow: false })); batches.get(k).begin(shown.reduce((n, w) => n + (MANY[w.kind][k] ?? 0), 0)); }
    for (const w of shown) for (const p of w.list ??= scatter(w)) {
      const [c, s] = w.dir, t = (w.age - p.late) / p.fly, a = clock * 0.22 * p.slow + p.ph; let x = p.x + Math.sin(a) * 0.011 + Math.sin(a * 0.43) * 0.007, z = p.z + Math.cos(a * 0.81) * 0.011;
      let yaw = p.yaw + 0.45 * Math.sin(a * 0.6); const size = HOUSE_SIZE * (1 - (w.broken ? 0 : w.gone));
      for (const q of near) { // a ship pushes it aside
        const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > HULL[0] * HULL[0]) continue; const e = Math.sin(q.yaw), f = Math.cos(q.yaw), along = dx * e + dz * f, over = dx * f - dz * e, wide = HULL[1] * Math.sqrt(Math.max(0, 1 - (along / HULL[0]) ** 2)); if (Math.abs(over) < wide) { const push = (over < 0 ? -1 : 1) * wide - over; x += f * push; z -= e * push; }
      }
      o.rotation.set(0, yaw, 0, 'YXZ');
      if (t < 1) { // still on the pier, or on its way into the water
        const e = Math.max(0, t), x0 = w.x + c * p.from, z0 = w.z + s * p.from, flat = Math.atan2(c, s) + (p.kind === 'pile' ? Math.PI / 2 : 0), wide = 1 - (1 - e) * (1 - e);
        o.position.set(x0 + (x - x0) * wide, w.y * (1 - e * e) + 0.2 * e * (1 - e) * (t > 0 ? 1 : 0), z0 + (z - z0) * wide); o.rotation.set(e * (1 - e) * 5 * p.turn, flat + (yaw - flat) * wide, e * (1 - e) * 4, 'YXZ');
      } else {
        o.position.set(x, 0.0055 + Math.sin(clock * 1.3 * p.slow + p.ph) * 0.0022, z); sea()?.carry(o, 0.05); o.rotation.x += Math.sin(clock * 1.1 * p.slow + p.ph * 2) * 0.09; o.rotation.z = Math.sin(clock * 0.9 * p.slow + p.ph) * 0.11;
        if (!p.down) { p.down = true; if (w.age < SETTLED + 1 && w.fresh) effects()?.splash(x, z, p.kind === 'deck' || p.kind === 'pile' ? 0.9 : 0.35); }
      }
      o.scale.setScalar(Math.max(size, 1e-4)); o.updateMatrix(); batches.get(p.kind).add(o.matrix);
    }
    for (const b of batches.values()) b.end();
  }
  return {
    group,
    /** Every finished harbor and fishing house, whole or not: [{ key, kind: 'harbor' | 'fishing', cell, x, y: height of the deck, z, dir: towards the sea, broken }]. One that was whole the last time breaks before our eyes. */
    set(list) {
      let changed = false; const keys = new Set(list.map((w) => w.key)); for (const [k, w] of all) if (!keys.has(k)) { changed ||= w.broken || w.gone < 1; all.delete(k); }
      for (const w of list) {
        const old = all.get(w.key), same = old?.cell === w.cell; if (same && old.broken === w.broken) continue;
        all.set(w.key, { ...w, list: same && !w.broken ? old.list : null, fresh: same && w.broken, age: same && w.broken ? 0 : 99, gone: same && !w.broken ? 0 : 1 }); changed ||= w.broken || same;
      }
      if (changed) draw();
    },
    update(dt, dist) {
      clock += dt; let some = false, moving = false; for (const w of all.values()) { if (w.broken) { some = true; if (w.age < SETTLED) { w.age += dt; moving = true; } } else if (w.gone < 1) { w.gone = Math.min(1, w.gone + dt / GONE); moving = true; } }
      if (moving || (some && dist < FAR)) draw();
      if (some && dist < FAR && clock > foam) { foam = clock + 0.7; const broken = [...all.values()].filter((w) => w.broken && w.list && w.age >= SETTLED), w = broken[Math.floor(Math.random() * broken.length)], p = w?.list[Math.floor(Math.random() * w.list.length)]; if (p) effects()?.foam(p.x, p.z, 0.03); }
    },
    dispose() { for (const b of batches.values()) b.dispose(); batches.clear(); all.clear(); },
  };
}
