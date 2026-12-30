"use strict";
/* Copy, bring back or delete every note. The same for the owner and for visitors. */
const ORDER = { coach: null, advice: "date", chats: "updated" }; // a field to page through; the rest have "at"
/* Every note in a collection, page by page, or an error: never a part that looks like the whole. */
async function wholeCollection(name) {
  const found = new Map(), field = name in ORDER ? ORDER[name] : "at", PAGE = 500;
  let last = null;
  for (;;) {
    let query = db.collection(name);
    if (field) { if (last !== null) query = query.where(field, ">=", last); query = query.orderBy(field, "asc"); }
    const { docs, metadata } = await query.limit(PAGE).get();
    if (metadata?.fromCache) throw { code: "unavailable" }; // not confirmed by the store, so it could be incomplete
    const before = found.size;
    docs.forEach((doc) => found.set(doc.id, doc.data()));
    if (docs.length < PAGE) return found;
    if (found.size === before || !field) throw { code: "incomplete" };
    last = docs.at(-1).data()[field];
  }
}
async function allNotes() {
  const notes = {};
  for (const name of COLLECTIONS) for (const [id, body] of await wholeCollection(name)) notes[`${name}/${id}`] = body;
  // The workspace may have been saved while this was read. Then its newest parts are read as well.
  for (let tries = 0; !wholeWork(notes); tries++) { if (tries === 2) break; for (const name of ["work", "workparts"]) { for (const path of Object.keys(notes)) if (path.startsWith(`${name}/`)) delete notes[path]; for (const [id, body] of await wholeCollection(name)) notes[`${name}/${id}`] = body; } }
  return notes;
}
/* Whether every part of the workspace is there and is what it says. */
const wholeWork = (notes) => { const head = notes["work/head"]; return !head || Object.entries(head.parts).every(([name, id]) => { const part = own(notes, `workparts/${id}`); return part?.name === name && leadPartFits(name, id, part.text); }); };
/* A copy that can be brought back, also when the newest state of the workspace is damaged: then with the state before it, or without the workspace. */
function sound(notes) {
  if (wholeWork(notes)) return { notes, short: "" }; const { "work/head": head, ...rest } = notes, older = head.prev && { ...head, parts: head.prev }; if (older) delete older.prev; try { if (older && wholeWork({ ...rest, "work/head": older })) return { notes: { ...rest, "work/head": { ...older, rev: JSON.parse(rest[`workparts/${older.parts.base}`].text).rev } }, short: t("The newest state of your workspace is damaged, so the copy has the state before it.") }; } catch { /* that one neither */ }
  return { notes: Object.fromEntries(Object.entries(rest).filter(([path]) => !path.startsWith("workparts/"))), short: t("Your workspace is damaged, so the copy has everything but the workspace.") };
}
/* The same text for the same notes, whatever order their fields are in. */
const steady = (value) => Array.isArray(value) ? `[${value.map(steady).join()}]` : plain(value) ? `{${Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => `${JSON.stringify(key)}:${steady(value[key])}`).join()}}` : JSON.stringify(value ?? null);

/* Suggestions that were never approved don't come back from a copy, and links to skills that aren't in it are dropped. */
function settle(notes) {
  const skills = notes["coach/skills"] || {}, out = {}, head = notes["work/head"], parts = new Set(Object.values(head?.parts || {}));
  for (const [path, body] of Object.entries(notes)) {
    if (path.startsWith("chats/")) out[path] = { ...body, turns: body.turns.map(({ items, kept, saved, ...turn }) => ({ ...turn, ...((kept || saved) && { saved: kept || saved }) })) };
    else if (path.startsWith("reviews/")) continue;
    else if (path === "work/head" || (path.startsWith("workparts/") && !parts.has(path.slice(10)))) continue;
    else if (path.startsWith("paths/") && !own(skills, path.slice(6))) continue;
    else if (path.startsWith("evidence/")) out[path] = { ...body, ...(body.skill && !own(skills, body.skill) && { skill: "" }), ...(body.event && !Object.hasOwn(notes, `evidence/${body.event}`) && { event: "" }) };
    else out[path] = body;
  }
  if (head) { const { prev: _, ...now } = head; out["work/head"] = now; } // last, so that its parts are there before it
  return out;
}
/* Returns the notes in a backup, or null when anything in it is wrong. */
function readBackup(raw) {
  try {
    const value = safe(JSON.parse(raw));
    const wrapped = value?.app === "career-coach";
    if (wrapped && value.version !== 1) return null;
    const notes = wrapped ? value.notes : value; // copies made before versions were plain notes
    if (!plain(notes) || (!wrapped && !Object.keys(notes).length) || !Object.entries(notes).every(([path, body]) => isNote(path, body)) || !wholeWork(notes)) return null;
    return { made: isDay(value.made) ? value.made : "", notes: settle(notes) };
  } catch { return null; }
}
/* Makes the notes exactly these, then reads them back to be sure. There are no all-or-nothing writes here, so if
   a part fails the old notes are put back and checked too. Answers "done", "undone" or "broken", with the old notes. */
async function replaceNotes(notes) { await syncHold(true); try { return await replaceAll(notes); } finally { syncHold(false); } }
async function replaceAll(notes) {
  let before;
  try { before = await allNotes(); } catch { return { state: "undone" }; }
  const change = async (to) => {
    try {
      const from = await allNotes();
      for (const [path, body] of Object.entries(to)) if (steady(from[path]) !== steady(body) && !(await write(() => db.doc(path).set(body)))) return false;
      for (const path of Object.keys(from)) if (!Object.hasOwn(to, path) && !(await write(() => db.doc(path).delete()))) return false;
      return steady(await allNotes()) === steady(to);
    } catch { return false; }
  };
  if (await change(notes)) return { state: "done", before };
  return { state: (await change(before)) ? "undone" : "broken", before };
}
const wrap = (notes) => JSON.stringify({ app: "career-coach", version: 1, made: day(), notes });
const countNotes = (notes) => {
  const count = (name) => Object.keys(notes).filter((path) => path.startsWith(`${name}/`)).length;
  const own2 = Object.entries(notes).filter(([path]) => /^workparts\/items-/.test(path)).reduce((n, [, x]) => { try { return n + Object.keys(JSON.parse(x.text)).length; } catch { return n; } }, 0);
  return (own2 ? `${t("{n} tasks in the workspace", { n: own2 })}, ` : "") + t("{skills} skills, {steps} steps, {wins} wins, {sessions} training sessions, {evidence} pieces of evidence, {chats} chats", {
    skills: Object.values(notes["coach/skills"] || {}).filter((s) => s?.name && !s.off).length,
    steps: count("steps"), wins: count("wins"), sessions: count("sessions"), evidence: count("evidence"), chats: count("chats"),
  });
};

let armed = null; // what the confirm button will do
function ask(message, button, run) {
  armed = run;
  $("sure-text").textContent = message;
  $("sure-yes").textContent = button;
  $("sure").hidden = false;
  $("sure-yes").focus();
}
$("sure-no").onclick = () => { armed = null; $("sure").hidden = true; };
$("sure-yes").onclick = async () => {
  const run = armed;
  armed = null; $("sure").hidden = true;
  await run?.();
};
async function swap(notes, done) {
  $("data-state").textContent = t("Working. Keep this page open.");
  const { state, before } = await replaceNotes(notes);
  $("data-state").textContent = "";
  if (state === "undone") return toast(t("That didn't work, so your notes were put back as they were."));
  if (state === "broken") {
    $("restore-text").value = wrap(sound(before).notes);
    $("restore-text").closest("details").open = true;
    $("data-state").textContent = t("Something went wrong and not every note could be put back. All your notes from before are in the box below. Copy that text somewhere safe, reload the page, then bring it back.");
    return;
  }
  chat = null; maker.stop?.abort(); maker = freshMaker(); drawChat(); useWords();
  toast(done, () => swap(before, t("Your notes are back.")));
}
$("backup").onclick = async () => {
  if (!db || !loaded) return toast(t("Your notes haven't loaded yet. Try again in a moment."));
  let copy, short;
  try { const got = sound(await allNotes()); copy = wrap(got.notes); short = got.short; }
  catch { return toast(t("Not all your notes could be read, so no copy was made. Check your connection and try again.")); }
  try { await navigator.clipboard.writeText(copy); toast([t("Copied. Paste it somewhere safe and private."), short].filter(Boolean).join(" ")); }
  catch { $("restore-text").value = copy; $("restore-text").closest("details").open = true; $("restore-text").select(); toast([t("Copy the text in the box."), short].filter(Boolean).join(" ")); }
};
$("restore").onclick = () => {
  const found = readBackup($("restore-text").value);
  if (!found) return toast(t("That isn't a complete copy of your notes. Nothing was changed."));
  ask(t("This copy{made} has {what}. It replaces all the notes here now.", { made: found.made ? ` (${nice(found.made)})` : "", what: countNotes(found.notes) }), t("Replace my notes"),
    async () => { $("restore-text").value = ""; await swap(found.notes, t("Your notes are back.")); });
};
$("wipe").onclick = () => ask(t("This deletes your profile, skills, resume, chats, steps, wins, evidence and jobs from this app. Make a copy first if you may want them again. Photos on your slides are deleted for good."), t("Delete everything"), async () => {
  await swap({}, t("Everything was deleted."));
  if (shelf && !data.decks.length) try { for (const { id } of (await shelf.list()).assets) await shelf.delete(id); } catch { toast(t("Some photos could not be deleted. Try again.")); }
});

/* Notes without a name from an earlier version: the person decides. */
function drawNameless(person) {
  const { keys, notes } = namelessNotes();
  $("nameless").hidden = !person || !keys.length;
  if ($("nameless").hidden) return;
  $("nameless-text").textContent = t("This browser holds notes from an earlier version that carry no name. They have {what}. Use them only if they are yours.", { what: countNotes(notes) });
  const gone = () => { keys.forEach((key) => localStorage.removeItem(key)); drawNameless(person); };
  $("nameless-mine").onclick = async () => {
    const found = readBackup(wrap(notes));
    if (!found) return toast(t("These notes are damaged, so they can't be used."));
    const now = await allNotes();
    const { state } = await replaceNotes({ ...found.notes, ...now }); // what is already here wins
    if (state !== "done") return toast(t("That didn't work, so your notes were put back as they were."));
    gone(); toast(t("Your notes are back."));
  };
  $("nameless-delete").onclick = gone;
}
