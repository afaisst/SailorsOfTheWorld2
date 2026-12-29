// Towns (cottages in a palisade) and cities (a castle town in a stone wall). Built from a handful of instanced
// parts; the wall leaves a gate wherever one of the player's roads arrives.
import * as THREE from 'three';
import { kit, merge } from './houseModels.js';
import { Batch, materials, groundGeo } from './people.js';
import { createTowns, corePlan } from './towns.js';

const SCALE = 0.565, MODEL = { town: 0.24, city: 0.3 }; // radius as modelled
export const SETTLEMENT = { town: MODEL.town * SCALE, city: MODEL.city * SCALE }; // radius in map units
export const CLEARING = 0.36; // no trees this close to the centre (the rules give no timber there)
const SEGMENTS = { town: 20, city: 16 }, TAU = Math.PI * 2;

let parts = null;
/** Every part: solid geometry plus the roofs and flags in the player's colour. Sizes as modelled. */
function models() {
  if (parts) return parts;
  const make = (seed, f) => { const K = kit(seed), roof = []; f(K, roof); return { solid: merge(K.solid), roof: merge(roof), lights: K.lights.length ? merge(K.lights.map((g) => (g.deleteAttribute('color'), g))) : null }; };
  const cone = (K, roof, r, h, x, y, z, seg = 12) => K.add(new THREE.ConeGeometry(r, h, seg, 3), '#ffffff', x, y + h / 2, z, { to: roof, jitter: 0.3 });
  const cottage = (w, d, h, wall) => (K, roof) => {
    const n = K.solid.length; K.house({ w, d, h, rise: d * 0.75, wall, roof: '#ffffff', door: w * 0.14, windows: [-w * 0.24] });
    roof.push(...K.solid.splice(n + 2, 2)); // the two roof slabs
    K.chimney(-w * 0.3, h + d * 0.3, -d * 0.12, d * 0.65);
  };
  const flag = (K, roof, x, y, z, h) => { K.cyl(0.01, 0.013, h, '#3d2c1e', x, y + h / 2, z, { seg: 6 }); const s = new THREE.Shape([[0, 0], [0.34, 0.1], [0, 0.2]].map(([a, b]) => new THREE.Vector2(a, b))); K.add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), '#ffffff', x, y + h - 0.21, z, { to: roof, jitter: 0 }); };
  const seg = (r, n) => 2 * r * Math.sin(Math.PI / n);
  parts = {
    cottageA: make(1, cottage(0.62, 0.44, 0.3, '#e3d6ba')), cottageB: make(2, cottage(0.5, 0.42, 0.42, '#c9a878')),
    well: make(3, (K, roof) => { K.cyl(0.11, 0.12, 0.12, '#8a8274', 0, 0.06, 0); K.cyl(0.085, 0.085, 0.01, '#20303a', 0, 0.121, 0); for (const s of [-1, 1]) K.box(0.025, 0.28, 0.025, '#5a4129', s * 0.1, 0.14, 0); cone(K, roof, 0.17, 0.12, 0, 0.27, 0, 4); flag(K, roof, 0.3, 0, 0, 1); }),
    fence: make(4, (K) => { const L = seg(MODEL.town, SEGMENTS.town) * 4.2, n = 6; for (let i = 0; i < n; i++) { const h = 0.2 + K.rand() * 0.04, x = ((i + 0.5) / n - 0.5) * L; K.cyl(0.026, 0.028, h, '#8a6540', x, h / 2, 0, { seg: 5 }); K.cyl(0.001, 0.026, 0.05, '#c9a06a', x, h + 0.025, 0, { seg: 5 }); } }),
    gate: make(5, (K) => { for (const s of [-1, 1]) K.box(0.05, 0.36, 0.05, '#6a4a2e', s * 0.24, 0.18, 0); K.box(0.6, 0.045, 0.055, '#5a4129', 0, 0.36, 0); }),
    wall: make(6, (K) => { const L = seg(MODEL.city, SEGMENTS.city) * 4.2; K.add(new THREE.BoxGeometry(L, 0.28, 0.07, 5, 4, 1), '#b8b0a0', 0, 0.14, 0, { jitter: 0.22 }); for (let i = 0; i < 4; i++) K.box(L / 8, 0.06, 0.07, '#a8a090', ((i + 0.5) / 4 - 0.5) * L, 0.31, 0); }),
    arch: make(7, (K, roof) => { for (const s of [-1, 1]) { K.add(new THREE.CylinderGeometry(0.1, 0.11, 0.46, 10, 5), '#aaa292', s * 0.25, 0.23, 0, { jitter: 0.22 }); cone(K, roof, 0.14, 0.2, s * 0.25, 0.46, 0, 10); } K.box(0.42, 0.13, 0.1, '#b8b0a0', 0, 0.33, 0); K.box(0.4, 0.05, 0.05, '#33231a', 0, 0.25, 0.04); }),
    tower: make(8, (K, roof) => { K.add(new THREE.CylinderGeometry(0.11, 0.125, 0.5, 10, 6), '#aaa292', 0, 0.25, 0, { jitter: 0.22 }); K.cyl(0.13, 0.115, 0.07, '#b8b0a0', 0, 0.53, 0, { seg: 10 }); cone(K, roof, 0.155, 0.28, 0, 0.56, 0, 10); }),
    keep: make(9, (K, roof) => {
      K.add(new THREE.BoxGeometry(0.56, 0.72, 0.46, 6, 8, 5), '#c2baa9', 0, 0.36, 0, { jitter: 0.2 }); K.box(0.62, 0.06, 0.52, '#a8a090', 0, 0.73, 0);
      K.add(new THREE.ConeGeometry(0.4, 0.34, 4, 3).rotateY(Math.PI / 4).scale(1, 1, 0.82), '#ffffff', 0, 0.93, 0, { to: roof, jitter: 0.3 });
      for (const [x, z, h] of [[-0.3, 0.24, 0.92], [0.3, -0.22, 1.08]]) { K.add(new THREE.CylinderGeometry(0.1, 0.11, h, 10, 8), '#aaa292', x, h / 2, z, { jitter: 0.22 }); cone(K, roof, 0.145, 0.3, x, h, z, 10); }
      K.box(0.16, 0.26, 0.03, '#33231a', 0.03, 0.13, 0.235); for (const x of [-0.1, 0.14]) for (const y of [0.42, 0.58]) K.window(0.06, 0.09, x, y, 0.232); flag(K, roof, 0.3, 1.3, -0.22, 0.4);
    }),
  };
  return parts;
}

/** All parts of one settlement: [part, angle around the centre, distance, own turn, size] */
function plan(t, ways) {
  const city = t.kind === 'city', r = MODEL[t.kind], n = SEGMENTS[t.kind], out = [], gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const S = 0.235, edge = r * 0.97, gates = new Set(ways.map((a) => ((Math.round(a / TAU * n) % n) + n) % n));
  for (let i = 0; i < n; i++) { const a = i / n * TAU; if (gates.has(i)) out.push([city ? 'arch' : 'gate', a, edge, a, S * (city ? 0.86 : 0.62)]); else { out.push([city ? 'wall' : 'fence', a, edge, a, S]); if (city && i % 4 === 2 && !gates.has((i + 1) % n) && !gates.has(i - 1)) out.push(['tower', a, edge, a, S]); } }
  const clear = (a, w) => ways.every((b) => gap(a, b) > w);
  if (city) { // the keep opposite the main gate, cottages where there is room
    const back = ways[0] + Math.PI; out.push(['keep', back, 0.075, ways[0], S * 0.95]);
    for (const [d, k] of [[1.25, 'cottageB'], [-1.25, 'cottageA'], [0.62, 'cottageA'], [-0.62, 'cottageB']]) if (clear(ways[0] + d, 0.45)) out.push([k, ways[0] + d, 0.2, ways[0] + d + Math.PI, S * 0.62]);
  } else {
    out.push(['well', 0, 0, ways[0], S * 0.8]); let i = 0;
    for (let k = 1, last = ways[0] - 9; k < 24; k++) { const a = ways[0] + k / 24 * TAU; if (a - last < 1.22 || !clear(a, ways.length > 2 ? 0.5 : 0.78)) continue; last = a; out.push([(t.id + i++) % 2 ? 'cottageA' : 'cottageB', a, 0.145, a + Math.PI, S * 0.72]); }
  }
  return out;
}

/** A whole town or city as one shape, main gate towards +Z; attribute `roof` = 1 where the player's colour goes. */
const ghosts = {};
export function ghostGeometry(kind, tiles = false, silo = 0) { // tiles: a new town of 2 x 2 tiles instead of the round one
  const name = tiles ? `tiles${silo}` : kind; if (ghosts[name]) return ghosts[name];
  const M = models(), o = new THREE.Object3D(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), pos = [], nor = [], col = [], roof = [];
  o.rotation.order = 'YXZ';
  const parts = tiles ? corePlan(silo).map((p) => [p.edge ?? M[p.part], p.x, p.z, p.turn, p.size, p.tall]) : plan({ id: 0, kind }, [0]).map(([k, a, d, turn, size]) => [M[k], Math.sin(a) * d * SCALE, Math.cos(a) * d * SCALE, turn, size * SCALE]);
  for (const [model, x, z, turn, size, tall = size] of parts) {
    o.position.set(x, 0, z); o.rotation.set(0, turn, 0); o.scale.set(size, tall, size); o.updateMatrix(); nm.getNormalMatrix(o.matrix);
    for (const q of ['solid', 'roof']) { const g = model[q]; if (!g) continue; const { position: P, normal: N, color: C } = g.attributes, ix = g.index; for (let j = 0, l = ix ? ix.count : P.count; j < l; j++) { const i = ix ? ix.getX(j) : j; v.fromBufferAttribute(P, i).applyMatrix4(o.matrix); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(C.getX(i), C.getY(i), C.getZ(i)); roof.push(q === 'roof' ? 1 : 0); } }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['roof', roof, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w));
  return (ghosts[name] = g);
}

export function createSettlements(map, R) {
  const { grid } = map, group = new THREE.Group(), X = materials(), M = models(), batches = new Map(), col = new THREE.Color(), base = new THREE.Matrix4(), o = new THREE.Object3D(), m = new THREE.Matrix4();
  const ground = new Batch(group, groundGeo, X.ground), roofMat = X.roof;
  for (const [k, g] of Object.entries(M)) for (const [p, mat] of [['solid', X.solid], ['roof', roofMat], ['lights', X.light]]) if (g[p]) batches.set(`${k}|${p}`, new Batch(group, g[p], mat, { shadow: p !== 'lights' }));
  const towns = createTowns(map, R, M); group.add(towns.group); // settlements that grow by refineries
  let list = [], colors = [], roads = [], growing = new Map(), empty = true;
  const gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  /** Directions in which the player's roads leave the settlement. */
  function exits(t) {
    const out = [];
    for (const r of roads) {
      if (r.player != null && r.player !== t.player) continue;
      r.cells.forEach((c, k) => { if (c !== t.cell) return; for (const s of [-1, 1]) { const e = r.cells[k + s * 3] ?? r.cells[k + s * 2] ?? r.cells[k + s]; if (e == null) continue; const a = Math.atan2(grid.centerX(e) - grid.centerX(c), grid.centerZ(e) - grid.centerZ(c)); if (!out.some((b) => gap(a, b) < 0.5)) out.push(a); } });
    }
    return out;
  }
  const gates = (t) => { const w = exits(t); return w.length ? w : [((t.cell * 0.618) % 1 - 0.5) * 1.6]; };
  function place(t) {
    const x = grid.centerX(t.cell), z = grid.centerZ(t.cell), r = SETTLEMENT[t.kind]; let lo = 9, hi = -9;
    for (let k = 0; k < 17; k++) { const d = k ? r * (k < 9 ? 0.5 : 1) : 0, y = R.heightAt(x + Math.cos(k * 0.785) * d, z + Math.sin(k * 0.785) * d); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const y = Math.max(lo + (hi - lo) * 0.92, 0.02) + 0.006; return { x, y, z, r, deep: y - lo + 0.03 };
  }
  function draw() {
    const all = list.map((t) => ({ t, at: place(t), plan: plan(t, gates(t)) })), count = {}; for (const { plan: p } of all) for (const [k] of p) count[k] = (count[k] ?? 0) + 1;
    ground.begin(all.length); for (const [k, b] of batches) b.begin(count[k.split('|')[0]] ?? 0);
    for (const { t, at, plan: p } of all) {
      const g = (growing.get(t.id) ?? 1) - 1, pop = Math.max(0.01, 1 + 2.7 * g * g * g + 1.7 * g * g); col.set(colors[t.player]);
      base.makeScale(pop * SCALE, pop * SCALE, pop * SCALE).setPosition(at.x, at.y, at.z);
      for (const [k, a, d, turn, size] of p) { o.position.set(Math.sin(a) * d, 0, Math.cos(a) * d); o.rotation.set(0, turn, 0); o.scale.setScalar(size); o.updateMatrix(); m.multiplyMatrices(base, o.matrix); for (const q of ['solid', 'roof', 'lights']) batches.get(`${k}|${q}`)?.add(m, q === 'roof' ? col : null); }
      m.makeScale(at.r * 1.08, at.deep, at.r * 1.08).setPosition(at.x, at.y, at.z); ground.add(m, col.set(t.kind === 'city' ? '#94897a' : '#7d6846'));
    }
    ground.end(); for (const b of batches.values()) b.end();
  }
  return {
    group, exits, inCity: towns.inCity, cities: towns.cities,
    set(all, newColors) {
      towns.set(all.filter((t) => t.refineries), newColors, empty); const next = all.filter((t) => !t.refineries); empty = false;
      const old = new Map(list.map((t) => [t.id, t.kind])); if (newColors) colors = newColors;
      if (list.length) for (const t of next) if (old.get(t.id) !== t.kind) growing.set(t.id, 0); // new or grown ones pop up
      list = next.map((t) => ({ ...t })); draw();
    },
    setRoads(r, lines = []) { roads = r; if (list.length) draw(); towns.setLines(lines); },
    circles() { return list.map((t) => ({ id: t.id, y: place(t).y, x: grid.centerX(t.cell), z: grid.centerZ(t.cell), r: SETTLEMENT[t.kind] })).concat(towns.circles()); },
    /** true when a building has just finished growing */
    update(dt, dist) { const done = towns.update(dt, dist); if (!growing.size) return done; for (const [id, t] of growing) { if (t >= 1) growing.delete(id); else growing.set(id, Math.min(1, t + dt / 0.7)); } draw(); return done || !growing.size; },
    dispose() { towns.dispose(); ground.dispose(); for (const b of batches.values()) b.dispose(); },
  };
}
