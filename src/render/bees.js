// Small bees over the flowers of the pastures and along the rim of the forests, in spring and only seen from close up. One draw call; they fly in the shader.
import * as THREE from 'three';
import { FOREST, PASTURE } from '../map/mapData.js';
import { mulberry32 } from '../core/noise.js';
import { windUniforms } from './wind.js';
import { seasonUniforms } from './season.js';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';

const FAR = 4.6, MOST = 2600;
/** Where bees like to be: a pasture square, or forest beside open land. */
export function beeSquares(map) {
  const { grid, terrain } = map, nb = [], out = []; for (let i = 0; i < grid.count; i++) { const t = terrain[i]; if (t === PASTURE) out.push(i); else if (t === FOREST && grid.touching(i, nb).some((j) => terrain[j] && terrain[j] !== FOREST)) out.push(i); } return out;
}
export function createBees(map, R) {
  const { grid } = map, rand = mulberry32(map.seed * 5 + 3), spots = beeSquares(map), at = [], rnd = [], share = Math.min(0.6, MOST / Math.max(1, spots.length));
  for (const i of spots) { if (rand() > share) continue; const x = grid.centerX(i) + (rand() - 0.5) * grid.cell, z = grid.centerZ(i) + (rand() - 0.5) * grid.cell; if (R.shoreAt(x, z) < 0.12) continue; at.push(x, R.heightAt(x, z), z); rnd.push(rand(), rand()); }
  const card = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = card.index; g.setAttribute('position', card.attributes.position); g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('rnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 2)); g.instanceCount = at.length / 3;
  const mat = new THREE.ShaderMaterial({ uniforms: { ...fogUniforms, uTime: windUniforms.uTime, uAmt: seasonUniforms.uSbloom }, transparent: true, depthWrite: false,
    vertexShader: `${FOG_GLSL} attribute vec3 at; attribute vec2 rnd; uniform float uTime, uAmt; varying vec2 vQ; varying float vBeat;
      vec3 fly(float t) { float a = rnd.x * 6.28, stop = smoothstep(0.35, 0.65, sin(t * 0.23 + a) * 0.5 + 0.5); return vec3(sin(t * 0.61 + a) + 0.5 * sin(t * 1.37 + rnd.y * 9.0), 0.0, cos(t * 0.53 + rnd.y * 6.0) + 0.5 * cos(t * 1.21 + a)) * mix(0.05, 0.1, stop) + vec3(0.0, 0.034 + 0.022 * sin(t * 1.9 + a) + 0.02 * stop, 0.0) + vec3(sin(t * 11.0 + a), sin(t * 13.0), cos(t * 12.0)) * 0.0016; }
      void main() { float t = uTime * (0.8 + 0.5 * rnd.x); vec3 p = at + fly(t), q = at + fly(t + 0.06); vec4 mv = viewMatrix * vec4(p, 1.0); vec2 d = (viewMatrix * vec4(q, 1.0)).xy - mv.xy; d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
        float size = max(0.0135, -mv.z * 0.0032); mv.xy += (d * position.x + vec2(-d.y, d.x) * position.y) * size; vQ = position.xy; vBeat = sin(uTime * 60.0 + rnd.x * 40.0); gl_Position = rnd.y < uAmt && -mv.z < ${(FAR * 1.5).toFixed(1)} ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); ${veilAt('at.xz')} }`,
    fragmentShader: `varying vec2 vQ; varying float vBeat; void main() {
        float body = length(vQ * vec2(2.3, 4.2)), wing = length((vQ - vec2(0.02, 0.0)) * vec2(4.6, 2.5 + 0.5 * vBeat)); vec3 col = vec3(0.0); float a = 0.0;
        if (wing < 1.0) { col = vec3(0.86, 0.92, 0.97); a = 0.5; } if (body < 1.0) { col = mix(vec3(1.0, 0.72, 0.05), vec3(0.09, 0.055, 0.02), step(0.5, fract(vQ.x * 5.2 + 0.1))); if (vQ.x > 0.27) col = vec3(0.09, 0.055, 0.02); a = 1.0; }
        if (a < 0.1) discard; gl_FragColor = vec4(col, a); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false;
  return { mesh, update(dist) { mesh.visible = dist < FAR && mat.uniforms.uAmt.value > 0.05 && at.length > 0; }, dispose() { g.dispose(); mat.dispose(); } };
}
