// Everything of the players at the water: harbors, and the fishing boats that go out from the fishing houses.
// Boats are only for the eye, like the handcarts: the rules say which house fishes where, nothing here counts fish.
import * as THREE from 'three';
import { quayAt, seaRoute } from '../map/shore.js';
import { Batch, materials } from './people.js';
import { damaged } from './damage.js';
import { createIceFishing } from './iceFishing.js';
import { harborModel, boatModel, HARBOR_UNIT, BOAT } from './harborModels.js';

const REACH = 8; // longest way of a fishing boat, over water in map units
const PACE = 0.13, SLOW = 0.022, LAND = 5, FISHING = 16; // map units per second under way and with the net out; seconds at the jetty and at the fishing ground
const FAR = 13; // from further away nobody sees the boats move
const KIND = ['site', 'half', 'full'], HURRY = 4; // seconds a boat needs to get home when the bell rings
const kindOf = (h) => KIND[h.stage ?? 2] + (h.damaged && (h.stage ?? 2) === 2 ? '!' : '');

/** Height and direction of a harbor on this cell, or null where none can stand. */
export function harborPlace(map, R, cell) {
  const q = quayAt(map, cell, 'harbor'); if (!q) return null;
  const x = map.grid.centerX(cell), z = map.grid.centerZ(cell), [c, s] = q.dir; let y = 0.032;
  for (const a of [-1, -0.5, 0, 0.55]) for (const b of [-0.6, -0.2, 0.2]) y = Math.max(y, R.heightAt(x + (s * a + c * b) * HARBOR_UNIT, z + (-c * a + s * b) * HARBOR_UNIT) + 0.003); // across and along the quay
  return { x, y: Math.min(y, 0.11), z, face: Math.atan2(c, s), dir: q.dir, sea: q.sea, jetty: q.jetty };
}

export function createHarbors(map, R, sea = () => null) {
  const { grid } = map, group = new THREE.Group(), X = materials(), batches = new Map(), o = new THREE.Object3D(), col = new THREE.Color(), growing = new Map(), starts = new Map(), ways = new Map();
  const batch = (k, geo, mat, opt) => { if (!batches.has(k)) batches.set(k, new Batch(group, geo, mat, opt)); return batches.get(k); };
  const onIce = createIceFishing(R); group.add(onIce.group); let list = [], colors = [], boats = [], sinking = new Map(), clock = 0, first = true, shown = null;

  function draw() {
    for (const kind of [...KIND, 'full!']) {
      const all = list.filter((h) => kindOf(h) === kind), broken = kind === 'full!'; if (!all.length && !batches.has(`${kind}|solid`)) continue;
      const M = broken ? damaged(harborModel('wreck'), 'harbor') : harborModel(kind), parts = [['solid', broken ? X.roof : X.solid], ['cloth', X.cloth], ['roof', X.roof], ['lights', X.light]].filter(([p]) => M[p]).map(([p, mat]) => [p, batch(`${kind}|${p}`, M[p], mat, { shadow: p !== 'lights' })]);
      for (const [, b] of parts) b.begin(all.length);
      for (const h of all) {
        const t = growing.get(h.id) ?? 1, g = t - 1, up = Math.max(0.01, 1 + 2.7 * g * g * g + 1.7 * g * g); o.position.set(h.at.x, h.at.y, h.at.z); o.rotation.set(0, h.at.face, 0); o.scale.set(HARBOR_UNIT, HARBOR_UNIT * up, HARBOR_UNIT); o.updateMatrix(); col.set(colors[h.player] ?? '#ffffff');
        for (const [p, b] of parts) b.add(o.matrix, p === 'cloth' || p === 'roof' ? col : null);
      }
      for (const [, b] of parts) b.end();
    }
  }

  /** The round trip of a boat: from the jetty to the fishing ground, once around it, and home beside its own track. → { p, at, length, from, to } (from/to: where the net is out) */
  function trip(house, ground) {
    const key = `${house},${ground}`; if (ways.has(key)) return ways.get(key);
    const q = quayAt(map, house, 'fishing'), route = q && (q.sea === ground ? [ground] : seaRoute(map, q.sea, ground, REACH)); let way = null;
    if (route) {
      const [c, s] = q.dir, hx = grid.centerX(house), hz = grid.centerZ(house), pt = (i) => [grid.centerX(i), grid.centerZ(i)];
      const berth = [hx + c * 0.24 - s * 0.075, hz + s * 0.24 + c * 0.075], off = [hx + c * 0.42 - s * 0.05, hz + s * 0.42 + c * 0.05], back = [hx + c * 0.42 + s * 0.09, hz + s * 0.42 - c * 0.09], turn = [hx + c * 0.33 + s * 0.1, hz + s * 0.33 - c * 0.1];
      let line = route.slice(1).map(pt); for (let n = 0; n < 4; n++) line = line.map((a, k) => (k && k < line.length - 1 ? [(line[k - 1][0] + 2 * a[0] + line[k + 1][0]) / 4, (line[k - 1][1] + 2 * a[1] + line[k + 1][1]) / 4] : a));
      const [gx, gz] = pt(ground), r = 0.085, before = line.at(-2) ?? off, a0 = Math.atan2(before[1] - gz, before[0] - gx), way1 = line.slice(0, -1), beside = (l, k, e) => { const a = l[Math.max(0, k - 1)], b = l[Math.min(l.length - 1, k + 1)], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [l[k][0] - (b[1] - a[1]) / n * e, l[k][1] + (b[0] - a[0]) / n * e]; };
      const circle = Array.from({ length: 13 }, (_, k) => { const a = a0 + 0.5 + (k / 12) * (Math.PI * 2 - 1.0); return [gx + Math.cos(a) * r, gz + Math.sin(a) * r]; });
      const out = way1.map((_, k) => beside(way1, k, 0.025)), home = way1.map((_, k) => beside(way1, k, -0.025)).reverse();
      const raw = [berth, off, ...out, ...circle, ...home, back, turn, [hx + c * 0.22 + s * 0.02 - s * 0.075, hz + s * 0.22 - c * 0.02 + c * 0.075]]; // (nearly closed: it ends where it began)
      raw[raw.length - 1] = berth;
      // evenly spaced and rounded
      let p = []; for (let k = 1; k < raw.length; k++) { const [a, b] = [raw[k - 1], raw[k]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.03)); for (let e = 0; e < n; e++) p.push([a[0] + (b[0] - a[0]) * e / n, a[1] + (b[1] - a[1]) * e / n]); } p.push(berth);
      for (let n = 0; n < 5; n++) p = p.map((a, k) => (k && k < p.length - 1 ? [(p[k - 1][0] + 2 * a[0] + p[k + 1][0]) / 4, (p[k - 1][1] + 2 * a[1] + p[k + 1][1]) / 4] : a));
      const at = [0]; for (let k = 1; k < p.length; k++) at.push(at[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
      const nearGround = p.map((a, k) => [Math.hypot(a[0] - gx, a[1] - gz), k]).filter(([d]) => d < r * 1.25).map(([, k]) => k), length = at.at(-1), k0 = nearGround[0] ?? p.length >> 1, slow = Math.min(at[nearGround.at(-1) ?? k0] - at[k0], SLOW * FISHING);
      way = { p, at, length, from: at[k0], to: at[k0] + slow, seconds: LAND + (length - slow) / PACE + slow / SLOW };
    }
    ways.set(key, way); return way;
  }
  /** How far along its way a boat is now. */
  function along({ way: { length, from, to, seconds }, start }) { const s = (clock - start) % seconds - LAND, t1 = from / PACE, t2 = t1 + (to - from) / SLOW; return s <= 0 ? 0 : s < t1 ? s * PACE : s < t2 ? from + (s - t1) * SLOW : Math.min(length, to + (s - t2) * PACE); }
  function sail() {
    if (!boats.length && !batches.has('boat|solid')) return;
    const M = boatModel(), solid = batch('boat|solid', M.solid, X.ship, { shadow: false }), cloth = batch('boat|cloth', M.cloth, X.shipCloth, { shadow: false }), sails = batch('boat|sail', M.sail, X.shipCloth, { shadow: false }), net = batch('boat|net', M.net, X.ship, { shadow: false });
    for (const b of [solid, cloth, sails, net]) b.begin(boats.length);
    for (const b of boats) {
      const down = sinking.get(b.id); if (down?.t >= 1) continue;
      const { p, at, length, from, to, seconds } = b.way; let s = (clock - b.start) % seconds, d = 0, fishing = false;
      const home = starts.get(b.id)?.home; let back = 1;
      if (b.ice) { d = b.stuck ? (from + to) / 2 : 0; s = 0; } else if (b.stay && !down) { const span = Math.max(0.01, to - from), t = (((clock - b.start) * SLOW) % (2 * span) + 2 * span) % (2 * span); d = from + Math.min(t, 2 * span - t); back = t < span ? 1 : -1; fishing = true; } else if (down) { d = home && clock - home.at >= home.time ? 0 : (from + to) / 2; s = 0; } else
      if (home) { const t = Math.min(1, (clock - home.at) / home.time), e = t * (2 - t); if (t < 1) { d = home.out ? home.d * (1 - e) : home.d + (length - home.d) * e; back = home.out ? -1 : 1; } } // the bell has rung
      else if (s > LAND) { s -= LAND; const t1 = from / PACE, t2 = t1 + (to - from) / SLOW; if (s < t1) d = s * PACE; else if (s < t2) { d = from + (s - t1) * SLOW; fishing = true; } else d = Math.min(length, to + (s - t2) * PACE); }
      let lo = 1, hi = at.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (at[mid] < d) lo = mid + 1; else hi = mid; }
      const a = p[lo - 1], e = p[lo], f = Math.min(1, Math.max(0, (d - at[lo - 1]) / (at[lo] - at[lo - 1] || 1))), a0 = p[Math.max(0, lo - 2)], e0 = p[Math.min(p.length - 1, lo + 1)], tie = Math.min(1, Math.min(d, length - d) / 0.09); // at the jetty it lies along the planks
      let yaw = Math.atan2((e0[0] - a0[0]) * back, (e0[1] - a0[1]) * back); if (tie < 1) yaw = b.out + Math.atan2(Math.sin(yaw - b.out), Math.cos(yaw - b.out)) * tie;
      o.position.set(a[0] + (e[0] - a[0]) * f, 0, a[1] + (e[1] - a[1]) * f); o.rotation.set(0, yaw, 0, 'YXZ'); o.scale.setScalar(BOAT);
      sea()?.carry(o, BOAT); if (b.stuck) { o.position.y += 0.002; o.rotation.set(0.04, yaw, b.id % 2 ? 0.2 : -0.2, 'YXZ'); }
      if (down) { const t = down.t, k = t * t; o.position.y -= 0.14 * k; o.rotation.set(-0.95 * Math.min(1, t * 1.4) ** 2, yaw + 9 * k, 0.5 * Math.sin(t * 5) * t, 'YXZ'); o.scale.setScalar(BOAT * (1 - 0.35 * k)); }
      o.updateMatrix(); col.set(b.color);
      solid.add(o.matrix); cloth.add(o.matrix, col); if (fishing) net.add(o.matrix); else if (d > 0.05 && length - d > 0.05) sails.add(o.matrix, col);
    }
    for (const b of [solid, cloth, sails, net]) b.end();
  }

  return {
    group,
    /** list: [{ id, player, cell, stage }]. Cells where no harbor can stand are left out. True if anything has changed. */
    set(next, tint) {
      const now = JSON.stringify([next.map((h) => [h.id, h.player, h.cell, h.stage ?? 2, !!h.damaged]), tint ?? colors]); if (now === shown) return false;
      const had = new Map(list.map((h) => [h.id, h])); if (tint) colors = tint;
      list = next.map((h) => ({ ...h, at: harborPlace(map, R, h.cell) })).filter((h) => h.at);
      if (shown) for (const h of list) { const q = had.get(h.id); if (!q || q.cell !== h.cell || (q.stage ?? 2) !== (h.stage ?? 2) || (q.damaged && !h.damaged)) growing.set(h.id, 0); }
      shown = now; draw(); return true;
    },
    /** list: [{ id, player, house, ground, home, ice, works, stuck, stay }]; home: the bell has rung, the boat sails straight back and stays at the jetty. ice: the water is frozen, the fisher walks to the ground instead (works), and the boat lies at the jetty or is stuck out there. stay: it is out beyond the ice and only sails about at its ground. */
    setFishing(next, tint) {
      for (const [id, q] of sinking) if (!next.some((b) => b.id === id)) { sinking.delete(id); q.done(); }
      if (tint) colors = tint; const old = new Map(starts); starts.clear();
      boats = next.map((b) => { const way = trip(b.house, b.ground); if (!way) return null; const key = `${b.house},${b.ground}`, known = old.get(b.id), rings = !!b.home, start = known?.key === key && !(known.home && !rings) ? known.start : known?.home ? clock : first ? clock - ((b.id * 0.618) % 1) * way.seconds : clock; let home = null;
        if (rings) { home = known?.key === key ? known.home : null; if (!home) { const d = first || !known ? 0 : along({ way, start }), out = d < (way.from + way.to) / 2, rest = out ? d : way.length - d; home = { at: clock, d, out, time: d ? Math.max(0.6, Math.min(HURRY, rest / PACE)) : 0 }; } }
        starts.set(b.id, { key, start, home }); const [c, s] = quayAt(map, b.house, 'fishing').dir; return { id: b.id, ice: !!b.ice, stay: !!b.stay, stuck: !!b.stuck, works: !!b.works, ground: [grid.centerX(b.ground), grid.centerZ(b.ground)], way, start, color: colors[b.player] ?? '#ffffff', out: Math.atan2(c, s) }; }).filter(Boolean);
      if (next.length) first = false; sail(); onIce.set(boats.filter((b) => b.ice && b.works));
    },
    /** The boat of this fisher goes down at its fishing ground and stays away until the fisher has left the list once. Null if there is none. */
    sink(id) { if (sinking.has(id) || !boats.some((b) => b.id === id)) return null; return new Promise((done) => { sinking.set(id, { t: 0, done }); setTimeout(done, 4000); }); },
    get places() { return list.map((h) => h.at); },
    placeOf(id) { return list.find((h) => h.id === id)?.at ?? null; },
    circles() { return list.map((h) => ({ x: h.at.x - h.at.dir[0] * 0.02, z: h.at.z - h.at.dir[1] * 0.02, r: 0.13 })); },
    /** True when a harbor has just finished growing. */
    update(dt, dist) {
      clock += dt; for (const q of sinking.values()) if (q.t < 1) { q.t = Math.min(1, q.t + dt / 2.2); if (q.t >= 1) q.done(); }
      if (boats.length && dist < FAR) sail(); onIce.update(dt, dist); if (!growing.size) return false;
      for (const [id, t] of growing) { if (t >= 1) growing.delete(id); else growing.set(id, Math.min(1, t + dt / 0.7)); } draw(); return !growing.size;
    },
    dispose() { for (const q of sinking.values()) q.done(); for (const b of batches.values()) b.dispose(); onIce.dispose(); },
  };
}
