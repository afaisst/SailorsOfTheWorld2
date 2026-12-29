// The playable screen: menu, buttons and clicks. All rules are in src/rules/, all drawing of the land in src/render/.
import { createNotes } from './notes.js';
import { createTooltips } from './tooltips.js';
import { showBudget, feelings, star, isUsed, warmTip } from './budget.js';
import { showOverview } from './overview.js';
import { NAME_MOST, cleanName, continentName } from '../rules/names.js';
import { createGameSound } from '../sound/index.js';
import { createMinimap } from './minimap.js';
import { createSeasonCard } from './seasons.js';
import { FREEZE_WARNING, SEASONS, SEASON_ROUNDS, WINTER, snowLine } from '../rules/seasons.js';
import { createEngine } from '../core/engine.js';
import { WorldView } from '../render/worldView.js';
import { generateMap } from '../map/mapgen.js';
import { generateWorld } from '../map/worlds.js';
import { islandName } from '../map/mapData.js';
import { CORE, REFINERY_TILES, tileCells } from '../map/townPlan.js';
import { Game } from '../rules/game.js';
import { builtRows, moodRows, swing } from '../rules/loyalty.js';
import { sailable, inLake } from '../rules/sea.js';
import { ISLAND_POINTS, LONGEST_ROAD_POINTS, BUILDINGS, MARKET, PAVE_PACK, BRIDGE_STONE, LOAD_SPEED, STONE_FASTER, LOYAL_FIGHT, LOYAL_MOST, BREAD_SHARE, giftMost, GIFT_STEP, HAPPY_MOST, LOYAL_SWING, DEFENSE_BASE, DEEP_DAMAGE, TORNADO_REACH, TORNADO_DAMAGE, REPAIR, BOAT, HEALTH, WAVE_DAMAGE, YOUNG, FIRE_SPEED, LUSH_ROUNDS, HOLD, WOOD_CIRCLE, WOOD_REACH, WOOD_FAR, SILO_ROOM, SILO_FIRST, SILO_START, SILO_NEW, SILOS, SILO_LEVELS, siloCost, RESOURCES, RAW, MADE, RAW_OF, REFINERY_NAMES, REFINE_RATE, SLOTS, TRADES, COSTS, ROOM, BUILD_TURNS, ROAD_PACK, ROAD_PIECE, SPEED, FIELD_MAX, FIELD_SHARE, FIELD_REACH, SETUP_ROADS, RIDER_PACE, HARBOR, WATERS, SAIL, REGROW, HOME_COST, HOME_STORIES, FEEDS, LUXURY, LUXURY_LACK, HAPPY_LEAST, EFFICIENCY, EFFICIENCY_SAD, EFFICIENCY_LEAST, LEAVE_AT, LEAVE_AFTER } from '../rules/constants.js';
import { buildingPicture } from '../render/pictures.js';
import { createPieces } from './pieces.js';
import { createLenses } from './lens.js';
import { createSaves } from './saves.js';
import { nice } from './dropdown.js';
import { weatherNumber } from '../rules/constants.js';
import { gameMenu, saveWindow, openWindow, sure } from './menu.js';
import { Connection } from '../net/connection.js';
import { createLobby } from '../net/lobby.js';
import { NetPlay, cardOf } from '../net/netplay.js';
import { RESOURCE_INFO, stoneRoadIcon, roadIcon, townIcon, workerIcon, harborIcon, undoIcon, targetIcon, chariotIcon, pauseIcon, playIcon, homeIcon, fieldIcon, dozerIcon, pirateIcon, lighthouseIcon, bellIcon, cityIcon, swordIcon, shieldIcon, faceIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
/** The colors a kingdom can have. The first ones are for players who don't choose, and for older saved games. */
const PALETTE = { Red: '#d8382f', Blue: '#2f66d0', Yellow: '#f2b824', Purple: '#9446c8', Orange: '#f07c1c', Turquoise: '#17b3a6', Pink: '#f07ab8' };
const COLORS = [], NAMES = []; // of the kingdoms in this game, in the order of the players; see dress()
const SAVE = location.pathname.includes('/next-mountains/') ? 'sotw2-mountains-game' : location.pathname.includes('/next-seasons/') ? 'sotw2-seasons-game' : location.pathname.includes('/next-gui/') ? 'sotw2-gui-game' : location.pathname.includes('/next/') ? 'sotw2-next-game' : 'sotw2-game-2';
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const good = (r) => `<span class="i" title="${RESOURCE_INFO[r].label}">${RESOURCE_INFO[r].svg}</span>`;
const SIDES = { offense: `<span class="i">${swordIcon()}</span>`, defense: `<span class="i">${shieldIcon()}</span>` }; // the two sides of loyalty
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const price = (c) => Object.entries(c).map(([r, n]) => `<span class="price">${n}${good(r)}</span>`).join(' ');
const ARROW = '<span class="arrow">→</span>', becomes = (made) => `${good(RAW_OF[made])}${ARROW}${good(made)}`;
const shopName = (g) => (g === 'home' ? 'home' : g === 'story' ? 'new story' : BUILDINGS[g]?.name ?? REFINERY_NAMES[g]), shopText = (g) => (g === 'home' ? 'A home for a new worker' : g === 'story' ? 'Another story for a new worker' : BUILDINGS[g] ? cap(BUILDINGS[g].name) : `${cap(REFINERY_NAMES[g])} ${becomes(g)}`), shopCost = (g, id) => (g === 'home' || g === 'story' ? HOME_COST[game.settlement(id).kind] : BUILDINGS[g]?.cost ?? COSTS.refinery); // what can be built onto a town
const WEATHER_TEXT = { // [news, name, what it does]
  storm: ['A blizzard hits the mountains', 'Blizzard', 'Nobody works outside. In the mountains a miner may get lost.'], flood: ['A river floods its banks', 'Flood', `The land right beside the river brings nothing, and workshops there are damaged. Afterwards its fields and pastures bring twice as much for ${LUSH_ROUNDS} rounds.`],
  rain: ['Heavy rain falls on the fields', 'Heavy rain', 'No corn grows, some of the stored corn spoils, and farms are damaged.'],
  fire: ['The forest is on fire', 'Forest fire', `It spreads about ${FIRE_SPEED} squares per round, damages the huts it reaches, and burns stored wood of woodcutters. Behind it, the trees grow back within ${REGROW} rounds.`], disease: ['The cows are ill', 'Sick cows', 'There is no milk, and some of the stored milk goes bad.'],
  drought: ['A drought dries up the fields', 'Drought', 'The corn withers, and nothing grows until it rains again.'],
  quake: ['An earthquake shakes the hills', 'Earthquake', 'Workshops are damaged and bring nothing until they are repaired.'], gale: ['High waves roll in from the deep sea', 'High waves', `Ships out in them lose half their cargo, and ${WAVE_DAMAGE}% of their health per round. Fishing boats sink, and harbors and workshops on the beach are damaged.`],
};
const PIRATE_TEXT = `<b>Pirates</b><br>They sail after ships they see and steal a third of the cargo. Ships at their own harbor or town are safe.<br>Bring a ship close to attack them and take what they have stolen.`;
const TORNADO_TEXT = (known) => `<b>Tornado</b><br>${known ? 'At the end of the round it moves on along the marked way.' : 'It moves on at the end of the round. A lighthouse nearby would show you where to.'}<br>Ships it hits lose all their cargo and ${TORNADO_DAMAGE}% of their health, unless they lie at their own harbor or town. It sinks fishing boats.`;
const sumOf = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const roundsLeft = (w) => Math.ceil(w.turnsLeft / game.s.players.length);
/** What a merchant offers, in one line. */
const offer = (m) => `${m.gives.n}${good(m.gives.res)} for ${m.wants.map((w) => `${w.n}${good(w.res)}`).join(' or ')}`;
const merchantNear = (cell) => game.merchantsSeen().filter((m) => game.map.grid.distance(m.cell, cell) < 0.25).sort((a, b) => game.map.grid.distance(a.cell, cell) - game.map.grid.distance(b.cell, cell))[0] ?? null;
/** Rounds until it lands, or how long it stays. */
function merchantPlan(m) { const g = game.map.grid; let l = 0, at = m.cell; for (const c of m.way) { l += g.distance(at, c); at = c; } return game.icebound(m) ? 'Frozen in until spring' : m.stay ? `In port for ${plural(m.stay, 'more round')}` : `Lands in ${plural(Math.max(1, Math.ceil(l / SAIL - 1e-6)), 'round')}`; }
const merchantText = (m) => `<b>Merchant ship</b> for ${NAMES[game.harbor(m.harbor).player]}'s harbor<br>${merchantPlan(m)} · offers ${offer(m)}`;
/** What is going on in the sky above a cell, or null. */
function skyText(cell) {
  if (cell < 0 || !game.seen[cell]) return null; const sight = game.sight()[cell], w = sight ? game.weatherAt(cell) : null, m = merchantNear(cell); // (under the light fog only the land itself is known)
  if (m) return merchantText(m);
  if (game.piratesSeen().some((q) => game.map.grid.distance(q.cell, cell) < 0.25)) return PIRATE_TEXT;
  const omen = game.warnings(); if (omen.tornados.some((t) => game.inTornadoPath(t, cell))) return TORNADO_TEXT(true); if (game.tornadosSeen().some((t) => game.map.grid.distance(t.cell, cell) <= TORNADO_REACH)) return TORNADO_TEXT(false);
  if (omen.waves.some((v) => v.sea.includes(cell) || v.beach.includes(cell))) return '<b>High waves are coming</b><br>Your lighthouse sees them. They get here within a round.';
  if (!w && game.map.rock?.[cell]) return '<b>Rocks</b><br>Ships and boats have to sail around them.';
  const b = !w && sight && game.burntCells().get(cell); if (b) return `<b>${b.grown >= YOUNG ? 'Young forest' : 'Burnt forest'}</b><br>${b.grown >= YOUNG ? 'Can be cut, but has less wood. ' : ''}Fully grown in ${plural(roundsLeft(b), 'round')}.`;
  const cut = !w && sight && game.s.trees[cell]; if (cut && !cut.wood) return `<b>Cut forest</b><br>Grows back in ${plural(roundsLeft(cut), 'round')}.`;
  const rich = !w && sight && game.lushCells().get(cell); if (rich) return `<b>Rich soil after the flood</b><br>Brings twice as much for ${plural(Math.ceil(rich * LUSH_ROUNDS - 1e-6), 'more round')}.`;
  if (!w && game.frozen(cell)) return '<b>Ice</b><br>Workers, riders and carts can cross it until it melts. Ships in it are stuck.';
  if (!w && game.map.river?.[cell]) return game.winter ? '<b>Frozen river</b><br>Everybody can cross it until spring.' : '<b>River</b><br>Only roads can cross it, with a bridge. Workers wade through slowly.';
  return w && `<b>${WEATHER_TEXT[w.kind][1]}</b> · ${plural(roundsLeft(w), 'round')} left<br>${WEATHER_TEXT[w.kind][2]}`;
}
/** What a ship that ends its turn on this cell has to fear, as far as the lighthouses of its owner know: 'A tornado is', 'High waves are' or null. */
const inDanger = (cell, p) => { const omen = game.warnings(p), what = omen.tornados.some((t) => game.inTornadoPath(t, cell)) ? 'A tornado is' : omen.waves.some((v) => v.sea.includes(cell)) ? 'High waves are' : null; return what && !inPort(cell, p) ? what : null; };
const inPort = (cell, p) => [...game.harborsOf(p).filter((h) => h.stage >= BUILD_TURNS), ...game.settlementsOf(p)].some((h) => game.map.grid.distance(h.cell, cell) <= HARBOR);
/** Where a ship on this way will be at the end of the turn. */
function stopOn(way, used = 0) { let left = SAIL * (1 - used) + 1e-6, k = 1; for (; k < way.cells.length; k++) { left -= game.map.grid.distance(way.cells[k - 1], way.cells[k]); if (left < 0) break; } return way.cells[k - 1]; }

const engine = createEngine($('scene')), view = new WorldView(engine), pieces = createPieces(view), minimap = createMinimap($('minimap'), engine, COLORS);
const sound = createGameSound(view), soundBox = Object.assign(document.createElement('div'), { id: 'sound' }); soundBox.append(sound.control(), Object.assign(document.createElement('button'), { id: 'gear', type: 'button', textContent: '☰ Menu', title: 'Menu (Esc)', onclick: () => showMenu() }));
/** Only what the player at the screen knows is heard, and nothing while the map is covered. */
const hear = (p) => sound.scene(game && $('turn').hidden && $('menu').hidden ? game : null, p ?? game?.s.current);
let game = null, seed = 7, islands = 4, rivers = 2, cliffs = true, rocks = true, kind = null, isles = 0.5, water = 0.5, great = false, upland = false, mountains = null, attempt = null, island = 0, busy = false;
let tool = null;     // null, 'road', 'town', 'harbor', 'lighthouse', { worker: id }, { rider: id, turn: true to turn somebody }, { ship: id }, { refinery: { home, good } }, { field: worker id }, { area: worker id }
let picked = null;   // { kind: 'settlement' | 'harbor' | 'worker' | 'rider' | 'ship', id }
let trade = null;    // only show spots for this good while placing a worker
const LENSES = createLenses({ shown: (r) => !lensWas.hide.includes(r), colors: COLORS, names: NAMES, good, label: (r) => RESOURCE_INFO[r].label, slopes: () => view.slopes(), heights: () => view.heights(), snowFree: () => ({ snow: snowLine(view.map, game.calendar.day), deep: snowLine(view.map) }), storeName: (i) => storeName(i) });
let views = [];      // where each player last looked: { x, z, azimuth, zoom, tilt }
let news = [], told = []; // for every player: messages waiting for them, and the islands they already know about
let squaresOn = false; // the grid, together with any lens or alone
let lens = null;     // key of the lens that is on, or null
let spots = null;    // cells that can be clicked with the current tool (a Set), or null

// ---------- start, save ----------
/** Take the names and colors of the kingdoms from the game. The lists stay the same ones, because the minimap and the lenses hold on to them. */
function dress() {
  const all = Object.values(PALETTE); COLORS.length = NAMES.length = 0;
  game.s.players.forEach((p, i) => { NAMES.push(p.name); COLORS.push(p.color ?? all[i]); });
}
/** One player alone: the rules are the same, but nobody has to hand over the computer, and nothing speaks of rivals. */
const alone = () => !!game && game.s.players.length < 2;
const fogNews = () => `A light fog now lies over the main island. You know the land, but you only see what ${alone() ? 'happens' : 'others do'} near your own land, your roads, your riders and your ships. Send riders to look.`;
let ready = null; // a world that was made, but not shown yet: { key, made }
const worldKey = () => JSON.stringify([seed, kind, isles, water, great, upland, mountains, attempt, islands, rivers, cliffs, rocks]);
function makeWorld() {
  if (ready?.key !== worldKey()) { const made = kind ? generateWorld(seed, kind, { isles, water, great, upland, mountains, attempt }) : generateMap(seed, { islands, rivers, cliffs, rocks }); attempt = made.attempt ?? null; ready = { key: worldKey(), made }; } // (games without a kind are on the first kind of map)
  return ready.made;
}
function show(options, saved = null) {
  const { map, relief } = makeWorld(); ready = null;
  view.roadList = []; view.owner = null; view.show(map, relief, saved ? [...saved.roads.flatMap((r) => r.cells), ...saved.workers.map((w) => w.cell)].filter((i) => i >= 0) : []);
  game = saved ? Game.restore(map, saved) : new Game(map, options.kingdoms, options); if (!net.acting) watch(game, net.eyes); dress();
  minimap.show(map, relief, new Set(game.s.newIslands ? map.islands.filter((_, i) => game.newLand(i, 0) != null).map((I) => I.id) : []));
  $('menu').hidden = true; $('hud').hidden = false;
  setTool(null); window.sotw = { engine, view, game };
}
function readSave() { try { return JSON.parse(localStorage.getItem(SAVE)); } catch { return null; } }
/** Remember where the current player is looking. */
function keepView() { const { goal, targetAzimuth, targetZoom, targetTilt, _tween: way } = engine.rig, { x, z } = way ? way.to : goal; views[game.s.current] = { x, z, azimuth: way ? way.toAz : targetAzimuth, zoom: way ? way.toZoom : targetZoom, tilt: way ? way.toTilt : targetTilt }; } // (while still gliding: where to)
/** While a turn ends or a fight is shown, no button works. */
function lock(on) { on ||= net.on && conn.offline; for (const k of ['bar', 'finish', 'crew', 'picked', 'undo', 'gear']) $(k).inert = on; }
/** Glide back to where the current player last looked. The first time, the camera stays where it is. */
async function cover(kept) { busy = true; lock(true); const open = await handOver(game.s.current); busy = false; lock(false); open(); view.newTurn?.(); backToView(); notes.load(kept); greet(); celebrate(); } // (after opening a saved game)
function backToView() { const v = views[game.s.current]; if (v) engine.rig.turnTo(v.azimuth, 1, v.zoom, v); }
/** The running game as it is saved. */
const snapshot = () => ({ game: gameId, seed, isles, water, great, upland, mountains, attempt, islands, rivers, cliffs, rocks, views, state: game.serialize(), news, told, notes: notes.data() });
function save() { if (net.on) return net.changed(); try { localStorage.setItem(SAVE, JSON.stringify(snapshot())); } catch { /* private window: play without saving */ } }
let gameId = null; // the same as long as a game runs, also after it was saved and opened again
const saves = createSaves(SAVE);
/** Another game is about to take the place of the last one: keep it among the saved games. False if that isn't possible and the player rather keeps it. */
async function keepLast() {
  const last = readSave(); if (!last?.state || last.state.phase === 'setup') return true;
  try { await saves.keep(last); return true; } catch (e) { console.error(e); return sure('Replace the last game?', "It can't be kept, because the browser has no room for it.", 'Replace'); }
}
/** The page starts again and opens this saved game, or the main menu. */
function restart(id = null) { try { if (id) sessionStorage.setItem(OPEN, id); else sessionStorage.removeItem(OPEN); } catch { /* then the main menu opens */ } location.reload(); }
const OPEN = `${SAVE}-open`, GRAPHICS = 'sotw2-graphics', GRAPHICS_NAMES = { high: 'High', balanced: 'Balanced', fast: 'Fast' };
try { const q = localStorage.getItem(GRAPHICS); if (GRAPHICS_NAMES[q]) engine.setQuality(q); } catch { /* nothing kept */ }
const GRAPHICS_MENU = { list: GRAPHICS_NAMES, now: () => engine.quality, set: (q) => { engine.setQuality(q); try { localStorage.setItem(GRAPHICS, q); } catch { /* private window */ } } };
function showMenu() {
  if (busy || !game || document.querySelector('dialog[open]')) return; if (net.on) return netMenu();
  gameMenu({
    save: () => { keepView(); saveWindow(saves, snapshot, `Round ${game.s.round}`, toast); },
    open: () => openWindow(saves, (x) => { keepView(); save(); restart(x.id); }),
    leave: () => { keepView(); save(); restart(); },
    graphics: GRAPHICS_MENU,
  });
}
const anySeed = () => 1 + Math.floor(Math.random() * 9999); $('seed').value = anySeed();
$('seed').addEventListener('input', () => { const e = $('seed'), t = e.value.replace(/\D/g, ''); if (t !== e.value) e.value = t; });
$('seed').addEventListener('change', () => { $('seed').value = +$('seed').value || anySeed(); }); // (nothing or 0: any world)
$('seed').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('seed').blur(); } }; // (Enter shows the world instead of starting the game)
$('shuffle').onclick = () => { let n = anySeed(); while (n === +$('seed').value) n = anySeed(); $('seed').value = n; $('seed').dispatchEvent(new Event('change')); };
/** The kinds of maps: names for the player, change them here. */
const KIND_NAMES = { islands: 'Islands', continent: 'Continent', mixed: 'Mixed' };
$('kind').innerHTML = Object.entries(KIND_NAMES).map(([k, n]) => `<option value="${k}">${n}</option>`).join(''); nice($('kind'));
const chosen = () => ({ seed: Math.max(1, +$('seed').value | 0), kind: $('kind').value, isles: +$('isles').value, water: +$('water').value, great: false, mountains: +$('mountains').value, upland: +$('upland').value }); // great: larger mountain ranges, only in some games from before (true, 2 or 3: keep the value), upland: high plateaus, 0 to 1. Games from before have true (the same as 1) or none
// the kingdoms: a name and a color for each. Without a name, a kingdom is called like its color
const kingdoms = Object.keys(PALETTE).slice(0, 4).map((color) => ({ name: '', color }));
const called = (k) => cleanName(k.name) || k.color;
function drawKingdoms() {
  const n = +$('count').value, focus = document.activeElement?.closest?.('#kingdoms') && document.activeElement.dataset.at, now = kingdoms.slice(0, n), box = $('kingdoms');
  now.forEach((k, i) => { if (now.slice(0, i).some((x) => x.color === k.color)) k.color = Object.keys(PALETTE).find((c) => !now.some((x) => x.color === c)); }); // (a player who joins again may find their color taken)
  box.innerHTML = '';
  now.forEach((k, i) => {
    const row = document.createElement('div'), name = Object.assign(document.createElement('input'), { type: 'text', value: k.name, placeholder: k.color, maxLength: NAME_MOST, autocomplete: 'off', spellcheck: false, ariaLabel: `Name of kingdom ${i + 1}` }), dots = document.createElement('span'); row.className = 'kingdom'; name.dataset.at = `${i}`;
    name.oninput = () => { k.name = name.value; checkNames(); }; dots.className = 'dots'; dots.setAttribute('role', 'radiogroup'); dots.setAttribute('aria-label', `Color of kingdom ${i + 1}`);
    for (const [c, hex] of Object.entries(PALETTE)) {
      const taken = now.some((x) => x !== k && x.color === c), dot = Object.assign(document.createElement('input'), { type: 'radio', name: `color${i}`, value: c, checked: k.color === c, disabled: taken, title: taken ? `${c} is taken` : c, ariaLabel: c });
      dot.style.setProperty('--c', hex); dot.dataset.at = `${i}${c}`; dot.onchange = () => { k.color = c; drawKingdoms(); }; dots.append(dot);
    }
    row.append(name, dots); box.append(row);
  });
  checkNames(); if (focus) box.querySelector(`[data-at="${focus}"]`)?.focus();
}
function checkNames() {
  const all = kingdoms.slice(0, +$('count').value).map((k) => called(k).toLowerCase());
  $('kingdoms').querySelectorAll('[type=text]').forEach((e, i) => e.setCustomValidity(all.indexOf(all[i]) < i ? 'Another kingdom already has this name.' : ''));
}
/** More or fewer players. The name and color of somebody who was removed come back with +. */
const FEWEST = 1, USUAL = 2, MOST_PLAYERS = 4;
function setCount(n) { $('count').value = $('players').textContent = n; $('fewer').disabled = n <= FEWEST; $('more').disabled = n >= MOST_PLAYERS; drawKingdoms(); }
$('fewer').onclick = () => setCount(+$('count').value - 1); $('more').onclick = () => setCount(+$('count').value + 1); setCount(USUAL);
const pointsToWin = () => Math.min(20, Math.max(3, +$('win').value | 0));
// the small map: drawn in the background, only the layout, not what grows where. While a new one is on its way the old one is faded, and only the latest choice counts
let mapMaker = null, facts = null, found = null; // found: { key, attempt } of the last finished map, so that the game doesn't have to search for it again
const keyOf = (c) => JSON.stringify([c.seed, c.kind, c.isles, c.water, c.great, c.upland, c.mountains]);
function tellRule() {
  $('rule').textContent = !facts ? 'Drawing the map …' : facts.error ? 'The map could not be drawn. You can still play.'
    : facts.goals ? `${pointsToWin()} points and a town across the deep sea win. ${facts.goals === 1 ? 'The flag marks the island that counts.' : 'Flags mark the islands that count.'}` : `${pointsToWin()} points win. No island across the deep sea is needed on this map.`;
}
function stopDraft() { mapMaker?.terminate(); mapMaker = null; $('heights').hidden = true; }
function draft() {
  const wish = chosen(), key = keyOf(wish); stopDraft(); $('chart').classList.add('old'); facts = null; tellRule();
  mapMaker = new Worker(new URL('./mapWorker.js', import.meta.url), { type: 'module' });
  mapMaker.onmessage = ({ data: d }) => { if (d.attempt != null) { found = { key, attempt: d.attempt }; return stopDraft(); } facts = d; tellRule(); $('heights').hidden = !!d.error || d.heights; if (d.error) return console.error(d.error); $('chart').getContext('2d').putImageData(new ImageData(d.data, d.px, d.px), 0, 0); $('chart').classList.remove('old'); };
  mapMaker.onerror = () => { facts = { error: true }; tellRule(); }; mapMaker.postMessage({ ...wish, px: $('chart').width });
}
for (const k of ['kind', 'isles', 'water', 'mountains', 'upland', 'seed']) $(k).addEventListener('change', draft); // (once a slider is let go: a map takes some seconds)
$('win').addEventListener('input', tellRule); draft();
$('resume').hidden = !readSave(); let netSaves = null; // the saved games of the WiFi mode, or null while playing at one computer
/** A saved game that can't be opened: say so, and keep a copy of it, because a new game takes its place. */
function cantOpen(error) {
  console.error(error); game = null; $('menu').hidden = false; $('hud').hidden = true; $('lost').hidden = false; draft();
  try { const text = localStorage.getItem(SAVE), kept = Object.keys(localStorage).filter((k) => k.startsWith(`${SAVE}-kept-`)); if (text && !kept.some((k) => localStorage.getItem(k) === text)) localStorage.setItem(`${SAVE}-kept-${Date.now()}`, text); } catch { /* no room for a copy: the save itself is still there */ }
}
$('resume').onclick = () => { $('lost').hidden = true; try { resume(readSave()); } catch (error) { cantOpen(error); } };
/** Open a game with a name. The last game is kept first, and stays the last one if this one can't be opened. */
async function openSaved(id) {
  $('lost').hidden = true; let s = null; try { s = JSON.parse(await saves.read(id)); if (!s?.state) throw new Error('This saved game is empty.'); if (!(await keepLast())) return; resume(s, save); } catch (error) { cantOpen(error); }
}
const showSaves = async () => { if (netSaves) { $('saved').hidden = !netSaves.length; return; } try { $('saved').hidden = !(await saves.list()).length; } catch { $('saved').hidden = true; } };
$('saved').onclick = () => (netSaves ? openNetSaves() : openWindow(saves, (x) => openSaved(x.id), showSaves)); showSaves();
{ let id = null; try { id = sessionStorage.getItem(OPEN); sessionStorage.removeItem(OPEN); } catch { /* nothing to open */ } if (id) setTimeout(() => openSaved(id)); } // (once the whole file has run)
function setWorld(s) { gameId = s.game ?? null; seed = s.seed; islands = s.islands ?? 1; rivers = s.rivers ?? false; cliffs = s.cliffs ?? false; rocks = s.rocks ?? false; kind = (s.state ?? s).kind ?? null; isles = s.isles ?? 0.5; water = s.water ?? 0.5; great = s.great ?? false; upland = s.upland ?? false; mountains = s.mountains ?? null; attempt = s.attempt ?? null; }
function resume(s, then) { setWorld(s); stopDraft(); busyMenu(() => { try { show(null, s.state); } catch (error) { return cantOpen(error); } views = s.views ?? []; news = s.news ?? []; told = s.told ?? []; if (s.state.firewoodFrom == null) for (const p of NAMES.keys()) tell(p, 'cold', `New: your people need firewood in winter, and firewood makers turn wood into it. ${game.s.firewoodFrom > game.s.round ? 'This winter they still do without' : 'Every town has a slider for it'}.`); if (s.state.scouted == null && game.s.phase === 'main') for (const p of NAMES.keys()) tell(p, 'scout', fogNews()); then?.(); cover(s.notes); }); }
/** Making the world takes some seconds: say so on the button first. */
function busyMenu(go) { const b = document.querySelector('#menu .go'), all = [b, $('resume'), $('saved')], text = b.textContent; b.textContent = 'Making the world …'; for (const x of all) x.disabled = true; setTimeout(() => { try { go(); } finally { b.textContent = text; for (const x of all) x.disabled = false; } }, 60); }
document.querySelector('#menu form').onsubmit = async (e) => {
  e.preventDefault(); if (document.querySelector('#menu .go').disabled || lobby.press() || !(await keepLast())) return; gameId = `${Date.now()}`; seed = Math.max(1, +$('seed').value | 0); { const c = chosen(); ({ kind, isles, water, great, upland, mountains } = c); attempt = found?.key === keyOf(c) ? found.attempt : null; stopDraft(); }
  busyMenu(() => show({ kind, kingdoms: kingdoms.slice(0, +$('count').value).map((k) => ({ name: called(k), color: PALETTE[k.color] })), winPoints: pointsToWin(), weatherLevel: +$('weather').value })); views = []; news = []; told = [];
};

// ---------- several computers on the same WiFi: see src/net ----------
const conn = new Connection(), net = new NetPlay(conn, { start: startNet, show: showNet, stand: () => JSON.parse(JSON.stringify({ state: game.serialize(), news, told, notes: notes.data(), greeted })), changed: netChanged, over: netOver });
const turnOf = () => (net.on ? net.turn : game.s.current); // (whoever only watches has their own kingdom on the screen)
const mailSeen = new Set(), NET_WORD = `${SAVE}-word`, TITLE = document.title; let greeted = null, eyes = null; // greeted: the turn for which the player at the screen got their messages; eyes: whose kingdom is on the screen
const turnKey = (s) => `${s.phase} ${s.setupStep} ${s.round} ${s.current}`;
const lobby = createLobby(conn, PALETTE, {
  most: NAME_MOST, setup: () => { const { kind, isles, water, mountains, upland, seed } = chosen(); return { kind, isles, water, mountains, upland, seed, win: pointsToWin(), weather: +$('weather').value }; },
  adopt(setup) { if (setup.weather != null) setup = { ...setup, weather: weatherNumber(setup.weather) }; let other = false; for (const [k, v] of Object.entries(setup)) if ($(k) && $(k).value !== `${v}`) { $(k).value = v; other ||= k !== 'win' && k !== 'weather'; } if (other) draft(); else tellRule(); },
  saves(list) { netSaves = list; showSaves(); }, mode(m) { netSaves = m === 'wifi' ? conn.room?.saves ?? [] : null; $('resume').hidden = m === 'wifi' || !readSave(); showSaves(); }, start: hostNet,
});
{ let word = null; try { word = sessionStorage.getItem(NET_WORD); sessionStorage.removeItem(NET_WORD); } catch { /* nothing to say */ } if (word) lobby.say(word); }
function openNetSaves() {
  const gone = new Set(); openWindow({ list: async () => (netSaves ?? []).filter((x) => !gone.has(x.id)).map((x) => ({ id: x.id, name: x.card.players.map((p) => p.name).join(', '), players: [], round: x.card.round, at: x.date * 1000 })), remove: async (id) => { gone.add(id); conn.send('x', id); } }, (x) => conn.send('load', x.id));
}
/** The world is the same on every computer, because everybody makes it from the same numbers. This tells whether that worked. */
function markOfMap(map) { let h = 5381; for (const a of [map.terrain, map.island, map.buildable, map.fertility, map.sheer, map.river, map.fish, map.cliff, map.rock]) for (let i = 0; i < (a?.length ?? 0); i++) h = (h * 33 ^ a[i]) >>> 0; return h; }
/** Shows on the button that the world is being made, which takes some seconds. */
async function makingWorld(work) { const b = document.querySelector('#menu .go'); lobby.busy(true); b.textContent = 'Making the world …'; b.disabled = true; stopDraft(); await new Promise((r) => setTimeout(r, 60)); try { return work(); } finally { lobby.busy(false); } }
/** The host begins: makes the game and gives it to the host program, which starts it for everybody. */
async function hostNet(players) {
  const c = chosen(); setWorld({ ...c, game: `${Date.now()}`, attempt: found?.key === keyOf(c) ? found.attempt : null, islands: 4, rivers: 2, cliffs: true, rocks: true });
  try { await makingWorld(() => {
    const { map } = makeWorld(), g = new Game(map, players.map((p) => ({ name: p.name, color: PALETTE[p.color] })), { kind, winPoints: pointsToWin(), weatherLevel: +$('weather').value }), state = g.serialize(), card = cardOf(state);
    const world = { game: gameId, seed, kind, isles, water, great, upland, mountains, attempt, islands, rivers, cliffs, rocks, mark: markOfMap(map) };
    conn.send('go', JSON.stringify({ ...card, players: card.players.map((p, i) => ({ ...p, color: players[i].color })) }), JSON.stringify(world), JSON.stringify({ state, news: [], told: [], notes: [], greeted: null, rev: 0, by: 0 }));
  }); } catch (e) { console.error(e); lobby.say('This map could not be made. Choose another one.'); }
}
/** The host program has started the game, or we come back to it. */
async function startNet(world, st) {
  for (const d of document.querySelectorAll('dialog[open]')) d.close(); setWorld(world); mailSeen.clear(); eyes = null; cheered = null;
  await makingWorld(() => {
    if (markOfMap(makeWorld().map) !== world.mark) throw new Error('This browser makes another map than that of the host.'); busy = true;
    show(null, st.state); busy = false;
  });
  await showNet(st, null);
}
/** The rules look at the game through the eyes of the player whose turn it is. Whoever watches gets a copy in which that is them, and in which nothing can be changed. */
function watch(g, p) {
  g.s.current = p; Object.defineProperty(g, 'active', { value: false });
  for (const k of ['setGift', 'setField', 'setArea', 'setKeep', 'setName', 'setKingdom', 'setSeason', 'deploy', 'staff', 'buildRoad', 'foundTown', 'pave', 'undo', 'endTurn', 'playOn', 'attack', 'demolish']) g[k] = () => null;
}
/** Shows how the game stands. ev: what the others did, to be watched first. */
async function showNet(st, ev) {
  const p = net.eyes, other = eyes !== p; if (eyes != null && other) keepView();
  const before = game; game = Game.restore(view.map, st.state); game.undoStack = []; if (!net.acting) watch(game, p); dress(); window.sotw.game = game; news = st.news ?? []; told = st.told ?? []; greeted = st.greeted ?? null;
  if (other) { notes.clear(); mailSeen.clear(); picked = null; view.setLens?.(null); pieces.grid(null); gridKey = null; }
  tool = null; corners = []; if (!other && before && ev) for (const x of ev) await showEvent(x);
  view.setSeason?.(game.calendar); setTool(null); if (other) { eyes = p; if (views[p]) backToView(); else { const home = game.capital(); if (home) goTo(home.cell); } }
  if (net.acting && greeted === turnKey(game.s)) notes.load(st.notes); // (the page was loaded again)
  if (net.acting && greeted !== turnKey(game.s)) {
    if (game.s.phase !== 'setup' && !net.helping) toast(`<b>${NAMES[p]}</b>, it's your turn!`); view.newTurn?.(); const wild = game.s.weather.some((w) => w.kind === 'gale' && w.turnsLeft === w.turns && game.weatherSeen(w, p));
    if (!net.helping) greeted = turnKey(game.s); greet(game.s.phase === 'setup' || wild); refresh(); save();
  } else readNews();
  netChanged();
}
/** What somebody else did, or the change of turns: journeys, fights, ships that sink. Only what the player sees is shown. */
async function showEvent(x) {
  const seen = game.sight(), p = game.s.current, sight = (moves) => moves.map((m) => { const end = game[m.id && game.ship(m.id) ? 'ship' : 'rider'](m.id) ?? game.worker(m.id); if (end?.player === p) return m; const k = m.cells.findIndex((c) => !seen[c]); return k < 0 ? m : { ...m, cells: seen[m.cells.at(-1)] ? m.cells.slice(m.cells.findLastIndex((c) => !seen[c]) + 1) : m.cells.slice(0, k) }; }).filter((m) => m.cells.length > 1);
  busy = true; lock(true);
  try {
    if (x.k === 'move') view.playMoves(sight(x.moves));
    if (x.k === 'fight') { await view.attack?.(x.id, x.target); await view.attack?.(x.target, x.id); await view.sinkShip?.(x.loser); }
    if (x.k === 'turn') {
      const raids = x.raids.filter((r) => r.player === p || seen[r.at]), sunk = x.sunk.filter((r) => r.player === p || seen[r.cell]);
      if (x.moves.length) { const walk = view.playMoves(sight(x.moves), 'ship'); if (raids.length || sunk.length) await walk; }
      if (raids.length) { pieces.pirates(game); await new Promise((r) => setTimeout(r, 1800)); for (const r of raids) await view.attack?.(r.pirate, r.id); }
      if (sunk.length) { pieces.tornados(game); await new Promise((r) => setTimeout(r, 1000)); await Promise.all(sunk.map((r) => view.sinkShip?.(r.id))); }
    }
  } catch (e) { console.error(e); }
  busy = false; lock(false);
}
/** The end of a turn over WiFi: nobody has to look away. */
function endNetTurn() {
  if (!net.acting || conn.offline) return; const before = game.s.current; picked = null; tool = null; pieces.spots([]); pieces.ring(null); pieces.circle(null); preview(null); notes.clear();
  told[before] = [...sighted(before)]; announce(); const e = game.endTurn(); collect(e);
  net.endTurn({ k: 'turn', moves: [...e.moves, ...e.arrivals], raids: e.raids.map((x) => ({ player: x.player, pirate: x.pirate, id: x.id, at: game.pirate(x.pirate)?.cell ?? game.ship(x.id)?.cell ?? -1 })), sunk: e.sunk.map(({ id, player, cell }) => ({ id, player, cell })) });
}
/** Who may move, or who is here, has changed. */
function netChanged() {
  $('offline').hidden = !(net.on && conn.offline); if (!game || !net.on) return; lock(busy); document.title = net.acting && game.s.winner == null ? `● Your turn · ${TITLE}` : TITLE;
  if (!busy && eyes != null) { drawScores(); drawBar(game.s.current, game.s.winner != null); $('hint').innerHTML = hint(game.s.winner != null); }
}
/** Back to the start menu, with a word about why. */
function netOver(why) { try { if (why) sessionStorage.setItem(NET_WORD, why); localStorage.setItem('sotw2-mode', 'wifi'); } catch { /* then without a word */ } location.reload(); }
/** The place of the End turn button while others play, and after somebody has won. */
function drawNetFinish(over) {
  const to = []; if (over) { if (net.acting) to.push(Object.assign(button('Continue', true, playOn), { title: 'Play on with everything as it is' })); to.push(Object.assign(button('Main menu', true, leaveNet), { className: 'go' })); }
  else if (net.canHelp) to.push(Object.assign(button(`Play for ${NAMES[net.turn]}`, true, () => net.help()), { className: 'go help', title: `${NAMES[net.turn]} is away. You can play this turn for them, or just end it.` }));
  $('finish').replaceChildren(...to);
}
async function leaveNet() { net.flush(); const last = conn.isHost && game?.s.winner != null; conn[last ? 'send' : 'leave'](...(last ? ['end'] : [])); if (!last) { await new Promise((r) => setTimeout(r, 300)); netOver(''); } }
function netMenu() {
  gameMenu({ graphics: GRAPHICS_MENU, others: [['Leave the game', leaveNet, 'The others can go on, and you can come back. The game is saved on the host\'s computer after every move.'], ...(conn.isHost ? [['End the game', async () => { if (await sure('End the game for everybody?', 'It stays saved. You can continue it from the main menu.', 'End')) { net.flush(); conn.send('end'); } }, 'For everybody']] : [])] });
}
function netWon(w) { ask(`${NAMES[w]} wins!`, `${NAMES[w]} ${winText(w)}.${net.acting ? ' You can continue this game, with everything as it is.' : ''}`, net.acting ? [['Continue the game', playOn], ['Main menu', leaveNet]] : [['OK'], ['Main menu', leaveNet]]); }

// ---------- messages ----------
/** What stays at the right edge until it is taken away: messages by topic. Toasts are short answers to a click and vanish. */
const notes = createNotes($('notes'), { color: () => COLORS[game.s.current], changed: () => { if (net.acting) save(); }, known: (c) => !!game.seen[c], go: goTo });
function toast(text, time = 4200) { const d = document.createElement('div'); d.innerHTML = text; for (const o of [...$('toasts').children]) if (o.innerHTML === d.innerHTML) o.remove(); $('toasts').append(d); setTimeout(() => d.remove(), time); }
createTooltips(); // the menus; what follows is for the map
function tip(e, html) { $('tip').hidden = !html; if (html) { $('tip').innerHTML = html; const half = $('tip').offsetWidth / 2 + 8; $('tip').style.left = `${Math.max(half, Math.min(innerWidth - half, e.clientX))}px`; $('tip').style.top = `${e.clientY}px`; } }

// ---------- what can be done where ----------
const cells = function* () { for (let i = 0; i < game.map.grid.count; i++) if (game.map.terrain[i]) yield i; };
const FISH = () => (trade === 'fish' ? 'fish' : null); // the shore is good for both the trade of the land and fishing
/** What is built on the shore at the end of a road. */
const SITES = {
  harbor: { name: 'Harbor', text: (b) => HARBOR_TEXT[b], blocker: (c) => game.harborBlocker(c), plan: (c) => game.harborPlan(c), build: (c) => game.buildHarbor(c), can: () => game.canHarbor(undefined, island), none: 'No place for a harbor. It needs a flat shore inside your borders.' },
  lighthouse: { name: 'Lighthouse', text: (b) => LIGHT_TEXT[b] ?? HARBOR_TEXT[b], blocker: (c) => game.lighthouseBlocker(c), plan: (c) => game.lighthousePlan(c), build: (c) => game.buildLighthouse(c), can: () => game.canLighthouse(undefined, island), none: 'No place for a lighthouse. It needs a shore inside your borders.' },
};
/** Where a rider can turn somebody: the towns in sight of rivals and the workshops of their workers. */
const rivals = () => new Set([...game.s.workers.filter((w) => w.working), ...game.s.settlements].filter((w) => w.player !== game.s.current && game.sees(w)).map((w) => w.cell));
function findSpots() {
  if (tool === 'pave') return new Set(game.roadsOf(game.s.current).flatMap((r) => r.cells));
  if (SITES[tool]) return new Set([...cells()].filter((i) => { const b = SITES[tool].blocker(i); return !b || b === 'road'; }));
  if (tool === 'town') return new Set([...cells()].filter((i) => { const b = game.townBlocker(i); return !b || b === 'road'; }));
  if (tool?.worker) return new Set([...cells()].filter((i) => (!trade || trade === 'fish' || game.goodAt(i) === trade) && !game.houseBlocker(goer(i), i, FISH())));
  if (tool?.refinery) { const { home, good } = tool.refinery; sites = good === 'story' ? game.lowHomes(game.settlement(home)) : game.refinerySpots(home, good); return null; }
  if (tool?.rider && tool.turn) return rivals();
  return null;
}
/** Where a ship would go for a click here: the cell itself in open sea or fog, or the nearest free water along a shore. */
function anchorage(cell) {
  const { seen, ground: map } = game; if (!seen[cell] || sailable(map, cell)) return cell;
  let best = null, near = 0.6; for (const i of map.grid.within(cell, near)) { const d = map.grid.distance(i, cell); if (d < near && seen[i] && sailable(map, i)) { near = d; best = i; } }
  return best;
}
/** Where a rider would go for a click here: the place itself on land or in the fog, or the nearest land along a shore. */
function landfall(cell) {
  const { seen, ground: map } = game; if (!seen[cell] || map.terrain[cell]) return cell;
  return map.grid.within(cell, 0.4).filter((i) => seen[i] && map.terrain[i]).reduce((a, i) => (a == null || map.grid.distance(i, cell) < map.grid.distance(a, cell) ? i : a), null);
}
let sites = []; // where the chosen refinery fits, the most natural place first; for another story ('story'): the homes that can get one
let mouse = null; for (const k of ['pointermove', 'pointerup']) engine.canvas.addEventListener(k, (e) => { mouse = [e.clientX, e.clientY]; }, true);
/** The home the mouse points at. Homes stand close together and are tall, so what counts is where they are on the screen, not the ground behind them. */
function homeAt() {
  let best = null, near = 90; if (!mouse) return null;
  for (const h of sites) { const at = h.cells.map((c) => view.screenAt(c, 0.06)).filter(Boolean), d = Math.hypot(at.reduce((k, p) => k + p.x, 0) / at.length - mouse[0], at.reduce((k, p) => k + p.y, 0) / at.length - mouse[1]); if (d < near) { near = d; best = h; } }
  return best;
}
const middle = (site) => { const g = game.map.grid, n = site.cells.length; return [site.cells.reduce((a, c) => a + g.centerX(c), 0) / n, site.cells.reduce((a, c) => a + g.centerZ(c), 0) / n]; };
/** The place for the refinery closest to the mouse, or null if that is too far from town. */
function siteAt(cell) {
  if (tool.refinery.good === 'story') return homeAt();
  const g = game.map.grid, x = g.centerX(cell), z = g.centerZ(cell), far = (s) => { const [a, b] = middle(s); return Math.hypot(a - x, b - z); };
  const best = sites.reduce((a, b) => (a && far(a) <= far(b) ? a : b), null); return best && far(best) < 0.6 ? best : null;
}
// ---------- outlining a field or pasture ----------
let corners = []; // set so far, on the corners of the squares: [[x, z]]
const parts = (n) => { const k = Math.round(n * 6), rest = ['', '⅙', '⅓', '½', '⅔', '⅚'][k % 6]; return `${k >= 6 || !rest ? Math.floor(k / 6) : ''}${rest}`; };
const FIELD_NAME = { grain: 'field', wool: 'pasture' }, fieldName = (w) => FIELD_NAME[game.goodAt(w.cell)];
const FIELD_TEXT = { none: 'No square is enclosed yet', apart: 'The squares must touch each other and the house', far: 'Too far from the house', sea: 'That is water', river: 'The river is in the way', border: 'Outside your borders', house: 'A workshop is in the way', settlement: 'The town is in the way', road: 'A road is in the way', field: 'Another field is in the way' };
const same = (a, b) => !!a && !!b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
/** The corner of the squares closest to the mouse. */
function cornerUnder(e) { const p = view.pick(e.clientX, e.clientY); if (!p) return null; const { x0, z0, cell } = game.map.grid; return [x0 + Math.round((p.x - x0) / cell) * cell, z0 + Math.round((p.z - z0) / cell) * cell]; }
/** Squares whose middle lies inside the outline. The house itself doesn't count. */
function enclosed(line, house) {
  const g = game.map.grid; if (line.length < 3) return [];
  return g.within(house, FIELD_REACH + 0.6).filter((i) => {
    if (i === house) return false; const x = g.centerX(i), z = g.centerZ(i); let inside = false;
    line.forEach(([ax, az], k) => { const [bx, bz] = line[(k + 1) % line.length]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside; });
    return inside;
  });
}
/** What the outline with these corners would give: { cells, blocker, parts }. */
function fieldPlan(w, line) { const cells = enclosed(line, w.cell); return { cells, blocker: game.fieldBlocker(w.id, cells), brings: game.fieldParts(game.goodAt(w.cell), cells) / FIELD_SHARE }; }
function showField(next = null) {
  const w = game.worker(tool.field), g = game.map.grid, crop = game.goodAt(w.cell), line = [...corners, ...(next && !corners.some((c) => same(c, next)) ? [next] : [])], plan = fieldPlan(w, line), taken = new Set(plan.cells);
  const ground = g.within(w.cell, FIELD_REACH).filter((i) => taken.has(i) || !game.squareBlocker(w.cell, i, w.player, w.id)).map((i) => {
    const right = game.goodAt(i) === crop, rich = right && game.map.fertility[i];
    if (!taken.has(i)) return { cell: i, color: rich ? '#ffd23c' : '#ffffff', opacity: right ? 0.38 : 0 };
    return { cell: i, color: game.squareBlocker(w.cell, i, w.player, w.id) || plan.blocker === 'size' ? '#e2392b' : right ? '#37b24d' : '#5d6472', opacity: 0.75 };
  }).filter((x) => x.opacity);
  pieces.field({ ground, corners, next: next && !same(next, corners.at(-1)) ? next : null, color: COLORS[w.player] });
  return plan;
}
const fieldText = (w, plan) => { const n = plan.cells.length; return plan.blocker === 'size' ? `${n} squares, but ${FIELD_MAX} is the most` : plan.blocker ? FIELD_TEXT[plan.blocker] : `${plural(n, 'square')} · ${parts(plan.brings)}${good(game.goodAt(w.cell))} per turn`; };
function useField() {
  const w = game.worker(tool.field), plan = fieldPlan(w, corners); if (plan.blocker) return toast(`${fieldText(w, plan).replace(/<[^>]*>/g, '')}.`);
  if (done(game.setField(w.id, plan.cells))) { picked = { kind: 'worker', id: w.id }; setTool(null); }
}
// ---------- the circle of a woodcutter or fisher ----------
/** What they would bring with the circle around this cell: { cell, blocker, brings, wood (or fish), full, res, open: outside the own waters }. */
function areaPlan(w, cell) {
  if (w.trade === 'fish') { const blocker = game.areaBlocker(w.id, cell); return cell < 0 || (blocker && blocker !== 'worker') ? { cell, blocker, res: 'fish' } : { cell, blocker, res: 'fish', brings: game.catchRate(w.cell, cell, w.player), wood: game.fishIn(cell, w.player), full: game.fishCells(cell, w.player).reduce((n, c) => n + game.fishFull(c), 0), open: game.owner[cell] !== w.player }; }
  const struck = game.struckCells(), standing = game.standing(struck), burnt = game.burntCells(), blocker = game.areaBlocker(w.id, cell, standing); if (cell < 0) return { cell, blocker, res: 'wood' };
  return { cell, blocker, res: 'wood', brings: game.cutRate(w.cell, cell, w.player, standing), wood: game.woodIn(cell, w.player, standing), full: game.woodCells(cell, w.player).filter((c) => standing(c) > 0 || game.s.trees[c] || struck.has(c) || burnt.has(c)).reduce((n, c) => n + game.woodFull(c), 0) };
}
const CIRCLE = WOOD_CIRCLE + 0.05, AREA_TEXT = { hidden: 'Something hidden in the fog is too close. Send a rider to look', far: 'Too far away', none: 'No wood of yours stands here', land: 'Boats fish at sea', fog: 'Nobody knows what is there', rival: 'These waters belong to a rival', boat: 'Too close to another boat', ice: 'Ice keeps the boat out of there' };
const areaOf = (w) => (w.trade === 'fish' ? w.ground : w.area);
const areaText = (plan) => (plan.blocker ? AREA_TEXT[plan.blocker] : `${parts(plan.brings)}${good(plan.res)} per turn · ${Math.round(plan.wood)} of ${Math.round(plan.full)} ${plan.res === 'fish' ? 'fish left' : 'wood standing'}${plan.res === 'fish' && inDanger(plan.cell, game.s.current) ? `<br><span class="lack">${inDanger(plan.cell, game.s.current)} coming there!</span>` : ''}`);
function showArea(cell) { const w = game.worker(tool.area), plan = areaPlan(w, cell); pieces.circle(cell < 0 ? null : { cell, r: CIRCLE, ok: !plan.blocker, player: w.player }); return plan; }
const nameOf = (i) => islandName(game.map.islands[i]);
/** Does a town on this island count as one on a new island? Only worth saying on maps where some don't. */
const landText = (i) => (!game.s.apart || !game.s.newIslands || i === game.player.from ? '' : game.newLand(i) != null ? ' It lies across the deep sea, so a town there counts as a new island.' : ' It is too close to your home to count as a new island.');
const here = (i) => (game.s.apart ? `on ${storeName(i)}` : 'on this island'); // where goods are shared
/** The name of a store: that of the continent. On the first kind of map every island keeps its goods for itself, and has a name already. */
const storeName = (i) => (game.s.apart ? continentName(game.map.seed, game.islandGroups()[i]) : nameOf(i));
/** Does the player share goods with an island where they have no town yet? */
const shareText = (i) => (game.s.apart && game.landing(game.map.island.indexOf(i)) && game.hasStore(game.map.island.indexOf(i)) ? ' Your towns there will share their goods with your other towns nearby.' : '');
/** The clicked cell, or the nearest allowed one close by. */
function snap(cell, reach) {
  if (!spots || spots.has(cell)) return cell;
  let best = null, dist = reach;
  for (const i of spots) { const d = game.map.grid.distance(i, cell); if (d < dist) { dist = d; best = i; } }
  return best;
}
/** Road towards a cell, cut to what the player can pay for right now. */
function roadPlan(cell) {
  const way = game.roadTo(cell);
  if (!way || way.ok) return way;
  const st = game.stock(undefined, game.map.island[cell]), setup = game.s.phase === 'setup';
  const most = setup ? 0 : Math.min(...Object.entries(COSTS.road).map(([r, n]) => Math.floor(st[r] / n)));
  let k = 1, length = 0;
  if (setup) for (; k < way.cells.length; k++) { length += game.map.grid.distance(way.cells[k - 1], way.cells[k]); if (length > ROAD_PIECE) break; }
  else k = Math.min(way.cells.length, most * ROAD_PACK + game.player.voucher + 1);
  return k > 1 ? game.roadTo(way.cells[k - 1]) ?? way : way;
}
const SHOP_TEXT = { hidden: 'Something hidden in the fog is too close. Send a rider to look.', river: 'Only roads can cross a river.', steep: 'Too steep for a workshop.', foot: 'Mines can only be built at the foot of the mountains.', border: 'Outside your borders.', cleared: 'The forest here was cut down for the town.', settlement: 'Too close to a town, which needs room to grow.', road: 'A road is in the way.', house: 'Too close to another workshop.', field: 'A field is in the way.', roadless: 'Workshops need one of your roads right beside them.', shore: 'Fishing houses need a flat beach with open water in front.', waters: 'No free fishing ground here. Boats fish in the waters around your harbor, away from each other.' };
const HARBOR_TEXT = { hidden: 'Something hidden in the fog is too close. Send a rider to look', fog: 'Unexplored', cliff: 'The cliff is too high for a harbor. Harbors need a beach', shore: 'Harbors need a flat beach with open water in front', border: 'Outside your borders', 'rival land': 'This land belongs to a rival', 'rival waters': 'These waters belong to a rival', settlement: 'Too close to a town', harbor: 'Too close to another harbor', house: 'A workshop is in the way', field: 'A field is in the way', road: 'No road can get here', crossing: 'A road already runs through here; a harbor stands where a road ends' };
const LIGHT_TEXT = { shore: 'Lighthouses stand right at the sea, on a beach or a cliff', house: 'Another building is in the way', crossing: 'A road already runs through here; a lighthouse stands where a road ends' };
const HIDDEN = 'Something hidden in the fog is too close. Send a rider to look', STOPPED = 'Something was hidden in the fog on the way. Your road ends in front of it, and you only pay for what was built.';
const TOWN_TEXT = {
  hidden: HIDDEN,  land: 'Too steep, or too close to mountains, a river or the shore', distance: 'Too close to another town', 'rival land': 'This land belongs to a rival', 'rival road': "A rival's road is in the way",
  house: 'A workshop is in the way', field: 'A field is in the way', basics: 'A starting town needs forest, hills and corn land inside its border, and flat ground for two homes', border: 'Outside your borders', road: 'No road can get here', ship: 'Bring a ship. It has to carry the goods for a town, unless this island shares goods with your towns', fog: 'Unexplored', setup: 'Start on the main island',
};
/** A price with the goods the player lacks in red. */
const bill = (cost, stock) => Object.entries(cost).map(([r, n]) => `<span class="bill ${stock && stock[r] < n ? 'lack' : ''}">${n}${good(r)}</span>`).join(' ');
/** What a road costs, how much of the voucher it uses and what is left on it. */
const roadBill = (way, stock) => (sumOf(way.cost) ? bill(way.cost, stock) : 'paid by your voucher');
const roadText = (way, stock) => `Road, ${plural(way.squares, 'square')} · ${way.bridges ? `${plural(way.bridges, 'bridge square')} · ` : ''}${roadBill(way, stock)}<br><small>${way.used ? `Uses ${way.used} of ${plural(game.player.voucher, 'voucher square')}, ` : 'Voucher: '}${way.left} left afterwards</small>`;
const freeWorkers = () => game.idle();
const freeWorker = () => freeWorkers()[0];
/** Who goes to a cell: the chosen worker, or with `any` the free worker closest to it. */
const goer = (cell) => { const near = (w) => (game.map.island[w.cell] === game.map.island[cell] ? 0 : 1e6) + game.map.grid.distance(w.cell, cell); return tool.any ? freeWorkers().reduce((a, b) => (near(b) < near(a) ? b : a)).id : tool.worker; };

/** Paving: the squares, what they cost, and how much sooner goods from there are in town. */
const paveText = (x, stock) => ({ road: 'Point at one of your roads', cut: 'This road leads to none of your towns', done: 'From here to town the road is already paved' })[x.blocker] ?? `Stone road from here to town · ${[x.squares && plural(x.squares, 'square'), x.bridges && plural(x.bridges, 'bridge')].filter(Boolean).join(' and ')} · ${sumOf(x.cost) ? bill(x.cost, stock) : 'paid by your voucher'}<br><small>Goods from here need ${x.turns[1] < x.turns[0] ? `${plural(x.turns[1], 'turn')} instead of ${x.turns[0]}` : plural(x.turns[0], 'turn')}. Voucher: ${plural(x.left, 'square')} left afterwards.</small>`;
/** How long goods from a workshop on this cell are on the road. */
const wayText = (cell, p) => { const way = game.route(cell, p); return !way ? 'No road leads from here to a town.' : way.turns === 1 ? `Its goods are in ${game.settlement(way.town).name} as soon as they are made.` : `Its goods need ${way.turns} turns to get to ${game.settlement(way.town).name}.`; };

// ---------- actions ----------
function setTool(next) {
  tool = next; corners = []; if (!tool?.worker) trade = null;
  if (game.s.phase === 'setup' && tool == null && net.acting) { // the setup leads from step to step
    if (game.s.setupTown == null) tool = 'town'; else if (game.s.setupRoads < SETUP_ROADS) tool = 'road'; else if (freeWorker()) tool = { worker: freeWorker().id };
  }
  refresh();
}
function done(result, message) { if (!result) { toast(!net.acting ? `It's ${NAMES[net.turn]}'s turn.` : message ?? "That isn't possible right now."); return false; } game.feel(); save(); return true; }
/** A rider or ship has set off: shows how they move, and what they met. */
function underWay(kind, id, move) {
  const x = kind === 'ship' ? game.ship(id) : game.rider(id); picked = { kind, id };
  if (move.cells.length > 1) { try { view.playMoves([move]); } catch (err) { console.error(err); } }
  net.changed({ k: 'move', moves: [move] }); if (x.target != null && !move.blocked) toast(move.cells.length > 1 ? `The ${kind} goes on at the start of your next turn.` : `The ${kind} can't get any further in this turn. It sets off at the start of your next turn.`);
  setTool(null); meet([move]); readNews(); newLands(); save();
}
function click(cell, person) {
  if (tool === 'town') {
    const c = snap(cell, 0.2) ?? cell, plan = game.townPlan(c);
    if (plan.blocker) return toast(TOWN_TEXT[plan.blocker]);
    const b = game.foundTown(c); if (done(b, 'You need more goods for this.')) { setTool(null); if (b.stopped) toast(STOPPED); if (b.settlement) nameTown(b.settlement.id); }
    return;
  }
  if (SITES[tool]) {
    const kind = tool, S = SITES[kind], c = snap(cell, 0.3) ?? cell, plan = S.plan(c); if (plan.blocker) return toast(`${S.text(plan.blocker)}.`);
    const b = S.build(c); if (done(b, 'You need more goods for this.')) { if (b.stopped) toast(STOPPED); if (b[kind]) { picked = { kind, id: b[kind].id }; toast(`The ${kind} will be finished in ${BUILD_TURNS} turns.`); } setTool(null); }
    return;
  }
  if (tool === 'pave') { const c = snap(cell, 0.4), x = c != null && game.pave(c); if (done(x, c == null ? 'Click one of your roads.' : ({ goods: 'You need more stone. A place closer to town costs less.', done: 'From here to town the road is already paved.', cut: 'This road leads to none of your towns.' })[game.pavePlan(c).blocker])) { toast(`Paved ${plural(x.cells.length, 'square')}. Goods and travelers are twice as fast there.`); setTool(game.canPave(undefined, island) ? 'pave' : null); } return; }
  if (tool === 'road') { const way = roadPlan(cell); if (!way) return toast('No road can go there.'); const road = way.ok && game.buildRoad(way.cells.at(-1)); if (done(road, 'You need more goods for this road.')) { if (road.stopped) toast(STOPPED); setTool(game.canRoad(undefined, island) ? 'road' : null); } return; }
  if (tool?.worker) {
    const c = snap(cell, 0.4); if (c == null) return toast(SHOP_TEXT[game.houseBlocker(goer(cell), cell, FISH())] ?? 'Workshops go on the glowing spots beside your roads.');
    const id = goer(c), d = game.deploy(id, c, FISH());
    if (done(d)) { if (game.s.phase === 'main') { toast(`The ${TRADES[d.good]} is ready in town and sets off on your next turn.`); picked = { kind: 'worker', id }; } else picked = null; setTool(null); }
    return;
  }
  if (tool?.area) {
    const plan = areaPlan(game.worker(tool.area), cell); if (plan.blocker) return toast(`${AREA_TEXT[plan.blocker]}.`);
    const id = tool.area; if (done(game.setArea(id, cell))) { picked = { kind: 'worker', id }; setTool(null); } return;
  }
  if (tool?.refinery) {
    const { home, good: g } = tool.refinery, site = siteAt(cell); if (!site) return toast(g === 'story' ? 'Click one of the marked homes.' : 'Choose a place beside the town.');
    if (g === 'story') { if (done(game.addHome(home, site.id), 'You need more goods for this.')) { toast('A new worker has moved in upstairs!'); picked = { kind: 'settlement', id: home }; setTool(null); } return; }
    if (g === 'home') { if (done(game.addHome(home, site), 'You need more goods for this.')) { toast('A new worker has moved in!'); picked = { kind: 'settlement', id: home }; setTool(null); } return; }
    if (BUILDINGS[g]) { if (done(game.addBuilding(home, g, site), 'You need more goods for this.')) { toast(`The ${shopName(g)} will be finished in ${BUILD_TURNS} turns.`); picked = { kind: 'settlement', id: home }; setTool(null); } return; }
    const b = game.buildRefinery(home, g, site);
    if (done(b, 'You need more goods for this.')) { toast(b.worker ? `The ${TRADES[g]} is waiting for the ${REFINERY_NAMES[g]} to be finished.` : `The ${REFINERY_NAMES[g]} still needs a worker. Send one from here once somebody is free.`); picked = { kind: 'settlement', id: home }; setTool(null); }
    return;
  }
  if (tool?.ship) {
    const c = anchorage(cell), way = c == null ? null : game.passage(tool.ship, c); if (!way) return toast('The ship can\'t get there.');
    const id = tool.ship, e = game.sailTo(id, c); if (done(e)) underWay('ship', id, e.move);
    return;
  }
  if (tool === 'doze') {
    const c = rubble(cell), plan = c == null ? null : game.demolishAt(c), look = () => { last = -1; if (mouse) hover({ clientX: mouse[0], clientY: mouse[1] }); }, same = (x) => x && JSON.stringify([x.text, x.tiles]);
    if (same(plan) !== same(hover.doze)) return look(); // never remove anything but what the label shows: the camera may have moved since, or a finger has only just touched it
    if (!plan) return toast('Click something you have built.'); if (plan.blocker) return toast(plan.blocker);
    if (done(game.demolish(c))) { toast(`Removed: ${plan.text}.${sumOf(plan.refund ?? {}) ? ` You get back ${price(plan.refund)}` : ''}`); setTool('doze'); look(); }
    return;
  }
  if (tool?.rider) {
    const id = tool.rider, c = tool.turn ? snap(cell, 0.5) : landfall(cell); if (c == null) return toast(tool.turn ? "Choose a rival's town, or the workshop of a rival's worker." : 'Riders need land. Choose a place on land or in the fog.');
    const e = game.ride(id, c); if (done(e, c === game.rider(id).cell ? 'The rider is already there.' : 'The rider can\'t get there.')) underWay('rider', id, e.move); return;
  }
  pick(cell, person);
}
function pick(cell, person) {
  const known = (x) => game.sees(x); // (nobody finds out about a rival in the fog)
  person ??= ((w) => w && { type: 'worker', id: w.id })(game.s.workers.find((w) => w.working && known(w) && game.map.grid.distance(w.cell, cell) < 0.13) ?? ((f) => (f && known({ player: f.player, cell }) ? f : null))(game.fieldAt(cell))); // a click on a workshop or field means its worker
  const at = game.map.grid, town = game.s.settlements.find((t) => known(t) && (at.distance(t.cell, cell) < 0.13 || tileCells(game.map, t.cell, CORE).includes(cell) || game.works(t).some((r) => r.cells.includes(cell))));
  // people waiting in a town are listed in the town's panel
  const near = game.s.ships.filter(known).map((x) => [at.distance(x.cell, cell), x]).sort((a, b) => a[0] - b[0])[0], ship = person?.type === 'ship' ? game.ship(person.id) : near?.[0] < 0.25 ? near[1] : null;
  const port = game.s.harbors.find((h) => known(h) && (at.distance(h.cell, cell) < 0.2 || at.distance(game.quayOf(h.id), cell) < 0.15));
  const trader = ship ? null : (person?.type === 'merchant' ? game.merchant(person.id) : merchantNear(cell));
  const lamp = game.s.lighthouses.find((h) => known(h) && at.distance(h.cell, cell) < 0.15);
  picked = ship ? { kind: 'ship', id: ship.id } : trader ? { kind: 'merchant', id: trader.id } : lamp ? { kind: 'lighthouse', id: lamp.id } : port ? { kind: 'harbor', id: port.id } : town ? { kind: 'settlement', id: town.id } : person && person.type !== 'pirate' ? { kind: person.type, id: person.id } : null;
  if (!picked) { const text = skyText(cell) ?? (game.seen[cell] && !game.sight()[cell] ? `<b>Light fog</b><br>You know the land here, but not what ${alone() ? 'happens' : 'others have'} on it. Send a rider to look, or build a road here.` : null); if (text) toast(text, 7000); }
  const place = picked?.kind === 'settlement' ? town : picked?.kind === 'harbor' ? port : picked?.kind === 'ship' ? game.dock(picked.id) : null; if (place?.player === game.s.current) island = place.island;
  refresh();
}
/** Islands of which player p has seen something. */
const sighted = (p = game.s.current) => { const on = new Set(); game.maps[p].forEach((v, i) => { if (v && game.map.terrain[i]) on.add(game.map.island[i]); }); return on; };
/** News wait until it is the turn of the player they are for: what happens elsewhere is nobody else's business. */
const tell = (p, topic, text, ...cells) => { if (p != null) (news[p] ??= []).push([topic, text, cells, ...(net.on ? [Math.random().toString(36).slice(2)] : [])]); }; // topic: see TOPICS in notes.js; cells: where it happened
const tellWho = (sees, topic, text, cells) => { for (const p of game.s.players.keys()) { const sight = net.on ? game.sight(p) : game.sightLater(p); if (!sees(sight, p)) continue; const at = cells.find((c) => sight[c]); tell(p, topic, text, ...(at == null ? [] : [at])); } }; // (only about what lies in no fog when the player reads it: over WiFi that is at once, at one computer when their turn begins. Each is led to the first of the cells that they see)
function readNews() { const p = game.s.current; for (const t of news[p] ?? []) if (!mailSeen.has(t[3])) { notes.add(...(Array.isArray(t) ? t.slice(0, 3) : ['news', t])); if (net.on) mailSeen.add(t[3]); } if (!net.on || (net.acting && !net.helping)) news[p] = []; } // (over WiFi news arrive at once, and stay in the game until their reader has seen them)
/** The middle of what a player knows of an island. */
function middleOf(i, seen = game.seen) { const { grid, island, terrain } = game.map, on = []; seen.forEach((v, c) => { if (v && terrain[c] && island[c] === i) on.push(c); }); const x = on.reduce((k, c) => k + grid.centerX(c), 0) / on.length, z = on.reduce((k, c) => k + grid.centerZ(c), 0) / on.length, far = (c) => Math.hypot(grid.centerX(c) - x, grid.centerZ(c) - z); return on.reduce((a, b) => (far(b) < far(a) ? b : a)); }
/** Glides to a cell and keeps the zoom and the angle, only from far away it comes closer. A town menu that is open doesn't cover the place. */
let gliding = 0;
function goTo(cell) {
  if (busy) return; const { rig } = engine, { goal, _tween: way } = rig, g = game.map.grid, zoom = way ? way.toZoom : rig.targetZoom, dist = (z) => rig.minDist * (rig.maxDist / rig.minDist) ** z;
  rig.turnTo(way ? way.toAz : rig.targetAzimuth, 0.9, dist(zoom) > FAR ? Math.log(NEAR / rig.minDist) / Math.log(rig.maxDist / rig.minDist) : zoom, { x: g.centerX(cell), z: g.centerZ(cell), tilt: way ? way.toTilt : rig.targetTilt });
  const mine = ++gliding; setTimeout(() => { if (mine === gliding && !busy && !rig._tween && docked != null && !$('picked').hidden && Math.hypot(goal.x - g.centerX(cell), goal.z - g.centerZ(cell)) < 0.05) uncoverTown({ cell }); }, 1300);
}
const FAR = 8, NEAR = 4; // how far the camera may be from the place of a message, and where it goes when it is farther
/** Players share one computer: the map stays covered until the next player is there. */
function handOver(p) {
  if (alone()) { $('toasts').innerHTML = ''; notes.clear(); tip(null, null); hear(p); return Promise.resolve(() => {}); }
  return new Promise((ok) => {
    view.newTurn?.(false); const d = $('turn'); $('toasts').innerHTML = ''; notes.clear(); tip(null, null); d.style.setProperty('--who', COLORS[p]); d.querySelector('h2').textContent = `${NAMES[p]}, it's your turn`; d.hidden = false; hear(); const b = d.querySelector('button'); b.focus();
    b.onclick = () => { b.onclick = null; b.blur(); ok(() => { d.hidden = true; hear(p); }); };
  });
}
async function endTurn() {
  if (busy) return;
  if (game.endTurnBlocker()) return; if (net.on) return endNetTurn(); keepView();
  const before = game.s.current, next = game.next, setup = game.s.phase === 'setup'; busy = true; picked = null; tool = null; lock(true); pieces.spots([]); pieces.ring(null); pieces.circle(null); preview(null);
  notes.clear(); const uncover = next === before ? null : await handOver(next);
  told[before] = [...sighted(before)]; // (what riders and ships find when they go on is news for the next turn)
  view.settle(); if (uncover) { view.setLens?.(null); pieces.grid(null); gridKey = null; pieces.draw(game, COLORS, next); minimap.draw(game, next); } // first as it was, but through the eyes of the next player
  announce(); const e = game.endTurn(), now = game.s.current, seen = game.seen, sight = game.sight(); view.setSeason?.(game.calendar); collect(e); save();
  backToView(); // right away, so that the next player sees what happens on their land
  const moves = [...e.moves, ...e.arrivals]; // the next player's riders and ships go on, and then their workers
  document.documentElement.style.setProperty('--pc', COLORS[now]); $('hint').innerHTML = `<b>${NAMES[now]}</b>'s turn begins …`; $('picked').hidden = true; island = 0; drawGoods(now); drawScores(); drawPicked(now); uncover?.(); view.newTurn?.(); await new Promise((r) => setTimeout(r, views[now] ? 900 : 0));
  const raids = e.raids.filter((x) => { const q = game.pirate(x.pirate); return x.player === now || (q && sight[q.cell]); }), sunk = e.sunk.filter((x) => x.player === now || sight[x.cell]);
  if (!setup && moves.length) { try { const walk = view.playMoves(moves, 'ship'); if (raids.length || sunk.length) await walk; } catch (err) { console.error(err); } } // everybody walks slowly while the player can already play; only a fight waits until the ships are there
  if (raids.length) { // pirates sail up to a ship and fire
    try { pieces.pirates(game); await new Promise((r) => setTimeout(r, 1800)); for (const x of raids) await view.attack?.(x.pirate, x.id); } catch (err) { console.error(err); }
  }
  if (sunk.length) { // the tornados move on and take the ships on their way
    try { pieces.tornados(game); await new Promise((r) => setTimeout(r, 1000)); await Promise.all(sunk.map((x) => view.sinkShip?.(x.id))); } catch (err) { console.error(err); }
  }
  busy = false; lock(false); setTool(null); greet(setup || (e.weather?.kind === 'gale' && game.weatherSeen(e.weather))); save();
}
/** Tells the player about islands that came into sight. */
function newLands() {
  const p = game.s.current, now = [...sighted()]; if (told[p]) for (const i of now) if (!told[p].includes(i)) notes.add('land', `Land in sight: ${nameOf(i)}!${landText(i)}${shareText(i)}`, [middleOf(i)]);
  told[p] = now;
}
/** Before a turn ends: rivals hear of riders who got to the gate of a town in it, and stay there. */
function announce() {
  for (const x of game.s.riders) { const t = x.player === game.s.current && x.warned === game.tick ? game.gate(x) : null; if (t) tell(t.player, 'rider', `${NAMES[x.player]}'s rider has reached your ${t.kind} ${t.name}${game.settlementsOf(t.player).length < 2 ? '. It is your last town, so it can\'t be turned.' : ` and wants to turn it! Click the ${t.kind} to see its defense.`}`, t.cell); }
}
/** News of riders and ships that had to stop on their way. */
function meet(moves) {
  for (const m of moves) if (m.blocked && game.rider(m.id)) tell(game.rider(m.id).player, 'scout', 'Your rider had to stop, because water blocks the way.', game.rider(m.id).cell); else if (m.blocked) tell(game.ship(m.id)?.player, 'ship', `A ship had to stop, because ${game.winter ? 'ice' : 'land'} blocks its way.`, game.ship(m.id)?.cell);
}
/** What a player hears at the start of their turn: what is going on right now, and the news since their last one. */
function greet(quiet = game.s.phase === 'setup') {
  const p = game.s.current;
  if (!quiet) { const o = game.warnings(), at = [...game.shipsOf(p).map((x) => x.cell), ...game.workersOf(p).filter((w) => game.atSea(w)).map((w) => w.ground)].filter((c) => inDanger(c, p)), mine = at.length > 0; if (o.waves.length) notes.add('lighthouse', `Your lighthouse warns: high waves are coming!${mine ? ' Bring your ships and boats to safety.' : ''}`, mine ? at : o.waves.flatMap((v) => [v.cell, ...v.sea].find((c) => game.seen[c]) ?? [])); else if (mine) notes.add('lighthouse', 'Your lighthouse warns: a tornado is heading for one of your ships or boats!', at); }
  if (!quiet && game.calendar.season === WINTER - 1 && game.calendar.left < FREEZE_WARNING) { const out = [...game.shipsOf(p).filter((x) => !game.dock(x.id) && !game.isDeep(x.cell)).map((x) => x.cell), ...game.workersOf(p).filter((w) => game.atSea(w) && !inLake(game.map, w.ground)).map((w) => w.ground)]; notes.add('ice', `The water near the land begins to freeze ${game.calendar.left ? `in ${game.calendar.left + 1} rounds` : 'next round'}!${out.length ? ` ${out.length === 1 ? 'One ship or boat' : `${out.length} ships and boats`} of yours would get stuck and sink in spring. Bring ships into a harbor or out to the deep sea, and ring the bell for fishing boats.` : ''}`, out); }
  if (!quiet && game.calendar.season === WINTER - 1 && [SEASON_ROUNDS - 1, 1].includes(game.calendar.left)) for (const x of game.winterWood(p)) if (x.wait <= SEASON_ROUNDS && x.have < x.need) notes.add('cold', `Winter begins in ${plural(game.calendar.left + 1, 'turn')}. Your people ${here(x.island)} will need about ${Math.ceil(x.need)}${good('firewood')} until spring, and you have ${x.have}. Firewood makers turn wood into firewood, also in winter.`);
  if (game.s.phase === 'main' && game.s.round === 1) notes.add('scout', fogNews());
  newLands(); const news0 = news[p]; readNews(); // (what was new just now needs no reminder)
  const dry = game.workersOf(p).filter((w) => w.working && !w.paused && w.area != null && game.fullYield(w) < 0.5).map((w) => w.cell), short = dry.length; if (short) notes.add('wood', short === 1 ? 'A woodcutter finds little wood. Move the circle, or pause the work.' : `${short} woodcutters find little wood. Move their circles, or pause the work.`, dry);
  if (!quiet && game.winter) { const out = [...game.shipsOf(p).filter((x) => !game.dock(x.id)).map((x) => x.cell), ...game.workersOf(p).filter((w) => game.atSea(w)).map((w) => w.ground)].filter((c) => game.freezing(c)); if (out.length) notes.add('ice', `The ice grows: next round it reaches ${out.length === 1 ? 'one ship or boat' : `${out.length} ships and boats`} of yours. Sail ships out to the deep sea, and move the circles of fishing boats farther out.`, out); }
  const few = game.workersOf(p).filter((w) => w.working && !w.paused && !w.boat && w.trade === 'fish' && game.usualYield(w) < 0.4 && !game.weatherAt(w.ground)).map((w) => w.cell); if (few.length) notes.add('fish', 'The fish are running out. Move the circle of a fisher, or pause the work.', few);
  const huts = game.workersOf(p).filter((w) => w.working && w.trade === 'fish' && w.boat < 0).map((w) => w.cell), lost = huts.length; if (lost && !(news0 ?? []).some((t) => /fishing boats/.test(t[1]))) notes.add('boat', lost === 1 ? 'A fisher still waits for a new boat. Click the fishing house to rebuild it.' : `${lost} fishers still wait for new boats. Click their fishing houses to rebuild them.`, huts);
}
/** Turns what happened at the end of a turn into news for those it concerns. */
function collect(e) {
  const now = game.s.current, fed = (m) => m.missing.every((r) => r === 'firewood');
  for (const x of e.raids) if (x.hp) tell(x.player, 'pirates', `Pirates attacked your ship: ${x.hp}% health left.${Object.keys(x.lost).length ? ` They stole ${price(x.lost)}.` : ''}`, game.ship(x.id)?.cell);
  for (const x of e.turned) { const t = game.settlement(x.town); tell(x.from, 'rider', `${NAMES[t.player]}'s riders turned your ${t.kind} ${t.name}. It now belongs to ${NAMES[t.player]}, with its people and the land around it.`, t.cell); }
  for (const m of e.meals) { const t = game.settlement(m.town), gone = m.missing.filter((r) => r !== 'firewood').map((r) => RESOURCE_INFO[r].label.toLowerCase()); if (gone.length) tell(now, 'hunger', `There was not enough ${gone.join(' and ')} for ${t.name}. The people got what was there.`, t.cell); }
  for (const m of e.meals) if (fed(m) && m.mood.food >= 0 && m.mood.luxury.sum < 0) tell(now, 'hunger', `The people of ${game.settlement(m.town).name} miss ${m.mood.luxury.rows.filter((x) => x.n).map((x) => RESOURCE_INFO[x.good].label.toLowerCase()).join(' and ')} and are less happy. Click the city to give them some.`, game.settlement(m.town).cell);
  for (const m of e.meals) if (fed(m) && m.mood.food < 0) tell(now, 'hunger', `The people of ${game.settlement(m.town).name} are hungry: the food feeds ${Math.floor(m.mood.fed)} of ${m.mood.need}. Click the town to give more.`, game.settlement(m.town).cell);
  for (const m of e.meals) if (m.mood.warmth.n < 0) { const t = game.settlement(m.town), { given, want } = m.mood.warmth; tell(now, 'cold', `The people of ${t.name} are cold: ${given ? `they got only ${given} of the ${want} firewood they need` : `they need ${want} firewood per turn and got none`}. A firewood maker turns wood into firewood.`, t.cell); }
  for (const x of e.left) { const t = game.settlement(x.town); tell(x.player, 'leave', `${x.job ? `A ${TRADES[x.job]}` : 'A worker'} has left ${t.name}, because the people there were very unhappy for ${LEAVE_AFTER} turns. ${game.gloomy(t) ? `If nothing changes, the next one leaves in ${LEAVE_AFTER} turns.` : 'The others are a little happier now.'}`, t.cell); }
  meet(e.moves); if (e.season) seasonNews(e.season);
  for (const h of e.harbors) tell(h.player, 'harbor', 'Your harbor is finished and claims the waters around it.', h.cell);
  for (const h of e.lighthouses) tell(h.player, 'lighthouse', 'Your lighthouse is finished and watches the sea.', h.cell);
  for (const m of e.merchants.coming) tell(game.harbor(m.harbor).player, 'merchant', `A merchant ship is heading for your harbor. It offers ${offer(m)}.`, game.harbor(m.harbor).cell);
  for (const m of e.merchants.landed) tell(game.harbor(m.harbor).player, 'merchant', `The merchant ship is at your harbor and stays for ${plural(m.stay, 'round')}.`, game.harbor(m.harbor).cell);
  for (const m of e.merchants.iced) tell(game.harbor(m.harbor).player, 'merchant', `The merchant ship at your harbor is frozen in and stays until spring.${m.deals ? ' You can still trade with it.' : ''}`, game.harbor(m.harbor).cell);
  for (const x of e.sunk) {
    if (x.by === 'ice') continue; // (told with the season)
    if (x.player == null) { tellWho((seen) => seen[x.cell], 'tornado', 'A tornado sank the merchant ship.', [x.cell]); continue; }
    if (x.boat) { tell(x.player, x.by === 'waves' ? 'gale' : 'tornado', `${x.by === 'waves' ? 'High waves' : 'A tornado'} sank one of your fishing boats. The fisher is safe. Click the fishing house to rebuild the boat.`, game.worker(x.id)?.cell); continue; }
    const on = RESOURCES.filter((r) => x.cargo[r]), by = { waves: 'High waves', deep: 'The deep sea', pirates: 'Pirates' }[x.by] ?? 'A tornado', load = on.length ? ` with ${on.map((r) => `${x.cargo[r]}${good(r)}`).join(' ')}` : '';
    tellWho((seen, p) => p === x.player || seen[x.cell], { waves: 'gale', deep: 'ship', pirates: 'pirates' }[x.by] ?? 'tornado', `${by} sank ${NAMES[x.player]}'s ship${load}.`, [x.cell]);
  }
  { const lost = Object.entries(e.lost); for (const [i, l] of lost) tell(now, 'storage', `Your storage${lost.length > 1 || +i ? ` (${storeName(+i)})` : ''} is full: ${price(l)} spoiled.`, ...game.settlementsOf(now).filter((t) => game.store(t.island) === game.store(+i)).map((t) => t.cell)); }
  for (const f of e.fires) if (f.n) tell(f.player, 'fire', `The fire reaches a woodcutter. You lose ${f.n}${good('wood')}.`, f.cell);
  for (const x of e.battered) { if (!x.hp) continue; if (x.by === 'deep') { if (x.hp <= 30) tell(x.player, 'ship', `Your ship is worn out from the deep sea: ${x.hp}% health left. It needs a harbor.`, x.cell); continue; } const l = Object.entries(x.lost); tell(x.player, x.by === 'waves' ? 'gale' : 'tornado', `${x.by === 'waves' ? 'High waves hit' : 'A tornado hit'} your ship: ${x.hp}% health left.${l.length ? ` ${l.map(([r, n]) => `${n}${good(r)}`).join(' ')} went overboard.` : ''}`, x.cell); }
  for (const p of NAMES.keys()) { const hit = e.damaged.filter((x) => x.player === p); if (hit.length) tell(p, 'damage', `Your ${[...new Set(hit.map((x) => (x.kind === 'building' ? BUILDINGS[game.building(x.id).kind].name : x.kind !== 'worker' ? x.kind : `${TRADES[game.goodOf(game.worker(x.id))]}'s workshop`)))].join(' and ')} ${hit.length > 1 ? 'are' : 'is'} damaged. Click it to repair it.`, ...hit.map((x) => { const y = game.thing(x.kind, x.id); return y?.cell ?? y?.cells?.[0]; })); }
  if (e.weather) {
    const w = e.weather, at = w.sea ?? [...game.patch(w)];
    tellWho((seen) => at.some((c) => seen[c]), w.kind, `${WEATHER_TEXT[w.kind][0]} for ${plural(roundsLeft(w), 'round')}. ${WEATHER_TEXT[w.kind][2]}`, [w.cell, ...at]);
    for (const l of w.losses) { const what = [l.n && `${l.n}${good(l.res)}`, l.died && 'a miner'].filter(Boolean).join(' and '); if (what) tell(l.player, w.kind, `You lose ${what}.`, l.cell); }
  }
}

/** What the change of the season has done. */
function seasonNews(c) {
  const name = SEASONS[c.to], text = ['Spring is here. The ice is gone, and the snow in the mountains melts: rivers can flood.', 'Summer is here. The heat is hard on fields and pastures.', 'Fall is here. Expect storms, and fill your storage: little corn grows in winter, and your people will need firewood.', 'Winter is here. Corn grows only on low land without snow. The water freezes from the shore outward, a little farther every round. You can walk on the ice.'][c.to] + (c.to === WINTER && game.s.round >= game.s.firewoodFrom ? ' Your people need firewood in every turn until spring.' : '');
  for (const p of NAMES.keys()) {
    const of = (list, test) => list.filter((x) => x.player === p && test(x)).map((x) => x.cell), say = (cells, one, many) => { if (cells.length) tell(p, 'ice', cells.length === 1 ? one : many(cells.length), ...cells); };
    if (c.from !== c.to) tell(p, name, text); // (else only the ice has grown or shrunk)
    say(of(c.stuck, (x) => !x.boat), 'Your ship is stuck in the ice. It will sink when the ice there melts.', (n) => `${n} of your ships are stuck in the ice. They will sink when the ice there melts.`);
    say(of(c.stuck, (x) => x.boat), 'A fishing boat is stuck in the ice and will sink when it melts. The fisher now fishes through a hole in the ice.', (n) => `${n} fishing boats are stuck in the ice and will sink when it melts. The fishers now fish through holes in the ice.`);
    say(of(c.sunk, (x) => !x.boat), 'The ice has crushed your ship. It sank with everything on board.', (n) => `The ice has crushed ${n} of your ships. They sank with everything on board.`);
    say(of(c.sunk, (x) => x.boat), 'The ice has crushed a fishing boat. Click the fishing house to rebuild it.', (n) => `The ice has crushed ${n} fishing boats. Click the fishing houses to rebuild them.`);
    say(of(c.ashore, () => true), 'The ice broke, and one of your people had to hurry to the nearest shore.', (n) => `The ice broke, and ${n} of your people had to hurry to the nearest shore.`);
  }
  for (const m of c.gone) tell(game.harbor(m.harbor).player, 'merchant', 'The merchant ship on its way to you has turned around, because the harbors freeze.', game.harbor(m.harbor).cell);
}

// ---------- drawing the buttons ----------
/** The minimap lies above the lens panel. If the panels leave too little room for it there, it makes way. */
function placeMinimap() {
  const top = $('left').getBoundingClientRect().bottom + 10, end = $('lens').getBoundingClientRect().top - 10, size = Math.min(200, end - top), m = $('minimap');
  m.style.visibility = size < 110 ? 'hidden' : ''; m.style.width = m.style.height = `${size}px`; m.style.top = `${end - size}px`;
}
{ const watch = new ResizeObserver(() => { if (game) placeMinimap(); }); for (const k of ['left', 'lens', 'hud']) watch.observe($(k)); const room = new ResizeObserver(() => { for (const k of ['goods', 'scores', 'picked', 'left']) document.documentElement.style.setProperty(`--${k}`, `${$(k).offsetHeight}px`); }); room.observe($('goods')); room.observe($('scores')); room.observe($('picked')); room.observe($('left')); /* the menus below them keep clear */ addEventListener('resize', () => { if (game) placeMinimap(); }); }
/** The outer squares of an area. */
const rim = (area) => { const nb = [], { grid } = game.map; return area.size < 2 ? [] : [...area].filter((c) => grid.neighbours(c, nb).some((i) => !area.has(i))); };
function refresh() {
  if (!game) return;
  minimap.draw(game);
  if (game.s.phase === 'main' && ((tool === 'pave' && !game.canPave(undefined, island)) || (tool === 'road' && !game.canRoad(undefined, island)) || (tool === 'town' && !game.canTown(undefined, island)) || (SITES[tool] && !SITES[tool].can()))) tool = null; // the goods were spent on something else
  const { s } = game, p = s.current, over = s.winner != null;
  document.documentElement.style.setProperty('--pc', COLORS[over ? s.winner : p]);
  pieces.draw(game, COLORS); hear(); preview(null); pieces.road([]); last = -1; hover.spot = null; hover.doze = null; tip(null, null);
  spots = over || !net.acting ? null : findSpots(); pieces.spots(tool?.worker && spots ? [...spots] : []); // (towns and roads show a preview under the mouse instead)
  if (tool?.refinery) { hover.home = null; if (tool.refinery.good === 'story') pieces.spots(sites.flatMap((h) => h.cells)); else showSite(sites[0]); }
  if (tool?.field) showField(); else pieces.field(null);
  if (tool?.ship || (tool?.rider && !tool.turn)) pieces.spots(rim(game.within(tool.ship ?? tool.rider)));
  { const w = tool?.area ? game.worker(tool.area) : !tool && picked?.kind === 'worker' ? game.worker(picked.id) : null; pieces.circle(w?.working && areaOf(w) != null ? { cell: areaOf(w), r: CIRCLE, ok: true, player: w.player } : null); }
  for (const part of [() => drawGoods(p), drawScores, () => drawBar(p, over), () => drawPicked(p), drawLens]) try { part(); } catch (err) { console.error(err); } // (trouble in one panel must not leave old buttons in another)
  $('hint').innerHTML = hint(over); setTimeout(celebrate, 400); // (first the last move is seen, and other pop-ups are answered)
}
const spent = (x) => (x.used ?? 0) > 0.95; // has gone as far as possible in this turn
const reachHint = (x) => (spent(x) ? 'It has gone as far as it can in this turn, so it sets off next turn.' : 'It gets as far as the dots in this turn, and goes on next turn.');
const wayLeft = (x, turns) => `goes on next turn, ${plural(Math.max(1, (turns ?? 2) - 1), 'more turn')} to go`;
/** Forgets the rest of the way of a rider or ship. */
function haltButton(x) { const b = button('Cancel movement', game.active, () => { done(game.halt(x.id)); refresh(); }); b.title = 'It stays where it is and forgets the rest of its way'; return b; }
/** How a player has won, after their name. */
const winText = (p) => { const c = game.conquest(p); return game.victory(p) === 'towns' ? `wins with ${c.taken} of the ${c.all} towns that others founded` : `wins with ${plural(game.points(p), 'point')}`; };
let cheered = null; // the winner whose pop-up was shown already
/** Somebody has won: says so once, and lets everybody play on. */
function celebrate() {
  const w = game?.s.winner; if (w == null) { cheered = null; return; } if (cheered === w || busy || !$('turn').hidden || document.querySelector('dialog[open]')) return; cheered = w; if (net.on) return netWon(w);
  ask(`${NAMES[w]} wins!`, `${NAMES[w]} ${winText(w)}. You can continue this game, with everything as it is.`, [['Continue the game', playOn], ['New game', () => location.reload()]]);
}
function playOn() { if (net.acting && game.playOn()) { cheered = null; save(); setTool(null); } }
function hint(over) {
  const { s } = game, who = `<b>${NAMES[over ? s.winner : s.current]}</b>`;
  if (over) return `${who} ${winText(s.winner)}!`;
  if (!net.acting) return `${s.phase === 'setup' ? '' : `Round ${s.round} · `}<b>${NAMES[net.turn]}</b>${net.here(net.turn) ? "'s turn" : ' is away'}`;
  if (tool === 'town') return `${who}: choose a place for your ${s.phase === 'setup' ? 'starting ' : ''}town.`;
  if (SITES[tool]) return `${who}: choose a place on your shore for the ${tool}.`;
  if (tool === 'doze') return `${who}: click what to remove. Half its price comes back.`;
  if (tool === 'pave') return `${who}: click a place on your road. It is paved from there to town.`;
  if (tool === 'road') return `${who}: click where the road should go.${s.phase === 'setup' ? ` (${s.setupRoads + 1} of ${SETUP_ROADS})` : ''}`;
  if (tool?.field) return `${who}: click corner after corner around the ${fieldName(game.worker(tool.field))}, up to ${FIELD_MAX} squares. The first corner closes it.`;
  if (tool?.area) return `${who}: ${game.worker(tool.area).trade === 'fish' ? 'click where the boat should fish. The further from the house, the less fish.' : 'click where the woodcutter should work. The further from the hut, the less wood.'}`;
  if (tool?.refinery) return `${who}: choose ${tool.refinery.good === 'story' ? 'the home that gets another story' : `where the ${tool.refinery.good === 'home' ? 'new home stands' : `town grows for the ${shopName(tool.refinery.good)}`}`}.`;
  if (tool?.worker && trade === 'fish') return `${who}: choose a glowing spot on the shore. The boat fishes in your waters, or in a lake.`;
  if (tool?.worker) return `${who}: choose a trade or a glowing spot beside your roads.`;
  if (tool?.ship) return `${who}: click where the ship should sail. ${reachHint(game.ship(tool.ship))}`;
  if (tool?.rider && !tool.turn) return `${who}: click where the rider should go, on land or into the fog. ${reachHint(game.rider(tool.rider))}`;
  if (tool?.rider) return `${who}: click a rival's town to turn it, or a workshop to win over the worker.`;
  if (s.phase === 'setup') return `${who}: all set. End your turn.`;
  const n = game.idle().length;
  return `Round ${s.round} · ${who}'s turn${n ? ` · ${plural(n, 'free worker')}` : ''}`;
}
/** Happiness as a bar from HAPPY_LEAST to HAPPY_MOST: red to the left of the middle, green to the right, with a mark for every point. */
function happyBar(n) {
  const at = (k) => (100 * (k - HAPPY_LEAST)) / (HAPPY_MOST - HAPPY_LEAST), marks = []; for (let k = 1; k < HAPPY_MOST; k++) { marks.push(k); if (-k > HAPPY_LEAST) marks.push(-k); }
  const part = (a, b, cls) => (a === b ? '' : `<i class="${cls}" style="left:${at(Math.min(a, b))}%;width:${at(Math.max(a, b)) - at(Math.min(a, b))}%"></i>`);
  return `<div class="happy" title="Every point of happiness adds ${LOYAL_SWING}% offense and defense and ${EFFICIENCY}% efficiency. Every point below 0 takes ${LOYAL_SWING}% and ${EFFICIENCY_SAD}% away">${part(0, n, n < 0 ? 'sad' : 'glad')}${marks.map((k) => `<u style="left:${at(k)}%"></u>`).join('')}<u class="zero" style="left:${at(0)}%"></u></div><div class="ends"><span>−</span><span style="left:${at(0)}%">0</span><span>+</span></div>`;
}
const percent = (n) => `<b class="${n > 0 ? 'rise' : n < 0 ? 'lack' : ''}">${signed(n)}%</b>`; // how much more or less than usual
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
/** Loyalty and happiness of a town: how it feels, what it is given every turn, and who wants to turn it. Returns the parts for the menu; the sliders have their own heading. */
function moodBox(t, mine, brief) {
  const box = document.createElement('div'), add = (html, cls = '', tag = 'p') => { const e = document.createElement(tag); e.innerHTML = html; if (cls) e.className = cls; into.append(e); return e; }; let into = box; box.className = 'loyal';
  const head = add('', 'feel', 'div'), follow = [], show = (happy) => { const now = { ...t, happy }; brief.textContent = signed(happy); head.innerHTML = happyBar(happy); for (const f of follow) f(now); }; // everything here follows the sliders at once
  const side = (what, name, title, first = []) => { const e = add('<span></span>', 'line', 'div'), draw = (t) => { const parts = [...first, ...builtRows(game, t, what).filter((x) => x.n).map((x) => { const n = x.count - x.damaged; return `<span class="from" title="From ${plural(n, BUILDINGS[x.building].name).replace(/^1 /, 'the ')}">+${x.n}<i class="i pic">${picture(x.building, t.player)}</i></span>`; }), `<span class="from" title="From happiness, ${LOYAL_SWING}% for every point">${signed(swing(t))}%<i class="i">${faceIcon(t.happy)}</i></span>`]; e.firstChild.innerHTML = `${SIDES[what]} ${name} <b>${game[what](t)}</b> <small>= ${first.length ? parts.join(' ') : parts.join(' ').replace('>+', '>')}</small>`; }; follow.push(draw); e.title = title; return e; };
  const loyal = side('offense', 'Offense', alone() ? 'It makes your ships stronger in fights with pirates' : 'What riders from here bring to win over a rival town. It also pushes borders and makes ships stronger', [`${t.crystals}${good('crystal')}`]); side('defense', 'Defense', `Every town has ${DEFENSE_BASE} by itself. ${alone() ? 'It protects against rivals, and you play without any' : `What rivals have to beat to turn this ${t.kind}, win over its workers or push its border${t.kind === 'city' ? '. Against turning, a city counts double' : ''}`}`, [`<span class="from" title="Every town has this by itself">${DEFENSE_BASE}</span>`]);
  const ride = add('', 'why'); ride.title = 'Riders and ships use the lower happiness of the start of your turn and now'; follow.push((t) => { const n = game.strike(t); ride.hidden = n === game.offense(t); ride.innerHTML = `This turn your riders bring only <b>${n}</b>, because the people were less happy when your turn began.`; });
  const effort = add('', 'line', 'div'); follow.push((t) => { effort.innerHTML = `<span>Efficiency adjustment ${percent(game.spirit(t))}</span>`; }); effort.title = `${EFFICIENCY}% more for every point of happiness, and ${EFFICIENCY_SAD}% less for every point below 0, down to ${signed(EFFICIENCY_LEAST)}%. It counts for everybody who lives here, wherever they work`;
  const flee = add('', 'lack'); flee.title = `At a happiness of ${signed(LEAVE_AT)} or less, one worker leaves every ${LEAVE_AFTER} turns, and nobody moves in. The last one always stays`; follow.push((t) => { const left = LEAVE_AFTER - (t.sad ?? 0); flee.hidden = !mine || !game.gloomy(t) || game.residents(t) < 2; flee.textContent = `So unhappy that somebody will leave ${left > 1 ? `in ${left} turns` : 'at the start of your next turn'}!`; });
  if (!mine || !game.active) { show(t.happy); return [box]; }
  loyal.append(Object.assign(button(`Give ${bill({ crystal: 1 }, game.stock(t.player, t.island))}`, game.stock(t.player, t.island).crystal > 0, () => { done(game.giveCrystal(t.id)); refresh(); }), { title: 'Adds 1 offense for good. Unlike happiness, it stays whatever happens' }));
  add(`Your riders bring the offense. Rivals have to beat the defense. Happiness is how people feel right now. Every point makes offense and defense ${LOYAL_SWING}% stronger, or weaker below 0, and the people who live here ${EFFICIENCY}% more efficient, or ${EFFICIENCY_SAD}% less below 0.`, 'why');
  const at = game.store(t.island), store = game.storeBudget(t.player, at), extra = { [at]: store.before }, wish = { ...t.gift }; const food = into = document.createElement('div'), head2 = document.createElement('p'); food.className = 'loyal'; head2.className = 'topic'; head2.innerHTML = 'Happiness sliders <small>per turn</small>'; const wanted = game.wants(t);
  const there = game.giftPlan(t.player, extra, { [t.id]: Object.fromEntries(wanted.map((r) => [r, giftMost(r)])) }).find((x) => x.town === t.id).offer; // the most this town could get next turn
  /** { food: for how many turns there is enough of it for this town, if as much comes in every turn as next turn }, without those that never run out */
  const lasts = () => {
    const out = {}, foods = wanted; let left = store.now;
    for (let turn = 0; turn < 200; turn++) {
      const have = Object.fromEntries(foods.map((r) => [r, left[r] + store.before[r] + (turn ? store.lost[r] ?? 0 : 0)])), plan = game.giftPlan(t.player, { [at]: Object.fromEntries(foods.map((r) => [r, have[r] - store.now[r]])) }, { [t.id]: wish });
      for (const r of plan.find((x) => x.town === t.id).missing) out[r] ??= turn;
      const rest = Object.fromEntries(foods.map((r) => [r, have[r] - plan.reduce((k, x) => k + (x.island === at ? x.goods[r] ?? 0 : 0), 0)])); if (turn && foods.every((r) => rest[r] >= left[r])) break; left = rest;
    }
    return out;
  };
  const people = game.residents(t), least = Math.min(giftMost('bread'), Math.ceil((people * BREAD_SHARE) / FEEDS.bread / GIFT_STEP - 1e-9) * GIFT_STEP); // the bread it takes at least, which a line on the slider shows
  const cold = game.needsFirewood(), burn = Math.ceil(game.burns(t) / GIFT_STEP - 1e-9) * GIFT_STEP, wood = game.winterWood().find((x) => x.island === at), marks = { bread: least, firewood: burn }; // the same for firewood in winter
  const rows = wanted.map((r) => {
    const e = add(`${good(r)}<span>${RESOURCE_INFO[r].label}</span><span class="range">${marks[r] ? `<i class="least" style="left:calc(8px + ${marks[r] / giftMost(r)} * (100% - 16px))"></i>` : ''}<input type="range" min="0" max="${giftMost(r)}" step="${GIFT_STEP}" value="${wish[r] ??= 0}" data-gift="${r}" aria-label="${RESOURCE_INFO[r].label} per turn"></span><b></b><small></small>`, 'slide', 'label'), input = e.querySelector('input');
    input.oninput = () => { wish[r] = +input.value; look(); };
    input.onchange = () => { if (done(game.setGift(t.id, r, +input.value))) { refresh(); $('picked').querySelector(`[data-gift="${r}"]`)?.focus({ preventScroll: true }); } };
    return [r, e];
  }), sumUp = add('', 'sum');
  /** The slider for firewood: people never take more than they burn, and nothing before winter. */
  const warm = (e, n, over, none, turns) => {
    const enough = turns >= wood.turns; if (!cold) e.classList.remove('gone'); e.querySelector('small').textContent = !cold ? 'in winter' : none ? 'none left' : over ? `only ${n}` : enough ? `takes ${n}` : `for ${plural(turns, 'turn')}`;
    e.title = warmTip({ snow: game.inSnow(t), people, burn, turns: wood.turns, cold, low: cold && wish.firewood < burn, all: wood.turn > burn ? wood.need : null, have: wood.have, where: here(at) });
  };
  const look = () => { // what the sliders mean, also while they are moved
    const plan = game.giftPlan(t.player, extra, { [t.id]: wish }).find((x) => x.town === t.id), m = game.mood(t, plan.goods), given = plan.goods, turnsOf = lasts(); show(m.happy);
    const side = Object.keys(FEEDS).filter((r) => r !== 'bread' && given[r]).reduce((k, r) => k + FEEDS[r] * given[r], 0), dry = !m.bread && side >= m.need * (1 - BREAD_SHARE); // dry: only more bread can feed more people
    const rule = `${wish.bread < least ? 'This is too little bread. ' : ''}${least ? `Your ${plural(people, 'worker')} need${people === 1 ? 's' : ''} at least ${least} bread per turn, where the line is. ` : ''}Half of the people have to be fed with bread, and 1 bread feeds ${FEEDS.bread}. Cheese and fish can feed only the other half. `;
    for (const [r, e] of rows) { // gray: not even the storage and what comes in are enough for the next turn
      const name = RESOURCE_INFO[r].label.toLowerCase(), n = given[r] ?? 0, over = plan.missing.includes(r), none = !there[r], turns = over ? Infinity : turnsOf[r] ?? Infinity, less = n < (plan.offer[r] ?? 0); e.classList.toggle('gone', over || none); e.querySelector('.least')?.classList.toggle('short', r === 'bread' ? wish.bread < least : cold && wish.firewood < burn); e.querySelector('b').textContent = wish[r]; if (r === 'firewood') { warm(e, n, over, none, turns); continue; } e.querySelector('small').textContent = none ? 'none left' : over ? `only ${plan.offer[r] ?? 0}` : less ? `takes ${n}` : turns < Infinity ? `for ${plural(turns, 'turn')}` : r in FEEDS ? `1 feeds ${FEEDS[r]}` : `1 for ${1 / LUXURY[r]}`;
      e.title = `${less ? `The people take ${n ? `only ${n}` : 'no'} ${name}, because more changes nothing${dry && r !== 'bread' && r in FEEDS ? ` without ${given.bread ? 'more ' : ''}bread` : ''}. The rest stays in storage. ` : ''}${r === 'bread' ? rule : ''}${none ? `There is no ${name} for this ${t.kind} next turn. You can still set how much it should get as soon as there is some. ` : over ? `You ask for ${wish[r]}, but there is only ${plan.offer[r] ?? 0} ${name} for this ${t.kind} next turn, with the storage and all that comes in. ` : turns < Infinity && n ? `Enough for ${plural(turns, 'turn')}. Your towns use more ${name} than what comes in, and the rest is taken from the storage until that is empty. ` : ''}Up to this much ${name} goes to the town every turn, until you change it. ${r === 'bread' ? '' : r in FEEDS ? `Each piece feeds ${FEEDS[r]} workers, half a piece ${FEEDS[r] / 2}. At least half of the food has to be bread.` : `People in a city want 1 ${name} for every ${1 / LUXURY[r]} workers. Without any, the city is ${LUXURY_LACK} point less happy. Nobody goes hungry.`}`;
    }
    sumUp.innerHTML = `<div class="facts">${feelings({ rows: moodRows(game, t, m), sum: m.sum, now: m.happy }, given, good)}</div>`; // (what is wrong with the food stands in the tooltips of the sliders)
  }; look();
  return [box, head2, food];
}
/** For the owner of a town: who stands at the gate. */
function gateText(t) {
  return [...new Set(game.threats(t).map((r) => r.player))].map((q) => { const plan = game.turnPlan(t.id, q), n = plan.riders.length; return `<p class="lack">${NAMES[q]}'s ${n > 1 ? `${n} riders stand` : 'rider stands'} at the gate and bring${n > 1 ? '' : 's'} offense ${plan.power}, plus any crystals ${NAMES[q]} adds. ${game.settlementsOf(t.player).length < 2 ? 'Your last town can\'t be turned.' : `To turn this ${t.kind} it takes more than its defense, ${plan.against}${t.kind === 'city' ? ', because a city counts double' : ''}. Happiness and defensive buildings make it harder.`}</p>`; }).join('');
}
/** For the player whose riders stand at the gate. */
function addTurn(btns, t) {
  const plan = game.turnPlan(t.id), b = button(`Turn this ${t.kind}${plan.crystals ? ` ${bill({ crystal: plan.crystals }, { crystal: game.crystals(game.s.current) })}` : ''}`, !plan.blocker, () => { const e = game.turnTown(t.id); if (!done(e)) return; picked = { kind: 'settlement', id: t.id }; toast(`${t.name} is yours now, with its people, buildings and land!`, 9000); refresh(); });
  const n = document.createElement('p'); n.className = 'need'; n.innerHTML = plan.blocker === 'last' ? `This is ${NAMES[t.player]}'s last town. It can't be turned.` : `Your rider${plan.riders.length > 1 ? 's bring' : ' brings'} offense ${plan.power}. It takes more than the defense, ${plan.against}${t.kind === 'city' ? ', because a city counts double' : ''}${plan.crystals ? `, so ${plan.crystals}${good('crystal')} must be added` : ''}.${plan.blocker === 'early' ? ` ${NAMES[t.player]} has one turn to react first.` : ''}`;
  btns.append(n); if (plan.blocker !== 'last') btns.append(b);
}
function drawGoods(p) {
  const mine = [...new Set([0, ...game.settlementsOf(p).map((t) => t.island)].map((i) => game.store(i)))]; island = game.store(island); if (!mine.includes(island)) island = 0;
  const st = game.stock(p, island), budget = game.storeBudget(p, island), { before, gifts, plan } = budget, short = plan.some((x) => x.island === island && x.short), net = Object.fromEntries(RESOURCES.map((r) => [r, before[r] - (gifts[r] ?? 0)]));
  const lost = game.spoils(p), room = game.room(p, island), full = game.stored(p, island), idle = game.idle(p).length;
  // the hungry of the whole kingdom next turn: every store feeds its own towns
  const meals = mine.flatMap((i) => (i === island ? plan : game.storeBudget(p, i).plan).filter((x) => x.island === i)).map((x) => { const t = game.settlement(x.town), m = game.mood(t, x.goods); return { name: t.name, need: m.need, n: Math.max(0, m.need - Math.floor(m.fed + 1e-9)) }; }), unfed = meals.filter((x) => x.n), hungry = unfed.reduce((k, x) => k + x.n, 0);
  $('goods').innerHTML = (mine.length > 1 ? `<div class="tabs">${mine.map((i) => `<button data-i="${i}" class="${i === island ? 'on' : ''}">${storeName(i)}${lost[i] ? ' <b class="lack" title="Goods will spoil here">!</b>' : ''}</button>`).join('')}</div>` : '') + MADE.map((f, i) => { const r = RAW_OF[f], again = RAW_OF[MADE[i - 1]] === r, side = (k) => `${good(k)}<span>${RESOURCE_INFO[k].label}</span><b>${st[k]}</b><span class="plus ${net[k] < 0 ? 'less' : net[k] ? '' : 'even'}"${net[k] || !isUsed(budget, k) ? '' : ' title="Used, but in balance"'}>${net[k] ? `${net[k] > 0 ? '+' : '−'}${Math.abs(net[k])}` : isUsed(budget, k) ? '+0' : ''}</span>`; return `<div class="row" title="${cap(REFINERY_NAMES[f])}: ${RESOURCE_INFO[r].label.toLowerCase()} → ${RESOURCE_INFO[f].label.toLowerCase()}">${again ? '<i class="again"></i>' : side(r)}${ARROW}${side(f)}</div>`; }).join('') + `<hr>
    <div class="line" title="Raw and refined goods together. Every silo ${here(island)} has room for ${SILO_ROOM} per level, the one of your first town for ${SILO_FIRST} more."><span>Storage</span><b class="${full >= room ? 'lack' : ''}">${full} / ${room}</b></div>
    <div class="room"><i style="width:${room ? Math.min(100, (100 * full) / room) : 0}%" class="${full >= room ? 'full' : ''}"></i></div>${lost[island] ? `<div class="line need lack"><span>${price(lost[island])} will spoil next turn</span></div>` : ''}
    ${(() => { const on = game.loads(p).filter((x) => game.store(game.map.island[x.cells.at(-1)]) === island), n = {}; for (const x of on) n[x.good] = (n[x.good] ?? 0) + x.n; return on.length ? `<div class="line need road" title="Goods that roll to your towns: ${LOAD_SPEED} squares per turn on dirt roads, ${LOAD_SPEED * STONE_FASTER} on stone. They count once they arrive."><span>On the road</span><span>${price(n)}</span></div>` : ''; })()}
    ${short || sumOf(gifts) ? `<div class="line need road" title="What all your towns ${here(island)} get next turn, as set with the sliders of each town. It is already taken off the numbers above."><span>For your people per turn</span><span>${sumOf(gifts) ? price(gifts) : ''}${short ? ' <b class="lack">not enough</b>' : ''}</span></div>` : ''}
    <div class="line free" title="Free workers wait for a job. Send them to a workshop with the Worker button, or to a refinery by clicking its town."><span>Free workers</span><span class="folk">${Array.from({ length: Math.min(8, game.workerCount(p)) }, (_, k) => `<i class="${k < idle ? '' : 'busy'}">${workerIcon(COLORS[p])}</i>`).join('')}</span><b>${idle} of ${game.workerCount(p)}</b></div>
    <div class="line" title="Workers in your whole kingdom who don't get enough food next turn, if nothing changes until then. ${hungry ? `${unfed.map((x) => `${x.name}: ${x.n} of ${x.need}`).join(', ')}. Click a town to give it more food.` : 'Everybody has enough.'}"><span>Hungry workers</span><b class="${hungry ? 'lack' : ''}">${hungry} of ${game.workerCount(p)}</b></div>
    <div class="line" title="Offense and defense of your towns on average. The offense makes your ships ${Math.round(100 * Math.min(LOYAL_MOST, game.average(p, 'strike') * LOYAL_FIGHT))}% stronger in fights (at most ${Math.round(100 * LOYAL_MOST)}%). Click a town to see and raise its own."><span>Average loyalty</span><b class="sides">${['offense', 'defense'].map((k) => `<span title="${cap(k)}">${SIDES[k]} ${Math.round(10 * game.average(p, k)) / 10}</span>`).join(' ')}</b></div>`;
  for (const b of $('goods').querySelectorAll('[data-i]')) b.onclick = () => { island = +b.dataset.i; refresh(); };
}
/** Debug mode: the small checkbox in the lower right corner. It is off whenever the page is opened. */
const debug = $('debug').querySelector('input'); debug.onchange = () => { debug.blur(); if (game) seasonCard.show(game); };
/** The season button, a tool for testing: the season changes at once, for everybody. Only in debug mode, and over WiFi only in your own turn. */
const seasonCard = createSeasonCard($('season'), async (k, at) => {
  if (busy || !game || !debug.checked || !net.acting || game.s.winner != null || (k === game.calendar.season && at == null)) return; picked = null; setTool(null); const c = game.setSeason(k, at); if (!c) return toast('The season can be changed once the first towns stand.'); seasonNews(c); await sinkInIce(c); view.newTurn?.(); save(); refresh(); readNews(); save();
}, () => debug.checked && net.acting);
/** The thaw: what is still stuck in the ice goes down. */
async function sinkInIce(c) { const all = c.sunk.filter((x) => x.player === game.s.current || game.sight()[x.cell]); if (!all.length) return; busy = true; lock(true); try { view.setSeason?.(game.calendar); await new Promise((r) => setTimeout(r, 2300)); /* first the ice goes */ await Promise.all(all.map((x) => view.sinkShip?.(x.id))); } catch (err) { console.error(err); } busy = false; lock(false); }
function drawScores() {
  $('scores').innerHTML = game.s.players.map((_, i) => { const t = game.stats(i); return `<div class="p ${i === turnOf() ? 'now' : ''}${net.on && !net.here(i) ? ' away' : ''}"><span class="dot" style="background:${COLORS[i]}"></span>${i === game.s.current && net.acting ? `<button type="button" class="kname" title="Rename your kingdom"><span>${NAMES[i]}</span><i>✎</i></button>` : `<span class="kname" title="${NAMES[i]}"><span>${NAMES[i]}</span></span>`}<b>${t.points}</b><small>${plural(game.workerCount(i), 'worker')}${t.islands ? ` · ${plural(t.islands, 'new island')}` : ''}${t.longest ? ' · longest road' : ''}${net.on ? (i === net.me ? ' · you' : net.here(i) ? '' : ' · away') : ''}</small></div>`; }).join('');
  { const b = $('scores').querySelector('button.kname'); if (b) b.onclick = () => { if (!busy) nameKingdom(); }; } $('scores').append(soundBox); drawGoals(); seasonCard.show(game);
}
/** How to win and how far everybody is, shown while the mouse is on the card with the round. */
function drawGoals() {
  const { s } = game, far = s.newIslands > 0, sea = s.apart ? 'across the deep sea' : 'on a new island';
  $('goals').innerHTML = `<h4>How to win</h4><p><b>${s.winPoints} points</b>${far ? ` and ${s.newIslands > 1 ? `towns on ${s.newIslands} new islands` : `a town ${sea}`}` : ''}</p>${alone() ? '' : '<p>or <b>two thirds of the towns</b> that others founded</p>'}
    <table><tr><th></th><th>Points</th><th>Towns</th><th>Cities</th><th>New islands</th><th>Longest road</th>${alone() ? '' : '<th>Towns taken</th>'}</tr>${s.players.map((_, i) => { const t = game.stats(i), c = game.conquest(i); return `<tr><td><span class="dot" style="background:${COLORS[i]}"></span>${NAMES[i]}</td><td><b>${t.points}</b> of ${s.winPoints}</td><td>${t.towns}</td><td>${t.cities}</td><td>${t.islands}</td><td>${t.longest ? '✓' : '–'}</td>${alone() ? '' : `<td><b>${c.taken}</b> of ${c.need}</td>`}</tr>`; }).join('')}</table>
    <small>A town is worth 1 point, a city 2, a new island ${ISLAND_POINTS} and the longest road ${LONGEST_ROAD_POINTS}.${alone() ? '' : ' Taken cities count as towns. Towns you founded yourself don\'t count.'}</small>`;
}
/** The current player gives their kingdom another name. Escape keeps the old one. */
function nameKingdom() {
  const p = game.s.current, d = document.createElement('dialog'), f = document.createElement('form'), i = Object.assign(document.createElement('input'), { type: 'text', className: 'name', value: NAMES[p], maxLength: NAME_MOST, autocomplete: 'off', spellcheck: false, ariaLabel: 'Name of your kingdom' }); d.className = 'ask'; f.innerHTML = '<h3>Name your kingdom</h3>'; f.append(i, Object.assign(button('That\'s its name', true, null), { type: 'submit', className: 'go' }));
  i.oninput = () => i.setCustomValidity(NAMES.some((n, q) => q !== p && n.toLowerCase() === cleanName(i.value).toLowerCase()) ? 'Another kingdom already has this name.' : '');
  f.onsubmit = (e) => { e.preventDefault(); if (game.setKingdom(i.value)) { dress(); save(); refresh(); } d.close(); }; d.append(f); d.onclose = () => d.remove(); d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.append(d); d.showModal(); i.select();
}
/** A pop-up with a question. choices: [[text, what happens then]]; Escape closes it without doing anything. */
function ask(title, text, choices) {
  const d = document.createElement('dialog'), row = document.createElement('div'); d.className = 'ask'; d.innerHTML = `<h3>${title}</h3><p>${text}</p>`; row.className = 'btns';
  for (const [label, act] of choices) row.append(button(label, true, () => { d.close(); act?.(); }));
  d.append(row); d.onclose = () => d.remove(); d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.append(d); d.showModal(); return d;
}
/** A new town gets its name: a suggestion that can be typed over. Escape keeps the suggestion. */
function nameTown(id) {
  const t = game.settlement(id), d = document.createElement('dialog'), f = document.createElement('form'), i = nameField(t); d.className = 'ask'; f.innerHTML = '<h3>Name your new town</h3><p>You can change it later at the top of its budget.</p>'; f.append(i, Object.assign(button('That\'s its name', true, null), { type: 'submit', className: 'go' }));
  f.onsubmit = (e) => { e.preventDefault(); rename(id, i.value); d.close(); }; d.append(f); d.onclose = () => d.remove(); d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.append(d); d.showModal(); i.select();
}
const nameField = (t) => Object.assign(document.createElement('input'), { type: 'text', className: 'name', value: t.name, maxLength: NAME_MOST, autocomplete: 'off', spellcheck: false, ariaLabel: `Name of the ${t.kind}` });
function rename(id, name) { if (game.setName(id, name)) { save(); refresh(); } return game.settlement(id).name; }
function button(text, on, act) { const b = document.createElement('button'); b.innerHTML = text; b.disabled = !on; b.onclick = act; return b; }
/** One of the orders at the top of a worker's card: only an icon, its name appears when the mouse is on it. */
function order(icon, name, about, on, act) { return Object.assign(button(icon, on, act), { title: `${name}: ${about}`, ariaLabel: name }); }
function addWinOver(btns, rider, w) {
  if (rider.target == null && game.tooEarly(rider)) { const n = document.createElement('p'); n.className = 'need'; n.textContent = `${NAMES[w.player]} has one turn to react first. You can win the worker over in your next turn.`; btns.append(n); }
  const home = game.settlementsOf(rider.player).find((t) => game.store(t.island) === game.store(game.map.island[w.cell]) && game.canHouse(t.id));
  btns.append(button(`Win over ${bill({ crystal: game.workerPrice(w) }, { crystal: game.crystals(rider.player) })}`, home && game.canWinOver(rider.id, home.id), () => { if (done(game.winOver(rider.id, home.id))) { picked = null; toast('The worker packs up and moves to your land.'); } refresh(); }));
  const n = document.createElement('p'), cost = home && game.homeCost(home.id); n.innerHTML = !home ? `You have no room for another home ${here(game.map.island[w.cell])}.` : sumOf(cost) ? `They also need a home in ${home.name}: ${bill(cost, game.stock(home.player, home.island))}` : `An empty home waits for them in ${home.name}.`; btns.append(n);
}
/** The offer of a merchant, with a button for each way to pay. */
function dealList(m, mine) {
  const box = document.createElement('div'), h = game.harbor(m.harbor); box.className = 'sorts'; box.innerHTML = `<p>${m.deals ? `It gives ${m.gives.n}${good(m.gives.res)}, ${m.deals === 1 ? 'once more' : `up to ${m.deals} times`}, for:` : 'It has sold everything.'}</p>`;
  if (m.deals) for (const w of m.wants) {
    if (!mine || !m.stay) { const t = document.createElement('span'); t.className = 'want'; t.innerHTML = `${w.n}${good(w.res)}`; box.append(t); continue; }
    const b = button(`${w.n}${good(w.res)}${ARROW}${m.gives.n}${good(m.gives.res)}`, game.canDeal(m.id, w.res), () => { done(game.deal(m.id, w.res), 'You need more goods for this.'); island = h.island; refresh(); });
    b.title = `Give ${w.n} ${RESOURCE_INFO[w.res].label.toLowerCase()} and get ${m.gives.n} ${RESOURCE_INFO[m.gives.res].label.toLowerCase()}`; box.append(b);
  }
  return box;
}
/** Which topic of the town panel is open, for all towns alike and kept apart from the game. */
const TOPIC_KEY = `${SAVE}-panel`, TOPICS = { people: 'People', buildings: 'Buildings', refineries: 'New refinery', town: 'New building' };
let topic = 'people'; try { const k = JSON.parse(localStorage.getItem(TOPIC_KEY)); if (typeof k === 'string' && TOPICS[k]) topic = k; } catch { /* nothing kept */ }
/** The topics of the town panel as tabs at its top, one of them open. topics: { key: { alert: what is wrong there, parts: (brief) => elements } }; brief = the line on top that sums it up. */
function topicTabs(topics) {
  const tabs = document.createElement('div'), body = document.createElement('div'), brief = document.createElement('p'), now = topics[topic] ? topic : Object.keys(topics)[0]; tabs.className = 'tabs topics'; tabs.setAttribute('role', 'tablist'); body.className = 'btns sec'; body.dataset.sec = now; body.setAttribute('role', 'tabpanel'); brief.className = 'brief';
  for (const key of Object.keys(TOPICS)) { if (!topics[key]) continue; const { alert } = topics[key];
    const b = button(`${TOPICS[key]}${alert ? ' <i>!</i>' : ''}`, true, () => { topic = key; try { localStorage.setItem(TOPIC_KEY, JSON.stringify(key)); } catch { /* private window */ } if (tool?.refinery) setTool(null); refresh(); $('picked').querySelector(`[data-topic="${key}"]`)?.focus({ preventScroll: true }); });
    b.dataset.topic = key; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', key === now); b.classList.toggle('on', key === now); if (alert) b.title = alert; tabs.append(b);
  }
  const cols = document.createElement('div'); cols.className = 'cols'; body.append(brief, cols); let col = null; // every heading starts a new column
  for (const e of topics[now].parts(brief)) { if (!col || e.classList.contains('topic')) { col = document.createElement('div'); col.className = 'col'; cols.append(col); } col.append(e); }
  return [tabs, body];
}
/** Where a worker is and what they do there, in a few words. */
function whereabouts(w) {
  const place = game.jobOf(w), home = w.town ?? w.home, of = home === w.home ? '' : ` of ${game.settlement(home)?.name}`, trip = () => plural(game.turnsTo(w.cell, w.target, w.player) || 1, 'turn');
  if (place) return `<b>${cap(TRADES[place.good])}</b>, ${w.target != null ? `on the way to the ${REFINERY_NAMES[place.good]}${of}, ${trip()}` : `works in the ${REFINERY_NAMES[place.good]}${of}${place.damaged ? ', which is damaged' : place.paused ? ', which is paused' : ''}`}`;
  if (w.working) {
    const way = game.route(w.cell, w.player), n = game.yieldOf(w), eff = game.efficiencyOf(w);
    return `<b>${cap(TRADES[game.goodOf(w)])}</b>, ${way ? `${plural(way.cells.length - 1, 'square')} from ${game.settlement(way.town).name}` : 'no road to a town'}<br>${w.damaged ? 'The workshop is damaged' : w.paused ? 'Paused' : w.trade === 'fish' && w.boat ? 'The boat sank' : w.bell ? 'The boat waits at home' : n ? `Brings ${parts(n)}${good(game.goodOf(w))} per turn (efficiency adjustment ${percent(eff)})` : 'Brings nothing now'}`;
  }
  if (w.build) return `<b>${cap(TRADES[game.goodOf(w)])}</b>, ${w.target != null ? `on the way to build the workshop, ${trip()}` : `builds the workshop, ${plural(BUILD_TURNS - w.stage, 'turn')} to go`}`;
  return w.target != null ? `On the way home, ${trip()}` : 'Resting in town';
}
/** The people of a town as icons: hovering tells where they work and rings the place on the map, a click opens the worker. */
function bedRow(x, live, beds, rest) {
  const row = document.createElement('div'), people = game.s.workers.filter((w) => w.home === x.id); row.className = live + beds > 8 ? 'beds many' : 'beds';
  for (let k = 0; k < live + beds; k++) {
    const w = people[k], b = document.createElement(w ? 'button' : 'i'); b.innerHTML = workerIcon(COLORS[x.player]); row.append(b); b.className = w ? '' : 'free';
    const show = (e) => { tip(e, w ? whereabouts(w) : 'An empty home. The next worker moves in for free'); if (w) pieces.ring(w.cell); }, hide = (e) => { tip(e, null); if (w && picked?.kind === 'settlement') ringPicked(x); };
    b.onmousemove = show; b.onmouseleave = hide; if (!w) continue;
    b.type = 'button'; b.setAttribute('aria-label', `Worker: ${whereabouts(w).replace(/<br>/g, '. ').replace(/<[^>]*>/g, '')}`); b.onfocus = () => { if (b.matches(':focus-visible')) { const r = b.getBoundingClientRect(); show({ clientX: r.x + r.width / 2, clientY: r.y }); } }; b.onblur = hide;
    b.onclick = (e) => { tip(e, null); picked = { kind: 'worker', id: w.id }; refresh(); };
  }
  const note = document.createElement('span'); note.textContent = rest ? `${rest} resting` : 'all at work'; row.append(note); return row;
}
/** The picture of a home with so many stories; in cities they look different. */
const homeKind = (t, stories) => `home${t.kind === 'city' ? '~' : ''}${stories > 1 ? stories : ''}`;
/** The ways to a new worker: an empty home, another story on a home, or a new home beside the town. */
function homeButtons(x, live, beds, say) {
  if (live >= ROOM[x.kind]) return x.kind === 'town' ? [say(`A city has room for ${ROOM.city} workers.`)] : [];
  if (game.gloomy(x)) return [say(`<span class="lack">Nobody wants to move here</span> while the people are so unhappy. It takes a happiness above ${signed(LEAVE_AT)}.`)];
  const born = (text) => (e) => { if (done(e, 'You need more goods for this.')) toast(text); refresh(); };
  if (beds) return [Object.assign(button('New worker <small>free, a home stands empty</small>', game.active, () => born('A new worker has moved in!')(game.addHome(x.id))), { className: 'home' })];
  const st = game.stock(x.player, x.island), cost = bill(HOME_COST[x.kind], st), pays = !game.homeBlocker(x.id), low = game.lowHomes(x), room = game.refinerySpots(x.id, 'home').length > 0, on = tool?.refinery?.good === 'home';
  if (!low.length && !room) return [say(`<span class="lack">No room for another home</span> around this ${x.kind}. Roads, workshops, fields, water or mountains are in the way.${x.kind === 'town' ? ` In a city, homes can have ${HOME_STORIES.city} stories.` : ''}`)];
  const out = [say(`New worker, with a home: <span class="price">${cost}</span>`)];
  const place = button(`${picture(homeKind(x, 1), x.player)}<span>New home</span>`, pays && room, () => { setTool(on ? null : { refinery: { home: x.id, good: 'home' } }); }); place.className = `home${on ? ' on' : ''}`; place.title = room ? 'Takes 1 × 2 squares beside the town, but none of its places for buildings. You choose where' : 'No squares are free around the town'; out.push(place);
  const up = button(`${picture(homeKind(x, (low[0]?.stories ?? 1) + 1), x.player)}<span>Add a story</span>`, pays && low.length > 0, () => (low.length > 1 ? setTool({ refinery: { home: x.id, good: 'story' } }) : born('A new worker has moved in upstairs!')(game.addHome(x.id, low[0].id)))); up.className = 'home'; up.title = low.length ? `On a home that stands already${low.length > 1 ? '. You choose which one' : ''}. In a ${x.kind} they can have ${HOME_STORIES[x.kind]} stories, with one worker each` : `All homes have ${HOME_STORIES[x.kind]} stories, more is not possible in a ${x.kind}`;
  up.onmouseenter = () => { if (low.length === 1) { pieces.ring(low[0].cells[0]); view.setPreview({ building: { cell: x.cell, kind: 'home', tiles: low[0].tiles, player: x.player, level: low[0].stories + 1 }, ok: pays }, COLORS); } }; up.onmouseleave = () => { if (tool) return; preview(null); if (picked?.kind === 'settlement') ringPicked(x); }; out.push(up); return out;
}
/** The panel of a town or city: name and warnings, then a section for every topic. Puts its parts into btns and returns the top as HTML. */
function townPanel(x, mine, btns) {
  const p = game.s.current, main = mine && game.s.phase === 'main', over = game.s.winner != null, who = NAMES[x.player], hurt = mine ? game.damages(x) : 0, say = (html, cls = 'need') => { const n = document.createElement('p'); n.className = cls; n.innerHTML = html; return n; };
  if (main && !tool?.refinery) btns.append(Object.assign(button('Budget', true, () => showBudget(game, x.id, { good, weather: (k) => WEATHER_TEXT[k][1].toLowerCase(), who, where: here, field: nameField, rename, flows: (i) => overview('production', i), pick: (id) => { picked = { kind: 'settlement', id }; refresh(); } })), { className: 'side open', title: 'Everything that comes in and goes out here next turn, factor by factor' }));
  if (mine) for (const b of game.shipsOf(p)) if (game.dock(b.id)?.id === x.id) btns.append(Object.assign(button('Ship in port', true, () => { picked = { kind: 'ship', id: b.id }; refresh(); }), { className: 'side' }));
  if (!mine && game.threats(x).some((r) => r.player === p)) { addTurn(btns, x); for (const r of game.threats(x)) if (r.player === p) btns.append(button('Your rider at the gate', true, () => { picked = { kind: 'rider', id: r.id }; refresh(); })); } // (a click on the rider often means the town behind)
  const topics = {}; topics.people = { parts: (brief) => {
    const beds0 = document.createElement('span'), feel = document.createElement('span'), title = (text) => say(text, 'topic'); feel.className = 'feels'; brief.append(beds0, feel); feel.title = 'Happiness';
    const rest = resting(x), live = game.residents(x), beds = Math.max(0, game.beds(x) - live), parts = []; beds0.textContent = `${live} of ${ROOM[x.kind]} workers`;
    const mood = [title('Happiness and loyalty'), ...moodBox(x, mine, feel)];
    if (!mine) return [say(`${plural(game.residents(x), 'worker')} live${game.residents(x) === 1 ? 's' : ''} here.`), ...mood];
    parts.push(title(`Workers <small>${beds ? `${plural(beds, 'empty home')}, ` : ''}${ROOM[x.kind] - live ? `${ROOM[x.kind] - live} more can live here` : `the ${x.kind} is full`}</small>`));
    parts.push(bedRow(x, live, beds, rest));
    const free = game.idle(p).find((w) => w.cell === x.cell && w.target == null); if (free) parts.push(button('Send a worker', !over && net.acting, () => setTool({ worker: free.id })));
    if (main) {
      parts.push(...homeButtons(x, live, beds, say));
    }
    const riders = main ? [title('Riders'), say(alone() ? 'They explore the land.' : 'They explore the land, win over rival workers and turn rival towns.')] : [];
    for (const r of game.s.riders) if (r.player === p && r.cell === x.cell) riders.push(button('Rider in town', true, () => { picked = { kind: 'rider', id: r.id }; refresh(); }));
    return [...parts, ...mood, ...riders, ...(main ? [button(`Hire a rider ${bill(COSTS.rider, game.stock(x.player, x.island))}`, game.canRider(x.id), () => { done(game.buildRider(x.id)); refresh(); })] : [])];
  } };
  const shops = x.refineries.filter((r) => r.good !== 'silo'), empty = shops.filter((r) => !game.staffOf(x.id, r.slot)).length, broken = x.buildings.filter((b) => b.damaged).length, free = game.freeSlots(x);
  const places = `${SLOTS[x.kind] - free} of ${SLOTS[x.kind]} places used`;
  if (main && game.active) for (const shelf of ['refineries', 'town']) topics[shelf] = { parts: (brief) => { brief.textContent = `${places}${free > 0 ? `, ${free} free` : ''}`; return [buildMenu(x, free, shelf, brief)]; } };
  topics.buildings = { alert: mine && (empty || broken) ? [empty && `${empty} without a worker`, broken && `${broken} damaged`].filter(Boolean).join(', ') : '', parts: (brief) => {
    brief.innerHTML = `${places}${mine && empty ? ` · <span class="lack">${empty} without a worker</span>` : ''}${mine && broken ? ` · <span class="lack">${broken} damaged</span>` : ''}`;
    const silos = game.silos(x), parts = shops.length || x.buildings.length ? [refineryList(x, mine), buildingList(x, mine)] : [say('Nothing is built onto it yet.')]; parts.push(say(`Storage <small>${silos.length ? `${silos.length > 1 ? 'silos' : 'silo'} level ${silos.map((r) => (r.stage >= BUILD_TURNS ? r.level : '–')).join(' and ')}` : 'no silo'}</small>`, 'topic'), siloList(x, mine));
    if (main && game.active && silos.length < SILOS[x.kind]) parts.push(Object.assign(button(`Another silo <small>+${SILO_ROOM} storage</small> ${bill(siloCost(1), game.stock(x.player, x.island))}`, game.canSilo(x.id), () => { if (done(game.buildSilo(x.id), 'You need more goods for this.')) toast(`The silo will be finished in ${BUILD_TURNS} turns.`); refresh(); }), { title: `A storage room for ${SILO_ROOM} more goods of any kind. It can be raised up to level ${SILO_LEVELS}` }));
    if (main && x.kind === 'town') parts.push(say('Upgrade', 'topic'), Object.assign(button(`Make it a city ${bill(COSTS.city, game.stock(x.player, x.island))}`, game.canCity(x.id), () => { done(game.buildCity(x.id)); refresh(); }), { title: `Room for ${ROOM.city} workers, ${SLOTS.city} buildings and a second silo` }), say(`A city has room for ${ROOM.city} workers, ${SLOTS.city} buildings and ${SILOS.city} silos, and large statues and parks. Its people also want pottery, 1 for every ${1 / LUXURY.pottery} workers per turn.`));
    return parts;
  } };
  if (!tool?.refinery) btns.append(Object.assign(button('✕', true, () => { picked = null; setTool(null); }), { className: 'side shut', title: 'Close (Esc)', ariaLabel: 'Close' }));
  if (tool?.refinery) btns.append(say(tool.refinery.good === 'story' ? 'Choose the home that gets another story.' : `Choose a place beside the ${x.kind} for the ${tool.refinery.good === 'home' ? 'new home' : shopName(tool.refinery.good)}.`, 'placing'), Object.assign(button('Back to the menu', true, () => setTool(null)), { className: 'side' })); // (the menu makes room for the map meanwhile)
  else btns.append(...topicTabs(topics));
  return `<h3 class="town">${x.name}${star(game, x)} <small>${who}'s ${x.kind}</small></h3>${mine ? gateText(x) : ''}${hurt ? `<p class="lack">${plural(hurt, 'damaged building')} make${hurt === 1 ? 's' : ''} the people unhappy. Repair ${hurt === 1 ? 'it' : 'them'}.</p>` : ''}`;
}
/** The ring around what is picked. */
function ringPicked(x) { pieces.ring(x && !x.stay && !tool?.any && !tool?.refinery && !tool?.field && !(x.working && areaOf(x) != null) ? x.cell : null, x?.refineries ? Math.max(0.24, ...game.works(x).flatMap((r) => r.cells.map((c) => game.map.grid.distance(c, x.cell) + 0.08))) : undefined); }
let docked = null; // the town whose menu is open
/** Moves the map if the town that was just opened lies under its menu. */
function uncoverTown(t) {
  const at = view.screenAt(t.cell), end = $('picked').getBoundingClientRect().top; if (!at || at.y < end - 70) return;
  const free = cellUnder({ clientX: at.x, clientY: ($('round').getBoundingClientRect().bottom + end) / 2 }), g = game.map.grid, { goal } = engine.rig; if (free < 0) return; // the middle of what stays free of menus
  engine.rig.lookAt(goal.x + g.centerX(t.cell) - g.centerX(free), goal.z + g.centerZ(t.cell) - g.centerZ(free));
}
function drawPicked(p) {
  if (picked && !tool) { const y = picked.kind === 'merchant' ? game.merchantsSeen().find((m) => m.id === picked.id) : (game.settlement(picked.id) ?? game.harbor(picked.id) ?? game.lighthouse(picked.id) ?? game.worker(picked.id) ?? game.ship(picked.id) ?? game.rider(picked.id)); if (!y || (picked.kind !== 'merchant' && !game.sees(y))) picked = null; } // (it has gone, or the fog has closed over it)
  const box = $('picked'), btns = document.createElement('div'), tools = document.createElement('div'); btns.className = 'btns'; tools.className = 'tools';
  const x = tool?.field || tool?.area ? game.worker(tool.field ?? tool.area) : tool?.worker ? game.worker(tool.worker) : picked && (picked.kind === 'settlement' ? game.settlement(picked.id) : picked.kind === 'harbor' ? game.harbor(picked.id) : picked.kind === 'lighthouse' ? game.lighthouse(picked.id) : picked.kind === 'worker' ? game.worker(picked.id) : picked.kind === 'ship' ? game.ship(picked.id) : picked.kind === 'merchant' ? game.merchant(picked.id) : game.rider(picked.id));
  const dock = !!x && !tool?.worker && !tool?.field && !tool?.area && picked.kind === 'settlement'; box.classList.toggle('dock', dock); box.classList.toggle('slim', dock && !!tool?.refinery); $('bar').hidden = dock; // a town takes the place of the building bar
  box.hidden = !x; ringPicked(x); if (!x) { picked = null; return; }
  const kind = tool?.worker || tool?.field || tool?.area ? 'worker' : picked.kind, mine = (kind === 'merchant' ? game.harbor(x.harbor) : x).player === p, over = game.s.winner != null, who = NAMES[x.player]; let html = '';
  if (kind === 'settlement') {
    html = townPanel(x, mine, btns);
  } else if (kind === 'merchant') {
    html = `<h3>Merchant ship</h3><p>${merchantPlan(x)}, at ${NAMES[game.harbor(x.harbor).player]}'s harbor.</p>`; btns.append(dealList(x, mine));
  } else if (kind === 'lighthouse') {
    const warns = mine && game.warnings(p).lights.has(x.id);
    html = `<h3>${who}'s lighthouse</h3><p>${x.stage < BUILD_TURNS ? `Being built, ${plural(BUILD_TURNS - x.stage, 'turn')} to go.` : x.damaged ? '' : `It shows ${mine ? 'you' : who} where tornados nearby go next, and high waves one turn before they are here.${mine ? ' Its light has cleared the fog far around it.' : ''}`}</p>${x.damaged ? '<p class="lack">Damaged by high waves. It gives no warnings until it is repaired.</p>' : warns ? '<p class="lack">It sees danger at sea!</p>' : ''}`;
    if (mine && x.damaged) btns.append(repairButton('lighthouse', x));
  } else if (kind === 'harbor') {
    const m = game.merchantAt(x.id) ?? game.s.merchants.find((k) => k.harbor === x.id);
    const ready = x.stage >= BUILD_TURNS, boats = game.fishing().filter((f) => f.player === x.player).length;
    html = `<h3>${who}'s harbor</h3><p>${ready ? `Ships are built here and load here. ${mine ? 'Your' : `${who}'s`} fishing boats work in the waters around it${boats ? `, ${boats} so far` : ''}.` : `Being built, ${plural(BUILD_TURNS - x.stage, 'turn')} to go. Then it claims the waters around it.`}</p>${game.flooded(x) ? '<p class="lack">High waves flood it. No ship can be built until they are over.</p>' : ''}`;
    if (m) { const n = document.createElement('p'); n.className = 'need'; n.textContent = `Merchant ship: ${merchantPlan(m).toLowerCase()}.`; btns.append(n, dealList(m, mine)); }
    if (x.damaged) html += '<p class="lack">Damaged by high waves. No ships can be built or repaired here until it is repaired.</p>';
    if (mine && x.damaged) btns.append(repairButton('harbor', x));
    if (mine && ready) {
      if (game.s.phase === 'main') btns.append(button(`Build a ship<br>${bill(COSTS.ship, game.stock(x.player, x.island))}`, game.canShip(x.id), () => { const b = game.buildShip(x.id); if (done(b)) picked = { kind: 'ship', id: b.id }; refresh(); }));
      if (game.active && freeWorker()) btns.append(button(`Send a ${TRADES.fish}`, true, () => { trade = 'fish'; setTool({ worker: freeWorker().id, any: true }); if (!spots.size) { setTool(null); toast('Fishing houses need one of your roads right beside them. Build a road along the shore first, near your harbor.', 7000); } }));
      for (const b of game.shipsOf(p)) if (game.dock(b.id)?.id === x.id) btns.append(button('Ship', true, () => { picked = { kind: 'ship', id: b.id }; refresh(); }));
    }
  } else if (kind === 'worker') {
    const cold = x.working && !tool?.worker ? (() => { const g = game.goodOf(x), n = game.seasonShare(x), white = x.field && g === 'grain' ? x.field.filter((c) => game.snowed(c)).length : 0; return x.iced != null ? '<p>The fishing boat is stuck in the ice and sinks when it melts. The fisher fishes through a hole in the ice.</p>' : x.trade === 'fish' && game.outside(x) ? '<p>The jetty is frozen, so the boat stays out in open water and fishes there. If the ice reaches it, it is stuck and will sink.</p>' : x.trade === 'fish' && game.onIce(x) ? '<p>The boat is safe at home. The fisher fishes through a hole in the ice.</p>' : n < 1 ? `<p>${n ? `${white ? `Snow covers ${white} of ${plural(x.field.length, 'square')}. ` : ''}In ${game.calendar.name} this brings ${Math.round(100 * n)}% of the usual.` : 'Snow covers this field. Corn grows here again when it melts.'}</p>` : ''; })() : '', place = game.jobOf(x), site = x.town ?? x.home, job = place ? TRADES[place.good] : x.working || x.build ? TRADES[game.goodOf(x)] : null;
    const shop = x.working || x.build ? x.target ?? x.cell : null, ready = x.target != null && x.cell === game.settlement(site)?.cell;
    const winterField = x.working && !x.paused && !x.damaged && !game.seasonShare(x), sky = x.working && !game.yieldOf(x) && game.weatherAt(x.trade === 'fish' ? x.ground : x.cell), burnt = x.working && x.trade !== 'fish' && !game.yieldOf(x) && game.burntCells().get(x.area ?? x.cell), adrift = x.working && x.trade === 'fish' && !!x.boat && !game.onIce(x), doing = x.working && x.damaged ? `${adrift ? 'The boat sank, and the workshop is damaged. It brings nothing until ' : 'The workshop is damaged. It brings nothing until '}${adrift && x.boat < 0 ? 'both are repaired' : 'it is repaired'}.` : x.paused ? 'Paused. Nothing is brought in until you resume the work.' : place?.paused ? `The ${REFINERY_NAMES[place.good]} is paused and leaves the raw goods alone.` : burnt ? `The forest is burnt: no wood for ${plural(roundsLeft(burnt), 'round')}.` : adrift ? (x.boat > 0 ? `The boat sank. A new one is ready in ${plural(x.boat, 'turn')}.` : 'The boat sank. It brings no fish until the boat is rebuilt.') : sky ? `${WEATHER_TEXT[sky.kind][1]}: no work for ${plural(roundsLeft(sky), 'round')}.` : winterField ? 'Rests under the snow.' : x.working ? `${game.yieldOf(x) || x.area == null ? `Brings ${parts(game.yieldOf(x))}${good(game.goodOf(x))} per turn` : 'No wood stands in the circle'}${x.area != null ? '' : x.trade === 'fish' ? (game.map.fish?.[x.ground] ? ' from rich waters' : inLake(game.map, x.ground) ? ' from the lake' : ' from the sea') : x.field ? ` from ${plural(x.field.length, 'square')}` : game.map.fertility[x.cell] ? ' on fertile land' : ''}${game.yieldOf(x) ? ` (efficiency adjustment ${percent(game.efficiencyOf(x))})` : ''}.` : x.target != null ? `${ready ? 'Ready to go' : x.build || place ? 'On the way' : 'On the way home to rest'}, ${plural(game.turnsTo(x.cell, x.target, x.player), 'turn')} to travel${x.build ? ` and ${BUILD_TURNS} to build` : ''}.` : place ? `Works in the ${REFINERY_NAMES[place.good]}. Efficiency adjustment ${percent(game.refineryEfficiency(x.town ?? x.home, x.slot))}.` : x.build ? `Building the workshop, ${plural(BUILD_TURNS - x.stage, 'turn')} to go.` : 'Resting in town until you have work for them.';
    html = `<h3>${who}'s ${job ?? 'worker'}</h3><p>${tool?.any ? 'The closest free worker takes the job.' : doing}</p>`;
    html += cold;
    if (shop != null && !tool?.any && !tool?.worker) { html += `<p>${wayText(shop, x.player)}${mine && (game.route(shop, x.player)?.turns ?? 0) > 1 ? ' A stone road is twice as fast.' : ''}</p>`; const on = mine ? game.loads(p).filter((q) => q.worker === x.id) : []; if (on.length) html += `<p>On the road: ${on.map((q) => `${q.n}${good(q.good)} in ${plural(q.turns, 'turn')}`).join(', ')}.</p>`; }
    if (x.working && x.trade === 'fish' && !tool?.worker) { const n = game.fishIn(x.ground, x.player), all = game.fishCells(x.ground, x.player).reduce((k, c) => k + game.fishFull(c), 0); html += `<p>${Math.round(n)} of ${Math.round(all)} fish are left in the circle.${mine && n < 0.4 * all ? ' Move the circle, or pause to let the fish recover.' : ''}</p>${x.bell ? `<p>The bell has rung. The boat is safe at the house and brings no fish${mine ? ' until you release it' : ' for now'}.</p>` : game.atSea(x) && !game.winter && mine && inDanger(x.ground, x.player) ? `<p class="lack">${inDanger(x.ground, x.player)} coming this way! Ring the bell to call the boat home.</p>` : ''}`;
      if (mine && !game.winter && (x.bell || (!x.damaged && !x.boat && !x.paused)) && !inLake(game.map, x.ground)) { const b = x.bell ? button(`${bellIcon()} Release the boat`, game.active, () => { if (done(game.releaseBoat(x.id))) toast('The boat sails out and fishes again.'); refresh(); })
        : button(`${bellIcon()} Ring the bell`, game.active && game.atSea(x), () => { if (done(game.ringBell(x.id))) toast('The boat sails home and stays there until you release it.'); refresh(); });
        b.title = x.bell ? 'The boat of this fisher sails out and gets back to work' : 'The boat of this fisher comes home at once and stays there until you release it. High waves and tornados can\'t reach it there, but it brings no fish'; btns.append(b); }
      if (mine && x.boat < 0) { const why = game.boatBlocker(x.id), b = button(`Rebuild the boat ${bill(BOAT, why === 'goods' ? game.stock(p, game.map.island[x.cell]) : null)}`, !why, () => { if (done(game.rebuildBoat(x.id), 'You need more goods for this.')) toast(x.damaged ? 'The new boat is ready. The workshop still has to be repaired.' : 'The new boat sails out and brings fish from your next turn.'); refresh(); }); b.title = why === 'goods' ? 'You need more goods for this' : 'Takes no time. High waves and tornados can sink the new boat, too, unless the bell calls it home'; btns.append(b); } }
    if (x.working && x.area != null && !tool?.worker) { const a = areaPlan(x, x.area); html += `<p>${Math.round(a.wood)} of ${Math.round(a.full)} wood stands in the circle.${mine && a.wood < 0.4 * a.full && !burnt ? ' Move the circle, or pause to let the forest grow back.' : ''}</p>`; }
    if (mine && tool?.area) btns.append(button('Cancel', true, () => setTool(null)));
    else if (mine && tool?.field) {
      const key = (c, text) => `<div class="key"><span class="sw" style="background:${c}"></span>${text}</div>`;
      html += key('#f4f4ee', `right land, ${FIELD_SHARE} squares bring 1${good(game.goodAt(x.cell))}`) + key('#ffd23c', `fertile, ${FIELD_SHARE} squares bring 2${good(game.goodAt(x.cell))}`);
      btns.append(button(`Use this ${fieldName(x)}`, !fieldPlan(x, corners).blocker, useField), button('Take back a corner', corners.length > 0, () => { corners.pop(); refresh(); }), button('Cancel', true, () => setTool(null)));
    } else if (mine && tool?.worker) {
      const has = new Set([...cells()].filter((i) => !game.houseBlocker(goer(i), i)).map((i) => game.goodAt(i))); if ([...cells()].some((i) => !game.houseBlocker(goer(i), i, 'fish'))) has.add('fish');
      for (const r of RAW) { const b = button(`${good(r)} ${cap(TRADES[r])}`, has.has(r), () => { trade = trade === r ? null : r; refresh(); }); if (r === 'fish' && !has.has(r)) b.title = game.harborsOf(p).some((h) => h.stage >= BUILD_TURNS) ? 'No free shore beside your roads' : 'Fishing needs a finished harbor'; b.classList.toggle('on', trade === r); btns.append(b); }
      if (game.s.phase === 'main') btns.append(button('Cancel', true, () => setTool(null)));
    } else if (mine) {
      if (x.working && x.damaged) btns.append(repairButton('worker', x));
      if (x.field) tools.append(order(fieldIcon(), `Adjust ${fieldName(x)}`, 'Choose which squares are used', game.s.winner == null && net.acting, () => { picked = { kind: 'worker', id: x.id }; setTool({ field: x.id }); if (engine.rig._dist() > 3) view.lookAt(x.cell, 0.04); }));
      if (x.working && areaOf(x) != null) tools.append(order(targetIcon(), 'Move the circle', `Choose where the ${job} works. The building stays`, game.s.winner == null && net.acting, () => { picked = { kind: 'worker', id: x.id }; setTool({ area: x.id }); if (engine.rig._dist() > 5) view.lookAt(x.cell, 0.12); }));
      if (!x.working && !x.build && !place) for (const [t, r] of openings(x)) btns.append(button(`Work in the ${REFINERY_NAMES[r.good]} ${becomes(r.good)}`, game.active, () => { const d = game.staff(x.id, r.slot, t.id); if (done(d)) { toast(d.turns ? `The ${TRADES[r.good]} walks to town.` : `The ${TRADES[r.good]} starts work.`); picked = { kind: 'settlement', id: t.id }; } refresh(); }));
      const send = () => setTool({ worker: x.id }); if (shop != null || place) tools.append(order(chariotIcon(), 'Move elsewhere', 'Send the worker to another place or another job', game.s.winner == null && net.acting, send)); else btns.append(button('Send to work', game.s.winner == null && net.acting, send));
      if (game.active && (x.working || (place && place.stage >= BUILD_TURNS))) { const off = place ? place.paused : x.paused, b = order(off ? playIcon() : pauseIcon(), off ? 'Resume' : 'Pause', off ? 'Start working again' : 'Stop the work for a while. The worker and the building stay', true, () => { done(place ? game.pause(site, x.slot) : game.pauseWork(x.id)); refresh(); }); tools.append(b); }
      if (game.active && (shop != null || place)) { const go = () => { const d = game.staff(x.id); if (done(d, 'There is no way home from here.')) { toast(d.turns ? `The worker walks home and rests there until you need them. ${plural(d.turns, 'turn')} to get there.` : 'The worker rests in town until you need them.'); picked = { kind: 'settlement', id: x.home }; } refresh(); };
        const b = order(homeIcon(), 'Send home', place ? 'The worker rests in town. The refinery stays, but stands still' : 'The worker rests in town. The workshop is taken down', true, () => (place || !(x.working || x.build) || x.cell === game.settlement(x.home).cell ? go() : ask(`Send the ${job} home?`, `The building will be removed as well. If you send somebody here again, it takes ${BUILD_TURNS} turns to rebuild.`, [['Send home', go], ...(x.working && !x.paused ? [['Pause instead', () => { done(game.pauseWork(x.id)); refresh(); }]] : []), ['Cancel']])));
        tools.append(b); }
    }
    else if (game.s.riders.some((r) => r.player === p && game.visited(r.id)?.id === x.id)) addWinOver(btns, game.s.riders.find((r) => r.player === p && game.visited(r.id)?.id === x.id), x);
    else html += `<p>Winning them over costs ${game.workerPrice(x)}${good('crystal')} and needs a rider at their workshop.</p>`;
  } else if (kind === 'ship') {
    const port = game.dock(x.id), way = x.target != null ? game.passage(x.id, x.target) : null, full = RESOURCES.filter((r) => x.cargo[r]);
    html = `<h3>${who}'s ship</h3><p>${x.stuck ? '<span class="lack">Stuck in the ice. It sinks when the ice here melts.</span>' : game.frozen(x.cell) ? 'Frozen in at the harbor, safe until spring.' : x.target != null ? `On its way, ${wayLeft(x, way?.turns)}.` : port ? `In port: ${nameOf(port.island)}.` : 'At anchor.'}</p>${healthBar(x)}${x.target == null && game.isDeep(x.cell) ? `<p>Out here in the deep sea it loses ${DEEP_DAMAGE}% health per turn.</p>` : ''}${game.weatherAt(x.cell) && !port ? '<p class="lack">High waves! Sail out of them or into your harbor.</p>' : ''}${mine && inDanger(x.cell, x.player) ? `<p class="lack">${inDanger(x.cell, x.player)} coming this way! Sail off or into your harbor.</p>` : ''}<p>On board, ${sumOf(x.cargo)} of ${HOLD}: ${full.length ? full.map((r) => `${x.cargo[r]}${good(r)}`).join(' ') : 'nothing'}</p>`;
    if (mine && game.active) {
      if (x.hp < HEALTH) btns.append(repairButton('ship', x));
      if (port) {
        const st = game.stock(p, port.island), rows = document.createElement('div'); rows.className = 'load';
        for (const r of RESOURCES) { const row = document.createElement('div'), n = document.createElement('b'); n.textContent = x.cargo[r]; row.innerHTML = good(r); const move = (k) => () => { done(game.load(x.id, r, k)); refresh(); }; row.append(button('−', x.cargo[r] > 0 && game.free(p, port.island) >= 1, move(-1)), n, button('+', st[r] >= 1 && sumOf(x.cargo) < HOLD, move(1))); rows.append(row); }
        btns.append(rows); if (full.length && game.free(p, port.island) < 1) { const n = document.createElement('p'); n.className = 'need lack'; n.textContent = 'The storage here is full. Nothing more can be unloaded.'; btns.append(n); }
        const need = Object.entries(COSTS.town).map(([r, n]) => [r, Math.max(0, n - x.cargo[r])]).filter(([, n]) => n);
        if (need.length) btns.append(button(`Load goods for a town<br>${bill(Object.fromEntries(need), st)}`, need.every(([r, n]) => st[r] >= n) && sumOf(x.cargo) + sumOf(Object.fromEntries(need)) <= HOLD, () => { for (const [r, n] of need) game.load(x.id, r, n); save(); refresh(); }));
      }
      for (const t of game.targets(x.id)) btns.append(attackButton(x, t));
      if (!game.frozen(x.cell)) btns.append(button('Set sail', true, () => setTool({ ship: x.id }))); if (x.target != null) btns.append(haltButton(x));
      if ([...cells()].some((i) => game.map.grid.distance(i, x.cell) <= HARBOR && (game.settlerShip(i)?.id === x.id || (game.landing(i) && game.hasStore(i))) && !game.townBlocker(i))) btns.append(button('Found a town here', true, () => setTool('town')));
    }
  } else {
    const w = game.visited(x.id), town = game.gate(x), from = game.settlement(x.home);
    html = `<h3>${who}'s rider</h3><p>${x.target != null ? `On the way, ${wayLeft(x, game.rideWay(x.id, x.target)?.turns)}.` : w ? `At the workshop of ${NAMES[w.player]}'s ${TRADES[game.goodOf(w)]}.` : town ? `At the gate of ${town.name}, ${NAMES[town.player]}'s ${town.kind}.` : 'Waiting for orders.'}</p>${!alone() && from?.player === x.player ? `<p title="The offense of the town that sent the rider">Brings offense <b>${game.strike(from)}</b> from ${from.name}.</p>` : ''}${healthBar(x)}`;
    if (mine) {
      if (town) addTurn(btns, town);
      btns.append(button('Ride to a place', game.active, () => setTool({ rider: x.id }))); if (x.target != null) btns.append(haltButton(x));
      const marks = rivals().size, turn = button('Turn a worker or town', game.active && marks > 0, () => setTool({ rider: x.id, turn: true })); turn.title = marks ? 'Then click the workshop of a rival\'s worker, or a rival\'s town' : 'You don\'t see any workshop or town of a rival now'; if (!alone()) btns.append(turn);
      if (w) addWinOver(btns, x, w);
    }
  }
  const key = `${kind} ${x.id}${dock && !tool ? ` ${topic}` : ''}`, inner = () => box.querySelector('.cols') ?? box, top = box.dataset.of === key ? inner().scrollTop : 0; box.innerHTML = html; if (tools.childElementCount) box.prepend(tools); box.append(btns); if (dock) { const head = document.createElement('header'), own = (what) => btns.querySelectorAll(`:scope > ${what}`); head.append(box.querySelector('h3'), ...own('.topics'), ...own('.placing'), ...own('.side')); box.prepend(head); } box.dataset.of = key; inner().scrollTop = top; if (dock) box.classList.toggle('mine', mine); if (dock && docked !== x.id) uncoverTown(x); docked = dock ? x.id : null; // (it stays where it was scrolled to)
}
/** One of your ships attacks a rival or a pirate, after a look at the odds. */
function attackButton(x, t) {
  const name = t.player == null ? 'the pirates' : `${NAMES[t.player]}'s ship`, chance = `${Math.round(t.odds * 100)}%`, b = button(`${pirateIcon()} Attack ${name} · ${chance}`, !busy, () => ask(`Attack ${name}?`, `Your chance to win is ${chance}. The winner takes the cargo and is damaged. The loser sinks. This can't be undone.`, [['Attack', () => fight(x.id, t.id, name)], ['Cancel']]));
  b.title = 'Healthy ships are stronger, and so are those of a kingdom with more offense'; return b;
}
async function fight(id, target, name) {
  if (busy) return; const mine = NAMES[game.ship(id).player], rival = game.ship(target)?.player, at = game.ship(target)?.cell, f = game.attack(id, target); if (!done(f)) return;
  if (net.on && rival != null) tell(rival, 'ship', `${NAMES[game.s.current]} attacked one of your ships. ${f.won ? 'It sank' : `It won, with ${f.hp}% health left`}.`, at); // (at one computer everybody sees it)
  net.changed({ k: 'fight', id, target, loser: f.loser });
  busy = true; lock(true);
  try { await view.attack?.(id, target); await view.attack?.(target, id); await view.sinkShip?.(f.loser); } catch (err) { console.error(err); }
  busy = false; lock(false); const loot = Object.keys(f.loot).length ? price(f.loot) : '';
  toast(f.won ? `${mine} wins and sinks ${name}!${loot ? ` Taken: ${loot}.` : ' There was no cargo on board.'} ${f.hp}% health left.` : `${mine}'s ship is lost.${loot ? ` The winner takes ${loot}.` : ''}`, 9000); if (!f.won) picked = null; refresh();
}
const healthBar = (x) => `<div class="health" title="Health"><i style="width:${x.hp}%" class="${x.hp <= 30 ? 'low' : ''}"></i><span>${x.hp}% health</span></div>`;
function repairButton(kind, x) {
  const why = game.repairBlocker(kind, x.id), b = button(`Repair ${bill(game.repairCost(kind, x), why === 'goods' ? game.stock(x.player ?? game.s.current, game.map.island[game.payerOf(kind, x).cell]) : null)}`, !why, () => { if (done(game.repair(kind, x.id))) toast('Repaired.'); refresh(); });
  b.title = why === 'port' ? 'Ships are repaired at your own harbor, if it isn\'t damaged' : why === 'goods' ? 'You need more goods for this' : 'Takes no time'; return b;
}
/** How many workers of a town are at home without a job. */
const resting = (t) => game.idle(t.player).filter((w) => w.home === t.id && game.inTown(w)).length;
/** Finished or growing refineries on a worker's island where nobody works yet: [[settlement, refinery]] */
const openings = (w) => game.settlementsOf(w.player).filter((t) => game.inReach(w, t.cell)).flatMap((t) => t.refineries.filter((r) => r.good !== 'silo' && !game.staffOf(t.id, r.slot)).map((r) => [t, r]));
/** The silos of a town, which can be raised. */
function siloList(t, mine) {
  const list = document.createElement('div'); list.className = 'refineries';
  game.silos(t).forEach((r, k) => {
    const row = document.createElement('div'), ready = r.stage >= BUILD_TURNS;
    row.innerHTML = `<span></span><span><b>Silo${ready ? `, level ${r.level} of ${Math.max(r.level, SILO_LEVELS)}` : ''}</b><small>${ready ? `Room for ${game.siloRoom(r)} goods` : `Being built, ${plural(BUILD_TURNS - r.stage, 'turn')} to go`}</small></span>`;
    if (mine && ready && r.level < SILO_LEVELS && game.active) { const b = button(`Raise ${bill(game.raiseCost(r), game.stock(t.player, t.island))}`, game.canRaise(t.id, k), () => { const x = game.raiseSilo(t.id, k); if (done(x, 'You need more goods for this.')) toast(`The silo is now level ${x.level}.`); refresh(); }); b.title = `Room for ${SILO_ROOM} more goods`; row.append(b); }
    list.append(row);
  });
  return list;
}
/** A picture of a building or refinery in the color of its owner. */
const picture = (kind, player) => `<img src="${buildingPicture(engine.renderer, kind, COLORS[player])}" alt="">`;
/** What can be built onto a town (shelf: 'refineries' or 'town' for the other buildings), as cards with a picture, the squares it takes, its effect and its price. */
function buildMenu(x, free, shelf, brief) {
  const box = document.createElement('div'), room = new Map(), st = game.stock(x.player, x.island); box.className = 'build';
  const fits = (g) => { const k = String(BUILDINGS[g] ? [...BUILDINGS[g].size].sort() : REFINERY_TILES[g] === 2 ? [1, 2] : [1, 1]); if (!room.has(k)) room.set(k, game.refinerySpots(x.id, g).length > 0); return room.get(k); };
  const all = [...MADE, ...Object.keys(BUILDINGS)], some = free > 0 && all.some((g) => !(BUILDINGS[g]?.needs && BUILDINGS[g].needs !== x.kind) && fits(g));
  if (!some) { box.innerHTML = `<p>${free > 0 ? `<span class="lack">No room is left</span> around this ${x.kind}. Roads, workshops, fields and water are in the way.` : `All ${SLOTS[x.kind]} places are taken.${x.kind === 'town' ? ` A city has ${SLOTS.city}.` : ''}`}</p>`; return box; }
  const group = (note, list) => {
    const grid = document.createElement('div'); brief.innerHTML += `. ${note}`; grid.className = 'cards'; box.append(grid);
    for (const g of list) {
      const b = BUILDINGS[g], [w, h] = b ? b.size : [1, REFINERY_TILES[g]], cost = shopCost(g), city = !!b?.needs && b.needs !== x.kind, room = city || fits(g), pays = Object.entries(cost).every(([r, n]) => st[r] >= n), card = document.createElement('button'); card.type = 'button'; card.className = `card${city ? ' later' : ''}`; card.disabled = city || !room || !pays; card.dataset.build = g;
      card.innerHTML = `<span class="pic">${picture(g, x.player)}</span><b>${cap(shopName(g))}</b>${b ? '' : `<span class="turns">${becomes(g)}</span>`}${b ? `<small>${effectText(b)}${b.trade && !city && !game.marketHarbor(x) ? '. <span class="lack">No harbor yet</span>' : ''}</small>` : ''}<span class="cost">${b ? Object.entries(cost).map(([r, n]) => `<span class="${st[r] < n ? 'lack' : ''}">${n}${good(r)}</span>`).join(' ') : ''}<i class="size" style="--w:${Math.max(w, h)}" title="Takes ${w} × ${h} squares">${'<u></u>'.repeat(w * h)}</i></span>${city ? '<em>Only in a city</em>' : !room ? '<em>No room left</em>' : ''}`;
      card.title = `${b ? `${cap(b.name)}: ${effectText(b).toLowerCase()}. It needs no worker${b.trade && !game.marketHarbor(x) ? '. Without a harbor it has no effect' : ''}` : `${cap(REFINERY_NAMES[g])}: a ${TRADES[g]} turns ${REFINE_RATE} ${RESOURCE_INFO[RAW_OF[g]].label.toLowerCase()} into ${REFINE_RATE} ${RESOURCE_INFO[g].label.toLowerCase()} per turn`}. ${city ? 'Only cities can build it' : !room ? `It needs ${w} × ${h} squares, and there is no such place left here` : !pays ? 'You need more goods for it' : `It takes ${w} × ${h} squares`}.`;
      card.classList.toggle('on', tool?.refinery?.good === g); card.onclick = () => { setTool(tool?.refinery?.good === g ? null : { refinery: { home: x.id, good: g } }); if (tool?.refinery && !sites.length) { toast(`No room for a ${shopName(g)} around this ${x.kind}.`); setTool(null); } }; grid.append(card);
    }
  };
  if (shelf === 'refineries') group(`Each costs ${bill(COSTS.refinery, game.stock(x.player, x.island))} and needs a worker.`, MADE); else { const later = (k) => !!BUILDINGS[k].needs && BUILDINGS[k].needs !== x.kind; group('They need no worker.', Object.keys(BUILDINGS).sort((a, b) => later(a) - later(b))); }; return box;
}
/** What a building does, in a few words. */
const effectText = (info, level = 1) => { const b = Object.fromEntries(Object.entries(info).map(([k, v]) => [k, typeof v === 'number' ? v * level : v])); return [b.offense && `+${b.offense} offense`, b.defense && `+${b.defense} defense`, b.happiness && `+${b.happiness} happiness`, b.treat && `+${b.treat} happiness`, b.trade && `Merchants come ${1 + b.trade * MARKET} times as often`, b.guard && `No fire damage ${b.guard} squares around it`, b.lessons && `Refineries here work ${b.lessons}% better`].filter(Boolean).join(', '); };
/** The other buildings of a town, those without workers. */
function buildingList(t, mine) {
  const list = document.createElement('div'); list.className = 'refineries';
  for (const b of t.buildings) {
    const row = document.createElement('div'), info = BUILDINGS[b.kind]; row.innerHTML = `<span class="chain">${picture((b.level ?? 1) > 1 ? `${b.kind}2` : b.kind, t.player)}</span><span><b>${cap(info.name)}</b><small class="${b.damaged ? 'lack' : ''}">${b.stage < BUILD_TURNS ? `Being built, ${plural(BUILD_TURNS - b.stage, 'turn')} to go` : b.damaged ? 'Damaged, no effect' : `${(b.level ?? 1) > 1 ? 'Two stories. ' : ''}${effectText(info, b.level ?? 1)}${b.rising ? `<br>Another story in ${plural(b.rising, 'turn')}` : ''}`}</small></span>`;
    const why = mine && !b.damaged ? game.growBlocker(b.id) : 'turn'; if (!why || why === 'goods') { const up = button(`${picture(`${b.kind}2`, t.player)}<span>Add a story</span> ${bill(game.growCost(b), game.stock(t.player, t.island))}`, !why, () => { if (done(game.growBuilding(b.id))) toast(`The ${info.name} gets another story in ${BUILD_TURNS} turns.`); refresh(); }); up.title = `Doubles its effect: ${effectText(info, 2)}. It goes on working meanwhile, and takes no more room`; const jobs = document.createElement('div'); jobs.className = 'jobs'; jobs.append(up); row.append(jobs); }
    if (mine && b.damaged) row.append(repairButton('building', b)); row.onmouseenter = () => pieces.ring(b.cells[0]); row.onmouseleave = () => { if (picked?.kind === 'settlement') ringPicked(t); }; list.append(row);
  }
  return list;
}
/** The refineries of a town: what they make, who works there, and a switch to save the raw goods. */
function refineryList(t, mine) {
  const list = document.createElement('div'); list.className = 'refineries'; const making = new Map(game.refining(t.player).filter((m) => m.home === t.id).map((m) => [m.slot, m.amount]));
  const helper = mine && game.active ? game.helper(t.id) : null; // the free worker who is here first
  for (const r of t.refineries) {
    if (r.good === 'silo') continue;
    const row = document.createElement('div'), staff = game.staffOf(t.id, r.slot), raw = RAW_OF[r.good], n = making.get(r.slot);
    const text = r.stage < BUILD_TURNS ? `Being built, ${plural(BUILD_TURNS - r.stage, 'turn')} to go${staff ? '' : ', no worker yet'}` : !staff ? 'Nobody works here' : !staff.inside ? 'The worker is on the way' : r.paused ? 'Paused' : n ? `Turns ${n} into ${n} per turn` : `Waiting for ${RESOURCE_INFO[raw].label.toLowerCase()}`;
    row.innerHTML = `<span class="chain">${picture(r.good, t.player)}</span><span><b>${cap(REFINERY_NAMES[r.good])}</b> <span class="turns">${becomes(r.good)}</span><small>${text}</small>${staff && r.stage >= BUILD_TURNS ? `<small title="How much more or less it makes than usual. It follows the happiness of the town where the worker lives, and schools here add to it">Efficiency adjustment ${percent(game.refineryEfficiency(t.id, r.slot))}</small>${staff.worker.home !== t.id ? `<small>The worker lives in ${game.settlement(staff.worker.home)?.name}</small>` : ''}` : ''}</span>`;
    if (mine && game.active) {
      const jobs = document.createElement('div'); jobs.className = 'jobs'; row.append(jobs);
      if (!staff) { const b = button('Send a free worker', !!helper, () => { const d = game.staff(helper.worker.id, r.slot, t.id); if (done(d)) toast(d.turns ? `The ${TRADES[r.good]} is on the way, ${plural(d.turns, 'turn')} to go.` : `The ${TRADES[r.good]} starts work.`); refresh(); }); b.title = helper ? (helper.turns ? `The closest one needs ${plural(helper.turns, 'turn')} to get here` : 'Somebody is resting here') : 'Nobody is free. Send a worker home from another job first'; jobs.append(b); }
      else {
        const s = button(r.paused ? 'Resume' : 'Pause', r.stage >= BUILD_TURNS, () => { done(game.pause(t.id, r.slot)); refresh(); }); s.title = `Pause to save ${RESOURCE_INFO[raw].label.toLowerCase()} for building`;
        const b = button('Send home', true, () => { const d = game.staff(staff.worker.id); if (done(d, 'There is no way home from here.')) toast(`The ${TRADES[r.good]} is free for another job. The ${REFINERY_NAMES[r.good]} stays, but stands still.`); refresh(); }); b.title = 'The worker is free for another job. The refinery stays'; jobs.append(s, b);
      }
    }
    list.append(row);
  }
  return list;
}
let lensOpen = false, gridKey = null;
/** What was last on in the lens, kept apart from the game: { lens, grid }. The lens opens with it again. */
const LENS_KEY = `${SAVE}-lens`;
let lensWas = { lens: 'kingdoms', grid: false, hide: [] }; // hide = yields that are unticked
try { const k = JSON.parse(localStorage.getItem(LENS_KEY)); if (k && (k.grid || LENSES[k.lens])) lensWas = { lens: LENSES[k.lens] ? k.lens : null, grid: !!k.grid, hide: RAW.filter((r) => k.hide?.includes(r)) }; } catch { /* nothing kept */ }
function keepLens() { if (lens || squaresOn) Object.assign(lensWas, { lens, grid: squaresOn }); try { localStorage.setItem(LENS_KEY, JSON.stringify(lensWas)); } catch { /* private window */ } }
function drawGrid() { const key = squaresOn || tool?.field ? `${seed} ${game.s.current} ${game.seen.reduce((a, b) => a + b, 0)}` : null; if (key !== gridKey) { gridKey = key; pieces.grid(key ? game : null); } }
function drawLens() {
  const box = $('lens'), on = LENSES[lens]; view.setLens?.(on ? on.cells(game) : null); box.innerHTML = ''; drawGrid();
  const b = button('Lens', true, () => { lensOpen = !lensOpen; lens = lensOpen ? lensWas.lens : null; squaresOn = lensOpen && lensWas.grid; drawLens(); }); b.classList.toggle('on', lensOpen); box.classList.toggle('open', lensOpen); b.title = 'Color the land to see who owns it, what it yields, where goods are shared, how steep or how high it is';
  if (lensOpen) {
    const row = document.createElement('div'), legend = document.createElement('div'); row.className = 'btns'; legend.className = 'legend';
    for (const [key, l] of Object.entries(LENSES)) { const x = button(l.name, true, () => { lens = key === lens ? null : key; keepLens(); drawLens(); }); x.classList.toggle('on', key === lens); row.append(x); }
    const q = button('Grid', true, () => { squaresOn = !squaresOn; keepLens(); drawLens(); }); q.classList.toggle('on', squaresOn); row.append(q);
    legend.innerHTML = (on ? on.legend(game) : '') + (squaresOn ? `<small style="display:block;margin-top:6px">Sizes in squares<br>Town: 2 by 2 · Field or pasture: up to ${FIELD_MAX}<br> Road pack: ${ROAD_PACK}<br>Harbor waters: ${Math.round(WATERS / game.map.grid.cell)} around the jetty<br>A worker walks ${Math.round(SPEED.land / game.map.grid.cell)} per turn, ${Math.round(SPEED.road / game.map.grid.cell)} on roads</small>` : ''); box.append(row, legend);
    const tick = (hide) => { lensWas.hide = hide; keepLens(); drawLens(); }, all = legend.querySelector('.all'); if (all) row.append(all), all.onclick = () => tick(lensWas.hide.length ? [] : [...RAW]);
    for (const c of legend.querySelectorAll('[data-good]')) c.onchange = () => { const r = c.dataset.good; tick(c.checked ? lensWas.hide.filter((x) => x !== r) : [...lensWas.hide, r]); $('lens').querySelector(`[data-good="${r}"]`)?.focus(); };
  }
  box.append(b);
}
/** Why a button for something new is gray: the goods that are missing here. '' = none. */
function lacking(cost, p) {
  const st = game.stock(p, island), few = Object.entries(cost).filter(([r, n]) => st[r] < n).map(([r, n]) => `${tidyUp(n - st[r])} more ${RESOURCE_INFO[r].label.toLowerCase()}`);
  return few.length ? `You need ${few.join(', ').replace(/, ([^,]*)$/, ' and $1')} ${here(island)}.` : '';
}
const tidyUp = (n) => Math.ceil(2 * n) / 2; // (food comes in halves)
function drawBar(p, over) {
  const bar = $('bar'), setup = game.s.phase === 'setup' || !net.acting, c = COLORS[p], st = game.stock(p, island); bar.innerHTML = ''; // (what is missing is red, unless a voucher or the goods on a ship pay for it)
  const add = (icon, name, cost, on, active, act) => { const b = button(`${icon}${name}${cost ? `<span class="cost">${bill(cost, on ? null : st)}</span>` : ''}`, on, act); b.className = `tool${active ? ' on' : ''}`; bar.append(b); };
  const tell = (on, why, text = '') => { bar.lastChild.title = on ? text : `${why} ${text}`.trim(); }; // a gray button says why first
  if (!setup && !over) {
    add(roadIcon(), 'Road', COSTS.road, game.canRoad(p, island), tool === 'road', () => { picked = null; setTool(tool === 'road' ? null : 'road'); }); tell(game.canRoad(p, island), lacking(COSTS.road, p), `The price is for ${ROAD_PACK} squares. Squares you don't use become a voucher.`); { const v = game.player.voucher, tag = document.createElement('span'); tag.className = 'cost'; tag.textContent = v ? `+ ${v} on voucher` : `per ${ROAD_PACK} squares`; bar.lastChild.append(tag); }
    add(stoneRoadIcon(), 'Stone road', { ore: 1 }, game.canPave(p, island), tool === 'pave', () => { picked = null; setTool(tool === 'pave' ? null : 'pave'); }); tell(game.canPave(p, island), game.roadsOf(p).every((r) => r.cells.every((k) => game.s.stone[k])) ? (game.roadsOf(p).length ? 'All your roads are paved.' : 'You have no roads yet.') : lacking({ ore: 1 }, p), `Paves one of your roads. 1 stone is enough for ${PAVE_PACK} squares, a bridge takes ${BRIDGE_STONE}. Goods roll ${LOAD_SPEED} squares per turn on dirt and ${LOAD_SPEED * STONE_FASTER} on stone, and travelers are twice as fast, too.`); { const v = game.player.gravel, tag = document.createElement('span'); tag.className = 'cost'; tag.textContent = v ? `+ ${v} on voucher` : `per ${PAVE_PACK} squares`; bar.lastChild.append(tag); }
    add(townIcon(c), 'Town', COSTS.town, game.canTown(p, island), tool === 'town', () => { picked = null; setTool(tool === 'town' ? null : 'town'); if (tool === 'town' && !spots.size) toast('No room for a town inside your borders right now. More workers in a town make its border grow.'); }); tell(game.canTown(p, island), lacking(COSTS.town, p));
  }
  if (!setup && !over) {
    add(harborIcon(c), 'Harbor', COSTS.harbor, game.canHarbor(p, island), tool === 'harbor', () => { picked = null; setTool(tool === 'harbor' ? null : 'harbor'); if (tool === 'harbor' && !spots.size) toast(SITES.harbor.none); }); tell(game.canHarbor(p, island), lacking(COSTS.harbor, p), 'Ships are built here: click a finished harbor');
    add(lighthouseIcon(c), 'Lighthouse', COSTS.lighthouse, game.canLighthouse(p, island), tool === 'lighthouse', () => { picked = null; setTool(tool === 'lighthouse' ? null : 'lighthouse'); if (tool === 'lighthouse' && !spots.size) toast(SITES.lighthouse.none); }); tell(game.canLighthouse(p, island), lacking(COSTS.lighthouse, p), 'Clears the fog far around it, and warns you of tornados and high waves nearby, one turn ahead');
  }
  if (!setup && !over) { add(dozerIcon(), 'Bulldozer', null, game.active, tool === 'doze', () => { picked = null; setTool(tool === 'doze' ? null : 'doze'); }); bar.lastChild.title = 'Removes what you have built, the latest upgrade first. Half of the price comes back, rounded down'; const tag = document.createElement('span'); tag.className = 'cost'; tag.textContent = 'half comes back'; bar.lastChild.append(tag); }
  const back = document.createElement('div'); back.className = 'back'; $('undo').disabled = !game.undoStack.length; $('undo').title = game.undoStack.length ? 'Undo' : 'Nothing to undo in this turn';
  if (!setup && !over) bar.append(back), back.append(Object.assign(button('Cancel', !!(tool || picked), () => { picked = null; setTool(null); }), { title: tool || picked ? 'Cancel everything that is selected, without building or removing anything (Esc)' : 'Nothing is selected.' })); // (in the setup every step has to be done)
  if (net.on && (over || !net.acting)) { drawNetFinish(over); return drawCrew(p, setup || over); }
  const end = over ? button('New game', true, () => { location.reload(); }) : Object.assign(button('End turn', !game.endTurnBlocker(), endTurn), { title: { town: 'Place your town first.', road: 'Build your free roads first.' }[game.endTurnBlocker()] ?? '' }); end.classList.add('go'); $('finish').replaceChildren(...(over ? [Object.assign(button('Continue', true, playOn), { title: 'Play on with everything as it is' })] : []), end);
  drawCrew(p, setup || over);
}
function undo() { const { kind, id } = picked ?? {}; game.undo(); picked = kind === 'settlement' && game.settlement(id)?.player === game.s.current ? { kind, id } : null; save(); setTool(null); }
$('undo').innerHTML = undoIcon(); $('undo').onclick = undo;
/** The button that sends free workers to work, below the goods. */
function drawCrew(p, off) {
  const box = $('crew'), n = game.idle(p).length, free = net.acting ? freeWorker() : null; box.hidden = off && (net.acting || game.s.phase === 'setup'); if (box.hidden) return;
  const b = button(`${workerIcon(COLORS[p])}<span>Worker<small>${n ? `${n} free` : 'all at work'}</small></span>${n ? `<b class="badge">${n}</b>` : ''}`, !!free, () => { picked = null; setTool(tool?.worker ? null : { worker: free.id, any: true }); if (tool?.worker && !spots.size) toast('No room for a workshop beside your roads. Build another road first.'); });
  b.title = n ? 'Send a free worker to work: choose a glowing spot beside your roads' : 'Nobody is free. A new home brings a new worker'; b.classList.toggle('on', !!tool?.worker);
  const all = button(`${cityIcon(COLORS[p])}<span>Statistics<small>buildings, goods</small></span>`, true, () => overview()); all.title = 'All your buildings, and where your goods come from and go to'; box.replaceChildren(b, all);
}
let page = 'buildings'; // the tab of the overview that was open last
/** The large menu with all buildings and the way of the goods. */
function overview(tab = page, at = island) {
  if (busy) return; const p = game.s.current;
  const d = showOverview(game, p, { at, tab, good, parts, color: COLORS[p], picture: (kind) => picture(kind, p), effect: effectText, name: storeName, weather: (k) => WEATHER_TEXT[k][1].toLowerCase(), choose: (i) => { island = i; refresh(); }, keep: (i, r, on) => { if (done(game.setKeep(i, r, on))) refresh(); },
    pause: (kind, id, slot) => { done(kind === 'worker' ? game.pauseWork(id) : game.pause(id, slot)); refresh(); },
    pick: (kind, id) => { const x = kind === 'worker' ? game.worker(id) : kind === 'settlement' ? game.settlement(id) : game.s[kind === 'harbor' ? 'harbors' : 'lighthouses'].find((h) => h.id === id); picked = kind === 'lighthouse' ? null : { kind, id }; setTool(null); goTo(x.target != null && x.build ? x.target : x.cell); } });
  d.addEventListener('click', () => { page = d.querySelector('[data-tab].on')?.dataset.tab ?? page; });
}

// ---------- mouse ----------
const cellUnder = (e) => { const p = (tool === 'doze' && pieces.building(e.clientX, e.clientY)) || view.pick(e.clientX, e.clientY); return p ? game.map.grid.cellAt(p.x, p.z) : seaUnder(e); };
/** The cell of the sea surface under the pointer. */
function seaUnder(e) {
  const cam = engine.camera, b = engine.canvas.getBoundingClientRect(), v = cam.position.clone().set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2, 0.5).unproject(cam).sub(cam.position);
  if (v.y >= 0) return -1; const t = -cam.position.y / v.y; return game.map.grid.cellAt(cam.position.x + v.x * t, cam.position.z + v.z * t);
}
let down = null, last = -1, waiting = null;
engine.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
engine.canvas.addEventListener('pointerup', (e) => {
  if (!game || busy || (net.on && conn.offline) || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) { down = null; return; }
  down = null; const cell = cellUnder(e);
  if (tool?.field) { // corners of the outline
    const c = cornerUnder(e); if (!c) return; if (corners.length > 2 && same(c, corners[0])) return useField();
    if (!corners.some((k) => same(k, c))) corners.push(c); return refresh();
  }
  if (cell >= 0 && (game.s.winner == null || !tool)) click(cell, view.personAt(e.clientX, e.clientY)); else if (!tool) { picked = null; refresh(); }
});
engine.canvas.addEventListener('pointermove', (e) => { // at most once per picture
  if (!game || busy || down || e.buttons) return;
  if (!waiting) requestAnimationFrame(() => { const ev = waiting; waiting = null; if (game && !busy && !down) hover(ev); });
  waiting = e;
});
engine.canvas.addEventListener('pointerleave', () => { tip(null, null); if (game && !busy) { preview(null); if (tool === 'doze') pieces.road([]); last = -1; } });
/** The square closest to the mouse with something on it that the bulldozer knows, or null. */
function rubble(cell) {
  const { grid } = game.map; if (game.demolishAt(cell)) return cell;
  return grid.within(cell, 0.2).sort((a, b) => grid.distance(a, cell) - grid.distance(b, cell)).find((c) => game.demolishAt(c)) ?? null;
}
/** What the bulldozer removes at the mouse, what comes back, and what goes wrong without it. */
function dozeText(plan) {
  if (plan.blocker) return `${cap(plan.text)}<br><span class="lack">${plan.blocker}</span>`;
  return `<b>Remove:</b> ${plan.text}<br>${sumOf(plan.refund ?? {}) ? `You get back ${price(plan.refund)}` : 'Nothing comes back'}${plan.note ? `<br><small>${plan.note}</small>` : ''}${plan.warning ? `<br><span class="lack">${plan.warning}</span>` : ''}`;
}
/** See-through town and road under the mouse. */
function preview(town, road = null, ok = true, refinery = null, shore = null) {
  const player = game.s.current;
  view.setPreview(town == null && !road && !refinery && !shore ? null : { ...(shore && { [shore.kind]: { cell: shore.cell, player } }), refinery: refinery && { ...refinery, player }, town: town == null ? null : { cell: town, kind: 'town', player, silos: [{ level: game.s.phase === 'setup' ? SILO_START : SILO_NEW }] }, road: road && { cells: road.cells, player }, ok }, COLORS);
}
function showSite(site) { const { home, good } = tool.refinery, cell = game.settlement(home).cell;
  if (good === 'story') { return view.setPreview(site ? { building: { cell, kind: 'home', tiles: site.tiles, player: game.s.current, level: site.stories + 1 }, ok: !game.homeBlocker(home) } : null, COLORS); }
  if (BUILDINGS[good] || good === 'home') view.setPreview(site ? { building: { cell, kind: good, tiles: site.tiles, player: game.s.current, ...(good === 'home' && { level: 1 }) }, ok: !(good === 'home' ? game.homeBlocker(home) : game.buildingBlocker(home, good)) } : null, COLORS); else preview(null, null, game.canRefinery(home, good), site && { cell, good, tiles: site.tiles }); }
const awayText = (way) => (way.turns === 1 ? 'Gets there in this turn' : `${plural(way.turns, 'turn')} away`);
function hover(e) {
  if (!tool) { const who = game.s.merchants.length ? view.personAt(e.clientX, e.clientY) : null, m = who?.type === 'merchant' && game.merchant(who.id); return tip(e, m ? merchantText(m) : skyText(cellUnder(e))); }
  if (tool.field) { const c = cornerUnder(e), plan = showField(c); return tip(e, corners.length > 2 && same(c, corners[0]) ? `Click to finish · ${fieldText(game.worker(tool.field), plan)}` : corners.length < 2 ? 'Click the corners around the squares you want' : fieldText(game.worker(tool.field), plan)); }
  const cell = cellUnder(e); if (cell < 0) { last = -1; preview(null); if (tool === 'doze') pieces.road([]); if (tool.area) pieces.circle(null); return tip(null, null); }
  if (tool.area) { const plan = showArea(cell); last = cell; return tip(e, areaText(plan)); }
  if (tool === 'doze') {
    if (cell !== last) { const c = rubble(cell); hover.doze = c == null ? null : game.demolishAt(c); pieces.road(hover.doze?.tiles ?? [], !!hover.doze?.blocker); }
    tip(e, hover.doze ? dozeText(hover.doze) : 'Point at something you have built');
  } else if (tool === 'pave') {
    const c = snap(cell, 0.4); if (cell !== last) { hover.pave = c == null ? null : game.pavePlan(c); view.previewPaving?.(hover.pave?.cells.length ? hover.pave.cells : null, !!hover.pave?.ok); } tip(e, hover.pave ? paveText(hover.pave, game.stock(game.s.current, game.map.island[c])) : 'Point at one of your roads');
  } else if (tool === 'road') {
    const way = cell === last ? hover.way : roadPlan(cell); hover.way = way; if (cell !== last) preview(null, way, !!way?.ok);
    tip(e, way ? (game.s.phase === 'setup' ? 'Free' : roadText(way, game.stock(game.s.current, game.map.island[cell]))) : 'No road can go here');
  } else if (tool === 'town') {
    if (cell !== last) { const c = snap(cell, 0.2) ?? cell; hover.town = c; hover.plan = game.townPlan(c); preview(game.map.terrain[c] ? c : null, hover.plan.road, hover.plan.ok); }
    const plan = hover.plan, c = hover.town, ship = !plan.blocker && game.s.phase === 'main' && game.landing(c) && !game.townSource(c)?.stock && !!game.settlerShip(c);
    const over = game.map.terrain[c] ? view.screenAt(c, 0.35) : null; // the label stays clear of the see-through town
    tip(over ? { clientX: over.x, clientY: over.y } : e, plan.blocker ? game.map.terrain[c] || plan.blocker === 'fog' ? TOWN_TEXT[plan.blocker] : null : (game.s.phase === 'setup' ? 'Town · free' : ship ? `Town · paid with the goods on your ship${landText(game.map.island[c]) ? `<br>${landText(game.map.island[c]).trim()}` : ''}` : `${plan.road ? 'Town and road' : 'Town'} · ${bill(plan.cost, game.stock(game.s.current, game.map.island[c]))}`) + (game.goodAt(c) === 'wood' ? '<br>The forest around it is cut down: no timber there' : ''));
  } else if (SITES[tool]) {
    if (cell !== last) { const c = snap(cell, 0.3) ?? cell; hover.town = c; hover.plan = SITES[tool].plan(c); preview(null, hover.plan.road, hover.plan.ok, null, hover.plan.blocker ? null : { kind: tool, cell: c }); }
    const plan = hover.plan, over = plan.blocker ? null : view.screenAt(hover.town, 0.35);
    tip(over ? { clientX: over.x, clientY: over.y } : e, plan.blocker ? SITES[tool].text(plan.blocker) : `${SITES[tool].name}${plan.road ? ' and road' : ''} · ${bill(plan.cost, game.stock(game.s.current, game.map.island[hover.town]))}`);
  } else if (tool.refinery) {
    const { home, good: g } = tool.refinery; if (g === 'story') { const h = homeAt(); if (h !== hover.home) showSite(hover.home = h); } else if (cell !== last) showSite(siteAt(cell) ?? sites[0]);
    tip(e, siteAt(cell) ? `${shopText(g)} · ${bill(shopCost(g, home), game.stock(game.s.current, game.settlement(home).island))}` : g === 'story' ? 'Point at one of the marked homes' : 'Choose a place beside the town');
  } else if (tool.ship) {
    if (cell !== last) { const c = anchorage(cell); hover.way = c == null ? null : game.passage(tool.ship, c); pieces.road(hover.way?.cells.filter((_, k) => k % 2 === 0) ?? [], true); }
    const stop = hover.way && inDanger(stopOn(hover.way, game.ship(tool.ship).used), game.s.current); tip(e, hover.way ? `${awayText(hover.way)}${stop ? `<br><span class="lack">${stop} coming there!</span>` : ''}` : null);
  } else if (tool.rider && !tool.turn) {
    if (cell !== last) { const c = landfall(cell); hover.to = c; hover.way = c == null ? null : game.rideWay(tool.rider, c); pieces.road(hover.way?.cells.filter((c, k) => k % 2 === 0 && game.seen[c]) ?? [], true); } // (nothing shows how the land lies under the fog)
    tip(e, hover.way ? `${awayText(hover.way)}${game.seen[hover.to] ? '' : ' · unexplored'}` : hover.to === game.rider(tool.rider).cell ? 'The rider is here' : hover.to == null ? 'Riders need land' : 'The rider can\'t get there');
  } else {
    const c = snap(cell, 0.4);
    if (c == null) { hover.spot = null; preview(null); pieces.ring(null); const why = tool.worker && game.map.terrain[cell] && game.seen[cell] && SHOP_TEXT[game.houseBlocker(goer(cell), cell, FISH())]; tip(e, why || null); } else {
      pieces.ring(c);
      if (tool.worker) {
        const w = game.worker(goer(c)), fish = trade === 'fish', r = fish ? 'fish' : game.goodAt(c), main = game.s.phase === 'main';
        if (c !== hover.spot) { hover.spot = c; hover.turns = game.turnsTo(w.cell, c); hover.way2 = game.route(c)?.turns ?? 0; if (fish) preview(null, null, true, null, { kind: 'fishing', cell: c }); hover.brings = fish ? game.catchRate(c, game.groundFor(c, w.player, w.id), w.player) : game.hasField(c) ? game.fieldParts(r, game.suggestField(c)) / FIELD_SHARE : r === 'wood' ? game.cutRate(c, c, w.player) : game.yieldAt(c); }
        tip(e, `${cap(TRADES[r])} · ${parts(hover.brings)}${good(r)} per turn${main && hover.way2 > 1 ? `, on the road for ${hover.way2} turns` : ''}${!fish && game.hasField(c) ? ', more once you adjust it' : r === 'wood' && !fish ? ', less as the forest is cut' : fish ? ', less as the fish run out' : ''}${main ? ` · ${plural(hover.turns, 'turn')} to get there` : ''}${MADE.filter((f) => RAW_OF[f] === r).map((f) => `<br><small>${good(r)} ${RESOURCE_INFO[r].label} ${ARROW} ${good(f)} ${RESOURCE_INFO[f].label} in a ${REFINERY_NAMES[f]}</small>`).join('')}`);
      }
      else if (game.s.settlements.some((x) => x.cell === c)) { const t = game.s.settlements.find((x) => x.cell === c); tip(e, `<b>${t.name}</b>${star(game, t)}<br>${NAMES[t.player]}'s ${t.kind}${game.capital(t.player) === t ? ' and capital' : ''} · offense ${game.offense(t)} · defense ${game.defense(t)}${t.kind === 'city' ? ', counts double' : ''}`); }
      else { const w = game.s.workers.find((x) => x.cell === c); tip(e, w ? `${NAMES[w.player]}'s ${TRADES[game.goodOf(w)]} · costs ${game.workerPrice(w)}${good('crystal')}` : null); }
    }
  }
  last = cell;
}
addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !game || busy || !$('turn').hidden || document.querySelector('dialog[open]')) return;
  const chosen = picked || corners.length || (tool && game.s.phase !== 'setup'); // (the setup always has a tool)
  if (chosen) { picked = null; setTool(null); } else if (!e.repeat) { e.preventDefault(); showMenu(); } // (without preventDefault the same key press could close the menu again)
});

// a quiet landscape behind the menu
{ const { map, relief } = generateMap(seed, { islands: 1, rivers, cliffs, rocks }); view.show(map, relief); }
