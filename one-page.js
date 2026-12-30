"use strict";
/* My day with everything on it: seven days stand above the parts of the day (parts.js), each with a small line for how full it is. A tap opens that day.
   "Week" shows the whole week on the same page: a line for each day on a phone, and on a computer the parts of all seven days beside each other. What matters, the areas of life in focus
   and the project that runs, stands below it, on a computer beside the day. So the pages Week and Life are no tabs any more.
   Nothing here is a list of its own. A day that is over shows what was done; in the hours of work the rest of life says only that it is private.
   Whoever wants the two tabs back finds that under More, Settings (apart: false in coach/life; true is Plan and Life in two tabs). */
const page1 = { off: false, past: "", area: "", monday: "", far: false };
const pgOn = () => !page1.off && oneTab() && lifeNote().apart !== false, pgWeek = () => pgOn() && vNow().id === "week";
/* The day that is shown. One that is over can be looked at, but nothing new is put there. */
const pgDate = () => (pgOn() && page1.past) || planDate(), pgMonday = () => page1.monday || Lead.monday(leadToday()), pgDays = (monday) => [0, 1, 2, 3, 4, 5, 6].map((i) => Lead.plus(monday, i));
function pgGo(date) { plan1.tab = "day"; planTo(date === leadToday() ? "" : date); }
function pgTurn(monday) { page1.monday = monday === Lead.monday(leadToday()) ? "" : monday; if (week1.on) wkClear(); drawPlanDay(); }

/* ---- Another day than today ---- */
const pgTimes = (base, one) => ryTimes({ ...base, all: { day1: one } });
/* Its lines, in the same form as those of today (partRows). */
function pgRows(base, date, one, times) {
  const { today, s } = base, rows = [], seen = new Set(), gone = date < today, add = (x, more = {}) => { const key = `${x.key} ${x.from ?? ""}`; if (seen.has(key)) return; seen.add(key); rows.push({ x, part: partPlace(x, times), from: x.from ?? null, done: false, ...more }); };
  for (const x of [...one.list, ...one.rows.filter((y) => y.offer || y.no), ...one.meets]) add(x, x.kind === "meet" ? { over: gone } : {}); if (!gone) for (const y of projAsks(base, date)) add({ kind: "ask", key: `item:${y.id}`, id: y.id, title: y.title, one: y }, { part: times.off ? "work" : "day" });
  if (ryFrame() && !privHidden()) for (const h of ryAll().filter((y) => ryOn(y, date) && !ryOff(y, date))) { const x = { kind: "habit", key: `habit:${h.id}`, id: h.id, title: ryName(h, date), h, ...(h.at && { from: planMinutes(h.at) }), mins: h.mins || null }; add(x, { part: h.at ? partPlace(x, times) : h.part, done: ryDone(h, date) }); }
  if (gone) for (const title of weekDone(date, date)) { if (rows.some((r) => !r.done && r.x.kind !== "habit" && bare(r.x.title) === bare(title))) continue; const item = Object.values(s.items).find((y) => y.state === "done" && y.doneDay === date && bare(y.title) === bare(title)), at = item?.sessions?.find((y) => y.date === date)?.from, x = { kind: "past", key: `done:${bare(title)}`, title, one: item, ...(at !== undefined && { from: at }) }, life = item ? areaOf(item, s).id : areaSign(title); add(x, { part: at !== undefined ? partPlace(x, times) : life ? (times.off ? "day" : "evening") : times.off ? "work" : "day", done: true }); }
  return rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r.from ?? 2000) - (b.r.from ?? 2000) || a.i - b.i).map(({ r }) => r);
}
/* What is open on it: the hours of work, or the first part that holds something. */
function pgPart(rows, times) { if (!times.off && (privHidden() || rows.some((r) => r.part === "day"))) return "day"; return ["morning", "day", "evening"].find((id) => rows.some((r) => r.part === id)) || "day"; }
/* All lines of any day, today as well. plan: the week that is offered (ready-week.js). */
function pgAll(base, date, plan = week1.plan) { const one = dayHolds(date, base), shown = plan ? { ...wkShown(one, date) } : one, full = plan ? { ...shown, list: shown.rows } : one, times = date === base.today ? ryTimes(base) : pgTimes(base, one); return { one, times, rows: date === base.today ? partRows(base, one, full, times) : pgRows(base, date, full, times) }; }

/* What a closed part of that day says: its one thing by name, or how much there is. */
function pgSome(rows, date) {
  const todo = rows.filter((r) => r.x.kind !== "meet"), done = todo.filter((r) => r.done).length, m = todo.length, meets = rows.length - m; if (!rows.length) return date < leadToday() ? t("nothing") : t("free"); if (date < leadToday() && m) return done === m ? t("done") : t("{n} of {m} done", { n: done, m });
  if (rows.length === 1) return partShort(rows[0].x.title); if (!m) return t("{n} meetings", { n: meets }); if (rows.every((r) => r.x.kind === "habit")) return t("{n} habits", { n: m }); return t("{n} to do", { n: m });
}
/* What the open one says: how full the hours of work are, or when the part begins. */
function pgPartSays(id, rows, n, times, [from]) {
  if (n.date < leadToday()) return pgSome(rows, n.date); const { load } = n; if (id !== "day" || times.off || load.off) return times.off && id === "day" && n.one.hours.leave ? t("leave") : t("from {time}", { time: ryClock(from) });
  const word = load.left < 0 ? t("too full") : load.left <= 30 ? t("very full") : load.part >= 0.75 ? t("nearly full") : "", work = load.all ? leadLong(load.all) : t("free"); return word ? `${word}, ${work}` : work;
}
/* The day that was chosen, in the place of what is now (partNow). */
function pgFar(base, date, one, rows, times) {
  const load = pgLoad(base, date, one), part = pgPart(rows, times), light = date > base.today && !load.off && load.left < 60 ? pgLight(base, date, one, load) : []; for (const y of light.filter((z) => z.on)) { const r = rows.find((z) => z.x.key === y.x.key && z.x.session === y.x.session); if (r) r.to = y.date; }
  return { part, kind: "far", date, one, load, light, plan: date > base.today && base.ready && base.own && !load.off && !ready1.plan && !one.rows.some((x) => x.from !== undefined) && base.rank.length > 0 };
}
function pgHead(n) {
  if (n.date < leadToday()) return []; const row = el("div", "row"), b = (text, id, run, look) => { const x = leadButton(text, run, look); x.id = x.dataset.keep = id; row.append(x); return x; }, add = () => openBox({ date: n.date }), back = () => $("day-pick").click(), plan = () => readyOpen("plan", n.date);
  if (n.light.length) { b(t("Make it lighter"), "main-light", () => pgLighter(n.date), "main"); b(t("Add"), "main-add", add, "link"); } else if (n.plan) { b(t("Plan {day}", { day: nice(n.date, { weekday: "long" }) }), "main-plan", plan, "main"); b(t("Add"), "main-add", add, "link"); } else { b(t("Add"), "main-add", add, "main"); if (leadOnly()) b(t("From backlog"), "main-pick", back, "link"); } return [row];
}

/* ---- A day that is too full ---- */
/* What can go to another day: a task of one's own that isn't due then, isn't fixed and carries no risk. The least important goes first, to the next day with room before it is due.
   on: as many as it takes until there is an hour of air again. */
function pgLight(base, date, one = dayHolds(date, base), load = deskLoad(date, base, one)) {
  if (!base.ready) return []; const { s, today, rank } = base, place = new Map(rank.map((x, i) => [x.item.id, i])), days = [], room = new Map(), used = new Map(); for (let d = Lead.plus(date, 1); days.length < 10; d = Lead.plus(d, 1)) days.push(d); let air = load.left;
  const can = one.list.filter((x) => x.kind === "item" && Lead.isMine(x.one) && Lead.isLeaf(s, x.one) && !Lead.isCritical(s, x.one) && x.one.state !== "doing" && !(x.one.sessions || []).find((y) => y.id === x.session)?.fixed && (!Lead.dueOf(s, x.one) || Lead.dueOf(s, x.one) > date)).sort((a, b) => (place.get(b.id) ?? 1e6) - (place.get(a.id) ?? 1e6)), out = [];
  for (const x of can) {
    const due = Lead.dueOf(s, x.one), mins = Math.min(480, x.mins || 30), to = days.find((d) => { if (due && d > due) return false; if (!room.has(d)) { const day1 = dayHolds(d, base); room.set(d, day1.hours.off || day1.hours.leave ? -1 : deskLoad(d, base, day1).left); } if (room.get(d) < mins + 30) return false; const from = planSpot(pgGaps(base, d, used.get(d) || []), mins); if (from === null) return false; x.at2 = from; return true; }); if (!to) continue;
    room.set(to, room.get(to) - mins); used.set(to, [...(used.get(to) || []), [x.at2, x.at2 + mins]]); out.push({ x, mins, date: to, from: x.at2, on: air < 60 }); air += mins; if (out.length === 6) break;
  } return out;
}
/* The free time of a day, less what was just given away in it. */
const pgGaps = (base, d, taken) => taken.reduce((gaps, [a, b]) => gaps.flatMap((x) => { const end = x.from + x.free; return b <= x.from || a >= end ? [x] : [{ ...x, free: a - x.from }, { ...x, from: b, free: end - b }].filter((y) => y.free > 0); }), deskGaps(d, base));
function pgLighter(date) {
  const base = planBase(), all = pgLight(base, date), day1 = nice(date, { weekday: "long" }); if (!all.length) return toast(t("Nothing on this day can move.")); const on = new Set(all.filter((y) => y.on)), key = (y) => `${y.x.key}${y.x.session || ""}`;
  leadOpen(t("Make {day} lighter", { day: day1 }), (body) => {
    const list = body.appendChild(el("ul", "pg-light")), row = body.appendChild(el("div", "row lead-foot")), say = body.insertBefore(el("p", "soft", t("These aren't due that day, and there is room for them on another one.")), list), draw = () => { const mins = [...on].reduce((n, y) => n + y.mins, 0); go.disabled = !on.size; go.textContent = on.size === 1 ? t("Move 1 task") : t("Move {n} tasks", { n: on.size }); say.textContent = mins ? t("{time} less on that day.", { time: leadLong(mins) }) : t("These aren't due that day, and there is room for them on another one."); };
    const go = leadButton("", async (b) => { b.disabled = true; if (await pgAway(date, [...on])) leadClose(true); else b.disabled = false; }, "main"); row.append(go, leadButton(t("Not now"), () => leadClose(true), "link"));
    for (const y of all) { const li = list.appendChild(el("li")), label = li.appendChild(el("label")), c = label.appendChild(el("input")); c.type = "checkbox"; c.checked = on.has(y); c.dataset.key = key(y); c.onchange = () => { c.checked ? on.add(y) : on.delete(y); draw(); }; label.append(el("span", "", planTitle(y.x.title, 60)), el("small", "", `${leadLong(y.mins)}, ${t("to {day} {time}", { day: nice(y.date, Lead.gap(date, y.date) < 7 ? { weekday: "long" } : { day: "numeric", month: "short" }), time: Lead.clockText(y.from) })}`)); } draw();
  });
}
/* All of it at once, with one way back. No due date changes. */
async function pgAway(date, list) {
  const s = leadState(), drop = list.filter((y) => y.x.session).map((y) => ({ id: y.x.id, session: y.x.session })), rows = list.map((y) => ({ id: y.x.id, ...(y.x.session && { session: y.x.session }), date: y.date, from: y.from, mins: y.mins })), ops = [{ op: "replan", drop, rows }, ...list.filter((y) => s.pins[date]?.includes(y.x.id)).map((y) => ({ op: "pin", id: y.x.id, day: date, on: false })), ...list.filter((y) => s.snooze[y.x.id] === date).map((y) => ({ op: "snooze", id: y.x.id, to: "" }))];
  try { await leadDo(ops, { said: list.length === 1 ? t("Moved to {day}.", { day: leadDay(list[0].date) }) : t("{n} tasks have another day.", { n: list.length }) }); drawToday(); return true; } catch (e) { toast(leadError(e)); return false; }
}
/* The lines of the day come before a card that asks for something. Where both don't fit, the card stands as one line under More. */
function pgRoom() {
  const card = [...$("turn").children].find((x) => !x.hidden && x.getClientRects().length), b = $("pt-ask"), bar = $("bar"); b.hidden = true; if (!pgOn() || pgWeek() || !card || $("turn").hidden || bar.hidden || !fitOn() || !fitOver($("today"), fitLimit($("today"))).length) return; const go = card.querySelector("button"); if (!go) return;
  b.hidden = false; b.textContent = go.textContent; b.onclick = () => go.click(); $("turn").hidden = true;
}
/* The parts of this page that only it has go when something else is shown. */
function pgFrame(on) { const page = on && pgOn(); $("day-week").hidden = !(pgOn() && partWay() === "hours"); if (page) return; for (const id of ["pg-strip", "pg-side", "pg-turn", "pt-now", "pt-week", "pt-open", "pt-plan", "pt-look", "pt-set", "pt-ask"]) $(id).hidden = true; for (const id of ["pg-strip", "pg-side", "pg-turn"]) $(id).replaceChildren(); $("today").classList.remove("is-far", "is-week"); $("pt-all").hidden = $("pt-ways").hidden = $("pt-hours").hidden = $("pt-meet").hidden = $("pt-times").hidden = false; $("pt-all").removeAttribute("aria-label"); $("pt-times").textContent = t("Other hours today"); page1.area = ""; }

/* ---- How full a day is ---- */
/* The hours of work against what stands in them. On a day off: what is planned, against eight hours. */
function pgLoad(base, date, one = dayHolds(date, base)) { const load = deskLoad(date, base, one); if (!load.off) return { ...load, all: Math.round((load.work + one.meets.reduce((n, x) => n + (x.mins || 0), 0)) / 5) * 5 }; const mins = [...one.rows, ...one.meets].reduce((n, x) => n + (x.from !== undefined || x.kind !== "meet" ? x.mins || 30 : 0), 0); return { ...load, part: Math.min(1, mins / 480), mins }; }
const pgHid = (load) => privHidden() && load.off;
/* In words: for the line of a day, and for whoever can't see the small line. */
function pgSays(base, date, load) {
  if (pgHid(load)) return t("private"); if (date === base.today && !load.off && planClock() >= dayHolds(date, base).hours.to) return ""; if (load.off) return load.mins ? leadLong(load.mins) : t("free"); if (load.left < 0) return t("too full"); if (load.left <= 30) return t("full"); return load.part >= 0.75 ? t("nearly full") : load.all ? leadLong(load.all) : t("free");
}
/* A day that is over, and today: all that was planned on it, done or not, against its hours. */
function pgPast(base, date) { const { one, rows } = pgAll(base, date), { hours } = one, todo = rows.filter((r) => r.x.kind !== "meet"), long = ({ mins, one }) => mins || (one?.sessions || []).filter((y) => y.date === date).reduce((n, y) => n + y.mins, 0) || one?.effort || 0, mins = rows.reduce((n, r) => n + (r.x.kind === "habit" ? 0 : long(r.x)), 0), all = hours.off || hours.leave ? 480 : Math.max(60, hours.to - hours.from); return { part: Math.min(1, mins / all), done: todo.filter((r) => r.done).length, n: todo.length }; }
function pgStrip(base) {
  const box = $("pg-strip"), at = pgDate(), week = pgWeek(); box.hidden = week; if (week) return box.replaceChildren(); leadKeep(box, () => pgDays(Lead.monday(at)).map((d) => {
    const load = pgLoad(base, d), was = d <= base.today ? pgPast(base, d) : null, part = (was || load).part, b = leadButton("", () => pgGo(d), "pg-day"), bar = el("span", "pg-bar"); b.dataset.keep = `pg${d}`; b.dataset.day = d; if (d === at) b.setAttribute("aria-current", "date"); if (d === base.today) b.classList.add("is-today"); if (d < base.today) b.classList.add("is-over"); bar.append(el("i")); bar.firstChild.style.width = pgHid(load) ? "0" : `${Math.round(part * 100)}%`;
    b.append(el("span", "", nice(d, { weekday: "short" })), el("b", "", String(Number(d.slice(8)))), bar); b.setAttribute("aria-label", [nice(d, { weekday: "long", day: "numeric", month: "long" }), d === base.today ? t("today") : "", d < base.today && !pgHid(load) ? (was.n ? t("{n} of {m} done", { n: was.done, m: was.n }) : "") : pgSays(base, d, load)].filter(Boolean).join(", ")); if (d >= base.today) desk1.drop(b, (x) => deskToday(x, null, d)); return b;
  }));
}
/* A finger turns to the week before or after. */
{ let from = null; const box = $("pg-strip"); box.addEventListener("touchstart", (event) => { from = event.touches.length === 1 ? event.touches[0].clientX : null; }, { passive: true }); box.addEventListener("touchend", (event) => { if (from === null) return; const dx = event.changedTouches[0].clientX - from; from = null; if (Math.abs(dx) < 60) return; const d = Lead.plus(Lead.monday(pgDate()), dx < 0 ? 7 : -7), now = Lead.monday(leadToday()); if (d >= Lead.plus(now, -28)) pgGo(d === now ? leadToday() : d); }, { passive: true }); }

/* ---- The top of the page ---- */
function pgTop(base, { all = false, shown = false, open = null } = {}) {
  const wide = vPlace() === "wide", week = pgWeek(), at = pgDate(), { today } = base, here = Lead.monday(today), monday = pgMonday(), span = (d, o) => nice(d, o), set = (id, text, run, on = true) => { const b = $(id); b.hidden = !on; if (text) b.textContent = text; if (run) b.onclick = run; return b; };
  const name = week ? (week1.plan ? t("My week") : monday === here ? t("This week") : monday === Lead.plus(here, 7) ? t("Next week") : t("{from} to {to}", { from: span(monday, monday.slice(0, 7) === Lead.plus(monday, 6).slice(0, 7) ? { day: "numeric" } : { day: "numeric", month: "short" }), to: span(Lead.plus(monday, 6), { day: "numeric", month: "short" }) })) : span(at, wide ? { weekday: "long", day: "numeric", month: "long" } : Lead.monday(at) === here ? { weekday: "long" } : { weekday: "short", day: "numeric", month: "short" });
  $("pt-day").textContent = name; $("pt-day").classList.toggle("is-span", week && monday !== here && monday !== Lead.plus(here, 7)); $("pt-top").classList.toggle("is-week", week); const far = at !== today && !week; page1.far = far; $("today").classList.toggle("is-far", far); $("today").classList.toggle("is-week", week);
  set("pt-all", wide ? t("Hide again") : t("Hide"), () => partPick(null, { part: "day" }), shown).setAttribute("aria-label", t("Hide again")); set("pt-now", t("Today"), () => pgGo(today), (far && (wide || Lead.monday(at) !== here)) || (week && monday !== here && wide));
  set("pt-week", week ? (wide ? t("Back to today") : t("Day")) : wide ? t("Whole week") : t("Week"), () => (week ? (wkClear(), pgGo(today)) : (page1.monday = Lead.monday(at) === here ? "" : Lead.monday(at), planTab("week", true))));
  const turn = $("pg-turn"); turn.hidden = !week || Boolean(week1.plan); if (!turn.hidden) leadKeep(turn, () => { const a = vMini(V_LEFT, t("The week before"), () => pgTurn(Lead.plus(monday, -7)), "pg<"), b = vMini(V_RIGHT, t("The week after"), () => pgTurn(Lead.plus(monday, 7)), "pg>"); a.disabled = monday <= Lead.plus(here, -28); return [a, b]; }); else turn.replaceChildren();
  set("pt-open", all ? t("Show less") : t("Show all"), open, !week && Boolean(open)); set("pt-pick", "", null, leadOnly() && !week && at >= today); set("pt-meet", "", null, !week && at >= today); set("pt-hours", "", null, !week && at >= today); set("pt-times", at === today ? t("Other hours today") : t("Other hours that day"), null, !week && at >= today); set("pt-plan", t("Plan my week"), () => wkOpen(), base.ready && base.own && !week1.plan); set("pt-look", t("Look at my week"), () => openWeek()); set("pt-ways", "", null, false); set("pt-set", t("Settings"), pgSettings);
}
/* Everything that is set once, in one place. */
function pgSettings() {
  leadOpen(t("Settings"), (body) => {
    const box = body.appendChild(el("div", "sort-to")), add = (name, about, run, on = true) => { if (!on) return; const b = box.appendChild(leadButton("", run)); b.append(el("b", "", name), el("small", "", about)); };
    add(t("What this page shows"), t("Work, personal, everything, or the hours"), () => partSheet()); add(t("Change my hours"), t("When your work begins and ends"), () => leadSettings()); add(t("Private at work"), t("What others see in the hours of work"), () => privSheet()); add(t("All areas of life"), t("Health, mind, learning, career and money"), () => { leadClose(true); show("life"); });
    add(t("Which AI answers"), t("Claude, ChatGPT or Copilot"), () => aiSheet()); add(t("Save a copy of my notes"), t("A file that you own"), () => copyFile()); add(t("About this app"), t("Phone and computer, and what is new"), () => phoneSheet(), !$("life-app").hidden); add(t("Week and Life as tabs"), t("The page as it was before"), () => { leadClose(true); pgSplit(true); });
  });
}
/* The two tabs come back, or go again. */
async function pgSplit(on) { const was = lifeNote().apart ?? null; if (!(await vKeep({ apart: on ? false : null }, "life"))) return toast(t("That didn't save. Try again.")); Object.assign(page1, { area: "", past: "", monday: "" }); planTab("day"); toast(on ? t("Week and Life have a tab each again.") : t("Week and Life stand in My day now."), async () => { await vKeep({ apart: was }, "life"); planTab("day"); }); }

/* ---- What matters ---- */
/* Seven small circles: done, today, still to come, and a dot for a day without it. A day that was missed is only a dot. */
const pgShown = () => (pgWeek() ? pgMonday() : Lead.monday(pgDate())); // the Monday of the week that stands on the page
function pgDots(h, today) { const box = el("span", "pg-dots"); box.setAttribute("aria-hidden", "true"); for (const d of pgDays(pgShown())) { const on = ryOn(h, d) && !ryOff(h, d); box.append(el("i", ryDone(h, d) ? "is-on" : d === today && on ? "is-now" : d > today && on ? "" : "is-free")); } return box; }
/* The project that needs somebody first, or is nearest to its end. */
function pgWork(base) { if (!base.ready) return null; for (const { p, on } of LeadProject.list(base.s, base.ctx, { fits: false })) { if (!["late", "risk", "good", "none"].includes(on)) continue; const all = LeadProject.workOf(base.s, p.id), n = all.filter((x) => !Lead.isOpen(x)).length; if (all.length) return { p, n, m: all.length }; } return null; }
function pgLine(name, what, side, run, key, say) { const li = el("li"), b = li.appendChild(vKept(leadButton("", run, "pg-line"), key)), text = b.appendChild(el("span", "pg-what")); text.append(el("b", "", name), el("small", "", what)); if (side) b.append(side); b.setAttribute("aria-label", [name, what, say].filter(Boolean).join(", ")); return li; }
function pgMatters(base) {
  const { today } = base, wide = vPlace() === "wide", hid = privHidden(), out = [], ul = el("ul", "pg-areas"), week = hid || !areaOn(base) ? null : areaWeek(base), work = pgWork(base), head = el("div", "pg-head"); head.append(el("h2", "", t("What matters")));
  if (hid) head.append(el("small", "", t("this week"))); else head.append(vKept(leadButton(t("All areas"), () => show("life"), "link"), "pg-all"));
  if (!hid && lifeNew()) for (const x of [...lifeRows().on].sort((a, b) => Number(!lifeHabit(a.id)) - Number(!lifeHabit(b.id)))) { const h = lifeHabit(x.id), n = h && lifeWeek(h, pgShown()), tasks = week ? areaTasks(week[x.id]) : ""; ul.append(pgLine(t(x.name), h ? `${planTitle(ryName(h, today), 34)}${wide ? `, ${t("{n} of {m}", { n: n.n, m: n.want })}` : ""}` : tasks || t("Next step"), h ? pgDots(h, today) : null, () => pgOpen(x.id), `pa${x.id}`, n?.text)); }
  if (work) { const dots = el("span", "pg-dots"); dots.setAttribute("aria-hidden", "true"); if (work.m <= 7) for (let i = 0; i < work.m; i++) dots.append(el("i", i < work.n ? "is-on" : "")); ul.append(pgLine(t("Work"), t("{name}, {n} of {m} steps", { name: planTitle(work.p.name, wide ? 26 : 18), n: work.n, m: work.m }), dots, () => projOpen(work.p.id), "pawork")); }
  if (hid) { const li = el("li", "pg-hid"); li.append(el("span", "", t("Your life, private until {time}", { time: privOver() })), vKept(leadButton(t("Show"), () => privShow(), "link"), "pg-show")); ul.append(li); } else if (!ul.childElementCount) out.push(el("p", "soft pg-none", t("Nothing is in focus yet. Choose one area and begin with one small habit.")));
  return [head, ...(ul.childElementCount ? [ul] : []), ...out];
}

/* ---- One area ---- */
/* Beside the day on a computer, else on a sheet. */
function pgOpen(id) { if (privStop(() => pgOpen(id))) return; life1.aim = false; if (vPlace() === "wide" && partsOn() && !pgWeek()) { page1.area = id; return drawPlanDay(); } leadOpen(t(lifeOf(id).name), (body) => { const box = body.appendChild(el("div", "pg-side")); box.id = "pg-area"; box.dataset.area = id; pgFill(box); }, { again: () => pgOpen(id) }); }
function pgFill(box) { const x = lifeOf(box.dataset.area); if (!x || (life1.aim && box.contains(document.activeElement) && document.activeElement.id === "life-aim")) return; leadKeep(box, () => pgArea(x)); }
/* Something was changed: what is open is drawn again. The page Life keeps no second copy of the fields. */
function pgFresh() { if (tab !== "life") $("life-side").replaceChildren(); const box = $("pg-area"); if (box) pgFill(box); else if (page1.area && partsOn() && !pgWeek() && vPlace() === "wide") pgSide(planBase()); }
const pgFact = (name, what, run, key) => { const li = el("li"); li.append(run ? vKept(leadButton(name, run, "plan-name"), key) : el("span", "", name), el("small", "", what)); return li; };
function pgArea(x) {
  const today = leadToday(), h = lifeIn(x.id) ? lifeHabit(x.id) : null; if (!h) return lifePanel(x).slice(1); const { n, want } = lifeWeek(h), done = ryDone(h, today), past = ryPast(h, today), base = planBase(), facts = el("ul", "pg-facts"), row = el("div", "row life-go"), fold = el("details", "lead-more"), more = el("div", "row life-foot"), again = (run) => () => { if ($("pg-area")) lead.after = () => pgOpen(x.id); run(); };
  facts.append(pgFact(h.name, [h.at || (h.after ? t("after {what}", { what: h.after }) : ""), h.mins ? leadLong(h.mins) : ""].filter(Boolean).join(", "))); if (h.small && h.small !== h.name) facts.append(pgFact(t("On a hard day"), h.small)); if (past.length) facts.append(pgFact(past.length === 1 ? t("Last week") : t("Last {n} weeks", { n: past.length }), t("{list} days", { list: past.join(", ") })));
  if (areaOn(base) && base.ready) { const tasks = areaWeek(base)[x.id].filter((y) => !y.done); for (const y of tasks.slice(0, innerHeight < 700 ? 1 : 3)) facts.append(pgFact(planTitle(y.title, 50), y.date === today ? t("today") : nice(y.date, { weekday: "long" }), again(() => planOpen(y)), `pf${y.key}`)); }
  row.append(vKept(leadButton(done ? t("Not done yet") : t("Done today"), () => ryTick(h, today, !done).then(pgFresh), done ? "" : "main"), "pg-done"), vKept(leadButton(t("Change"), again(() => ryEdit(h)), "link"), "pg-change"), vKept(leadButton(t("Let it rest"), () => lifeRest(x.id).then(pgFresh), "link"), "pg-rest"));
  const [said, remind] = lifeRemind(h); remind.className = "link"; more.append(...(x.id === "learning" ? [leadButton(t("Start today's ten minutes"), () => startMode("next"), "link")] : []), ...(x.id === "career" ? [leadButton(t("Next step"), () => show("growth"), "link")] : []), remind, leadButton(t("Add a task"), () => areaAdd(x), "link"), ...x.doors().map(([name, run]) => leadButton(name, run, "link"))); fold.append(el("summary", "", t("More")), ...(said ? [said] : []), more); fold.open = Boolean(document.querySelector(".pg-side .lead-more")?.open);
  return [lifeWant(x), lifeDay(h, today), el("p", "soft", n >= want ? t("{n} of {m} this week. That is enough.", { n, m: want }) : t("{n} of {m} this week. One missed day breaks nothing.", { n, m: want })), facts, row, fold];
}
/* What stands beside the day on a computer. */
function pgSide(base) {
  const box = $("pg-side"), on = vPlace() === "wide" && !pgWeek(); box.hidden = !on; if (!on || (page1.area && privHidden())) page1.area = ""; if (!on) return box.replaceChildren(); const x = lifeOf(page1.area); if (x && life1.aim && box.contains(document.activeElement) && document.activeElement.id === "life-aim") return;
  leadKeep(box, () => { if (!x) return pgMatters(base); const head = el("div", "pg-head"); head.append(el("h2", "", t(x.name)), vKept(leadButton(t("Close"), () => { page1.area = ""; drawPlanDay(); box.querySelector(`[data-keep=pa${x.id}]`)?.focus({ preventScroll: true }); }, "link"), "pg-close")); return [head, ...pgArea(x)]; });
}

/* ---- The whole week ---- */
function pgDrawWeek(base) {
  const wide = vPlace() === "wide", { plan } = week1, { today } = base, days = plan ? plan.days.map((f) => f.date) : pgDays(pgMonday()), all = days.map((d) => { const x = pgAll(base, d, plan); return { d, ...x, load: pgLoad(base, d, x.one) }; }), box = $("pt-parts"), main = $("main-box"), home = $("parts"), at = document.activeElement, had = main.contains(at) ? at.dataset.keep : ""; pgTop(base); pgStrip(base); pgSide(base); home.classList.remove("is-all"); box.style.gridTemplateColumns = ""; home.append(main, $("turn")); $("turn").hidden = !wkAsk(base); part1.seen = "";
  main.replaceChildren(...(plan ? wkHead(plan).filter(Boolean) : [])); main.hidden = !main.childElementCount; if (had) [...main.querySelectorAll("[data-keep]")].find((x) => x.dataset.keep === had)?.focus({ preventScroll: true });
  if (!wide) return leadKeep(box, () => { const ul = el("ul", "pg-days"), low = el("section", "pg-low"); all.forEach((x) => ul.append(pgDayLine(base, x, plan))); low.append(...pgMatters(base)); return [ul, ...(plan ? [] : [low])]; });
  /* As many lines in a day as the window has room for, first with long names on one line; the rest is one tap away. */
  for (const [most, tight] of [[7, false], [7, true], [6, true], [5, true], [4, true], [3, true], [2, true], [1, true]]) { box.classList.toggle("is-tight", tight); leadKeep(box, () => [pgGrid(base, all, most, plan), ...(plan ? [] : [Object.assign(el("section", "pg-low"), {})])]); if (!plan) box.lastChild.append(...pgMatters(base)); const bar = $("bar").getBoundingClientRect(), low = Math.min(bar.height ? bar.top : innerHeight, fitOn() ? fitLimit($("today")) : 1e6); if (Math.max(box.getBoundingClientRect().bottom, main.hidden ? 0 : main.getBoundingClientRect().bottom) <= low - 6) break; }
}
/* A day as one line: what comes first on it, and how full it is. */
function pgDayLine(base, { d, one, rows, load }, plan) {
  const { today } = base, li = el("li", d === today ? "is-now" : d < today ? "is-over" : ""), b = li.appendChild(vKept(leadButton("", () => { if (plan) return wkSheet(); pgGo(d); }, "pg-line"), `pl${d}`)), done = rows.filter((r) => r.done).length, todo = rows.filter((r) => r.x.kind !== "meet"), mine = plan ? rows.filter((r) => r.x.offer) : [], hid = pgHid(load);
  const first = plan ? mine[0] : d < today ? rows.find((r) => r.done && r.x.kind !== "habit") || rows.find((r) => r.done) || rows[0] : (d === today ? partNow(base, one, rows, ryTimes(base)).row : null) || rows.find((r) => !r.done && r.x.key === one.main?.key) || rows.find((r) => !r.done && r.x.kind !== "habit") || rows.find((r) => !r.done);
  const what = hid ? t("Private") : first ? planTitle(first.x.title, 60) : d < today ? t("Nothing was planned") : one.hours.off ? t("A day off") : t("Nothing yet"), note = hid ? "" : plan ? (mine.length ? `${readyCount(new Set(mine.map((r) => r.x.key)).size)}, ${leadLong(mine.reduce((n, r) => n + r.x.mins, 0))}` : t("as it is")) : d < today ? (todo.length ? (done === todo.length ? t("done") : t("{n} of {m} done", { n: done, m: todo.length })) : "") : d === today ? t("today") : pgSays(base, d, load);
  b.append(el("span", "pg-when", nice(d, { weekday: "short" })), el("span", hid || !first ? "pg-first is-soft" : "pg-first", what), el("small", "", note)); b.setAttribute("aria-label", [nice(d, { weekday: "long", day: "numeric", month: "long" }), what, note].filter(Boolean).join(", ")); return li;
}
/* One thing in the week. It is dragged to another day with a mouse. */
function pgItem(r, d, today, main) {
  const { x } = r, li = el("li", [r.done ? "is-done" : "", r.over ? "is-over" : "", x.offer ? "is-offer" : "", x.no ? "is-no" : "", !r.done && x.key === main ? "is-main" : ""].filter(Boolean).join(" ")), sign = el("span", "pt-sign"), open = x.kind === "habit" ? () => ryEdit(x.h) : ["ask", "past"].includes(x.kind) ? (x.one ? () => leadItem(x.one.id) : null) : x.offer || x.no ? () => wkSheet(x.key) : () => planOpen(x), name = planTitle(x.title, 70), b = open ? vKept(leadButton(name, open, "plan-name"), `pi${d}${x.key}${x.session || x.from || ""}`) : el("span", "plan-name", name);
  sign.append(vIcon(r.done ? "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM8 12.200l2.800 2.800L16 9.500" : PART_SIGNS[partSign(x)])); if (open) { b.title = [r.from === null ? "" : Lead.clockText(r.from), x.title].filter(Boolean).join(" "); b.setAttribute("aria-label", [x.offer ? t("Proposed: {title}", { title: x.title }) : x.title, r.from === null ? "" : Lead.clockText(r.from), r.done ? t("done") : ""].filter(Boolean).join(", ")); } li.append(sign, b); if (!r.done && d >= today && !x.priv) vDrag(li, { ...x, date: d }); return li;
}
function pgGrid(base, all, most, plan) {
  const { today } = base, hid = privHidden(), grid = el("div", "pg-grid"), mid = all.some((x) => x.times.off && x.rows.some((r) => ["day"].includes(r.part))) && !hid ? t("Day") : t("Work"); grid.style.setProperty("--n", all.length); grid.append(el("span", "pg-corner"));
  for (const { d, load } of all) { const b = vKept(leadButton("", () => pgGo(d), `pg-date${d === today ? " is-now" : ""}${d < today ? " is-over" : ""}`), `pd${d}`), day2 = nice(d, { weekday: "short" }), offer = plan ? all.find((x) => x.d === d).rows.filter((r) => r.x.offer) : [], note = d < today ? "" : plan ? (offer.length ? leadLong(offer.reduce((n, r) => n + r.x.mins, 0)) : t("as it is")) : pgSays(base, d, load); b.append(el("b", "", d === today ? t("{day}, today", { day: day2 }) : day2), el("small", "", nice(d, { day: "numeric", month: "short" })), el("small", load.left < 0 && !load.off && d > today && !plan ? "is-late" : "", note)); b.setAttribute("aria-label", t("Open {day}", { day: [nice(d, { weekday: "long", day: "numeric", month: "long" }), note].filter(Boolean).join(", ") })); grid.append(b); }
  for (const [id, name] of [["morning", t("Morning")], ["day", mid], ["evening", t("Evening")]]) {
    if (hid && id !== "day") { if (id === "morning") continue; const p = el("p", "pg-lock"); p.append(el("span", "", t("Morning and evening are private until {time}", { time: privOver() })), vKept(leadButton(t("Show"), () => privShow(), "link"), "pg-show2")); grid.append(p); continue; }
    grid.append(el("h3", "", name)); for (const { d, one, rows, load } of all) {
      const mine = rows.filter((r) => r.part === id || (id === "day" && r.part === "work")), cell = el("div", `pg-cell${d === today ? " is-now" : ""}`), ul = el("ul"), cut = mine.length > most ? Math.max(1, most - 1) : mine.length; cell.dataset.part = id; if (d >= today) vDrop(cell, `day:${d}`); mine.slice(0, cut).forEach((r) => ul.append(pgItem(r, d, today, one.main?.key))); if (cut < mine.length) { const li = ul.appendChild(el("li", "pg-rest")); li.append(vKept(leadButton(t("{n} more", { n: mine.length - cut }), () => (plan ? wkSheet() : pgGo(d)), "link"), `pr${d}${id}`)); } if (mine.length) cell.append(ul); else if (id === "day" && pgHid(load)) cell.append(el("p", "soft", t("Private"))); grid.append(cell);
    }
  } return grid;
}

/* ---- What was asked on the page Life ---- */
/* The check of the week on Monday and Tuesday, and once a month a copy of the notes. */
function pgAsk() { if (!pgOn() || privHidden() || lead.demo) return null; if (wcOn() && wcDue(true)) return wcAsk(); const a = OWN_APP ? null : lifeCopy(); return a && { title: a.title, text: a.text, button: a.yes, run: a.run, second: [a.no, a.not] }; }
$("day-week").onclick = () => planTab("week");
