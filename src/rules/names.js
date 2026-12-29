// Names of towns and kingdoms. Every new town gets a suggestion, which its player can change at any time. Plain rules, no drawing.
export const NAME_MOST = 20; // letters
const NAMES = ['Gullhaven', 'Amber Bay', 'Willowmere', 'Stonewick', 'Pearlport', 'Foxley', 'Saltmarsh', 'Kingsbrook', 'Driftwood', 'Maplecross', 'Heronsgate', 'Silverstrand', 'Oakenshore', 'Bramblewick', 'Lanternhill', 'Thistledown', 'Cobbleton', 'Seabright', 'Merrywater', 'Hollowell', 'Cliffside', 'Barleyford', 'Ottermouth', 'Windmere', 'Juniper Point', 'Copperfield', 'Dolphin Cove', 'Rosehaven', 'Tidewell', 'Ashbourne', 'Larkspur', 'Puffin Rock', 'Goldcrest', 'Brackenhill', 'Starling Quay', 'Moonharbor', 'Quillby', 'Saffron Hill', 'Whitesands', 'Fernley'];

const CONTINENTS = ['Velmora', 'Tarrowen', 'Oskaria', 'Ilvenna', 'Brundel', 'Cassadell', 'Norrheim', 'Zephyra', 'Quorra', 'Maristan', 'Eldwyn', 'Pellagia', 'Harrowmark', 'Suvania', 'Dorvale', 'Kestria', 'Umbrel', 'Lorrimar', 'Vintara', 'Galdoria', 'Yssenia', 'Thornemar', 'Ombria', 'Rivenna', 'Fjordane', 'Caldessa', 'Wendmark', 'Jorvania', 'Astrelle', 'Belmarra'];
/** The name of a continent: all the land that shares its goods. Random, but it only depends on the map and the number of the continent (Game.islandGroups), so it stays the same through a game, for everybody, and older games have names, too. */
export function continentName(seed, k) {
  const list = [...CONTINENTS]; let a = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  for (let i = list.length - 1; i > 0; i--) { a = (Math.imul(a ^ (a >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; const j = ((a ^ (a >>> 13)) >>> 0) % (i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list[k % list.length] + (k < list.length ? '' : ` ${Math.floor(k / list.length) + 1}`);
}

/** A name as it is kept: without characters that mean something on a page, and not too long. '' if nothing is left. */
export const cleanName = (name) => String(name ?? '').replace(/[<>&"`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MOST).trim();
/** A name that no other town has. The same town always gets the same one, so undoing and building again changes nothing. */
export function suggestName(towns, t) {
  const used = new Set(towns.filter((x) => x !== t).map((x) => x.name?.toLowerCase())), from = (t.cell * 7 + t.id) % NAMES.length;
  for (let k = 0; ; k++) { const n = NAMES[(from + k) % NAMES.length] + (k < NAMES.length ? '' : ` ${Math.floor(k / NAMES.length) + 1}`); if (!used.has(n.toLowerCase())) return n; }
}
/** Give a town of the current player a name. It is not a move: undoing something else leaves the name as it is. */
export function setName(game, id, name) {
  const t = game.settlement(id), n = cleanName(name); if (!t || t.player !== game.s.current || !n || n === t.name) return false;
  t.name = n; for (const u of game.undoStack) { const x = u.s.settlements.find((y) => y.id === id); if (x) x.name = n; } return true;
}
/** The current player gives their kingdom another name, which no other kingdom may have. Like the name of a town it is not a move. */
export function setKingdom(game, name) {
  const p = game.s.current, me = game.s.players[p], n = cleanName(name); if (!n || n === me.name || game.s.players.some((x, i) => i !== p && x.name.toLowerCase() === n.toLowerCase())) return false;
  me.name = n; for (const u of game.undoStack) u.s.players[p].name = n; return true;
}
