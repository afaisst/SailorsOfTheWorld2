// Whose land and sea it is, as a surveyor would mark it: small posts on land and buoys on the water, evenly spaced, in the player's colour. No lines.
// Input: one byte per cell, the player's number (0-3) or 255 for nobody. Who owns what is up to the rules. Each mark stands just inside the border of its owner.
import * as THREE from 'three';
import { blur } from '../map/fields.js';
import { kit, merge } from './houseModels.js';
import { Batch, materials } from './people.js';
import { veil } from './fog.js';

const APART = 0.16, INSIDE = 0.03, POST = 0.05, BUOY = 0.0425; // map units from mark to mark, from the border to the mark, sizes of the models
export const PLAYER_COLORS = ['#d8382f', '#2f66d0', '#f2b824', '#9446c8'];
let made = null;
function models() {
  if (made) return made; const plain = (list) => { for (const g of list) g.deleteAttribute('color'); return merge(list); };
  // post: a stake with a painted head and a white band, held by a few stones
  const P = kit(17), pc = []; P.cyl(0.07, 0.08, 0.5, '#7a5a38', 0, 0.25, 0, { seg: 6 }); P.cyl(0.074, 0.074, 0.09, '#f4efe2', 0, 0.5, 0, { seg: 6, jitter: 0.04 }); P.cyl(0.078, 0.078, 0.3, '#ffffff', 0, 0.69, 0, { seg: 6, to: pc }); P.cyl(0.001, 0.078, 0.1, '#ffffff', 0, 0.89, 0, { seg: 6, to: pc });
  for (let k = 0; k < 5; k++) P.add(new THREE.IcosahedronGeometry(0.06 + P.rand() * 0.035, 0), k % 2 ? '#9a9184' : '#7f776b', Math.cos(k * 1.257) * 0.12, 0.025, Math.sin(k * 1.257) * 0.12, { ry: k, jitter: 0.25 });
  // buoy: a painted float with a white band, a short mast and a ball on top
  const B = kit(19), bc = []; B.cyl(0.24, 0.16, 0.14, '#ffffff', 0, 0.02, 0, { seg: 12, to: bc }); B.cyl(0.215, 0.24, 0.07, '#f4efe2', 0, 0.125, 0, { seg: 12, jitter: 0.04 }); B.cyl(0.05, 0.205, 0.42, '#ffffff', 0, 0.37, 0, { seg: 10, to: bc });
  B.cyl(0.018, 0.018, 0.2, '#4a4038', 0, 0.66, 0, { seg: 5 }); B.add(new THREE.IcosahedronGeometry(0.075, 1), '#ffffff', 0, 0.8, 0, { to: bc });
  return (made = { post: { solid: merge(P.solid), cloth: plain(pc) }, buoy: { solid: merge(B.solid), cloth: plain(bc) } });
}

/** A color as light and blue-green as shallow water (turquoise) gets darker on a buoy, so that it can be seen; all others stay. */
const hsl = {}, unlikeWater = (c) => { c.getHSL(hsl); return hsl.h > 0.42 && hsl.h < 0.56 ? c.multiplyScalar(0.3) : c; };

/** The edges of the area where a (one value per cell) is above 0.5, as smooth lines -> [{ p: [[x, z], …], closed }], the area on the same side all along. */
export function outlines(grid, a) {
  const { cols, rows } = grid, at = new Map(), links = new Map();
  const cross = (c, r, d) => { const k = (r * cols + c) * 2 + (d ? 1 : 0); if (!at.has(k)) { const u = a[r * cols + c], v = d ? a[(r + 1) * cols + c] : a[r * cols + c + 1], t = (0.5 - u) / (v - u); at.set(k, [grid.x0 + (c + 0.5 + (d ? 0 : t)) * grid.cell, grid.z0 + (r + 0.5 + (d ? t : 0)) * grid.cell]); } return k; };
  const join = (p, q) => { for (const [s, e] of [[p, q], [q, p]]) { if (!links.has(s)) links.set(s, []); links.get(s).push(e); } };
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const i = r * cols + c, A = a[i] > 0.5, B = a[i + 1] > 0.5, C = a[i + cols + 1] > 0.5, D = a[i + cols] > 0.5; if (A === B && B === C && C === D) continue;
    const e = []; if (A !== B) e.push(cross(c, r, 0)); if (B !== C) e.push(cross(c + 1, r, 1)); if (C !== D) e.push(cross(c, r + 1, 0)); if (D !== A) e.push(cross(c, r, 1));
    if (e.length === 2) join(e[0], e[1]); else if ((a[i] + a[i + 1] + a[i + cols] + a[i + cols + 1] > 2) === A) { join(e[0], e[1]); join(e[2], e[3]); } else { join(e[0], e[3]); join(e[1], e[2]); }
  }
  const out = [], used = new Set(), walk = (s) => { const line = [s]; used.add(s); for (let k = s; ;) { const n = links.get(k).find((q) => !used.has(q)); if (n === undefined) return line; used.add(n); line.push(n); k = n; } };
  for (const [k, n] of links) if (!used.has(k) && n.length === 1) out.push({ p: walk(k).map((q) => at.get(q)), closed: false });
  for (const k of links.keys()) if (!used.has(k)) out.push({ p: walk(k).map((q) => at.get(q)), closed: true });
  return out;
}

/** The point of a line at distance d from its start. */
function pointAt({ q, run }, d) { let lo = 1, hi = run.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (run[m] < d) lo = m + 1; else hi = m; } const s = (d - run[lo - 1]) / (run[lo] - run[lo - 1] || 1); return [q[lo - 1][0] + (q[lo][0] - q[lo - 1][0]) * s, q[lo - 1][1] + (q[lo][1] - q[lo - 1][1]) * s]; }
/** Where the marks of a line go: old places that still lie on it stay, the gaps are filled evenly. → { q, run, long, d: distances from the start, at: the same as points } */
function spread({ p, closed }, old) {
  const q = closed ? [...p, p[0]] : p, run = [0]; for (let k = 1; k < q.length; k++) run.push(run[k - 1] + Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1])); const long = run.at(-1), keep = [];
  for (const { x, z } of old) { let best = 0.03, at = -1; for (let k = 1; k < q.length; k++) { const [ax, az] = q[k - 1], dx = q[k][0] - ax, dz = q[k][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), e = Math.hypot(ax + dx * t - x, az + dz * t - z); if (e < best) { best = e; at = run[k - 1] + (run[k] - run[k - 1]) * t; } } if (at >= 0) keep.push(at); }
  keep.sort((a, b) => a - b); const d = []; for (const a of keep) if (!d.length || a - d.at(-1) > APART * 0.55) d.push(a); if (closed && d.length > 1 && d[0] + long - d.at(-1) <= APART * 0.55) d.pop();
  if (!d.length) { const n = Math.max(closed ? 3 : 1, Math.round(long / APART)); for (let k = 0; k < n; k++) d.push((k + 0.5) * long / n); }
  else { const own = [...d], fill = (a, b) => { const n = Math.round((b - a) / APART); for (let k = 1; k < n; k++) d.push(a + (b - a) * k / n); }; for (let k = 1; k < own.length; k++) fill(own[k - 1], own[k]); if (closed) fill(own.at(-1), own[0] + long); else { fill(-APART / 2, own[0]); fill(own.at(-1), long + APART / 2); } }
  const line = { q, run, long, d: d.map((v) => (closed ? (v + long) % long : Math.min(long, Math.max(0, v)))) }; return { ...line, at: line.d.map((v) => pointAt(line, v)) };
}

export function createBorders(map, R) {
  const { grid } = map, group = new THREE.Group(), X = materials(), M = models(), o = new THREE.Object3D(), col = new THREE.Color();
  const parts = Object.fromEntries(['post', 'buoy'].map((k) => [k, [new Batch(group, M[k].solid, k === 'post' ? X.solid : X.ship, { shadow: k === 'post' }), new Batch(group, M[k].cloth, k === 'post' ? X.cloth : X.shipCloth, { shadow: k === 'post' })]]));
  let owner = null, lines = [], marks = [], colors = PLAYER_COLORS, painted = '', big = 1, tossed = false, moved = false, clock = 1, going = [], patch = null;
  function draw(sea = null) {
    const all = going.length ? [...marks, ...going] : marks, n = { post: 0, buoy: 0 }, e = clock * clock * (3 - 2 * clock); for (const m of all) n[m.kind]++;
    for (const k of ['post', 'buoy']) {
      if (!n[k] && !parts[k][0].mesh) continue; for (const b of parts[k]) b.begin(n[k]);
      for (const m of all) if (m.kind === k) { const f = m.from, up = clock >= 1 ? 1 : m.goes ? 1 - e : m.fresh ? Math.max(0.01, e) : 1; o.position.set(m.x, m.y, m.z); if (f && clock < 1) { const x = f.x + (m.x - f.x) * e, z = f.z + (m.z - f.z) * e; o.position.set(x, (k === 'post' ? Math.max(R.heightAt(x, z), 0) - 0.004 : 0) + Math.sin(Math.PI * e) * 0.03, z); } o.rotation.set(0, m.turn, 0, 'YXZ'); if (k === 'buoy') sea?.carry(o, 0.05); o.scale.setScalar((k === 'post' ? POST : BUOY) * big * up); o.updateMatrix(); parts[k][0].add(o.matrix); col.set(colors[m.player] ?? PLAYER_COLORS[m.player]); parts[k][1].add(o.matrix, k === 'buoy' ? unlikeWater(col) : col); }
      for (const b of parts[k]) b.end();
    }
  }
  /** The squares that have just changed hands light up in the color of their new owner, softly towards the rim, and fade. */
  function flash(cells) {
    if (patch) { group.remove(patch); patch.geometry.dispose(); patch.material.dispose(); patch = null; } if (!cells.length || cells.length > 1500) return; const has = new Set(cells);
    const pos = [], tint = [], index = [], e = grid.cell / 2, N = 2; for (const i of cells) { const x = grid.centerX(i), z = grid.centerZ(i), at = pos.length / 3; col.set(colors[owner[i]] ?? PLAYER_COLORS[owner[i]]); for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) { const u = x + (a / N * 2 - 1) * e, v = z + (b / N * 2 - 1) * e; pos.push(u, Math.max(R.heightAt(u, v), 0) + 0.006, v); const soft = [[a, b], [1, b], [a, 1]].every(([p, q]) => has.has(i + (p - 1) + (q - 1) * grid.cols)); tint.push(col.r, col.g, col.b, soft ? 1 : 0); } for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const p = at + b * (N + 1) + a; index.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 4)); g.setIndex(index);
    patch = new THREE.Mesh(g, veil(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }))); patch.renderOrder = 2; group.add(patch); patch.userData.t = 0;
  }
  return {
    group,
    /** True if the owners have changed. After that call lay(). open(cell): only there new land lights up. */
    set(next, tint, open = () => true) {
      if (tint) { colors = tint; const now = [...tint].join(); if (now !== painted) { painted = now; if (marks.length) draw(); } } // (new colors reach the marks that already stand)
      if (!next) { const had = lines.length > 0; owner = null; lines = []; going = []; flash([]); return had; }
      if (owner && owner.length === next.length && owner.every((v, i) => v === next[i])) return false; const before = owner, slots = lines.flatMap((l) => l.at.map(([x, z]) => ({ player: l.player, x, z }))); owner = Uint8Array.from(next); lines = []; if (before) { moved = true; flash([...owner.keys()].filter((i) => owner[i] !== before[i] && owner[i] < 4 && open(i))); }
      for (let p = 0; p < 4; p++) { const a = Float32Array.from(owner, (v) => (v === p ? 1 : 0)); if (!a.includes(1)) continue; const f = blur(a, grid.cols, grid.rows, 1, 2); for (const l of outlines(grid, f)) lines.push({ player: p, f, ...l, ...spread(l, slots.filter((s) => s.player === p)) }); }
      return true;
    },
    /** Puts the marks down, clear of these circles ([{ x, z, r }]: roads and buildings) and only where open(x, z) says that the place has been explored. */
    lay(circles, open = () => true) {
      const B = 0.4, near = new Map(), id = (x, z) => Math.floor(x / B) * 4096 + Math.floor(z / B); for (const c of circles) { const e = c.r + 0.03; for (let a = Math.floor((c.x - e) / B); a <= Math.floor((c.x + e) / B); a++) for (let b = Math.floor((c.z - e) / B); b <= Math.floor((c.z + e) / B); b++) { const k = a * 4096 + b; if (!near.has(k)) near.set(k, []); near.get(k).push(c); } }
      marks = [];
      const old = marks; for (const line of lines) {
        const { player, f, closed } = line;
        const long = line.long, along = (d) => pointAt(line, closed ? (d + long) % long : Math.min(long, Math.max(0, d))), v = (x, z) => { const u = (x - grid.x0) / grid.cell - 0.5, w = (z - grid.z0) / grid.cell - 0.5, i = Math.min(grid.cols - 2, Math.max(0, Math.floor(u))), j = Math.min(grid.rows - 2, Math.max(0, Math.floor(w))), s = u - i, t = w - j, k = j * grid.cols + i; return (f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[k + grid.cols] * (1 - s) + f[k + grid.cols + 1] * s) * t; };
        const spot = (d) => { const [x, z] = along(d), gx = v(x + 0.06, z) - v(x - 0.06, z), gz = v(x, z + 0.06) - v(x, z - 0.06), l = Math.hypot(gx, gz) || 1; return [x + gx / l * INSIDE, z + gz / l * INSIDE]; };
        for (const d of line.d) for (const off of [0, 0.025, -0.025, 0.05, -0.05]) { // a step aside if something is in the way
          const [x, z] = spot(d + off), s = R.shoreAt(x, z), sea = s < 0; if (Math.abs(s) < (sea ? 0.045 : 0.02) || (R.riverAt && R.riverAt(x, z) < 0.03)) continue; if (!open(x, z)) break; if (sea && map.rock && grid.within(grid.cellAt(x, z), 0.13).some((i) => map.rock[i])) continue;
          if ((near.get(id(x, z)) ?? []).some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 0.02)) continue;
          marks.push({ kind: sea ? 'buoy' : 'post', player, x, z, y: sea ? 0 : Math.max(R.heightAt(x, z), 0) - 0.004, turn: (x * 7.3 + z * 3.1) % 6.28 }); break;
        }
      }
      if (moved) { // after a change of owners: marks that stay don't move, new ones come from the nearest one that has to go, or rise; the others sink
        moved = false; clock = 0; const same = (a, b) => a.player === b.player && a.kind === b.kind, left = old.filter((a) => !marks.some((b) => same(a, b) && Math.hypot(a.x - b.x, a.z - b.z) < 0.03)), fresh = marks.filter((b) => !old.some((a) => same(a, b) && Math.hypot(a.x - b.x, a.z - b.z) < 0.03));
        for (const [a, b] of left.flatMap((a) => fresh.filter((b) => same(a, b) && Math.hypot(a.x - b.x, a.z - b.z) < 0.55).map((b) => [a, b])).sort((p, q) => Math.hypot(p[0].x - p[1].x, p[0].z - p[1].z) - Math.hypot(q[0].x - q[1].x, q[0].z - q[1].z))) if (!a.goes && !b.from) { a.goes = true; b.from = a; }
        going = left.filter((a) => !a.goes); for (const a of going) a.goes = true; for (const b of fresh) if (!b.from) b.fresh = true;
      } else if (clock < 1) for (const m of marks) { const was = old.find((a) => a.player === m.player && Math.hypot(a.x - m.x, a.z - m.z) < 0.01); if (was) { m.from = was.from; m.fresh = was.fresh; } } // laid again while they are on their way
      draw();
    },
    /** Posts on land, for the trees to keep clear of: [[x, z]] */
    points() { const e = 0.03; return marks.filter((m) => m.kind === 'post').flatMap(({ x, z }) => [[x, z], [x + e, z], [x - e, z], [x, z + e], [x, z - e]]); },
    get marks() { return marks; },
    /** From far away the marks are drawn larger, so that they can still be seen. In high waves the buoys go up and down. */
    update(dist, sea, dt = 0) {
      if (patch) { const t = (patch.userData.t += dt / 3.2); patch.material.opacity = 0.42 * Math.min(1, t * 8) * (1 - Math.min(1, t)) ** 1.3; if (t >= 1) flash([]); }
      if (clock < 1) { clock = Math.min(1, clock + dt / 1.6); if (clock >= 1) { going = []; for (const m of marks) m.from = m.fresh = undefined; } draw(sea?.rough ? sea : null); }
      if (!marks.length) return; const want = Math.min(2.6, Math.max(1, dist / 5)), rough = !!sea?.rough; if (Math.abs(want / big - 1) > 0.04 || rough || tossed) { big = want; draw(rough ? sea : null); tossed = rough; } },
    dispose() { flash([]); for (const list of Object.values(parts)) for (const b of list) b.dispose(); },
  };
}
