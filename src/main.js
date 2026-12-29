// Map viewer: look at generated worlds and try out settings.
import { T, say, language, onLanguage, languageButtons } from './text/index.js';
import { extensionSpots, tileCells, CORE } from './map/townPlan.js';
import { createEngine } from './core/engine.js';
import { WorldView, LOOKS } from './render/worldView.js';
import { DETAIL } from './render/peaks.js';
import { generateMap } from './map/mapgen.js';
import { generateWorld } from './map/worlds.js';
import { buildRelief, LOOK } from './map/relief.js';
import { countTerrain, islandName, TERRAIN, MOUNTAINS } from './map/mapData.js';
import { cavesOf } from './render/course.js';
import { snowLine } from './rules/seasons.js';
import { travel } from './rules/travel.js';
import { quayAt, harborAllowed, seaHarborAllowed, fishingAllowed, seaRoute } from './map/shore.js';
import { riverDistance } from './map/rivers.js';
import { seaStorm } from './map/surge.js';
import { findRoute, roadAllowed, siteAllowed, mineAllowed } from './map/path.js';

const $ = (id) => document.getElementById(id), engine = createEngine($('scene')), view = new WorldView(engine);
const q = new URLSearchParams(location.search);
const opt = { seed: +(q.get('seed') ?? 7), islands: +(q.get('islands') ?? 4), size: q.get('size') ?? 'medium', mainSize: +(q.get('main') ?? 1), rivers: q.get('rivers') === '0' ? false : q.get('rivers') === '1' ? true : 2, cliffs: q.get('cliffs') !== '0', rocks: q.get('rocks') !== '0', kind: q.get('kind') ?? 'mixed', mountains: Math.min(1, Math.max(0, +(q.get('mountains') ?? 0.5) || 0)), upland: Math.min(1, Math.max(0, +(q.get('plateaus') ?? 1) || 0)), look: q.get('look') !== 'old', day: +(q.get('day') ?? 3) };
let world = null, from = -1, folk = { workers: [], riders: [] }, pick = null, nextId = 1, ports = [], boats = [], spells = [], twister = null, merchant = null; // from: where the next trial road starts; pick: the trial worker or rider waiting for an order

function info() {
  const { map } = world, n = countTerrain(map, [...map.terrain.keys()].filter((i) => map.island[i] === 0));
  $('info').textContent = `${islandName(map.islands[0], language())}: ` + TERRAIN.slice(1).map((t) => `${say(t)} ${Math.round(100 * (n[t] ?? 0) / map.islands[0].size)}%`).join(' · ');
}
function build(fresh = true) {
  const t = performance.now();
  LOOKS.peaks = opt.look; if (fresh) { world = opt.kind === 'old' ? generateMap(opt.seed, opt) : generateWorld(opt.seed, opt.kind, { mountains: opt.mountains, upland: opt.upland }); view.roadList = []; view.owner = null; view.folk = null; view.places = null; folk = { workers: [], riders: [] }; pick = null; from = -1; ports = []; boats = []; spells = []; twister = null; merchant = null; burnt = new Map(); clearTimeout(growth); cuts = new Map(); clearInterval(axe); catches = new Map(); clearInterval(nets); } else world.relief = buildRelief(world.map);
  const t2 = performance.now(); view.show(world.map, world.relief); view.setGrid($('grid').checked); lens(); view.setSeason({ day: opt.day, temp: opt.day > 6 && opt.day < 12 ? 34 : opt.day > 17 ? -4 : 12 }, true); if (fresh) peakNo = -1;
  $('seed').value = opt.seed; $('islands').value = opt.islands; $('size').value = opt.size; $('main').value = opt.mainSize; $('mainNote').textContent = `${opt.mainSize}×`; info();
  history.replaceState(null, '', `?seed=${opt.seed}&kind=${opt.kind}${opt.mountains === 0.5 ? '' : `&mountains=${opt.mountains}`}${opt.upland === 1 ? '' : `&plateaus=${opt.upland}`}${opt.look ? '' : '&look=old'}&day=${opt.day}&islands=${opt.islands}&size=${opt.size}&main=${opt.mainSize}${opt.rivers === 2 ? '' : `&rivers=${+opt.rivers}`}${opt.cliffs ? '' : '&cliffs=0'}${opt.rocks ? '' : '&rocks=0'}`);
  window.sotw = { engine, view, world, ms: { map: t2 - t, view: performance.now() - t2 } };
}
let peakNo = -1; // the highest summits, one after another
$('peak').onclick = () => { const { map, relief: R } = world, g = map.grid, all = [], pick = []; for (let i = 0; i < g.count; i++) if (map.terrain[i] === MOUNTAINS) all.push([R.heightAt(g.centerX(i), g.centerZ(i)), i]); all.sort((a, b) => b[0] - a[0]); for (const [, i] of all) if (pick.every((p) => g.distance(p, i) > 2)) pick.push(i); if (!pick.length) return; peakNo = (peakNo + 1) % pick.length; view.lookAt(pick[peakNo], 0.32); };
$('slide').onclick = () => { if (opt.day < 18) { opt.day = 20; $('day').value = 20; view.setSeason({ day: 20, temp: -4 }, true); } view.avalanches.start(engine.camera) || view.avalanches.start(engine.camera, true); }; // in the picture if there is a place
$('kind').value = opt.kind; $('kind').onchange = (e) => { opt.kind = e.target.value; build(); };
$('mountains').value = opt.mountains; $('mountains').onchange = (e) => { opt.mountains = +e.target.value; build(); };
$('upland').value = opt.upland; $('upland').onchange = (e) => { opt.upland = +e.target.value; build(); };
let caveNo = -1; $('cave').onclick = () => { const { map, relief: R } = world, all = cavesOf(map, R); if (!all.length) return; const { x, z, dx, dz } = all[caveNo = (caveNo + 1) % all.length], rig = engine.rig; view.lookAt(map.grid.cellAt(x, z), 0.12); rig.targetAzimuth = Math.atan2(dx, dz); };
let flatNo = -1; $('plateau').onclick = () => { const { map } = world, g = map.grid; if (!map.upland) return; const pick = [], up = map.upland.reduce((a, b) => Math.max(a, b), 0) * 0.65; for (const i of [...map.upland.keys()].filter((i) => map.upland[i] > up && map.terrain[i] !== MOUNTAINS).sort((a, b) => map.upland[b] - map.upland[a] || a - b)) if (pick.every((p) => g.distance(p, i) > 1.8)) pick.push(i); if (pick.length) view.lookAt(pick[flatNo = (flatNo + 1) % pick.length], 0.4); };
$('look').checked = opt.look; $('look').onchange = (e) => { opt.look = e.target.checked; build(); };
$('day').value = opt.day; $('day').onchange = (e) => { opt.day = +e.target.value; view.setSeason({ day: opt.day, temp: opt.day > 6 && opt.day < 12 ? 34 : opt.day > 17 ? -4 : 12 }); };
$('lod').oninput = (e) => { DETAIL.distance = +e.target.value; };
$('next').onclick = () => { opt.seed = 1 + Math.floor(Math.random() * 99999); build(); };
$('seed').onchange = (e) => { opt.seed = Math.max(1, +e.target.value | 0); build(); };
$('islands').onchange = (e) => { opt.islands = +e.target.value; build(); };
$('size').onchange = (e) => { opt.size = e.target.value; build(); };
$('main').onchange = (e) => { opt.mainSize = +e.target.value; build(); };
$('rivers').checked = !!opt.rivers; $('rivers').onchange = (e) => { opt.rivers = e.target.checked && 2; build(); };
$('cliffs').checked = opt.cliffs; $('cliffs').onchange = (e) => { opt.cliffs = e.target.checked; build(); };
$('rocks').checked = opt.rocks; $('rocks').onchange = (e) => { opt.rocks = e.target.checked; build(); };
$('quality').onchange = (e) => engine.setQuality(e.target.value);
/** Trial lenses; the game has its own. */
function lens() {
  const { map } = world, n = map.grid.count, kind = $('lens').value;
  if (kind === 'owner') view.setLens({ cells: Uint8Array.from({ length: n }, (_, i) => (view.owner && view.owner[i] < 4 ? view.owner[i] + 1 : 0)), colors: PLAYERS });
  else if (kind === 'yield') view.setLens({ cells: Uint8Array.from({ length: n }, (_, i) => (map.terrain[i] && (map.terrain[i] === MOUNTAINS ? mineAllowed(map, i) : map.buildable[i]) ? map.terrain[i] * 2 - (map.fertility[i] ? 0 : 1) : 0)), colors: ['#7fae7a', '#1f7a34', '#c5dd8a', '#83c22b', '#ecd98c', '#f0b210', '#d9a184', '#c4491d', '#a5cfe0', '#1f8fc4'] });
  else if (kind === 'steep') view.setLens({ cells: Uint8Array.from({ length: n }, (_, i) => (map.terrain[i] && !roadAllowed(map, i) ? 1 : 0)), colors: ['#c93a2b'] });
  else if (kind === 'height') { const at = view.heights(); view.setLens({ heights: at.map((h, i) => (map.terrain[i] ? h : -1)), top: at.reduce((a, b) => Math.max(a, b), 0.1), snow: snowLine(map) }); }
  else view.setLens(null);
  $('lensNote').hidden = kind !== 'height';
}
$('lens').onchange = lens;
$('grid').onchange = (e) => view.setGrid(e.target.checked);
// Try things out by clicking on the map. (Only for looking at: the real rules come later.)
const PLAYERS = ['#d8382f', '#2f66d0', '#f2b824', '#9446c8'];
const note = (t) => { $('tryNote').textContent = t; };
const hint = () => { from = -1; pick = null; note({ town: T`Click for a town. Click the town again for a city.`, grow: T`Click for a town. Every further click on it adds a refinery; when it is full, it becomes a city.`, work: T`Click where a worker should start.`, ride: T`Click where a rider should start.`, look: '', flood: T`Click beside a river.`, cut: T`Click on a forest: a woodcutter fells the trees in the circle, then they grow back. Click on a fishing ground: it is fished out and recovers.`, merchant: T`Click on the sea: a merchant ship appears, and every further click sends it on. Click on a finished harbor to let it lie at the jetty.`, weather: T`Click on land or sea: every kind of land has its own weather. Click it again to end it; a burnt forest then grows back. A click far out at sea brings a tornado, the next one sends it on.`, harbor: T`Click on the shore. A finished harbor claims the sea around it.`, fish: T`Click on the shore. A boat goes to the richest water nearby.`, road: T`Click where the road should start.`, land: T`Click where a town's land should be.` }[$('try').value]); $('tryBox').hidden = $('try').value === 'look'; $('reachRow').hidden = $('try').value !== 'land'; };
$('panel').prepend(languageButtons()); $('try').onchange = hint; onLanguage(() => { hint(); if (world) info(); });
$('player').onchange = () => { from = -1; };
$('clear').onclick = () => { view.setRoads([]); view.setOwners(null); ports = []; boats = []; spells = []; twister = null; merchant = null; burnt = new Map(); clearTimeout(growth); cuts = new Map(); clearInterval(axe); catches = new Map(); clearInterval(nets); view.setForest([]); view.setFishStock([]); clearInterval(lushTimer); view.setLush([]); view.setCircle(null); view.setWeather([]); view.setTornados([]); view.setMerchants([]); view.setBurnt([]); view.setHarbors([], PLAYERS); view.setFishing([], PLAYERS); folk = { workers: [], riders: [] }; view.setPeople([], [], PLAYERS); view.setSettlements([], PLAYERS); hint(); };
async function send(who, cell) { // turn after turn, as in the game
  const { map } = world, empty = new Set(); let turns = 0; Object.assign(who, { target: cell, working: false });
  while (who.target != null) {
    view.setPeople(folk.workers, folk.riders, PLAYERS); await new Promise((r) => setTimeout(r, turns ? 350 : 1200));
    const cells = travel(map, who.cell, cell, empty, who.build ? 1 : 2), arrived = cells[cells.length - 1] === cell; turns++;
    if (cells.length < 2 && !arrived) { who.target = null; who.build = false; note(T`They cannot get there.`); break; }
    await view.playMoves([{ id: who.id, cells, arrived }]); if (world.map !== map || ![...folk.workers, ...folk.riders].includes(who)) return;
    who.cell = cells[cells.length - 1]; if (arrived) who.target = null; note(T`Turn ${turns} of the journey.`);
  }
  who.stage = 0; view.setPeople(folk.workers, folk.riders, PLAYERS); if (!who.build) return;
  for (const stage of [1, 2]) { await new Promise((r) => setTimeout(r, 1600)); if (!folk.workers.includes(who) || who.target != null) return; if (stage < 2) { who.stage = stage; view.setPeople(folk.workers, folk.riders, PLAYERS); } }
  who.build = false; who.working = true; view.setPeople(folk.workers, folk.riders, PLAYERS); note(T`Arrived after ${turns} ${turns === 1 ? 'turn' : 'turns'}. The workshop stands.`);
}
/** A town that grows by clicking on it: refinery after refinery, then a city. */
const GOODS = ['timber', 'cheese', 'bread', 'pottery', 'crystal', 'smokedfish', 'timber', 'bread', 'cheese', 'pottery', 'crystal', 'smokedfish'];
function grow(cell, player) {
  const { map } = world, { grid } = map, list = view.places?.[0].slice() ?? [], roads = new Set((view.roadList ?? []).flatMap((r) => r.cells));
  const fits = (i) => map.buildable[i] && siteAllowed(map, i), k = list.findIndex((t) => grid.distance(t.cell, cell) < 0.75), t = list[k];
  if (!t) {
    if (list.some((o) => grid.distance(o.cell, cell) < 1.2)) return note(T`Too close to another town.`);
    if (!tileCells(map, cell, CORE).every((i) => i >= 0 && fits(i))) return note(T`A town needs flatter ground.`);
    list.push({ id: nextId++, player, cell, kind: 'town', refineries: [], silos: [{ level: list.length ? 1 : 2 }] });
  } else if (!t.refineries) return note(T`This one does not grow.`);
  else if (t.refineries.length >= (t.kind === 'city' ? 12 : 6)) {
    if (t.kind !== 'city') list[k] = { ...t, kind: 'city' };
    else { const silos = [...(t.silos ?? [])], n = silos.findIndex((q) => q.level < 4); if (silos.length < 2) silos.push({ level: 1 }); else if (n < 0) return note(T`The city is full.`); else silos[n] = { ...silos[n], level: silos[n].level + 1 }; list[k] = { ...t, silos }; view.setSettlements(list, PLAYERS); return note(T`A silo grows.`); }
  }
  else {
    const slot = t.refineries.length, good = GOODS[slot], others = new Set(list.filter((o) => o !== t).flatMap((o) => tileCells(map, o.cell, [...CORE, ...(o.refineries ?? []).flatMap((q) => q.tiles)])));
    const spot = extensionSpots(map, t.cell, good, t.refineries.flatMap((q) => q.tiles), (i) => fits(i) && !roads.has(i) && !others.has(i))[0]; if (!spot) return note(T`No room for another refinery here.`);
    const add = (stage) => { const now = view.places[0], j = now.findIndex((o) => o.id === t.id); if (j < 0) return; const rest = now[j].refineries.filter((q) => q.slot !== slot); view.setSettlements(now.map((o, n) => (n === j ? { ...o, refineries: [...rest, { slot, good, stage, busy: stage === 2, tiles: spot.tiles }].sort((a, b) => a.slot - b.slot) } : o)), PLAYERS); };
    add(0); setTimeout(() => add(1), 1300); setTimeout(() => add(2), 2600); return note(T`Refinery ${slot + 1}: ${good}.`);
  }
  view.setSettlements(list, PLAYERS); note(t ? T`Now it is a city, with room for six more refineries. After that, clicks add a second silo and raise both.` : T`Click the town again to add refineries.`);
}
const later = (list, one, f) => [1, 2].forEach((stage) => setTimeout(() => { if (list.includes(one)) f(stage); }, stage * 1300));
function harbor(cell, player) {
  const { map } = world, list = ports; if (!harborAllowed(map, cell)) return note(T`A harbor needs flat shore with open water in front.`);
  const h = { id: nextId++, player, cell, stage: 0 }; ports.push(h); view.setHarbors(ports, PLAYERS); note(T`Building a harbor.`);
  later(list, h, (stage) => { h.stage = stage; view.setHarbors(ports, PLAYERS); if (stage < 2 || !seaHarborAllowed(map, cell)) return; const owner = view.owner ?? new Uint8Array(map.grid.count).fill(255); for (const i of map.grid.within(quayAt(map, cell, 'harbor').sea, 1.4)) if (!map.terrain[i] && owner[i] === 255) owner[i] = player; view.setOwners(owner); lens(); });
}
function fishing(cell, player) {
  const { map } = world, list = folk.workers; if (!fishingAllowed(map, cell)) return note(T`A fishing house needs flat shore with open water in front.`);
  const w = { id: nextId++, player, home: 0, cell, trade: 'fish', target: null, build: true, stage: 0, working: false }; folk.workers.push(w); const draw = () => view.setPeople(folk.workers, folk.riders, PLAYERS); draw(); note(T`Building a fishing house.`);
  later(list, w, (stage) => {
    w.stage = stage; if (stage === 2) { w.build = false; w.working = true; } draw(); if (stage < 2) return;
    const { grid } = map, sea = quayAt(map, cell, 'fishing').sea, spot = grid.within(sea, 1.2).filter((i) => !map.terrain[i] && boats.every((b) => grid.distance(b.ground, i) >= 0.35)).sort((a, b) => map.fish[b] - map.fish[a] || Math.abs(grid.distance(a, sea) - 0.5) - Math.abs(grid.distance(b, sea) - 0.5)).find((i) => seaRoute(map, sea, i, 1.2));
    if (spot == null) return note(T`No free water nearby.`); boats.push({ id: w.id, player, house: cell, ground: spot }); view.setFishing(boats, PLAYERS); note(map.fish[spot] ? T`Fishing in rich water.` : T`Fishing in ordinary water.`);
  });
}
let cuts = new Map(), axe = 0; // cell → { wood, young }
function cut(cell) { // three steps of felling, then seven of growing back
  const { map } = world; if (map.terrain[cell] !== 1) return note(T`Click on a forest.`);
  view.setCircle({ cell, r: 0.31 }); clearInterval(axe); const mine = map.grid.within(cell, 0.25).filter((i) => map.terrain[i] === 1); let turn = 0;
  const step = () => { turn++; for (const i of mine) if (turn <= 3) cuts.set(i, { wood: Math.max(0, 1 - turn / 3), young: 0 }); else if (turn < 10) cuts.set(i, { wood: 0, young: (turn - 3) / 7 }); else cuts.delete(i); view.setForest([...cuts].map(([c, v]) => ({ cell: c, ...v }))); if (turn >= 10) { clearInterval(axe); view.setCircle(null); } };
  step(); axe = setInterval(step, 2500);
}
let burnt = new Map(), growth = 0;
function regrow() { // a burnt forest grows back, a step every four seconds
  clearTimeout(growth); view.setBurnt([...burnt].map(([cell, grown]) => ({ cell, grown }))); if (!burnt.size) return;
  growth = setTimeout(() => { for (const [i, g] of burnt) if (g >= 0.8) burnt.delete(i); else burnt.set(i, g + 0.2); regrow(); }, 4000);
}
function wildfire(cell) { // starts on one square and runs on by up to three squares every four seconds; what it leaves behind is charred and grows back
  const { map } = world, { grid } = map, seen = new Set([cell]), spell = { id: nextId++, kind: 'fire', left: 1, cells: [cell] }, near = []; let turn = 0, young = [cell]; spells = [...spells, spell]; view.setWeather(spells); clearTimeout(growth); growth = 0;
  const step = () => {
    if (!spells.includes(spell)) return; const front = young; young = []; let line = front;
    for (let k = 0; k < 3; k++) { const next = []; for (const i of line) for (const j of grid.neighbours(i, near)) if (map.terrain[j] === 1 && !map.river?.[j] && !seen.has(j) && ((j * 0.618 + turn * 0.37) % 1) < 0.8) { seen.add(j); next.push(j); } young.push(...next); line = next; }
    for (const [i, g] of burnt) if (g >= 0.8) burnt.delete(i); else burnt.set(i, g + 0.2 * ((i * 0.618) % 1 + 0.5)); for (const i of front) burnt.set(i, 0);
    turn++; if (turn > 7 || !young.length) { spells = spells.filter((s) => s !== spell); for (const i of young) burnt.set(i, 0); } else spell.cells = young;
    view.setWeather(spells); view.setBurnt([...burnt].map(([c, grown]) => ({ cell: c, grown: Math.min(1, grown) }))); if (spells.includes(spell)) setTimeout(step, 4500); else setTimeout(regrow, 4000);
  };
  setTimeout(step, 3000);
}
const BAD = ['gale', 'fire', 'disease', 'rain', 'quake', 'storm'];
let lushTimer = 0;
function flood(cell) { // the water stays a while, then the land is rich for some time
  const { map } = world, near = riverDistance(map), cells = map.grid.within(cell, 0.9).filter((i) => map.terrain[i] && near[i] <= 0.18); if (!cells.length) return note(T`Click beside a river.`);
  const spell = { id: nextId++, kind: 'flood', cells, left: 1 }; spells.push(spell); view.setWeather(spells); clearInterval(lushTimer); let left = 1.25;
  setTimeout(() => { spells = spells.filter((s) => s !== spell); view.setWeather(spells); lushTimer = setInterval(() => { left -= 0.25; view.setLush(left > 0 ? cells.map((c) => ({ cell: c, left })) : []); if (left <= 0) clearInterval(lushTimer); }, 4000); view.setLush(cells.map((c) => ({ cell: c, left: 1 }))); }, 9000);
}
function weather(cell) {
  const { map } = world, { grid } = map, t = map.terrain[cell], old = spells.findIndex((s) => s.cells.includes(cell)), off = grid.within(cell, 1.6).every((i) => !map.terrain[i]);
  if (old >= 0) { const s = spells[old]; spells = spells.filter((_, k) => k !== old); if (s.kind === 'fire') for (const i of s.cells) burnt.set(i, 0); regrow(); }
  else if (off) { if (twister) twister = { id: 1, cell: twister.next, next: cell }; else { const x = grid.centerX(cell), z = grid.centerZ(cell), l = Math.hypot(x, z) || 1, next = grid.cellAt(x - z / l * 1.5, z + x / l * 1.5); twister = { id: 1, cell, next: next < 0 ? cell : next }; } return view.setTornados([twister]); }
  else if (t === 1) return wildfire(cell);
  else spells = [...spells, { id: nextId++, kind: BAD[t] ?? 'gale', left: 1, ...(!t && { beach: seaStorm(map, cell).beach, from: seaStorm(map, cell).deep }), cells: !t ? seaStorm(map, cell).sea : grid.within(cell, BAD[t] === 'quake' ? 0.64 : 0.9).filter((i) => map.terrain[i] === t) }];
  view.setWeather(spells);
}
let catches = new Map(), nets = 0;
function overfish(cell) { // a ground empties in three steps and recovers in five
  const { map } = world, mine = map.grid.within(cell, 0.6).filter((i) => !map.terrain[i]); view.setCircle({ cell, r: 0.6 }); clearInterval(nets); let turn = 0;
  const step = () => { turn++; for (const i of mine) catches.set(i, turn <= 3 ? 1 - turn / 3 : (turn - 3) / 5); if (turn >= 8) { for (const i of mine) catches.delete(i); clearInterval(nets); view.setCircle(null); } view.setFishStock([...catches].map(([c, fish]) => ({ cell: c, fish }))); };
  step(); nets = setInterval(step, 2500);
}
function trade(cell) {
  const { map } = world, { grid } = map, near = ports.filter((h) => h.stage === 2).map((h) => [grid.distance(h.cell, cell), h]).sort((a, b) => a[0] - b[0])[0], port = near?.[0] < 0.5 ? near[1] : null;
  if (!port && map.terrain[cell]) return note(T`Click on the sea or on a finished harbor.`);
  merchant = { id: merchant?.id ?? nextId++, cell: port ? quayAt(map, port.cell, 'harbor').sea : cell, harbor: port?.id ?? null }; view.setMerchants([merchant]);
}
let down = null;
engine.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
engine.canvas.addEventListener('pointerup', (e) => {
  const mode = $('try').value;
  if (mode === 'look' || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const { map } = world, p = view.pick(e.clientX, e.clientY), cell = p ? map.grid.cellAt(p.x, p.z) : -1, player = +$('player').value;
  if (mode === 'merchant') { const w = p ?? view.pick(e.clientX, e.clientY, true), i = w ? map.grid.cellAt(w.x, w.z) : -1; return i < 0 ? undefined : trade(i); }
  if (mode === 'cut' && !p) { const w = view.pick(e.clientX, e.clientY, true), i = w ? map.grid.cellAt(w.x, w.z) : -1; return i < 0 || map.terrain[i] ? undefined : overfish(i); }
  if (mode === 'weather') { const w = p ?? view.pick(e.clientX, e.clientY, true), i = w ? map.grid.cellAt(w.x, w.z) : -1; return i < 0 ? undefined : weather(i); }
  if (cell < 0 || !map.terrain[cell]) return note(T`That is the sea.`);
  if (mode === 'land') { // a circle over land; land that has an owner keeps it
    const owner = view.owner ?? new Uint8Array(map.grid.count).fill(255); let n = 0;
    for (const i of map.grid.within(cell, +$('reach').value)) if (map.island[i] === map.island[cell] && owner[i] === 255) { owner[i] = player; n++; }
    view.setOwners(owner); lens(); return note(T`${n} squares claimed. Land of the same player joins up.`);
  }
  if (mode === 'town') {
    const list = view.places?.[0].slice() ?? [], k = list.findIndex((t) => map.grid.distance(t.cell, cell) < 1.7);
    if (k < 0) list.push({ id: nextId++, player, cell, kind: 'town' });
    else if (list[k].kind === 'town' && map.grid.distance(list[k].cell, cell) < 0.35) list[k] = { ...list[k], kind: 'city' };
    else return note(T`Too close to another town.`);
    return view.setSettlements(list, PLAYERS);
  }
  if (mode === 'cut') return cut(cell);
  if (mode === 'flood') return flood(cell);
  if (mode === 'grow') return grow(cell, player);
  if (mode === 'harbor') return harbor(cell, player);
  if (mode === 'fish') return fishing(cell, player);
  if (mode === 'work' || mode === 'ride') {
    const work = mode === 'work', list = work ? folk.workers : folk.riders;
    if (!pick) { pick = { id: nextId++, player, home: 0, cell, target: null, build: false, working: false }; list.push(pick); view.setPeople(folk.workers, folk.riders, PLAYERS); return note(work ? T`Now click where they should build their workshop.` : T`Now click where they should ride.`); }
    if (map.island[cell] !== map.island[pick.cell]) return note(T`They cannot cross the sea.`);
    if (work && folk.workers.some((w) => w !== pick && (w.working || w.build) && map.grid.distance(w.target ?? w.cell, cell) < 0.8)) return note(T`Too close to another workshop.`);
    if (work && !(map.terrain[cell] === MOUNTAINS ? mineAllowed(map, cell) : map.buildable[cell])) return note(map.terrain[cell] === MOUNTAINS ? T`Mines only fit at the foot of the mountains.` : T`Too steep.`);
    const who = pick; pick = null; who.build = work; return void send(who, cell);
  }
  if (!roadAllowed(map, cell)) return note(T`Too steep for a road.`);
  if (from < 0) { from = cell; return note(T`Now click where it should go.`); }
  const way = findRoute(map, from, cell);
  if (!way) return note(T`There is no way there around the steep mountains and cliffs.`);
  if (way.length) view.setRoads([...view.roadList, { cells: way.cells, color: PLAYERS[player] }]);
  from = cell; note(T`Length: ${way.length.toFixed(1)}. Click again to continue from here.`);
});
$('blend').value = LOOK.blend; $('blend').onchange = (e) => { LOOK.blend = +e.target.value; build(false); };
$('peaks').value = LOOK.peaks; $('peaks').onchange = (e) => { LOOK.peaks = +e.target.value; build(false); };

let frames = 0, since = performance.now();
engine.onUpdate(() => {
  frames++; const now = performance.now(); if (now - since < 1000) return;
  const r = engine.renderer.info.render;
  $('stats').textContent = T`${Math.round(frames * 1000 / (now - since))} fps · ${(r.triangles / 1000).toFixed(0)}k triangles · ${r.calls} draw calls`;
  frames = 0; since = now;
});
view.setTiers(true); // workshops only gather here, as in the coming version of the game
build();
