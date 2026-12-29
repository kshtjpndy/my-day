"use strict";
/* The backlog: everything open that has no day yet. It is one list, the most important on top (list.js draws it). The list stays small and honest:
   at most five are chosen to come next, what has not moved for thirty days is asked about once, and nothing is moved, closed or deleted by the app itself.
   It needs no records of its own. "Next" is a high priority, "can wait" is the lowest, and a day is the pin a day already has, so every older version can read it. */
const BACK = { next: 5, few: 5, less: 3, old: 30, round: 10 }, back1 = { pick: false, all: false, home: null, did: new Map(), full: "", days: "" }; // did: what was decided in this round, with the state of the task after it
const backFirst = (s, x) => x.state === "doing" || Boolean(x.urgent) || Lead.isCritical(s, x) || (Lead.prioOf(s, x) ?? 9) <= 1;
/* It has a day: a due date, a time that is still ahead, or a day it was put on. */
const backDated = (s, x, today) => Boolean(Lead.dueOf(s, x)) || (x.sessions || []).some((y) => !y.done && y.date >= today) || Object.entries(s.pins).some(([d, ids]) => d >= today && ids.includes(x.id));
const backSort = (a, b) => { for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] < b.key[i] ? -1 : 1; return 0; };
/* Everything open that doesn't stand elsewhere on the page, so that each task is on it once and none is missing. */
function backlogOf({ s, ready, ctx, own }, used = new Set()) {
  const out = { next: [], fresh: [], later: [], waits: [], others: [] }, row = (item) => ({ kind: "item", key: `item:${item.id}`, id: item.id, title: item.title, one: item });
  if (ready) for (const { item } of Object.values(s.items).filter((x) => Lead.isLeaf(s, x) && !used.has(x.id)).map((x) => Lead.weigh(s, x, ctx)).sort(backSort)) out[!Lead.isMine(item) ? "others" : !Lead.canStart(s, item) ? "waits" : backFirst(s, item) ? "next" : item.state === "inbox" ? "fresh" : "later"].push(row(item));
  if (own) for (const x of openSteps()) if (!used.has(x.id)) out.later.push({ kind: "step", key: `step:${x.id}`, id: x.id, title: x.text, one: x }); return out;
}
/* What needs a decision, and why: it is new, its day has passed, or it has stood there for long. */
function backAsks({ s, ready, ctx, today }) {
  if (!ready) return []; const on = (ms) => Lead.local(ms, s.settings.zone).day, out = [];
  for (const x of Object.values(s.items)) {
    if (!Lead.isMine(x) || !Lead.canStart(s, x) || backDated(s, x, today) || s.snooze[x.id] > today) continue; const at = x.upd || x.at, days = Lead.gap(on(at), today), missed = [...Object.keys(s.pins).filter((d) => d < today && s.pins[d].includes(x.id)), ...(x.sessions || []).filter((y) => !y.done && y.date < today).map((y) => y.date)].sort().at(-1);
    if (x.state === "inbox" && !backFirst(s, x)) out.push({ item: x, rank: 0, why: t("New") }); else if (missed && on(at) <= missed) out.push({ item: x, rank: 1, why: t("Its day was {day}", { day: leadDay(missed) }) }); else if (days >= BACK.old) out.push({ item: x, rank: 2, why: t("Nothing has changed for {n} days. Is it still needed?", { n: days }) });
  }
  return out.sort((a, b) => a.rank - b.rank || (a.item.at || 0) - (b.item.at || 0));
}
/* Another open task that says nearly the same. */
const backWords = (text) => new Set(Lead.words(text).split(/[^\p{L}\p{N}]+/u).filter((y) => y.length > 3)), backSame = (a, b) => a.size >= 3 && b.size >= 3 && [...a].filter((z) => b.has(z)).length / Math.min(a.size, b.size) >= 0.75;
function backLike(s, x) { const mine = backWords(x.title); return mine.size < 3 ? null : Object.values(s.items).find((y) => y.id !== x.id && Lead.isOpen(y) && y.parent !== x.id && x.parent !== y.id && backSame(mine, backWords(y.title))) || null; }

/* ---- What a decision does ---- */
const toNext = (x) => [{ op: "state", id: x.id, to: x.state === "doing" ? "doing" : "backlog" }, ...((x.prio ?? 9) > 1 ? [{ op: "editItem", id: x.id, set: { prio: 1 } }] : [])], toLater = (x) => [{ op: "state", id: x.id, to: "backlog" }, ...(x.urgent || x.prio !== 4 ? [{ op: "editItem", id: x.id, set: { prio: 4, urgent: false } }] : [])], toDay = (x, day) => [...(x.state === "inbox" ? [{ op: "state", id: x.id, to: "backlog" }] : []), { op: "pin", id: x.id, day }];
/* What is chosen for this week without a day of its own. */
const backNow = (base, but = "") => backlogOf(base).next.filter((x) => x.id !== but && !backDated(base.s, x.one, base.today));

/* ---- On the page ---- */
/* inside: it stands below its task already. */
function backSub(x, inside = false) {
  const s = leadState(), one = x.one; if (x.kind === "step") return t("growth step"); const due = Lead.dueOf(s, one), today = leadToday(), top = one.parent && s.items[one.parent];
  return [!Lead.isMine(one) ? leadName(one.owner) : "", Lead.isCritical(s, one) ? t("critical") : "", one.state === "inbox" && Lead.isMine(one) ? t("new") : one.state === "doing" ? t("started") : "", one.urgent ? t("urgent") : "", one.wait && ["waiting", "blocked"].includes(one.state) ? t("waits for: {what}", { what: planTitle(one.wait, 40) }) : Lead.waitsFor(s, one).length ? t("waits for: {what}", { what: planTitle(s.items[Lead.waitsFor(s, one)[0]].title, 40) }) : "", due ? (inside && due !== one.due ? "" : t("due {day}", { day: leadDay(due) })) : "", inside && (one.list || []).length ? t("{n} of {m} points", { n: one.list.filter((c) => c.done).length, m: one.list.length }) : "", s.snooze[one.id] > today ? t("back on {day}", { day: leadDay(s.snooze[one.id]) }) : "", top && !inside ? t("subtask of {name}", { name: planTitle(top.title, 40) }) : "", s.projects[one.project]?.name].filter(Boolean).join(" · ");
}
/* The last day that still belongs to "This week". From Friday on, the next week is in sight as well. */
const weekSoon = (today = leadToday()) => Lead.plus(Lead.monday(today), [5, 6, 0].includes(Lead.weekday(today)) ? 13 : 6);
/* ---- One at a time ---- */
/* home: a sheet the round was opened from, which comes back at the end. pick: goes through what stands under "later" instead, to choose what comes next. */
/* all: everything without a day, also what was decided before; what needs a decision comes first. */
function openSort(pick = false, home = null, all = false) { Object.assign(back1, { pick, home, all, did: new Map(), full: "", days: "" }); drawSort(); }
function drawSort() {
  lead.after = back1.home; const base = planBase(), { s } = base; for (const [id, x] of back1.did) if (x.what === "given" ? Lead.isMine(s.items[id] || {}) : (s.items[id]?.rev || 0) !== x.rev) back1.did.delete(id); // taken back
  const all = back1.pick ? backlogOf(base).later.filter((x) => x.kind === "item" && !backDated(s, x.one, base.today)).map((x) => ({ item: x.one, why: "" })) : [...backAsks(base), ...(back1.all ? (({ next, wait }) => [...next, ...wait])(deskList(base)).filter((x) => x.kind === "item").map((x) => ({ item: x.one, why: "" })) : [])].filter((x, i, list) => list.findIndex((y) => y.item.id === x.item.id) === i), left = all.filter((x) => !back1.did.has(x.item.id)), n = back1.did.size, round = Math.floor(n / BACK.round), of = Math.min((round + 1) * BACK.round, n + left.length), one = back1.rest === n && n ? null : left[0];
  leadOpen(back1.pick ? t("What comes next?") : t("One by one"), (body) => (one ? sortCard(body, one, base, { n: n + 1, of }) : sortEnd(body, left, base)), { again: drawSort });
}
function sortCard(body, { item: x, why }, base, { n, of }) {
  const { s, today } = base, crit = Lead.isCritical(s, x), like = backLike(s, x), wrong = el("p", "lead-wrong"), away = (run) => { lead.after = drawSort; run(); }, name = leadButton(x.title, () => away(() => leadItem(x.id)), "sort-name"); wrong.hidden = true; wrong.setAttribute("role", "alert");
  const did = (what) => { back1.did.set(x.id, { what, rev: leadState().items[x.id]?.rev || 0 }); back1.full = back1.days = ""; back1.rest = back1.did.size % BACK.round === 0 ? back1.did.size : 0; drawSort(); };
  const act = async (b, what, ops, said) => { if (b.disabled) return; b.disabled = true; wrong.hidden = true; try { await leadDo(ops, { expect: leadMine(x.id), said }); did(what); } catch (e) { if (e?.code === "stale") { toast(leadError(e)); return drawSort(); } wrong.textContent = leadError(e); wrong.hidden = false; b.disabled = false; } };
  body.append(el("p", "soft sort-n", t("{n} of {of}", { n, of })), name, el("p", "soft", [why, backSub({ kind: "item", one: { ...x, state: x.state === "inbox" ? "backlog" : x.state } })].filter(Boolean).join(" · ") || t("In the backlog"))); if (like) body.append(el("p", "lead-note", t("This looks much like: {title}", { title: planTitle(like.title, 90) })));
  /* Five are enough. If a sixth is chosen, one of them makes room, or the person keeps them all. */
  if (back1.full === x.id) { const now = backNow(base, x.id), box = el("div", "sort-to"), said = t("Comes next: {title}", { title: planTitle(x.title, 50) }); body.append(el("h3", "", t("{n} tasks come next already. Which one can wait?", { n: now.length }))); now.filter((y) => !Lead.isCritical(s, y.one)).forEach((y) => box.append(leadButton(planTitle(y.title), (b) => act(b, "next", [...toLater(y.one), ...toNext(x)], said)))); body.append(box, wrong, leadButton(t("Keep them all"), (b) => act(b, "next", toNext(x), said), "link"), leadButton(t("Back"), () => { back1.full = ""; drawSort(); }, "link")); return; }
  const to = el("div", "sort-to"), pick = (word, text, run) => { const b = to.appendChild(leadButton("", run)); b.append(el("b", "", word), el("small", "", text)); return b; };
  if (!deskMins({ kind: "item", one: x }) || back1.long === x.id) { const row = el("div", "row picks sort-long"); row.setAttribute("role", "group"); row.setAttribute("aria-label", t("How long does it take?")); [15, 30, 60, 120].forEach((n) => { const b = leadButton(leadLong(n), async (k) => { if (await leadTry(k, { op: "editItem", id: x.id, set: { effort: n } }, { expect: leadMine(x.id), quiet: true })) { back1.long = x.id; drawSort(); } }); b.setAttribute("aria-pressed", String(x.effort === n)); row.append(b); }); body.append(el("p", "soft sort-ask", t("How long does it take?")), row); }
  if (!(s.pins[today] || []).includes(x.id)) { const mins = Math.min(480, deskNeed({ kind: "item", one: x })), from = planSpot(deskGaps(today, base), mins), hours = Lead.dayOf(s, today, base.ctx); if (from !== null && hours.left >= mins) pick(t("Today"), t("At {time}, the next free time", { time: Lead.clockText(from) }), async (b) => { if (await deskPut({ kind: "item", id: x.id, title: x.title, one: x }, today, from, mins, b)) did("day"); }); }
  pick(t("Next"), t("One of the few that come first"), (b) => { if (!backFirst(s, x) && backNow(base, x.id).length >= BACK.next) { back1.full = x.id; return drawSort(); } act(b, "next", toNext(x), t("Comes next: {title}", { title: planTitle(x.title, 50) })); });
  const on = pick(t("On a day"), t("Choose when you will do it"), () => { back1.days = back1.days ? "" : x.id; drawSort(); $("lead-body").querySelector(".sort-days button")?.focus(); }); on.setAttribute("aria-expanded", String(back1.days === x.id));
  if (back1.days === x.id) { const days = to.appendChild(el("div", "sort-days")), form = el("form", "add"), box = form.appendChild(el("input")), go = form.appendChild(el("button", "", t("Set the day"))), put = (b, d) => act(b, "day", toDay(x, d), t("Planned for {day}.", { day: leadDay(d) })), seen = new Set(); box.type = "date"; box.min = today; box.value = Lead.plus(today, 7); box.setAttribute("aria-label", t("Another day")); form.noValidate = true; form.oninput = (event) => event.stopPropagation(); form.onsubmit = (event) => { event.preventDefault(); if (!isDay(box.value) || box.value < today) { wrong.textContent = t("Choose a later day."); wrong.hidden = false; return; } put(go, box.value); };
    for (const d of [today, nextWorkday(today), Lead.plus(Lead.monday(today), 7)]) if (!seen.has(d)) { seen.add(d); days.append(leadButton(planBig(leadDay(d)), (b) => put(b, d))); } days.append(form); }
  if (!crit) pick(t("Can wait"), t("It stays in the backlog. I ask again in {n} days", { n: BACK.old }), (b) => act(b, "later", toLater(x), t("It waits in the backlog.")));
  pick(t("Hand over"), t("Somebody else can do it"), () => { back1.did.set(x.id, { what: "given", rev: 0 }); away(() => leadHand(x.id)); });
  pick(t("Let it go"), crit ? t("It carries a risk, so say who accepts that") : t("It is no longer needed"), (b) => (crit ? away(() => leadItem(x.id, "cancel")) : act(b, "gone", { op: "cancel", id: x.id }, t("Let go: {title}", { title: planTitle(x.title, 60) }))));
  const row = el("div", "row"); row.append(leadButton(t("It is done"), (b) => (slipEnds(x.id) ? act(b, "done", { op: "finish", id: x.id }, t("Done: {title}", { title: x.title })) : away(() => leadItem(x.id, "finish"))), "link"), leadButton(t("Skip"), () => did("skip"), "link")); body.append(to, wrong, row);
}
function sortEnd(body, left, base) {
  const n = (what) => [...back1.did.values()].filter((x) => x.what === what).length, ul = el("ul", "brief-lines"), now = backNow(base).length, later = backlogOf(base).later.length; for (const [what, text] of [["next", t("Next: {n}", { n: n("next") })], ["day", t("On a day: {n}", { n: n("day") })], ["later", t("Can wait: {n}", { n: n("later") })], ["given", t("Handed over: {n}", { n: n("given") })], ["gone", t("Let go: {n}", { n: n("gone") })], ["done", t("Done: {n}", { n: n("done") })], ["skip", t("Skipped: {n}", { n: n("skip") })]]) if (n(what)) ul.append(el("li", "", text));
  body.append(el("h3", "", left.length ? t("{n} are decided", { n: back1.did.size }) : back1.did.size ? t("Everything is decided") : t("There is nothing to decide")), ul); const row = el("div", "row lead-foot"), end = () => { back1.rest = 0; leadClose(true); };
  if (left.length) row.append(leadButton(t("Go on with {n} more", { n: Math.min(left.length, BACK.round) }), () => { back1.rest = 0; drawSort(); }, "main")); else if (!back1.pick && now < 3 && later) row.append(leadButton(t("Choose what comes next"), () => openSort(true, back1.home), "main")); row.append(leadButton(t("That's all"), end, row.childElementCount ? "" : "main")); body.append(row);
}
