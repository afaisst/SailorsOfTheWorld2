// High waves of a storm at sea: they rise out of the deep water, roll to the coast along its shape, break, and run up the beach to the end of the sand. Cliffs stay dry.
// One mesh for each storm; all movement is in the shaders. It fades out softly into the calm sea around it.
import * as THREE from 'three';
import { blur, distanceTo, sample } from '../map/fields.js';
import { WATER } from '../map/mapData.js';
import { surgeBeach, seaDepth } from '../map/surge.js';
import { fogUniforms, FOG_GLSL } from './fog.js';

const HIGH = 0.055, LONG = 0.36, SPEED = 1.7, SAND = 0.17; // height of a wave, from crest to crest, how fast they come (radians a second), how far the sand reaches from the waterline
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const WAVES = /* glsl */ `uniform float uTime, uAmt; varying vec2 vW, vDir; varying vec4 vSea;
  float phase(vec2 w, float far) { return far * ${(Math.PI * 2 / LONG).toFixed(2)} + uTime * ${SPEED.toFixed(2)} + sin(w.x * 2.7 + w.y * 1.9) * 1.1 + sin(w.x * -4.3 + w.y * 5.9) * 0.45; }
  float swell(vec2 w, float far) { float a = phase(w, far), s = 0.5 + 0.5 * sin(a + 0.55 * cos(a)); return s * s * (0.72 + 0.28 * sin(w.x * 6.1 - w.y * 4.7 + floor((a + 1.5708) / 6.2832) * 2.4)); } // steep in front, long behind; each wave has its own height, which changes in the trough
  float tall(vec4 sea) { return ${HIGH.toFixed(3)} * sea.x * uAmt * (1.0 - sea.w) * smoothstep(-0.02, 0.2, sea.y) * (1.0 + 0.35 * (1.0 - smoothstep(0.2, 0.55, sea.y))); }`; // highest just before they break
const VERTEX = /* glsl */ `attribute vec4 sea; attribute vec2 dir; ${FOG_GLSL} ${WAVES}
  void main() { vW = position.xz; vSea = sea; vSea.x *= 1.0 - smoothstep(0.08, 0.32, cloudAt(vW)); /* nothing shows above unexplored sea */ vDir = dir; vec3 p = position; p.y += tall(vSea) * swell(vW, sea.z) + 0.0006 * distance(cameraPosition, position); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const FRAGMENT = /* glsl */ `uniform sampler2D uNoise; uniform vec3 uSun; ${WAVES}
  void main() {
    float mask = vSea.x * smoothstep(0.0, 1.0, uAmt), d = vSea.y, far = vSea.z, wall = vSea.w; if (mask < 0.004) discard;
    vec4 n = texture2D(uNoise, vW * 0.9 + vDir * uTime * 0.012), m = texture2D(uNoise, vW * 2.9 + vDir * uTime * 0.02), f = texture2D(uNoise, vW * 7.0);
    float h = swell(vW, far), slope = (swell(vW, far + 0.012) - swell(vW, far - 0.012)) / 0.024 * tall(vSea) * mix(1.3, 2.0, smoothstep(0.3, 1.2, d));
    vec3 up = normalize(vec3(-vDir.x * slope - (m.r - 0.5) * 0.5, 1.0, -vDir.y * slope - (m.g - 0.5) * 0.5)); float light = max(dot(up, uSun), 0.0);
    vec3 col = mix(vec3(0.012, 0.055, 0.085), vec3(0.03, 0.15, 0.17), smoothstep(0.7, 0.05, d)) * (0.4 + 1.05 * light * light) + mix(vec3(0.02, 0.06, 0.075), vec3(0.02, 0.1, 0.1), smoothstep(0.9, 0.1, d)) * h * h;
    // foam on the crests, more and more towards the coast, and torn streaks behind them
    float rough = 1.0 - smoothstep(0.12, 0.95, d), grain = m.r * 0.6 + f.g * 0.4, crest = smoothstep(0.5 - 0.08 * rough, 0.9, h + (n.r - 0.5) * 0.35), web = m.r * 0.45 + f.g * 0.3 + n.b * 0.25, foam = smoothstep(0.0, 0.07, web - mix(0.72, 0.475 - 0.035 * rough, crest)) * smoothstep(0.0, 0.25, crest) * (0.7 + 0.6 * f.r);
    foam = max(foam, 0.4 * rough * smoothstep(0.52, 0.68, m.b * 0.55 + n.g * 0.45) * (1.0 - h * 0.5)) * smoothstep(0.15, 0.6, mask);
    col = mix(col, vec3(0.78, 0.84, 0.85), foam * 0.88); float a = mask * mix(0.84, 0.5, smoothstep(0.35, 1.9, far)) * mix(1.0, 0.75, smoothstep(0.3, 0.02, d)); a = mix(a, mask * 0.85, 0.6 * h * step(0.03, d)); // darker and darker towards the coast
    a = max(a, mask * 0.97 * smoothstep(0.1, 0.4, h) * step(0.03, d)); // rocks under a wave show only faintly (Andreas likes that depth)
    if (d < 0.03) { // the beach: the water runs up to the end of the sand and back again
      float s = -d, go = 0.5 + 0.5 * sin(phase(vW, 0.0) - 1.1), reach = ${SAND.toFixed(3)} * mask * (0.3 + 0.75 * go) + (n.r - 0.5) * 0.05 * mask, in_ = reach - s;
      float film = smoothstep(0.0, 0.012, in_), lace = film * (1.0 - smoothstep(0.012, 0.05, in_)) * smoothstep(0.3, 0.5, grain) + film * smoothstep(0.5, 0.62, m.g * 0.6 + f.r * 0.4) * 0.55;
      float wet = 0.4 * (1.0 - smoothstep(${(SAND * 0.85).toFixed(3)}, ${(SAND * 1.12).toFixed(3)}, s + (n.g - 0.5) * 0.05)) * mask;
      vec3 run = mix(mix(vec3(0.16, 0.24, 0.22), vec3(0.05, 0.17, 0.18), smoothstep(0.0, 0.1, in_)), vec3(0.8, 0.85, 0.85), clamp(lace, 0.0, 1.0)); float ra = film * mix(0.5, 0.8, max(smoothstep(0.0, 0.1, in_), lace)) * smoothstep(0.0, 0.3, mask);
      vec4 shore = vec4(mix(vec3(0.09, 0.065, 0.035), run, ra / max(ra + wet * (1.0 - ra), 0.001)), ra + wet * (1.0 - ra)); float k = smoothstep(0.03, -0.01, d); col = mix(col, shore.rgb, k); a = mix(a, shore.a, k);
    }
    a *= 1.0 - wall; if (a < 0.004) discard; gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** cells: the struck sea squares, beach: the land squares that flood. */
export function surgeMesh(map, R, cells, uniforms, sun, beach = surgeBeach(map, cells)) {
  const { grid } = map, { cols, rows } = grid, S = R.step, M = 6; let c0 = cols, r0 = rows, c1 = 0, r1 = 0;
  for (const i of cells) { const c = i % cols, r = (i - c) / cols; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
  c0 -= M; r0 -= M; const w = Math.max(c1 - c0, r1 - r0) + M + 1, hit = new Float32Array(w * w), room = new Float32Array(w * w), spot = (i) => { const c = i % cols; return ((i - c) / cols - r0) * w + c - c0; };
  for (const i of [...cells, ...beach]) hit[spot(i)] = 1;
  for (let r = 0; r < w; r++) for (let c = 0; c < w; c++) { const gc = c + c0, gr = r + r0, i = gr * cols + gc; if (gc < 0 || gr < 0 || gc >= cols || gr >= rows || map.terrain[i] === WATER || hit[r * w + c]) room[r * w + c] = 1; }
  const a = blur(hit, w, w, 2, 2), b = blur(room, w, w, 2, 2); for (let k = 0; k < a.length; k++) a[k] = b[k] > 0.02 ? a[k] / b[k] : 0; // the coast doesn't weaken the waves
  // the waves run to one coast: distance to that island, not to whatever land is nearest
  const votes = new Map(); for (const i of beach.length ? beach : cells.flatMap((c) => grid.within(c, 0.2)).filter((i) => map.terrain[i] !== WATER)) votes.set(map.island[i], (votes.get(map.island[i]) ?? 0) + 1);
  const to = [...votes].sort((p, q) => q[1] - p[1])[0]?.[0], land = blur((to === undefined ? seaDepth(map).slice() : distanceTo((i) => map.terrain[i] !== WATER && map.island[i] === to, cols, rows).map((d) => d * grid.cell)), cols, rows, 1, 2);
  const n0 = Math.round((c0 * grid.cell + grid.x0 - R.x0) / S), m0 = Math.round((r0 * grid.cell + grid.z0 - R.z0) / S), many = Math.round(w * grid.cell / S) + 1, clampI = (v) => Math.min(R.n - 1, Math.max(0, v));
  const at = (x, z) => sample(a, w, w, (x - grid.x0) / grid.cell - c0 - 0.5, (z - grid.z0) / grid.cell - r0 - 0.5), far = (x, z) => sample(land, cols, rows, (x - grid.x0) / grid.cell - 0.5, (z - grid.z0) / grid.cell - 0.5);
  const mask = new Float32Array(many * many), way = new Float32Array(many * many); for (let j = 0, k = 0; j < many; j++) for (let i = 0; i < many; i++, k++) { const x = R.x0 + (i + n0) * S, z = R.z0 + (j + m0) * S, d = -R.shore[clampI(j + m0) * R.n + clampI(i + n0)], g = far(x, z); mask[k] = ramp(0.12, 0.85, at(x, z)); const own = (1 - ramp(0.25, 0.5, d)) * (1 - ramp(0.12, 0.3, Math.abs(g - d))); way[k] = Math.max(0, d) * own + g * (1 - own); }
  const pos = [], sea = [], dir = [], index = [], id = new Int32Array(many * many).fill(-1);
  const point = (k) => {
    if (id[k] >= 0) return id[k]; const i = k % many, j = (k - i) / many, o = clampI(j + m0) * R.n + clampI(i + n0), d = -R.shore[o], q = (u, v) => way[Math.min(many - 1, Math.max(0, v)) * many + Math.min(many - 1, Math.max(0, u))], gx = q(i + 1, j) - q(i - 1, j), gz = q(i, j + 1) - q(i, j - 1), l = Math.hypot(gx, gz) || 1;
    pos.push(R.x0 + (i + n0) * S, Math.max(0, R.height[o]) + 0.005, R.z0 + (j + m0) * S); sea.push(mask[k], d, way[k], R.cliff?.[o] ? ramp(0.05, 0.3, R.cliff[o]) * Math.max(ramp(0.006, 0.03, R.height[o]), 1 - ramp(0.06, 0.24, d)) : 0); dir.push(gx / l, gz / l); return (id[k] = pos.length / 3 - 1);
  };
  const on = (k) => { const i = k % many, j = (k - i) / many, o = clampI(j + m0) * R.n + clampI(i + n0); return R.shore[o] < SAND + 0.09 && !(R.shore[o] > 0.03 && R.cliff?.[o] > 0.5); };
  for (let j = 0; j < many - 1; j++) for (let i = 0; i < many - 1; i++) { const k = j * many + i, q = [k, k + 1, k + many, k + many + 1]; if (Math.max(...q.map((e) => mask[e])) < 0.004 || !q.every(on)) continue; const [p, r, s, t] = q.map(point); index.push(p, s, r, r, s, t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sea', new THREE.Float32BufferAttribute(sea, 4)); g.setAttribute('dir', new THREE.Float32BufferAttribute(dir, 2)); g.setIndex(index); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...uniforms, ...fogUniforms, uSun: { value: sun } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); mesh.renderOrder = 3;
  /** How high the water stands here, for ships: the same sums as in the shader. */
  mesh.userData.swell = (x, z, time, amt) => {
    const u = (x - R.x0) / S - n0, v = (z - R.z0) / S - m0; if (u < 0 || v < 0 || u >= many - 1 || v >= many - 1) return 0; const m = sample(mask, many, many, u, v); if (m < 0.01) return 0;
    const d = -R.shoreAt(x, z), a = sample(way, many, many, u, v) * Math.PI * 2 / LONG + time * SPEED + Math.sin(x * 2.7 + z * 1.9) * 1.1 + Math.sin(x * -4.3 + z * 5.9) * 0.45, s = 0.5 + 0.5 * Math.sin(a + 0.55 * Math.cos(a));
    return HIGH * m * amt * ramp(-0.02, 0.2, d) * (1 + 0.35 * (1 - ramp(0.2, 0.55, d))) * s * s * (0.72 + 0.28 * Math.sin(x * 6.1 - z * 4.7 + Math.floor((a + 1.5708) / 6.2832) * 2.4)) + 0.016 * Math.min(1, m * amt * 3);
  };
  return mesh;
}
/** Where the storm begins, for its cloud: the struck squares around `from`, or else around the deepest water. */
export function stormHeart(map, cells, from = null) {
  const { grid } = map; if (from != null) { const near = cells.filter((i) => grid.distance(i, from) < 0.62); if (near.length) return near; }
  const depth = seaDepth(map); let top = 0; for (const i of cells) top = Math.max(top, Math.min(1.6, depth[i])); let x = 0, z = 0, n = 0; for (const i of cells) if (depth[i] >= top * 0.86) { x += grid.centerX(i); z += grid.centerZ(i); n++; }
  x /= n; z /= n; const out = cells.filter((i) => Math.hypot(grid.centerX(i) - x, grid.centerZ(i) - z) < 0.62); return out.length ? out : cells;
}
