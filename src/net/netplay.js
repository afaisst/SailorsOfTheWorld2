// Playing over WiFi, part 3: the game itself (part 1: connection.js, part 2: lobby.js).
//
// Every computer runs the whole game. Only the browser "in control" (ctl) may move: that of the player whose turn it is or, while they
// are away, the host's, who can then play the turn for them. After every move it sends
//   ev  what happened, so that the others can show it (journeys, fights, a new turn), or null
//   st  how the game stands afterwards: { state, news, told, notes, greeted, rev, by }, which the others simply take over
// so the computers can never drift apart, whatever gets lost on the way. Moves of others are shown one after the other; a browser that is far
// behind (hidden tab, reconnected) skips the show and jumps to the latest state. The camera is never sent: everybody looks around on their own.
// `truth` is the latest st, as it was sent or received. The game on the screen of somebody who only watches is a copy of it (see watch() in main.js).

import { M } from '../text/index.js';
const SOON = 120; // milliseconds: changes that follow each other so quickly are sent together

export class NetPlay {
  /** does: { start(world, st), show(st, ev), stand(): how the game stands now, changed(): who may move or who is here has changed, over(why) } */
  constructor(conn, does) {
    Object.assign(this, { conn, does }); this._reset();
    conn.on('start', (d) => this._start(d)); conn.on('s', (d) => this._push(d)); conn.on('c', (d) => this._push(d));
    conn.on('room', () => this._room()); conn.on('offline', () => { if (this.on) does.changed(); });
  }
  _reset() {
    clearTimeout(this.timer);
    Object.assign(this, { on: false, rid: 0, me: 0, ctl: 0, helping: false, rev: 0, by: 0, known: new Map(), queue: [], busy: false, truth: null, waiting: null, timer: 0 }); // known: every state we have seen, number → who made it; waiting: events that still have to be sent
  }

  // ---------- who may do what ----------
  /** Whose turn it is. */
  get turn() { return this.truth?.state.current ?? 0; }
  /** Does this browser play the current turn? (always true on one computer) */
  get acting() { return !this.on || (this.ctl === this.conn.room?.you && (this.turn === this.me || this.helping)); }
  /** The player whose kingdom is on the screen. */
  get eyes() { return this.acting ? this.turn : this.me; }
  here(p) { return !!this.conn.room?.players[p]?.online; }
  /** The current player is away, and it is up to us to play for them, if we like. */
  get canHelp() { return this.on && !this.helping && this.truth.state.winner == null && this.turn !== this.me && this.ctl === this.conn.room?.you && !this.here(this.turn); }
  help() { if (!this.canHelp) return; this.helping = true; this._push({ st: this.truth, full: true, help: true }); }

  // ---------- sending ----------
  /** Something was changed here: tell the others soon. ev: something they can watch. */
  changed(ev = null) {
    if (!this.on || !this.acting) return; (this.waiting ??= []).push(...(ev ? [ev] : []));
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), SOON);
  }
  flush() {
    clearTimeout(this.timer); if (!this.on || !this.waiting) return; const ev = this.waiting; this.waiting = null;
    this.rev++; this.by = this.conn.room.you; this.known.set(this.rev, this.by); const st = this.truth = { ...this.does.stand(), rev: this.rev, by: this.by }, s = st.state;
    this.conn.send('s', `${this.by}-${this.rev}-${Math.random().toString(36).slice(2, 8)}`, s.current, s.winner == null ? 0 : 1, JSON.stringify(cardOf(s)), JSON.stringify(ev.length ? ev : null), JSON.stringify(st));
  }
  /** The turn has ended here. From now on this browser watches like all others, and is shown the same as they are. */
  endTurn(ev) {
    this.changed(ev); const all = this.waiting; this.flush(); this.helping = false; this.truth = JSON.parse(JSON.stringify(this.truth)); this._push({ st: this.truth, ev: all.slice(-1), own: true });
  }

  // ---------- receiving ----------
  _start(d) {
    if (this.on && d.rid === this.rid) { // only the connection was renewed, or our move came too late
      if (d.st.rev === this.rev && d.st.by === this.by) return this._push({ ctl: d.ctl });
      if (d.ctl === this.conn.room.you && d.st.rev < this.rev && this.known.get(d.st.rev) === d.st.by) { this.ctl = d.ctl; this.waiting ??= []; return this.flush(); } // our last moves are still on their way
      return this._push({ ctl: d.ctl, st: d.st, full: true });
    }
    const me = this.conn.room?.players.findIndex((p) => p.pid === this.conn.room.you) ?? -1; if (me < 0) return;
    this._reset(); Object.assign(this, { on: true, rid: d.rid, me, ctl: d.ctl, rev: d.st.rev ?? 0, by: d.st.by ?? 0, truth: d.st, busy: true }); this.known.set(this.rev, this.by); // (moves that arrive while the world is being made have to wait)
    const rid = d.rid; this.does.start(d.world, d.st).then(() => { if (this.rid !== rid) return; this.busy = false; this._pump(); }, (e) => { console.error(e); this.does.over(M`This game can't be shown here. Try another browser.`); });
  }
  _push(it) { if (this.on) { this.queue.push(it); this._pump(); } }
  async _pump() {
    if (this.busy) return; this.busy = true; const rid = this.rid;
    while (this.on && this.rid === rid && this.queue.length) {
      const it = this.queue.shift(), was = this.acting;
      this.ctl = it.ctl ?? this.ctl; if (this.helping && (this.ctl !== this.conn.room?.you || (this.here(this.turn) && !it.help))) this.helping = false;
      if (!it.st) { if (was !== this.acting) await this._show(null); else this.does.changed(); continue; }
      if (!it.help) this.helping = false; this.waiting = null; clearTimeout(this.timer); this.truth = it.st; if (!it.own) { this.rev = it.st.rev ?? 0; this.by = it.st.by ?? 0; this.known.set(this.rev, this.by); }
      await this._show(it.full || document.hidden || this.queue.filter((q) => q.st).length > 4 ? null : it.ev);
    }
    if (this.rid === rid) this.busy = false;
  }
  async _show(ev) { try { await this.does.show(this.truth, ev); } catch (e) { console.error(e); } }
  _room() {
    if (!this.on) return; const { room } = this.conn;
    if (room.phase === 'lobby') return this.does.over(room.you ? M`The game has ended. It is saved on the host's computer.` : M`The host's computer was restarted. The game is saved there.`); // (nobody is known after a restart)
    if (this.helping && this.here(this.turn)) this._push({}); else this.does.changed();
  }
}

/** The few facts about a game for the list of saved games. */
export const cardOf = (s) => ({ round: s.round, setup: s.phase === 'setup', players: s.players.map((p) => ({ name: p.name, hex: p.color })) });
