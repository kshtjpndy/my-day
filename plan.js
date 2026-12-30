"use strict";
/* Plan: the first page. The one thing that matters now, and the day as blocks of time (desk.js). Whatever has no day yet stands in the backlog.
   It is put together from all the places something to do can stand in: tasks and their times, the plan of the day, steps with a date, meetings and big moments.
   Nothing here is a list of its own: every tick, time and change goes to the place where the thing belongs. */
const plan1 = { date: "", first: "", all: false, done: false, begun: null }; // date: the day that is chosen, "" for today. first: what was put first while the example is open. begun: the first step of something that keeps none itself
const planDate = () => (plan1.date > leadToday() ? plan1.date : leadToday()), planClock = () => { const now = new Date(); return now.getHours() * 60 + now.getMinutes(); };
/* A long sentence as a title: its first part if that says enough, or as many words as fit. A tap shows all of it. */
function planTitle(text, max = 68) {
  const whole = String(text || "").replace(/\s+/g, " ").trim(), first = whole.match(/^(.{14,}?)[.;:](?:\s|$)/)?.[1]; if (whole.length <= max) return whole.replace(/[.;:]$/, ""); if (first && first.length <= max) return first;
  return `${whole.slice(0, max - 1).replace(/\s+\S*$/, "").replace(/(?:[\s,;:–-]+|\s(?:a|an|the|and|or|of|to|for|with|in|on|at|by|that|which))+$/i, "")}…`;
}

/* ---- What a day holds ---- */
/* What every day needs to know, worked out once for a drawing. */
function planBase() {
  const s = leadState(), ready = workReady(), ctx = ready ? leadCtx() : null, today = leadToday(), rank = ready ? Lead.ranked(s, ctx) : [], three = ready ? Lead.topThree(s, ctx) : { top: [], more: 0 };
  return { s, ready, ctx, today, rank, three, own: !lead.demo };
}
/* The hours of a day where the workspace can't say them. */
const planHours = (date) => ({ from: 540, to: 1080, off: [0, 6].includes(Lead.weekday(date)), leave: false, sessions: [] });
/* Every entry: kind (moment, day, item, step or meet), key, title, and what is known of from and mins. */
function dayHolds(date, base = planBase()) {
  const { s, ready, ctx, today, rank, three, own } = base, hours = ready ? Lead.dayOf(s, date, ctx) : planHours(date), mine = own ? dayOf(date) : null, plan = mine && !mine.closed ? mine : null, list = [], known = new Set(), closed = [];
  const task = (x, more = {}) => { if (known.has(x.id) && more.from === undefined) return; known.add(x.id); list.push({ kind: "item", key: `item:${x.id}`, id: x.id, title: x.title, one: x, ...more }); };
  if (own) for (const m of openMoments()) if (m.date === date) list.push({ kind: "moment", key: `moment:${m.id}`, id: m.id, title: m.what, one: m });
  const hid = []; plan?.items.forEach((x, i) => {
    if (privLine(x)) { const b = x.time && !x.done && privBlock(s, date, planMinutes(x.time), x.minutes || 30); if (b) hid.push(privMeet(b)); return; } // private.js
    const at = x.time ? planMinutes(x.time) : hours.sessions.find((y) => y.item === x.step)?.from, one = { kind: "day", key: `day:${x.text.slice(0, 120)}`, id: x.step || "", at: i, plan, title: x.text, one: x, ...(at !== undefined && { from: at }), mins: x.minutes || null }; if (x.step) { known.add(x.step); known.add(LeadImport.idOf("steps", x.step)); }
    (x.done ? closed : list).push(one);
  });
  const booked = new Set(hours.sessions.map((x) => x.item)), ahead = new Set(Object.entries(s.pins).filter(([d]) => d > today).flatMap(([, ids]) => ids)), pins = s.pins[date] || [], later = (x) => x.key[0] !== 0 && (s.snooze[x.item.id] || "") > date, due = rank.filter((x) => !later(x) && (pins.includes(x.item.id) || (x.due === date && !(date > today && Lead.bookedOn(x.item, today, Lead.plus(date, -1)) >= Lead.need(s, x.item).mins)) || /* due, and not planned for an earlier day already */ (date === today && x.due && x.due < today && !ahead.has(x.item.id)) || (date > today && s.snooze[x.item.id] === date))), sure = (x) => { const n = Lead.need(s, x.item); return { mins: n.mins, guess: !n.sure, why: x.why }; };
  for (const x of hours.sessions) if (!known.has(x.item)) list.push({ kind: "item", key: `item:${x.item}`, id: x.item, title: s.items[x.item].title, one: s.items[x.item], from: x.from, mins: x.mins, session: x.id, why: rank.find((y) => y.item.id === x.item)?.why });
  for (const x of [...(date === today ? three.top.filter((x) => x.pinned || x.days <= 0 || x.key[0] === 0) : []), ...due]) if (!booked.has(x.item.id)) task(x.item, sure(x));
  if (own) for (const x of openSteps()) if ((x.due === date || (date === today && x.due && x.due < today)) && !known.has(x.id)) list.push({ kind: "step", key: `step:${x.id}`, id: x.id, title: x.text, one: x });
  const meets = [...(s.days[date]?.busy || []).map((x) => ({ kind: "meet", key: `busy:${x.from}`, title: x.title || t("Meeting"), from: x.from, mins: x.to - x.from, ...(x.priv && { priv: true }) })), ...hid, ...Object.values(s.meetings).filter((x) => Lead.live(x) && x.date === date).map((x) => ({ kind: "meet", key: `meet:${x.id}`, id: x.id, title: x.title, ...(between(x.from, 0, 1439) && { from: x.from }), mins: x.mins || (between(x.from, 0, 1439) ? 30 : null) }))]; if (own) meets.push(...calMeets(date, meets)); // from the person's own calendar
  /* The order of what matters: what the person put first, a big moment, then the plan of the day or the order of the work. */
  const order = own ? data.about.first || "" : plan1.first, mark = order.startsWith(`${date} `) ? order.slice(11) : "", rows = [...new Map(list.map((x) => [x.key, x])).values()];
  /* If nothing is fixed for today, the first of the others is offered. It is an idea, so it isn't counted as planned. Any other can be put first as well. */
  const ideas = date === today && ready ? rank.filter((x) => !known.has(x.item.id) && !later(x)).slice(0, 5).map((x) => ({ kind: "item", key: `item:${x.item.id}`, id: x.item.id, title: x.item.title, one: x.item, ...sure(x), due: x.due, idea: true })) : [], pool = [...rows, ...ideas], now = planClock(), main = pool.find((x) => x.key === mark) || (date === today && rows.find((x) => x.from !== undefined && x.from <= now && x.from + (x.mins || 30) > now)) || (hours.off ? pool[0] : pool.find((x) => !x.one?.life)) || pool[0] || null; // on a working day something personal comes first only if nothing else is there
  return { date, hours, list, rows, pool, main, meets, plan: mine, closed };
}
const planMinutes = (clock) => { const [h, m] = clock.split(":").map(Number); return h * 60 + m; };
/* The hours in order: what is planned, and the time between that is free. */
function planLine({ date, hours, list, meets }, today = leadToday()) {
  const now = planClock(), rows = [...list, ...meets.filter((x) => date !== today || x.from + x.mins > now)].filter((x) => x.from !== undefined).sort((a, b) => a.from - b.from || (a.mins || 30) - (b.mins || 30)), out = []; let at = date === today ? Math.max(hours.from, now) : hours.from;
  const gap = (to) => { if (!hours.off && to - at >= 10) out.push({ free: to - at, from: at }); };
  for (const x of rows) { if (x.from > at) gap(Math.min(x.from, hours.to)); out.push(x); at = Math.max(at, x.from + (x.mins || 30)); } gap(hours.to); return out;
}
/* The first gap that is long enough. Starts on a quarter of an hour, or in the next five minutes if that is all there is. */
const planSpot = (line, mins) => { for (const x of line) if (x.free) for (const step of [15, 5]) { const from = Math.ceil(x.from / step) * step; if (x.from + x.free - from >= mins) return from; } return null; };
/* The day itself and the next four days of work. */
const planWeek = (today = leadToday()) => { const out = [today]; while (out.length < 5) out.push(nextWorkday(out.at(-1))); return out; };

/* ---- What a tap does ---- */
const planDone = (x, node) => (x.kind === "item" ? leadDone(x.id, node) : x.kind === "step" ? finish(x.one, true) : x.kind === "day" ? tickDay(x.plan, x.at, true) : null);
function planOpen(x) { if (x.priv) return privStop(); if (x.kind === "item") return leadItem(x.id); if (x.kind === "meet") return x.cal ? calOpen(x) : x.id ? leadMeeting(x.id) : leadDaySheet(planDate()); if (x.kind === "moment") return planMoment(x.one); return x.kind === "day" ? planEntry(x) : planStep(x.one); }
const planMoment = (m) => openRoom(m);
/* Another thing comes first. The order of the rest stays, and the choice holds for that day. */
async function planOther({ date, pool, main }) { const next = pool[(pool.indexOf(main) + 1) % pool.length], mark = `${date} ${next.key}`; if (lead.demo) { plan1.first = mark; return drawPlanDay(); } const was = data.about.first; data.about.first = mark; drawPlanDay(); if (!(await keepAbout({ first: mark }))) { data.about.first = was; drawPlanDay(); } }
/* Puts a step into the first free time that is long enough. It goes into the plan of the day, which holds three things. A task gets its time on its own sheet. */
async function planFind(x, day1, at = null) {
  const mins = x.mins || 30, from = at ?? planSpot(planLine(day1), mins), { date } = day1; if (from === null) return toast(t("No free time of {time} is left that day.", { time: leadLong(mins) }));
  const clock = Lead.clockText(from), old = dayOf(date), put = (items) => write(() => (old ? db.doc(`days/${date}`).update({ items, closed: null }) : db.doc(`days/${date}`).set({ items, at: Date.now() }))); if (old?.items.length >= 3) return toast(t("The plan of that day holds three things already. Finish one, or add this as a task with +."));
  if (await put([...(old?.items || []), { text: string(x.title, 300), step: x.id, minutes: mins, time: clock, cue: "", done: false }])) toast(t("Planned at {time}.", { time: clock }), () => (old ? put(old.items) : write(() => db.doc(`days/${date}`).delete())));
}
/* One thing in the plan of the day. */
function planEntry({ plan, at }) {
  const d = data.days.find((y) => y.id === plan.id), x = d?.items[at]; if (!x) return; const same = () => { const now = data.days.find((y) => y.id === plan.id); if (now?.items[at]?.text !== x.text) throw { say: w("Something has changed since this was prepared. Look at it once more.") }; return now; };
  leadOpen(planTitle(x.text), (body) => {
    const form = leadForm([["text", t("What will be done?"), "long", { rows: 2, max: 300 }], ["time", t("From"), "time", { why: t("Leave it empty if the time doesn't matter.") }], ["to", t("To"), "time"], ["minutes", t("Minutes"), "mins"], ["cue", t("When will you begin?"), "text", { max: 300, hint: t("When I have had my coffee, I will open the file") }]], { text: x.text, time: x.time || "", minutes: x.minutes, cue: x.cue || "" }, { go: t("Save"), second: leadButton(t("Done"), () => { leadClose(true); tickDay(same(), at, true); }), run: async (v) => {
      if (!v.text.trim()) throw { say: w("Something is missing here."), field: "text" }; if (v.minutes !== null && !between(v.minutes, 5, 480)) throw { say: w("Between 5 and 480 minutes."), field: "minutes" };
      if (!(await changeDay(d, { items: same().items.map((y, i) => (i === at ? { ...y, text: v.text.trim(), time: v.time || null, minutes: v.minutes, cue: v.cue.trim() } : y)) }))) throw { say: w("That didn't save. Try again.") }; } }); hourPair({ from: form.boxes.time.box, to: form.boxes.to.box, mins: form.boxes.minutes.box }); body.append(form);
    body.append(leadButton(t("Take it out of the plan"), async () => { const { id, ...was } = same(), items = was.items.filter((_, i) => i !== at); if (await write(() => (items.length ? db.doc(`days/${id}`).update({ items }) : db.doc(`days/${id}`).delete()))) { leadClose(true); toast(t("Taken out: {title}", { title: planTitle(x.text) }), () => write(() => db.doc(`days/${id}`).set(was))); } }, "link"));
  });
}
/* A step with all its words: begin it, finish it, or give it another day. The rest is under More. */
function planStep(step) {
  leadOpen(planTitle(step.text), (body) => {
    const x = { kind: "step", key: `step:${step.id}`, id: step.id, title: step.text, due: step.due, one: step }, form = el("form", "add"), box = form.appendChild(el("input")), go = form.appendChild(el("button", "", t("Move it"))), move = (due) => write(() => db.doc(`steps/${step.id}`).update({ due })); box.type = "date"; box.value = step.due > leadToday() ? step.due : Lead.plus(leadToday(), 1); box.min = leadToday(); box.setAttribute("aria-label", t("New day: {name}", { name: planTitle(step.text) })); form.hidden = true;
    form.onsubmit = async (event) => { event.preventDefault(); if (!isDay(box.value) || box.value < leadToday()) return toast(t("Choose a later day.")); if (await move(box.value)) { leadClose(true); toast(t("Moved to {day}.", { day: leadDay(box.value) }), () => move(step.due || null)); } }; const row = el("div", "row"), other = leadButton(t("Another day"), () => { form.hidden = !form.hidden; other.setAttribute("aria-expanded", String(!form.hidden)); if (!form.hidden) box.focus(); }); other.setAttribute("aria-expanded", "false"); row.append(leadButton(t("Start"), () => startOn(x), "main"), leadButton(t("Done"), () => { leadClose(true); finish(step, true); }), other);
    const day1 = dayHolds(planDate()), now = day1.rows.find((y) => y.key === x.key && y.from === undefined), fold = el("details", "lead-more"), more = el("div", "row"), door = roomDoor("step", step, step.text); fold.append(el("summary", "", t("More")), more); if (door?.dataset.likely === "true") more.append(leadButton(t("One small first step"), () => startOn(x, true))); else if (door) { door.textContent = t("Get ready for a talk about this"); more.append(door); } if (now && planSpot(planLine(day1), 5) !== null) more.append(leadButton(t("Find a time"), async () => { await planFind(now, day1); leadClose(true); })); more.append(leadButton(t("Hand over"), () => slipGive(x, (run) => run())), leadButton(t("Let it go"), async () => { if (await slipDrop(x, drawToday)) leadClose(true); }));
    body.append(...(planTitle(step.text) === step.text ? [] : [el("p", "lead-text", step.text)]), ...(step.when ? [el("p", "soft", t("When: {when}", { when: step.when }))] : []), el("p", step.due < day() ? "late" : "soft", dueText(step.due) || t("No day yet")), ...(door?.dataset.likely === "true" ? [el("p", "soft", t("Start helps you get ready for this talk."))] : []), row, form, fold);
  });
}

/* ---- Drawing ---- */
const PLAN_LONG = 120; // so much of a title stands in the list; on top it is more
/* A length nobody gave and a reason that says nothing are left out. */
const PLAN_DULL = [w("no priority or date is known"), w("comes next in your order")];
const planTick = (x, id) => { const b = leadButton("", (n) => planDone(x, n), "tick"); b.setAttribute("aria-label", t("Done: {title}", { title: x.title })); b.dataset.keep = `d${x.key}${x.session || ""}`; if (id) b.id = id; return b; };
const planName = (x) => { const b = leadButton(planTitle(x.title, PLAN_LONG), () => planOpen(x), "plan-name"); b.dataset.keep = `t${x.key}${x.session || ""}`; if (x.title !== b.textContent) b.setAttribute("aria-label", x.title); return b; };
const planSize = (x) => (x.mins && !x.guess ? leadLong(x.mins) : ""), planWhy = (x) => { const why = (x.why || []).filter(([text]) => !PLAN_DULL.includes(text)); return why.length ? t("Why: {why}", { why: why.slice(0, 3).map(leadSay).join(", ") }) : ""; };
/* What stands under a title. */
const planSub = (x) => [x.one?.due && x.kind === "item" && x.one.due < leadToday() ? t("was due {day}", { day: leadDay(x.one.due) }) : "", planSize(x), x.kind === "meet" ? (x.cal?.all ? t("all day") : t("meeting")) : x.kind === "moment" ? t("big moment") : x.kind === "item" ? subOf(x) || leadState().projects[x.one.project]?.name : "", x.kind === "step" ? dueText(x.one.due) : "", x.kind === "day" ? x.one.cue : ""].filter(Boolean).join(" · ");
const dayName = (date, options = { weekday: "long" }) => (date === leadToday() ? t("Today") : nice(date, options));
function planBlock(x, main) {
  const box = el("div", `bl${x.kind === "meet" ? " mt" : x === main || x.key === main?.key ? " top" : ""}`), text = box.appendChild(el("div")); text.append(planName(x), el("small", "", planSub(x))); if (!["meet", "moment"].includes(x.kind)) box.append(planTick(x, x.kind === "day" ? `day-${x.plan.id}-${x.at}` : "")); return box;
}
const planIcon = (id) => { const svg = document.createElementNS(SVG, "svg"); shape(svg, "use", { href: `#${id}` }); svg.setAttribute("aria-hidden", "true"); return svg; };
function planRow(x, first, today, day1) {
  const li = el("li", "ev"), at = el("time", "", x.free && first && today && planClock() >= x.from ? t("Now") : Lead.clockText(x.from)); li.append(at); if (!x.free) return li; const from = Math.ceil(x.from / 5) * 5, b = li.appendChild(leadButton("", () => hourOpen({ date: planDate(), from }), "free")); b.append(planIcon("i-add"), el("span", "", t("{time} free", { time: leadLong(x.free) }))); b.dataset.keep = `f${x.from}`; b.setAttribute("aria-label", t("{time} free from {from}. Add something here", { time: leadLong(x.free), from: Lead.clockText(from) })); if (first && today && day1) calFits(li, x, day1); return li;
}
function planTodo(x, more) { const li = el("li", "todo"), text = el("div"); li.dataset.kind = x.kind; text.append(planName(x), el("small", "", more ?? planSub(x))); if (more === undefined && planWhy(x)) li.title = planWhy(x); if (!["meet", "moment"].includes(x.kind)) li.append(planTick(x, x.kind === "day" && more === undefined ? `day-${x.plan.id}-${x.at}` : "")); li.append(text); return li; }
/* All of what comes up in the next three weeks, but for the day that is shown. */
function planNext({ s, today, rank, own }, shown) {
  const end = Lead.plus(today, 21), inside = (d) => d > today && d !== shown && d <= end, out = []; for (const x of rank) { const on = [...(x.item.sessions || []).filter((y) => !y.done && y.date >= today).map((y) => y.date), ...Object.keys(s.pins).filter((d) => d > today && s.pins[d].includes(x.item.id)), s.snooze[x.item.id], x.due > today && x.due].filter(isDay).sort()[0]; if (inside(on)) out.push({ kind: "item", key: `item:${x.item.id}`, id: x.item.id, title: x.item.title, one: x.item, date: on, mins: Lead.need(s, x.item).mins, guess: !Lead.need(s, x.item).sure }); }
  if (own) { for (const x of openSteps()) if (inside(x.due)) out.push({ kind: "step", key: `step:${x.id}`, id: x.id, title: x.text, one: x, date: x.due }); for (const m of openMoments()) if (inside(m.date)) out.push({ kind: "moment", key: `moment:${m.id}`, id: m.id, title: m.what, one: m, date: m.date }); for (const d of data.days) if (inside(d.id) && !d.closed) d.items.forEach((x, i) => { if (!x.done && !privLine(x) && !out.some((y) => y.id && y.id === x.step)) out.push({ kind: "day", key: `day:${x.text}`, id: x.step, at: i, plan: d, title: x.text, one: x, date: d.id, mins: x.minutes }); }); }
  for (const x of Object.values(s.meetings)) if (Lead.live(x) && inside(x.date)) out.push({ kind: "meet", key: `meet:${x.id}`, id: x.id, title: x.title, date: x.date }); return out.sort((a, b) => a.date.localeCompare(b.date));
}
const planBig = (text) => text[0].toUpperCase() + text.slice(1);

/* What stands under the one thing: what presses, how long it takes, and how long nothing comes in between. Short sentences, and none that says nothing. */
function planSays(main, { date, today, day1, line, when = "" }) {
  const due = main.one?.due || main.due, step = main.kind === "item" ? main.one.state === "doing" && main.one.next : plan1.begun?.key === main.key && plan1.begun.step, now = planClock(), busy = date === today && day1.meets.find((x) => x.from !== undefined && x.from <= now && x.from + (x.mins || 30) > now), next = date === today && !busy && line.find((x) => !x.free && x.from > now && x.key !== main.key), out = [];
  if (step) out.push(t("First step: {what}", { what: step })); else if (main.kind === "moment") out.push(date === today ? t("Your big moment today.") : t("Your big moment that day.")); else if (isDay(due) && due < today) out.push(t("Was due {day}.", { day: leadDay(due) })); else if (due === today) out.push(t("Due today.")); else if (main.idea) out.push(isDay(due) ? t("Due {day}.", { day: nice(due, { weekday: "long", day: "numeric", month: "long" }) }) : t("Nothing is fixed for today, so this could come next.")); else if (main.one?.cue) out.push(main.one.cue); else if (planWhy(main)) out.push(`${planWhy(main)}.`);
  if (main.kind !== "moment" && planSize(main) && !step && !when) out.push(t("Takes {time}.", { time: planSize(main) })); if (busy) out.push(t("{what} until {when}.", { what: planTitle(busy.title, 40), when: Lead.clockText(busy.from + (busy.mins || 30)) })); else if (next && !when) out.push(t("You are free until {when}.", { when: Lead.clockText(next.from) })); if (!step && startDoor(main)) out.push(t("Start helps you get ready for this talk.")); return out.join(" ");
}
function drawPlanDay() {
  const base = planBase(), date = planDate(), day0 = dayHolds(date, base), offer = readyNow(base, date, day0), day1 = offer ? readyShown(offer.day1, offer) : day0, { main, rows } = day0, today = date === base.today, next = planNext(base, date).filter((x) => x.key !== main?.key && !rows.some((y) => y.key === x.key)), line = planLine(day1, base.today), keep = (b, id) => { b.id = id; b.dataset.keep = id; return b; };
  $("date").textContent = nice(date, { weekday: "long", day: "numeric", month: "long" }); $("day-back").hidden = today;
  deskPlace(); const view = vNow(), flat = vTop(view), week = pgWeek() && page1.monday && !week1.on ? (week1.plan = null) : wkNow(base); ryLine(base, view); lifeChips(base, day0); drawAskDay(base);
  partFrame(partsOn()); if (partsOn()) { for (const id of ["line", "loose", "done-list"]) $(id).replaceChildren(); $("view-box").replaceChildren(); if (pgWeek()) pgDrawWeek(base); else { const was = page1.past && dayHolds(page1.past, base); drawParts(was ? { base, day0: was, day1: was, offer: null } : { base, day0, day1, offer }); } drawBacklog(base); drawAskOne(base); drawCalendar(base); $("today").classList.toggle("is-offer", Boolean(offer)); drawFront(); drawDayGo(base, day0); return partMore(); } // the day in parts (parts.js)
  /* The one thing, or the name of a view that has it elsewhere. */
  leadKeep($("main-box"), () => {
    if (week) return wkHead(week); if (flat) return vHead(view, base); if (offer) return readyHead(offer);
    if (main) {
      const h = el("h1", main.title.length > 70 ? "is-long" : ""), open = h.appendChild(keep(leadButton(planTitle(main.title, 200), () => planOpen(main)), "main-name")), row = el("div", "row"), begun = main.kind === "item" ? main.one.state === "doing" : plan1.begun?.key === main.key, when = deskWhen(main, today), says = planSays(main, { date, today: base.today, day1, line, when }); if (open.textContent !== main.title) open.setAttribute("aria-label", main.title);
      row.append(keep(leadButton(begun ? t("Go on") : t("Start"), () => startOn(main), "main"), "main-start")); if (main.kind !== "moment") row.append(keep(leadButton(t("Done"), (b) => planDone(main, b), "link"), "main-done")); if (day1.pool.length > 1) row.append(keep(leadButton(t("Not now"), () => planOther(day1), "link"), "main-other")); return [when && el("p", "main-when", when), h, says && el("p", "main-sub", says), row];
    }
    const row = el("div", "row"), gone = today && (day1.closed.length || day1.plan?.closed || weekDone(base.today, base.today).length); row.append(keep(leadButton(t("Add something"), () => openBox({ date }), "main"), "main-add"));
    return [el("h1", "", gone ? t("Nothing left for today") : today ? t("Nothing is planned for today") : t("{day} is clear", { day: dayName(date) })), el("p", "main-sub", today && calNext(day1) ? calNext(day1) : next[0] ? t("Next, {day}: {what}", { day: leadDay(next[0].date), what: planTitle(next[0].title, 60) }) : t("Nothing is coming up.")), row];
  });
  /* The week, for the layouts that have it on top. */
  const strip = !$("strip").hidden; leadKeep($("strip"), () => (strip ? planWeek(base.today) : []).map((d) => { const one = d === date ? day1 : dayHolds(d, base), n = one.rows.length, m = one.meets.filter((x) => x.from !== undefined).length, b = leadButton("", () => planTo(d)), text = n ? t("{n} to do", { n }) : m === 1 ? t("1 meeting") : m ? t("{n} meetings", { n: m }) : t("Clear"); b.dataset.keep = `w${d}`; b.dataset.day = d; b.setAttribute("aria-pressed", String(d === date)); b.setAttribute("aria-label", `${dayName(d, { weekday: "long", day: "numeric", month: "long" })}, ${text}`); b.append(el("span", "", nice(d, { weekday: "short" })), el("b", "", String(Number(d.slice(8)))), el("small", "", text)); return b; }));
  if (vPlain(view)) { $("view-box").replaceChildren(); drawPlanList({ base, date, day1, today, line }); drawPlanDone(base, day0, today); } else { for (const id of ["line", "loose", "done-list"]) $(id).replaceChildren(); drawView(view, base, new Set(main && !flat ? [main.key] : [])); drawAskOne(base); drawCalendar(base); }
  $("today").classList.toggle("is-offer", Boolean(offer || week)); if (offer && vPlain(view)) $("desk-sum").textContent = $("date-sum").textContent = t("Not planned yet"); drawFront(); drawDayGo(base, day0);
}
/* Another day, on the page of the day or in the layout that is open. */
function planTo(date) { page1.past = date && date < leadToday() ? date : ""; plan1.date = date; plan1.all = false; desk1.at = null; delete plan1.open; if (date) delete fit1.at.today; drawPlanDay(); $("today").scrollTop = 0; }
/* The day itself: what has no time yet, then the hours. */
function drawPlanList({ base, date, day1, today, line }) {
  const { main, rows, hours, meets } = day1, wide = deskWide(), loose = [...meets, ...day1.list].filter((x) => x.from === undefined && x !== main), work = rows.reduce((n, x) => n + ((!x.guess && x.mins) || 0), 0); $("day-name").textContent = today ? t("Today") : dayName(date); $("line-sum").textContent = work ? t("{time} of work", { time: leadLong(work) }) : ""; $("line-box").hidden = false;
  drawHours({ base, date, day1, today, line }); drawDeskTop(base, date, day1); if (wide) drawWeekBars(base, date);
  $("day-meet").hidden = !base.ready || hours.off; $("day-meet").onclick = () => snapOpen(date);
  const shown = plan1.all || fitOn() ? loose : loose.slice(0, BACK.few); $("loose-box").hidden = !loose.length; $("loose").dataset.most = wide ? 4 : 3; const free = line.filter((x) => x.free); leadKeep($("loose"), () => shown.map((x) => { const li = planTodo(x); deskDrag(li, x); deskSlot(li, x, date, free); return li; })); $("loose-none").hidden = true;
  $("loose-more").hidden = fitOn() || loose.length <= BACK.few; $("loose-more").textContent = plan1.all ? t("Show fewer") : t("Show {n} more", { n: loose.length - BACK.few }); $("loose-more").onclick = () => { plan1.all = !plan1.all; drawPlanDay(); };
  drawBacklog(base); drawAskOne(base); drawCalendar(base);
}
/* What is done today. */
function drawPlanDone(base, day1, today) {
  const ended = day1.closed, others = today ? weekDone(base.today, base.today).filter((x) => !ended.some((y) => bare(y.title) === bare(x))) : []; $("done-box").hidden = !ended.length && !others.length; $("done-name").textContent = String(ended.length + others.length);
  leadKeep($("done-list"), () => [...ended.map((x) => { const li = el("li", "todo"), b = leadButton("", () => tickDay(x.plan, x.at, false), "tick"); b.id = `day-${x.plan.id}-${x.at}`; b.dataset.keep = `u${x.key}`; b.setAttribute("aria-pressed", "true"); b.setAttribute("aria-label", t("Not done yet: {title}", { title: x.title })); li.append(b, el("div", "done", planTitle(x.title))); return li; }), ...others.map((x) => { const back = planBack(x, base), li = el("li", back ? "todo" : "todo is-text"); if (back) { const b = leadButton("", back, "tick"); b.dataset.keep = `u${bare(x)}`; b.setAttribute("aria-pressed", "true"); b.setAttribute("aria-label", t("Open again: {title}", { title: x })); li.append(b); } li.append(el("div", "done", planTitle(x))); return li; })]);
}
/* How something that was ticked off by mistake is opened again from here, or null for what can't be, such as a training. It goes back to where it stood,
   and in a long list it stands first, so that it can be seen. */
function planBack(title, { s, ctx, today }) {
  const same = (x) => bare(x) === bare(title), x = ctx && Object.values(s.items).find((y) => y.state === "done" && Lead.isMine(y) && y.doneDay === today && same(y.title)), step = !lead.demo && data.steps.find((y) => y.done && y.doneAt === today && same(y.text));
  if (x) return async (b) => { if (await leadTry(b, { op: "reopen", id: x.id }, { said: t("Open again: {title}", { title: x.title }) })) { lead.back = { id: x.id, rev: leadState().items[x.id]?.rev }; drawPlanDay(); } };
  return step ? async () => { if (await finish(step, false)) toast(t("Open again: {title}", { title: step.text })); } : null;
}
/* What the day itself asks for: a plan in the morning, a close in the evening, a look back at the end of the week. */
function drawDayAsk() {
  const move = lead.demo || planDate() !== leadToday() ? null : (vNow().id === "week" ? wkAsk() || readyAsk() : readyAsk() || wkAsk()) || realFirst(dayMove()) || pgAsk(), box = $("day-ask"); box.hidden = !move; if (move) { $("day-ask-name").textContent = move.title; $("day-ask-text").textContent = move.text; $("day-ask-text").className = move.keep ? "ask-what" : ""; $("day-ask-go").textContent = move.button; $("day-ask-go").onclick = move.run; $("day-ask-not").textContent = move.second[0]; $("day-ask-not").onclick = move.second[1]; } return move;
}
