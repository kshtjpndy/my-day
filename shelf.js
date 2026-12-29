"use strict";
/* What can be done with the backlog as a whole: find something in it, show only a part, see it in another order for a while,
   and give several tasks a day, a length or a project at once. list.js draws the page. Nothing here asks Claude. */
const SHELF_SHOW = [["all", w("All")], ["quick", w("Quick ones")], ["unsized", w("No length")], ["old", w("Waiting long")]], SHELF_ORDER = [["first", w("What comes first")], ["short", w("Shortest first")], ["old", w("Oldest first")], ["project", w("By project")]], SHELF_LONG = [5, 15, 30, 45, 60, 90, 120], SHELF_QUICK = 15;
const shelf1 = { show: "all", project: "", find: "", sel: null }; // sel: the tasks that are ticked while several are chosen.
const shelfOrder = () => shelf1.order || "first";

/* first: the list begins with its first page again, because something else stands in it now. */
function shelfDraw(first = false) { if (first) for (const k of Object.keys(fit1.from)) if (k.startsWith("work/")) delete fit1.from[k]; drawBacklog(planBase()); fitSoon(); }

/* ---- What is shown ---- */
const shelfAll = (x) => (x.kids?.length ? x.kids : [x]), shelfAge = (x) => (x.one?.at ? Lead.gap(day(new Date(x.one.at)), leadToday()) : 0);
const SHELF_IS = { all: () => true, quick: (x) => Boolean(deskMins(x)) && deskMins(x) <= SHELF_QUICK, unsized: (x) => x.kind === "item" && !deskMins(x), old: (x) => x.kind === "item" && shelfAge(x) >= BACK.old };
const shelfWords = (text) => Lead.words(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/* Every word that is written stands at the beginning of a word of the task, of its project or of the task above it. */
function shelfHas(x, find) { const s = leadState(), all = shelfWords([x.title, ...(x.kids || []).map((y) => y.title), x.one?.parent && s.items[x.one.parent]?.title, s.projects[x.one?.project]?.name].filter(Boolean).join(" ")); return find.every((y) => all.some((z) => z.startsWith(y))); }
/* lists: groups of lines. If nothing has these words, all of it stays: then somebody is writing a new task. */
function shelfPick(lists) {
  const find = shelfWords(shelf1.find), is = SHELF_IS[shelf1.show] || SHELF_IS.all, ok = (x) => shelfAll(x).some(is) && (!shelf1.project || shelfAll(x).some((y) => y.one?.project === shelf1.project) || x.one?.project === shelf1.project), part = lists.map((l) => l.filter(ok)), hits = shelf1.find.trim().length > 1 && find.length ? part.map((l) => l.filter((x) => shelfHas(x, find))) : null, found = Boolean(hits?.some((l) => l.length));
  return { lists: found ? hits : part, found, none: Boolean(hits) && !found };
}
const shelfOn = () => shelf1.show !== "all" || Boolean(shelf1.project);
/* "What comes first" is how the list comes in already: the order the day and the week are planned by. */
function shelfSort(rows) {
  const how = shelfOrder(), s = leadState(), by = { short: (x) => shelfAll(x).reduce((n, y) => n + (deskMins(y) || 0), 0) || 9999, old: (x) => x.one?.at || 0, project: (x) => { const name = s.projects[x.one?.project]?.name; return name ? `0${name.toLowerCase()}` : "1"; } }[how]; if (!by) return rows;
  return rows.map((x, i) => ({ x, i, k: by(x) })).sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i)).map((y) => y.x);
}
/* A line above the first one of each part. */
function shelfParts(rows, name) { let last = null; const names = rows.map(name); if (new Set(names).size < 2) return () => null; return (i) => { if (names[i] === last) return null; last = names[i]; const b = el("b", "back-part", last); b.setAttribute("role", "heading"); b.setAttribute("aria-level", "4"); return b; }; }
const shelfProject = (x) => leadState().projects[x.one?.project]?.name || t("No project");

/* ---- What to show, in words ---- */
function shelfTools(body, rows, again) {
  const make = (name) => { const box = el("div", "row picks shelf-picks"); box.setAttribute("role", "group"); box.setAttribute("aria-label", name); return box; }, one = (box, text, on, run, key) => { const b = box.appendChild(leadButton(text, () => { run(); shelfDraw(true); again?.(); })); b.setAttribute("aria-pressed", String(on)); b.dataset.keep = key; }, all = rows.flatMap(shelfAll);
  const show = make(t("What to show")); for (const [id, name] of SHELF_SHOW) { const n = all.filter(SHELF_IS[id]).length; if (id === "all" || n || shelf1.show === id) one(show, id === "all" ? t(name) : `${t(name)} ${n}`, shelf1.show === id, () => { shelf1.show = id; }, `show-${id}`); }
  const projects = [...new Set(all.map((x) => x.one?.project).filter(Boolean))].map((id) => [id, leadState().projects[id]?.name]).filter(([, name]) => name), pick = (name, list, value, run, key) => { const label = el("label", "shelf-pick", name), box = label.appendChild(el("select")); for (const [v, text] of list) box.appendChild(el("option", "", text)).value = v; box.value = value; box.dataset.keep = key; box.onchange = () => { run(box.value); shelfDraw(true); again?.(); }; return label; };
  const more = el("div", "row shelf-more"); if (projects.length || shelf1.project) more.append(pick(t("Project"), [["", t("All")], ...projects], shelf1.project, (v) => { shelf1.project = v; }, "show-project"));
  more.append(pick(t("Order"), SHELF_ORDER.filter(([id]) => id !== "project" || projects.length || shelfOrder() === id).map(([id, name]) => [id, t(name)]), shelfOrder(), (v) => { shelf1.order = v; }, "show-order")); body.append(show, more);
}
/* The choices stand in a sheet, so that the list keeps its room. */
function openShelf() { leadOpen(t("What to show"), (body) => { const draw = () => { body.replaceChildren(); shelfTools(body, back1.rows || [], draw); const row = body.appendChild(el("div", "row lead-foot")); row.append(leadButton(t("Show them"), () => leadClose(true), "main")); if (shelfOn()) row.append(leadButton(t("Show all"), () => { shelfClear(); draw(); }, "link")); }; draw(); }); }
function shelfClear() { Object.assign(shelf1, { show: "all", project: "" }); shelfDraw(true); }

/* ---- One change for one task or several ---- */
const shelfIds = (rows) => [...new Set(rows.flatMap(shelfAll).filter((x) => x.kind === "item").map((x) => x.id))], shelfItems = (rows) => shelfIds(rows).map((id) => leadState().items[id]).filter((x) => x && Lead.isOpen(x) && Lead.isMine(x)), shelfExpect = (list) => Object.assign({}, ...list.map((x) => leadMine(x.id)));
/* to: a day, "next" or "later". Three things can be set for one day; what is more comes back on that day by itself. */
async function shelfSet(rows, to, node) {
  const s = leadState(), today = leadToday(), list = shelfItems(rows), date = isDay(to) ? to : ""; if (!list.length) return null; const one = list.length === 1 ? list[0] : null, name = one && planTitle(one.title, 60), kept = date ? [] : list.filter((x) => Lead.dueOf(s, x) || (to === "later" && Lead.isCritical(s, x))), go = list.filter((x) => !kept.includes(x));
  if (date === today) { if (one) return deskToday({ kind: "item", id: one.id, title: one.title, one }, node, today); }
  if (!go.length) { toast(to === "later" && !Lead.dueOf(s, list[0]) ? t("It carries a risk, so it can't wait.") : t("It has a due date, so it keeps that day.")); return null; }
  let room = 3 - (s.pins[date] || []).filter((id) => Lead.isOpen(s.items[id])).length; const ops = go.flatMap((x) => whenOps(s, x, to === "next" ? "week" : to)).filter((o) => o.op !== "pin" || o.on === false || room-- > 0), moved = date && go.some((x) => x.due && date > x.due);
  const said = [one ? (to === "next" ? t("Comes next: {title}", { title: name }) : date ? t("{day}: {title}", { day: planBig(leadDay(date)), title: name }) : t("It waits in the backlog.")) : to === "next" ? t("{n} tasks come next.", { n: go.length }) : date ? t("{n} tasks for {day}.", { n: go.length, day: leadDay(date) }) : t("{n} tasks wait in the backlog.", { n: go.length }), moved ? t("The due date moved with it.") : "", kept.length ? t("{n} with a due date or a risk stay where they are.", { n: kept.length }) : ""].filter(Boolean).join(" ");
  const got = ops.length ? await leadTry(node, ops, { expect: shelfExpect(go), said }) : (toast(t("It stands there already.")), true); if (!got) return null; shelf1.sel = null;
  /* Several for today: the page lays them out around the meetings, and nothing has a time before "Use this day". */
  if (date === today) { await realPlan(today, go.map((x) => x.id)); if (lead.sheet) leadClose(true); planTab("day"); } else shelfDraw(); return got;
}
/* Several at once: when, how long, which project. ids: what was ticked. body: beside the list, or a sheet on a phone. */
function shelfForm(ids, body) {
  const draw = () => {
    const base = planBase(), { s, today } = base, list = ids.map((id) => s.items[id]).filter((x) => x && Lead.isOpen(x)), one = list.length === 1 ? list[0] : null; body.replaceChildren(); if (!list.length) return body.append(el("p", "soft", t("It is done or gone.")));
    const go = async (b, to) => { const got = await shelfSet(list.map((x) => ({ kind: "item", id: x.id, title: x.title, one: x })), to, b); if (got && lead.sheet) leadClose(true); }, big = (box, word, text, to, on = false) => { const b = box.appendChild(leadButton("", (n) => go(n, to))); b.append(el("b", "", word), el("small", "", text)); if (on) b.setAttribute("aria-current", "true"); return b; };
    if (!one) body.append(el("p", "soft shelf-names", list.map((x) => planTitle(x.title, 40)).slice(0, 4).join(", ") + (list.length > 4 ? ` ${t("and {n} more", { n: list.length - 4 })}` : "")));
    const days = el("div", "sort-to shelf-days"), first = dayHolds(today, base).hours, offer = [...(first.off || first.left < 15 ? [] : [today]), Lead.plus(today, 1)]; let d = Lead.plus(today, 1); while (offer.length < 6) { d = nextWorkday(d); offer.push(d); }
    for (const date of [...new Set(offer)]) { const { hours } = dayHolds(date, base); big(days, realDay(date), hours.off ? t("day off") : t("{time} free", { time: leadLong(Math.max(0, hours.left ?? 0)) }), date, Boolean(one && (one.due === date || (s.pins[date] || []).includes(one.id)))); }
    const form = el("form", "add"), date = form.appendChild(el("input")), set = form.appendChild(el("button", "", t("Set the day"))), wrong = el("p", "lead-wrong"); wrong.hidden = true; wrong.setAttribute("role", "alert"); form.noValidate = true; date.type = "date"; date.min = today; date.value = Lead.plus(today, 14); date.setAttribute("aria-label", t("Another day")); form.oninput = (event) => event.stopPropagation(); form.onsubmit = (event) => { event.preventDefault(); if (!isDay(date.value) || date.value < today) { wrong.textContent = t("Choose a later day."); wrong.hidden = false; return; } go(set, date.value); };
    body.append(el("h3", "", t("When?")), days); if (list.some((x) => !Lead.dueOf(s, x))) { const rest = body.appendChild(el("div", "sort-to")); big(rest, t("Next"), t("No day yet, but it comes first"), "next"); big(rest, t("Can wait"), t("No day, it stays in the backlog"), "later"); } else body.append(el("p", "soft", t("With a due date, a later day moves that date as well."))); body.append(form, wrong);
    const edit = (b, set1, said) => leadTry(b, list.map((x) => ({ op: "editItem", id: x.id, set: set1 })), { expect: shelfExpect(list), said }).then((got) => { if (got && body.isConnected) draw(); }), long = el("div", "row picks shelf-long"); long.setAttribute("role", "group"); long.setAttribute("aria-label", t("How long?")); for (const n of SHELF_LONG) { const b = long.appendChild(leadButton(leadLong(n), (k) => edit(k, { effort: n }, one ? t("{time}: {title}", { time: leadLong(n), title: planTitle(one.title, 60) }) : t("{n} tasks: {time} each.", { n: list.length, time: leadLong(n) })))); b.setAttribute("aria-pressed", String(list.every((x) => x.effort === n))); } body.append(el("h3", "", t("How long?")), long);
    if (leadProjects().length > 1) { const label = el("label", "shelf-pick", t("Project")), box = label.appendChild(el("select")), same = list.every((x) => (x.project || "") === (list[0].project || "")); if (!same) box.appendChild(el("option", "", t("Different ones"))).value = "?"; for (const [v, text] of leadProjects()) box.appendChild(el("option", "", text)).value = v; box.value = same ? list[0].project || "" : "?"; box.onchange = () => box.value !== "?" && edit(box, { project: box.value }, t("Project: {name}", { name: box.selectedOptions[0].textContent })); body.append(label); }
    const row = body.appendChild(el("div", "row")); if (one) row.append(leadButton(t("Open the task"), () => leadItem(one.id), "link")); const risk = list.filter((x) => Lead.isCritical(s, x) || Lead.isGroup(s, x.id)); if (risk.length < list.length) row.append(leadButton(one ? t("Let it go") : t("Let them go"), async (b) => { const off = list.filter((x) => !risk.includes(x)); if (await leadTry(b, off.map((x) => ({ op: "cancel", id: x.id })), { expect: shelfExpect(off), said: [off.length === 1 ? t("Let go: {title}", { title: planTitle(off[0].title, 60) }) : t("{n} tasks let go.", { n: off.length }), risk.length ? t("{n} stay, because they carry a risk or have subtasks.", { n: risk.length }) : ""].filter(Boolean).join(" ") })) { shelf1.sel = null; if (lead.sheet) leadClose(true); shelfDraw(); } }, "link"));
  };
  draw();
}
function openShelfSet(rows) { const ids = shelfIds(rows); leadOpen(ids.length === 1 ? planTitle(leadState().items[ids[0]].title, 90) : t("{n} tasks", { n: ids.length }), (body) => shelfForm(ids, body), { again: () => shelfForm(ids, $("lead-body")) }); }

/* ---- Several at once ---- */
function shelfTick(x) { const ids = shelfIds([x]), b = leadButton("", () => { const all = ids.every((id) => shelf1.sel.has(id)); ids.forEach((id) => (all ? shelf1.sel.delete(id) : shelf1.sel.add(id))); shelfDraw(); }, "tick shelf-tick"); b.setAttribute("role", "checkbox"); b.setAttribute("aria-checked", String(ids.length > 0 && ids.every((id) => shelf1.sel.has(id)))); b.setAttribute("aria-label", t("Choose: {title}", { title: x.title })); b.dataset.keep = `c${x.key}`; b.disabled = !ids.length; return b; }
/* rows: everything of one's own that the page shows, so that "All" means what can be seen. */
function drawShelf(rows, all) {
  const on = shelf1.sel, bar = $("back-chosen"); bar.hidden = !on; if (!on) return;
  const open = new Set(shelfIds(all)); for (const id of on) if (!open.has(id)) on.delete(id); const seen = shelfIds(rows), full = seen.length > 0 && seen.every((id) => on.has(id)), mins = [...on].reduce((n, id) => n + (leadState().items[id].left || leadState().items[id].effort || 0), 0);
  leadKeep(bar, () => { const say = el("b", "", on.size ? [on.size === 1 ? t("1 chosen") : t("{n} chosen", { n: on.size }), mins && leadLong(mins)].filter(Boolean).join(", ") : t("Tick what belongs together")), go = leadButton(t("Plan them"), () => openShelfSet([...on].map((id) => ({ kind: "item", id, title: leadState().items[id].title, one: leadState().items[id] }))), "main"), each = leadButton(full ? t("None") : t("All"), () => { seen.forEach((id) => (full ? on.delete(id) : on.add(id))); shelfDraw(); }, "link"), end = leadButton(t("Cancel"), () => { shelf1.sel = null; shelfDraw(true); $("back-extra").firstElementChild.focus(); }, "link"); say.setAttribute("role", "status"); go.disabled = !on.size; go.hidden = vPlace() === "wide"; go.dataset.keep = "sel-go"; each.dataset.keep = "sel-all"; end.dataset.keep = "sel-end"; return [say, go, each, end]; });
}
$("back-pick").onclick = () => { shelf1.sel = new Set(); shelfDraw(true); }; $("back-show").onclick = openShelf;
