// The budget of a town as a page of its own: every good, happiness, offense, defense and storage, factor by factor. (All goods of a continent together: overview.js) The numbers come from src/rules/budget.js.
import { T, M, say, cap, low, plural, listed, number } from '../text/index.js';
import { RESOURCE_INFO } from './icons.js';
import { BUILDINGS, RESOURCES, RAW, TRADES, REFINERY_NAMES, FEEDS, BREAD_SHARE, EFFICIENCY, EFFICIENCY_SAD, FAR, FAR_STEP, FIREWOOD, COLD_LACK } from '../rules/constants.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const signed = (n) => (n > 0 ? `+${number(n)}` : n < 0 ? `−${number(-n)}` : '0'), tone = (n) => (n > 0 ? 'plus' : n < 0 ? 'less' : 'zero');
/** Efficiency as players see it: 100% is normal. n: how many percent more or less, as the rules count it */
export const outOf100 = (n) => Math.round(10 * (100 + n)) / 10;
const shop = (x) => cap(REFINERY_NAMES[x.refinery]);
/** For how many workers the food of a turn is enough, so that nobody is hungry. Too little bread limits it. goods: { bread: 1, … }; m: the mood they lead to */
export function foodFor(goods, m) {
  const bread = (goods.bread ?? 0) * FEEDS.bread, all = Object.entries(goods).reduce((k, [r, n]) => k + (FEEDS[r] ?? 0) * n, 0);
  return Math.floor((m.bread ? Math.min(all, bread / BREAD_SHARE) : m.fed) + 1e-9);
}
/** True if people or refineries take some of a good next turn. Then a change of 0 is shown as +0: used, but in balance. s: storeBudget */
export const isUsed = (s, r) => (s.gifts[r] ?? 0) > 0 || (s.made[r] ?? 0) < 0;
/** The name of every kind of row. */
const ROW_TEXT = {
  workshop: (x) => cap(TRADES[x.good]), load: (x) => (x.n ? T`Load on the road` : T`${x.pieces} on the road`), uses: (x) => T`${shop(x)} uses`, makes: (x) => T`${shop(x)} makes`, gift: (x) => (x.good in FEEDS ? T`Food for the people` : T`For the people`), luxury: (x) => T`${cap(RESOURCE_INFO[x.good].label)} <small>· ${x.given} of the ${x.want} they want</small>`,
  building: (x) => `${cap(BUILDINGS[x.building].name)}${x.count > 1 ? ` × ${x.count}` : ''}${x.damaged ? T` <small>· ${x.count > 1 ? `${x.damaged} ` : ''}damaged, no effect</small>` : ''}`,
  warmth: (x) => T`Firewood <small>· ${Math.min(x.given, x.want)} of the ${x.want} they need</small>`,
  remote: (x) => T`Far from the capital <small>· ${x.squares} squares</small>`,
  food: (x) => T`Food <small>· for ${plural(x.enough, 'worker')}, currently ${x.need}</small>`, damage: (x) => plural(x.buildings, 'damaged building'), crystals: () => T`Crystals you gave`, base: () => T`Every town`, happiness: (x) => T`Happiness <small>· ${signed(x.percent)}%</small>`,
};
/** The rule about food, for the tooltip. x: the row, enough: for how many workers the food is enough */
const foodRule = (x, enough) => T`${x.bread ? '' : T`There is too little bread. `}With up to ${plural(enough, 'worker')} nobody is hungry. Every worker eats ${1 / FEEDS.bread} bread, or ${1 / FEEDS.cheese} cheese or smoked fish, and at least half of the people have to be fed with bread. Spare food adds a little happiness, which shrinks with every new worker.`;
/** For the slider of a town. burn: pieces it takes per turn, turns: of winter that are still to come, cold: is it winter, low: is the slider set to less, all: what all towns that share the storage need until spring, or null if this is the only one. */
export const warmTip = ({ snow, people, burn, turns, cold, low, all, have, where }) => T`${cold ? T`Every` : T`In winter every`} worker needs ${snow ? FIREWOOD.snow : FIREWOOD.mild} firewood per turn: ${burn} for this town, ${burn * turns} ${cold ? T`until spring` : T`in total`}. ${low ? T`The slider is set too low, the line marks what they need. ` : ''}${people === 1 ? T`1 worker lives` : T`${people} workers live`} here, ${snow ? T`above the snow line. Below it they need half as much` : T`below the snow line. Above it they need twice as much`}. Without firewood they are ${COLD_LACK} points less happy. They take nothing before winter, so you can store it. ${all == null ? '' : T`All your towns ${where} need ${all}${cold ? T` until spring` : T` in total`}. `}You have ${have}.`;
/** The same for firewood. snow: will snow lie on the town in winter? */
export const warmRule = (snow) => T`In winter every worker needs ${snow ? FIREWOOD.snow : FIREWOOD.mild} firewood per turn, because this town lies ${snow ? T`above the snow line. Towns below it, where the ground stays free of snow, need only half as much` : T`below the snow line, where the ground stays free of snow. Towns above it need twice as much`}. Without any firewood the people are ${COLD_LACK} points less happy, and with a part of it accordingly less.`;
/** The same for the distance to the capital. */
const remoteRule = (x) => T`The capital ${x.capital} is ${x.squares} squares away. Every ${FAR_STEP} squares make the people ${FAR} less happy, in a straight line, also across the sea. The capital is the town a kingdom founded first. If it is lost, the oldest town that is left takes its place.`;
/** The star beside the name of a capital, or nothing. */
export const star = (game, t) => (game.capital(t.player)?.id === t.id ? `<i class="capital" title="${T`Capital: the town this kingdom founded first. The farther away its other towns are, the less happy are their people.`}" aria-label="${T`Capital`}">★</i>` : '');
/** All that makes people happy or unhappy, one line each, and the sum. h: { rows, sum, now }, given: the goods they get; the rules stand in the tooltips */
export function feelings(h, given, good) {
  return `${h.rows.map((x) => `<div class="r ${x.n ? '' : 'none'}"${x.kind === 'food' ? ` title="${foodRule(x, foodFor(given, x))}"` : x.kind === 'remote' ? ` title="${remoteRule(x)}"` : x.kind === 'warmth' ? ` title="${warmRule(x.snow)}"` : ''}><span>${ROW_TEXT[x.kind](x.kind === 'food' ? { ...x, enough: foodFor(given, x) } : x, good)}</span><b class="${tone(x.n)}">${signed(x.n)}</b></div>`).join('')}<div class="r total"><span>${T`Happiness`}${h.now === h.sum ? '' : ` <small>· ${h.now < h.sum ? T`at most ${signed(h.now)}` : T`at least ${signed(h.now)}`}</small>`}</span><b class="${tone(h.now)}">${signed(h.now)}</b></div>`;
}
/** Why there is no row at all for a good. */
const nothing = (r) => (RAW.includes(r) ? T`no ${TRADES[r]}` : T`no ${REFINERY_NAMES[r]}${r in FEEDS ? T`, none for the people` : ''}`);
/** Why a row is 0, or less than one could think. weather: kind → name */
export function reason(x, weather) {
  if (x.kind === 'load') return x.n ? '' : T`arrives in ${x.turns} turns`;
  const effort = [x.season > 0 && x.season < 1 ? T`only ${Math.round(100 * x.season)}% in this season` : '', x.efficiency ? T`efficiency ${outOf100(x.efficiency)}%` : ''].filter(Boolean).join(', '), and = (text) => [text, effort].filter(Boolean).join(', ');
  const why = { build: T`still being built`, damaged: T`damaged, needs a repair`, paused: T`paused`, boat: x.turns ? T`the boat sank, a new one in ${plural(x.turns, 'turn')}` : T`the boat sank, rebuild it at the fishing house`, bell: T`the boat waits at home until you release it`, road: T`no road to a town`, burnt: T`the forest is burnt`, season: T`under snow`, weather: x.why === 'weather' && T`stopped by ${weather(x.weather)}`, empty: x.good === 'fish' ? T`no fish left` : x.good === 'wood' ? T`no wood left` : T`no useful land`, worker: T`has no worker`, walking: T`the worker is on the way`, raw: T`no raw goods for it`, slow: T`1 about every ${Math.max(2, Math.round(1 / (x.rate || 1)))} turns` }[x.why];
  if (x.kind === 'gift' && -x.n < x.wanted) return x.missing ? T`you wanted to give ${x.wanted}` : T`up to ${x.wanted}, but more changes nothing now`; if (why) return `${x.n > 0 ? T`an earlier load arrives, now ${why}` : why}${x.why === 'slow' && effort ? `, ${effort}` : ''}${x.why === 'slow' && x.turns > 1 ? T`, ${x.turns} turns on the road` : x.later ? T`, ${x.later} still on the road` : ''}`;
  if (x.kind === 'workshop' && x.turns > 1) return and(x.n ? T`${plural(x.turns, 'turn')} on the road` : T`makes ${x.makes}, which needs ${x.turns} turns on the road`); return x.kind === 'workshop' || x.kind === 'makes' ? effort : '';
}

/** Opens the budget of a town, with arrows to the player's other towns. good: icon of a good; weather: kind → name; who: name of the owner; where: island → name of the store; pick: called with the id of a town the arrows went to; field: makes the input for the name; rename: (id, name) → the name it has now; flows: opens the way of the goods on this continent */
export function showBudget(game, id, { good, weather, who, where, field, rename, pick, flows }) {
  const d = document.createElement('dialog'), towns = game.settlementsOf(game.settlement(id).player).map((x) => x.id); d.className = 'ask budget';
  const go = (step) => { if (towns.length < 2) return; id = towns[(towns.indexOf(id) + step + towns.length) % towns.length]; const top = d.scrollTop; pick(id); draw(); d.scrollTop = top; d.querySelector(step < 0 ? '.prev' : '.next').focus(); };
  function draw() {
  const t = game.settlement(id), b = game.townBudget(id), given = Object.fromEntries(b.goods.flatMap((g) => g.rows.filter((x) => x.kind === 'gift').map((x) => [g.good, -x.n]))), s = b.store, line = (x) => { const why = reason(x, weather); return `<div class="r ${x.n ? '' : 'none'}"><span>${ROW_TEXT[x.kind](x, good)}${why ? ` <small>· ${why}</small>` : ''}</span><b class="${tone(x.n)}">${signed(x.n)}</b></div>`; };
  const goods = b.goods.map((g) => `<div class="g"><div class="r head"><span>${good(g.good)} ${RESOURCE_INFO[g.good].label}${g.rows.length ? '' : ` <small>· ${nothing(g.good)}</small>`}</span><b class="${tone(g.sum)}"${!g.sum && g.rows.some((x) => x.n < 0) ? ` title="${T`Used, but in balance`}">+0` : `>${signed(g.sum)}`}</b></div>${g.rows.map(line).join('')}</div>`).join('');
  const h = b.happiness;
  const full = sum(s.now), then = sum(s.next), lost = sum(s.lost);
  const arrow = (cls, sign, name) => (towns.length > 1 ? `<button type="button" class="skip ${cls}" title="${name}" aria-label="${name}">${sign}</button>` : '');
  d.innerHTML = `<header><div><div class="title"><span>${T`Budget of`}</span>${arrow('prev', '‹', T`Previous town (left arrow key)`)}<i></i>${arrow('next', '›', T`Next town (right arrow key)`)}${towns.length > 1 ? `<small>${T`${towns.indexOf(id) + 1} of ${towns.length}`}</small>` : ''}</div><p>${T`${who}'s ${t.kind}${game.capital(t.player) === t ? T` and capital` : ''}. What the start of your next turn brings and takes, if nothing changes until then.`}</p></div><button type="button" class="close">${T`Close`}</button></header>
    <div class="cols"><section><h4>${T`Goods of this ${t.kind}`}</h4>${goods}</section>
    <section><h4>${T`Happiness`}</h4>${feelings(h, given, good)}<div class="r"><span>${T`Efficiency <small>+${EFFICIENCY}% per point, −${EFFICIENCY_SAD}% below 0</small>`}</span><b class="${tone(game.spirit(t))}">${number(outOf100(game.spirit(t)))}%</b></div>
      ${[[T`Offense`, b.offense], [T`Defense`, b.defense]].map(([name, side]) => `<h4>${name}</h4>${side.rows.map((x) => `<div class="r"><span>${ROW_TEXT[x.kind](x, good)}</span><b>${signed(x.n)}</b></div>`).join('')}<div class="r total"><span>${T`${name} now`}</span><b>${number(side.sum)}</b></div>`).join('')}
      <h4>${T`Storage`}</h4><div class="r"><span>${b.storage.silos.length > 1 ? T`Silos here` : T`Silo here`} <small>${T`level ${listed(b.storage.silos.map((x) => x.level))}`}</small></span></div><div class="r"><span>${T`Full now`}</span><b>${T`${full} of ${s.room}`}</b></div><div class="r"><span>${T`Spoils next turn`}</span><b class="${lost ? 'less' : ''}">${lost ? Object.entries(s.lost).map(([r, n]) => `${number(n)}${good(r)}`).join(' ') : T`nothing`}</b></div><div class="r total"><span>${T`Full next turn`}</span><b>${T`${then} of ${s.room}`}</b></div></section></div>
    <button type="button" class="flows">${T`Production ${where(t.island)}`} <span>→</span></button>`;
  // the name as text with a pencil; a click turns it into an input. Enter or a click elsewhere keeps what was typed, Escape doesn't
  const title = d.querySelector('.title'), text = Object.assign(document.createElement('button'), { type: 'button', className: 'called', title: T`Rename the ${t.kind}` }), label = document.createElement('span'), pen = Object.assign(document.createElement('i'), { textContent: '✎' }); label.textContent = t.name; text.append(label, pen); title.querySelector('i').replaceWith(text); text.insertAdjacentHTML('beforebegin', star(game, t));
  text.onclick = () => {
    const i = field(t); let open = true; const end = (save, back) => { if (!open) return; open = false; if (save) label.textContent = rename(t.id, i.value); title.classList.remove('editing'); i.replaceWith(text); if (back) text.focus(); };
    i.onblur = () => end(true); i.onkeydown = (e) => { if (e.key !== 'Enter' && e.key !== 'Escape') return; e.preventDefault(); end(e.key === 'Enter', true); }; title.classList.add('editing'); text.replaceWith(i); i.focus(); i.select();
  };
  d.querySelector('.flows').onclick = () => { d.close(); flows(t.island); }; d.querySelector('.close').onclick = () => d.close(); if (towns.length > 1) { d.querySelector('.prev').onclick = () => go(-1); d.querySelector('.next').onclick = () => go(1); }
  }
  draw(); d.onclose = () => d.remove(); d.onclick = (e) => { if (e.target === d) d.close(); }; d.addEventListener('keydown', (e) => { e.stopPropagation(); const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (step && !e.target.matches('input')) { e.preventDefault(); go(step); } }); document.body.append(d); d.showModal(); d.querySelector('.close').focus(); d.scrollTop = 0; return d;
}
