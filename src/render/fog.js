// Unexplored land and sea lie under clouds. One sheet of cloud covers the whole map and the world beyond it.
// Underneath, hidden land is flattened (also in the shadows), hidden plants are left out and the sea forgets
// about coasts nobody has seen, so nothing gives an island away.
import * as THREE from 'three';
import { hazy } from './haze.js';
import { mulberry32, smoothstep } from '../core/noise.js';
import { distanceTo } from '../map/fields.js';
import { windUniforms } from './wind.js';
import { snowy } from './season.js';

const LIFT_TIME = 1.8; // seconds until the clouds are gone
/** uFog, one point per cell: cloud before / after the change (0 none, 0.5 edge of the hidden cells, 1 thick), distance to known land before / after (map units / 2). */
export const fogUniforms = { uDusk: { value: 0 }, uFog: { value: null }, uFogMap: { value: new THREE.Vector3(0, 0, 1) }, uFogMix: { value: 1 }, uFogOn: { value: 0 } };
export const FOG_GLSL = /* glsl */ `
uniform sampler2D uFog; uniform vec3 uFogMap; uniform float uFogMix, uFogOn;
vec4 fogRaw(vec2 w) { return texture2D(uFog, clamp((w - uFogMap.xy) / uFogMap.z, 0.0, 1.0)); }
float cloudAt(vec2 w) { if (uFogOn < 0.5) return 0.0; vec4 f = fogRaw(w); return mix(f.r, f.g, uFogMix); }
float knownShore(vec2 w) { if (uFogOn < 0.5) return -9.0; vec4 f = fogRaw(w); return mix(f.b, f.a, step(0.3, uFogMix)) * 2.0; }
`;
/** At the end of a vertex shader: nothing of a thing that stands at `w` (a vec2) is drawn while that place is hidden. */
export const veilAt = (w) => `if (cloudAt(${w}) > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`;
/** Makes a material of three.js leave out whatever stands in unexplored land: whole copies of an instanced mesh; any other mesh sinks below the sea there. Call it once, after the material is complete. */
export function veil(material, snow = 0) { // snow: how white it gets in winter, seen from above
  if (snow) snowy(material, snow);
  const before = material.onBeforeCompile, key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey() : 'std';
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r); Object.assign(sh.uniforms, fogUniforms);
    sh.vertexShader = FOG_GLSL + sh.vertexShader.replace('#include <project_vertex>', `#ifndef USE_INSTANCING\n if (cloudAt(transformed.xz) > 0.5) transformed.y = -0.3;\n#endif\n#include <project_vertex>\n#ifdef USE_INSTANCING\n ${veilAt('instanceMatrix[3].xz')}\n#endif`);
  };
  material.customProgramCacheKey = () => `${key}|veil`; return material;
}
/** For the vertex shader of the land: whatever is hidden lies flat below the sea. */
export const FOG_FLATTEN = 'transformed.y = mix(transformed.y, -0.3, smoothstep(0.3, 0.5, cloudAt(position.xz)));';

/** A tile of round, overlapping puffs. rg: slope, b: height. */
let puffTex = null;
function puffs() {
  if (puffTex) return puffTex;
  const S = 384, rand = mulberry32(12), h = new Float32Array(S * S), px = new Uint8Array(S * S * 4);
  for (const [n, size, high] of [[5, 1.0, 1], [11, 0.95, 0.6], [23, 0.95, 0.3]]) {
    const p = Array.from({ length: n * n }, () => [rand(), rand(), 0.7 + rand() * 0.3]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S * n, v = y / S * n, cu = Math.floor(u), cv = Math.floor(v); let top = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const q = p[((cv + b + n) % n) * n + (cu + a + n) % n], dx = cu + a + q[0] - u, dy = cv + b + q[1] - v, r = size * q[2], d = (dx * dx + dy * dy) / (r * r);
        if (d < 1) top = Math.max(top, (1 - d) * (1 - d * 0.35) * q[2]);
      }
      h[y * S + x] += top * high / 1.9;
    }
  }
  for (let n = 0; n < 2; n++) { const c = h.slice(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let s = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) s += c[((y + b + S) % S) * S + (x + a + S) % S]; h[y * S + x] = s / 25; } } // soft creases
  const at = (x, y) => h[((y + S) % S) * S + (x + S) % S], b8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k++) {
    px[k * 4] = b8((at(x + 2, y) - at(x - 2, y)) * 3 + 0.5); px[k * 4 + 1] = b8((at(x, y + 2) - at(x, y - 2)) * 3 + 0.5); px[k * 4 + 2] = b8(h[k]); px[k * 4 + 3] = 255;
  }
  puffTex = new THREE.DataTexture(px, S, S, THREE.RGBAFormat); puffTex.wrapS = puffTex.wrapT = THREE.RepeatWrapping;
  puffTex.magFilter = THREE.LinearFilter; puffTex.minFilter = THREE.LinearMipmapLinearFilter; puffTex.generateMipmaps = true; puffTex.anisotropy = 4; puffTex.needsUpdate = true;
  return puffTex;
}

/** onPlants(): called when the plants should be brought in line with what is hidden; onShadows(): when shadows have changed. */
export function createFog(map, { onPlants, onShadows }) {
  const { cols, x0, z0, cell, count } = map.grid, side = cols * cell, U = fogUniforms, group = new THREE.Group();
  U.uFogOn.value = 0;
  let seen = null, clear = null, shown = null, // clear: seen and not under the rim of the clouds
     mix = 1, px = null, mesh = null, deep = null;
  function sheet() {
    const N = 240, g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position;
    const far = (u) => { const a = Math.abs(u); return Math.sign(u) * (a < 0.88 ? a / 0.88 * side * 0.54 : side * 0.54 + ((a - 0.88) / 0.12) ** 2 * 70); }; // fine over the map, coarse beyond
    for (let i = 0; i < p.count; i++) p.setXYZ(i, far(p.getX(i)), 0, far(p.getZ(i)));
    const mat = hazy(new THREE.ShaderMaterial({
      transparent: true, uniforms: { ...U, uPuffs: { value: puffs() }, uTime: windUniforms.uTime, uCut: { value: 0.01 } }, depthWrite: false,
      vertexShader: `${FOG_GLSL} uniform sampler2D uPuffs; uniform float uTime; varying vec2 vW; varying float vFar;
        void main() { vW = position.xz; float f = cloudAt(vW); vec4 a = texture2D(uPuffs, vW * 0.13 + uTime * 0.0012);
          vec3 p = vec3(vW.x, 0.03 + smoothstep(0.4, 1.0, f) * (0.12 + 0.4 * a.b), vW.y); if (uFogMix < 1.0) p.y += (fogRaw(vW).r - f) * 0.35; // lifts while it dissolves
          vec4 mv = viewMatrix * vec4(p, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `${FOG_GLSL} uniform float uCut, uDusk; uniform sampler2D uPuffs; uniform float uTime; varying vec2 vW; varying float vFar;
        void main() {
          float f = cloudAt(vW); vec4 a = texture2D(uPuffs, vW * 0.13 + uTime * 0.0012), b = texture2D(uPuffs, vW.yx * 0.043 - uTime * 0.0007), c = texture2D(uPuffs, vW * 0.47 + 0.3 + uTime * 0.002);
          float alpha = smoothstep(0.04, 0.4, f + (c.b - 0.5) * 0.4 * (1.0 - smoothstep(0.3, 0.5, f))); if (alpha < uCut) discard;
          float near = 1.6 * (1.0 - smoothstep(6.0, 22.0, vFar)); // small puffs only close up
          vec3 n = normalize(vec3((0.5 - a.r) * 1.1 + (0.5 - b.r) * 0.9 + (0.5 - c.r) * near, 0.8, (0.5 - a.g) * 1.1 + (0.5 - b.g) * 0.9 + (0.5 - c.g) * near));
          float light = clamp(dot(n, normalize(vec3(7.0, 7.5, 3.0))), 0.0, 1.0), deep = a.b * 0.65 + b.b * 0.35;
          vec3 col = mix(vec3(0.25, 0.34, 0.47), vec3(0.88, 0.85, 0.80), smoothstep(0.1, 1.2, light * 0.75 + deep * 0.6 + (c.b - 0.5) * near * 0.12));
          gl_FragColor = vec4(col * mix(vec3(1.0), vec3(0.30, 0.36, 0.50), uDusk), alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4; group.add(mesh);
    // the thick parts write their depth before anything else: whatever lies below is never drawn, which saves most of the cost
    deep = mat.clone(); deep.uniforms = { ...mat.uniforms, uCut: { value: 0.98 } }; deep.colorWrite = false; deep.depthWrite = true; deep.transparent = false;
    const first = new THREE.Mesh(g, deep); first.frustumCulled = false; first.renderOrder = -1; group.add(first);
  }
  function write(first) {
    const cloud = distanceTo((i) => !seen[i], cols, cols), inside = distanceTo((i) => seen[i], cols, cols), land = distanceTo((i) => seen[i] && map.terrain[i] > 0, cols, cols), now = smoothstep(0, 1, mix);
    clear = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const c = i % cols, r = (i - c) / cols, rim = c < 2 || r < 2 || c > cols - 3 || r > cols - 3, k = i * 4;
      const f = rim ? 255 : Math.round(seen[i] ? 121 * (1 - smoothstep(0.9, 3.6, cloud[i])) : 134 + 121 * smoothstep(0.5, 9, inside[i])), d = Math.min(255, Math.round(land[i] * cell * 127.5)); clear[i] = f < 70 ? 1 : 0;
      px[k] = first ? f : px[k] + (px[k + 1] - px[k]) * now; px[k + 1] = f; px[k + 2] = first ? d : px[k + 3]; px[k + 3] = d;
    }
    U.uFog.value.needsUpdate = true; mix = first ? 1 : 0; U.uFogMix.value = smoothstep(0, 1, mix);
  }
  return {
    group,
    /** seen: one byte per cell, 1 = seen; null = no clouds at all. Known land that is hidden again belongs to another player: then, or with atOnce, everything changes at once. True if it did. */
    set(next, atOnce = false) {
      if (!next) { if (seen) { seen = clear = shown = null; U.uFogOn.value = 0; group.visible = false; onPlants(); onShadows(); } return; }
      let same = !!seen; for (let i = 0; seen && i < count; i++) if (!seen[i] !== !next[i]) { same = false; if (seen[i]) { atOnce = true; break; } }
      if (same) return;
      const first = !seen || atOnce; seen = Uint8Array.from(next);
      if (!mesh) sheet();
      if (!px) { px = new Uint8Array(count * 4); const t = new THREE.DataTexture(px, cols, cols, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; this.tex = t; }
      U.uFog.value = this.tex; U.uFogMap.value.set(x0, z0, side); U.uFogOn.value = 1; group.visible = true;
      write(first); if (first) { shown = clear; onPlants(); } onShadows(); return first;
    },
    /** true where plants stay out of sight */
    hides(x, z) { if (!shown) return false; const i = map.grid.cellAt(x, z); return i < 0 || !shown[i]; },
    /** Has this place been explored? */
    open(x, z) { if (!seen) return true; const i = map.grid.cellAt(x, z); return i >= 0 && !!seen[i]; },
    update(dt) {
      if (mix >= 1) return;
      mix = Math.min(1, mix + dt / LIFT_TIME); U.uFogMix.value = smoothstep(0, 1, mix);
      if (mix > 0.7 && shown !== clear) { shown = clear; onPlants(); onShadows(); }
      if (mix >= 1) onShadows();
    },
    dispose() { U.uFogOn.value = 0; mesh?.geometry.dispose(); mesh?.material.dispose(); deep?.dispose(); this.tex?.dispose(); },
  };
}
