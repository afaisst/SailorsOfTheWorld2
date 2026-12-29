// Snow that falls on the whole map in winter: one cloud of points that goes along with the view, a single draw call, and nothing at all in the other seasons.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { windUniforms } from './wind.js';
import { seasonUniforms } from './season.js';

const MANY = 1500;
export function createSnowfall() {
  const rand = mulberry32(77), p = new Float32Array(MANY * 3), r = new Float32Array(MANY); for (let i = 0; i < MANY * 3; i++) p[i] = rand(); for (let i = 0; i < MANY; i++) r[i] = rand();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('rnd', new THREE.BufferAttribute(r, 1));
  const U = { uTime: windUniforms.uTime, uWind: windUniforms.uWindDir, uAmt: seasonUniforms.uSflakes, uDark: seasonUniforms.uSdark, uBox: { value: new THREE.Vector4(0, 0, 0, 5) }, uSize: { value: 800 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uAmt, uSize; uniform vec2 uWind; uniform vec4 uBox; attribute float rnd; varying float vA;
      void main() { float s = uBox.w, t = uTime * (0.045 + 0.03 * rnd); vec3 q = position; q.y = fract(q.y - t); q.xz += uWind * uTime * 0.02 + vec2(sin(uTime * 0.7 + rnd * 40.0), cos(uTime * 0.6 + rnd * 31.0)) * 0.012;
        q.xz = fract(q.xz - uBox.xy / s) - 0.5; vec3 w = vec3(uBox.x + q.x * s, uBox.z + q.y * s * 0.62, uBox.y + q.z * s); vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uSize * (0.0022 + 0.0024 * rnd) * s / -mv.z, 1.6, 9.0); vA = step(rnd, uAmt) * smoothstep(0.0, 0.08, q.y) * smoothstep(1.0, 0.85, q.y) * (0.55 + 0.4 * rnd) * smoothstep(0.5, 0.4, max(abs(q.x), abs(q.z))); }`,
    fragmentShader: `uniform float uDark; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.97, 0.985, 1.0) * (1.0 - 0.35 * uDark), vA * smoothstep(1.0, 0.35, r)); if (gl_FragColor.a < 0.01) discard; }` });
  const mesh = new THREE.Points(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
  return {
    mesh,
    /** (x, y, z): the middle of the view; dist: how far away the camera is; high: of the picture in pixels */
    update(x, y, z, dist, high) { mesh.visible = U.uAmt.value > 0.01; if (!mesh.visible) return; U.uBox.value.set(x, z, y - dist * 0.05, dist * 1.5); U.uSize.value = high; },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
