// Cows: one rounded shape for all of them. The coat is painted in the shader, so every cow has patches of her own, and legs, neck
// and tail move there too; a whole herd is one draw call. Forward is +Z, the ground y = 0, a cow is about 0.5 long.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { windUniforms } from './wind.js';
import { veil } from './fog.js';

const COAT = [2, 1, 1], PINK = '#d99a8c', HORN = '#e4d9bd', DARK = '#1c1513';
/** A tube through rings [y, z, half width, half height, tilt]: tilt 0 stands upright across Z, PI / 2 lies flat (legs). square: 1 = round, less = boxier. */
function loft(rings, seg, x = 0, square = 1) {
  const pos = [], index = [], bend = (v) => Math.sign(v) * Math.abs(v) ** square;
  for (const [y, z, w, h, tilt = 0] of rings) for (let k = 0; k < seg; k++) { const a = (k + 0.5) / seg * Math.PI * 2, u = bend(Math.cos(a)) * w, v = bend(Math.sin(a)) * h; pos.push(x + u, y + v * Math.cos(tilt), z - v * Math.sin(tilt)); }
  const n = rings.length; for (let r = 0; r < n - 1; r++) for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + (k + 1) % seg; index.push(a, b, a + seg, b, b + seg, a + seg); }
  for (const [r, flip] of [[0, true], [n - 1, false]]) { const c = pos.length / 3; pos.push(x, rings[r][0], rings[r][1]); for (let k = 0; k < seg; k++) { const a = r * seg + k, b = r * seg + (k + 1) % seg; index.push(...(flip ? [c, b, a] : [c, a, b])); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
const ball = (r, x, y, z, sx, sy, sz, rz = 0, a = 7, b = 5) => new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).rotateZ(rz).translate(x, y, z);

const made = {};
/** fine: for a view from close by. Attributes: color (red 2 = coat), part = (leg: 1 + phase, neck 0…1, head 0 or 1, tail 0…1). */
export function cowGeometry(fine) {
  if (made[fine]) return made[fine]; const list = [], S = fine ? 14 : 7, L = fine ? 7 : 4;
  const add = (g, color, part) => { // part: a list, or a function of the point
    g.deleteAttribute('uv'); const n = g.attributes.position.count, c = Array.isArray(color) ? color : new THREE.Color(color).toArray(), col = [], pt = [], v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { col.push(...c); pt.push(...(typeof part === 'function' ? part(v.fromBufferAttribute(g.attributes.position, i)) : part)); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(pt, 4)); list.push(g);
  };
  add(loft([[0.236, -0.178, 0.016, 0.02], [0.228, -0.17, 0.042, 0.048], [0.218, -0.145, 0.06, 0.07], [0.21, -0.1, 0.067, 0.08], [0.201, -0.03, 0.073, 0.087], [0.199, 0.04, 0.071, 0.087], [0.206, 0.1, 0.06, 0.081], [0.215, 0.14, 0.045, 0.066], [0.222, 0.165, 0.026, 0.042]], S, 0, 0.82), COAT, [0, 0, 0, 0]);
  add(loft([[0.216, 0.085, 0.032, 0.05, -0.35], [0.238, 0.135, 0.034, 0.055, -0.5], [0.262, 0.17, 0.031, 0.046, -0.6], [0.284, 0.204, 0.026, 0.034, -0.5], [0.29, 0.22, 0.018, 0.022, -0.3]], S, 0, 0.9), COAT, (v) => [0, Math.min(1, Math.max(0, (v.z - 0.1) / 0.07)), 0, 0]);
  const head = [0, 1, 1, 0];
  add(loft([[0.307, 0.2, 0.017, 0.012, 0.5], [0.3, 0.212, 0.034, 0.031, 0.5], [0.287, 0.236, 0.038, 0.039, 0.5], [0.27, 0.266, 0.03, 0.034, 0.5], [0.255, 0.293, 0.026, 0.026, 0.5], [0.247, 0.31, 0.03, 0.026, 0.5], [0.241, 0.325, 0.026, 0.019, 0.5]], S, 0, 0.85), COAT, head);
  for (const s of [-1, 1]) {
    add(ball(0.02, s * 0.05, 0.297, 0.206, 1.25, 0.35, 0.65, s * -0.25, fine ? 7 : 4, fine ? 5 : 3), COAT, head);
    if (fine) { add(ball(0.0072, s * 0.0355, 0.295, 0.243, 0.7, 1, 1, 0, 6, 4), DARK, head); add(ball(0.004, s * 0.013, 0.246, 0.33, 1, 0.8, 0.6, 0, 5, 3), '#5b2f2a', head); }
    const horn = loft([[0, 0, 0.0065, 0.0065, Math.PI / 2], [0.02, 0, 0.005, 0.005, Math.PI / 2], [0.038, 0.004, 0.001, 0.001, Math.PI / 2]], fine ? 5 : 3); add(horn.rotateZ(s * -0.75).translate(s * 0.02, 0.314, 0.206), HORN, head);
    const flat = Math.PI / 2, phase = (f) => (s * f > 0 ? 1 : 1 + Math.PI);
    add(loft([[0.21, 0.1, 0.02, 0.034, flat], [0.15, 0.1, 0.019, 0.026, flat], [0.095, 0.103, 0.0135, 0.016, flat], [0.075, 0.102, 0.0115, 0.013, flat], [0.03, 0.1, 0.011, 0.012, flat], [0.018, 0.103, 0.015, 0.018, flat], [0, 0.106, 0.0165, 0.021, flat]], L, s * 0.04), COAT, [phase(1), 0, 0, 0]);
    add(loft([[0.225, -0.115, 0.02, 0.05, flat], [0.16, -0.122, 0.022, 0.042, flat], [0.115, -0.138, 0.0145, 0.022, flat], [0.09, -0.146, 0.0115, 0.0145, flat], [0.03, -0.134, 0.011, 0.012, flat], [0.018, -0.131, 0.015, 0.018, flat], [0, -0.128, 0.0165, 0.021, flat]], L, s * 0.043), COAT, [phase(-1), 0, 0, 0]);
  }
  add(ball(0.034, 0, 0.13, -0.082, 0.95, 0.75, 1.15, 0, fine ? 8 : 5, fine ? 6 : 3), PINK, [0, 0, 0, 0]);
  const swing = (v) => [0, 0, 0, Math.max(0, (0.25 - v.y) / 0.15)];
  add(loft([[0.262, -0.165, 0.007, 0.007, 0.8], [0.255, -0.184, 0.006, 0.006, 1.2], [0.19, -0.191, 0.0045, 0.0045, Math.PI / 2], [0.13, -0.191, 0.004, 0.004, Math.PI / 2]], fine ? 5 : 3), COAT, swing);
  add(loft([[0.135, -0.191, 0.005, 0.005, Math.PI / 2], [0.11, -0.192, 0.012, 0.012, Math.PI / 2], [0.078, -0.192, 0.002, 0.002, Math.PI / 2]], fine ? 6 : 3), '#2b1f19', swing);
  return (made[fine] = mergeGeometries(list));
}

const glsl = (hex) => `vec3(${new THREE.Color(hex).toArray().map((x) => x.toFixed(4)).join(', ')})`;
let mat = null;
/** Per cow: `gait` > 0 = way gone, -1…0 = how far the head is down in the grass, -2…-3 = how far she has lain down; instance colour = (a number of her own 0…1, coat 0 black and white, 0.5 chestnut with a white face, 1 fawn, 0). */
export function cowMaterial() {
  if (mat) return mat; mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const turn = (v, at) => `{ vec2 q = ${v}.yz${at ? ' - vec2(0.3, 0.205)' : ''}; q = mat2(hc, hs, -hs, hc) * q; ${v}.yz = q${at ? ' + vec2(0.3, 0.205)' : ''}; q = ${v}.yz${at ? ' - vec2(0.235, 0.12)' : ''}; q = mat2(nc, ns, -ns, nc) * q; ${v}.yz = q${at ? ' + vec2(0.235, 0.12)' : ''}; }`;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime;
    sh.vertexShader = 'uniform float uTime; attribute vec4 part; attribute float gait; varying vec4 vCow; varying vec2 vCoat;\n' + sh.vertexShader
      .replace('#include <color_vertex>', 'vColor = color; vCoat = instanceColor.xy; vCow = vec4(position, part.z);')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float sits = max(0.0, -gait - 2.0), down = gait < -1.5 ? 0.12 * sits * (0.5 + 0.5 * sin(uTime * 0.5 + instanceColor.x * 60.0)) : max(0.0, -gait), nod = down * (1.3 + 0.05 * sin(uTime * 2.3 + instanceColor.x * 40.0)) * part.y, up = -0.5 * down * part.z;
        float nc = cos(nod), ns = sin(nod), hc = cos(up), hs = sin(up); if (part.y > 0.0) ${turn('objectNormal', false)}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (part.y > 0.0) ${turn('transformed', true)}
        if (part.x > 0.5 && gait > 0.0) { float w = gait * 20.0 + part.x - 1.0, low = max(0.0, 0.17 - position.y); transformed.z += sin(w) * 0.4 * low; transformed.y += max(0.0, cos(w)) * 0.12 * low; }
        if (sits > 0.0) { // the legs fold under her, front and back alike: the thigh swings forward, the shin back below it
          if (part.x > 0.5) { float hip = position.z > 0.0 ? 0.1 : -0.125, a = 1.25 * sits, b = -1.4 * sits; vec2 thigh = vec2(sin(a), -cos(a)) * 0.075, q = vec2(position.z - hip, position.y - 0.155); // (z, y)
            if (position.y > 0.08) q = vec2(q.x * cos(a) - q.y * sin(a), q.y * cos(a) + q.x * sin(a)); else { q.y += 0.075; q = thigh + vec2(q.x * cos(b) - q.y * sin(b), q.y * cos(b) + q.x * sin(b)); }
            transformed.z = hip + q.x; transformed.y = max(0.004, 0.155 - 0.1 * sits + q.y); transformed.x += sign(position.x) * 0.022 * sits; }
          else transformed.y -= 0.1 * sits;
          if (part.w > 0.0) { transformed.y = max(transformed.y, 0.012); transformed.z -= 0.05 * part.w * sits; } }
        transformed.x += part.w * part.w * 0.035 * sin(uTime * 1.9 + instanceColor.x * 50.0);`);
    sh.fragmentShader = 'varying vec4 vCow; varying vec2 vCoat;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
      vec3 coat = vColor;
      if (vColor.r > 1.5) {
        vec3 p = vCow.xyz; float s = vCoat.x * 40.0, head = vCow.w; vec3 q = p * vec3(24.0, 20.0, 25.0) + vec3(s, s * 1.7, s * 2.3); q += 0.9 * sin(q.yzx * 0.8 + s);
        float n = sin(q.x) + sin(q.y) + sin(q.z) + 0.25 * sin(q.z * 2.7 + q.x * 1.9), w = fwidth(n) + 0.04, blaze = smoothstep(0.013, 0.008, abs(p.x) - 0.12 * max(0.0, p.z - 0.27)) * step(0.5, head);
        if (vCoat.y < 0.25) { float dark = smoothstep(-w, w, n - 0.1); dark = mix(dark, 1.0 - blaze, step(0.5, head)); dark *= smoothstep(0.085, 0.1, p.y); coat = mix(${glsl('#efe9dd')}, ${glsl('#2a2220')}, dark); }
        else if (vCoat.y < 0.75) { float white = max(max(step(0.5, head) * step(abs(p.x), 0.05) * smoothstep(0.2, 0.215, p.z), smoothstep(0.15, 0.13, p.y) * step(abs(p.x), 0.05) * step(0.115, p.y)), smoothstep(0.075, 0.06, p.y)); coat = mix(${glsl('#74422c')} * (0.92 + 0.08 * n), ${glsl('#eee4d3')}, white); }
        else { float low = smoothstep(0.12, 0.05, p.y); coat = mix(${glsl('#bf8f58')} * (0.95 + 0.06 * n), ${glsl('#6e4a2c')}, max(low, step(0.5, head) * smoothstep(0.25, 0.3, p.z) * 0.8)); coat = mix(coat, ${glsl('#e3cba4')}, smoothstep(0.17, 0.125, p.y) * step(0.11, p.y) * 0.7); }
        if (head > 0.5) coat = mix(coat, ${glsl('#d8a294')}, smoothstep(0.302, 0.31, p.z));
        coat = mix(coat, ${glsl('#2a211b')}, smoothstep(0.02, 0.016, p.y)); // hooves
        coat *= mix(0.72, 1.0, smoothstep(0.1, 0.19, p.y)); // less light below the belly
      }
      diffuseColor.rgb *= coat;`);
  };
  mat.customProgramCacheKey = () => 'cow'; return veil(mat);
}
