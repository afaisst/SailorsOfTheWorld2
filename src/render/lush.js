// Land that a flood has left rich: deep green and dark, wet soil. One number per cell (1 just flooded, 0 as always), read by the shader of the land.
import * as THREE from 'three';

const TIME = 1.6;
export const lushUniforms = { uLush: { value: null }, uLushMap: { value: new THREE.Vector3(0, 0, 1) }, uLushMix: { value: 1 }, uLushOn: { value: 0 } };
export const LUSH_GLSL = /* glsl */ `uniform sampler2D uLush; uniform vec3 uLushMap; uniform float uLushMix, uLushOn;\n`;
export const LUSH_GROUND = /* glsl */ `if (uLushOn > 0.5) {
  vec2 lu = texture2D(uLush, (vW + (vec2(nB.g, nA.r) - 0.5) * 0.1 - uLushMap.xy) / uLushMap.z).rg; float lush = smoothstep(0.0, 0.8, mix(lu.r, lu.g, uLushMix));
  vec3 green = mix(vec3(0.045, 0.2, 0.018), vec3(0.11, 0.36, 0.03), smoothstep(0.35, 0.65, nB.r * 0.5 + nA.g * 0.5)), silt = vec3(0.07, 0.045, 0.022);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(silt, green, 0.35 + 0.65 * smoothstep(0.35, 0.55, nA.r + kind.g * 0.3)) * (1.0 + grain * 0.6), lush * 0.72);
}`;
export function createLush(map) {
  const { cols, rows, x0, z0, cell, count } = map.grid, U = lushUniforms, px = new Uint8Array(count * 2), tex = new THREE.DataTexture(px, cols, rows, THREE.RGFormat); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  U.uLush.value = tex; U.uLushMap.value.set(x0, z0, cols * cell); U.uLushMix.value = 1; U.uLushOn.value = 0; let live = new Set(), known = null, mix = 1;
  return {
    /** list: [{ cell, left: 1 … 0 }]. The first call shows it at once, later ones change smoothly. */
    set(list) {
      const key = JSON.stringify(list.map((c) => [c.cell, c.left])); if (key === known) return; const fresh = known === null; known = key; if (!live.size && !list.length) return;
      for (const i of live) { px[i * 2] += (px[i * 2 + 1] - px[i * 2]) * mix; px[i * 2 + 1] = 0; }
      for (const c of list) if (c.cell >= 0 && c.cell < count) { live.add(c.cell); px[c.cell * 2 + 1] = 255 * Math.min(1, Math.max(0, c.left ?? 1)); if (fresh) px[c.cell * 2] = px[c.cell * 2 + 1]; }
      mix = fresh ? 1 : 0; U.uLushMix.value = mix; U.uLushOn.value = 1; tex.needsUpdate = true;
    },
    update(dt) { if (mix >= 1) return; mix = Math.min(1, mix + dt / TIME); U.uLushMix.value = mix; if (mix < 1) return; for (const i of live) { px[i * 2] = px[i * 2 + 1]; if (!px[i * 2]) live.delete(i); } U.uLushOn.value = live.size ? 1 : 0; tex.needsUpdate = true; },
    dispose() { tex.dispose(); U.uLushOn.value = 0; },
  };
}
