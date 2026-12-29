// Tornados on the sea: a twisting funnel under a dark cloud, spray at its foot, and on the water a warning that shows where it goes next.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';
import { windUniforms } from './wind.js';
import { noiseTexture } from './shared.js';

const REACH = 0.5; // ships this close to its way sink (TORNADO_REACH in the rules)
const HIGH = 0.72, TRAVEL = 2.6, FADE = 1.2; // height in map units; seconds to the next place; seconds to appear or fade
const SWAY = /* glsl */ `${FOG_GLSL} uniform float uTime, uAmt, uId; uniform vec2 uAt;
  vec2 sway(float y) { float k = uTime * 1.3 + uId * 2.4; return uAt + vec2(sin(k), cos(k * 0.8)) * 0.02 + vec2(sin(k * 1.1 + y * 3.2), cos(k * 0.9 + y * 2.7)) * 0.055 * y; }\n`;
const END = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
let shapes = null;
function geometry() {
  if (shapes) return shapes;
  const funnel = new THREE.CylinderGeometry(1, 1, 1, 22, 16, true).translate(0, 0.5, 0), card = new THREE.PlaneGeometry(1, 1), rand = mulberry32(77), rnd = [];
  for (let i = 0; i < 20; i++) rnd.push(rand(), i / 20, rand(), 0); // cloud
  for (let i = 0; i < 26; i++) rnd.push(rand(), i / 26, rand(), 1); // spray
  for (let i = 0; i < 12; i++) rnd.push(rand(), i / 12, rand(), 2); // things carried up
  const puffs = new THREE.InstancedBufferGeometry(); puffs.index = card.index.clone(); puffs.setAttribute('position', card.attributes.position.clone()); puffs.setAttribute('rnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 4)); puffs.instanceCount = rnd.length / 4;
  return (shapes = { funnel, puffs, sheet: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) });
}

export function createTornados(map) {
  const { grid } = map, group = new THREE.Group(), all = new Map(); let known = null;
  const place = (cell) => [grid.centerX(cell), grid.centerZ(cell)];
  function build(id, at) {
    const G = geometry(), U = { uTime: windUniforms.uTime, uNoise: { value: noiseTexture() }, uAmt: { value: 0 }, uId: { value: (id * 0.618) % 1 * 6 }, uAt: { value: new THREE.Vector2(...at) }, uTo: { value: new THREE.Vector2(...at) }, uWarn: { value: 0 } };
    const funnel = new THREE.Mesh(G.funnel, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `${SWAY} varying vec2 vT; varying float vRim; void main() { vT = uv; float r = (0.022 + 0.032 * exp(-uv.y * 14.0) + 0.19 * pow(uv.y, 2.1)) * (0.35 + 0.65 * uAmt); vec2 s = sway(uv.y); vec4 mv = viewMatrix * vec4(s.x + position.x * r, uv.y * ${HIGH}, s.y + position.z * r, 1.0);
        vec3 n = mat3(viewMatrix) * vec3(position.x, 0.0, position.z); vRim = abs(dot(normalize(n), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; ${veilAt('uAt')} }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uAmt; varying vec2 vT; varying float vRim; void main() {
        float a = texture2D(uNoise, vec2(vT.x + vT.y * 0.9 + uTime * 0.85, vT.y * 0.22 - uTime * 0.05)).r, b = texture2D(uNoise, vec2(vT.x * 2.0 + vT.y * 1.9 + uTime * 1.5, vT.y * 0.5)).r, n = a * 0.6 + b * 0.4;
        vec3 col = mix(vec3(0.09, 0.105, 0.13), vec3(0.62, 0.67, 0.73), smoothstep(0.34, 0.66, n)); float al = (0.38 + 0.6 * smoothstep(0.35, 0.6, n)) * smoothstep(0.0, 0.45, vRim) * (1.0 - smoothstep(0.86, 1.0, vT.y) * 0.8) * uAmt;
        gl_FragColor = vec4(col, al);\n${END} }` }));
    const puffs = new THREE.Mesh(G.puffs, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      vertexShader: `${SWAY} attribute vec4 rnd; varying vec2 vQ; varying vec4 vC; varying float vS, vRole; void main() {
        float a = rnd.y * 6.2832, r, t, size; vec3 p; vS = rnd.x * 9.0 + rnd.z; vRole = rnd.w; float flash = (1.0 - step(0.05, fract(uTime * 0.27 + uId))) * step(0.0, sin(uTime * 90.0));
        if (rnd.w < 0.5) { a += uTime * 0.7; r = 0.05 + 0.23 * rnd.x; p = vec3(cos(a) * r, ${HIGH} + (rnd.z - 0.4) * 0.07, sin(a) * r); size = 0.2 + 0.12 * rnd.z; vC = vec4(vec3(0.12, 0.14, 0.18) + vec3(0.7, 0.8, 1.1) * flash, 0.75); p.xz += sway(1.0); }
        else if (rnd.w < 1.5) { t = fract(uTime * (0.7 + 0.4 * rnd.x) + rnd.z); a += uTime * 4.0; r = 0.05 + 0.1 * t; p = vec3(cos(a) * r, 0.012 + 0.06 * t * (2.0 - t * 1.6), sin(a) * r); size = 0.03 + 0.07 * t; vC = vec4(0.85, 0.92, 0.95, 0.75 * (1.0 - t)); p.xz += sway(0.0); }
        else { t = fract(uTime * 0.22 + rnd.z); a += uTime * 5.0; r = 0.05 + 0.2 * t * t; p = vec3(cos(a) * r, t * ${HIGH} * 0.9, sin(a) * r); size = 0.012 + 0.008 * rnd.x; vC = vec4(0.1, 0.07, 0.05, 1.0 - t); p.xz += sway(t); }
        vC.a *= uAmt; vec4 mv = viewMatrix * vec4(p, 1.0); mv.xy += position.xy * size; vQ = position.xy; gl_Position = projectionMatrix * mv; ${veilAt('uAt')} }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vQ; varying vec4 vC; varying float vS, vRole; void main() { float r = length(vQ) * 2.0, n = texture2D(uNoise, vQ * 0.3 + vS + uTime * 0.02).r - 0.5, a = 1.0 - smoothstep(vRole > 1.5 ? 0.7 : 0.35, 1.0, r + (vRole < 0.5 ? n * 1.3 * (1.0 - r * 0.4) : 0.0)); a *= 1.0 - smoothstep(0.88, 1.0, r);
        gl_FragColor = vec4(vC.rgb * (0.75 + 0.6 * (vQ.y + 0.5)), a * vC.a);\n${END} }` }));
    // the warning: arrows run along the way, and a dashed line surrounds all the water where ships are in danger (REACH from the way, as in the rules)
    const warn = new THREE.Mesh(G.sheet, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'uniform vec2 uAt, uTo; varying vec2 vP; varying float vL; void main() { vec2 d = uTo - uAt; vL = length(d); vec2 f = vL > 0.001 ? d / vL : vec2(0.0, 1.0), g = vec2(-f.y, f.x); vP = vec2((position.x + 0.5) * (vL + 1.2) - 0.6, position.z * 1.2); vec2 w = uAt + f * vP.x + g * vP.y; gl_Position = projectionMatrix * viewMatrix * vec4(w.x, 0.008, w.y, 1.0); }',
      fragmentShader: `uniform float uTime, uWarn; varying vec2 vP; varying float vL; void main() {
        float e = max(fwidth(vP.x), fwidth(vP.y)), v = abs(vP.y), run = fract((vP.x + v * 0.9) * 6.0 - uTime * 0.9), arrow = smoothstep(0.0, 0.08, run) * (1.0 - smoothstep(0.3, 0.38, run)) * (1.0 - smoothstep(0.05 - e, 0.05 + e, v)) * smoothstep(0.16, 0.24, vP.x) * (1.0 - smoothstep(vL - 0.26, vL - 0.2, vP.x));
        float u = clamp(vP.x, 0.0, vL), r = length(vP - vec2(u, 0.0)), beat = 0.5 + 0.5 * sin(uTime * 3.0); vec2 q = vP - vec2(vL, 0.0);
        float along = abs(vP.x - u) < 1e-5 ? (vP.y > 0.0 ? vP.x : -vP.x) : atan(vP.y, vP.x - u) * -${REACH}, dash = smoothstep(0.28, 0.34, abs(fract(along * 8.0) - 0.5) * 2.0);
        float inside = 1.0 - smoothstep(${REACH} - e, ${REACH} + e, r), line = (1.0 - smoothstep(0.006 + e * 0.6, 0.006 + e * 1.6, abs(r - ${REACH} + 0.01))) * dash;
        float cross = (1.0 - smoothstep(0.009 + e * 0.5, 0.009 + e * 1.5, min(abs(q.x + q.y), abs(q.x - q.y)) * 0.707)) * (1.0 - smoothstep(0.085, 0.09, length(q)));
        float a = max(max(arrow * 0.85, line * 0.9), max(inside * (0.07 + 0.06 * beat), cross * 0.9)) * uWarn * step(0.05, vL); if (a < 0.004) discard; gl_FragColor = vec4(0.95, 0.07, 0.015, a);\n${END} }` }));
    warn.renderOrder = 3; funnel.renderOrder = 5; puffs.renderOrder = 6; for (const m of [warn, funnel, puffs]) { m.frustumCulled = false; group.add(m); }
    return { U, parts: [warn, funnel, puffs], at: [...at], from: at, to: at, t: 1, gone: false };
  }
  return {
    group,
    /** list: [{ id, cell, next }]. New ones rise, missing ones die down, a changed cell means that it travels there. */
    set(list) {
      const now = JSON.stringify(list.map((t) => [t.id, t.cell, t.next])); if (now === known) return; const fresh = known === null; known = now; const stay = new Set(list.map((t) => t.id));
      for (const [id, t] of all) t.gone = !stay.has(id);
      for (const w of list) {
        let t = all.get(w.id); const to = place(w.cell); if (!t) { t = build(w.id, to); t.cell = w.cell; all.set(w.id, t); if (fresh) t.U.uAmt.value = t.U.uWarn.value = 1; }
        if (t.cell !== w.cell) { t.cell = w.cell; t.from = [...t.at]; t.to = to; t.t = 0; }
        t.next = w.next == null || w.next < 0 ? to : place(w.next); if (t.t >= 1) t.U.uTo.value.set(...t.next);
      }
    },
    update(dt) {
      for (const [id, t] of all) {
        const { uAmt, uWarn, uAt, uTo } = t.U; uAmt.value = Math.min(1, Math.max(0, uAmt.value + (t.gone ? -dt : dt) / FADE)); if (t.gone && uAmt.value <= 0) { for (const m of t.parts) { group.remove(m); m.material.dispose(); } all.delete(id); continue; }
        if (t.t < 1) { t.t = Math.min(1, t.t + dt / TRAVEL); const e = t.t * t.t * (3 - 2 * t.t); t.at = [t.from[0] + (t.to[0] - t.from[0]) * e, t.from[1] + (t.to[1] - t.from[1]) * e]; uAt.value.set(...t.at); uWarn.value = Math.max(0, uWarn.value - dt / 0.4); if (t.t >= 1) uTo.value.set(...t.next); }
        else uWarn.value = t.gone ? uAmt.value : Math.min(1, uWarn.value + dt / 0.6);
      }
    },
    dispose() { for (const t of all.values()) for (const m of t.parts) { group.remove(m); m.material.dispose(); } all.clear(); },
  };
}
