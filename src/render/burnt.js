// Forest that is not whole. After a fire: dark ground, charred trunks, and young trees that grow back. Where wood is cut: trees fall, leave stumps and grow again. One number per cell says how burnt it still is (1 just charred, 0 grown back).
// The ground reads it from a small texture. The trees of these cells are taken out of plants.js and drawn here, at their size of the moment.
import * as THREE from 'three';
import { smoothstep } from '../core/noise.js';
import { kit, merge } from './houseModels.js';
import { plantModel } from './plantModels.js';
import { Batch } from './people.js';

const TIME = 1.6; // seconds from one state to the next
/** uBurn, one point per cell: how burnt before / after the change. */
export const burnUniforms = { uBurn: { value: null }, uBurnMap: { value: new THREE.Vector3(0, 0, 1) }, uBurnMix: { value: 1 }, uBurnOn: { value: 0 } };
export const BURN_GLSL = /* glsl */ `uniform sampler2D uBurn; uniform vec3 uBurnMap; uniform float uBurnMix, uBurnOn;
float burnAt(vec2 w) { vec2 b = texture2D(uBurn, (w - uBurnMap.xy) / uBurnMap.z).rg; return mix(b.r, b.g, uBurnMix); }
`;
/** For the fragment shader of the land, after `col` is known: ash and soot, with fresh green coming through in patches. */
export const BURN_GROUND = /* glsl */ `if (uBurnOn > 0.5) {
  float burn = burnAt(vW + (vec2(nB.r, nA.g) - 0.5) * 0.12);
  if (burn > 0.004) {
    float soot = smoothstep(0.2, 0.75, burn * 1.15 + (nA.r - 0.5) * 0.9 + grain * 0.35) * smoothstep(0.0, 0.25, burn);
    vec3 ash = mix(vec3(0.022, 0.019, 0.017), vec3(0.13, 0.12, 0.11), smoothstep(0.52, 0.72, nB.r * 0.6 + nA.g * 0.4));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.25, 0.045) * (1.0 + grain), 0.45 * burn * (1.0 - burn) * 4.0 * (1.0 - soot));
    diffuseColor.rgb = mix(diffuseColor.rgb, ash * (1.0 + grain * 0.7), soot * 0.93);
  }
}`;

let stub = null;
function stump() { // 1 high would be the tree
  if (stub) return stub; const K = kit(12); K.cyl(0.075, 0.1, 0.13, '#6b4a2d', 0, 0.065, 0, { seg: 7, jitter: 0.3 }); K.cyl(0.074, 0.074, 0.006, '#e3c08a', 0, 0.132, 0, { seg: 7, jitter: 0.1 }); return (stub = merge(K.solid));
}
const charred = {};
function trunk(kind) { // 1 high, like the trees
  if (charred[kind]) return charred[kind];
  const K = kit(kind === 'conifer' ? 5 : 8), COAL = '#1d1916', ASH = '#4b4540';
  if (kind === 'conifer') {
    K.cyl(0.012, 0.05, 0.86, COAL, 0, 0.43, 0, { seg: 6, jitter: 0.5 });
    for (let i = 0; i < 9; i++) { const y = 0.26 + i * 0.062, a = i * 2.4, l = 0.2 - i * 0.015; K.at(0, y, 0, a, () => K.cyl(0.004, 0.011, l, i % 3 ? COAL : ASH, 0, -0.01, l / 2, { rx: Math.PI / 2 + 0.25, seg: 4, jitter: 0.4 })); }
  } else {
    K.cyl(0.035, 0.062, 0.42, COAL, 0, 0.21, 0, { seg: 6, jitter: 0.5 });
    for (const [a, tilt, l, y] of [[0.3, 0.5, 0.42, 0.38], [2.5, 0.62, 0.36, 0.36], [4.3, 0.4, 0.46, 0.4]]) K.at(0, y, 0, a, () => { K.cyl(0.01, 0.028, l, COAL, 0, l / 2 * Math.cos(tilt), l / 2 * Math.sin(tilt), { rx: tilt, seg: 5, jitter: 0.5 }); K.cyl(0.004, 0.011, l * 0.5, ASH, 0.05, l * 0.75, l * 0.45, { rz: -0.8, seg: 4 }); });
  }
  return (charred[kind] = merge(K.solid));
}

/** @param materials of plants.js; onPlants: burnt cells have changed, the plants must be sorted again; onShadows: shadows are out of date */
export function createBurnt(map, materials, { onPlants = () => {}, onShadows = () => {} } = {}) {
  const { grid } = map, W = grid.cols, N = grid.count, H = N / W, px = new Uint8Array(N * 2), before = new Float32Array(N), after = new Float32Array(N), group = new THREE.Group(), batches = new Map();
  const tex = new THREE.DataTexture(px, W, H, THREE.RGFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = burnUniforms, coal = new THREE.MeshLambertMaterial({ vertexColors: true }), o = new THREE.Matrix4(), s = new THREE.Matrix4(), soot = new THREE.Color(); let cells = [], trees = [], mix = 1, known = null, near = true, woods = new Map(), cutKnown = null, atOnce = false; const sizes = new Map();
  U.uBurn.value = tex; U.uBurnMap.value.set(grid.centerX(0) - grid.cell / 2, grid.centerZ(0) - grid.cell / 2, W * grid.cell); U.uBurnOn.value = 0; U.uBurnMix.value = 1;
  const now = (i) => before[i] + (after[i] - before[i]) * mix;
  const spot = (t) => `${t.m.elements[12]},${t.m.elements[14]}`, grownNow = (t) => t.from + (t.to - t.from) * mix;
  /** How big the k-th of n trees of a cell is: whole ones first, then `young` for all others, or one after another. */
  const sizeOf = (w, k, n) => (!w || k < 0 ? 1 : w.young == null ? Math.min(1, Math.max(0, w.wood * n - k)) : k < Math.round(w.wood * n) ? 1 : w.young);
  /** Everything starts from what is seen at the moment. */
  function freeze() { for (const i of cells) before[i] = now(i); for (const t of trees) sizes.set(spot(t), t.from = grownNow(t)); }
  function start(fresh) { upload(); mix = fresh ? 1 : 0; U.uBurnMix.value = mix; sort(); onShadows(); }
  function draw() {
    const make = (key, geo, mat) => { if (!batches.has(key)) batches.set(key, new Batch(group, geo, mat)); return batches.get(key); }, sets = new Map();
    for (const t of trees) { const key = `${t.kind}|${t.seed}`; if (!sets.has(key)) sets.set(key, []); sets.get(key).push(t); if (t.kind !== 'bush') { const c = `coal|${t.kind}`; if (!sets.has(c)) sets.set(c, []); sets.get(c).push(t); } if (t.k >= 0 && (t.from < 1 || t.to < 1)) { if (!sets.has('stump|')) sets.set('stump|', []); sets.get('stump|').push(t); } }
    for (const b of batches.values()) { b.begin(0); if (!trees.length) b.end(); }
    for (const [key, list] of sets) {
      const [kind, v] = key.split('|'), dead = kind === 'coal', left = kind === 'stump', b = left ? make(key, stump(), coal) : dead ? make(key, trunk(v), coal) : make(key, plantModel(kind, +v)[near ? 'near' : 'far'], materials[kind]); b.begin(list.length);
      for (const t of list) {
        const g = 1 - now(t.cell), r = t.r, falls = t.to < t.from - 0.3 && t.from > 0.6, own = falls ? (mix < 0.85 ? t.from : t.from + (t.to - t.from) * (mix - 0.85) / 0.15) : grownNow(t);
        if (left) { const f = 1 - smoothstep(0.45, 0.8, own); if (f < 0.05 && !falls) continue; s.makeScale(1, falls ? 1 : f, 1); o.copy(t.m).multiply(s); b.add(o, soot.setScalar(1 - 0.85 * now(t.cell))); continue; }
        const size = (dead ? own > 0.5 ? 1 : 0 : own) * (dead ? (0.62 + 0.4 * r) * (1 - smoothstep(0.35 + r * 0.25, 0.55 + r * 0.25, g)) : Math.min(1, Math.max(0, (g - r * 0.12) / (1 - r * 0.12))) ** 1.15); if (size < 0.03) continue;
        const lies = dead && r > 0.88, k = lies ? size * 0.65 : size; s.makeScale(k, k, k); o.copy(t.m).multiply(s); if (falls && !dead) o.multiply(s.makeRotationX(1.5 * Math.min(1, mix / 0.7) ** 2.5)); if (lies) o.multiply(s.makeRotationX(1.45)); // some have fallen
        b.add(o, dead ? null : t.c);
      }
      b.end();
    }
    for (const [key, b] of batches) if (!sets.has(key)) b.end();
  }
  const sort = () => { cells = cells.filter((i) => before[i] > 0.002 || after[i] > 0.002); U.uBurnOn.value = cells.length ? 1 : 0; onPlants(); sizes.clear(); };
  const upload = () => { for (const i of cells) { px[i * 2] = before[i] * 255; px[i * 2 + 1] = after[i] * 255; } tex.needsUpdate = true; };
  return {
    group,
    /** list: [{ cell, grown: 0 just charred … 1 fully back }]. The first call shows it at once, later ones change smoothly. */
    set(list) {
      const key = JSON.stringify(list.map((b) => [b.cell, b.grown])); if (key === known) return; const fresh = known === null; known = key; if (!cells.length && !list.length) return;
      freeze(); for (const i of cells) after[i] = 0;
      const all = new Set(cells); for (const b of list) { if (!(b.cell >= 0 && b.cell < N)) continue; if (!all.has(b.cell)) before[b.cell] = 0; all.add(b.cell); after[b.cell] = 1 - Math.min(1, Math.max(0, b.grown ?? 0)); if (fresh) before[b.cell] = after[b.cell]; }
      cells = [...all]; start(fresh);
    },
    /**
     * Where wood is missing: [{ cell, wood, young }]. wood: share of the trees that stand (1 = all); young: how far the others have grown back (0 stumps … 1),
     * without it they grow back one after another as `wood` rises. The first call shows it at once.
     */
    cut(list) {
      const key = JSON.stringify(list.map((b) => [b.cell, b.wood, b.young])); if (key === cutKnown) return; const fresh = cutKnown === null; cutKnown = key; if (!woods.size && !list.length) return;
      freeze(); const next = new Map(list.filter((b) => b.wood < 1).map((b) => [b.cell, b])); for (const i of woods.keys()) if (!next.has(i)) next.set(i, { wood: 1, whole: true }); woods = next; atOnce = fresh; start(fresh); atOnce = false;
    },
    get any() { return cells.length > 0 || woods.size > 0; },
    /** Does a plant at (x, z) belong to a burnt cell? */
    has(x, z) { const i = grid.cellAt(x, z); return i >= 0 && (before[i] > 0.002 || after[i] > 0.002 || woods.has(i)); },
    /** The plants of these cells: [{ kind, seed, m: matrix, c: colour }] */
    plant(list) {
      if (!list.length && !trees.length) return; const old = new Map(sizes.size ? [] : trees.map((t) => [spot(t), t.from])); trees = list.map((t) => { const x = t.m.elements[12], z = t.m.elements[14], v = Math.sin(x * 127.1 + z * 311.7) * 43758.5; return { ...t, cell: grid.cellAt(x, z), r: v - Math.floor(v), k: -1 }; });
      const per = new Map(); for (const t of trees) if (t.kind !== 'bush' && woods.has(t.cell)) { if (!per.has(t.cell)) per.set(t.cell, []); per.get(t.cell).push(t); }
      for (const p of per.values()) p.sort((a, b) => a.r - b.r).forEach((t, k) => { t.k = k; t.n = p.length; });
      for (const t of trees) { t.to = sizeOf(woods.get(t.cell), t.k, t.n); t.from = atOnce || mix >= 1 ? t.to : old.get(spot(t)) ?? sizes.get(spot(t)) ?? 1; } draw();
    },
    update(dt, dist) {
      const close = dist < 9; if (close !== near) { near = close; for (const [key, b] of batches) { const [kind, v] = key.split('|'); if (kind !== 'coal' && kind !== 'stump') { b.geo = plantModel(kind, +v)[near ? 'near' : 'far']; if (b.mesh) b.mesh.geometry = b.geo; } } }
      if (mix >= 1) return; mix = Math.min(1, mix + dt / TIME); U.uBurnMix.value = mix; draw();
      if (mix >= 1) { for (const i of cells) before[i] = after[i]; for (const t of trees) t.from = t.to; upload(); const back = [...woods].filter(([, w]) => w.whole); for (const [i] of back) woods.delete(i); if (back.length || cells.some((i) => after[i] <= 0.002)) sort(); onShadows(); }
    },
    dispose() { for (const b of batches.values()) b.dispose(); tex.dispose(); coal.dispose(); U.uBurnOn.value = 0; },
  };
}
