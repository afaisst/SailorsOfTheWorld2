// Warm light around windows, ovens and lanterns while the days are dark. It finds them by their material, so nothing that draws houses has to know about it.
// One draw call of soft points, and nothing at all when it is light.
import * as THREE from 'three';
import { materials } from './people.js';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';

const LOOK = 0.6; // seconds between two looks at which houses there are
export function createLamps(root) {
  const lit = materials().light, plain = new THREE.Color('#ffc05a'), g = new THREE.BufferGeometry(), U = { ...fogUniforms, uOn: { value: 0 }, uHigh: { value: 900 } }, m = new THREE.Matrix4(), v = new THREE.Vector3(), centers = new WeakMap(); let on = 0, wait = 0, shown = '';
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `${FOG_GLSL} attribute float wide; uniform float uHigh; varying float vA; void main() { vec4 mv = viewMatrix * vec4(position, 1.0); mv.xyz *= 1.0 - 0.12 / max(0.3, -mv.z); /* a little in front of the wall */ gl_Position = projectionMatrix * mv; float s = uHigh * projectionMatrix[1][1] * wide / -mv.z; gl_PointSize = clamp(s, 7.0, 220.0); vA = 1.0; ${veilAt('position.xz')} }`,
    fragmentShader: `uniform float uOn; varying float vA; void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = pow(max(0.0, 1.0 - r), 2.2) * vA * uOn; if (a < 0.004) discard; gl_FragColor = vec4(vec3(1.0, 0.52, 0.16) * a * 0.55, 0.0); }` });
  const mesh = new THREE.Points(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false;
  /** The middle of each group of windows of a model that lie close together. */
  function spots(geo) {
    if (centers.has(geo)) return centers.get(geo); const p = geo.attributes.position, out = [], near = 0.3; geo.computeBoundingSphere(); const size = Math.max(near, geo.boundingSphere.radius * 0.45);
    for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i); const o = out.find((q) => Math.hypot(q.x / q.n - v.x, q.y / q.n - v.y, q.z / q.n - v.z) < size); if (o) { o.x += v.x; o.y += v.y; o.z += v.z; o.n++; } else out.push({ x: v.x, y: v.y, z: v.z, n: 1 }); }
    const list = out.map((q) => [q.x / q.n, q.y / q.n, q.z / q.n]); centers.set(geo, list); return list;
  }
  function look() {
    const found = []; root.traverse((o) => { if (o.isInstancedMesh && o.material === lit && o.count && o.visible) found.push(o); }); const key = found.map((o) => `${o.id},${o.count},${o.instanceMatrix.version}`).join(); if (key === shown) return; shown = key;
    const at = [], wide = []; for (const o of found) for (const [x, y, z] of spots(o.geometry)) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.set(x, y, z).applyMatrix4(m); at.push(v.x, v.y, v.z); wide.push(Math.min(0.16, 0.07 + 0.16 * m.getMaxScaleOnAxis())); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('wide', new THREE.Float32BufferAttribute(wide, 1));
  }
  return {
    mesh,
    /** n: how dark it is, 0 to 1 */
    shine(n) { on = n; U.uOn.value = n; fogUniforms.uDusk.value = n; lit.color.copy(plain).multiplyScalar(1 + 1.6 * n); mesh.visible = n > 0.02; if (mesh.visible && !shown) wait = 0; },
    update(dt, high) { if (on <= 0.02) return; U.uHigh.value = high * 0.5; if ((wait -= dt) <= 0) { wait = LOOK; look(); } },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
