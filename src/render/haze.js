// The air over the whole map, in every season: it lies thickest over the sea and the lowlands, and distant land fades into it, while peaks rise out of it.
// It is worked out where three.js works out its fog, so everything that takes part in that gets it by itself: land, water, trees, buildings, people. No extra layers are drawn.
// (The mist of fall and the glare of summer come on top, see air.js.)
import * as THREE from 'three';
import { windUniforms } from './wind.js';
import { seasonNow } from './season.js';

const HIGH = 0.34;    // over this height the air gets about three times as clear
const THICK = 0.2;    // how thick the low air is
const FAR = 0.45;     // how much what lies behind the middle of the picture fades, however far the camera is away
// Colors as they are seen on the screen. sun: looking towards the sun.
const LOOK = { fair: ['#a9c3da', '#dfe0d6'], heat: ['#cfd3cc', '#f6e6bd'], fall: ['#bcc2c8', '#ecd2a8'], snow: ['#bccbdb', '#e3e4e6'], dark: ['#3b4a66', '#56607a'] };
const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255), COLORS = Object.fromEntries(Object.entries(LOOK).map(([k, v]) => [k, v.map(rgb)]));

// Plain arrays: three.js copies the uniforms of its materials, but hands arrays of this kind on as they are, so all materials share these.
const now = new Float32Array(4), tint = new Float32Array(3), glow = new Float32Array(3); // now: thickness, distance of the middle of the picture, fading behind it, time
const TURN = { value: new THREE.Matrix4() }; // from the screen back to the map
const U = { uHaze: { value: now }, uHazeTint: { value: tint }, uHazeGlow: { value: glow } };
for (const lib of Object.values(THREE.ShaderLib)) if (lib.fragmentShader?.includes('<fog_fragment>')) Object.assign(lib.uniforms, U);

const COLOR = /* glsl */ `uniform vec4 uHaze; uniform vec3 uHazeTint, uHazeGlow;
vec3 hazeColor(vec3 dir) { float s = max(0.0, dot(dir, vec3(0.655, 0.702, 0.281)) * 0.5 + 0.5); s *= s; return mix(uHazeTint, uHazeGlow, min(1.0, s * 1.5)); }
`;
const HAZE = /* glsl */ `${COLOR}varying vec3 vHazeAt;
/* how much of the light of this place is lost on the way to the camera, for red, green and blue: far away things turn a little bluer */
vec3 hazeAt(vec3 p) {
  vec3 ray = p - cameraPosition; float d = length(ray), a = max(p.y, 0.0) / ${HIGH}, b = max(cameraPosition.y, 0.0) / ${HIGH}, low = abs(b - a) < 0.01 ? exp(-a) : (exp(-a) - exp(-b)) / (b - a);
  vec2 w = p.xz * 0.8 + vec2(0.05, 0.02) * uHaze.w; float bank = 1.0 + 0.35 * sin(w.x + 1.7 * sin(w.y * 0.8)) * sin(w.y * 1.3 + 1.2 * sin(w.x * 0.7)); /* it drifts in wide, soft banks */
  float thick = uHaze.x * d * low * bank + uHaze.z * max(0.0, 1.0 - 0.92 * uHaze.y / d) * exp(-a * 0.35);
  return max(1.0 - exp(-thick * vec3(0.84, 1.0, 1.18)), vec3(smoothstep(40.0, 90.0, d))) * step(0.0001, uHaze.x);
}
vec3 hazed(vec3 color) { return uHaze.x > 0.0 ? mix(color, hazeColor(normalize(vHazeAt - cameraPosition)), hazeAt(vHazeAt)) : color; }
`;
const C = THREE.ShaderChunk;
// Worked out per corner, which is enough for small triangles and quicker where leaves overlap; HAZE_FINE: per pixel, for wide ones.
C.fog_pars_vertex = `#ifdef USE_FOG\n#ifdef HAZE_FINE\n varying vec3 vHazeAt;\n#else\n${HAZE} varying vec3 vHazeMuch, vHazeTint;\n#endif\n#endif`;
C.fog_vertex = `#ifdef USE_FOG\n vHazeAt = mvPosition.xyz * mat3(viewMatrix) + cameraPosition;\n#ifndef HAZE_FINE\n vHazeMuch = hazeAt(vHazeAt); vHazeTint = hazeColor(normalize(vHazeAt - cameraPosition));\n#endif\n#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG\n#ifdef HAZE_FINE\n${HAZE}#else\n varying vec3 vHazeMuch, vHazeTint;\n#endif\n#endif`;
C.fog_fragment = '#ifdef USE_FOG\n#ifdef HAZE_FINE\n gl_FragColor.rgb = hazed(gl_FragColor.rgb);\n#else\n gl_FragColor.rgb = mix(gl_FragColor.rgb, vHazeTint, vHazeMuch);\n#endif\n#endif';

/** The same for a material with shaders of its own, which must end with <colorspace_fragment>. */
export function hazy(material) {
  Object.assign(material.uniforms, U, { uHazeTurn: TURN }); const v = material.vertexShader, end = v.lastIndexOf('}');
  material.vertexShader = `uniform mat4 uHazeTurn; varying vec3 vHazeAt;\n${v.slice(0, end)} vHazeAt = (uHazeTurn * gl_Position).xyz; }`;
  material.fragmentShader = HAZE + material.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\ngl_FragColor.rgb = hazed(gl_FragColor.rgb);');
  return material;
}

/** The sky behind the map, seen when the camera looks flat over the land: at the horizon it has the color of the haze, so the sea has no edge. */
export function createHaze() {
  const V = { ...U, uHazeTurn: TURN }, g = new THREE.PlaneGeometry(2, 2), dir = new THREE.Vector3();
  const mat = new THREE.ShaderMaterial({ uniforms: V, depthTest: false, depthWrite: false,
    vertexShader: 'uniform mat4 uHazeTurn; varying vec3 vDir; void main() { vec4 p = uHazeTurn * vec4(position.xy, 1.0, 1.0); vDir = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `${COLOR} varying vec3 vDir; void main() { vec3 d = normalize(vDir); vec3 c = hazeColor(d); gl_FragColor = vec4(mix(c, c * vec3(0.66, 0.82, 0.98), smoothstep(0.0, 0.5, d.y)), 1.0); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -1000;
  return {
    mesh,
    /** dist: from the camera to the middle of the picture */
    update(camera, dist) {
      const heat = seasonNow('heat'), snow = seasonNow('roof'), fall = seasonNow('fall') * (1 - snow), dark = seasonNow('dark');
      [tint, glow].forEach((to, k) => { for (let i = 0; i < 3; i++) { let v = COLORS.fair[k][i]; for (const [name, much] of [['fall', fall], ['heat', heat], ['snow', snow], ['dark', dark * 0.85]]) v += (COLORS[name][k][i] - v) * much; to[i] = v; } });
      now[0] = THICK * (1 + 0.15 * fall - 0.25 * snow); now[1] = dist; now[2] = FAR * (1 - 0.15 * heat - 0.15 * snow); now[3] = windUniforms.uTime.value;
      camera.updateMatrixWorld(); mesh.visible = camera.getWorldDirection(dir).y > -Math.sin((camera.fov / 2 + 16) * Math.PI / 180);
      TURN.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    },
    dispose() { now[0] = 0; g.dispose(); mat.dispose(); },
  };
}
