// The messages at the right edge of the screen. A new one shows its text for a moment, then only the icon of its topic stays:
// the mouse on it shows the text again, a click moves the map to where it happened, a right click (or the Delete key) takes it away.
import { T, M, say } from '../text/index.js';
import { RESOURCE_INFO, shipIcon, harborIcon, lighthouseIcon, pirateIcon, faceIcon } from './icons.js';
import { seasonIcon } from './seasons.js';

const SHOW = 5000; // milliseconds until only the icon is left
const draw = (inside, more = '') => `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inside}</g>${more}</svg>`;
const CLOUD = '<path d="M16 38 C5 38 5 24 16 24 C17 11 36 9 40 19 C52 15 60 24 55 32 C54 36 51 38 47 38 Z" fill="#dfe6ec"/>';
const horse = () => draw('<path d="M18 56 C18 42 26 38 27 31 L17 36 C11 38 7 32 11 28 L22 14 L24 5 L31 12 C47 14 52 32 49 56 Z" fill="#b97a45"/><path d="M31 12 C47 14 52 32 49 56 H42 C44 38 41 25 30 19 Z" fill="#5a3d24"/>', '<circle cx="24" cy="22" r="2.4" fill="#2b2622"/>');
/** Topic → [name, icon]. color: of the player who reads it */
const TOPICS = {
  hunger: [M`Hunger`, () => draw('<path d="M6 30 H58 C58 46 48 54 40 55 V59 H24 V55 C16 54 6 46 6 30 Z" fill="#e2764f"/><ellipse cx="32" cy="30" rx="26" ry="8" fill="#fff6e4"/><path d="M46 26 L56 6" stroke-width="5"/>')],
  cold: [M`Firewood`, () => RESOURCE_INFO.firewood.svg], leave: [M`Unhappy people`, () => faceIcon(-5)],
  merchant: [M`Merchant`, () => draw('<path d="M32 8 V54 M20 56 H44 M10 17 H54" stroke-width="5"/><path d="M10 17 L3 36 H17 Z M54 17 L47 36 H61 Z" fill="none"/><path d="M2 36 H18 C18 46 2 46 2 36 Z M46 36 H62 C62 46 46 46 46 36 Z" fill="#ffc83c"/><circle cx="32" cy="9" r="4" fill="#ffc83c"/>')],
  pirates: [M`Pirates`, pirateIcon],
  rider: [M`Rider at your gate`, horse], scout: [M`Your riders`, horse],
  ship: [M`Your ships`, shipIcon], harbor: [M`Harbor`, harborIcon], lighthouse: [M`Lighthouse`, lighthouseIcon],
  land: [M`Land in sight`, () => draw('<path d="M8 50 C14 36 50 36 56 50 Z" fill="#f0d79a"/><path d="M31 42 C30 32 32 24 36 18" fill="none" stroke="#8a5a32" stroke-width="5"/><path d="M36 18 C28 8 18 12 15 20 C24 17 30 17 36 18 C38 8 50 6 55 14 C47 13 41 14 36 18 C44 18 50 23 50 31 C45 24 41 20 36 18 Z" fill="#6fae4e"/><path d="M4 53 q7 -5 14 0 t14 0 t14 0 t14 0" fill="none" stroke="#2f6d8c" stroke-width="4"/>')],
  storage: [M`Storage`, () => draw('<path d="M16 8 H48 C54 24 54 40 48 56 H16 C10 40 10 24 16 8 Z" fill="#b97a45"/><path d="M13 20 H51 M13 44 H51" stroke-width="5"/><path d="M27 9 V55 M38 9 V55" stroke-width="2"/>')],
  damage: [M`Damage`, () => draw('<path d="M30 28 L12 56" stroke-width="11"/><path d="M30 28 L12 56" stroke="#c98f4e" stroke-width="5"/><path d="M16 12 L36 6 L58 22 L50 34 L40 28 L34 36 L24 30 L28 20 Z" fill="#aeb8c2"/>')],
  wood: [M`Woodcutters`, () => RESOURCE_INFO.wood.svg], fish: [M`Fishers`, () => RESOURCE_INFO.fish.svg], boat: [M`Fishing boat`, shipIcon],
  tornado: [M`Tornado`, () => draw('<path d="M8 12 H56 M13 23 H51 M20 34 H46 M26 45 H42 M31 56 H37" stroke-width="10"/><path d="M8 12 H56 M13 23 H51 M20 34 H46 M26 45 H42 M31 56 H37" stroke="#aebccb" stroke-width="5"/>')],
  storm: [M`Blizzard`, () => draw('<path d="M32 6 V58 M9 19 L55 45 M55 19 L9 45 M25 9 L32 16 L39 9 M25 55 L32 48 L39 55" stroke="#4b9cc8" stroke-width="5" fill="none"/>')],
  rain: [M`Heavy rain`, () => draw(`${CLOUD}<path d="M20 45 L16 56 M33 45 L29 56 M46 45 L42 56" stroke="#4b9cc8" stroke-width="5"/>`)],
  flood: [M`Flood`, () => draw('<path d="M14 34 V20 L32 7 L50 20 V34 Z" fill="#fff6e4"/><path d="M2 37 q7 -7 15 0 t15 0 t15 0 t15 0 V58 H2 Z" fill="#5fb0d6"/><path d="M8 48 q6 -5 12 0 t12 0 t12 0 t12 0" fill="none" stroke="#fff" stroke-width="3"/>')],
  gale: [M`High waves`, () => draw('<path d="M4 56 C6 26 22 8 42 10 C54 11 60 21 57 30 C53 22 42 21 38 29 C34 38 44 46 60 46 V56 Z" fill="#5fb0d6"/><path d="M14 50 C16 34 24 22 34 18" fill="none" stroke="#fff"/>')],
  fire: [M`Forest fire`, () => draw('<path d="M34 4 C37 18 54 24 52 42 C51 53 42 60 32 60 C20 60 11 52 12 40 C13 31 19 28 20 19 C26 22 28 26 28 30 C34 24 36 14 34 4 Z" fill="#f2703a"/><path d="M33 32 C35 40 43 42 41 50 C40 55 36 57 32 57 C27 57 23 53 24 47 C25 42 32 40 33 32 Z" fill="#ffd166" stroke="none"/>')],
  drought: [M`Drought`, () => draw('<circle cx="32" cy="20" r="13" fill="#ffb638"/><path d="M4 40 H60 V58 H4 Z" fill="#d9b06a"/><path d="M18 40 L23 48 L17 58 M23 48 L36 50 L41 40 M36 50 L39 58 M50 40 L47 58" fill="none"/>')],
  ice: [M`Ice`, () => seasonIcon(3)], spring: [M`Spring`, () => seasonIcon(0)], summer: [M`Summer`, () => seasonIcon(1)], fall: [M`Fall`, () => seasonIcon(2)], winter: [M`Winter`, () => seasonIcon(3)],
  disease: [M`Sick cows`, () => RESOURCE_INFO.wool.svg],
  quake: [M`Earthquake`, () => draw('<path d="M4 26 H60 V56 H4 Z" fill="#c08a52"/><path d="M4 20 H60 V30 H4 Z" fill="#7fb35a"/><path d="M35 18 L26 32 L37 40 L28 57" fill="none" stroke-width="6"/>')],
  news: [M`News`, () => draw('<path d="M12 10 H46 V46 C46 52 52 52 52 46 H56 C56 56 50 57 46 57 H20 C14 57 12 53 12 48 Z" fill="#fff6e4"/><path d="M20 21 H38 M20 30 H38 M20 39 H32" stroke-width="3.5"/>')],
};

/** root: the element that holds them; color: () → color of the reader; changed: called when the player took one away; known: (cell) → has the reader explored it; go: (cell) moves the map there */
export function createNotes(root, { color, changed, known, go }) {
  let list = []; // { topic, text, cells, e }
  const drop = (x) => { clearTimeout(x.timer); list = list.filter((y) => y !== x); x.e.remove(); };
  /** Says whether a click leads somewhere. */
  const label = (x) => { const n = x.cells.length, on = x.e.querySelector('b'); x.e.classList.toggle('leads', n > 0); on.textContent = `${TOPICS[x.topic][0]}${n > 1 ? T` · click to visit the ${n} places` : n ? T` · click to go there` : ''}`; x.e.querySelector('button').ariaLabel = on.textContent; };
  /** text: a message made with M`…`, or a finished sentence from an older game. cells: where it happened, the first one first; every further click goes to the next one */
  function add(topic, text, cells = [], fresh = true) {
    if (!TOPICS[topic]) topic = 'news'; cells = [...new Set(cells)].filter((c) => known(c)); // (never to land in the clouds)
    const same = list.find((x) => JSON.stringify(x.text) === JSON.stringify(text)); if (same) { same.cells = [...new Set([...same.cells, ...cells])]; return label(same); }
    const [name, icon] = TOPICS[topic], x = { topic, text, cells, next: 0, e: document.createElement('div') }; x.e.className = `note${fresh ? ' fresh' : ''}`;
    x.e.innerHTML = `<button type="button" aria-label="${name}">${icon(color())}</button><div class="say"><b>${name}</b><span>${say(text)}</span></div>`;
    const away = () => { drop(x); changed(); }; x.e.oncontextmenu = (e) => { e.preventDefault(); away(); }; x.e.onkeydown = (e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); away(); } };
    x.e.onclick = () => { const to = x.cells.filter((c) => known(c)); if (to.length) go(to[x.next++ % to.length]); }; label(x);
    if (fresh) x.timer = setTimeout(() => x.e.classList.remove('fresh'), SHOW); list.push(x); root.append(x.e);
  }
  return {
    /** After the language was changed. */
    draw() { for (const x of list) { x.e.querySelector('span').innerHTML = say(x.text); label(x); } },
    add, clear() { for (const x of [...list]) drop(x); },
    /** For the saved game: [[topic, text, cells]]; older ones have no cells */
    data: () => list.map((x) => [x.topic, x.text, x.cells]), load(all) { for (const [topic, text, cells] of all ?? []) add(topic, text, cells, false); },
  };
}
