// Dropdowns in the style of the game. nice(select) hides the browser's own one and puts a button with a list in its place. The <select> stays the one that knows the value:
// the rest of the program goes on using its value, disabled, options and `change` event as usual.
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const VALUE = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'), GAP = 5;

export function nice(select) {
  if (!document.body.showPopover) return select; // (an older browser keeps its own dropdown)
  const text = el('span'), button = el('button', { type: 'button', className: 'drop-down' }, text), list = el('div', { className: 'drop-list', popover: 'auto', tabIndex: -1 });
  button.setAttribute('aria-haspopup', 'listbox'); button.setAttribute('aria-expanded', 'false'); list.setAttribute('role', 'listbox');
  const show = () => { text.textContent = select.selectedOptions[0]?.textContent ?? ''; button.disabled = select.disabled; const about = select.ariaLabel ?? select.closest('label')?.firstChild?.textContent.trim() ?? ''; button.setAttribute('aria-label', `${about} ${text.textContent}`.trim()); };
  const pick = (v) => { list.hidePopover(); button.focus(); if (select.value === v) return; select.value = v; select.dispatchEvent(new Event('change', { bubbles: true })); };
  const open = () => {
    list.replaceChildren(...[...select.options].map((o) => { const b = el('button', { type: 'button', textContent: o.textContent, onclick: () => pick(o.value) }); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', o.selected); return b; }));
    list.showPopover(); const r = button.getBoundingClientRect(); list.style.minWidth = `${r.width}px`; const w = list.offsetWidth, h = list.offsetHeight;
    list.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`; list.style.top = `${r.bottom + GAP + h > innerHeight - 8 && r.top - GAP - h >= 8 ? r.top - GAP - h : Math.min(r.bottom + GAP, Math.max(8, innerHeight - h - 8))}px`;
    (list.children[select.selectedIndex] ?? list.firstChild)?.focus();
  };
  let shut = 0; // a press on the button while the list is open closes it already, so the click after it must not open it again
  list.addEventListener('toggle', (e) => { button.setAttribute('aria-expanded', e.newState === 'open'); if (e.newState === 'closed') shut = performance.now(); });
  button.onclick = () => { if (list.matches(':popover-open')) list.hidePopover(); else if (!pressed || performance.now() - shut > 400) open(); pressed = false; }; let pressed = false;
  button.onpointerdown = () => { pressed = list.matches(':popover-open'); };
  button.onkeydown = (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } };
  list.onkeydown = (e) => {
    const all = [...list.children], at = all.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to != null) { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, to))]?.focus(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); list.hidePopover(); button.focus(); } else if (e.key === 'Tab') list.hidePopover();
  };
  list.onclick = (e) => { e.stopPropagation(); if (e.target === list) e.preventDefault(); }; // (a click beside the entries would otherwise press the button of the label around it)
  Object.defineProperty(select, 'value', { configurable: true, get: () => VALUE.get.call(select), set: (v) => { VALUE.set.call(select, v); show(); } });
  select.addEventListener('change', show); new MutationObserver(show).observe(select, { attributes: true, attributeFilter: ['disabled'], childList: true });
  select.hidden = true; select.before(button, list); show(); return select;
}
