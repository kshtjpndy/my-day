"use strict";
/* The same notes on several devices, the part that decides: what counts when two devices changed something. Nothing here draws, saves or sends, so it runs the same in the page and in plain Node (tests/sync-core.test.js).
   Every note is a unit with a path: a plain note under its own name ("steps/x"), and each record of the workspace on its own ("w:items/x"). A unit is [when it was last changed, what it says].
   base is what both devices had the last time they agreed. Whatever differs from it was changed; what only one side changed counts; what both changed is combined field by field. */
const Sync = (() => {
  const plain = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), same = (a, b) => (a === undefined) === (b === undefined) && Lead.same(a) === Lead.same(b);
  const MAPS = ["pins", "snooze", "imports"], STAY = /^(work|workparts|drafts|pulses)\//; // what never travels as a plain note: the workspace goes record by record, and slides being made belong to one page
  /* Lists that are a set of names. In every other list the places matter, so it is taken whole. */
  const SETS = ["deps", "people", "ticks", "off"], LATEST = ["at", "updated", "seen", "minsAt", "latest"];
  /* Fields that only make sense together: they all come from the side whose first one counts. */
  const TOGETHER = [["state", "doneAt", "doneDay", "waived", "took"], ["owner", "give"]];

  /* ---- Combining ---- */
  function pick(mine, theirs, late, at, lost) {
    if (typeof mine === "string" && typeof theirs === "string") { if (mine && theirs && mine.length > 12 && theirs.includes(mine)) return theirs; if (mine && theirs && theirs.length > 12 && mine.includes(theirs)) return mine; }
    const [kept, other] = late ? [mine, theirs] : [theirs, mine]; if (typeof other === "string" && other && typeof kept === "string") lost?.push({ at, kept, other }); return kept;
  }
  /* What a side said, as words for the list of what was changed on both. */
  const said = (x) => (typeof x === "string" ? x : Array.isArray(x) ? x.map(said).filter(Boolean).join(" · ") : plain(x) ? Object.entries(x).filter(([k]) => !["id", "at", "role", "state"].includes(k)).map(([, y]) => said(y)).filter(Boolean).join(" · ") : "");
  const kept2 = (at, kept, other, lost) => { const text = said(Array.isArray(other) && Array.isArray(kept) ? other.filter((x) => !kept.some((y) => same(x, y))) : other).slice(0, 4000); if (text) lost?.push({ at, kept: said(kept).slice(0, 4000), other: text }); };
  function lists(base, mine, theirs, late, at, lost) {
    const all = [...mine, ...theirs], old = Array.isArray(base) ? base : []; if (all.length && all.every((x) => plain(x) && typeof x.id === "string") && [mine, theirs].every((x) => new Set(x.map((y) => y.id)).size === x.length)) {
      const by = (list) => new Map(list.map((x) => [x.id, x])), [b, m, o] = [by(old.filter(plain)), by(mine), by(theirs)], [first, second] = late ? [mine, theirs] : [theirs, mine];
      return [...new Set([...first, ...second].map((x) => x.id))].map((id) => three(b.get(id), m.get(id), o.get(id), late, `${at}/${id}`, lost)).filter((x) => x !== undefined);
    }
    const key = at.split("/"); if (all.every((x) => typeof x === "string") && (at.startsWith("w:pins/") || key.slice(-2).some((x) => SETS.includes(x)))) { const gone = old.filter((x) => !mine.includes(x) || !theirs.includes(x)), [first, second] = late ? [mine, theirs] : [theirs, mine]; return [...new Set([...first, ...second])].filter((x) => !gone.includes(x)); }
    if (key.at(-1) === "turns") { let n = 0; while (n < mine.length && n < theirs.length && same(mine[n], theirs[n])) n++; const [first, second] = late ? [theirs, mine] : [mine, theirs]; return [...first, ...second.slice(n)]; } // a talk that went on here and there: both, one after the other
    const [kept, other] = late ? [mine, theirs] : [theirs, mine]; kept2(at, kept, other, lost); return kept;
  }
  /* late: this device changed it last. A deletion never wins over a change. */
  function three(base, mine, theirs, late, at = "", lost = null) {
    if (same(mine, theirs) || same(theirs, base)) return mine; if (same(mine, base)) return theirs; if (mine === undefined) return theirs; if (theirs === undefined) return mine;
    if (Array.isArray(mine) && Array.isArray(theirs)) return lists(base, mine, theirs, late, at, lost); if (!plain(mine) || !plain(theirs)) return pick(mine, theirs, late, at, lost);
    const old = plain(base) ? base : {}, out = {}, done = new Set();
    if (/^w:items\/[^/]+$/.test(at)) for (const set of TOGETHER) { const [lead] = set, m = !same(mine[lead], old[lead]), o = !same(theirs[lead], old[lead]); if (!m && !o) continue; const from = m && o && !same(mine[lead], theirs[lead]) ? (late ? mine : theirs) : m && !o ? mine : o && !m ? theirs : null; if (from) for (const k of set) { done.add(k); if (from[k] !== undefined) out[k] = from[k]; } }
    for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) { if (done.has(k)) continue; const [b, m, o] = [old[k], mine[k], theirs[k]]; let x;
      if (k === "rev" && Number.isInteger(m) && Number.isInteger(o)) x = same(m, b) ? o : same(o, b) ? m : Math.max(m, o) + 1; else if (LATEST.includes(k) && typeof m === typeof o && (typeof m === "number" || typeof m === "string")) x = m > o ? m : o; else x = three(b, m, o, late, `${at}/${k}`, lost); if (x !== undefined) out[k] = x; }
    return out;
  }
  /* All units of both sides. fits: whether a note is one the app understands; if the combined one isn't, the later one is taken whole. first: this device joins, so where nothing older is known the shared notes count. */
  function merge(base, mine, theirs, { fits = () => true, first = false } = {}) {
    const out = {}, lost = []; for (const path of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      const [b, m, o] = [base, mine, theirs].map((x) => (has(x, path) ? x[path] : undefined)); if (m === undefined || o === undefined) { const one = m || o; if (b === undefined || !same(one[1], b[1])) out[path] = one; continue; }
      if (same(m[1], o[1])) { out[path] = o; continue; } const late = !first && m[0] >= o[0], gone = [], body = three(b?.[1], m[1], o[1], late, path, /^(w:settings|w:v|coach\/views)$/.test(path) ? null : gone);
      if (same(body, o[1])) { out[path] = o; lost.push(...gone); continue; } if (same(body, m[1])) { out[path] = m; lost.push(...gone); continue; } if (!fits(path, body)) { out[path] = late ? m : o; kept2(path, out[path][1], (late ? o : m)[1], lost); continue; } out[path] = [Math.max(m[0], o[0]), body]; lost.push(...gone);
    }
    return { units: out, lost };
  }

  /* ---- The workspace as units, and back ---- */
  function unitsOf(state, log = [], now = Date.now()) {
    const out = { "w:settings": state.settings }; for (const kind of [...Lead.KINDS, ...MAPS]) for (const [id, x] of Object.entries(state[kind] || {})) out[`w:${kind}/${id}`] = x;
    for (const x of log) if (Lead.deletion(x) && x.at > now - Lead.BIN) out[`w:bin/${x.id}`] = x; return out;
  }
  /* A state from units. What didn't change keeps being the same object, so that the store writes only what did. */
  function stateOf(units, old, log = []) {
    const next = { ...old, settings: same(units["w:settings"], old.settings) || !units["w:settings"] ? old.settings : { ...old.settings, ...units["w:settings"] } }, bin = {}; for (const kind of [...Lead.KINDS, ...MAPS]) next[kind] = {};
    for (const [path, x] of Object.entries(units)) { const m = /^w:(\w+)\/(.+)$/.exec(path); if (!m) continue; if (m[1] === "bin") bin[m[2]] = x; else if (has(next, m[1]) && plain(next[m[1]])) next[m[1]][m[2]] = same(x, old[m[1]]?.[m[2]]) ? old[m[1]][m[2]] : x; }
    repair(next); for (const kind of [...Lead.KINDS, ...MAPS]) { const a = Object.keys(next[kind]), b = old[kind] || {}; if (a.length === Object.keys(b).length && a.every((id) => next[kind][id] === b[id])) next[kind] = old[kind]; }
    const had = new Set(log.map((x) => x.id)), kept = log.filter((x) => !Lead.deletion(x) || has(bin, x.id)), more = Object.values(bin).filter((x) => !had.has(x.id)); return { state: next, log: more.length ? [...kept, ...more].sort((a, b) => a.at - b.at) : kept };
  }
  /* Two sound states can make an unsound one: a task done here while a subtask was added there. Nothing is thrown away for that; the link that leads nowhere goes, and what still has open parts is open again. */
  function repair(state) {
    const set = (kind, id, change) => { const x = state[kind][id]; if (x) state[kind][id] = { ...x, ...change, rev: (x.rev || 0) + 1 }; }, live = (kind, id) => Lead.live(state[kind]?.[id]), out = (kind, id, ...keys) => { const x = { ...state[kind][id] }; for (const k of keys) delete x[k]; state[kind][id] = x; set(kind, id, {}); };
    for (let round = 0; round < 30; round++) {
      const wrong = Lead.faults(state).filter((x) => x.code !== "full" && x.code !== "id"); if (!wrong.length) return; const seen = new Set(); for (const { kind, id, code } of wrong) {
        if (seen.has(`${kind}/${id}`)) continue; seen.add(`${kind}/${id}`); const x = state[kind][id], top = x.parent && state.items[x.parent];
        if (kind === "items") { if (code === "orphan" || code === "deep") set(kind, id, { parent: "" }); else if (code === "project") set(kind, id, { project: top ? top.project || "" : "", milestone: "" }); else if (code === "goal") set(kind, id, { goal: "" }); else if (code === "owner") { out(kind, id, "give"); set(kind, id, { owner: "me" }); } else if (code === "milestone") set(kind, id, { milestone: "" }); else if (code === "deps") set(kind, id, { deps: (x.deps || []).filter((y) => y !== id && live("items", y)) }); else if (code === "parts" || code === "list") { out(kind, id, "doneAt", "doneDay", "waived", "took"); set(kind, id, { state: "backlog" }); } else if (code === "series") out(kind, id, "series", "run"); else if (code === "source") out(kind, id, "from"); else if (code === "circle") set(kind, id, { deps: [] });
          else if (code === "twice") { const ids = new Set(), once = (list) => (list || []).filter((y) => !ids.has(y.id) && ids.add(y.id)); set(kind, id, { list: once(x.list), sessions: once(x.sessions) }); } }
        else { const change = {}; if (x.goal && !live("goals", x.goal)) change.goal = ""; if (kind === "goals") change.parent = ""; if (x.project && !live("projects", x.project)) change.project = ""; if (x.item && !live("items", x.item)) change.item = ""; if (x.owner && x.owner !== "me" && !live("people", x.owner)) change.owner = "me"; if (x.person && x.person !== "me" && !live("people", x.person)) change.person = ""; set(kind, id, change); }
      }
    }
  }

  /* ---- Into files ---- */
  /* What stands together in one file. Few files, so that nobody can tell from outside what they hold, but not one alone, so that a small change stays small. */
  const shelfOf = (path) => { if (path === "w:n") return "count"; const [name] = path.split("/"); if (["decks", "chats", "logs"].includes(name)) return path; const n = parseInt(Lead.hash(path).slice(0, 6), 36); return name === "w:items" ? `items-${n % 16}` : name === "w:bin" ? `bin-${n % 4}` : name.startsWith("w:") ? `work-${n % 8}` : `notes-${n % 8}`; };
  const shelves = (units) => { const out = {}; for (const path of Object.keys(units).sort()) (out[shelfOf(path)] ||= {})[path] = units[path]; return out; };
  const isUnits = (x) => plain(x) && Object.values(x).every((u) => Array.isArray(u) && u.length === 2 && Number.isFinite(u[0]) && u[1] !== undefined && u[1] !== null);
  /* Most of the notes would go: that is asked first. A browser that lost its store must never empty the other device. */
  const emptied = (base, mine, theirs) => { const all = Object.keys(base).filter((x) => !x.startsWith("w:bin/")), gone = all.filter((x) => !has(mine, x) && has(theirs, x)).length; return gone >= 5 && gone >= all.length / 2 ? gone : 0; };
  return { same, three, merge, unitsOf, stateOf, repair, shelfOf, shelves, isUnits, emptied, STAY };
})();
if (typeof module === "object") module.exports = Sync;
