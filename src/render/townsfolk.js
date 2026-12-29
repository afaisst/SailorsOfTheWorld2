// The people of towns and cities: actors, audience, traders, children, guards and builders at the buildings, and townspeople who stroll along the lanes.
// All of them are one small jointed figure, drawn as two instanced meshes; the vertex shader moves arms, legs and head, so only the strollers cost anything per frame.
import * as THREE from 'three';
import { TILE, CORE, townMiddle } from '../map/townPlan.js';
import { mulberry32 } from '../core/noise.js';
import { windUniforms } from './wind.js';
import { veil } from './fog.js';
import { seasonUniforms, seasonNow } from './season.js';
import { kit, merge } from './houseModels.js';
import { shadeGeo, materials } from './people.js';
import { BUILT, TALL } from './townModels.js';

/** What somebody is doing. */
export const ACT = { idle: 0, walk: 1, actor: 2, seat: 3, trade: 4, child: 5, teach: 6, hammer: 7, guard: 8, draw: 9 };
const FAR = 18, STILL = 9; // from further away nobody sees them; from further away strollers stand still
const SPEED = 0.021, STRIDE = 330; // map units per second; swing of the legs per map unit
const RING = 0.036, RIGHT = 0.0052, INSIDE = 0.02; // the way round the well; how far right of the middle of a lane people keep; how far from the wall they turn round
const WEAR = ['#a8443a', '#3f6d8f', '#5d7f45', '#c79a3f', '#7b5a86', '#d8cbb0', '#8a5a3a', '#4f8a86', '#c77a5a'].map((c) => new THREE.Color(c));

let figure = null;
/** 0.27 high in model units, facing +Z. limb: (1 leg, 2 arm, 3 head, 4 hat, 5 hair, 6 skirt, 7 hammer, 0 the rest; side; 1 = takes the colour of the clothes) */
function person() {
  if (figure) return figure; const K = kit(4), out = K.solid, part = (kind, side, tint, f) => { const n = out.length; f(); for (const g of out.slice(n)) { const c = g.attributes.position.count, a = new Float32Array(c * 3); for (let i = 0; i < c; i++) a.set([kind, side, tint], i * 3); g.setAttribute('limb', new THREE.BufferAttribute(a, 3)); } };
  for (const s of [-1, 1]) {
    part(1, s, 0, () => K.box(0.034, 0.1, 0.04, '#5a4636', s * 0.024, 0.05, 0));
    part(2, s, 1, () => K.box(0.026, 0.055, 0.03, '#ffffff', s * 0.053, 0.172, 0)); part(2, s, 0, () => K.box(0.022, 0.042, 0.026, '#d9a679', s * 0.053, 0.125, 0));
  }
  part(0, 0, 1, () => K.add(new THREE.CylinderGeometry(0.034, 0.052, 0.12, 8, 1), '#ffffff', 0, 0.15, 0, { jitter: 0.1 }));
  part(6, 0, 1, () => K.add(new THREE.CylinderGeometry(0.044, 0.07, 0.09, 8, 1), '#e6e6e6', 0, 0.062, 0, { jitter: 0.1 }));
  part(3, 0, 0, () => K.add(new THREE.SphereGeometry(0.036, 8, 6), '#e0b088', 0, 0.245, 0, { jitter: 0.05 }));
  part(4, 0, 0, () => { K.add(new THREE.CylinderGeometry(0.058, 0.062, 0.01, 9), '#d8b765', 0, 0.262, 0); K.add(new THREE.CylinderGeometry(0.026, 0.034, 0.03, 8), '#d8b765', 0, 0.279, 0); });
  part(5, 0, 0, () => K.add(new THREE.SphereGeometry(0.041, 8, 4, 0, 6.2832, 0, 1.75), '#ffffff', 0, 0.249, -0.006));
  part(7, 1, 0, () => { K.box(0.012, 0.012, 0.09, '#8a6540', 0.053, 0.106, 0.03); K.box(0.02, 0.04, 0.024, '#6d6f74', 0.053, 0.106, 0.075); });
  return (figure = merge(out, ['limb']));
}

const HEAD = /* glsl */ `attribute vec3 limb, wear; attribute vec4 act; uniform float uTime, uShome;
  vec2 folkTurn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c + v.y * s, v.y * c - v.x * s); }
  float hump(float a, float b, float x) { return smoothstep(a, b, x); }
  // act: what they do, their own beat, swing of the legs, looks (+1 = hair instead of a hat, +2 = a skirt)
  void folk(inout vec3 p, inout vec3 n) {
    float k = act.x, h = act.y, t = uTime * (0.85 + 0.3 * fract(h * 0.37)) + h * 7.0, legs = 0.0, fl = 0.0, fr = 0.0, side = 0.12, sit = 0.0, lean = 0.0, yaw = 0.0, look = 0.55 * sin(t * 0.47) * sin(t * 0.21 + 1.0), hop = 0.0; vec2 go = vec2(0.0);
    if (k < 0.5) { yaw = 0.35 * sin(t * 0.31); float g = hump(0.55, 0.85, sin(t * 0.7)); fr = g * (1.3 + 0.35 * sin(t * 6.0)); fl = hump(0.8, 0.95, sin(t * 0.43 + 2.0)) * 1.1; lean = 0.05 * sin(t * 0.8); }
    else if (k < 1.5) { float w = sin(act.z); legs = 0.65 * w; fl = 0.55 * w; fr = -fl; hop = 0.008 * abs(cos(act.z)); lean = 0.06; }
    else if (k < 2.5) { float w = cos(t * 0.8); go = vec2(0.09 * sin(t * 0.8), 0.03 * sin(t * 0.53)); legs = 0.45 * sin(t * 7.0) * w; yaw = 0.7 * sin(t * 0.6 + 1.0); fl = 1.25 + 1.25 * sin(t * 1.3); fr = 1.25 + 1.25 * sin(t * 1.7 + 2.0); side = 0.5 + 0.3 * sin(t * 0.9);
      float b = hump(0.86, 0.97, sin(t * 0.33)); lean = b * 1.05; fl *= 1.0 - b; fr = mix(fr, 0.9, b); yaw *= 1.0 - b; legs *= 1.0 - b; }
    else if (k < 3.5) { sit = 1.0; float c = hump(0.25, 0.5, sin(uTime * 0.42 + h * 0.6)), u = hump(0.9, 0.97, sin(uTime * 0.27 + h * 1.3)); fl = fr = mix(mix(0.55, 1.45, c), 2.75 + 0.25 * sin(t * 9.0), u); side = mix(mix(0.05, -0.5 + 0.42 * abs(sin(t * 9.0)), c), 0.25, u); lean = 0.1 * sin(t * 0.7); hop = u * 0.02 * abs(sin(t * 6.0)); }
    else if (k < 4.5) { yaw = 0.55 * sin(t * 0.5); fr = 0.95 + 0.6 * sin(t * 2.1) * hump(-0.2, 0.4, sin(t * 0.6)); fl = 0.6 + 0.5 * sin(t * 1.4 + 1.0); side = 0.2; lean = 0.1 + 0.12 * sin(t * 0.9); }
    else if (k < 5.5) { float a = t * 1.5; go = 0.11 * vec2(cos(a), sin(a)); yaw = -a; legs = 0.85 * sin(t * 13.0); hop = 0.03 * abs(cos(t * 13.0)); fl = 1.4 + 1.2 * sin(t * 2.3); fr = 1.4 + 1.2 * sin(t * 2.3 + 0.8); side = 0.6; }
    else if (k < 6.5) { yaw = 0.35 * sin(t * 0.45); fr = 1.55 + 0.3 * sin(t * 2.4); fl = 0.5 + 0.4 * sin(t * 1.1); side = 0.15; }
    else if (k < 7.5) { float s = fract(t * 0.95), on = hump(-0.55, -0.35, sin(t * 0.37)), up = hump(0.0, 0.55, s) - hump(0.68, 0.8, s); fr = mix(0.2, 0.75 + 1.9 * up, on); fl = mix(0.3, 0.8, on); lean = on * (0.3 - 0.25 * up); look *= 1.0 - on; }
    else if (k < 8.5) { float s = fract(t * 0.055) * 4.0, m = mod(s, 2.0), w = hump(0.0, 1.0, min(m, 1.0)), x = s < 2.0 ? w : 1.0 - w, moving = step(m, 1.0) * smoothstep(0.0, 0.1, m) * smoothstep(1.0, 0.9, m); go.x = (x - 0.5) * 0.32; yaw = moving * (s < 2.0 ? 1.5708 : -1.5708); legs = 0.5 * moving * sin(t * 6.5); fl = legs; fr = 0.35; }
    else { fl = 1.3 + 0.7 * sin(t * 2.2); fr = 1.3 - 0.7 * sin(t * 2.2); lean = 0.22 + 0.08 * sin(t * 4.4); look = 0.0; }
    float q = limb.x, e = limb.y;
    bool bald = mod(act.w, 2.0) > 0.5, robe = act.w > 1.5 && sit < 0.5;
    if ((q == 4.0 && bald) || (q == 5.0 && !bald) || (q == 6.0 && !robe) || (q == 7.0 && (k < 6.5 || k > 7.5))) p = vec3(0.0, 0.15, 0.0);
    else if (q == 1.0) { float f = sit > 0.5 ? 1.5 : e * legs; p.y -= 0.095; p.yz = folkTurn(p.yz, f); n.yz = folkTurn(n.yz, f); p.y += 0.095; }
    else {
      if (q == 2.0 || q == 7.0) { float f = e < 0.0 ? fl : fr; p -= vec3(e * 0.05, 0.195, 0.0); p.yx = folkTurn(p.yx, e * side); n.yx = folkTurn(n.yx, e * side); p.yz = folkTurn(p.yz, f); n.yz = folkTurn(n.yz, f); p += vec3(e * 0.05, 0.195, 0.0); }
      else if (q >= 3.0 && q < 5.5) { p.xz = folkTurn(p.xz, -look); n.xz = folkTurn(n.xz, -look); }
      if (q != 6.0) { p.y -= 0.095; p.yz = folkTurn(p.yz, -lean); n.yz = folkTurn(n.yz, -lean); p.y += 0.095; } else p.z += (0.107 - p.y) * 0.25 * legs;
    }
    p.y += hop - sit * 0.06; p.xz = folkTurn(p.xz, -yaw); n.xz = folkTurn(n.xz, -yaw); p.xz += go;
    float dice = fract(act.y * 0.618) * 0.7; p *= 1.0 - smoothstep(dice, dice + 0.3, uShome); // they go inside one after the other, as in outside()
  }
`;
let mat = null;
function material() {
  if (mat) return mat; mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime; sh.uniforms.uShome = seasonUniforms.uShome;
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      if (limb.z > 0.5) vColor *= wear; if (limb.x == 5.0) { float c = fract(act.y * 3.7); vColor *= c < 0.35 ? vec3(0.05, 0.03, 0.02) : c < 0.65 ? vec3(0.2, 0.09, 0.03) : c < 0.88 ? vec3(0.55, 0.33, 0.1) : vec3(0.5); }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 posed = position; folk(posed, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = posed;');
  };
  mat.customProgramCacheKey = () => 'townsfolk'; return veil(mat);
}

/** How much of somebody is still outside, 0 to 1: in hard frost everybody goes inside. beat: their own number. */
const outside = (beat) => { const d = (beat * 0.618 % 1) * 0.7, x = Math.min(1, Math.max(0, (seasonNow('home') - d) / 0.3)); return 1 - x * x * (3 - 2 * x); };

/** Figures of one kind of upkeep: matrices, clothes and what they do. */
class Crowd {
  constructor(group) { this.group = group; this.cap = 0; this.n = 0; this.mesh = null; }
  begin(n) {
    this.n = 0; if (n <= this.cap) return; this.dispose(); this.cap = Math.max(24, Math.ceil(n * 1.5)); const g = new THREE.BufferGeometry(), src = person(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    this.act = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); this.wear = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3); g.setAttribute('act', this.act); g.setAttribute('wear', this.wear);
    this.mesh = new THREE.InstancedMesh(g, material(), this.cap); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.group.add(this.mesh);
  }
  add(m, c, act, beat, swing, look) { const i = this.n++; this.mesh.setMatrixAt(i, m); this.wear.setXYZ(i, c.r, c.g, c.b); this.act.setXYZW(i, act, beat, swing, look); }
  end() { const { mesh } = this; if (!mesh) return; mesh.count = this.n; mesh.visible = this.n > 0; mesh.instanceMatrix.needsUpdate = this.act.needsUpdate = this.wear.needsUpdate = true; }
  dispose() { if (!this.mesh) return; this.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mesh = null; }
}

/** The lanes of a town: { at: [[x, z]] from its middle, next: [[numbers of neighbours]], long: tiles of lane }. They run between any two different buildings, and round the well. */
export function lanes(t) {
  const plots = new Map(CORE.map((c, k) => [String(c), `core${k}`])); for (const q of t.refineries) for (const c of q.tiles) plots.set(String(c), q.slot);
  const id = (i, j) => plots.get(`${i},${j}`), nodes = new Map(), at = [], next = []; let long = 0;
  const node = (i, j) => { const k = `${i},${j}`; if (!nodes.has(k)) { nodes.set(k, at.length); at.push([i * TILE, j * TILE]); next.push([]); } return nodes.get(k); }, join = (a, b) => { next[a].push(b); next[b].push(a); };
  const ring = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => { at.push([a * RING, b * RING]); next.push([]); return at.length - 1; }), side = (a, b) => ring[a > 0 ? 0 : b > 0 ? 1 : a < 0 ? 2 : 3]; ring.forEach((a, k) => join(a, ring[(k + 1) % 4]));
  const edge = (i, j, di, dj, p, q) => { if (p === undefined || q === undefined || p === q) return; long++; const a = i || j ? node(i, j) : side(di, dj), b = i + di || j + dj ? node(i + di, j + dj) : side(-di, -dj); join(a, b); };
  const seen = [...plots.keys()].map((k) => k.split(',').map(Number)); for (const [i, j] of seen) { edge(i + 1, j, 0, 1, id(i, j), id(i + 1, j)); edge(i, j + 1, 1, 0, id(i, j), id(i, j + 1)); }
  for (const [k, n] of nodes) { // where a lane ends at the wall they stop before it
    const [i, j] = k.split(',').map(Number); if (id(i, j) !== undefined && id(i - 1, j) !== undefined && id(i, j - 1) !== undefined && id(i - 1, j - 1) !== undefined) continue;
    let x = 0, z = 0; for (const b of next[n]) { x += Math.sign(Math.round((at[b][0] - i * TILE) * 99)); z += Math.sign(Math.round((at[b][1] - j * TILE) * 99)); } const l = Math.hypot(x, z); if (l) { at[n] = [i * TILE + x / l * INSIDE, j * TILE + z / l * INSIDE]; }
  }
  return { at, next, long };
}

export function createTownsfolk(map, R) {
  const { grid } = map, group = new THREE.Group(), still = new Crowd(group), moving = new Crowd(group), m = new THREE.Matrix4(), o = new THREE.Object3D();
  let walkers = new Map(), shades = null, seen = null, home = 0;
  const clothes = (rand, own) => (rand() < 0.22 && own ? own : WEAR[Math.floor(rand() * WEAR.length)]);
  /** The next corner: rarely straight back, and no further than the lane goes. */
  function onward(w, net) {
    const ways = net.next[w.to], fresh = ways.filter((n) => n !== w.from), n = (fresh.length ? fresh : ways)[Math.floor(w.rand() * (fresh.length || ways.length))]; w.from = w.to; w.to = n; aim(w, net);
  }
  function aim(w, net) { const [ax, az] = net.at[w.from], [bx, bz] = net.at[w.to], d = Math.hypot(bx - ax, bz - az) || 1; w.tx = bx - (bz - az) / d * w.keep; w.tz = bz + (bx - ax) / d * w.keep; }
  function step(w, net, dt) {
    if (w.wait > 0) { w.wait -= dt; return; }
    const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz), go = SPEED * w.pace * dt;
    if (d <= go + 1e-5) { if (w.rand() < w.rests) w.wait = 2 + w.rand() * 5; onward(w, net); return; }
    w.x += dx / d * go; w.z += dz / d * go; w.swing += go * STRIDE / w.size; let turn = Math.atan2(dx, dz) - w.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); w.yaw += turn * Math.min(1, dt * 7);
  }
  function drawWalkers(dist) {
    let n = 0; for (const t of walkers.values()) n += t.list.length; if (!n && !moving.mesh) return; moving.begin(n);
    if (!shades || shades.instanceMatrix.count < n) { if (shades) { group.remove(shades); shades.dispose(); } shades = new THREE.InstancedMesh(shadeGeo, materials().shade, Math.max(24, n * 2)); shades.frustumCulled = false; group.add(shades); }
    let k = 0; const lift = 0.0021 + 0.0007 * dist; // as high as the ground of the town, see floorMaterial in towns.js
    for (const t of walkers.values()) for (const w of t.list) {
      const x = t.x + w.x, z = t.z + w.z, y = Math.max(R.heightAt(x, z), 0.004) + lift, s = BUILT * w.size * t.grown; o.position.set(x, y, z); o.rotation.set(0, w.yaw, 0); o.scale.set(s, s * TALL, s); o.updateMatrix();
      moving.add(o.matrix, w.wear, w.wait > 0 ? ACT.idle : ACT.walk, w.beat, w.swing, w.look); o.scale.setScalar(s * 0.075 * outside(w.beat)); o.position.y += 0.0004; o.updateMatrix(); shades.setMatrixAt(k++, o.matrix);
    }
    moving.end(); shades.count = n; shades.visible = n > 0; shades.instanceMatrix.needsUpdate = true;
  }
  return {
    group,
    /** people: [{ m: matrix of the building, p: one of its `folk`, own: colour of the player, seed }]; towns: as drawn, with { grown } */
    set(people, towns, colors) {
      still.begin(people.length); for (const { m: at, p, own, seed } of people) {
        const rand = mulberry32(seed), s = p.size ?? 1; o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(s); o.updateMatrix(); m.multiplyMatrices(at, o.matrix);
        still.add(m, p.own ? own : clothes(rand, own), p.act, rand() * 10, 0, p.act === ACT.guard || p.act === ACT.hammer ? 0 : Math.floor(rand() * 4));
      }
      still.end(); const now = new Map();
      for (const t of towns) {
        const [x, z] = townMiddle(grid, t.cell), key = t.refineries.map((q) => `${q.slot}:${q.tiles.join(' ')}`).join('|'), was = walkers.get(t.id); if (was?.key === key && was.kind === t.kind) { was.grown = t.grown; now.set(t.id, was); continue; }
        const net = lanes(t), city = t.kind === 'city', want = Math.min(city ? 26 : 12, Math.round(net.long * (city ? 0.9 : 0.6)) + (city ? 3 : 1)), list = was?.list.slice(0, want) ?? [], near = (w) => net.at.reduce((b, p, i) => (net.next[i].length && Math.hypot(p[0] - w.x, p[1] - w.z) < Math.hypot(net.at[b][0] - w.x, net.at[b][1] - w.z) ? i : b), 0);
        for (const w of list) { w.from = w.to = near(w); onward(w, net); } // those who were there walk on from the nearest corner
        while (list.length < want) {
          const i = list.length, rand = mulberry32(t.id * 977 + i * 131 + 5), child = rand() < 0.2, from = Math.floor(rand() * net.at.length), w = { rand, from, to: from, x: net.at[from][0], z: net.at[from][1], yaw: 0, swing: rand() * 6, wait: 0, beat: rand() * 10, size: child ? 0.72 : 0.94 + rand() * 0.12, pace: child ? 1.5 : 0.8 + rand() * 0.4, rests: child ? 0.12 : 0.3, keep: RIGHT * (0.6 + rand() * 0.9), wear: clothes(rand, colors[t.player] && new THREE.Color(colors[t.player])), look: Math.floor(rand() * 4) };
          onward(w, net); const f = rand(); w.x += (w.tx - w.x) * f; w.z += (w.tz - w.z) * f; w.yaw = Math.atan2(w.tx - w.x, w.tz - w.z); list.push(w);
        }
        now.set(t.id, { key, kind: t.kind, x, z, net, list, grown: t.grown });
      }
      walkers = now; seen = null;
    },
    /** dist: how far away the camera is */
    update(dt, dist = 5) {
      const now = seasonNow('home'), same = now === home; home = now; group.visible = dist < FAR && now < 0.999; if (!group.visible || !walkers.size && !moving.n) return;
      if (dist < STILL) for (const t of walkers.values()) for (const w of t.list) step(w, t.net, dt); else if (seen !== null && Math.abs(seen - dist) < 0.05 && same) return;
      seen = dist; drawWalkers(dist);
    },
    dispose() { still.dispose(); moving.dispose(); shades?.dispose(); },
  };
}
