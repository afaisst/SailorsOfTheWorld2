// The texts that appear when the mouse rests on something in the menus, drawn like the card for the weather on the map instead of the browser's own.
// Nothing else has to know about it: give an element a `title` as usual. Here it is moved to data-tip as soon as the mouse is on it, so that the browser doesn't show its own, too.
// Which element is under the mouse is asked from CSS (:hover), because buttons that are switched off don't send events in every browser.
const LOOK = 100, REST = 350, GAP = 10; // milliseconds between two looks, and until the text appears; pixels to the element

/** The browser's own tooltip away, but the text stays for screen readers. */
function take(e) {
  const text = e.getAttribute('title'); e.removeAttribute('title'); e.dataset.tip = text;
  if (!e.hasAttribute('aria-label')) e.setAttribute(e.textContent.trim() ? 'aria-description' : 'aria-label', text);
}
/** What it is about first, the rest smaller below: 'Name: text' or 'First sentence. The rest.' */
function fill(card, text) {
  const [, name, about] = text.match(/^([^.:!?]{2,32}): (.+)$/s) ?? text.match(/^(.+?[.!?])\s+(?=\S)(.+)$/s) ?? [null, text, '']; card.replaceChildren(Object.assign(document.createElement(about ? 'b' : 'span'), { textContent: name }));
  if (about) card.append(Object.assign(document.createElement('span'), { className: 'more', textContent: about[0].toUpperCase() + about.slice(1) }));
}
export function createTooltips() {
  const card = document.createElement('div'); card.id = 'say'; card.className = 'card'; card.setAttribute('aria-hidden', 'true'); if (card.showPopover) card.popover = 'manual'; else card.hidden = true; document.body.append(card);
  let key = '', since = 0, shown = '', quiet = false; // key: which place the mouse is on; quiet: it was pressed there
  const hide = () => { if (!shown) return; shown = ''; if (card.hidePopover) card.hidePopover(); else card.hidden = true; };
  const look = () => {
    const under = [...document.querySelectorAll(':hover')]; for (const e of under) if (e.hasAttribute('title')) { if (e.title) take(e); else { e.removeAttribute('title'); delete e.dataset.tip; } }
    const e = under.findLast((x) => x.dataset.tip); if (!e) { key = ''; quiet = false; return hide(); }
    const r = e.getBoundingClientRect(), now = `${Math.round(r.left)} ${Math.round(r.top)}`, text = e.dataset.tip; if (now !== key) { key = now; since = performance.now(); quiet = false; hide(); } // (by place, because a menu that is drawn again has new elements)
    if (quiet || performance.now() - since < REST || text === shown) return;
    hide(); fill(card, text); if (card.showPopover) card.showPopover(); else card.hidden = false; shown = text;
    const w = card.offsetWidth, h = card.offsetHeight, side = r.right > innerWidth - 30 && r.width < 100; // at the right edge it goes beside, where it covers no message
    const x = side ? r.left - w - GAP : Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)), y = side ? r.top + r.height / 2 - h / 2 : r.top - h - GAP >= 8 ? r.top - h - GAP : Math.min(innerHeight - h - 8, r.bottom + GAP); card.style.left = `${x}px`; card.style.top = `${Math.max(8, y)}px`;
  };
  setInterval(look, LOOK); addEventListener('pointerdown', () => { look(); quiet = true; hide(); }, true); addEventListener('wheel', hide, { capture: true, passive: true }); addEventListener('blur', hide);
}
