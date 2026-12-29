// Rich fishing waters: a lighter, glittering patch of sea with a school of fish going round in it and gulls circling above.
// All of it moves in the shaders; nothing is worked out per picture.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { gullModel } from './harborModels.js';
import { windUniforms } from './wind.js';
import { noiseTexture } from './shared.js';
import { hazy } from './haze.js';

const FISH = 26, GULLS = 4, TIME = 1.6; // TIME: seconds from one stock to the next
/** How full the water is: one point per cell, before / after the change. */
const STOCK_GLSL = 'uniform sampler2D uStock; uniform vec4 uStockMap; uniform float uStockMix; float stockAt(vec2 w) { vec2 s = texture2D(uStock, (w - uStockMap.xy) / uStockMap.zw).rg; return mix(s.r, s.g, uStockMix); }\n';
export function createFishGrounds(map) {
  const group = new THREE.Group(), uTime = windUniforms.uTime, all = map.fishGrounds ?? [], rand = mulberry32(map.seed * 3 + 1), none = { dispose() {}, group, show() {}, stock() {}, update() {} }; if (!all.length) return none;
  const { cols, rows, count, x0, z0, cell: C } = map.grid, px = new Uint8Array(count * 2).fill(255), tex = new THREE.DataTexture(px, cols, rows, THREE.RGFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const US = { uStock: { value: tex }, uStockMap: { value: new THREE.Vector4(x0, z0, cols * C, rows * C) }, uStockMix: { value: 1 } }; let low = new Set(), known = null, mix = 1;
  const patch = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), hazy(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime, uNoise: { value: noiseTexture() }, ...US },
    vertexShader: 'varying vec2 vP, vW; void main() { vP = position.xz; vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xz; gl_Position = projectionMatrix * modelViewMatrix * w; }',
    fragmentShader: STOCK_GLSL + /* glsl */ `varying vec2 vP, vW; uniform float uTime; uniform sampler2D uNoise;
      void main() {
        vec4 a = texture2D(uNoise, vW * 0.7 + uTime * 0.01), b = texture2D(uNoise, vW * 2.3 - uTime * vec2(0.03, 0.021)), c = texture2D(uNoise, vW * 2.9 + uTime * vec2(0.026, -0.03));
        float d = length(vP) + (a.r - 0.5) * 0.45, body = 1.0 - smoothstep(0.45, 0.98, d), glint = smoothstep(0.57, 0.7, b.g * 0.5 + c.g * 0.5 + (b.r - 0.5) * 0.3) * (1.0 - smoothstep(0.55, 0.9, d));
        float full = stockAt(vW); glint *= smoothstep(0.1, 0.8, full); // fished out: dull and still
        gl_FragColor = vec4(mix(mix(vec3(0.03, 0.13, 0.19), vec3(0.05, 0.42, 0.44), full), vec3(0.75, 0.95, 0.93), glint), body * mix(0.3, 0.42, full) + glint * 0.45);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })), all.length);
  // fish: flat dark shapes just under the surface; way = radius, phase, speed, height of the leap (most never leap)
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.5, -0.15, 0, 0.1, 0.15, 0, 0.1, -0.15, 0, 0.1, 0, 0, -0.32, 0.15, 0, 0.1, 0, 0, -0.25, -0.16, 0, -0.52, 0.16, 0, -0.52], 3));
  const swim = (geo, mat, count, pick) => { const g = geo.clone(), way = new Float32Array(count * all.length * 4), mid = new Float32Array(count * all.length * 2); all.forEach((f, k) => { for (let i = 0; i < count; i++) { way.set(pick(f, i), (k * count + i) * 4); mid.set([f.x, f.z], (k * count + i) * 2); } }); const n = new THREE.InstancedBufferGeometry(); n.setAttribute('position', g.attributes.position); if (g.attributes.color) n.setAttribute('color', g.attributes.color); n.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4)); n.setAttribute('mid', new THREE.InstancedBufferAttribute(mid, 2)); n.instanceCount = 0; const mesh = new THREE.Mesh(n, mat); mesh.frustumCulled = false; return { mesh, way, mid, count }; };
  const mat = (vertex, fragment, o = {}) => hazy(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime, ...US }, vertexShader: STOCK_GLSL + vertex, fragmentShader: `${fragment}\n`, ...o }));
  const fish = swim(body, mat(/* glsl */ `attribute vec4 way; attribute vec2 mid; uniform float uTime; varying float vUp;
      void main() {
        float a = way.y + uTime * way.z / way.x, r = way.x * (1.0 + 0.12 * sin(uTime * 0.6 + way.y * 3.0)), dir = sign(way.z); vec3 p = position * 0.052; p.x += sin(uTime * 7.0 + way.y * 9.0 + p.z * 60.0) * 0.004;
        float hop = fract(uTime * 0.11 + way.y * 1.7), t = hop / 0.07, up = way.w > 0.0 && t < 1.0 ? 4.0 * t * (1.0 - t) : 0.0; float lean = way.w > 0.0 && t < 1.0 ? (1.0 - 2.0 * t) : 0.0;
        p.y += p.z * lean * 1.2; vec2 f = vec2(-sin(a), cos(a)) * dir, q = mid + vec2(cos(a), sin(a)) * r + f * p.z + vec2(-f.y, f.x) * p.x; vUp = step(0.01, up);
        float here = smoothstep(0.0, 0.12, stockAt(mid) * 1.12 - fract(way.y * 7.31)); q = mix(mid + vec2(cos(a), sin(a)) * r, q, here); p.y *= here; // the emptier, the fewer
        gl_Position = projectionMatrix * viewMatrix * vec4(q.x, 0.006 + up * way.w + p.y, q.y, 1.0);
      }`, /* glsl */ `varying float vUp; void main() { gl_FragColor = vec4(mix(vec3(0.012, 0.09, 0.13), vec3(0.62, 0.72, 0.78), vUp), mix(0.62, 1.0, vUp));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { transparent: true, depthWrite: false }), FISH, (f, i) => [f.r * (0.16 + 0.6 * Math.sqrt(rand())), rand() * 6.28, (0.035 + rand() * 0.02) * (i % 5 ? 1 : -1), i % 5 === 1 ? 0.05 : 0]);
  const gulls = swim(gullModel(), mat(/* glsl */ `attribute vec4 way; attribute vec2 mid; attribute vec3 color; uniform float uTime; varying vec3 vC;
      void main() {
        float a = way.y + uTime * way.z / way.x, r = way.x * (1.0 + 0.25 * sin(uTime * 0.23 + way.y * 5.0)), dir = sign(way.z), beat = smoothstep(-0.2, 0.5, sin(uTime * 0.7 + way.y * 4.0)); vec3 p = position * 0.072;
        p.y += abs(position.x) * 0.04 * sin(uTime * 9.0 + way.y * 7.0) * beat + position.x * dir * 0.022; // beats its wings, glides, leans into the turn
        vec2 f = vec2(-sin(a), cos(a)) * dir, q = mid + vec2(cos(a), sin(a)) * r + f * p.z + vec2(-f.y, f.x) * p.x; vC = color; float here = smoothstep(0.0, 0.12, stockAt(mid) * 1.12 - fract(way.y * 7.31)); q = mix(mid + vec2(cos(a), sin(a)) * r, q, here); p.y *= here;
        gl_Position = projectionMatrix * viewMatrix * vec4(q.x, way.w + 0.04 * sin(uTime * 0.5 + way.y * 3.0) + p.y, q.y, 1.0);
      }`, /* glsl */ `varying vec3 vC; void main() { gl_FragColor = vec4(vC * 0.92, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`), GULLS, (f, i) => [f.r * (0.45 + rand() * 0.5), rand() * 6.28, (0.13 + rand() * 0.05) * (i % 2 ? 1 : -1), 0.2 + rand() * 0.16]);
  patch.frustumCulled = false; patch.renderOrder = 2; fish.mesh.renderOrder = 3; group.add(patch, fish.mesh, gulls.mesh);
  const m = new THREE.Matrix4();
  return {
    group,
    /** Only what is explored: open(x, z) → true. */
    show(open) {
      const seen = all.filter((f) => open(f.x, f.z)); seen.forEach((f, k) => patch.setMatrixAt(k, m.makeScale(f.r * 1.25, 1, f.r * 1.25).setPosition(f.x, 0.004, f.z))); patch.count = seen.length; patch.visible = seen.length > 0; patch.instanceMatrix.needsUpdate = true;
      for (const s of [fish, gulls]) { const g = s.mesh.geometry, w = g.attributes.way, c = g.attributes.mid; seen.forEach((f, k) => { const from = all.indexOf(f); s.base ??= s.way.slice(); w.array.set(s.base.subarray(from * s.count * 4, (from + 1) * s.count * 4), k * s.count * 4); for (let i = 0; i < s.count; i++) c.array.set([f.x, f.z], (k * s.count + i) * 2); }); w.needsUpdate = c.needsUpdate = true; g.instanceCount = seen.length * s.count; s.mesh.visible = seen.length > 0; }
    },
    /** Waters that aren't full: [{ cell, fish: 0 empty … 1 full }]. The first call shows it at once. */
    stock(list) {
      const key = JSON.stringify(list.map((f) => [f.cell, f.fish])); if (key === known) return; const fresh = known === null; known = key; if (!low.size && !list.length) return;
      for (const i of low) { px[i * 2] += (px[i * 2 + 1] - px[i * 2]) * mix; px[i * 2 + 1] = 255; }
      const next = new Set(low); for (const f of list) if (f.cell >= 0 && f.cell < count) { next.add(f.cell); px[f.cell * 2 + 1] = 255 * Math.min(1, Math.max(0, f.fish)); if (fresh) px[f.cell * 2] = px[f.cell * 2 + 1]; }
      low = next; mix = fresh ? 1 : 0; US.uStockMix.value = mix; tex.needsUpdate = true;
    },
    update(dt) { if (mix >= 1) return; mix = Math.min(1, mix + dt / TIME); US.uStockMix.value = mix; if (mix < 1) return; for (const i of low) { px[i * 2] = px[i * 2 + 1]; if (px[i * 2] === 255) low.delete(i); } tex.needsUpdate = true; },
    dispose() { tex.dispose(); patch.geometry.dispose(); patch.material.dispose(); patch.dispose(); for (const s of [fish, gulls]) { s.mesh.geometry.dispose(); s.mesh.material.dispose(); } },
  };
}
