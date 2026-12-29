// Foreign merchant ships: junks with a dark hull, a high stern and two fan-shaped sails in cream and green, so that nobody takes them for a player's ship.
import * as THREE from 'three';
import { kit, merge } from './houseModels.js';
import { Batch, materials } from './people.js';
import { HealthBars } from './healthBars.js';
import { seaRoute } from '../map/shore.js';

const LONG = 0.25, PACE = 0.8, SHORTEST = 1.2, LONGEST = 5; // size (the players' ships: 0.2); map units and limits in seconds for a voyage
const HULL = '#3a211c', RIM = '#c9973a', DECK = '#a07a4c', CREAM = '#efe2c0', GREEN = '#1f7a68', ROOF = '#2b6a5c';
let model = null;
function junk() {
  if (model) return model;
  const K = kit(23), W = 0.38, N = 16, T = [-1, -0.8, -0.4, 0.4, 0.8, 1];
  const half = (s) => W / 2 * (s > 0 ? 1 - 0.62 * s ** 2.4 : 1 - 0.36 * (-s) ** 2.6), rim = (s) => 0.1 + (s < 0 ? 0.2 : 0.12) * Math.abs(s) ** 2.2, keel = (s) => -0.07 + 0.13 * Math.abs(s) ** 3;
  const y = (s, t) => keel(s) + (rim(s) - keel(s)) * Math.abs(t) ** 2.6;
  const sheet = (rows, color, opt) => { // rows of points with the same length
    const n = rows[0].length, v = [], q = []; rows.forEach((r, i) => r.forEach((p, j) => { v.push(...p); if (i && j) { const a = (i - 1) * n + j - 1; q.push(a, a + 1, a + n, a + n, a + 1, a + n + 1); } }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(q); const f = g.toNonIndexed(); f.computeVertexNormals(); K.add(f, color, 0, 0, 0, opt);
  };
  const along = Array.from({ length: N + 1 }, (_, i) => i / N * 2 - 1);
  for (let j = 0; j < T.length - 1; j++) sheet(along.map((s) => [T[j], T[j + 1]].map((t) => [half(s) * t, y(s, t), s / 2])), j === 0 || j === T.length - 2 ? '#7d2f22' : HULL, { jitter: 0.1 });
  for (const e of [-1, 1]) sheet(along.map((s) => [[half(s) * e * 0.97, rim(s) - 0.004, s / 2], [half(s) * e * 1.07, rim(s) + 0.016, s / 2]]), RIM, { jitter: 0.06 });
  for (const e of [-1, 1]) sheet([-1, -0.5, 0, 0.5, 1].map((t) => [[half(e) * t, y(e, t), e / 2], [half(e) * t, rim(e), e / 2]]), '#7d2f22', { jitter: 0.08 }); // flat ends
  sheet(along.slice(1, -1).map((s) => [[-half(s) * 0.93, Math.max(0.055, rim(s) - 0.05), s / 2], [half(s) * 0.93, Math.max(0.055, rim(s) - 0.05), s / 2]]), DECK, { jitter: 0.12 });
  // cabin on the stern with a curved roof and a lantern
  K.box(0.22, 0.1, 0.17, '#8a4a30', 0, 0.25, -0.36); for (const e of [-1, 1]) K.box(0.004, 0.045, 0.05, '#f2c65e', e * 0.111, 0.255, -0.36, { jitter: 0 }); K.box(0.05, 0.07, 0.004, '#3c2016', 0, 0.24, -0.273);
  sheet([-1, -0.6, -0.2, 0.2, 0.6, 1].map((u) => { const h = 0.375 - 0.085 * Math.abs(u) ** 0.7 + 0.02 * u ** 4; return [[u * 0.15, h, -0.48], [u * 0.15, h - 0.008, -0.36], [u * 0.15, h, -0.24]]; }), ROOF, { jitter: 0.12 });
  K.box(0.014, 0.016, 0.26, RIM, 0, 0.375, -0.36); K.cyl(0.02, 0.02, 0.035, '#e8562c', 0, 0.4, -0.5, { seg: 8 }); K.cyl(0.004, 0.004, 0.12, HULL, 0, 0.35, -0.5, { seg: 4 });
  // masts with battened sails, set at an angle to be seen from every side
  const mast = (z, tall, wide, turn) => {
    K.cyl(0.009, 0.015, tall, '#5a3a24', 0, 0.06 + tall / 2, z, { seg: 7 });
    K.at(0, 0, z, turn, () => {
      const P = 6, low = 0.2, high = tall - 0.03 - low, at = (k, u) => { const v = k / P, w = wide * (0.86 + 0.32 * v - 0.42 * v ** 3), lift = 0.05 * (1 - v) * u + (0.06 + 0.16 * v) * v * (u - 0.3); return [w * (u - 0.3), low + high * v * 0.94 + lift, 0.018 + 0.05 * Math.sin(Math.PI * u)]; };
      for (let k = 0; k < P; k++) sheet([k, k + 1].map((r) => [0, 0.25, 0.5, 0.75, 1].map((u) => at(r, u))), k % 2 ? GREEN : CREAM, { jitter: 0.05 });
      for (let k = 0; k <= P; k++) { const a = new THREE.Vector3(...at(k, 0)), b = new THREE.Vector3(...at(k, 1)), g = new THREE.CylinderGeometry(0.005, 0.005, a.distanceTo(b) * 1.03, 4); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); const m = a.add(b).divideScalar(2); g.translate(m.x, m.y, m.z + 0.006); K.add(g, '#5a3a24'); }
    });
    K.add(new THREE.ConeGeometry(0.022, 0.15, 4), RIM, 0, 0.06 + tall, z - 0.07, { rx: -Math.PI / 2, jitter: 0 });
  };
  mast(-0.06, 0.9, 0.5, 0.5); mast(0.29, 0.66, 0.34, 0.5);
  // goods on deck
  for (const [x, z, c] of [[-0.08, 0.1, '#b9552f'], [-0.03, 0.14, '#c8673c'], [0.09, 0.08, '#3f7f9a']]) { K.cyl(0.028, 0.018, 0.05, c, x, 0.085, z, { seg: 8 }); K.cyl(0.014, 0.024, 0.016, c, x, 0.117, z, { seg: 8 }); }
  K.box(0.07, 0.05, 0.06, '#7a5534', 0.08, 0.082, 0.16); K.box(0.06, 0.04, 0.05, '#8d6540', -0.09, 0.077, 0.2);
  return (model = merge(K.solid));
}

/** @param berth (id of a harbor) => its place, or null; @param ships () => [{ x, z }]: the players' ships */
export function createMerchants(map, { berth = () => null, ships = () => [], sea = () => null, model = junk, size: SIZE = LONG } = {}) {
  const { grid } = map, group = new THREE.Group(), all = new Map(), o = new THREE.Object3D(); let batch = null, first = true, dirty = false, tossed = false; const bars = new HealthBars(group);
  /** Where a merchant lies: at the jetty on the free side, otherwise where its cell is. */
  function spot(m, id) {
    const q = m.harbor == null ? null : berth(m.harbor), cx = grid.centerX(m.cell), cz = grid.centerZ(m.cell);
    if (q && Math.hypot(grid.centerX(q.sea) - cx, grid.centerZ(q.sea) - cz) < 0.6) { // the rules may put it a few cells beside the jetty
      const [c, s] = q.dir, d = q.jetty - 0.1, taken = [...ships(), ...[...all.values()].filter((t) => t.id !== id && !t.gone).map((t) => t.goal)];
      for (const e of [1, -1]) { const x = q.x + c * d - s * e * 0.102, z = q.z + s * d + c * e * 0.102; if (!taken.some((t) => Math.hypot(t.x - x, t.z - z) < 0.15)) return { x, z, yaw: Math.atan2(c, s) }; }
      return { x: q.x + c * (q.jetty + 0.3), z: q.z + s * (q.jetty + 0.3), yaw: Math.atan2(-s, c) }; // both sides are taken: it waits off the end
    }
    return { x: cx, z: cz, yaw: null };
  }
  /** A smooth way over open water, or straight ahead if there is none. */
  function voyage(t, from, to, given) {
    const cells = given?.length > 1 ? given : seaRoute(map, from, to, 14) ?? []; let p = [[t.x, t.z], ...cells.slice(1, -1).map((i) => [grid.centerX(i), grid.centerZ(i)]), [t.goal.x, t.goal.z]]; if (p.length === 2) p.splice(1, 0, [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]);
    for (let n = 0; n < 12; n++) p = p.map((a, k) => (k && k < p.length - 1 ? [(p[k - 1][0] + 2 * a[0] + p[k + 1][0]) / 4, (p[k - 1][1] + 2 * a[1] + p[k + 1][1]) / 4] : a));
    const at = [0]; for (let k = 1; k < p.length; k++) at.push(at[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    const length = at.at(-1); return length < 0.01 ? null : { p, at, length, k: 1, t: 0, yaw: t.yaw, seconds: Math.min(LONGEST, Math.max(SHORTEST, length / PACE)) };
  }
  const turn = (a, b, f) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f, ease = (t) => t * t * (3 - 2 * t);
  function draw() {
    if (!batch) { if (!all.size) return; batch = new Batch(group, model(), materials().ship, { shadow: false }); }
    bars.begin(); batch.begin(all.size); for (const t of all.values()) { if (t.size <= 0 || t.sink >= 1) continue; const k = t.sink ?? 0, e = k * k; o.position.set(t.x, -0.32 * e, t.z); o.rotation.set(-0.95 * Math.min(1, k * 1.4) ** 2, t.yaw + 9 * e, 0.5 * Math.sin(k * 5) * k, 'YXZ'); if (!k) { sea()?.carry(o, SIZE); if (!t.gone) bars.add(t.x, o.position.y + SIZE * 1.2, t.z, t.health); } o.scale.setScalar(SIZE * ease(t.size) * (1 - 0.35 * e)); o.updateMatrix(); batch.add(o.matrix); } batch.end(); bars.end(); dirty = false;
  }
  return {
    group,
    /** list: [{ id, cell, harbor, cells }]; cells, if given, is the way it sailed. A changed cell means that the ship sails there; missing ones disappear. */
    set(list) {
      const stay = new Set(list.map((m) => m.id)); for (const [id, t] of all) t.gone = !stay.has(id);
      for (const m of list) {
        let t = all.get(m.id); const goal = spot(m, m.id);
        if (!t) { t = { id: m.id, cell: m.cell, goal, x: goal.x, z: goal.z, yaw: goal.yaw ?? (m.id * 1.7) % 6.28, way: null, size: first ? 1 : 0 }; all.set(m.id, t); dirty = true; continue; }
        // one that already lies at its place stays there, also when a ship comes alongside
        if (t.cell === m.cell && t.harbor === m.harbor && (t.goal.yaw == null) === (goal.yaw == null)) continue;
        const from = t.cell; t.cell = m.cell; t.goal = goal; t.way = voyage(t, from, m.cell, m.cells); if (!t.way && goal.yaw != null) t.yaw = goal.yaw; dirty = true;
      }
      for (const m of list) { const t = all.get(m.id); t.harbor = m.harbor; if (t.health !== m.health) { t.health = m.health; dirty = true; } }
      if (list.length) first = false; if (dirty) draw();
    },
    /** It spins and goes down like a player's ship and stays out of sight until it has left the list. Null if there is no such merchant. */
    sink(id) { const t = all.get(id); if (!t || t.gone || t.sink != null) return null; t.sink = 0; return new Promise((done) => { t.done = done; setTimeout(done, 4000); }); },
    /** Where the merchants lie or are heading. */
    get places() { return [...all.values()].filter((t) => !t.gone && t.sink == null).map((t) => ({ id: t.id, x: t.goal.x, z: t.goal.z, yaw: t.goal.yaw ?? t.yaw, now: t })); },
    update(dt) {
      for (const [id, t] of all) {
        if (t.sink != null) { if (t.gone) { all.delete(id); t.done(); dirty = true; } else if (t.sink < 1) { t.sink = Math.min(1, t.sink + dt / 2.2); dirty = true; if (t.sink >= 1) t.done(); } continue; }
        const size = Math.min(1, Math.max(0, t.size + (t.gone ? -dt : dt) / 0.8)); if (size !== t.size) { t.size = size; dirty = true; } if (t.gone && !size) { all.delete(id); dirty = true; continue; }
        const w = t.way; if (!w) continue; dirty = true; w.t = Math.min(1, w.t + dt / w.seconds);
        const d = ease(w.t) * w.length; while (w.k < w.at.length - 1 && w.at[w.k] < d) w.k++;
        const a = w.p[w.k - 1], b = w.p[w.k], f = (d - w.at[w.k - 1]) / (w.at[w.k] - w.at[w.k - 1] || 1), a0 = w.p[Math.max(0, w.k - 3)], b0 = w.p[Math.min(w.p.length - 1, w.k + 2)];
        t.x = a[0] + (b[0] - a[0]) * f; t.z = a[1] + (b[1] - a[1]) * f; const ahead = Math.atan2(b0[0] - a0[0], b0[1] - a0[1]);
        t.yaw = turn(w.yaw, ahead, Math.min(1, w.t / 0.2)); if (t.goal.yaw != null) t.yaw = turn(t.yaw, t.goal.yaw, ease(Math.max(0, (w.t - 0.7) / 0.3))); if (w.t >= 1) t.way = null;
      }
      const rough = !!sea()?.rough; if (dirty || (all.size && (rough || tossed))) draw(); tossed = rough;
    },
    dispose() { batch?.dispose(); bars.dispose(); all.clear(); },
  };
}
