// Saved games with a name. They lie in the browser's database (IndexedDB), because there is more room than next to the running game in localStorage.
// Two stores: 'info' for the list { id, name, auto, game, at, round, players, mark }, 'text' for the games themselves.
const KEPT = 5; // so many games that were left without saving are kept

/** The same number for the same text: tells whether a game is already saved just like this. */
export function markOf(text) { let h = 5381; for (let i = 0; i < text.length; i++) h = (h * 33 ^ text.charCodeAt(i)) >>> 0; return `${text.length}-${h}`; }

export function createSaves(name) {
  let opening = null;
  const open = () => (opening ??= new Promise((yes, no) => {
    const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('info', { keyPath: 'id' }); r.result.createObjectStore('text'); };
    r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked'));
  }).catch((e) => { opening = null; throw e; }));
  /** One step: either all of it happens or nothing. */
  async function run(mode, work) {
    const db = await open(); return new Promise((yes, no) => { const t = db.transaction(['info', 'text'], mode), r = work(t.objectStore('info'), t.objectStore('text')); t.oncomplete = () => yes(r?.result); t.onerror = t.onabort = () => no(t.error); });
  }
  const list = async () => (await run('readonly', (info) => info.getAll())).sort((a, b) => b.at - a.at);
  const put = (x, text) => run('readwrite', (info, texts) => { info.put(x); texts.put(text, x.id); });
  const remove = (...ids) => run('readwrite', (info, texts) => { for (const id of ids) { info.delete(id); texts.delete(id); } });
  return {
    list, remove,
    read: (id) => run('readonly', (_, texts) => texts.get(id)),
    /** data: what the running game is saved as. id: the saved game to replace, or null for a new one. */
    async save(data, title, id = null) { const x = { ...about(data), id: id ?? `${Date.now()}-${Math.floor(Math.random() * 1e6)}`, name: title, auto: false }; await put(x, JSON.stringify(data)); return x; },
    /** Keep a game that another one is about to replace, unless it is already saved just like this. */
    async keep(data) {
      const x = about(data), all = await list(); if (all.some((y) => y.mark === x.mark)) return;
      await put({ ...x, id: `auto-${x.game}`, name: '', auto: true }, JSON.stringify(data));
      const old = (await list()).filter((y) => y.auto).slice(KEPT); if (old.length) await remove(...old.map((y) => y.id));
    },
  };
}
function about(data) { return { game: data.game ?? `${data.seed}-${data.state.players.map((p) => p.name).join('-')}`, at: Date.now(), round: data.state.round, players: data.state.players.map((p) => p.name), mark: markOf(JSON.stringify(data.state)) }; }
