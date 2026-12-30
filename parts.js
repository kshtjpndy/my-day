"use strict";
/* My day: one tab for everything. The day stands there in parts, Morning, Work and Evening. The part of now is open as a list, the others are one line each.
   In the hours of work that is Work, before and after it and on days off what is personal. A tap opens another part, "Show all" opens all of it.
   What is opened by hand stays until the next part of the day begins; in the hours of work five quiet minutes close it again (private.js).
   Life (life.js) is a page inside this tab. Nothing here is a list of its own: the lines come from dayHolds, the habits and what is done, and every tap goes where the thing belongs.
   Two choices are kept: coach/life, apart: Plan and Life in two tabs as before, and coach/views, day: what the page shows on this device. */
const PART_SIGNS = { meet: "M4 6h16v11H9l-5 4z", task: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z", habit: "M5 12a7 7 0 0 1 12-5l2 2M19 12a7 7 0 0 1-12 5l-2-2M19 4v5h-5M5 20v-5h5", proj: "M6 21V4h11l-2 4 2 4H6", wait: "M7 4h10M7 20h10M8 4c0 5 8 6 8 16M16 4c0 5-8 6-8 16", lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3", moment: "M12 4l2.4 5 5.600.700-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z" };
const PART_SHOWS = [["", w("What fits the time"), w("Work in the hours of work, before and after it what is personal")], ["work", w("Always work"), w("The other parts stay one line each")], ["own", w("Always personal"), w("Work stays one line")], ["all", w("Always everything"), w("All parts are open")], ["hours", w("The hours"), w("The day as blocks of time, to draw and to move")]];
const part1 = { off: false, pick: null, seen: "" };
const oneTab = () => !part1.off && lifeNew() && !lifeNote().apart, partWay = () => data.views?.day?.[vPlace()] || "";
const partsOn = () => loaded && oneTab() && tab === "today" && !$("today-body").hidden && vPlain(vNow()) && planDate() === leadToday() && partWay() !== "hours";
/* Personal: marked as such, or in an area of life, whether Private at work is on or off. */
const partLife = (x) => (x.kind === "item" ? Boolean(x.one.life) || privIds().has(x.one.id) : x.kind === "habit" || ["step", "moment"].includes(x.kind) || (x.kind === "day" && (Boolean(x.id) || privSign(x.title))));

/* ---- What stands in which part ---- */
/* A time decides. Without one what is personal waits for the evening, and work belongs to the hours of work. On a day off work without a time stands apart. */
function partPlace(x, times) { if (x.from !== undefined) return x.from < times.from ? "morning" : x.from < times.to ? "day" : "evening"; if (x.kind === "moment") return "day"; return partLife(x) ? (times.off ? "day" : "evening") : times.off ? "work" : "day"; }
/* All lines of the day: tasks and meetings, whom to ask again, habits, and what is done. */
function partRows(base, day0, day1, times) {
  const { today, s } = base, now = planClock(), rows = [], seen = new Set(), add = (x, more = {}) => { const key = `${x.key} ${x.from ?? ""}`; if (seen.has(key)) return; seen.add(key); rows.push({ x, part: more.part || partPlace(x, times), from: x.from ?? null, done: false, ...more }); };
  for (const x of [...day1.list, ...day1.meets]) add(x, x.kind === "meet" && x.from !== undefined && x.from + (x.mins || 30) <= now ? { over: true } : {});
  if (day0.main?.idea && !ready1.plan && !times.off) add(day0.main); /* nothing is fixed, so this could come next */
  for (const y of projAsks(base, today)) add({ kind: "ask", key: `item:${y.id}`, id: y.id, title: y.title, one: y }, { part: times.off ? "work" : "day" });
  const all = areaDay(base, day0); for (const h of all.habits) { const x = { kind: "habit", key: `habit:${h.id}`, id: h.id, title: ryName(h, today), h, ...(h.at && { from: planMinutes(h.at) }), mins: h.mins || null }; add(x, { part: h.at ? partPlace(x, times) : h.part, done: ryDone(h, today) }); }
  const had = new Set(), back = (title) => planBack(title, base); for (const x of deskDone(day0, base)) { if (privHidden() && privRow(x)) continue; had.add(bare(x.title)); add({ ...x, key: `done:${x.key}` }, { done: true, back: x.kind === "day" ? () => tickDay(x.plan, x.at, false) : back(x.title) }); }
  for (const y of all.done) if (!had.has(bare(y.title))) { const one = Object.values(s.items).find((z) => z.state === "done" && z.doneDay === today && bare(z.title) === bare(y.title)), x = { kind: "past", key: `done:${bare(y.title)}`, title: y.title, one }; add(x, { part: y.area ? (times.off ? "day" : "evening") : times.off ? "work" : "day", done: true, back: y.back }); }
  /* In the order of the clock, what has no time after it. On a phone what is over makes room for what comes. */
  const late = vPlace() === "wide" ? () => 0 : (r) => (r.done || r.over ? 1 : 0), first = (r) => (r.from === null && !r.done && r.x.key === day0.main?.key ? 0 : 1); return rows.map((r, i) => ({ r, i })).sort((a, b) => late(a.r) - late(b.r) || first(a.r) - first(b.r) || (a.r.from ?? 2000) - (b.r.from ?? 2000) || Number(a.r.done) - Number(b.r.done) || a.i - b.i).map(({ r }) => r);
}
/* Which part is now, and the one thing in it. In the morning, once nothing is left to do, the work of the day comes into view. */
function partNow(base, day0, rows, times) {
  const now = planClock(), at = ryPart(times, now), shut = Boolean(vPad().shut?.[base.today]), part = privHidden() ? "day" : times.off ? at : at === "day" ? (shut ? "evening" : "day") : at === "morning" && !rows.some((r) => r.part === "morning" && !r.done && r.x.kind !== "meet") ? "day" : at, of = (test) => rows.find((r) => !r.done && test(r));
  if (part === "day" && !times.off) { const row = of((r) => r.x.key === day0.main?.key && r.part === "day" && r.x.kind !== "ask"); return row ? { part, kind: "task", row } : { part, kind: "none" }; }
  const timed = of((r) => !["meet", "habit", "ask"].includes(r.x.kind) && r.part === part && r.from !== null && r.from <= now && r.from + (r.x.mins || 30) > now); if (timed) return { part, kind: "task", row: timed };
  const n = ryNow(base, times), row = n.kind === "habit" ? of((r) => r.x.key === `habit:${n.h.id}`) : n.kind === "own" ? of((r) => r.x.key === n.x.key) : null; if (row) return { part, kind: n.kind === "habit" ? "habit" : "task", h: n.h, row };
  const own = of((r) => r.part === part && r.from === null && r.x.kind !== "ask" && r.x.kind !== "habit"); if (own && !["close", "night"].includes(n.kind)) return { part, kind: "task", row: own };
  const soon = of((r) => r.part === part && r.from !== null && r.from > now && !["ask", "meet"].includes(r.x.kind)); if (soon && !["close", "night"].includes(n.kind)) return { part, kind: soon.x.kind === "habit" ? "habit" : "task", h: soon.x.h, row: soon }; /* nothing is due: what comes next */
  return { part, kind: ["close", "night"].includes(n.kind) ? n.kind : "free" };
}
const partSeen = (n) => [n.part, n.kind, n.row?.x.key].join(" ");
/* Which parts are open: what was opened by hand for now, or else what this device shows. */
function partOpen(ids, n, off) {
  const mark = `${leadToday()} ${n.part}`, pick = part1.pick?.mark === mark ? part1.pick.open.filter((id) => ids.includes(id)) : null; if (pick?.length && !privHidden()) return new Set(pick); const way = privHidden() ? "" : partWay(), own = n.part === "day" && !off ? (planClock() < 720 ? "morning" : "evening") : n.part;
  return new Set(way === "all" ? ids : way === "work" && !off ? ["day"] : way === "own" ? [own] : [n.part]);
}
function partPick(open, n) { part1.pick = open ? { mark: `${leadToday()} ${n.part}`, open } : null; if (open && privHidden()) return privShow(); if (!open && !privHidden() && privOn() && priv1.until > Date.now() && privNow()) return privHide(); drawPlanDay(); }

/* ---- One line each ---- */
const partShort = (name) => planTitle(String(name || "").split(/[:,(]/)[0], 18);
/* What stands at the right: now, late, how far it is, or where it belongs. */
function partNote(r, n, s, next) {
  const { x } = r, now = planClock(), turn = () => (r.from !== null && r.from > now + 5 ? t("next") : t("now")), long = () => (x.mins && !x.guess ? leadLong(x.mins) : ""), area = (id) => (id && lifeOf(id) ? t(lifeOf(id).name) : ""); if (x.kind === "habit") return !r.done && r === n.row ? turn() : area(LIFE.find((y) => lifeHabit(y.id)?.id === x.id)?.id) || long(); if (r.done) return x.one?.project && s.projects[x.one.project] ? partShort(s.projects[x.one.project].name) : area(areaRow(x));
  if (x.kind === "ask") return t("ask again"); if (r.over) return t("over"); if (x.from !== undefined && x.from <= now && x.from + (x.mins || 30) > now && !x.offer) return t("now"); if (x.priv) return ""; if (x.kind === "meet") return r === next && (x.id || x.cal) ? t("prepare") : long(); if (x.kind === "moment") return t("big moment");
  if (r === n.row && !x.idea && !x.offer) return turn(); if (x.offer) return long(); if (isDay(x.one?.due) && x.one.due < leadToday()) return t("late"); if (x.idea) return t("could be next"); const kids = x.kind === "item" ? Lead.kidsOf(s, x.id).filter(Lead.live) : [], list = kids.length ? kids.map((y) => y.state === "done") : (x.one?.checks || []).map((y) => Boolean(y.done)); if (list.length > 1) return t("{n} of {m}", { n: list.filter(Boolean).length, m: list.length });
  return (x.kind === "item" && s.projects[x.one.project] ? partShort(s.projects[x.one.project].name) : "") || (x.kind === "item" ? subOf(x) && planTitle(subOf(x), 18) : "") || area(areaRow(x)) || long();
}
const partSign = (x) => (x.priv ? "lock" : x.kind === "ask" ? "wait" : x.kind === "habit" ? "habit" : x.kind === "meet" ? "meet" : x.kind === "moment" ? "moment" : x.one?.project && leadState().projects[x.one.project] ? "proj" : "task");
function partRow(r, n, s, next) {
  const { x } = r, li = el("li", `pt-row${r.done ? " is-done" : ""}${r.over ? " is-over" : ""}${r === n.row ? " is-now" : ""}${x.offer ? " is-offer" : ""}`), note = partNote(r, n, s, next), kind = partSign(x), key = `${x.key}${x.session || x.piece || ""}`, can = r.done ? (x.kind === "habit" ? () => ryTick(x.h, leadToday(), false) : r.back) : x.kind === "habit" ? () => ryTick(x.h, leadToday(), true) : ["item", "step", "day"].includes(x.kind) && (!x.offer || x.late) && (x.kind !== "item" || Lead.isMine(x.one)) ? (b) => planDone(x, b) : null;
  const sign = can ? vSmall("", can, `ps${key}`, "pt-sign is-tap") : el("span", "pt-sign"), pic = vIcon(r.done ? "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.200l2.800 2.800L16 9.500" : PART_SIGNS[kind]); li.dataset.kind = x.kind; li.dataset.sign = r.done ? "done" : kind; sign.append(pic); if (can) { sign.setAttribute("aria-label", t(r.done ? "Not done yet: {title}" : "Done: {title}", { title: x.title })); sign.setAttribute("aria-pressed", String(r.done)); }
  const open = x.kind === "habit" ? () => ryEdit(x.h) : x.kind === "ask" ? () => leadItem(x.id) : x.offer ? () => readySheet(x.key) : x.kind === "past" ? (x.one ? () => leadItem(x.one.id) : null) : r.done && x.kind === "item" ? () => leadItem(x.id) : r.done ? null : () => planOpen(x), name = open ? vSmall(planTitle(x.title, PLAN_LONG), open, `pn${key}`, "plan-name") : el("span", "plan-name", planTitle(x.title, PLAN_LONG)); if (x.offer) name.setAttribute("aria-label", t("Proposed: {title}", { title: x.title }));
  li.append(el("time", "", r.from === null ? "" : Lead.clockText(r.from)), sign, name, el("small", note === t("late") ? "is-late" : "", note)); return li;
}
/* What a closed part says of itself. In the hours of work the private ones say only that. */
function partSays(id, rows, n, off) {
  const order = ["morning", "day", "evening"], past = id === "work" ? false : order.indexOf(id) < order.indexOf(n.part), todo = rows.filter((r) => r.x.kind !== "meet"), done = todo.filter((r) => r.done).length, m = todo.length, meets = rows.length - m; if (privHidden() && !["day", "work"].includes(id)) return rows.length ? t("{n} of work, the rest private", { n: rows.length }) : t("private");
  if (id === "day" && !off && past) return m ? t("closed, {n} of {m} done", { n: done, m }) : t("closed"); if (!rows.length) return id === "evening" ? t("free") : t("nothing planned"); if (!m) return meets === 1 ? t("1 meeting") : t("{n} meetings", { n: meets }); if (done === m) return t("done"); return done || past ? t("{n} of {m} done", { n: done, m }) : t("{n} to do", { n: m });
}

/* ---- The page ---- */
/* The one thing of now: its button, and at most two quiet ones. */
function partHead(n, day0, offer, open) {
  if (offer && open.has("day") && n.part !== "evening") return readyHead(offer); const row = el("div", "row"), keep = (b, id) => { b.id = b.dataset.keep = id; return b; }; if (n.row && !open.has(n.row.part)) return [];
  if (n.kind === "task") { const { x } = n.row, begun = x.kind === "item" ? x.one.state === "doing" : plan1.begun?.key === x.key, step = begun && (x.kind === "item" ? x.one.next : plan1.begun.step), go = keep(leadButton(begun ? t("Go on") : t("Start"), () => startOn(x), "main"), "main-start"); go.setAttribute("aria-label", `${go.textContent}: ${x.title}`); row.append(go); if (x.kind !== "moment") row.append(keep(leadButton(t("Done"), (b) => planDone(x, b), "link"), "main-done")); if (n.part === "day" && x.key === day0.main?.key && day0.pool.length > 1) row.append(keep(leadButton(t("Not now"), () => planOther(day0), "link"), "main-other")); return [step && el("p", "main-sub", t("First step: {what}", { what: step })), row]; }
  if (n.kind === "habit") { const { h } = n, today = leadToday(), small = h.small && !ryHard(today); row.append(keep(leadButton(t("Done"), () => ryTick(h, today, true), "main"), "main-done")); if (small) row.append(keep(leadButton(t("Small version"), async () => { if (await ryTick(h, today, true)) toast(t("Small counts: {what}", { what: h.small }), () => ryTick(h, today, false)); }, "link"), "main-small")); row.append(keep(leadButton(t("Not today"), () => rySkip(h, today), "link"), "main-other")); row.firstChild.setAttribute("aria-label", t("Done: {title}", { title: h.name })); return [row]; }
  if (!open.has(n.part)) return []; if (n.kind === "close") { row.append(keep(leadButton(t("Close the day"), ryClose, "main"), "main-close")); return [el("p", "main-sub", t("Two minutes: what comes first tomorrow, and what is still on your mind.")), row]; }
  if (n.kind === "night") return [el("p", "main-sub", vPad().shut?.[leadToday()] ? t("The day is closed. Rest well.") : t("Sleep well"))]; if (n.kind === "none") { row.append(keep(leadButton(t("Add something"), () => openBox({ date: leadToday() }), "main"), "main-add"), keep(leadButton(t("Add from backlog"), () => $("day-pick").click(), "link"), "main-pick")); return [row]; }
  return vPad().shut?.[leadToday()] ? [el("p", "main-sub", t("The day is closed. Rest well."))] : [];
}
function drawParts({ base, day0, day1, offer }) {
  const { s, today } = base, wide = vPlace() === "wide", times = ryTimes(base), rows = partRows(base, day0, day1, times), n = partNow(base, day0, rows, times), off = times.off, ids = ["morning", "day", "evening", ...(rows.some((r) => r.part === "work") ? ["work"] : [])], open = partOpen(ids, n, off), next = rows.find((r) => r.x.kind === "meet" && !r.over && r.from > planClock()), box = $("pt-parts"), main = $("main-box"), home = $("parts"), at = document.activeElement, had = main.contains(at) ? at.dataset.keep : ""; part1.seen = partSeen(n);
  const names = { morning: t("Morning"), day: off ? t("Day") : t("Work"), evening: t("Evening"), work: t("Work") }, span = { morning: [times.up, times.from], day: [times.from, times.to], evening: [times.to, times.bed] }, all = ids.every((id) => open.has(id)); $("pt-day").textContent = nice(today, wide ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "long" });
  const more = $("pt-all"), shown = !privHidden() && privOn() && priv1.until > Date.now() && Boolean(privNow()); more.textContent = shown ? t("Hide again") : all ? t("Show less") : t("Show all"); more.onclick = () => (shown ? partPick(null, n) : all ? partPick([n.part], n) : partPick(ids, n)); $("pt-go").hidden = true;
  home.classList.toggle("is-all", all); home.append(main, $("turn")); box.style.gridTemplateColumns = wide ? ids.map((id) => `minmax(0,${open.has(id) ? (id === "day" ? 1.35 : 1.1) : 0.62}fr)`).join(" ") : "";
  leadKeep(box, () => ids.map((id) => {
    const sec = el("section", `pt-part${id === n.part ? " is-now" : ""}${open.has(id) ? " is-open" : ""}`), mine = rows.filter((r) => r.part === id), on = open.has(id), head = vSmall("", () => { const list = wide ? (on ? [...open].filter((y) => y !== id) : [...open, id]) : on ? [] : [id]; partPick(list.length ? list : null, n); }, `ph${id}`, "pt-head"), h2 = el("h2"), order = ["morning", "day", "evening"]; sec.dataset.part = id; head.setAttribute("aria-expanded", String(on)); if (id === n.part) head.setAttribute("aria-current", "time");
    head.append(el("b", "", names[id]), el("small", "", !on || id === "work" ? partSays(id, mine, n, off) : id === n.part ? t("until {time}", { time: ryClock(span[id][1]) }) : order.indexOf(id) > order.indexOf(n.part) ? t("from {time}", { time: ryClock(span[id][0]) }) : partSays(id, mine, n, off)), vIcon("M9 6l6 6-6 6")); h2.append(head); sec.append(h2); if (!on) return sec;
    if (mine.length) { const ul = sec.appendChild(el("ul", "pt-list")); mine.forEach((r) => ul.append(partRow(r, n, s, next))); } else sec.append(el("p", "soft pt-none", id === "evening" ? t("Nothing is planned. The evening is yours.") : t("Nothing is planned here."))); return sec;
  }));
  main.replaceChildren(...partHead(n, day0, offer, open).filter(Boolean)); const spot = wide && box.querySelector(`[data-part=${offer && main.querySelector("#ready-use") ? "day" : n.row?.part || n.part}].is-open`); if (spot) spot.append(main); main.hidden = !main.childElementCount; if (had) [...main.querySelectorAll("[data-keep]")].find((x) => x.dataset.keep === had)?.focus({ preventScroll: true });
}
/* What the day keeps elsewhere goes back there when the page shows something else. */
function partFrame(on) { const root = $("today"), hero = $("hero"); root.classList.toggle("is-parts", on); $("parts").hidden = !on; if (!on && $("main-box").parentNode !== hero) { $("life-day").before($("main-box")); $("main-box").hidden = false; hero.append($("turn")); } if (!on) $("pt-parts").replaceChildren(); $("day-list").hidden = !(oneTab() && partWay() === "hours" && planDate() === leadToday()); }
/* The day as it is planned, said by the same button as on the hours. */
function partMore() { const go = $("pt-go"), from = $("day-go"); go.hidden = from.hidden; go.textContent = from.textContent; $("pt-pick").hidden = !leadOnly(); $("day-ask").classList.toggle("is-same", $("day-ask-name").textContent === $("day-ask-go").textContent); if ($("main-close")) $("day-ask").hidden = true; }
/* What this page shows on this device, and the way back to two tabs. */
async function partShow(way) { const was = partWay(), place = vPlace(); part1.pick = null; if (await vKeep({ day: { [place]: way || null } })) toast(t("Now: {name}", { name: t(PART_SHOWS.find(([id]) => id === way)[1]) }), () => vKeep({ day: { [place]: was || null } })); }
function partSheet() {
  leadOpen(t("What this page shows"), (body) => {
    const box = body.appendChild(el("div", "ai-picks pt-ways")), at = partWay(), row = el("div", "row"); for (const [id, name, about] of PART_SHOWS) { const b = box.appendChild(leadButton("", () => { leadClose(true); if (id !== at) partShow(id); })); b.append(el("b", "", t(name)), el("span", "soft", t(about))); b.setAttribute("aria-pressed", String(id === at)); }
    body.append(el("p", "soft", t("This choice is for this {device}. In the hours of work what is private stays hidden with each of them, until you show it.", { device: vPlace() === "wide" ? t("computer") : t("phone") }))); row.append(leadButton(t("Change my hours"), () => leadSettings(), "link"), leadButton(t("Private at work"), () => privSheet(), "link"), leadButton(t("Life in its own tab"), () => { leadClose(true); partApart(true); }, "link")); body.append(row);
  });
}
async function partApart(on) { const go = () => { life1.open = ""; plan1.tab = "day"; show("today"); }; if (!(await vKeep({ apart: on || null }, "life"))) return toast(t("That didn't save. Try again.")); part1.pick = null; go(); toast(on ? t("Plan and Life have a tab each, as before.") : t("Everything of your day is in one tab."), () => partApart(!on)); }
/* The clock moves on: another part of the day, or another thing. What was opened by hand goes with the part it was opened in. */
setInterval(() => { if (document.hidden || !partsOn() || $("lead-sheet").open || $("add").open || $("pt-more").open || ready1.plan) return; const base = planBase(), day0 = dayHolds(base.today, base), times = ryTimes(base); if (partSeen(partNow(base, day0, partRows(base, day0, day0, times), times)) !== part1.seen) drawPlanDay(); }, 30000);
{ const door = (id, run) => { $(id).onclick = run; }; door("pt-hours", () => partShow("hours")); door("pt-pick", () => $("day-pick").click()); door("pt-meet", () => snapOpen(leadToday())); door("pt-go", () => $("day-go").click()); door("pt-whole", () => ryDoor()); door("pt-times", () => leadDaySheet(leadToday())); door("pt-ways", () => partSheet()); door("day-list", () => partShow("")); door("life-apart", () => partApart(!lifeNote().apart)); }
