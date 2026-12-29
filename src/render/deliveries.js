// Workers bring their goods to town: on foot, with a handcart, along the roads, and back with an empty cart.
// Only for the eye: nothing here counts goods. The rules say who delivers to which town, the way follows the drawn roads.
import * as THREE from 'three';
import { Batch, materials, shadeGeo } from './people.js';
import { porterModel } from './houseModels.js';

const SIZE = 0.154, PACE = 0.13, REST = 2.2, SIDE = 0.016, REACH = 0.5; // size as other travellers; map units per second; seconds at each end; how far right of the middle they walk; how far a workshop may be from the road
const FAR = 11; // from further away nobody can see them
const GOODS = ['wood', 'brick', 'wool', 'grain', 'ore', 'fish'];
const ROLL = 0.07, LONGEST = 16, QUEUE = 0.075; // loads on their way: map units per second, no longer than this many seconds, distance of carts that wait behind each other
const SMOOTH = (t) => t * t * (3 - 2 * t);

export function createDeliveries(map, R) {
  const group = new THREE.Group(), X = materials(), batches = new Map(), starts = new Map(), col = new THREE.Color(), o = new THREE.Object3D(), m = new THREE.Matrix4(), flat = new THREE.Vector3(0.13, 1, 0.27);
  const batch = (key, geo, mat, extra = 'gait') => { if (!batches.has(key)) batches.set(key, new Batch(group, geo, mat, { shadow: false, extra })); return batches.get(key); };
  let loads = [], waiting = null, begun = false; // carts of setLoads; waiting: resolves when they have arrived
  let trips = [], clock = 0, first = true, raw = false;

  /** Walks the drawn lines of one player's roads outwards from a town: for every point the next one on the way home. */
  function network(lines, town, near = null) { // near(x, z): only along these points
    const ids = new Map(), P = [], links = [];
    const node = ([x, z]) => { const k = `${Math.round(x * 500)},${Math.round(z * 500)}`; let i = ids.get(k); if (i == null) { ids.set(k, i = P.length); P.push([x, z]); links.push([]); } return i; };
    for (const { p } of lines) for (let k = 1, a = node(p[0]); k < p.length; k++) { const b = node(p[k]); if (a !== b && (!near || (near(...p[k]) && near(...p[k - 1])))) { links[a].push(b); links[b].push(a); } a = b; }
    const next = new Int32Array(P.length).fill(-2), queue = []; let best = -1, d = 0.1;
    P.forEach(([x, z], i) => { const e = Math.hypot(x - town.x, z - town.z); if (e < d) { d = e; best = i; } }); if (best >= 0) { next[best] = -1; queue.push(best); }
    for (let q = 0; q < queue.length; q++) for (const j of links[queue[q]]) if (next[j] === -2) { next[j] = queue[q]; queue.push(j); }
    return { P, next };
  }

  /** Way from the yard of a workshop to the inside of the town: { p: [[x, y, z]], at, length, yard } */
  function route(site, net, town) {
    let best = -1, d = REACH;
    net.P.forEach(([x, z], i) => { if (net.next[i] === -2) return; const e = Math.hypot(x - site.x, z - site.z); if (e < d) { d = e; best = i; } });
    if (best < 0) return null;
    const [ax, az] = net.P[best], out = Math.min(site.size * 0.85, d * 0.7) / (d || 1), flatP = [], n = Math.max(2, Math.round(d / 0.03));
    for (let k = 0; k < n; k++) { const f = out + (1 - out) * k / n; flatP.push([site.x + (ax - site.x) * f, site.z + (az - site.z) * f]); }
    const yard = flatP.slice();
    for (let i = best; i >= 0; i = net.next[i]) { const [x, z] = net.P[i]; if (Math.hypot(x - town.x, z - town.z) < town.r * 0.55) break; flatP.push([x, z]); }
    if (flatP.length < 4) return null;
    let q = flatP; for (let k = 0; k < 2; k++) q = q.map((a, i) => (i && i < q.length - 1 ? [(q[i - 1][0] + 2 * a[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * a[1] + q[i + 1][1]) / 4] : a));
    const at = [0]; for (let k = 1; k < q.length; k++) at.push(at[k - 1] + Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1]));
    const pad = (c, r, x, z) => (Math.hypot(x - c.x, z - c.z) < r ? c.y : -9);
    return { p: q.map(([x, z]) => [x, Math.max(R.standAt(x, z), 0.01, pad(site, site.size * (site.mine ? 0.6 : 0.95), x, z), pad(town, town.r * 1.02, x, z)) + 0.004, z]), at, length: at[at.length - 1], yard };
  }

  /** Position and heading at distance s along a way. */
  function spot({ p, at, length }, s) {
    let lo = 1, hi = at.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid] < s) lo = mid + 1; else hi = mid; }
    const a = p[lo - 1], b = p[lo], f = Math.min(1, Math.max(0, (s - at[lo - 1]) / (at[lo] - at[lo - 1] || 1))), a0 = p[Math.max(0, lo - 3)], b0 = p[Math.min(p.length - 1, lo + 2)], l = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]) || 1, dx = (b0[0] - a0[0]) / l, dz = (b0[2] - a0[2]) / l, side = SIDE * (0.3 + 0.7 * Math.min(1, Math.max(0, (length - s - 0.12) * 10)));
    return { x: a[0] + (b[0] - a[0]) * f - dz * side, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f + dx * side, turn: Math.atan2(dx, dz), tilt: -Math.atan2(b0[1] - a0[1], l) };
  }
  const settle = () => { const done = waiting; waiting = null; done?.(); };

  function draw() {
    const count = {}; for (const t of [...trips, ...loads]) count[t.good] = (count[t.good] ?? 0) + 1;
    if (!trips.length && !loads.length && !batches.size) return;
    const M = porterModel(raw), solid = batch('solid', M.solid, X.walk), cloth = batch('cloth', M.cloth, X.walkCloth), shade = batch('shade', shadeGeo, X.shade, null), kinds = Object.entries(M.loads).map(([k, g]) => [k, batch(`load|${k}|${raw}`, g, X.walk)]);
    for (const b of [solid, cloth, shade]) b.begin(trips.length + loads.length); for (const [k, b] of kinds) b.begin(count[k] ?? 0);
    const load = Object.fromEntries(kinds);
    for (const t of loads) {
      if (t.in <= 0) continue; const q = spot(t.way, t.s), gait = t.t < 1 ? (t.s + 0.001) * 4.2 : 0; o.position.set(q.x, q.y, q.z); o.rotation.set(q.tilt, q.turn, 0, 'YXZ'); o.scale.setScalar(SIZE * t.in); o.updateMatrix();
      solid.add(o.matrix, null, gait); cloth.add(o.matrix, col.set(t.color), gait); shade.add(m.copy(o.matrix).scale(flat)); load[t.good]?.add(o.matrix, null, gait);
    }
    for (const t of trips) {
      const { p, at, length, start } = t.way, walk = length / PACE, all = 2 * (walk + REST), s = (clock - start) % all; // to town, rest, back, rest
      const back = s >= walk + REST, u = back ? s - walk - REST : s, going = u < walk, done = going ? u * PACE : length, along = back ? length - done : done, turn = going ? 0 : SMOOTH(Math.min(1, (u - walk) / 1.1));
      let lo = 1, hi = at.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid] < along) lo = mid + 1; else hi = mid; }
      const a = p[lo - 1], b = p[lo], f = Math.min(1, Math.max(0, (along - at[lo - 1]) / (at[lo] - at[lo - 1] || 1))), a0 = p[Math.max(0, lo - 3)], b0 = p[Math.min(p.length - 1, lo + 2)], l = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]) || 1, dir = back ? -1 : 1, dx = (b0[0] - a0[0]) / l * dir, dz = (b0[2] - a0[2]) / l * dir;
      const side = SIDE * (1 - 2 * turn) * (0.3 + 0.7 * Math.min(1, Math.max(0, (length - along - 0.12) * 10))); // (closer to the middle in the gate)
      // turning round, they change to the other side of the road
      o.position.set(a[0] + (b[0] - a[0]) * f - dz * side, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + dx * side);
      o.rotation.set(-Math.atan2((b0[1] - a0[1]) * dir, l) * (1 - 2 * turn), Math.atan2(dx, dz) + turn * Math.PI, 0, 'YXZ'); o.scale.setScalar(SIZE); o.updateMatrix();
      const gait = going ? (done + 0.001) * 4.2 : 0; solid.add(o.matrix, null, gait); cloth.add(o.matrix, col.set(t.color), gait); shade.add(m.copy(o.matrix).scale(flat));
      if (back ? !going && turn > 0.6 : going || turn < 0.6) load[t.good]?.add(o.matrix, null, gait);
    }
    for (const b of batches.values()) b.end();
  }

  return {
    group,
    /**
     * list: game.deliveries(), [{ id, player, good, home, cells }]; siteOf(id) → plot of the workshop; towns: [{ id, x, y, z, r }]; lines: the drawn roads [{ p, color }].
     * Whoever is on the way already walks on. Returns the points between workshops and roads, where no tree should stand.
     */
    set(list, siteOf, towns, lines, colors) {
      const nets = new Map(), next = [];
      for (const w of list) {
        const color = colors?.[w.player], site = siteOf(w.id), town = towns.find((t) => t.id === w.home); if (!site || !town || !GOODS.includes(w.good)) continue;
        if (!nets.has(w.home)) nets.set(w.home, network(lines.filter((l) => l.color === color), town));
        const way = route(site, nets.get(w.home), town); if (!way) continue;
        const known = starts.get(w.id), cycle = 2 * (way.length / PACE + REST);
        way.start = known?.cell === site.cell ? known.start : first ? clock - ((w.id * 0.618) % 1) * cycle : clock; // on loading a game they are already under way
        next.push({ id: w.id, cell: site.cell, good: w.good, color, way });
      }
      first = false; starts.clear(); for (const t of next) starts.set(t.id, { cell: t.cell, start: t.way.start });
      trips = next; draw(); return trips.flatMap((t) => t.way.yard);
    },
    /**
     * Goods under way, one cart each: [{ id, player, good, cells: the whole way, workshop first, town last, from, at: index in cells one turn ago and now }]. A new `at` further on makes the cart roll there, a new cart comes from `from`; at the last
     * index it goes into the town and is gone; everything else shows at once. Resolves when all have arrived.
     */
    setLoads(list, siteAt, towns, lines, colors) {
      const old = new Map(loads.map((t) => [t.id, t])), nets = new Map(), next = [], before = waiting, ran = begun; waiting = null; begun = true;
      for (const w of list) {
        const color = colors?.[w.player], [cx, cz] = [map.grid.centerX(w.cells.at(-1)), map.grid.centerZ(w.cells.at(-1))], town = towns.filter((t) => !t.part).reduce((a, t) => (!a || Math.hypot(t.x - cx, t.z - cz) < Math.hypot(a.x - cx, a.z - cz) ? t : a), null), site = siteAt(w.cells[0]) ?? { x: map.grid.centerX(w.cells[0]), z: map.grid.centerZ(w.cells[0]), y: -9, size: 0.08 }; if (!town || !GOODS.includes(w.good)) continue;
        const key = w.cells.join(); if (!nets.has(key)) {
          const by = new Set(w.cells.flatMap((c) => map.grid.within(c, 0.16))), near = (x, z) => by.has(map.grid.cellAt(x, z)), way = route(site, network(lines.filter((l) => l.color === color), town, near), town); // along the road that the rules chose
          if (way) { let k = 0; way.stops = w.cells.map((c, i) => { if (!i) return 0; if (i === w.cells.length - 1) return way.length; const x = map.grid.centerX(c), z = map.grid.centerZ(c); let d = 9, best = k; for (let j = k; j < way.p.length; j++) { const e = Math.hypot(way.p[j][0] - x, way.p[j][2] - z); if (e < d - 1e-6) { d = e; best = j; } } k = best; return way.at[k]; }); }
          nets.set(key, way);
        }
        const way = nets.get(key); if (!way) continue; const at = Math.min(w.cells.length - 1, Math.max(0, w.at ?? 0)), was = old.get(w.id), last = at === w.cells.length - 1;
        next.push({ id: w.id, good: w.good, color, way, key, at, last, goal: way.stops[at], from: was && was.key === key && was.at <= at ? (was.at === at ? was.from ?? 0 : was.s) : !was && ran && w.from != null && w.from < at ? way.stops[Math.max(0, w.from)] : null, was: was?.at === at ? was : null });
      }
      // carts that would stand in the same place wait behind each other
      const taken = []; for (const t of next.filter((t) => !t.last).sort((a, b) => b.goal - a.goal)) { for (let n = 0; n < 12; n++) { const q = spot(t.way, t.goal); if (t.goal <= 0 || !taken.some((r) => Math.hypot(r.x - q.x, r.z - q.z) < QUEUE * 0.9)) break; t.goal = Math.max(0, t.goal - QUEUE); } taken.push(spot(t.way, t.goal)); }
      for (const t of next) { if (t.from != null && t.was && t.was.t < 1) { t.t = t.was.t; t.s = t.was.s; t.time = t.was.time; } else if (t.from != null && !t.was && t.goal > t.from + 0.005) { t.t = 0; t.s = t.from; t.time = Math.min(LONGEST, (t.goal - t.from) / ROLL + 0.25); } else { t.t = 1; t.s = t.goal; } t.in = t.last && t.t >= 1 ? 0 : 1; }
      loads = next; draw(); if (!loads.some((t) => t.t < 1)) { before?.(); return Promise.resolve(); }
      return new Promise((ok) => { waiting = () => { before?.(); ok(); }; setTimeout(ok, (LONGEST + 1) * 1000); });
    },
    /** Yards of the waiting carts, where no tree should stand. */
    get yards() { return loads.flatMap((t) => t.way.yard); },
    /** Where the carts are: [{ id, x, y, z }] */
    get carts() { return loads.filter((t) => t.in > 0).map((t) => ({ id: t.id, ...spot(t.way, t.s) })); },
    setTiers(on) { if (raw !== !!on) { raw = !!on; for (const [k, b] of batches) if (k.startsWith('load')) { b.begin(0); b.end(); } if (trips.length) draw(); } },
    get count() { return trips.length; },
    update(dt, dist) {
      clock += dt; group.visible = dist < FAR; let rolls = false;
      for (const t of loads) if (t.t < 1) { rolls = true; t.t = Math.min(1, t.t + dt / t.time); t.s = t.from + (t.goal - t.from) * SMOOTH(t.t); if (t.last) t.in = Math.min(1, (1 - t.t) * 8); }
      if ((trips.length || rolls) && group.visible) draw(); if (rolls && !loads.some((t) => t.t < 1)) settle();
    },
    dispose() { settle(); for (const b of batches.values()) b.dispose(); },
  };
}
