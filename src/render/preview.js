// See-through town, city or road that follows the mouse. Drawn over everything else, so that no tree hides it.
// Allowed: natural colours and a light green ring, the same for every player. Not allowed: reddish, with a red cross.
import * as THREE from 'three';
import { ghostGeometry, SETTLEMENT } from './settlements.js';
import { createRoads } from './roads.js';
import { refineryPlace, refineryLook, standBuilding } from './towns.js';
import { refineryModel, BUILT, TALL } from './townModels.js';
import { harborModel, HARBOR_UNIT } from './harborModels.js';
import { harborPlace } from './harbors.js';
import { houseModel } from './houseModels.js';
import { lighthouseModel, lighthousePlace, LIGHTHOUSE_UNIT } from './lighthouses.js';
import { fishingPlace, HOUSE_SIZE } from './people.js';
import { setClearing } from './lens.js';
import { MARKS, RIM } from './marks.js';
import { TILE, townMiddle } from '../map/townPlan.js';

/** A building as one shape, player's colour marked by `roof`. parts: [{ g, color: is it the player's? }], matrix optional */
const ghosts = new Map();
function ghost(key, wide, tall, parts) {
  if (ghosts.has(key)) return ghosts.get(key);
  const pos = [], nor = [], col = [], roof = [], v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const { g, own, turn } of parts()) { if (!g) continue; const { position: P, normal: N, color: C } = g.attributes; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); if (turn) { v.applyMatrix4(turn); n.transformDirection(turn); } pos.push(v.x * wide, v.y * tall, v.z * wide); nor.push(n.x, n.y, n.z); col.push(C ? C.getX(i) : 1, C ? C.getY(i) : 1, C ? C.getZ(i) : 1); roof.push(own ? 1 : 0); } }
  const g = new THREE.BufferGeometry(); for (const [k, a, w] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['roof', roof, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, w)); ghosts.set(key, g); return g;
}
const refineryGhost = (good) => ghost(good, BUILT, BUILT * TALL, () => { const M = refineryModel(good), hub = new THREE.Object3D(); if (M.spin) { hub.position.set(...M.spin.at); hub.rotation.x = M.spin.rx ?? 0; } hub.updateMatrix(); return [{ g: M.solid }, { g: M.cloth, own: true }, { g: M.gems }, { g: M.simple }, { g: M.spinGeo, turn: hub.matrix }]; });
const harborGhost = () => ghost('harbor', HARBOR_UNIT, HARBOR_UNIT, () => { const M = harborModel('full'); return [{ g: M.solid }, { g: M.cloth, own: true }, { g: M.roof, own: true }]; });
const fishingGhost = () => ghost('fishing', HOUSE_SIZE, HOUSE_SIZE, () => { const M = houseModel('fish~'); return [{ g: M.solid }, { g: M.cloth, own: true }]; });
const lightGhost = () => ghost('lighthouse', LIGHTHOUSE_UNIT, LIGHTHOUSE_UNIT, () => { const M = lighthouseModel(); return [{ g: M.solid }, { g: M.lights }, { g: M.cloth, own: true }]; });
const COAST = { harbor: [harborPlace, harborGhost, 0.17], fishing: [fishingPlace, fishingGhost, 0.13], lighthouse: [lighthousePlace, lightGhost, 0.13] }; // where it stands, what it looks like, how wide its ring is

const CROWN = 0.09; // trees that stand this close beside the ghost would reach into it
const SEG = 56;

export function createPreview(map, R, { exits }) {
  const { grid } = map, group = new THREE.Group(), town = new THREE.Group(), roof = { value: new THREE.Color() }, bad = { value: 0 }, time = { value: 0 }, line = { value: new THREE.Color() };
  const tint = (o, key, frag, vert = '') => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o }); m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uRoof: roof, uBad: bad }); sh.vertexShader = 'attribute float roof; varying float vRoof;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvRoof = roof;${vert}`); sh.fragmentShader = 'varying float vRoof; uniform vec3 uRoof; uniform float uBad;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${frag}`); }; m.customProgramCacheKey = () => key; return m; };
  const body = tint({ transparent: true, opacity: 0.62, depthWrite: false, depthFunc: THREE.LessEqualDepth }, 'ghost', 'diffuseColor.rgb = mix(diffuseColor.rgb, uRoof * (0.6 + 0.4 * diffuseColor.r), vRoof); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.16, 0.11) * (dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2)) * 0.8 + 0.1), uBad);');
  const depth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
  const flat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uLine: line, uBad: bad, uTime: time },
    vertexShader: 'attribute vec2 way; varying vec2 vWay; void main() { vWay = way; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vWay; uniform vec3 uLine; uniform float uBad, uTime;
      void main() {
        float side = abs(vWay.x), edge = 1.0 - smoothstep(0.85, 1.0, side), dash = smoothstep(0.42, 0.5, abs(fract(vWay.y * 7.0 - uTime * 0.6 * (1.0 - uBad)) - 0.5) * 2.0);
        vec3 col = uLine * mix(1.0, ${RIM}, smoothstep(0.66, 0.74, side)); // a dark edge, for snow and for grass
        gl_FragColor = vec4(col, edge * mix(0.72 + 0.23 * dash, 0.9 * dash, uBad));
        #include <colorspace_fragment>
      }`,
  });
  const first = new THREE.Mesh(undefined, depth), second = new THREE.Mesh(undefined, body); first.renderOrder = 11; second.renderOrder = 12;
  first.onBeforeRender = (r) => r.clearDepth(); // from here on only the ghost hides parts of itself
  town.add(first, second);
  // the ring and the cross are one strip each, laid onto the ground wherever the ghost is
  const ring = new THREE.Mesh(new THREE.BufferGeometry(), flat); ring.renderOrder = 10; ring.frustumCulled = false;
  { const way = [], index = []; for (let i = 0; i <= SEG; i++) way.push(-1, i / SEG * 1.45, 1, i / SEG * 1.45); for (let c = 0; c < 2; c++) for (let i = 0; i <= 12; i++) way.push(-1, 0, 1, 0); // way.y = 0: no gaps in the cross
    for (let i = 0; i < SEG; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); for (let c = 0; c < 2; c++) for (let i = 0; i < 12; i++) { const a = 2 * (SEG + 1) + c * 26 + 2 * i; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    ring.geometry.setAttribute('way', new THREE.Float32BufferAttribute(way, 2)); ring.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(way.length / 2 * 3), 3)); ring.geometry.setIndex(index); }
  const tilt = new THREE.Group(); tilt.matrixAutoUpdate = false; tilt.add(town); group.add(ring, tilt); group.visible = false;
  let now = null, road = null, chain = '', x = 0, z = 0, turn = 0, wantTurn = 0, far = 5;
  const y = (a, b) => Math.max(R.standAt(a, b), 0) + 0.012;
  function lay() {
    const r = now.r, p = ring.geometry.attributes.position; let k = 0;
    const put = (a, b) => p.setXYZ(k++, a, y(a, b), b);
    for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2; for (const w of [1.14, 1.27 + Math.min(0.5, far * 0.018)]) put(x + Math.sin(a) * r * w, z + Math.cos(a) * r * w); }
    for (const s of [-1, 1]) for (let i = 0; i <= 12; i++) { const t = (i / 6 - 1) * r * 0.82; for (const w of [-0.018, 0.018]) put(x + t - w * s, z + t * s + w); }
    p.needsUpdate = true; ring.geometry.setDrawRange(0, now.ok ? SEG * 6 : Infinity);
    let top = -9, low = 9; for (let i = 0; i < 9; i++) { const h = y(x + (i ? Math.cos(i * 0.785) * r : 0), z + (i ? Math.sin(i * 0.785) * r : 0)); top = Math.max(top, h); low = Math.min(low, h); }
    town.position.set(x, now.y ?? low + (top - low) * 0.7, z); town.rotation.y = turn;
    const { gx = 0, gz = 0 } = now; tilt.matrix.set(1, 0, 0, 0, gx, 1, gz, -gx * now.x - gz * now.z, 0, 0, 1, 0, 0, 0, 0, 1); tilt.matrixWorldNeedsUpdate = true; // leans with the land like the finished building
  }
  function dropRoad() { if (road) { group.remove(road.mesh); road.dispose(); road = null; } chain = ''; }
  return {
    group,
    /** p: { town: { cell, kind, player } | null, road: { cells, player } | null, ok }, color of the player, only for the roofs and flags; null = nothing. */
    set(p, color) {
      const had = now, f = p?.refinery ?? (p?.building && { ...p.building, good: p.building.kind }), g = map.grid; now = p?.town?.cell >= 0 ? { ...p.town, ok: p.ok !== false } : null;
      if (now) Object.assign(now, { r: SETTLEMENT[now.kind], x: g.centerX(now.cell), z: g.centerZ(now.cell) });
      if (f?.tiles?.length) { const at = refineryPlace(f.tiles); now = { good: refineryLook({ ...f, stage: 2 }), player: f.player, ok: p.ok !== false, r: TILE * Math.hypot(at.w, at.d) * 0.45, x: townMiddle(g, f.cell)[0] + at.x, z: townMiddle(g, f.cell)[1] + at.z, turn: at.turn, w: at.w * TILE / 2, d: at.d * TILE / 2 }; if (p.building) { const s = standBuilding(R, now.x, now.z, at.w, at.d); Object.assign(now, { y: s.y, gx: s.gx, gz: s.gz }); } }
      const kind = Object.keys(COAST).find((k) => p?.[k]), port = p?.[kind]; // where none can stand it is shown anyway, crossed out
      if (port?.cell >= 0) { const [place, model, r] = COAST[kind], at = place(map, R, port.cell) ?? { x: g.centerX(port.cell), z: g.centerZ(port.cell), face: 0 }; now = { model, ok: p.ok !== false, r, x: at.x, y: at.y, z: at.z, turn: at.face }; }
      const cells = p?.road?.cells?.length > 1 ? p.road.cells : null;
      group.visible = !!(now || cells); town.visible = ring.visible = !!now;
      if (now && p.tiles && now.kind === 'town') { [now.x, now.z] = townMiddle(g, now.cell); now.w = now.d = TILE; }
      setClearing(now && { x: now.x, z: now.z, w: (now.w ?? now.r * 0.8) + CROWN, d: (now.d ?? now.r * 0.8) + CROWN });
      if (!cells) dropRoad(); if (!group.visible) return;
      const ok = p.ok !== false; bad.value = ok ? 0 : 1; roof.value.set(color); line.value.set(ok ? MARKS.build : MARKS.bad);
      if (cells && cells.join() !== chain) { dropRoad(); chain = cells.join(); road = createRoads(map, R, [{ cells }]); road.mesh.material = flat; road.mesh.renderOrder = 10; group.add(road.mesh); }
      if (!now) return;
      if (now.good || now.model) { first.geometry = second.geometry = now.model ? now.model() : refineryGhost(now.good); wantTurn = now.turn; if (!had) { x = now.x; z = now.z; turn = wantTurn; } return lay(); }
      const tiles = p.tiles && now.kind === 'town'; first.geometry = second.geometry = ghostGeometry(now.kind, tiles, now.silos?.[0]?.level ?? 0); if (tiles) { [now.x, now.z] = townMiddle(g, now.cell); now.r = TILE * 1.25; wantTurn = 0; if (!had) { x = now.x; z = now.z; turn = 0; } return lay(); }
      const ways = exits({ cell: now.cell, player: now.player });
      if (cells) { const c = cells[0] === now.cell ? cells : [...cells].reverse(), e = c[Math.min(3, c.length - 1)]; if (c[0] === now.cell) ways.unshift(Math.atan2(g.centerX(e) - g.centerX(now.cell), g.centerZ(e) - g.centerZ(now.cell))); } // the gate faces the new road
      if (ways.length) wantTurn = ways[0];
      if (!had) { x = now.x; z = now.z; turn = wantTurn; }
      lay();
    },
    /** dist: how far away the camera is; from afar the ring gets thicker */
    update(dt, dist = far) {
      time.value += dt; if (!now) return; if (Math.abs(dist / far - 1) > 0.05) { far = dist; lay(); }
      const gx = now.x - x, gz = now.z - z, gt = Math.atan2(Math.sin(wantTurn - turn), Math.cos(wantTurn - turn)); if (Math.abs(gx) + Math.abs(gz) + Math.abs(gt) < 0.0005) return;
      const f = 1 - Math.exp(-dt * 24); x += gx * f; z += gz * f; turn += gt * f; lay(); // glides from cell to cell
    },
    dispose() { setClearing(null); dropRoad(); ring.geometry.dispose(); for (const m of [body, depth, flat]) m.dispose(); },
  };
}
