// Roads: the rules say which cells they run through, this draws them as smooth
// curves. All roads together are one mesh and one draw call. A road is dirt, worn into the land, or paved with cobbles, square by square.
import { MARKS } from './marks.js';
import * as THREE from 'three';
import { noiseTexture } from './shared.js';
import { misty } from './air.js';
import { veil } from './fog.js';
import { windUniforms } from './wind.js';
import { createBridges } from './bridges.js';

export const ROAD_WIDTH = 0.072; // with the worn ground on both sides; the paving is about 0.04 wide
const LIFT = 0.003, STEP = 0.024, SLACK = 0.078;

/** Cut the roads into stretches between ends and crossings, so that every road meets exactly at a crossing. */
function stretches(roads) {
  const links = new Map(), color = new Map(), key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const link = (a, b) => { if (!links.has(a)) links.set(a, new Set()); links.get(a).add(b); };
  for (const r of roads) for (let k = 1; k < r.cells.length; k++) { const a = r.cells[k - 1], b = r.cells[k]; link(a, b); link(b, a); if (!color.has(key(a, b))) color.set(key(a, b), r.color ?? null); }
  const out = [], used = new Set();
  const walk = (a, b) => {
    const cells = [a, b], c = color.get(key(a, b)); used.add(key(a, b));
    for (;;) {
      const at = cells[cells.length - 1], prev = cells[cells.length - 2]; if (links.get(at).size !== 2) break;
      const next = [...links.get(at)].find((n) => n !== prev), k = key(at, next);
      if (used.has(k) || color.get(k) !== c) break;
      used.add(k); cells.push(next);
    }
    out.push({ cells, color: c });
  };
  const sweep = (test) => { for (const [a, to] of links) if (test(to.size)) for (const b of to) if (!used.has(key(a, b))) walk(a, b); };
  sweep((n) => n !== 2); sweep(() => true); // the second time: rings without any crossing
  return out;
}

/**
 * Chain of cells -> evenly spaced points. The steps from square to square become straight runs, gentle bends
 * become curves, and sharp corners stay corners that are only rounded a little.
 */
export function smoothRoad(map, cells, moved = null) {
  const { grid } = map, p = cells.map((i) => moved?.get(i) ?? [grid.centerX(i), grid.centerZ(i)]);
  // keep only the points that matter: everything between lies within SLACK of a straight line
  const keep = [0], split = (a, b) => {
    const [ax, az] = p[a], dx = p[b][0] - ax, dz = p[b][1] - az, l2 = dx * dx + dz * dz || 1e-9; let far = SLACK, at = -1;
    for (let k = a + 1; k < b; k++) { const t = Math.min(1, Math.max(0, ((p[k][0] - ax) * dx + (p[k][1] - az) * dz) / l2)), d = Math.hypot(p[k][0] - ax - t * dx, p[k][1] - az - t * dz); if (d > far) { far = d; at = k; } }
    if (at > 0) { split(a, at); split(at, b); } else keep.push(b);
  };
  split(0, p.length - 1);
  const c = keep.map((k) => p[k]), line = [c[0]], len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let k = 1; k < c.length - 1; k++) {
    const [a, o, b] = [c[k - 1], c[k], c[k + 1]], la = len(a, o), lb = len(o, b), bend = Math.acos(Math.min(1, Math.max(-1, ((o[0] - a[0]) * (b[0] - o[0]) + (o[1] - a[1]) * (b[1] - o[1])) / (la * lb))));
    const cut = Math.min(la * 0.48, lb * 0.48, bend < 0.65 ? 0.3 : 0.07), from = [o[0] + (a[0] - o[0]) * cut / la, o[1] + (a[1] - o[1]) * cut / la], to = [o[0] + (b[0] - o[0]) * cut / lb, o[1] + (b[1] - o[1]) * cut / lb];
    for (let i = 0; i <= 8; i++) { const t = i / 8, u = 1 - t; line.push([u * u * from[0] + 2 * u * t * o[0] + t * t * to[0], u * u * from[1] + 2 * u * t * o[1] + t * t * to[1]]); }
  }
  line.push(c[c.length - 1]);
  const out = [line[0]]; let total = 0; for (let k = 1; k < line.length; k++) total += len(line[k - 1], line[k]);
  const n = Math.max(1, Math.round(total / STEP)), step = total / n; let gone = 0, next = step;
  for (let k = 1; k < line.length && out.length < n; k++) { const l = len(line[k - 1], line[k]); while (gone + l >= next && out.length < n) { const f = (next - gone) / l; out.push([line[k - 1][0] + (line[k][0] - line[k - 1][0]) * f, line[k - 1][1] + (line[k][1] - line[k - 1][1]) * f]); next += step; } gone += l; }
  out.push(line[line.length - 1]); return out;
}

/** How much of the road is paved at each point of its line, 0 … 1, with a short change where dirt meets stone. */
function pavedAlong(map, p, cells, laid, moved) {
  if (!laid.size || !cells.some((i) => laid.has(i))) return new Array(p.length).fill(0); const { grid } = map, at = cells.map((i) => moved?.get(i) ?? [grid.centerX(i), grid.centerZ(i)]); let k = 0;
  let a = p.map(([x, z]) => { const d = (i) => Math.hypot(at[i][0] - x, at[i][1] - z); while (k + 1 < at.length && d(k + 1) <= d(k)) k++; return laid.has(cells[k]) ? 1 : 0; });
  for (let n = 0; n < 2; n++) a = a.map((v, i) => ((a[i - 1] ?? v) + 2 * v + (a[i + 1] ?? v)) / 4); return a;
}

let mat = null;
function material() {
  if (mat) return mat;
  mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = 'attribute vec2 way, side; attribute float stone; varying vec2 vWay, vW; varying float vStone; varying vec3 vSide;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = way; vW = position.xz; vStone = stone; vSide = normalize(mat3(viewMatrix) * vec3(side.x, 0.0, side.y));\ntransformed.y += 0.0009 * distance(cameraPosition, position);'); // from afar the ground is drawn coarser: stay above it
    sh.fragmentShader = 'varying vec2 vWay, vW; varying float vStone; varying vec3 vSide; uniform sampler2D uNoise; float roadTilt;\n' + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      vec4 n = texture2D(uNoise, vW * 3.1), n1 = texture2D(uNoise, vW * 0.83 + 0.37), n2 = texture2D(uNoise, vW * 11.0);
      float wander = (n1.r - 0.5) * 0.3, across = vWay.x + wander, side = abs(across) + (n.r - 0.5) * 0.5 + (n2.g - 0.5) * 0.22;  // 0 middle .. 1 edge, ragged
      // dirt: bare earth with two ruts and a paler ridge between them, thinning out into the land
      float ruts = exp(-pow((abs(across) - 0.27) / 0.12, 2.0)), worn = 1.0 - smoothstep(0.3, 0.88, side), ridge = exp(-pow(across / 0.13, 2.0)) * smoothstep(0.42, 0.66, n1.g + (n.g - 0.5) * 0.7);
      vec3 dirt = mix(vec3(0.30, 0.205, 0.115), vec3(0.17, 0.11, 0.06), ruts * 0.7) * (0.72 + n.g * 0.45 + (n2.r - 0.5) * 0.3);
      float dirtA = worn * (0.72 + 0.22 * ruts) * (1.0 - 0.55 * ridge);
      // cobbles: rows of stones, each row shifted by half, sunk into the same earth; at the edge single stones are missing
      vec2 s = vec2(vWay.x * 3.4, vWay.y * 58.0); s.x += 0.5 * mod(floor(s.y), 2.0); vec2 cell = floor(s), f = abs(fract(s) - 0.5);
      float near = 1.0 - smoothstep(0.15, 0.6, fwidth(s.y)), tone = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), mid = abs((cell.x + 0.5 - 0.5 * mod(cell.y, 2.0)) / 3.4);
      float gap = smoothstep(0.32, 0.47, max(f.x, f.y) + 0.35 * max(0.0, f.x + f.y - 0.62)) * near, there = mix(1.0 - smoothstep(0.5, 0.66, side), step(mid + (tone - 0.5) * 0.42, 0.6), near);
      vec3 rock = mix(vec3(0.19, 0.172, 0.14), vec3(0.27, 0.24, 0.19), n.g) * (0.92 + (tone - 0.5) * 0.6 * near) * (0.8 + 0.4 * n2.r), earth = vec3(0.15, 0.105, 0.06) * (0.8 + n.g * 0.4);
      float laid = smoothstep(0.35, 0.65, vStone + (n.b - 0.5) * 0.35), stones = there * (1.0 - gap);
      vec3 paved = mix(earth, rock, stones); float pavedA = max(there * (0.95 - 0.5 * near * step(0.86, fract(tone * 7.3)) - 0.25 * gap), (1.0 - smoothstep(0.42, 0.95, side)) * 0.75);
      diffuseColor.rgb = mix(dirt, paved, laid); diffuseColor.a = mix(dirtA, pavedA, laid) * smoothstep(1.0, 0.82, abs(vWay.x)); if (diffuseColor.a < 0.01) discard;
      roadTilt = mix(across * 0.75 * worn + (abs(across) - 0.27) * sign(across) * ruts * 2.2, across * 0.4 * (1.0 - smoothstep(0.6, 0.9, side)) , laid); // light on the sides of a shallow hollow
    `).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normal - vSide * roadTilt);');
  };
  mat.customProgramCacheKey = () => 'road'; veil(mat, 0.45); misty(mat);
  return mat;
}

/** Strips over those parts of the drawn lines that run through these cells, to show what would be paved. → { mesh, dispose } or null */
export function highlightRoads(map, R, lines, cells, ok) {
  const on = new Set(cells), pos = [], way = [], index = [], W = ROAD_WIDTH * 0.62;
  for (const { p } of lines) { let along = 0, last = -1; p.forEach(([x, z], k) => {
    if (k) along += Math.hypot(x - p[k - 1][0], z - p[k - 1][1]); if (!on.has(map.grid.cellAt(x, z))) { last = -1; return; }
    const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, at = pos.length / 3, br = R.bridges?.find((q) => Math.hypot(q.x - x, q.z - z) < q.r);
    for (const u of [-1, 1]) { const px = x - (b[1] - a[1]) / l * u * W, pz = z + (b[0] - a[0]) / l * u * W; pos.push(px, Math.max(R.heightAt(px, pz), 0.004, br ? R.standAt(x, z) : -9) + 0.006, pz); way.push(u, along); } if (last >= 0) index.push(last, last + 1, at, last + 1, at + 1, at); last = at; }); }
  if (!index.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 2)); g.setIndex(index);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: windUniforms.uTime, uTint: { value: new THREE.Color(ok ? MARKS.build : MARKS.bad) } },
    vertexShader: 'attribute vec2 way; varying vec2 vWay; void main() { vWay = way; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 vWay; uniform float uTime; uniform vec3 uTint; void main() { float s = abs(vWay.x), rim = smoothstep(0.72, 0.8, s) * (1.0 - smoothstep(0.94, 1.0, s)); gl_FragColor = vec4(uTint, max(rim * 0.9, (1.0 - smoothstep(0.9, 1.0, s)) * (0.3 + 0.1 * sin(uTime * 3.0))));
      #include <colorspace_fragment>
    }` }), mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; return { mesh, dispose() { g.dispose(); mat.dispose(); } };
}

/** roads: [{ cells: [touching cell indices], color?, stone?: true or [true | false per cell] }], moved: Map of cells whose point isn't their middle (towns) -> { mesh, points, lines: [{ p: [[x, z]], color, stone: [0 … 1 per point] }] }; color only tells whose road it is, it isn't drawn */
export function createRoads(map, R, roads, moved = null, cobbled = null) { // cobbled(x, z): streets of a city, paved whatever the road outside is
  const pos = [], nor = [], col = [], way = [], sides = [], hard = [], index = [], laid = new Set(roads.flatMap((r) => r.cells.filter((_, k) => (r.stone === true ? true : r.stone?.[k])))), points = [], lines = [], c = new THREE.Color(), across = [-1, -0.5, 0, 0.5, 1];
  for (const s of stretches(roads)) {
    const p = smoothRoad(map, s.cells, moved), stone = pavedAlong(map, p, s.cells, laid, moved), street = cobbled && p.map(([x, z]) => cobbled(x, z)); lines.push({ p, color: s.color, stone }); c.set(s.color ?? '#a08a5e'); let along = 0;
    p.forEach(([x, z], k) => {
      const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / l, sz = (b[0] - a[0]) / l;
      if (k) along += Math.hypot(x - p[k - 1][0], z - p[k - 1][1]);
      const at = pos.length / 3; points.push([x, z]);
      for (const u of across) {
        const px = x + sx * u * ROAD_WIDTH / 2, pz = z + sz * u * ROAD_WIDTH / 2, e = 0.04;
        pos.push(px, Math.max(R.heightAt(px, pz), 0.004) + LIFT, pz);
        nor.push(R.heightAt(px - e, pz) - R.heightAt(px + e, pz), 2 * e, R.heightAt(px, pz - e) - R.heightAt(px, pz + e));
        col.push(c.r, c.g, c.b); way.push(u, along); sides.push(sx, sz); hard.push(street?.[k] ? 1 : stone[k]);
      }
      if (k) for (let u = 0; u < across.length - 1; u++) { const q = at + u, o = q - across.length; index.push(o, o + 1, q, o + 1, q + 1, q); }
    });
  }
  const g = new THREE.BufferGeometry(), set = (n, a, w) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, w));
  set('position', pos, 3); set('normal', nor, 3); set('color', col, 3); set('way', way, 2); set('side', sides, 2); set('stone', hard, 1); g.setIndex(index); g.normalizeNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material()); mesh.receiveShadow = true;
  const bridges = createBridges(R, lines); if (bridges) mesh.add(bridges);
  return { mesh, points, lines, dispose() { g.dispose(); R.bridges = []; bridges?.geometry.dispose(); bridges?.material.dispose(); } };
}
