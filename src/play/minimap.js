// The minimap: the schematic map in a corner, with clouds over everything unexplored, the towns, harbors and ships in the players' colors, and a frame
// around the part that the camera shows. It is cut out around the explored part and grows with it, so that the size of the world stays a secret. A click or a drag moves the camera there. The chart is drawn once per map, the pieces with every refresh, the frame with every move of the camera.
import { drawChart, seaColor } from '../render/chart.js';
import { distanceTo } from '../map/fields.js';
import { inLake } from '../rules/sea.js';

const CLOUD = [226, 230, 233], NIGHT = [13, 20, 38], DIM = 0.42, CHART = 800, MARGIN = 1.5; // CHART: pixels for the whole map; MARGIN: map units of clouds around the explored part

export function createMinimap(canvas, engine, colors) {
  const { THREE, camera, rig } = engine, ctx = canvas.getContext('2d'), layer = () => { const c = document.createElement('canvas'); c.width = c.height = canvas.width; return c; };
  const px = canvas.width, chart = document.createElement('canvas'), fog = document.createElement('canvas'), still = layer(), s = still.getContext('2d'); // still: everything but the frame
  let map = null, last = '', cut = null, known = null, truth = null; // known: what was explored when the clouds were last drawn; truth: squares from every sea square to land; cut: { x, z, w } the part of the map in view, in map units
  const at = (x, z) => { const k = px / cut.w; return [(x - cut.x) * k, (z - cut.z) * k]; }, spot = (cell) => at(map.grid.centerX(cell), map.grid.centerZ(cell));

  /** A new map: draw its chart. goals: islands that get a flag, as on the start screen. */
  function show(newMap, relief, goals) {
    map = newMap; const { data } = drawChart(map, relief, CHART, { signs: false, goals: goals?.size ? goals : null }); chart.width = chart.height = CHART; chart.getContext('2d').putImageData(new ImageData(data, CHART, CHART), 0, 0);
    fog.width = map.grid.cols; fog.height = map.grid.rows; known = null; truth = distanceTo((i) => map.terrain[i] !== 0, map.grid.cols, map.grid.rows);
  }
  /** A square around everything explored. */
  function fit(seen) {
    const { cols, rows, cell, x0, z0 } = map.grid, side = cols * cell; let a = cols, b = -1, c = rows, d = -1;
    for (let i = 0; i < seen.length; i++) if (seen[i]) { const x = i % cols, y = (i - x) / cols; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; }
    if (b < 0) return { x: x0, z: z0, w: side };
    const w = Math.min(side, (Math.max(b - a, d - c) + 1) * cell + 2 * MARGIN), place = (from, to) => Math.min(side - w, Math.max(0, ((from + to + 1) * cell - w) / 2)); return { x: x0 + place(a, b), z: z0 + place(c, d), w };
  }
  /** Clouds over everything unexplored. Light water would give away land that nobody has seen yet, so there the sea is painted as if that land weren't there. The light fog (rules/sight.js) darkens what is known but not in sight. Only redrawn when something of that has changed. */
  function clouds(seen, sight) {
    if (known && seen.every((v, i) => v + sight[i] === known[i])) return; known = seen.map((v, i) => v + sight[i]);
    const { cols, rows, cell } = map.grid, { terrain } = map, img = new ImageData(cols, rows), d = img.data, off = distanceTo((i) => seen[i] && terrain[i] !== 0, cols, rows);
    for (let i = 0, k = 0; i < seen.length; i++, k += 4) { const c = !seen[i] ? CLOUD : !terrain[i] && off[i] > truth[i] + 0.5 && !inLake(map, i) ? seaColor(off[i] * cell, off[i]) : null; const dim = seen[i] && !sight[i]; if (c) { for (let q = 0; q < 3; q++) d[k + q] = dim ? c[q] * (1 - DIM) + NIGHT[q] * DIM : c[q]; d[k + 3] = 255; } else if (dim) { d[k] = NIGHT[0]; d[k + 1] = NIGHT[1]; d[k + 2] = NIGHT[2]; d[k + 3] = 255 * DIM; } }
    fog.getContext('2d').putImageData(img, 0, 0); cut = fit(seen);
  }
  /** Explored land and all pieces that can be seen there. */
  function draw(game, who) {
    if (!map || game.map !== map) return; const p = who ?? game.s.current, seen = game.maps[p], sight = game.sight(p); clouds(seen, sight); s.clearRect(0, 0, px, px); s.imageSmoothingEnabled = true;
    { const { x0, z0, cols, cell } = map.grid, side = cols * cell, part = (img) => s.drawImage(img, ((cut.x - x0) / side) * img.width, ((cut.z - z0) / side) * img.height, (cut.w / side) * img.width, (cut.w / side) * img.height, 0, 0, px, px); part(chart); part(fog); }
    s.lineWidth = 2; s.strokeStyle = '#fff';
    const shape = (color, draws) => { s.fillStyle = color; s.beginPath(); draws(); s.closePath(); s.stroke(); s.fill(); };
    for (const h of game.s.harbors) if (game.sees(h, p)) { const [x, y] = spot(h.cell); shape(colors[h.player], () => s.arc(x, y, 3.5, 0, 7)); }
    for (const t of game.s.settlements) if (game.sees(t, p)) { const [x, y] = spot(t.cell), r = t.kind === 'city' ? 8 : 6; shape(colors[t.player], () => s.rect(x - r, y - r, 2 * r, 2 * r)); }
    const boat = (cell, color, on = sight) => { if (!on[cell]) return; const [x, y] = spot(cell); shape(color, () => { s.moveTo(x, y - 9); s.lineTo(x + 7, y + 6); s.lineTo(x - 7, y + 6); }); };
    for (const m of game.merchantsSeen(p)) boat(m.cell, '#fffaf0', seen); for (const q of game.s.pirates) boat(q.cell, '#222', seen); for (const x of game.s.ships) boat(x.cell, colors[x.player]);
    last = '';
  }
  /** The corners of the screen on the sea: [[x, z], …]. Rays that never come down end far out. */
  const ray = new THREE.Vector3();
  function corners() {
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { ray.set(u, v, 0.5).unproject(camera).sub(camera.position).normalize(); const d = Math.min(ray.y < -0.01 ? -camera.position.y / ray.y : 60, 60); return [camera.position.x + ray.x * d, camera.position.z + ray.z * d]; });
  }
  engine.onUpdate(() => {
    if (!cut || !canvas.clientWidth) return; const c = corners(), key = c.flat().map((v) => v.toFixed(2)).join(); if (key === last) return; last = key;
    ctx.clearRect(0, 0, px, px); ctx.drawImage(still, 0, 0); ctx.beginPath(); for (const [x, z] of c) ctx.lineTo(...at(x, z)); ctx.closePath(); ctx.lineJoin = 'round';
    ctx.lineWidth = 6; ctx.strokeStyle = '#4a362888'; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
  });
  const go = (e) => { if (!cut || !(e.buttons & 1)) return; const b = canvas.getBoundingClientRect(), rim = parseFloat(getComputedStyle(canvas).paddingLeft), w = b.width - 2 * rim; rig.lookAt(cut.x + ((e.clientX - b.left - rim) / w) * cut.w, cut.z + ((e.clientY - b.top - rim) / w) * cut.w); };
  canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch { /* no such pointer */ } go(e); }); canvas.addEventListener('pointermove', go);
  return { show, draw };
}
