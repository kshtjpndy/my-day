"use strict";
/* The whole day: when it begins and ends, small habits in the morning, during the day and in the evening, and what of all that comes now.
   It follows what studies found: few habits, each tied to something that happens anyway, a small version for a hard day, and spare days in every week,
   so that one missed day breaks nothing. There is no count of days in a row, and free time is never given a clock time.
   What is kept stands in coach/pad: habits, their ticks, the frame of the day (up, bed), hard days, what was left out on a day, and which days were closed. */
const DAY_PARTS = [["morning", w("Morning")], ["day", w("During the day")], ["evening", w("Evening")]], RY_MOST = 14, RY_ALL = [1, 2, 3, 4, 5, 6, 0];
/* part, name, what it follows, minutes, the small version, a time where it needs one, how to look for it later: working days only. The first of each part are offered at once. */
const HABIT_IDEAS = [
  ["morning", w("Drink a glass of water"), w("getting up"), 1, ""],
  ["morning", w("Move for ten minutes"), w("getting up"), 10, w("One stretch")],
  ["morning", w("Choose the first thing of the day"), w("breakfast"), 3, w("Say it aloud")],
  ["morning", w("Daylight and fresh air"), w("breakfast"), 10, w("Two minutes at the door")],
  ["morning", w("A quiet minute, breathing or prayer"), w("getting up"), 10, w("Three slow breaths")],
  ["morning", w("Exercise"), w("getting up"), 30, w("Five minutes")],
  ["morning", w("Breakfast without a screen"), "", 15, w("The first five minutes")],
  ["day", w("Lunch away from the desk"), "", 30, w("Ten minutes"), "13:00"],
  ["day", w("A short walk"), w("lunch"), 10, w("Once around the room"), "13:30"],
  ["day", w("Get up, look into the distance"), "", 5, w("One minute"), "16:00", true],
  ["day", w("The hardest thing before any mail"), "", 45, w("Ten minutes of it"), "", true],
  ["day", w("Message somebody I care about"), w("lunch"), 5, w("One line")],
  ["evening", w("Stop work and write down where I stopped"), w("the last meeting"), 5, w("One line"), "", true],
  ["evening", w("Time with my family, phone away"), w("dinner"), 30, w("Ten minutes")],
  ["evening", w("Read"), w("dinner"), 20, w("One page")],
  ["evening", w("Exercise in the evening"), w("work"), 30, w("Five minutes")],
  ["evening", w("Learn something for myself"), w("dinner"), 20, w("Five minutes")],
  ["evening", w("Call my parents or a friend"), w("dinner"), 10, w("One message")],
  ["evening", w("Lay out clothes and bag for tomorrow"), w("dinner"), 5, ""],
  ["evening", w("Screens off before bed"), "", 30, w("Ten minutes")],
  ["evening", w("Write down one good thing of the day"), w("brushing my teeth"), 2, ""],
];
const ry1 = { step: 0, up: "", bed: "", from: "", to: "", list: [], more: false, seen: "" };

/* ---- What is known ---- */
const ryFrame = () => vPad().frame || null, ryAll = () => (vPad().habits || []).map((h) => ({ ...h, part: h.part || "day", days: h.days?.length ? h.days : RY_ALL }));
const ryOn = (h, date) => h.days.includes(Lead.weekday(date)), ryDone = (h, date) => (vPad().ticks?.[date] || []).includes(h.id), ryOff = (h, date) => (vPad().off?.[date] || []).includes(h.id), ryHard = (date) => Boolean(vPad().hard?.[date]);
/* How often is enough: two spare days in a full week, one in a working week. */
const ryEnough = (n) => (n >= 6 ? n - 2 : n >= 4 ? n - 1 : n), ryWant = (h) => Math.min(h.want || ryEnough(h.days.length), 7);
const ryCount = (h, monday) => [0, 1, 2, 3, 4, 5, 6].filter((i) => ryDone(h, Lead.plus(monday, i))).length;
/* The weeks before this one, from the first in which it was ticked, at most four. */
function ryPast(h, today) { const monday = Lead.monday(today), out = [1, 2, 3, 4].map((i) => ryCount(h, Lead.plus(monday, -7 * i))); while (out.length && !out.at(-1)) out.pop(); return out.reverse(); }
const ryName = (h, date) => (ryHard(date) && h.small ? h.small : h.name);
const rySub = (h, date) => [ryHard(date) && h.small ? h.name : "", h.at || "", h.after && !h.at ? t("after {what}", { what: h.after }) : "", h.mins && !(ryHard(date) && h.small) ? leadLong(h.mins) : ""].filter(Boolean).join(" · ");
/* The three parts of a date as minutes. A bed time after midnight belongs to the same evening. */
function ryTimes(base) {
  const frame = ryFrame() || {}, { hours } = base.all?.day1 || dayHolds(base.today, base), off = hours.off || hours.leave, up = planMinutes(frame.up || "06:30"), late = planMinutes(frame.bed || "22:30"), bed = late < 720 ? late + 1440 : late, from = off ? Math.max(up + 60, Math.min(660, up + 180)) : Math.max(up, hours.from), to = Math.min(bed, Math.max(from + 60, off ? 1080 : hours.to));
  return { up, bed, from, to, off, sleep: 1440 - bed + up };
}
const ryPart = (times, now = planClock()) => (now < times.from ? "morning" : now < times.to ? "day" : "evening");
const ryClock = (n) => Lead.clockText(((n % 1440) + 1440) % 1440);

/* ---- What a tap does ---- */
const rySwap = (key, date, id, on) => { const list = vPad()[key]?.[date] || []; return vKeep({ [key]: { [date]: on ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id) } }, "pad"); };
const ryTick = (h, date, on = !ryDone(h, date)) => rySwap("ticks", date, h.id, on);
async function rySkip(h, date) { if (await rySwap("off", date, h.id, true)) toast(t("Left out today. Spare days are part of it."), () => rySwap("off", date, h.id, false)); }
async function ryHardDay(date) { const on = !ryHard(date); if (await vKeep({ hard: { [date]: on || null } }, "pad")) toast(on ? t("Only the small versions count today. Small is enough.") : t("Back to the usual versions."), () => vKeep({ hard: { [date]: on ? null : true } }, "pad")); }

/* ---- Now ---- */
/* The one thing that comes now, from the whole day. Something with a time comes when its time has come, and goes again after an hour and a half. */
function ryNow(base, times = ryTimes(base), close = true) { /* close: whether the end of the day asks for its two minutes. On My day it waits under More. */
  const now = planClock(), { today } = base, part = ryPart(times, now), open = (privHidden() ? [] : ryAll()).filter((h) => ryOn(h, today) && !ryDone(h, today) && !ryOff(h, today)), due = (h) => h.at && planMinutes(h.at) <= now + 5 && now < planMinutes(h.at) + 90, mine = open.filter((h) => h.part === part && !h.at);
  if (now < times.up - 60 || now >= times.bed) return { part, kind: "night" };
  if (close && part === "evening" && now >= times.bed - 60 && !vPad().shut?.[today]) return { part, kind: "close" };
  const timed = open.filter(due).sort((a, b) => a.at.localeCompare(b.at))[0]; if (timed) return { part, kind: "habit", h: timed };
  if (part !== "day" && mine.length) return { part, kind: "habit", h: mine[0] };
  if (part === "day" && !times.off) return { part, kind: "work" };
  const own = (part === "evening" || times.off) && vAll(base).todo.find((x) => vItem(x)?.life && x.where === "today"); if (own) return { part, kind: "own", x: own };
  if (part === "day" && mine.length) return { part, kind: "habit", h: mine[0] };
  return { part, kind: part === "morning" && !times.off ? "ready" : "free" };
}
const ryKey = (n) => [n.part, n.kind, n.h?.id, n.x?.key].join(" ");
function drawNowPart(ctx) {
  if (!ryFrame()) return null; const { today } = ctx.base, times = ryTimes(ctx.base), n = ryNow(ctx.base, times), box = vCard1("v-one ry-now"), row = el("div", "row"), kick = (text) => el("p", "v-kick", text), h2 = (text) => el("h2", "", text); ry1.seen = ryKey(n);
  if (n.kind === "work") { const out = drawOnePart(ctx, {}), card = [].concat(out).find((x) => x?.classList?.contains("v-one")); card?.classList.add("ry-now"); return card; }
  if (n.kind === "habit") {
    const { h } = n, small = h.small && !ryHard(today); row.append(vSmall(t("Done"), () => ryTick(h, today, true), "ry-done", "main")); if (small) row.append(vSmall(t("Small version"), async () => { if (await ryTick(h, today, true)) toast(t("Small counts: {what}", { what: h.small }), () => ryTick(h, today, false)); }, "ry-small")); row.append(vSmall(t("Not today"), () => rySkip(h, today), "ry-skip", "link"));
    box.append(kick([t("Now"), rySub(h, today)].filter(Boolean).join(" · ")), h2(ryName(h, today)), small ? el("p", "soft", t("Small version: {what}", { what: h.small })) : "", row); return box;
  }
  if (n.kind === "own") { const name = vSmall(planTitle(n.x.title, 160), () => planOpen(n.x), "one-name", "plan-name"), h = h2(""); h.append(name); row.append(vSmall(t("Done"), (b) => planDone(n.x, b), "one-done", "main")); box.append(kick(t("Now, for yourself")), h, row); return box; }
  if (n.kind === "close") { row.append(vSmall(t("Close the day"), ryClose, "ry-close", "main")); box.append(kick(t("Before you sleep")), h2(t("Put tomorrow on paper, then let go")), el("p", "soft", t("Two minutes: what comes first tomorrow, and what is still on your mind.")), row); return box; }
  if (n.kind === "ready") { const main = ctx.all.day1.main; box.append(kick(t("The morning is done")), h2(main ? t("At {time}: {what}", { time: ryClock(times.from), what: planTitle(main.title, 90) }) : t("Work begins at {time}", { time: ryClock(times.from) }))); return box; }
  if (n.kind === "night") { box.append(kick(t("Night")), h2(t("Sleep well")), el("p", "soft", t("Your day begins at {time}.", { time: ryClock(times.up) }))); return box; }
  box.append(kick(t("Now")), h2(n.part === "evening" ? t("The evening is yours") : t("This time is yours")), el("p", "soft", t("Nothing is planned here, and that is on purpose."))); return box;
}

/* ---- The day in three parts ---- */
function ryRow(h, date) {
  const li = el("li", "todo v-row ry-row"), done = ryDone(h, date), off = ryOff(h, date), b = vSmall("", () => (off ? rySwap("off", date, h.id, false) : ryTick(h, date)), `ry${h.id}`, "tick"), name = vSmall(ryName(h, date), () => ryEdit(h), `rn${h.id}`, "plan-name"), text = el("div"), n = ryCount(h, Lead.monday(date)), want = ryWant(h), count = el("span", `ry-n${n >= want ? " is-full" : ""}`, `${n}/${want}`), sub = off ? t("not today") : rySub(h, date);
  b.setAttribute("aria-pressed", String(done)); b.setAttribute("aria-label", off ? t("Do it today after all: {title}", { title: h.name }) : done ? t("Not done yet: {title}", { title: h.name }) : t("Done: {title}", { title: h.name })); count.setAttribute("role", "img"); count.setAttribute("aria-label", t("{n} of {m} days this week", { n, m: want })); count.title = count.getAttribute("aria-label");
  li.dataset.kind = "habit"; if (done) li.classList.add("is-done"); if (off) li.classList.add("is-off"); text.append(name); if (sub) text.append(el("small", "", sub)); else li.classList.add("one"); li.append(b, text, count); return li;
}
function drawFlowPart(ctx) {
  const { base } = ctx, { today } = base; if (!ryFrame()) return [vNote(t("Your day has more in it than work. Give it a beginning, an end and a few habits.")), vSmall(t("Set up my day"), () => rySet(), "ry-set", "main")];
  const times = ryTimes(base), now = ryPart(times), habits = (privHidden() ? [] : ryAll()).filter((h) => ryOn(h, today)), { day1 } = ctx.all, all = [...vList(ctx.all, "today"), ...day1.meets.map((x) => ({ ...x, where: "today" }))].filter((x, i, list) => list.findIndex((y) => y.key === x.key) === i), partOf = (x) => (x.from !== undefined ? (x.from < times.from ? "morning" : x.from < times.to ? "day" : "evening") : vItem(x)?.life && !times.off ? "evening" : "day");
  all.forEach((x) => ctx.used.add(x.key)); /* The day stands here whole, also with what the card above shows. */ const main = ctx.all.day1.main?.key, spans = { morning: [times.up, times.from], day: [times.from, times.to], evening: [times.to, times.bed] }, wide = vPlace() === "wide", grid = el("div", "ry-day");
  for (const [id, word] of DAY_PARTS) {
    const mine = habits.filter((h) => h.part === id), tasks = all.filter((x) => partOf(x) === id), done = mine.filter((h) => ryDone(h, today)).length, open = wide || fitOn() || (view1.open[`ry${id}`] ?? id === now), sec = el("section", `ry-part${id === now ? " is-now" : ""}`), ul = el("ul", "todos v-list"), name = id === "day" && !times.off ? t("Work") : id === "day" ? t("Day") : t(word), head = el("div", "ry-head"), title = el("h3", "", ""), span = el("small", "", t("{from} to {to}", { from: ryClock(spans[id][0]), to: ryClock(spans[id][1]) }));
    if (wide || fitOn()) title.append(name); else { const b = vSmall(name, () => { view1.open[`ry${id}`] = !open; drawPlanDay(); }, `rh${id}`, "plan-name"); b.setAttribute("aria-expanded", String(open)); title.append(b); }
    head.append(title, span, mine.length ? el("span", "ry-sum", t("{n} of {m}", { n: done, m: mine.length })) : ""); sec.append(head); sec.dataset.part = id; grid.append(sec); if (!open) continue;
    /* What has a time stands in the order of the clock. Before it the most important task, after it the rest. */
    const rows = [...mine.map((h) => ({ at: h.at ? planMinutes(h.at) : null, make: () => ryRow(h, today) })), ...tasks.map((x) => ({ at: x.from ?? null, top: x.key === main, task: true, make: () => vRow(x, { sub: [x.from !== undefined && x.kind !== "meet" ? Lead.clockText(x.from) : "", vSub(x, false)].filter(Boolean).join(" · "), moves: vPlaces }) }))], timed = rows.filter((x) => x.at !== null).sort((a, b) => a.at - b.at), loose = rows.filter((x) => x.at === null).sort((a, b) => Boolean(b.top) - Boolean(a.top)), few = loose.filter((x) => x.task), most = fitOn() || view1.open[`rm${id}`] ? 99 : 5, shown = loose.filter((x) => !x.task || few.indexOf(x) < most);
    (id === "day" ? [...shown.filter((x) => x.top), ...timed, ...shown.filter((x) => !x.top)] : [...timed.filter((x) => x.at < times.from), ...shown, ...timed.filter((x) => x.at >= times.from)]).forEach((x) => ul.append(x.make())); if (ul.childNodes.length) sec.append(ul); else sec.append(vNote(id === "day" ? t("Nothing is fixed for this day.") : t("Nothing here yet.")));
    if (few.length > most) sec.append(vSmall(t("Show all {n}", { n: few.length }), () => { view1.open[`rm${id}`] = true; drawPlanDay(); }, `ro${id}`, "link v-more"));
    const foot = el("div", "row ry-foot"), plus = (text, run, key) => { const b = vSmall("", run, key, "v-plus"); b.append(planIcon("i-add"), text); return b; }; if (id !== "day") foot.append(plus(t("Habit"), () => ryEdit(null, id), `ra${id}`)); if (id === "day") foot.append(plus(t("Task"), () => openBox({ date: today, due: true }), "raday"), plus(t("Habit"), () => ryEdit(null, "day"), "rahabit")); if (id === "evening" || times.off) foot.append(plus(t("Something personal"), () => openBox({ date: today, due: true, life: true }), `rl${id}`)); sec.append(foot);
    if (id === "evening") { const taken = mine.reduce((n, h) => n + (h.mins || 0), 0) + tasks.reduce((n, x) => n + (vMins(x) || 0), 0), left = Math.floor(Math.max(0, times.bed - times.to - taken) / 30) * 30, end = el("p", "soft ry-end", [left ? t("About {time} stay free.", { time: leadLong(left) }) : "", t("Bed at {time}: {sleep} until you get up.", { time: ryClock(times.bed), sleep: leadLong(times.sleep) })].filter(Boolean).join(" ")); sec.append(end); if (now === "evening") sec.append(vPad().shut?.[today] ? el("p", "soft", t("The day is closed. Rest well.")) : vSmall(t("Close the day"), ryClose, "ry-shut")); }
  }
  const total = habits.filter((h) => !ryOff(h, today)), did = total.filter((h) => ryDone(h, today)).length, head = vSec(t("Your day"), total.length ? t("{n} of {m} habits", { n: did, m: total.length }) : ""), hard = vSmall(t("Hard day"), () => ryHardDay(today), "ry-hard"), row = el("div", "row ry-bar"); head.classList.add("ry-top"); hard.setAttribute("aria-pressed", String(ryHard(today))); hard.title = t("Only the small versions count"); if (habits.some((h) => h.small)) row.append(hard); row.append(vSmall(t("Change my day"), () => rySet(), "ry-set", "link")); head.querySelector("h2").after(row); return [head, grid];
}
/* The whole day in a sheet over the page: what comes now, morning, work and evening, and the habits of the week. It is drawn again when something changes. */
function ryFill() {
  const box = $("ry-all"); if (!box) return; const base = planBase(), ctx = { base, all: vAll(base), used: new Set(), view: vReady("simple") }, at = box.contains(document.activeElement) ? document.activeElement.dataset.keep : "";
  box.replaceChildren(...["now", "flow", "habits"].map((k) => { const sec = el("section", `v-part is-${k}`), set = { ...V_PARTS[k].set }; sec.append(...[].concat(V_PARTS[k].draw(ctx, { ...set, title: k === "habits" ? t("My habits this week") : "", key: `whole-${k}` }) || []).filter(Boolean)); return sec; }).filter((x) => x.childNodes.length)); if (at) [...box.querySelectorAll("[data-keep]")].find((x) => x.dataset.keep === at)?.focus({ preventScroll: true });
}
function ryOpen() { if (privStop(ryOpen)) return; leadOpen(t("My whole day"), (body) => { body.append(el("div")); body.lastChild.id = "ry-all"; ryFill(); }, { again: ryFill }); }
const ryDoor = () => (ryFrame() ? ryOpen() : rySet()), ryBack = () => { if (lead.sheet?.again === ryFill) lead.after = ryOpen; }; // what is opened from there leads back there
/* The habits of now as one line above any other view, so that they are never out of sight. Before the day is set up, one offer to do so. */
function ryLine(base, view) {
  if (lead.sheet?.again === ryFill) ryFill();
  const box = $("rhythm-line"), first = $("rhythm-ask"), own = base.own && base.ready && loaded, frame = ryFrame(); $("day-whole").hidden = !own || !frame; if (!own || !vPlain(view) || !frame || planDate() !== base.today) { box.hidden = true; box.replaceChildren(); } first.hidden = !own || Boolean(frame) || Boolean(vPad().asked) || !vPlain(view); if (first.hidden) first.replaceChildren(); if (!own || !vPlain(view) || (!frame && vPad().asked)) return;
  if (!frame) return leadKeep(first, () => { const row = el("div", "row"); row.append(vSmall(t("Set up my day"), () => rySet(), "ry-set", "main"), vSmall(t("Not now"), () => vKeep({ asked: base.today }, "pad"), "ry-not", "link")); return [el("h2", "", t("Plan your whole day, not only work")), el("p", "", t("Morning, breaks and evening, with a few small habits. Two minutes.")), row]; }); if (planDate() !== base.today) return;
  if (lifeNew()) { box.hidden = true; return box.replaceChildren(); } /* they stand above the hours (life.js) */ const { today } = base, part = ryPart(ryTimes(base)), now = planClock(), list = ryAll().filter((h) => ryOn(h, today) && h.part === part && !ryDone(h, today) && !ryOff(h, today) && (!h.at || planMinutes(h.at) <= now + 5)).slice(0, 3); box.hidden = !list.length; leadKeep(box, () => list.map((h) => { const li = el("li", "todo"), text = el("div"), b = vSmall("", () => ryTick(h, today, true), `rl${h.id}`, "tick"); b.setAttribute("aria-label", t("Done: {title}", { title: h.name })); text.append(el("b", "plan-name", ryName(h, today)), el("small", "", rySub(h, today))); li.append(b, text); return li; }));
}
/* The clock moves on: once a minute the page looks whether something else comes now. */
setInterval(() => { if (!loaded || document.hidden || tab !== "today" || !ryFrame() || $("lead-sheet").open || $("add").open || $("today-body").contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return; const view = vNow(); if (view.parts?.some((x) => x.k === "now") ? ryKey(ryNow(planBase())) !== ry1.seen : ryPart(ryTimes(planBase())) !== ry1.seen) { if (!view.parts?.some((x) => x.k === "now")) ry1.seen = ryPart(ryTimes(planBase())); drawPlanDay(); } }, 60000);

/* ---- Setting up ---- */
/* Three short steps: the frame, the habits, and a look at it. The same steps change it later. */
function rySet(step = 0) {
  if (privStop(() => rySet(step))) return;
  ryBack();
  const s = leadState().settings, frame = ryFrame(); Object.assign(ry1, { step, more: false, up: frame?.up || "06:30", bed: frame?.bed || "22:30", from: Lead.clockText(s.from), to: Lead.clockText(s.to), list: ryAll().map((h) => ({ ...h })) });
  leadOpen(t("My whole day"), (body) => { body.classList.add("ry-set"); lead.sheet.end = () => body.classList.remove("ry-set"); ryStep(body); });
}
function ryStep(body) {
  const row = el("div", "row"), wrong = el("p", "lead-wrong"), go = (n) => { ry1.step = n; ryStep(body); body.scrollTop = 0; body.querySelector("h3")?.focus(); }, head = el("h3", "", [t("When does your day begin and end?"), t("What do you want in it?"), t("This is your day")][ry1.step]); head.tabIndex = -1; wrong.hidden = true; wrong.setAttribute("role", "alert"); const out = [el("p", "soft", t("Step {n} of 3", { n: ry1.step + 1 })), head];
  if (ry1.step === 0) {
    const grid = el("div", "ry-times"), say = el("p", "soft"), told = () => { const up = planMinutes(ry1.up || "06:30"), bed = planMinutes(ry1.bed || "22:30"), sleep = (up - bed + 1440) % 1440 || 1440; say.textContent = sleep < 420 ? t("That leaves {time} for sleep. Most adults need 7 to 9 hours.", { time: leadLong(sleep) }) : t("That leaves {time} for sleep.", { time: leadLong(sleep) }); }; for (const [key, name] of [["up", t("I get up")], ["from", t("Work begins")], ["to", t("Work ends")], ["bed", t("I go to bed")]]) { const wrap = grid.appendChild(el("div", "lead-field")), label = wrap.appendChild(el("label", "", name)), box = wrap.appendChild(el("input")); box.type = "time"; box.id = label.htmlFor = `ry-${key}`; box.value = ry1[key]; box.oninput = () => { ry1[key] = box.value; lead.sheet.dirty = true; if (box.value) told(); }; }
    told(); out.push(grid, say, el("p", "soft", t("The same times every day, weekends too, are good for sleep."))); row.append(leadButton(t("Next"), () => { const [up, from, to] = ["up", "from", "to"].map((k) => ry1[k] && planMinutes(ry1[k])), late = ry1.bed && planMinutes(ry1.bed), bed = late < 720 ? late + 1440 : late; if (["up", "from", "to", "bed"].some((k) => !ry1[k]) || !(up <= from && from < to && to < bed)) { wrong.textContent = t("The times have to follow each other: get up, begin work, end work, go to bed."); wrong.hidden = false; return; } go(1); }, "main"));
  }
  if (ry1.step === 1) {
    const say = el("p", "soft"), told = () => { const n = ry1.list.length; say.textContent = n > 5 ? t("{n} chosen. That is a lot at once: two or three have the best chance to last.", { n }) : n ? t("{n} chosen.", { n }) : t("Start with two or three. More can come when these run by themselves."); }, same = (h, name) => bare(h.name) === bare(name), groups = el("div", "ry-groups"); told(); out.push(say);
    for (const [part, word] of DAY_PARTS) { const box = groups.appendChild(el("section")), picks = el("div", "picks"), ideas = HABIT_IDEAS.filter(([p]) => p === part).map((x) => [t(x[1]), x]), own = ry1.list.filter((h) => h.part === part && !ideas.some(([name]) => same(h, name))); box.append(el("h4", "", t(word)), picks); const chip = (name, on, run) => { const b = picks.appendChild(leadButton(name, () => { run(); lead.sheet.dirty = true; ryStep(body); [...body.querySelectorAll(".picks button")].find((x) => x.textContent === name)?.focus({ preventScroll: true }); })); b.setAttribute("aria-pressed", String(on)); };
      own.forEach((h) => chip(h.name, true, () => { ry1.list = ry1.list.filter((x) => x !== h); })); ideas.forEach(([name, x], i) => { const has = ry1.list.find((h) => same(h, name)); if (i >= 4 && !ry1.more && !has) return; chip(name, Boolean(has), () => { if (has) ry1.list = ry1.list.filter((h) => h !== has); else if (ry1.list.length >= RY_MOST) toast(t("At most {n} habits fit.", { n: RY_MOST })); else ry1.list.push(ryFrom(x)); }); }); }
    const form = el("form", "add"), box = form.appendChild(el("input")), pick = form.appendChild(el("select")), add = form.appendChild(el("button", "", t("Add"))); add.type = "submit"; box.maxLength = 60; box.id = "ry-own"; box.placeholder = t("Something of your own"); box.setAttribute("aria-label", box.placeholder); DAY_PARTS.forEach(([id, word]) => { pick.appendChild(el("option", "", t(word))).value = id; }); pick.setAttribute("aria-label", t("When")); form.onsubmit = (event) => { event.preventDefault(); const name = box.value.trim(); if (!name) return box.focus(); if (ry1.list.length >= RY_MOST) return toast(t("At most {n} habits fit.", { n: RY_MOST })); if (!ry1.list.some((h) => same(h, name))) ry1.list.push({ id: newId(), name, part: pick.value, days: RY_ALL }); lead.sheet.dirty = true; ryStep(body); $("ry-own").focus(); };
    out.push(groups, ry1.more ? "" : leadButton(t("More ideas"), () => { ry1.more = true; ryStep(body); }, "link"), form); row.append(leadButton(t("Next"), () => go(2), "main"), leadButton(t("Back"), () => go(0), "link"));
  }
  if (ry1.step === 2) {
    const grid = el("div", "ry-look"), spans = { morning: [ry1.up, ry1.from], day: [ry1.from, ry1.to], evening: [ry1.to, ry1.bed] }; for (const [part, word] of DAY_PARTS) { const box = grid.appendChild(el("section")), ul = el("ul"), mine = ry1.list.filter((h) => h.part === part); box.append(el("h4", "", part === "day" ? t("Work") : t(word)), el("small", "", t("{from} to {to}", { from: spans[part][0], to: spans[part][1] })), ul); if (part === "day") ul.append(el("li", "soft", t("Your tasks and meetings"))); mine.forEach((h) => { const li = ul.appendChild(el("li", "", h.name)); li.append(el("small", "", [h.at || (h.after ? t("after {what}", { what: h.after }) : ""), h.mins ? leadLong(h.mins) : ""].filter(Boolean).join(" · "))); }); if (part === "evening") ul.append(el("li", "soft", t("Close the day, two minutes"))); }
    const week = ry1.list.length ? el("p", "soft", t("Every habit has spare days: five days of seven are enough. A missed day breaks nothing, just go on the next one.")) : el("p", "soft", t("No habits yet. You can add them any time.")); out.push(grid, week); row.append(leadButton(t("Use this day"), async (b) => { b.disabled = true; const ok = await rySave(); b.disabled = false; if (ok) leadClose(true); }, "main"), leadButton(t("Back"), () => go(1), "link"));
  }
  body.replaceChildren(...out.filter(Boolean), wrong, row);
}
const ryFrom = ([part, name, after, mins, small, at, work]) => ({ id: newId(), name: t(name), part, days: work ? [1, 2, 3, 4, 5] : RY_ALL, mins, ...(after && { after: t(after) }), ...(small && { small: t(small) }), ...(at && { at }) });
/* First the hours of work, then the day itself, which opens when it was set up for the first time. */
async function rySave() {
  const s = leadState().settings, from = planMinutes(ry1.from), to = planMinutes(ry1.to), first = !ryFrame(); if (from !== s.from || to !== s.to) try { await leadDo({ op: "settings", set: { from: ry1.from, to: ry1.to } }, { store: lead.own, quiet: true }); } catch (e) { toast(leadError(e)); return false; }
  if (!(await vKeep({ frame: { up: ry1.up, bed: ry1.bed }, habits: ry1.list }, "pad"))) return false; if (first) lead.after = ryOpen; else toast(t("Saved.")); return true;
}
/* One habit with all it can have. */
function ryEdit(h, part = "day") {
  ryBack();
  const old = h || { name: "", part, after: "", at: "", mins: null, small: "", days: RY_ALL }, keep = (next) => vKeep({ habits: next }, "pad"), list = () => vPad().habits || [], names = RY_ALL.map((n) => [n, new Date(Date.UTC(2026, 1, 1 + n, 12)).toLocaleDateString(words.code, { weekday: "short", timeZone: "UTC" })]), row = el("div", "row habit-row");
  leadOpen(h ? h.name : t("A new habit"), (body) => {
    body.append(leadForm([["name", t("What do you want to do?"), "text", { max: 60, hint: t("Read") }], ["part", t("When"), "pick", { options: DAY_PARTS.map(([id, word]) => [id, t(word)]) }], ["at", t("At a fixed time"), "time"], ["days", t("On these days"), "many", { number: true, options: names }], ["mins", t("Minutes"), "mins"], ["want", t("Enough in a week"), "pick", { options: [["", t("Most days")], ...[1, 2, 3, 4, 5, 6, 7].map((n) => [n, n === 1 ? t("1 day") : t("{n} days", { n })])] }], ["after", t("Right after"), "text", { max: 60, hint: t("breakfast") }], ["small", t("On a hard day"), "text", { max: 60, hint: t("One page") }]], { ...old, want: old.want || "" }, { go: t("Save"), second: h && row, run: async (v) => {
      const name = v.name.trim(); if (!name) throw { say: w("Something is missing here."), field: "name" }; if (!v.days.length) throw { say: w("Choose at least one day."), field: "days" }; if (v.mins !== null && !between(v.mins, 1, 240)) throw { say: w("Between 1 and 240 minutes."), field: "mins" }; if (!h && list().length >= RY_MOST) throw { say: w("There are as many habits as fit already. Take one out first.") };
      const next = { id: h?.id || newId(), name, part: v.part, days: v.days, ...(v.after.trim() && { after: v.after.trim() }), ...(v.at && { at: v.at }), ...(v.mins && { mins: v.mins }), ...(v.small.trim() && { small: v.small.trim() }), ...(v.want && { want: Math.min(Number(v.want), v.days.length) }) }; if (!(await keep(h ? list().map((x) => (x.id === h.id ? next : x)) : [...list(), next]))) throw { say: w("That didn't save. Try again.") }; } })); body.lastChild.classList.add("habit-form"); if (!h) return;
    const group = () => ryAll().filter((x) => x.part === h.part), move = async (by) => { const mine = group(), at = mine.findIndex((x) => x.id === h.id), other = mine[at + by]; if (!other) return; const all = [...list()], i = all.findIndex((x) => x.id === h.id), j = all.findIndex((x) => x.id === other.id); [all[i], all[j]] = [all[j], all[i]]; if (await keep(all)) toast(by < 0 ? t("It comes earlier now.") : t("It comes later now.")); }; if (group().length > 1 && !h.at) row.append(leadButton(t("Earlier"), () => move(-1)), leadButton(t("Later"), () => move(1)));
    row.append(leadButton(t("Take it out"), async () => { const was = list(); if (await keep(was.filter((x) => x.id !== h.id))) { leadClose(true); toast(t("Taken out: {title}", { title: h.name }), () => keep(was)); } }, "link"));
  });
}

/* ---- The end of the day ---- */
const ryClose = () => readyEvening(); // the same one minute from everywhere (ready.js)

/* ---- Reminders ---- */
/* The page can't ring by itself. A calendar file can: one entry for the morning, one for every habit with a time, one for the end of the day, each week again. */
function ryEvents() {
  if (!ryFrame()) return []; const habits = ryAll(), frame = ryFrame(), s = leadState().settings, today = leadToday(), events = [], put = (id, title, at, mins, days, more = "") => events.push({ id, title: title.slice(0, 200), from: at % 1440, mins: Math.max(5, mins), days: [...days].sort(), more, date: [0, 1, 2, 3, 4, 5, 6].map((i) => Lead.plus(today, i)).find((d) => days.includes(Lead.weekday(d))) });
  const loose = (part) => habits.filter((h) => h.part === part && !h.at), days = (list) => [...new Set(list.flatMap((h) => h.days))], early = loose("morning"), late = loose("evening"); if (early.length) put("morning", t("Morning: {what}", { what: early.map((h) => h.name).join(", ") }), planMinutes(frame.up), 15, days(early)); habits.filter((h) => h.at).forEach((h) => put(h.id, h.name, planMinutes(h.at), h.mins || 10, h.days, h.small ? t("Small version: {what}", { what: h.small }) : "")); if (late.length) put("evening", t("Evening: {what}", { what: late.map((h) => h.name).join(", ") }), Math.max(s.to, planMinutes(frame.up)), 15, days(late)); const bed = planMinutes(frame.bed); put("close", t("Close the day"), (bed < 720 ? bed + 1440 : bed) - 45, 5, RY_ALL); return events;
}
function ryCalendar() {
  const codes = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], clean = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\s*\n\s*/g, " "), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const events = ryEvents().flatMap((x) => ["BEGIN:VEVENT", `UID:rhythm-${x.id}@career-coach`, `DTSTAMP:${stamp}`, `DTSTART:${x.date.replace(/-/g, "")}T${ryClock(x.from).replace(":", "")}00`, `DURATION:PT${x.mins}M`, `RRULE:FREQ=WEEKLY;BYDAY=${x.days.map((n) => codes[n]).join(",")}`, `SUMMARY:${clean(x.title)}`, ...(x.more ? [`DESCRIPTION:${clean(x.more)}`] : []), "TRANSP:TRANSPARENT", "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${clean(x.title)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Career coach//EN", ...events, "END:VCALENDAR", ""].join("\r\n");
}
function ryRemind() {
  if (privStop(ryRemind)) return;
  if (!ryFrame()) return rySet(); leadOpen(t("Reminders on my phone"), (body) => {
    if (calCan()) return calHabits(body); body.append(el("p", "", t("This page can't ring by itself, but your calendar can. The file holds your morning, every habit with a time, and the end of the day, each week again.")), el("p", "soft", t("Open it on your phone and choose to add all events. After you change your day, take the old ones out of the calendar first."))); const row = el("div", "row"); row.append(leadButton(t("Save the calendar file"), () => saveFile("my-day.ics", ryCalendar()), "main")); if (cal1.mcp && !visitor && !lead.demo) row.append(leadButton(t("Or connect Google Calendar"), () => calSet(), "link")); body.append(row);
  });
}

/* ---- For Claude ---- */
/* When the person plans a day with Claude, it knows the frame and the habits, so that a plan leaves room for them. */
function ryNotes(date) { const frame = ryFrame(); if (!frame) return ""; const list = ryAll().filter((h) => ryOn(h, date)).map((h) => `${h.name} (${[t(DAY_PARTS.find(([id]) => id === h.part)[1]).toLowerCase(), h.at, h.mins && `${h.mins} min`].filter(Boolean).join(", ")})`); return `\nTheir whole day: up at ${frame.up}, bed at ${frame.bed}.${list.length ? ` Habits of the day: ${list.join("; ")}. Leave room for them, for breaks and for a free evening, and don't plan them as priorities.` : ""}\n`; }
