// The water of the rivers: one flat ribbon along every course, all in one draw call. It flows in the shader; the bed is already cut into the land (src/map/rivers.js).
import * as THREE from 'three';
import { noiseTexture } from './shared.js';
import { misty } from './air.js';
import { coursesOf } from './course.js';
import { windUniforms } from './wind.js';
import { fogUniforms, FOG_GLSL } from './fog.js';
import { seasonUniforms } from './season.js';

export function createRivers(map, R) {
  const group = new THREE.Group(); if (!R.rivers?.length) return { group, dispose() {} };
  const pos = [], way = [], index = [], across = [-1, -0.5, 0, 0.5, 1];
  coursesOf(map, R).forEach(({ cave, line: l }, no) => { // (only from their caves on)
    let along = no * 3.7; if (cave) { const { x, z, y, dx, dz, size } = cave, w = l[0][2]; l = [[x - dx * size * 1.6, z - dz * size * 1.6, w, y], [x - dx * size * 0.6, z - dz * size * 0.6, w, y], ...l]; }
    l.forEach(([x, z, w, y], k) => {
      const a = l[Math.max(0, k - 1)], b = l[Math.min(l.length - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / d, sz = (b[0] - a[0]) / d, wide = w, at = pos.length / 3;
      if (k) along += Math.hypot(x - l[k - 1][0], z - l[k - 1][1]);
      const broad = map.rivers[no]?.broad, f = broad ? Math.min(1, Math.max(0, (w - 0.082) / 0.36)) : 0, sea = broad ? 1 - f * f * (3 - 2 * f) : Math.min(1, Math.max(0, (R.shoreAt(x, z) + 0.13) / 0.14)), show = sea; // fades out into the sea; it begins in the dark of a cave
      for (const u of across) { const px = x + sx * u * wide, pz = z + sz * u * wide; pos.push(px, cave && k < 3 ? cave.y : Math.max(y, R.heightAt(px, pz) + 0.001), pz); way.push(u, along, Math.min(1, Math.max(0, (a[3] - b[3]) / d * 1.6 - 0.12)), show); }
      if (k) for (let u = 0; u < across.length - 1; u++) { const q = at + u, o = q - across.length; index.push(o, o + 1, q, o + 1, q + 1, q); }
    });
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 4)); g.setIndex(index); g.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, metalness: 0, envMapIntensity: 0.55, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fogUniforms, { uSice: seasonUniforms.uSice, uTime: windUniforms.uTime, uNoise: { value: noiseTexture() } });
    sh.vertexShader = 'attribute vec4 way; varying vec4 vWay; varying vec2 vW;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = way; vW = position.xz; transformed.y += 0.0007 * distance(cameraPosition, position);');
    sh.fragmentShader = `varying vec4 vWay; varying vec2 vW; uniform float uTime, uSice; uniform sampler2D uNoise;\n${FOG_GLSL}` + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      float fall = vWay.z, run = vWay.y - uTime * 0.0375;
      vec4 r1 = texture2D(uNoise, vec2(vWay.x * 0.09, run * 0.9)), r2 = texture2D(uNoise, vec2(vWay.x * 0.13 + 0.4, run * 1.7 - uTime * 0.015)), still = texture2D(uNoise, vW * 2.7);
      float side = abs(vWay.x) + (still.r - 0.5) * 0.35;
      vec3 water = mix(vec3(0.02, 0.15, 0.2), vec3(0.075, 0.33, 0.34), smoothstep(0.15, 0.95, side)) * (0.85 + r1.r * 0.35);
      float streak = smoothstep(0.56, 0.76, r1.g * 0.55 + r2.r * 0.45), foam = clamp(streak * (0.28 + fall * 1.2) + fall * smoothstep(0.4, 0.6, r2.g) * 0.8, 0.0, 0.92);
      diffuseColor.rgb = mix(water, vec3(0.86, 0.93, 0.94), foam); float icy = 0.0;
      if (uSice > 0.003) { vec4 i1 = texture2D(uNoise, vec2(vWay.x * 0.11, vWay.y * 0.9)), i2 = texture2D(uNoise, vW * 7.0); icy = smoothstep(0.0, 0.25, uSice * 1.3 - 0.3 + (side - 0.6) * 0.5); vec3 ice = mix(vec3(0.24, 0.5, 0.6), vec3(0.72, 0.8, 0.87), smoothstep(0.4, 0.62, i1.r * 0.6 + still.g * 0.25 + i2.r * 0.15)); ice = mix(ice, vec3(0.12, 0.33, 0.43), (1.0 - smoothstep(0.0, 0.03, abs(still.r - 0.5))) * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, ice, icy); }
      diffuseColor.a = (1.0 - smoothstep(0.72, 1.02, side)) * vWay.w * (1.0 - smoothstep(0.08, 0.3, cloudAt(vW)));
      if (diffuseColor.a < 0.01) discard;
    `).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4((r1.b + r2.b - 1.0) * 0.35, 0.0, (r1.a + r2.a - 1.0) * 0.35, 0.0)).xyz * (1.0 - icy));');
  };
  mat.customProgramCacheKey = () => 'river'; misty(mat);
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; group.add(mesh); // after the sea
  return { group, dispose() { g.dispose(); mat.dispose(); } };
}
