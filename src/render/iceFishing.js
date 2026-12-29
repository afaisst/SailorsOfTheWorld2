// Fishers in winter: they walk out over the ice, drill a hole, and pull up fish until it is time to go home. Only for the eye, like the boats (harbors.js).
import * as THREE from 'three';
import { Batch, materials, shadeGeo } from './people.js';
import { kit, merge, person, mark } from './houseModels.js';
import { veil } from './fog.js';

const SIZE = 0.2, PACE = 0.05, LONGEST = 24, DRILL = 6, FISH = 34, CATCH = 8.5, REST = 3; // size of the figures; map units per second, but nobody walks longer than this many seconds; seconds to drill, to fish, from fish to fish, at home
let models = null, mat = null;
function make() {
  if (models) return models; mat = veil(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const man = kit(21), cloth = []; person(man, cloth, 0, 0, 0); mark(man.solid.slice(0, 1), 0, 1, 0.1, 0, 0); mark(man.solid.slice(1, 2), 0, 1, 0.1, 0, Math.PI); mark(man.solid, 2); mark(cloth, 0); for (const g of cloth) g.deleteAttribute('color');
  const H = kit(22); H.cyl(0.075, 0.075, 0.004, '#0b2d3b', 0, 0.006, 0, { seg: 18, jitter: 0.05 }); // the hole, crumbs of ice around it, a basket and a stool
  for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, r = 0.088 + H.rand() * 0.03; H.add(new THREE.IcosahedronGeometry(0.012 + H.rand() * 0.014, 0), k % 3 ? '#e8f1f6' : '#a9d0de', Math.cos(a) * r, 0.007, Math.sin(a) * r); }
  H.cyl(0.05, 0.038, 0.06, '#b98a4e', 0.16, 0.03, -0.06, { seg: 9 }); H.cyl(0.042, 0.042, 0.004, '#4a3320', 0.16, 0.0615, -0.06, { seg: 9 }); H.cyl(0.034, 0.034, 0.05, '#7a5632', -0.005, 0.025, -0.2, { seg: 8 });
  const D = kit(23); D.cyl(0.006, 0.006, 0.26, '#5b6068', 0, 0.13, 0, { seg: 5 }); D.box(0.1, 0.01, 0.01, '#7a5632', 0, 0.26, 0); D.box(0.01, 0.05, 0.01, '#7a5632', 0.045, 0.28, 0); for (let k = 0; k < 7; k++) D.box(0.05, 0.005, 0.014, '#9aa3ad', 0, 0.012 + k * 0.014, 0, { ry: k * 0.75 });
  const L = kit(24); L.cyl(0.004, 0.006, 0.2, '#7a5632', 0, 0.17, -0.07, { seg: 5, rx: 1.05 }); L.cyl(0.0012, 0.0012, 0.215, '#e9e4d6', 0, 0.108, 0.015, { seg: 3 }); // rod and line
  const F = kit(25); F.add(new THREE.OctahedronGeometry(0.5, 1).scale(0.024, 0.036, 0.095), '#b4c6d2', 0, 0, 0); F.add(new THREE.ConeGeometry(0.03, 0.04, 4).scale(0.3, 1, 1), '#8fa5b5', 0, 0, -0.058, { rx: Math.PI / 2 });
  return (models = { man: merge(man.solid, ['part']), cloth: merge(cloth, ['part']), hole: merge(H.solid), drill: merge(D.solid), rod: merge(L.solid), fish: merge(F.solid) });
}

export function createIceFishing(R) {
  const group = new THREE.Group(), batches = new Map(), o = new THREE.Object3D(), m = new THREE.Matrix4(), col = new THREE.Color(), X = materials(); let list = [], clock = 0;
  const batch = (k, geo, mt, extra = null) => { if (!batches.has(k)) batches.set(k, new Batch(group, geo, mt, { shadow: false, extra })); return batches.get(k); }, flat = new THREE.Vector3(0.09, 1, 0.09);
  const ground = (x, z) => Math.max(R.heightAt(x, z), 0) + 0.003;
  function draw() {
    if (!list.length && !batches.size) return; const M = make(), man = batch('man', M.man, X.walk, 'gait'), cloth = batch('cloth', M.cloth, X.walkCloth, 'gait'), shade = batch('shade', shadeGeo, X.shade), hole = batch('hole', M.hole, mat), drill = batch('drill', M.drill, mat), rod = batch('rod', M.rod, mat), fish = batch('fish', M.fish, mat), all = [man, cloth, shade, hole, drill, rod, fish];
    for (const b of all) b.begin(list.length);
    for (const f of list) {
      const { p, at } = f, L = at[f.end], walk = Math.min(LONGEST, Math.max(1, L / PACE)), t = (clock + f.from) % (2 * walk + DRILL + FISH + REST), out = t < walk, busy = !out && t < walk + DRILL + FISH, home = t > 2 * walk + DRILL + FISH, d = out ? t / walk * L : busy ? L : home ? 0 : L * (1 - (t - walk - DRILL - FISH) / walk);
      const [hx, hz] = f.hole, hy = ground(hx, hz) - 0.002, turn = f.face; // who fishes looks at the hole
      if (busy || !out) { const big = busy ? Math.min(1, 0.2 + (t - walk) / DRILL) : 1; o.position.set(hx, hy, hz); o.rotation.set(0, turn, 0, 'YXZ'); o.scale.set(SIZE * big, SIZE, SIZE * big); o.updateMatrix(); hole.add(o.matrix); }
      if (busy && t < walk + DRILL) { const k = (t - walk) / DRILL; o.position.set(hx, hy + 0.012 - 0.03 * k + Math.abs(Math.sin(k * 25)) * 0.002, hz); o.rotation.set(0, k * 70, 0, 'YXZ'); o.scale.setScalar(SIZE); o.updateMatrix(); drill.add(o.matrix); }
      const away = busy && t >= walk + DRILL, q = away ? t - walk - DRILL : 0, pull = away ? (q % CATCH) / CATCH : 0, jerk = pull > 0.84 ? Math.sin((pull - 0.84) / 0.16 * Math.PI) : 0;
      if (away) {
        o.position.set(hx, hy + 0.003, hz); o.rotation.set(-0.35 * jerk + 0.05 * Math.sin(q * 2.2), turn, 0, 'YXZ'); o.scale.setScalar(SIZE); o.updateMatrix(); rod.add(o.matrix);
        if (pull > 0.84) { const k = (pull - 0.84) / 0.16, bx = Math.cos(turn) * 0.16 * SIZE - Math.sin(turn) * 0.06 * SIZE, bz = -Math.sin(turn) * 0.16 * SIZE - Math.cos(turn) * 0.06 * SIZE; o.position.set(hx + bx * k, hy + 0.055 * Math.sin(k * Math.PI * 0.86) + 0.006, hz + bz * k); o.rotation.set(-1.3 + 2 * k, turn + 1.2, Math.sin(k * 30) * 0.4, 'YXZ'); o.scale.setScalar(SIZE * 1.25); o.updateMatrix(); fish.add(o.matrix); }
      }
      if (home) continue;
      let x = hx - Math.sin(turn) * 0.2 * SIZE, z = hz - Math.cos(turn) * 0.2 * SIZE, yaw = turn, gait = 0;
      if (!busy) { let lo = 1, hi = f.end; while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid] < d) lo = mid + 1; else hi = mid; } const a = p[lo - 1], b = p[lo], k = Math.min(1, Math.max(0, (d - at[lo - 1]) / (at[lo] - at[lo - 1] || 1))); x = a[0] + (b[0] - a[0]) * k; z = a[1] + (b[1] - a[1]) * k; yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + (out ? 0 : Math.PI); gait = (d + 0.001) * 6; }
      const y = ground(x, z); o.position.set(x, y + (gait ? Math.abs(Math.sin(gait * 20)) * 0.002 : busy && !away ? Math.abs(Math.sin(t * 9)) * 0.0015 : 0), z); o.rotation.set(busy && !away ? 0.18 : -0.12 * jerk, yaw, 0, 'YXZ'); o.scale.setScalar(SIZE); o.updateMatrix(); man.add(o.matrix, null, gait); cloth.add(o.matrix, col.set(f.color), gait); m.copy(o.matrix).scale(flat); shade.add(m);
    }
    for (const b of all) b.end();
  }
  return {
    group,
    /** list: [{ id, color, way: as in harbors.js, ground: [x, z] }]: who fishes on the ice now */
    set(next) { list = next.map(({ id, color, way, ground: [gx, gz] }) => { let end = way.at.findIndex((d) => d >= way.from); if (end < 1) end = Math.min(1, way.at.length - 1); const e = way.p[end], a = Math.atan2(e[0] - gx, e[1] - gz), r = 0.03; return { id, color, p: way.p, at: way.at, end, hole: [gx + Math.sin(a) * r, gz + Math.cos(a) * r], face: a + Math.PI, from: (id * 0.618 % 1) * 40 }; }); draw(); },
    update(dt, dist) { clock += dt; if (list.length && dist < 9) draw(); },
    dispose() { for (const b of batches.values()) b.dispose(); },
  };
}
