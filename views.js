"use strict";
/* Views: different ways to look at the same tasks. A view is a list of parts, such as the hours or a board (view-parts.js), with a top, a colour and a size.
   The ready-made ones follow methods and planners people have used for years; each says where its idea comes from. Every one can be changed or copied.
   A view holds no tasks: whatever is ticked, moved or timed in it happens to the task itself, so it is the same in all of them.
   What is kept: which view the phone and the computer open with, changed and own views, what was picked for the day and the week (coach/views), and notes and habits (coach/pad). */
/* The four that come with the app, and the week, which has its own tab and stands in no list (fixed). Everything else can be built from the parts.
   id, name, a short name for the tab on a phone, when it helps, where the idea comes from, its parts. A part: [kind, settings, wide]; wide takes the whole width on a computer. */
const PLAN_VIEWS = [
  { id: "simple", name: w("The desk"), when: w("Any day. Your hours, what comes first, and your week"), idea: w("The page this app opens with."), top: "picture", days: true, parts: [["one"], ["hours"], ["list", { of: "week" }], ["list", { of: "later" }]] },
  { id: "board", name: w("Board"), when: w("You start much and finish little"), idea: w("Personal Kanban by Jim Benson: see all work, and keep few things started at the same time."), top: "date", parts: [["board", { most: 3 }, true]] },
  { id: "matrix", name: w("Urgent or important"), short: w("Urgent"), when: w("Everything seems urgent"), idea: w("The Eisenhower matrix: do it, plan it, hand it over or let it go."), top: "date", parts: [["matrix", {}, true]] },
  { id: "themes", name: w("Theme days"), short: w("Themes"), when: w("Every day pulls you in all directions"), idea: w("Jack Dorsey ran two companies this way: each day of the week has one subject."), top: "date", parts: [["week", { span: "work", themes: [w("Team"), w("Deep work"), w("Stakeholders"), w("Projects"), w("Review and learning"), "", ""] }, true], ["list", { of: "undated", name: w("Without a day") }, true]] },
  { id: "week", fixed: true, name: w("Week on one page"), when: w("Planning on Friday or Monday"), idea: w("The weekly page of paper planners: five days next to each other."), top: "date", parts: [["week", { span: "next" }, true], ["list", { of: "undated", name: w("Without a day") }, true]] },
];
const VIEW_TONES = [["sea", w("Sea")], ["graphite", w("Graphite")], ["forest", w("Forest")], ["blue", w("Blue")], ["plum", w("Plum")], ["clay", w("Clay")]];
const VIEW_KEEPS = ["pick", "week", "aim"]; // these name tasks, so in the example they stay in the page
const view1 = { demo: {}, open: {}, group: "", month: "", day: "", grid: "", logDay: "", prop: { from: 0, out: [] }, timer: null, table: { sort: "when", down: false, only: "all", chosen: new Set() }, drag: null, note: null, sent: [] };

/* ---- What is kept ---- */
const vGet = (key) => (lead.demo && VIEW_KEEPS.includes(key) ? view1.demo[key] : data.views?.[key]);
/* Shown at once, and put back if it can't be saved. */
async function vKeep(patch, doc = "views") {
  if (lead.demo && Object.keys(patch).every((k) => VIEW_KEEPS.includes(k))) { Object.assign(view1.demo, patch); drawPlanDay(); return true; }
  const was = data[doc], one = { doc, patch }, over = () => { view1.sent = view1.sent.filter((x) => x !== one); }; view1.sent.push(one); data[doc] = laidOver(was || {}, patch); drawPlanDay();
  const ok = await write(() => merge(`coach/${doc}`, patch, Boolean(was))); if (ok) setTimeout(over, 1000); else { over(); data[doc] = was; drawPlanDay(); } return ok;
}
/* The other notes can arrive while a choice is still on its way; without this the old one would show for a moment. */
const vFresh = (doc, value) => view1.sent.filter((x) => x.doc === doc).reduce((v, x) => laidOver(v || {}, x.patch), value);
const vPlace = () => (innerWidth >= 1100 ? "wide" : "phone");
/* A view as it is used: the ready-made one, or what the person made of it. */
const vReady = (id) => { const x = PLAN_VIEWS.find((y) => y.id === id); return x && { ...x, tone: "sea", size: "normal", room: "airy", days: Boolean(x.days), parts: x.parts.map(([k, set = {}, wide = false]) => ({ k, set, wide })) }; };
function vOf(id) {
  const base = vReady(id), mine = own(data.views?.made || {}, id); if (!mine) return base || null; const from = base || vReady(mine.base) || {};
  return { ...from, mine: !base, ...mine, id, changed: true, parts: mine.parts.filter((x) => Object.hasOwn(V_PARTS, x.k)) };
}
const vMine = () => Object.entries(data.views?.made || {}).filter(([id, x]) => x && !vReady(id)).map(([id]) => vOf(id)).sort((a, b) => a.name.localeCompare(b.name));
const vShort = (x) => (innerWidth < 600 && x.short && !x.changed ? t(x.short) : vText(x.name)); // the tabs of a phone have little room
const vMyPick = () => { const id = data.views?.use?.[vPlace()] || "simple"; return vOf(id) ? id : "simple"; }, vOwn = () => !["simple", "week"].includes(vMyPick());
/* What Plan shows: the day, the week, or the layout the person has chosen. It opens with the day, unless a layout was chosen on purpose (open). */
/* A window that becomes a phone or a computer opens with the choice made there. */
const vTab = () => { const place = vPlace(); if (plan1.place && plan1.place !== place) plan1.tab = ""; plan1.place = place; return vTabOf(); }, vTabOf = () => (plan1.tab === "own" && !vOwn() ? "day" : plan1.tab || (data.views?.open?.[vPlace()] ? (vOwn() ? "own" : vMyPick() === "week" ? "week" : "day") : "day"));
const vNow = () => { const at = vTab(); return vOf(at === "own" ? vMyPick() : at === "week" ? "week" : "simple"); };
const vPlain = (view) => view.id === "simple" && !view.changed; // the first page, drawn as it always was
const vText = (text) => (typeof text === "string" && text ? t(text) : "");

/* ---- The tasks, once for all parts ---- */
/* Everything open with the place it has: today, week, later, waits (for something) or others (somebody else has it). date: its day, where it has one. */
function vAll(base) {
  if (base.all) return base.all; const { today, s } = base, day1 = dayHolds(today, base), next = planNext(base, today).filter((x) => !day1.rows.some((y) => y.key === x.key)), ids = (x) => (x.id ? [x.id, ...(x.kind === "day" ? [LeadImport.idOf("steps", x.id)] : [])] : []), back = backlogOf(base, new Set([...day1.rows, ...next].flatMap(ids))), end = weekSoon(today), due = (x) => (x.kind === "item" ? Lead.dueOf(s, x.one) : x.one?.due) || "", put = (list, where) => list.map((x) => ({ ...x, where, date: due(x) || undefined }));
  const day = day1.rows.map((x) => ({ ...x, where: "today", date: today })), open = [...day, ...next.map((x) => ({ ...x, where: x.date <= end ? "week" : "later" })), ...put(back.next, "week"), ...put([...back.fresh, ...back.later], "later")], rank = new Map(base.rank.map((x, i) => [x.item.id, i])), at = (x) => (day1.pool.findIndex((y) => y.key === x.key) + 1 || (rank.has(x.id) ? 100 + rank.get(x.id) : 90000));
  return (base.all = { day1, open, waits: put(back.waits, "waits"), others: put(back.others, "others"), todo: open.filter((x) => vCan(x)).sort((a, b) => at(a) - at(b)) });
}
const vCan = (x) => ["item", "step", "day"].includes(x.kind), vItem = (x) => (x.kind === "item" ? x.one : null), vMins = (x) => (x.mins && !x.guess ? x.mins : x.one?.effort || x.one?.minutes || null);
const vWhen = (x) => (x.where === "today" ? t("Today") : x.date ? planBig(leadDay(x.date)) : "");
/* What stands under a title. where: the day is said, because the part doesn't show it. */
function vSub(x, where = true) { const s = leadState(), one = vItem(x), due = one && Lead.dueOf(s, one); return [where ? (due && due < leadToday() ? t("was due {day}", { day: leadDay(due) }) : vWhen(x)) : due && due < leadToday() ? t("was due {day}", { day: leadDay(due) }) : "", vMins(x) ? leadLong(vMins(x)) : "", one?.life ? t("personal") : "", one && !Lead.isMine(one) ? leadName(one.owner) : "", x.kind === "meet" ? [x.from !== undefined ? Lead.clockText(x.from) : "", x.cal?.all ? t("all day") : t("meeting")].filter(Boolean).join(", ") : x.kind === "moment" ? t("big moment") : "", one ? subOf(x) || s.projects[one.project]?.name : ""].filter(Boolean).join(" · "); }

/* ---- One line, one card, and moving it ---- */
const vIcon = (d) => { const svg = document.createElementNS(SVG, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); shape(svg, "path", { d }); return svg; };
const V_MOVE = "M7 8h11m0 0l-3-3m3 3l-3 3M17 16H6m0 0l3-3m-3 3l3 3", V_UP = "M12 18V6m0 0l-5 5m5-5l5 5", V_DOWN = "M12 6v12m0 0l-5-5m5 5l5-5", V_LEFT = "M14.500 6L8.500 12l6 6", V_RIGHT = "M9.500 6l6 6-6 6";
const vMini = (icon, label, run, key) => { const b = leadButton("", run, "v-ic"); b.append(vIcon(icon)); b.setAttribute("aria-label", label); b.title = label; if (key) b.dataset.keep = key; return b; };
/* moves: where it can go from here, as [word, explanation, place]. to: is done with it instead of the usual tick. */
function vRow(x, { sub = vSub(x), moves, tick, as = "li", more } = {}) {
  const li = el(as, "todo v-row"), text = el("div"); li.dataset.kind = x.kind; li.dataset.key = x.key; if (vCan(x) && (!vItem(x) || Lead.isMine(x.one))) { const b = tick ? tick(x) : planTick(x); li.append(b); } else li.classList.add("no-tick"); text.append(planName(x)); if (sub) text.append(el("small", "", sub)); else if (!more) li.classList.add("one"); if (more) text.append(more); li.append(text);
  if (moves && x.kind !== "meet" && x.kind !== "moment") { li.append(vMini(V_MOVE, t("Move: {title}", { title: planTitle(x.title, 60) }), () => vMenu(x, moves), `m${x.key}`)); vDrag(li, x); } return li;
}
function vMenu(x, moves) {
  leadOpen(planTitle(x.title, 90), (body) => { const box = body.appendChild(el("div", "sort-to")); body.prepend(el("p", "soft", t("Where does it go?"))); for (const [word, text, to] of [...moves(x), [t("Open the task"), t("All its details"), "open"]]) { const b = box.appendChild(leadButton("", async (n) => { n.disabled = true; leadClose(true); await vGo(x, to); })); b.append(el("b", "", word), text ? el("small", "", text) : ""); } });
}
/* On a computer a card can also be dragged. A place says with data-to what happens to it there. */
const V_MOUSE = matchMedia("(hover:hover) and (pointer:fine)");
function vDrag(node, x) { if (!V_MOUSE.matches || !["item", "step"].includes(x.kind)) return; node.draggable = true; node.ondragstart = (event) => { view1.drag = x; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", x.title); node.classList.add("is-drag"); }; node.ondragend = () => { view1.drag = null; node.classList.remove("is-drag"); }; }
function vDrop(node, to) { node.dataset.to = to; node.ondragover = (event) => { if (!view1.drag) return; event.preventDefault(); node.classList.add("is-over"); }; node.ondragleave = (event) => { if (!node.contains(event.relatedTarget)) node.classList.remove("is-over"); }; node.ondrop = (event) => { node.classList.remove("is-over"); const x = view1.drag; view1.drag = null; if (!x) return; event.preventDefault(); vGo(x, to); }; return node; }
/* Every move of every view. What can't be done is said, and nothing is half done. */
async function vGo(x, to) {
  if ((x.offer || x.no) && to !== "open") return wkMove(x.key, to); // only offered (ready-week.js)
  if (to === "open") return planOpen(x); if (to === "done") return planDone(x); const [kind, value = ""] = [to.split(":")[0], to.slice(to.indexOf(":") + 1)], title = planTitle(x.title, 60);
  if (x.kind === "step") { if (kind !== "day") return toast(t("A growth step only has a day. Open it to change more.")); const was = x.one.due || null; if (await write(() => db.doc(`steps/${x.id}`).update({ due: value }))) toast(t("Moved to {day}.", { day: leadDay(value) }), () => write(() => db.doc(`steps/${x.id}`).update({ due: was }))); return; }
  if (x.kind === "day" && kind !== "day") return planOpen(x);
  if (x.kind === "day") { const old = data.days.find((d) => d.id === x.plan.id); if (beginFull(value)) return; try { await leadDo([{ op: "addItem", title: x.title, state: "backlog" }, { op: "pin", id: { ref: 1 }, day: value }], { quiet: true }); if (old) await leftMark([{ day: old.id, text: x.title }]); if (old) { const items = old.items.filter((y) => y.text !== x.title); await write(() => (items.length ? db.doc(`days/${old.id}`).update({ items }) : db.doc(`days/${old.id}`).delete())); } toast(t("Planned for {day}.", { day: leadDay(value) })); } catch (e) { toast(leadError(e)); } return; }
  const s = leadState(), one = s.items[x.id]; if (!one) return; const act = async (ops, said) => { try { if (!ops.length) return true; await leadDo(ops, { expect: leadMine(one.id), said }); return true; } catch (e) { toast(leadError(e)); if (e?.field === "why") leadItem(one.id); return false; } }, fresh = one.state === "inbox" ? [{ op: "state", id: one.id, to: "backlog" }] : [];
  if (kind === "give") return leadHand(one.id); if (kind === "day") { if (!(one.due && value >= one.due) && beginFull(value, one.id)) return; const due = one.due && value > one.due; return act(whenOps(s, one, value), due ? t("Moved to {day}, and the due date with it.", { day: leadDay(value) }) : t("Planned for {day}.", { day: leadDay(value) })); }
  if (kind === "week" || kind === "later") { const ok = await act(whenOps(s, one, kind), kind === "week" ? t("It comes next, in the backlog.") : t("It waits in the backlog.")); if (ok && one.due) toast(t("It is due {day}, so it still shows up for that day.", { day: leadDay(one.due) })); return ok; }
  if (kind === "gone") return Lead.isCritical(s, one) ? leadItem(one.id, "cancel") : act([{ op: "cancel", id: one.id }], t("Let go: {title}", { title }));
  if (kind === "doing") return act([{ op: "state", id: one.id, to: "doing" }], t("Started: {title}", { title })); if (kind === "waiting") return vWaits(one);
  if (kind === "project") return act([{ op: "editItem", id: one.id, set: { project: value } }], value ? t("Put under: {name}", { name: s.projects[value]?.name }) : t("It belongs to no project now.")); if (kind === "effort") return act([{ op: "editItem", id: one.id, set: { effort: Number(value) } }], t("{title}: {time}", { title, time: leadLong(Number(value)) }));
  if (kind === "weigh") { const [big, soon] = [value[0] === "1", value[1] === "1"], set = { ...(big ? ((one.prio ?? 9) > 2 ? { prio: 1 } : {}) : (one.prio ?? 0) <= 2 ? { prio: 3 } : {}), ...(Boolean(one.urgent) === soon ? {} : { urgent: soon }) }, ok = await act([...fresh, ...(Object.keys(set).length ? [{ op: "editItem", id: one.id, set }] : [])], t("{title}: {place}", { title, place: t(QUADS.find(([id]) => id === value)[1]) })); if (ok && !soon && vSoonDue(one)) toast(t("It is due {day}, so it stays urgent. Give it another day to change that.", { day: leadDay(Lead.dueOf(leadState(), one)) })); return ok; }
}
function vWaits(one) { leadOpen(t("What does it wait for?"), (body) => body.append(leadForm([["wait", t("It waits for"), "text", { max: 300, hint: t("the answer from finance") }], ["follow", t("Ask again on"), "day"]], { wait: one.wait || "", follow: one.follow || "" }, { go: t("Save"), note: one.title, run: async ({ wait, follow }, key) => { if (!wait.trim()) throw { say: w("Say what it waits for."), field: "wait" }; await leadDo({ op: "state", id: one.id, to: "waiting", wait, ...(follow && { follow }) }, { key, expect: leadMine(one.id), said: t("Waiting: {title}", { title: planTitle(one.title, 60) }) }); } }))); }
const vDays = () => { const today = leadToday(); return [[t("Today"), "", `day:${today}`], ...planWeek(today).slice(1).map((d) => [planBig(leadDay(d)), "", `day:${d}`])]; };
const vPlaces = () => [...vDays().slice(0, 2), [t("Next"), t("No day yet, but it comes first"), "week"], [t("Can wait"), t("It stays in the backlog"), "later"], [t("Hand over"), t("Somebody else can do it"), "give"]];

/* ---- Drawing ---- */
/* The top of a view without the picture: the day, the name of the view and what there is. */
function vHead(view, base) { const all = vAll(base), n = all.todo.filter((x) => x.where === "today").length, m = all.todo.length, h = el("h1", "", view.id === "week" && !view.changed ? t("This week") : vText(view.name)); h.id = "view-name"; return [h, el("p", "main-sub", m ? (n ? t("{n} for today, {m} open in all", { n, m }) : t("Nothing fixed for today, {m} open", { m })) : t("Nothing is open. The plus takes down what comes to mind.")), view.id === "week" && m > 0 && wkDoor(base)]; }
function vTop(view) {
  const plain = vPlain(view), flat = !plain && view.top !== "picture", hero = $("hero"), body = $("today-body"); hero.classList.toggle("is-flat", flat); $("today").classList.toggle("is-day", plain); $("strip").hidden = plain || !view.days; $("view-box").hidden = plain; $("folds").hidden = !plain;
  for (const node of [hero, body]) { if (plain) { delete node.dataset.view; delete node.dataset.tone; } else { node.dataset.view = view.id; node.dataset.tone = view.tone || "sea"; } } body.dataset.size = plain ? "" : view.size || ""; body.dataset.room = plain ? "" : view.room || "";  return flat;
}
/* Every part draws itself. used: what an earlier part shows already, so that lists don't show it twice. A part somebody is typing in is left alone. */
/* On a computer, parts of half the width stand in two columns that each flow on their own, so that a short one leaves no hole beside a long one. */
function vSides(nodes) {
  const out = []; let two = null, n = 0; for (const x of nodes) { if (x.classList.contains("is-wide")) { two = null; out.push(x); continue; } if (!two) { two = el("div", "v-two"); two.append(el("div"), el("div")); out.push(two); n = 0; } two.children[n % 2].append(x); if (!x.hidden) n += 1; } return out;
}
function drawView(view, base, used) {
  const box = $("view-box"), at = document.activeElement, id = box.contains(at) ? at.dataset?.keep : "", typing = box.contains(at) && (at.tagName === "TEXTAREA" || (at.tagName === "INPUT" && at.type !== "checkbox" && at.value)) ? at.closest("[data-part]") : null, ctx = { base, all: vAll(base), used, view }, old = new Map([...box.querySelectorAll("[data-part]")].map((x) => [x.dataset.part, x]));
  const parts = week1.plan ? [view.parts.find((x) => x.k === "week") || { k: "week", set: {}, wide: true }] : view.parts, nodes = parts.map((part, i) => {
    const key = `${view.id}-${i}-${part.k}`, kept = old.get(key), sec = el("section", `v-part is-${part.k}${part.wide ? " is-wide" : ""}`); if (typing && kept === typing) { V_PARTS[part.k].uses?.(ctx, part.set || {}); return kept; } sec.dataset.part = key;
    const set = { ...V_PARTS[part.k].set, ...part.set }, name = set.name !== undefined ? vText(set.name) : "", out = V_PARTS[part.k].draw(ctx, { ...set, title: name, key }); sec.append(...[].concat(out || []).filter(Boolean)); sec.hidden = !sec.childNodes.length; return sec;
  });
  if (typing && nodes.includes(typing)) return nodes.forEach((x) => { if (x !== typing) old.get(x.dataset.part)?.replaceWith(x); });
  box.replaceChildren(...(vPlace() === "wide" ? vSides(nodes) : nodes)); if (id) [...box.querySelectorAll("[data-keep]")].find((x) => x.dataset.keep === id)?.focus({ preventScroll: true });
}
const vSec = (title, n, ...more) => { const head = el("div", "head"); head.append(el("h2", "", title), ...(n === undefined || n === "" ? [] : [el("span", "", String(n))]), ...more); return head; };
/* At most a few lines stand there, the rest behind one tap. */
function vMany(rows, key, most, make, box = el("ul", "todos v-list")) { const fit = fitOn(), open = fit || view1.open[key]; rows.slice(0, open ? 500 : most).forEach((x) => box.append(make(x))); if (fit || rows.length <= most) return [box]; const b = leadButton(open ? t("Show fewer") : t("Show all {n}", { n: rows.length }), () => { view1.open[key] = !open; drawPlanDay(); }, "link v-more"); b.dataset.keep = `o${key}`; return [box, b]; }

/* ---- Choosing ---- */
async function vUse(id, quiet = false) { delete fit1.at.today;
  const place = vPlace(), was = vMyPick(); plan1.date = ""; if (tab !== "today") show("today"); Object.assign(view1, { open: {}, group: "", month: "", day: "", grid: "", logDay: "" }); view1.table.chosen.clear();
  const at = vTab(); plan1.tab = id === "simple" ? "day" : id === "week" ? "week" : "own"; const ok = await vKeep({ use: { [place]: id }, open: { [place]: id !== "simple" } }); if (!ok) { plan1.tab = at; if (tab === "today") drawToday(); } if (ok && !quiet && id !== was) toast(t("Now: {name}", { name: vText(vOf(id).name) }), () => vUse(was, true)); $("today").scrollTop = 0; return ok;
}
function openViews() {
  const now = vNow(), mine = vMine();
  leadOpen(t("How do you want to see your plan?"), (body) => {
    body.classList.add("v-choose"); const top = body.appendChild(el("div", "v-now")), text = el("div"); text.append(el("b", "", vText(now.name)), el("small", "", vText(now.idea))); top.append(vThumb(now), text); const row = text.appendChild(el("div", "row")); row.append(leadButton(t("Change it"), () => openViewEdit(now.id))); if (now.id !== "simple") row.append(leadButton(t("Back to the desk"), () => { leadClose(true); vUse("simple"); }, "link"));
    const all = body.appendChild(el("div", "v-all")), part = (name, views, look = "") => { const sec = all.appendChild(el("section")), grid = el("div", `v-grid${look}`); views.forEach((x) => grid.append(vCard(x, x.id === now.id))); sec.append(el("h3", "", name), grid); };
    if (mine.length) part(t("My own"), mine); part(t("Ready to use"), PLAN_VIEWS.filter((x) => !x.fixed).map((x) => vOf(x.id)), " is-four");
    body.append(el("p", "soft", t("Your tasks are the same in every view. This choice is for this {device}; the other one keeps its own.", { device: vPlace() === "wide" ? t("computer") : t("phone") })), leadButton(t("Build my own"), () => openViewEdit("")));
    { const box = body.appendChild(el("div", "v-size")); box.append(el("b", "", t("Morning to bed")), leadButton(t("My whole day"), () => ryDoor())); }
    if (vMouse.matches) { const size = body.appendChild(el("div", "v-size")); size.append(el("b", "", t("Size on this computer")), vSizes()); }
    { const box = body.appendChild(el("div", "v-size")), row = el("div", "row picks"), draw = () => row.replaceChildren(...[[true, t("Fits the window")], [false, t("One long page")]].map(([on, name]) => { const b = leadButton(name, async () => { const going = vKeep({ fit: on }); draw(); fitWindow(); await going; draw(); fitWindow(); }); b.setAttribute("aria-pressed", String(on === (data.views?.fit !== false))); return b; })); draw(); box.append(el("b", "", t("Pages")), row); }
  });
}
/* How big text and buttons are at a computer with a mouse. A phone or tablet keeps the size for a finger; the rule itself stands in style.css. */
const VIEW_SIZES = [["small", w("Small")], ["medium", w("Medium")], ["large", w("Large")]], vMouse = matchMedia("(min-width:900px) and (hover:hover) and (pointer:fine)"), vSize = () => { document.documentElement.dataset.size = data.views?.size || "small"; };
function vSizes() {
  const row = el("div", "row picks v-sizes"); row.setAttribute("role", "group"); row.setAttribute("aria-label", t("Size on this computer"));
  const draw = () => row.replaceChildren(...VIEW_SIZES.map(([id, name]) => { const b = leadButton(t(name), async () => { const going = vKeep({ size: id }); vSize(); draw(); await going; vSize(); draw(); }); b.setAttribute("aria-pressed", String(id === (data.views?.size || "small"))); return b; })); draw(); return row;
}
function openSize() { leadOpen(t("Text and button size on a computer"), (body) => body.append(el("p", "soft", vMouse.matches ? t("It changes at once, on every page.") : t("This is for a computer with a mouse. Phones and tablets keep the size for a finger.")), vSizes())); }
function vCard(x, on) { const b = leadButton("", () => { leadClose(true); vUse(x.id); }, "v-card"); b.dataset.view = x.id; b.setAttribute("aria-pressed", String(on)); b.append(vThumb(x), el("b", "", vText(x.name)), el("small", "", x.when && !x.mine ? vText(x.when) : t("Made by you"))); return b; }
/* A small picture, drawn from the parts, so that it is right for changed views as well. */
function vThumb(view) {
  const svg = document.createElementNS(SVG, "svg"), H = 130; svg.setAttribute("viewBox", `0 0 120 ${H}`); svg.setAttribute("class", "v-thumb"); svg.setAttribute("aria-hidden", "true"); svg.dataset.tone = view.tone || "sea"; const box = (x, y, wide, high, look, r = 2.5) => { if (y < H) shape(svg, "rect", { x, y, width: Math.max(0.5, wide), height: Math.min(high, H - y), rx: Math.min(r, wide / 2, high / 2), class: `vt-${look}` }); };
  if (vPlain(view)) { box(8, 10, 40, 5, "ink"); for (let i = 0; i < 8; i++) box(8, 24 + i * 13, 66, 1, "line", 0.5); box(16, 26, 56, 10, "soft"); box(16, 51, 56, 23, "main"); box(82, 10, 30, 5, "ink"); box(82, 20, 24, 3, "line"); box(82, 28, 16, 7, "main", 3); for (let i = 0; i < 5; i++) box(82, 46 + i * 9, [26, 18, 30, 12, 20][i], 3, "soft"); return svg; }
  let y = 8;
  if (view.top === "picture") { box(0, 0, 120, 38, "deep", 0); box(8, 8, 62, 5, "white"); box(8, 17, 42, 5, "white"); box(8, 27, 18, 6, "white", 3); y = 46; } else { box(8, 8, 26, 3, "line"); box(8, 14, 56, 6, "ink"); y = 28; }
  if (view.days && y < H) { for (let i = 0; i < 5; i++) box(8 + i * 21, y, 19, 9, i ? "soft" : "main", 3); y += 15; }
  for (const { k, set = {} } of view.parts.slice(0, 4)) { if (y > H - 10) break; y += V_PARTS[k].mini((x, dy, wide, high, look, r) => box(8 + x * 1.04, y + dy, wide * 1.04, high, look, r), { ...V_PARTS[k].set, ...set }) + 8; } return svg;
}

/* ---- Changing a view ---- */
/* The person works on a copy; the page changes when it is saved. A ready-made view keeps its place and can be put back as it was. */
const vDraft = (x) => JSON.parse(JSON.stringify({ name: vText(x.name), base: x.id, top: x.top || "date", days: Boolean(x.days), tone: x.tone || "sea", size: x.size || "normal", room: x.room || "airy", parts: x.parts.map(({ k, set, wide }) => ({ k, wide: Boolean(wide), set: vWords(set || {}) })) }));
const vWords = (set) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, k === "name" ? vText(v) : ["names", "themes"].includes(k) ? v.map(vText) : v])); // the texts of ready-made views in the person's language, to change them
function openViewEdit(id) {
  const old = id && vOf(id), simple = id === "simple" && !old.changed, own = !id || Boolean(old?.mine), draft = old ? vDraft(old) : { name: "", base: "", top: "date", days: false, tone: "sea", size: "normal", room: "airy", parts: [{ k: "one", wide: true, set: {} }, { k: "list", wide: false, set: { of: "today" } }] };
  let first = JSON.stringify(draft), openAt = -1; if (simple) draft.parts.splice(2, 0, { k: "list", wide: false, set: { of: "today" } }); if (simple) draft.parts.shift(); if (simple) first = "";
  leadOpen(id ? t("Change: {name}", { name: vText(old.name) }) : t("Build my own view"), (body) => {
    body.classList.add("v-edit"); const all = body.appendChild(el("div", "v-form")), side = el("div", "v-side"), wrong = el("p", "lead-wrong"); wrong.hidden = true; wrong.setAttribute("role", "alert");
    const touched = () => { lead.sheet.dirty = JSON.stringify(draft) !== first; side.replaceChildren(vThumb(draft)); }, group = (label, list, now, run, look = "") => { const wrap = el("fieldset", "lead-field"), row = el("div", `row picks ${look}`); wrap.append(el("legend", "", label), row); const draw = (v) => row.replaceChildren(...list.map(([value, name]) => { const b = leadButton(look ? "" : name, () => { run(value); draw(value); touched(); }); if (look) { b.append(el("i"), name); b.dataset.tone = value; } b.setAttribute("aria-pressed", String(v === value)); return b; })); draw(now); return wrap; };
    const name = el("div", "lead-field"), label = el("label", "", t("Name")), input = el("input"); input.id = "view-title"; label.htmlFor = input.id; input.maxLength = 60; input.value = draft.name; input.oninput = () => { draft.name = input.value; touched(); }; name.append(label, input);
    const parts = el("section", "v-parts"), drawParts = (focus) => { parts.replaceChildren(el("h3", "", t("What is on it, from top to bottom")), ...draft.parts.map((part, i) => vPartCard(part, i, draft, { open: openAt === i, redraw: (f) => { drawParts(f); touched(); }, touched, toggle: () => { openAt = openAt === i ? -1 : i; drawParts(`e${i}`); }, moved: (to) => { openAt = -1; [draft.parts[i], draft.parts[to]] = [draft.parts[to], draft.parts[i]]; drawParts(`${to < i ? "u" : "d"}${to}`); touched(); } })), vAddPart(draft, () => { openAt = -1; drawParts("add"); touched(); })); if (focus) [...parts.querySelectorAll("[data-at]")].find((x) => x.dataset.at === focus && !x.disabled)?.focus({ preventScroll: true }); };
    const look = el("details", "lead-more"); look.append(el("summary", "", t("Colour, size and top")), group(t("Colour"), VIEW_TONES.map(([v, n]) => [v, t(n)]), draft.tone, (v) => { draft.tone = v; }, "v-tones"), group(t("Text"), [["normal", t("Normal")], ["large", t("Large")]], draft.size, (v) => { draft.size = v; }), group(t("Spacing"), [["airy", t("Airy")], ["close", t("Close together")]], draft.room, (v) => { draft.room = v; }), group(t("Top of the page"), [["date", t("Name and date")], ["picture", t("Picture with the one thing")]], draft.top, (v) => { draft.top = v; }), group(t("Five days to choose from"), [[true, t("Show")], [false, t("Hide")]], draft.days, (v) => { draft.days = v; })); look.open = !id;
    const save = async (b, as) => { wrong.hidden = true; if (!draft.name.trim()) { wrong.textContent = t("Give it a name."); wrong.hidden = false; return input.focus(); } if (!draft.parts.length) { wrong.textContent = t("Add at least one part."); wrong.hidden = false; return; } if (vMine().length >= 30 && !(own && id && !as)) { wrong.textContent = t("You have thirty views of your own. Delete one first."); wrong.hidden = false; return; }
      b.disabled = true; const to = as || !id || simple ? `my${newId().replace(/[^\w]/g, "").slice(0, 16)}` : id, place = vPlace(), ok = await vKeep({ made: { [to]: { ...draft, name: draft.name.trim() } }, use: { [place]: to }, open: { [place]: true } }); b.disabled = false; if (!ok) return; plan1.tab = "own"; if (tab === "today") drawToday(); leadClose(true); $("today").scrollTop = 0; toast(t("Saved: {name}", { name: draft.name.trim() }), async () => { const was = simple ? "simple" : id || "simple"; await vKeep({ made: { [to]: to === id && old.changed ? { ...vDraft(old), base: old.base || id } : null }, use: { [place]: was } }); }); };
    const foot = el("div", "row lead-foot"), rest = el("div", "row"); foot.append(leadButton(t("Save"), (b) => save(b, false), "main")); if (id && !simple) foot.append(leadButton(t("Save as a new view"), (b) => { if (draft.name.trim() === vText(old.name)) { draft.name = t("{name}, my way", { name: draft.name.trim() }).slice(0, 60); input.value = draft.name; } save(b, true); }));
    if (id && !own && old.changed) rest.append(leadButton(t("Put it back as it was made"), async () => { const was = vDraft(old); leadClose(true); if (await vKeep({ made: { [id]: null } })) toast(t("{name} is as it was made.", { name: vText(vOf(id).name) }), () => vKeep({ made: { [id]: { ...was, base: id } } })); }, "link"));
    if (id && own) rest.append(leadButton(t("Delete this view"), async () => { const was = { ...vDraft(old), base: old.base || "" }, use = data.views?.use || {}, back = Object.fromEntries(Object.entries(use).filter(([, v]) => v === id).map(([k]) => [k, "simple"])); leadClose(true); if (await vKeep({ made: { [id]: null }, use: back })) toast(t("Deleted: {title}", { title: was.name }), () => vKeep({ made: { [id]: was }, use })); }, "link"));
    drawParts(); all.append(name, parts, look, wrong, foot, rest); body.append(side); touched(); if (simple) lead.sheet.dirty = false; if (simple) all.prepend(el("p", "lead-note", t("The simple list always stays. What you change here becomes a view of your own.")));
  }, { back: () => openViews() });
}
/* One part in the editor: up, down, its settings, and out. */
function vPartCard(part, i, draft, { open, redraw, touched, toggle, moved }) {
  const spec = V_PARTS[part.k], card = el("div", "v-pc"), head = card.appendChild(el("div", "v-pc-head")), title = part.k === "list" ? `${t(spec.name)}: ${vText(part.set.name) || t(LISTS[part.set.of || "today"])}` : t(spec.name), name = leadButton("", toggle, "v-pc-name"), at = (b, key) => { b.dataset.at = key; return b; }; name.append(el("b", "", title), el("small", "", t("Change"))); name.setAttribute("aria-expanded", String(open)); at(name, `e${i}`);
  const up = at(vMini(V_UP, t("Up: {name}", { name: title }), () => moved(i - 1)), `u${i}`), down = at(vMini(V_DOWN, t("Down: {name}", { name: title }), () => moved(i + 1)), `d${i}`); up.disabled = i === 0; down.disabled = i === draft.parts.length - 1; head.append(name, up, down); if (!open) return card;
  const box = card.appendChild(el("div", "v-pc-set")), now = { ...vWords(spec.set || {}), ...part.set }, put = (key, value) => { part.set[key] = value; now[key] = value; touched(); };
  for (const [key, label, type, more = {}] of [...(spec.opts || []), ...(spec.set && "name" in spec.set ? [["name", w("Heading"), "text"]] : [])]) {
    if (more.when && !more.when(now)) continue; const uid = `vo-${i}-${key}`;
    if (type === "flag") { const l = box.appendChild(el("label", "check")), c = l.appendChild(el("input")); c.type = "checkbox"; c.checked = Boolean(now[key]); c.onchange = () => { put(key, c.checked); redraw(`e${i}`); }; l.append(t(label)); continue; }
    if (type === "slots") { now.names.forEach((n, j) => { const row = box.appendChild(el("div", "v-slot-set")), text = row.appendChild(el("input")), less = vMini("M6 12h12", t("Fewer"), () => step(-1)), many = vMini("M12 6v12M6 12h12", t("More"), () => step(1)), num = el("output", "", String(now.counts[j])), step = (d) => { const list = [...now.counts], sum = list.reduce((a, b) => a + b, 0); list[j] = Math.min(9, Math.max(0, list[j] + d)); if (list.reduce((a, b) => a + b, 0) > 12 && d > 0) return; if (sum + d < 1) return; put("counts", list); num.textContent = String(list[j]); }; text.value = n; text.maxLength = 60; text.setAttribute("aria-label", t("Name of group {n}", { n: j + 1 })); text.oninput = () => { const list = [...now.names]; list[j] = text.value; put("names", list); }; row.append(less, num, many); }); const row = box.appendChild(el("div", "row")); if (now.names.length < 4) row.append(leadButton(t("Add a group"), () => { put("names", [...now.names, t("More")]); put("counts", [...now.counts, 1]); redraw(`e${i}`); }, "link")); if (now.names.length > 1) row.append(leadButton(t("Remove the last group"), () => { put("names", now.names.slice(0, -1)); put("counts", now.counts.slice(0, -1).map((n, j, all) => (all.every((y) => !y) && !j ? 1 : n))); redraw(`e${i}`); }, "link")); continue; }
    if (type === "themes") { const names = [1, 2, 3, 4, 5, 6, 0].map((n) => new Date(Date.UTC(2026, 1, 1 + n, 12)).toLocaleDateString(words.code, { weekday: "long", timeZone: "UTC" })), list = [...Array(7)].map((_, j) => now.themes?.[j] || ""), wrap = box.appendChild(el("fieldset", "lead-field v-themes")); wrap.append(el("legend", "", t(label))); names.forEach((n, j) => { const l = wrap.appendChild(el("label", "", n)), f = l.appendChild(el("input")); f.maxLength = 40; f.value = list[j]; f.oninput = () => { list[j] = f.value; put("themes", [...list]); }; }); continue; }
    if (type === "cols") { const wrap = box.appendChild(el("fieldset", "lead-field")); wrap.append(el("legend", "", t(label))); Object.entries(TABLE_COLS).forEach(([k, n]) => { const l = wrap.appendChild(el("label", "check")), c = l.appendChild(el("input")); c.type = "checkbox"; c.checked = now.cols.includes(k); c.onchange = () => put("cols", Object.keys(TABLE_COLS).filter((y) => (y === k ? c.checked : now.cols.includes(y)))); l.append(t(n)); }); continue; }
    const wrap = box.appendChild(el("div", "lead-field")), l = wrap.appendChild(el("label", "", t(label))), field = wrap.appendChild(el(type === "pick" ? "select" : "input")); field.id = l.htmlFor = uid; if (type === "pick") { more.options.forEach(([v, n]) => { field.appendChild(el("option", "", t(n))).value = String(v); }); field.value = String(now[key]); field.onchange = () => { const v = more.options.find(([y]) => String(y) === field.value)[0]; put(key, v); if (key === "of") delete part.set.name; redraw(`e${i}`); }; } else { field.maxLength = 60; field.value = now[key] || ""; field.placeholder = t(more.hint || "") || ""; field.oninput = () => put(key, field.value); }
  }
  const wide = box.appendChild(el("label", "check v-wide-set")), c = wide.appendChild(el("input")); c.type = "checkbox"; c.checked = Boolean(part.wide); c.onchange = () => { part.wide = c.checked; touched(); }; wide.append(t("Whole width on a computer")); box.append(leadButton(t("Take this part out"), () => { draft.parts.splice(i, 1); toggle(); redraw("add"); }, "link")); return card;
}
function vAddPart(draft, done) {
  const fold = el("details", "lead-more v-add"), sum = el("summary", "", t("Add a part")), list = el("div", "v-add-list"); sum.dataset.at = "add"; fold.append(sum, draft.parts.length >= 12 ? el("p", "soft", t("Twelve parts are the most. Take one out first.")) : list); Object.entries(V_PARTS).forEach(([k, x]) => { const b = list.appendChild(leadButton("", () => { draft.parts.push({ k, wide: Boolean(x.wide), set: {} }); done(); })); b.append(el("b", "", t(x.name)), el("small", "", t(x.about))); }); return fold;
}
/* Another width may mean another view, such as a phone that is turned or a window that is made small. */
let vWasPlace = ""; addEventListener("resize", () => { const now = vPlace(); if (now !== vWasPlace) { vWasPlace = now; if (loaded && tab === "today" && !$("hero").hidden) drawPlanDay(); } });
