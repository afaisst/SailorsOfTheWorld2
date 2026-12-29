// The card with the season and the temperature, beside the kingdoms. In debug mode a click on it opens the season button, a tool for testing.
import { SEASONS, SEASON_ROUNDS, GOODS, WINTER, HOT, COLD } from '../rules/seasons.js';
import { RESOURCE_INFO } from './icons.js';
import { T, M, cap, say } from '../text/index.js';

const draw = (inside, more = '') => `<svg viewBox="0 0 64 64" class="icon"><g stroke="#4a3628" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inside}</g>${more}</svg>`;
const petals = Array.from({ length: 6 }, (_, k) => `<ellipse cx="32" cy="15" rx="8.5" ry="11" fill="#f59ac0" transform="rotate(${k * 60} 32 32)"/>`).join('');
const rays = Array.from({ length: 8 }, (_, k) => `<path d="M32 10 V4" stroke="#f0a020" stroke-width="6" transform="rotate(${k * 45} 32 32)"/>`).join('');
export const SEASON_ICONS = [
  draw(`${petals}<circle cx="32" cy="32" r="9" fill="#ffd04a"/>`),
  draw(`${rays}<circle cx="32" cy="32" r="16" fill="#ffd04a"/>`),
  draw('<path d="M32 4 L38 17 L48 12 L46 25 L59 26 L51 36 L56 44 L41 45 L34 50 L30 50 L23 45 L8 44 L13 36 L5 26 L18 25 L16 12 L26 17 Z" fill="#e2762c"/><path d="M32 26 V61" stroke-width="4"/>'),
  draw('<path d="M32 6 V58 M9 19 L55 45 M55 19 L9 45 M25 9 L32 16 L39 9 M25 55 L32 48 L39 55 M9 30 L18 24 L17 14 M55 34 L46 40 L47 50 M55 30 L46 24 L47 14 M9 34 L18 40 L17 50" stroke="#3f97cc" stroke-width="5" fill="none"/>'),
];
export const seasonIcon = (k) => SEASON_ICONS[k];
const WEATHER = [M`Fewer blizzards and high waves, more floods`, M`Less rain, but more forest fires, and droughts that dry up the corn`, M`More rain, high waves, floods and tornados`, M`Blizzards everywhere. Coasts, lakes and rivers freeze: people can walk on them, ships get stuck`];

/** root: the element of the card. change(k, at): the season button was used; at: with an arrow, to this round of the season (0 = the first). can(): may the season be changed? */
export function createSeasonCard(root, change, can) {
  let open = false, last = null;
  const draw2 = () => last && show(last);
  addEventListener('pointerdown', (e) => { if (open && !root.contains(e.target)) { open = false; draw2(); } }, true);
  function show(game) {
    last = game; const tool = can(); if (!tool) open = false; const c = game.calendar, at = c.day % SEASON_ROUNDS, less = Object.keys(GOODS[c.name]).map((g) => [g, game.yieldShare(g)]).filter(([, n]) => n < 1);
    const next = SEASONS[(c.season + 1) % 4], when = c.left ? T`${c.left + 1} more rounds` : T`its last round`, about = T`${cap(c.name)}: ${when}, then ${next}. ${WEATHER[c.season]}.${c.temp > HOT ? T` It is so hot that much of the corn withers, cows give less milk, and fires and droughts come even more often.` : c.temp < COLD ? T` The hard frost leaves even less corn and milk.` : ''}${less.length ? '' : T` All workers bring in as much as usual.`}${tool ? T` Click to change the season.` : ''}`;
    root.innerHTML = `<${tool ? `button type="button" aria-expanded="${open}"` : 'div'} class="now" title="${about}"><span class="pic">${SEASON_ICONS[c.season]}</span><span class="what"><b>${cap(c.name)}</b><span class="pips">${Array.from({ length: SEASON_ROUNDS }, (_, i) => `<i class="${i <= c.day % SEASON_ROUNDS ? 'on' : ''}"></i>`).join('')}</span></span><span class="deg ${c.season === WINTER ? 'cold' : c.temp > HOT ? 'hot' : ''}">${String(c.temp).replace('-', '−')}°</span></${tool ? 'button' : 'div'}>
      ${less.length ? `<div class="less">${less.map(([g, n]) => `<span title="${T`${RESOURCE_INFO[g].label}: ${n ? T`${Math.round(n * 100)}% of the usual amount` : T`nothing grows`} in this season${c.season === WINTER && g === 'grain' ? T`, and only where no snow lies (see the lens Height)` : ''}`}"><span class="i">${RESOURCE_INFO[g].svg}</span>${Math.round(n * 100)}%</span>`).join('')}</div>` : ''}
      ${open ? `<div class="try"><small>${T`For testing: change the season`}</small><div>${SEASONS.map((s, k) => `<button type="button" data-k="${k}" class="${k === c.season ? 'on' : ''}" title="${T`${cap(s)}: starts now, for all kingdoms`}" aria-label="${cap(s)}">${SEASON_ICONS[k]}</button>`).join('')}</div>
        <div class="step">${[-1, 1].map((d) => `<button type="button" data-d="${d}" ${at + d < 0 || at + d >= SEASON_ROUNDS ? 'disabled' : ''} title="${d < 0 ? T`Back one turn in this season` : T`Forward one turn in this season`}" aria-label="${d < 0 ? T`One turn back` : T`One turn forward`}">${d < 0 ? '‹' : '›'}</button>`).join(`<span>${T`Turn ${at + 1} of ${SEASON_ROUNDS}`}</span>`)}</div></div>` : ''}`;
    if (tool) root.querySelector('.now').onclick = () => { open = !open; draw2(); };
    for (const b of root.querySelectorAll('[data-k]')) b.onclick = () => change(+b.dataset.k);
    for (const b of root.querySelectorAll('[data-d]')) b.onclick = () => change(c.season, at + +b.dataset.d);
  }
  return { show };
}
