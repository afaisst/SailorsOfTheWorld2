// The air of a season: mist in fall around the high mountains, which rise out of it, and along the coast; and the glaring haze of summer with soft sunbeams, in which the hot air shimmers.
// The mist is worked out in the shaders that draw land, water and trees anyway, so it costs no layers of cloud. Only materials that ask for it with misty() get it:
// buildings and people never do, so they stay clear. A small picture of the map says where mist can form; everywhere else it is skipped.
import * as THREE from 'three';
import { windUniforms } from './wind.js';
import { seasonUniforms, seasonNow } from './season.js';
import { FIELD, PASTURE } from '../map/mapData.js';
import { CELL } from '../map/grid.js';
import { mulberry32, createNoise2D, fbm, smoothstep } from '../core/noise.js';

const HIGH = 0.42, AROUND = [0.15, 1.15], COAST = [0.08, 0.5], N = 256; // from this height on a mountain is high; how far around it the mist reaches; how far to both sides of the waterline; pixels of the picture
const SHIMMER = 0.0011, GLINTS = 0.06, PATCH = 0.04, BOIL = 3, SWING = 0.02, SWINGS = 6, CLOSE = [2.2, 5]; // on the hottest land in summer: how far plants ripple, as a share of half the height of the picture; how much the light on the ground flickers; how large a patch of boiling air is, in tiles; how fast it boils; how far the patches swing left and right (1 = 48 patches) and how often a second; up to which distance of the camera it is seen fully, and from which on not at all
const where = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N); where.magFilter = where.minFilter = THREE.LinearFilter;
/** Puffs that repeat without a seam: red = the large ones (CELLS of them across), green = small ones. Looked up, because working them out for every pixel is slow. */
const CELLS = 16, puffs = (() => {
  const n = 256, D = new Uint8Array(n * n * 4), rand = mulberry32(4711), grid = (c) => Float32Array.from({ length: c * c }, rand), A = [16, 48, 112].map((c) => [c, grid(c)]);
  const at = ([c, g], x, y) => { x *= c / n; y *= c / n; const i = Math.floor(x), j = Math.floor(y), e = (v) => v * v * (3 - 2 * v), u = e(x - i), v = e(y - j), p = (a, b) => g[(b % c) * c + a % c]; return (p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - v) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 4; D[k] = 255 * at(A[0], i, j); D[k + 1] = 255 * (at(A[1], i, j) * 0.62 + at(A[2], i, j) * 0.38); D[k + 3] = 255; }
  const x = new THREE.DataTexture(D, n, n); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.needsUpdate = true; return x;
})();
const M = { uPuffs: { value: puffs }, uMistMap: { value: where }, uMistBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uMist: { value: 0 }, uShimmer: { value: 0 }, uPatch: { value: 0.06 }, uMistTime: windUniforms.uTime };

/** Where mist can form on this map: red = around high mountains, green = along the coast. Blue = where the air shimmers in summer: low, flat land, most of all fields and pastures, never water. */
export function mistLand(map, R) {
  const side = (R.n - 1) * R.step, px = side / N, far = new Float32Array(N * N).fill(99), noise = createNoise2D(mulberry32(map.seed * 13 + 5)), D = where.image.data, X = (i) => R.x0 + (i + 0.5) * px, Z = (j) => R.z0 + (j + 0.5) * px;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (R.heightAt(X(i), Z(j)) - (R.upAt?.(X(i), Z(j)) ?? 0) > HIGH) far[j * N + i] = 0;
  const pass = (i, j, s) => { let v = far[j * N + i]; const l = i - s >= 0 && i - s < N, r = i + s >= 0 && i + s < N, u = j - s >= 0 && j - s < N; if (l) v = Math.min(v, far[j * N + i - s] + px); if (u) { const k = (j - s) * N + i; v = Math.min(v, far[k] + px); if (l) v = Math.min(v, far[k - s] + px * 1.414); if (r) v = Math.min(v, far[k + s] + px * 1.414); } far[j * N + i] = v; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) pass(i, j, 1); for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) pass(i, j, -1);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = X(i), z = Z(j), k = j * N + i, lump = fbm(noise, x * 0.7, z * 0.7, 3), s = Math.abs(R.shoreAt(x, z) + 0.05);
    D[k * 4] = 255 * (1 - smoothstep(AROUND[0], AROUND[1], far[k] + lump * 0.35)); D[k * 4 + 1] = 255 * (1 - smoothstep(COAST[0], COAST[1], s)) * smoothstep(-0.25, 0.3, lump); /* not all along it */ D[k * 4 + 3] = 255;
    const h = R.heightAt(x, z), e = px / 2, slope = Math.hypot(R.heightAt(x + e, z) - R.heightAt(x - e, z), R.heightAt(x, z + e) - R.heightAt(x, z - e)) / px, open = Math.min(1, R.weightAt(FIELD, x, z) + R.weightAt(PASTURE, x, z));
    D[k * 4 + 2] = 255 * (0.25 + 0.75 * open) * (1 - smoothstep(0.14, 0.34, h)) * (1 - smoothstep(0.25, 0.8, slope)) * smoothstep(0.06, 0.3, R.shoreAt(x, z)) * smoothstep(0.04, 0.2, R.riverAt(x, z));
  }
  where.needsUpdate = true; M.uMistBox.value.set(R.x0, R.z0, side, side);
}

const GLSL = /* glsl */ `uniform sampler2D uMistMap, uPuffs; uniform vec4 uMistBox; uniform float uMist, uMistTime;
/* how much mist there is, and how bright it is */
vec2 mistAt(vec3 p) {
  vec2 here = texture2D(uMistMap, (p.xz - uMistBox.xy) / uMistBox.zw).rg; float much = max(here.r, here.g * 0.75), top = 0.2 + 0.24 * here.r; /* it climbs up the mountains a little */ if (much < 0.02 || p.y > top + 0.22) return vec2(0.0);
  vec2 w = p.xz + vec2(uMistTime * 0.022, uMistTime * 0.009); w += 0.09 * sin(w.yx * 3.7 + 1.3 * sin(w * 2.3));
  w *= vec2(1.4, 2.0) / ${CELLS}.0; float puffs = PUFFS;
  return vec2(much * (1.0 - smoothstep(top - 0.16, top + 0.1, p.y + (0.5 - puffs) * 0.24)) * (0.3 + 0.95 * smoothstep(0.28, 0.66, puffs)), smoothstep(0.3, 0.7, puffs));
}
`;
const FINE = GLSL.replace('PUFFS', 'texture2D(uPuffs, w).r * 0.5 + texture2D(uPuffs, w * 0.75 - uMistTime * 0.0016).g * 0.5'), ROUGH = GLSL.replace('PUFFS', 'texture2D(uPuffs, w).r * 0.7 + 0.15');
const LAY = (mist) => `#include <fog_fragment>
if (uMist > 0.004) { vec2 mist = ${mist}; gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(0.70, 0.75, 0.81), vec3(0.95, 0.955, 0.96), mist.y), min(0.85, mist.x * uMist)); }`;
// Hot air: the corners of the land and of what grows on it move a little on the screen. That is nearly free; bending the finished picture instead cost 8 ms.
// The hot air flickers: patches of about an eighth of a tile swing quickly left and right on the screen. Two pictures of small puffs also slide over each other, so the patches keep changing. w: place on the map.
const FLICKER = /* glsl */ `uniform float uShimmer, uPatch;
vec2 flicker(sampler2D puffs, vec2 w) { float t = uMistTime * ${BOIL.toFixed(2)}; vec2 q = w / (uPatch * 48.0);
  q += normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])) * ${SWING} * sin(uMistTime * ${(SWINGS * 2 * Math.PI).toFixed(3)} + texture2D(puffs, q * 0.04).r * 9.0); /* back and forth, neighbouring places a little later */
  vec2 a = texture2D(puffs, q + vec2(0.021, 0.034) * t).rg, b = texture2D(puffs, q.yx * 1.23 + vec2(-0.037, 0.016) * t).rg, c = texture2D(puffs, q * 0.87 + vec2(0.012, -0.039) * t + 0.4).rg;
  return clamp(vec2(a.g + b.g - 1.0, b.g - c.g) * 2.2, -1.0, 1.0); }
`;
const RIPPLE = /* glsl */ `if (uShimmer > 0.0 && gl_Position.w > 0.0) { vec3 hotAt = mvPosition.xyz * mat3(viewMatrix) + cameraPosition; float hot = texture2D(uMistMap, (hotAt.xz - uMistBox.xy) / uMistBox.zw).b;
  if (hot > 0.02) { vec2 wide = vec2(projectionMatrix[0][0] / projectionMatrix[1][1], 1.0), f = flicker(uPuffs, hotAt.xz + hotAt.y * 0.7); gl_Position.xy += f * vec2(1.0, 0.5) * wide * uShimmer * ${SHIMMER} * hot * gl_Position.w; } }`;
// The ground has few corners and hardly any pattern, so there the ripples show as light, as the hot air bends it.
const GLINT = /* glsl */ `if (uShimmer > 0.0) { float hot = texture2D(uMistMap, (vAir.xz - uMistBox.xy) / uMistBox.zw).b; if (hot > 0.02) gl_FragColor.rgb *= 1.0 + flicker(uPuffs, vAir.xz + vAir.y * 0.7).x * ${GLINTS} * hot * uShimmer; }`;
const PLACE = 'uniform sampler2D uMistMap, uPuffs; uniform vec4 uMistBox; uniform float uMistTime;\n';
/** Lets this material ripple in the summer heat, without mist. Call it once, after the material is complete. */
export function heated(material) {
  const before = material.onBeforeCompile, key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey : () => 'std';
  material.onBeforeCompile = (sh, r) => { before?.call(material, sh, r); Object.assign(sh.uniforms, M); sh.vertexShader = PLACE + FLICKER + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n${RIPPLE}`); };
  material.customProgramCacheKey = () => `${key.call(material)}|heated`; return material;
}
/** Lets mist lie on whatever this material draws. corners: worked out per corner instead of per pixel, for trees, whose leaves overlap a lot. Call it once, after the material is complete. */
export function misty(material, corners = false) {
  const before = material.onBeforeCompile, key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey : () => 'std';
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r); Object.assign(sh.uniforms, M); const at = 'mvPosition.xyz * mat3(viewMatrix) + cameraPosition', v = corners ? 'varying vec2 vMist;\n' : 'varying vec3 vAir;\n';
    sh.vertexShader = v + (corners ? ROUGH : PLACE) + FLICKER + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
${corners ? `vMist = uMist > 0.004 ? mistAt(${at}) : vec2(0.0);` : `vAir = ${at};`}\n${RIPPLE}`);
    sh.fragmentShader = v + (corners ? 'uniform float uMist;\n' : FINE + FLICKER) + sh.fragmentShader.replace('#include <fog_fragment>', LAY(corners ? 'vMist' : 'mistAt(vAir)') + (corners ? '' : `\n${GLINT}`));
  };
  material.customProgramCacheKey = () => `${key.call(material)}|misty${corners}`; return material;
}

const SUN = new THREE.Vector3(7, 7.5, 3).normalize();
export function createAir() {
  const U = { uTime: windUniforms.uTime, uHeat: seasonUniforms.uSheat, uSun: { value: new THREE.Vector2(0, 1) }, uWide: { value: 1.6 }, uFar: { value: 1 } }, g = new THREE.PlaneGeometry(2, 2), v = new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `uniform float uTime, uHeat, uWide, uFar; uniform vec2 uSun; varying vec2 vP;
      float beam(float a) { return sin(a) * 0.5 + sin(a * 2.3 + 1.7) * 0.3 + sin(a * 5.1 + 0.6) * 0.2; }
      void main() { vec2 p = vec2(vP.x * uWide, vP.y), s = uSun * vec2(uWide, 1.0) * 1.35, d = p - s; float r = length(d), a; vec2 in0 = -normalize(s); a = atan(in0.x * d.y - in0.y * d.x, dot(in0, d)); /* 0 towards the middle of the picture, so that no seam shows */
        float rays = smoothstep(-0.15, 0.85, beam(a * 9.0 + uTime * 0.05) * 0.6 + beam(a * 17.0 - uTime * 0.08) * 0.4), glow = exp(-r * r * 0.55), pulse = 0.94 + 0.06 * sin(uTime * 0.6);
        float light = glow * 0.62 + rays * exp(-r * 0.55) * 0.62 + 0.09 * uFar + 0.03; gl_FragColor = vec4(vec3(1.0, 0.84, 0.50) * light * pulse * uHeat, 1.0); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false;
  return {
    mesh,
    /** dist: how far away the camera is */
    update(camera, dist) {
      const near = Math.min(1, Math.max(0, (dist - 1.5) / 7)), e = near * near * (3 - 2 * near); const m = Math.min(1, Math.max(0, (dist - 1.6) / 4.6)), thick = seasonNow('mist') * 0.8 * m * m * (3 - 2 * m); M.uMist.value = thick < 0.03 ? 0 : thick; /* close up it clears */
      const heat = seasonNow('heat'); M.uShimmer.value = seasonNow('hot') * (1 - smoothstep(CLOSE[0], CLOSE[1], dist)); M.uPatch.value = CELL * PATCH; mesh.visible = heat > 0.02; if (!mesh.visible) return;
      v.copy(SUN).transformDirection(camera.matrixWorldInverse); const l = Math.hypot(v.x, v.y) || 1; U.uSun.value.set(v.x / l, v.y / l); U.uWide.value = camera.aspect; U.uFar.value = 0.5 + 0.5 * e;
    },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
