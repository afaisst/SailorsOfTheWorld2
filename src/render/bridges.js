// Bridges wherever a road crosses a river, all in one mesh: planks, rails and posts of wood for a dirt road, an arch with low walls for a paved one.
import * as THREE from 'three';
import { veil } from './fog.js';

const WIDE = 0.076, GAP = 0.019, BANK = 0.022;
/** lines: the drawn roads, [{ p: [[x, z]], stone: [0 … 1 per point] }]. Sets R.bridges, so that whoever crosses walks on the planks. → mesh or null */
export function createBridges(R, lines) {
  R.bridges = []; if (!R.river) return null; const pos = [], col = [], c = new THREE.Color();
  // a box from (x, y, z) to both sides along the three axes
  const box = (m, f, s, u, tone) => {
    const P = (a, b, d) => [m[0] + f[0] * a + s[0] * b + u[0] * d, m[1] + f[1] * a + s[1] * b + u[1] * d, m[2] + f[2] * a + s[2] * b + u[2] * d]; c.set(tone < 0 ? '#a39b8c' : '#8a6238').multiplyScalar(Math.abs(tone));
    for (const [a, b, d, e] of [[[-1, -1, 1], [-1, 1, 1], [1, 1, 1], [1, -1, 1]], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, -1], [-1, 1, -1], [-1, 1, 1], [-1, -1, 1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [1, -1, 1], [1, -1, -1]]]) for (const v of [a, b, d, a, d, e]) { pos.push(...P(...v)); col.push(c.r, c.g, c.b); }
  };
  for (const { p, stone } of lines) {
    const wet = p.map(([x, z]) => R.riverAt(x, z) < BANK && R.shoreAt(x, z) > -0.02);
    for (let k = 0; k < p.length; k++) {
      if (!wet[k]) continue; let e = k; while (e + 1 < p.length && (wet[e + 1] || wet[e + 2])) e++;
      const from = Math.max(0, k - 1), to = Math.min(p.length - 1, e + 1), run = p.slice(from, to + 1), paved = !!stone && stone.slice(from, to + 1).reduce((a, b) => a + b, 0) > run.length / 2; k = e; if (run.length < 2) continue;
      const at = [0]; for (let i = 1; i < run.length; i++) at.push(at[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
      const L = at.at(-1), n = Math.max(2, Math.round(L / GAP * (paved ? 1.7 : 1))), end = (q) => Math.max(R.heightAt(...q), R.riverAt(...q) < 0.02 ? R.waterAt(...q) + 0.012 : -9) + 0.004, ya = end(run[0]), yb = end(run.at(-1)), arch = Math.min(0.022, 0.008 + L * 0.05) * (paved ? 1.35 : 1);
      const spot = (d) => { let i = 1; while (i < at.length - 1 && at[i] < d) i++; const t = (d - at[i - 1]) / (at[i] - at[i - 1] || 1), f = d / L; return [run[i - 1][0] + (run[i][0] - run[i - 1][0]) * t, ya + (yb - ya) * f + arch * 4 * f * (1 - f), run[i - 1][1] + (run[i][1] - run[i - 1][1]) * t]; };
      const s = Array.from({ length: n + 1 }, (_, i) => spot(L * i / n)), rail = [];
      for (let i = 0; i < n; i++) {
        const a = s[i], b = s[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), g = Math.hypot(d[0], d[2]) || 1, f = d.map((v) => v / l), sd = [-d[2] / g, 0, d[0] / g], up = [-f[1] * d[0] / g, g / l, -f[1] * d[2] / g], m = a.map((v, j) => (v + b[j]) / 2), sc = (v, q) => v.map((x) => x * q), tone = 0.85 + ((i * 7) % 5) * 0.08;
        if (paved) { // slabs, a wall on each side and the arch below, open in the middle where the water runs
          const h = (i + 0.5) / n, open = Math.sqrt(Math.max(0, 1 - ((h * 2 - 1) / 0.8) ** 2)), foot = Math.min(R.heightAt(m[0], m[2]), m[1]) - 0.02, low = open ? Math.max(foot, m[1] - 0.012 - (1 - open) * 0.05) : foot, shade = -(0.7 + ((i * 7) % 5) * 0.075);
          box(m, sc(f, l * 0.5), sc(sd, WIDE / 2), sc(up, 0.004), shade); box([m[0], (low + m[1]) / 2, m[2]], sc(f, l * 0.52), sc(sd, WIDE / 2 - 0.002), [0, Math.max(0.002, (m[1] - low) / 2), 0], shade * 0.72);
          for (const side of [-1, 1]) { const w = sc(sd, side * (WIDE / 2 - 0.001)); box([m[0] + w[0], m[1] + 0.009, m[2] + w[2]], sc(f, l * 0.51), sc(sd, 0.0036), sc(up, 0.0095), shade * 0.95); if (i === 0 || i === n - 1) box([m[0] + w[0], m[1] + 0.008, m[2] + w[2]], sc(f, 0.006), sc(sd, 0.006), [0, 0.016, 0], -0.95); }
          rail.push([m[0], m[2], m[1] + 0.004]); continue;
        }
        box(m, sc(f, l * 0.46), sc(sd, WIDE / 2), sc(up, 0.0028), tone);
        for (const side of [-1, 1]) {
          const o = sc(sd, side * (WIDE / 2 - 0.003)); box([m[0] + o[0], m[1] - 0.005, m[2] + o[2]], sc(f, l * 0.52), sc(sd, 0.0035), sc(up, 0.004), 0.62); // beam below
          box([m[0] + o[0], m[1] + 0.021, m[2] + o[2]], sc(f, l * 0.52), sc(sd, 0.0022), sc(up, 0.0022), 0.95); // rail
          if (i % 3 === 0 || i === n - 1) { const foot = Math.min(R.heightAt(m[0] + o[0], m[2] + o[2]) - 0.006, m[1] - 0.006), top = m[1] + 0.025; box([m[0] + o[0], (foot + top) / 2, m[2] + o[2]], sc(f, 0.0034), sc(sd, 0.0034), [0, (top - foot) / 2, 0], 0.7); }
        }
        rail.push([m[0], m[2], m[1] + 0.002]);
      }
      const mid = s[n >> 1]; R.bridges.push({ p: rail, x: mid[0], z: mid[2], r: L / 2 + 0.06 });
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, veil(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.8)); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
