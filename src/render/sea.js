// The sea: a single flat sheet. Waves, shallows and surf are all done in the
// pixel shader from one texture that holds the distance to the coast.
import * as THREE from 'three';
import { noiseTexture } from './shared.js';
import { fogUniforms, FOG_GLSL } from './fog.js';
import { misty } from './air.js';
import { windUniforms } from './wind.js';
import { lensUniforms, LENS_GLSL } from './lens.js';
import { seasonUniforms, ICE_GLSL, ICE_EDGE } from './season.js';

export function createSea(R) {
  const m = (R.n - 1) / 2 + 1, d = new Uint16Array(m * m * 4), size = (R.n - 1) * R.step;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const k = j * 2 * R.n + i * 2, o = (j * m + i) * 4; d[o] = THREE.DataUtils.toHalfFloat(Math.max(-0.5, Math.min(4, -R.shore[k]))); d[o + 1] = THREE.DataUtils.toHalfFloat(R.river ? Math.min(1, Math.max(0, (0.12 - R.river[k]) / 0.16)) : 0); d[o + 2] = THREE.DataUtils.toHalfFloat(R.cliff ? R.cliff[k] : 0); } // second number: still water in a river mouth, third: a cliff
  const dist = new THREE.DataTexture(d, m, m, THREE.RGBAFormat, THREE.HalfFloatType);
  dist.magFilter = dist.minFilter = THREE.LinearFilter; dist.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fogUniforms, lensUniforms, { uSreach: seasonUniforms.uSreach, uTime: windUniforms.uTime, uDist: { value: dist }, uNoise: { value: noiseTexture() }, uMap: { value: new THREE.Vector4(R.x0, R.z0, size * m / (m - 1), 0.5 / m) } });
    sh.vertexShader = 'varying vec2 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz;');
    sh.fragmentShader = `varying vec2 vW; uniform float uTime; uniform sampler2D uDist, uNoise; uniform vec4 uMap;
    ${FOG_GLSL}
${LENS_GLSL}${ICE_GLSL} uniform float uSreach;\n` + sh.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `
        vec2 muv = (vW - uMap.xy) / uMap.z + uMap.w;
        vec2 inside = clamp(muv, uMap.w * 5.0, 1.0 - uMap.w * 5.0); // the outermost points of the relief are not reliable; beyond them it only gets deeper
        vec4 coast = texture2D(uDist, inside); float shore = max(coast.r + distance(muv, inside) * uMap.z, knownShore(vW) - 0.25); // coasts nobody has seen don't show
        vec4 w1 = texture2D(uNoise, vW * 0.55 + vec2(uTime * 0.012, uTime * 0.007));
        vec4 w2 = texture2D(uNoise, vW * 0.83 - vec2(uTime * 0.009, uTime * -0.011) + 0.37);
        vec4 big = texture2D(uNoise, vW * 0.06 + uTime * 0.0012);
        float d = shore + (w1.r - 0.5) * 0.07;
        vec3 col = mix(vec3(0.24, 0.55, 0.47), vec3(0.045, 0.33, 0.38), smoothstep(0.0, 0.22, d));
        col = mix(col, vec3(0.018, 0.17, 0.27), smoothstep(0.2, 0.85, d));
        col = mix(col, vec3(0.010, 0.085, 0.17), smoothstep(0.7, 2.4, d + (big.r - 0.5) * 1.2));
        // the bottom of the shallows: sand ripples, weed and stones, seen through the water. It lies deeper than the surface, so it shifts as the camera moves
        float clear = (1.0 - smoothstep(0.25, 1.1, shore)) * (1.0 - smoothstep(1.5, 5.0, distance(cameraPosition, vec3(vW.x, 0.0, vW.y))));
        if (clear > 0.01) {
          vec3 ray = vec3(vW.x, 0.0, vW.y) - cameraPosition; float dip = 0.012 + 0.1 * smoothstep(0.0, 0.7, shore); vec2 bed = vW + ray.xz / max(-ray.y, 0.05) * dip * 0.75 + (w1.ba - 0.5) * 0.025;
          vec4 b1 = texture2D(uNoise, bed * 0.8 + 0.21), b2 = texture2D(uNoise, bed * 3.3); float weed = smoothstep(0.53, 0.66, b1.r * 0.75 + b2.r * 0.25), light = smoothstep(0.55, 0.75, 1.0 - abs(w1.r + w2.r - 1.0) * 5.0);
          col *= 1.0 + clear * (vec3(0.1, 0.09, 0.05) + (b2.g - 0.5) * 0.5 + light * 0.16 * (1.0 - weed) - weed * vec3(0.5, 0.36, 0.36)) * mix(1.0, 0.55, smoothstep(0.1, 0.9, shore));
        }
        // two lines of surf that roll in and dissolve, and a wash at the waterline
        float ph = shore * 34.0 + uTime * 0.9 + w2.r * 5.0;
        float surf = smoothstep(0.80, 0.99, 0.5 + 0.5 * sin(ph)) * (1.0 - smoothstep(0.04, 0.26, shore)) * smoothstep(0.42, 0.62, w1.g + 0.12) * (1.0 - coast.g);
        float wash = 1.0 - smoothstep(0.004, 0.024 + 0.012 * sin(uTime * 0.9 + vW.x * 5.0 + vW.y * 4.0), shore + (w2.g - 0.5) * 0.05);
        // breakers between the boulders at a cliff
        float crash = coast.b * (1.0 - smoothstep(0.05, 0.17 + 0.03 * sin(uTime * 0.7 + vW.x * 4.0 - vW.y * 5.0), shore + (w1.g - 0.5) * 0.12)) * smoothstep(0.4, 0.62, w2.g * 0.6 + w1.a * 0.4);
        float foam = clamp(surf * 0.75 * (1.0 - 0.6 * coast.b) + crash * 0.8 + wash * (0.6 - 0.45 * coast.g) * smoothstep(0.35, 0.6, w2.r + w1.g * 0.35), 0.0, 1.0);
        diffuseColor.rgb = mix(col, vec3(0.93, 0.96, 0.96), foam); float icy = 0.0;
        if (uSreach > 0.003) { float left = uSreach * ${ICE_EDGE.toFixed(2)} - 0.1 * max(0.0, 1.0 - uSreach * 4.0) - shore + (big.g + w1.a * 0.0 - 0.5) * 0.12; if (left > -0.05) { vec4 ice = iceColor(vW, left, uNoise); icy = ice.a; diffuseColor.rgb = mix(diffuseColor.rgb, ice.rgb, icy); foam = mix(foam, 0.0, icy); } }
        if (uLensOn > 0.0 && uLensSlope < 0.5) { vec4 l = lensAt(vW); float a = smoothstep(0.42, 0.58, l.a) * uLensOn; vec3 c = l.rgb / max(l.a, 0.01); c *= c * (c * 0.305306 + 0.682171) + 0.012523; diffuseColor.rgb = mix(diffuseColor.rgb, c * (0.85 + foam * 0.3), a * 0.72); foam = max(foam, a * 0.8); }
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.9, foam), 0.62, icy);')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 slope = (w1.ba + w2.ba - 1.0) * 0.22 * smoothstep(-0.05, 0.6, shore) * (1.0 / (1.0 + fwidth(vW.x) * 30.0)) * (1.0 - icy); if (icy > 0.0) slope += (texture2D(uNoise, vW * 2.3).ba - 0.5) * 0.12 * icy;
        normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);
      `);
  };
  mat.defines = { ...mat.defines, HAZE_FINE: '' }; // (two huge triangles)
  const g = new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, misty(mat));
  mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 1; // after the land, which hides part of it
  return { mesh, dispose() { g.dispose(); mat.dispose(); dist.dispose(); } };
}
