// How the land looks through the year: how far down the snow lies, ice on the water, colors of leaves and grass, flowers. Only numbers that the shaders read,
// so a change of the season draws nothing anew: snow, ice and leaves come and go smoothly while the same triangles are drawn as always.
import * as THREE from 'three';
import { snowLine, iceReach, SNOW_FROM } from '../rules/seasons.js';

const INSIDE = -10; // degrees: when it is this cold or colder, townspeople stay inside
const FLICKER = [35, 41]; // degrees: above the first the air begins to flicker, from the second on it does so most
const TIME = 3.5; // seconds from one look to the next
export const DAYS = 24, ICE_EDGE = 1.25; // rounds of a year; how far off the land the water freezes (DEEP_SEA in the rules)
/** The look of every round of the year. line: how high the snow begins, 0 = where it lies in the middle of winter, 1 = the highest peak. */
const YEAR = { //  spring                       summer                       fall                          winter
  line:  Array(24).fill(0),  // from the heights in the rules, see lineOf
  ice:   [0, 0, 0, 0, 0, 0,               0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0,             1, 1, 1, 1, 1, 1],
  reach: Array.from({ length: 24 }, (_, day) => iceReach(day)),  // how far out the ice on the sea goes, 1 = to ICE_EDGE
  fall:  [0, 0, 0, 0, 0, 0,               0, 0, 0, 0, 0, .1,            .5, .8, 1, 1, 1, 1,           1, 1, 1, 1, 1, 1],
  bare:  [.45, .15, 0, 0, 0, 0,           0, 0, 0, 0, 0, 0,             0, 0, 0, .1, .25, .45,        .9, 1, 1, 1, 1, .9],
  fresh: [.6, .9, 1, 1, .9, .7,           .3, 0, 0, 0, 0, 0,            0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0],  // light spring green
  bloom: [.45, .8, 1, 1, 1, .9,           .35, .2, 0, 0, 0, 0,          0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0],  // the many flowers of spring
  rich:  [.7, 1, 1, 1, 1, 1,              1, 1, 1, 1, 1, 1,             1, .9, .8, .7, .6, .4,        0, 0, 0, 0, 0, 0],  // flowers of rich pastures
  corn:  [.45, .65, .85, 1, 1, 1,         1, 1, 1, 1, 1, 1,             1, 1, 1, 1, 1, 1,             0, 0, 0, 0, 0, 0],
  thirst:[0, 0, 0, 0, 0, 0,               0, .85, 1, 1, .85, 0,         0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0],  // in the heat corn withers and cows lie down
  dry:   [0, 0, 0, 0, 0, 0,               .3, .5, .6, .6, .6, .5,       .5, .6, .7, .8, .9, 1,        1, 1, 1, 1, 1, .8], // grass that is no longer green
  dark:  [0, 0, 0, 0, 0, 0,               0, 0, 0, 0, 0, 0,             0, 0, 0, 0, .05, .15,        .45, .8, 1, 1, .8, .45],  // less sun, so the lights of the houses show
  heat:  [0, 0, 0, 0, .1, .3,             .75, .9, 1, 1, .9, .7,        .2, 0, 0, 0, 0, 0,            0, 0, 0, 0, 0, 0],  // glaring light and haze, see air.js
  hot:   Array(24).fill(0),  // the air flickers: not by the round of the year but by the temperature, see setSeasonDay
  home:  Array(24).fill(0),  // townspeople stay inside: by the temperature too
  xmas:  [0, 0, 0, 0, 0, 0,               0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 1, 1],  // Christmas trees in the parks
  mist:  [.1, 0, 0, 0, 0, 0,              0, 0, 0, 0, 0, .1,            .7, .9, 1, 1, 1, .8,          .1, 0, 0, 0, 0, 0],  // low mist
  roof:  [0, 0, 0, 0, 0, 0,               0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0,             1, 1, 1, 1, 1, 1],
  flakes:[0, 0, 0, 0, 0, 0,               0, 0, 0, 0, 0, 0,             0, 0, 0, 0, 0, 0,             1, 1, 1, 1, 1, 1],
};
const KEYS = Object.keys(YEAR);
export const seasonUniforms = Object.fromEntries([...KEYS.map((k) => [`uS${k}`, { value: YEAR[k][3] }]), ['uSnowLow', { value: 0.04 }], ['uSnowTop', { value: 1 }],
  ['uTrack', { value: null }], ['uTrackAt', { value: new THREE.Vector3(0, 0, 1) }], ['uTrackNow', { value: new THREE.Vector2() }]]); // the track of an avalanche, see avalanche.js: picture, place (x, z, size), how far it has come (0 to 1) and how fresh it is
const U = (k) => seasonUniforms[`uS${k}`];
export const seasonNow = (k) => U(k).value;

const SNOW_AT = `/* how much snow lies at this height, 0 to 1 */
float snowAt(float y) { float line = uSnowLow + uSline * (uSnowTop - uSnowLow); return smoothstep(line, line + mix(0.035, 0.2, min(1.0, uSline * 4.0)), y); }
`;
export const SEASON_GLSL = `uniform float ${KEYS.map((k) => `uS${k}`).join(', ')}, uSnowLow, uSnowTop;\n${SNOW_AT}`;
/** For things that stand on the land: lies(y) says whether snow covers the ground at that height, 0 to 1. Not together with SEASON_GLSL. */
export const LIES_GLSL = `uniform float uSline, uSnowLow, uSnowTop;\n${SNOW_AT}float lies(float y) { return smoothstep(0.3, 0.7, snowAt(y)); }\n`;
/** The lowest ground that has any snow now. */
export const snowBegins = () => seasonUniforms.uSnowLow.value + U('line').value * (seasonUniforms.uSnowTop.value - seasonUniforms.uSnowLow.value);
const SNOW = 'vec3(0.80, 0.85, 0.92)';
export const TRACK_GLSL = 'uniform sampler2D uTrack; uniform vec3 uTrackAt; uniform vec2 uTrackNow;\n';
/** For the fragment shader of the land, after its color is known (uses vRise, perch: how level it is, nA, nB, kind, grain). */
export const SEASON_GROUND = /* glsl */ `{
  float lawn = kind.g + kind.r * 0.7, meadow = lawn * (1.0 - smoothstep(0.0, 0.2, abs(patchy) * uSfresh * 0.2)); float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  diffuseColor.rgb = mix(diffuseColor.rgb, lum * mix(vec3(1.45, 1.15, 0.42), vec3(1.5, 1.02, 0.5), uSfall), min(1.0, meadow * uSdry * (0.35 + 0.25 * uSfall + 0.25 * uSroof) * (0.8 + patchy)));
  diffuseColor.rgb = mix(diffuseColor.rgb, lum * vec3(0.72, 1.45, 0.22), meadow * uSfresh * 0.4);
  float leaves = kind.r * uSfall * (1.0 - uSbare * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.24, 0.1, 0.025), vec3(0.42, 0.2, 0.03), nB.r), leaves * smoothstep(0.42, 0.62, nA.g * 0.5 + nB.g * 0.5) * 0.7);
  float flat0 = 1.0 - perch, deep = 1.0 - min(1.0, uSline * 5.0), snow = snowAt(vRise.x + (patchy * 0.16 + (nB.r - 0.5) * 0.12 + grain * 0.05) * (1.0 - 0.6 * deep)) * (1.0 - smoothstep(mix(0.36, 0.5, deep), mix(0.6, 0.82, deep), flat0 + grain * 0.12)) * (1.0 - face * 0.85);
  float heap = 0.0, slid = 0.0; if (uTrackNow.y > 0.0) { vec2 tq = (vW - uTrackAt.xy) / uTrackAt.z; if (tq.x > 0.0 && tq.y > 0.0 && tq.x < 1.0 && tq.y < 1.0) { // an avalanche came down here: hard, scraped snow, rock showing through, and heaps at the end
    vec4 tr = texture2D(uTrack, tq + (nB.rg - 0.5) * 0.02); float by = smoothstep(0.0, 0.03, uTrackNow.x - tr.r) * uTrackNow.y; heap = smoothstep(0.15, 0.75, tr.g + (nB.g - 0.5) * 0.5) * by; slid = smoothstep(0.12, 0.9, tr.b + (nB.r - 0.5) * 0.35) * by * (1.0 - heap);
    snow = max(snow * (1.0 - slid * 0.38 * smoothstep(0.42, 0.62, nB.r * 0.6 + nA.g * 0.4)), heap * 0.95); } }
  float drift = 0.93 + 0.09 * nA.b + (nB.r - 0.5) * 0.1; drift *= 1.0 - 0.13 * slid + heap * (nB.g - 0.42) * 0.9; diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW} * drift, snow * (0.965 - 0.22 * deep * (1.0 - smoothstep(0.32, 0.52, vRise.x)) * smoothstep(0.5, 0.8, nB.g + kind.r * 0.12)));
  snowed = snow;
}`;

/** Snow on whatever looks up: roofs, roads, fences, but only where snow lies on the ground they stand on. much: how white it gets. Call it last, on a material of three.js that takes light. */
export function snowy(material, much = 0.92, patchy = false) { // patchy: the ground shows through here and there
  const before = material.onBeforeCompile, key = Object.hasOwn(material, 'customProgramCacheKey') ? material.customProgramCacheKey() : 'std';
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r); Object.assign(sh.uniforms, seasonUniforms);
    sh.vertexShader = LIES_GLSL + 'varying float vSnowy; varying vec2 vSnowAt;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vSnowAt = transformed.xz; vSnowy = 0.0; float stands = transformed.y;
      #ifdef USE_INSTANCING
        stands = instanceMatrix[3].y;
      #endif
      float deep = ${patchy ? 'snowAt' : 'lies'}(stands); if (deep > 0.0) { vec3 sn = objectNormal;
      #ifdef USE_INSTANCING
        sn = mat3(instanceMatrix) * sn;
      #endif
      vSnowy = smoothstep(0.3, 0.62, normalize(sn).y) * ${much.toFixed(2)} * deep; }`);
    sh.fragmentShader = `varying float vSnowy; varying vec2 vSnowAt; float lumps(vec2 p) { return sin(p.x * 5.1 + sin(p.y * 7.3) * 1.3) * sin(p.y * 6.2 + sin(p.x * 9.1) * 1.1) + 0.5 * sin(p.x * 23.0 + sin(p.y * 19.0)) * sin(p.y * 27.0); }\n` + sh.fragmentShader.replace('#include <specularmap_fragment>', `diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, vSnowy${patchy ? ' * smoothstep(-0.75, 0.35, lumps(vSnowAt))' : ''});\n#include <specularmap_fragment>`);
  };
  material.customProgramCacheKey = () => `${key}|snowy${much}${patchy}`; return material;
}

/** Trees, bushes and flowers through the year. kind: 'conifer' (green all year), 'leaves' (brown in fall, thin in winter), 'flower', 'bloom' (only in spring), 'corn', 'rock'. */
export function seasonPlant(material, kind) {
  const before = material.onBeforeCompile, key = () => (Object.hasOwn(material, 'customProgramCacheKey') ? inner.call(material) : 'std'), inner = material.customProgramCacheKey;
  const grows = { flower: 'uSrich', bloom: 'uSbloom', corn: 'uScorn' }[kind], leaf = kind === 'leaves', k0 = key();
  material.onBeforeCompile = (sh, r) => {
    before?.call(material, sh, r); Object.assign(sh.uniforms, seasonUniforms);
    const wilts = kind === 'corn' ? 'varying float vWilt, vDice;\n' : ''; // stalk (see cornModel): how far from its stalk a point is, and a number of the stalk's own
    sh.vertexShader = `${wilts && `attribute vec3 stalk; ${wilts}`}${SEASON_GLSL} varying float vWhite; varying vec3 vFallen;\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${kind === 'corn' ? 'float up = max(uScorn, uSroof * 0.75) * (1.0 - step(0.5, snowAt(instanceMatrix[3].y))); transformed.y *= up; vWilt = 0.0; if (uSthirst > 0.0) { float w = uSthirst * (0.65 + 0.35 * stalk.z), r2 = dot(stalk.xy, stalk.xy), tall = transformed.y; vWilt = uSthirst * (0.72 + 0.28 * stalk.z); vDice = stalk.z; transformed.y = tall * (1.0 - 0.2 * w) - w * min(tall * 0.6, r2 * 6.5); transformed.xz += -stalk.xy * 0.15 * w + vec2(cos(stalk.z * 40.0), sin(stalk.z * 40.0)) * tall * tall * 0.5 * w; }' : grows ? `transformed *= ${grows};` : ''}`).replace('#include <project_vertex>', `#include <project_vertex>
      vWhite = 0.0; vFallen = vec3(1.0);
      #ifdef USE_INSTANCING
        vec3 foot = instanceMatrix[3].xyz; float dice = fract(sin(dot(foot.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vWhite = snowAt(foot.y + (dice - 0.5) * 0.05) * smoothstep(${kind === 'conifer' ? '0.15, 0.95' : '-0.1, 0.85'}, normalize(objectNormal).y + (position.y - 0.5) * 0.35) * ${leaf ? '0.8' : kind === 'conifer' ? '0.78' : '0.9'} * (1.0 + 0.24 * smoothstep(0.3, 0.55, foot.y)); // high up more snow lies on them
        vFallen = dice < 0.4 ? vec3(1.75, 0.74, 0.16) : dice < 0.72 ? vec3(1.3, 0.5, 0.16) : dice < 0.88 ? vec3(2.0, 1.15, 0.2) : vec3(1.5, 0.3, 0.12); // orange brown, brown, gold, red
      #endif
      ${grows && kind !== 'corn' ? `if (${grows} < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);` : kind === 'corn' ? 'if (up < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);' : ''}`);
    sh.fragmentShader = `${wilts}${SEASON_GLSL} varying float vWhite; varying vec3 vFallen;\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${leaf ? `bool card = vMapUv.y < 0.97; if (card || diffuseColor.g > diffuseColor.r * 1.1) { /* leaves up close, and the green of the simple trees far away; not the trunks */ float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        if (card && uSbare > 0.0) { vec2 q = floor(vMapUv * 26.0); if (fract(sin(dot(q, vec2(41.3, 17.7))) * 9137.3) < uSbare * 0.5) discard; }
        diffuseColor.rgb = mix(diffuseColor.rgb, lum * mix(vFallen, vec3(1.0, 0.72, 0.45), uSbare * 0.75), uSfall); diffuseColor.rgb = mix(diffuseColor.rgb, lum * vec3(0.85, 1.42, 0.3), uSfresh * 0.45); }` : ''}
      ${kind === 'corn' ? 'diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vec3(1.6, 1.15, 0.5), uSroof * 0.7); if (vWilt > 0.0) { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); lum *= 1.0 - 0.45 * smoothstep(0.25, 0.6, lum); diffuseColor.rgb = mix(diffuseColor.rgb, lum * mix(vec3(1.75, 0.92, 0.28), vec3(1.15, 0.52, 0.17), fract(vDice * 7.0)), vWilt); }' : ''}
      diffuseColor.rgb = mix(diffuseColor.rgb, ${SNOW}, vWhite);`);
  };
  material.customProgramCacheKey = () => `${inner ? inner.call(material) : k0}|season-${kind}`; return material;
}

/** Ice on the water, for the shader of the sea: icy = 0 water … 1 ice. Cracks into plates, that drift apart where it ends. */
export const ICE_GLSL = /* glsl */ `
vec2 icePoint(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float icePlates(vec2 p) { vec2 c = floor(p), f = p - c; float a = 9.0, b = 9.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(i, j), o = g + icePoint(c + g) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
/* rgb and how much of it is ice; left: how far this place is inside the edge of the ice */
vec4 iceColor(vec2 w, float left, sampler2D noise) {
  vec4 a = texture2D(noise, w * 0.31), b = texture2D(noise, w * 1.9), c = texture2D(noise, w * 7.0);
  float loose = 1.0 - smoothstep(0.02, 0.34, left), d = icePlates(w * 2.1 + (a.ba - 0.5) * 0.9 + (b.rg - 0.5) * 0.22), gap = loose * loose * 0.6, e = fwidth(w.x) * 2.5;
  float plate = smoothstep(gap - 0.02 - e, gap + 0.02 + e, d), crack = (1.0 - smoothstep(0.0, 0.028 + e, d)) * (1.0 - loose) / (1.0 + e * 14.0), rim = (1.0 - smoothstep(gap, gap + 0.09, d)) * loose;
  float fine = (1.0 - smoothstep(0.0, 0.05, abs(b.r - 0.5))) * smoothstep(0.45, 0.7, a.g), snow = smoothstep(0.46, 0.64, a.r * 0.62 + b.g * 0.25 + c.r * 0.13);
  vec3 ice = mix(vec3(0.17, 0.42, 0.52), vec3(0.40, 0.62, 0.70), smoothstep(0.3, 0.7, b.r * 0.6 + c.g * 0.4)); ice = mix(ice, vec3(0.62, 0.78, 0.84), fine * 0.6);
  ice = mix(ice, vec3(0.62, 0.73, 0.82) * (0.92 + 0.14 * c.r), snow * 0.72); ice = mix(ice, vec3(0.10, 0.30, 0.40), crack * 0.55); ice = mix(ice, vec3(0.78, 0.86, 0.9), rim * 0.7);
  return vec4(ice, plate * smoothstep(-0.02, 0.03, left));
}
`;

let from = null, to = null, at = 1;
const set = (look) => { for (const k of KEYS) U(k).value = look[k]; };
/** uSline for this round: the middle of the soft edge of the snow (see snowAt) lies where the rules say. */
function lineOf(day) {
  const low = seasonUniforms.uSnowLow.value, high = seasonUniforms.uSnowTop.value - low, u = (SNOW_FROM[day] - low - 0.0175) / (high + 0.33);
  return Math.max(0, u > 0.25 ? (SNOW_FROM[day] - low - 0.1) / high : u);
}
/** Heights of this map: the snow of winter leaves out the low land. */
export function seasonLand(map, R) {
  let top = 0; for (const h of R.height) if (h > top) top = h;
  seasonUniforms.uSnowLow.value = snowLine(map) - 0.016; // (in the middle of its soft edge)
  seasonUniforms.uSnowTop.value = Math.max(0.4, R.up ? Math.min(top, 1.35) : top); // (mountains on a plateau rise higher, but the snow comes no later for it)
  if (to) { to.line = lineOf(to.day); if (at >= 1) U('line').value = to.line; }
}
/** day: round of the year, 0 … 23. temp: degrees. atOnce: without the change in between. True if anything changes. */
export function setSeasonDay(day, atOnce = false, temp = 0) {
  const look = Object.fromEntries(KEYS.map((k) => [k, YEAR[k][day]])); look.line = lineOf(day); look.hot = temp > FLICKER[0] ? Math.min(1, 0.4 + 0.6 * (temp - FLICKER[0]) / (FLICKER[1] - FLICKER[0])) : 0; look.home = temp <= INSIDE ? 1 : 0; if (to?.day === day && to.hot === look.hot && to.home === look.home && !atOnce) return false;
  if (atOnce || !to) { to = { ...look, day }; at = 1; set(look); return true; }
  from = Object.fromEntries(KEYS.map((k) => [k, U(k).value])); to = { ...look, day }; at = 0; return true;
}
/** Is the water near the land ice, or about to be? (What moves on it must not wait until the change has been seen.) */
export const icy = () => (to?.ice ?? 0) > 0.5;
/** How far off the land the ice goes, or will in a moment. */
export const iceEdge = () => (to?.reach ?? 0) * ICE_EDGE;
/** True while the look changes. */
export function updateSeason(dt) {
  if (at >= 1) return false; at = Math.min(1, at + dt / TIME); const e = at * at * (3 - 2 * at); for (const k of KEYS) U(k).value = from[k] + (to[k] - from[k]) * e; return true;
}
