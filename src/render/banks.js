// What lies along the rivers: gravel and small boulders that cover the edges of the water, most of them near the mountains, some stones in the water, and tufts of grass. (Only decoration.)
// Every stretch of a river has its own meshes, drawn only while the camera is close; the few larger stones are seen from farther away.
import * as THREE from 'three';
import { mulberry32, createNoise2D, smoothstep } from '../core/noise.js';
import { coursesOf } from './course.js';
import { caveRock, boulder } from './caves.js';
import { snowy } from './season.js';
import { misty } from './air.js';

const STRETCH = 1.2, NEAR = [3.2, 7]; // length of a stretch; how close the camera must be for gravel and grass, and for the larger stones

function tuft() {
  const rand = mulberry32(5), pos = [], nor = [], color = [];
  for (let k = 0; k < 9; k++) { const a = rand() * 6.283, r = rand() * 0.35, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.6 + rand() * 0.5, b = rand() * 6.283, c = Math.cos(b) * 0.09, s = Math.sin(b) * 0.09, l = 0.8 + rand() * 0.35;
    pos.push(x - c, -0.1, z - s, x + c, -0.1, z + s, x * 2.1, h, z * 2.1); for (let q = 0; q < 3; q++) { nor.push(0, 1, 0); const g = q === 2 ? 1.25 * l : 0.6 * l; color.push(0.17 * g, 0.31 * g, 0.055 * g); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); return g;
}

/** Blades are lit like the ground they stand on, from both sides. */
function blades() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); mat.customProgramCacheKey = () => 'blades';
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);'); }; return misty(snowy(mat, 0.8, true));
}
export function createBanks(map, R) {
  const group = new THREE.Group(), rand = mulberry32(map.seed * 43 + 17), n2 = createNoise2D(mulberry32(map.seed + 5)), o = new THREE.Object3D(), tint = new THREE.Color(), parts = [];
  const rock = caveRock(), grass = blades(), shapes = { gravel: boulder(map.seed + 1, 0), stone: boulder(map.seed + 2, 1), tuft: tuft() };
  const put = (list, x, y, z, w, h, l, warm = 0) => { o.position.set(x, y, z); o.rotation.set(0, rand() * 6.283, 0); o.scale.set(w, h, w * (0.75 + rand() * 0.4)); o.updateMatrix(); tint.setRGB(l * (1 + warm), l, l * (1 - warm)); list.push({ x, z, m: o.matrix.clone(), c: tint.clone() }); };
  for (const { cave, line } of coursesOf(map, R)) {
    if (!cave) continue; let way = 0, lists = null, x0 = 0, z0 = 0, many = 0;
    const close = () => { if (lists) for (const k in lists) if (lists[k].length) parts.push({ kind: k, list: lists[k], x: x0 / many, z: z0 / many }); lists = null; };
    for (let k = 1; k < line.length; k++) {
      const [ax, az, aw, ay] = line[k - 1], [bx, bz, bw, by] = line[k], d = Math.hypot(bx - ax, bz - az) || 1e-6, tx = (bx - ax) / d, tz = (bz - az) / d; if (!lists || way % STRETCH + d >= STRETCH) { close(); lists = { gravel: [], stone: [], tuft: [] }; x0 = z0 = many = 0; }
      way += d; x0 += ax; z0 += az; many++; if (bw > 0.075 || R.shoreAt(bx, bz) < 0.12) continue; const wild = 1 - smoothstep(0.3, 3.4, way); // many stones near the mountain, few farther down
      for (const side of [-1, 1]) {
        const heap = smoothstep(-0.35, 0.5, n2(way * 2.3 + side * 40, cave.x)), place = (off) => { const f = rand(), e = (aw + (bw - aw) * f) * 0.86 + off; return [ax + (bx - ax) * f - tz * side * e, az + (bz - az) * f + tx * side * e]; };
        for (let q = (2.6 + 7.5 * wild) * (0.4 + heap) * d / 0.03 + rand(); q >= 1; q--) { const [x, z] = place(rand() ** 1.6 * (0.012 + 0.018 * wild) - 0.004), s = 0.0024 + rand() ** 2 * 0.0042; put(lists.gravel, x, Math.max(R.heightAt(x, z), Math.min(ay, by) - s * 0.4) + s * 0.2, z, s, s * (0.6 + rand() * 0.4), 1.3 + rand() * 0.9, (rand() - 0.6) * 0.14); }
        if (rand() < (0.28 + 0.62 * wild) * (0.3 + heap) * d / 0.03) { const [x, z] = place(rand() * 0.012 - 0.003), s = 0.006 + rand() ** 2 * 0.008; put(lists.stone, x, Math.max(R.heightAt(x, z), Math.min(ay, by) - s * 0.3) + s * 0.15, z, s, s * (0.6 + rand() * 0.35), 1.2 + rand() * 0.7, (rand() - 0.6) * 0.14); }
        for (let q = (1.7 - 0.7 * wild) * (1.15 - heap * 0.7) * d / 0.03 + rand(); q >= 1; q--) { const [x, z] = place(0.002 + rand() * 0.03), s = 0.009 + rand() * 0.01; put(lists.tuft, x, R.heightAt(x, z), z, s, s, 0.8 + rand() * 0.4, (rand() - 0.5) * 0.2); }
      }
      if (way > 0.08 && rand() < (0.025 + 0.13 * wild) * d / 0.03) { const e = (rand() - 0.5) * 1.1 * bw, s = 0.003 + rand() * 0.004; put(lists.stone, bx - tz * e, by - s * 0.1, bz + tx * e, s, s * 0.8, 1.0 + rand() * 0.4); } // in the water
    }
    close();
  }
  for (const p of parts) {
    const mesh = (p.mesh = new THREE.InstancedMesh(shapes[p.kind], p.kind === 'tuft' ? grass : rock, p.list.length)); mesh.receiveShadow = true; mesh.castShadow = p.kind === 'stone'; mesh.visible = false; group.add(mesh);
    p.list.forEach((q, i) => { mesh.setMatrixAt(i, q.m); mesh.setColorAt(i, q.c); }); mesh.computeBoundingSphere(); p.y = R.heightAt(p.x, p.z); p.far = NEAR[p.kind === 'stone' ? 1 : 0];
  }
  return {
    group,
    look({ position: c }) { for (const p of parts) p.mesh.visible = p.mesh.count > 0 && Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < p.far; },
    /** Leaves out what lies where nobody has been, hidden(x, z), and in the way of roads and houses, points: [[x, z]]. */
    clear(points, hidden) {
      const G = 0.05, taken = new Set(), key = (a, b) => a * 100003 + b; for (const [x, z] of points) taken.add(key(Math.round(x / G), Math.round(z / G)));
      const inWay = (x, z) => { const a = Math.floor(x / G), b = Math.floor(z / G); return taken.has(key(a, b)) || taken.has(key(a + 1, b)) || taken.has(key(a, b + 1)) || taken.has(key(a + 1, b + 1)); };
      for (const { mesh, list } of parts) { let n = 0; for (const q of list) { if (hidden?.(q.x, q.z) || (taken.size && inWay(q.x, q.z))) continue; mesh.setMatrixAt(n, q.m); mesh.setColorAt(n++, q.c); } mesh.count = n; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; }
    },
    dispose() { for (const p of parts) p.mesh.dispose(); for (const k in shapes) shapes[k].dispose(); rock.dispose(); grass.dispose(); },
  };
}
