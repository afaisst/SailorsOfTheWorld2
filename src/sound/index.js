// The sounds in the game. The game says what there is (scene) after every change; where the view is, this reads by itself.
//   const sound = createGameSound(view);          once, with the WorldView
//   sound.scene(game, player);                    after every pieces.draw(game, COLORS, player); scene(null) = silence
//   someElement.append(sound.control());          mute button and volume, remembered in this browser
import { TERRAIN } from '../map/mapData.js';
import { createPlace } from './place.js';
import { createMixer } from './mixer.js';
import { T, onLanguage } from '../text/index.js';

const KEY = 'sotw2-sound', EVERY = 200; // milliseconds between two looks around
const WORK = { pasture: 'cows', mountains: 'mine', forest: 'wood' };

/** What player p knows of the game, as place.js wants it. */
export function around(game, p) {
  const { grid, terrain } = game.map, seen = game.maps[p], sight = game.sight(p), s = game.s, things = [], weather = [], at = (kind, cell) => things.push({ kind, x: grid.centerX(cell), z: grid.centerZ(cell) });
  for (const w of s.workers) {
    if (!game.sees(w, p)) continue; // (nobody hears what they can't see)
    if (w.build && w.target == null) at('build', w.cell);
    else if (w.working && !w.paused && w.trade !== 'fish') { const kind = WORK[TERRAIN[terrain[w.cell]]]; if (kind && !(kind === 'cows' && game.calendar.season === 3)) at(kind, w.cell); }
  }
  for (const t of s.settlements) if (game.sees(t, p)) at('town', t.cell);
  for (const h of s.harbors) if (game.sees(h, p)) at(h.stage < 2 ? 'build' : 'harbor', h.cell);
  for (const h of s.lighthouses ?? []) if (h.stage < 2 && game.sees(h, p)) at('build', h.cell);
  const spell = (kind, cells, left, more = 0) => {
    cells = cells.filter((c) => sight[c]); if (!cells.length) return; let x = 0, z = 0; for (const c of cells) { x += grid.centerX(c); z += grid.centerZ(c); } x /= cells.length; z /= cells.length;
    weather.push({ kind, x, z, r: Math.sqrt(cells.length * grid.cellArea / Math.PI) + more, left });
  };
  for (const w of s.weather) spell(w.kind, game.patch(w), w.turnsLeft / w.turns);
  for (const t of s.tornados) spell('tornado', [t.cell], 1, 0.5);
  return { things, weather, seen, season: game.calendar.season, frozen: (i) => game.frozen(i) };
}

export function createGameSound(view) {
  let kept = {}; try { kept = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* nothing kept */ }
  const mixer = createMixer({ volume: Number.isFinite(kept.volume) ? kept.volume : 0.6, muted: !!kept.muted });
  let map = null, listen = null, now = null, rung = null;
  const first = () => { mixer.start(); removeEventListener('pointerdown', first); removeEventListener('keydown', first); }; // browsers allow sound only after a click or a key
  addEventListener('pointerdown', first); addEventListener('keydown', first);
  setInterval(() => {
    if (!mixer.running) return; if (!now) return mixer.update({}); const { rig, camera = rig.camera } = view.engine, m = camera.matrixWorld.elements;
    mixer.update(listen({ x: rig.target.x, z: rig.target.z, zoom: rig.zoom, azimuth: Math.atan2(-m[2], m[0]) }, now));
  }, EVERY);
  const set = (change) => { mixer.set(change); try { localStorage.setItem(KEY, JSON.stringify(mixer.state)); } catch { /* private window */ } };
  return {
    scene(game, p = game?.s.current) { if (!game) { now = null; return; } if (game.map !== map) { map = game.map; listen = createPlace(map); rung = null; } now = around(game, p);
      const called = new Set(game.s.workers.filter((w) => w.bell).map((w) => w.id)); // the bell for the fishing boats was rung just now: heard across the whole map
      if (rung && game.s.workers.some((w) => w.bell && w.player === p && !rung.has(w.id))) mixer.play('callbell'); rung = called;
    },
    /** { volume: 0 to 1, muted } */
    set, get state() { return mixer.state; }, get playing() { return mixer.playing; },
    control() {
      const box = document.createElement('span'), b = document.createElement('button'), r = document.createElement('input'); box.style.cssText = 'display:inline-flex;align-items:center;gap:8px'; b.type = 'button'; r.type = 'range'; r.min = 0; r.max = 1; r.step = 0.01; r.value = mixer.state.volume; r.style.width = '90px'; 
      const show = () => { const off = mixer.state.muted || !mixer.state.volume; b.textContent = off ? '🔇' : '🔊'; b.title = b.ariaLabel = off ? T`Sound on` : T`Mute`; r.ariaLabel = T`Volume`; }; show(); onLanguage(show);
      b.onclick = () => { set(mixer.state.volume ? { muted: !mixer.state.muted } : { muted: false, volume: 0.6 }); r.value = mixer.state.volume; show(); }; r.oninput = () => { set({ volume: +r.value, muted: false }); show(); }; box.append(b, r); return box;
    },
  };
}
