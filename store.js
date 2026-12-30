"use strict";
/* Storage for people other than the owner. The page's database belongs to the owner, so a visitor's notes stay in
   the visitor's own browser, under the visitor's own Claude id. Without an id nothing is kept: the notes live in this
   open page only. Same calls as the database. Each note is its own entry and is read again before it is changed, so
   two open tabs don't undo each other, and a write that fails changes nothing. */
const HOME = "career-coach:", LOCKS = "career-coach-lock:", FIRST_NOTES = "career-coach-notes";
function browserStore(person, own1 = null) { // own1: a bigger store of the app on its own address (phone.js)
  const kept = {};
  const box = own1 || (person ? localStorage : { getItem: (key) => own(kept, key) ?? null, setItem: (key, value) => { kept[key] = value; }, removeItem: (key) => { delete kept[key]; } });
  const ROOT = `${HOME}${person || "nobody"}:`;
  const listeners = new Set();
  const tell = () => listeners.forEach((listener) => listener());
  const paths = () => (own1 ? own1.keys() : Object.keys(person ? localStorage : kept)).filter((key) => key.startsWith(ROOT)).map((key) => key.slice(ROOT.length));
  const read = (path) => { try { return safe(JSON.parse(box.getItem(ROOT + path))); } catch { return null; } };
  const put = (path, value) => {
    try { box.setItem(ROOT + path, JSON.stringify(value)); } catch { throw { code: "quota_exceeded" }; }
    if (path.startsWith("chats/")) tidy();
    tell();
  };
  const tidy = () => paths().filter((path) => path.startsWith("chats/")).map((path) => [path, read(path)?.updated || 0])
    .sort((a, b) => b[1] - a[1]).slice(15).forEach(([path]) => box.removeItem(ROOT + path));
  const sure = async () => { if (own1) try { await own1.saved(); } catch { tell(); throw { code: "quota_exceeded" }; } }; own1?.onchange(tell);
  if (person && !own1) addEventListener("storage", (event) => { if (!event.key || event.key.startsWith(ROOT)) tell(); });

  const query = (name, order, count, after) => {
    const docs = () => {
      let found = paths().filter((path) => path.startsWith(`${name}/`)).map((path) => [path.slice(name.length + 1), read(path)]).filter(([, body]) => body)
        .map(([id, body]) => ({ id, data: () => body }));
      if (after) found = found.filter((doc) => doc.data()[after[0]] >= after[1]);
      if (order) found.sort((a, b) => (a.data()[order[0]] > b.data()[order[0]] ? 1 : -1) * (order[1] === "desc" ? -1 : 1));
      return { docs: found.slice(0, count || 1000), metadata: { fromCache: false } };
    };
    return {
      where: (field, sign, value) => query(name, order, count, [field, value]), // only ">=" is used
      orderBy: (field, direction) => query(name, [field, direction], count, after),
      limit: (n) => query(name, order, n, after),
      get: async () => docs(),
      onSnapshot(next) {
        let seen = null; const send = () => { const now = paths().filter((path) => path.startsWith(`${name}/`)).map((path) => [path, box.getItem(ROOT + path)]); if (seen && seen.length === now.length && now.every(([path, text], i) => path === seen[i][0] && text === seen[i][1])) return; seen = now; next(docs()); }; // only when something in this collection is different: each call redraws pages
        listeners.add(send);
        setTimeout(send);
        return () => listeners.delete(send);
      },
    };
  };
  return {
    /* Every note at one moment, and many changes at one moment (sync.js). change gets each note as it stands now and says what it should be; undefined takes it away. */
    peek: () => Object.fromEntries(paths().map((path) => [path, read(path)]).filter(([, body]) => body)),
    lay: async (list, change) => { let n = 0; for (const path of list) { const now = read(path) || undefined, next = change(path, now); if (next === undefined ? now === undefined : JSON.stringify(next) === JSON.stringify(now)) continue; n++; if (next === undefined) box.removeItem(ROOT + path); else box.setItem(ROOT + path, JSON.stringify(safe(next))); } if (n) { tidy(); tell(); await sure(); } return n; },
    collection: (name) => query(name),
    doc: (path) => ({
      async get() { const now = read(path); return { exists: Boolean(now), data: () => now || undefined }; },
      async set(value) { put(path, safe(value)); await sure(); },
      async update(value) { const now = read(path); if (!now) throw { code: "invalid_argument" }; put(path, laidOver(now, safe(value))); await sure(); },
      async delete() { box.removeItem(ROOT + path); tell(); await sure(); },
      // The browser's own locks keep two tabs apart while the note about the right is read and written
      async acquire({ holder, ttlMs = 30000 }) { const key = `${LOCKS}${person || "nobody"}:${path}`, locks = own1 ? localStorage : box, take = () => { let now = null; try { now = JSON.parse(locks.getItem(key)); } catch { /* damaged: free */ } if (now && now.holder !== holder && now.until > Date.now()) return { acquired: false, expiresAt: new Date(now.until).toISOString() }; const until = Date.now() + Math.min(600000, Math.max(1000, ttlMs)); locks.setItem(key, JSON.stringify({ holder, until })); return { acquired: true, holder, expiresAt: new Date(until).toISOString() }; }; return navigator.locks ? navigator.locks.request(key, take) : take(); },
    }),
  };
}
/* Notes that earlier versions kept in this browser without a name. Nobody can tell whose they are, so they are only
   counted here, and used only when the person says they are theirs. */
function namelessNotes() {
  try {
    const keys = Object.keys(localStorage).filter((key) => key === FIRST_NOTES || key.startsWith(`${HOME}guest:`));
    const notes = {};
    for (const key of keys) {
      const value = safe(JSON.parse(localStorage.getItem(key)));
      if (key === FIRST_NOTES) Object.assign(notes, value); else notes[key.slice(`${HOME}guest:`.length)] = value;
    }
    return { keys, notes };
  } catch { return { keys: [], notes: {} }; }
}
