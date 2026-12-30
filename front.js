"use strict";
/* The frame of the page: Day, Week, Backlog and Projects on top of Plan, the parts below a day of which one is open at a time, one question at a time,
   and the line at the bottom of every page that takes whatever somebody writes or says (box.js, wish.js). */
const PLAN_TABS = [["day", w("Day")], ["own", ""], ["week", w("Week")], ["backlog", w("Backlog")], ["projects", w("Projects")]];
function planTab(id, stay = false) {
  if (id === "backlog" && sideShow()) return; // beside the calendar (day-side.js)
  if (!stay) page1.monday = ""; page1.past = "";
  if (id === "life") { life1.open = ""; return show("life"); } if (id === "slides") return show("slides"); if (["backlog", "value", "projects"].includes(id)) { lead.tab = id; return show("work"); } if (["backlog", "value", "projects"].includes(lead.tab)) lead.tab = "open"; Object.assign(plan1, { tab: id, date: "", open: "" }); delete fit1.at.today; show("today"); $("today").scrollTop = 0;
}
function drawTabs() {
  const one = oneTab(), wide = innerWidth >= 900, on = loaded && (["today", "work"].includes(tab) || (one && (wide || ["life", "growth"].includes(tab)))) && !document.body.classList.contains("new"), at = tab === "work" ? (lead.tab === "projects" ? "projects" : pgOn() ? "day" : "backlog") : tab === "today" ? (pgOn() && vTab() === "week" ? "day" : vTab()) : atSlides() ? "slides" : pgOn() ? "day" : "life", tabs = pgOn() ? [["day", w("My day")], ...PLAN_TABS.filter(([id]) => !["day", "week", "backlog"].includes(id)), ...(wide ? [["slides", w("Slides")]] : [])] : one ? [...PLAN_TABS, ["life", w("Life")], ...(wide ? [["slides", w("Slides")]] : [])] : PLAN_TABS; $("plan-view").style.visibility = ["today", "work"].includes(tab) ? "" : "hidden"; $("plan-tabs").hidden = !on; if (!on) return;
  leadKeep($("plan-picks"), () => tabs.map(([id, name]) => { if (id === "own" && !vOwn()) return null; const mine = name ? null : vOf(vMyPick()), b = leadButton(mine ? vShort(mine) : t(name), () => planTab(id)); if (mine && b.textContent !== vText(mine.name)) b.setAttribute("aria-label", vText(mine.name)); b.id = `tab-${id}`; b.dataset.keep = id; if (id === at) b.setAttribute("aria-current", "true"); return b; })); $("plan-view").setAttribute("aria-label", t("Layouts and text size")); $("plan-view").title = t("Layouts and text size");
}
/* Growth opens with the goal and the next step. Its other parts are lines with a number; a tap opens one, and Back leads home. */
const ROOM_COUNT = { "Moments and advice": () => (data.moments || []).filter((x) => !x.doneAt).length, Evidence: () => (data.evidence || []).length, Skills: () => skillList().length };
function drawRooms() {
  if (!loaded) return; const own = !$("growth-lead").hidden; leadKeep($("grow-rooms").querySelector("ul"), () => (fitOn() ? GROW_TABS.slice(1) : []).filter(([name]) => name !== "My role" || own).map(([name]) => { const li = el("li"), b = li.appendChild(leadButton("", () => { const u = fit1.sheets?.flat().find((x) => x.group === t(name)); if (!u) return; fit1.at.growth = u.key; fitWindow(); if (!$("growth").querySelector(".group[open]:not(.fit-out)")) { const g = [...$("growth").querySelectorAll(".group:not(.fit-out)")].find(fitSeen); if (g) g.open = true; } fitWindow(); $("growth").scrollTop = 0; $("grow-back")?.focus({ preventScroll: true }); })), n = ROOM_COUNT[name]?.(); b.dataset.keep = name; b.append(el("span", "", t(name)), el("small", "", n ? String(n) : "")); return li; }));
}
function drawRoomHead(root, name) {
  let head = root.querySelector(":scope>.back-top"); if (!root.classList.contains("is-room")) return head?.remove(); if (!head) { head = el("div", "back-top"); const b = head.appendChild(leadButton(t("Growth"), () => { delete fit1.at.growth; fitWindow(); $("growth").scrollTop = 0; $("grow-rooms").querySelector("button")?.focus({ preventScroll: true }); }, "link")); b.id = "grow-back"; b.setAttribute("aria-label", t("Back to Growth")); b.prepend(vIcon("M14 6l-6 6 6 6")); head.append(el("h2")); root.prepend(head); } head.lastChild.textContent = name;
}
/* Of the parts below the day one is open. On one long page (View, Pages) all that is still to do stands open. */
const FOLDS = [...document.querySelectorAll("#folds>.fold")];
function drawFolds() {
  const one = fitOn(), at = one && (FOLDS.find((x) => x.dataset.fold === plan1.open && !x.hidden) || FOLDS[0]); for (const x of FOLDS) { if (one) x.open = x === at; else if (!x.dataset.seen && !x.hidden) { x.dataset.seen = "yes"; if (x.dataset.fold === "today") x.open = true; } x.classList.toggle("is-first", x === FOLDS[0] && (!one || x === at)); }
}
$("folds").addEventListener("click", (event) => { const x = event.target.closest("summary")?.parentNode; if (!x?.matches(".fold") || !fitOn()) return; event.preventDefault(); plan1.open = x.open ? "" : x.dataset.fold; drawFolds(); fitWindow(); (x.querySelector("summary").getClientRects().length ? x.querySelector("summary") : $("folds").querySelector("button,summary"))?.focus({ preventScroll: true }); });
/* Several things may ask at once: the news, a day that was left open, a task that has stood for long, the calendar. The first one in the page is shown (quiet.css); something the calendar needs to know goes first. */
function drawAsks() { const cal = $("cal-line"), box = $("turn"); if (cal.dataset.now ? box.firstElementChild !== cal : box.firstElementChild === cal) cal.dataset.now ? box.prepend(cal) : $("rhythm-ask").before(cal); }
function drawBar() { const on = loaded && ["today", "work", "slides", "life", "growth"].includes(tab) && !document.body.classList.contains("new"); $("bar").hidden = !on; $("bar-mic").hidden = !ears || Boolean(refused.ears); }
function drawFront() { if (loaded) deskPlace(); document.body.classList.toggle("at-list", loaded && deskHome()); drawTabs(); drawRooms(); drawFolds(); drawAsks(); drawLifeFrame(); privDraw(); drawBar(); phoneLine(); }
$("plan-view").onclick = () => { if (loaded) openViews(); }; $("day-back").onclick = () => planTo(""); $("week-door").onclick = () => wkOpen(); $("day-whole").onclick = () => ryDoor();
/* A small list that opens over the page closes again with a tap beside it, a choice or Escape. */
const popShut = (but) => document.querySelectorAll(".pop[open]").forEach((x) => { if (x !== but) x.open = false; });
document.addEventListener("click", (event) => popShut(event.target.closest(".pop-list button") ? null : event.target.closest(".pop"))); document.addEventListener("keydown", (event) => { const x = event.key === "Escape" && document.querySelector(".pop[open]"); if (x) { x.open = false; x.querySelector("summary").focus(); } });
