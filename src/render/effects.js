// Short effects at sea: cannon shots, smoke, splinters and splashes. Particles move in the shader; this only starts them.
import * as THREE from 'three';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';
import { windUniforms } from './wind.js';

const MAX = 600, FLY = 0.6, SHOTS = 3, GAP = 0.22, PULL = 0.9; // particles, seconds a ball flies, balls in one attack, seconds between them, gravity
export function createEffects() {
  const group = new THREE.Group(), card = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = card.index; g.setAttribute('position', card.attributes.position);
  const A = Object.fromEntries([['p0', 3], ['v0', 4], ['tint', 4], ['life', 4]].map(([k, n]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return [k, a]; })); A.life.array.fill(-99);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...fogUniforms, uTime: windUniforms.uTime }, transparent: true, depthWrite: false,
    vertexShader: `${FOG_GLSL} attribute vec3 p0; attribute vec4 v0, tint, life; uniform float uTime; varying vec2 vP; varying vec4 vC; varying float vHard;
      void main() { float t = uTime - life.x, k = t / life.y; vP = position.xy * 2.0; vHard = tint.a; if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float drag = tint.a > 0.5 ? t : (1.0 - exp(-t * 3.0)) / 3.0; vec3 p = p0 + v0.xyz * drag; p.y -= 0.5 * v0.w * t * t; p.y = max(p.y, -0.02); vC = vec4(tint.rgb, (tint.a > 0.5 ? 1.0 : min(1.0, k * 12.0) * 0.85 * (1.0 - 2.0 * tint.a)) * (1.0 - smoothstep(0.55, 1.0, k)));
        vec4 mv = viewMatrix * vec4(p, 1.0); float size = mix(life.z, life.w, sqrt(k)); mv.xy += position.xy * size; if (tint.a < 0.5) mv.z += size * 0.6; /* in front of the water it rises from */ gl_Position = projectionMatrix * mv; ${veilAt('p0.xz')} }`,
    fragmentShader: `varying vec2 vP; varying vec4 vC; varying float vHard; void main() { float r = length(vP), a = vC.a * (vHard > 0.5 ? smoothstep(1.0, 0.75, r) : smoothstep(1.0, 0.1, r)); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb * (1.0 - 0.25 * vP.y * vHard * -1.0), a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; group.add(mesh);
  let next = 0, until = 0; const now = () => windUniforms.uTime.value, r = (a) => (Math.random() - 0.5) * 2 * a, wait = (s) => new Promise((done) => setTimeout(done, s * 1000));
  /** hard: true for a solid piece, otherwise a puff; a number up to 0.45 makes the puff thinner. size: at the start and at the end. */
  function put(delay, x, y, z, vx, vy, vz, pull, color, hard, life, size, end = size) {
    const i = next; next = (next + 1) % MAX; A.p0.array.set([x, y, z], i * 3); A.v0.array.set([vx, vy, vz, pull], i * 4); A.tint.array.set([...color, hard === true ? 1 : +hard], i * 4); A.life.array.set([now() + delay, life, size, end], i * 4);
    for (const a of Object.values(A)) a.needsUpdate = true; until = Math.max(until, now() + delay + life); mesh.visible = true;
  }
  function burst(p, delay, much = 1) {
    put(delay, p.x, 0.07, p.z, 0, 0, 0, 0, [2.2, 1.1, 0.25], false, 0.22, 0.05, 0.2);
    for (let k = 0; k < 12 * much; k++) put(delay, p.x + r(0.03), 0.05, p.z + r(0.03), r(0.22), 0.2 + Math.random() * 0.28, r(0.22), PULL, k % 3 ? [0.12, 0.065, 0.03] : [0.3, 0.18, 0.08], true, 0.7 + Math.random() * 0.4, 0.008 + Math.random() * 0.01);
    for (let k = 0; k < 5 * much; k++) put(delay + k * 0.03, p.x + r(0.05), 0.06, p.z + r(0.05), r(0.08), 0.12, r(0.08), 0, [0.07, 0.065, 0.06], false, 1.1, 0.05, 0.17);
    for (let k = 0; k < 7 * much; k++) put(delay, p.x + r(0.08), 0.005, p.z + r(0.08), r(0.1), 0.25 + Math.random() * 0.15, r(0.1), PULL, [0.75, 0.85, 0.88], false, 0.6, 0.02, 0.05);
  }
  return {
    group,
    /** A ship is hit. p: { x, z } */
    hit(p) { burst(p, 0, 1.4); return wait(0.9); },
    /** Something leaps out of the water or falls back into it. */
    splash(x, z, much = 1) { for (let k = 0; k < 10 * much; k++) put(0, x + r(0.018), 0.004, z + r(0.018), r(0.07), 0.12 + Math.random() * 0.12 * much, r(0.07), PULL, [0.8, 0.88, 0.9], false, 0.5, 0.014, 0.034); put(0, x, 0.006, z, 0, 0, 0, 0, [0.75, 0.85, 0.88], false, 0.8, 0.03, 0.09 * Math.sqrt(much)); },
    /** Something changes sides: bits of cloth in the new color (a THREE.Color) fly up around it, r = its radius. */
    cheer(x, y, z, r0, c) {
      const n = r0 > 0.15 ? 90 : 34; for (let k = 0; k < n; k++) { const a = (k / n) * 6.283, d = r0 * (0.35 + 0.75 * Math.random()), out = 0.05 + 0.08 * Math.random(), pale = k % 4 === 0; put(k / n * 0.5, x + Math.cos(a) * d, y + 0.03, z + Math.sin(a) * d, Math.cos(a) * out, 0.26 + 0.2 * Math.random(), Math.sin(a) * out, 0.26, pale ? [0.92, 0.86, 0.72] : [c.r, c.g, c.b], true, 1.7 + Math.random() * 0.7, 0.012 + 0.008 * Math.random(), 0.009); }
      for (let k = 0; k < 14; k++) { const a = k * 0.449; put(0.05, x + Math.cos(a) * r0, y + 0.03, z + Math.sin(a) * r0, Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12, 0, [c.r * 0.8 + 0.1, c.g * 0.8 + 0.1, c.b * 0.8 + 0.1], 0.1, 1.3, 0.08, 0.2); }
    },
    /** Foam that stays on the water for a moment. */
    foam(x, z, size) { put(0, x, 0.003, z, r(0.012), 0.002, r(0.012), 0, [0.66, 0.78, 0.82], 0.12, 1.5, size * 0.6, size * 1.5); },
    /** The breath of a whale. */
    spout(x, y, z) {
      for (let k = 0; k < 44; k++) { const e = k % 2 ? 1 : -1; put(k * 0.014, x, y, z, e * 0.05 + r(0.035), 0.35 + Math.random() * 0.4, r(0.045), 0.3, [0.85, 0.92, 0.95], 0.15, 1.0 + Math.random() * 0.4, 0.007, 0.022); }
      for (let k = 0; k < 7; k++) put(0.25 + k * 0.06, x + r(0.02), y + 0.05 + k * 0.012, z + r(0.02), r(0.04), 0.12, r(0.04), 0, [0.8, 0.88, 0.92], 0.36, 1.5, 0.03, 0.1);
    },
    /** Three shots from one ship to the other. */
    attack(a, b) {
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      for (let s = 0; s < SHOTS; s++) {
        const t = s * GAP, off = (s - 1) * 0.045, x = a.x - uz * off + ux * 0.05, z = a.z + ux * off + uz * 0.05, tx = b.x - uz * off * 0.8, tz = b.z + ux * off * 0.8, pull = 0.9 + l * 0.5;
        put(t, x, 0.065, z, ux * 0.1, 0, uz * 0.1, 0, [2.6, 1.5, 0.4], false, 0.14, 0.05, 0.11); for (let k = 0; k < 5; k++) put(t, x, 0.065, z, ux * (0.15 + k * 0.12) + r(0.05), 0.05 + r(0.03), uz * (0.15 + k * 0.12) + r(0.05), 0, [0.62, 0.6, 0.57], false, 1.0 + k * 0.1, 0.03, 0.13);
        put(t, x, 0.065, z, (tx - x) / FLY, pull * FLY / 2, (tz - z) / FLY, pull, [0.015, 0.015, 0.02], true, FLY / 0.62, 0.022); burst({ x: tx, z: tz }, t + FLY, 0.7);
      }
      return wait((SHOTS - 1) * GAP + FLY + 0.5);
    },
    update() { if (mesh.visible && now() > until) mesh.visible = false; },
    dispose() { card.dispose(); g.dispose(); mesh.material.dispose(); },
  };
}
