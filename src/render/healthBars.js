// Small bars above damaged ships and riders: green, yellow, red. One draw call for all; nothing at all while everybody is well.
import * as THREE from 'three';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';

export class HealthBars {
  constructor(group) { this.group = group; this.mesh = null; this.list = []; this.cap = 0; }
  begin() { this.list.length = 0; }
  /** health: 1 (well, no bar) to 0 */
  add(x, y, z, health) { if (health != null && health < 0.995) this.list.push(x, y, z, Math.max(0, health)); }
  end() {
    const n = this.list.length / 4; if (!n) { if (this.mesh) this.mesh.visible = false; return; }
    if (n > this.cap) {
      this.dispose(); this.cap = Math.max(8, n * 2); const card = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = card.index; g.setAttribute('position', card.attributes.position); g.setAttribute('at', this.at = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4));
      this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...fogUniforms }, transparent: true, depthTest: false, depthWrite: false,
        vertexShader: `${FOG_GLSL} attribute vec4 at; varying vec2 vP; varying float vH, vA; void main() { vP = position.xy + 0.5; vH = at.w; vec4 mv = viewMatrix * vec4(at.xyz, 1.0); float d = -mv.z, w = clamp(d * 0.026, 0.075, 0.24); vA = 1.0 - smoothstep(16.0, 24.0, d); mv.xy += position.xy * vec2(w, w * 0.17); gl_Position = projectionMatrix * mv; ${veilAt('at.xz')} }`,
        fragmentShader: `varying vec2 vP; varying float vH, vA; void main() { vec2 e = min(vP, 1.0 - vP) * vec2(1.0, 0.17); bool rim = min(e.x, e.y) < 0.026; vec3 c = vH > 0.5 ? mix(vec3(0.9, 0.66, 0.06), vec3(0.14, 0.62, 0.12), (vH - 0.5) * 2.0) : mix(vec3(0.75, 0.05, 0.03), vec3(0.9, 0.66, 0.06), vH * 2.0);
          float x = (vP.x - 0.03) / 0.94; gl_FragColor = vec4(rim ? vec3(0.02) : x < vH ? c * c * (0.8 + 0.35 * vP.y) : vec3(0.07, 0.06, 0.055), (rim ? 0.75 : 0.95) * vA);
          #include <colorspace_fragment>
        }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.group.add(this.mesh);
    }
    this.at.array.set(this.list); this.at.needsUpdate = true; this.mesh.geometry.instanceCount = n; this.mesh.visible = true;
  }
  dispose() { if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; this.cap = 0; } }
}
