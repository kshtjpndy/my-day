"use strict";
/* What slipped, and the one review of the week. The list is put together from the notes, so it costs nothing and never guesses.
   A date is only changed by the person's tap: keep it, move it, hand it over or let it go. */
const weekOf = (date = day()) => { const [y, m, d] = date.split("-").map(Number), at = new Date(y, m - 1, d, 12); at.setDate(at.getDate() - ((at.getDay() + 6) % 7)); return day(at); }; // its Monday
/* From Friday noon until Sunday, once a week, and only if there is something to look back at. */
function weekDue() {
  if (!lead.demo && !wc1.off && lifeNew()) return wcDue(); /* the check of the whole week, outside the hours of work (weekly.js) */
  const now = new Date(), d = now.getDay(), about = data.about; if (!loaded || lead.demo || !((d === 5 && now.getHours() >= 12) || d === 6 || d === 0) || about.week === weekOf() || about.noWeek === day() || about.intake === day()) return false;
  return weekDone().length > 0 || weekOpen().length > 0 || slipped().length > 0;
}
/* The next day of work, from the hours the person gave. */
const nextWorkday = (from = leadToday()) => { for (let i = 1; i < 15; i++) if (!workReady() || !Lead.dayOf(leadState(), Lead.plus(from, i), leadCtx()).off) { const d = Lead.plus(from, i); if (workReady() || ![0, 6].includes(Lead.weekday(d))) return d; } return Lead.plus(from, 1); };

/* ---- What the week holds ---- */
const bareSet = (list) => { const seen = new Set(); return list.filter((x) => { const key = bare(x); if (!key || seen.has(key)) return false; seen.add(key); return true; }); };
function weekDone(from = weekOf(), to = day()) {
  const inside = (date) => isDay(date) && date >= from && date <= to, work = workReady() ? Object.values(leadState().items).filter((x) => x.state === "done" && Lead.isMine(x) && inside(x.doneDay)).map((x) => x.title) : [];
  if (lead.demo) return bareSet(work); if (privHidden()) return bareSet([...work, ...data.days.filter((x) => inside(x.id)).flatMap((x) => x.items.filter((y) => y.done && !privLine(y)).map((y) => y.text))]); return bareSet([...work, ...data.steps.filter((x) => x.done && inside(x.doneAt)).map((x) => x.text), ...data.days.filter((x) => inside(x.id)).flatMap((x) => x.items.filter((y) => y.done).map((y) => y.text)), ...data.sessions.filter((x) => inside(x.date)).map((x) => t("Trained: {title}", { title: x.title })), ...data.moments.filter((x) => x.state === "done" && inside(x.date || x.doneAt)).map((x) => x.what), ...data.wins.filter((x) => inside(x.date)).map((x) => x.text)]);
}
/* In a plan of this week, but never ticked off, and not in one of the other lists. */
const weekOpen = (from = weekOf(), to = day()) => { if (lead.demo) return []; const others = new Set([...weekDone(from, to), ...slipped().map((x) => x.title)].map(bare)); return bareSet(data.days.filter((x) => x.id >= from && x.id <= to).flatMap((x) => x.items.filter((y) => !y.done && !privLine(y) && !x.settled?.includes(y.text)).map((y) => y.text))).filter((x) => !others.has(bare(x))); };
/* Overdue, and not yet decided for today or a later day. */
function slipped() {
  const today = leadToday(), s = leadState(), steps = openSteps().filter((x) => x.due && x.due < day()).map((x) => ({ kind: "step", id: x.id, title: x.text, due: x.due, one: x }));
  const pinned = new Set(Object.entries(s.pins).filter(([d]) => d >= today).flatMap(([, ids]) => ids)), items = workReady() ? Object.values(s.items).filter((x) => Lead.isOpen(x) && Lead.isLeaf(s, x) && Lead.isMine(x) && !pinned.has(x.id) && Lead.dueOf(s, x) && Lead.dueOf(s, x) < today && !(s.snooze[x.id] > today)).map((x) => ({ kind: "item", id: x.id, title: x.title, due: Lead.dueOf(s, x), one: x })) : [];
  return [...items, ...(lead.demo ? [] : steps)].sort((a, b) => a.due.localeCompare(b.due));
}

/* ---- Keep, move, hand over, let go ---- */
/* keep: the day it comes first on. home: what opens again after something else was opened from here. */
function slipRow(x, { keep, home, redraw }) {
  const li = el("li", "slip"), row = el("div", "row"), wrong = el("p", "lead-wrong"), say = (b, word) => { b.setAttribute("aria-label", `${word}: ${x.title}`); return b; }, when = leadDay(keep), today = keep === leadToday(); wrong.hidden = true; wrong.setAttribute("role", "alert");
  const seen = x.kind === "item" ? leadMine(x.id) : null, same = () => { const y = data.steps.find((z) => z.id === x.id); if (!y || y.done || y.text !== x.title || y.due !== x.due) throw { code: "stale", say: w("Something has changed since this was prepared. Look at it once more.") }; }; // as it stood when this row was drawn
  /* After a decision the row is gone, so the next one gets the focus. */
  const act = async (b, run) => { const list = li.closest(".slip-box"), at = [...li.parentNode.children].indexOf(li); b.disabled = true; wrong.hidden = true; try { if (x.kind === "step") same(); if ((await run()) !== false) { redraw(); if (list?.isConnected && (document.activeElement === document.body || list.contains(document.activeElement))) { const rows = list.querySelectorAll(".slip"); (rows[Math.min(at, rows.length - 1)]?.querySelector(".row button") || $("lead-title")).focus({ preventScroll: true }); } } } catch (e) { if (e?.code === "stale") { redraw(); return toast(leadError(e)); } wrong.textContent = leadError(e); wrong.hidden = false; } finally { b.disabled = false; } };
  const step = (patch, said) => { const was = Object.fromEntries(Object.keys(patch).map((k) => [k, x.one[k] ?? null])), put = (v) => write(() => db.doc(`steps/${x.id}`).update(v)); return put(patch).then((ok) => { if (ok) { Object.assign(x.one, patch); toast(said, () => { Object.assign(x.one, was); put(was).then(redraw); }); } return ok; }); };
  const kept = t("Kept. It comes first {day}.", { day: when }), moved = (d) => t("Moved to {day}.", { day: leadDay(d) });
  const keepIt = say(leadButton(today ? t("Do it today") : t("Keep"), (b) => act(b, () => ((leadState().pins[keep] || []).filter((y) => y !== x.id).length >= 3 && x.kind === "item" ? Promise.reject({ say: w("Three things come first {day} already. Move this one to a later day, or hand it over."), fill: { day: when } }) : x.kind === "item" ? leadDo({ op: "pin", id: x.id, day: keep }, { expect: seen, said: kept }) : step({ due: keep }, kept)))), today ? t("Do it today") : t("Keep"));
  li.dataset.id = x.id; li.days = (value, focus = true) => { if (li.querySelector(".slip-day")) return; const form = el("form", "slip-day add"), box = el("input"), go = el("button", "main", t("Move it")); box.type = "date"; box.value = value || Lead.plus(Lead.monday(leadToday()), 7); box.min = Lead.plus(leadToday(), 1); box.setAttribute("aria-label", t("New day: {name}", { name: x.title })); form.append(box, go); form.oninput = (event) => event.stopPropagation(); form.onsubmit = (event) => { event.preventDefault(); act(go, () => { if (!isDay(box.value) || box.value <= leadToday()) throw { say: w("Choose a later day.") }; return x.kind === "item" ? leadDo({ op: "editItem", id: x.id, set: { due: box.value } }, { expect: seen, said: moved(box.value) }) : step({ due: box.value }, moved(box.value)); }); }; row.after(form); if (focus) box.focus(); }; const move = say(leadButton(t("Move"), () => li.days()), t("Move"));
  const away = (run) => { if (lead.sheet) lead.sheet.dirty = false; lead.after = home; run(); };
  const give = say(leadButton(t("Hand over"), () => (x.kind === "item" ? away(() => leadHand(x.id)) : slipGive(x, away))), t("Hand over"));
  const drop = say(leadButton(t("Let it go"), (b) => (x.kind === "item" && Lead.isCritical(leadState(), x.one) ? away(() => leadItem(x.id, "cancel")) : act(b, () => (x.kind === "item" ? leadDo({ op: "cancel", id: x.id }, { expect: seen, said: t("Let go: {title}", { title: x.title }) }) : slipDrop(x, redraw)))), "link"), t("Let it go"));
  const did = leadButton("", (b) => (x.kind === "item" ? (slipEnds(x.id) ? act(b, () => leadDo({ op: "finish", id: x.id }, { expect: seen, said: t("Done: {title}", { title: x.title }) })) : away(() => leadItem(x.id, "finish"))) : act(b, () => finish(x.one, true).then((ok) => { if (ok) x.one.done = true; return ok; }))), "tick"); did.setAttribute("aria-label", t("Done: {title}", { title: x.title })); did.title = t("Done");
  row.append(keepIt, move, give, drop); const head = el("div", "work-row"), text = el("div"); text.append(x.kind === "item" ? leadButton(x.title, () => away(() => leadItem(x.id)), "focus-name") : el("p", "focus-step", x.title), el("p", "soft", t("was due {day}", { day: leadDay(x.due) }))); head.append(did, text); li.append(head, row, wrong); return li;
}
/* A step of the coach has to become a task before it can be handed over. That is said first, and nothing happens without a yes. */
function slipGive(x, away) {
  away(() => leadOpen(t("Hand over: {title}", { title: x.title }), (body) => { const wrong = el("p", "lead-wrong"); wrong.hidden = true; wrong.setAttribute("role", "alert"); const foot = el("div", "row lead-foot");
    foot.append(leadButton(t("Make it a task and go on"), async (b) => { b.disabled = true; wrong.hidden = true; try { const step = data.steps.find((y) => y.id === x.id && !y.done); if (!step) throw { say: w("Something has changed since this was prepared. Look at it once more.") }; if (!broughtIn("steps", x.id)) await leadDo(LeadImport.coach({ steps: [step] }, lead.own.s.state, leadCtx()).command.ops, { store: lead.own, quiet: true, label: t("Brought in: {title}", { title: x.title }) }); leadHand(LeadImport.idOf("steps", x.id)); } catch (e) { wrong.textContent = leadError(e); wrong.hidden = false; } finally { b.disabled = false; } }, "main"), leadButton(t("Leave it"), () => leadClose(true)));
    body.append(el("p", "", t("This is a step from your coach. To hand it over, it first becomes one of your tasks.")), wrong, foot); }));
}
/* Nothing of it is open any more, so one tap ends it. */
const slipEnds = (id) => { const x = leadState().items[id]; return !(x.list || []).some((c) => !c.done && !c.free) && !Lead.waitsFor(leadState(), x).length; };
const slipDrop = (x, redraw) => { const { id, ...body } = x.one; return write(() => db.doc(`steps/${id}`).delete()).then((ok) => { if (ok) { data.steps = data.steps.filter((y) => y.id !== id); toast(t("Let go: {title}", { title: x.title }), () => write(() => db.doc(`steps/${id}`).set(body)).then((back) => { if (back && !data.steps.some((y) => y.id === id)) data.steps.push(x.one); redraw(); })); } return ok; }); };
/* The rows in a box of their own: they draw themselves again without touching anything typed elsewhere on the sheet. changed: tells the sheet when the list is another one. */
let slipLive = null; // the list that is open now
const slipMark = () => slipped().map((x) => `${x.id} ${x.due} ${x.title} ${x.one.rev || ""}`).join("\n");
function slipList({ changed, ...options }) {
  const box = el("div", "slip-box"), live = { mark: "", box, draw() { if (tab === "today") drawToday(); if (!box.isConnected && box.dataset.on) return; const all = slipped(), rows = () => [...box.querySelectorAll(".slip")], held = rows().find((y) => y.contains(document.activeElement)), spot = held ? [...held.querySelectorAll("button,input")].indexOf(document.activeElement) : -1, days = rows().map((y) => [y.dataset.id, y.querySelector(".slip-day input")?.value]).filter(([, v]) => v !== undefined); live.mark = slipMark(); box.replaceChildren(all.length ? el("ul", "work-list") : el("p", "soft", t("Nothing has slipped."))); all.slice(0, 40).forEach((x) => box.firstChild.append(slipRow(x, { ...options, redraw: live.draw }))); if (all.length > 40) box.append(el("p", "soft", t("{n} more follow when these are sorted.", { n: all.length - 40 }))); days.forEach(([id, v]) => rows().find((y) => y.dataset.id === id)?.days(v, false)); if (held) rows().find((y) => y.dataset.id === held.dataset.id)?.querySelectorAll("button,input")[spot]?.focus({ preventScroll: true }); if (box.dataset.on) changed?.(); } }; // a day being typed and the focus stay where they are
  live.draw(); box.dataset.on = "1"; slipLive = live; return box;
}
/* The notes have changed, here or in another window. An open list follows. */
function slipFresh() { if (!slipLive) return; const { box, mark, draw } = slipLive; if (!box.isConnected) { slipLive = null; return; } if (slipMark() !== mark) draw(); }
function openSlips() { lead.after = null; leadOpen(t("What slipped"), (body) => body.append(el("p", "soft", t("Its day has passed. Tick what is done, and decide once for the rest.")), slipList({ keep: leadToday(), home: openSlips }), leadButton(t("That's all"), () => leadClose(true), "main")), { again: openSlips }); }
/* One line on Today. */
function drawSlipLine() { const n = slipped().length, box = $("slip-line"); box.hidden = !n; if (!n) return; const b = leadButton(t("Decide"), openSlips); b.id = "slip-go"; b.dataset.keep = "slip"; leadKeep(box, () => [el("p", "", n === 1 ? t("1 thing slipped") : t("{n} things slipped", { n })), b]); }

/* ---- The review ---- */
/* The typed words stay while something else is opened from the review. weekRun: what an unfinished try has saved already, so that the next one goes on from there:
   the proof, what was chosen to come first, and a change of which it isn't known whether it arrived. last: the proof of a week that was never closed. */
let weekDraft = {}, weekRun = {}; const weekFresh = () => { weekDraft = {}; weekRun = {}; };
const weekTurn = () => { if (weekRun.week === weekOf()) return; if (weekRun.proof) weekDraft = {}; weekRun = { week: weekOf(), last: weekRun.proof }; };
function openWeek() {
  if (wcOn()) return wcOpen();
  lead.after = null; weekTurn(); if (!loaded) return toast(t("Your notes are still loading. Try again in a moment.")); const from = weekOf(), next = nextWorkday(), done = weekDone(), open = weekOpen(), span = { day: "numeric", month: "short" };
  let form = null; const firsts = () => { const tasks = workReady() ? Lead.ranked(leadState(), leadCtx()).slice(0, 30).map((x) => [`item:${x.item.id}`, x.item.title]) : [], steps = lead.demo ? [] : openSteps().slice(0, 20).map((x) => [`step:${x.id}`, x.text]); return [["", t("I'll see then")], ...tasks, ...steps]; };
  /* What was ticked or let go above can't be chosen any more. */
  const refill = () => { const pick = form?.boxes.first.box; if (!pick) return; const now = pick.value, list = firsts(); pick.replaceChildren(...list.map(([v, text]) => { const o = el("option", "", text); o.value = v; return o; })); pick.value = list.some(([v]) => v === now) ? now : ""; };
  leadOpen(t("Your week"), (body) => {
    const sec = (name, ...nodes) => { const box = body.appendChild(el("section")); box.append(el("h3", "", name), ...nodes); return box; }, lines = (list) => { const ul = el("ul", "brief-lines"); list.slice(0, 30).forEach((x) => ul.append(el("li", "", x))); return ul; };
    body.append(el("p", "soft", `${nice(from, span)} – ${nice(day(), span)}`)); sec(t("Done ({n})", { n: done.length }), done.length ? lines(done) : el("p", "soft", t("Nothing is noted as done. If something is missing here, write it down below."))); sec(t("Slipped"), slipList({ keep: next, home: openWeek, changed: refill })); if (open.length) sec(t("In your plans, not ticked off"), lines(open)); const asks = backAsks(planBase()).length; if (asks) sec(t("Backlog"), el("p", "soft", asks === 1 ? t("1 task needs a decision") : t("{n} tasks need a decision", { n: asks })), leadButton(t("Go through them"), () => { lead.sheet.dirty = false; openSort(false, openWeek); }));
    form = leadForm([["first", t("What comes first on {day}?", { day: nice(next, { weekday: "long" }) }), "pick", { options: firsts() }], ["what", t("Something worth keeping as proof?"), "long", { rows: 3, max: 1000, hint: t("What you decided or did, without names or confidential figures") }], ["result", t("What came of it"), "text", { max: 500 }]], { first: "", ...weekDraft, ...(weekDraft.first && !firsts().some(([v]) => v === weekDraft.first) && { first: "" }) }, { go: t("Finish my week"), run: (v) => weekClose(v, next) });
    form.addEventListener("input", () => { weekDraft = Object.fromEntries(Object.entries(form.boxes).map(([k, { box }]) => [k, box.read()])); }); body.append(form);
    const more = body.appendChild(el("div", "row")); if (sample) more.append(leadButton(t("Talk it through with my coach"), () => { leadClose(true); weekTalk(); }, "link")); if (leadOn()) more.append(leadButton(t("Make a short report of it"), () => leadBrief({ kind: "week" }), "link"));
  }, { again: openWeek });
}
/* The parts are saved one after the other. If one fails, the next try keeps what is there, changes what was typed anew and takes back an earlier choice.
   In the example everything stays in the example. */
async function weekClose({ first, what, result }, next) {
  const [kind, id] = String(first).split(":"), proof = what.trim(), closed = { say: w("This is closed by now. Choose something else, or leave it open."), field: "first" }; if (result.trim() && !proof) throw { say: w("Say what it was first."), field: "what" }; weekTurn();
  /* A change that has no answer yet is sent again under its own name: either it arrived, or it does now. */
  const put = async (one) => { try { await leadDo(one.ops, { key: one.key, quiet: true }); } catch (e) { weekRun.open = e?.code === "unclear" ? one : null; throw e; } weekRun.open = null; one.then(); }; if (weekRun.open) await put(weekRun.open);
  const s = leadState(), work = weekRun.proof ? weekRun.proof.work : Boolean(lead.demo) || leadOn(), was = weekRun.proof, there = was && (was.work ? Lead.live(s.evidence[was.id] || { gone: true }) : true), same = (x) => Boolean(x) && x.what === proof && x.result === result, before = weekRun.first?.first !== first ? weekRun.first : null, ops = [];
  if (work && proof && !same(weekRun.last)) { if (!there) ops.push({ op: "addEvidence", what: proof, result, date: day(), basis: "unknown" }); else if (!same(was)) ops.push({ op: "editEvidence", id: was.id, set: { what: proof, result } }); } if (work && there && !proof) ops.push({ op: "remove", kind: "evidence", id: was.id });
  let pins = s.pins[next] || []; if (before?.kind === "item" && pins.includes(before.id)) { ops.push({ op: "pin", id: before.id, day: next, on: false }); pins = pins.filter((x) => x !== before.id); }
  const pin = kind === "item" && !pins.includes(id); if (kind === "item") { if (!Lead.isOpen(s.items[id])) throw closed; if (pin && pins.length >= 3) throw { say: w("Three things are kept for that day already. Choose one of them, or leave it open."), field: "first" }; if (pin) ops.push({ op: "pin", id, day: next }); }
  const step = kind === "step" ? data.steps.find((x) => x.id === id && !x.done) : null; if (kind === "step" && !step) throw closed; const old = before?.kind === "step" ? data.steps.find((x) => x.id === before.id && x.due === next) : null;
  if (ops.length) { const made = new Set(Object.keys(s.evidence)); await put({ key: `week:${newId()}`, ops, then: () => { if (work) weekRun.proof = !proof ? null : there || same(weekRun.last) ? (was ? { ...was, what: proof, result } : null) : { work, what: proof, result, id: Object.keys(leadState().evidence).find((x) => !made.has(x) && leadState().evidence[x].what === proof) }; if (before?.kind === "item") weekRun.first = null; if (pin) weekRun.first = { first, kind, id }; } }); }
  if (lead.demo) { weekFresh(); toast(t("The week of the example is closed. Nothing is saved.")); return; }
  const plan = dayOf(), mark = was?.id || newId(), save = async (run, then) => { if (!(await write(run))) throw { say: w("That didn't save. Try again.") }; then?.(); };
  if (!work && proof && !(same(was) && data.evidence.some((x) => x.id === was.id)) && !same(weekRun.last)) { weekRun.proof = { work, id: mark }; await save(() => db.doc(`evidence/${mark}`).set({ ...readRecord("evidence", { what: proof, result, status: "applied", date: day() }), at: Date.now() }), () => { weekRun.proof = { work, id: mark, what: proof, result }; }); }
  if (!work && was && !proof) await save(() => db.doc(`evidence/${was.id}`).delete(), () => { weekRun.proof = null; });
  if (old) await save(() => db.doc(`steps/${old.id}`).update({ due: before.due }), () => { weekRun.first = null; });
  if (step && step.due !== next) { const due = step.due ?? null; await save(() => db.doc(`steps/${id}`).update({ due: next }), () => { weekRun.first = { first, kind, id, due }; }); }
  if (plan && !plan.closed && new Date().getHours() >= 12) await save(() => db.doc(`days/${plan.id}`).update({ closed: Date.now() }));
  await save(() => merge("coach/about", { week: weekOf() }, data.hasAbout)); data.about.week = weekOf(); weekFresh(); toast(t("Your week is closed. Rest well.")); if (tab === "today") drawToday();
}
function weekTalk() { if (control) return show("coach"); const mode = MODES.find((m) => m.id === "review"); begin(mode); show("coach"); send(t(mode.say)); }
