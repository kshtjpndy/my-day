"use strict";
/* My day: at most three things that matter, each with a time and a cue, and a two-minute close in the evening
   that keeps what is worth keeping. A day is saved under its date. */
const EVENING = 17; // from this hour the day is closed, and planning means tomorrow
const dayOf = (date = day()) => data.days.find((d) => d.id === date);
const planFor = () => (plan1.date > day() ? plan1.date : new Date().getHours() >= EVENING ? shift(1) : day());
const changeDay = (d, patch) => write(() => db.doc(`days/${d.id}`).update(patch));
const longDay = { weekday: "long", day: "numeric", month: "long" };

/* What the day asks for: a plan on workday mornings, a close in the evening. "Not now" rests it until the next day. */
function dayMove() {
  const hour = new Date().getHours(), week = new Date().getDay(), d = dayOf();
  if (weekDue() && wcOn()) return wcAsk();
  if (weekDue()) return { title: t("Look back at your week"), text: t("What got done, what slipped, and what comes first next week. About five minutes."), button: t("Review my week"), run: () => openWeek(), second: [t("Not now"), () => keepAbout({ noWeek: day() }).then(drawToday)] };
  const close = readyClosing(), quiet = pgOn(); if (close) return quiet ? null : close; /* on My day it waits under More */
  if (d) {
    if (quiet || d.closed || hour < EVENING) return null;
    return { title: t("Close your day"), text: t("Two minutes: what got done, what is worth keeping as proof, and your first move tomorrow."), button: t("Close my day"), run: () => closeDay(d), second: [t("Just close it"), () => shutDay(d)] };
  }
  if (hour < 4 || hour >= EVENING || week === 0 || week === 6 || data.about.noDay === day() || data.about.intake === day() || workTop().length) return null; // with work to choose from, today has its priorities already
  return { title: t("Plan your day"), text: t("Tell me your meetings and worries. You get at most three priorities, each with a time and a cue. About three minutes."), button: t("Plan my day"), run: () => planDay(), second: [t("Not now"), () => keepAbout({ noDay: day() }).then(drawToday)], plan: true };
}
const shutDay = (d) => changeDay(d, { closed: Date.now() }).then((ok) => ok && toast(t("Day closed. Rest well."), () => changeDay(d, { closed: null })));

/* ---- The plan ---- */
/* What an item of the plan does, a step or a task, is done with it. A step that was brought into Work counts there, so only its task is closed.
   A task that still has something open is left, because only the person can close it; that is said. false: it couldn't be saved. */
const taskOf = (id) => { const x = id && lead.own?.s.ready ? own(lead.own.s.state.items, id) : null; return x && Lead.isOpen(x) ? x : null; };
async function endStep(id, quiet = false) {
  const moved = id && broughtIn("steps", id) ? LeadImport.idOf("steps", id) : "", there = moved ? Lead.live(own(lead.own.s.state.items, moved) || { gone: true }) : false, step = data.steps.find((s) => s.id === id && !s.done), task = there ? taskOf(moved) : taskOf(id);
  if (task) { try { await leadDo({ op: "finish", id: task.id }, { store: lead.own, quiet, said: t("Done: {title}", { title: task.title }) }); return true; } catch (e) { toast(t("The task \"{title}\" is still open. {why}", { title: task.title, why: leadError(e) })); return Boolean(e?.say) && !["away", "broken", "busy", "stale", "slow", "unclear", "alone"].includes(e.code); } }
  if (there || !step) return true; return quiet ? write(() => db.doc(`steps/${id}`).update({ done: true, doneAt: day() })) : finish(step, true);
}
function tickDay(d, i, done) {
  const items = d.items.map((item, n) => (n === i ? { ...item, done } : item));
  return changeDay(d, { items }).then((ok) => { if (!ok || !done) return; if (items[i].step) endStep(items[i].step); else toast(t("Done: {title}", { title: planTitle(items[i].text) }), () => tickDay({ ...d, items }, i, false)); });
}
const lengthText = (n) => (n >= 60 && n % 60 === 0 ? (n === 60 ? t("1 hour") : t("{n} hours", { n: n / 60 })) : t("{n} min", { n }));
/* What belongs to the plan of a day besides its hours. What is to do stands in the hours above; only a plan that isn't shown there lists it here. */
function dayCard(d) {
  const card = el("article", "card day"), done = d.items.filter((item) => item.done).length, away = d.closed || d.id !== planDate();
  card.append(el("h3", "", d.id === day() ? t("Plan of the day") : nice(d.id, longDay)), el("p", "soft", d.closed ? t("Closed. {done} of {n} done", { done, n: d.items.length }) : t("{done} of {n} done", { done, n: d.items.length })));
  if (away) { const list = card.appendChild(el("ul", "day-list")); d.items.forEach((item) => list.appendChild(el("li", item.done ? "done" : "", [item.time, item.text].filter(Boolean).join(" ")))); }
  if (d.guard && !d.closed) card.append(el("p", "", t("If the day gets away from you: {what}", { what: d.guard })));
  if (d.note) card.append(el("p", "", d.note));
  if (d.next) card.append(el("p", "", t("First move tomorrow: {what}", { what: d.next })));
  if (d.later?.length) { const box = card.appendChild(el("details")); box.append(el("summary", "", t("What can wait"))); const wait = box.appendChild(el("ul")); d.later.forEach((text) => wait.append(el("li", "", text))); }
  const row = card.appendChild(el("div", "row"));
  const add = (name, run, className = "") => { const button = row.appendChild(el("button", className, name)); button.onclick = run; };
  if (!d.closed) {
    if (d.id === day()) add(t("Close my day"), () => closeDay(d));
    add(t("Change the plan"), () => planDay("", d.id), "link");
    if ((saver || calCan()) && d.items.some((item) => item.time)) add(t("Add to my calendar"), () => (calCan() ? calDayPlan(d) : dayToCalendar(d)), "link");
  }
  const { id, ...body } = d;
  row.append(remove(`days/${id}`, d, nice(id, longDay)));
  return card;
}
/* asked: the card on top asks for the plan already, so the button isn't there twice. */
function drawDays(asked = false) {
  const target = planFor(), own = !lead.demo && !privHidden() /* the words of the coach */, shown = own ? [...new Set([dayOf(planDate()), dayOf(target)])].filter(Boolean) : [];
  $("days-box").hidden = !shown.length; $("days").replaceChildren(...shown.map(dayCard)); $("days-sum").textContent = shown[0] ? t("{done} of {n} done", { done: shown[0].items.filter((x) => x.done).length, n: shown[0].items.length }) : "";
  drawDayGo();
}
/* The way to a plan, or to a new order of a day that has one. It is put together from the tasks (ready.js); without any, the coach is asked. */
function drawDayGo(base = planBase(), day1 = dayHolds(planDate(), base), asked = !$("day-ask").hidden && !$("day-ask-text").className /* the real start asks for something else */) {
  const go = $("day-go"), late = !(plan1.date > day()) && new Date().getHours() >= EVENING, target = base.ready && late ? nextWorkday(day()) : planFor(), fix = readyCan(base, day1); go.hidden = lead.demo || Boolean(ready1.plan) || (asked && (fix || target === day())) || (!fix && Boolean(dayOf(target)));
  go.textContent = fix ? t("Fix my day") : target === day() ? t("Plan my day") : target === shift(1) ? t("Plan tomorrow") : t("Plan {day}", { day: nice(target, { weekday: "long" }) }); go.onclick = () => (fix ? readyOpen("fix", day()) : base.ready ? readyOpen("plan", target) : planDay());
}

/* A calendar file with the times of the plan. For whoever hasn't connected one (calendar.js). */
function calendarOf(d) {
  const safeText = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\s*\n\s*/g, " "), stamp = (date) => date.toISOString().replace(/[-:]|\.\d+/g, "");
  const events = d.items.filter((item) => item.time).map((item, i) => {
    const from = new Date(`${d.id}T${item.time}:00`), to = new Date(from.getTime() + (item.minutes || 30) * 60000);
    return ["BEGIN:VEVENT", `UID:${d.id}-${i}@career-coach`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(from)}`, `DTEND:${stamp(to)}`, `SUMMARY:${safeText(item.text)}`, ...(item.cue ? [`DESCRIPTION:${safeText(item.cue)}`] : []), "END:VEVENT"];
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Career coach//EN", ...events.flat(), "END:VCALENDAR", ""].join("\r\n");
}
const dayToCalendar = (d) => saveFile(`my-day-${d.id}.ics`, calendarOf(d));

/* ---- The two conversations ---- */
function planDay(text = "", date = planFor()) {
  if (control) return show("coach");
  begin({ id: "day", name: t("Plan: {date}", { date: nice(date, longDay) }) });
  chat.day = date;
  show("coach");
  send(text || (date === day() ? t("Plan my day.") : t("Plan this day with me: {date}.", { date: nice(date, longDay) })));
}
function closeDay(d) {
  if (control) return show("coach");
  if (reopen((c) => c.mode === "close" && c.day === d.id && !c.finished)) { if (talk.on) yourTurn(); return; }
  begin({ id: "close", name: t("Close: {date}", { date: nice(d.id, longDay) }) });
  chat.day = d.id;
  show("coach");
  send(t("Let's close the day."));
}
function dayRule(from) {
  const d = dayOf(from.day);
  if (from.mode === "close") return `Close their day (${from.day}) in about two minutes. Its plan is in the notes, with what they ticked off. Now it is ${new Date().toTimeString().slice(0, 5)}.
First message: one line on what the ticks show, then one short question about the most important thing that is open or what came of it. At most three short questions in all, one at a time: what happened; what went well or got in the way; the first move tomorrow. No guilt and no praise for its own sake. If something slipped, find the cause and make it smaller. If they are tired or say that is all, stop asking and close.
Notice what is worth keeping: a decision they made, a result, feedback from someone. Offer it as evidence or a win, in their words, without names or confidential figures.
Then end with one line of what the day taught and suggest saving: {"close":{"ticks":[1,3],"note":"what the day taught, in one line","next":"the first move tomorrow, small enough to start in two minutes"},"done":["step id"],"wins":["..."],"evidence":[...],"steps":[...]}. "ticks" are the numbers of the plan's items that are done, counting those already ticked. Leave out what is empty.`;
  const plan = from.day === day() ? `today. Now it is ${new Date().toTimeString().slice(0, 5)}, so plan only the time that is left` : from.day;
  return `Plan one day with them: ${plan}.${d ? " There is already a plan for it in the notes: change it as they ask and keep the rest." : ""}
Do the work first: your first reply holds a complete draft, even if they told you little. Never start with a question, and never invent a meeting or a deadline.
- At most three priorities, best first. Take them from what they just told you, late and open steps, the next stop of a big moment, a waiting presentation or session, and what the last days left open. At least one must move their career goal; say in a few words how. The others may be plain work.
- Each is one piece of work they can finish in one sitting: starts with a verb, says what will exist afterwards, and has honest minutes. Give a time only where it fits around what they told you.
- Each has a cue in their words: "When [something that surely happens in their day], I will [first small action]."
- Leave air: fill at most half of the free time. Name what can wait. For a day that gets away from them, give the one thing to still do, in a ten-minute version.
- If what they want doesn't fit in the day, say so plainly and say what you would drop.
Write it short: the three as a numbered list, then what can wait, then one short question: what could get in the way, or what is wrong here. After their answer, give the changed plan once and stop.
In every message with a plan, suggest saving all of it: {"day":{"items":[{"text":"...","minutes":30,"time":"HH:MM, 24-hour, or leave out","cue":"When ..., I will ...","step":"the id of the open step it does, or leave out"}],"guard":"the ten-minute version of the one thing","later":["what can wait"]}}. Suggest new steps only for something that needs another day.`;
}
/* Plans, for Claude. */
function dayNotes(from) {
  const tell = (d) => `${d.id}${d.closed ? ", closed" : ""}: ${d.items.map((item, i) => `${i + 1}. ${item.text}${item.time ? ` at ${item.time}` : ""}${item.minutes ? `, ${item.minutes} min` : ""}${item.done ? " [done]" : d.settled?.includes(item.text) ? " [moved to the list or let go]" : " [not ticked]"}`).join("; ")}${d.note ? `. Learned: ${d.note}` : ""}${d.next ? `. First move for the next day: ${d.next}` : ""}`;
  const mine = from?.day && dayOf(from.day), rest = data.days.filter((d) => d !== mine).sort((a, b) => b.id.localeCompare(a.id)).slice(0, 5);
  return `${ryNotes(from?.day || day())}${calTimes(from?.day || day())}${mine ? `\nThe plan of the day this chat is about:\n${tell(mine)}${mine.guard ? `. Ten-minute version: ${mine.guard}` : ""}\n` : ""}\nDay plans${mine ? ", other days" : ""}:\n${rest.map((d) => `- ${tell(d)}`).join("\n") || "(none yet)"}`;
}
/* ---- What Claude suggests, checked ---- */
function readDay(value) {
  if (!plain(value) || !Array.isArray(value.items)) return null;
  const items = value.items.filter((item) => plain(item) && string(item.text)).slice(0, 3).map((item) => ({
    text: string(item.text, 300), minutes: between(item.minutes, 5, 480) ? item.minutes : null, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : null,
    cue: string(item.cue, 300), step: openSteps().some((s) => s.id === item.step) || (typeof item.step === "string" && taskOf(item.step)) ? item.step : "", done: false }));
  if (!items.length) return null;
  return { items, guard: string(value.guard, 400), later: (Array.isArray(value.later) ? value.later : []).map((x) => string(x, 200)).filter(Boolean).slice(0, 6) };
}
const dayLines = (plan) => plan.items.map((item, i) => `${i + 1}. ${item.text}${[item.time, item.minutes && lengthText(item.minutes)].filter(Boolean).length ? ` (${[item.time, item.minutes && lengthText(item.minutes)].filter(Boolean).join(", ")})` : ""}`).join("\n");
function readClose(value, d) {
  if (!plain(value) || !d) return null;
  const ticks = (Array.isArray(value.ticks) ? value.ticks : []).filter((n) => between(n, 1, d.items.length));
  return { ticks, note: string(value.note, 600), next: string(value.next, 300) };
}
/* A new plan for the same day keeps what was already ticked off. */
const keepDay = (plan, date) => { const old = dayOf(date); return write(() => db.doc(`days/${date}`).set({ ...plan, items: plan.items.map((item) => ({ ...item, done: Boolean(old?.items.some((x) => x.done && bare(x.text) === bare(item.text))) })), closed: null, at: old?.at || Date.now() })); };
async function endDay({ ticks, note, next }, d) {
  const items = d.items.map((item, i) => ({ ...item, done: item.done || ticks.includes(i + 1) }));
  if (!(await changeDay(d, { items, note, next, closed: Date.now() }))) return false;
  for (const item of items) if (item.done && item.step && !(await endStep(item.step, true))) return false;
  return true;
}
