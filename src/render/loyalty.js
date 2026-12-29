// How the people of a town feel: small signs above it, a face for happiness, a sword and a shield whose rings fill up with offense and defense, a gold star above those of a capital, pennants over the roofs of a happy town,
// and a pulsing ring in the rival's color around a town that is about to be won over. Few draw calls for all towns together.
import * as THREE from 'three';
import { fogUniforms, FOG_GLSL, veilAt } from './fog.js';
import { windUniforms } from './wind.js';
import { Batch, materials } from './people.js';
import { kit, merge } from './houseModels.js';

const HAPPY = 0.7, SPAN = 0.14; // from which happiness on the town shows it; half the length of a string of pennants
/** How large a sign is (GLSL, in map units) at the distance d from the camera, and how it fades out far away. The pause signs (src/play/pieces.js) use the same. */
export const SIGN_SIZE = 'clamp(d * 0.0245, 0.06, 0.32)', SIGN_FADE = '1.0 - smoothstep(15.0, 24.0, d)';
const FULL = 10; // with this much offense or defense a ring is full

/** Pictures for the signs, the same as in the menus: a sad, a calm and a smiling face, sword and shield. */
let sheetOfIcons = null;
function icons() {
  if (sheetOfIcons) return sheetOfIcons; const S = 128, canvas = document.createElement('canvas'), c = canvas.getContext('2d'), ink = '#3a281c'; canvas.width = S * 5; canvas.height = S; c.lineJoin = c.lineCap = 'round';
  const cell = (k, f) => { c.save(); c.translate(k * S, 0); c.scale(S / 64, S / 64); f(); c.restore(); }, draw = (path, fill, wide = 0, line = ink) => { const p = new Path2D(path); if (fill) { c.fillStyle = fill; c.fill(p); } if (wide) { c.strokeStyle = line; c.lineWidth = wide; c.stroke(p); } };
  ['M20 47 Q32 35 44 47', 'M21 42 H43', 'M18 37 Q32 54 46 37'].forEach((mouth, k) => cell(k, () => { draw('M6 32 A26 26 0 1 1 58 32 A26 26 0 1 1 6 32 Z', k ? '#ffd04a' : '#f0a27e', 4); for (const x of [23, 41]) { c.beginPath(); c.ellipse(x, 26, 4.2, 5.6, 0, 0, 7); c.fillStyle = ink; c.fill(); } draw(mouth, null, 5); }));
  cell(3, () => { for (const [p, fill] of [['M58 6 L56 19 L28 47 L17 36 L45 8 Z', '#c3d0d8'], ['M10 34 L15 29 L35 49 L30 54 Z', '#ffd166'], ['M16 42 L22 48 L12 58 L6 52 Z', '#a8683a']]) draw(p, fill, 4.5); });
  cell(4, () => { draw('M32 4 C40 10 49 12 57 12 C58 36 50 52 32 60 C14 52 6 36 7 12 C15 12 24 10 32 4 Z', '#4a93bd', 5); draw('M32 11 V53 C19 46 13 34 13 18 C20 18 26 15 32 11 Z', '#9fd0e8'); });
  sheetOfIcons = new THREE.CanvasTexture(canvas); sheetOfIcons.colorSpace = THREE.SRGBColorSpace; sheetOfIcons.anisotropy = 4; return sheetOfIcons;
}

/** Two crossed strings of pennants on poles, white and in the player's color. Sizes in map units. */
let model = null;
function pennants() {
  if (model) return model; const K = kit(31), cloth = [], tri = (to, color, x, y, z, turn) => { const s = new THREE.Shape([[-0.0095, 0], [0.0095, 0], [0, -0.024]].map(([a, b]) => new THREE.Vector2(a, b))); K.add(new THREE.ShapeGeometry(s), color, x, y, z, { ry: turn, to, jitter: 0 }); };
  for (const turn of [0.785, 2.356]) {
    const c = Math.cos(turn), s = Math.sin(turn), n = 11, y = (t) => 0.165 - 0.035 * (1 - t * t);
    for (const e of [-1, 1]) K.cyl(0.0022, 0.003, 0.172, '#5a4129', c * e * SPAN, 0.086, -s * e * SPAN, { seg: 5 });
    for (let k = 0; k < n; k++) { const t = ((k + 0.5) / n) * 2 - 1; tri(k % 2 ? K.solid : cloth, k % 2 ? '#f6efdc' : '#ffffff', c * t * SPAN, y(t), -s * t * SPAN, turn); }
    for (let k = 0; k < n; k++) { const a = (k / n) * 2 - 1, b = ((k + 1) / n) * 2 - 1, l = (b - a) * SPAN; K.box(l * 1.02, 0.0016, 0.0016, '#4a3a2a', c * (a + b) / 2 * SPAN, (y(a) + y(b)) / 2, -s * (a + b) / 2 * SPAN, { ry: turn, rz: Math.atan2(y(b) - y(a), l), jitter: 0 }); }
  }
  for (const g of cloth) g.deleteAttribute('color'); return (model = { solid: merge(K.solid), cloth: merge(cloth) });
}

export function createLoyalty(map, R) {
  const group = new THREE.Group(), X = materials(), o = new THREE.Object3D(), col = new THREE.Color(), U = { ...fogUniforms, uTime: windUniforms.uTime }; let list = [], sheets = [];
  const strings = [new Batch(group, pennants().solid, X.roof, { shadow: false }), new Batch(group, pennants().cloth, X.cloth, { shadow: false })];
  const card = new THREE.PlaneGeometry(1, 1), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  function sheet(base, data, opt, order) { // data: name → [size, numbers]
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index.clone(); g.setAttribute('position', base.attributes.position.clone()); /* its own, because sheets are disposed of one by one */ for (const [k, [n, a]] of Object.entries(data)) { g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), n)); g.instanceCount = a.length / n; }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, ...opt })); m.frustumCulled = false; m.renderOrder = order; group.add(m); sheets.push(m);
  }
  function rings(all, colors) {
    const at = [], tint = []; for (const t of all) { at.push(t.x, t.high + 0.012, t.z, t.r); col.set(colors[t.danger] ?? '#ffffff'); tint.push(col.r, col.g, col.b); }
    sheet(flat, { at: [4, at], tint: [3, tint] }, { depthTest: false,
      vertexShader: `${FOG_GLSL} attribute vec4 at; attribute vec3 tint; varying vec2 vP; varying vec3 vC; void main() { vC = tint; vP = position.xz * 2.0 * (at.w + 0.16); gl_Position = projectionMatrix * viewMatrix * vec4(at.x + vP.x, at.y, at.z + vP.y, 1.0); vP /= at.w; ${veilAt('at.xz')} }`,
      fragmentShader: `uniform float uTime; varying vec2 vP; varying vec3 vC; void main() { float r = length(vP), e = fwidth(r), beat = 0.5 + 0.5 * sin(uTime * 3.2), w = 0.05, at = 1.12 + 0.06 * beat, dash = smoothstep(0.2, 0.3, abs(fract(atan(vP.y, vP.x) / 6.28318 * 14.0 + uTime * 0.12) - 0.5) * 2.0);
        float line = (1.0 - smoothstep(w - e, w + e, abs(r - at))) * dash, rim = (1.0 - smoothstep(w + 0.03 - e, w + 0.03 + e, abs(r - at))) * dash, a = max(line * 0.95, rim * 0.5) * (0.65 + 0.35 * beat); if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.03), vC, line), a);
        #include <colorspace_fragment>
      }` }, 5);
  }
  /** The sign: a face, and beside it a sword and a shield, each in a ring that fills up clockwise from the top. */
  function signs(all, colors) {
    const at = [], show = [], tint = [], part = (n) => (n == null ? -1 : Math.max(0, Math.min(1, n / FULL))); for (const t of all) {
      at.push(t.x, t.top + 0.07, t.z, t.danger == null ? 0 : 1); col.set(colors[t.danger] ?? '#ffffff'); tint.push(col.r, col.g, col.b);
      show.push(t.happiness == null ? -1 : t.happiness > 0.501 ? 2 : t.happiness < 0.499 ? 0 : 1, part(t.offense), t.defense == null ? t.loyalty ?? -1 : part(t.defense));
    }
    U.uIcons ??= { value: icons() };
    sheet(card, { at: [4, at], show: [3, show], tint: [3, tint] }, { depthTest: false,
      vertexShader: `${FOG_GLSL} attribute vec4 at; attribute vec3 tint, show; uniform float uTime; varying vec2 vP; varying vec3 vC, vS; varying float vA, vD; void main() { vP = vec2((position.x + 0.5) * 3.0, position.y + 0.5); vS = show; vC = tint; vD = at.w; vec4 mv = viewMatrix * vec4(at.xyz, 1.0); float d = -mv.z, s = ${SIGN_SIZE} * (1.0 + at.w * (0.08 + 0.07 * sin(uTime * 3.2)));
        vA = mix(${SIGN_FADE}, 1.0, at.w); mv.y += s * 0.6; mv.xy += position.xy * vec2(3.0, 1.0) * s; gl_Position = projectionMatrix * mv; ${veilAt('at.xz')} }`,
      fragmentShader: `uniform sampler2D uIcons; varying vec2 vP; varying vec3 vC, vS; varying float vA, vD; void main() {
        float i = clamp(floor(vP.x), 0.0, 2.0), m = i < 0.5 ? vS.x : i < 1.5 ? vS.y : vS.z, e = fwidth(vP.y) * 1.6; vec2 p = (vec2(vP.x - i, vP.y) - 0.5) * 2.06; float r = length(p); if (m < 0.0 || r > 1.0) discard;
        vec3 good = vec3(0.12, 0.5, 0.1), fair = vec3(0.92, 0.58, 0.04), bad = vec3(0.68, 0.06, 0.03), c = m > 0.5 ? mix(fair, good, smoothstep(0.5, 0.8, m)) : mix(bad, fair, smoothstep(0.15, 0.5, m));
        float turn = atan(p.x, p.y) / 6.28318; turn = turn < 0.0 ? turn + 1.0 : turn; // clockwise from the top
        vec3 color = vec3(0.95, 0.9, 0.78); if (i > 0.5) color = mix(color, turn < m ? c : vec3(0.36, 0.33, 0.29), smoothstep(0.64 - e, 0.64 + e, r));
        float size = i < 0.5 ? 1.14 : i < 1.5 ? 0.64 : 0.6; vec2 u = p / size * 0.5 + 0.5, w = vec2((i < 0.5 ? m : i + 2.0) + clamp(u.x, 0.0, 1.0), clamp(u.y, 0.0, 1.0)) / vec2(5.0, 1.0); vec4 icon = texture2D(uIcons, w, -0.6); color = mix(color, icon.rgb, icon.a);
        float rim = mix(0.93, 0.88, vD); color = mix(color, mix(vec3(0.03, 0.025, 0.02), vC, vD), smoothstep(rim - e, rim + e, r)); gl_FragColor = vec4(color, vA * (1.0 - smoothstep(1.0 - 2.0 * e, 1.0, r)));
        #include <colorspace_fragment>
      }` }, 9);
  }
  /** A gold star over the signs of a capital. It stays when the signs fade out far away, so that the capitals can be found on the whole map. */
  function stars(all) {
    sheet(card, { at: [4, all.flatMap((t) => [t.x, t.top + 0.07, t.z, t.danger == null ? 0 : 1])], over: [1, all.map((t) => +told(t))] }, { depthTest: false,
      vertexShader: `${FOG_GLSL} attribute vec4 at; attribute float over; uniform float uTime; varying vec2 vP; void main() { vP = position.xy * 2.0; vec4 mv = viewMatrix * vec4(at.xyz, 1.0); float d = -mv.z, s = ${SIGN_SIZE} * (1.0 + at.w * (0.08 + 0.07 * sin(uTime * 3.2)));
        mv.y += s * (0.6 + 0.92 * over * (1.0 - smoothstep(15.0, 24.0, d) * (1.0 - at.w))); mv.xy += position.xy * max(s, d * 0.018) * 1.12; gl_Position = projectionMatrix * mv; ${veilAt('at.xz')} }`,
      fragmentShader: `varying vec2 vP; void main() { // distance to a star with five points, below 0 inside
        vec2 p = vP; p.y -= -0.06; const vec2 a = vec2(0.809017, -0.587785), b = vec2(-0.809017, -0.587785); float R = 0.8; p.x = abs(p.x); p -= 2.0 * max(dot(a, p), 0.0) * a; p -= 2.0 * max(dot(b, p), 0.0) * b; p.x = abs(p.x); p.y -= R;
        vec2 c = 0.5 * vec2(-a.y, a.x) - vec2(0.0, 1.0); float h = clamp(dot(p, c) / dot(c, c), 0.0, R), r = length(p - c * h) * sign(p.y * c.x - p.x * c.y) - 0.06, e = fwidth(vP.y) * 0.9; if (r > 0.12) discard;
        vec3 gold = mix(vec3(0.95, 0.42, 0.02), vec3(1.0, 0.72, 0.1), smoothstep(-0.5, 0.45, vP.y)); gl_FragColor = vec4(mix(gold, vec3(0.045, 0.022, 0.01), smoothstep(-e, e, r)), 1.0 - smoothstep(0.12 - 2.0 * e, 0.12, r));
        #include <colorspace_fragment>
      }` }, 10);
  }
  const told = (t) => t.loyalty != null || t.defense != null || t.happiness != null;
  return {
    group,
    /** towns: [{ id, player, cell, kind, offense, defense, happiness, danger, capital }], circles: where they stand and how large they are */
    set(towns, circles, colors) {
      const now = JSON.stringify([towns.map((t) => [t.id, t.player, t.cell, t.kind, t.loyalty ?? null, t.offense ?? null, t.defense ?? null, t.happiness ?? null, t.danger ?? null, !!t.capital]), circles, colors]); if (now === this.known) return; this.known = now;
      for (const m of sheets) { group.remove(m); m.geometry.dispose(); m.material.dispose(); } sheets = [];
      const spot = new Map(circles.filter((c) => !c.part).map((c) => [c.id, c])); list = towns.filter((t) => (told(t) || t.capital || t.danger != null) && spot.has(t.id)).map((t) => {
        const { x, z, r } = spot.get(t.id); let low = 9, high = 0.01; for (let k = 0; k < 13; k++) { const d = k ? r : 0, y = R.heightAt(x + Math.cos(k * 0.5236) * d, z + Math.sin(k * 0.5236) * d); low = Math.min(low, y); high = Math.max(high, y); }
        return { ...t, x, z, r, high, mid: Math.max(R.heightAt(x, z), 0.01), top: Math.max(R.heightAt(x, z), 0.01) + (t.kind === 'city' ? 0.25 : 0.14) };
      });
      const happy = list.filter((t) => t.happiness >= HAPPY && t.danger == null), risk = list.filter((t) => t.danger != null);
      for (const b of strings) { b.begin(happy.length); for (const t of happy) { o.position.set(t.x, t.mid, t.z); o.scale.setScalar(t.r / 0.18); o.scale.y = t.kind === 'city' ? 1.15 : 1; o.updateMatrix(); b.add(o.matrix, b === strings[1] ? col.set(colors[t.player] ?? '#ffffff') : null); } b.end(); }
      if (risk.length) rings(risk, colors); const known = list.filter(told); if (known.length) signs(known, colors); const first = list.filter((t) => t.capital); if (first.length) stars(first);
    },
    dispose() { for (const b of strings) b.dispose(); for (const m of sheets) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
