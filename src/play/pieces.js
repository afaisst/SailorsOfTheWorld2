// What the game screen adds to the landscape: glowing spots, the planned road.
import * as THREE from 'three';
import { seenRoad } from '../rules/sight.js';
import { MARKS, RIM, bands } from '../render/marks.js';
import { SIGN_SIZE, SIGN_FADE } from '../render/loyalty.js';

const fit = (x) => ({ ...x, health: (x.hp ?? 100) / 100 }); // ships and riders, with their health from 0 to 1
export function createPieces(view) {
  const root = new THREE.Group(); view.engine.scene.add(root); view.setTiers?.(true); // workshops bring raw goods
  const at = (cell, up = 0) => { const g = view.map.grid, x = g.centerX(cell), z = g.centerZ(cell); return new THREE.Vector3(x, Math.max(view.relief.heightAt(x, z), 0) + up, z); };
  const eye = new THREE.Raycaster(); let net = null, viewer = null; const marks = new THREE.Group(), path = new THREE.Group(), waves = new THREE.Group(), outline = new THREE.Group(); root.add(marks, path, waves, outline);
  const dot = bands([[0, 0.8, 1], [0.8, 1, RIM]], 16), o = new THREE.Object3D();
  function dots(group, cells, color, size, opacity) {
    for (const c of group.children) { c.material.dispose(); c.dispose(); } group.clear();
    if (!cells.length) return;
    const m = new THREE.InstancedMesh(dot, new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide }), cells.length);
    cells.forEach((c, k) => { o.position.copy(at(c, 0.03)); o.scale.setScalar(size); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
    m.renderOrder = 5; m.frustumCulled = false; group.add(m);
  }
  const ring = new THREE.Mesh(bands([[0.231, 0.24, RIM], [0.24, 0.283, 1], [0.283, 0.293, RIM]], 48), new THREE.MeshBasicMaterial({ color: MARKS.unit, vertexColors: true, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false, side: THREE.DoubleSide }));
  ring.renderOrder = 6; ring.visible = false; root.add(ring);

  // a small sign over every building whose work is paused
  const sign = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fbf6ea'; x.strokeStyle = '#4a3628'; x.lineWidth = 5; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#4a3628'; x.fillRect(21, 19, 8, 26); x.fillRect(35, 19, 8, 26); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true });
    m.onBeforeCompile = (s) => { // as large as the signs over the towns, at every zoom
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vFade; void main() {').replace('mvPosition.xy += rotatedPosition;', `{ float d = -mvPosition.z, s = ${SIGN_SIZE}; vFade = ${SIGN_FADE}; mvPosition.y += s * 0.6; mvPosition.xy += position.xy * s * 1.02; }`);
      s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vFade; void main() {').replace('#include <opaque_fragment>', 'diffuseColor.a *= vFade;\n#include <opaque_fragment>');
    }; return m; })(), signs = new THREE.Group(); root.add(signs);
  const paused = (cells) => { signs.clear(); for (const c of cells) { const o = new THREE.Sprite(sign); o.position.copy(at(c, 0.16)); o.frustumCulled = false; o.renderOrder = 8; signs.add(o); } };

  return {
    /** Everything that player p sees: their own things, and those of others where no fog lies, not even the light one (rules/sight.js). */
    draw(game, colors, p = game.s.current, away = null) { // away: Map worker → cell, for firefighters whose last walk is shown again: where they set off
      const { s } = game, seen = game.maps[p], sight = game.sight(p), known = (x) => game.sees(x, p), cells = (list) => list.filter((x) => sight[x.cell]);
      const swap = viewer !== p; viewer = p; // another player looks: their clouds are there at once
      paused([...s.workers.filter((w) => w.working && w.paused && known(w)).map((w) => w.cell), ...s.settlements.filter(known).flatMap((t) => t.refineries.filter((r) => r.paused).map((r) => r.cells[0]))]);
      view.setSeason?.(game.calendar);
      view.setSight?.(sight, swap); if (swap) view.setOwners(null); // (land that the next player knows didn't change hands, so nothing lights up)
      view.setRoads(s.roads.flatMap((r) => seenRoad(r, p, sight)).map((r) => ({ ...r, stone: r.cells.map((c) => !!s.stone[c]) })), colors); view.setOwners(game.owner); view.setHarbors?.(s.harbors.filter(known), colors);
      const omen = game.warnings(p); view.setLighthouses?.(s.lighthouses.filter(known).map((h) => ({ ...h, warn: omen.lights.has(h.id) })), colors); dots(waves, [...new Set(omen.waves.flatMap((w) => [...w.sea.filter((_, k) => k % 5 === 0), ...w.beach]))], '#ffb347', 0.032, 0.8);
      const busy = new Set(s.players.flatMap((_, q) => game.refining(q).filter((m) => !m.waits).map((m) => `${m.home},${m.slot}`)));
      view.setSettlements(s.settlements.filter(known).map((t) => ({ ...t, capital: game.capital(t.player) === t, offense: game.offense(t), defense: game.defense(t), happiness: Math.max(0, Math.min(1, 0.5 + t.happy / (t.happy < 0 ? 10 : 15))), danger: game.threats(t).find((r) => known(r))?.player ?? null, refineries: t.refineries.filter((r) => r.tiles.length).map((r) => ({ ...r, busy: busy.has(`${t.id},${r.slot}`) })) })), colors);
      view.setPeople(s.workers.filter((w) => known(w) && (w.working || w.build || w.target != null || away?.has(w.id) || !(game.inTown(w) || game.atPost(w) || (w.town && game.inTown(w, w.town))))).map((w) => (away?.has(w.id) ? { ...w, cell: away.get(w.id), target: w.target ?? w.cell } : w)), s.riders.filter(known).map((r) => ({ ...fit(r), before: game.gate(r)?.id })), colors); // (who has no work stays inside the town)
      const parched = new Set(s.weather.filter((w) => w.kind === 'drought').flatMap((w) => [...game.patch(w)])); view.setFields?.(game.fields().map((f) => { if (f.player === p) return f; const on = f.cells.map((c) => !!sight[c]), part = (list) => list?.filter((_, k) => on[k]); return { ...f, cells: part(f.cells), useful: part(f.useful) }; }).filter((f) => f.cells.length).map((f) => (parched.size && f.good === 'grain' ? { ...f, useful: f.cells.map((c, k) => f.useful?.[k] !== false && !parched.has(c)) } : f)), colors); // (corn dries up in a drought)
      view.setFishing?.(game.fishing().filter((f) => (f.ice ? f.works || f.stuck : f.boat) && known({ player: f.player, cell: f.house })), colors); view.setFishStock?.(cells(game.fishStock())); view.setShips?.(s.ships.filter(known).map(fit), colors);
      view.setMerchants?.(game.merchantsSeen(p).map(({ id, cell, harbor, trail }) => ({ id, cell, harbor, ...(trail && { cells: trail }) }))); view.setFog?.(seen, swap);
      view.setWeather(s.weather.filter((w) => game.weatherSeen(w, p)).map((w) => ({ id: w.id, kind: w.kind, cells: w.sea ?? game.patch(w), beach: w.beach, from: w.from, left: w.turnsLeft / w.turns }))); this.tornados(game, p); this.pirates(game, p);
      view.setBurnt?.(cells([...game.burntCells()].map(([cell, { grown }]) => ({ cell, grown }))));
      view.setForest?.(cells(game.cutForest())); view.setLush?.(cells([...game.lushCells()].map(([cell, left]) => ({ cell, left }))));
      view.setLoads(s.loads.filter((x) => known({ player: x.player, cell: x.cells[x.at] })).map((x) => ({ id: x.id, player: x.player, good: x.good, amount: x.n, cells: x.cells, from: swap ? x.at : x.from, at: x.at })), colors); // (the carts of another player stand where they are; they only roll when their turn begins)
      view.engine.redrawShadows();
    },
    pirates(game, p = game.s.current) { view.setPirates?.(game.piratesSeen(p).map(({ id, cell, trail, hp }) => ({ id, cell, ...(trail?.length > 1 && { cells: trail }), health: hp / 100 }))); },
    /** The tornados that the player sees. Only a lighthouse knows where they go next. */
    tornados(game, p = game.s.current) { const known = game.warnings(p).tornados; view.setTornados(game.tornadosSeen(p).map((t) => ({ id: t.id, cell: t.cell, ...(known.includes(t) && { next: t.next }) }))); },
    /** Places a unit can go to, or (build = true) where something can be built. */
    spots(cells, build = false) { dots(marks, cells, build ? MARKS.build : MARKS.unit, 0.045, 0.85); },
    /** The circle a worker works in: { cell, r, ok }, or null. */
    circle(c) { view.setCircle?.(c); },
    road(cells, ok) { dots(path, cells, ok ? MARKS.unit : MARKS.bad, 0.055, 0.95); },
    /** Lines around the squares of the known land, to judge sizes. */
    grid(game) {
      if (net) { root.remove(net); net.geometry.dispose(); net.material.dispose(); net = null; } if (!game) return;
      const { grid, terrain } = game.map, e = grid.cell / 2, p = [], up = (x, z) => p.push(x, Math.max(view.relief.heightAt(x, z), 0) + 0.012, z);
      const land = (i) => i >= 0 && terrain[i] && game.seen[i];
      for (let i = 0; i < grid.count; i++) {
        if (!land(i)) continue; const x = grid.centerX(i), z = grid.centerZ(i);
        up(x - e, z - e); up(x + e, z - e); up(x - e, z - e); up(x - e, z + e);
        if (!land(grid.cellAt(x + 2 * e, z))) { up(x + e, z - e); up(x + e, z + e); } if (!land(grid.cellAt(x, z + 2 * e))) { up(x - e, z + e); up(x + e, z + e); }
      }
      net = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.LineBasicMaterial({ color: '#1d2433', transparent: true, opacity: 0.45, depthWrite: false })); net.renderOrder = 4; root.add(net);
    },
    /** The field being outlined: ground = [{ cell, color, opacity }], corners = [[x, z]] as far as they are set, next = the corner under the mouse, ok = false: it can't be used like this. null = nothing. */
    field(plan) {
      for (const c of [...outline.children]) { outline.remove(c); c.material.dispose(); if (c.geometry !== dot) c.geometry.dispose(); } if (!plan) return;
      const { grid } = view.map, spot = ([x, z], up) => new THREE.Vector3(x, Math.max(view.relief.heightAt(x, z), 0) + up, z), e = grid.cell * 0.46, p = [], tint = [], c = new THREE.Color();
      for (const { cell, color, opacity } of plan.ground) {
        const x = grid.centerX(cell), z = grid.centerZ(cell), q = [[-e, -e], [-e, e], [e, e], [e, -e]].map(([a, b]) => spot([x + a, z + b], 0.012)); c.set(color);
        for (const k of [0, 1, 2, 0, 2, 3]) { p.push(q[k].x, q[k].y, q[k].z); tint.push(c.r, c.g, c.b, opacity); }
      }
      const add = (o, order) => { o.renderOrder = order; o.frustumCulled = false; outline.add(o); };
      if (p.length) add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 4)), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, depthTest: false })), 5);
      const line = [...plan.corners, ...(plan.next ? [plan.next] : [])], quads = [], shade = [], w = 0.007; c.set(plan.ok === false ? MARKS.bad : MARKS.unit);
      for (const wide of [1.7, 1]) line.forEach((a, k) => { const b = line[(k + 1) % line.length], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!n || (line.length === 2 && k)) return; const u = (a[1] - b[1]) / n * w * wide, v = (b[0] - a[0]) / n * w * wide, d = wide > 1 ? RIM : 1, s = [[a[0] + u, a[1] + v], [a[0] - u, a[1] - v], [b[0] - u, b[1] - v], [b[0] + u, b[1] + v]].map((q) => spot(q, 0.02)); for (const i of [0, 1, 2, 0, 2, 3]) { quads.push(s[i].x, s[i].y, s[i].z); shade.push(c.r * d, c.g * d, c.b * d); } });
      if (quads.length) add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(quads, 3)).setAttribute('color', new THREE.Float32BufferAttribute(shade, 3)), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false })), 6);
      line.forEach((a, k) => { const m = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: k ? MARKS.unit : MARKS.build, vertexColors: true, toneMapped: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false })); m.position.copy(spot(a, 0.025)); m.scale.setScalar(k ? 0.013 : 0.02); add(m, 7); });
    },
    /** The point of a building at screen position (px, py): { x, z }, or null if the land is in front or nothing stands there. Unlike view.pick it also finds roofs and walls. */
    building(px, py) {
      const { camera, canvas } = view.engine, r = canvas.getBoundingClientRect(), ground = view.pick(px, py, true), all = []; eye.setFromCamera(new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2), camera);
      for (const k of ['towns', 'people', 'harbors', 'lighthouses']) view[k]?.group.traverse((m) => { if (m.isMesh && m.visible) { if (m.isInstancedMesh) m.boundingSphere = null; all.push(m); } }); // (that sphere is from before the last change)
      const hit = eye.intersectObjects(all, false)[0]; if (!hit || (ground && eye.ray.origin.distanceTo(new THREE.Vector3(ground.x, ground.y, ground.z)) < hit.distance)) return null;
      const { x, z } = hit.point.addScaledVector(eye.ray.direction, 0.02); return { x, z }; // (a little way into it)
    },
    /** A ring around a place: white around units and what is selected, light green (build = true) where a building would stand. */
    ring(cell, size = 0.17, build = false) { ring.visible = cell != null; ring.material.color.set(build ? MARKS.build : MARKS.unit); if (cell != null) { ring.position.copy(at(cell, 0.04)); ring.scale.setScalar(size / 0.29); } },
  };
}
