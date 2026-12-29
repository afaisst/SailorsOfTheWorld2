// Bad weather over the squares it hits: a patch of changed ground (snow, puddles, embers, sick grass, cracks) that shows exactly which squares are struck,
// and above it clouds, rain, snow, flames, haze or dust. Everything moves in the shaders: two draw calls for each spell of weather, nothing at all without any.
import * as THREE from 'three';
import { blur, refine, distanceTo } from '../map/fields.js';
import { SUB } from '../map/relief.js';
import { riverSource } from '../map/rivers.js';
import { mulberry32 } from '../core/noise.js';
import { windUniforms } from './wind.js';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';
import { noiseTexture } from './shared.js';
import { floodMesh } from './flood.js';
import { surgeMesh, stormHeart } from './surge.js';

const KIND = { storm: 1, rain: 2, fire: 3, disease: 4, quake: 5, gale: 6, flood: 7, drought: 8 }; // anything else only marks its squares
const GROW = 1.2, FADE = 1.6, TRAVEL = 2.4, SHAKE = 1.1, SPREAD = 3.6, SWELL = 4;           // seconds: to build up, to fade out, to move to other squares, the first shock of an earthquake, a fire to run on to its next squares, a river to rise or fall
const SUN = new THREE.Vector3(7, 7.5, 3).normalize(), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

const COMMON = /* glsl */ `uniform float uTime, uAmt; uniform sampler2D uNoise;\n`;
const GROUND_FRAGMENT = /* glsl */ `${COMMON}${FOG_GLSL}
  uniform vec2 uWind; varying vec2 vW; varying float vMask, vShade;
  vec2 hash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  float crack(vec2 p) { vec2 c = floor(p), f = p - c; float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = g + hash(c + g) - f; float d = length(o); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
  float ring(vec2 p, float t) { vec2 c = floor(p), h = hash(c), f = p - c - 0.3 - 0.4 * h; float k = fract(t + h.x * 7.0), r = k * 0.28; return (1.0 - smoothstep(0.02, 0.06, abs(length(f) - r))) * (1.0 - k); }
  void main() {
    vec4 n = texture2D(uNoise, vW * 0.8), m = texture2D(uNoise, vW * 2.6); float inside = smoothstep(0.32, 0.9, vMask - 0.22 * n.g), a = 0.0; /* runs out softly, without an outline */ vec3 col = vec3(0.0), light = vec3(0.0);
    #if KIND == 1
      a = 0.5 + 0.45 * smoothstep(0.3, 0.55, n.r + (m.g - 0.5) * 0.3); col = vec3(0.86, 0.91, 0.97) * vShade;
    #elif KIND == 2
      float wet = smoothstep(0.5, 0.56, n.r + (m.r - 0.5) * 0.25), rings = max(ring(vW * 14.0, uTime * 0.9), ring(vW * 11.0 + 4.3, uTime * 0.7));
      col = mix(vec3(0.035, 0.04, 0.045), vec3(0.24, 0.34, 0.42) * (0.8 + 0.3 * m.r), wet); a = mix(0.42, 0.8, wet); light = vec3(0.45, 0.55, 0.6) * rings * (0.25 + 0.75 * wet);
    #elif KIND == 3
      float vein = 1.0 - smoothstep(0.0, 0.05, abs(m.r - 0.5)), beat = 0.55 + 0.45 * sin(uTime * 2.3 + n.r * 40.0);
      col = vec3(0.022, 0.016, 0.013); a = 0.62 + 0.25 * (n.r - 0.5); light = vec3(1.6, 0.36, 0.03) * vein * beat;
    #elif KIND == 4
      float spot = smoothstep(0.52, 0.6, m.r + (n.r - 0.5) * 0.6); col = mix(vec3(0.34, 0.36, 0.05), vec3(0.17, 0.1, 0.13), spot) * vShade; a = mix(0.5, 0.68, spot);
    #elif KIND == 5
      vec2 p = vW * 2.3 + sin(vW.yx * 7.0 + sin(vW * 13.0)) * 0.13 + (m.rg - 0.5) * 0.07; float w = 0.05 * uAmt * smoothstep(0.42, 0.62, texture2D(uNoise, vW * 0.45 + 0.21).b * 0.7 + n.r * 0.3 + 0.02) * smoothstep(0.1, 0.8, inside), d = crack(p), gap = 1.0 - smoothstep(w * 0.55, w + 0.0001, d), lip = (1.0 - smoothstep(w, w + 0.035, d)) * smoothstep(0.004, 0.02, w);
      gap *= smoothstep(0.003, 0.01, w); col = mix(mix(vec3(0.33, 0.2, 0.1) * vShade, vec3(0.5, 0.33, 0.18) * vShade, lip), vec3(0.02, 0.012, 0.008), gap); a = max(max(0.16, lip * 0.45), gap * 0.96);
    #elif KIND == 8
      vec2 p = vW * 21.0 + sin(vW.yx * 31.0) * 0.16 + (n.rg - 0.5) * 0.7; float d = crack(p), w = 0.02 + 0.05 * n.b, soft = fwidth(p.x) + 0.01, gap = (1.0 - smoothstep(w, w + soft + 0.03, d)) / (1.0 + soft * 6.0);
      col = mix(mix(vec3(0.44, 0.30, 0.13), vec3(0.60, 0.45, 0.22), m.g) * vShade, vec3(0.13, 0.07, 0.03), gap); a = mix(0.72 + 0.2 * smoothstep(0.35, 0.6, n.r), 0.94, gap);
    #else
      col = vec3(0.05, 0.06, 0.08); a = 0.45;
    #endif
    a *= inside * smoothstep(0.0, 1.0, clamp(uAmt * 1.8 - n.r * 0.8, 0.0, 1.0)); col += light;
    if (a < 0.004 || cloudAt(vW) > 0.5) discard; gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// One square card per particle, always turned to the camera. rnd: chance, height of the fall, phase, role.
const AIR_VERTEX = /* glsl */ `${FOG_GLSL} attribute vec3 at; attribute vec4 rnd;
  #if KIND == 3
  attribute vec2 run; uniform float uRun; // when, and 1 = begins to burn, -1 = burns out
  #endif
  uniform float uTime, uAmt; uniform vec2 uWind, uMove;
  varying vec2 vUv2; varying vec4 vCol; varying float vRole, vGlow, vSeed;
  float flash(float k) { float t = fract(uTime * 0.21 + k), on = 1.0 - step(0.05, t); return on * (0.45 + 0.55 * step(0.0, sin(t * 420.0))); }
  void main() {
    vec3 p = at, dir = vec3(0.0); vec2 size = vec2(0.1); float role = rnd.w, s = rnd.x, t, thin = 0.0, near = 0.25; vec4 c = vec4(1.0); vGlow = 0.0; vec2 side = vec2(-uWind.y, uWind.x); p.xz += uMove;
    if (role < 0.5) { // clouds, smoke, haze, dust
      near = 1.9;
      #if KIND == 1 || KIND == 2 || KIND == 6 || KIND == 7
        p.xz += uWind * sin(uTime * 0.17 + rnd.z * 6.28) * 0.09 + side * cos(uTime * 0.13 + s * 9.0) * 0.05; size = vec2(0.44, 0.3) * (0.8 + 0.5 * rnd.z);
        c = KIND != 2 && KIND != 7 ? vec4((KIND == 1 ? vec3(0.3, 0.34, 0.41) : vec3(0.13, 0.16, 0.21)) + vec3(1.1, 1.2, 1.5) * max(flash(0.0), flash(0.43)) * 0.7, 0.6) : vec4(0.2, 0.235, 0.28, 0.6);
      #elif KIND == 3
        t = fract(uTime * 0.16 + rnd.z); p.y += 0.12 + t * 0.62; p.xz += uWind * (0.1 + 0.45 * t) * t + side * sin(t * 5.0 + s * 20.0) * 0.04; size = vec2(0.1 + 0.3 * t); c = vec4(mix(vec3(0.05, 0.04, 0.038), vec3(0.2, 0.19, 0.185), t), 0.5 * min(t * 6.0, 1.0) * (1.0 - t));
      #elif KIND == 4
        p.y += 0.07 + 0.03 * sin(uTime * 0.4 + rnd.z * 6.28); p.xz += uWind * sin(uTime * 0.12 + s * 12.0) * 0.12; size = vec2(0.42, 0.2) * (0.8 + 0.5 * rnd.z); c = vec4(0.42, 0.55, 0.07, 0.3 + 0.1 * sin(uTime * 0.5 + s * 30.0));
      #elif KIND == 8
        t = fract(uTime * 0.11 + rnd.z); p.y += 0.02 + 0.07 * t; p.xz += uWind * (t - 0.3) * 0.7 + side * sin(t * 5.0 + s * 20.0) * 0.04; size = vec2(0.12 + 0.3 * t, 0.06 + 0.1 * t); c = vec4(0.62, 0.47, 0.27, 0.34 * min(t * 5.0, 1.0) * (1.0 - t));
      #else
        t = fract(uTime / 5.0 + floor(rnd.z * 3.0) / 3.0) * 2.2; p.y += 0.02 + 0.13 * sqrt(t); p.xz += uWind * 0.1 * t; size = vec2(0.08 + 0.22 * sqrt(t)); c = vec4(0.5, 0.37, 0.24, t < 1.0 ? 0.5 * min(t * 8.0, 1.0) * (1.0 - t) : 0.0);
      #endif
    } else if (role < 1.5) { // what falls, burns, buzzes or jumps
      #if KIND == 1
        t = fract(uTime * (0.4 + 0.25 * s) + rnd.z); p.y += rnd.y * (1.0 - t); p.xz += uWind * 0.55 * (t - 0.7) + side * sin(uTime * 2.0 + s * 40.0) * 0.03; dir = vec3(uWind.x * 0.8, -0.6, uWind.y * 0.8); size = vec2(0.009, 0.019); thin = 0.0016; c = vec4(1.0, 1.0, 1.0, 0.95 * min(1.0, t * 8.0));
      #elif KIND == 2 || KIND == 6 || KIND == 7
        float lean = KIND == 6 ? 0.75 : 0.2; t = fract(uTime * (1.5 + 0.5 * s) + rnd.z); p.y += rnd.y * (1.0 - t); p.xz += uWind * lean * rnd.y * (t - 1.0); dir = vec3(uWind.x * lean, -1.0, uWind.y * lean); size = vec2(0.0045, 0.085); thin = 0.0011; c = vec4(0.62, 0.74, 0.86, 0.6);
      #elif KIND == 3
        float k = 0.75 + 0.25 * sin(uTime * (5.0 + 4.0 * s) + rnd.z * 40.0); size = vec2(0.075, 0.13 * k) * (0.75 + 0.6 * rnd.z); p.y += rnd.y + size.y * 0.42; dir = vec3(uWind.x * 0.25, 1.0, uWind.y * 0.25); vGlow = 0.12;
      #elif KIND == 4
        t = uTime * (0.8 + s) + rnd.z * 40.0; p += vec3(sin(t * 2.3) * 0.07, 0.05 + 0.03 * sin(t * 3.7), cos(t * 1.9) * 0.07); size = vec2(0.008); thin = 0.0016; c = vec4(0.03, 0.04, 0.01, 0.9);
      #endif
    } else { // sparks, lightning
      #if KIND == 1 || KIND == 6
        float on = flash(rnd.z); p.y += rnd.y * 0.5; dir = vec3(0.0, 1.0, 0.0); size = vec2(0.3, rnd.y); c = vec4(1.6, 1.75, 2.2, on); vGlow = 0.8;
      #else
        t = fract(uTime * (0.4 + 0.3 * s) + rnd.z); p.y += 0.08 + t * 0.45; p.xz += uWind * 0.25 * t + side * sin(uTime * 3.0 + s * 50.0) * 0.03; size = vec2(0.009); thin = 0.0016; c = vec4(2.2, 0.6, 0.06, (1.0 - t) * step(0.2, t)); vGlow = 0.9;
      #endif
    }
    vec4 mv = viewMatrix * vec4(p, 1.0); size.x = max(size.x, -mv.z * thin); if (thin > 0.0) size.y = max(size.y, size.x);
    vec3 d = mat3(viewMatrix) * dir; float l = length(d.xy); vec2 up = l > 0.01 ? d.xy / l : vec2(0.0, 1.0); if (l > 0.0 && role > 0.5 && (KIND < 3 || KIND >= 6)) size.y = max(size.x, size.y * min(1.0, l));
    mv.xy += up * position.y * size.y + vec2(up.y, -up.x) * position.x * size.x;
    #if KIND == 3
      if (run.y != 0.0) { float on = clamp((uRun * 1.35 - run.x) / 0.35, 0.0, 1.0); c.a *= run.y > 0.0 ? on : 1.0 - on; }
    #endif
    c.a *= clamp((uAmt * 1.12 - s) * 9.0, 0.0, 1.0) * smoothstep(near * 0.4, near, -mv.z);
    vUv2 = position.xy; vCol = c; vRole = role; vSeed = s * 13.0 + rnd.z; gl_Position = c.a > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
    #if KIND != 6
      ${veilAt('at.xz')} // (the clouds of a storm at sea show above the unknown)
    #endif
  }`;
const AIR_FRAGMENT = /* glsl */ `${COMMON} varying vec2 vUv2; varying vec4 vCol; varying float vRole, vGlow, vSeed;
  void main() {
    vec2 q = vUv2; float r = length(q) * 2.0, a; vec3 col = vCol.rgb;
    if (vRole < 0.5) { float n = texture2D(uNoise, q * 0.3 + vSeed + uTime * 0.006).r; a = 1.0 - smoothstep(0.35, 1.0, r + (n - 0.5) * 0.9 * (1.0 - r * 0.4)); a *= 1.0 - smoothstep(0.85, 1.0, r); col *= 0.75 + 0.6 * (q.y + 0.5) + (n - 0.5) * 0.7; }
    #if KIND == 3
      else if (vRole < 1.5) {
        float y = q.y + 0.5, n = texture2D(uNoise, vec2(q.x * 0.12 + vSeed, y * 0.16 - uTime * 0.22 + vSeed)).r - 0.5, x = q.x + n * 0.75 * y, d = abs(x) / (0.44 * pow(max(1.0 - y, 0.0), 0.75) * smoothstep(-0.04, 0.25, y) + 1e-3);
        a = 1.0 - smoothstep(0.6, 1.0, d); float heat = 1.0 - clamp(d * 0.45 + y * 0.75, 0.0, 1.0); col = mix(vec3(0.8, 0.06, 0.008), vec3(1.15, 0.33, 0.02), smoothstep(0.1, 0.55, heat)); col = mix(col, vec3(1.5, 0.85, 0.16), smoothstep(0.6, 0.95, heat));
      }
    #endif
    #if KIND == 1 || KIND == 6
      else if (vRole > 1.5) { float y = q.y * 1.7 + vSeed + floor(uTime * 0.21 + vSeed) * 0.37, k = floor(y * 6.0), f = fract(y * 6.0), h0 = fract(sin(k * 91.7) * 437.5), h1 = fract(sin((k + 1.0) * 91.7) * 437.5), x = abs(q.x - (mix(h0, h1, f) - 0.5) * 0.5); a = max(1.0 - smoothstep(0.02, 0.045, x), 0.25 * (1.0 - smoothstep(0.0, 0.22, x))); }
    #endif
    #if KIND == 1 || KIND == 3 || KIND == 4
      else a = 1.0 - smoothstep(0.5, 1.0, r);
    #else
      else a = (1.0 - smoothstep(0.55, 1.0, abs(q.x) * 2.0)) * (1.0 - smoothstep(0.5, 1.0, abs(q.y) * 2.0));
    #endif
    a *= vCol.a; if (a < 0.004) discard; gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - vGlow)); // glowing things add their light
  }`;
const card = new THREE.PlaneGeometry(1, 1);

export function createWeather(map, R) {
  const { grid } = map, group = new THREE.Group(), spells = new Map(), leaving = []; let known = null, shake = 0, shakeAt = null, shakeT = 0;

  /** The struck ground: the same points as the land itself, so it lies exactly on it. */
  /** A fire that runs on: what burnt before, what burns next, and when a square's turn comes (0 … 1): new ones from the old ones outwards, old ones from the back forwards. */
  function run(before, next) {
    const a = new Set(before), b = new Set(next), all = [...new Set([...before, ...next])], stay = before.filter((i) => b.has(i)), lead = stay.length ? stay : next, when = new Map(); let grow = 1e-6, fade = 1e-6;
    const far = (i, list) => list.reduce((d, j) => Math.min(d, grid.distance(i, j)), 99); for (const i of all) { const d = a.has(i) ? (b.has(i) ? 0 : far(i, lead)) : far(i, before); when.set(i, d); if (!a.has(i)) grow = Math.max(grow, d); else if (!b.has(i)) fade = Math.max(fade, d); }
    for (const i of all) when.set(i, !a.has(i) ? when.get(i) / grow : b.has(i) ? 0 : 1 - when.get(i) / fade); return { a, b, all, when };
  }
  function ground(cells, uniforms, kind, fire = null, beach = undefined) {
    if (kind === KIND.flood && R.rivers?.length) return floodMesh(map, R, cells, uniforms);
    if (kind === KIND.gale) return surgeMesh(map, R, cells, uniforms, SUN, beach);
    const { cols } = grid; let c0 = cols, r0 = cols, c1 = 0, r1 = 0; for (const i of cells) { const c = i % cols, r = (i - c) / cols; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
    c0 -= 2; r0 -= 2; const w = Math.max(c1 - c0, r1 - r0) + 3, a = new Float32Array(w * w); for (const i of cells) { const c = i % cols; a[((i - c) / cols - r0) * w + c - c0] = 1; }
    const soft = blur(a, w, w, 1, 1); for (let k = 0; k < a.length; k++) a[k] = a[k] * 0.6 + soft[k] * 0.4; // rounded, but every struck square stays inside
    const mask = refine(a, w, SUB), n = w * SUB + 1;
    const pos = [], extra = [], index = [], at = new Int32Array(n * n).fill(-1), H = (i, j) => R.height[Math.min(R.n - 1, Math.max(0, j)) * R.n + Math.min(R.n - 1, Math.max(0, i))];
    let was = null, late = null;
    if (fire) { // the same mask for the squares that burnt before, and when the fire gets here
      const m0 = new Float32Array(w * w), m1 = new Float32Array(w * w), t = new Float32Array(w * w), spot = (i) => { const c = i % cols; return ((i - c) / cols - r0) * w + c - c0; }, layer = (m) => { const s = blur(m, w, w, 1, 1); for (let k = 0; k < m.length; k++) m[k] = m[k] * 0.6 + s[k] * 0.4; return refine(m, w, SUB); };
      const has = new Uint8Array(w * w); for (const i of cells) { const k = spot(i); if (fire.a.has(i)) m0[k] = 1; if (fire.b.has(i)) m1[k] = 1; t[k] = fire.when.get(i); has[k] = 1; }
      const sum = blur(t, w, w, 1, 1), part = blur(Float32Array.from(has), w, w, 1, 1); for (let k = 0; k < t.length; k++) if (!has[k] && part[k] > 1e-4) t[k] = sum[k] / part[k];
      was = layer(m0); mask.set(layer(m1)); late = refine(t, w, SUB);
    }
    const run0 = [], point = (i, j) => { const k = j * n + i; if (at[k] >= 0) return at[k]; const gi = c0 * SUB + i, gj = r0 * SUB + j, h = H(gi, gj), nx = (H(gi - 1, gj) - H(gi + 1, gj)) / 2 / R.step, nz = (H(gi, gj - 1) - H(gi, gj + 1)) / 2 / R.step, l = Math.hypot(nx, 1, nz);
      pos.push(R.x0 + gi * R.step, Math.max(h, 0) + 0.004, R.z0 + gj * R.step); if (fire) run0.push(was[k], late[k]); extra.push(mask[k], 0.42 + 0.72 * Math.max(0, (nx * SUN.x + SUN.y + nz * SUN.z) / l)); return (at[k] = pos.length / 3 - 1); };
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const k = j * n + i; if (Math.max(mask[k], mask[k + 1], mask[k + n], mask[k + n + 1]) < 0.3 && !(was && Math.max(was[k], was[k + 1], was[k + n], was[k + n + 1]) >= 0.3)) continue; const p = point(i, j), q = point(i + 1, j), s = point(i, j + 1), t = point(i + 1, j + 1); index.push(p, s, q, q, s, t); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('extra', new THREE.Float32BufferAttribute(extra, 2)); if (fire) g.setAttribute('run', new THREE.Float32BufferAttribute(run0, 2)); g.setIndex(index); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { KIND: kind }, uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, fragmentShader: GROUND_FRAGMENT,
      vertexShader: `attribute vec2 extra; ${fire ? 'attribute vec2 run; uniform float uRun;' : ''} uniform float uAmt; varying vec2 vW; varying float vMask, vShade; void main() { vW = position.xz; vMask = ${fire ? 'mix(run.x, extra.x, clamp((uRun * 1.35 - clamp(run.y, 0.0, 1.0)) / 0.35, 0.0, 1.0))' : 'extra.x'}; vShade = extra.y; vec3 p = position; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }` }));
    m.renderOrder = 1; return m;
  }
  function air(cells, uniforms, kind, seed, fire = null) {
    const rand = mulberry32(seed), at = [], rnd = [], e = grid.cell, high = cells.map((i) => Math.max(0, R.heightAt(grid.centerX(i), grid.centerZ(i)))), top = Math.max(...high) * 0.85 + (kind === 1 ? 0.4 : 0.55);
    const put = (role, count, up = () => 0, tall = () => 0) => { // `count` for each square, spread evenly
      for (let k = 0, whole = Math.max(1, Math.round(cells.length * count)); k < whole; k++) { const c = cells[Math.floor((k + rand()) / whole * cells.length)] ?? cells[0], x = grid.centerX(c) + (rand() - 0.5) * e, z = grid.centerZ(c) + (rand() - 0.5) * e, y = Math.max(0, R.heightAt(x, z)); at.push(x, y + up(y), z); rnd.push(rand() * 0.98, tall(y), rand(), role); }
    };
    if (kind === 1) { put(1, 9, () => 0, (y) => top - y); put(0, 0.17, (y) => top - y + rand() * 0.1); put(2, 2 / cells.length, () => 0, (y) => top - y); }
    if (kind === 6) { put(1, 7, () => 0, (y) => top - y); put(0, 0.62, (y) => top - y + rand() * 0.16); put(2, 2 / cells.length, () => 0, (y) => top - y); }
    if (kind === 2) { put(1, 8, () => 0, (y) => top - y); put(0, 0.15, (y) => top - y + rand() * 0.1); }
    if (kind === 7) { put(1, 10, () => 0, (y) => top - y); put(0, 0.3, (y) => top - y + rand() * 0.1); }
    const run = []; if (kind === 3) for (const c of cells) { // every square keeps its own flames, whatever burns around it
      const own = mulberry32(c * 31 + 5), few = (fire ? (fire.a.has(c) ? fire.a : fire.b).size : cells.length) < 6; /* a small fire shows by its smoke */ for (let k = 0; k < (few ? 14 : 5); k++) { const role = [1, 1, 1, 0, 2, 1, 1, 0, 0, 0, 0, 0, 2, 2][k], skip = own() > ([1, 1, 0.6, 0.7][k] ?? 1), x = grid.centerX(c) + (own() - 0.5) * e, z = grid.centerZ(c) + (own() - 0.5) * e, v = [own() * 0.98, role === 1 ? (k > 4 ? 0.12 + own() * 0.14 : own() * 0.13) : 0, own(), role]; if (skip) continue; at.push(x, Math.max(0, R.heightAt(x, z)), z); rnd.push(...v); run.push(fire?.when.get(c) ?? 0, !fire || (fire.a.has(c) && fire.b.has(c)) ? 0 : fire.b.has(c) ? 1 : -1); }
    }
    if (kind === 4) { put(0, 0.28); put(1, 1.4); }
    if (kind === 5) put(0, 0.8); if (kind === 8) put(0, 0.45);
    if (kind === 1 || kind === 6) for (const [k, phase] of [[4, 0], [8, 0.43]]) { rnd[rnd.length - k] = 0.1; rnd[rnd.length - k + 2] = phase; } // the two lightnings light up the clouds
    const g = new THREE.InstancedBufferGeometry(); g.index = card.index.clone(); g.setAttribute('position', card.attributes.position.clone()); /* its own: disposing of one spell must not take the card from the others */ g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('rnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4)); if (kind === 3) g.setAttribute('run', new THREE.InstancedBufferAttribute(new Float32Array(run), 2)); g.instanceCount = at.length / 3;
    let x = 0, z = 0; for (const i of cells) { x += grid.centerX(i) / cells.length; z += grid.centerZ(i) / cells.length; }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 0.4, z), Math.max(...cells.map((i) => Math.hypot(grid.centerX(i) - x, grid.centerZ(i) - z))) + 1);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ defines: { KIND: kind }, uniforms, vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    m.renderOrder = 4; return m;
  }
  /** A flood comes from rain in the mountains: the cells around the river's spring. */
  function overSpring(cells) { const s = riverSource(map, cells); return s ? grid.within(grid.cellAt(s.x, s.z), 0.42) : []; }
  function begin(w, at, before = null) {
    const kind = KIND[w.kind] ?? 0, uniforms = { ...fogUniforms, uTime: windUniforms.uTime, uWind: windUniforms.uWindDir, uNoise: { value: noiseTexture() }, uAmt: { value: at }, uMove: { value: new THREE.Vector2() }, uRun: { value: before ? 0 : 1 } }, fire = before && run(before, w.cells), all = fire ? fire.all : w.cells;
    const s = { kind, key: w.cells.join(), amt: at, uniforms, cells: w.cells, runs: !!before, parts: [ground(all, uniforms, kind, fire, w.beach)], from: null, t: 0 }; const sky = kind === KIND.flood ? overSpring(w.cells) : kind === KIND.gale ? stormHeart(map, w.cells, w.from) : all; if (kind && sky.length) s.parts.push(air(sky, uniforms, kind, 1 + w.cells[0] * 7 + kind, fire));
    s.x = s.parts.at(-1).geometry.boundingSphere.center.x; s.z = s.parts.at(-1).geometry.boundingSphere.center.z; group.add(...s.parts); return s;
  }
  const remove = (s) => { for (const m of s.parts) { group.remove(m); m.geometry.dispose(); m.material.dispose(); } };
  return {
    group,
    /** list: [{ id, kind, cells, left: 1 … 0 }]. New ids build up, missing ones fade out, and an id with other cells moves there; a fire runs on from its old squares to the new ones. atOnce: nothing of the old list stays, the new one stands there finished. */
    set(list, atOnce = false) {
      if (atOnce) { for (const s of [...spells.values(), ...leaving]) remove(s); spells.clear(); leaving.length = 0; known = null; }
      const now = JSON.stringify(list.map((w) => [w.id, w.kind, w.left, w.cells])); if (now === known) return; const fresh = known === null; known = now;
      const stay = new Set(list.map((w) => w.id)); for (const [id, s] of spells) if (!stay.has(id)) { spells.delete(id); leaving.push(s); }
      for (const w of list) {
        if (!w.cells.length) { const s = spells.get(w.id); if (s) { spells.delete(w.id); leaving.push(s); } continue; }
        const goal = 0.6 + 0.4 * Math.min(1, Math.max(0, w.left ?? 1)); let s = spells.get(w.id);
        if (!s || s.kind !== (KIND[w.kind] ?? 0) || s.key !== w.cells.join()) {
          const old = s, on = old?.kind === KIND.fire && w.kind === 'fire'; s = begin(w, fresh ? goal : on ? old.amt : 0, on ? old.cells : null); spells.set(w.id, s);
          if (on) remove(old); // the flames run on from where they are
          else if (old) { leaving.push(old); if (old.kind === s.kind && s.parts[1]) { s.from = [old.x - s.x, old.z - s.z]; s.ready = old.amt; for (const m of old.parts.splice(1)) { group.remove(m); m.geometry.dispose(); m.material.dispose(); } s.parts[1].material.uniforms = { ...s.uniforms, uAmt: { value: old.amt } }; s.parts[1].frustumCulled = false; } }
          else if (!fresh && s.kind === KIND.quake && !calm?.matches) { shake = SHAKE; shakeAt = s; }
        }
        s.goal = goal;
      }
    },
    /** Are there high waves, and how high does the water stand here? */
    get rough() { for (const s of spells.values()) if (s.kind === KIND.gale) return true; return leaving.some((s) => s.kind === KIND.gale); },
    swell(x, z) { let y = 0; for (const s of [...spells.values(), ...leaving]) if (s.kind === KIND.gale) y = Math.max(y, s.parts[0].userData.swell(x, z, windUniforms.uTime.value, Math.max(0, s.amt))); return y; },
    /** Puts a boat of this length (position and heading are set) on top of the waves, bow and stern following them. */
    carry(o, long) { if (!this.rough) return; const { x, z } = o.position, a = o.rotation.y, sx = Math.sin(a) * long * 0.45, sz = Math.cos(a) * long * 0.45, f = this.swell(x + sx, z + sz), b = this.swell(x - sx, z - sz); o.position.y += Math.max(this.swell(x, z), (f + b) / 2); o.rotation.x = -Math.atan2(f - b, long * 0.9); },
    /** camera: trembles a little when an earthquake begins in view. */
    update(dt, camera = null, dist = 5) {
      for (const s of spells.values()) {
        if (s.runs) { const u = s.uniforms.uRun; u.value = Math.min(1, u.value + dt / SPREAD); s.runs = u.value < 1; }
        if (s.amt !== s.goal) { const by = dt / (s.kind === KIND.flood || s.kind === KIND.gale ? SWELL : GROW); s.amt = s.amt < s.goal ? Math.min(s.goal, s.amt + by) : Math.max(s.goal, s.amt - by); s.uniforms.uAmt.value = s.amt; }
        if (s.from) { s.t = Math.min(1, s.t + dt / TRAVEL); const e = 1 - s.t * s.t * (3 - 2 * s.t); s.uniforms.uMove.value.set(s.from[0] * e, s.from[1] * e); if (s.t >= 1) { s.from = null; s.parts[1].material.uniforms.uAmt = s.uniforms.uAmt; s.parts[1].frustumCulled = true; } }
      }
      for (let k = leaving.length - 1; k >= 0; k--) { const s = leaving[k]; s.amt -= dt / (s.kind === KIND.flood || s.kind === KIND.gale ? SWELL : FADE); s.uniforms.uAmt.value = Math.max(0, s.amt); if (s.amt <= 0) { remove(s); leaving.splice(k, 1); } }
      if (shake > 0 && camera) { shake -= dt; shakeT += dt; const far = Math.hypot(camera.position.x - shakeAt.x, camera.position.z - shakeAt.z), k = Math.max(0, shake / SHAKE) ** 2 * 0.006 * dist * Math.max(0, 1 - far / (dist * 1.6 + 1)); camera.position.x += Math.sin(shakeT * 61) * k; camera.position.y += Math.sin(shakeT * 47 + 1) * k; camera.position.z += Math.cos(shakeT * 53) * k; }
    },
    dispose() { for (const s of [...spells.values(), ...leaving]) remove(s); spells.clear(); leaving.length = 0; },
  };
}
