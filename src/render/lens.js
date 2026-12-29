// A lens: one flat colour per cell over the land, everything else dimmed. What the colours mean is up to the game.
// One small texture (a point per cell), read by the shaders of the land and of the plants.
import * as THREE from 'three';

export const lensUniforms = { uLens: { value: null }, uLensMap: { value: new THREE.Vector4(0, 0, 1, 1) }, uLensOn: { value: 0 }, uClearing: { value: new THREE.Vector4(0, 0, 0, 0) }, uLensSlope: { value: 0 }, uLensWide: { value: 0.08 }, uLensHigh: { value: new THREE.Vector3(1, -1, -1) } }; // uLensSlope: 1 = the texture holds slopes and marks instead of colours, 2 = heights; uLensHigh: the highest land from where on snow lies now, and from where on in the middle of winter (below 0 = not shown); uLensWide: from line to line of the marks
/** While a see-through building is shown, no plants are drawn on its ground: middle and half its size along x and z; null = plants everywhere. */
export function setClearing(c) { if (c) lensUniforms.uClearing.value.set(c.x, c.z, c.w, c.d); else lensUniforms.uClearing.value.set(0, 0, 0, 0); }
let want = 0;

/** lens: { cells: one byte per cell, colors: ['#…', …] }: 0 = no colour, k = colors[k - 1]. Null = no lens.
 *  Or { slopes: rise per length for every cell, below 0 = no colour, noBuilding, noRoad: one byte per cell }: a smooth colour for how steep it is, with patterns: lines = no buildings, crossed lines = neither, dots = a building but no road.
 *  Or { heights: one number per cell, below 0 = no colour, top: the highest, snow: from here up snow lies, deep: from here up it lies in the middle of winter }: yellow for low land to red for high land, with lines of equal height, every fifth one thicker, a white line where the snow begins and a violet one where it begins in the middle of winter. */
export function setLens(map, lens) {
  want = lens ? 1 : 0; if (!lens) return;
  const u = lensUniforms, { cols, rows, x0, z0, cell, count } = map.grid, c = new THREE.Color(), rgb = (lens.colors ?? []).map((v) => { c.set(v).convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; });
  let t = u.uLens.value;
  if (t?.image.width !== cols || t.image.height !== rows) { t?.dispose(); t = u.uLens.value = new THREE.DataTexture(new Uint8Array(count * 4), cols, rows, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; }
  const steep = lens.slopes, high = lens.heights; u.uLensSlope.value = steep ? 1 : high ? 2 : 0; if (high) u.uLensHigh.value.set(lens.top, lens.snow ?? -1, lens.deep ?? -1);
  const px = t.image.data; px.fill(0);
  if (steep) { for (let i = 0; i < count; i++) if (steep[i] >= 0) { px[i * 4] = Math.min(255, steep[i] * 170); px[i * 4 + 1] = lens.noBuilding[i] ? 255 : 0; px[i * 4 + 2] = lens.noRoad[i] ? 255 : 0; px[i * 4 + 3] = 255; } }
  else if (high) { for (let i = 0; i < count; i++) if (high[i] >= 0) { px[i * 4] = Math.min(255, high[i] / lens.top * 255); px[i * 4 + 3] = 255; } }
  else for (let i = 0; i < count; i++) { const v = rgb[lens.cells[i] - 1]; if (v) { px[i * 4] = v[0]; px[i * 4 + 1] = v[1]; px[i * 4 + 2] = v[2]; px[i * 4 + 3] = 255; } }
  t.needsUpdate = true; u.uLensMap.value.set(x0, z0, cols * cell, rows * cell);
}
/** Fades in and out. dist: how far away the camera is; the marks keep about the same size on the screen, in steps of two. */
export function updateLens(dt, dist = 5) { lensUniforms.uLensWide.value = 0.035 * 2 ** Math.max(-1, Math.round(Math.log2(dist / 5))); const u = lensUniforms.uLensOn, step = dt / 0.25; if (u.value !== want) u.value = want ? Math.min(1, u.value + step) : Math.max(0, u.value - step); }
export function resetLens() { want = lensUniforms.uLensOn.value = 0; }

const LENS_LOOK = /* glsl */ `
uniform sampler2D uLens; uniform vec4 uLensMap; uniform float uLensOn, uLensSlope, uLensWide; uniform vec3 uLensHigh;
vec4 lensAt(vec2 w) { return texture2D(uLens, (w - uLensMap.xy) / uLensMap.zw); } // rgb is multiplied with a
`; // for vertex shaders
export const LENS_GLSL = LENS_LOOK + /* glsl */ `
float lensLine(float x) { float w = fwidth(x); return 1.0 - smoothstep(0.13 - w, 0.13 + w, abs(fract(x) - 0.5)); }
vec3 slopeColor(vec3 v, vec2 w) { // v: slope / 1.5, no building, no road
  float s = v.r * 1.5; vec3 c = mix(mix(vec3(0.86, 0.80, 0.60), vec3(0.80, 0.45, 0.10), smoothstep(0.02, 0.38, s)), vec3(0.42, 0.09, 0.035), smoothstep(0.35, 1.1, s));
  vec2 p = w / uLensWide, q = fract(p) - 0.5; float bare = smoothstep(0.45, 0.55, v.g), closed = smoothstep(0.45, 0.55, v.b), e = fwidth(p.x) + fwidth(p.y);
  float ink = max(bare * lensLine((p.x + p.y) * 0.7), max(bare * closed * lensLine((p.x - p.y) * 0.7), (1.0 - bare) * closed * (1.0 - smoothstep(0.22 - e, 0.22 + e, length(q)))));
  return mix(c, vec3(0.018, 0.012, 0.01), ink * 0.85);
}
const float LENS_STEP = 0.05; // from one line of equal height to the next
vec3 heightColor(float y, float lines) {
  float t = pow(clamp(y / uLensHigh.x, 0.0, 1.0), 0.75); vec3 c = mix(mix(vec3(0.93, 0.78, 0.20), vec3(0.90, 0.36, 0.04), smoothstep(0.0, 0.42, t)), vec3(0.56, 0.02, 0.015), smoothstep(0.36, 0.95, t));
  float p = y / LENS_STEP, w = max(fwidth(p), 1e-5), thin = 1.0 - smoothstep(0.7, 1.5, abs(fract(p - 0.5) - 0.5) / w), q = p / 5.0, v = w / 5.0, thick = 1.0 - smoothstep(1.0, 2.0, abs(fract(q - 0.5) - 0.5) / v);
  c = mix(c, vec3(0.10, 0.02, 0.01), lines * step(0.01, y) * max(thin * 0.5 * (1.0 - smoothstep(0.16, 0.34, w)), thick * 0.85 * (1.0 - smoothstep(0.2, 0.42, v))));
  if (uLensHigh.z > 0.0) c = mix(c, vec3(0.22, 0.06, 0.60), lines * (1.0 - smoothstep(1.2, 2.4, abs(y - uLensHigh.z) / LENS_STEP / w)));
  if (uLensHigh.y > 0.0) c = mix(c, vec3(1.0), lines * (1.0 - smoothstep(1.2, 2.4, abs(y - uLensHigh.y) / LENS_STEP / w)));
  return c;
}
vec3 throughLens(vec3 col, vec4 l, float strength, vec2 w, float y) { // y: height of this place
  float grey = dot(col, vec3(0.3, 0.55, 0.15)), a = smoothstep(0.42, 0.58, l.a); vec3 c = l.rgb / max(l.a, 0.01); if (uLensSlope > 1.5) c = heightColor(y, 1.0); else if (uLensSlope > 0.5) c = slopeColor(c, w); else c *= c * (c * 0.305306 + 0.682171) + 0.012523;
  float light = uLensSlope > 1.5 ? 0.82 + min(grey, 0.5) * 0.3 : 0.72 + grey * 0.9; // (heights keep their color on snow)
  return mix(col, mix(mix(col, vec3(grey), 0.7) * 0.62, c * light, a * strength), uLensOn);
}
`;
/** Plants under a lens take its colours like the ground they stand on. */
export function lensPlants(material) {
  const before = material.onBeforeCompile, key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey() : 'std';
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r); Object.assign(sh.uniforms, lensUniforms);
    sh.vertexShader = LENS_LOOK + 'uniform vec4 uClearing; varying vec4 vLens;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
      if (uClearing.z > 0.0 && all(lessThan(abs(instanceMatrix[3].xz - uClearing.xy), uClearing.zw))) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      #endif`).replace('#include <begin_vertex>', `
      vLens = vec4(0.0);
      #ifdef USE_INSTANCING
      if (uLensOn > 0.0) vLens = lensAt(instanceMatrix[3].xz);
      #endif
      #include <begin_vertex>`);
    sh.fragmentShader = LENS_GLSL + 'varying vec4 vLens;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (uLensOn > 0.0) diffuseColor.rgb = throughLens(diffuseColor.rgb, vLens, 0.8, vec2(0.0), 0.0);');
  };
  material.customProgramCacheKey = () => `${key}|lens`;
  return material;
}
