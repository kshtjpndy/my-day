"use strict";
/* The real start. A plan is only as good as the tasks in it, so the page asks for them once: from a photo of a list, pasted or said (dump.js). It proposes a day for each,
   and the first day is laid out at once (ready.js). For five days of work after that it asks one small question a day. Each answer changes how days are planned, can be taken back,
   and stands under "How my day is planned". Everything here is worked out by the page itself; Claude only reads the list. */
const real1 = { off: false }; // off: this page doesn't ask for the first tasks (tests that look at other parts)
const REAL_DAYS = 5, REAL_MOST = 6, REAL_WEEKS = 21, REAL_FILL = { less: 0.6, right: READY.fill, more: 0.9 };
const realNote = () => (lead.demo ? {} : vPad().start || {}), realGot = () => realNote().got || {};

/* ---- How a day is planned ---- */
const realFill = () => REAL_FILL[realGot().amount] || READY.fill, realRest = () => { const n = realGot().rest; return n === "0" ? 0 : n === "30" ? 30 : READY.rest; };
/* How much longer or shorter this kind of task takes than planned, in percent. The kind is the first verb of its title. */
const realKind = (title) => `k${readyKind(title)}`, realPace = (title) => realNote().pace?.[realKind(title)] || 100;
/* Where something would rather stand: long work at the best time of the day, or something short outside of it. null: anywhere. */
function realFrom(mins) { const best = realGot().best; return best === "late" && mins >= 60 ? [780, 1440] : best === "early" && mins <= 30 ? [720, 1440] : null; }

/* ---- A day for each task ---- */
/* The first day on which something can still be done: today, unless it is over or free. Then the next days of work. */
function realWhen(base = planBase()) { const { hours } = dayHolds(base.today, base), first = !hours.off && planClock() < hours.to - 60 && hours.left >= 30 ? base.today : nextWorkday(base.today), out = [first]; while (out.length < REAL_DAYS) out.push(nextWorkday(out.at(-1))); return out; }
/* What is free on a day, after what stands there already and with some room to breathe, and how many more tasks go on it. */
function realRoom(base, date, first) {
  const { s } = base, day1 = dayHolds(date, base), open = day1.list.filter((x) => x.from === undefined && x.kind === "item" && Lead.isMine(x.one)), has = open.reduce((n, x) => n + readyLength(s, x.one).mins, 0), pins = (s.pins[date] || []).filter((id) => Lead.isOpen(s.items[id])).length;
  return { mins: day1.hours.off ? 0 : Math.max(0, Math.min(Math.floor(day1.hours.room * realFill()) - day1.hours.used, day1.hours.left) - has), n: first ? Math.max(0, REAL_MOST - open.length) : Math.max(0, 3 - pins), all: day1.hours.left };
}
/* What is due soon comes first, then what comes next, then the order of the list. Nothing is put on a full day; what finds no place comes next or can wait. */
function realSpread(rows, base = planBase()) {
  const days = realWhen(base), room = Object.fromEntries(days.map((d, i) => [d, realRoom(base, d, !i)])), end = days.at(-1), soon = (r) => (r.due && r.due <= end ? r.due : "9999"), size = (r) => (r.mins > READY.long && soon(r) === "9999" ? READY.block : r.mins);
  const order = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.on).sort((a, b) => soon(a.r).localeCompare(soon(b.r)) || Number(b.r.next) - Number(a.r.next) || a.i - b.i);
  for (const { r } of order) { const ok = days.filter((d) => !r.due || d <= r.due), day1 = ok.find((d) => room[d].n > 0 && room[d].mins >= size(r)); if (day1) { r.day = day1; room[day1].n--; room[day1].mins -= size(r); } else r.day = soon(r) !== "9999" ? ok.at(-1) || days[0] : r.next ? "next" : "later"; }
  for (const r of rows) if (!r.on) r.day = r.next ? "next" : "later"; return days;
}
/* What the list can choose from. A day after the one it is due isn't offered. */
const realDay = (d) => (d === leadToday() ? t("Today") : d === Lead.plus(leadToday(), 1) ? t("Tomorrow") : nice(d, { weekday: "long", day: "numeric" }));
const realPicks = (r, days) => [...days.filter((d) => !r.due || d <= r.due || d === r.day).map((d) => [d, realDay(d)]), ["next", t("Comes next")], ["later", t("Can wait")]];
/* Open tasks that nobody has given a length or a day yet. They come along to the same page. */
const realBare = (base = planBase()) => base.rank.map((x) => x.item).filter((x) => ["inbox", "backlog"].includes(x.state) && !x.life && !x.effort && !(x.sessions || []).length && !(base.s.snooze[x.id] > base.today) && !Object.keys(base.s.pins).some((d) => d >= base.today && base.s.pins[d].includes(x.id))).slice(0, 12);
const realRows = (base = planBase()) => realBare(base).map((x) => ({ on: true, old: x.id, title: x.title, mins: dumpNear(dumpGuess(x.title)), sure: false, next: (x.prio ?? 9) <= 1 || Boolean(x.urgent), due: Lead.dueOf(base.s, x) || "", note: t("in your backlog already"), item: {} }));
/* All of it as one change. At most three tasks can be set for one day; the others of a later day come back on it by themselves, and those of the first day are in its plan. */
function realOps(rows, days) {
  const s = leadState(), today = leadToday(), pins = {}, count = (d) => (pins[d] ??= (s.pins[d] || []).filter((id) => Lead.isOpen(s.items[id])).length), ops = [], more = [], first = [];
  for (const r of rows) {
    const { state: _, prio: __, effort: ___, due: ____, session: _____, ...item } = r.item, day1 = isDay(r.day) ? r.day : "", title = r.title.trim(), lift = r.next || r.day === "next";
    if (r.old) {
      const one = s.items[r.old]; if (!one || !Lead.isOpen(one)) continue; ops.push({ op: "editItem", id: r.old, set: { effort: r.mins, ...(title !== one.title && { title }) } }); if (day1 === days[0]) first.push(r.old);
      for (const o of whenOps(s, one, r.day === "next" ? "week" : r.day === "later" ? (r.due ? "" : "later") : r.day)) { if (o.op === "pin" && o.on !== false) { if (count(o.day) >= 3) continue; pins[o.day]++; } more.push(o); } continue;
    }
    ops.push({ op: "addItem", ...item, title, effort: r.mins, state: "backlog", ...(lift && { prio: 1 }), ...(r.due && { due: r.due }) }); const id = { ref: ops.length }; if (!day1) continue; if (day1 === days[0]) first.push(id);
    if (day1 !== r.due && count(day1) < 3) { pins[day1]++; more.push({ op: "pin", id, day: day1 }); } if (day1 > today) more.push({ op: "snooze", id, to: day1 });
  }
  return { ops: [...ops, ...more], first };
}
/* The first day stands there with its times. Nothing is planned before "Use this day" is tapped. */
async function realPlan(date, ids) {
  const was = lead.demo ? null : vPad().draft || null, keep = !lead.demo && ids.length; if (keep) await vKeep({ draft: { date, mine: date, ids: [...new Set([...(was?.date === date ? was.ids || [] : []), ...ids])].slice(-20) } }, "pad"); if (ids.length) { const base = planBase(); if (!dayHolds(date, base).hours.off) readyOpen("plan", date); }
}

/* ---- Where it begins ---- */
/* Asked once, while there is too little to plan with. */
const realNeeds = (base = planBase()) => Boolean(!real1.off && base.own && base.ready && loaded && !realNote().from && !realNote().no && base.rank.filter(({ item: x }) => x.effort || Lead.dueOf(base.s, x) || (x.sessions || []).length || Object.values(base.s.pins).some((l) => l.includes(x.id))).length < 3 && Object.values(base.s.items).filter((x) => x.state === "done").length < 5);
function realAsk(base = planBase()) {
  if (!realNeeds(base)) return null; const n = realBare(base).length;
  return { title: t("Start with your real tasks"), keep: true, text: `${eyes ? t("Take a photo of your list, paste it or say it.") : t("Paste your list, or say it.")} ${t("Your day is then laid out.")}${n ? ` ${n === 1 ? t("The task you have comes along.") : t("The {n} tasks you have come along.", { n })}` : ""}`, button: t("Bring my tasks in"), run: () => openDump(dump1.words, true), second: [t("Not now"), async () => { if (await vKeep({ start: { no: leadToday() } }, "pad")) { drawToday(); toast(t("It stays under Backlog: Add many at once."), async () => { await vKeep({ start: { no: null } }, "pad"); readyClear(); drawToday(); }); } }] };
}

/* What the day itself asks for in the evening or on a Friday goes first, and so does what was left open yesterday. Everything else waits until the tasks are there. */
const realFirst = (move) => (move && !move.plan ? move : realAsk() || move), realLets = (ask, base) => (ask && ask.kind !== "left" && realNeeds(base) ? null : ask);

/* ---- One small question a day ---- */
/* Each has what must be true to ask it, its words and its answers: what is kept, what the button says, what changes. */
const REAL_ASKS = [
  { id: "length", when: (base) => realDone(base), title: ({ x, mins }) => t("Did {time} fit for \"{what}\"?", { time: leadLong(mins), what: planTitle(x.title, 44) }), picks: [["yes", w("It fitted"), w("Good. The lengths stay as they are.")], ["longer", w("It took longer"), w("Tasks like this get a quarter more time from now on.")], ["quicker", w("It was quicker"), w("Tasks like this get a little less time from now on.")]] },
  { id: "amount", when: (base) => realBefore(base), title: () => t("Was there enough on your last day, or too much?"), picks: [["right", w("Just right"), w("Good. A day stays as full as it is.")], ["less", w("Too much"), w("From now on a day gets less, so that there is room for surprises.")], ["more", w("Too little"), w("From now on a day gets a little more.")]] },
  { id: "hours", when: () => true, title: () => { const { from, to } = leadState().settings; return t("Do you work from {from} to {to}?", { from: Lead.clockText(from), to: Lead.clockText(to) }); }, picks: [["yes", w("Yes"), w("Good. Your days are planned in these hours.")], ["change", w("Other hours"), ""]] },
  { id: "best", when: () => true, title: () => t("When do you think best?"), picks: [["early", w("In the morning"), w("Long tasks come first, and short ones after noon.")], ["late", w("In the afternoon"), w("Long tasks go into the afternoon where there is room.")], ["any", w("No difference"), w("Good. Tasks go wherever they fit.")]] },
  { id: "rest", when: () => true, title: () => t("How long a break do you want after an hour of work?"), picks: [["15", w("15 minutes"), w("Good. That is how it is planned already.")], ["0", w("None"), w("From now on one task follows the other.")], ["30", w("30 minutes"), w("From now on half an hour stays free after long work.")]] },
];
/* The last thing done today that had a length, and the last day before today that had a plan. */
const realDone = ({ s, today }) => { const x = Object.values(s.items).filter((y) => y.state === "done" && y.doneDay === today && Lead.isMine(y) && !y.gone && !y.took).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).find((y) => y.effort || y.sessions?.length); return x ? { x, mins: x.sessions?.filter((y) => y.date === today).reduce((n, y) => n + y.mins, 0) || x.effort || x.sessions.at(-1).mins } : null; };
const realBefore = ({ s, today }) => Object.values(s.items).some((x) => (x.sessions || []).some((y) => y.date < today && y.date >= (realNote().from || today)));
function realQuestion(base = planBase()) {
  const note = realNote(), got = realGot(); if (!base.own || !base.ready || !note.from || note.end || note.last === base.today || ready1.plan || planDate() !== base.today || Lead.gap(note.from, base.today) > REAL_WEEKS || dayHolds(base.today, base).hours.off) return null;
  for (const ask of REAL_ASKS) { if (got[ask.id] || (note.from === base.today && ask.id !== "length")) continue; const about = ask.when(base); if (about) return { ...ask, about, n: Object.values(got).filter(Boolean).length + 1 }; } return null;
}
const realBack = (was, drop) => async () => { if (await vKeep({ start: { ...drop, ...was } }, "pad")) { drawToday(); toast(t("Taken back.")); } };
async function realAnswer(q, v, said) {
  if (q.id === "hours" && v === "change") return realHours(q); const note = realNote(), kind = q.id === "length" && v !== "yes" ? realKind(q.about.x.title) : "", old = kind && note.pace?.[kind], today = leadToday(), last = q.n >= REAL_ASKS.length;
  if (!(await vKeep({ start: { last: today, got: { [q.id]: v }, ...(kind && { pace: { [kind]: Math.round(Math.min(200, Math.max(50, (old || 100) * (v === "longer" ? 1.25 : 0.8)))) } }) } }, "pad"))) return; drawToday();
  toast(`${t(said)}${last ? ` ${t("That was the last question.")}` : ""}`, realBack({ last: note.last || null }, { got: { [q.id]: null }, ...(kind && { pace: { [kind]: old || null } }) }));
}
function drawReal(base = planBase()) {
  const box = $("real-ask"), q = realQuestion(base); box.hidden = !q; if (!q) return void box.replaceChildren(); $("ask-one").hidden = true;
  const b = (text, run, look = "") => { const x = leadButton(text, run, look); x.dataset.keep = `re${text}`; return x; }; leadKeep(box, () => { const row = el("div", "row"), foot = el("div", "soft ask-foot"); row.append(...q.picks.map(([v, name, said]) => b(t(name), () => realAnswer(q, v, said)))); foot.append(t("{n} of {m}", { n: q.n, m: REAL_ASKS.length }), b(t("Not today"), async () => { const { last } = realNote(); if (await vKeep({ start: { last: leadToday() } }, "pad")) { drawToday(); toast(t("Asked again another day."), realBack({ last: last || null })); } }, "link"), b(t("Stop asking"), async () => { if (await vKeep({ start: { end: true } }, "pad")) { drawToday(); toast(t("No more questions."), realBack({ end: null })); } }, "link")); return [el("h2", "", q.title(q.about)), row, foot]; });
}
/* The hours of work, and nothing else. */
function realHours(q = null) {
  const c = leadState().settings; leadOpen(t("When do you work?"), (body) => body.append(leadForm([["from", t("Your day begins"), "time"], ["to", t("Your day ends"), "time"], ["days", t("Working days"), "many", { number: true, options: [1, 2, 3, 4, 5, 6, 0].map((n) => [n, new Date(Date.UTC(2026, 1, 1 + n, 12)).toLocaleDateString(words.code, { weekday: "long", timeZone: "UTC" })]) }]], { ...c, from: Lead.clockText(c.from), to: Lead.clockText(c.to) }, { go: t("Save"), run: async (v, key, changed) => { if (Object.keys(changed).length) await leadDo({ op: "settings", set: changed }, { key, said: t("Saved.") }); if (q) await vKeep({ start: { last: leadToday(), got: { hours: "yes" } } }, "pad"); drawToday(); } })));
}

/* ---- How my day is planned ---- */
/* All the answers in one place. Every change counts at once. */
function realSheet() {
  if (!workReady() || lead.demo) return toast(t("Your notes haven't loaded yet. Try again in a moment."));
  leadOpen(t("How my day is planned"), (body) => {
    const box = body.appendChild(el("div")), draw = () => {
      const got = realGot(), { from, to } = leadState().settings, list = el("div", "real-set"), pick = (id, name, now, options) => { const label = list.appendChild(el("label", "real-row")), sel = el("select"); label.append(el("span", "", name), sel); options.forEach(([v, text]) => { sel.appendChild(el("option", "", text)).value = v; }); sel.value = now; sel.dataset.keep = `rs${id}`; sel.onchange = async () => { await vKeep({ start: { got: { [id]: sel.value } } }, "pad"); draw(); }; };
      pick("amount", t("How full a day is"), got.amount || "right", [["less", t("With much room")], ["right", t("With some room")], ["more", t("Rather full")]]); pick("best", t("Long tasks"), got.best || "any", [["any", t("Wherever they fit")], ["early", t("In the morning")], ["late", t("In the afternoon")]]); pick("rest", t("Break after an hour of work"), got.rest || "15", [["0", t("None")], ["15", t("15 minutes")], ["30", t("30 minutes")]]);
      const hours = list.appendChild(el("div", "real-row")); hours.append(el("span", "", t("Hours of work")), leadButton(`${Lead.clockText(from)} – ${Lead.clockText(to)}`, () => { realHours(); lead.after = realSheet; }, "link")); const pace = Object.entries(realNote().pace || {}).filter(([, n]) => n && n !== 100);
      if (pace.length) { const row = list.appendChild(el("div", "real-row")); row.append(el("span", "", pace.length === 1 ? t("One kind of task got another length, as you said") : t("{n} kinds of task got another length, as you said", { n: pace.length })), leadButton(t("Forget that"), async () => { await vKeep({ start: { pace: Object.fromEntries(pace.map(([k]) => [k, null])), got: { length: "yes" } } }, "pad"); draw(); }, "link")); }
      leadKeep(box, () => [list, el("p", "soft", t("The next day that is laid out follows this. What is planned already stays."))]); drawToday();
    }; draw();
  });
}
