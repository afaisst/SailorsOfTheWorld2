// The languages of the game. English is written right in the code, the German for it stands in de.js (game, map maker) and howto.de.js (the page "How to play").
//
//   T`${plural(n, 'worker')} live in ${t.name}`   the text in the language of the player, right away
//   M`Your ship ${name} has sunk`                 a message: only what it says is kept, and every reader gets it in their own language, also from a saved game or over WiFi. Used for all news, and for texts that are written down when the page opens.
//   plural(3, 'turn')                             "3 turns" · "3 Züge"
//
// The key in de.js is the English text with {0}, {1}, … in place of what is inserted, and without spaces at its ends. German sentences can put them in another order and ask for
//   {0:den}      a word with its article in this case (see FORMS), if the word is in WORDS of de.js: {0:der} "der Hafen", {0:einen} "einen Hafen", {0:er} only "er"
//   {0|ist|sind} one of two texts, depending on whether the number {0} is 1
// Whatever is inserted and is a word in WORDS (a trade, a building, a kind of weather …) is translated by itself. A text without German shows up in English.
// tests/text/german.test.js finds texts that have no German yet, and texts that nobody has put into T`…` or M`…`.
import { TEXTS, WORDS } from './de.js';

export const LANGUAGES = { en: 'English', de: 'Deutsch' };
const KEY = 'sotw2-language', page = typeof document !== 'undefined', listeners = [], texts = new Map(Object.entries(TEXTS));
/** Texts that were shown in English because nobody has translated them. */
export const missing = new Set();

let now = 'en';
if (page) {
  let kept = null; try { kept = localStorage.getItem(KEY); } catch { /* private window */ }
  now = LANGUAGES[kept] ? kept : /^de\b/i.test(navigator.languages?.[0] ?? navigator.language ?? '') ? 'de' : 'en'; // (the first time: the language of the browser)
  document.documentElement.lang = now;
}
export const language = () => now;
/** Called after the language was changed, to draw everything again. */
export const onLanguage = (f) => { listeners.push(f); };
export function setLanguage(next, keep = true) {
  if (!LANGUAGES[next] || next === now) return; now = next; if (keep) try { localStorage.setItem(KEY, next); } catch { /* private window */ }
  if (page) { document.documentElement.lang = now; for (const x of pages) x(); } for (const f of listeners) f(now);
}
/** More German texts, for a page of its own. */
export function learn(more) { for (const [k, v] of Object.entries(more)) texts.set(k, v); }

// ---------- words ----------
// for der, die and das. A form that starts with a capital letter gives a capital letter
const FORMS = {
  der: ['der ', 'die ', 'das '], den: ['den ', 'die ', 'das '], dem: ['dem ', 'der ', 'dem '], ein: ['ein ', 'eine ', 'ein '], einen: ['einen ', 'eine ', 'ein '], einem: ['einem ', 'einer ', 'einem '],
  dein: ['dein ', 'deine ', 'dein '], deinen: ['deinen ', 'deine ', 'dein '], deinem: ['deinem ', 'deiner ', 'deinem '], kein: ['kein ', 'keine ', 'kein '], keinen: ['keinen ', 'keine ', 'kein '], dieser: ['dieser ', 'diese ', 'dieses '], diesen: ['diesen ', 'diese ', 'dieses '], diesem: ['diesem ', 'dieser ', 'diesem '],
  zum: ['zum ', 'zur ', 'zum '], im: ['im ', 'in der ', 'im '], vom: ['vom ', 'von der ', 'vom '], ins: ['in den ', 'in die ', 'ins '],
};
const ALONE = { er: ['er', 'sie', 'es'], ihn: ['ihn', 'sie', 'es'], seine: ['seine', 'ihre', 'seine'] }; // instead of the word
const GENDER = ['der', 'die', 'das'];
const upper = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
/** 'der Hafen|Häfen' → its parts. Words without an article have no gender. */
function parse(word) {
  const [one, many = null] = WORDS[word].split('|'), g = GENDER.indexOf(one.slice(0, 3)); return { g: one[3] === ' ' ? g : -1, one: g >= 0 && one[3] === ' ' ? one.slice(4) : one, many };
}
function inForm(word, form = '') {
  if (now !== 'de' || !Object.hasOwn(WORDS, word)) return word;
  const { g, one } = parse(word), f = form.toLowerCase(), list = FORMS[f] ?? ALONE[f]; if (!list || g < 0) return one;
  const text = FORMS[f] ? list[g] + one : list[g]; return form !== f ? upper(text) : text;
}
/** How many of something: form 'dem' gives the plural its n, as in "mit 3 Punkten". */
function count(n, word, form) {
  if (now !== 'de') return `${n} ${word}${n === 1 ? '' : 's'}`;
  if (!Object.hasOwn(WORDS, word)) { note(word); return `${number(n)} ${word}${n === 1 ? '' : 's'}`; }
  const { one, many } = parse(word), all = many ?? one; return `${number(n)} ${n === 1 ? one : form === 'dem' && !/[ns]$/.test(all) ? `${all}n` : all}`;
}
export const number = (n) => (now === 'de' ? String(n).replace('.', ',') : String(n));

// ---------- texts ----------
const kinds = {}; // what else can be inserted, see teach
/** Something that is only turned into text when it is shown. It can be saved and sent. */
class Later { constructor(x) { Object.assign(this, x); } toString() { return say(this); } }
export const later = (x) => new Later(x);
/** How to show other things that are inserted: { good: (r) => its icon } is for later({ good: 'wood' }). */
export const teach = (more) => Object.assign(kinds, more);
const note = (key) => { if (missing.has(key)) return; missing.add(key); if (page) console.warn(`No German text: ${key}`); };

function fill(key, all) {
  let text = key; const inner = key.trim();
  if (now === 'de' && /[a-z]/i.test(inner.replace(/<[^>]*>|\{\d+\}/g, ''))) { const found = texts.get(inner); if (found == null) note(inner); else text = key.replace(inner, () => found); }
  return text.replace(/\{(\d+)(?::(\w+)|\|([^{}|]*)\|([^{}|]*))?\}/g, (_, k, form, one, many) => { const x = all[k]; if (one == null) return say(x, form); const n = typeof x === 'object' ? x?.w && x.n : x; return +n === 1 ? one : many; });
}
/** Anything as text in the language of the player: a message, a word, a number, or a finished sentence (from an older saved game). */
export function say(x, form) {
  if (typeof x === 'number') return number(x); if (x == null || typeof x !== 'object') return inForm(String(x), form);
  if (x.m != null) return fill(x.m, x.a ?? []); if (x.w) return count(x.n, x.w, form);
  if (x.all) { const all = x.all.map((y) => say(y, form)), or = say(M` ${x.or ? M`or` : M`and`} `); return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(x.or ? or : ', ')}${or}${all.at(-1)}`; }
  for (const k in kinds) if (k in x) return kinds[k](x[k]); return String(x);
}
const keyOf = (parts) => parts.reduce((a, s, k) => `${a}{${k - 1}}${s}`);
export const T = (parts, ...all) => fill(keyOf(parts), all);
export const M = (parts, ...all) => new Later({ m: keyOf(parts), ...(all.length && { a: all }) });
export const plural = (n, word) => new Later({ n, w: word });
/** 'a, b and c' */
export const listed = (all, or = false) => new Later({ all: [...all], ...(or && { or }) });
/** Any text or word with a capital letter at the start. */
export const cap = (x) => upper(say(x));
/** An English name such as 'Bricks' as a word inside a sentence; German nouns keep their capital letter. */
export const low = (x) => (x.m ?? String(x)).toLowerCase();

// ---------- the pages ----------
// What stands in the HTML files is English, too, and is exchanged in the page. An element with only simple text in it (<b>, <a>, …) is one text, everything else is taken piece by piece.
const INLINE = new Set(['B', 'A', 'BR', 'CODE', 'KBD', 'EM', 'STRONG', 'SMALL']), ABOUT = ['title', 'aria-label', 'placeholder', 'alt'], pages = [];
const tidy = (s) => s.replace(/\s+/g, ' ').trim(), wordy = (s) => /[a-z]{2}/i.test(s);
/** All texts of a page: [{ key, set(text) }]. Works with everything that has childNodes, tagName, innerHTML, getAttribute; the test reads the files with it. */
export function pageTexts(root) {
  const out = [], simple = (e) => [...e.childNodes].every((x) => x.nodeType !== 1 || (INLINE.has(x.tagName) && !x.getAttribute('id') && simple(x)));
  const walk = (e) => {
    if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.tagName === 'SVG' || e.tagName === 'svg' || e.getAttribute('translate') === 'no') return;
    for (const a of ABOUT) { const s = e.getAttribute(a); if (s && wordy(s)) out.push({ key: s, set(text) { e.setAttribute(a, text); if (a === 'title' && e.dataset?.tip != null) { delete e.dataset.tip; e.removeAttribute('aria-description'); } } }); }
    if ([...e.childNodes].some((x) => x.nodeType === 3 && wordy(x.nodeValue)) && simple(e)) { const key = tidy(e.innerHTML); out.push({ key, set(text) { e.innerHTML = text; } }); return; }
    for (const x of e.childNodes) if (x.nodeType === 1) walk(x); else if (x.nodeType === 3 && wordy(x.nodeValue)) { const s = x.nodeValue, key = tidy(s); out.push({ key, set(text) { x.nodeValue = s.match(/^\s*/)[0] + text + s.match(/\s*$/)[0]; } }); }
  };
  walk(root); return out;
}
/** Shows the page in the language of the player, now and whenever it changes. Has to run before anything else fills the page. */
export function translatePage() {
  const all = pageTexts(document.documentElement); let shown = 'en';
  const draw = () => { if (shown === now) return; shown = now; for (const { key, set } of all) set(now === 'en' ? key : fill(key, [])); }; draw(); pages.push(draw);
}
/** A button for every language. */
export function languageButtons() {
  const box = document.createElement('div'); box.className = 'languages'; box.setAttribute('role', 'group'); box.setAttribute('translate', 'no');
  const all = Object.entries(LANGUAGES).map(([k, name]) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name, lang: k, onclick: () => setLanguage(k) }); box.append(b); return [k, b]; });
  const draw = () => { box.setAttribute('aria-label', T`Language`); for (const [k, b] of all) { b.classList.toggle('on', k === now); b.setAttribute('aria-pressed', k === now); } }; draw(); onLanguage(draw); return box;
}
