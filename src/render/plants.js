// Trees, bushes and rocks. How many stand where follows the soft terrain
// weights, so a forest thins out into the meadow instead of stopping at a line.
import * as THREE from 'three';
import { mulberry32, createNoise2D, fbm, smoothstep } from '../core/noise.js';
import { FOREST, PASTURE, FIELD, HILLS, MOUNTAINS } from '../map/mapData.js';
import { misty } from './air.js';
import { applyWind } from './wind.js';
import { plantModel } from './plantModels.js';
import { leafSheet, cornerShade } from './treeModels.js';
import { CHUNK } from './terrain.js';
import { CELL } from '../map/grid.js';
import { woodDensity } from '../map/forest.js';
import { lensPlants } from './lens.js';
import { cavesOf } from './course.js';
import { seasonPlant, seasonNow } from './season.js';

const PINES = [0.2, 1.2], CLUMPS = [0.06, 0.55]; // CLUMPS: near and far from there, the higher the fewer pines; up to the first distance from the mountains pines rule the woods, from the second on they stand only here and there among the leafy trees
const SPACING = 0.082, TREE = 0.87; // distance between plants; size of the trees
let mats = null;
export function materials() {
  if (mats) return mats;
  const m = (o) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const tree = (kind) => misty(cornerShade(seasonPlant(lensPlants(applyWind(m({ map: leafSheet(), alphaTest: 0.42, side: THREE.DoubleSide }), { bend: 0.06 })), kind)), true), solid = (kind) => seasonPlant(lensPlants(m()), kind), leaves = tree('leaves');
  return (mats = { conifer: tree('conifer'), broadleaf: leaves, bush: leaves, rock: solid('rock'), boulder: solid('rock'), flower: solid('flower'), bloom: solid('bloom') });
}

/** How far every square lies from the nearest mountains (about, in map units). */
function fromMountains({ grid: { cols, count }, terrain }) {
  const d = new Float32Array(count).fill(99), a = CELL, b = CELL * 1.414, rows = count / cols;
  for (let i = 0; i < count; i++) if (terrain[i] === MOUNTAINS) d[i] = 0;
  const pass = (i, x, y, s) => { let v = d[i]; const row = y - s >= 0 && y - s < rows, l = x - s >= 0 && x - s < cols, r = x + s >= 0 && x + s < cols; if (l) v = Math.min(v, d[i - s] + a); if (row) { const k = i - s * cols; v = Math.min(v, d[k] + a); if (l) v = Math.min(v, d[k - s] + b); if (r) v = Math.min(v, d[k + s] + b); } d[i] = v; };
  for (let i = 0; i < count; i++) pass(i, i % cols, Math.floor(i / cols), 1);
  for (let i = count - 1; i >= 0; i--) pass(i, i % cols, Math.floor(i / cols), -1);
  return d;
}

export function createPlants(map, R) {
  const rand = mulberry32(map.seed * 29 + 11), n1 = createNoise2D(rand), n2 = createNoise2D(rand);
  let dice2 = rand; // random numbers used by put()
  const side = map.grid.cols * CELL, size = CHUNK * CELL, per = Math.round(side / size), buckets = new Map(), o = new THREE.Object3D(), tint = new THREE.Color();
  const ground = R.groundAt ?? R.heightAt; // what grows where is decided on the smooth ground, so that the finer mountains (peaks.js) move no plant
  const caves = cavesOf(map, R);
  const put = (kind, seed, x, z, h, sink = 0.01) => {
    const c = Math.floor((z - R.z0) / size) * per + Math.floor((x - R.x0) / size), key = `${kind}|${seed}|${c}`;
    if (!buckets.has(key)) buckets.set(key, []);
    o.position.set(x, R.heightAt(x, z) - sink, z); o.rotation.set((dice2() - 0.5) * 0.12, dice2() * 6.283, (dice2() - 0.5) * 0.12);
    const wide = kind === 'conifer' ? 1.15 : 1; o.scale.set(h * wide * (0.9 + dice2() * 0.2), h, h * wide * (0.9 + dice2() * 0.2)); o.updateMatrix();
    const l = 0.82 + dice2() * 0.36; tint.setRGB(l * (0.95 + dice2() * 0.15), l, l * 0.95);
    if (kind === 'conifer' || kind === 'broadleaf') { const r = R.fertileAt(x, z) * R.weightAt(FOREST, x, z); tint.r *= 1 - 0.42 * r; tint.g *= 1 + 0.12 * r; tint.b *= 1 + 0.35 * r; } // rich woods: deep emerald
    if (R.groundAt && Math.abs(R.heightAt(x, z) - ground(x, z)) > 0.004 && Math.hypot(R.heightAt(x + 0.03, z) - R.heightAt(x - 0.03, z), R.heightAt(x, z + 0.03) - R.heightAt(x, z - 0.03)) > 0.075) return; // too steep now
    if (caves.some((c) => Math.hypot(x - c.x - c.dx * 0.04, z - c.z - c.dz * 0.04) < 0.1)) return; // the way out of a cave stays clear
    buckets.get(key).push({ m: o.matrix.clone(), c: tint.clone() });
  };
  const wood = woodDensity(map), { grid } = map, away = fromMountains(map);
  /** Wood density between the middles of the squares; forest squares only, so the edge doesn't thin out twice. */
  const thick = (x, z) => { let s = 0, w = 0; for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) { const i = grid.cellAt(x + a * CELL, z + b * CELL); if (i < 0 || !wood[i]) continue; const f = (1 - Math.abs(x - grid.centerX(i)) / CELL) * (1 - Math.abs(z - grid.centerZ(i)) / CELL); if (f > 0) { s += wood[i] * f; w += f; } } return w ? s / w : 0.5; };
  const steps = Math.floor(side / SPACING);
  for (let j = 0; j < steps; j++) for (let i = 0; i < steps; i++) {
    const x = R.x0 + (i + rand()) * SPACING, z = R.z0 + (j + rand()) * SPACING, dice = rand();
    const s = R.shoreAt(x, z); if (s < 0.13 || R.riverAt(x, z) < 0.03) continue;
    const up = R.upAt?.(x, z) ?? 0, y = ground(x, z) - up, clump = fbm(n1, x * 1.1, z * 1.1, 3), fine = n2(x * 3.2, z * 3.2);
    const F = R.weightAt(FOREST, x, z), M = R.weightAt(MOUNTAINS, x, z), H = R.weightAt(HILLS, x, z), G = R.weightAt(PASTURE, x, z), A = R.weightAt(FIELD, x, z);
    const e = 0.03, slope = Math.hypot(ground(x + e, z) - ground(x - e, z), ground(x, z + e) - ground(x, z - e)) / (2 * e);
    const woods = smoothstep(0.25, 0.85, F + fine * 0.15) * Math.min(0.95, 0.12 + 1.0 * thick(x, z)) * (y < 0.5 ? 1 : 0);
    const skirt = M > 0.15 && slope < 1.2 ? (1 - smoothstep(0.28, 0.5, y + fine * 0.08)) * smoothstep(-0.35, 0.25, clump + fine * 0.3) * 0.6 * M : 0;
    const groves = (G * smoothstep(0.28, 0.5, clump + fine * 0.2) * 0.35 + H * smoothstep(0.15, 0.5, clump) * 0.22 + G * 0.006 + A * 0.006) * (slope < 0.9 && y < 0.45 ? 1 : 0);
    if (dice < woods + skirt) {
      const high = M > 0.4 || y > 0.25 || up > 0.2, far = smoothstep(PINES[0], PINES[1], (away[grid.cellAt(x, z)] ?? 99) + fine * 0.25), fir = M > 0.4 || (up > 0.15 && fine * 0.5 + 0.5 < smoothstep(0.12, 0.36, up) * 0.93) || clump + fine * 0.5 > (y > 0.25 ? CLUMPS[0] - 0.3 : CLUMPS[0]) * (1 - far) + CLUMPS[1] * far;
      const h = TREE * (fir ? 0.15 + rand() * 0.09 : 0.12 + rand() * 0.05) * (high ? 0.85 : 1) * (1 + 0.4 * R.fertileAt(x, z)); // fertile woods: taller trees
      put(fir ? 'conifer' : 'broadleaf', 1 + (rand() * (fir ? 3 : 2) | 0), x, z, h);
    } else if (dice < woods + skirt + groves) { const tree = rand() < 0.7; put(tree ? 'broadleaf' : 'bush', 1 + (rand() * 2 | 0), x, z, tree ? TREE * (0.08 + rand() * 0.06) : 0.025 + rand() * 0.03); }
    else if (dice > 1 - (H * 0.05 + F * 0.02 + G * 0.01) && slope < 1.2) put('bush', 1 + (rand() * 2 | 0), x, z, 0.025 + rand() * 0.03);
    else if (dice > 0.93 && dice < 0.93 + M * 0.03 * (slope < 0.8 ? 1 : 0) + H * 0.012) { const h = 0.01 + rand() * rand() * 0.03; put('rock', 1 + (rand() * 2 | 0), x, z, h, h * (0.35 + slope)); }
  }
  // Flowers on rich pastures; other rich land shows only in the colour of the ground, and in taller woods (own random numbers: everything else stays put)
  dice2 = mulberry32(map.seed * 43 + 7);
  const S = 0.1, many = Math.floor(side / S);
  for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
    const x = R.x0 + (i + dice2()) * S, z = R.z0 + (j + dice2()) * S, dice = dice2(), a = dice2(), b = dice2(), rich = R.fertileAt(x, z);
    if (rich < 0.45 || R.shoreAt(x, z) < 0.14 || R.riverAt(x, z) < 0.02) continue;
    const w = (t) => R.weightAt(t, x, z), v = 1 + (b * 3 | 0);
    if (w(PASTURE) > 0.5 && dice < 0.75) put('flower', v, x, z, 0.026 + a * 0.014, 0);
  }
  // in spring flowers stand on all pastures, in drifts
  dice2 = mulberry32(map.seed * 47 + 9);
  for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
    const x = R.x0 + (i + dice2()) * S, z = R.z0 + (j + dice2()) * S, dice = dice2(), a = dice2(); if (R.weightAt(PASTURE, x, z) < 0.5 || R.shoreAt(x, z) < 0.14 || R.riverAt(x, z) < 0.02 || dice > 0.5 + 0.7 * n2(x * 1.6, z * 1.6)) continue;
    const v = 1 + ((n1(x * 0.9 + 7, z * 0.9) + 1) * 1.5 | 0) % 3; put('bloom', v, x, z, 0.028 + a * 0.016, 0); put('bloom', a < 0.25 ? 1 + v % 3 : v, x + (dice2() - 0.5) * S, z + (dice2() - 0.5) * S, 0.024 + a * 0.014, 0);
  }
  // boulders lie below the steep faces of the mountains, the most right at the foot
  if (R.groundAt) {
    dice2 = mulberry32(map.seed * 61 + 5); const D = 0.075, lots = Math.floor(side / D);
    for (let j = 0; j < lots; j++) for (let i = 0; i < lots; i++) {
      const x = R.x0 + (i + dice2()) * D, z = R.z0 + (j + dice2()) * D, dice = dice2(), a = dice2(), M = R.weightAt(MOUNTAINS, x, z); if (M < 0.12 || R.shoreAt(x, z) < 0.15 || R.riverAt(x, z) < 0.02) continue;
      const slope = Math.hypot(R.heightAt(x + 0.04, z) - R.heightAt(x - 0.04, z), R.heightAt(x, z + 0.04) - R.heightAt(x, z - 0.04)) / 0.08; if (slope > 0.95) continue; let above = 0; for (let q = 0; q < 6; q++) above = Math.max(above, R.heightAt(x + [1, 0.5, -0.5, -1, -0.5, 0.5][q] * 0.22, z + [0, 0.87, 0.87, 0, -0.87, -0.87][q] * 0.22)); const wall = smoothstep(0.1, 0.35, above - R.heightAt(x, z)) * smoothstep(-0.5, 0.3, n2(x * 2.3, z * 2.3));
      if (dice < wall * 0.6) { const h = 0.008 + a * a * a * 0.05; put('boulder', 1 + (a * 97 | 0) % 3, x, z, h, h * (0.25 + slope * 1.1)); if (h > 0.02) for (let q = 0; q < 3; q++) { const s = 0.004 + dice2() * 0.008; put('boulder', 1 + q, x + (dice2() - 0.5) * 0.11, z + (dice2() - 0.5) * 0.11, s, s * (0.3 + slope)); } }
    }
  }
  const group = new THREE.Group(), meshes = []; let count = 0;
  for (const [key, list] of buckets) {
    const [kind, seed, c] = key.split('|'), model = plantModel(kind === 'bloom' ? 'flower' : kind, +seed), mesh = new THREE.InstancedMesh(model.far, materials()[kind], list.length);
    list.forEach((p, i) => { mesh.setMatrixAt(i, p.m); mesh.setColorAt(i, p.c); });
    mesh.castShadow = kind !== 'rock' && kind !== 'flower' && kind !== 'bloom'; mesh.receiveShadow = true; mesh.computeBoundingSphere(); count += list.length;
    group.add(mesh); meshes.push({ mesh, model, list, kind, seed: +seed, burns: kind === 'conifer' || kind === 'broadleaf' || kind === 'bush', tree: kind === 'conifer' || kind === 'broadleaf', cut: false, x: R.x0 + (c % per + 0.5) * size, z: R.z0 + (Math.floor(c / per) + 0.5) * size });
  }
  return {
    group, count,
    /** Remove whatever stands within `gap` of these points (roads, plots) and all trees inside `clearings` ({ x, z, r }); everything else is put back. Returns the plants for which `burnt` holds, they are left out too. */
    clearNear(points, gap, clearings = [], hidden = null, burnt = null) {
      const out = [];
      const near = new Map(), B = 0.15, id = (x, z) => Math.floor(x / B) * 4096 + Math.floor(z / B);
      for (const p of points) { const k = id(p[0], p[1]); if (!near.has(k)) near.set(k, []); near.get(k).push(p); }
      const hit = (m) => {
        const x = m.elements[12], z = m.elements[14], r = gap + Math.min(0.04, m.elements[5] * 0.2);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of near.get(id(x + a * B, z + b * B)) ?? []) if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < r * r) return true;
        return false;
      };
      const felled = (m) => { const x = m.elements[12], z = m.elements[14]; return clearings.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + Math.sin(x * 37 + z * 23) * 0.04); }; // a slightly ragged edge
      for (const p of meshes) {
        const keep = p.list.filter((o) => !hit(o.m) && !(p.tree && felled(o.m)) && !hidden?.(o.m.elements[12], o.m.elements[14]) && !(burnt && p.burns && burnt(o.m.elements[12], o.m.elements[14]) && out.push({ kind: p.kind, seed: p.seed, m: o.m, c: o.c }))), cut = keep.length < p.list.length;
        if (!cut && !p.cut) continue;
        keep.forEach((o, i) => { p.mesh.setMatrixAt(i, o.m); p.mesh.setColorAt(i, o.c); });
        p.mesh.count = keep.length; p.cut = cut; p.mesh.instanceMatrix.needsUpdate = p.mesh.instanceColor.needsUpdate = true;
      }
      return out;
    },
    /** Detailed models close to the camera, simple ones beyond `range`. */
    setDetail(cam, range) { const spring = seasonNow('bloom') > 0.03 && cam.y < 11, summer = seasonNow('rich') > 0.03; for (const p of meshes) { if (p.kind === 'bloom') p.mesh.visible = spring; else if (p.kind === 'flower') p.mesh.visible = summer; const g = Math.hypot(cam.x - p.x, cam.y, cam.z - p.z) < range ? p.model.near : p.model.far; if (p.mesh.geometry !== g) p.mesh.geometry = g; } },
    dispose() { for (const p of meshes) p.mesh.dispose(); },
  };
}
