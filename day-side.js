"use strict";
/* The backlog beside the calendar. On a computer it stands to the right of the day: what belongs to that day without a time on top, then everything that has no day yet, the most important first.
   A task is dragged onto an hour, and back onto the list. Only the list scrolls; the calendar stays where it is. On a phone there is one line below the calendar, and a tap opens the list.
   It is the one list of list.js: its box is moved here and back, so finding, choosing several and everything under More are the same. The page of its own stays for the way with Week and Life as tabs. */
const SIDE = { least: 150 }, sideOn = () => dcOn() && vPlace() === "wide", sideLooks = () => Boolean(shelf1.sel) || (list1.find && shelf1.find.trim().length > 1);
/* Puts the list where it belongs now. */
function sidePut() {
  const box = $("backlog"), on = sideOn() && Boolean($("dc-side")), home = on ? $("dc-side") : $("work-back"); if (box.parentNode !== home) { home.append(box); $("back-list").style.maxHeight = ""; } if (!on) $("dc-any")?.remove(); $("back-name").tabIndex = -1; const back = $("back-day"); back.hidden = on || !pgOn(); if (!back.hidden && !back.childElementCount) { back.append(vIcon("M14 6l-6 6 6 6"), t("My day")); back.setAttribute("aria-label", t("Back to My day")); }
}
/* The column goes, the list stays. */
function sideOff() { if (!$("dc-side")) return; $("work-back").append($("backlog")); $("dc-any")?.remove(); $("back-list").style.maxHeight = ""; $("dc-side").remove(); }
/* What belongs to the day but has no time. */
function sideAny(c) {
  let any = $("dc-any"); if (!any) { any = el("section"); any.id = "dc-any"; } if (any.parentNode !== $("back-list")) $("back-list").prepend(any);
  const loose = c.rows.filter((r) => r.from === null && (c.open.has(r.part) || !privHidden() || r.part === "work")); leadKeep(any, () => { if (!loose.length) return []; const ul = el("ul", "pt-list"); ul.append(...loose.map((r) => dcBare(r, c))); return [el("h3", "side-name", c.date === leadToday() ? t("Today, without a time") : t("{day}, without a time", { day: nice(c.date, { weekday: "long" }) })), ul]; });
}
/* A line of the list, made for the narrow column: the circle, the name, the length and the flag. It can be dragged into the day. */
function sideRow(li, x) {
  const s = leadState(), go = x.kids ? x.kids.length && x.first : x, name = li.querySelector(".plan-name"), c = dc1.at; name.title = x.title; name.onclick = () => { if (!dc1.moved) listOpen(x); }; if (shelf1.sel) return;
  const mark = x.kids ? listMark(s, x) : dcMark(x); if (mark) li.classList.add(mark === "next" ? "is-first" : "is-wait"); const mine = x.kind !== "item" || Lead.isMine(x.one);
  if (x.kind === "item" && mine) { const on = mark === "next", b = vSmall("", (n) => sidePrio(x, on, n), `sf${x.key}`, "dc-flag"); b.append(vIcon(DC_FLAG)); b.setAttribute("aria-label", on ? t("No longer important: {title}", { title: x.title }) : t("Important: {title}", { title: x.title })); b.title = on ? t("Important") : t("Mark as important"); b.setAttribute("aria-pressed", String(on)); li.append(b); }
  if (go && mine && c && c.date >= leadToday() && ["item", "step"].includes(go.kind)) { li.classList.add("can-move"); dcHold(li, { x: go, from: null, part: "day" }, c); }
}
/* A task with subtasks passes it on to them. */
function sidePrio(x, on, node) {
  if (!x.kids?.length) return dcPrio(x, on ? "" : "next", node); const list = shelfItems([x]), title = planTitle(x.title, 60);
  return leadTry(node, list.map((y) => ({ op: "editItem", id: y.id, set: { prio: on ? (y.parent ? 2 : "") : 1 } })), { expect: shelfExpect(list), said: on ? t("Neither first nor last: {title}", { title }) : t("Important: {title}", { title }) });
}
/* Dropped on the list: a task goes back to what has no day. What belongs to its day, like a habit, only loses its time. */
const sideHas = (x) => ["item", "step"].includes(x.kind) && x.from === undefined && deskBare(planBase(), x);
function sideDrop(x, date) { if (x.kind === "meet") return toast(t("This stays on its day.")); if (sideHas(x)) return null; if (x.kind === "item") return deskBack(x); return x.from === undefined ? null : dcLoose(x, date); }

/* ---- Its height ---- */
/* From where it begins to the line at the bottom. On one long page the column stays in sight while the day is moved. */
function sideFit() {
  const list = $("back-list"), side = $("dc-side"); if (!side || !side.contains(list)) return; const root = $("today"), home = $("parts"), bar = $("bar").getBoundingClientRect(), low = bar.height ? bar.top - 14 : innerHeight - 18, at = list.scrollTop;
  side.style.top = fitOn() ? "" : `${Math.round(home.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop + parseFloat(getComputedStyle(home).paddingTop))}px`; list.style.maxHeight = `${Math.max(SIDE.least, Math.floor(low - list.getBoundingClientRect().top))}px`; list.classList.toggle("is-long", list.scrollHeight > list.clientHeight + 1); list.scrollTop = at;
}
/* A card that asks something would push the list out of the window. */
function sideLow() { const list = $("back-list"), bar = $("bar").getBoundingClientRect(); return sideOn() && $("dc-side")?.contains(list) && bar.top - 14 - list.getBoundingClientRect().top < SIDE.least; }
function sideSeek(key) { const box = $("back-list"), li = box.querySelector(`[data-key="${CSS.escape(key)}"]`); if (!li) return; const a = li.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top) box.scrollTop -= b.top - a.top; else if (a.bottom > b.bottom) box.scrollTop += a.bottom - b.bottom; }

/* ---- On a phone ---- */
/* One line below the calendar, like the parts of the day. */
function sideDoor() {
  let b = $("dc-door"); if (!b) { b = leadButton("", () => planTab("backlog")); b.id = b.dataset.keep = "dc-door"; b.append(el("b", "", t("Backlog")), el("small"), vIcon("M9 6l6 6-6 6")); } const n = listRows(planBase()).length; b.querySelector("small").textContent = !n ? t("empty") : n === 1 ? t("1 task") : t("{n} tasks", { n }); return b;
}
/* Opens the list, wherever it stands. The day somebody came from is the one that is offered first, and the one they go back to. */
function sideShow() {
  const from = tab === "today" && pgOn() && !pgWeek() && pgDate() > leadToday() ? pgDate() : ""; list1.want = from; if (!pgOn() || vPlace() !== "wide") return false; if (!sideOn()) planTab("day"); if (!sideOn()) return false; $("back-name").focus({ preventScroll: true }); return true;
}
$("back-day").onclick = () => { const to = list1.want; planTab("day"); if (to) pgGo(to); };
addEventListener("resize", () => { if (sideOn()) requestAnimationFrame(sideFit); });
