// The menu in the game, and the lists of saved games.
import { nice } from './dropdown.js';
import { T, M, say, language, setLanguage, LANGUAGES } from '../text/index.js';
const when = (t) => new Date(t).toLocaleString(language(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const btn = (text, act, className = '') => el('button', { type: 'button', textContent: text, onclick: act, className });
const plain = (t) => t.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`); // (messages are written as HTML)
const nameOf = (x) => (x.auto ? T`Left without saving` : x.name);

/** A pop-up window. Escape or a click beside it closes it. */
function windowOf(title, className, ...kids) {
  const d = el('dialog', { className: `ask ${className}` }, el('h3', { textContent: title }), ...kids);
  d.onclose = () => d.remove(); d.onpointerdown = (e) => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); };
  d.addEventListener('keydown', (e) => e.stopPropagation()); document.body.append(d); d.showModal(); return d;
}
/** A question with one answer besides Cancel. Gives true or false. */
export function sure(title, text, yes) {
  return new Promise((tell) => { let ok = false; const d = windowOf(title, 'sure', el('p', { textContent: text }), el('div', { className: 'btns' }, btn(T`Cancel`, () => d.close()), btn(yes, () => { ok = true; d.close(); }, 'go'))); d.addEventListener('close', () => tell(ok)); });
}
/** The saved games as rows. act(x): what a click on one does. */
async function fill(box, saves, act, title, changed) {
  let all; try { all = await saves.list(); } catch (e) { console.error(e); box.replaceChildren(el('p', { textContent: T`This browser doesn't let the game keep saved games.` })); return []; }
  const shown = title.own ? all.filter((x) => !x.auto) : all;
  box.replaceChildren(...shown.map((x) => el('div', { className: 'saved' },
    el('button', { type: 'button', className: `pick${x.auto ? ' auto' : ''}`, title: title.about, onclick: () => act(x) }, el('b', { textContent: nameOf(x) }), el('small', { textContent: [T`Round ${x.round}`, x.players.map((p) => say(p)).join(', '), when(x.at)].filter(Boolean).join(' · ') })),
    el('button', { type: 'button', className: 'drop', textContent: '×', title: T`Delete`, ariaLabel: T`Delete ${nameOf(x)}`, onclick: async () => { if (!(await sure(T`Delete this game?`, T`${nameOf(x)}, round ${x.round}. This can't be undone.`, T`Delete`))) return; try { await saves.remove(x.id); } catch (e) { console.error(e); } await fill(box, saves, act, title, changed); changed?.(); } }))));
  return shown;
}
/** Pick a saved game to open. */
export async function openWindow(saves, open, changed) {
  const box = el('div', { className: 'list' }), d = windowOf(T`Open a saved game`, 'saves', box, el('div', { className: 'btns' }, btn(T`Cancel`, () => d.close())));
  const again = async () => { changed?.(); if (!box.children.length) box.replaceChildren(el('p', { textContent: T`No saved games yet.` })); };
  await fill(box, saves, (x) => { d.close(); open(x); }, { about: T`Open this game` }, again); again();
}
/** Save the running game under a new name, or replace a saved one. data(): what to save. */
export async function saveWindow(saves, data, suggestion, said) {
  const name = el('input', { type: 'text', className: 'name', value: suggestion, maxLength: 40, autocomplete: 'off', spellcheck: false, required: true, ariaLabel: T`Name of the saved game` }), box = el('div', { className: 'list' }), or = el('p', { textContent: T`Or replace a saved game:`, hidden: true });
  let own = [], busy = false;
  const write = async (title, id) => { if (busy) return; busy = true; try { await saves.save(data(), title, id); d.close(); said(T`Saved as "${plain(title)}".`); } catch (e) { console.error(e); said(T`The game could not be saved. The browser may have no room left.`); } busy = false; };
  const replace = async (x) => { if (await sure(T`Replace this game?`, T`${x.name}, round ${x.round}.`, T`Replace`)) write(x.name, x.id); };
  const form = el('form', { onsubmit: (e) => { e.preventDefault(); const t = name.value.trim(); if (!t) return name.select(); const same = own.find((x) => x.name.toLowerCase() === t.toLowerCase()); if (same) replace(same); else write(t, null); } }, name, el('button', { type: 'submit', className: 'go', textContent: T`Save` }));
  const d = windowOf(T`Save game`, 'saves', form, or, box, el('div', { className: 'btns' }, btn(T`Cancel`, () => d.close()))); name.select();
  const title = { about: T`Replace this game`, own: true }, look = async () => { own = (await saves.list().catch(() => [])).filter((x) => !x.auto); or.hidden = !own.length; };
  own = await fill(box, saves, replace, title, look); or.hidden = !own.length;
}
/** The menu in the game. does: { again(): opens this menu once more (in another language), save, open, leave, graphics: { list, now, set } }, or others: [[text, act, title]] instead of the first three */
export function gameMenu(does) {
  const go = (f) => () => { d.close(); f(); }, pick = el('select', { onchange: () => does.graphics.set(pick.value) }, ...Object.entries(does.graphics.list).map(([k, n]) => el('option', { value: k, textContent: n, selected: k === does.graphics.now() })));
  const tongue = el('select', { onchange: () => { d.close(); setLanguage(tongue.value); does.again(); } }, ...Object.entries(LANGUAGES).map(([k, n]) => el('option', { value: k, textContent: n, lang: k, selected: k === language() })));
  const d = windowOf(T`Menu`, 'gamemenu', btn(T`Back to the game`, () => d.close(), 'go'), ...(does.others ? [] : [btn(T`Save game`, go(does.save)), btn(T`Open a saved game`, go(does.open))]), el('label', { title: T`Choose Fast if the game doesn't run smoothly.` }, T`Graphics`, pick), el('label', {}, el('span', { translate: false, textContent: T`Language` }), tongue), ...(does.others ?? [[T`Main menu`, does.leave, '']]).map(([text, act, title]) => Object.assign(btn(text, go(act)), { title }))); nice(pick); nice(tongue);
  d.querySelector('button').focus(); return d;
}
