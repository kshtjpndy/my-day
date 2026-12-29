"use strict";
/* The log: what the app really does while it makes a presentation. Every line comes from something that happened: a question to Claude,
   a search, a find that was kept or left out, a measurement, a repair, a failure. Nothing is written for show, and no step is slowed down for it.
   It stays with the presentation, in the person's own notes. It never goes into a search, a file or a question to Claude. */

const PHASES = { plan: w("Plan"), search: w("Research"), outline: w("Outline"), design: w("Design"), write: w("Writing"), check: w("Checking"), repair: w("Repair"), save: w("Saving") };
const LOG_FILTERS = { all: [w("All"), () => true], sources: [w("Sources"), (x) => x.phase === "search"], slides: [w("Slides"), (x) => ["design", "write", "check", "repair"].includes(x.phase)], bad: [w("Problems"), (x) => x.state === "bad" || x.state === "odd"] };
const diary = { on: false, waits: 0, bad: false, began: 0, list: [], filter: "all", node: null, rows: new Map(), tick: 0, long: 0, told: "", ended: "" };

/* ---- Writing it ---- */
/* A new job begins. If one is running already, or waits for the person, the work belongs to that one. */
function openLog(minutes = 0, fresh = false) {
  if (diary.on) { if (minutes) diary.long = minutes; return false; }
  if (diary.waits && !fresh) { Object.assign(diary, { on: true, began: diary.began + Date.now() - diary.waits, last: 0, waits: 0, bad: false }); clearInterval(diary.tick); diary.tick = setInterval(tickLog, 1000); return true; }
  Object.assign(diary, { on: true, waits: 0, bad: false, began: Date.now(), saved: 0, last: 0, list: [], filter: "all", node: null, rows: new Map(), long: minutes, told: "", ended: "" }); clearInterval(diary.tick); diary.tick = setInterval(tickLog, 1000); return true;
}
const clean = (text, most = 700) => { const all = String(text ?? "").replace(/\s+/g, " ").trim(); return all.length > most ? `${all.slice(0, most - 1)}…` : all; };
/* Something that took no time, or is over already. more: lines below it. links: pages. */
function logged(phase, text, { more = [], links = [], state = "done" } = {}) { if (!diary.on) return null; const one = { at: Date.now() - diary.began, phase, text: clean(text), more: more.map((x) => clean(x)).filter(Boolean).slice(0, 60), links: links.filter((x) => /^https:\/\//.test(x?.url || "")).slice(0, 40), state }; diary.list.push(one); showLog(one, true); return one; }
/* Something that begins now. finishLog says how it ended. */
const beginLog = (phase, text, ask = "") => { const one = logged(phase, text, { state: "now" }); if (one) Object.assign(one, { ask, size: 0 }); return one; };
function finishLog(one, { text = "", more = [], links = [], state = "done" } = {}) {
  if (!one || one.state !== "now") return; Object.assign(one, { state, secs: Math.round((Date.now() - diary.began - one.at) / 1000), ...(text && { text: clean(text) }), more: [...one.more, ...more.map((x) => clean(x)).filter(Boolean)].slice(0, 60), links: links.filter((x) => /^https:\/\//.test(x?.url || "")).slice(0, 40) }); showLog(one);
}
/* waits: the person decides something first, then the same work goes on. */
function closeLog(text, state = "done", waits = false) {
  if (!diary.on) return; for (const one of diary.list) if (one.state === "now") finishLog(one, { state: "odd", more: [t("Stopped before it was done.")] });
  logged("save", text, { state }); diary.on = false; diary.ended = text; diary.bad = state === "bad"; diary.waits = waits ? Date.now() : 0; clearInterval(diary.tick); tickLog();
}
/* As it is saved: without the questions themselves, and never larger than a note may be. The longest lists give way first. */
function packLog(old = null) {
  const now = { at: diary.began, secs: Math.round((Date.now() - diary.began) / 1000), list: diary.list.filter((x) => !diary.on || x.state !== "now").map((x) => ({ at: Math.round(x.at / 1000), phase: x.phase, text: x.text, state: x.state === "now" ? "odd" : x.state, ...(x.secs && { secs: x.secs }), ...(x.more.length && { more: x.more }), ...(x.links.length && { links: x.links.map((y) => ({ url: y.url.slice(0, 500), ...(y.name && { name: clean(y.name, 140) }) })) }) })).slice(-300) };
  const runs = [...(Array.isArray(old) ? old : []), now].slice(-5), size = () => new TextEncoder().encode(JSON.stringify(runs)).length, most = 130000; while (runs.length > 1 && size() > most) runs.shift();
  // Too long to keep whole: first the lines get shorter, then fewer, and only at the very end the pages go
  for (const cut of [420, 260, 160]) if (size() > most) now.list.forEach((x) => { if (x.more) x.more = x.more.map((y) => clean(y, cut)); });
  while (size() > most) { const long = now.list.filter((x) => x.more || x.links).sort((a, b) => JSON.stringify(b.more || "").length - JSON.stringify(a.more || "").length)[0]; if (!long) break; if (long.more?.length > 6) long.more = long.more.slice(0, 5); else if (long.more) delete long.more; else delete long.links; } return JSON.parse(JSON.stringify(runs));
}

/* Saved beside the presentation, not in it, so that a long talk has all the room for itself. */
async function keepLog(id) { const old = (data.logs.find((x) => x.id === id)?.runs || []).filter((x) => x.at !== diary.saved), runs = packLog(old); diary.saved = runs.at(-1).at; if (runs.at(-1).list.length) await db.doc(`logs/${id}`).set({ runs, at: Date.now() }).catch(() => {}); } // a log that can't be saved must not disturb the presentation

/* ---- Showing it ---- */
const clockText = (secs) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;
const tookText = (secs) => (secs >= 60 ? t("{m} min {s} s", { m: Math.floor(secs / 60), s: secs % 60 }) : t("{n} s", { n: secs }));
/* One line of the log. Its details open with a tap. */
function logRow(one, now = false) {
  const row = el("li", `log-row is-${one.state}`), body = el("div"), secs = now ? Math.round(one.at / 1000) : one.at, head = el("p"); row.append(el("span", "clock", clockText(secs)), body); body.append(head); head.append(el("span", "log-kind", t(PHASES[one.phase] || PHASES.plan)), el("span", "", one.text));
  const foot = el("p", "soft small log-foot"); if (one.state === "now") { foot.dataset.live = "1"; foot.textContent = t("Working"); } else if (one.secs) foot.textContent = tookText(one.secs); if (foot.textContent) body.append(foot);
  const list = [...(one.more || [])], links = one.links || [];
  if (list.length + links.length) {
    const box = el("details"), inner = el("ul"), count = list.length + links.length; box.append(el("summary", "", count === 1 ? t("1 detail") : t("{n} details", { n: count }))); list.forEach((x) => inner.append(el("li", "", x)));
    links.forEach((x) => { const item = inner.appendChild(el("li")), a = item.appendChild(el("a", "", x.name || hostOf(x.url))); a.href = x.url; a.target = "_blank"; a.rel = "noopener noreferrer"; if (x.name) item.append(el("span", "soft", ` ${hostOf(x.url)}`)); });
    box.append(inner); box.open = one.open ?? count <= 4; box.ontoggle = () => { one.open = box.open; }; body.append(box);
  }
  if (one.ask) { const box = el("details", "log-ask"), pre = el("pre"); box.append(el("summary", "", t("My exact question to Claude")), pre); box.ontoggle = () => { pre.textContent = box.open ? one.ask : ""; }; body.append(box); }
  return row;
}
const shownIn = (one, filter = diary.filter) => LOG_FILTERS[filter][1](one);
/* The newest line stands on top, so that nobody has to scroll. Who reads further down stays where they are. */
function showLog(one, fresh = false) {
  const list = diary.node?.querySelector(".log-list"); if (!list) return; const row = logRow(one, true), before = diary.rows.get(one), body = $("maker-body"), top = list.getBoundingClientRect().top, up = fresh && body?.contains(list) && top < body.getBoundingClientRect().top - 40; row.hidden = !shownIn(one); diary.rows.set(one, row);
  if (before?.isConnected || before?.parentNode) before.replaceWith(row); else list.prepend(row); if (up && !row.hidden) body.scrollTop += row.getBoundingClientRect().height; drawLogHead();
}
function tickLog() {
  const now = Date.now(), gap = now - (diary.last || now); diary.last = now; if (diary.on && gap > 150000) logged("plan", t("The page was asleep for {time}, so the work stood still. It goes on now.", { time: tookText(Math.round(gap / 1000)) }), { state: "odd" });
  for (const [one, row] of diary.rows) if (one.state === "now") { const foot = row.querySelector("[data-live]"), secs = Math.round((Date.now() - diary.began - one.at) / 1000); if (foot) foot.textContent = one.size ? t("{time}, {n} characters written so far", { time: tookText(secs), n: one.size.toLocaleString() }) : one.phase === "search" && !/^You check|^Plan the|^The outline/.test(one.ask || "") ? t("{time}, searching and reading", { time: tookText(secs) }) : t("{time}, Claude is thinking", { time: tookText(secs) }); }
  drawLogHead();
}
/* How long it will take: from this person's own last talks of about that length, else an open estimate. */
function expectText(minutes) {
  const near = data.logs.map((x) => [x.runs[0], data.decks.find((d) => d.id === x.id)]).filter(([run, d]) => d?.slides && run?.secs > 60 && isLong(d) === lastsOf(minutes).long).map(([run]) => run.secs / 60).sort((a, b) => a - b); if (near.length) { const mid = near[Math.floor(near.length / 2)]; return t("Your last ones took about {n} minutes.", { n: Math.max(1, Math.round(mid)) }); }
  const slot = lastsOf(minutes); if (!slot.long) return t("This takes me about 6 to 15 minutes."); const n = slot.lines[1], mid = 8 + n * 0.34; return t("A talk of this length takes me about {a} to {b} minutes.", { a: Math.round((mid * 0.8) / 5) * 5, b: Math.round((mid * 1.7) / 5) * 5 });
}
function drawLogHead() {
  if (!diary.node) return; const secs = Math.round((Date.now() - diary.began) / 1000), now = diary.list.filter((x) => x.state === "now"), last = now.at(-1) || diary.list.at(-1), clock = diary.node.querySelector(".log-time"), told = diary.node.querySelector(".log-now"), kind = last ? t(PHASES[last.phase] || PHASES.plan) : "";
  if (diary.on) clock.textContent = t("{time} so far. {n} steps.", { time: tookText(secs), n: diary.list.length }); if (diary.told !== kind) { diary.told = kind; told.textContent = kind ? t("Now: {what}", { what: kind }) : ""; } // spoken by a screen reader only when the kind of work changes
}
const logText = (list, title) => [title, "", ...list.map((x) => [`${clockText(x.at)}  [${t(PHASES[x.phase] || PHASES.plan)}] ${x.text}${x.secs ? ` (${tookText(x.secs)})` : ""}`, ...(x.more || []).map((y) => `        - ${y}`), ...(x.links || []).map((y) => `        - ${y.name ? `${y.name}: ` : ""}${y.url}`)].join("\n"))].join("\n");
const copyLog = (list, title) => press(t("Copy the log"), () => navigator.clipboard.writeText(logText(list(), title)).then(() => toast(t("Copied.")), () => toast(t("Copying isn't allowed here. Mark the text and copy it yourself."))), "link");
const filterRow = (now, choose) => { const row = el("div", "row picks log-picks"); row.setAttribute("role", "group"); row.setAttribute("aria-label", t("Show in the log")); for (const [id, [name]] of Object.entries(LOG_FILTERS)) { const button = press(t(name), () => { choose(id); row.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === button)); }); button.dataset.filter = id; button.setAttribute("aria-pressed", id === now); row.append(button); } return row; };
/* The log of the job that runs now, or that has just failed. The same box each time, so that what is open stays open while the page moves on. */
function liveLog() {
  if (!diary.list.length) return []; if (diary.node) return [diary.node];
  const box = diary.node = el("section", "log"), list = el("ol", "log-list"), told = el("p", "log-now"); box.tabIndex = -1; box.id = "live-log"; told.setAttribute("role", "status");
  box.append(el("h2", "", t("What I am doing")), el("p", "soft log-time", diary.on ? "" : diary.ended), told, filterRow(diary.filter, (id) => { diary.filter = id; for (const [one, row] of diary.rows) row.hidden = !shownIn(one); }), el("p", "soft small", t("The newest step stands on top. Every line is something that really happened.")), list, line(copyLog(() => packLog().at(-1).list, t("Log of my presentation"))));
  diary.told = ""; diary.rows = new Map(); for (const one of diary.list) { const row = logRow(one, true); row.hidden = !shownIn(one); diary.rows.set(one, row); list.prepend(row); } drawLogHead(); return [box];
}
/* After it stopped or broke off, the log says where. */
const brokenLog = () => (!diary.on && diary.bad ? liveLog() : []);
/* The saved log of a finished presentation, from the first step to the last. */
function logBox(d) {
  const runs = data.logs.find((x) => x.id === d.id)?.runs || []; if (!runs.length) return []; const box = el("details"), all = runs.flatMap((x) => x.list), searches = all.filter((x) => x.phase === "search" && /https/.test(JSON.stringify(x.links || []))).length, pages = new Set(all.flatMap((x) => (x.links || []).map((y) => y.url))).size; box.id = "deck-log";
  const fill = () => { if (!box.open || box.querySelector(".log")) return; const inner = el("div", "log"), lists = []; inner.append(el("p", "soft", t("{time} of work, {s} searches with finds, {p} pages.", { time: tookText(runs.reduce((n, x) => n + x.secs, 0)), s: searches, p: pages })), filterRow("all", (id) => lists.forEach(([one, row]) => { row.hidden = !shownIn(one, id); })));
    runs.forEach((run, i) => { const list = el("ol", "log-list"); if (runs.length > 1) inner.append(el("h4", "", `${i ? t("Changed") : t("Made")}: ${new Date(run.at).toLocaleString(words.code, { dateStyle: "medium", timeStyle: "short" })}`)); run.list.forEach((one) => { const row = logRow({ ...one, more: one.more || [], links: one.links || [] }); lists.push([one, row]); list.append(row); }); inner.append(list); }); inner.append(line(copyLog(() => all, d.title))); box.append(inner); };
  box.append(el("summary", "", t("How I made this, step by step"))); box.open = stage.log === true; box.ontoggle = () => { stage.log = box.open; fill(); }; fill(); return [box];
}

/* ---- What a step is called ---- */
const factLines = (found) => [...(found?.facts || []), ...(found?.cases || [])].map((x) => `${x.loose ? `${t("Left out, because I could not confirm the page")}: ` : ""}${x.text || `${x.name}: ${x.story}`}`);
const factLinks = (found) => { const seen = new Set(); return [...(found?.facts || []), ...(found?.cases || [])].filter((x) => x.url && !seen.has(x.url) && seen.add(x.url)).map((x) => ({ url: x.url, name: x.source })); };
const kindOf = (kind) => t(KIND_NAMES[kind] || "Slide");
const slideLine = (i, slide) => `${t("Slide {n}", { n: i + 1 })} (${kindOf(slide.kind)}): ${slide.title}`;
