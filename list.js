"use strict";
/* The backlog page: one list of everything that has no day yet, the most important on top, and one line that shows how much of it still fits this week.
   The lines have no buttons besides the circle. A tap opens the task beside the list, or on a page of its own on a phone: its day, its length, what it brings and its subtasks.
   What has a day stands under Day and Week only; Find still finds it. The order is the one the day and the week are planned by (Lead.ranked), so nothing has to be sorted first. */
const LIST_DAYS = 5, LIST_LONG = [15, 30, 45, 60], LIST_MORE = [5, 10, 20, 90, 120, 180, 240], LIST_KIDS = 4;
/* id: the task that is open beside the list. at: its place, so that the next one takes over when it leaves. fresh: what has just come in. */
const list1 = { id: "", at: 0, known: null, fresh: "", day: "", more: false, other: false, find: false, rows: [], want: "" }; // want: the day somebody came from
/* The task stands beside the list only where the list has a page of its own on a computer. Beside the calendar (day-side.js) and on a phone it opens on a sheet. */
const listWide = () => vPlace() === "wide" && !sideOn();

/* ---- The order, and what still fits ---- */
const listRows = (base) => deskGroups(base.s, ...(({ next, wait }) => [next, wait])(deskList(base))).flat();
const listWaits = (s, x) => shelfAll(x).every((y) => y.kind === "item" && Lead.prioOf(s, y.one) === 4), listNeed = (s, x) => shelfAll(x).reduce((n, y) => n + (y.one?.life ? 0 : y.kind === "item" ? readyLength(s, y.one).mins : deskNeed(y)), 0);
/* The free time until the end of the week, less a reserve and less what already has a day in it. From Friday on it counts the next week as well. */
function listRoom(base) {
  const { s, today } = base, end = weekSoon(today); let room = 0; for (let d = today; d <= end; d = Lead.plus(d, 1)) { if (Lead.dayOf(s, d, base.ctx).off) continue; const f = wkDay(base, s, d); room += Math.max(0, Math.min(f.all, f.soft)); }
  for (const x of wkOpenOnes(base)) { if (x.life) continue; const days = [Lead.dueOf(s, x), s.snooze[x.id] > today ? s.snooze[x.id] : "", ...Object.keys(s.pins).filter((d) => d >= today && s.pins[d].includes(x.id))].filter(Boolean).sort(); if (days[0] && days[0] <= end) room -= Math.max(0, readyLength(s, x).mins - Lead.bookedOn(x, today)); }
  return { room: Math.max(0, room), end, late: end > Lead.plus(Lead.monday(today), 6) };
}
/* How many of the first lines fit. What can wait is below the line in any case. */
function listCut(base, rows) { const { room, late } = listRoom(base), { s } = base; let used = 0, n = 0; for (const x of rows) { if (listWaits(s, x)) break; used += listNeed(s, x); if (used > room) break; n++; } return { n, late }; }

/* ---- Why it stands where it stands ---- */
const listMark = (s, x) => { const ones = shelfAll(x).filter((y) => y.kind === "item").map((y) => y.one); return ones.length && ones.every((y) => Lead.prioOf(s, y) === 4) ? "later" : ones.some((y) => (Lead.prioOf(s, y) ?? 9) <= 1) ? "next" : ""; };
function listWhy(base, x) {
  const { s, ctx } = base; if (x.kind !== "item") return [t("growth step")]; const v = LeadValue.weigh(s, x.one, ctx), mark = listMark(s, x), old = shelfAge(x), wait = Lead.waitsFor(s, x.one)[0], out = [];
  if (!Lead.isMine(x.one)) out.push(leadName(x.one.owner)); if (v.crit) out.push(t("carries a risk")); if (wait || (x.one.wait && ["waiting", "blocked"].includes(x.one.state))) out.push(t("waits for: {what}", { what: planTitle(wait ? s.items[wait].title : x.one.wait, 40) })); if (x.kids && !x.kids.length) out.push(t("all subtasks are done")); if (shelfAll(x).some((y) => y.one?.state === "doing")) out.push(t("started")); if (x.one.urgent) out.push(t("urgent")); if (mark) out.push(mark === "next" ? t("comes next") : t("can wait"));
  if (v.worth) out.push({ 3: t("brings a lot"), 2: t("useful"), 1: t("brings a little") }[v.worth]); if (v.holds) out.push(v.holds === 1 ? t("another task waits for it") : t("{n} other tasks wait for it", { n: v.holds })); if (old >= BACK.old) out.push(t("here for {n} days", { n: old })); return out;
}

/* ---- The lines ---- */
/* The name takes a tap anywhere in its line, except on the circle. */
function listRow(base, x, more = "") {
  const { s } = base, li = el("li", "todo back-row"), text = el("div"), kids = x.kids ? subKids(s, x.id) : [], mins = shelfAll(x).reduce((n, y) => n + (deskMins(y) || 0), 0), mine = x.kind !== "item" || Lead.isMine(x.one), why = [x.date ? planBig(leadDay(x.date)) : "", kids.length > 1 && x.kids.length ? t("{n} of {m} done", { n: kids.filter((y) => y.state === "done").length, m: kids.length }) : "", ...listWhy(base, x)].filter(Boolean); li.dataset.key = x.key; li.dataset.kind = x.kind;
  if (mine) li.append(shelf1.sel ? shelfTick(x) : planTick(x)); const b = leadButton(planTitle(x.title, PLAN_LONG), () => listOpen(x), "plan-name"); b.dataset.keep = `t${x.key}`; if (x.title !== b.textContent) b.setAttribute("aria-label", x.title); text.append(b); li.append(text, el("span", "why", planBig(more || why[0] || " ")), el("span", "len", mins ? leadLong(mins) : "")); if (x.key === list1.fresh) li.classList.add("is-new"); if (sideOn()) sideRow(li, x); return li;
}
/* A tap: beside the list on a computer, on its own page on a phone. While several are chosen it ticks. What has a day opens with all its details. */
function listOpen(x) {
  if (shelf1.sel) return $("list-box").querySelector(`[data-key="${CSS.escape(x.key)}"] .shelf-tick`)?.click(); if (x.date || !list1.rows.some((y) => y.key === x.key)) return planOpen(x); list1.fresh = ""; Object.assign(list1, { id: x.key, day: "", more: false, other: false });
  if (!listWide()) return listPage(x.key); drawList(planBase()); fitSoon();
}
const listLine = (text) => { const b = el("b", "list-line"); b.append(el("span", "", text)); return b; };

function drawBacklog(base) {
  sidePut(); if (!loaded || !(deskHome() || (sideOn() && $("dc-side")))) return; const { dated, away } = deskList(base), all = listRows(base), far = deskGroups(base.s, [], dated, new Set(all.filter((x) => x.kids).map((x) => x.id)))[1], ids = new Set(all.map((x) => x.key));
  /* Something new came in, or came back: it is shown, wherever its place is. */
  if (list1.known) { const now = [...ids].filter((k) => !list1.known.has(k)); if (now.length === 1) { list1.fresh = now[0]; Object.assign(list1, { id: now[0], day: "", more: false, other: false }); listSeek(now[0]); } else if (now.length > 1) list1.fresh = ""; } list1.known = ids;
  const looks = list1.find && shelf1.find.trim().length > 1, seen = shelfPick(looks ? [all, far, away] : [all]), own = shelfSort(seen.lists[0]), found = seen.found ? [...seen.lists[1], ...seen.lists[2]] : [], n = all.length, part = shelfOn() || seen.found || shelfOrder() !== "first", time = all.flatMap(shelfAll).reduce((m, x) => m + (deskMins(x) || 0), 0); list1.rows = own; back1.rows = all;
  drawBin(); $("back-sum").textContent = !n ? "" : n === 1 ? t("1 task") : t("{n} tasks", { n }); $("back-time").textContent = n && time ? t("about {time}", { time: leadLong(time >= 240 ? Math.round(time / 60) * 60 : time) }) : ""; $("back-add").hidden = !list1.find; $("back-look").setAttribute("aria-expanded", String(list1.find)); $("back-look").hidden = !(n + far.length + away.length) && !list1.find; $("back-sort").hidden = n < 2; $("back-pick").hidden = shelfItems(all).length < 2; $("back-show").hidden = n < 5 && !part;
  const none = $("back-none"), shows = own.length + found.length; none.hidden = !seen.none && !(shelfOn() && !shows); none.textContent = seen.none ? t("Nothing here says that. Enter adds it as a new task.") : t("Nothing here fits this choice."); const on = $("back-part"); on.hidden = !(shelfOn() || shelfOrder() !== "first"); if (!on.hidden) leadKeep(on, () => { const b = leadButton(t("Show the whole list"), () => { shelf1.order = "first"; shelfClear(); }, "link"); b.dataset.keep = "part-off"; return [el("span", "", [shelfOn() && (shelf1.project ? leadState().projects[shelf1.project]?.name : t(SHELF_SHOW.find(([id]) => id === shelf1.show)[1])), shelfOrder() !== "first" && t(SHELF_ORDER.find(([id]) => id === shelfOrder())[1])].filter(Boolean).join(", ")), b]; });
  const cut = part || shelf1.sel || !base.ready || !n ? null : listCut(base, own), fits = cut && (cut.late ? t("Down to here it fits by the end of next week") : t("Down to here it fits this week")), by = shelfOrder() === "project" ? shelfParts(own, shelfProject) : () => null;
  leadKeep($("list-box"), () => {
    if (!n && !found.length) return seen.none ? [] : [el("p", "back-none", t("Your backlog is empty.")), el("p", "soft", t("Everything you want to do and that has no day yet stands here. Write one thing below, or say all of it at once.")), (() => { const b = leadButton(t("Add many at once"), () => openDump(dump1.words, false), "link"); b.dataset.keep = "none-many"; return b; })()];
    const ul = el("ul", "todos list-rows"); own.forEach((x, i) => { const li = listRow(base, x), top = by(i) || (cut && i === cut.n && (i || !listWaits(base.s, x)) ? listLine(i ? fits : cut.late ? t("Nothing more fits by the end of next week") : t("Nothing more fits this week")) : null); if (top) { li.classList.add("has-top"); li.prepend(top); } ul.append(li); }); found.forEach((x) => ul.append(listRow(base, x)));
    return [ul, cut && cut.n === own.length && listLine(cut.late ? t("All of it fits by the end of next week") : t("All of it fits this week"))];
  });
  const gone = $("list-away"); gone.hidden = !away.length || part || Boolean(shelf1.sel); gone.textContent = away.length === 1 ? t("1 more waits or is with somebody else") : t("{n} more wait or are with others", { n: away.length }); drawShelf(own, all); drawList(base); if (sideOn()) { const any = $("dc-any"), has = Boolean(any?.childElementCount) && !sideLooks(); if (any) any.hidden = !has; if (has && n) $("list-box").prepend(el("h3", "side-name", t("No day yet"))); sideFit(); }
}
const listSeek = (key) => requestAnimationFrame(() => requestAnimationFrame(() => { if (sideOn()) return sideSeek(key); const li = $("list-box").querySelector(`[data-key="${CSS.escape(key)}"]`); if (!li || fitSeen(li)) return; for (const k of Object.keys(fit1.from)) if (k.startsWith("work/")) delete fit1.from[k]; fitTo(li); }));

/* ---- The task beside the list ---- */
/* Marks the line, and draws the task. If the open one has left the list, the next one takes its place. */
function drawList(base) {
  const side = $("list-side"), wide = listWide(), rows = list1.rows; side.hidden = !wide || (!rows.length && !shelf1.sel); if (!rows.some((x) => x.key === list1.id)) Object.assign(list1, { id: rows[Math.min(list1.at, rows.length - 1)]?.key || "", day: "", more: false, other: false }); list1.at = Math.max(0, rows.findIndex((x) => x.key === list1.id));
  for (const li of $("list-box").querySelectorAll(".back-row")) { const on = wide && !shelf1.sel && li.dataset.key === list1.id, b = li.querySelector(".plan-name"); li.classList.toggle("is-on", on); if (on) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); } if (side.hidden) return side.replaceChildren();
  if (shelf1.sel) { const ids = [...shelf1.sel]; return leadKeep(side, () => { if (!ids.length) return [el("h3", "", t("Choose several")), el("p", "soft", t("Tick what belongs together. Then give all of it a day, a length or a project at once."))]; const box = el("div", "side-set"); shelfForm(ids, box); return [el("h3", "", ids.length === 1 ? t("1 task") : t("{n} tasks", { n: ids.length })), box]; }); }
  const x = rows[list1.at]; listFill(side, () => [el("h3", "", x.title), ...listTask(base, x, () => { shelfDraw(); })]);
}
/* Half-typed words stay when the task is drawn again. */
function listFill(box, make) { const was = box.querySelector(".side-add input"), text = was?.value, key = was?.dataset.keep; leadKeep(box, make); const now = text && box.querySelector(".side-add input"); if (now && now.dataset.keep === key) { now.value = text; now.oninput(); } }
/* On a phone: the same on a page of its own. It closes when the task has its day, is done or can wait. */
function listPage(key) {
  const find = () => listRows(planBase()).find((x) => x.key === key), first = find(); if (!first) return; leadOpen(first.title, (body) => { body.classList.add("list-page"); const draw = () => { if (!$("lead-sheet").open && body.childElementCount) return; const x = find(); if (!x) return leadClose(true); $("lead-title").textContent = x.title; listFill(body, () => listTask(planBase(), x, draw)); }; draw(); }, { again: () => listPage(key) });
}

/* ---- What the task shows ---- */
/* The next working days, today only if some time is left of it. */
function listDays(base) { const { today, s } = base, first = Lead.dayOf(s, today, base.ctx), out = !first.off && first.to > planClock() ? [today] : []; let d = today; while (out.length < LIST_DAYS) { d = nextWorkday(d); out.push(d); } return out; }
/* Where it would stand on that day: a time, or null if nothing is free in one piece. The same rule as deskToday, which puts it there. */
function listSpot(base, x, date) { const mins = Math.min(480, deskNeed(x)), left = dayHolds(date, base).hours.left; return base.ready && left !== undefined && left < mins ? null : planSpot(deskGaps(date, base, x), mins); }
const listFree = (n) => (n < 15 ? t("full") : n < 60 ? t("{n} min", { n: Math.floor(n / 5) * 5 }) : ((h) => (vPlace() === "wide" ? t("{n} h free", { n: h }) : t("{n} h", { n: h })))((Math.floor(n / 30) / 2).toLocaleString(words.code)));
/* again: draws it anew after a change. */
function listTask(base, x, again) {
  const { s, today } = base, one = x.kind === "item" ? x.one : null, go = x.kids?.length ? x.first : x, out = [], days = listDays(base), place = list1.rows.findIndex((y) => y.key === x.key), ops = async (b, list, said) => { const got = await leadTry(b, list, { expect: leadMine(one.id), said }); if (got) again(); return got; }, part = (name, box, more) => { const sec = el("section", "side-part"), head = sec.appendChild(el("div", "side-head")); head.append(el("h4", "", name)); if (more) head.append(more); sec.append(box); box.setAttribute("role", "group"); box.setAttribute("aria-label", name); out.push(sec); return sec; }, press = (box, text, on, run, key) => { const b = box.appendChild(leadButton(text, run)); b.setAttribute("aria-pressed", String(on)); b.dataset.keep = key; return b; };
  const why = one ? listWhy(base, x) : [t("growth step")], project = s.projects[one?.project]?.name; out.push(el("p", "side-why", [place >= 0 && list1.rows.length > 1 && shelfOrder() === "first" && !shelfOn() && t("Place {n} of {m}", { n: place + 1, m: list1.rows.length }), ...why, project].filter(Boolean).map(planBig).join(" · "))); const spot = one && areaPick(one, again); if (spot) out.push(spot);
  const done = x.kids && !x.kids.length; if (done) { const b = leadButton(t("Mark it as done"), (n) => planDone(x, n), "main"), foot = el("div", "row side-foot"); b.dataset.keep = "side-go"; foot.append(b, listAll(x)); out.push(foot); return out; }
  /* The day */
  if (list1.day && list1.day < today) list1.day = ""; const day = list1.day || (list1.want > today && list1.want) || days.find((d) => listSpot(base, go, d) !== null) || days.at(-1), at = listSpot(base, go, day), box = el("div", "side-days"), other = leadButton(t("Another day"), () => { list1.other = !list1.other; again(); document.querySelector(".side-date input")?.focus({ preventScroll: true }); }, "link"); other.dataset.keep = "side-other"; other.setAttribute("aria-expanded", String(list1.other));
  for (const d of days) { const b = press(box, "", d === day, () => { Object.assign(list1, { day: d, other: false }); again(); }, `day-${d}`), h = dayHolds(d, base).hours; b.append(el("b", "", d === today ? t("Today") : nice(d, { weekday: "short" })), el("small", "", h.off ? t("day off") : listFree(Math.max(0, h.left ?? 0)))); b.setAttribute("aria-label", `${d === today ? t("Today") : nice(d, { weekday: "long", day: "numeric", month: "long" })}, ${b.lastChild.textContent}`); } const sec = part(t("Day"), box, other);
  if (list1.other) { const label = el("label", "side-date"), input = label.appendChild(el("input")); input.type = "date"; input.min = today; input.value = day; input.setAttribute("aria-label", t("Another day")); input.dataset.keep = "side-date"; input.oninput = (event) => event.stopPropagation(); input.onchange = () => { if (!isDay(input.value) || input.value < today) return toast(t("Choose a later day.")); list1.day = input.value; again(); }; sec.append(label); }
  if (one && !x.kids) {
    /* How long it takes, and what it brings. Both can change its place in the list. */
    const long = el("div", "row picks"), now = deskMins(x), set = (n) => (b) => { list1.more = false; return ops(b, { op: "editItem", id: one.id, set: { effort: n, ...(one.left && { left: n }) } }, t("{time}: {title}", { time: leadLong(n), title: planTitle(one.title, 60) })); }; for (const n of [...new Set([...LIST_LONG, ...(list1.more ? LIST_MORE : []), ...(now ? [now] : [])])].sort((a, b) => a - b)) press(long, leadLong(n), now === n, set(n), `long-${n}`); if (!list1.more) { const b = long.appendChild(leadButton(t("Other"), () => { list1.more = true; again(); })); b.dataset.keep = "long-more"; } part(t("Length"), long);
  }
  if (one) { const brings = el("div", "row picks"); VAL_WORTH.forEach(([v, name]) => { const b = press(brings, t(name), one.worth === v, (n) => ops(n, { op: "editItem", id: one.id, set: { worth: one.worth === v ? null : v } }, one.worth === v ? t("Taken away: {title}", { title: planTitle(one.title, 60) }) : t("{what}: {title}", { what: t(name), title: planTitle(one.title, 60) })), `worth-${v}`); b.title = t(VAL_WHY[v]); }); part(t("What it brings"), brings); listSubs(out, s, x, again); }
  /* What to do with it. A task with subtasks goes into the day one subtask at a time. */
  if (go !== x) { const p = el("p", "soft side-next", t("Next subtask: {title}", { title: planTitle(go.title, 60) })); out.push(p); }
  const foot = el("div", "row side-foot"), name = Lead.gap(today, day) < 7 ? nice(day, { weekday: "long" }) : nice(day, { weekday: "short", day: "numeric", month: "short" }), b = leadButton(day === today ? (at !== null ? t("Do it today at {time}", { time: Lead.clockText(at) }) : t("Do it today")) : at !== null ? t("Put it on {day} at {time}", { day: name, time: Lead.clockText(at) }) : t("Put it on {day}", { day: name }), async (n) => { if (await deskToday(go, n, day)) { list1.day = ""; if (lead.sheet) leadClose(true); } }, "main"); b.dataset.keep = `side-go-${x.key}`; foot.append(b);
  if (one) { const mark = listMark(s, x), toggle = (to, text) => { const k = foot.appendChild(leadButton(text, async (n) => { if (mark === to) { const list = shelfItems([x]); if (await leadTry(n, list.map((y) => ({ op: "editItem", id: y.id, set: { prio: "" } })), { expect: shelfExpect(list), said: t("Back in its place: {title}", { title: planTitle(x.title, 60) }) })) again(); } else if (await shelfSet([x], to, n)) { if (lead.sheet) leadClose(true); } }, "link")); k.setAttribute("aria-pressed", String(mark === to)); k.dataset.keep = `mark-${to}`; }; toggle("next", t("Comes next")); toggle("later", t("Can wait")); } foot.append(listAll(x)); out.push(foot); return out;
}
/* Everything else about a task stands on its own page: notes, project, due date, handing over, letting go. */
const listAll = (x) => { const b = leadButton(x.kind === "item" ? t("All details") : t("Open the step"), () => planOpen(x), "link side-all"); b.dataset.keep = "side-all"; return b; };
function listSubs(out, s, x, again) {
  const kids = subKids(s, x.id), open = kids.filter(Lead.isOpen), sec = el("section", "side-part side-subs"), head = sec.appendChild(el("div", "side-head")); if (x.one.parent) return; head.append(el("h4", "", t("Subtasks"))); if (kids.length) head.append(el("span", "soft", t("{n} of {m} done", { n: kids.length - open.length, m: kids.length })));
  const ul = el("ul", "side-kids"); open.slice(0, open.length > LIST_KIDS ? LIST_KIDS - 1 : LIST_KIDS).forEach((y) => { const li = ul.appendChild(el("li")), k = { kind: "item", key: `item:${y.id}`, id: y.id, title: y.title, one: y }, b = leadButton(planTitle(y.title, 90), () => leadItem(x.id), "side-kid"); b.dataset.keep = `k${y.id}`; li.append(planTick(k), b); if (y.effort) li.append(el("span", "len", leadLong(y.effort))); }); if (open.length > LIST_KIDS) { const li = ul.appendChild(el("li")), b = li.appendChild(leadButton(t("{n} more", { n: open.length - LIST_KIDS + 1 }), () => leadItem(x.id), "link")); b.dataset.keep = "kids-all"; } if (open.length) sec.append(ul);
  const form = el("form", "add side-add"), input = form.appendChild(el("input")), go = form.appendChild(el("button", "", t("Add"))); input.placeholder = t("Add a subtask"); input.setAttribute("aria-label", t("Add a subtask")); input.maxLength = 300; input.dataset.keep = `sub-${x.id}`; go.hidden = true; input.oninput = (event) => { event?.stopPropagation(); go.hidden = !input.value.trim(); }; form.onsubmit = async (event) => { event.preventDefault(); const title = input.value.trim(); if (!title || go.disabled) return; if (await leadTry(go, subOp(x.id, { title, list: [] }), { quiet: true })) { const now = document.querySelector(".side-add input"); if (now) now.value = ""; input.value = ""; again(); document.querySelector(".side-add input")?.focus({ preventScroll: true }); } }; sec.append(form); out.push(sec);
}

/* ---- Out of the way ---- */
/* What waits for something, and what somebody else has. */
function listAway() { leadOpen(t("Waiting or with others"), (body) => { const base = planBase(), { away } = deskList(base), ul = el("ul", "work-list"); away.forEach((x) => { const li = ul.appendChild(el("li")); li.append(leadButton(x.title, () => leadItem(x.id), "focus-name")); const sub = backSub(x); if (sub) li.append(el("p", "soft", planBig(sub))); }); body.append(away.length ? ul : el("p", "soft", t("Nothing waits, and nobody else has anything."))); }, { again: listAway }); }
/* The other lists of the same tasks. */
function listOthers() { leadOpen(t("Other lists"), (body) => { const box = body.appendChild(el("div", "sort-to")); WORK_TABS.forEach(([id, name]) => box.append(leadButton(id === "open" ? t("All tasks, with search") : t(name), () => { leadClose(true); lead.tab = id; lead.most = 40; drawWork(); if (id === "open") $("work-find").focus(); }))); box.append(leadButton(t("All tools"), () => { leadClose(true); openTools(); })); }); }
function listFind(on = !list1.find) { list1.find = on; if (!on) { $("back-text").value = shelf1.find = ""; $("back-go").hidden = true; } shelfDraw(true); (on ? $("back-text") : $("back-look")).focus(); }
$("back-look").onclick = () => listFind(); $("back-text").addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); listFind(false); } });
$("list-away").onclick = listAway; $("back-lists").onclick = listOthers; $("back-value").onclick = () => planTab("value");
