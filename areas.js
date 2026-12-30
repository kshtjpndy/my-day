"use strict";
/* Life in Plan: every task can belong to an area of life (life.js), and one place shows the whole day: tasks, habits and areas together.
   Nobody has to sort anything. The words of a task say its area, or the other tasks of its project do; whatever says nothing stays plain work. One tap changes it, and only that is kept,
   in a note of its own (coach/areas), so that an earlier version of the app isn't disturbed by it. Claude isn't asked for any of this. */
const AREA_SIGNS = [
  ["health", /\b(?:(?:a|an|evening|morning|long|short) (?:walk|run)|go (?:running|swimming|walking)|jog(?:ging)?|gym|yoga|work ?out|swimming|doctor|dentist|physio\w*|blood test|medicines?|(?:medical|health|dental) check-?up|eye test|sleep|vaccin\w*)\b/i],
  ["money", /\b(?:my salary|(?:a|my|pay) (?:raise|rise)|pay (?:the |my )?\w* ?(?:bills?|rent|fees?)|(?:electricity|phone|water|gas|internet) bill|bills|my (?:tax(?:es)?|insurance|savings|investments?|loan)|income tax|tax return|mutual funds?|fixed deposit|monthly budget)\b/i],
  ["career", /\b(?:my (?:cv|promotion|appraisal|review|career|next role|profile)|resum[eé]|linkedin|self[- ]?(?:review|appraisal)|performance review|mentor|promotion (?:case|talk)|job (?:interview|application)|career)\b/i],
  ["learning", /\b(?:learn|tutorial|online course|(?:finish|start|watch|take) (?:the |a |my )?(?:\w+ )?(?:course|lesson)|study for|certificat(?:e|ion) (?:exam|course)|(?:read|finish) (?:a |the |my )?(?:book|chapter)|exam)\b/i],
  ["mind", /\b(?:meditat\w+|pray(?:er)?|my journal|(?:my )?(?:mum|mom|mother|dad|father|wife|husband|brother|sister|parents|kids|children|family)|birthday|anniversary)\b/i],
];
const area1 = { signs: new Map(), index: null };
const NO_PICKS = Object.freeze({}); // always the same one, because what was worked out is kept for as long as it is
const areaOn = (base) => lifeNew() && !lead.demo && (!base || base.own), areaPicks = () => data.areas?.of || NO_PICKS, areaName = (id) => t(lifeOf(id).name);

/* ---- Which area ---- */
const areaSign = (text) => { const key = String(text || ""); if (!area1.signs.has(key)) { if (area1.signs.size > 3000) area1.signs.clear(); area1.signs.set(key, AREA_SIGNS.find(([, x]) => x.test(key))?.[0] || ""); } return area1.signs.get(key); };
/* What was chosen by hand for the tasks of a project goes for its others too, if it was always the same. */
function areaVotes(s) {
  const picks = areaPicks(); if (area1.index?.s === s && area1.index.picks === picks) return area1.index.votes; const votes = new Map(); for (const id of Object.keys(picks)) { const p = picks[id] && s.items[id]?.project; if (p) votes.set(p, votes.has(p) && votes.get(p) !== picks[id] ? "none" : picks[id]); } area1.index = { s, picks, votes }; return votes;
}
/* id: the area, or "" for plain work. sure: somebody said so. */
function areaOf(one, s = leadState()) {
  const picks = areaPicks(), top = one.parent && s.items[one.parent], said = own(picks, one.id) || (top && own(picks, top.id)); if (said) return { id: said === "none" ? "" : said, sure: true };
  const guess = areaSign(one.title) || (top && areaSign(top.title)) || areaVotes(s).get(one.project) || ""; return { id: guess === "none" ? "" : guess, sure: false };
}
/* The same for any line of Plan. Steps of Growth belong to the career. */
const areaRow = (x) => (x.kind === "item" ? areaOf(x.one).id : ["step", "moment"].includes(x.kind) || x.id && x.kind === "day" ? "career" : areaSign(x.title));
async function areaSet(one, id) {
  const was = own(areaPicks(), one.id) || null, ok = await vKeep({ of: { [one.id]: id || "none" } }, "areas"); if (!ok) toast(t("That didn't save. Try again.")); else toast(id ? t("It belongs to {area}: {title}", { area: areaName(id), title: planTitle(one.title, 60) }) + (id && privHidden() ? ` ${t("It is private and shows after {time}.", { time: privOver() })}` : "") : t("It belongs to no area: {title}", { title: planTitle(one.title, 60) }), () => vKeep({ of: { [one.id]: was } }, "areas")); return ok;
}
/* One line under a task: its area, to be changed there. */
function areaPick(one, again) {
  if (!areaOn() || !Lead.isOpen(one)) return null; const { id, sure } = areaOf(one), label = el("label", "area-pick"), pick = el("select"), opt = (v, name) => { pick.appendChild(el("option", "", name)).value = v; }; opt("", t("None")); LIFE.forEach((x) => opt(x.id, t(x.name))); pick.value = id; pick.dataset.keep = `area-${one.id}`;
  pick.oninput = (event) => event.stopPropagation(); pick.onchange = async (event) => { event.stopPropagation(); await areaSet(one, pick.value); again?.(); }; label.append(el("span", "", t("Life area")), pick); if (id && !sure) { label.append(el("small", "", t("suggested"))); label.title = t("The app took it from the words of the task."); } return label;
}

/* ---- This week ---- */
/* What each area has this week: done, and open with a day in it. */
function areaWeek(base, monday = Lead.monday(base.today)) {
  const { s, today } = base, end = Lead.plus(monday, 6), inside = (d) => isDay(d) && d >= monday && d <= end, ahead = (d) => isDay(d) && d >= today && d <= end, out = Object.fromEntries(LIFE.map((x) => [x.id, []])), add = (x) => out[areaRow(x)]?.push(x), pins = Object.entries(s.pins).filter(([d]) => ahead(d));
  if (base.ready) for (const x of Object.values(s.items)) {
    if (!Lead.live(x) || !Lead.isMine(x) || Lead.isGroup(s, x.id)) continue; const row = { kind: "item", key: `item:${x.id}`, id: x.id, title: x.title, one: x }; if (x.state === "done") { if (inside(x.doneDay)) add({ ...row, done: true, date: x.doneDay }); continue; } if (!Lead.isOpen(x)) continue;
    const due = Lead.dueOf(s, x), days = [...(x.sessions || []).filter((y) => !y.done && ahead(y.date)).map((y) => y.date), ...pins.filter(([, ids]) => ids.includes(x.id)).map(([d]) => d), ahead(s.snooze[x.id]) && s.snooze[x.id], due && due <= end && (due < today ? today : due)].filter(Boolean).sort(); if (days.length) add({ ...row, date: days[0] });
  }
  if (base.own) {
    for (const x of openSteps()) if (x.due && x.due <= end) add({ kind: "step", key: `step:${x.id}`, id: x.id, title: x.text, one: x, date: x.due < today ? today : x.due }); for (const x of data.steps) if (x.done && inside(x.doneAt)) add({ kind: "step", key: `step:${x.id}`, id: x.id, title: x.text, one: x, done: true, date: x.doneAt });
    for (const d of data.days) if (inside(d.id)) d.items.forEach((x, i) => { if (!x.step && (x.done || (!d.closed && d.id >= today))) add({ kind: "day", key: `day:${x.text.slice(0, 120)}`, id: "", at: i, plan: d, title: x.text, one: x, done: Boolean(x.done), date: d.id }); });
  }
  for (const list of Object.values(out)) list.sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || a.date.localeCompare(b.date)); return out;
}
/* "1 of 2 tasks", or nothing. */
const areaTasks = (list) => { const n = list.filter((x) => x.done).length, m = list.length; return m ? (m === 1 ? t("{n} of 1 task", { n }) : t("{n} of {m} tasks", { n, m })) : ""; };
const areaSays = (id, week) => { const h = lifeHabit(id); return [h ? lifeWeek(h).text : "", areaTasks(week[id])].filter(Boolean).join(", "); };
/* An area in focus with nothing this week. From Wednesday on the ready day takes along one small thing for it, if the backlog has one. An area that began this week is left alone. */
function areaQuiet(base, date = base.today, week = areaWeek(base), least = 3) {
  const { s, today } = base, monday = Lead.monday(today); if (!areaOn(base) || !base.ready || Lead.monday(date) !== monday || !between(Lead.weekday(date) || 7, least, 5)) return [];
  return lifeRows().on.filter((x) => { const h = lifeHabit(x.id); return !week[x.id].length && !(h && ryCount(h, monday)) && !((lifeNote().since?.[x.id] || "") >= monday); }).map((x) => ({ x, item: base.rank.find(({ item }) => areaOf(item, s).id === x.id && !(s.snooze[item.id] > date) && !Lead.isGroup(s, item.id) && Lead.bookedOn(item, today) === 0 && readyLength(s, item).mins <= 60)?.item || null }));
}

/* ---- The day in one place ---- */
/* Everything of today: what is planned or offered, what is done, and the habits. */
function areaDay(base, day1 = dayHolds(base.today, base)) {
  const { s, today } = base, offer = ready1.plan?.date === today ? ready1.plan.rows : [], open = [...new Map([...day1.rows, ...offer].filter((x) => ["item", "day", "step"].includes(x.kind)).map((x) => [x.key, x])).values()].sort((a, b) => (a.from ?? 9999) - (b.from ?? 9999)), titles = new Set(), done = [];
  for (const x of day1.closed) { if (privHidden() && areaRow(x)) continue; titles.add(bare(x.title)); done.push({ title: x.title, area: areaRow(x), back: () => tickDay(x.plan, x.at, false) }); } for (const title of weekDone(today, today)) { if (titles.has(bare(title))) continue; const x = Object.values(s.items).find((y) => y.state === "done" && y.doneDay === today && bare(y.title) === bare(title)), step = data.steps.some((y) => y.done && bare(y.text) === bare(title)); done.push({ title, area: x ? areaOf(x, s).id : step ? "career" : areaSign(title), back: planBack(title, base) }); }
  const habits = ryFrame() && !privHidden() ? ryAll().filter((h) => ryOn(h, today) && !ryOff(h, today)) : []; return { open, done, habits, offer: offer.length, n: done.length + habits.filter((h) => ryDone(h, today)).length, m: open.length + done.length + habits.length };
}
/* A habit as a circle to tap. */
function areaHabit(h, today) { const done = ryDone(h, today), b = vKept(leadButton("", () => ryTick(h, today), "life-chip"), `lc${h.id}`); b.setAttribute("aria-pressed", String(done)); b.append(el("i", "", done ? "✓" : ""), el("span", "", ryName(h, today)), el("small", "", h.at || "")); return b; }
function areaHard(today) { const b = vKept(leadButton(t("Hard day"), () => ryHardDay(today), "life-hard"), "lchard"); b.setAttribute("aria-pressed", String(ryHard(today))); b.title = t("Only the small versions count"); return b; }
/* The next task of an area, in the same form. */
function areaTask(x) { const p = el("span", "area-task"), tick = planTick(x), name = planName(x); tick.dataset.keep = `at${x.key}`; name.dataset.keep = `an${x.key}`; p.append(tick, name); return p; }
/* Beside the hours. A large screen has a line for each area in focus; a phone, or large text, has room for one: the next habit. "2 of 8 done" opens all of it. */
function lifeChips(base, day0) {
  if (lead.sheet?.again === areaFill) areaFill(); const box = $("life-day"), { today } = base, on = areaOn(base) && base.ready && loaded && vPlain(vNow()) && planDate() === today; box.hidden = !on; if (!on) return box.replaceChildren();
  const day1 = areaDay(base, day0), hid = privHidden(), one =  vPlace() !== "wide" || innerHeight < 700 || data.views?.size === "large", open = day1.habits.filter((h) => !ryDone(h, today)), all = vKept(leadButton(t("{n} of {m} done", { n: day1.n, m: day1.m }), () => areaToday(), "link"), "lcall"); all.title = t("Tasks, habits and areas of today"); box.classList.toggle("is-one", one);
  if (hid) { $("day-whole").hidden = true; box.hidden = one || !day1.m; return leadKeep(box, () => { const head = el("div", "area-line is-head"); head.append(el("h2", "", t("Today")), all); return [head]; }); }
  if (one) { const h = open[0] || day1.habits[0]; box.hidden = !day1.m; if (day1.m) $("day-whole").hidden = true; return leadKeep(box, () => (h ? [areaHabit(h, today), all] : day1.m ? [all] : [])); }
  const week = areaWeek(base), rows = [], used = new Set(), line = (left, right) => { const p = el("div", "area-line"); p.append(left, right); rows.push(p); }; $("day-whole").hidden = true;
  for (const x of lifeRows().on) {
    const mine = lifeHabit(x.id), h = mine && day1.habits.find((y) => y.id === mine.id), n = mine && lifeWeek(mine), tasks = areaTasks(week[x.id]), task = !h && day1.open.find((y) => areaRow(y) === x.id), door = vKept(leadButton(n ? `${t(x.name)} ${n.n}/${n.want}` : t(x.name), () => lifeOpen(x.id), "link"), `la${x.id}`); door.title = areaSays(x.id, week); door.setAttribute("aria-label", [t(x.name), areaSays(x.id, week)].filter(Boolean).join(": ")); if (h) used.add(h.id);
    line(h ? areaHabit(h, today) : task ? areaTask(task) : el("span", "soft", tasks ? t("{what} this week", { what: tasks }) : t("Nothing yet this week")), door);
  }
  for (const h of day1.habits.filter((y) => !used.has(y.id)).slice(0, Math.max(0, 3 - rows.length))) line(areaHabit(h, today), "");
  leadKeep(box, () => { const head = el("div", "area-line is-head"); head.append(el("h2", "", t("Today")), ...(ryHard(today) ? [areaHard(today)] : []), all); return [head, ...rows]; });
}
function areaToday() { leadOpen(t("Today"), (body) => { body.append(el("div")); body.lastChild.id = "area-all"; areaFill(); }, { again: areaFill }); }
/* What is opened from here leads back here. */
const areaBack = (run) => (...a) => { lead.after = areaToday; return run(...a); };
function areaFill() {
  const box = $("area-all"); if (!box) return; const base = planBase(), { today, s } = base, day1 = areaDay(base), week = areaWeek(base), hid = privHidden(), quiet = hid ? [] : areaQuiet(base, today, week, 1), kept = day1.habits.filter((h) => ryDone(h, today)).length, all = day1.open.length + day1.done.length, out = [], used = new Set(), on = lifeRows().on;
  out.push(el("p", "", [t("{n} of {m} tasks done", { n: day1.done.length, m: all }), day1.habits.length ? t("{n} of {m} habits", { n: kept, m: day1.habits.length }) : ""].filter(Boolean).join(", "))); if (day1.offer) out.push(el("p", "soft", t("The day is only a suggestion so far. Use it on the page, and it is planned.")));
  const part = (id, name, habits) => {
    const open = day1.open.filter((x) => areaRow(x) === id), done = day1.done.filter((x) => x.area === id), rest = id && !open.length && quiet.find((q) => q.x.id === id); habits.forEach((h) => used.add(h.id)); if (!open.length && !done.length && !habits.length && !(id && on.some((x) => x.id === id))) return;
    const sec = el("section", "area-part"), head = sec.appendChild(el("div", "sub-head")), ul = el("ul", "todos"); sec.dataset.area = id || "work"; head.append(el("h3", "", name)); const says = id && areaSays(id, week); if (says) head.append(el("span", "", t("{what} this week", { what: says })));
    habits.forEach((h) => ul.appendChild(el("li", "is-habit")).append(areaHabit(h, today))); open.forEach((x) => { const li = planTodo(x, [x.from !== undefined ? Lead.clockText(x.from) : t("no time yet"), x.mins && !x.guess ? leadLong(x.mins) : ""].filter(Boolean).join(" · ")), b = li.querySelector(".plan-name"), go = b.onclick; b.onclick = areaBack(go); ul.append(li); });
    done.forEach((x) => { const li = ul.appendChild(el("li", "todo is-text")); if (x.back) { const b = leadButton("", x.back, "tick"); b.dataset.keep = `au${bare(x.title)}`; b.setAttribute("aria-pressed", "true"); b.setAttribute("aria-label", t("Open again: {title}", { title: x.title })); li.classList.remove("is-text"); li.append(b); } li.append(el("div", "done", planTitle(x.title))); }); if (ul.childElementCount) sec.append(ul);
    if (rest?.item) { const row = el("div", "area-rest"), b = vKept(leadButton(t("Do it today"), (n) => deskToday({ kind: "item", key: `item:${rest.item.id}`, id: rest.item.id, title: rest.item.title, one: rest.item }, n, today), "link"), `aq${id}`); b.setAttribute("aria-label", t("Do it today: {title}", { title: rest.item.title })); row.append(el("span", "", t("Nothing yet this week. In your backlog: {title}", { title: planTitle(rest.item.title, 60) })), b); sec.append(row); } else if (!ul.childElementCount) sec.append(el("p", "soft", rest ? t("Nothing yet this week.") : t("Nothing for today."))); out.push(sec);
  };
  const habitOf = (id) => { const h = lifeHabit(id); return h ? day1.habits.filter((y) => y.id === h.id) : []; }; for (const x of hid ? [] : [...on, ...LIFE.filter((y) => !on.includes(y))]) part(x.id, t(x.name), habitOf(x.id)); part("", hid ? t("Work") : t("Work and everything else"), day1.habits.filter((h) => !used.has(h.id)));
  const foot = el("div", "row area-foot"); if (day1.habits.some((h) => h.small)) foot.append(areaHard(today)); foot.append(vKept(leadButton(t("My whole day"), () => ryDoor(), "link"), "awhole"), vKept(leadButton(t("Open Life"), () => { leadClose(true); life1.open = ""; show("life"); }, "link"), "alife")); if (!hid) out.push(foot); leadKeep(box, () => out);
}

/* ---- On the Life page ---- */
/* The tasks of an area: open ones of this week, or the next one from the backlog. */
function areaPanel(x) {
  const base = planBase(); if (!areaOn(base) || !base.ready) return []; const { s } = base, list = areaWeek(base)[x.id], open = list.filter((y) => !y.done), most = innerHeight < 700 ? 1 : 2, next = open.length ? [] : base.rank.filter(({ item }) => areaOf(item, s).id === x.id).slice(0, 1).map(({ item }) => ({ kind: "item", key: `item:${item.id}`, id: item.id, title: item.title, one: item })), rows = [...open.slice(0, most), ...next]; if (!list.length && !rows.length) return [];
  const ul = el("ul", "area-tasks"); rows.forEach((y) => { const li = ul.appendChild(el("li")); li.append(planTick(y), planName(y), y.date ? el("small", "", y.date === base.today ? t("today") : nice(y.date, { weekday: "short" })) : vKept(leadButton(t("Do it today"), (n) => deskToday(y, n, base.today), "link"), "area-now")); });
  const head = el("div", "area-head"); head.append(el("h3", "", list.length ? t("Tasks this week") : t("In your backlog"))); if (list.length) head.append(el("small", "", t("{n} of {m} done", { n: list.length - open.length, m: list.length }))); if (open.length > most) head.append(vKept(leadButton(t("All {n}", { n: open.length }), () => leadOpen(t("{area}: tasks this week", { area: t(x.name) }), (body) => { const all = body.appendChild(el("ul", "todos")); open.forEach((y) => all.append(planTodo(y, y.date === base.today ? t("today") : nice(y.date, { weekday: "long" })))); }, { again: () => leadClose(true) }), "link"), "area-all-go")); return [head, ...(rows.length ? [ul] : [])];
}
/* A new task for an area. Its words may say a day and a length, as everywhere else. */
function areaAdd(x) {
  leadOpen(t("A task for {area}", { area: t(x.name) }), (body) => body.append(leadForm([["title", t("What do you want to do?"), "text", { max: 300 }], ["when", t("When?"), "pick", { options: [["", t("No day yet")], ["today", t("Today")], ["next", nextWorkday(leadToday()) === Lead.plus(leadToday(), 1) ? t("Tomorrow") : nice(nextWorkday(leadToday()), { weekday: "long" })]] }]], { title: "", when: "" }, { go: t("Add"), run: async (v, key) => {
    const { item, asks } = LeadText.one(v.title, leadState(), leadCtx()), plain = asks.length || !item.title || item.owner; if (!v.title.trim()) throw { say: w("Something is missing here."), field: "title" }; const got = await leadDo({ op: "addItem", state: "backlog", ...(plain ? { title: v.title } : Object.fromEntries(["title", "effort", "due", "prio", "project"].filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))) }, { key, said: t("Noted: {title}", { title: plain ? v.title : item.title }) }), one = leadState().items[got.results?.[0]]; if (!one) return;
    if (areaOf(one).id !== x.id) await vKeep({ of: { [one.id]: x.id } }, "areas"); if (v.when) await deskToday({ kind: "item", key: `item:${one.id}`, id: one.id, title: one.title, one }, null, v.when === "today" ? leadToday() : nextWorkday(leadToday())); } })));
}
