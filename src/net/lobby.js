// Playing over WiFi, part 2: the start menu. Without the host program it says how to start a WiFi game; with it, it shows the address for the others
// and who is here. The host chooses the map with the same fields as for a game at one computer; the others see the same fields, but can't change them.
const KEY = 'sotw2-netme', MODE = 'sotw2-mode', MOST = 4, ZIP = 'https://github.com/afaisst/SailorsOfTheWorld2/archive/refs/heads/main.zip';
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/** palette: name → color. does: { setup(): the map and rules chosen here, adopt(setup): show those of the host, start(players): the host begins, saves(list): show the saved games, mode(): one computer or WiFi was chosen, most: letters of a name } */
export function createLobby(conn, palette, does) {
  const menu = $('menu'), box = $('net'), go = document.querySelector('#menu .go'), quit = $('quit'), fields = ['kind', 'isles', 'water', 'mountains', 'upland', 'win', 'weather', 'seed'], names = Object.keys(palette);
  let mode = 'one', notice = '', mine = { name: '', color: names[0] }, typing = 0, drawn = '', making = false;
  try { Object.assign(mine, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* nothing kept */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* private window */ } };
  const join = (name = mine.name) => { notice = ''; keep(); conn.join({ ...mine, name }); };
  const playing = () => conn.room?.phase === 'play', loading = () => conn.room?.phase === 'lobby' && conn.room.load;

  /** 'one' or 'wifi'. asked: the player clicked on it. */
  function choose(next, asked = false) {
    mode = next; document.querySelector(`#mode [value=${mode}]`).checked = true; if (asked) { notice = ''; try { localStorage.setItem(MODE, mode); } catch { /* private window */ } }
    if (mode === 'wifi') { if (conn.room && !conn.me && !playing()) join(); } else if (conn.me) conn.leave(); // (whoever opens the page of the WiFi game is in it)
    does.mode(mode); draw(true); tellSetup();
  }
  /** The host tells the others which map and rules are chosen. */
  function tellSetup() {
    if (mode !== 'wifi' || !conn.isHost || conn.room.phase !== 'lobby' || conn.room.load) return; const now = JSON.stringify(does.setup()), was = conn.room.setup ?? {};
    if (now !== JSON.stringify(Object.fromEntries(Object.keys(does.setup()).map((k) => [k, was[k]])))) conn.send('u', now);
  }
  for (const k of fields) $(k).addEventListener('change', tellSetup);
  for (const e of document.querySelectorAll('#mode input')) e.onchange = () => choose(e.value, true);

  // ---------- drawing ----------
  const row = (color, name, away, ...more) => { const dot = el('span', { className: 'dot' }); dot.style.background = color; return el('div', { className: `kingdom${away ? ' away' : ''}` }, dot, el('span', { className: 'who', textContent: name }), ...more); };
  const note = (text) => el('em', { textContent: text }), small = (text, act, title = '') => el('button', { type: 'button', textContent: text, onclick: act, title });
  function ownRow() {
    const { me, room } = conn, taken = room.players.filter((p) => p !== me).map((p) => p.color), color = me?.color ?? mine.color, name = el('input', { type: 'text', value: mine.name, placeholder: color, maxLength: does.most, autocomplete: 'off', spellcheck: false, ariaLabel: 'Name of your kingdom' }), dots = el('span', { className: 'dots' });
    const tell = () => { clearTimeout(typing); keep(); if (conn.me) conn.send('j', JSON.stringify(mine)); };
    name.oninput = () => { mine.name = name.value; clearTimeout(typing); typing = setTimeout(tell, 400); }; name.onchange = tell; name.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } };
    for (const [c, hex] of Object.entries(palette)) { const off = taken.includes(c), dot = el('input', { type: 'radio', name: 'mycolor', value: c, checked: c === color, disabled: off, title: off ? `${c} is taken` : c, ariaLabel: c }); dot.style.setProperty('--c', hex); dot.onchange = () => { mine.color = c; tell(); }; dots.append(dot); }
    return el('div', { className: 'kingdom' }, name, dots);
  }
  function howTo() {
    const web = location.protocol === 'https:', get = el('li', {}, el('a', { href: ZIP, textContent: 'Download the game' }), ' and unpack it.');
    return el('ol', {}, ...(web ? [get] : []), el('li', { textContent: 'Double-click start.command in the folder of the game (Mac or Linux).', title: 'If the Mac blocks it the first time: System Settings, Privacy & Security, Open Anyway.' }), el('li', { textContent: 'Choose WiFi here. The others open the address you see then, in any browser on the same WiFi.' }));
  }
  function people() {
    const { room, me, isHost } = conn;
    if (loading()) return room.load.card.players.map((p, i) => { const who = room.players.find((q) => q.seat === i); return row(p.hex, p.name, !who, who ? note(who.pid === room.you ? 'you' : 'is here') : me?.seat != null ? note('not here yet') : small('That\'s me', () => { if (!conn.me) join(p.name); conn.send('a', i); })); });
    if (playing()) return room.players.map((p) => row(palette[p.color], p.name, !p.online, p.pid === room.you ? note('you') : p.online ? note('plays') : me ? note('away') : small('That\'s me', () => join(p.name), 'Take this place in the game')));
    return room.players.map((p) => (p === me ? ownRow() : row(palette[p.color], p.name, !p.online, ...(p.pid === room.host ? [note('host')] : []), ...(p.online ? [] : [note('away')]), ...(isHost ? [small('×', () => conn.send('k', p.pid), 'Remove')] : []))));
  }
  function draw(force = false) {
    if (menu.hidden) return; const { room, me, isHost, helper } = conn, wifi = mode === 'wifi', key = JSON.stringify([mode, room, helper, notice, conn.offline, making]); if (key === drawn && !force) return; drawn = key;
    const host = isHost && !playing() && !loading(); menu.dataset.net = !wifi ? 'one' : !helper || !room ? 'off' : playing() ? 'play' : host ? 'host' : 'guest';
    box.hidden = !wifi; $('many').hidden = $('kingdoms').hidden = wifi; for (const k of [...fields, 'shuffle']) $(k).disabled = wifi && !host; quit.hidden = true; if (!making) { go.disabled = false; go.textContent = 'Play!'; } if (!wifi) return;
    const typed = document.activeElement?.type === 'text' && box.contains(document.activeElement) ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null, warn = notice || (conn.offline ? 'No connection to the host\'s computer. Trying again …' : '');
    const top = warn ? [el('p', { className: 'lack', textContent: warn })] : [];
    if (!helper) { box.replaceChildren(...top, howTo()); return; } if (!room) { box.replaceChildren(...top, el('p', { textContent: 'Connecting …' })); return; }
    const addr = room.addr.map((a) => `http://${a}:${room.port}`); if (!room.addr.length) top.push(el('p', { className: 'lack', textContent: 'This computer is in no network. Connect it to the WiFi first.' }));
    else if (host || loading()) top.push(el('p', { textContent: 'The others open this address:' }), el('div', { className: 'addr', textContent: addr[0], title: `In any browser on the same WiFi. There is nothing to install.${addr.length > 1 ? ` If it doesn't work, try ${addr.slice(1).join(' or ')}` : ''}` }));
    box.replaceChildren(...top, ...people()); if (typed) { const i = box.querySelector('input[type=text]'); i?.focus(); i?.setSelectionRange(...typed); }
    if (making) return; const button = (text, on) => { go.textContent = text; go.disabled = !on; }, link = (text, act, title = '') => { quit.hidden = false; quit.textContent = text; quit.onclick = act; quit.title = title; };
    if (playing()) { button(me ? 'Back to the game' : room.players.some((p) => !p.online) ? 'Who are you?' : 'A game is being played', !!me); if (isHost) link('End this game', () => conn.send('end'), 'For everybody. It stays saved and can be continued'); }
    else if (loading()) { button(me?.seat == null ? 'Who are you?' : isHost ? 'Continue the game' : 'Waiting for the host …', isHost && me?.seat != null); go.title = isHost ? 'Whoever isn\'t here yet can join later. You can play their turns meanwhile.' : ''; if (isHost) link('Start a new game instead', () => conn.send('load')); }
    else if (!me) button(room.players.length >= MOST ? 'The game is full' : 'Join', room.players.length < MOST);
    else if (isHost) button(room.players.length < 2 ? 'Waiting for others …' : 'Play!', room.players.length > 1);
    else button('Waiting for the host …', false);
  }
  /** The button at the bottom was pressed. False if this is no WiFi game. */
  function press() {
    if (mode !== 'wifi') return false; const { room, me, isHost } = conn; if (!room || making) return true;
    if (playing()) { if (me) join(me.name); } else if (!me) join(); else if (loading()) { if (isHost) conn.send('go'); } else if (isHost && room.players.length > 1) does.start(room.players);
    return true;
  }

  conn.on('room', (room) => {
    if (mode === 'wifi' && !conn.isHost && !playing() && !room.load && room.setup?.seed) does.adopt(room.setup); if (room.load?.setup) does.adopt(room.load.setup);
    does.saves(mode === 'wifi' ? room.saves ?? [] : null); draw(); tellSetup();
  });
  conn.on('offline', () => draw());
  conn.on('no', (why) => { notice = why === 'full' ? 'The game is full.' : 'A game is being played, and this place is taken.'; draw(true); });
  conn.on('dup', () => { notice = 'This game is open in another tab.'; draw(true); });
  conn.init().then((hosted) => {
    if (menu.hidden) return; let last = null; try { last = localStorage.getItem(MODE); } catch { /* nothing kept */ }
    if (hosted) { const first = (room) => { if (!room || first.done) return; first.done = true; if (menu.hidden) return; const own = /^(localhost|127\.)/.test(location.hostname); if (conn.me || !own || last === 'wifi') choose('wifi'); }; conn.on('room', first); first(conn.room); } else draw(true);
  });
  return { draw, press, get wifi() { return mode === 'wifi'; }, say(text) { notice = text; draw(true); }, /** While the world is being made, the button belongs to somebody else. */ busy(on) { making = on; draw(true); } };
}
