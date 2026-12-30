"use strict";
/* The ready week. The Week page lays out today and the next four days of work from what stands in the backlog: what is due first, then what comes first, around meetings, habits, lunch
   and what has a time already. No day gets more than fits, long tasks come in blocks on several days, and what finds no place before it is due is named. It is only an offer until one tap
   uses it, and one more tap takes all of it back. When something has slipped, or a meeting stands where a task was, the days that are left are put in order again.
   Due dates and owners are never touched, and Claude isn't asked, so it costs nothing. */
const WEEK = { most: 5, past: 14, blocks: 3 };
/* off: tests that look at other parts don't get the offer by itself. on: an offer is open. mode: plan, or fix for the days that are left. to: what the person chose for a task, a day or "out". */
const week1 = { off: false, on: false, mode: "", to: {}, plan: null };
const wkClear = () => Object.assign(week1, { on: false, mode: "", to: {}, plan: null });
/* The Monday of the week that is planned: at a weekend it is the next one. */
const wkMonday = (base) => Lead.monday(Lead.dayOf(base.s, base.today, base.ctx).off ? nextWorkday(base.today) : base.today);
const wkOpenOnes = (base) => Object.values(base.s.items).filter((x) => Lead.isLeaf(base.s, x) && Lead.isMine(x) && !["waiting", "blocked"].includes(x.state));

/* ---- What slipped ---- */
/* Times that no longer hold: they have passed and the task is still open, a meeting stands there now, or the day is off. Several times of one task are one entry. */
function wkSlip(base) {
  const { s, today, ctx } = base, now = planClock(), out = [], days = {}, dayAt = (d) => (days[d] ||= Lead.dayOf(s, d, ctx)); if (!base.ready) return out;
  for (const x of wkOpenOnes(base)) {
    const gone = [], held = []; for (const y of x.sessions || []) {
      if (y.done || y.date < Lead.plus(today, -WEEK.past)) continue; const end = y.from + y.mins; if (y.date < today || (y.date === today && end <= now - 10)) { if (y.date < today || x.state !== "doing") gone.push({ ...y, why: "past" }); continue; }
      if (y.date === today && y.from <= now) continue; const d = dayAt(y.date); if (d.off && partLife({ kind: "item", one: x })) held.push(y); /* something personal belongs on a day off */ else if (d.off) gone.push({ ...y, why: "off" }); else if (d.busy.some(([a, b]) => a < end && b > y.from)) gone.push({ ...y, why: "meeting" }); else held.push(y);
    }
    if (!gone.length) continue; const need = readyLength(s, x), left = need.mins - held.reduce((n, y) => n + y.mins, 0), mins = Math.min(gone.reduce((n, y) => n + y.mins, 0), need.sure ? left : Infinity); if (mins >= 5) out.push({ item: x, mins, gone }); // the rest of a long task may have its time already
  } return out;
}

/* ---- The days ---- */
/* One day with what is free on it. rows: what this plan puts there. */
function wkDay(base, s, date) {
  const day1 = dayHolds(date, { ...base, s }), { hours } = day1, own = day1.list.filter((x) => ["day", "step"].includes(x.kind)).slice(0, 3), habits = readyHabits(base, date); let open = hours.free.map((x) => [...x]);
  for (const [from, mins] of [...own.filter((x) => x.from !== undefined).map((x) => [x.from, x.mins || 30]), ...habits.map((h) => [planMinutes(h.at), h.mins || 10])]) open = readyCut(open, from, from + mins); const lunch = readyLunch(hours, open, habits); if (lunch !== undefined) open = readyCut(open, lunch, lunch + 30); const mine = own.reduce((n, x) => n + (x.mins || 30), 0);
  return { date, off: hours.off, open, all: hours.left - mine, soft: Math.floor(hours.room * (base.own ? realFill() : READY.fill)) - hours.used - mine, had: hours.sessions.length + own.length, rows: [] };
}
const wkRest = (base) => (base.own ? realRest() : READY.rest), wkUsed = (f) => f.rows.reduce((n, x) => n + x.mins, 0), wkFree = (base, f) => f.rows.reduce((gaps, x) => readyCut(gaps, x.from, x.from + Math.max(READY.slot, x.mins + (x.mins >= 60 ? wkRest(base) : 0))), f.open);
/* Puts so many minutes of a task on a day, if they fit. hard: it has to be, so the room to breathe may go. */
function wkPut(base, f, x, mins, hard, more = {}) {
  const used = wkUsed(f); if (f.off || mins > f.all - used || (!hard && (mins > f.soft - used || f.had + f.rows.length >= WEEK.most))) return false; const from = readySpot(base, wkFree(base, f), mins, hard); if (from === null) return false; f.rows.push({ ...x, ...more, date: f.date, from, mins, offer: true }); return true;
}

/* ---- What is to be planned ---- */
/* Every open task that still needs time, in the order of what comes first. only: the one day it belongs to. begin, last: from when and until when it can be done. must: it belongs into these days. */
function wkJobs(base, days) {
  const { s, today, rank } = base, end = days.at(-1), out = [], known = new Set(rank.map((x) => x.item.id)), later = wkOpenOnes(base).filter((x) => !known.has(x.id) && Lead.waitsFor(s, x).length).sort((a, b) => (Lead.dueOf(s, a) || "9999").localeCompare(Lead.dueOf(s, b) || "9999")).map((item) => ({ item, due: Lead.dueOf(s, item), why: [], key: [1], waits: true })), note = vPad().draft, draft = base.own && days.includes(note?.date) ? note : null;
  for (const x of [...rank, ...later]) {
    const one = x.item, key = `item:${one.id}`, to = week1.to[key]; if (to === "out") continue; const size = readyLength(s, one), had = Lead.bookedOn(one, today), mins = size.mins - had; if (had && (size.mins <= READY.long || mins < READY.least)) continue;
    const pin = Object.keys(s.pins).filter((d) => d >= today && s.pins[d].includes(one.id)).sort()[0], snooze = x.key[0] === 0 ? "" : s.snooze[one.id] || "", due = x.due || "", long = mins > READY.long, soon = Boolean(due) && due <= end; if (!to && ((pin && pin > end) || (snooze > end && !soon) || (one.life && !pin && !soon) || (privOn() && privKeep(one)))) continue;
    const day1 = to || (pin && days.includes(pin) ? pin : ""), first = to ? "" : draft?.ids?.includes(one.id) ? draft.date : ""; out.push({ kind: "item", key, id: one.id, title: one.title, one, due, why: x.why, mins, whole: size.mins, sure: size.sure, learned: size.learned, at: first ? out.length - 1000 : out.length, first, only: long ? "" : day1, begin: long && day1 ? day1 : snooze > today && !to ? snooze : today, last: soon && due >= today && !to ? due : "", must: Boolean(day1 || soon), set: Boolean(day1), waits: x.waits ? Lead.waitsFor(s, one) : null });
  } return out.sort((a, b) => a.at - b.at);
}
/* A long task comes in blocks. What would be left of it goes into the last one. */
function wkParts(mins, must) { if (mins <= READY.long) return [mins]; const out = []; let left = mins; while (left > 0) { const n = left < READY.block + READY.least ? left : READY.block; out.push(n); left -= n; } return must ? out : out.slice(0, WEEK.blocks); }

/* ---- The plan ---- */
/* Where everything would stand. Nothing is changed here, and the same week at the same time gives the same plan. */
function wkPlan(base, fix = false) {
  const plan = { fix, days: [], rows: [], left: [], rest: 0, drop: [], moved: new Set(), rev: base.s.rev, slip: [] }; if (!base.ready) return plan; const dates = planWeek(base.today), { today } = base, now = planClock(), end = dates.at(-1), again = [], ends = {};
  /* When something slipped, all that isn't fixed may move, but it stays where it is as long as it can. */
  const slip = fix ? wkSlip(base) : [], loose = fix ? wkOpenOnes(base).flatMap((x) => (x.sessions || []).filter((y) => !y.done && !y.fixed && dates.includes(y.date) && (y.date > today || y.from > now) && !slip.some((z) => z.item.id === x.id && z.gone.some((g) => g.id === y.id))).map((y) => ({ x, y }))) : [];
  const s = readyWithout(base.s, [...slip.flatMap(({ item, gone }) => gone.map((y) => ({ id: item.id, session: y.id }))), ...loose.map(({ x, y }) => ({ id: x.id, session: y.id }))]), days = dates.map((d) => wkDay(base, s, d)), at = (d) => days.find((f) => f.date === d), place = new Map(base.rank.map((x, i) => [x.item.id, i])), why = (id) => base.rank[place.get(id)]?.why, bound = (x, date) => { const due = Lead.dueOf(base.s, x); return (due && due <= end) || Lead.isCritical(base.s, x) || (base.s.pins[date] || []).includes(x.id); };
  for (const { x, y } of loose) at(y.date).rows.push({ kind: "item", key: `item:${x.id}`, id: x.id, title: x.title, one: x, due: Lead.dueOf(base.s, x), why: why(x.id), date: y.date, from: y.from, mins: y.mins, sure: true, session: y.id, was: { date: y.date, from: y.from, mins: y.mins }, at: place.get(x.id) ?? 999, must: Boolean(bound(x, y.date)) });
  const allowed = (x) => { if (x.only) return days.filter((f) => f.date === x.only); const ok = days.filter((f) => f.date >= x.begin && (!x.last || f.date <= x.last) && !f.off); return x.first ? [...ok.filter((f) => f.date === x.first), ...ok.filter((f) => f.date !== x.first)] : ok; };
  /* Something less important makes room for what has to be done in these days. It gets another place afterwards. */
  const room = (x, f, mins, more) => { const was = [...f.rows], out = was.filter((y) => !y.must && y.key !== x.key && !held.has(y.id)).sort((a, b) => b.at - a.at); for (let i = 0; i < out.length; i++) { f.rows = f.rows.filter((y) => y !== out[i]); if (wkPut(base, f, x, mins, true, more)) { again.push(...out.slice(0, i + 1)); return true; } } f.rows = was; return false; };
  const put = (x, mins, more, only = allowed(x)) => {
    const fresh = only.filter((f) => !f.rows.some((y) => y.key === x.key)); const rush = fix && x.due && x.due <= today; if ((!rush && fresh.some((f) => wkPut(base, f, x, mins, false, more))) || (fix && fresh.some((f) => wkPut(base, f, x, mins, true, more)))) return 0; if (!x.must) return mins; if (only.some((f) => wkPut(base, f, x, mins, false, more)) || only.some((f) => wkPut(base, f, x, mins, true, more)) || only.some((f) => room(x, f, mins, more))) return 0;
    /* In pieces, if no free time is long enough. */
    let open = mins; for (const f of only) for (let i = 0; i < 3 && open >= READY.least; i++) { const big = wkFree(base, f).map(([a, b]) => { const from = Math.ceil(a / 15) * 15; return b - from; }).sort((a, b) => b - a)[0] || 0, n = Math.floor(Math.min(open, big, f.all - wkUsed(f)) / 15) * 15; if (n < READY.least || !wkPut(base, f, x, n, true, { ...more, of: x.whole })) break; open -= n; } return open;
  };
  let held = new Set(); // what something else waits for keeps its day
  const miss = (x, n, say) => plan.left.push({ ...x, miss: n, part: plan.done?.has(x.key), say }), done = (plan.done = new Set());
  if (fix) {
    for (const { item, mins, gone } of slip.sort((a, b) => (place.get(a.item.id) ?? 999) - (place.get(b.item.id) ?? 999))) { const key = `item:${item.id}`, to = week1.to[key], due = Lead.dueOf(base.s, item), old = gone[0]; gone.forEach((y) => plan.drop.push({ id: item.id, session: y.id })); const x = { kind: "item", key, id: item.id, title: item.title, one: item, due, why: why(item.id), mins, whole: mins, sure: true, session: old.id, slip: old.why, was: { date: old.date, from: old.from, mins: old.mins }, at: place.get(item.id) ?? 999, only: to && to !== "out" ? to : "", begin: today, last: due && due >= today && due <= end && !to ? due : "", must: Boolean(to || bound(item, old.date)) }; plan.slip.push(x); if (to === "out") continue; wkParts(mins, true).forEach((n, i, l) => { const no = put(x, n, { ...(l.length > 1 && { of: mins }), ...(i && { session: "" }) }); if (no < n) done.add(key); if (no >= 5) miss(x, no); }); }
  } else {
    let queue = wkJobs(base, dates), moved = true; held = new Set(queue.flatMap((x) => x.waits || [])); const later = (x) => { const e = x.waits?.map((id) => ends[id]).sort().at(-1); return e ? { ...x, begin: Lead.plus(e, 1) > x.begin ? Lead.plus(e, 1) : x.begin } : x; }; // what waits for something comes on a day after it
    for (const x of wkOpenOnes(base)) { const l = (x.sessions || []).filter((y) => !y.done && y.date >= today).map((y) => y.date).sort(); if (l.length && Lead.bookedOn(x, today) >= readyLength(base.s, x).mins - 5) ends[x.id] = l.at(-1); }
    while (queue.length && moved) { moved = false; const next = []; for (const one of queue) { if (one.waits?.some((id) => !ends[id])) { next.push(one); continue; } moved = true; const x = later(one), parts = wkParts(x.mins, x.must); let no = 0, got = 0; for (const n of parts) { const m = put(x, n, x.whole > n ? { of: x.whole } : {}); no += m; got += n - m; if (m && !x.must) break; } if (got) done.add(x.key); if (no >= 5 && x.must) miss(x, no); else if (!got) plan.rest++; if (got && no < 5) ends[x.id] = days.flatMap((f) => f.rows.filter((y) => y.key === x.key).map(() => f.date)).at(-1); } queue = next; }
    for (const x of queue) if (x.must) miss(x, x.mins, "waits"); else plan.rest++;
  }
  /* Who made room comes back on another day, if there is one. */
  for (const x of again.sort((a, b) => a.at - b.at)) { const { date, from, ...one } = x, only = days.filter((f) => f.date >= (one.begin || today)); if (only.some((f) => wkPut(base, f, one, one.mins, false)) || (fix && only.some((f) => wkPut(base, f, one, one.mins, true)))) continue; if (one.was) { plan.drop.push({ id: one.id, session: one.session }); miss({ ...one, must: false }, one.mins, "room"); } else if (!days.some((f) => f.rows.some((y) => y.key === one.key))) plan.rest++; }
  plan.days = days; const all = days.flatMap((f) => f.rows), stays = (x) => fix && x.was && !x.slip && x.date === x.was.date && x.from === x.was.from; plan.rows = all.filter((x) => !stays(x)).sort((a, b) => a.date.localeCompare(b.date) || a.from - b.from); for (const x of plan.rows) { if (x.was && !x.slip) plan.drop.push({ id: x.id, session: x.session }); x.say = wkWhy(x); } plan.moved = new Set(plan.drop.map((x) => x.session)); return plan;
}
/* What says nothing in a list of a whole week is left out. */
const WK_DULL = ["next in your backlog", "a short one"], wkName = (d) => (Lead.gap(leadToday(), d) > 1 && Lead.gap(leadToday(), d) < 7 ? nice(d, { weekday: "long" }) : leadDay(d));
/* Why it stands there. After a slip: where it stood before. */
function wkWhy(x) { if (x.was) return x.was.date === x.date ? t("was at {time}", { time: Lead.clockText(x.was.from) }) : t("was planned for {day}", { day: wkName(x.was.date) }); if (x.due && x.due >= leadToday() && x.due !== x.date && Lead.gap(leadToday(), x.due) <= 14) return t("due {day}", { day: wkName(x.due) }); const why = readyWhy(x, x.date); return WK_DULL.some((y) => t(y) === why) ? "" : why; }
/* Why something finds no place, in a few words. */
const wkMiss = (x) => (x.say === "waits" ? t("waits for something that isn't finished") : x.say === "room" ? t("made room for something that is due") : x.only ? t("no room on {day}", { day: wkName(x.only) }) : x.due && x.due < leadToday() ? t("was due {day}", { day: leadDay(x.due) }) : x.due ? t("due {day}", { day: wkName(x.due) }) : t("no room in these days"));

/* ---- When it is offered ---- */
/* By itself once a week, the first time the Week page is opened in it, if there are at least two tasks to lay out. Otherwise with a tap on "Plan my week". */
const wkDue = (base) => Boolean(!week1.off && base.own && base.ready && loaded && vPad().week?.from !== wkMonday(base) && !realNeeds(base));
function wkNow(base) {
  week1.plan = null; if (!base.ready || vNow().id !== "week") return null; const auto = !week1.on && wkDue(base) && !wkSlip(base).length; if (!week1.on && !auto) return null; const plan = wkPlan(base, week1.mode === "fix"), n = new Set(plan.rows.map((x) => x.key)).size;
  if (auto && n < 2) return null; if (!n && !plan.left.length && !plan.drop.length && !Object.keys(week1.to).length) { wkClear(); return null; } if (auto) Object.assign(week1, { on: true, mode: "plan" }); return (week1.plan = plan);
}
/* Asked for with a tap, from anywhere. */
function wkOpen(mode = "plan") {
  if (!workReady()) return toast(t("Your notes haven't loaded yet. Try again in a moment.")); wkClear(); const base = planBase(), plan = wkPlan(base, mode === "fix");
  if (mode === "fix" && !plan.drop.length) return toast(t("Nothing to fix: what is planned still fits.")); if (!plan.rows.length && !plan.left.length && !plan.drop.length) { if (vNow().id !== "week" || tab !== "today") planTab("week"); return toast(wkOpenOnes(base).length ? t("Nothing is left to plan: everything has its time.") : t("There is nothing to plan yet. Add something first.")); }
  readyClear(); Object.assign(week1, { on: true, mode }); planTab("week"); drawPlanDay(); $("week-use")?.focus({ preventScroll: true });
}
/* The card that says that something slipped. On the page of the day it names only what today's own card doesn't (ready.js). */
const wkMark = (list) => fingerprint(list.flatMap((x) => x.gone.map((y) => `${y.id}${y.date}${y.from}`)).sort());
function wkAsk(base = planBase()) {
  if (!base.ready || !base.own || week1.plan || ready1.plan) return null; const all = wkSlip(base), list = vNow().id === "week" ? all : all.filter((x) => x.gone.some((y) => y.date !== base.today)); if (!list.length || vPad().week?.no === wkMark(all)) return null; const { item, gone: [y] } = list[0], what = planTitle(item.title, 60), day1 = leadDay(y.date);
  return { title: t("Your week has moved on"), text: list.length > 1 ? t("{n} tasks need another time.", { n: list.length }) : y.why === "past" ? t("\"{what}\" was planned for {day} and is still open.", { what, day: y.date === base.today ? Lead.clockText(y.from) : day1 }) : y.why === "off" ? t("\"{what}\" is planned for {day}, and that is a day off now.", { what, day: day1 }) : t("A meeting stands where \"{what}\" was planned, {day} at {time}.", { what, day: day1, time: Lead.clockText(y.from) }), button: t("Fix my week"), run: () => wkOpen("fix"), second: [t("Not now"), async () => { await wkNote({ no: wkMark(all) }); drawToday(); }] };
}
/* Remembers that this week was answered, or which slip was put aside. */
const wkNote = (more) => (lead.demo ? true : vKeep({ week: { from: wkMonday(planBase()), no: vPad().week?.no || null, ...more } }, "pad"));

/* ---- Showing it ---- */
const wkCount = (plan) => new Set(plan.rows.map((x) => x.key)).size;
function wkHead(plan) {
  const n = wkCount(plan), work = plan.rows.reduce((a, x) => a + x.mins, 0), days = new Set(plan.rows.map((x) => x.date)).size, row = el("div", "row"), b = (text, id, run, look) => { const x = leadButton(text, run, look); x.id = x.dataset.keep = id; return x; };
  row.append(b(plan.fix ? t("Use this plan") : t("Use this week"), "week-use", wkUse, "main"), b(t("Change"), "week-change", () => wkSheet(), "link"), b(t("Not now"), "week-not", wkNot, "link")); if (!n && !plan.drop.length) row.firstChild.disabled = true;
  const say = plan.fix ? (n ? t("{n} with another time. The rest stays.", { n: readyCount(n) }) : t("No free time is left in these days.")) : n ? (days === 1 ? t("{n}, {time} in all.", { n: readyCount(n), time: leadLong(work) }) : t("{n} on {m} days, {time} in all.", { n: readyCount(n), m: days, time: leadLong(work) })) : t("No free time is left in these days."), { left } = plan;
  return [el("h1", "", plan.fix ? t("The rest of your week") : t("Your week is ready")), el("p", "main-sub", say), left.length && b(left.length === 1 ? t("Doesn't fit: {what}, {why}", { what: planTitle(left[0].title, 40), why: wkMiss(left[0]) }) : t("{n} tasks don't fit. See which", { n: left.length }), "week-left", () => wkSheet(left[0].key), "link ready-left"), row];
}
/* The button for it, while nothing is offered. */
const wkDoor = (base) => { if (!base.ready || !base.own || wkAsk(base)) return null; const b = leadButton(t("Plan my week"), () => wkOpen(), "link"); b.id = b.dataset.keep = "week-plan"; return b; };
/* A day of the page as it would be. */
function wkShown(one, d) {
  const { plan } = week1; if (!plan) return one; const keys = new Set([...plan.rows.map((x) => x.key), ...plan.left.map((x) => x.key)]), stay = one.rows.filter((x) => x.kind !== "item" || (x.from === undefined ? !keys.has(x.key) : !plan.moved.has(x.session))), left = plan.fix ? [] : plan.left.filter((x) => !plan.done.has(x.key) && (x.only || (x.due < leadToday() ? leadToday() : x.due)) === d).map((x) => ({ ...x, from: undefined, no: true }));
  const more = one.list.filter((x) => x.kind === "item" && x.from !== undefined && !plan.moved.has(x.session) && !stay.includes(x)); return { ...one, rows: [...stay, ...more, ...plan.rows.filter((x) => x.date === d), ...left].sort((a, b) => (a.from ?? 1500) - (b.from ?? 1500)) };
}
const wkMoves = (x) => [...vDays().filter(([, , to]) => to !== `day:${x.date}`), [t("Not this week"), t("It stays in the backlog"), "later"]];
/* One line of the offer: its time, how long, why, another day, and a cross that takes it out. */
function wkRow(x) {
  const li = vRow(x, { sub: x.no ? wkMiss(x) : [`${readyLong(x)}${x.of ? ` ${t("of {time}", { time: leadLong(x.of) })}` : ""}`, x.say].filter(Boolean).join(" · "), moves: wkMoves }), name = li.querySelector(".plan-name"), tick = li.querySelector(".tick"); li.classList.add(x.no ? "is-no" : "is-offer"); if (!x.no) vAt(li, x); name.setAttribute("aria-label", x.no ? t("Doesn't fit: {title}", { title: x.title }) : t("Proposed: {title}", { title: x.title }));
  if (x.no) { tick?.remove(); li.classList.add("no-tick"); } else { const cut = vMini("M8 8l8 8M16 8l-8 8", t("Not this week: {title}", { title: x.title }), () => wkMove(x.key, "later"), `wo${x.key}${x.date}${x.from}`); cut.classList.add("ready-out"); tick?.replaceWith(cut); } return li;
}
/* Another day, or none. The rest of the plan follows. */
function wkMove(key, to) { week1.to[key] = to.startsWith("day:") ? to.slice(4) : "out"; drawPlanDay(); }

/* ---- What a tap does ---- */
async function wkNot() { const { fix } = week1.plan || {}, all = fix ? wkSlip(planBase()) : []; wkClear(); await wkNote(fix ? { no: wkMark(all) } : {}); drawToday(); $("week-plan")?.focus({ preventScroll: true }); }
async function wkUse(node) {
  const { plan } = week1; if (!plan || node?.disabled) return false; if (node) node.disabled = true; const seen = new Set(), rows = plan.rows.map((x) => { const old = x.session && !seen.has(x.session) ? x.session : ""; if (old) seen.add(old); return { id: x.id, date: x.date, from: x.from, mins: x.mins, ...(old && { session: old }) }; }), n = wkCount(plan), ids = [...new Set(plan.rows.map((x) => x.id))], days = new Set(plan.rows.map((x) => x.date)).size, was = { ...week1, plan: null }, note = vPad().week || null, store = leadStore(); let made = "";
  try { made = (await leadDo({ op: "replan", drop: plan.drop, rows }, { quiet: true, rev: plan.rev, label: plan.fix ? t("The rest of the week in order") : t("A plan for the week") })).receipt?.id || ""; } catch (e) { if (node) node.disabled = false; toast(leadError(e)); drawPlanDay(); return false; }
  wkClear(); readyClear(); await wkNote({}); drawToday(); const said = `${n ? (days === 1 ? t("Your week is set: {n}.", { n: readyCount(n) }) : t("Your week is set: {n} on {m} days.", { n: readyCount(n), m: days })) : t("Done. They wait in the backlog.")}${lead.demo ? ` ${t("Only in the example.")}` : ""}`;
  const back = async () => { try { if (made) await store.undo(made); } catch (e) { return toast(leadError(e)); } if (!lead.demo) await vKeep({ week: note }, "pad"); Object.assign(week1, was); cal1.offer = null; drawToday(); toast(t("Taken back.")); }; toast(said, back); if (ids.length) calDayUsed({ date: leadToday(), ids }, said, back); $("week-plan")?.focus({ preventScroll: true }); return true;
}

/* ---- Changing it ---- */
/* The whole week as one list. For each task one choice: which day, or not this week. What stays in the backlog can be taken in as well. */
function wkSheet(at = "") {
  leadOpen(week1.mode === "fix" ? t("The rest of your week") : t("Change this week"), (body) => {
    const box = body.appendChild(el("div")), foot = body.appendChild(el("div", "row lead-foot")), clean = () => { if (lead.sheet) lead.sheet.dirty = false; }; let all = false; foot.append(leadButton(week1.mode === "fix" ? t("Use this plan") : t("Use this week"), async (b) => { if (await wkUse(b)) leadClose(true); else b.disabled = false; }, "main"), leadButton(t("Back to the week"), () => leadClose(true), "link"), !lead.demo && leadButton(t("How my day is planned"), realSheet, "link") || "");
    const draw = () => {
      drawPlanDay(); const { plan } = week1, base = planBase(); if (!plan) return leadClose(true); const dates = plan.days.filter((f) => !f.off).map((f) => f.date), parts = [el("p", "soft", plan.fix ? t("Only what needs another time stands here. Due dates stay as they are.") : t("Choose another day and the rest moves around it. No day gets more than fits, and due dates stay as they are."))];
      const line = (ul, x, value, small, look = "") => { const li = ul.appendChild(el("li", look)), pick = li.appendChild(el("select")), opt = (v, name) => { pick.appendChild(el("option", "", name)).value = v; }; li.dataset.key = x.key; li.prepend(el("b", "", planTitle(x.title, 90))); if (!value) opt("", t("No day")); dates.forEach((d) => opt(d, dayName(d))); opt("out", t("Not this week")); pick.value = value; pick.dataset.keep = `wp${x.key}${small}`; pick.setAttribute("aria-label", t("Which day: {title}", { title: x.title })); pick.onchange = () => { week1.to[x.key] = pick.value; clean(); draw(); }; li.append(el("small", "", small)); };
      if (plan.left.length) { const ul = el("ul", "dump-list week-list"); parts.push(el("h3", "", t("Doesn't fit")), ul, el("p", "soft ready-note", t("No date was moved. Hand something over, agree on another date, or make room."))); plan.left.forEach((x) => line(ul, x, "", `${t("{time} are missing", { time: leadLong(x.miss) })}, ${wkMiss(x)}`, "is-left")); }
      for (const f of plan.days) { const rows = plan.rows.filter((x) => x.date === f.date); if (!rows.length) continue; const ul = el("ul", "dump-list week-list"); parts.push(el("h3", "", `${planBig(dayName(f.date, { weekday: "long", day: "numeric", month: "short" }))} · ${leadLong(rows.reduce((n, x) => n + x.mins, 0))}`), ul); rows.forEach((x) => line(ul, x, f.date, `${Lead.clockText(x.from)} · ${readyLong(x)}${x.of ? ` ${t("of {time}", { time: leadLong(x.of) })}` : ""}${x.say ? ` · ${x.say}` : ""}`)); }
      const known = new Set([...plan.rows, ...plan.left].map((x) => x.key)), rest = (plan.fix ? plan.slip.map((x) => x.one) : [...base.rank.map((x) => x.item), ...wkOpenOnes(base)].filter((x, i, l) => l.indexOf(x) === i && !Lead.bookedOn(x, base.today))).filter((x) => !known.has(`item:${x.id}`));
      if (rest.length) { const fold = el("details", "lead-more"), ul = el("ul", "dump-list week-list"); fold.open = all || Object.values(week1.to).includes("out"); fold.ontoggle = () => { all = fold.open; }; fold.append(el("summary", "", t("Stays in the backlog ({n})", { n: rest.length })), ul); rest.slice(0, 60).forEach((x) => { const size = readyLength(base.s, x); line(ul, { key: `item:${x.id}`, title: x.title }, "out", readyLong(size), "is-off"); }); parts.push(fold); }
      leadKeep(box, () => parts); clean();
    }; draw(); const li = at && [...box.querySelectorAll("li")].find((x) => x.dataset.key === at); if (li) { li.scrollIntoView({ block: "nearest" }); li.querySelector("select")?.focus({ preventScroll: true }); }
  });
}
