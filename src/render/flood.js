// A river in flood. It swells slowly along its course and narrows again to its usual width; thin runs of water leave it where it is widest, and the soil around is damp.
// The mesh only knows where the river is; the edge of the water is drawn in the shader, so it has no corners.
import * as THREE from 'three';
import { FOG_GLSL } from './fog.js';

const REACH = 0.16, THREADS = 0.17; // how far the water rises over the bank where it is highest, and how much further the thin runs get
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const FRAGMENT = /* glsl */ `${FOG_GLSL} uniform float uTime, uAmt; uniform sampler2D uNoise; varying vec2 vW; varying vec4 vFlow; varying vec3 vWet;
  float hash(float p) { return fract(sin(p * 127.1) * 43758.5453); }
  // one run of water in every stretch of the bank, each with its own place, length and width; it tapers off
  float runs(float x, float e, float reach, float high, float gap, float seed) {
    float c = floor(x / gap), h = hash(c + seed), l = hash(c + seed + 5.3), f = (x / gap - c - 0.3 - 0.4 * h) * gap, len = (0.35 + 0.65 * l) * ${THREADS.toFixed(3)} * high, t = clamp((e - reach * 0.55) / (len + reach * 0.45 + 0.001), 0.0, 1.0);
    f += sin(e * 34.0 + h * 40.0) * 0.008; float w = (0.009 + 0.012 * h) * (1.0 - t) * (1.0 + 1.2 * (1.0 - smoothstep(0.0, 0.35, t))) * smoothstep(0.15, 0.6, high); return (1.0 - smoothstep(w * 0.3, w + 0.005, abs(f))) * (1.0 - smoothstep(0.35, 1.0, t)) * step(0.15, high);
  }
  void main() {
    float along = vFlow.x, e = vFlow.y, high = vFlow.z * uAmt, sea = vFlow.w, tint = vWet.y;
    vec4 n = texture2D(uNoise, vW * 0.8), m = texture2D(uNoise, vW * 2.6), f = texture2D(uNoise, vW * 6.3);
    // how deep a place lies under water: the bank it has to climb, uneven like the ground
    float reach = ${REACH.toFixed(3)} * high, d = reach - e + ((n.r - 0.5) * 0.16 + (m.r - 0.5) * 0.09 + (f.r - 0.5) * 0.03) * high;
    float body = max(smoothstep(-0.008, 0.05, d), 1.0 - smoothstep(0.01, 0.045, e));
    // thin runs of water that leave the river, slanting downstream, and dry up
    float side = vWet.z, bend = (m.r - 0.5) * 0.025 + (n.g - 0.5) * 0.07, thread = 0.0;
    for (int k = 0; k < 2; k++) thread = max(thread, runs(along - e * (k == 0 ? 0.75 : -0.35) + bend * (k == 0 ? 1.0 : -1.3), e, reach, high, k == 0 ? 0.21 : 0.34, floor(side * 3.0) + float(k) * 17.0));
    float water = max(body, thread * 0.85), deep = max(smoothstep(0.0, 0.13, d), 1.0 - smoothstep(-0.03, 0.04, e));
    // muddy water, drawn out along the current
    float run = along - uTime * 0.03; float s1 = texture2D(uNoise, vec2(e * 2.6 + n.g * 0.2, run * 0.55)).r, s2 = texture2D(uNoise, vec2(e * 4.1 + 0.4 + m.g * 0.1, run * 0.9 - uTime * 0.012)).g;
    vec3 mud = mix(vec3(0.27, 0.178, 0.078), vec3(0.165, 0.108, 0.046), deep) * (0.8 + 0.45 * s1); mud = mix(mud, vec3(0.11, 0.13, 0.1), 0.2 * smoothstep(0.5, 0.7, s2));
    mud += vec3(0.2, 0.17, 0.12) * smoothstep(0.5, 0.75, s1 * 0.5 + s2 * 0.5) * 0.35 * body;
    float a = water * mix(0.55, 0.92, max(deep, thread * 0.45)) * tint * sea;
    float damp = vWet.x * (0.3 + 0.3 * (n.g - 0.5)) * smoothstep(-0.01, 0.03, e) * smoothstep(0.0, 1.0, uAmt) * sea; damp = max(damp, 0.45 * smoothstep(-0.01, 0.03, e) * smoothstep(-0.09, 0.0, d) * smoothstep(0.02, 0.3, high) * sea);
    float all = a + damp * (1.0 - a); if (all < 0.004) discard; if (cloudAt(vW) > 0.5) discard;
    gl_FragColor = vec4((mud * a + vec3(0.045, 0.034, 0.018) * damp * (1.0 - a)) / all, all);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** cells: the struck land squares. uniforms: uTime, uAmt (0 … 1, how high the water stands), uNoise. */
export function floodMesh(map, R, cells, uniforms) {
  const { grid } = map, lines = [], S = R.step;
  R.rivers.forEach((l, no) => { // the stretch of every river (or arm) that these squares lie at
    const way = [0]; for (let k = 1; k < l.length; k++) way.push(way[k - 1] + Math.hypot(l[k][0] - l[k - 1][0], l[k][1] - l[k - 1][1])); let a0 = Infinity, a1 = -Infinity;
    for (const c of cells) { const x = grid.centerX(c), z = grid.centerZ(c); let best = 0.32 + 1e-6, at = -1; l.forEach((p, k) => { const d = Math.hypot(p[0] - x, p[1] - z) - p[2]; if (d < best) { best = d; at = way[k]; } }); if (at >= 0) { a0 = Math.min(a0, at); a1 = Math.max(a1, at); } }
    if (a1 >= a0) { if (a1 - a0 < 0.5) { const c = (a0 + a1) / 2; a0 = c - 0.25; a1 = c + 0.25; } lines.push({ l, way, a0, a1, no, from: Math.max(1, way.findIndex((v) => v > a0 - 0.7)), end: way[way.length - 1] }); }
  });
  // points of the land near these stretches
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const see = (x, z, r) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); };
  for (const c of cells) see(grid.centerX(c), grid.centerZ(c), 0.35); for (const { l, way, a0, a1 } of lines) l.forEach((p, k) => { if (way[k] > a0 - 0.7 && way[k] < a1 + 1.1) see(p[0], p[1], p[2] + 0.1); });
  const lim = (v) => Math.min(R.n - 1, Math.max(0, v)), i0 = lim(Math.floor((x0 - R.x0) / S)), i1 = lim(Math.ceil((x1 - R.x0) / S)), j0 = lim(Math.floor((z0 - R.z0) / S)), j1 = lim(Math.ceil((z1 - R.z0) / S)), w = i1 - i0 + 1, h = j1 - j0 + 1, n = w * h;
  const along = new Float32Array(n), high = new Float32Array(n), tint = new Float32Array(n), level = new Float32Array(n).fill(-9), near = new Uint8Array(n), wet = new Float32Array(n), side = new Float32Array(n), last = new Float32Array(n);
  for (const c of cells) { const ci = Math.round((grid.centerX(c) - R.x0) / S) - i0, cj = Math.round((grid.centerZ(c) - R.z0) / S) - j0; for (let j = Math.max(0, cj - 5); j <= Math.min(h - 1, cj + 5); j++) for (let i = Math.max(0, ci - 5); i <= Math.min(w - 1, ci + 5); i++) wet[j * w + i] = Math.max(wet[j * w + i], 1 - ramp(0.02, 0.15, Math.hypot(i - ci, j - cj) * S)); }
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    if (R.river[(j + j0) * R.n + i + i0] > 0.42) continue; const x = R.x0 + (i + i0) * S, z = R.z0 + (j + j0) * S; let best = 0.75;
    for (const o of lines) for (let p = o.from; p < o.l.length && o.way[p - 1] < o.a1 + 1.1; p++) {
      const a = o.l[p - 1], b = o.l[p], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) - (a[2] + b[2]) / 2; if (d >= best) continue;
      best = d; near[k] = 1; side[k] = (x - a[0]) * dz - (z - a[1]) * dx > 0 ? 1.5 : 0.5; const s = o.way[p - 1] + (o.way[p] - o.way[p - 1]) * t, mid = (s - o.a0) / (o.a1 - o.a0); along[k] = s + o.no * 3.7; level[k] = a[3] + (b[3] - a[3]) * t;
      high[k] = ramp(-0.05, 0.45, mid) * (1 - (o.a1 > o.end - 1.1 ? 0 : ramp(0.55, 1.05, mid))); const off = 1 - ramp(o.end - 0.75, o.end - 0.2, s); high[k] *= off; last[k] = off; tint[k] = off * ramp(o.a0 - 0.6, o.a0 + 0.4, s) * (1 - ramp(o.a1 - 0.1, o.a1 + 1, s)); // the mud drifts on downstream
    }
  }
  for (let k = 0; k < n; k++) wet[k] *= last[k]; // nothing reaches beyond the river's end in the sea
  for (let t = 0; t < 3; t++) for (const a of [along, high, tint, wet]) { const b = a.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; let s = 0, m = 0; for (const q of [k, k - 1, k + 1, k - w, k + w]) if (a === wet || near[q]) { s += b[q]; m++; } if (m) a[k] = s / m; } }
  const pos = [], flow = [], damp = [], index = [], id = new Int32Array(n).fill(-1);
  const point = (k) => {
    if (id[k] >= 0) return id[k]; const i = k % w + i0, j = (k - k % w) / w + j0, o = j * R.n + i, y = R.height[o], e = R.river[o], top = e < 0.05 ? Math.max(y, level[k], 0) : Math.max(y, 0);
    pos.push(R.x0 + i * S, top + 0.007, R.z0 + j * S); flow.push(along[k], e + Math.max(0, y - Math.max(level[k], 0) - 0.03) * 1.1 * ramp(0, 0.06, e), high[k], ramp(-0.5, 0, R.shore[o])); damp.push(wet[k], tint[k], side[k]); return (id[k] = pos.length / 3 - 1);
  };
  const on = (k) => near[k] && (tint[k] > 0.004 || wet[k] > 0.01); for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const k = j * w + i; if (!on(k) || !on(k + 1) || !on(k + w) || !on(k + w + 1)) continue; const a = point(k), b = point(k + 1), c = point(k + w), d = point(k + w + 1); index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4)); g.setAttribute('damp', new THREE.Float32BufferAttribute(damp, 3)); g.setIndex(index); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, fragmentShader: FRAGMENT,
    vertexShader: 'attribute vec4 flow; attribute vec3 damp; varying vec2 vW; varying vec4 vFlow; varying vec3 vWet; void main() { vW = position.xz; vFlow = flow; vWet = damp; vec3 p = position; p.y += 0.0009 * distance(cameraPosition, position); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }' }));
  mesh.renderOrder = 3; return mesh; // over the river
}
