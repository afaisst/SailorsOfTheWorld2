// Lighthouses on the coast. A quiet turning light, or a fast orange one when high waves or a tornado are coming.
import * as THREE from 'three';
import { lighthouseAt } from '../map/shore.js';
import { kit, merge, scaffold, cutLevel, lathe } from './houseModels.js';
import { Batch, materials, groundGeo, smokeCloud } from './people.js';
import { damaged } from './damage.js';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';
import { windUniforms } from './wind.js';

const UNIT = 0.2, TOP = 1.86, KIND = ['site', 'half', 'full'], made = new Map(); // map units for one unit of the model; height of the light in the model
function model(kind) {
  if (made.has(kind)) return made.get(kind);
  const K = kit(29), cloth = [], WALL = '#efe8d8', STONE = '#8d8577';
  const r = (y) => 0.25 - 0.095 * (y / 1.6), ring = (y0, y1, color, to, wide = 0) => K.add(new THREE.CylinderGeometry(r(y1) + wide, r(y0) + wide, y1 - y0, 16, 2), color, 0, (y0 + y1) / 2, 0, { to, jitter: 0.08 });
  K.cyl(0.36, 0.42, 0.12, STONE, 0, 0.06, 0, { seg: 14, jitter: 0.3 });
  for (let k = 0; k < 5; k++) ring(0.12 + k * 0.296, 0.12 + (k + 1) * 0.296, k % 2 ? '#ffffff' : WALL, k % 2 ? cloth : K.solid);
  K.box(0.13, 0.24, 0.06, '#3c2a1c', 0, 0.24, 0.225); for (const [y, a] of [[0.62, 0], [0.95, 2.1], [1.25, 4.2], [0.8, 3.4]]) K.at(0, y, 0, a, () => { K.box(0.075, 0.12, 0.03, '#4a3a2c', 0, 0, r(y) - 0.005); K.window(0.045, 0.085, 0, 0, r(y)); });
  // gallery, lantern and roof
  K.cyl(0.235, 0.17, 0.07, '#5a5550', 0, 1.63, 0, { seg: 16 }); for (let k = 0; k < 12; k++) K.cyl(0.006, 0.006, 0.11, '#3b3733', Math.cos(k * 0.5236) * 0.22, 1.72, Math.sin(k * 0.5236) * 0.22, { seg: 4 }); K.add(new THREE.TorusGeometry(0.22, 0.008, 4, 24), '#3b3733', 0, 1.775, 0, { rx: Math.PI / 2 });
  K.add(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 10), null, 0, TOP - 0.07, 0, { to: K.lights }); for (let k = 0; k < 6; k++) K.cyl(0.009, 0.009, 0.26, '#3b3733', Math.cos(k * 1.0472) * 0.108, TOP - 0.07, Math.sin(k * 1.0472) * 0.108, { seg: 4 });
  K.add(lathe([[0.001, 0.2], [0.05, 0.15], [0.12, 0.06], [0.16, 0]], 14), '#ffffff', 0, TOP + 0.05, 0, { to: cloth, jitter: 0.06 }); K.add(new THREE.SphereGeometry(0.025, 8, 6), '#c9973a', 0, TOP + 0.26, 0);
  // the keeper's hut beside it
  K.at(0.4, 0, -0.06, 0.25, () => K.house({ w: 0.34, d: 0.3, h: 0.2, rise: 0.15, wall: '#e6dcc6', roof: '#6b5140', door: 0, windows: [] }));
  for (const [x, z, s] of [[-0.42, 0.2, 0.09], [-0.36, -0.28, 0.07], [0.1, 0.44, 0.06], [-0.2, 0.4, 0.05]]) K.add(new THREE.IcosahedronGeometry(s, 0), STONE, x, s * 0.4, z, { jitter: 0.3 });
  for (const g of cloth) g.deleteAttribute('color'); let M = { solid: merge(K.solid), cloth: merge(cloth), lights: merge(K.lights) };
  if (kind !== 'full') { const h = kind === 'half' ? 0.85 : 0.16, B = kit(5); scaffold(B, -0.34, 0.34, -0.34, 0.34, kind === 'half' ? 1.05 : 0.4); for (let k = 0; k < 6; k++) B.box(0.12, 0.07, 0.08, STONE, 0.5 + (k % 2) * 0.13, 0.035 + Math.floor(k / 2) * 0.07, 0.2, { ry: 0.1 }); const low = cutLevel(M.solid, h); M = { solid: merge([low, ...B.solid]), cloth: cutLevel(M.cloth, h), lights: null }; }
  made.set(kind, M); return M;
}
/** The finished lighthouse and the size of one unit, for the see-through preview. */
export const lighthouseModel = () => model('full'), LIGHTHOUSE_UNIT = UNIT;
/** Where it stands: the flattest place close to the middle of the square, rather away from the water. */
export function lighthousePlace(map, R, cell) {
  const q = lighthouseAt(map, cell); if (!q) return null; const cx = map.grid.centerX(cell), cz = map.grid.centerZ(cell), [c, s] = q.dir, w = 0.42 * UNIT; let best = null;
  for (let k = 0; k <= 7; k++) { const d = k * 0.02, x = cx - c * d, z = cz - s * d; let lo = 9, hi = -9; for (let a = 0; a < 13; a++) { const e = a ? w : 0, y = R.heightAt(x + Math.cos(a * 0.5236) * e, z + Math.sin(a * 0.5236) * e); lo = Math.min(lo, y); hi = Math.max(hi, y); } const bad = hi - lo + d * 0.25 + Math.max(0, 0.05 - R.shoreAt(x, z)); if (!best || bad < best.bad) best = { x, z, lo, hi, bad }; }
  const y = Math.max(best.lo + (best.hi - best.lo) * 0.75, 0.02) + 0.003; return { x: best.x, y, z: best.z, deep: y - best.lo + 0.04, face: Math.atan2(c, s) + 0.5, dir: q.dir };
}
export function createLighthouses(map, R) {
  const group = new THREE.Group(), X = materials(), batches = new Map(), o = new THREE.Object3D(), col = new THREE.Color(), growing = new Map(); let list = [], colors = [], shown = null, smoke = null, beams = null;
  const batch = (k, geo, mat, opt) => { if (!batches.has(k)) batches.set(k, new Batch(group, geo, mat, opt)); return batches.get(k); };
  function draw() {
    const ground = batch('ground', groundGeo, X.ground); ground.begin(list.length); const puffs = [];
    for (const kind of ['site', 'half', 'full', 'full!']) {
      const all = list.filter((h) => KIND[h.stage ?? 2] + (h.damaged && (h.stage ?? 2) === 2 ? '!' : '') === kind); if (!all.length && !batches.has(`${kind}|solid`)) continue;
      const broken = kind.endsWith('!'), M = broken ? damaged(model('full'), 'lighthouse') : model(kind), parts = [['solid', broken ? X.roof : X.solid], ['cloth', X.cloth], ['lights', X.light]].filter(([p]) => M[p] && !(broken && p === 'lights')).map(([p, mat]) => [p, batch(`${kind}|${p}`, M[p], mat, { shadow: p !== 'lights' })]);
      for (const [, b] of parts) b.begin(all.length);
      for (const h of all) {
        const t = growing.get(h.id) ?? 1, g = t - 1, up = Math.max(0.01, 1 + 2.7 * g * g * g + 1.7 * g * g); o.position.set(h.at.x, h.at.y, h.at.z); o.rotation.set(0, h.at.face, 0); o.scale.set(UNIT, UNIT * up, UNIT); o.updateMatrix(); col.set(colors[h.player] ?? '#ffffff'); for (const [p, b] of parts) b.add(o.matrix, p === 'cloth' ? col : null);
        if (broken && t === 1) puffs.push([new THREE.Vector3(...M.smoke).applyMatrix4(o.matrix), (h.id * 0.37) % 1, 1]);
        o.scale.set(UNIT * 0.5, h.at.deep, UNIT * 0.5); o.updateMatrix(); ground.add(o.matrix, col.set('#7f7a63'));
      }
      for (const [, b] of parts) b.end();
    }
    ground.end(); if (smoke) { group.remove(smoke); smoke.geometry.dispose(); smoke = null; } if (puffs.length) { smoke = smokeCloud(puffs); group.add(smoke); } light();
  }
  /** Two beams for each finished lighthouse and a glow around its lantern, all in one draw call. */
  function light() {
    if (beams) { group.remove(beams); beams.geometry.dispose(); beams.material.dispose(); beams = null; } const on = list.filter((h) => (h.stage ?? 2) === 2 && !h.damaged && !growing.has(h.id)); if (!on.length) return;
    const pos = [], at = [], use = [], dirs = []; const tri = (h, a, b, c) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); dirs.push(Math.cos(p[3] ?? 0), Math.sin(p[3] ?? 0)); at.push(h.at.x, h.at.y + TOP * UNIT - 0.014, h.at.z); use.push(h.warn ? 1 : 0, (h.id * 0.618) % 1 * 6.28); } };
    for (const h of on) { for (const e of [1, -1]) for (let k = 0; k < 10; k++) { const a = k * 0.6283, b = a + 0.6283, L = 1.15, w = 0.12, d = 0.013; const p = (t, f) => [e * (f ? L : 0.02), Math.cos(t) * (f ? w : d), Math.sin(t) * (f ? w : d), t]; tri(h, p(a, 0), p(a, 1), p(b, 1)); tri(h, p(a, 0), p(b, 1), p(b, 0)); } for (const q of [[[-1, -1], [1, -1], [1, 1]], [[-1, -1], [1, 1], [-1, 1]]]) tri(h, ...q.map(([x, y]) => [x, y, 9])); } // z = 9: the glow, a card that faces the viewer
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('dirs', new THREE.Float32BufferAttribute(dirs, 2)); g.setAttribute('use', new THREE.Float32BufferAttribute(use, 2));
    beams = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...fogUniforms, uTime: windUniforms.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${FOG_GLSL} attribute vec3 at; attribute vec2 use, dirs; uniform float uTime; varying vec3 vC; varying vec2 vP; varying float vA, vGlow;
        void main() { float warn = use.x, a = uTime * mix(0.5, 2.6, warn) + use.y, c = cos(a), s = sin(a); vC = mix(vec3(1.0, 0.9, 0.62), vec3(1.0, 0.34, 0.05), warn); vP = position.xy; vGlow = step(5.0, position.z); vec4 mv;
          if (vGlow > 0.5) { mv = viewMatrix * vec4(at, 1.0); float r = mix(0.075, 0.13 + 0.035 * sin(uTime * 6.0), warn); mv.xyz += vec3(position.xy * r, 0.06); vA = mix(0.16, 0.5, warn); }
          else { vec3 p = position; float f = clamp(abs(p.x) / 1.15, 0.0, 1.0); p = vec3(c * p.x - s * p.z, p.y - f * f * 0.12, s * p.x + c * p.z); mv = viewMatrix * vec4(at + p, 1.0); vec3 n = vec3(-s * dirs.y, dirs.x, c * dirs.y), e = normalize(cameraPosition - at - p); float face = abs(dot(n, e)); vA = mix(0.08, 0.3, warn) * (1.0 - f) * (1.0 - f) * face * face; }
          gl_Position = projectionMatrix * mv; ${veilAt('at.xz')} }`,
      fragmentShader: `varying vec3 vC; varying vec2 vP; varying float vA, vGlow; void main() { float a = vA; if (vGlow > 0.5) { float r = length(vP); a *= pow(max(0.0, 1.0 - r), 2.2); } if (a < 0.004) discard; gl_FragColor = vec4(vC * a, a * 0.5);
      }` })); beams.frustumCulled = false; beams.renderOrder = 7; group.add(beams);
  }
  return {
    group,
    /** list: [{ id, player, cell, stage: 0 … 2, damaged, warn }]. True if any building has changed. */
    set(next, tint) {
      const key = (h) => `${h.cell},${h.stage ?? 2}`, now = JSON.stringify([next.map((h) => [h.id, h.player, key(h), !!h.damaged, !!h.warn]), tint ?? colors]); if (now === shown) return false; const had = new Map(list.map((h) => [h.id, h])), first = shown === null; if (tint) colors = tint;
      list = next.map((h) => ({ ...h, at: lighthousePlace(map, R, h.cell) })).filter((h) => h.at); let built = list.length !== had.size;
      for (const h of list) { const q = had.get(h.id); if (!q || key(q) !== key(h) || !q.damaged !== !h.damaged) built = true; if (!first && (!q || key(q) !== key(h) || (q.damaged && !h.damaged))) growing.set(h.id, 0); }
      shown = now; draw(); return built;
    },
    circles() { return list.map((h) => ({ x: h.at.x, z: h.at.z, r: 0.12 })); },
    placeOf(id) { return list.find((h) => h.id === id)?.at ?? null; },
    /** True when one has just finished growing. */
    update(dt) { if (!growing.size) return false; for (const [id, t] of growing) { if (t >= 1) growing.delete(id); else growing.set(id, Math.min(1, t + dt / 0.7)); } draw(); return !growing.size; },
    dispose() { for (const b of batches.values()) b.dispose(); if (smoke) smoke.geometry.dispose(); if (beams) { beams.geometry.dispose(); beams.material.dispose(); } },
  };
}
