"use strict";
/* What helps to go on: one question about what was left behind, two tasks that say the same, the first small step of a task, and another day for it.
   Nothing here moves, joins or closes anything by itself: the app asks, the person taps, and one tap takes it back. */

/* ---- What a passed day left behind ---- */
const LEFT_DAYS = 30; // how far back is looked
/* Open points of earlier plans, what could wait there, and the first move that was noted for the next day. What stands elsewhere by now, was done, or was decided, isn't asked again. */
function leftOver(base = planBase()) {
  if (!base.own || !base.ready) return []; const { s } = base, today = day(), out = [], known = new Set([...Object.values(s.items).map((x) => x.title), ...data.steps.map((x) => x.text), ...data.days.filter((d) => d.id >= today).flatMap((d) => d.items.map((x) => x.text))].map(bare)), linked = (id) => Boolean(id) && (data.steps.some((x) => x.id === id) || Boolean(own(s.items, id)) || Boolean(own(s.items, LeadImport.idOf("steps", id))));
  const days = data.days.filter((d) => d.id < today && Lead.gap(d.id, today) <= LEFT_DAYS).sort((a, b) => b.id.localeCompare(a.id));
  days.forEach((d, i) => { const settled = new Set((d.settled || []).map(bare)), add = (text, kind) => { const key = bare(text); if (!key || known.has(key)) return; known.add(key); if (!settled.has(key)) out.push({ day: d.id, text, kind }); }; d.items.filter((x) => x.done).forEach((x) => known.add(bare(x.text))); d.items.forEach((x) => { if (!x.done && !linked(x.step) && !privLine(x)) add(x.text, "point"); }); if (!i && d.next && !(privHidden() && privSign(d.next))) add(d.next, "next"); (d.later || []).forEach((x) => { if (!(privHidden() && privSign(x))) add(x, "wait"); }); });
  return out.sort((a, b) => (a.kind === "wait") - (b.kind === "wait")); // what was planned comes before what could wait anyway
}
/* Keeps with the day what was decided about it, so that it is asked once. */
const leftMark = (list, on = true) => write(async () => { for (const id of new Set(list.map((x) => x.day))) { const d = dayOf(id), mine = list.filter((x) => x.day === id).map((x) => x.text); if (d) await db.doc(`days/${id}`).update({ settled: [...(d.settled || []).filter((x) => !mine.includes(x)), ...(on ? mine : [])].slice(-30) }); } });
/* to: today, later or gone. What goes on becomes a task of its own; that comes first, so that nothing is lost if the second part can't be saved. */
async function leftGo(list, to) {
  const one = planTitle(list[0].text, 60), say = to === "gone" ? t("Let go: {title}", { title: one }) : list.length > 1 ? t("{n} things wait in the backlog.", { n: list.length }) : to === "today" ? t("For today: {title}", { title: one }) : t("Into the backlog: {title}", { title: one }); let made = "";
  if (to === "today" && beginFull(leadToday())) return false;
  if (to !== "gone") try { const got = await leadDo(list.flatMap((x, i) => [{ op: "addItem", title: x.text, state: "backlog" }, ...(to === "today" ? [{ op: "pin", id: { ref: i + 1 }, day: leadToday() }] : [])]), { store: lead.own, quiet: true, label: say }); made = got.receipt?.id || ""; } catch (e) { toast(leadError(e)); return false; }
  if (!(await leftMark(list))) return false;
  toast(say, async () => { if (made) try { await lead.own.undo(made); } catch (e) { return toast(leadError(e)); } if (await leftMark(list, false)) toast(t("Taken back.")); }); return true;
}
/* A day has room for three things that were set for it by hand. */
function beginFull(date, but = "") { const full = (leadRaw().pins[date] || []).filter((x) => x !== but && Lead.isOpen(leadRaw().items[x] || { state: "done" })).length >= 3; if (full) toast(date === leadToday() ? t("Three things are set for today already. Finish one first, or choose another day.") : t("Three things are set for that day already. Choose another day.")); return full; }

/* ---- Two tasks that say the same ---- */
const twin1 = { state: null, apart: null, found: null }, twinKey = (a, b) => [a, b].sort().join("+");
/* Only what can be joined without a loss: both are the person's own, open, whole tasks without risk, and nothing waits for them. */
const twinFree = (s, x) => Lead.isOpen(x) && Lead.isMine(x) && !x.parent && !x.give && !x.series && !Lead.isGroup(s, x.id) && !Lead.isCritical(s, x) && !["waiting", "blocked"].includes(x.state) && !(x.deps || []).length;
function twinsOf({ s, ready, own: mine }) {
  if (!ready || !mine) return null; const apart = data.about.apart || ""; if (twin1.state === s && twin1.apart === apart) return twin1.found; Object.assign(twin1, { state: s, apart, found: null });
  const no = new Set(apart.split(" ")), held = new Set(Object.values(s.items).filter(Lead.isOpen).flatMap((x) => x.deps || [])), planned = (x) => (x.sessions || []).some((y) => !y.done), all = Object.values(s.items).filter((x) => twinFree(s, x) && !held.has(x.id)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 300).map((x) => [x, backWords(x.title)]).filter(([, y]) => y.size >= 3);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const [a, p] = all[i], [b, q] = all[j]; if (no.has(twinKey(a.id, b.id)) || !backSame(p, q) || (planned(a) && planned(b)) || (a.project && b.project && a.project !== b.project)) continue; return (twin1.found = planned(a) || (!planned(b) && (a.list || []).length > (b.list || []).length) ? [a, b] : [b, a]); } // the older one stays, unless the other has more to it
  return null;
}
/* The first one stays. It takes over the earlier date and everything the second one has more. */
function twinJoin(s, a, b) {
  const set = {}, due = [a.due, b.due].filter(Boolean).sort()[0] || "", prio = Math.min(a.prio ?? 9, b.prio ?? 9), notes = [a.notes, bare(a.title) === bare(b.title) ? "" : t("Also noted as: {title}", { title: b.title }), b.notes].filter(Boolean).join("\n").slice(0, 8000), have = new Set((a.list || []).map((x) => bare(x.text)));
  if (due !== (a.due || "")) set.due = due; if (prio !== (a.prio ?? 9)) set.prio = prio; if (b.urgent && !a.urgent) Object.assign(set, { urgent: true, urgentWhy: b.urgentWhy || "" }); if (notes !== (a.notes || "")) set.notes = notes; for (const k of ["effort", "project", "goal", "next"]) if (!a[k] && b[k]) set[k] = b[k];
  return [...(Object.keys(set).length ? [{ op: "editItem", id: a.id, set }] : []), ...(b.list || []).filter((x) => !x.done && !have.has(bare(x.text))).map((x) => ({ op: "addCheck", id: a.id, text: x.text })), ...Object.keys(s.pins).filter((d) => d >= leadToday() && s.pins[d].includes(b.id)).flatMap((d) => [{ op: "pin", id: b.id, day: d, on: false }, ...(s.pins[d].includes(a.id) ? [] : [{ op: "pin", id: a.id, day: d }])]), ...(b.state === "doing" && a.state !== "doing" ? [{ op: "state", id: a.id, to: "doing" }] : []), { op: "cancel", id: b.id, why: t("Joined with: {title}", { title: a.title }).slice(0, 480) }];
}

/* ---- One question at a time ---- */
/* Only one card asks at a time. First what a passed day left, then two tasks that look the same, then a task whose day has passed or that has stood for long. */
function askNow(base) {
  const left = leftOver(base); if (left.length) return { kind: "left", left }; const twins = twinsOf(base); if (twins) return { kind: "twins", twins }; const old = base.own && $("day-ask").hidden ? backAsks(base).filter((x) => x.rank) : []; return old.length ? { kind: "old", x: old[0].item, why: old[0].why, n: old.length } : null;
}
function drawAskOne(base = planBase()) {
  drawSlipLine(); drawDayAsk(); const box = $("ask-one"), ask = planDate() === leadToday() && !readyFirst(base) ? realLets(askNow(base), base) : null; box.hidden = !ask; drawReal(base); if (!ask) return void box.replaceChildren(); if (box.hidden) return; $("slip-line").hidden = $("day-ask").hidden = true; let waits = false;
  const go = (text, run, look = "") => { const b = leadButton(text, async (n) => { if (waits) return; waits = true; const all = [...box.querySelectorAll("button")]; all.forEach((y) => { y.disabled = true; }); const had = box.contains(document.activeElement); try { await run(n); } finally { waits = false; all.forEach((y) => { y.disabled = false; }); drawToday(); if (had) (box.querySelector("button") || $("main-name") || $("main-add"))?.focus({ preventScroll: true }); } }, look); b.dataset.keep = `q${text}`; return b; }, row = el("div", "row"), foot = el("p", "soft ask-foot");
  leadKeep(box, () => {
    if (ask.kind === "left") {
      const [x] = ask.left, n = ask.left.length, when = x.day === Lead.plus(leadToday(), -1) ? t("yesterday") : t("on {day}", { day: nice(x.day, Lead.gap(x.day, leadToday()) < 7 ? { weekday: "long" } : { day: "numeric", month: "long" }) }); row.append(go(t("Today"), () => leftGo([x], "today"), "main"), go(t("To the backlog"), () => leftGo([x], "later")), go(t("Let it go"), () => leftGo([x], "gone"), "link"));
      if (n > 1) foot.append(t("{n} more to decide", { n: n - 1 }), go(t("Put all {n} into the backlog", { n }), () => leftGo(ask.left, "later"), "link")); return [el("h2", "", x.kind === "next" ? t("Your first move, noted {when}", { when }) : x.kind === "wait" ? t("Put aside {when}", { when }) : t("Left open {when}", { when })), el("p", "ask-what", x.text), row, n > 1 && foot];
    }
    if (ask.kind === "twins") { const [a, b] = ask.twins, ul = el("ul", "ask-two"); for (const y of [a, b]) { const li = ul.appendChild(el("li")), name = li.appendChild(leadButton(y.title, () => leadItem(y.id), "plan-name")); name.dataset.keep = `qt${y.id}`; if (y.due) li.append(el("small", "", t("due {day}", { day: leadDay(y.due) }))); } row.append(go(t("Join them"), (n) => leadDo(twinJoin(leadState(), a, b), { expect: { ...leadMine(a.id), ...leadMine(b.id) }, said: t("Joined: {title}", { title: planTitle(a.title, 60) }) }).catch((e) => toast(leadError(e))), "main"), go(t("Keep both"), async () => { const was = data.about.apart || ""; const ok = await keepAbout({ apart: [...was.split(" ").filter(Boolean), twinKey(a.id, b.id)].slice(-150).join(" ") }); if (!ok) data.about.apart = was; })); return [el("h2", "", t("These two look the same")), ul, el("p", "soft", t("Joined, the first one stays and takes over what the second one says.")), row]; }
    const { x, why, n } = ask, crit = Lead.isCritical(base.s, x), act = (ops, said) => leadDo(ops, { expect: leadMine(x.id), said }).catch((e) => toast(leadError(e))), name = leadButton(x.title, () => leadItem(x.id), "plan-name ask-what"); name.dataset.keep = `qn${x.id}`; row.append(go(t("Today"), () => (beginFull(leadToday(), x.id) ? null : act(toDay(x, leadToday()), t("For today: {title}", { title: planTitle(x.title, 60) }))), "main")); if (!crit) row.append(go(t("To the backlog"), () => act(toLater(x), t("Into the backlog: {title}", { title: planTitle(x.title, 60) })))); row.append(go(t("Let it go"), () => (crit ? leadItem(x.id, "cancel") : act({ op: "cancel", id: x.id }, t("Let go: {title}", { title: planTitle(x.title, 60) }))), "link"));
    if (n > 1) foot.append(t("{n} more to decide", { n: n - 1 })); return [el("h2", "", why), name, row, n > 1 && foot];
  });
}

/* ---- Beginning ---- */
/* The first two minutes of a task. What the person noted themselves comes first; otherwise the kind of work says it. English words, so other languages get the last line. */
const FIRST_STEPS = [[/\b(message|mail|e-?mail|write to|reply|respond|text|send|tell|inform|ask|invite)\b/i, w("Write the first line of the message, as you would say it aloud.")], [/\b(call|phone|ring)\b/i, w("Write down the one thing you want from the call, then dial.")], [/\b(book|order|schedule|register|enrol|enroll|apply|sign up|renew)\b/i, w("Open the page where it is done, and fill in the first field.")], [/\b(read|learn|study|training|course|watch|practi[sc]e)\b/i, w("Open it at the first page, and note one thing you want to know.")], [/\b(review|check|test|compare|proofread)\b/i, w("Open it, and mark the first thing you would change.")], [/\b(write|prepare|draft|outline|create|build|make|design|document|plan|set ?up|setup|present|presentation|slides?|report)\b/i, w("Open a blank page, and write in one line what it has to achieve.")], [/\b(list|collect|gather|find|research|look up|search)\b/i, w("Write down the first three that come to mind.")], [/\b(clean|tidy|sort|file|organi[sz]e)\b/i, w("Take the first one, and decide only about that.")]];
function firstStep(title, x = {}) { const point = (x.list || []).find((c) => !c.done && !c.free); return x.next || x.cue || x.when || point?.text || t(FIRST_STEPS.map(([test, text]) => [title.search(test), text]).filter(([at]) => at >= 0).sort((a, b) => a[0] - b[0])[0]?.[1] || w("Write down in one line what will be there when it is done.")); }
/* A talk leads to Get ready. Anything else gets one small first step to agree with or to change. x: an entry of Plan (kind, id, title, one). */
function startDoor(x) {
  if (["moment", "meet"].includes(x.kind)) return null; const step = x.kind === "day" && x.id && data.steps.find((y) => y.id === x.id), task = x.kind === "day" && x.id && own(leadState().items, x.id), door = x.kind !== "day" ? roomDoor(x.kind, x.one, x.title) : step ? roomDoor("step", step, x.title) : task ? roomDoor("item", task, x.title) : null; return door?.dataset.likely === "true" ? door : null;
}
/* small: the first step also for something that sounds like a talk. */
function startOn(x, small = false) {
  if (x.kind === "moment") return openRoom(x.one); const door = small ? null : startDoor(x); if (door) return door.onclick();
  const item = x.kind === "item" ? leadState().items[x.id] : null; if (x.kind === "item" && !item) return;
  leadOpen(t("Start with two minutes"), (body) => {
    const label = el("label", "", t("Your first small step")), box = el("textarea"), row = el("div", "row"), wrong = el("p", "lead-wrong"), before = firstStep(x.title, item || x.one); box.id = "start-step"; label.htmlFor = box.id; box.rows = 2; box.maxLength = 400; box.value = before; wrong.hidden = true; wrong.setAttribute("role", "alert");
    row.append(leadButton(t("Begin"), async (b) => { const step = box.value.trim(); if (!step) return box.focus(); b.disabled = true; wrong.hidden = true; try { if (item) await leadDo([...(item.state === "doing" ? [] : [{ op: "state", id: item.id, to: "doing" }]), ...(step === (item.next || "") ? [] : [{ op: "editItem", id: item.id, set: { next: step } }])], { expect: leadMine(item.id), said: t("Begun. Two minutes are enough to be in it.") }); else { plan1.begun = { key: x.key, step }; toast(t("Begun. Two minutes are enough to be in it.")); } leadClose(true); drawToday(); } catch (e) { wrong.textContent = leadError(e); wrong.hidden = false; b.disabled = false; } }, "main"), leadButton(t("Not now"), () => leadClose(true)));
    body.append(el("p", "lead-text start-what", x.title), label, box, wrong, row); if (item && !item.parent && sample) body.append(leadButton(t("Let Claude suggest subtasks"), () => leadAsk({ kind: "parts", item: item.id, words: item.title, tasks: false }), "link"));
  });
}

/* ---- Another day ---- */
/* The day it is worked on. A due date only moves if the new day lies behind it, and that is said before and after. to: a day, "week" for this week without a day, or "later". */
function whenOps(s, x, to) {
  const today = leadToday(), day1 = isDay(to) ? to : "", due = Boolean(day1 && x.due && day1 > x.due), pins = Object.keys(s.pins).filter((d) => d >= today && d !== day1 && s.pins[d].includes(x.id)).map((d) => ({ op: "pin", id: x.id, day: d, on: false })), times = (x.sessions || []).filter((y) => !y.done && (day1 ? y.date < day1 : y.date >= today)).map((y) => ({ op: "dropSession", id: x.id, session: y.id })), sleeps = s.snooze[x.id] || "";
  return [...times, ...pins, ...(x.state === "inbox" ? [{ op: "state", id: x.id, to: "backlog" }] : []), ...(due ? [{ op: "editItem", id: x.id, set: { due: day1 } }] : []), ...(day1 && !due && day1 !== x.due && !(s.pins[day1] || []).includes(x.id) ? [{ op: "pin", id: x.id, day: day1 }] : []), ...(day1 > today ? (sleeps === day1 ? [] : [{ op: "snooze", id: x.id, to: day1 }]) : sleeps > today ? [{ op: "snooze", id: x.id, to: "" }] : []), ...(to === "week" ? toNext(x) : to === "later" ? toLater(x) : [])];
}
function openWhen(body, x, back) {
  const s = leadState(), today = leadToday(), crit = Lead.isCritical(s, x), wrong = el("p", "lead-wrong"), box = el("div", "sort-to"), seen = new Set(); wrong.hidden = true; wrong.setAttribute("role", "alert");
  const go = async (b, to) => { if (b.disabled) return; wrong.hidden = true; if (isDay(to) && !(x.due && to >= x.due) && beginFull(to, x.id)) return; b.disabled = true; const due = isDay(to) && x.due && to > x.due, said = to === "week" ? t("It comes next, in the backlog.") : to === "later" ? t("It waits in the backlog.") : due ? t("Moved to {day}, and the due date with it.", { day: leadDay(to) }) : t("Planned for {day}.", { day: leadDay(to) }); try { await leadDo(whenOps(leadState(), leadState().items[x.id], to), { expect: leadMine(x.id), said }); leadClose(true); } catch (e) { wrong.textContent = leadError(e); wrong.hidden = false; b.disabled = false; } };
  const pick = (word, text, to) => { const b = box.appendChild(leadButton("", (n) => go(n, to))); b.append(el("b", "", word), el("small", "", text)); };
  for (const [d, name] of [...(x.due === today || (s.pins[today] || []).includes(x.id) ? [] : [[today, t("Today")]]), [Lead.plus(today, 1), t("Tomorrow")], [nextWorkday(today), ""], [Lead.plus(Lead.monday(today), 7), ""]]) if (!seen.has(d)) { seen.add(d); pick(name || nice(d, { weekday: "long" }), nice(d, { day: "numeric", month: "long" }), d); }
  if (!x.due) pick(t("Next"), t("No day yet, but it comes first"), "week"); if (!x.due && !crit) pick(t("Can wait"), t("No day, it stays in the backlog"), "later");
  const form = el("form", "add"), date = form.appendChild(el("input")), set = form.appendChild(el("button", "", t("Set the day"))); form.noValidate = true; date.type = "date"; date.min = today; date.value = Lead.plus(today, 2); date.setAttribute("aria-label", t("Another day")); form.oninput = (event) => event.stopPropagation(); form.onsubmit = (event) => { event.preventDefault(); if (!isDay(date.value) || date.value < today) { wrong.textContent = t("Choose a later day."); wrong.hidden = false; return; } go(set, date.value); };
  body.append(el("h3", "", t("When will you do it?")), x.due ? el("p", "soft", t("It is due {day}. A day after that moves the due date as well.", { day: leadDay(x.due) })) : "", box, el("h3", "", t("Or choose any day")), form, wrong, leadButton(t("Back"), back, "link"));
}
