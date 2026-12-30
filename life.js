"use strict";
/* Life: five areas on one page, at most three in focus. Each has one small habit, or for the career the next step. Growth stands behind Career.
   The habits themselves are those of the whole day (rhythm.js, coach/pad), so they stay when somebody goes back to the page as it was.
   Kept in coach/life: which area is in focus, what is wanted from it, which habit belongs to it, how the days were, and small choices. */
const LIFE = [
  { id: "health", name: w("Health"), about: w("Energy, movement and sleep"), hint: w("More energy in the afternoon"), ideas: ["A short walk", "Move for ten minutes", "Screens off before bed", "Lunch away from the desk", "Drink a glass of water", "Exercise"], doors: () => [[t("My whole day"), () => ryDoor()]] },
  { id: "mind", name: w("Mind"), about: w("Calm, and people who matter"), hint: w("Leave work at work"), ideas: ["A quiet minute, breathing or prayer", "Write down one good thing of the day", "Message somebody I care about", "Time with my family, phone away", "Stop work and write down where I stopped"], doors: () => [[t("Talk something through"), () => startMode("talk")]] },
  { id: "learning", name: w("Learning"), about: w("One skill at a time"), hint: w("Be sure in front of leaders"), ideas: ["Ten minutes on one skill", "Read", "Learn something for myself"], doors: () => [[t("My skills"), () => reveal($("skills"))]] },
  { id: "career", name: w("Career"), about: w("Your goal and the next step"), hint: w("The next role"), ideas: ["The hardest thing before any mail", "Choose the first thing of the day"], doors: () => [[t("My big moments"), () => reveal($("moments"))]] },
  { id: "money", name: w("Money"), about: w("Earn more, and know where it goes"), hint: w("A raise this year"), ideas: ["Write down one result with a number", "Look at what I spent", "Read about money"], doors: () => [[t("Build the case for a raise"), () => startMode("raise")], [t("See what the market pays"), () => startMode("market")], ...(leadOnly() ? [[t("Show the value of my work"), () => planTab("value")]] : [])] },
];
/* The same form as in rhythm.js, and the days: Friday is 5. */
const LIFE_IDEAS = [
  ["evening", w("Ten minutes on one skill"), w("dinner"), 10, w("Two minutes")], ["day", w("Write down one result with a number"), "", 5, w("One line"), "16:30", [5]], ["evening", w("Look at what I spent"), w("dinner"), 5, w("Only the biggest one"), "", [0]], ["evening", w("Read about money"), w("dinner"), 10, w("One page"), "", [2, 6]],
];
const LIFE_MOST = 3, life1 = { open: "", idea: {}, off: false, aim: false };
const lifeNote = () => data.life || {}, lifeNew = () => !life1.off && !lifeNote().old, lifeOf = (id) => LIFE.find((x) => x.id === id);
/* Shown at once, and put back if it can't be saved. */
async function lifeKeep(patch, doc = "life") { const going = vKeep(patch, doc); drawLife(); const ok = await going; drawLife(); if (!ok) toast(t("That didn't save. Try again.")); return ok; }

/* ---- What is known ---- */
const lifeIdea = (name) => { const x = [...LIFE_IDEAS, ...HABIT_IDEAS].find((y) => y[1] === name), days = Array.isArray(x?.[6]) ? x[6] : null; return x && { ...ryFrom([...x.slice(0, 6), days ? false : x[6]]), ...(days && { days }) }; };
/* The habit of an area: the one it was given, or one from before that is among its ideas. */
function lifeHabit(id, all = ryAll()) {
  const note = lifeNote(), mine = note.habit?.[id], got = mine && all.find((h) => h.id === mine); if (got || mine || (note.on && own(note.on, id) === false)) return got || null;
  const used = Object.values(note.habit || {}), names = lifeOf(id).ideas.map((x) => bare(t(x))); return all.find((h) => !used.includes(h.id) && names.includes(bare(h.name))) || null;
}
/* In focus: what has a habit and wasn't put to rest. The career is, until somebody lets it rest. */
const lifeIn = (id) => own(lifeNote().on || {}, id) !== false && (id === "career" || Boolean(lifeHabit(id)));
const lifeRows = () => { const on = LIFE.filter((x) => lifeIn(x.id)); return { on, rest: LIFE.filter((x) => !on.includes(x)) }; };
const lifeWeek = (h, today = leadToday()) => { const n = ryCount(h, Lead.monday(today)), want = ryWant(h); return { n, want, text: t("{n} of {m} days", { n, m: want }) }; };
/* A time that is free on most of the next seven days: the one that was meant, or one close to it. */
function lifeTime(h) {
  if (!h.at) return null; const base = planBase(), days = [0, 1, 2, 3, 4, 5, 6].map((i) => Lead.plus(base.today, i)).filter((d) => ryOn(h, d)), taken = days.map((d) => dayHolds(d, base).meets.filter((x) => x.from !== undefined)), at = planMinutes(h.at), mins = h.mins || 10;
  const free = (from) => taken.filter((list) => !list.some((x) => x.from < from + mins && x.from + (x.mins || 30) > from)).length, best = [0, 15, 30, 45, 60, -15, -30, 90, -45].map((n) => at + n).filter((x) => x >= 0 && x + mins < 1440).map((from) => ({ from, n: free(from) })).sort((a, b) => b.n - a.n)[0]; return { at: Lead.clockText(best.from), n: best.n, of: days.length, moved: best.from !== at };
}

/* ---- What a tap does ---- */
/* A habit begins: it goes into the day, and its area into focus. Without a frame the day gets the usual one, which "My whole day" changes. */
async function lifeStart(id, habit) {
  const { on } = lifeRows(), pad0 = { habits: vPad().habits || [], frame: vPad().frame || null }, note = lifeNote(); if (!on.some((x) => x.id === id) && on.length >= LIFE_MOST) return lifeFull(id, habit); if (pad0.habits.length >= RY_MOST) { toast(t("There are as many habits as fit already. Take one out first.")); return false; }
  const fresh = !pad0.habits.some((h) => h.id === habit.id); if (!(await lifeKeep({ habits: fresh ? [...pad0.habits, habit] : pad0.habits, ...(!pad0.frame && { frame: { up: "06:30", bed: "22:30" } }) }, "pad"))) return false;
  if (!(await lifeKeep({ on: { [id]: true }, habit: { [id]: habit.id }, kept: { [id]: null }, since: { [id]: leadToday() } }))) { await lifeKeep({ habits: pad0.habits }, "pad"); return false; }
  toast(t("It stands in your day now: {what}", { what: habit.name }), async () => { await lifeKeep({ on: { [id]: note.on?.[id] ?? null }, habit: { [id]: note.habit?.[id] || null }, kept: { [id]: note.kept?.[id] || null }, since: { [id]: note.since?.[id] || null } }); await lifeKeep({ habits: pad0.habits }, "pad"); }); return true;
}
/* An area rests: its habit leaves the day and is remembered here. */
async function lifeRest(id, quiet = false) {
  const h = lifeHabit(id), note = lifeNote(), was = vPad().habits || [], mine = h && was.find((x) => x.id === h.id); if (!(await lifeKeep({ on: { [id]: false }, habit: { [id]: null }, ...(mine && { kept: { [id]: mine } }) }))) return false; if (mine && !(await lifeKeep({ habits: was.filter((x) => x.id !== h.id) }, "pad"))) { await lifeKeep({ on: { [id]: note.on?.[id] ?? null }, habit: { [id]: note.habit?.[id] || null }, kept: { [id]: note.kept?.[id] || null } }); return false; }
  if (!quiet) { toast(t("{area} rests now. Start it again any time.", { area: t(lifeOf(id).name) }), async () => { if (mine) await lifeKeep({ habits: was }, "pad"); await lifeKeep({ on: { [id]: note.on?.[id] ?? null }, habit: { [id]: note.habit?.[id] || null }, kept: { [id]: note.kept?.[id] || null } }); }); } return true;
}
function lifeFull(id, habit) {
  leadOpen(t("Three areas are enough at a time"), (body) => { const box = el("div", "sort-to"); body.append(el("p", "", t("Which one should rest, so that {area} can begin? Its habit is remembered.", { area: t(lifeOf(id).name) })), box); for (const x of lifeRows().on) box.append(leadButton(t(x.name), async (b) => { b.disabled = true; if (await lifeRest(x.id, true)) { leadClose(true); if (habit) await lifeStart(id, habit); else await lifeKeep({ on: { [id]: true } }); } b.disabled = false; })); }); return false;
}
const lifeOpen = (id) => { if (pgOn() && tab !== "life") return pgOpen(id); life1.open = id; life1.aim = false; if (tab !== "life") show("life"); drawLife(); $("life").scrollTop = 0; if (vPlace() !== "wide") $("life-back")?.focus({ preventScroll: true }); };

/* ---- Once a week ---- */
/* The weekly check (weekly.js) suggests one change. Simple counting, no Claude. A habit from that week is left alone. today: a day of the week that is looked at. */
function lifeSuggest(today = leadToday()) {
  const monday = Lead.monday(today), note = lifeNote(), all = lifeRows().on.map((x) => ({ x, h: lifeHabit(x.id) })).filter((y) => y.h && !((note.since?.[y.x.id] || "") >= monday)).map((y) => ({ ...y, ...lifeWeek(y.h, today), past: ryPast(y.h, today) })); if (!all.length) return null;
  const set = (h, change) => async () => { const was = vPad().habits || []; return lifeKeep({ habits: was.map((x) => (x.id === h.id ? { ...x, ...change } : x)) }, "pad"); };
  const gone = all.find((y) => !y.n && !y.past.at(-1)), low = all.filter((y) => y.n * 2 < y.want).sort((a, b) => a.n / a.want - b.n / b.want)[0], full = all.find((y) => y.n >= y.want && y.past.length >= 4 && y.past.every((n) => n >= y.want));
  if (gone) return { title: t("{habit} hasn't happened for two weeks", { habit: gone.h.name }), text: t("That says something about the habit, not about you. Let {area} rest, and start again when it fits.", { area: t(gone.x.name) }), yes: t("Let it rest"), run: () => lifeRest(gone.x.id, true) };
  if (low) { const less = Math.max(1, low.n + 1); return low.h.small ? { title: t("{habit}: {n} of {m} days", { habit: low.h.name, n: low.n, m: low.want }), text: t("Make it smaller from now on: {what}.", { what: low.h.small }), yes: t("Make it smaller"), run: set(low.h, { name: low.h.small, small: null, mins: low.h.mins ? Math.max(1, Math.min(5, low.h.mins)) : null }) } : { title: t("{habit}: {n} of {m} days", { habit: low.h.name, n: low.n, m: low.want }), text: less === 1 ? t("Aim for one day a week.") : t("Aim for {n} days a week.", { n: less }), yes: t("Aim lower"), run: set(low.h, { want: less }) }; }
  const rest = lifeRows().rest; if (full && rest.length) return { title: t("{habit} runs by itself", { habit: full.h.name }), text: t("Five good weeks. There is room for something new now."), yes: t("Look at {area}", { area: t(rest[0].name) }), area: rest[0].id, run: () => {} };
  return { title: t("A good week"), text: t("{list}. Keep it as it is.", { list: all.map((y) => `${y.h.name}: ${y.text}`).join(", ") }), plain: true };
}
/* The notes are only here. Once a month the page asks for a copy as a file. */
function lifeCopy(today = leadToday()) { const { copied, later } = lifeNote(); if (lead.demo || Lead.gap(syncDay(), today) < COPY_DAYS || (copied && Lead.gap(copied, today) < (OWN_APP ? COPY_DAYS : 30)) || (later && Lead.gap(later, today) < (OWN_APP ? 3 : 7)) || !(vPad().habits || []).length && !(leadState()?.items && Object.keys(leadState().items).length)) return null; return { title: copied ? t("Time for a new copy") : t("Keep a copy of your notes"), text: t("A file that you own, whatever happens to this page. It takes a few seconds."), yes: t("Save a copy"), run: () => copyFile(), no: t("Later"), not: () => lifeKeep({ later: today }) }; }

/* ---- The page ---- */
const lifeDots = (h) => { const { n, want } = lifeWeek(h), box = el("span", "life-dots"); box.setAttribute("aria-hidden", "true"); for (let i = 0; i < want; i++) box.append(el("i", i < n ? "is-on" : "")); return box; };
function lifeRow(x, on, week) {
  const li = el("li", `life-row${on ? "" : " is-rest"}`), h = on ? lifeHabit(x.id) : null, b = leadButton("", () => lifeOpen(x.id)); b.dataset.keep = `life-${x.id}`; li.dataset.area = x.id; if (vPlace() === "wide" && life1.open === x.id) { li.classList.add("is-open"); b.setAttribute("aria-current", "true"); }
  b.append(el("b", "", t(x.name))); if (on) { const what = el("span", "life-what"), n = areaTasks(week[x.id]); what.append(el("span", "", h ? ryName(h, leadToday()) : nextMove().title)); if (n) what.append(el("small", "", n)); b.append(what); } if (h) { b.append(lifeDots(h), el("small", "", lifeWeek(h).text)); } else b.append(el("small", "", on ? t("Next step") : t("Start"))); li.append(b); return li;
}
function lifeDay(h, today) {
  const monday = Lead.monday(today), box = el("div", "life-week"); box.setAttribute("role", "group"); box.setAttribute("aria-label", t("This week")); for (let i = 0; i < 7; i++) { const d = Lead.plus(monday, i), done = ryDone(h, d), b = leadButton("", () => ryTick(h, d).then(() => drawLife()), done ? "is-on" : ""), name = nice(d, { weekday: "short" }); b.dataset.keep = `ld${i}`; b.disabled = d > today; if (d === today) b.classList.add("is-now"); if (!ryOn(h, d)) b.classList.add("is-free"); b.setAttribute("aria-pressed", String(done)); b.setAttribute("aria-label", nice(d, { weekday: "long", day: "numeric", month: "long" })); b.append(el("small", "", name), el("i", "", done ? "✓" : "")); box.append(b); } return box;
}
/* In the calendar, with its own reminder each week again: straight away if it is connected and the habit has a time. */
function lifeRemind(h) {
  const key = `h-${h.id}`, x = ryEvents().find((y) => y.id === h.id); if (calNote().puts?.[key]) return [el("p", "soft life-said", t("It is in your calendar, with a reminder.")), leadButton(t("Take it out"), (b) => calTry(b, () => calTake(key), t("It is out of your calendar.")).then(() => drawLife()), "link")];
  return [null, leadButton(calCan() && x ? t("Put it into my calendar") : t("Remind me"), (b) => (calCan() && x ? calTry(b, () => calPut(key, { what: "habit", title: x.title, date: x.date, from: x.from, mins: x.mins, days: x.days, about: x.more, lead: 0 }), t("In your calendar, with a reminder.")).then(() => drawLife()) : ryRemind()), "main")];
}
const lifeWant = (x) => {
  const said = own(lifeNote().want || {}, x.id) || "", line = el("p", "life-want"); if (!life1.aim) { const b = vKept(leadButton(said ? t("What I want: {what}", { what: said }) : t("Say what you want from it"), () => { life1.aim = true; drawLife(); $("life-aim")?.focus(); }, "link"), "life-aim-go"); if (said) b.title = t("Change"); line.append(b); return line; }
  const form = el("form", "add"), box = form.appendChild(el("input")), go = form.appendChild(el("button", "", t("Save"))); go.type = "submit"; box.id = "life-aim"; box.maxLength = 120; box.value = said; box.placeholder = t(x.hint); box.setAttribute("aria-label", t("What I want")); form.onsubmit = (event) => { event.preventDefault(); life1.aim = false; lifeKeep({ want: { [x.id]: box.value.trim() || null } }); }; return form;
};
function lifePanel(x) {
  const on = lifeIn(x.id), h = on ? lifeHabit(x.id) : null, today = leadToday(), out = [el("h2", "", t(x.name)), lifeWant(x)], row = el("div", "row life-go"), foot = el("div", "row life-foot"), doors = x.doors().map(([name, run]) => leadButton(name, run, "link"));
  if (x.id === "career" && on) { const move = nextMove(); out.push(el("h3", "", t("Next step")), el("p", "life-main", move.title), el("p", "soft", working || trouble || move.text)); const go = leadButton(move.button, () => { talk.soon = false; move.aloud ? aloud(move.run) : move.run(); }, "main"); go.disabled = Boolean(working); row.append(go, leadButton(t("Open Growth"), () => show("growth"), "link")); out.push(row); }
  if (h) {
    const { n, want } = lifeWeek(h), hard = h.small && h.small !== h.name; out.push(el("h3", "", t("The habit")), el("p", "life-main", h.name), el("p", "soft", [h.at || (h.after ? t("after {what}", { what: h.after }) : ""), h.mins ? leadLong(h.mins) : "", hard ? t("on a hard day: {what}", { what: h.small }) : ""].filter(Boolean).join(" · ")), lifeDay(h, today), el("p", "soft", n >= want ? t("{n} of {m} this week. That is enough.", { n, m: want }) : t("{n} of {m} this week. One missed day breaks nothing.", { n, m: want })));
    const [said, remind] = lifeRemind(h); if (said) out.push(said); if (x.id === "learning") { row.append(leadButton(t("Start today's ten minutes"), () => startMode("next"), "main")); remind.className = "link"; } if (x.id === "career") { remind.className = "link"; foot.append(remind); } else { row.append(remind); out.push(row); }
    foot.append(leadButton(t("Change"), () => ryEdit(h), "link"));
  } else if (x.id !== "career" || !on) {
    const kept = own(lifeNote().kept || {}, x.id), ideas = [...(kept ? [kept] : []), ...x.ideas.map(lifeIdea).filter((y) => y && bare(y.name) !== bare(kept?.name || ""))], at = (life1.idea[x.id] || 0) % ideas.length, one = ideas[at], time = lifeTime(one), habit = time ? { ...one, at: time.at } : one, days = (one.days?.length || 7) === 7 ? t("every day") : one.days.length === 5 && !one.days.includes(0) ? t("on workdays") : one.days.map((d) => new Date(Date.UTC(2026, 1, 1 + d, 12)).toLocaleDateString(words.code, { weekday: "long", timeZone: "UTC" })).join(", ");
    out.push(el("h3", "", at === 0 && kept ? t("Where you stopped") : t("One small habit to begin with")), el("p", "life-main", one.name), el("p", "soft", [time ? time.at : one.after ? t("after {what}", { what: one.after }) : "", one.mins ? leadLong(one.mins) : "", days].filter(Boolean).join(" · "))); if (time) out.push(el("p", "soft", time.n === time.of ? t("{time} is free on all of the next days.", { time: time.at }) : t("{time} is free on {n} of the next {m} days.", { time: time.at, n: time.n, m: time.of }))); if (one.small) out.push(el("p", "soft", t("On a hard day: {what}", { what: one.small })));
    row.append(vKept(leadButton(t("Start with this"), async (b) => { b.disabled = true; await lifeStart(x.id, { ...habit, id: kept && at === 0 ? kept.id : newId() }); b.disabled = false; }, "main"), "life-begin"), ...(ideas.length > 1 ? [vKept(leadButton(t("Another idea"), () => { life1.idea[x.id] = at + 1; drawLife(); }, "link"), "life-next")] : []), vKept(leadButton(t("My own"), () => lifeOwn(x), "link"), "life-own")); out.push(row);
    if (x.id === "career") foot.append(leadButton(t("Take it into focus"), () => (lifeRows().on.length >= LIFE_MOST ? lifeFull(x.id) : lifeKeep({ on: { career: true } })), "link"), leadButton(t("Open Growth"), () => show("growth"), "link"));
  }
  if (on) { out.push(...areaPanel(x)); foot.append(leadButton(t("Add a task"), () => areaAdd(x), "link")); } if (!on || x.id !== "health") foot.append(...doors); /* in focus, the whole day is reached from the day itself */ if (on) foot.append(leadButton(t("Let it rest"), () => lifeRest(x.id), "link")); out.push(foot); return out;
}
/* A habit in one's own words, with only what is needed. The rest can be changed later. */
function lifeOwn(x) {
  leadOpen(t("My own habit"), (body) => body.append(leadForm([["name", t("What do you want to do?"), "text", { max: 60 }], ["after", t("Right after"), "text", { max: 60, hint: t("breakfast"), why: t("Something that happens every day anyway. It reminds you better than a plan to do it some time.") }], ["at", t("At a fixed time instead"), "time"], ["small", t("Small version for a hard day"), "text", { max: 60, hint: t("One page") }]], { name: "", after: "", at: "", small: "" }, { go: t("Start with this"), run: async (v) => {
    const name = v.name.trim(); if (!name) throw { say: w("Something is missing here."), field: "name" }; const n = v.at ? planMinutes(v.at) : /breakfast|getting up|wake/i.test(v.after) ? 400 : /dinner|supper|bed|work/i.test(v.after) ? 1200 : 780, part = n < 540 ? "morning" : n < 1080 ? "day" : "evening"; setTimeout(() => lifeStart(x.id, { id: newId(), name, part, days: RY_ALL, ...(v.after.trim() && { after: v.after.trim() }), ...(v.at && { at: v.at }), ...(v.small.trim() && { small: v.small.trim() }) })); } })));
}
function drawLife() {
  if (loaded && pgOn()) pgFresh(); if (!loaded || tab !== "life") return; const wide = vPlace() === "wide", { on, rest } = lifeRows(), today = leadToday(), x = lifeOf(life1.open) || (wide ? on[0] || LIFE[0] : null); if (wide) life1.open = x.id; if ($("life-side").contains(document.activeElement) && document.activeElement.id === "life-aim" && life1.aim) return;
  $("life-head").hidden = $("life-list").hidden = !wide && Boolean(x); $("life-side").hidden = !x; $("life-sum").textContent = t("{n} in focus, {m} resting", { n: on.length, m: rest.length });
  leadKeep($("life-ask"), () => { const week = !wide && x ? null : wcDue(true) && wcAsk(), a = !wide && x ? null : week ? { title: week.title, text: week.text, yes: week.button, run: week.run, no: week.second[0], not: week.second[1] } : lifeCopy(today); $("life-ask").hidden = !a; if (!a) return []; const row = el("div", "row"); row.append(vKept(leadButton(a.yes, async (b) => { b.disabled = true; await a.run(); b.disabled = false; }), "life-yes"), vKept(leadButton(a.no, a.not, "link"), "life-no")); return [el("h2", "", a.title), el("p", "", a.text), row]; });
  leadKeep($("life-on"), () => ((week) => on.map((y) => lifeRow(y, true, week)))(areaWeek(planBase()))); $("life-rest-name").hidden = !rest.length; leadKeep($("life-rest"), () => rest.map((y) => lifeRow(y, false)));
  leadKeep($("life-side"), () => { if (!x) return []; const back = wide ? null : leadButton(t("Life"), () => { const was = life1.open; life1.open = ""; drawLife(); $("life").querySelector(`[data-keep=life-${was}]`)?.focus({ preventScroll: true }); }, "link"); if (back) { back.id = "life-back"; back.prepend(vIcon("M14 6l-6 6 6 6")); back.setAttribute("aria-label", t("Back to Life")); } return [back, ...lifePanel(x)]; });
}
/* The old page and the new one: nothing is lost either way, the habits stay in the day. */
const lifeSwitch = async (old) => { if (!(await vKeep({ old: old || null }, "life"))) return; life1.open = ""; show(old ? "growth" : "life"); toast(old ? t("Growth is back as it was. Your habits stay in your day.") : t("Life is on. Growth stands behind Career."), () => lifeSwitch(!old)); };
$("life-old").onclick = () => lifeSwitch(true); $("life-new").onclick = () => lifeSwitch(false); $("life-ai").onclick = () => aiSheet(); $("life-copy").onclick = () => copyFile(); $("life-whole").onclick = () => ryDoor(); $("life-week").onclick = () => openWeek(); $("growth-life").onclick = () => show("life");

/* ---- In the evening ---- */
/* How the day was: one tap in the evening. After a hard one the next day begins with the small versions, unless they say otherwise. */
const LIFE_MOODS = [["good", w("Good")], ["okay", w("Okay")], ["hard", w("Hard")]];
function lifeMood(body, today) {
  const box = body.appendChild(el("div", "life-mood")), row = el("div", "picks"); box.append(el("h3", "", t("How was today?")), row); let mood = own(lifeNote().mood || {}, today) || ""; const draw = () => row.replaceChildren(...LIFE_MOODS.map(([id, name]) => { const b = leadButton(t(name), () => { mood = mood === id ? "" : id; lead.sheet.dirty = true; draw(); }); b.setAttribute("aria-pressed", String(mood === id)); return b; })); draw(); return () => mood;
}
async function lifeMoodKeep(today, mood) { if (!mood || mood === own(lifeNote().mood || {}, today)) return; await vKeep({ mood: { [today]: mood } }, "life"); const next = Lead.plus(today, 1); if (mood === "hard" && ryAll().some((h) => h.small) && !ryHard(next) && await vKeep({ hard: { [next]: true } }, "pad")) toast(t("Rest well. Tomorrow only the small versions count."), () => vKeep({ hard: { [next]: null } }, "pad")); }
function drawLifeFrame() { const on = lifeNew(), nav = $("nav-growth"); nav.hidden = oneTab(); $("nav-today").textContent = oneTab() ? t("My day") : t("Plan"); $("life-apart").textContent = oneTab() ? t("Life in its own tab") : t("Everything in one tab"); document.body.classList.toggle("one-tab", oneTab()); nav.textContent = on ? t("Life") : t("Growth"); if ((nav.nextElementSibling === $("nav-slides")) !== on) on ? $("nav-slides").before(nav) : $("nav-slides").after(nav); $("growth-life").hidden = !on || tab !== "growth"; $("life-new").hidden = on; if (tab === "life" && loaded && !on) return show("growth"); drawLife(); }
