"use strict";
/* My day as a calendar: Morning, Work and Evening stand open under each other, each with its hours, and everything that has a time lies there as a block. A part closes only
   when somebody closes it, and stays closed on that device (coach/views, shut). In the hours of work what is private is one line, as before (private.js).
   A block is moved by dragging, with a finger after holding it for a moment; with a mouse its edges make it longer or shorter, and drawing on free time adds something. A tap opens one
   card with priority, day, start, end and length (hourOpen in hours.js). What has no time stands beside the calendar on a computer, on top of the backlog (day-side.js), and on top of its part on a phone.
   The hours share the height of the window. Short things get more height than their minutes, so that each can be read and stands under the one before it; only if that isn't enough does the calendar scroll in itself. */
const DAY_CAL = { wide: { least: 22, most: 66, block: 25 }, phone: { least: 40, most: 60, block: 44 }, usual: 46, hold: 330, gut: 50 };
const DC_WAYS = [["", w("The whole day"), w("Morning, Work and Evening are open. A tap on a name closes one, and it stays closed until you open it")], ["now", w("What fits the time"), w("Work in the hours of work, before and after it what is personal")], ["work", w("Always work"), w("The other parts stay one line each")], ["own", w("Always personal"), w("Work stays one line")]];
const DC_FLAG = "M6 21V4h11l-2.500 4 2.500 4H6", dc1 = { cals: new Map(), rows: new WeakMap(), hold: null, seen: "", moved: false, busy: false };
const dcOn = () => pgOn() && partsOn() && !pgWeek(), dcWay = () => { const way = partWay(); return ["now", "work", "own"].includes(way) ? way : ""; }, dcShut = () => data.views?.shut?.[vPlace()] || [];

/* ---- Which parts are open ---- */
/* All of them, but for those closed by hand. The hours of work hide what is private. */
const dcParts = (ids) => new Set(ids.filter((id) => !dcShut().includes(id) && !(privHidden() && !["day", "work"].includes(id))));
async function dcFold(id, shut) {
  if (!shut && privHidden() && !["day", "work"].includes(id)) { if (dcShut().includes(id)) await vKeep({ shut: { [vPlace()]: dcShut().filter((x) => x !== id) } }); return privShow(); }
  return vKeep({ shut: { [vPlace()]: shut ? [...dcShut(), id] : dcShut().filter((x) => x !== id) } });
}
async function dcAll() { if (dcShut().length) await vKeep({ shut: { [vPlace()]: [] } }); if (privHidden()) privShow(); }

/* ---- What can be changed here ---- */
const dcOwn = (x) => x.kind === "meet" && Boolean(x.id || /^busy:/.test(x.key)) && !x.cal && !x.priv;
/* Not what is over, what somebody else does, a task that is the sum of its subtasks, or what comes from another calendar. */
const dcCan = (r, date) => { const { x } = r; return date >= leadToday() && !r.done && !x.offer && !x.priv && (x.kind === "item" ? Lead.isMine(x.one) && Lead.isLeaf(leadState(), x.one) : ["step", "day", "habit"].includes(x.kind) || (dcOwn(x) && x.from !== undefined)); };
const dcMark = (x) => { if (x.kind !== "item") return ""; const s = leadState(), n = Lead.prioOf(s, x.one); return Lead.isCritical(s, x.one) || (n ?? 9) <= 1 ? "next" : n === 4 ? "later" : ""; };
async function dcPrio(x, to, node = null) {
  const s = leadState(), one = s.items[x.id], title = planTitle(x.title, 60); if (!one || dcMark(x) === to) return null; if (to !== "next" && Lead.isCritical(s, one)) return toast(t("It carries a risk, so it stays important."));
  return leadTry(node, { op: "editItem", id: one.id, set: { prio: to === "next" ? 1 : to === "later" ? 4 : to === "" && one.parent ? 2 : "", ...(to === "later" && one.urgent && { urgent: false }) } }, { expect: leadMine(one.id), said: to === "next" ? t("Important: {title}", { title }) : to === "later" ? t("Can wait: {title}", { title }) : t("Neither first nor last: {title}", { title }) });
}
/* Another time for whatever it is. A habit gets it on all of its days, because it is the same habit. */
async function dcMove(x, date, from, mins, node = null) {
  const title = planTitle(x.title, 60), said = `${date === leadToday() ? "" : `${planBig(leadDay(date))}, `}${hourSpan(from, mins)}: ${title}`;
  if (x.kind === "habit") { const was = vPad().habits || [], old = was.find((h) => h.id === x.id); if (!old) return null; const next = was.map((h) => (h.id === x.id ? { ...h, at: hourText(from), part: ryPart(ryTimes(planBase()), from), ...((h.mins || mins !== HOURS1.usual) && { mins }) } : h)); if (!(await vKeep({ habits: next }, "pad"))) return null; toast(t("{title}: {time}, on each of its days", { title, time: hourText(from) }), () => vKeep({ habits: was }, "pad")); return true; }
  if (x.kind === "meet" && x.id) return leadTry(node, { op: "editMeeting", id: x.id, set: { date, from, mins } }, { expect: { [`meetings/${x.id}`]: leadRaw().meetings[x.id]?.rev || 0 }, said });
  if (x.kind === "meet") { const all = leadRaw().days[date]?.busy || [], at = all.findIndex((y) => y.from === x.from && y.to === x.from + x.mins); if (at < 0) return null; return leadTry(node, { op: "day", date, busy: all.map((y, i) => (i === at ? { ...y, from, to: from + mins } : y)) }, { said }); }
  return x.from !== undefined && (x.session || x.kind === "day") ? hourMove(x, date, from, mins, node) : deskPut(x, date, from, mins, node, true);
}
/* It stays on that day, but without a time. */
async function dcLoose(x, date, node = null) {
  const title = planTitle(x.title, 60), said = t("Without a time: {title}", { title });
  if (x.kind === "habit") { const was = vPad().habits || []; if (!(await vKeep({ habits: was.map(({ at, ...h }) => (h.id === x.id ? h : { ...h, ...(at && { at }) })) }, "pad"))) return null; toast(said, () => vKeep({ habits: was }, "pad")); return true; }
  if (x.kind === "day") { const d = data.days.find((y) => y.id === x.plan.id), was = d?.items; if (!was || was[x.at]?.text !== x.one.text) return null; if (!(await changeDay(d, { items: was.map(({ time, ...y }, i) => (i === x.at ? y : { ...y, ...(time && { time }) })) }))) return null; toast(said, () => changeDay(d, { items: was })); return true; }
  const s = leadState(), one = s.items[x.id]; if (!one || !x.session) return null; const pins = (s.pins[date] || []).filter((id) => Lead.isOpen(s.items[id])), full = pins.length >= 3 && !pins.includes(one.id) && Lead.dueOf(s, one) !== date;
  return leadTry(node, [{ op: "dropSession", id: one.id, session: x.session }, ...whenOps(s, one, date).filter((o) => o.op !== "dropSession" && !(full && o.op === "pin" && o.on !== false))], { expect: leadMine(one.id), said: full ? t("Back in the backlog: {title}", { title }) : said });
}

/* ---- The card ---- */
/* One tap on a block or a line: everything that can be changed about it, at once. */
function dcOpen(r, date) {
  const { x } = r, change = x.from !== undefined, mins = x.mins || (x.kind === "item" ? Math.min(480, deskNeed(x)) : HOURS1.usual); let from = x.from; if (!change) from = dcFree(r.part, mins) ?? undefined;
  hourOpen({ date, from, mins, x, change, card: r });
}
/* What the card has above and below its times. ways: whether it can go to another day. */
function dcTop(r) {
  const { x } = r, out = []; if (x.kind === "item") { const box = el("div", "dc-prio"), draw = () => box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.to === dcMark({ ...x, one: leadState().items[x.id] || x.one })))); box.setAttribute("role", "group"); box.setAttribute("aria-label", t("How important is it?")); for (const [to, name] of [["next", t("Important")], ["", t("Normal")], ["later", t("Can wait")]]) { const b = box.appendChild(leadButton("", async (n) => { await dcPrio({ ...x, one: leadState().items[x.id] || x.one }, to, n); draw(); })); if (to === "next") b.append(vIcon(DC_FLAG)); b.append(name); b.dataset.to = to; } draw(); out.push(box); }
  if (x.kind === "habit") out.push(el("p", "soft", t("A new time or length counts on each of its days."))); return out;
}
function dcFoot(r, date) {
  const { x } = r, out = [], b = (text, run) => out.push(leadButton(text, run, "link")), shut = (run) => async (n) => { if ((await run(n)) !== null) { if (lead.sheet) { lead.sheet.dirty = false; leadClose(true); } } };
  if (x.kind === "habit") { if (date <= leadToday()) b(t("Done"), shut(() => ryTick(x.h, date, true))); b(date === leadToday() ? t("Not today") : t("Not that day"), shut(() => rySkip(x.h, date))); } else if (["item", "step", "day"].includes(x.kind)) b(t("Done"), shut((n) => planDone(x, n)));
  if (x.from !== undefined && x.kind !== "meet") b(t("Without a time"), shut((n) => dcLoose(x, date, n))); b(x.kind === "habit" ? t("Open the habit") : x.kind === "meet" ? t("Open the meeting") : t("Open the task"), () => { lead.sheet.dirty = false; x.kind === "habit" ? ryEdit(x.h) : planOpen(x); }); return out;
}
/* The days that are asked for most; the field below them takes any other. */
function dcDays(pick) { const box = el("div", "hour-long dc-days"), today = leadToday(); [0, 1, 2, 3].forEach((i) => { const d = Lead.plus(today, i), b = box.appendChild(leadButton(i > 1 ? nice(d, { weekday: "short", day: "numeric" }) : i ? t("Tomorrow") : t("Today"), () => pick(d))); b.dataset.day = d; }); return box; }

/* ---- Drawing ---- */
const dcSpan = (r) => [r.from, Math.min(1440, r.from + (r.x.mins || (r.x.kind === "habit" ? 15 : 30)))];
/* The free time of one part, from now on. */
function dcFree(part, mins, but = null) {
  const c = dc1.at; if (!c || !c.span[part]) return null; const now = c.date === leadToday() ? planClock() : 0, [a, z] = c.span[part]; let at = Math.max(a, now); const out = [];
  for (const [b, e] of c.rows.filter((r) => r.from !== null && !r.done && r !== but).map(dcSpan).sort((p, q) => p[0] - q[0])) { if (b > at) out.push({ from: at, free: Math.min(b, z) - at }); at = Math.max(at, e); } if (z > at) out.push({ from: at, free: z - at }); return planSpot(out.filter((x) => x.free > 0), mins);
}
/* The line of one thing (partRow), with a tap that opens the card. */
function dcRow(r, c) {
  const li = partRow(r, c.n, c.s, c.next), name = li.querySelector(".plan-name"), small = li.querySelector("small"), sign = li.querySelector(".pt-sign"), can = dcCan(r, c.date), kind = r.x.kind; li.dataset.key = r.x.key; if (sign.classList.contains("is-tap") && li.dataset.sign === "proj") sign.querySelector("path").setAttribute("d", PART_SIGNS.task);
  if (can) name.onclick = () => dcOpen(r, c.date); if (!small.classList.contains("is-late")) { small.dataset.mins = String(r.x.mins || ""); if (r.x.mins && small.textContent === leadLong(r.x.mins) && r.from !== null) small.textContent = ""; } const mark = r.done ? "" : dcMark(r.x); if (mark) li.classList.add(mark === "next" ? "is-first" : "is-wait"); if (kind === "meet" || kind === "habit") li.classList.add(`is-${kind}`);
  if (kind === "item" && can && (vPlace() === "wide" || mark === "next")) { const on = mark === "next", say = on ? t("No longer important: {title}", { title: r.x.title }) : t("Important: {title}", { title: r.x.title }), b = vSmall("", (n) => dcPrio(r.x, on ? "" : "next", n), `pf${r.x.key}${r.x.session || ""}`, "dc-flag"); b.append(vIcon(DC_FLAG)); b.setAttribute("aria-label", say); b.title = on ? t("Important") : t("Mark as important"); b.setAttribute("aria-pressed", String(on)); li.append(b); }
  return li;
}
function dcBlock(r, c) {
  const li = dcRow(r, c), { x } = r, [a, z] = dcSpan(r), time = li.querySelector("time"), can = dcCan(r, c.date), free = can || (x.offer && ready1.plan); li.classList.add("dc-ev"); time.textContent = hourText(a); if (x.mins) time.append(el("span", "", `\u2013${hourText(z)}`)); time.setAttribute("aria-label", x.mins ? hourSpan(a, z - a) : hourText(a)); li.title = `${time.textContent} ${x.title}`;
  if (x.offer && !x.late) { const cut = vMini("M8 8l8 8M16 8l-8 8", t("Not on this day: {title}", { title: x.title }), () => readyOut(x.key), `o${x.key}${x.piece || ""}`); cut.classList.add("dc-cut"); li.append(cut); }
  li.addEventListener("click", (event) => { if (dc1.moved || event.target.closest("button,i")) return; li.querySelector("button.plan-name")?.click(); }); dc1.rows.set(li, r); if (free) { li.classList.add("can-move"); dcHold(li, r, c); } if (can) dcGrips(li, r, c); return li;
}
/* What has no time: a tap gives it one, and the next free time is one tap away. */
function dcBare(r, c) {
  const li = dcRow(r, c), { x } = r, can = dcCan(r, c.date); li.classList.add("dc-row"); if (can && ["item", "step", "day"].includes(x.kind)) { const mins = Math.min(480, deskNeed(x)), from = dcFree(r.part, mins); if (from !== null) { li.querySelector("small").remove(); const b = vSmall(hourText(from), (n) => dcMove(x, c.date, from, mins, n), `pz${x.key}`, "dc-at"); b.setAttribute("aria-label", t("Put it at {time}: {title}", { time: hourText(from), title: x.title })); b.title = t("The next free time"); li.append(b); } }
  if (can) { li.classList.add("can-move"); dcHold(li, r, c); } return li;
}
/* One part: its lines without a time on a phone, then its hours. */
function dcFill(sec, id, mine, c) {
  const wide = vPlace() === "wide", loose = mine.filter((r) => r.from === null), timed = mine.filter((r) => r.from !== null); if (!wide && loose.length) { const ul = sec.appendChild(el("ul", "dc-bare")); ul.append(...loose.map((r) => dcBare(r, c))); } if (id === "work") return;
  const [a, z] = c.span[id], lo = Math.min(a, ...timed.map((r) => r.from)), hi = Math.min(1440, Math.max(z, ...(id === "evening" ? timed.map((r) => dcSpan(r)[1]) : []))); if (hi - lo < 15) return;
  const box = sec.appendChild(el("div", "dc-cal")), rules = box.appendChild(el("div", "dc-rules")), list = box.appendChild(el("ul", "dc-list")), on = c.rows.filter((r) => r.from !== null && !r.done && r.part !== id && r.from < lo && dcSpan(r)[1] > lo); rules.setAttribute("aria-hidden", "true"); list.setAttribute("aria-label", c.names[id]);
  list.append(...[...timed].sort((p, q) => p.from - q.from).map((r) => dcBlock(r, c)), ...on.map((r) => { const li = el("li", "dc-ev is-on", t("{title}, until {time}", { title: planTitle(r.x.title, 40), time: hourText(dcSpan(r)[1]) })); li.setAttribute("aria-hidden", "true"); dc1.rows.set(li, { ...r, from: lo, x: { ...r.x, mins: dcSpan(r)[1] - lo } }); return li; }));
  dc1.cals.set(box, { id, lo, hi, segs: [] }); if (c.date >= leadToday()) dcFreeTaps(box, id, c);
}
/* Beside the calendar on a computer: what is now, what the page asks, and the backlog (day-side.js). On a phone one line opens it. */
function dcSide(home, c, main, turn) {
  if (vPlace() !== "wide") { sideOff(); home.append(sideDoor(), main, turn); return; } $("dc-door")?.remove(); let side = $("dc-side"); if (!side) { side = el("div"); side.id = "dc-side"; } if (side.parentNode !== home) home.append(side); const parts = [main, turn, $("backlog")]; if (parts.some((x, i) => side.children[i] !== x)) side.append(...parts); sideAny(c); // moving the list would send it back to its top
}
/* On a computer the button of now stands apart from its block, so it says what it is for. */
function dcNamed(n) { if (vPlace() !== "wide" || !n.row || !["task", "habit"].includes(n.kind) || $("ready-use")) return; const { x } = n.row, now = planClock(), from = n.row.from, p = el("p", "dc-when", from === null ? t("Now") : from > now + 5 ? t("At {time}", { time: hourText(from) }) : x.mins && from + x.mins > now ? t("Now, until {time}", { time: hourText(from + x.mins) }) : t("Now")); $("main-box").prepend(p, el("h3", "dc-what", planTitle(x.title, 90))); }

/* ---- Hours and heights ---- */
const dcY = (c, min) => { let y = 0; for (const g of c.segs) { if (min >= g.b) { y += g.high; continue; } return y + (Math.max(0, min - g.a) / (g.b - g.a)) * g.high; } return y; };
const dcMin = (c, y) => { for (const g of c.segs) { if (y <= g.high) return g.a + (Math.max(0, y) / g.high) * (g.b - g.a); y -= g.high; } return c.hi; };
/* The time is cut at each hour and wherever something begins or ends. What is too short to be read gets more height for its own minutes, so that whatever begins when it ends stands below it, not beside it. */
function dcNeeds(box, c, block) {
  c.block = block; c.blocks = [...box.querySelectorAll(".dc-ev")].map((li) => { const [from, to] = dcSpan(dc1.rows.get(li)); return { li, from: Math.max(c.lo, from), to: Math.min(c.hi, Math.max(to, from + 1)) }; }).sort((p, q) => p.from - q.from || p.to - q.to);
  const cuts = new Set([c.lo, c.hi]); for (let h = Math.ceil(c.lo / 60) * 60; h < c.hi; h += 60) cuts.add(h); for (const x of c.blocks) for (const y of [x.from, x.to]) if (y > c.lo && y < c.hi) cuts.add(y); const all = [...cuts].sort((a, b) => a - b); c.segs = all.slice(1).map((b, i) => ({ a: all[i], b, high: 0 }));
}
/* The height of all of it, when an hour gets this much. */
function dcHigh(c, rate) {
  const sum = (from, to) => c.segs.reduce((n, g) => (g.a >= from && g.b <= to ? n + g.high : n), 0); for (const g of c.segs) g.high = ((g.b - g.a) / 60) * rate;
  c.blocks.forEach((x, i) => { const next = c.blocks.slice(i + 1).find((y) => y.from >= x.to), less = c.block + 2 - sum(x.from, next ? next.from : c.hi); if (less > 0) for (const g of c.segs) if (g.a >= x.from && g.b <= x.to) g.high += (less * (g.b - g.a)) / (x.to - x.from); });
  return c.segs.reduce((n, g) => n + g.high, 0);
}
/* room: the height that all parts share, or none for a page that may be as long as it likes. */
function dcLay(room = 0) {
  const all = $("pt-parts"), wide = vPlace() === "wide", size = DAY_CAL[wide ? "wide" : "phone"], cals = [...dc1.cals].filter(([box]) => box.isConnected); all.style.height = ""; if (!cals.length) return; for (const [box, c] of cals) { box.style.height = "0px"; dcNeeds(box, c, size.block); }
  let rate = DAY_CAL.usual; if (room) { const secs = [...all.children], fixed = secs.reduce((n, x) => n + x.offsetHeight, 0) + 1, less = new Map(cals.map(([box]) => [box, wide ? Math.max(0, box.parentNode.firstChild.offsetHeight - 18) : 0])), total = (n) => fixed + cals.reduce((sum, [box, c]) => sum + Math.max(0, dcHigh(c, n) - less.get(box)), 0); let a = size.least, b = size.most; if (total(b) <= room) a = b; else if (total(a) < room) for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (total(m) <= room) a = m; else b = m; } rate = a; }
  for (const [box, c] of cals) { box.style.height = `${dcHigh(c, rate)}px`; dcRules(box, c); dcPlace(c, size.block); }
}
function dcRules(box, c) {
  const rules = box.firstChild, out = []; let last = -99; for (const g of c.segs) { if (g.a % 60) continue; const y = dcY(c, g.a), x = el("span", "", y - last >= 15 ? hourText(g.a) : ""); if (x.textContent) last = y; x.style.top = `${y}px`; out.push(x); } if (c.hi % 60 === 0) { const x = el("span", "", box.parentNode.nextElementSibling?.querySelector(".dc-cal") ? "" : hourText(c.hi)); x.style.top = `${dcY(c, c.hi)}px`; out.push(x); } rules.replaceChildren(...out); dcNow(box, c);
}
/* The line of now, which moves on by itself. */
function dcNow(box, c) { const rules = box.firstChild; rules.querySelector("i")?.remove(); const now = planClock(); if (pgDate() !== leadToday() || now < c.lo || now >= c.hi) return; const x = el("i"); x.style.top = `${dcY(c, now)}px`; rules.append(x); }
setInterval(() => { if (!document.hidden && loaded && dcOn()) for (const [box, c] of dc1.cals) if (box.isConnected && c.segs.length) dcNow(box, c); }, 30000);
/* Things at the same time share the width. Each says when it begins, so that one can see why; only where that leaves no room for the name, as on a phone, the name comes first. */
function dcPlace(c, block) {
  const high = dcY(c, c.hi), rows = c.blocks.map((x) => { const y = dcY(c, x.from), tall = Math.max(block, dcY(c, x.to) - y - 2), top = Math.max(0, Math.min(y + 1, high - tall)); return { ...x, top, tall, end: top + tall }; }); let group = [], last = -1;
  const close = () => { const lanes = []; for (const x of group) { let i = lanes.findIndex((y) => y <= x.top + 1.5); if (i < 0) i = lanes.length; lanes[i] = x.end; x.lane = i; } for (const x of group) { x.li.style.setProperty("--lane", x.lane); x.li.style.setProperty("--lanes", lanes.length); x.li.classList.toggle("is-tight", lanes.length > 1); const name = x.li.querySelector(".plan-name"); const cut = () => name && name.scrollWidth > name.clientWidth + 1; x.li.classList.remove("is-short", "is-bare"); if (cut()) x.li.classList.add("is-short"); if (lanes.length > 1 && x.li.offsetWidth < 210 && cut()) x.li.classList.add("is-bare"); } group = []; };
  for (const x of rows) { x.li.style.top = `${x.top}px`; x.li.style.height = `${x.tall}px`; x.li.classList.toggle("is-low", x.tall < 48); if (group.length && x.top >= last - 1.5) close(); last = group.length ? Math.max(last, x.end) : x.end; group.push(x); } close();
}
/* Everything between the top of the page and what stands below the calendar. small: only a little, while the rest of the page is measured (fit.js). */
function dcFit(root, limit, small) {
  if (root.id !== "today" || !dcOn()) return; const box = $("pt-parts"); if (dc1.hold === null) dc1.hold = box.scrollTop; if (small) { box.style.height = "120px"; return; } const wide = vPlace() === "wide"; box.style.height = ""; const top = box.getBoundingClientRect().top;
  const under = wide ? 0 : ["dc-door", "main-box", "turn"].reduce((n, id) => n + ($(id)?.getClientRects().length ? $(id).offsetHeight : 0), 0), room = Math.max(120, Math.floor(limit - top - under - (wide ? 0 : 4))); dcLay(room); box.style.height = `${room}px`; const more = box.scrollHeight > room + 1; box.classList.toggle("is-long", more); if (!more) box.style.height = `${Math.min(room, box.scrollHeight)}px`;
  const c = dc1.at, seen = c && `${c.date} ${c.n.part} ${vPlace()} ${privHidden()}`; if (more && c && dc1.seen !== seen) { dc1.seen = seen; const now = c.date === leadToday() ? planClock() : -1, all = [...dc1.cals].filter(([x]) => x.isConnected), i = all.find(([, y]) => now >= y.lo && now < y.hi) || all.find(([, y]) => y.id === c.n.part); if (i) { dc1.hold = i[0].getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop + dcY(i[1], Math.max(i[1].lo, now)) - 90; } } box.scrollTop = dc1.hold; dc1.hold = null; sideFit();
}

/* ---- Moving ---- */
/* Where the pointer is: a time on the hours, a day above them, or the place for what has no time. */
function dcAt(px, py, grab, mins) {
  const at = document.elementFromPoint(px, py), day = at?.closest?.(".pg-day"); if (day) return { day }; if (at?.closest?.("#dc-any")) return { loose: at.closest("#dc-any") }; if (at?.closest?.("#dc-side #backlog")) return { back: $("backlog") }; const cal = at?.closest?.(".dc-cal"), c = cal && dc1.cals.get(cal); if (!c) return null;
  const from = Math.max(c.lo, Math.min(hourSnap(dcMin(c, py - cal.getBoundingClientRect().top - grab)), Math.min(1440 - mins, c.hi - 15))); return { cal, c, from };
}
/* The place it would take, shown before it is let go. */
function dcGhost(spot, mins, title = "") {
  document.querySelectorAll(".dc-ghost").forEach((x) => { if (x.parentNode !== spot?.cal) x.remove(); }); if (!spot?.cal) return; const { cal, c, from } = spot, box = cal.querySelector(".dc-ghost") || cal.appendChild(el("div", "dc-ghost")), y = dcY(c, from), end = dcY(c, Math.min(c.hi, from + mins)); box.style.top = `${y}px`; box.style.height = `${Math.max(22, end - y - 2)}px`; box.replaceChildren(el("b", "", title ? planTitle(title, 60) : hourSpan(from, mins)), el("small", "", title ? hourSpan(from, mins) : leadLong(mins)));
}
function dcOver(spot) { document.querySelectorAll(".dc-over").forEach((x) => { if (![spot?.day, spot?.loose, spot?.back].includes(x)) x.classList.remove("dc-over"); }); (spot?.day || spot?.loose || spot?.back)?.classList.add("dc-over"); }
/* A drag from start to end, the same for a mouse and a finger. */
function dcTravel(li, r, c, py) {
  const { x } = r, mins = x.mins || (x.kind === "item" ? Math.min(480, deskNeed(x)) : x.kind === "habit" ? 15 : HOURS1.usual), grab = r.from === null ? 0 : Math.max(0, Math.min(py - li.getBoundingClientRect().top, 40)), all = $("pt-parts"); let spot = null, last = null, roll = 0; li.classList.add("is-drag"); document.body.classList.add("dc-moving"); dc1.busy = true;
  /* Near the upper or lower edge the list moves on by itself, as long as it is held there; not where the block was picked up. */
  const edge = () => { const r1 = all.getBoundingClientRect(); if (!last || !all.classList.contains("is-long") || Math.abs(last[1] - py) < 12) return 0; const [px, y] = last; if (px < r1.left || px > r1.right) return 0; return y < r1.top + 60 && y > r1.top - 12 && y < py ? -6 : y > r1.bottom - 36 && y > py ? 6 : 0; };
  const look = ([px, y]) => { spot = dcAt(px, y, grab, mins); if (x.offer && !spot?.cal && !spot?.loose && !spot?.back) spot = null; if (spot?.back && sideHas(x)) spot = null; dcOver(spot); dcGhost(spot, mins, x.title); }, on = () => { roll = 0; const by = edge(), was = all.scrollTop; if (!by) return; all.scrollTop += by; if (all.scrollTop !== was) { look(last); roll = requestAnimationFrame(on); } };
  return { to(px, y) { last = [px, y]; look(last); roll ||= requestAnimationFrame(on); },
    end(keep) { cancelAnimationFrame(roll); li.classList.remove("is-drag"); document.body.classList.remove("dc-moving"); dcGhost(null); dcOver(null); dc1.busy = false; dc1.moved = true; setTimeout(() => { dc1.moved = false; }, 0); if (keep && spot) dcDrop(x, c.date, spot, mins); } };
}
function dcDrop(x, date, spot, mins) {
  if (!x.offer && !spot.cal && x.from !== undefined) dc1.hand = date; // taken out by hand: the day isn't laid out anew by itself right after that, only when somebody asks (ready.js)
  if (x.offer) return spot.cal ? readyWish(x, spot.from) : readyOut(x.key); if (spot.cal) return spot.from === x.from ? null : dcMove(x, date, spot.from, mins); if (spot.back) return sideDrop(x, date); if (spot.loose) return x.kind === "meet" ? null : x.from !== undefined ? dcLoose(x, date) : sideHas(x) ? vGo(x, `day:${date}`) : null;
  const to = spot.day.dataset.day; if (to === date || to < leadToday()) return null; if (x.kind === "habit" || (x.kind === "meet" && !x.id)) return toast(t("This stays on its day.")); return x.kind === "meet" ? dcMove(x, to, x.from, mins) : deskToday(x, null, to);
}
function dcHold(li, r, c) {
  const skip = (event) => event.target.closest(".pt-sign,.tick,.dc-flag,.dc-cut,.dc-at,.dc-grip");
  /* With a mouse at once, after a few pixels. */
  li.addEventListener("pointerdown", (event) => { if (event.pointerType === "touch" || event.button || skip(event)) return; const px = event.clientX, py = event.clientY; let go = null; hourFollow((e) => { if (!go && Math.hypot(e.clientX - px, e.clientY - py) < 5) return; go ||= dcTravel(li, r, c, py); go.to(e.clientX, e.clientY); }, (keep) => go?.end(keep)); document.body.classList.remove("is-sizing"); });
  /* With a finger after a moment, so that the page can still be moved. */
  let timer = 0, go = null, from = null; const stop = () => { clearTimeout(timer); timer = 0; }, over = (keep) => { stop(); go?.end(keep); go = null; };
  li.addEventListener("touchstart", (event) => { over(false); if (event.touches.length !== 1 || skip(event)) return; from = [event.touches[0].clientX, event.touches[0].clientY]; timer = setTimeout(() => { timer = 0; go = dcTravel(li, r, c, from[1]); go.to(...from); }, DAY_CAL.hold); }, { passive: true });
  li.addEventListener("touchmove", (event) => { const x = event.touches[0]; if (go) { event.preventDefault(); go.to(x.clientX, x.clientY); } else if (timer && Math.hypot(x.clientX - from[0], x.clientY - from[1]) > 8) stop(); }, { passive: false });
  li.addEventListener("touchend", (event) => { if (go) event.preventDefault(); over(true); }); li.addEventListener("touchcancel", () => over(false)); li.addEventListener("contextmenu", (event) => { if (go || timer) event.preventDefault(); });
}
/* The edges of a block, with a mouse. */
function dcGrips(li, r, c) {
  if (!V_MOUSE.matches) return; const { x } = r; for (const end of [false, true]) {
    const grip = li.appendChild(el("i", `dc-grip${end ? " is-end" : ""}`)); grip.setAttribute("aria-hidden", "true"); grip.title = end ? t("Drag to change the end") : t("Drag to change the start");
    grip.onpointerdown = (event) => {
      if (event.button) return; event.stopPropagation(); event.preventDefault(); const cal = li.closest(".dc-cal"), at = dc1.cals.get(cal), [a, z] = dcSpan(r); let spot = null; dc1.busy = true;
      hourFollow((e) => { const m = Math.max(at.lo, Math.min(at.hi, hourSnap(dcMin(at, e.clientY - cal.getBoundingClientRect().top)))); spot = end ? [a, Math.max(a + HOURS1.step, m)] : [Math.min(m, z - HOURS1.step), z]; if (spot[0] < 0) spot[0] = 0; li.classList.add("is-drag"); dcGhost({ cal, c: at, from: spot[0] }, spot[1] - spot[0], x.title); }, (keep) => { li.classList.remove("is-drag"); dcGhost(null); dc1.busy = false; dc1.moved = true; setTimeout(() => { dc1.moved = false; }, 0); if (keep && spot && (spot[0] !== a || spot[1] !== z)) dcMove(x, c.date, spot[0], spot[1] - spot[0]); });
    };
  }
}
/* Free time: a tap says when, and with a mouse start and end are drawn. */
function dcFreeTaps(cal, id, c) {
  const own = id !== "day", min = (event) => dcMin(dc1.cals.get(cal), event.clientY - cal.getBoundingClientRect().top), open = (from, mins) => hourOpen({ date: c.date, from, mins, life: own }), free = (event) => !event.target.closest(".dc-ev"); let drew = false;
  cal.addEventListener("pointerdown", (event) => { drew = false; if (event.pointerType === "touch" || event.button || !free(event)) return; const at = dc1.cals.get(cal), y = event.clientY, start = Math.min(at.hi - 15, Math.max(at.lo, Math.floor(min(event) / HOURS1.step) * HOURS1.step)); let spot = null; hourFollow((e) => { if (!spot && Math.abs(e.clientY - y) < 6) return; const to = Math.max(at.lo, Math.min(at.hi, hourSnap(min(e)))); spot = to >= start ? [start, Math.max(to, start + HOURS1.step)] : [to, start]; dcGhost({ cal, c: at, from: spot[0] }, spot[1] - spot[0]); }, (keep) => { dcGhost(null); if (!spot) return; drew = true; setTimeout(() => { drew = false; }, 0); if (keep) open(spot[0], spot[1] - spot[0]); }); });
  cal.addEventListener("click", (event) => { if (drew || dc1.moved || !free(event)) return; const at = dc1.cals.get(cal); open(Math.min(at.hi - 15, Math.max(at.lo, Math.floor(min(event) / HOURS1.step) * HOURS1.step))); });
}
