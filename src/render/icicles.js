// Winter on the roofs: thick, rounded snow that glitters, and icicles along the lower edges. The roofs are found once in the finished model of each kind of building,
// so nothing that draws buildings has to know about them. Both use the places of the buildings they belong to (the same matrices), and are drawn only where snow lies on the ground, icicles only in winter, and not from far away.
import * as THREE from 'three';
import { materials } from './people.js';
import { mulberry32 } from '../core/noise.js';
import { veil } from './fog.js';
import { windUniforms } from './wind.js';
import { seasonNow, seasonUniforms, snowBegins, LIES_GLSL } from './season.js';

const LOOK = 0.7, FAR = 7, THIN = [9, 14];  // seconds between two looks at which buildings there are; from this distance on nobody would see icicles; between these the snow gets flat
const LOW = 0.2, STEP = 0.042, WIDE = 0.0125, SIZE = [0.035, 0.15]; // in units of a building: nothing below this height; distance between two icicles; radius; length
const THICK = 0.115, OVER = 0.034, MEET = 0.14; // of the snow; how far it leans over the edges; slopes that end this close to each other meet at a ridge
const known = new WeakMap(), hangs = { value: 0 }, lies = { value: 0 };

/** { ice, snow }: what hangs from and lies on the roofs of one model, each a geometry or null. */
function winter(geo) {
  if (known.has(geo)) return known.get(geo);
  const P = geo.attributes.position, ix = geo.index, n = ix ? ix.count : P.count, [a, b, c, u, v] = Array.from({ length: 5 }, () => new THREE.Vector3()), key = (p) => `${Math.round(p.x * 500)},${Math.round(p.y * 500)},${Math.round(p.z * 500)}`;
  const edges = new Map(), tris = [], root = [], find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  for (let i = 0; i < n; i += 3) {
    [a, b, c].forEach((p, k) => p.fromBufferAttribute(P, ix ? ix.getX(i + k) : i + k)); const N = u.subVectors(b, a).cross(v.subVectors(c, a)), size = N.length() / 2, up = N.y / (2 * size || 1);
    if (size < 1e-6 || up < 0.3 || up > 0.97) continue; const me = tris.length, normal = N.clone().normalize(); tris.push({ size, at: [a.clone(), b.clone(), c.clone()], normal }); root.push(me); // a slope that snow lies on
    for (const [p, q, r] of [[a, b, c], [b, c, a], [c, a, b]]) {
      const k = [key(p), key(q)].sort().join('|'), all = edges.get(k) ?? []; edges.set(k, all); for (const e of all) if (tris[e.of].normal.dot(normal) > 0.3) root[find(me)] = find(e.of); // (the narrow end of a board is not part of its slope)
      const along = u.subVectors(q, p).normalize(), out = new THREE.Vector3().addVectors(p, q).multiplyScalar(0.5).sub(r); out.addScaledVector(along, -out.dot(along)); all.push({ p: p.clone(), q: q.clone(), of: me, drop: r.y - (p.y + q.y) / 2, ox: out.x, oz: out.z });
    }
  }
  const whole = new Map(); tris.forEach((t, i) => { const k = find(i); if (!whole.has(k)) whole.set(k, { size: 0, box: new THREE.Box3() }); const w = whole.get(k); w.size += t.size; for (const p of t.at) w.box.expandByPoint(p); });
  const roof = (i) => { const w = whole.get(find(i)); return w.size >= 0.03 && w.size / w.box.getSize(u).length() > 0.055; }; // small slopes and narrow boards are no roofs
  const rims = [...edges.values()].flatMap((all) => all.filter((e) => roof(e.of) && all.filter((x) => find(x.of) === find(e.of)).length === 1)); // where a slope ends
  const made = { ice: icicles(rims), snow: blanket(tris.map((t, i) => ({ ...t, of: find(i), i })).filter((t) => roof(t.i) && t.at.every((p) => p.y > LOW)), rims, find, key) };
  known.set(geo, made); return made;
}

function icicles(rims) {
  const pos = [], nor = [], tip = [], rand = mulberry32(977); let left = 0;
  for (const e of rims) {
    const L = e.p.distanceTo(e.q); if (e.drop < 0.02 || Math.min(e.p.y, e.q.y) < LOW || Math.abs(e.p.y - e.q.y) > 0.3 * L) continue; // only the lower edges
    for (left += L; left > 0; left -= STEP * (0.6 + rand() * 0.8)) {
      const f = rand(), o = Math.hypot(e.ox, e.oz) || 1, x = e.p.x + (e.q.x - e.p.x) * f + e.ox / o * 0.004, y = e.p.y + (e.q.y - e.p.y) * f + 0.004, z = e.p.z + (e.q.z - e.p.z) * f + e.oz / o * 0.004, long = SIZE[0] + (SIZE[1] - SIZE[0]) * rand() ** 2.2, r = WIDE * (0.6 + 2.5 * long), t = rand() * 6;
      for (let k = 0; k < 3; k++) { const p = t + k * 2.094, q = p + 2.094, m = p + 1.047; pos.push(x + Math.cos(q) * r, y, z + Math.sin(q) * r, x + Math.cos(p) * r, y, z + Math.sin(p) * r, x, y, z); for (let j = 0; j < 3; j++) nor.push(Math.cos(m) * 0.95, 0.3, Math.sin(m) * 0.95); tip.push(0, 0, long); }
    }
  }
  if (!pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1)); return g;
}

/** Snow over these triangles: one closed body. The same net, lifted up, lower towards the edges and rounded down over all of them; two slopes that meet at a ridge share their snow there. */
function blanket(tris, edges, find, key) {
  if (!tris.length) return null;
  const pts = new Map(), id = (t, p) => `${t.of}/${key(p)}`; // corners, shared within one slope
  for (const t of tris) for (const p of t.at) { const k = id(t, p); if (!pts.has(k)) pts.set(k, { p, of: t.of, n: new THREE.Vector3(), ox: 0, oz: 0, rim: false, ridge: false, mate: null }); pts.get(k).n.addScaledVector(t.normal, t.size); }
  const rims = []; for (const e of edges) { const k = find(e.of), A = pts.get(`${k}/${key(e.p)}`), B = pts.get(`${k}/${key(e.q)}`); if (A && B) rims.push({ A, B, e, ridge: e.drop < -0.004 && Math.abs(e.p.y - e.q.y) < 0.2 * e.p.distanceTo(e.q) }); }
  for (const { A, B, ridge } of rims) if (ridge) A.ridge = B.ridge = true;
  const tops = [...pts.values()].filter((q) => q.ridge); for (const q of tops) { let far = MEET; for (const o of tops) { const d = o.of === q.of ? far : o.p.distanceTo(q.p); if (d < far) { far = d; q.mate = o; } } }
  for (const q of tops) if (q.mate && q.mate.mate !== q) q.mate = null; // (only true pairs)
  for (const r of rims) { r.shut = r.ridge && r.A.mate && r.B.mate; if (r.shut) continue; const o = Math.hypot(r.e.ox, r.e.oz) || 1; for (const q of [r.A, r.B]) { q.rim = true; q.ox += r.e.ox / o; q.oz += r.e.oz / o; } }
  const pos = [], lift = [], index = []; let many = 0; const add = (p, l) => { pos.push(p.x, p.y, p.z); lift.push(...l); return many++; };
  for (const q of pts.values()) {
    q.n.normalize(); const at = q.mate ? q.p.clone().add(q.mate.p).multiplyScalar(0.5) : q.p, { x, y, z } = at, sx = x - q.p.x, sy = y - q.p.y, sz = z - q.p.z, nx = q.mate ? 0 : q.n.x, nz = q.mate ? 0 : q.n.z; // (at a ridge both slopes go to the same point)
    const lump = 1 + 0.28 * Math.sin(x * 9.3 + z * 5.1 + 1) * Math.sin(z * 11.7 - x * 4.3 + y * 7), t = THICK * lump, o = Math.hypot(q.ox, q.oz) || 1, out = q.rim ? OVER : 0, ox = q.ox / o, oz = q.oz / o;
    q.top = add(q.p, [sx + nx * t * 0.35 + ox * out * 0.7, sy + t * (q.rim ? 0.62 : 1), sz + nz * t * 0.35 + oz * out * 0.7]);
    if (q.rim) { q.side = add(q.p, [sx + ox * out, sy + t * 0.12, sz + oz * out]); q.foot = add(q.p, [sx + ox * 0.004, sy - (q.mate ? 0.05 : 0.026), sz + oz * 0.004]); }
  }
  for (const t of tris) index.push(...t.at.map((p) => pts.get(id(t, p)).top));
  for (const { A, B, shut } of rims) if (!shut) for (const [hi, lo] of [['top', 'side'], ['side', 'foot']]) index.push(A[hi], A[lo], B[lo], A[hi], B[lo], B[hi]);
  // smooth normals of the finished shape: that is what makes it look soft
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.map((x, i) => x + lift[i]), 3)); g.setIndex(index); g.computeVertexNormals(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lift', new THREE.Float32BufferAttribute(lift, 3)); return g;
}

const LINE = { uSline: seasonUniforms.uSline, uSnowLow: seasonUniforms.uSnowLow, uSnowTop: seasonUniforms.uSnowTop }, NONE = '\nif (white < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);'; // (without snow on the ground a building shows neither)
let ice = null, snow = null;
function iceMaterial() {
  if (ice) return ice; ice = new THREE.MeshLambertMaterial({ color: '#cfe8f7', emissive: '#4f7690' });
  ice.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, LINE, { uHangs: hangs }); sh.vertexShader = LIES_GLSL + 'attribute float tip; uniform float uHangs;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat white = uHangs * lies(instanceMatrix[3].y); transformed.y -= tip * white;').replace('#include <project_vertex>', '#include <project_vertex>' + NONE); };
  ice.customProgramCacheKey = () => 'icicles'; return veil(ice);
}
function snowMaterial() {
  if (snow) return snow; snow = new THREE.MeshLambertMaterial({ color: new THREE.Color(0.86, 0.9, 0.96), emissive: new THREE.Color(0.035, 0.045, 0.065) });
  snow.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LINE, { uLies: lies, uTime: windUniforms.uTime });
    sh.vertexShader = LIES_GLSL + 'attribute vec3 lift; uniform float uLies; varying vec3 vGlint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat white = uLies * lies(instanceMatrix[3].y); transformed += lift * white;').replace('#include <project_vertex>', '#include <project_vertex>\nvGlint = (instanceMatrix * vec4(transformed, 1.0)).xyz;' + NONE);
    // Glitter: grains of about the same size on the screen from near and far, each of which flashes when the view or the time is right.
    sh.fragmentShader = `uniform float uTime, uLies; varying vec3 vGlint;
      float grain(vec3 p) { p = fract(p * vec3(0.1031, 0.1137, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float glints(vec3 w, float size) { vec3 q = w / size, c = floor(q), f = q - c - 0.5; float h = grain(c + 300.0), k = fract(h * 57.31); vec3 look = normalize(cameraPosition - w);
        float flash = 0.5 + 0.5 * sin(h * 251.0 + dot(look, vec3(37.0, 23.0, 41.0)) * (1.0 + k) + uTime * (0.7 + 1.6 * k)); return step(0.79, k) * pow(flash, 22.0) * smoothstep(0.5, 0.05, length(f)); }\n` + sh.fragmentShader.replace('#include <opaque_fragment>', `vec3 fw = fwidth(vGlint); float px = max(max(fw.x, fw.y), max(fw.z, 1e-5)), lev = log2(px * 2.7), l0 = floor(lev), mixed = lev - l0;
      outgoingLight += vec3(0.95, 1.0, 1.1) * 1.3 * uLies * mix(glints(vGlint, exp2(l0)), glints(vGlint, exp2(l0 + 1.0)), mixed);\n#include <opaque_fragment>`);
  };
  snow.customProgramCacheKey = () => 'roofsnow'; return veil(snow);
}

export function createIcicles(root) {
  const group = new THREE.Group(), X = materials(), pairs = new Map(); let wait = 0;
  const drop = (from) => { group.remove(...pairs.get(from).map((x) => x.m)); pairs.delete(from); }; // (its places belong to the building: they are not freed here)
  function look() {
    const seen = new Set(); root.traverse((o) => { if (o.isInstancedMesh && !o.geometry.userData.bare && (o.material === X.solid || o.material === X.roof)) seen.add(o); });
    for (const from of pairs.keys()) if (!seen.has(from)) drop(from);
    for (const from of seen) {
      if (pairs.has(from)) continue; const W = winter(from.geometry), list = [];
      for (const [g, mat, far] of [[W.ice, iceMaterial, FAR], [W.snow, snowMaterial, THIN[1]]]) if (g) { const m = new THREE.InstancedMesh(g, mat(), 0); m.instanceMatrix = from.instanceMatrix; m.frustumCulled = false; m.receiveShadow = mat === snowMaterial; list.push({ m, far, ice: mat === iceMaterial }); group.add(m); }
      if (list.length) pairs.set(from, list);
    }
  }
  /** Does one of these buildings stand where snow lies? */
  const high = (from, line) => { const a = from.instanceMatrix.array; for (let i = 0; i < from.count; i++) if (a[i * 16 + 13] > line) return true; return false; };
  return {
    group,
    update(dt, dist) {
      const w = seasonNow('roof'), line = snowBegins(); group.visible = dist < THIN[1]; if (!group.visible) return;
      hangs.value = w; lies.value = Math.min(1, (THIN[1] - dist) / (THIN[1] - THIN[0]));
      if ((wait -= dt) <= 0) { wait = LOOK; look(); }
      for (const [from, list] of pairs) { const white = !!from.parent && from.visible && high(from, line); for (const { m, far, ice } of list) { m.count = from.count; m.visible = white && dist < far && (!ice || w > 0.03); } }
    },
    dispose() { for (const from of [...pairs.keys()]) drop(from); },
  };
}
