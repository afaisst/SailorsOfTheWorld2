// Workshops, building sites, chariots and riders. Everything of one kind is one instanced mesh, and
// smoke, sails and saw blades move in the shader, so a big empire costs only a few draw calls.
import * as THREE from 'three';
import { MOUNTAINS, FIELD, PASTURE, TERRAIN } from '../map/mapData.js';
import { mulberry32 } from '../core/noise.js';
import { houseModel, travellerModel, HOUSE_SIZE } from './houseModels.js';
import { shipModel } from './shipModel.js';
import { boatModel } from './harborModels.js';
import { damaged } from './damage.js';
import { HealthBars } from './healthBars.js';
import { veil, veilAt, fogUniforms, FOG_GLSL } from './fog.js';
import { windUniforms } from './wind.js';
import { seasonUniforms, iceEdge } from './season.js';
import { quayAt } from '../map/shore.js';

export { HOUSE_SIZE };
export const MINE_SIZE = 0.088; // radius of a workshop in map units (= size of one model unit)
const WALKER = 0.154, SHIFT = 0.08; // size of chariots; how far a workshop may move from its cell
const FERRY = 0.13, AFLOAT = -0.02; // length of the boat in which workers and riders cross shallow water; how far off the shore they are in it
const PACE = { worker: 0.1, rider: 0.2, ship: 0.95 }, LONGEST = { worker: 20, rider: 20, ship: 3 }; // map units per second, slow enough to watch; no journey takes longer than this many seconds
const NEAR_ROAD = 0.18; // workshops keep this close to a road that passes by
const PUFFS = 9, SHIP = 0.2; // length of a ship
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const time = windUniforms.uTime;
let mats = null;
export function materials() {
  if (mats) return mats;
  const lambert = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const patch = (m, key, head, body, normal = '') => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time; sh.uniforms.uSice = seasonUniforms.uSice;
      sh.vertexShader = head + sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${body}`);
    };
    m.customProgramCacheKey = () => key; return m;
  };
  const turn = 'float c0 = cos(uTime * spin), s0 = sin(uTime * spin);';
  const spinning = patch(lambert(), 'spin', 'uniform float uTime; attribute float spin;\n', 'transformed.xy = mat2(c0, -s0, s0, c0) * transformed.xy;', `${turn} objectNormal.xy = mat2(c0, -s0, s0, c0) * objectNormal.xy;`);
  const go = `if (part.x > 1.5) { vec2 r = transformed.yz - part.yz; float c0 = cos(gait * 12.8), s0 = sin(gait * 12.8); transformed.yz = part.yz + vec2(r.x * c0 - r.y * s0, r.x * s0 + r.y * c0); }
    else if (part.x > 0.5 && gait != 0.0) { transformed.z += sin(gait * 20.0 + part.w) * 0.45 * (part.y - transformed.y); }`;
  const head = 'attribute vec4 part; attribute float gait;\n';
  // ships roll and bob with the waves
  const waves = 'float ph = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.7, calm = 1.0 - 0.95 * uSice, ro = sin(uTime * 0.9 + ph) * 0.05 * calm, c0 = cos(ro), s0 = sin(ro);', sway = 'transformed.xy = mat2(c0, s0, -s0, c0) * transformed.xy; transformed.y += (sin(uTime * 1.1 + ph) * 0.012 + transformed.z * sin(uTime * 0.7 + ph * 1.7) * 0.03) * calm;';
  mats = {
    ship: patch(lambert({ side: THREE.DoubleSide }), 'ship', 'uniform float uTime, uSice;\n', sway, waves),
    shipCloth: patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'shipcloth', 'uniform float uTime, uSice;\n', sway, waves),
    solid: lambert(), cloth: new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide }), light: new THREE.MeshBasicMaterial({ color: '#ffc05a' }),
    roof: lambert({ side: THREE.DoubleSide }), gem: lambert({ emissive: '#1d6a88' }), ground: new THREE.MeshLambertMaterial(), spinning,
    walk: patch(lambert(), 'walk', head, go), walkCloth: patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'walkcloth', head, go),
    shade: new THREE.MeshBasicMaterial({ color: '#0c140a', transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    smoke: new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...fogUniforms, uTime: time, uWind: windUniforms.uWindDir, uSize: { value: 1 } },
      vertexShader: `${FOG_GLSL} attribute vec2 puff; uniform float uTime, uSize; uniform vec2 uWind; varying float vA, vDark;
        void main() { float t = fract(uTime / 3.4 + puff.x), n = puff.x * 40.0; vDark = puff.y; vA = min(1.0, t * 8.0) * (1.0 - t) * 0.6;
          vec3 p = position + vec3(uWind.x * 0.13 * t * t + sin(n) * 0.02 * t, t * 0.13, uWind.y * 0.13 * t * t + cos(n * 1.7) * 0.02 * t);
          vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * projectionMatrix[1][1] * (0.016 + 0.034 * t) / -mv.z; ${veilAt('position.xz')} }`,
      fragmentShader: `varying float vA, vDark; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(mix(vec3(0.86, 0.84, 0.8), vec3(0.3, 0.28, 0.27), vDark), vA * smoothstep(1.0, 0.1, r)); #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace('; #include', ';\n#include'),
    }),
  };
  for (const k of Object.keys(mats)) if (k !== 'smoke') veil(mats[k], { ship: 0.6, shipCloth: 0.3, solid: 0.85, cloth: 0.5, roof: 0.85, ground: 0.92, spinning: 0.8 }[k]);
  return mats;
}
export const groundGeo = new THREE.CylinderGeometry(0.88, 1.12, 1, 26, 1).translate(0, -0.5, 0);
export const shadeGeo = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);

/** Smoke that rises from these points: [[Vector3, phase 0..1, dark 0 or 1]] */
export function smokeCloud(list) {
  const a = list.flatMap(([p, phase, dark]) => Array.from({ length: PUFFS }, (_, i) => [p.x, p.y, p.z, (i + phase) / PUFFS, dark]).flat()), b = new THREE.InterleavedBuffer(new Float32Array(a), 5), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('puff', new THREE.InterleavedBufferAttribute(b, 2, 3));
  const s = new THREE.Points(g, materials().smoke); s.frustumCulled = false; s.renderOrder = 2; return s;
}

/** An instanced mesh that grows when needed. */
export class Batch {
  constructor(group, geo, mat, { shadow = true, extra = null } = {}) { Object.assign(this, { group, geo, mat, shadow, extra, n: 0, cap: 0, mesh: null }); }
  begin(n) {
    this.n = 0;
    if (n > this.cap) {
      if (this.mesh) { this.group.remove(this.mesh); this.mesh.dispose(); this.own?.dispose(); }
      this.cap = Math.max(16, n * 2); let geo = this.geo;
      if (this.extra) { geo = this.own = this.geo.clone(); this.values = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1); geo.setAttribute(this.extra, this.values); }
      this.mesh = new THREE.InstancedMesh(geo, this.mat, this.cap); this.mesh.castShadow = this.mesh.receiveShadow = this.shadow; this.mesh.frustumCulled = false; this.group.add(this.mesh);
    }
  }
  add(m, color = null, value = 0) { const i = this.n++; this.mesh.setMatrixAt(i, m); if (color) this.mesh.setColorAt(i, color); if (this.extra) this.values.array[i] = value; }
  end() { if (!this.mesh) return; this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; if (this.values) this.values.needsUpdate = true; }
  dispose() { this.mesh?.dispose(); this.own?.dispose(); }
}

/** Where a fishing house stands: on the shore as it is, with its jetty towards the open sea. */
export function fishingPlace(map, R, cell) {
  const { grid } = map, q = quayAt(map, cell, 'fishing'), [c, s] = q?.dir ?? [0, 1], x = grid.centerX(cell), z = grid.centerZ(cell), S = HOUSE_SIZE; let lo = 9, hi = 0.03;
  for (let k = 0; k < 13; k++) { const r = k ? S * 0.8 : 0, y = R.heightAt(x + Math.cos(k * 0.5236) * r, z + Math.sin(k * 0.5236) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return { x, y: hi - (hi - Math.max(lo, 0.02)) * 0.25 + 0.004, z, face: Math.atan2(c, s), deep: hi - lo + 0.05, size: S, quay: true };
}
/**
 * @param blocked () => [{ x, z, r }]: circles that houses should keep out of (roads, towns)
 */
export function createPeople(map, R, { blocked = () => [], quays = () => [], guests = () => [], onHouses = () => {}, colorAt = () => null, land = null } = {}) {
  const { grid } = map, group = new THREE.Group(), X = materials(), batches = new Map(), o = new THREE.Object3D(), hub = new THREE.Object3D(), m = new THREE.Matrix4(), col = new THREE.Color();
  const batch = (key, make) => { if (!batches.has(key)) batches.set(key, make()); return batches.get(key); };
  let workers = [], riders = [], ships = [], colors = [], sites = new Map(), spots = new Map(), growing = new Map(), coming = new Map(), shown = false, trips = null, finish = null, smoke = null, sea = null, tossed = false; const sinking = new Map(); // ships going down: id → { t, done }
  const isHouse = (w) => w.working || (w.build && w.target == null);
  /** What stands on a worker's plot: 'plot' (marked out), 'site', 'forest+' (half built), 'forest' and so on, or null. */
  let raw = false; // workshops only gather, the refining happens in town
  const stageOf = (w) => { const trade = w.trade === 'fish' ? 'fish~' : TERRAIN[map.terrain[w.cell]] + (raw ? '~' : '') + (farms && (map.terrain[w.cell] === FIELD || map.terrain[w.cell] === PASTURE) ? '#' : ''); return w.working ? trade + (w.damaged ? '!' : '') : !w.build ? null : w.target != null ? 'plot' : w.stage ? `${trade}+` : 'site'; };
  const modelOf = (k) => (k.endsWith('!') ? damaged(houseModel(k === 'fish~!' ? 'fish~~' : k.slice(0, -1)), k) : houseModel(k)), shipBars = new HealthBars(group), riderBars = new HealthBars(group);
  const plotOf = (w) => (w.working ? w.cell : w.target ?? w.cell), nearRoad = (x, z, avoid) => { let best = null, d = 0.45; for (const b of avoid) if (b.road) { const e = Math.hypot(b.x - x, b.z - z); if (e < d) { d = e; best = b; } } return best && { ...best, d }; };
  const h = (x, z) => Math.max(R.standAt(x, z), 0.01);

  /** A mine goes where the slope begins to rise: tunnel into the mountain, yard on the flatter side. */
  function findMine(cell, avoid) {
    const cx = grid.centerX(cell), cz = grid.centerZ(cell), S = MINE_SIZE; let best = null, ux = 0, uz = 0;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; for (const d of [0.15, 0.3, 0.45]) { const y = h(cx + Math.cos(a) * d, cz + Math.sin(a) * d); ux += Math.cos(a) * y; uz += Math.sin(a) * y; } }
    const main = Math.atan2(uz, ux);
    for (let i = 0; i < 25; i++) for (let t = -2; t <= 2; t++) {
      const d = Math.ceil(i / 8) * 0.07, a = i * Math.PI / 4, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, up = main + t * 0.3, c = Math.cos(up), s = Math.sin(up), y = h(x, z);
      let bad = d * 0.06 + Math.abs(t) * 0.004 + Math.abs(h(x - c * S * 0.7, z - s * S * 0.7) - y) * 1.5 + Math.abs(h(x - s * S * 0.6, z + c * S * 0.6) - h(x + s * S * 0.6, z - c * S * 0.6)) - Math.min(0.16, h(x + c * S * 1.4, z + s * S * 1.4) - y) * 2.5 + Math.max(0, S + 0.03 - R.shoreAt(x, z)) * 6;
      for (const b of avoid) bad += Math.max(0, b.r + S - Math.hypot(b.x - x, b.z - z)) * 8;
      if (!best || bad < best.bad) best = { x, z, bad, c, s };
    }
    const { x, z, c, s } = best, y = Math.max(h(x, z), h(x + c * S * 0.2, z + s * S * 0.2)) + 0.004; let lo = 9; for (let k = 0; k < 12; k++) lo = Math.min(lo, h(x + Math.cos(k * 0.5236) * S * 0.7, z + Math.sin(k * 0.5236) * S * 0.7));
    return { x, y, z, face: Math.atan2(-c, -s), deep: y - lo + 0.03, size: S, mine: true };
  }

  /** The flattest free place close to the cell, how high the house stands there and where it faces. */
  function findSite(cell, avoid, shift = SHIFT) {
    if (map.terrain[cell] === MOUNTAINS) return findMine(cell, avoid);
    const cx = grid.centerX(cell), cz = grid.centerZ(cell), road = nearRoad(cx, cz, avoid); let best = null;
    for (let i = 0; i < 25; i++) {
      const d = i ? (i <= 8 ? shift / 2 : shift) : 0, a = i * Math.PI / (i <= 8 ? 4 : 8), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; let lo = 9, hi = -9, bad = d * 0.15;
      for (let k = 0; k < 17; k++) { const r = k ? HOUSE_SIZE * (k < 9 ? 0.55 : 1) : 0, y = R.heightAt(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      bad += hi - lo + Math.max(0, HOUSE_SIZE + 0.03 - R.shoreAt(x, z)) * 6;
      for (const b of avoid) bad += Math.max(0, b.r + HOUSE_SIZE - Math.hypot(b.x - x, b.z - z)) * 8;
      if (road) bad += Math.max(0, Math.hypot(road.x - x, road.z - z) - NEAR_ROAD) * 1.5;
      if (!best || bad < best.bad) best = { x, z, lo, hi, bad };
    }
    const { x, z, lo, hi } = best, e = HOUSE_SIZE, gx = h(x + e, z) - h(x - e, z), gz = h(x, z + e) - h(x, z - e);
    best.y = Math.max(lo + (hi - lo) * 0.7, 0.02) + 0.005;
    best.face = Math.hypot(gx, gz) > 0.05 ? Math.atan2(-gx, -gz) : ((cell * 0.618) % 1 - 0.5) * 1.6; // look downhill, otherwise roughly south
    const door = nearRoad(x, z, avoid); if (door) best.face = Math.atan2(door.x - x, door.z - z); // or at the road
    best.deep = best.y - lo + 0.03; best.size = e; return best;
  }
  let farms = false; // farmers and cowherds have their own fields, drawn by fields.js
  const site = (w, avoid, next) => {
    const cell = plotOf(w); let old = sites.get(w.id); if (old && !old.quay !== (w.trade !== 'fish')) old = null;
    if (old?.cell === cell && !avoid.some((b) => Math.hypot(b.x - old.x, b.z - old.z) < b.r + old.size * 0.8)) {
      const door = !old.mine && !old.quay && nearRoad(old.x, old.z, avoid), face = door ? Math.atan2(door.x - old.x, door.z - old.z) : old.face;
      return Math.abs(face - old.face) > 0.02 ? { ...old, face } : old; // a new road: turn the door towards it
    }
    if (w.trade === 'fish') return old?.cell === cell ? old : { ...fishingPlace(map, R, cell), cell };
    const others = [...sites, ...next].filter(([id]) => id !== w.id).map(([, s]) => ({ x: s.x, z: s.z, r: s.size })); return { ...findSite(cell, [...avoid, ...others], farms && (map.terrain[cell] === FIELD || map.terrain[cell] === PASTURE) ? 0.02 : SHIFT), cell };
  };

  /** Where everybody on the move or waiting stands: around the cell, so that nobody covers a house, a town or each other. */
  function standing(list) {
    const roads = blocked(); // waiting carts leave the roads free
    const out = new Map(), used = new Map();
    const towns = roads.filter((b) => !b.road), townAt = (x, z) => towns.find((b) => Math.hypot(b.x - x, b.z - z) < b.r);
    const free = (x, z) => { for (const q of out.values()) if (Math.hypot(q.x - x, q.z - z) < 0.1) return false; return true; };
    const kept = (w) => { const q = spots.get(w.id); return q && q.cell === w.cell && (q.ship || q.waits === (w.target == null)) && (q.before ?? null) === (w.before ?? null) && !roads.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < b.r) ? q : null; };
    const berth = (w) => { // ships lie in open water, clear of each other from bow to stern
      const cx = grid.centerX(w.cell), cz = grid.centerZ(w.cell), first = (w.cell * 0.618 % 1) * 6.28; let best = null;
      const port = quays().find((q) => q.sea === w.cell); // in a harbor: alongside the jetty, on one side or the other
      if (port) for (const e of w.id % 2 ? [1, -1] : [-1, 1]) { const [c, s] = port.dir, d = port.jetty - 0.1, x = port.x + c * d - s * e * 0.088, z = port.z + s * d + c * e * 0.088; if (![...out.values()].some((q) => q.ship && Math.hypot(q.x - x, q.z - z) < 0.12) && !guests().some((q) => Math.hypot(q.x - x, q.z - z) < 0.15)) return { x, z, yaw: Math.atan2(c, s) }; }
      for (let k = 0; k < 25; k++) {
        const d = k ? (k < 9 ? 0.2 : 0.38) : 0, a = first + k * 0.785, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, yaw = -first; let bad = d * 0.2;
        for (const u of [-0.1, 0, 0.115]) { const px = x + Math.sin(yaw) * u, pz = z + Math.cos(yaw) * u; bad += Math.max(0, R.shoreAt(px, pz) + 0.05) * 6; for (const q of out.values()) if (q.ship) for (const v of [-0.1, 0, 0.115]) bad += Math.max(0, 0.13 - Math.hypot(px - q.x - Math.sin(q.yaw) * v, pz - q.z - Math.cos(q.yaw) * v)) * 8; }
        for (const q of guests()) bad += Math.max(0, 0.26 - Math.hypot(x - q.x, z - q.z)) * 8;
        for (const q of quays()) for (const e of [0.2, 0.3, 0.4]) bad += Math.max(0, 0.18 - Math.hypot(x - q.x - q.dir[0] * e, z - q.z - q.dir[1] * e)) * 8;
        if (!best || bad < best.bad) best = { x, z, yaw, bad };
      }
      return { x: best.x, z: best.z, yaw: best.yaw };
    };
    for (const w of list) if (!w.working && kept(w)) out.set(w.id, kept(w)); // whoever stays, stays put
    for (const q of out.values()) if (q.ship) q.yaw ??= 0;
    for (const w of list) {
      if (w.working || out.has(w.id)) continue;
      if (w.cargo) { out.set(w.id, { ...berth(w), cell: w.cell, ship: true }); continue; }
      const rival = w.before != null && towns.find((t) => t.id === w.before && !t.part); if (rival) { // before the town it wants to win over, looking at it, on the side it comes from
        const cx = grid.centerX(w.cell), cz = grid.centerZ(w.cell), from = Math.hypot(cx - rival.x, cz - rival.z) > 0.03 ? Math.atan2(cz - rival.z, cx - rival.x) : 1.2; let best = null;
        for (let far = 0; far < 6; far++) for (let k = 0; k < 40; k++) { const a = from + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.16, d = rival.r + 0.09 + far * 0.09, x = rival.x + Math.cos(a) * d, z = rival.z + Math.sin(a) * d, bad = k * 0.02 + far * 0.12 + (R.shoreAt(x, z) < 0.05 ? 5 : 0) + (free(x, z) ? 0 : 3) + (roads.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.03) ? 1 : 0) + Math.abs(h(x, z) - h(rival.x, rival.z)) * 2; if (!best || bad < best.bad) best = { x, z, bad, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }; }
        out.set(w.id, { x: best.x, z: best.z, yaw: best.yaw, cell: w.cell, waits: w.target == null, before: w.before }); continue;
      }
      const cx = grid.centerX(w.cell), cz = grid.centerZ(w.cell), start = used.get(w.cell) ?? 0, r = w.target == null ? 0.31 : 0.07, home = w.target != null && townAt(cx, cz); let p = null;
      if (!map.terrain[w.cell]) { // at sea: the boat lies clear of land and of other boats
        let best = null; for (let k = 0; k < 17; k++) { const d = k ? (k < 9 ? 0.13 : 0.24) : 0, a = k * 0.785, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; let bad = d * 0.2 + Math.max(0, R.shoreAt(x, z) + 0.09) * 6; for (const q of out.values()) bad += Math.max(0, 0.17 - Math.hypot(q.x - x, q.z - z)) * 8; if (!best || bad < best.bad) best = { x, z, bad }; }
        p = { x: best.x, z: best.z, yaw: null };
      }
      if (home) { // ready to go: outside the wall, on the side where the journey leads
        const aim = w.target >= 0 ? Math.atan2(grid.centerZ(w.target) - cz, grid.centerX(w.target) - cx) : 1.2;
        let best = null; for (let far = 0; far < 7; far++) for (let k = 0; k < 24; k++) { // clear of the refineries, which can reach far out, and of each other
          const a = aim + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.27, d = home.r + 0.07 + far * 0.08, x = home.x + Math.cos(a) * d, z = home.z + Math.sin(a) * d, bad = Math.ceil(k / 2) * 0.06 + far * 0.1;
          if ((best && bad >= best.bad) || R.shoreAt(x, z) <= 0.04 || !free(x, z) || towns.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.045)) continue; best = { x, z, bad };
        }
        if (best) p = { x: best.x, z: best.z, yaw: Math.atan2(Math.cos(aim), Math.sin(aim)) };
      }
      if (!p && w.target != null && !start && free(cx, cz)) p = { x: cx, z: cz, yaw: null };
      for (let k = start; !p && k < start + 30; k++) { const a = 1.2 + k * 0.63, d = r + 0.14 * Math.floor(k / 10), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (R.shoreAt(x, z) > 0.06 && free(x, z) && (k > start + 27 || !roads.some((b) => b.r < 0.1 && Math.hypot(b.x - x, b.z - z) < 0.1))) { p = { x, z, yaw: null }; used.set(w.cell, k); } }
      p ??= { x: cx, z: cz, yaw: null }; used.set(w.cell, (used.get(w.cell) ?? 0) + 1); out.set(w.id, { ...p, cell: w.cell, waits: w.target == null });
    }
    return out;
  }

  function drawHouses() {
    const list = workers.filter((w) => sites.has(w.id) && stageOf(w)), kinds = new Map(), puffs = [];
    for (const w of list) { const k = stageOf(w); if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(w); }
    const ground = batch('ground', () => new Batch(group, groundGeo, X.ground)); ground.begin(list.length);
    for (const k of new Set([...kinds.keys(), ...[...batches.keys()].filter((x) => x.startsWith('house|')).map((x) => x.split('|')[1])])) {
      const M = modelOf(k), all = kinds.get(k) ?? [];
      const parts = [['solid', k.endsWith('!') ? X.roof : X.solid], ['cloth', X.cloth], ['lights', X.light], ['gems', X.gem], ['rock', land]].filter(([p]) => M[p]).map(([p, mat]) => batch(`house|${k}|${p}`, () => new Batch(group, M[p], mat, { shadow: p !== 'lights' })));
      const spin = M.spinGeo && batch(`house|${k}|spin`, () => new Batch(group, M.spinGeo, X.spinning, { extra: 'spin' }));
      for (const b of parts) b.begin(all.length); spin?.begin(all.length);
      for (const w of all) {
        const s = sites.get(w.id), t = growing.get(w.id) ?? 1, g = t - 1, pop = Math.max(0.01, 1 + 2.7 * g * g * g + 1.7 * g * g), size = s.size, slim = k.includes('#') ? 0.86 : 1; // farmhouse and cowshed stay on one square, so they only get taller
        const wide = k === 'plot' ? pop : 1 - 0.12 * (1 - Math.min(1, t * 3)); // buildings rise out of the ground
        o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.face, 0); o.scale.set(size * wide * slim, size * pop, size * wide * slim); o.updateMatrix(); col.set(colors[w.player]);
        for (const b of parts) b.add(o.matrix, b.mat === X.cloth ? col : null);
        if (spin) { hub.position.set(...M.spin.at); hub.rotation.y = M.spin.ry ?? 0; hub.updateMatrix(); spin.add(m.multiplyMatrices(o.matrix, hub.matrix), null, M.spin.speed); }
        if (M.smoke && t === 1) { const p = new THREE.Vector3(...M.smoke).applyMatrix4(o.matrix); puffs.push([p, (w.id * 0.37) % 1, M.dark ? 1 : 0]); }
        const pad = size * (s.mine ? 0.6 : k.includes('#') ? 0.53 : s.quay ? 0.82 : 1); o.scale.set(pad, s.deep, pad); o.updateMatrix(); ground.add(o.matrix, s.mine ? col.copy(colorAt(s.x, s.z) ?? col.set(M.ground)).multiplyScalar(0.85) : col.set(M.ground));
      }
      for (const b of parts) b.end(); spin?.end();
    }
    ground.end();
    if (smoke) { group.remove(smoke); smoke.geometry.dispose(); smoke = null; }
    if (puffs.length) { smoke = smokeCloud(puffs); group.add(smoke); }
  }
  function drawShips() {
    if (!ships.length && !batches.has('ship|solid')) return;
    const M = shipModel(), make = (key, geo) => batch(`ship|${key}`, () => new Batch(group, geo, X.ship, { shadow: false })), solid = make('solid', M.solid), cloth = make('cloth', M.cloth), cargo = Object.entries(M.cargo).map(([k, g]) => [k, make(k, g)]);
    shipBars.begin(); solid.begin(ships.length); cloth.begin(ships.length); for (const [, b] of cargo) b.begin(ships.length);
    for (const s of ships) {
      const p = spots.get(s.id); if (!p) continue;
      o.position.set(p.x, 0, p.z); o.rotation.set(0, p.yaw ?? (s.id * 1.7) % 6.28, 0, 'YXZ'); o.scale.setScalar(SHIP);
      sea?.carry(o, SHIP); if (s.stuck) { o.position.y -= 0.008; o.rotation.set(0.05, o.rotation.y, 0.17, 'YXZ'); } // pressed up and aside by the ice
      const q = sinking.get(s.id); if (q) { if (q.t >= 1) continue; const t = q.t, e = t * t; o.position.y -= 0.24 * e; o.rotation.set(-0.95 * Math.min(1, t * 1.4) ** 2, o.rotation.y + 9 * e, 0.5 * Math.sin(t * 5) * t, 'YXZ'); o.scale.setScalar(SHIP * (1 - 0.35 * e)); }
      o.updateMatrix();
      if (!q) shipBars.add(p.x, o.position.y + 0.25, p.z, s.health);
      solid.add(o.matrix); cloth.add(o.matrix, col.set(colors[s.player])); for (const [k, b] of cargo) if (s.cargo?.[k] > 0) b.add(o.matrix);
    }
    shipBars.end(); solid.end(); cloth.end(); for (const [, b] of cargo) b.end();
  }
  const up = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3();
  const afloat = (p) => R.shoreAt(p.x, p.z) < Math.min(AFLOAT, -iceEdge()) && !map.terrain[grid.cellAt(p.x, p.z)];
  function drawTravellers() {
    const shade = batch('shade', () => new Batch(group, shadeGeo, X.shade, { shadow: false })); shade.begin(spots.size); riderBars.begin(); drawShips();
    const boats = [...workers, ...riders].filter((w) => { const p = spots.get(w.id); return p && afloat(p); }), B = (boats.length || batches.has('ferry|solid')) && boatModel(), hull = B && ['solid', 'cloth', 'sail'].map((k) => batch(`ferry|${k}`, () => new Batch(group, B[k], k === 'solid' ? X.ship : X.shipCloth, { shadow: false })));
    if (hull) { for (const b of hull) b.begin(boats.length); for (const w of boats) {
      const p = spots.get(w.id); o.position.set(p.x, 0, p.z); o.rotation.set(0, p.yaw ?? (w.id * 1.7) % 6.28, 0, 'YXZ'); o.scale.setScalar(FERRY); sea?.carry(o, FERRY); o.updateMatrix(); col.set(colors[w.player]); hull[0].add(o.matrix); hull[1].add(o.matrix, col); hull[2].add(o.matrix, col);
      if (riders.includes(w)) riderBars.add(p.x, o.position.y + 0.18, p.z, w.health);
    } for (const b of hull) b.end(); }
    for (const [kind, list] of [['cart', workers.filter((w) => !w.crew)], ['bucket', workers.filter((w) => w.crew)], ['rider', riders]]) {
      const M = travellerModel(kind), here = list.filter((w) => spots.has(w.id) && !afloat(spots.get(w.id))), a = batch(`${kind}|solid`, () => new Batch(group, M.solid, X.walk, { shadow: false, extra: 'gait' })), c = batch(`${kind}|cloth`, () => new Batch(group, M.cloth, X.walkCloth, { shadow: false, extra: 'gait' }));
      a.begin(here.length); c.begin(here.length);
      for (const w of here) {
        const p = spots.get(w.id), yaw = p.yaw ?? (w.id * 1.7) % 1.6 - 0.8, e = 0.065, sx = Math.sin(yaw), sz = Math.cos(yaw);
        // stand on the slope along the way, but stay upright sideways
        const f = h(p.x + sx * e, p.z + sz * e), b = h(p.x - sx * e, p.z - sz * e); fwd.set(sx * 2 * e, clamp(f - b, -0.2, 0.2), sz * 2 * e).normalize(); side.set(sz, 0, -sx); up.crossVectors(fwd, side);
        o.matrix.makeBasis(side, up, fwd).scale(new THREE.Vector3(WALKER, WALKER, WALKER)).setPosition(p.x, Math.max(h(p.x, p.z), (f + b) / 2) + 0.003 + (p.gait ? Math.abs(Math.sin(p.gait * 20)) * 0.003 : 0), p.z);
        const c0 = coming.get(w.id), big = c0 == null ? 1 : Math.max(0.01, 1 + 2.7 * (c0 - 1) ** 3 + 1.7 * (c0 - 1) ** 2); if (c0 != null) o.matrix.scale(new THREE.Vector3(big, big, big));
        if (kind === 'rider') riderBars.add(p.x, h(p.x, p.z) + 0.13, p.z, w.health);
        col.set(colors[w.player]); a.add(o.matrix, null, p.gait ?? 0); c.add(o.matrix, col, p.gait ?? 0);
        m.copy(o.matrix).scale(new THREE.Vector3(kind === 'bucket' ? 0.12 : 0.17, 1, kind === 'cart' ? 0.5 : kind === 'bucket' ? 0.12 : 0.28)); shade.add(m);
      }
      a.end(); c.end();
    }
    shade.end(); riderBars.end();
  }

  /** The way as an even, smooth line from the present place to the new one. */
  function track(from, cells, to) {
    // whoever starts beside the first cell (at the town gate) or stops beside the last one doesn't go to its middle first
    const away = (i, q) => { const cx = grid.centerX(i), cz = grid.centerZ(i), r = Math.hypot(q.x - cx, q.z - cz) * 0.9; return (j) => Math.hypot(grid.centerX(j) - cx, grid.centerZ(j) - cz) > r; };
    const first = away(cells[0], from), last = away(cells[cells.length - 1], to), mid = cells.slice(1, -1).filter((j) => first(j) && last(j));
    let p = [[from.x, from.z], ...mid.map((i) => [grid.centerX(i), grid.centerZ(i)]), [to.x, to.z]];
    p = p.flatMap((a, k) => (k < p.length - 1 ? [a, [(a[0] + p[k + 1][0]) / 2, (a[1] + p[k + 1][1]) / 2]] : [a]));
    for (let n = 0; n < 6; n++) p = p.map((a, k) => (k && k < p.length - 1 ? [(p[k - 1][0] + 2 * a[0] + p[k + 1][0]) / 4, (p[k - 1][1] + 2 * a[1] + p[k + 1][1]) / 4] : a));
    const at = [0]; for (let k = 1; k < p.length; k++) at.push(at[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    return { p, at, length: at[at.length - 1], k: 1 };
  }
  /** The end of one journey: from now on the traveller is shown as the rules have them. A plot they were heading for becomes a building site. */
  const arrive = (t) => {
    const w = [...workers, ...riders, ...ships].find((v) => v.id === t.id), yaw = t.goal.ship ? t.goal.yaw : spots.get(t.id)?.yaw, was = w && t.kind === 'worker' && stageOf(w);
    if (t.gone) { workers = workers.filter((v) => v !== w); riders = riders.filter((v) => v !== w); spots.delete(t.id); return; } // home again: inside the town
    if (w) { Object.assign(w, t.after); if (t.kind === 'worker' && stageOf(w) && stageOf(w) !== was) growing.set(w.id, 0); } spots.set(t.id, { ...t.goal, yaw });
  };
  /** A list as the rules have it, with everybody at the end of their journey. */
  const due = (list) => list.flatMap((w) => { const t = trips?.find((q) => q.id === w.id); return !t ? [w] : t.gone ? [] : [{ ...w, ...t.after }]; });
  /** Ends the journeys that `over` picks, and tells whoever waits for them. */
  const stop = (over = () => true) => {
    const all = trips ?? []; trips = all.filter((t) => !over(t)); if (!trips.length) trips = null; for (const t of all) if (over(t)) arrive(t);
    if (finish && !trips?.some((t) => finish.kind == null || t.kind === finish.kind)) { const f = finish; finish = null; f.done(); }
  };

  return {
    group,
    /** Shows this state at once. Lists as in game.s.workers and game.s.riders; one colour per player number. Whoever is on a journey that ends where this state has them walks on, and is shown as in this state on arrival. */
    set(newWorkers, newRiders, newColors, newShips = due(ships)) {
      const before = new Map(workers.map((w) => [w.id, stageOf(w)])), first = !shown, walkers = [...workers, ...riders]; shown = true;
      workers = newWorkers.map((w) => ({ ...w })); riders = newRiders.map((r) => ({ ...r })); ships = newShips.map((s) => ({ ...s, cargo: { ...s.cargo } }));
      const now = new Map([...workers, ...riders, ...ships].map((w) => [w.id, w])); for (const t of trips ?? []) t.gone = t.kind !== 'ship' && !now.has(t.id); // (who has gone into the town is no longer in the list, but still has to walk there)
      stop((t) => !t.gone && now.get(t.id)?.cell !== t.after.cell); if (newColors) colors = newColors;
      if (!first) for (const w of workers) { // every new stage of a workshop rises, and a worker who is sent out pops up in town
        const now = stageOf(w), was = before.get(w.id); if (now && now !== was && now !== `${was}!`) growing.set(w.id, 0);
        if (now === 'plot' && was !== 'plot') coming.set(w.id, 0);
      }
      for (const [id, q] of sinking) if (!ships.some((s) => s.id === id)) { sinking.delete(id); q.done(); }
      this.refresh();
      const old = new Map(spots); for (const t of trips ?? []) if (!t.gone) spots.set(t.id, t.goal); spots = standing([...workers, ...riders, ...ships]);
      for (const t of trips ?? []) { // still under way: as before until they arrive
        const w = now.get(t.id), g = spots.get(t.id);
        if (t.gone) (t.kind === 'rider' ? riders : workers).push(walkers.find((v) => v.id === t.id)); else { t.after = { ...w }; if (t.kind === 'worker') Object.assign(w, { target: w.target ?? w.cell, build: w.build || w.working, working: false }); }
        if (g) { const dx = g.x - t.goal.x, dz = g.z - t.goal.z; if (dx || dz) t.p = t.p.map(([x, z], k) => { const f = (t.at[k] / t.length) ** 2; return [x + dx * f, z + dz * f]; }); t.goal = g; } spots.set(t.id, old.get(t.id)); // (their place there may have moved a little)
      }
      for (const [id, p] of spots) { const q = old.get(id); if (q && p.yaw == null && Math.hypot(q.x - p.x, q.z - p.z) < 0.02) p.yaw = q.yaw; }
      drawHouses(); drawTravellers();
    },
    /** Farmhouses and cowsheds without crops and animals: those stand on the fields around them. */
    setFarms(on) { if (farms !== !!on) { farms = !!on; sites.clear(); this.refresh(); drawHouses(); } },
    setTiers(on) { if (raw !== !!on) { raw = !!on; drawHouses(); } },
    /** Where high waves come from: { rough, carry(object, length) }, see weather.js. */
    setSea(next) { sea = next; },
    /** The same for ships (game.s.ships). */
    setShips(list, newColors) { this.set(due(workers), due(riders), newColors, list); },
    /** Finds places for the houses again, for example after new roads. */
    refresh() {
      const avoid = blocked(), next = new Map(); for (const w of workers) if (w.working || w.build) next.set(w.id, site(w, avoid, next));
      const changed = next.size !== sites.size || [...next].some(([id, s]) => sites.get(id) !== s); sites = next;
      for (const id of growing.keys()) if (!next.has(id)) growing.delete(id);
      if (changed) { drawHouses(); onHouses(); }
    },
    /** Plot of a worker's workshop: { cell, x, y, z, size, mine }. */
    siteOf: (id) => sites.get(id),
    /** The plot of every house. */
    circles() { return [...sites.values()].map((s) => ({ x: s.x, z: s.z, r: s.size })); },
    /** Animates `moves` of game.endTurn(), or the `move` of a rider or ship that sets off. The promise resolves when everybody has arrived, or with a kind ('worker', 'rider', 'ship') when all of that kind have. */
    play(moves, kind = null) {
      const by = new Map(moves.map((v) => [v.id, v])), under = new Map((trips ?? []).map((t) => [t.id, t])); // (everybody else walks on; who gets a new way while still on the last one goes on from there)
      const all = [...workers, ...riders, ...ships];
      const goal = standing(all.map((w) => { const v = by.get(w.id); return v && !v.built ? { ...w, cell: v.cells[v.cells.length - 1], target: v.arrived ? null : w.target ?? -1, working: false } : w; }));
      trips = (trips ?? []).filter((t) => !(by.get(t.id)?.cells.length > 1));
      const ahead = (t, p) => { const d = t.cells.map((c) => Math.hypot(grid.centerX(c) - p.x, grid.centerZ(c) - p.z)); return t.cells.slice(d.indexOf(Math.min(...d))); };
      for (const w of all) { const v = by.get(w.id), a = spots.get(w.id), b = goal.get(w.id), t = under.get(w.id), cells = v && t ? [...ahead(t, a), ...v.cells.slice(1)] : v?.cells; if (v && !v.built && v.cells.length > 1 && a && b) trips.push({ id: w.id, kind: riders.includes(w) ? 'rider' : ships.includes(w) ? 'ship' : 'worker', cells, ...track(a, cells, b), goal: b, after: { cell: v.cells[v.cells.length - 1], ...(v.arrived ? { target: null } : null) } }); }
      if (!trips.length) { trips = null; return Promise.resolve(); }
      for (const t of trips) if (t.clock == null) { t.time = Math.min(LONGEST[t.kind], t.length / PACE[t.kind] + 0.25); t.done = t.clock = 0; }
      if (kind && !trips.some((t) => t.kind === kind)) return Promise.resolve();
      return new Promise((done) => { finish = { done, kind }; });
    },
    /** A ship spins and goes down. It stays out of sight until it has left the list. The promise resolves when it is gone (after 4 seconds at the latest, even if nothing is drawn because the page is hidden). */
    sink(id) { if (sinking.has(id) || !spots.has(id) || !ships.some((s) => s.id === id)) return Promise.resolve(); return new Promise((done) => { sinking.set(id, { t: 0, done }); setTimeout(done, 4000); }); },
    get moving() { return !!trips; },
    /** Everybody who is still walking arrives at once. */
    settle() { if (trips) { stop(); drawTravellers(); } },
    /** Everybody with their place on the map, for clicking: [{ type, id, x, y, z }] */
    places() {
      const out = []; for (const [type, list] of [['worker', workers], ['rider', riders], ['ship', ships]]) for (const w of list) { if (trips?.some((t) => t.gone && t.id === w.id)) continue; const p = isHouse(w) ? sites.get(w.id) : spots.get(w.id); if (p) out.push({ type, id: w.id, x: p.x, y: h(p.x, p.z) + 0.06, z: p.z }); }
      return out;
    },
    update(dt, viewHeight) {
      X.smoke.uniforms.uSize.value = viewHeight;
      if (growing.size) { for (const [id, t] of growing) { if (t >= 1) growing.delete(id); else growing.set(id, Math.min(1, t + dt / 0.7)); } drawHouses(); if (!growing.size) onHouses(); }
      if (coming.size) { for (const [id, t] of coming) { if (t >= 1) coming.delete(id); else coming.set(id, Math.min(1, t + dt / 0.5)); } if (!trips) drawTravellers(); }
      let down = false; for (const q of sinking.values()) if (q.t < 1) { down = true; q.t = Math.min(1, q.t + dt / 2.2); if (q.t >= 1) q.done(); } if (down && !trips) drawTravellers();
      if (!trips) { if ((ships.length || batches.has('ferry|solid')) && (sea?.rough || tossed)) { tossed = !!sea?.rough; if (batches.has('ferry|solid')) drawTravellers(); else drawShips(); } return; }
      let over = false;
      for (const t of trips) {
        t.clock = Math.min(1, t.clock + dt / t.time); { const u = t.clock, e = Math.min(0.3, 0.2 / t.time), v = 1 / (1 - e); t.done = t.length * (u >= 1 ? 1 : u < e ? v * u * u / 2 / e : u > 1 - e ? 1 - v * (1 - u) ** 2 / 2 / e : v * (u - e / 2)); } // sets off and stops gently
        while (t.k < t.p.length - 1 && t.at[t.k] < t.done) t.k++;
        const a = t.p[t.k - 1], b = t.p[t.k], f = clamp((t.done - t.at[t.k - 1]) / (t.at[t.k] - t.at[t.k - 1] || 1), 0, 1), end = t.clock >= 1, was = spots.get(t.id)?.yaw, want = t.goal.ship && t.length - t.done < 0.25 ? t.goal.yaw : Math.atan2(b[0] - a[0], b[1] - a[1]); // ships turn into their berth
        const turn = was == null ? 0 : Math.atan2(Math.sin(want - was), Math.cos(want - was)); // turns gently
        spots.set(t.id, { ...(end ? t.goal : null), x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, yaw: was == null ? want : was + turn * Math.min(1, dt * (t.goal.ship ? 6 : 10)), gait: end ? 0 : t.done + 0.001 }); if (end) over = true;
      }
      if (over) stop((t) => t.clock >= 1); drawTravellers();
    },
    dispose() { stop(); for (const q of sinking.values()) q.done(); sinking.clear(); for (const b of batches.values()) b.dispose(); shipBars.dispose(); riderBars.dispose(); smoke?.geometry.dispose(); },
  };
}
