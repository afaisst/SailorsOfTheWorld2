// The land: one smooth surface for the whole map.
//
// Efficiency: the surface is cut into square chunks (skipped when off screen,
// pure sea has none). All share one material and one index list. Colours are
// painted once into a texture; the shader only adds close-up detail (grain,
// rock) weighted by terrain type, so blends cost nothing extra.

import * as THREE from 'three';
import { mulberry32, createNoise2D, fbm, clamp, smoothstep } from '../core/noise.js';
import { SUB } from '../map/relief.js';
import { FOREST, PASTURE, FIELD, HILLS, MOUNTAINS } from '../map/mapData.js';
import { noiseTexture, mapTexture } from './shared.js';
import { misty } from './air.js';
import { fogUniforms, FOG_GLSL, FOG_FLATTEN } from './fog.js';
import { burnUniforms, BURN_GLSL, BURN_GROUND } from './burnt.js';
import { lushUniforms, LUSH_GLSL, LUSH_GROUND } from './lush.js';
import { lensUniforms, LENS_GLSL } from './lens.js';
import { seasonUniforms, SEASON_GLSL, SEASON_GROUND, TRACK_GLSL } from './season.js';
import { STONE, STONE_VARS, STONE_WET, STONE_RELIEF } from './stone.js';
import { createPeaks, CRAG } from './peaks.js';
import { cliffWalls, leaning, FLATTEN_FAR, DRAW_BACK } from './cliffWalls.js';

export const CHUNK = 24; // cells per chunk side
const V = CHUNK * SUB + 1;

const indexLists = {};
function indexList(stride) { // every stride-th point: coarser surface for far away
  if (indexLists[stride]) return indexLists[stride];
  const a = [];
  for (let j = 0; j < V - 1; j += stride) for (let i = 0; i < V - 1; i += stride) {
    const p = j * V + i, q = p + stride, r = p + stride * V, s = r + stride;
    a.push(p, r, q, q, r, s);
  }
  return (indexLists[stride] = new THREE.BufferAttribute(new Uint16Array(a), 1));
}

const rgb = (hex) => { const c = parseInt(hex.slice(1), 16); return [c >> 16, (c >> 8) & 255, c & 255]; };
const P = Object.fromEntries(Object.entries({
  moss: '#3f5a26', mossDeep: '#2c431d', litter: '#54452a',
  grass: '#6f8f3c', grassLush: '#587c31', grassDry: '#94994f',
  clay: '#b0774a', clayDark: '#8d5735', clayGrass: '#8a8a48',
  rock: '#8f8779', rockDark: '#5b554d', rockWarm: '#9c8a73', scree: '#aaa192', alpine: '#6c7a3e',
  richMoss: '#35611f', richGrass: '#4f9a2c', richClay: '#c4552b', richRock: '#7f97a8',
  farm: '#8f9145', farmDry: '#b3a45c', loam: '#93794a', richLoam: '#6d6430',
  sand: '#e2cf9f', gravel: '#a3936f', bed: '#4c5a4a', sandWet: '#b59f73', seabed: '#8a8a66',
}).map(([k, v]) => [k, rgb(v)]));
function paint(map, R) {
  const { n, step, height, shore, weight, fertile, wear, deposit } = R, N = n * n;
  const rand = mulberry32(map.seed * 17 + 3), n1 = createNoise2D(rand), n2 = createNoise2D(rand);
  const color = new Uint8Array(N * 4), kinds = new Uint8Array(N * 4), c = [0, 0, 0];
  const mix = (to, t) => { if (t <= 0) return; if (t > 1) t = 1; c[0] += (to[0] - c[0]) * t; c[1] += (to[1] - c[1]) * t; c[2] += (to[2] - c[2]) * t; };
  const set = (from) => { c[0] = from[0]; c[1] = from[1]; c[2] = from[2]; };
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const s = shore[k], o = k * 4;
    if (s < -0.7) { color[o] = P.seabed[0]; color[o + 1] = P.seabed[1]; color[o + 2] = P.seabed[2]; continue; }
    const x = i * step, z = j * step, up = R.up ? R.up[k] : 0, y = height[k] - up;
    const rich = fertile[k], a = fbm(n1, x * 1.3, z * 1.3, 3), b = n2(x * 5, z * 5), sum = [0, 0, 0];
    const add = (w) => { sum[0] += c[0] * w; sum[1] += c[1] * w; sum[2] += c[2] * w; };
    let w = weight[FOREST][k];
    if (w > 0.004) { set(P.mossDeep); mix(P.moss, 0.5 + a * 1.2); mix(P.litter, b * 0.7); mix(P.richMoss, rich * 0.6); add(w); }
    w = weight[PASTURE][k];
    if (w > 0.004) { set(P.grass); mix(P.grassLush, 0.4 + a * 1.5); mix(P.grassDry, b * 0.5 + a * 0.5); mix(P.richGrass, rich * 0.7); add(w); }
    w = weight[FIELD][k]; // open farmland: dry, short grass over loam, the richer the darker; crops only grow where a farmer has a field
    if (w > 0.004) { set(P.farm); mix(P.loam, 0.22 + b * 0.35 + a * 0.55); mix(P.farmDry, 0.25 - a * 0.7); mix(P.richLoam, rich * 0.6); add(w); }
    w = weight[HILLS][k];
    if (w > 0.004) { set(P.clay); mix(P.clayDark, 0.3 + b * 0.6); mix(P.clayGrass, 0.35 + a * 1.6); mix(P.richClay, rich * 0.65); add(w); }
    w = weight[MOUNTAINS][k];
    if (w > 0.004) {
      const kk = i > 0 && j > 0 && i < n - 1 && j < n - 1, gx = kk ? (height[k + 1] - height[k - 1]) / 2 / step : 0, gz = kk ? (height[k + n] - height[k - n]) / 2 / step : 0;
      const slope = 1 - 1 / Math.sqrt(1 + gx * gx + gz * gz), gully = wear ? clamp(wear[k] * 3, 0, 1) : 0, fan = deposit ? clamp(deposit[k] * 3, 0, 1) : 0;
      set(P.rock); mix(P.rockDark, slope * 0.8 + b * 0.25); mix(P.rockWarm, a * 0.9); mix(P.rockDark, gully * 0.45); mix(P.scree, fan * (1 - smoothstep(0.2, 0.5, slope)) * 0.7);
      mix(P.richRock, rich * 0.55);
      mix(P.alpine, (1 - smoothstep(0.26, 0.5, y + b * 0.06 + a * 0.1)) * (1 - smoothstep(0.2, 0.42, slope)) * 0.9);
      add(w);
    }
    c[0] = sum[0]; c[1] = sum[1]; c[2] = sum[2];
    if (up > 0.02 && i > 0 && j > 0 && i < n - 1 && j < n - 1) { // plateaus: cooler, shorter grass on top, bare rock where the sides are steep
      const gx = (height[k + 1] - height[k - 1]) / 2 / step, gz = (height[k + n] - height[k - n]) / 2 / step, g = Math.sqrt(gx * gx + gz * gz) + b * 0.12 + a * 0.25, low = 1 - weight[MOUNTAINS][k];
      mix(P.alpine, smoothstep(0.2, 0.45, up) * (0.3 + a * 0.35) * low); mix(P.clayGrass, smoothstep(0.42, 0.62, g) * 0.5 * low); mix(P.rock, smoothstep(0.62, 0.85, g) * 0.8 * low); mix(P.rockDark, smoothstep(0.8, 1.1, g) * 0.4 * low);
    }
    const bank = R.bank ?? R.river; if (bank && bank[k] < 0.3) { // green banks, wet gravel at the edge and in the bed
      const e = bank[k] + b * 0.012, low = 1 - weight[MOUNTAINS][k]; mix(P.richGrass, (1 - smoothstep(0.03, 0.24, e)) * 0.6 * low); mix(P.gravel, (1 - smoothstep(0.004, 0.03, e)) * 0.75); mix(P.bed, 1 - smoothstep(-0.012, 0.006, e));
    }
    // beach
    const q = R.cliff ? smoothstep(0.1, 0.4, R.cliff[k]) * (1 - smoothstep(0.17, 0.27, s)) : 0, beach = (1 - smoothstep(0.07, 0.17, s + a * 0.09)) * (1 - q); // (no sand at a cliff)
    mix(P.sand, beach); mix(P.sandWet, (1 - smoothstep(0, 0.045, s)) * (1 - q)); mix(P.seabed, smoothstep(0.02, 0.35, -s) * (height[k] > 0 ? 1 - q : 1));
    if (R.river && R.river[k] < 0.2 && s > 0.02) mix(P.richGrass, (1 - smoothstep(0.05, 0.17, R.river[k] + b * 0.05)) * smoothstep(0.012, 0.03, R.river[k]) * smoothstep(0.02, 0.06, s) * 0.65 * (1 - weight[MOUNTAINS][k])); // reeds in the delta
    color[o] = c[0]; color[o + 1] = c[1]; color[o + 2] = c[2]; color[o + 3] = 255;
    const m = 255 * (1 - beach);
    kinds[o] = weight[FOREST][k] * m; kinds[o + 1] = weight[PASTURE][k] * m; kinds[o + 2] = q * (1 - smoothstep(0.03 + a * 0.03, 0.1 + a * 0.04, s)) * 255; kinds[o + 3] = (weight[MOUNTAINS][k] + weight[HILLS][k] * 0.35) * m;
  }
  return { color: mapTexture(color, n, { srgb: true }), kinds: mapTexture(kinds, n) };
}

function landMaterial(tex, R, wall = false, high = false) { // wall: for the close-up shape of the cliffs, which says itself what is bare rock; high: for the mountains, see peaks.js
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' }), crag = high && ' attribute vec4 crag; varying vec4 vCrag;';
  const size = (R.n - 1) * R.step;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uColor = { value: tex.color }; sh.uniforms.uKinds = { value: tex.kinds }; sh.uniforms.uNoise = { value: noiseTexture() };
    Object.assign(sh.uniforms, lensUniforms, fogUniforms, burnUniforms, lushUniforms, seasonUniforms);
    sh.uniforms.uMap = { value: new THREE.Vector4(R.x0, R.z0, size * R.n / (R.n - 1), 0.5 / R.n) };
    sh.vertexShader = `${crag || ''} varying vec2 vW; varying vec2 vRise; varying vec3 vN;${high ? '' : wall ? ' attribute vec4 rough;' : ' attribute vec4 lean;'} varying vec2 vRough;\n${FOG_GLSL}` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n
#ifdef USE_INSTANCING
vW = (instanceMatrix * vec4(position, 1.0)).xz; // rock around a mine: painted like the land it lies on
#else
vW = position.xz; ${FOG_FLATTEN}
#endif
vRise = vec2(position.y, normal.y);
#ifdef USE_INSTANCING
vRise.x = (instanceMatrix * vec4(position, 1.0)).y;
#endif
 vN = normal;${high ? ' vRough = vec2(0.9, 0.0); vCrag = crag;' : wall ? ' vRough = vec2(mix(rough.x, 0.9, smoothstep(1.7, 3.0, distance(cameraPosition, transformed))), rough.y); ' + FLATTEN_FAR : ' vRough = vec2(0.9, 0.0);\n#ifndef USE_INSTANCING\nvRough.y = lean.z; ' + DRAW_BACK + '\n#endif'}
`);
    sh.fragmentShader = `${high ? 'varying vec4 vCrag;' : 'const vec4 vCrag = vec4(0.5, 0.2, 0.0, 0.0);'} varying vec2 vW; varying vec2 vRise; varying vec3 vN; varying vec2 vRough;
      uniform sampler2D uColor, uKinds, uNoise; uniform vec4 uMap;
    ${LENS_GLSL}${FOG_GLSL}${BURN_GLSL}${LUSH_GLSL}${SEASON_GLSL}${TRACK_GLSL}` + sh.fragmentShader
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.74, 0.78, 0.82), smoothstep(0.08, 0.42, cloudAt(vW)));\n#include <tonemapping_fragment>')
      .replace('#include <color_fragment>', /* glsl */ `
        vec4 nA = texture2D(uNoise, vW * 0.9), nB = texture2D(uNoise, vW * 3.7);
        // ragged edges: look the colour up a little to the side, by noise
        vec2 uv = (vW - uMap.xy + (vec2(nB.r, nA.g) + nA.rg - 1.0) * 0.06) / uMap.z + uMap.w;
        vec4 base = texture2D(uColor, uv), kind = texture2D(uKinds, uv);
        float grain = nB.g - 0.5, patchy = nA.r - 0.5;
        vec3 col = base.rgb * (1.0 + grain * (0.35 + kind.r * 0.5) + patchy * 0.3);
        float face = 0.0; vec3 rn = vec3(0.0, 1.0, 0.0), sp = vec3(vW.x, vRise.x, vW.y); ${STONE_VARS}
        ${R.peaks ? CRAG : 'vec3 crg = vec3(0.0); float perch = vRise.y, craggy = 0.0;'}
        #ifndef USE_INSTANCING
        if (vRough.y > 0.01) { // the face of a cliff: bare rock, as in the sea; turf hangs over the edge
          rn = normalize(vN); float open = vRough.x;${STONE}
          ${STONE_WET('vRise.x')}
          face = smoothstep(0.3, 0.55, vRough.y + (nB.r - 0.5) * 0.45 + (nA.g - 0.5) * 0.35); // the same from near and far
          col = mix(col, stone, face);
        }
        #endif
        diffuseColor.rgb *= col; float snowed = 0.0;
        ${LUSH_GROUND}
        ${BURN_GROUND}
        ${SEASON_GROUND}
        if (uLensOn > 0.0) diffuseColor.rgb = throughLens(diffuseColor.rgb, lensAt(vW), 0.88, vW, vRise.x);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        vec2 slope = (nB.ba - 0.5) * (0.25 + kind.a * 0.9 + kind.r * 0.3) + (nA.ba - 0.5) * (0.3 + kind.a * 0.9); slope *= 1.0 - 0.6 * snowed;
        normal = normalize(normal - (viewMatrix * vec4(mix(vec3(slope.x, 0.0, slope.y), ${STONE_RELIEF}, face) * (1.0 - 0.7 * craggy) + crg * (1.0 - face) * (1.0 - 0.6 * snowed), 0.0)).xyz);
      `);
  };
  mat.customProgramCacheKey = () => (high ? 'landhigh' : wall ? 'landwall' : 'land') + (R.peaks ? '' : '0');
  return misty(mat);
}

/** Shadows of the land: hidden mountains cast none. */
function shadowMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, fogUniforms); sh.vertexShader = FOG_GLSL + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${FOG_FLATTEN}`); };
  return m;
}

export function createTerrain(map, R) {
  const group = new THREE.Group(), { n, step, height, shore } = R, per = CHUNK * SUB, chunks = [];
  const lean = leaning(R), tex = paint(map, R), mat = landMaterial(tex, R), depth = shadowMaterial(), peaks = R.peaks ? createPeaks(map, R, landMaterial(tex, R, false, true), depth) : null; if (peaks) group.add(peaks.group);
  /** The squares of a chunk that the mountains (peaks.js) draw themselves are left out. */
  const holes = (cx, cz, stride) => { const a = []; for (let j = 0; j < V - 1; j += stride) for (let i = 0; i < V - 1; i += stride) { if (peaks.covers(cx * per + i, cz * per + j)) continue; const p = j * V + i, q = p + stride, r = p + stride * V, s = r + stride; a.push(p, r, q, q, r, s); } return new THREE.BufferAttribute(new Uint16Array(a), 1); };
  for (let cz = 0; cz * per < n - 1; cz++) for (let cx = 0; cx * per < n - 1; cx++) {
    const pos = new Float32Array(V * V * 3), nor = new Int8Array(V * V * 4);
    let near = -9, lo = 9, hi = -9, face = null;
    for (let j = 0, v = 0; j < V; j++) for (let i = 0; i < V; i++, v++) {
      const gx = cx * per + i, gz = cz * per + j, k = gz * n + gx, y = height[k];
      const l = gx ? height[k - 1] : y, r = gx < n - 1 ? height[k + 1] : y, u = gz ? height[k - n] : y, d = gz < n - 1 ? height[k + n] : y;
      const nx = (l - r) / 2 / step, nz = (u - d) / 2 / step, q = 127 / Math.sqrt(nx * nx + nz * nz + 1);
      pos[v * 3] = R.x0 + gx * step; pos[v * 3 + 1] = y; pos[v * 3 + 2] = R.z0 + gz * step;
      nor[v * 4] = nx * q; nor[v * 4 + 1] = q; nor[v * 4 + 2] = nz * q;
      const s = lean.at(k); if (s) { if (!face) { face = new Int8Array(V * V * 4); for (let q = 3; q < face.length; q += 4) face[q] = 127; } pos[v * 3] += s.x; pos[v * 3 + 2] += s.z; face.set(lean.bytes(k), v * 4); nor[v * 4] = s.normal.x * 127; nor[v * 4 + 1] = s.normal.y * 127; nor[v * 4 + 2] = s.normal.z * 127; }
      if (shore[k] > near) near = shore[k]; if (y < lo) lo = y; if (y > hi) hi = y;
    }
    if (near < -0.1) continue; // only sea
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    if (face) g.setAttribute('lean', new THREE.BufferAttribute(face, 4, true));
    let own = null; if (peaks) for (let j = 0; j < per && !own; j += 2) for (let i = 0; i < per; i += 2) if (peaks.covers(cx * per + i, cz * per + j)) { own = {}; break; }
    g.setIndex(own ? (own[1] = holes(cx, cz, 1)) : indexList(1));
    const x = R.x0 + (cx + 0.5) * per * step, z = R.z0 + (cz + 0.5) * per * step;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (lo + hi) / 2, z), Math.hypot(per * step * 0.7072, (hi - lo) / 2));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = hi > 0.3; m.customDepthMaterial = depth; m.matrixAutoUpdate = false;
    group.add(m); chunks.push({ x, z, mesh: m, cx, cz, own });
  }
  const walls = R.cliff ? cliffWalls(map, R, landMaterial(tex, R, true), lean) : null; if (walls) group.add(walls.group);
  let stride = 1;
  const seen = new THREE.Color();
  return {
    group, chunks, peaks, material: mat,
    /** Colour of the ground at a point, for things that should blend in. */
    colorAt(x, z) { const { data } = tex.color.image, i = clamp(Math.round((x - R.x0) / step), 0, n - 1), j = clamp(Math.round((z - R.z0) / step), 0, n - 1), o = (j * n + i) * 4; return seen.setRGB(data[o] / 255, data[o + 1] / 255, data[o + 2] / 255, THREE.SRGBColorSpace); },
    /** 1 = full detail, 2 = a quarter of the triangles. Same for all chunks, so there are never gaps. */
    setStride(s) { if (s === stride) return; stride = s; for (const c of chunks) c.mesh.geometry.setIndex(c.own ? (c.own[s] ??= holes(c.cx, c.cz, s)) : indexList(s)); },
    /** The cliffs get their ledges and clefts when the camera comes close. */
    look(camera) { walls?.look(camera); peaks?.look(camera); },
    dispose() { walls?.dispose(); peaks?.dispose(); for (const c of chunks) c.mesh.geometry.dispose(); mat.dispose(); depth.dispose(); tex.color.dispose(); tex.kinds.dispose(); },
  };
}
