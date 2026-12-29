// Everything visible of a map. new WorldView(engine).show(map, relief)
import * as THREE from 'three';
import { QUALITY } from '../core/engine.js';
import { createTerrain } from './terrain.js';
import { raisePeaks, DETAIL } from './peaks.js';
import { createSea } from './sea.js';
import { createPlants, materials as plantMaterials } from './plants.js';
import { createBorders } from './borders.js';
import { setLens, updateLens, resetLens } from './lens.js';
import { createLabels } from './labels.js';
import { cellSlopes } from '../map/relief.js';
import { createPreview } from './preview.js';
import { createFog } from './fog.js';
import { createPeople } from './people.js';
import { createDeliveries } from './deliveries.js';
import { createSettlements, CLEARING } from './settlements.js';
import { createFields } from './fields.js';
import { townMiddle } from '../map/townPlan.js';
import { createHarbors } from './harbors.js';
import { createWrecks } from './wrecks.js';
import { createFishGrounds } from './fishGrounds.js';
import { createWeather } from './weather.js';
import { createTornados } from './tornados.js';
import { createRivers } from './rivers.js';
import { createRocks } from './rocks.js';
import { createCaves } from './caves.js';
import { createBanks } from './banks.js';
import { createLush } from './lush.js';
import { createCircle } from './circle.js';
import { createBurnt } from './burnt.js';
import { createMerchants } from './merchants.js';
import { pirateModel } from './pirateModel.js';
import { createLighthouses } from './lighthouses.js';
import { createEffects } from './effects.js';
import { createSealife } from './sealife.js';
import { createLoyalty } from './loyalty.js';
import { buildingPicture } from './pictures.js';
import { createRoads, highlightRoads, ROAD_WIDTH } from './roads.js';
import { seasonLand, setSeasonDay, updateSeason, seasonNow } from './season.js';
import { createAvalanches } from './avalanche.js';
import { createSnowfall } from './snowfall.js';
import { createBees } from './bees.js';
import { createLamps } from './lamps.js';
import { createAir, mistLand } from './air.js';
import { createHaze, setShade, fadeShade } from './haze.js';
import { createIcicles } from './icicles.js';

const OVERLAY = [null, '#2f7d32', '#a5d65a', '#f2c230', '#d2691e', '#8d8d99'];

export const LOOKS = { peaks: true }; // false: the smooth mountains from before, takes effect at the next show()
export class WorldView {
  constructor(engine) {
    this.engine = engine; this.root = new THREE.Group(); engine.scene.add(this.root); this.labels = createLabels(); engine.scene.add(this.labels.group);
    engine.onUpdate((dt) => this.update(dt));
  }
  /** keep: squares of the mountains that are in use already (roads of a saved game): the ground stays as it is there. */
  show(map, relief, keep = []) {
    if (map !== this.map) { this.sides = {}; this.roadList = []; this.seen = this.sight = this.owner = this.loads = this.cartYards = this.places = this.folk = this.fleet = this.goods = this.farms = this.ports = this.boats = this.spells = this.beacons = this.raiders = this.twisters = this.traders = this.charred = this.felled = this.catches = this.rich = this.day = null; resetLens(); this.labels.show(null); } // nothing of the old world stays
    this.clear(); this.map = map; this.relief = relief;
    if (LOOKS.peaks) raisePeaks(map, relief, keep); // before anything asks for heights
    seasonLand(map, relief); mistLand(map, relief); if (this.day == null) { setSeasonDay(3, true); this.seasonLight(); } /* spring until somebody says which season it is */ this.snowfall = createSnowfall(); this.bees = createBees(map, relief);
    this.terrain = createTerrain(map, relief); this.sea = createSea(relief); this.plants = createPlants(map, relief);
    this.people = createPeople(map, relief, { blocked: () => this.blocked(), quays: () => this.harbors?.places ?? [], guests: () => this.merchants?.places ?? [], onHouses: () => { this.clearPlants(); this.engine.redrawShadows(); }, land: this.terrain.material, colorAt: (x, z) => this.terrain.colorAt(x, z) });
    this.towns = createSettlements(map, relief); this.loyalty = createLoyalty(map, relief); this.deliveries = createDeliveries(map, relief); this.yards = []; this.fields = createFields(map, relief); this.harbors = createHarbors(map, relief, () => this.weather); this.shoals = createFishGrounds(map); this.showShoals(); this.weather = createWeather(map, relief); this.tornados = createTornados(map); this.burnt = createBurnt(map, plantMaterials(), { onPlants: () => this.clearPlants(), onShadows: () => this.engine.redrawShadows() }); this.rivers = createRivers(map, relief); this.rocks = createRocks(map, relief); this.caves = createCaves(map, relief); this.banks = createBanks(map, relief); this.lush = createLush(map); this.circle = createCircle(map, relief); this.merchants = createMerchants(map, { berth: (id) => this.harbors.placeOf(id), ships: () => this.people.places().filter((p) => p.type === 'ship'), sea: () => this.weather }); this.pirates = createMerchants(map, { sea: () => this.weather, model: pirateModel, size: 0.23 }); this.lighthouses = createLighthouses(map, relief); this.effects = createEffects(); this.wrecks = createWrecks(map, relief, { sea: () => this.weather, effects: () => this.effects, ships: () => [...this.people.places().filter((p) => p.type === 'ship'), ...this.merchants.places.map((m) => m.now), ...this.pirates.places.map((m) => m.now)] }); this.borders = createBorders(map, relief);
    this.sealife = createSealife(map, { effects: this.effects, open: (x, z) => this.fog.open(x, z), rough: (x, z) => this.weather.swell(x, z) > 0, ships: () => [...this.people.places().filter((p) => p.type === 'ship'), ...this.merchants.places.map((m) => m.now), ...this.pirates.places.map((m) => m.now)] });
    this.setTiers(this.tiers);
    this.fog = createFog(map, { onPlants: () => this.clearPlants(), onShadows: () => this.engine.redrawShadows() });
    this.avalanches = createAvalanches(map, relief, { open: (x, z) => this.fog.open(x, z), taken: () => this.blocked() });
    this.preview = createPreview(map, relief, { exits: (t) => this.towns.exits(t) });
    this.lamps = createLamps(this.root); this.seasonLight(); this.icicles = createIcicles(this.root); this.air = createAir(); this.haze = createHaze(); this.root.add(this.haze.mesh, this.avalanches.group, this.air.mesh, this.icicles.group, this.lamps.mesh, this.snowfall.mesh, this.bees.mesh, this.preview.group, this.terrain.group, this.sea.mesh, this.rivers.group, this.rocks.group, this.caves.group, this.banks.group, this.plants.group, this.towns.group, this.fields.group, this.harbors.group, this.wrecks.group, this.shoals.group, this.weather.group, this.burnt.group, this.circle.group, this.tornados.group, this.merchants.group, this.pirates.group, this.lighthouses.group, this.effects.group, this.borders.group, this.sealife.group, this.fog.group, this.loyalty.group, this.people.group, this.deliveries.group);
    this.setRoads(this.roadList ?? []); this.setOwners(this.owner ?? null);
    if (this.places) this.setSettlements(...this.places);
    if (this.folk) this.setPeople(...this.folk);
    if (this.farms) this.setFields(...this.farms);
    if (this.ports) this.setHarbors(...this.ports);
    if (this.boats) this.setFishing(...this.boats);
    if (this.fleet) this.setShips(...this.fleet);
    if (this.traders) this.setMerchants(this.traders);
    if (this.raiders) this.setPirates(this.raiders);
    if (this.beacons) this.setLighthouses(...this.beacons);
    this.people.setSea(this.weather);
    if (this.spells) this.setWeather(this.spells);
    if (this.charred) this.setBurnt(this.charred);
    if (this.felled) this.setForest(this.felled);
    if (this.catches) this.setFishStock(this.catches);
    if (this.rich) this.setLush(this.rich);
    if (this.twisters) this.setTornados(this.twisters);
    if (this.seen) this.setFog(this.seen); if (this.sight) this.setSight(this.sight, true);
    this.engine.rig.groundAt = (x, z) => Math.max(this.relief.heightAt(x, z), 0);
    this.engine.rig.levelAt = relief.up ? relief.upAt : null;
    this.engine.rig.bounds = map.grid.cols * map.grid.cell / 2; // every island can be brought to the middle
    this.engine.rig.maxDist = map.grid.cols * map.grid.cell * 1.15; // far enough out to see everything
    this.engine.redrawShadows();
  }
  clear() { this.previewPaving(null); for (const k of ['avalanches', 'air', 'haze', 'icicles', 'lamps', 'snowfall', 'bees', 'terrain', 'sea', 'plants', 'roads', 'people', 'towns', 'loyalty', 'deliveries', 'fields', 'harbors', 'wrecks', 'shoals', 'weather', 'tornados', 'merchants', 'pirates', 'lighthouses', 'effects', 'borders', 'sealife', 'burnt', 'circle', 'rivers', 'rocks', 'caves', 'banks', 'lush', 'fog', 'preview']) this[k]?.dispose(); this.roads = null; this.setGrid(false); this.root.clear(); }
  update(dt = 0) {
    if (!this.terrain) return;
    const { rig, camera, quality } = this.engine, q = QUALITY[quality], d = rig._dist();
    if (updateSeason(dt)) this.seasonLight(); const icy = seasonNow('ice') > 0.5; this.shoals.group.visible = this.sealife.group.visible = !icy; const f = rig.target; this.snowfall.update(f.x, f.y, f.z, d, this.engine.canvas.height); this.bees.update(d); this.lamps.update(dt, this.engine.canvas.height); this.icicles.update(dt, d); this.air.update(camera, d); this.haze.update(camera, d); fadeShade(dt); this.avalanches.update(dt, camera);
    updateLens(dt, d); this.labels.update(dt, camera, this.engine.canvas); this.terrain.setStride(d < q.fine ? 1 : 2);
    this.plants.setDetail(camera.position, q.near); this.rocks.look(camera); this.banks.look(camera); DETAIL.quality = q.near / 6; this.terrain.look(camera); this.people.update(dt, this.engine.canvas.height); this.fog.update(dt); this.preview.update(dt, d); this.weather.update(dt, camera, d); this.tornados.update(dt); this.merchants.update(dt); this.pirates.update(dt); this.wrecks.update(dt, d); this.effects.update(); this.borders.update(d, this.weather, dt); if (!icy) this.sealife.update(dt, rig.target.x, rig.target.z, d); this.burnt.update(dt, d); this.circle.update(dt); this.lush.update(dt); this.shoals.update(dt);
    if (this.stale && this.loads) this.layLoads(); if (this.stale) { if (this.goods) this.layDeliveries(); else this.stale = false; } this.deliveries.update(dt, d); if ([this.towns.update(dt, d), this.fields.update(dt, d), this.harbors.update(dt, d), this.lighthouses.update(dt)].some(Boolean)) this.engine.redrawShadows();
  }
  /** How high every square lies; the sea is 0. */
  heights() { if (this.heightsOf?.map !== this.map) { const { map, relief } = this, g = map.grid; this.heightsOf = { map, at: Float32Array.from({ length: g.count }, (_, i) => (map.terrain[i] ? Math.max(0, relief.heightAt(g.centerX(i), g.centerZ(i))) : 0)) }; } return this.heightsOf.at; }
  /** The season: { day: round of the year, 0 (first of spring) … 23 (last of winter) }, as game.calendar. Snow, ice, leaves and flowers change smoothly, see season.js; the first call and atOnce show it right away. Cheap to call often. */
  setSeason({ day, temp }, atOnce = this.day == null) { this.day = day; if (setSeasonDay(day, atOnce, temp)) this.seasonLight(); }
  /** A player's turn begins and they can see the map: in winter one or two avalanches come down during it, somewhere in the picture. on = false: the map is covered until the next player is there. */
  newTurn(on = true) { this.avalanches?.newTurn(on); }
  /** The light of the season: softer and cooler over the snow, warm in fall, glaring in summer. */
  seasonLight() { const { sun, air } = this.engine, w = seasonNow('roof'), a = seasonNow('fall') * (1 - w), n = seasonNow('dark'), h = seasonNow('heat'); this.engine.renderer.toneMappingExposure = 1.05 + 0.26 * h; sun.color.setRGB(1 - 0.3 * n, 0.871 + 0.03 * w - 0.045 * a - 0.12 * n, 0.672 + 0.16 * w - 0.1 * a + 0.15 * n - 0.1 * h); sun.intensity = (3.1 - 0.75 * w + 0.9 * h) * (1 - 0.68 * n); air.intensity = (1.35 - 0.2 * w) * (1 - 0.5 * n); air.color.setRGB(0.737 - 0.3 * n, 0.823 - 0.2 * n, 1); this.engine.scene.environmentIntensity = 0.35 * (1 - 0.6 * n); this.lamps?.shine(n); }
  /** Draw these roads: [{ cells: [touching cell indices], player?, stone? }]. colors: one per player number. Trees give way to roads. */
  setRoads(list, colors = null) { this.previewPaving(null); // stone: [true | false per cell], true = paved with cobbles; without it the road is dirt. Bridges are of stone where most of their squares are.
    if (colors) { this.tints = colors; list = list.map((r) => ({ ...r, color: r.color ?? colors[r.player] })); }
    if (this.roads) { this.root.remove(this.roads.mesh); this.roads.dispose(); this.roads = null; }
    this.roadList = list;
    if (list.length) { this.roads = createRoads(this.map, this.relief, list, this.middles(), (x, z) => this.towns.inCity(x, z)); this.root.add(this.roads.mesh); }
    this.stale = true; this.towns.setRoads(list, this.roads?.lines); this.people.refresh(); this.clearPlants(); this.engine.redrawShadows();
  }
  /** Marks the squares of roads that would be paved: cells or null; ok = false makes it red. Cheap enough for every mouse move. */
  previewPaving(cells, ok = true) {
    const key = cells?.length && this.roads ? `${ok}|${cells.join()}` : ''; if (key === (this.pavingKey ?? '')) return; this.pavingKey = key; if (this.paving) { this.root.remove(this.paving.mesh); this.paving.dispose(); this.paving = null; }
    if (key) { this.paving = highlightRoads(this.map, this.relief, this.roads.lines, cells, ok); if (this.paving) this.root.add(this.paving.mesh); }
  }
  /** Workers walk to town with their goods and back: game.deliveries(), [{ id, player, good, home, cells }]. Cheap to call often. */
  setDeliveries(list, colors = this.goods?.[1] ?? this.folk?.[2]) { this.goods = [list, colors]; this.stale = true; }
  /**
   * Goods on their way to town, one cart each, several turns if need be: [{ id, player, good, cells: the whole way as in game.deliveries() (workshop first, town last), from, at: index in cells where the cart was one turn ago and is now }].
   * Call it with the new `at` when the round's moves play: the carts roll on, those at the last index go into the town and are gone. A new cart starts from `from`; an `at` further back, and the first call of a game, show at once.
   * Resolves when all have arrived, after 17 seconds at the latest. Leave out carts that are lost.
   */
  setLoads(list, colors = this.loads?.[1] ?? this.folk?.[2]) { this.loads = [list, colors]; return this.layLoads(); }
  layLoads() {
    const [list, colors] = this.loads, before = (this.cartYards ?? []).join(), sites = new Map((this.folk?.[0] ?? []).map((w) => [w.cell, w.id])), done = this.deliveries.setLoads(list, (c) => this.people.siteOf(sites.get(c)), this.towns.circles(), this.roads?.lines ?? [], colors);
    this.cartYards = this.deliveries.yards; if (this.cartYards.join() !== before) { this.clearPlants(); this.engine.redrawShadows(); } return done;
  }
  /** Works out the ways along the drawn roads, once after roads, towns, workshops or deliveries have changed. */
  layDeliveries() {
    this.stale = false; const [list, colors] = this.goods ?? [[]], before = this.yards.join();
    this.yards = this.deliveries.set(this.seen ? list.filter((w) => this.seen[w.cells[0]]) : list, this.people.siteOf, this.towns.circles(), this.roads?.lines ?? [], colors);
    if (this.yards.join() !== before) { this.clearPlants(); this.engine.redrawShadows(); }
  }
  /** true: workshops only gather (cows, corn, stone, …) and handcarts carry raw goods; the refineries stand in the towns. */
  setTiers(on) { this.tiers = !!on; this.people?.setTiers(on); this.deliveries?.setTiers(on); if (this.people) this.engine.redrawShadows(); }
  /** Where roads meet inside the towns: their middle lies on a corner of squares. */
  middles() { return new Map((this.places?.[0] ?? []).filter((t) => t.refineries).map((t) => [t.cell, townMiddle(this.map.grid, t.cell)])); }
  /**
   * Corn fields and pastures: [{ id: worker, player, good: 'grain' | 'wool', house: cell, cells, useful: [true | false per cell] }]. Cheap to call often.
   * From the first call on, farmhouses and cowsheds stand without crops and animals of their own.
   */
  setFields(list, colors) {
    this.farms = [list, colors]; if (!this.fields) return; this.people.setFarms(true);
    if (this.fields.set(this.seen ? list.filter((f) => this.seen[f.house]) : list)) { this.clearPlants(); this.engine.redrawShadows(); }
  }
  /**
   * Draw towns and cities (game.s.settlements: { id, player, cell, kind, refineries, silos: up to two [{ level, stage }] that stand in the middle of the town, offense, defense, happiness, danger, capital });
   * colors: one per player number. offense and defense, 0 … 10: how full the rings around the sword and the shield above the town are, from red over orange (5) to green. happiness, 0 … 1: the face beside them, calm at exactly 0.5; from 0.7 pennants hang over the roofs. All left out = no sign. (older games: loyalty, 0 … 1, instead of defense)
   * danger: number of the rival player who is about to win the town over: a pulsing ring in that color; null = safe. capital: true = a gold star above the signs.
   * A town whose `player` has changed since the last call changes sides with a burst of the new color; so do harbors and workshops.
   */
  setSettlements(list, colors = this.places?.[1]) {
    const before = [...(this.places ? this.middles().keys() : [])].join() + this.towns.cities(); this.stale = true; this.places = [list, colors]; this.towns.set(list, colors); this.cheer('towns', list, colors, (t) => this.towns.circles().find((c) => c.id === t.id && !c.part));
    if ([...this.middles().keys()].join() + this.towns.cities() !== before && this.roadList?.length) this.setRoads(this.roadList); this.people.refresh(); this.clearPlants(); this.engine.redrawShadows(); this.loyalty.set(list, this.towns.circles(), colors ?? []);
  }
  /** Circles that workshops keep out of; `road` marks the points of roads. */
  blocked() { return (this.roads?.points ?? []).map(([x, z]) => ({ x, z, r: ROAD_WIDTH / 2, road: true })).concat(this.towns.circles(), this.harbors?.circles() ?? [], this.lighthouses?.circles() ?? []); }
  /** Trees make room for roads and houses. */
  clearPlants() {
    if (this.borders) this.borders.lay([...this.blocked(), ...this.people.circles(), ...this.fields.circles()], this.sight ? (x, z) => this.inSight(x, z) : this.seen ? (x, z) => this.fog.open(x, z) : undefined);
    const points = [...(this.roads?.points ?? []), ...this.yards, ...(this.cartYards ?? []), ...(this.borders?.points() ?? [])], step = 0.068;
    for (const c of [...this.people.circles(), ...this.towns.circles(), ...this.fields.circles(), ...this.harbors.circles(), ...(this.lighthouses?.circles() ?? [])]) { const n = Math.ceil((c.r - 0.03) / step); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (a * a + b * b <= n * n + 1) points.push([c.x + a * step, c.z + b * step]); }
    const burnt = this.plants.clearNear(points, ROAD_WIDTH / 2 + 0.01, this.towns.circles().filter((c) => !c.part).map((c) => ({ ...c, r: CLEARING })), this.seen && ((x, z) => this.fog.hides(x, z)), this.burnt?.any ? (x, z) => this.burnt.has(x, z) : null); this.burnt?.plant(burnt);
    this.banks?.clear(points, this.seen && ((x, z) => this.fog.hides(x, z)));
    if (this.seen) for (const k of ['rocks', 'caves']) this[k]?.hide((x, z) => this.fog.hides(x, z));
  }
  /** Draw workers and riders (game.s.workers, game.s.riders) as they are now; colors: one per player number. A rider with `before: id of a town` stands before that town, facing it. */
  setPeople(workers, riders = [], colors = this.folk?.[2]) { this.stale = true; this.folk = [workers, riders, colors]; this.people.set(workers, riders, colors); this.layWrecks(); this.cheer('workers', workers, colors, (w) => { const s = this.people.siteOf(w.id); return s && { ...s, r: s.size }; }); }
  /** A burst of the new color over everything whose player has changed. place(entry) → { x, z, r } */
  cheer(kind, list, colors, place) {
    const old = (this.sides ??= {})[kind]; this.sides[kind] = new Map(list.map((t) => [t.id, t.player])); if (!old || !this.effects) return;
    for (const t of list) if (old.has(t.id) && old.get(t.id) !== t.player) { const p = place(t); if (p) this.effects.cheer(p.x, Math.max(this.relief.heightAt(p.x, p.z), 0), p.z, p.r, new THREE.Color(colors?.[t.player] ?? '#ffffff')); }
  }
  /**
   * See-through preview that follows the mouse: { town: { cell, kind: 'town' | 'city', player, silos } | null, road: { cells, player } | null, ok };
   * or { refinery: { cell: the town's cell, good, tiles, player }, ok }; or { building: { cell: the town's cell, kind, tiles, player, level: storeys, also for a home that is to become higher }, ok }; or { harbor: { cell, player }, road, ok }; or { fishing: { cell, player }, road, ok }; null = none. ok = false (reddish, crossed out) shows that it can't be built. Cheap enough for every mouse move.
   */
  setPreview(p, colors = this.places?.[1] ?? this.folk?.[2]) {
    if (p?.kind) p = p.kind === 'road' ? { road: p, ok: p.ok } : { town: p, ok: p.ok }; // short form: { kind: 'town' | 'city' | 'road', cell or cells, player, ok }
    if (p?.building) p = { ...p, building: { city: this.places?.[0].find((t) => t.cell === p.building.cell)?.kind === 'city', ...p.building } };
    this.preview.set(p && { ...p, tiles: this.tiers }, colors?.[(p?.town ?? p?.refinery ?? p?.building ?? p?.harbor ?? p?.fishing ?? p?.lighthouse ?? p?.road)?.player] ?? '#ffffff');
  }
  /** A small picture of a building for menus, as the address for <img src>: a building for the people ('park', 'statue', …) or a refinery by its good ('timber', …), in the player's color. */
  buildingPicture(kind, color, size) { return buildingPicture(this.engine.renderer, kind, color, size); }
  /** Where a cell is on the page, `up` map units above the ground: { x, y } as in clientX, clientY. For labels such as prices. */
  screenAt(cell, up = 0) {
    const { camera, canvas } = this.engine, r = canvas.getBoundingClientRect(), g = this.map.grid, x = g.centerX(cell), z = g.centerZ(cell), v = new THREE.Vector3(x, Math.max(this.relief.heightAt(x, z), 0) + up, z).project(camera);
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }
  /** Draw ships (game.s.ships: { id, player, cell, cargo }); colors: one per player number. */
  setShips(ships, colors = this.fleet?.[1] ?? this.folk?.[2]) { this.fleet = [ships, colors]; this.people.setShips(ships, colors); }
  /** The piers of damaged harbors and fishing houses lie broken in the water (wrecks.js). */
  layWrecks() {
    const seen = (c) => !this.seen || this.seen[c], ports = (this.ports?.[0] ?? []).filter((h) => (h.stage ?? 2) === 2).map((h) => [h, this.harbors.placeOf(h.id)]).filter(([h, at]) => at && seen(h.cell)).map(([h, at]) => ({ key: `h${h.id}`, kind: 'harbor', cell: h.cell, x: at.x, y: at.y, z: at.z, dir: at.dir, broken: !!h.damaged }));
    const huts = (this.folk?.[0] ?? []).filter((w) => w.trade === 'fish' && w.working && seen(w.cell)).map((w) => [w, this.people.siteOf(w.id)]).filter(([, s]) => s).map(([w, s]) => ({ key: `f${w.id}`, kind: 'fishing', cell: w.cell, x: s.x, y: s.y, z: s.z, dir: [Math.sin(s.face), Math.cos(s.face)], broken: !!w.damaged }));
    this.wrecks.set([...ports, ...huts]);
  }
  /** Draw harbors: [{ id, player, cell: shore cell, stage: 0 begun | 1 half built | 2 finished }]. Which cells suit one: src/map/shore.js. Ships on a harbor's `sea` cell lie along its jetty. */
  setHarbors(list, colors = this.ports?.[1] ?? this.places?.[1] ?? this.folk?.[2]) {
    this.ports = [list, colors]; const changed = this.harbors.set(this.seen ? list.filter((h) => this.seen[h.cell]) : list, colors); this.layWrecks(); if (!changed) return;
    this.cheer('harbors', list, colors, (q) => { const at = this.harbors.placeOf(q.id); return at && { ...at, r: 0.12 }; }); if (this.fleet) this.people.setShips(...this.fleet); this.people.refresh(); this.clearPlants(); this.engine.redrawShadows();
  }
  /**
   * Lighthouses: [{ id, player, cell, stage: 0 begun | 1 half built | 2 finished, damaged, warn }]. Which cells suit one: lighthouseAt in src/map/shore.js.
   * warn: its light turns fast and orange, because high waves or a tornado are coming.
   */
  setLighthouses(list, colors = this.beacons?.[1] ?? this.places?.[1] ?? this.folk?.[2]) {
    this.beacons = [list, colors]; if (!this.lighthouses.set(this.seen ? list.filter((h) => this.seen[h.cell]) : list, colors)) return;
    this.people.refresh(); this.clearPlants(); this.engine.redrawShadows();
  }
  /** Fishing boats, one per entry: [{ id: worker, player, house: cell of the fishing house, ground: sea cell where it fishes, home: true once the bell has rung }]. Only for the look. Cheap to call often. */
  setFishing(list, colors = this.boats?.[1] ?? this.folk?.[2]) { this.boats = [list, colors]; this.harbors.setFishing(this.seen ? list.filter((b) => this.seen[b.house]) : list, colors); }
  showShoals() { this.shoals.show(this.seen ? (x, z) => this.fog.open(x, z) : () => true); }
  /**
   * Bad weather: [{ id, kind: 'storm' | 'rain' | 'fire' | 'disease' | 'quake' | 'gale' | 'flood', cells: struck cells, left: 1 … 0 }]. New ids build up, missing ones fade,
   * an id with other cells moves over there. The first call shows everything at once. Cheap to call often.
   */
  setWeather(list) { this.spells = list; this.weather.set(this.knownSpells()); }
  /** Weather that strikes at least one explored square. */
  knownSpells() { return this.seen ? this.spells.filter((w) => !w.cells.length || w.cells.some((c) => this.seen[c])) : this.spells; }
  /** Burnt forest: [{ cell, grown }], grown from 0 (just charred) to 1 (fully back). Leave a cell out once it has grown back. Changes smoothly; cheap to call often. */
  setBurnt(list) { this.charred = list; this.burnt.set(list); }
  /**
   * Forest squares where wood is missing: [{ cell, wood, young }]. wood: share of the trees that stand (0 only stumps … 1 all); young: how far the others have grown
   * back (0 … 1), without it they grow back one after another as `wood` rises. Works together with setBurnt. How much wood a square has: src/map/forest.js.
   */
  setForest(list) { this.felled = list; this.burnt.cut(list); }
  /** Land that a flood has left rich: [{ cell, left }], left from 1 (just after the flood) to 0 (as always). Turns it deep green. */
  setLush(list) { this.rich = list; this.lush.set(list); }
  /** Fishing grounds that aren't full: [{ cell, fish }], fish from 0 (empty: dull water, no fish, no gulls) to 1 (full). Shows only on the rich grounds of map.fishGrounds. */
  setFishStock(list) { this.catches = list; this.shoals.stock(list); }
  /** A circle on the ground or on the sea: { cell, r: radius in map units, ok, player } or null. It glides when `cell` changes; ok = false makes it red. Without player it is pale yellow, which can't be mistaken for the red of a player or of `ok = false`. */
  setCircle(p, colors = this.folk?.[2]) { this.circle.set(p, colors?.[p?.player] ?? '#fff3b8'); }
  /** Tornados on the sea: [{ id, cell, next: cell where it goes next }]. A changed cell means that it travels there; a warning marks the way to `next`. */
  setTornados(list) { this.twisters = list; this.tornados.set(list); }
  /**
   * Foreign merchant ships: [{ id, cell, harbor, cells: way it sailed (optional) }]. A changed cell means that the ship sails there. On the `sea` cell of the harbor with the id `harbor` it lies at the jetty,
   * on the side that is free. Call it after setHarbors and setShips. Cheap to call often.
   */
  setMerchants(list) { this.traders = list; this.merchants.set(list); }
  /** Pirate ships: [{ id, cell, cells: way it sailed (optional), health }]. As setMerchants, but they never lie in a harbor. Leave out those on unexplored sea. */
  setPirates(list) { this.raiders = list; this.pirates.set(list); }
  /** Where a ship, merchant or pirate is now: { x, z }, or null. */
  shipAt(id) { return this.people.places().find((p) => p.type === 'ship' && p.id === id) ?? [...this.merchants.places, ...this.pirates.places].find((m) => m.id === id)?.now ?? null; }
  /** One ship fires at another and hits it. Resolves after about 1.5 seconds, at once if one of them isn't there. */
  attack(from, to) { const a = this.shipAt(from), b = this.shipAt(to); return a && b ? this.effects.attack({ ...a }, { ...b }) : Promise.resolve(); }
  /** A ship is hit: splinters, smoke and spray. */
  hitShip(id) { const p = this.shipAt(id); return p ? this.effects.hit({ ...p }) : Promise.resolve(); }
  /** A ship of setShips or setMerchants, or the boat of a fisher in setFishing, spins and goes down; then take it out of the list. Resolves when it is gone. */
  sinkShip(id) { return this.merchants.sink(id) ?? this.pirates.sink(id) ?? this.harbors.sink(id) ?? this.people.sink(id); }
  /**
   * Clouds over everything unexplored. seen: Uint8Array with one entry per cell, 1 = seen; null = no clouds. New land opens up slowly. When known land is hidden again (another
   * player's turn, or undo), or with atOnce, everything changes at once. Towns, roads, people, ships, buildings, weather and signs in hidden land aren't drawn, so all lists may hold everything there is.
   */
  setFog(seen, atOnce = false) {
    this.seen = seen; const swapped = this.fog.set(seen, atOnce); if (this.sight) { this.veil[1] ||= !!swapped; this.shadeLand(); } if (this.spells) this.weather.set(this.knownSpells(), swapped); if (this.farms) this.setFields(...this.farms); this.stale = true; this.showShoals(); if (this.ports) this.setHarbors(...this.ports); if (this.boats) this.setFishing(...this.boats); if (this.beacons) this.setLighthouses(...this.beacons); if (this.owner && !swapped) this.clearPlants();
  }
  /**
   * The light fog: sight = one byte per cell, 1 = the player sees what is there right now; null = all of it. What setFog knows and this doesn't is darker. Posts and buoys only stand where it is 1; every other list must leave out what nobody should see.
   * Call it before setOwners and setFog.
   */
  setSight(sight, atOnce = false) { this.sight = sight; this.veil = [sight, atOnce]; this.shadeLand(); }
  shadeLand() { const [sight, atOnce] = this.veil; setShade(this.map.grid, sight && this.seen && Uint8Array.from(sight, (v, i) => (this.seen[i] && !v ? 1 : 0)), atOnce); }
  /** Does the player see this place right now? */
  inSight(x, z) { const i = this.map.grid.cellAt(x, z); return i >= 0 && !!(this.sight ?? this.seen)?.[i]; }
  /** Move the view to a cell; zoom: 0 = closest, 1 = everything. */
  lookAt(cell, zoom = null) { const { rig } = this.engine; rig.lookAt(this.map.grid.centerX(cell), this.map.grid.centerZ(cell)); if (zoom != null) rig.targetZoom = zoom; }
  /** Animate the `moves` of game.endTurn(); then call setPeople with the new state: at once (they walk on), or when the promise resolves: when everybody has arrived, or with a kind ('ship') all of that kind. */
  playMoves(moves, kind) { return this.people.play(moves, kind); }
  /** Whoever is still walking arrives at once. */
  settle() { this.people.settle(); }
  /** The worker or rider at screen position (px, py): { type: 'worker' | 'rider' | 'ship' | 'merchant' | 'pirate', id }, or null. */
  personAt(px, py, reach = 26) {
    const { camera, canvas } = this.engine, r = canvas.getBoundingClientRect(), v = new THREE.Vector3(); let best = null, near = reach;
    for (const p of [...this.people.places(), ...[['merchant', this.merchants], ['pirate', this.pirates]].flatMap(([type, all]) => all.places.map((m) => ({ type, id: m.id, x: m.now.x, y: 0.06, z: m.now.z })))]) { if (!this.fog.open(p.x, p.z)) continue; v.set(p.x, p.y, p.z).project(camera); const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - px, r.top + (1 - v.y) / 2 * r.height - py); if (v.z < 1 && d < near) { near = d; best = { type: p.type, id: p.id }; } }
    return best;
  }
  /** Who owns land and sea, shown by posts and buoys: Uint8Array with one entry per cell (player number 0-3, 255 = nobody), or null for no borders. */
  setOwners(owner, colors = this.places?.[1] ?? this.folk?.[2] ?? this.tints) { this.owner = owner; if (this.borders.set(owner, colors, this.sight ? (i) => !!this.sight[i] : undefined)) { this.clearPlants(); this.engine.redrawShadows(); } }
  /** How steep every square is (rise per length), -1 for the sea. Never on the other side of the limits for buildings and roads than the map itself says. */
  slopes() { if (this.slopesOf?.map !== this.map) { const { map } = this, at = cellSlopes(map, this.relief); this.slopesOf = { map, at: at.map((s, i) => (!map.terrain[i] ? -1 : map.buildable[i] ? Math.min(s, 0.34) : !map.steep?.[i] ? Math.min(s, 0.39) : s)) }; } return this.slopesOf.at; }
  /** Flat colours over the land: { cells: Uint8Array with one entry per cell, colors: ['#…', …] }, cells[i] = 0 for none, k for colors[k - 1]. Or the slopes or the heights, see lens.js; then the plants step aside. With names: [{ text, color, cell, size }], they are written on the map, the most important ones first. Null = off. */
  setLens(lens) { setLens(this.map, lens); const g = this.map.grid; this.labels.show(lens?.names?.map(({ text, color, cell, size }) => { const x = g.centerX(cell), z = g.centerZ(cell); return { text, color, size, x, y: Math.max(0, this.relief.heightAt(x, z)) + 0.05, z }; })); const bare = !!(lens?.slopes || lens?.heights); if (this.plants.group.visible === bare) { this.plants.group.visible = !bare; this.engine.redrawShadows(); } }
  /** Point of the land under screen position (px, py), or null for the sea and for anything under clouds. With sea = true also points on the water. */
  pick(px, py, sea = false) {
    const { camera, canvas } = this.engine, r = canvas.getBoundingClientRect(), p = new THREE.Vector3(((px - r.left) / r.width) * 2 - 1, 1 - ((py - r.top) / r.height) * 2, 0.5).unproject(camera);
    const o = camera.position, d = p.sub(o).normalize(); if (d.y >= 0) return null;
    for (let t = Math.max(0, (1.8 - o.y) / d.y), end = -o.y / d.y; t <= end; t += 0.015) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= this.relief.heightAt(x, z) && this.relief.shoreAt(x, z) > 0 && this.fog.open(x, z)) return { x, y, z }; }
    if (!sea) return null;
    const t = -o.y / d.y; return { x: o.x + d.x * t, y: 0, z: o.z + d.z * t };
  }
  /** Show the cells the rules work with, coloured by terrain. */
  setGrid(on) {
    if (this.cells) { this.root.remove(this.cells); this.cells.geometry.dispose(); this.cells.material.dispose(); this.cells = null; }
    if (!on || !this.map) return;
    const { grid, terrain, buildable, fertility } = this.map, land = [];
    for (let i = 0; i < grid.count; i++) if (terrain[i]) land.push(i);
    const g = new THREE.PlaneGeometry(grid.cell * 0.86, grid.cell * 0.86).rotateX(-Math.PI / 2), o = new THREE.Object3D(), c = new THREE.Color(), white = new THREE.Color('#ffffff');
    this.cells = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), land.length);
    land.forEach((i, k) => {
      const x = grid.centerX(i), z = grid.centerZ(i), e = grid.cell / 2, h = this.relief.heightAt;
      o.position.set(x, Math.max(h(x, z), 0.01) + 0.03, z);
      o.quaternion.setFromUnitVectors(o.up, new THREE.Vector3(h(x - e, z) - h(x + e, z), grid.cell, h(x, z - e) - h(x, z + e)).normalize());
      o.updateMatrix(); this.cells.setMatrixAt(k, o.matrix); this.cells.setColorAt(k, c.set(OVERLAY[terrain[i]]).multiplyScalar(buildable[i] ? 1 : 0.45).lerp(white, fertility[i] ? 0.55 : 0));
    });
    this.root.add(this.cells);
  }
}
