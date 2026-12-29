// The overview of a kingdom: one large menu with a tab for all buildings and one for the way of the goods, for one continent at a time, or for one of its cities. The numbers come from storeOverview in src/rules/budget.js.
// To add a tab: another entry in TABS: { name, html(o), after(o, page) }.
import { T, M, say, cap, low, plural, listed, number, language } from '../text/index.js';
import { RESOURCE_INFO, pauseIcon, playIcon, workerIcon } from './icons.js';
import { reason, isUsed, star, outOf100 } from './budget.js';
import { nice } from './dropdown.js';
import { BUILDINGS, BUILD_TURNS, MADE, RAW, RAW_OF, REFINERY_NAMES, REFINE_RATE, TRADES } from '../rules/constants.js';
import { storeOverview } from '../rules/budget.js';

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const signed = (n) => (n > 0 ? `+${number(n)}` : n < 0 ? `−${number(-n)}` : '0'), tone = (n) => (n > 0 ? 'plus' : n < 0 ? 'less' : 'zero'), label = (r) => RESOURCE_INFO[r].label, word = (r) => low(label(r));
/** Food can be given in halves, and other goods may come in smaller parts. */
const tidy = (n) => Math.round(10 * n) / 10;
/** The color of the arrows of every good. */
const FLOW = { wood: '#9a6a3c', brick: '#c4552f', wool: '#8fb3c9', grain: '#e0a81c', ore: '#7d858c', fish: '#4b93b8', timber: '#c99a55', firewood: '#e2703a', pottery: '#b5522f', cheese: '#e8b62c', bread: '#c98a45', crystal: '#5bb7dc', smokedfish: '#b0713a' };
const WHOLE = M`Only whole goods are sent. Parts are kept for the next turns`;
/** What stops the work for good, so that it is worth a warning. The rest is only said. */
const BAD = ['damaged', 'boat', 'road', 'burnt', 'weather', 'empty', 'worker'];

/**
 * Opens the overview. at: any island of the continent to start with; tab: 'buildings' or 'production'.
 * ui: { good, picture, parts, effect, name: island → name of the continent, weather, color, pause(kind: 'worker' or 'refinery', …ids), pick(what was clicked, its cell), choose(island), keep(island, good, on): store a good at all cost or not, title }
 */
export function showOverview(game, p, { at, tab = 'buildings', ...ui }) {
  const { good, picture, parts } = ui, d = document.createElement('dialog'); d.className = 'ask overview'; let focus = null, kept = null;
  const places = [...new Set(game.settlementsOf(p).map((t) => game.store(t.island)))], town = (id) => game.settlement(id)?.name ?? ''; let store = places.includes(game.store(at)) ? game.store(at) : places[0], city = null; // city: id of a town, or null for all of them
  const here = () => game.settlementsOf(p).filter((t) => game.store(t.island) === store);
  const level = (o, r) => { const n = tidy(o.store.next[r] - o.store.now[r]); return `<b>${number(tidy(o.store.now[r]))}</b><span class="${tone(n)}" title="${city == null ? T`${label(r)}: ${tidy(o.store.now[r])} in store, ${tidy(o.store.next[r])} next turn` : T`${label(r)}: ${tidy(o.store.now[r])} in store on ${ui.name(store)}. ${n ? signed(n) : '0'} from ${town(city)} next turn`}">${n || !isUsed(o.store, r) ? (n ? signed(n) : '') : '+0'}</span>`; };

  /** The part of one city: its workshops and refineries, what they bring and what its people get. The stock is still that of the continent, because it is shared. */
  function partOf(o, id) {
    const own = Object.fromEntries(game.townBudget(id).goods.map((g) => [g.good, g])), t = game.settlement(id), mine = o.towns.filter((x) => x.id === id), of = (kinds) => Object.fromEntries(Object.entries(own).map(([r, g]) => [r, g.rows.filter((x) => kinds.includes(x.kind)).reduce((k, x) => k + x.n, 0)])), road = {};
    for (const x of game.loads(p)) if (x.cells.at(-1) === t.cell) road[x.good] = (road[x.good] ?? 0) + x.n;
    return { ...o, road, towns: mine, shops: o.shops.filter((x) => x.town === id), refineries: o.refineries.filter((x) => x.town === id), store: { ...o.store, lost: {}, arrives: of(['workshop', 'load']), made: of(['uses', 'makes']), gifts: mine[0].goods, next: Object.fromEntries(Object.entries(o.store.now).map(([r, n]) => [r, n + own[r].sum])) } };
  }
  const read = () => { const o = storeOverview(game, p, store); o.all = { shops: o.shops, refineries: o.refineries }; return city == null || TABS[tab].whole ? o : partOf(o, city); };

  // ---------- buildings ----------
  /** One building: the picture and the text show it on the map, the round button stops the work or starts it again. */
  const card = ({ pic, name, where, text = '', bad = false, off = false, go, pause = null, about = '' }) => `<div class="b${off ? ' off' : ''}"><button type="button" class="see" data-go="${go}" title="${about || T`Show it on the map`}">${picture(pic)}<span><b>${name}</b>${where ? `<small>${where}</small>` : ''}<small class="${bad ? 'lack' : ''}">${text}</small></span></button>${pause ? `<button type="button" class="stop" data-pause="${pause}" title="${off ? T`Resume: start working again` : T`Pause: stop the work for a while. The worker and the building stay`}" aria-label="${off ? T`Resume` : T`Pause`}: ${name}">${off ? playIcon() : pauseIcon()}</button>` : ''}</div>`;
  const why = (x) => (!x.why || x.why === 'slow' || x.why === 'hungry' ? '' : reason({ ...x, efficiency: 0, later: 0, n: 0 }, ui.weather) || '');
  /** What a workshop brings per turn on average. Only whole goods leave, so a single turn can bring more or less (x.makes). */
  const rate = (x) => (x.why && x.why !== 'slow' ? 0 : game.yieldOf(game.worker(x.worker)));
  const shopCard = (x) => { const w = game.worker(x.worker), stop = why(x), mean = parts(rate(x)); return card({ pic: x.good, name: cap(TRADES[x.good]), where: x.why === 'road' ? '' : town(x.town), text: cap(stop) || T`${mean}${good(x.good)} per turn${Math.abs(rate(x) - x.makes) < 1.5 ? '' : `, <span title="${WHOLE}">${T`next ${x.makes}`}</span>`}${x.turns > 1 ? T`, ${plural(x.turns, 'turn')} away` : ''}`, bad: BAD.includes(x.why), off: x.why === 'paused', go: `worker ${w.id}`, pause: game.active && w.working ? `worker ${w.id}` : null, about: x.efficiency ? T`Efficiency ${outOf100(x.efficiency)}%` : '' }); };
  const refineryCard = (x) => card({ pic: x.good, name: cap(REFINERY_NAMES[x.good]), where: town(x.town), text: x.why === 'raw' ? T`Waiting for ${word(raw(x.good))}` : cap(why(x)) || x.next ? cap(why(x)) || T`1${good(x.good)} in ${plural(x.next, 'turn')}` : `${x.n}${good(raw(x.good))} <i class="to">→</i> ${x.n}${good(x.good)}`, bad: BAD.includes(x.why), off: x.paused, go: `settlement ${x.town}`, pause: game.active && x.why !== 'build' && (x.staffed || x.paused) ? `refinery ${x.town} ${x.slot}` : null, about: x.efficiency ? T`Efficiency ${outOf100(x.efficiency)}%` : '' });
  const raw = (r) => RAW_OF[r], building = (x) => (x.stage < BUILD_TURNS ? T`Being built, ${plural(BUILD_TURNS - x.stage, 'turn')} to go` : x.damaged ? T`Damaged, no effect` : null);
  function others() {
    const mine = here().filter((t) => city == null || t.id === city), out = [];
    for (const t of mine) for (const b of t.buildings) { const n = b.level ?? 1, stop = building(b); out.push({ pic: n > 1 ? `${b.kind}2` : b.kind, name: cap(BUILDINGS[b.kind].name), where: t.name, text: stop ?? ui.effect(BUILDINGS[b.kind], n), bad: b.damaged, go: `settlement ${t.id}` }); }
    for (const t of mine) for (const x of game.silos(t)) out.push({ pic: `silo${x.level}`, name: T`Silo`, where: t.name, text: building(x) ?? T`Room for ${game.siloRoom(x)}`, go: `settlement ${t.id}` });
    for (const t of mine) if (t.homes.length) out.push({ pic: `home${t.kind === 'city' ? '~' : ''}`, name: plural(t.homes.length, 'home'), where: t.name, text: `${plural(game.residents(t), 'worker')}`, go: `settlement ${t.id}` });
    if (city == null) for (const [kind, list] of [['harbor', game.harborsOf(p)], ['lighthouse', game.s.lighthouses.filter((h) => h.player === p)]]) for (const h of list) if (game.store(h.island ?? game.map.island[h.cell]) === store) out.push({ pic: kind, name: cap(kind), text: (h.stage >= BUILD_TURNS && h.damaged ? T`Damaged` : building(h)) ?? (kind === 'harbor' ? (game.lakeHarbor(h) ? T`Ships on the lake` : T`Ships and fishers`) : T`Warns of storms`), bad: h.damaged, go: `${kind} ${h.id}` });
    return out;
  }
  /** What refineries can make of a raw good. Wood is good for two things. */
  const makes = (r) => MADE.filter((f) => raw(f) === r);
  const chain = (r) => `<span class="lvl">${good(r)} ${label(r)} NUM</span>`;
  function buildings(o) {
    const groups = RAW.map((r) => { const list = [...o.shops.filter((x) => x.good === r).map(shopCard), ...o.refineries.filter((x) => raw(x.good) === r).map(refineryCard)]; return list.length ? `<section data-chain="${r}"><h4>${chain(r).replace('NUM', level(o, r))}<i class="to">→</i>${makes(r).map((f) => chain(f).replace('NUM', level(o, f))).join(' ')}</h4><div class="cards">${list.join('')}</div></section>` : ''; }).join('');
    return `${groups || `<p>${T`No workshops or refineries here yet.`}</p>`}<section><h4>${T`Other buildings`}</h4><div class="cards">${others().map(card).join('')}</div></section>`;
  }

  // ---------- production ----------
  /** Raw goods that these refineries use per turn at full work. Those that are paused, unfinished or without a worker need nothing. */
  const need = (list) => list.reduce((k, x) => k + (x.why && x.why !== 'raw' && x.why !== 'slow' ? 0 : REFINE_RATE * (1 + x.efficiency / 100)), 0);
  /** What the refineries for good f need, in red if the workshops of the whole continent bring less on average, because all its towns share their goods. '' = nothing. */
  function wanted(o, f) {
    const mine = need(o.refineries.filter((x) => x.good === f)); if (!mine) return '';
    const r = raw(f), name = word(r), shops = o.all.shops.filter((x) => x.good === r), work = shops.filter((x) => rate(x) > 0), all = need(o.all.refineries.filter((x) => raw(x.good) === r)), get = work.reduce((k, x) => k + rate(x), 0), short = get < all - 0.05;
    let about = T`Full work takes ${parts(all)} ${name} per turn${city == null ? '' : T` on ${ui.name(store)}`}. `;
    if (!short) about += T`Your workshops bring ${parts(get)} on average, so that is enough.`;
    else {
      const build = shops.filter((x) => x.why === 'build').length, off = shops.filter((x) => x.why === 'paused').length, more = work.length ? Math.ceil((all - get) / (get / work.length) - 0.05) : 1, n = Math.max(0, more - build), who = TRADES[r];
      about += T`Your workshops bring ${get ? T`only ${parts(get)} on average` : T`nothing`}. ${off ? T`${plural(off, who)} ${off === 1 ? 'is' : 'are'} paused.` : !work.length && !build ? T`You need a ${who}.` : n ? build ? T`Besides the ${build === 1 ? T`one` : build} being built, about ${plural(n, `more ${who}`)} would cover this.` : T`About ${plural(n, `more ${who}`)} would cover this.` : T`The ${plural(build, who)} being built should cover this.`}`;
    }
    return `<span class="${short ? 'lack' : ''}" title="${about}">${T`needs ${parts(mine)}${good(r)}`}</span><br>`;
  }
  /** Everybody who makes one good, as one box. */
  const crowd = (o, list, r, name) => {
    if (!list.length) return `<div class="n none" data-n="by ${r}"><small>${T`No ${name}`}</small></div>`; const off = list.filter((x) => x.why === 'paused' || x.paused).length, bad = list.filter((x) => BAD.includes(x.why)).length, build = list.filter((x) => x.why === 'build').length;
    const mean = RAW.includes(r) ? parts(list.reduce((k, x) => k + rate(x), 0)) : null;
    const notes = [mean && mean !== '0' && mean !== String(o.store.arrives[r] ?? 0) && `<span title="${T`Per turn. ${WHOLE}`}">${T`average ${mean}`}</span><br>`, raw(r) && wanted(o, r), off && (off === list.length ? T`paused` : T`${off} paused`), bad && `<span class="lack">${T`${bad} stopped`}</span>`, build && T`${build} being built`].filter(Boolean);
    return `<button type="button" class="n by${off === list.length ? ' off' : ''}" data-n="by ${r}" data-chain="${RAW.includes(r) ? r : raw(r)}" title="${list.length > 1 ? T`Show them in the list of buildings` : T`Show it in the list of buildings`}">${picture(r)}<span><b>${list.length > 1 ? `${list.length} × ` : ''}${cap(name)}</b>${notes.length ? `<small>${notes.join(', ').replace('<br>, ', '<br>')}</small>` : ''}</span></button>`;
  };
  /** Raw goods that come in next turn, but are neither used by the refineries nor spoil. */
  const spare = (o, r) => (RAW.includes(r) && o.refineries.some((x) => raw(x.good) === r) ? Math.max(0, tidy(makes(r).reduce((k, f) => k - (o.store.made[f] ?? 0), (o.store.arrives[r] ?? 0) - (o.store.lost[r] ?? 0)))) : 0);
  const stock = (o, r, road = 0) => `<div class="n good${o.store.lost[r] || spare(o, r) ? ' forks' : ''}" data-n="good ${r}">${good(r)}<span><small>${label(r)}</small><span class="lvl">${level(o, r)}</span>${road ? `<small title="${T`On the road to your towns. These goods count once they arrive`}">${T`${road} coming`}</small>` : ''}</span></div>`;
  function production(o) {
    const full = sum(o.store.now), rows = MADE.map((f) => { const r = raw(f); return (makes(r)[0] === f ? crowd(o, o.shops.filter((x) => x.good === r), r, TRADES[r]) + stock(o, r, o.road[r]) : '<i></i><i></i>') + crowd(o, o.refineries.filter((x) => x.good === f), f, REFINERY_NAMES[f]) + stock(o, f); }).join('');
    const towns = o.towns.map((t) => { const x = game.settlement(t.id), eats = Object.entries(t.goods); return `<button type="button" class="n town" data-n="town ${t.id}" data-go="settlement ${t.id}" title="${T`Workers with enough food next turn: ${t.fed} of ${t.need}. Click to change what this ${x.kind} gets`}"><b>${x.name}${star(game, x)}</b><span class="eats">${eats.map(([r, n]) => `<span>${number(tidy(n))}${good(r)}</span>`).join('') || (t.need ? `<small>${T`no food`}</small>` : '')}<span class="${t.fed < t.need ? 'lack' : ''}">${workerIcon(ui.color)}${t.fed}/${t.need}</span></span></button>`; }).join('');
    return `<div class="flow"><svg aria-hidden="true"></svg><div class="lanes">${rows}</div><div class="towns">${towns}</div></div><p class="foot"><span>${city == null ? T`What your next turn brings, if nothing changes until then.` : T`What ${town(city)} adds and takes next turn. The stock is shared by all of ${ui.name(store)}.`}</span><span class="${full >= o.store.room ? 'lack' : ''}">${T`Storage`} ${number(tidy(full))} / ${o.store.room}</span></p>`;
  }
  /** Draws the arrows between the boxes, as wide as the number of goods. */
  function arrows(o) {
    const box = d.querySelector('.flow'), svg = box?.querySelector('svg'); if (!svg) return; const home = box.getBoundingClientRect(), W = box.offsetWidth, H = box.offsetHeight, out = [], tags = [];
    const at = (key) => { const e = box.querySelector(`[data-n="${key}"]`).getBoundingClientRect(); return { l: e.left - home.left, r: e.right - home.left, y: e.top - home.top + e.height / 2, h: e.height }; };
    const draw = (x0, y0, x1, y1, r, n, tag) => {
      const w = n ? Math.min(11, 2.5 + 1.5 * n) : 2, head = Math.max(8, w * 1.25), c = n ? FLOW[r] : '#4a362855', end = x1 - 3, neck = end - head * 1.1, m = (x0 + neck) / 2;
      out.push(`<path d="M${x0} ${y0} C${m} ${y0} ${m} ${y1} ${neck + 1} ${y1}" fill="none" stroke="${c}" stroke-width="${w}"${n ? '' : ' stroke-dasharray="4 5"'}/><path d="M${end} ${y1} L${neck} ${y1 - head * 0.8} V${y1 + head * 0.8} Z" fill="${c}"/>`);
      if (tag && n) tags.push(`<g transform="translate(${tag[0]} ${tag[1]})"><rect x="-13" y="-11" width="26" height="22" rx="11" fill="#fffdf7" stroke="${c}" stroke-width="2"/><text text-anchor="middle" y="5">${number(n)}</text></g>`);
    };
    const straight = (a, b, r, n) => { const A = at(a), B = at(b); draw(A.r + 2, A.y, B.l, B.y, r, n, [(A.r + B.l) / 2 - 4, (A.y + B.y) / 2]); };
    for (const r of RAW) {
      if (o.shops.some((x) => x.good === r) || o.store.arrives[r]) straight(`by ${r}`, `good ${r}`, r, o.store.arrives[r] ?? 0);
      for (const f of makes(r)) { const made = o.store.made[f] ?? 0; if (o.refineries.some((x) => x.good === f)) { straight(`good ${r}`, `by ${f}`, r, made); straight(`by ${f}`, `good ${f}`, f, made); } }
    }
    // what goes elsewhere: spare goods curve away upwards, spoiled ones fall down
    const fork = (path, x, y, dir, n, c, [tx, ty], text, tip) => { const w = Math.min(9, 2.5 + 1.2 * n), head = Math.max(8, w * 1.2), wide = 12 + 7.5 * text.length; out.push(`<path d="${path}" fill="none" stroke="${c}" stroke-width="${w}"/><path d="M${x} ${y + dir * head} L${x - head * 0.8} ${y} H${x + head * 0.8} Z" fill="${c}"/>`); tags.push(`<g class="tag" data-tip="${tip}" transform="translate(${tx} ${ty})"><rect x="${-wide / 2}" y="-11" width="${wide}" height="22" rx="11" fill="#fffdf7" stroke="${c}" stroke-width="2"/><text text-anchor="middle" y="5">${text}</text></g>`); };
    for (const r of [...RAW, ...MADE]) {
      const more = spare(o, r), lost = o.store.lost[r]; if (!more && !lost) continue; const A = at(`good ${r}`), top = A.y - A.h / 2, end = A.y + A.h / 2, x = A.r + 26, mid = (A.l + A.r) / 2 - 24, name = word(r), users = makes(r).filter((f) => o.refineries.some((x) => x.good === f)).map((f) => REFINERY_NAMES[f]);
      if (more) fork(`M${A.r + 1} ${A.y - 17} C${x - 6} ${A.y - 17} ${x} ${A.y - 24} ${x} ${top - 3}`, x, top - 4, -1, more, FLOW[r], [x + 26, top - 8], `+${number(more)}`, T`${city == null ? more === 1 ? T`${more} ${name} stays in storage` : T`${more} ${name} stay in storage` : more === 1 ? T`${more} ${name} goes to the shared storage` : T`${more} ${name} go to the shared storage`}. More comes in than the ${users.length > 1 ? T`${users[0]} and the ${users[1]} use` : T`${users[0]} uses`}.`);
      if (lost) fork(`M${mid} ${end + 1} C${mid} ${end + 13} ${mid + 18} ${end + 4} ${mid + 18} ${end + 17}`, mid + 18, end + 16, 1, lost, '#d8382f', [mid + 62, end + 16], T`${tidy(lost)} spoil`, T`${tidy(lost)} ${name} spoil next turn. The storage is full.`);
    }
    for (const r of MADE) { const to = o.towns.filter((t) => t.goods[r]), A = to.length && at(`good ${r}`); to.forEach((t, k) => { const B = at(`town ${t.id}`), eats = Object.keys(t.goods).sort((a, b) => raws(a) - raws(b)), i = eats.indexOf(r), gap = Math.min(16, (B.h - 14) / eats.length); draw(A.r + 2, A.y + (k - (to.length - 1) / 2) * 7, B.l, B.y + (i - (eats.length - 1) / 2) * gap, r, t.goods[r]); }); if (to.length) tags.push(`<g transform="translate(${A.r + 22} ${A.y})"><rect x="-16" y="-11" width="32" height="22" rx="11" fill="#fffdf7" stroke="${FLOW[r]}" stroke-width="2"/><text text-anchor="middle" y="5">${number(tidy(o.store.gifts[r]))}</text></g>`); }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = out.join('') + tags.join('');
  }
  const raws = (r) => RAW.indexOf(raw(r));

  // ---------- storage ----------
  /** One good: how much there is, how that changes, and what happens to it when the storage is full. */
  function shelf(o, r) {
    const now = tidy(o.store.now[r]), n = tidy(o.store.next[r] - o.store.now[r]), lost = tidy(o.store.lost[r] ?? 0), keep = game.keeping(p, store, r) > 0, name = word(r);
    const choice = (on, text, about) => `<label title="${about}"><input type="checkbox" data-keep="${r} ${on ? 1 : 0}" ${keep === on ? 'checked' : ''} ${game.active ? '' : 'disabled'}>${text}</label>`;
    return `<div class="s${keep ? ' kept' : ''}">${good(r)}<b class="name">${label(r)}</b><b class="n0">${number(now)}</b><span class="${tone(n)}" title="${T`${now} now, ${tidy(o.store.next[r])} next turn`}">${n ? `${n > 0 ? '▲' : '▼'} ${signed(n)}` : isUsed(o.store, r) ? '+0' : ''}</span><small class="lack">${lost ? T`${lost} spoil${lost === 1 ? 's' : ''}` : ''}</small><span class="choice" role="group" aria-label="${label(r)}">${choice(true, T`Store`, T`Keep ${name} at all cost: when the storage is full, other goods spoil first`)}${choice(false, T`Store if possible`, T`When the storage is full, ${name} can spoil`)}</span></div>`;
  }
  function storage(o) {
    const { room } = o.store, full = tidy(sum(o.store.now)), then = tidy(sum(o.store.next)), lost = tidy(sum(o.store.lost)), col = (list, name) => `<section><h4>${name}</h4>${list.map((r) => shelf(o, r)).join('')}</section>`;
    return `<div class="fill" title="${T`When there is no room left, goods marked with Store if possible spoil first, those there are most of before others. If that is not enough, the goods marked with Store follow, and food (bread, cheese and smoked fish) spoils last.`}"><span>${T`Storage ${ui.name(store)}`}</span><i><u style="width:${room ? Math.min(100, (100 * full) / room) : 0}%" class="${full >= room ? 'full' : ''}"></u></i><b class="${full >= room ? 'lack' : ''}">${number(full)} / ${room}</b><span>${T`${then} next turn`}${lost ? `, <span class="lack">${T`${lost} spoil${lost === 1 ? 's' : ''}`}</span>` : ''}</span></div><div class="shelves">${col(RAW, T`Raw goods`)}${col(MADE, T`Refined goods`)}</div>`;
  }

  const TABS = { buildings: { name: T`Buildings`, html: buildings }, production: { name: T`Production`, html: production, after: arrows }, storage: { name: T`Storage`, html: storage, whole: true } }; // whole: always for the whole continent, because its towns share the storage
  d.innerHTML = `<header><div class="tabs" role="tablist">${Object.entries(TABS).map(([k, t]) => `<button type="button" role="tab" data-tab="${k}">${t.name}</button>`).join('')}</div><label>${T`Continent`} <select>${places.map((i) => `<option value="${i}">${ui.name(i)}</option>`).join('')}</select></label><label>${T`City`} <select class="city"></select></label><button type="button" class="close">${T`Close`}</button></header><div class="page" role="tabpanel"></div>`;
  const page = d.querySelector('.page'), pick = d.querySelector('select'), cities = d.querySelector('.city'); let seen = null;
  function draw() {
    const o = read(), top = page.scrollTop; for (const b of d.querySelectorAll('[data-tab]')) { b.classList.toggle('on', b.dataset.tab === tab); b.setAttribute('aria-selected', b.dataset.tab === tab); } pick.value = store; cities.replaceChildren(new Option(T`All`, ''), ...here().map((t) => new Option(`${t.name}${game.capital(t.player) === t ? ' ★' : ''}`, t.id))); cities.value = city ?? ''; cities.parentElement.style.visibility = TABS[tab].whole ? 'hidden' : '';
    page.className = `page ${tab}`; page.innerHTML = TABS[tab].html(o); page.scrollTop = seen === `${tab} ${store} ${city}` ? top : 0; seen = `${tab} ${store} ${city}`; TABS[tab].after?.(o, page); if (focus) page.querySelector(`[data-pause="${focus}"]`)?.focus({ preventScroll: true }); focus = null; if (kept) page.querySelector(`[data-keep="${kept}"]`)?.focus({ preventScroll: true }); kept = null;
  }
  d.onclick = (e) => {
    if (e.target === d) return d.close(); const b = e.target.closest('button'), { tab: to, pause, go, chain: r } = b?.dataset ?? {}; if (!b) return; if (b.matches('.close')) return d.close();
    if (to) { tab = to; draw(); } else if (pause) { focus = pause; const [kind, ...ids] = pause.split(' '); ui.pause(kind, ...ids.map(Number)); draw(); } else if (go) { const [kind, id] = go.split(' '); d.close(); ui.pick(kind, +id); }
    else if (r) { tab = 'buildings'; draw(); const s = page.querySelector(`section[data-chain="${r}"]`); if (s) { page.scrollTop += s.getBoundingClientRect().top - page.getBoundingClientRect().top; s.classList.add('found'); } }
  };
  page.onchange = (e) => { const to = e.target.dataset.keep; if (!to) return; const [r, on] = to.split(' '); ui.keep(store, r, on === '1'); kept = to; draw(); }; // (one of the two boxes is always checked)
  pick.onchange = () => { store = +pick.value; city = null; ui.choose(store); draw(); };
  cities.onchange = () => { city = cities.value ? +cities.value : null; draw(); };
  const again = () => TABS[tab].after?.(read(), page); addEventListener('resize', again); d.onclose = () => { removeEventListener('resize', again); d.remove(); };
  d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.append(d); d.showModal(); nice(pick); nice(cities); draw(); d.querySelector(`[data-tab="${tab}"]`).focus(); return d;
}
