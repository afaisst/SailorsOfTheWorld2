// Towns that grow: 2 x 2 tiles in the middle, refineries joined on, and one fence (or city wall) around everything, with a gate
// wherever a road comes through. Used for every settlement that has a list `refineries`; the ground plan is in map/townPlan.js.
import * as THREE from 'three';
import { TILE, CORE, BUILDING_TILES, extent, townMiddle } from '../map/townPlan.js';
import { STOREYS } from './civicModels.js';
import { veil } from './fog.js';
import { noiseTexture } from './shared.js';
import { Batch, materials, smokeCloud } from './people.js';
import { createTownsfolk, ACT } from './townsfolk.js';
import { plantModel } from './plantModels.js';
import { materials as plantMaterials } from './plants.js';
import { christmasTree, TREE_SPOTS } from './christmas.js';
import { seasonNow } from './season.js';
import { refineryModel, edgeModel, UNIT, BUILT, TALL, PIECES, SILO } from './townModels.js';

const HALF = 0.425; // of a building's ground: half its size, without the lanes around it
const STEP = TILE / PIECES, COTTAGE = 0.105, KEEP = 0.154, WELL = 0.11;
const STORE = 0.062, STORE_AT = 0.079, BACK = [[1, -1], [-1, -1], [1, 1], [-1, 1]]; // silos inside the town: slim, as tall as those outside, in the outer corners, behind the houses first
/** How far a corner of the middle, [a, b] = signs of its tile, is from the nearest road. near: points of roads from the middle. */
const clearance = (c, near) => near.reduce((d, [x, z]) => Math.min(d, Math.hypot(x - c[0] * STORE_AT, z - c[1] * STORE_AT)), 9), clearest = (list, near) => list.reduce((a, b) => (clearance(b, near) > clearance(a, near) ? b : a));
/** Corner for the silos of a town. They only leave the first one when a road runs through it. */
const storeCorner = (near = []) => BACK.find((c) => clearance(c, near) > 0.045) ?? clearest(BACK, near);
/** One silo stands in the middle of its corner, two stand side by side in it: [[x, z, size]]. */
const storeSpots = ([a, b], count) => (count > 1 ? [[a * 0.09, b * 0.044, 0.056], [a * 0.044, b * 0.09, 0.056]] : [[a * STORE_AT, b * STORE_AT, STORE]]);
const storeLook = (s) => (s.stage == null || s.stage >= 2 ? `store${levelOf(s)}` : s.stage === 1 ? `store${levelOf(s)}+` : 'site1');
const GROUND = { town: '#7d6846', city: '#94897a' };
const up90 = (a) => Math.abs(Math.sin(a)) > 0.5; // turned a quarter
const pop = (t) => { const g = t - 1; return Math.max(0.01, 1 + 2.7 * g * g * g + 1.7 * g * g); };

/** What is drawn for a refinery. */
export const refineryLook = (q) => { const name = q.good === 'silo' ? `silo${levelOf(q)}` : q.good, plot = BUILDING_TILES[q.good]; if (plot) { const base = q.good === 'home' && q.city ? 'home~' : name, most = q.good === 'home' ? 3 : q.good in STOREYS ? 2 : 1, level = Math.min(most, q.level ?? 1), k = level > 1 ? `${base}${level}` : base; if (level < most && q.rising) return `${base}${level + 1}${q.rising > 1 ? '^' : '+'}`; /* a storey is being added */ return q.stage === 0 ? (level > 1 ? `${k}^` : `plot${plot.join('x')}`) : q.stage === 1 ? `${k}+` : q.damaged ? `${k}!` : k; } return q.stage >= 2 || q.stage == null ? name : q.stage === 1 ? `${name}+` : `site${q.tiles.length}`; };
/** About how high a building for the people is, in storeys with its roof: new storeys grow on top of what is there. */
const storeys = (q) => 0.6 + (q.level ?? 1) + (q.rising === 1 ? 0.5 : 0);
const levelOf = (q) => Math.min(SILO.length, Math.max(1, q.level ?? 1)), done = (q) => q.good === 'silo' && (q.stage == null || q.stage >= 2);
/** Middle of a list of tiles from the town's middle, and the turn of a building on them. */
export function refineryPlace(tiles) {
  const n = tiles.length, x = tiles.reduce((s, t) => s + t[0] + 0.5, 0) / n * TILE, z = tiles.reduce((s, t) => s + t[1] + 0.5, 0) / n * TILE;
  const { w, d } = extent(tiles), upright = d > w, turns = w !== d ? (upright ? [Math.PI / 2, -Math.PI / 2] : [0, Math.PI]) : [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const turn = turns.reduce((best, a) => (Math.sin(a) * x + Math.cos(a) * z > Math.sin(best) * x + Math.cos(best) * z + 1e-6 ? a : best)); // the front faces away from the middle
  return { x, z, turn, w, d };
}

/** A new town as parts for the see-through preview: [{ part, x, z, turn, size }]; `part` is the name of a cottage or an edge model. silo: level of its silo, 0 = none. */
export function corePlan(silo = 0) {
  const store = silo ? storeCorner() : null, out = CORE.map(([i, j], k) => ({ part: k % 2 ? 'cottageA' : 'cottageB', x: (i + 0.5) * TILE * 1.06, z: (j + 0.5) * TILE * 1.06, turn: Math.atan2(-(i + 0.5), -(j + 0.5)) + (k % 2 ? 0.4 : -0.4), size: COTTAGE })).filter((p) => !store || p.x * store[0] < 0 || p.z * store[1] < 0);
  if (store) out.push({ edge: refineryModel(storeLook({ level: silo })), x: store[0] * STORE_AT, z: store[1] * STORE_AT, turn: Math.atan2(-store[0], -store[1]), size: STORE, tall: UNIT * TALL });
  out.push({ part: 'well', x: 0, z: 0, turn: 0.4, size: WELL });
  for (const run of outline(CORE)) { const n = run.tiles.length * PIECES; for (let k = 0; k < n; k++) out.push({ edge: 'fence', u: k + 0.5, run }); if (run.ax) for (const u of [0, n]) out.push({ edge: 'post', u, run }); }
  return out.map((p) => (p.run ? { edge: edgeModel(p.edge), x: p.run.x + p.run.ax * p.u * STEP, z: p.run.z + p.run.az * p.u * STEP, turn: p.run.yaw, size: UNIT } : p));
}

/** The outline of a set of tiles as straight runs: [{ x, z, ax, az, n, yaw, tiles }], from (x, z) along (ax, az), n tiles long, land to the inside. */
function outline(tiles) {
  const has = new Set(tiles.map((t) => t.join())), runs = [];
  for (const [ox, oz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const edge = tiles.filter(([i, j]) => !has.has(`${i + ox},${j + oz}`)), left = new Set(edge.map((t) => t.join())), ax = oz ? 1 : 0, az = ox ? 1 : 0;
    for (const [i, j] of edge) {
      if (left.has(`${i - ax},${j - az}`)) continue; const run = []; let a = i, b = j; while (left.has(`${a},${b}`)) { run.push(`${a},${b}`); a += ax; b += az; }
      const ends = [[i - ax, j - az], [a, b]].map(([p, q]) => !has.has(`${p},${q}`)); // open corner, or does the wall turn into the town?
      runs.push({ x: (i + (ox > 0 ? 1 : 0)) * TILE, z: (j + (oz > 0 ? 1 : 0)) * TILE, ax, az, tiles: run, yaw: Math.atan2(ox, oz), outer: ends });
    }
  }
  return runs;
}

/**
 * Stands something on the land: it leans with gentle slopes (walls stay upright), what is steeper is made up by a plinth.
 * (x, z) middle, (w, d) half its size along the map; returns { x, z, y, gx, gz, deep }.
 */
function standOn(R, x, z, w, d, lean = 0.14, top = 0.85) {
  const h = (a, b) => Math.max(R.heightAt(x + a * w, z + b * d), 0.004); let gx = (h(1, -1) + h(1, 0) + h(1, 1) - h(-1, -1) - h(-1, 0) - h(-1, 1)) / (6 * w), gz = (h(-1, 1) + h(0, 1) + h(1, 1) - h(-1, -1) - h(0, -1) - h(1, -1)) / (6 * d);
  const f = Math.min(1, lean / (Math.hypot(gx, gz) || 1e-9)); gx *= f; gz *= f; let lo = 9, hi = -9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const y = h(a, b) - gx * a * w - gz * b * d; lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return { x, z, y: lo + (hi - lo) * top + 0.003, gx, gz, deep: hi - lo };
}
/** The same for a building for the people or a home, at (x, z) on ground of w x d tiles. */
export const standBuilding = (R, x, z, w, d) => standOn(R, x, z, TILE * w * HALF, TILE * d * HALF, 0.3, 1);

const NEAR = 6; // from this distance on the trees of the parks are simple ones
/** cottages: the parts of the old settlements that are used again (cottageA, cottageB, well, keep). */
export function createTowns(map, R, cottages) {
  const { grid } = map, group = new THREE.Group(), X = materials(), batches = new Map(), col = new THREE.Color(), white = new THREE.Color('#ffffff'), o = new THREE.Object3D(), hub = new THREE.Object3D(), m = new THREE.Matrix4();
  let list = [], colors = [], lines = [], growing = new Map(), rising = new Map(), smoke = null, floor = null; const folk = createTownsfolk(map, R); group.add(folk.group); o.rotation.order = 'YXZ';
  let parks = [], decked = 0; const trees = [['solid', true], ['lights', false]].map(([k, shadow]) => new Batch(group, christmasTree()[k], k === 'solid' ? X.solid : X.light, { shadow }));
  /** The Christmas trees in the parks, as large as the time of the year says. */
  function deck() { decked = seasonNow('xmas'); const n = decked > 0.02 ? parks.length : 0; for (const b of trees) { b.begin(n); if (n) for (const [at, [x, y, z, size]] of parks) b.add(m.makeScale(size * decked, size * decked, size * decked).setPosition(x, y, z).premultiply(at)); b.end(); } }
  /** The living trees in parks and beside large buildings: the very models of the map, detailed from near. all: [{ kind, seed, m }] */
  const greens = new Map(); let close = true;
  function plant(all) {
    for (const b of greens.values()) b.list = [];
    for (const g of all) { const k = `${g.kind}|${g.seed}`; if (!greens.has(k)) { const model = plantModel(g.kind, g.seed); greens.set(k, { model, list: [], batch: new Batch(group, close ? model.near : model.far, plantMaterials()[g.kind]) }); } greens.get(k).list.push(g.m); }
    for (const { batch, list } of greens.values()) { batch.begin(list.length); for (const mm of list) { const l = 0.86 + 0.28 * Math.abs(Math.sin(mm.elements[12] * 91 + mm.elements[14] * 57)); batch.add(mm, col.setRGB(l, l, l * 0.95)); } batch.end(); }
  }
  function detail(near) { if (near === close) return; close = near; for (const { batch, model } of greens.values()) { batch.geo = near ? model.near : model.far; if (batch.mesh) batch.mesh.geometry = batch.geo; } }
  const key = (t, q) => `${t.id}/${q.slot}`;

  const stand = (...at) => standOn(R, ...at);
  const shear = new THREE.Matrix4();
  /** The trodden ground of all towns: one mesh that lies on the land. */
  function pave() {
    if (floor) { group.remove(floor); floor.geometry.dispose(); floor = null; } if (!list.length) return;
    const pos = [], nor = [], tint = [], index = [], spots = [], lanes = [], nooks = [], N = 4;
    for (const t of list) {
      const [cx, cz] = townMiddle(grid, t.cell); col.set(GROUND[t.kind]); const plots = new Map(CORE.map((c, k) => [String(c), `core${k}`])); for (const q of t.refineries) for (const c of q.tiles) plots.set(String(c), q.slot);
      const id = (i, j) => plots.get(`${i},${j}`), lane = (a, b) => +(a !== undefined && b !== undefined && a !== b), nook = (i, j) => { const [a, b, c, d] = [id(i - 1, j - 1), id(i, j - 1), id(i - 1, j), id(i, j)]; return +(lane(a, b) || lane(a, c) || lane(b, d) || lane(c, d)); }; // lanes run between any two buildings; nook: does one end or cross at the corner north-west of [i, j]?
      for (const [i, j] of [...CORE, ...t.refineries.flatMap((q) => q.tiles)]) {
        const at = pos.length / 3, me = id(i, j), sides = [lane(me, id(i - 1, j)), lane(me, id(i + 1, j)), lane(me, id(i, j - 1)), lane(me, id(i, j + 1))], ends = [nook(i, j), nook(i + 1, j), nook(i, j + 1), nook(i + 1, j + 1)], square = [i, j].every((v) => v === 0 || v === -1) ? [i ? 1 : 0, j ? 1 : 0] : null;
        for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const x = cx + (i + a / N) * TILE, z = cz + (j + b / N) * TILE, h = R.heightAt, e = 0.04, v = 0.93 + 0.14 * Math.abs(Math.sin(x * 91 + z * 57) * Math.cos(z * 83 - x * 31)); pos.push(x, Math.max(h(x, z), 0.004) + 0.002, z); nor.push(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)); tint.push(col.r * v, col.g * v, col.b * v); spots.push(a / N, b / N, t.kind === 'city' ? 1 : 0, square ? Math.hypot(a / N - square[0], b / N - square[1]) : 9); lanes.push(...sides); nooks.push(...ends); }
        for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const p = at + b * (N + 1) + a; index.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
      }
    }
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', tint]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); for (const [k, a] of [['spot', spots], ['lanes', lanes], ['nooks', nooks]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 4)); g.setIndex(index); g.normalizeNormals(); g.computeBoundingSphere();
    floor = new THREE.Mesh(g, floorMaterial()); floor.receiveShadow = true; group.add(floor);
  }
  /** Where roads cross a run of the outline: distances from its start. */
  function crossings(run, t, cx, cz) {
    const out = [], L = run.tiles.length * TILE, x0 = cx + run.x, z0 = cz + run.z;
    for (const l of lines) for (let k = 1; k < l.p.length; k++) {
      const [ax, az] = l.p[k - 1], [bx, bz] = l.p[k], da = run.ax ? az - z0 : ax - x0, db = run.ax ? bz - z0 : bx - x0; if ((da > 0) === (db > 0)) continue;
      const f = da / (da - db), u = run.ax ? ax + (bx - ax) * f - x0 : az + (bz - az) * f - z0; if (u > -0.02 && u < L + 0.02 && !out.some((v) => Math.abs(v - u) < 0.05)) out.push(u);
    }
    return out;
  }

  /** Everything to draw, as lists per part: [matrix, color, spin speed]. */
  function draw() {
    pave(); parks = []; const woods = []; const parts = new Map(), puffs = [], people = [], put = (k, matrix, c = null, extra = 0) => { if (!parts.has(k)) parts.set(k, []); parts.get(k).push([matrix.clone(), c, extra]); };
    const place = (at, turn, s, sy = s) => { o.position.set(at.x, at.y, at.z); o.rotation.set(0, turn, 0); o.scale.set(s, sy, s); o.updateMatrix(); shear.set(1, 0, 0, 0, at.gx, 1, at.gz, -at.gx * at.x - at.gz * at.z, 0, 0, 1, 0, 0, 0, 0, 1); return o.matrix.premultiply(shear); };
    for (const t of list) {
      const [cx, cz] = townMiddle(grid, t.cell), city = t.kind === 'city', mine = new THREE.Color(colors[t.player]), g = pop(growing.get(`${t.id}`) ?? 1), soil = new THREE.Color(GROUND[t.kind]);
      const plinth = (at, w, d) => { if (at.deep < 0.004) return; o.position.set(at.x, at.y - 0.0015, at.z); o.rotation.set(0, 0, 0); o.scale.set(w * 2, at.deep + 0.02, d * 2); o.updateMatrix(); shear.set(1, 0, 0, 0, at.gx, 1, at.gz, -at.gx * at.x - at.gz * at.z, 0, 0, 1, 0, 0, 0, 0, 1); put('pad|ground', o.matrix.premultiply(shear), soil); };
      const piece = (k, x, z, turn, s, sy, r = 0.037) => { const at = stand(x, z, r, r, 0.05); plinth(at, r, r); place(at, turn, s, sy); for (const p of ['solid', 'roof', 'lights']) if (cottages[k][p]) put(`core:${k}|${p}`, o.matrix, p === 'roof' ? mine : null); };
      // four houses around the square; they stand aside where a road comes in at a corner
      const near = lines.flatMap((l) => l.p).filter(([x, z]) => Math.abs(x - cx) < TILE * 1.3 && Math.abs(z - cz) < TILE * 1.3), road = near.reduce((s, [x, z]) => [s[0] + x - cx, s[1] + z - cz], [0, 0]);
      const silos = (t.silos ?? []).slice(0, 2), ways = near.map(([x, z]) => [x - cx, z - cz]), store = silos.length ? storeCorner(ways) : null, taken = (x, z) => !!store && store[0] * x > 0 && store[1] * z > 0;
      const homes = CORE.map(([i, j]) => [(i + 0.5) * TILE * 1.06, (j + 0.5) * TILE * 1.06]).filter(([x, z]) => !taken(x, z) && near.every(([a, b]) => Math.hypot(a - cx - x, b - cz - z) > 0.05));
      const keep = city ? homes.slice().sort((a, b) => a[0] * road[0] + a[1] * road[1] - b[0] * road[0] - b[1] * road[1] || a[1] - b[1])[0] : null; // the castle keep stands furthest from the roads
      homes.forEach((h, i) => { const [x, z] = h, turn = Math.round(Math.atan2(-x, -z) / 0.785 + (i % 2 ? 0.5 : -0.5)) * 0.785 + (((t.id * 7 + i * 5) % 5) - 2) * 0.05; if (h === keep) piece('keep', cx + x * 0.94, cz + z * 0.94, Math.atan2(-x, -z), KEEP * g, KEEP * g, 0.05); else piece((t.id + i) % 2 ? 'cottageA' : 'cottageB', cx + x, cz + z, turn, COTTAGE * g * (city ? 1.08 : 1), COTTAGE * g * (city ? 1.3 : 1)); });
      if (city && !keep) { const c = clearest(BACK.filter((q) => q !== store), ways); if (clearance(c, ways) > 0.03) piece('keep', cx + c[0] * 0.076, cz + c[1] * 0.076, Math.atan2(-c[0], -c[1]), KEEP * 0.72 * g, KEEP * 0.9 * g, 0.036); } // roads take every other corner: a slim keep beside them
      silos.forEach((q, k) => {
        const [a, b, size] = storeSpots(store, silos.length)[k], x = cx + a, z = cz + b, at = stand(x, z, 0.034, 0.034, 0.05), look = storeLook(q), M = refineryModel(look), id = `${t.id}/silo${k}`, from = rising.get(id) ?? 0, up = from + (1 - from) * pop(growing.get(id) ?? 1);
        plinth(at, 0.036, 0.036); place(at, Math.atan2(-store[0], -store[1]), size, UNIT * TALL * up); for (const p of ['solid', 'cloth']) if (M[p]) put(`${look}|${p}`, o.matrix, p === 'cloth' ? mine : null);
      });
      piece('well', cx, cz, 0.4, WELL * g, WELL * g, 0.014); const atWell = 1.9 + (t.id * 2.4) % 6.28; people.push({ m: place(stand(cx, cz, 0.014, 0.014, 0.05), atWell, BUILT * g, BUILT * TALL * g).clone(), p: { act: ACT.draw, x: 0, y: 0, z: 0.26, ry: Math.PI }, own: mine, seed: t.id * 31 + 7 });
      for (const q of t.refineries) {
        const p = refineryPlace(q.tiles), w = TILE * p.w * HALF, d = TILE * p.d * HALF, at = q.kind ? standBuilding(R, cx + p.x, cz + p.z, p.w, p.d) : stand(cx + p.x, cz + p.z, w, d), look = refineryLook(q), M = refineryModel(look), from = rising.get(key(t, q)) ?? 0, up = from + (1 - from) * pop(growing.get(key(t, q)) ?? 1); plinth(at, w, d);
        place(at, p.turn, BUILT, BUILT * TALL * up); if (TREE_SPOTS[look]) parks.push([o.matrix.clone(), TREE_SPOTS[look]]); for (const g of M.trees ?? []) woods.push({ kind: g.kind, seed: g.seed, m: new THREE.Matrix4().makeRotationY(g.ry).scale(new THREE.Vector3(g.h * g.wide, g.h, g.h * g.wide)).setPosition(g.x, g.y, g.z).premultiply(o.matrix) }); if (M.folk?.length) { const here = o.matrix.clone(); M.folk.forEach((e, i) => people.push({ m: here, p: e, own: mine, seed: t.id * 7919 + (q.id ?? 0) * 613 + q.tiles[0][0] * 97 + q.tiles[0][1] * 41 + i * 17 })); } for (const k of ['solid', 'cloth', 'lights', 'gems']) if (M[k]) put(`${look}|${k}`, o.matrix, k === 'cloth' ? mine : null);
        if (M.spinGeo) { hub.position.set(...M.spin.at); hub.rotation.x = M.spin.rx ?? 0; hub.updateMatrix(); put(`${look}|spin`, m.multiplyMatrices(o.matrix, hub.matrix), null, q.busy ? M.spin.speed : 0); }
        if ((q.busy || q.damaged) && up === 1) for (const s of M.smoke) { const v = new THREE.Vector3(...s).applyMatrix4(o.matrix); puffs.push([v, (t.id * 0.37 + (q.id ?? q.slot) * 0.21) % 1, M.dark ? 1 : 0]); }
      }
      // the fence or wall
      const tiles = [...CORE, ...t.refineries.flatMap((q) => q.tiles)], [side, gate, corner] = city ? ['wall', 'wallGate', 'tower'] : ['fence', 'fenceGate', 'post'];
      for (const run of outline(tiles)) {
        const n = run.tiles.length * PIECES, gates = new Set(crossings(run, t, cx, cz).map((u) => Math.min(n - 1, Math.max(1, Math.round(u / STEP))))), shut = new Set([...gates].flatMap((k) => [k - 1, k]));
        const spot = (u) => [cx + run.x + run.ax * u * STEP, cz + run.z + run.az * u * STEP], high = (u) => Math.max(R.heightAt(...spot(u)), 0.004);
        const add = (k, u) => { const [x, z] = spot(u), e = (high(u + 0.5) - high(u - 0.5)) / STEP, flat = k === corner || k === gate; place({ x, z, y: high(u) - 0.002, gx: flat ? 0 : run.ax * e, gz: flat ? 0 : run.az * e }, run.yaw, UNIT, UNIT * g); for (const p of ['solid', 'roof']) if (edgeModel(k)[p]) put(`${k}|${p}`, o.matrix, p === 'roof' ? mine : null); };
        const open = [0, n].map((u) => { const [x, z] = spot(u); return near.some(([a, b]) => Math.hypot(a - x, b - z) < 0.036); }); // a road comes in right at the corner: posts on both sides of it
        if (open[0]) { shut.add(0); gates.delete(1); add(corner, 1); if (!gates.has(2)) shut.delete(1); } if (open[1]) { shut.add(n - 1); gates.delete(n - 1); add(corner, n - 1); if (!gates.has(n - 2)) shut.delete(n - 2); }
        for (let k = 0; k < n; k++) if (!shut.has(k)) add(side, k + 0.5); for (const k of gates) add(gate, k);
        if (run.ax) for (const e of [0, 1]) if (!open[e] && ![...gates].some((k) => Math.abs(k - e * n) < 1) && (run.outer[e] || !city)) add(corner, e * n); // (every corner belongs to one run along X)
      }
    }
    deck(); plant(woods); folk.set(people, list.map((t) => ({ ...t, grown: pop(growing.get(`${t.id}`) ?? 1) })), colors);
    for (const k of new Set([...parts.keys(), ...batches.keys()])) {
      const [name, part] = k.split('|'), all = parts.get(k) ?? []; if (!batches.has(k)) batches.set(k, new Batch(group, name === 'pad' ? edgeModel('pad').ground : name.startsWith('core:') ? cottages[name.slice(5)][part] : (PIECE_NAMES.has(name) ? edgeModel(name) : refineryModel(name))[part === 'spin' ? 'spinGeo' : part], { ground: X.ground, solid: X.solid, roof: X.roof, cloth: X.cloth, lights: X.light, gems: X.gem, spin: X.spinning }[part], { shadow: part !== 'lights', extra: part === 'spin' ? 'spin' : null }));
      const b = batches.get(k); b.begin(all.length); for (const [mm, c, extra] of all) b.add(mm, c, extra); b.end();
    }
    if (smoke) { group.remove(smoke); smoke.geometry.dispose(); } smoke = puffs.length ? smokeCloud(puffs) : null; if (smoke) group.add(smoke);
  }

  return {
    group,
    set(all, newColors, first) {
      const next = all.map((t) => { // from here on homes and buildings for the people are drawn like refineries
        const city = t.kind === 'city', more = [...(t.buildings ?? []).map((b) => ({ ...b, slot: 1000 + b.id, good: b.kind })), ...(t.homes ?? []).filter((h) => h.tiles?.length).map((h) => ({ ...h, slot: `home${h.id}`, kind: 'home', good: 'home', level: h.stories, city }))];
        return more.length ? { ...t, refineries: [...t.refineries, ...more] } : t;
      });
      if (newColors) colors = newColors;
      if (!first) { const old = new Map(list.map((t) => [t.id, t])); for (const t of next) { const was = old.get(t.id); if (!was || was.kind !== t.kind) growing.set(`${t.id}`, 0); for (const q of t.refineries) { const p = was?.refineries.find((e) => e.slot === q.slot); if (!p || refineryLook(p).replace('!', '') !== refineryLook(q).replace('!', '')) { growing.set(key(t, q), 0); if (p && done(p) && done(q)) rising.set(key(t, q), (SILO[levelOf(p) - 1] + 0.5) / (SILO[levelOf(q) - 1] + 0.5)); else if (p?.kind && q.kind && (p.stage ?? 2) >= 2) rising.set(key(t, q), Math.min(1, storeys(p) / storeys(q))); else rising.delete(key(t, q)); } } (t.silos ?? []).forEach((q, k) => { const p = was?.silos?.[k], id = `${t.id}/silo${k}`; if (p && storeLook(p) === storeLook(q)) return; growing.set(id, 0); if (p && (p.stage ?? 2) >= 2 && (q.stage ?? 2) >= 2) rising.set(id, (SILO[levelOf(p) - 1] + 0.5) / (SILO[levelOf(q) - 1] + 0.5)); else rising.delete(id); }); } }
      if (!next.length && !list.length) return; list = next.map((t) => ({ ...t, silos: t.silos?.map((q) => ({ ...q })), refineries: t.refineries.map((q) => ({ ...q })) })); draw();
    },
    setLines(l) { lines = l; if (list.length) draw(); },
    /** Is this place inside a city's walls? cities: changes whenever their ground does. */
    inCity(x, z) { return list.some((t) => { if (t.kind !== 'city') return false; const [cx, cz] = townMiddle(grid, t.cell), i = Math.floor((x - cx) / TILE), j = Math.floor((z - cz) / TILE); return [...CORE, ...t.refineries.flatMap((q) => q.tiles)].some((c) => c[0] === i && c[1] === j); }); },
    cities() { return list.filter((t) => t.kind === 'city').map((t) => `${t.cell}:${t.refineries.map((q) => q.tiles.join(' ')).join()}`).join('|'); },
    /** Circles to keep free: the middle, and one for every tile of a refinery (`part`). */
    circles() {
      return list.flatMap((t) => { const [x, z] = townMiddle(grid, t.cell); return [{ id: t.id, x, z, r: TILE * 1.2, y: -9 }, ...t.refineries.flatMap((q) => q.tiles.map(([i, j]) => ({ part: true, x: x + (i + 0.5) * TILE, z: z + (j + 0.5) * TILE, r: TILE * 0.62 })))]; });
    },
    update(dt, dist) { folk.update(dt, dist); detail(dist < NEAR); if (!growing.size) { if (!parks.length || decked === seasonNow('xmas')) return false; deck(); return true; } for (const [id, t] of growing) { if (t >= 1) growing.delete(id); else growing.set(id, Math.min(1, t + dt / 0.7)); } draw(); return !growing.size; },
    dispose() { folk.dispose(); for (const b of [...batches.values(), ...trees, ...[...greens.values()].map((g) => g.batch)]) b.dispose(); smoke?.geometry.dispose(); floor?.geometry.dispose(); },
  };
}
const PIECE_NAMES = new Set(['fence', 'fenceGate', 'wall', 'wallGate', 'tower', 'post', 'pad']);

let floorMat = null;
/** Lies between the land and the roads, and stays above the land when that is drawn coarser from afar. */
function floorMaterial() {
  if (floorMat) return floorMat;
  floorMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  floorMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = 'attribute vec4 spot, lanes, nooks; varying vec4 vSpot, vLanes, vNooks; varying vec2 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = spot; vLanes = lanes; vNooks = nooks; vW = position.xz; transformed.y += 0.0007 * distance(cameraPosition, position);');
    sh.fragmentShader = 'varying vec4 vSpot, vLanes, vNooks; varying vec2 vW; uniform sampler2D uNoise;\n' + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec4 n = texture2D(uNoise, vW * 3.1), n2 = texture2D(uNoise, vW * 11.0); vec2 u = vSpot.xy, o = 1.0 - u; float city = step(0.5, vSpot.z);
      // how far is the next lane, in tiles? sides with a lane first, then corners where one ends or crosses, and the square around the well
      vec4 away = mix(vec4(9.0), vec4(u.x, o.x, u.y, o.y), step(0.5, vLanes)), corner = mix(vec4(9.0), vec4(length(u), length(vec2(o.x, u.y)), length(vec2(u.x, o.y)), length(o)), step(0.5, vNooks));
      float d = min(min(min(away.x, away.y), min(away.z, away.w)), min(min(corner.x, corner.y), min(corner.z, corner.w)) - 0.035); d = min(d, vSpot.w - 0.3);
      // town: trodden earth that frays out into grass
      float rough = d + ((n.r - 0.5) * 0.16 + (n2.g - 0.5) * 0.09), path = 1.0 - smoothstep(0.085, 0.14, rough);
      vec3 grass = mix(vec3(0.115, 0.165, 0.035), vec3(0.2, 0.2, 0.07), smoothstep(0.4, 0.75, n.b)) * (0.75 + 0.5 * n2.r), earth = mix(vec3(0.46, 0.335, 0.2), vec3(0.33, 0.23, 0.13), smoothstep(0.03, 0.11, abs(rough - 0.05))) * (0.75 + n.g * 0.4 + (n2.r - 0.5) * 0.3);
      vec3 town = mix(grass, earth, path);
      // city: rows of cobbles between pale curbs, slabs behind them
      vec2 s = vW * vec2(84.0, 112.0); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 c = floor(s), f = abs(fract(s) - 0.5); float near = 1.0 - smoothstep(0.25, 0.8, fwidth(s.y)), tone = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
      float gap = smoothstep(0.3, 0.47, max(f.x, f.y) + 0.35 * max(0.0, f.x + f.y - 0.62)) * near, e = max(fwidth(d), 0.004), street = 1.0 - smoothstep(0.105 - e, 0.105 + e, d), curb = (1.0 - smoothstep(0.125 - e, 0.125 + e, d)) * (1.0 - street);
      vec3 stone = mix(vec3(0.2, 0.185, 0.16), vec3(0.3, 0.27, 0.225), n.g) * (0.9 + (tone - 0.5) * 0.6 * near); stone = mix(stone, vec3(0.085, 0.07, 0.05), gap * 0.75);
      vec3 yard = vec3(0.36, 0.325, 0.26) * (0.8 + 0.4 * n.g), paved = mix(mix(yard, vec3(0.5, 0.46, 0.38), curb), stone, street);
      diffuseColor.rgb = mix(town, paved, city);`);
  };
  floorMat.customProgramCacheKey = () => 'townfloor'; return veil(floorMat, 0.72);
}
