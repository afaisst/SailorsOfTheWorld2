// Corn fields and pastures: whatever squares a farmer or cowherd has been given. Corn stands square by square; pastures have a fence
// and a cow for every second good square, which strolls about and grazes, or lies in the grass while it is hot. The rules say which squares, this only draws them.
import * as THREE from 'three';
import { CELL } from '../map/grid.js';
import { mulberry32 } from '../core/noise.js';
import { Batch, materials, shadeGeo } from './people.js';
import { cowGeometry, cowMaterial } from './cowModel.js';
import { cornModel, railModel } from './houseModels.js';
import { misty, heated } from './air.js';
import { applyWind } from './wind.js';
import { lensPlants } from './lens.js';
import { seasonPlant, snowy, seasonNow } from './season.js';

const COW = 0.17, PACE = 0.022, FAR = 11, CLOSE = 2.8, INSET = 0.034; // size as other figures; map units per second; from further away nobody sees them move; up to here they are drawn finely; room between cow and fence
const SOIL = { grain: '#6d5130', dry: '#8d7650', worn: '#94835a' };
const PARCHED = new THREE.Color(1.5, 1.38, 1.2); // how much paler the soil gets in the heat
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
let mats = null;
const plants = () => (mats ??= { corn: heated(seasonPlant(lensPlants(applyWind(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { bend: 0.22 })), 'corn')), soil: misty(snowy(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0.86, true)) });

export function createFields(map, R) {
  const { grid } = map, group = new THREE.Group(), X = materials(), batches = new Map(), o = new THREE.Object3D(), m = new THREE.Matrix4(), shear = new THREE.Matrix4(), growing = new Map(), herds = new Map();
  const batch = (k, geo, mat, opt) => { if (!batches.has(k)) batches.set(k, new Batch(group, geo, mat, opt)); return batches.get(k); };
  const h = (x, z) => Math.max(R.heightAt(x, z), 0.004), next = (c, [a, b]) => grid.cellAt(grid.centerX(c) + a * CELL, grid.centerZ(c) + b * CELL);
  let list = [], soil = null, shown = '', near = true; const tint = new THREE.Color();

  /** Lays something of the size of a square onto the slope. */
  function lay(x, z, turn, sy, s = CELL) {
    const e = CELL / 2, gx = (h(x + e, z) - h(x - e, z)) / CELL, gz = (h(x, z + e) - h(x, z - e)) / CELL, y = h(x, z) - 0.001;
    o.position.set(x, y, z); o.rotation.set(0, turn, 0); o.scale.set(s, sy, s); o.updateMatrix(); shear.set(1, 0, 0, 0, gx, 1, gz, -gx * x - gz * z, 0, 0, 1, 0, 0, 0, 0, 1); return o.matrix.premultiply(shear);
  }
  /** Bare ground: tilled rows under the corn, worn patches where nothing grows. */
  function till() {
    if (soil) { group.remove(soil); soil.geometry.dispose(); soil = null; }
    const pos = [], nor = [], col = [], index = [], c = new THREE.Color(), N = 8, e = 0.04;
    for (const f of list) f.cells.forEach((cell, k) => {
      const good = f.useful?.[k] !== false; if (f.good === 'wool' && good) return; c.set(f.good === 'wool' ? SOIL.worn : good ? SOIL.grain : SOIL.dry);
      const x0 = grid.centerX(cell) - CELL / 2, z0 = grid.centerZ(cell) - CELL / 2, at = pos.length / 3, open = SIDES.map((s) => !f.cells.includes(next(cell, s)));
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const u = i / N, v = j / N, x = x0 + u * CELL, z = z0 + v * CELL, l = good ? 0.84 + 0.3 * (j % 2) : 0.9 + 0.2 * Math.abs(Math.sin(x * 171 + z * 93)); // furrows
        const rim = Math.min(open[0] ? 1 - u : 1, open[1] ? 1 - v : 1, open[2] ? u : 1, open[3] ? v : 1);
        pos.push(x, h(x, z) + 0.0015, z); nor.push(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)); col.push(c.r * l, c.g * l, c.b * l, Math.min(1, rim * N) * (good ? 0.95 : 0.75)); // fades into the land at the rim
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = at + j * (N + 1) + i; index.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
    });
    if (!index.length) return; const g = new THREE.BufferGeometry();
    for (const [k, a, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); g.setIndex(index); g.normalizeNormals(); g.computeBoundingSphere();
    soil = new THREE.Mesh(g, plants().soil); soil.receiveShadow = true; group.add(soil);
  }
  function plant() {
    const corn = [], dry = [], rails = [];
    for (const f of list) f.cells.forEach((cell, k) => {
      const x = grid.centerX(cell), z = grid.centerZ(cell), t = growing.get(`${f.id}/${cell}`) ?? 1, up = Math.max(0.02, t * (2 - t));
      if (f.good === 'grain') (f.useful?.[k] !== false ? corn : dry).push(lay(x, z, (cell * 7 % 2) * Math.PI, CELL * up * 0.75).clone());
      else for (const s of SIDES) { const n = next(cell, s); if (!f.cells.includes(n) && n !== f.house) rails.push(lay(x + s[0] * (CELL / 2 - 0.006), z + s[1] * (CELL / 2 - 0.006), Math.atan2(s[0], s[1]), CELL * up).clone()); } // open towards the cowshed
    });
    for (const [k, all, geo, mat, shadow] of [['corn', corn, cornModel(false), plants().corn, true], ['dry', dry, cornModel(true), plants().corn, false], ['rail', rails, railModel(), X.solid, true]]) if (all.length || batches.has(k)) { const b = batch(k, geo, mat, { shadow }); b.begin(all.length); for (const q of all) b.add(q); b.end(); }
  }
  /** One cow for two good squares. Whoever still has a square stays where they are. */
  function gather() {
    const known = new Set();
    for (const f of list) {
      if (f.good !== 'wool') continue; known.add(f.id); const want = f.cells.filter((_, k) => f.useful?.[k] !== false), many = Math.ceil(want.length / 2), old = (herds.get(f.id)?.cows ?? []).filter((c) => f.cells.includes(c.cell)).slice(0, many), rand = herds.get(f.id)?.rand ?? mulberry32(f.id * 71 + 5);
      for (const cell of want) { if (old.length >= many) break; if (old.some((c) => c.cell === cell)) continue; const x = grid.centerX(cell) + (rand() - 0.5) * 0.05, z = grid.centerZ(cell) + (rand() - 0.5) * 0.05; old.push({ cell, x, z, tx: x, tz: z, yaw: rand() * 6.28, rest: rand() * 6, gone: 0, graze: 1, own: rand(), coat: [0, 0, 0.5, 1][(rand() * 4) | 0] }); }
      herds.set(f.id, { rand, cows: old, cells: f.cells });
    }
    for (const id of herds.keys()) if (!known.has(id)) herds.delete(id);
  }
  function stroll(dt, fine = near) {
    near = fine; const stable = seasonNow('roof') > 0.5; // in winter the cows are inside
    const hot = seasonNow('thirst') > 0.4;
    const all = [...herds.values()].flatMap((q) => q.cows), kinds = [false, true].map((fine) => batch(`cow${fine}`, cowGeometry(fine), cowMaterial(), { shadow: false, extra: 'gait' })), shade = batch('shade', shadeGeo, X.shade, { shadow: false });
    for (const b of [...kinds, shade]) b.begin(all.length);
    if (!stable) for (const { cows, cells, rand } of herds.values()) for (const c of cows) {
      let moves = false; c.sits ??= hot && !dt ? 1 : 0; const lie = hot && c.graze < 0.03 ? 1 : 0; c.sits += Math.max(-dt / 1.2, Math.min(dt / (1.4 + 2 * c.own), lie - c.sits)); // each lies down in her own time
      if (hot || c.sits > 0) c.rest = Math.max(c.rest, 0.5 + 4 * c.own); // (and gets up before she walks on)
      else if (c.rest > 0) { c.rest -= dt; if (c.rest <= 0) { // off to another spot, on this square or the next one
        const around = [c.cell, ...SIDES.map((s) => next(c.cell, s)).filter((n) => cells.includes(n) && !cows.some((d) => d !== c && d.cell === n))], to = around[(rand() * around.length) | 0], room = CELL - 2 * INSET;
        c.cell = to; c.tx = grid.centerX(to) + (rand() - 0.5) * room; c.tz = grid.centerZ(to) + (rand() - 0.5) * room; } }
      else {
        const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz), want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)), step = Math.min(d, PACE * dt * Math.max(0, Math.cos(turn)));
        if (d < 0.003) { c.rest = 3 + rand() * 9; c.looks = rand() < 0.25; } else { moves = true; c.yaw += Math.max(-dt * 1.6, Math.min(dt * 1.6, turn)); c.x += dx / d * step; c.z += dz / d * step; c.gone += step; }
      }
      const s = Math.sin(c.yaw), q = Math.cos(c.yaw), e = 0.025, a = h(c.x + s * e, c.z + q * e), b = h(c.x - s * e, c.z - q * e); o.position.set(c.x, (a + b) / 2, c.z); o.rotation.set(-Math.atan2(a - b, 2 * e), c.yaw, 0, 'YXZ'); o.scale.setScalar(COW); o.updateMatrix();
      const low = !hot && !c.sits && !moves && c.rest > 0.8 && !c.looks ? 1 : 0; c.graze += Math.max(-dt / 0.7, Math.min(dt / 0.9, low - c.graze)); // the head goes down to the grass, and up before she walks on
      kinds[+near].add(o.matrix, tint.setRGB(c.own, c.coat, 0), c.sits > 0.001 ? -2 - c.sits * c.sits * (3 - 2 * c.sits) : moves ? c.gone * 11 + 0.001 : -c.graze * c.graze * (3 - 2 * c.graze)); m.copy(o.matrix).scale(new THREE.Vector3(0.12, 1, 0.22)).setPosition(o.position.x, o.position.y + 0.002, o.position.z); shade.add(m);
    }
    for (const b of [...kinds, shade]) b.end(); o.rotation.order = 'XYZ';
  }

  return {
    group,
    /** list: [{ id, player, good: 'grain' | 'wool', house, cells, useful }]. Returns true if anything looks different now. */
    set(all) {
      const key = JSON.stringify(all.map((f) => [f.id, f.good, f.house, f.cells, f.useful])); if (key === shown) return false;
      if (shown) { const had = new Set(list.flatMap((f) => f.cells.map((c) => `${f.id}/${c}`))); for (const f of all) for (const c of f.cells) if (!had.has(`${f.id}/${c}`)) growing.set(`${f.id}/${c}`, 0); }
      shown = key; list = all.map((f) => ({ ...f, cells: [...f.cells] })); till(); plant(); gather(); if (herds.size || batches.has('shade')) stroll(0); return true;
    },
    /** Trees and flowers make room. */
    circles() { return list.flatMap((f) => f.cells.map((c) => ({ x: grid.centerX(c), z: grid.centerZ(c), r: CELL * 0.62 }))); },
    /** True when a new field has just grown. */
    update(dt, dist) {
      plants().soil.color.setScalar(1).lerp(PARCHED, seasonNow('thirst')); if (herds.size && (dist < FAR || near)) stroll(Math.min(dt, 0.1), dist < CLOSE);
      if (!growing.size) return false; for (const [k, t] of growing) { if (t >= 1) growing.delete(k); else growing.set(k, Math.min(1, t + dt / 0.9)); } plant(); return !growing.size;
    },
    dispose() { for (const b of batches.values()) b.dispose(); soil?.geometry.dispose(); },
  };
}
