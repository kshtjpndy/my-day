"use strict";
/* What is finished stays. While slides are made, every finished group is saved in the person's own notes, with the log and a sign of life.
   So a closed page, a sleeping phone or a reload costs only the group that was being written, and the progress can be seen
   on every screen and on every other device. When the slides are done, these helpers are deleted again. */
/* The name of this window. It outlives a reload, so that a page that comes back knows its own work has stopped. */
const WINDOW = (() => { const fresh = Math.random().toString(36).slice(2, 12); try { const old = sessionStorage.getItem("career-coach-window"); if (old) return old; sessionStorage.setItem("career-coach-window", fresh); } catch { /* not allowed here: then a reload looks like another page for a moment */ } return fresh; })();
const BEAT = 30000, GONE = 100000; // a page in the background may only stir once a minute
const keeper = { line: Promise.resolve(), log: 0, tick: 0, on: "", next: "", failed: false };
const written = () => Promise.race([keeper.line, new Promise((done) => setTimeout(done, 5000))]);
/* What finished slides belong to: the outline and everything they were made from. With other facts, another plan or another style they don't fit any more. */
const madeFrom = (d) => fingerprint(steady([d.facts, d.found, d.sub, d.idea, d.ask, d.who, d.minutes, d.aim, d.plan, d.edition, d.style, d.look, d.dress, d.brand, d.theme, d.chapters, d.example, d.opening]));
const outlineKey = (d) => JSON.stringify([d.title, d.lines, madeFrom(d)]);
/* The finished slides and the plan for the others. What doesn't fit into one note goes into further ones, never shorter than it was written. */
const NOTE_ROOM = 200000, draftPart = (id, n) => (n ? `${id}-p${n + 1}` : id), ofDraft = (id) => (x) => x.id === id || (x.id.startsWith(`${id}-p`) && /^\d+$/.test(x.id.slice(id.length + 2)));
function packDraft(d) {
  const { plan, slides } = half[d.id], bytes = (x) => new Blob([JSON.stringify(x)]).size, done = slides.map((x, i) => { if (!x || x.broken) return null; const { broken, cuts, ...slide } = x; return isSlide(safe(slide)) ? { i, slide } : null; }).filter(Boolean), has = new Set(done.map((x) => x.i));
  const head = { key: outlineKey(d), at: Date.now(), n: slides.length }, out = [{ ...head, plan: plan.map(({ kind, title, part, shows, main }, i) => ({ kind: kind || "", title, part: part || "", shows: has.has(i) ? "" : shows || "", main: Boolean(main) })), slides: [] }]; let room = NOTE_ROOM - bytes(out[0]);
  for (const one of done) { const size = bytes(one); if (size > room) { out.push({ ...head, plan: [], slides: [] }); room = NOTE_ROOM; } out.at(-1).slides.push(one); room -= size; } return out.map(safe);
}
/* One write after the other, always with what is newest. A write that fails doesn't stop the work, but the person is told. */
function keepDraft(d) {
  if (!db || keeper.on !== d.id) return; keeper.next = d.id;
  keeper.line = keeper.line.then(async () => {
    if (keeper.next !== d.id || keeper.on !== d.id) return; keeper.next = "";
    if (half[d.id]?.slides.some(Boolean)) { let failed = false; for (const [n, part] of packDraft(d).entries()) await db.doc(`drafts/${draftPart(d.id, n)}`).set(part).catch(() => { failed = true; }); if (failed !== Boolean(keeper.failed)) { keeper.failed = failed; drawMakingBar(); if (failed) logged("save", t("I couldn't save the finished slides in between. I try again with the next ones. Leave this page open.")); } }
    await keepLogNow(d.id, 15000);
  });
}
async function keepLogNow(id, gap) { if (making === id && Date.now() - keeper.log > gap) { keeper.log = Date.now(); await keepLog(id); } }
/* What an earlier page has left behind for this outline. */
function savedDraft(d) {
  const one = data.drafts.find((x) => x.id === d.id); if (!one || one.key !== outlineKey(d) || one.n !== d.lines.length || one.plan.length !== one.n) return null;
  const slides = Array(one.n).fill(null); data.drafts.filter(ofDraft(d.id)).filter((x) => x.key === one.key).forEach((part) => part.slides.forEach(({ i, slide }) => { if (i < one.n) slides[i] = slide; })); return { key: one.key, plan: one.plan.map((x, i) => ({ ...x, line: i + 1 })), slides };
}
const keptCount = (d) => (half[d.id]?.slides || savedDraft(d)?.slides || []).filter(Boolean).length;

/* ---- A sign of life ---- */
function beat() {
  const d = data.decks.find((x) => x.id === making); if (!db || !d || !work || keeper.on !== d.id) return; const step = workSteps().find(([, at]) => at === work.at)?.[0] || "", now = howFar(d); mayMake(d.id);
  keeper.line = keeper.line.then(() => (keeper.on === d.id ? db.doc(`pulses/${d.id}`).set({ win: WINDOW, at: Date.now(), step: string(step, 200), note: string(work?.note, 200), done: now.done, all: now.all, left: now.left }).catch(() => {}) : undefined)).then(() => keepLogNow(d.id, 55000));
}
/* Only one page makes the slides of a talk. The store lends the right to one window for two minutes, and each sign of life renews it.
   Where the store can't answer, the work goes on: then only the sign of life tells other pages. */
const RIGHT = 120000;
async function mayMake(id) { const lock = db?.doc(`pulses/${id}`); if (!lock?.acquire) return true; try { return (await lock.acquire({ holder: WINDOW, ttlMs: RIGHT })).acquired !== false; } catch { return true; } }
function startKeeping(id) { keeper.on = id; keeper.failed = false; clearInterval(keeper.tick); keeper.log = 0; keeper.tick = setInterval(beat, BEAT); beat(); }
/* done: the slides are saved for good, so the helpers go. Else what is finished waits for the next try. */
async function stopKeeping(id, done) { if (keeper.on !== id) return; clearInterval(keeper.tick); keeper.on = keeper.next = ""; await keeper.line; if (!db || keeper.on === id) return; for (const path of [`pulses/${id}`, ...(done ? [`drafts/${id}`, ...data.drafts.filter(ofDraft(id)).map((x) => `drafts/${x.id}`).filter((x) => x !== `drafts/${id}`)] : [])]) await db.doc(path).delete().catch(() => {}); }
/* The same presentation is being made on another page or device right now. */
const elsewhere = (d) => { const one = data.pulses.find((x) => x.id === d.id); return one && one.win !== WINDOW && Date.now() - one.at < GONE ? one : null; };

/* ---- How far it is, and how long it may still take ---- */
/* Counted from what is done and how long that took, never a made-up bar. left: minutes, 0 if nobody can say. */
function howFar(d) {
  const all = d.lines.length, done = Math.min(all, work?.at > 2 ? all : (work?.slides || []).length); if (!work || !isLong(d)) return { done, all, left: 0 };
  const own = diary.list.filter((x) => x.ask && x.at >= (work.since || 0) && ["design", "write", "check", "repair"].includes(x.phase)), took = own.filter((x) => x.secs > 0).map((x) => x.secs), each = took.length > 2 ? took.reduce((a, b) => a + b, 0) / took.length : 45;
  const after = Math.ceil(all / 9) + 1 + Math.ceil((all * 0.6) / 5) + 3 + Math.ceil(all / 10), over = own.filter((x) => x.state !== "now" && ["check", "repair"].includes(x.phase)).length, planned = (half[d.id]?.plan || []).filter((x) => x.kind).length;
  const open = work.at <= 2 ? Math.ceil((all - done) / 3.4) + Math.ceil((all - planned) / 9) + after : Math.max(2, after - over); return { done, all, left: Math.max(1, Math.round((open * each) / 2 / 60)) };
}
const leftText = (n) => (n ? (n === 1 ? t("About 1 more minute.") : t("About {n} more minutes.", { n })) : "");
const farText = (now) => [t("{n} of {total} slides are written.", { n: now.done, total: now.all }), leftText(now.left)].filter(Boolean).join(" ");
function farBar(now) { const bar = el("progress", "far"); bar.max = now.all; bar.value = now.done; bar.setAttribute("aria-label", t("Slides written")); return bar; }

/* One line above the Slides page, and a dot on its tab from everywhere else: while a presentation is made, and when one has stopped halfway. */
function drawMakingBar() {
  const bar = $("making-bar"), open = work && data.decks.find((x) => x.id === making), other = open ? null : data.decks.find((x) => !x.slides && elsewhere(x)), stopped = open || other || making || maker.stop ? null : data.decks.find((x) => !x.slides && keptCount(x)); let say = "", go = null;
  if (open) { const now = howFar(open); say = [t("I am making your slides."), work?.at <= 2 ? farText(now) : [workSteps().find(([, at]) => at === work.at)?.[0], leftText(now.left)].filter(Boolean).join(". "), keeper.failed && t("They can't be saved in between right now, so leave this page open.")].filter(Boolean).join(" "); go = () => (maker.deck === open.id ? openMaker() : toDecks()); }
  else if (maker.stop) { say = t("I am working on your presentation. Step {n} of {all}.", { n: Math.min(maker.at + 1, DRAFT.length), all: DRAFT.length }); go = () => openMaker(); }
  else if (other) { const one = elsewhere(other); say = [t("Your slides are being made on another page or device."), farText(one)].join(" "); go = toDecks; }
  else if (stopped) { say = t("Your slides stopped halfway. {n} of {total} are kept. Go on here.", { n: keptCount(stopped), total: stopped.lines.length }); go = toDecks; }
  const nav = $("nav-slides"); nav.classList.toggle("busy", Boolean(say)); if (say) nav.setAttribute("aria-label", `${t("Slides")}: ${stopped ? t("stopped halfway") : t("being made")}`); else nav.removeAttribute("aria-label"); bar.hidden = !say || !atSlides(); if (bar.textContent !== say) bar.textContent = say; bar.onclick = go;
}
const toDecks = () => { show("slides"); $("decks-box").scrollIntoView({ block: "start" }); };
/* The clock moves on also while nothing else happens. */
setInterval(() => { if (!loaded) return; drawMakingBar(); if (data.pulses.some((x) => x.win !== WINDOW) && !making && !maker.on) drawDecks(); }, 10000);
/* For a card in the list: being made elsewhere, or left halfway. */
function keptLines(d) {
  const one = elsewhere(d); if (one) return [el("p", "", [t("Your slides are being made on another page or device."), farText(one)].join(" ")), farBar(one), el("p", "soft", [one.step, one.note, t("Last sign {n} seconds ago", { n: Math.max(0, Math.round((Date.now() - one.at) / 1000)) })].filter(Boolean).join(". "))];
  const n = keptCount(d); if (n) return [el("p", "", t("{n} of {total} slides are finished and kept.", { n, total: d.lines.length })), farBar({ done: n, all: d.lines.length }), el("p", "soft", t("The work stopped, for example because the page was closed or the phone went to sleep. It goes on with the rest."))];
  return data.pulses.some((x) => x.id === d.id) ? [el("p", "soft", t("The work on the slides stopped. The outline is kept, so nothing has to be searched for again."))] : [];
}

/* ---- No waiting without end ---- */
/* Runs one question. If not a single sign comes for a long time, it is given up, so that it can be asked again.
   Claude may think for minutes before the first word, but it doesn't pause that long between two words. Time in which the page sleeps doesn't count. */
const SILENT = [320, 120]; // seconds: before the first word, and after it
async function watched(run, signal, searching = false) {
  const stop = new AbortController(), [first, later] = window.SILENT_FOR || SILENT, step = window.SILENT_FOR ? 0.05 : 5; let tick, off, quiet = 0, size = 0;
  const watch = new Promise((_, fail) => {
    off = () => { stop.abort(); fail({ code: "cancelled" }); }; if (signal?.aborted) return off(); signal?.addEventListener("abort", off, { once: true });
    tick = setInterval(() => { quiet += step; if (quiet >= (size && !searching ? later : first)) { stop.abort(); fail({ code: "stalled" }); } }, step * 1000);
  });
  try { return await Promise.race([run(stop.signal, (text) => { size = String(text || "").length; quiet = 0; }), watch]); } finally { clearInterval(tick); signal?.removeEventListener("abort", off); }
}
