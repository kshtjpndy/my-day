"use strict";
/* The desk: the day as blocks of time, and beside it the one thing and the week. The backlog has a page of its own; from the day it is one tap away (hours.js).
   The backlog never disappears: it holds everything that has no day yet, what comes first on top, and it says so when it is empty. */
const PLAN_DESK = { quarter: 15, wide: [38, 70], phone: [36, 62], least: 4, bar: 104 }, desk1 = { at: null, date: "", lo: 9, hi: 18, drag: null, spot: null, grab: 0, rows: new WeakMap() };
const deskWide = () => tab === "today" && vPlace() === "wide" && vPlain(vNow()) && !partsOn(), deskHome = () => tab === "work" && lead.tab === "backlog";

/* ---- Where things stand ---- */
/* Only moved if it stands elsewhere, so that nothing loses its focus. */
function deskPlace() {
  const wide = deskWide(), put = (node, box, before = null) => { if (node.parentNode !== box) box.insertBefore(node, before); }, day = $("day-box"); $("today").classList.toggle("is-desk", wide); document.body.classList.toggle("at-desk", wide && !$("today-body").hidden);
  for (const id of ["loose-box", "line-box", "line-foot"]) put($(id), wide ? $("desk-day") : id === "line-foot" ? $("day-form") : day, wide || id === "line-foot" ? null : $("rhythm-line")); put($("day-meet"), wide ? $("desk-head") : $("day-form"), wide ? $("desk-sum") : $("day-whole")); put($("day-pick"), wide ? $("desk-head") : $("day-form"), $("day-meet")); put($("day-list"), $(wide ? "desk-head" : "date-row")); deskPick(wide); $("desk-day").hidden = $("week-box").hidden = !wide || $("today-body").hidden;
}

/* The way to the backlog. On a phone its name is shorter, because three things share that line. */
const deskPick = (wide = deskWide(), back = false) => { $("day-pick").setAttribute("aria-label", back ? t("Back to the backlog") : t("Add from backlog")); $("day-pick").lastChild.textContent = back ? t("Back to the backlog") : wide ? t("Add from backlog") : innerWidth > 560 ? t("From backlog") : t("Backlog"); };

/* ---- The backlog ---- */
/* It has no day: nothing is due, planned or put off to a day. */
const deskBare = ({ s, today }, x) => (x.kind === "step" ? !x.one.due : x.kind === "item" && !backDated(s, x.one, today) && !(s.snooze[x.id] > today));
/* Next: urgent, started or chosen to come first. wait: everything else without a day, in the order the day is planned by. dated: what has one. away: waits for something, or somebody else has it. */
function deskList(base) {
  if (base.desk) return base.desk; const { today } = base, day1 = dayHolds(today, base), used = new Set(day1.rows.filter((x) => x.kind === "day" && x.id).flatMap((x) => [x.id, LeadImport.idOf("steps", x.id)])), all = backlogOf(base, used), bare = (x) => deskBare(base, x);
  const next = all.next.filter(bare), place = new Map(base.rank.map((x, i) => [x.item.id, i])), wait = [...all.fresh, ...all.later].filter(bare).sort((a, b) => (place.get(a.id) ?? 1e6) - (place.get(b.id) ?? 1e6)), seen = new Set([...next, ...wait].map((x) => x.key)), own = (x) => !seen.has(x.key) && seen.add(x.key), due = (x) => (x.kind === "item" ? Lead.dueOf(base.s, x.one) || base.s.snooze[x.id] : x.one?.due) || "";
  const dated = [...day1.rows.map((x) => ({ ...x, date: today })), ...planNext(base, today), ...[...all.next, ...all.fresh, ...all.later].map((x) => ({ ...x, date: due(x) }))].filter((x) => vCan(x) && own(x)).sort((a, b) => a.date.localeCompare(b.date)); return (base.desk = { next, wait, dated, away: [...all.waits, ...all.others] });
}
const deskMins = (x) => (x.kind === "item" ? x.one.left || x.one.effort : vMins(x)) || null, deskNeed = (x) => (x.kind === "item" ? Lead.need(leadState(), x.one).mins : deskMins(x)) || 30;
/* A task with subtasks is one line. It stands for the one that comes next, also when it goes into the day. A task whose subtasks are all done waits to be closed. */
/* dated: only those with a day; a subtask whose task stands above already keeps a line of its own there. */
function deskGroups(s, next, wait, dated = null) {
  const by = new Map(), front = new Set(next), all = []; for (const x of [...next, ...wait]) { const top = x.kind === "item" && x.one.parent && s.items[x.one.parent]; if (!top || dated?.has(top.id)) { all.push(x); continue; } const g = by.get(top.id) || { kind: "item", key: `item:${top.id}`, id: top.id, title: top.title, one: top, kids: [], ...(dated && { date: x.date }) }; if (!by.has(top.id)) { by.set(top.id, g); all.push(g); } g.kids.push(x); if (front.has(x)) front.add(g); }
  for (const g of by.values()) { const order = subKids(s, g.id).map((y) => y.id); g.kids.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); g.first = g.kids.find((x) => x.one.state === "doing") || g.kids[0]; }
  if (!dated) for (const x of Object.values(s.items)) if (Lead.isOpen(x) && !x.parent && Lead.isMine(x) && Lead.isGroup(s, x.id) && !Lead.kidsOf(s, x.id).some(Lead.isOpen)) { const g = { kind: "item", key: `item:${x.id}`, id: x.id, title: x.title, one: x, kids: [] }; front.add(g); all.unshift(g); } return [all.filter((x) => front.has(x)), all.filter((x) => !front.has(x))];
}
/* The backlog as a page of its own. */
const drawDeskHome = () => drawBacklog(planBase());
$("back-text").oninput = () => { $("back-go").hidden = !$("back-text").value.trim(); if (shelf1.find === $("back-text").value) return; shelf1.find = $("back-text").value; shelfDraw(true); }; $("back-add").onsubmit = (event) => { event.preventDefault(); leadCapture($("back-text"), $("back-go")); }; $("back-sort").onclick = () => openSort(false, null, true);

/* ---- Into the day, and back ---- */
/* The free time of a day. but: the block that is being moved, which takes no time while it is. */
function deskGaps(date, base = planBase(), but = null) { const day1 = dayHolds(date, base), list = but ? day1.list.filter((x) => (but.session ? x.session !== but.session : x.key !== but.key)) : day1.list; return planLine({ ...day1, list }, base.today).filter((x) => x.free); }
/* The free place next to a time: whole if that is possible, or as much of it as fits. */
function deskSpot(gaps, from, mins) {
  const near = (a, b) => Math.abs(a.from - from) - Math.abs(b.from - from), start = (x) => { const a = Math.ceil(x.from / 15) * 15; return a < x.from + x.free ? a : Math.ceil(x.from / 5) * 5; }, whole = gaps.map((x) => { const a = start(x), z = x.from + x.free - mins; return z < a ? null : { from: Math.min(Math.max(Math.round(from / 15) * 15, a), Math.floor(z / 5) * 5), mins }; }).filter(Boolean).sort(near)[0]; if (whole) return whole;
  return gaps.map((x) => ({ from: start(x), mins: Math.floor((x.from + x.free - start(x)) / 5) * 5 })).filter((x) => x.mins >= 15).sort(near)[0] || null;
}
/* A time for something. A task gets a session, a step a place in the plan of that day, and an entry of that plan its time. */
/* exact: the person chose start and end, so it stands there as it was chosen. */
async function deskPut(x, date, from, mins, node, exact = false) {
  const clock = Lead.clockText(from), time = exact ? hourSpan(from, mins) : clock, when = date === leadToday() ? t("Today, {time}: {title}", { time, title: planTitle(x.title, 60) }) : t("{day}, {time}: {title}", { day: planBig(leadDay(date)), time, title: planTitle(x.title, 60) });
  if (x.kind === "day") { if (x.plan.id !== date) return vGo(x, `day:${date}`); const d = data.days.find((y) => y.id === date), was = d?.items; if (!was || was[x.at]?.text !== x.one.text) return null; if (await changeDay(d, { items: was.map((y, i) => (i === x.at ? { ...y, time: clock, ...(exact && { minutes: mins }) } : y)) })) toast(when, () => changeDay(d, { items: was })); return true; }
  if (x.kind === "step") return planFind(exact ? { ...x, mins } : x, dayHolds(date), from); const s = leadState(), one = s.items[x.id]; if (!one) return null; const ops = whenOps(s, one, date).filter((o) => o.op !== "dropSession" && !(o.op === "pin" && o.on !== false));
  for (const y of one.sessions || []) if (!y.done && (!x.session || y.id === x.session)) ops.push({ op: "dropSession", id: one.id, session: y.id }); ops.push(exact ? { op: "addSession", id: one.id, date, from, mins, why: HOUR_HAND } : { op: "take", id: one.id, date, from, mins }); return leadTry(node, ops, { expect: leadMine(one.id), said: when });
}
/* The next free time of the day. Where nothing is free, it stands on that day without a time, and that is said. */
async function deskToday(x, node, date = planDate()) {
  const base = planBase(), mins = Math.min(480, x.session ? x.mins : deskNeed(x)), day1 = dayHolds(date, base), gaps = deskGaps(date, base, x), from = planSpot(gaps, mins), room = !base.ready || day1.hours.left === undefined || day1.hours.left >= mins || (x.session && day1.list.some((y) => y.session === x.session)); if (from !== null && (room || x.kind !== "item")) return deskPut(x, date, from, mins, node); if (x.kind === "step" || x.kind === "day") return vGo(x, `day:${date}`);
  const one = leadState().items[x.id]; if (!one || (!(one.due && date >= one.due) && beginFull(date, x.id))) return null; const ops = whenOps(leadState(), one, date), on = (dayName(date)); if (!ops.length) return toast(t("No free time of {time} is left that day.", { time: leadLong(mins) })); return leadTry(node, ops, { expect: leadMine(x.id), said: day1.hours.off ? t("{day} is a day off, so it stands there without a time.", { day: on }) : t("{day}, without a time: {time} free in one piece isn't left.", { day: on, time: leadLong(mins) }) });
}
/* What stands in the day without a time says which time is free for it. One tap takes it. */
function deskSlot(li, x, date, free) { if (!["item", "step", "day"].includes(x.kind) || (x.kind === "item" && !Lead.isMine(x.one))) return; const from = planSpot(free, Math.min(480, deskNeed(x))); if (from === null) return; const b = leadButton(Lead.clockText(from), (n) => deskToday(x, n, date), "back-today"); b.dataset.keep = `z${x.key}`; b.setAttribute("aria-label", t("Put it at {time}: {title}", { time: Lead.clockText(from), title: x.title })); b.title = t("The next free time"); li.append(b); }
/* Out of the day, back to where everything without a day waits. */
async function deskBack(x) {
  if (x.kind !== "item") return planOpen(x); const s = leadState(), one = s.items[x.id], today = leadToday(); if (!one) return null; const ops = [...(one.sessions || []).filter((y) => !y.done && (!x.session || y.id === x.session)).map((y) => ({ op: "dropSession", id: one.id, session: y.id })), ...Object.keys(s.pins).filter((d) => d >= today && s.pins[d].includes(one.id)).map((d) => ({ op: "pin", id: one.id, day: d, on: false })), ...(s.snooze[one.id] > today ? [{ op: "snooze", id: one.id, to: "" }] : [])]; const due = Lead.dueOf(s, one);
  if (!ops.length && due) return toast(t("It is due {day}, so it keeps that day. Open it to change that.", { day: leadDay(due) })); return ops.length ? leadTry(null, ops, { expect: leadMine(one.id), said: due ? t("Its time is free again. It is still due {day}.", { day: leadDay(due) }) : t("Back in the backlog: {title}", { title: planTitle(one.title, 60) }) }) : null;
}

/* ---- Dragging, with a mouse ---- */
function deskDrag(node, x) {
  if (!V_MOUSE.matches || !["item", "step", "day"].includes(x.kind) || (x.kind === "item" && (!Lead.isMine(x.one) || x.done))) return; node.draggable = true; const end = () => { deskPick(); view1.drag = desk1.drag = null; node.classList.remove("is-drag"); document.body.classList.remove("is-moving"); deskGhost(null); };
  node.ondragstart = (event) => { view1.drag = desk1.drag = x; desk1.grab = x.from === undefined ? 0 : Math.max(0, event.clientY - node.getBoundingClientRect().top); desk1.gaps = deskGaps(planDate(), planBase(), x); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", x.title); setTimeout(() => { if (desk1.drag !== x) return; node.classList.add("is-drag"); document.body.classList.add("is-moving"); deskPick(true, true); }); }; node.ondragend = end;
}
/* The place it would take, shown before it is let go. */
function deskGhost(spot) { const box = $("line-ghost"); desk1.spot = spot; box.hidden = !spot; if (!spot) return; box.style.top = `${deskY(spot.from)}px`; box.style.height = `${Math.max(24, (spot.mins / 60) * desk1.px - 3)}px`; box.replaceChildren(el("b", "", planTitle(desk1.drag.title, 60)), el("small", "", t("{time} to {end}", { time: Lead.clockText(spot.from), end: Lead.clockText(spot.from + spot.mins) }))); }
const deskY = (min) => ((min - desk1.from * 60) / 60) * desk1.px, deskMin = (y) => desk1.from * 60 + ((y - $("line").getBoundingClientRect().top) / desk1.px) * 60;
{ const box = $("line-box"); box.ondragover = (event) => { const x = desk1.drag; if (!x) return; const spot = deskSpot(desk1.gaps, deskMin(event.clientY - desk1.grab), Math.min(480, x.session ? x.mins : deskNeed(x))); deskGhost(spot); if (spot) event.preventDefault(); }; box.ondragleave = (event) => { if (!box.contains(event.relatedTarget)) deskGhost(null); }; box.ondrop = (event) => { const x = desk1.drag, spot = desk1.spot; deskGhost(null); if (!x || !spot) return; event.preventDefault(); if (x.offer) return readyWish(x, spot.from); if (x.session && spot.from === x.from) return; deskPut(x, planDate(), spot.from, spot.mins); };
  const drop = (node, run) => { node.ondragover = (event) => { if (!desk1.drag) return; event.preventDefault(); node.classList.add("is-over"); }; node.ondragleave = (event) => { if (!node.contains(event.relatedTarget)) node.classList.remove("is-over"); }; node.ondrop = (event) => { node.classList.remove("is-over"); const x = desk1.drag; if (!x) return; event.preventDefault(); run(x); }; };
  drop($("day-pick"), (x) => { if (x.offer) return readyOut(x.key); if (x.from !== undefined || !deskBare(planBase(), x)) deskBack(x); }); desk1.drop = drop; }

/* ---- The day as blocks of time ---- */
/* What was planned and is done stays in its place, so that the day can be read afterwards. */
function deskDone(day1, base) {
  const { s, today } = base, out = day1.closed.filter((x) => x.from !== undefined).map((x) => ({ ...x, done: true })); if (day1.date !== today) return out; for (const x of Object.values(s.items)) if (x.state === "done" && Lead.isMine(x)) for (const y of x.sessions || []) if (y.done && y.date === today) out.push({ kind: "item", key: `item:${x.id}`, id: x.id, title: x.title, one: x, from: y.from, mins: y.mins, session: y.id, done: true }); return out;
}
function drawHours({ base, date, day1, today, line }) {
  const { hours, main } = day1, now = planClock(), timed = [...day1.list, ...day1.meets, ...deskDone(day1, base)].filter((x) => x.from !== undefined), gaps = hours.off ? [] : line.filter((x) => x.free), end = (x) => Math.min(1440, x.from + (x.mins || 30)), show = timed.length || !hours.off, small1 = vPlace() === "phone" && innerWidth < 700; if (desk1.date !== date) Object.assign(desk1, { date, at: null });
  Object.assign(desk1, { lo: Math.floor(Math.min(hours.from, ...timed.map((x) => x.from)) / 60), hi: Math.ceil(Math.max(hours.to, ...timed.map(end)) / 60), now: today ? now : null }); $("line-box").classList.toggle("is-off", !show); $("line-rules").hidden = !show; $("line-foot").hidden = true;
  leadKeep($("line"), () => { if (!show) { const li = el("li", "line-note"); li.append(el("p", "", hours.leave ? t("You are on leave.") : hours.holiday ? hours.holiday : t("A day off."))); if (base.ready && !hours.leave) { const b = leadButton(t("Plan it anyway"), (n) => leadTry(n, { op: "day", date, open: true, holiday: "" }, { said: t("{day} counts as a working day.", { day: dayName(date) }) }), "link"); b.dataset.keep = "openday"; li.append(b); } return [li]; }
    const big = [...gaps].sort((a, b) => b.free - a.free)[0], free = gaps.map((x, i) => { const li = planRow(x, i === 0, today, day1), b = li.querySelector(".free"); if (x === big && V_MOUSE.matches && x.free >= 90) b.dataset.hint = t("Press and drag here to choose a start and an end."); else if (!i && !timed.length) b.lastChild.textContent = t("Tap a time to add something."); desk1.rows.set(li, { from: x.from, to: x.from + x.free, free: true }); b.onclick = (event) => hourTap(event, desk1.rows.get(li)); return li; }), set = timed.map((x) => {
      const li = el("li", "ev"), on = today && !x.done && x.from <= now && end(x) > now, box = planBlock(x, null), small = box.querySelector("small"); li.append(el("time", "", Lead.clockText(x.from)), box); small.textContent = x.done ? t("done") : x.kind === "meet" && !small1 && !x.priv ? (x.cal ? t("from your calendar") : t("meeting")) : on ? (small1 ? t("now") : t("now, {time}", { time: leadLong(x.mins || 30) })) : x.mins ? (small1 || !x.session ? leadLong(x.mins) : hourSpan(x.from, x.mins)) : ""; if (!x.done && !small1 && subOf(x)) small.textContent = [small.textContent, subOf(x)].filter(Boolean).join(" · "); if (x.one?.cue && !x.done) small.textContent = [small.textContent, x.one.cue].filter(Boolean).join(" · "); if (x.done) box.querySelector(".tick")?.remove(); box.addEventListener("click", (e) => { if (!e.target.closest("button")) box.querySelector(".plan-name").click(); });
      box.classList.toggle("top", on && x.kind !== "meet"); box.classList.toggle("is-done", Boolean(x.done)); box.classList.toggle("is-main", x.key === main?.key); desk1.rows.set(li, { from: x.from, to: end(x) }); if (!x.done) deskDrag(li, x); if (x.offer) readyBlock(li, box, x); hourGrips(li, x); return li; }), at = (li) => desk1.rows.get(li).from;
    /* In the order of the day, also for somebody who listens to the page. */
    return [...free, ...set].sort((a, b) => at(a) - at(b)); });
  deskLay();
}
/* Puts the blocks where they belong. Without a window to fill, all hours stand there in a comfortable size. */
function deskLay(px = 54, from = desk1.lo, to = desk1.hi) {
  const box = $("line-box"), rules = $("line-rules"), high = (to - from) * px; Object.assign(desk1, { px, from, to }); if (box.classList.contains("is-off")) { $("line").style.height = box.style.height = ""; return; } box.style.height = $("line").style.height = `${high}px`;
  rules.replaceChildren(...Array.from({ length: to - from + 1 }, (_, i) => { const x = el("span", "", Lead.clockText((from + i) * 60 % 1440)); x.style.top = `${i * px}px`; return x; })); if (desk1.now !== null && desk1.now / 60 >= from && desk1.now / 60 <= to) { const x = el("i"); x.style.top = `${deskY(desk1.now)}px`; rules.append(x); }
  const free = [], rows = []; for (const li of $("line").children) { const x = desk1.rows.get(li); if (!x) continue; const a = Math.max(x.from, from * 60), b = Math.min(x.to, to * 60); li.classList.toggle("fit-out", b - a < 5 && !(x.to - x.from < 5 && b > a)); if (li.classList.contains("fit-out")) continue; const least = x.free ? 0 : 24, tall = Math.max(least, ((b - a) / 60) * px - 3), top = Math.min(deskY(a) + 1, high - tall - 1); li.style.top = `${top}px`; li.style.height = `${tall}px`; li.classList.toggle("is-low", tall < 42); li.classList.toggle("is-one", tall < 54); li.classList.toggle("is-thin", tall < 26); (x.free ? free : rows).push({ li, top, end: top + tall, from: x.from, to: x.to }); }
  /* What is short is drawn higher than it is long. What follows it begins a little lower then, or it stands a little higher itself at the lower edge, so that the two don't share the width. */
  rows.sort((a, b) => a.from - b.from); for (const x of rows) Object.assign(x, { a: x.top, b: x.end });
  rows.forEach((x, i) => { for (const y of rows.slice(0, i)) if (y.to <= x.from && y.b > x.a) x.a = y.b + 2; x.b = Math.max(x.b, x.a + 24); });
  for (let i = rows.length - 1; i >= 0; i--) { const x = rows[i], under = Math.min(high - 1, ...rows.slice(i + 1).filter((y) => y.from >= x.to).map((y) => y.a - 2)); if (x.b > under) { x.b = under; x.a = Math.min(x.a, under - 24); } }
  for (const x of rows) { if ((x.a === x.top && x.b === x.end) || x.a < 0 || Math.abs(x.a - x.top) > 18) continue; const tall = x.b - x.a; x.top = x.a; x.end = x.b; x.li.style.top = `${x.top}px`; x.li.style.height = `${tall}px`; x.li.classList.toggle("is-low", tall < 42); x.li.classList.toggle("is-one", tall < 54); x.li.classList.toggle("is-thin", tall < 26); }
  let group = [], last = -1; const close = () => { const lanes = []; for (const x of group) { let i = lanes.findIndex((y) => y <= x.top + 0.5); if (i < 0) i = lanes.length; lanes[i] = x.end; x.lane = i; } for (const x of group) { x.li.style.setProperty("--lane", x.lane); x.li.style.setProperty("--lanes", lanes.length); } group = []; }; for (const x of rows.sort((a, b) => a.top - b.top)) { if (group.length && x.top >= last - 0.5) close(); last = group.length ? Math.max(last, x.end) : x.end; group.push(x); } close();
  /* The words of a free time begin below what stands there: something short is drawn higher than it is long. */
  for (const x of free) { const end = Math.max(x.top, ...rows.filter((y) => y.top <= x.top && y.end > x.top).map((y) => y.end + 1)); if (end === x.top) continue; const tall = Math.max(0, x.end - end); x.top = end; x.li.style.top = `${end}px`; x.li.style.height = `${tall}px`; x.li.classList.toggle("is-low", tall < 42); x.li.classList.toggle("is-thin", tall < 26); }
  for (const x of free) deskWords(x, rows);
}
/* Something done lies inside a free time and takes none of it. The words stand where nothing covers them, and nowhere if there is no such place. */
function deskWords({ li, top, end }, rows) {
  const inside = rows.filter((y) => y.end > top + 1 && y.top < end - 1), cut = inside.length > 0, open = []; let at = top; for (const y of inside) { open.push([at, y.top]); at = Math.max(at, y.end + 1); } open.push([at, end]); li.classList.toggle("is-cut", cut); li.classList.remove("is-mute", "is-plain"); if (!cut) return;
  const long = (n) => open.find(([a, b]) => b - a >= n), fits = li.querySelector(".cal-fit") && long(44), spot = fits || long(24); li.classList.toggle("is-plain", !fits); li.classList.toggle("is-mute", !spot); if (spot) { li.style.setProperty("--at", `${spot[0] - top}px`); li.style.setProperty("--room", `${Math.min(34, spot[1] - spot[0])}px`); }
}
/* Half an hour is high enough to read if two things follow each other so soon. Then fewer hours are shown at once. */
const deskDense = () => { const all = [...$("line").children].map((li) => desk1.rows.get(li)).filter((x) => x && !x.free).sort((a, b) => a.from - b.from); return all.some((x, i) => i && x.from >= all[i - 1].to && x.from - all[i - 1].from < 40); };
/* So many hours as the window has room for. The rest is one tap away. small: only what is needed, while the rest of the page is measured. */
function deskFill(root, limit, small) {
  if (root.id !== "today" || !root.classList.contains("is-day") || $("line-box").classList.contains("is-off") || !fitSeen($("line-box"))) return; const [least, high] = PLAN_DESK[vPlace()], all = desk1.hi - desk1.lo, wide = vPlace() === "wide", foot = $("line-foot"), begin = (n) => Math.max(desk1.lo, Math.min(desk1.hi - n, desk1.at ?? (desk1.now === null ? desk1.lo : Math.floor(desk1.now / 60))));
  if (small) { foot.hidden = true; const n = Math.min(all, PLAN_DESK.least); return deskLay(least, begin(n), begin(n) + n); }
  const box = $("line-box").getBoundingClientRect(), under = wide ? 0 : Math.max(0, $("folds").getBoundingClientRect().bottom - box.bottom), room = limit - box.top - under - 10, low = room / 50 >= 6 && deskDense() ? Math.max(least, 50) : least; let px = Math.min(high, room / all); if (px >= low) return deskLay(px);
  const row = [...$("day-form").querySelectorAll(".link")].some((x) => x.getClientRects().length); foot.hidden = false; const space = room - (wide ? $("desk-turn").offsetHeight + 10 : row ? 0 : 46), n = Math.max(3, Math.min(all, Math.floor(space / low))), from = begin(n); px = Math.min(high, Math.max(28, space / n)); deskLay(px, from, from + n);
  const turn = (d, say, to, key, off) => { const b = leadButton("", () => { desk1.at = to; fitWindow(key); }, "v-ic"); b.append(vIcon(d)); b.setAttribute("aria-label", say); b.dataset.fit = key; b.disabled = off; return b; }; foot.replaceChildren(turn("M14 6l-6 6 6 6", t("Earlier"), Math.max(desk1.lo, from - n), "line<", from <= desk1.lo), el("span", "", t("{from} to {to}", { from: Lead.clockText(from * 60), to: Lead.clockText(((from + n) * 60) % 1440) })), turn("M10 6l6 6-6 6", t("Later that day"), Math.min(desk1.hi - n, from + n), "line>", from + n >= desk1.hi));
}

/* ---- How full the days are ---- */
/* Of all the hours of a day: what meetings and tasks take, and what is free without the buffer. */
function deskLoad(date, base, day1 = dayHolds(date, base)) {
  const { hours } = day1; if (!base.ready || hours.off) return { off: true, part: 0, left: 0, work: 0 }; const loose = day1.rows.filter((x) => x.from === undefined && ["item", "step", "day"].includes(x.kind)).reduce((n, x) => n + (x.mins || 30), 0), plans = day1.rows.filter((x) => x.kind === "day" && x.from !== undefined).reduce((n, x) => n + (x.mins || 30), 0), left = hours.left - loose - plans, day = Math.floor(((hours.to - hours.from) * (100 - base.s.settings.buffer)) / 1500) * 15;
  return { off: false, left, part: day > 0 ? Math.min(1, Math.max(0, 1 - left / day)) : 1, work: hours.used + loose + plans };
}
const deskWord = (x) => (x.off ? t("off") : x.left < 0 ? t("too full") : x.left < 30 ? t("full") : x.part >= 0.75 ? t("nearly full") : x.part <= 0.25 ? t("open") : ""), deskRound = (n) => Math.floor(Math.max(0, n) / 15) * 15;
const deskSay = (x) => (x.off ? "" : x.work ? (deskRound(x.left) ? t("{work} planned, {free} free", { work: leadLong(Math.round(x.work / 5) * 5), free: leadLong(deskRound(x.left)) }) : t("{work} planned, nothing free", { work: leadLong(Math.round(x.work / 5) * 5) })) : deskRound(x.left) ? t("{free} free", { free: leadLong(deskRound(x.left)) }) : t("nothing free"));
function drawWeekBars(base, date) {
  $("week-door").hidden = !base.ready || !base.own;
  leadKeep($("week-bars"), () => planWeek(base.today).map((d) => { const x = deskLoad(d, base), li = el("li"), b = li.appendChild(leadButton("", () => planTo(d === base.today ? "" : d))), bar = el("span", "load"), word = deskWord(x); b.dataset.keep = `b${d}`; if (d === date) b.setAttribute("aria-current", "date"); bar.append(el("i")); bar.firstChild.style.width = `${Math.round(x.part * 100)}%`; b.append(el("span", "", nice(d, { weekday: "short" })), bar, el("small", "", word)); b.setAttribute("aria-label", [nice(d, { weekday: "long", day: "numeric", month: "long" }), word, deskSay(x)].filter(Boolean).join(", ")); desk1.drop(b, (y) => deskToday(y, null, d)); return li; }));
}
/* The top of the day: its date and what is planned and free. */
function drawDeskTop(base, date, day1) {
  const load = deskLoad(date, base, day1), over = date === base.today && planClock() >= day1.hours.to && !deskRound(load.left), say = load.off ? (day1.hours.leave ? t("You are on leave.") : day1.hours.holiday || t("A day off.")) : over ? t("Your working day is over.") : deskSay(load), turn = (d, label, to, key, off) => { const b = vMini(d, label, () => planTo(to === base.today ? "" : to), key); b.disabled = off; return b; }, last = load.off || over ? say : say.split(", ").at(-1); $("desk-date").textContent = nice(date, { weekday: "long", day: "numeric", month: "long" }); $("desk-sum").textContent = load.off && $("line-box").classList.contains("is-off") ? "" : innerWidth < 1380 ? last : say; $("date-sum").textContent = load.off && $("line-box").classList.contains("is-off") ? "" : last; const before = Lead.plus(date, -1), after = Lead.plus(date, 1); leadKeep($("desk-turn"), () => [turn("M14 6l-6 6 6 6", t("The day before"), before, "dd<", date <= base.today), turn("M10 6l6 6-6 6", t("The day after"), after, "dd>", false)]);
}
/* When the one thing has its time. */
function deskWhen(x, today) { if (!today || x?.from === undefined) return x?.from === undefined ? "" : t("At {time}", { time: Lead.clockText(x.from) }); const now = planClock(), end = x.from + (x.mins || 30); return x.from <= now && end > now ? t("Now, until {time}", { time: Lead.clockText(end % 1440) }) : x.from > now ? t("At {time}", { time: Lead.clockText(x.from) }) : t("Was planned for {time}", { time: Lead.clockText(x.from) }); }
