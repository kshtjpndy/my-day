"use strict";
/* One page, no scrolling. What stands on Plan, Slides and Growth is measured against the window. What fits stays together; the rest waits behind
   named tabs on top, and a long list turns its pages in place. It works on what the page has drawn already, so every view keeps its own look and code.
   Somebody who prefers one long page chooses that under View (coach/views, fit: false). */
const FIT_LISTS = ".todos,.v-list,.v-prop,.v-log,.v-road,.v-hours,.v-cards,.v-groups2,.v-habits,.v-table tbody,#decks,.list,.mores,.lead-page>ul,#growth-lead .groups,.work-list,#skills,#lanes,#jobs,#fields,#deck-chats,.val-says,.proj-facts,.pt-list,.pg-days+.pg-low .pg-areas", FIT_BOXES = ".ry-day,.v-week,.v-quads", FIT_LEAST = 3, FIT_MOST = 40;
const fit1 = { at: {}, from: {}, units: {}, busy: false, late: 0, off: false };
const fitOn = () => loaded && !fit1.off && data.views?.fit !== false && !document.body.classList.contains("new");
const FIT_SHUT = "details:not([open])>:not(summary)", fitSeen = (x) => x.getClientRects().length > 0 && !x.closest(FIT_SHUT), fitText = (x) => (x?.textContent || "").trim();
/* The units of a page: what is never torn apart, unless it is higher than the window. group: these stand on tabs of their own, named after the group. */
const fitHead = (node) => fitText([...node.querySelectorAll(":scope>.head h2,:scope>h2,:scope>summary,:scope>div>.head h2")].find((x) => !x.closest("[hidden]")));
const fitUnit = (node, name = "", more = {}) => node && { key: node.dataset.part || node.id || `${node.closest("[id]").id}-${node.parentNode.className}-${[...node.parentNode.children].indexOf(node)}`, node, name: name || fitHead(node), ...more };
const GROW_TABS = [["Now", "#grow-top,#grow-rooms"], ["Moments and advice", "#moments-box,#advice-box,#later"], ["My role", "#growth-lead>*"], ["Evidence", "#focus-box,#grow-main>section,#steps-box,#milestones-box,#handovers-box"], ["Skills", "#grow-main>.groups>*:not(#steps-box,#milestones-box,#handovers-box):has(#skills,#lanes-box,#jobs)"], ["About me", "#grow-main>.groups>*:has(#fields,#owner)"]].map(([name, where]) => [w(name), where]);
const FIT_PAGES = {
  /* The day is one page: only its lists get shorter. A layout has its parts. */
  today: () => ($("today-body").hidden ? [] : partsOn() ? [fitUnit($("parts"), t("Today"), { whole: true })] : $("today").classList.contains("is-day") ? [fitUnit($("folds"), t("Today"), { whole: true })] : [...document.querySelectorAll("#view-box [data-part]:not([data-part] *)")].map((x) => { const kind = x.dataset.part.split("-").at(-1); return fitUnit(x, ["one", "now"].includes(kind) ? t("Now") : kind === "month" ? t("Month") : fitHead(x) || (V_PARTS[kind] ? t(V_PARTS[kind].name) : "")); })),
  work: () => [fitUnit($(lead.tab === "backlog" ? "work-back" : lead.tab === "value" ? "work-value" : lead.tab === "projects" ? "work-projects" : "work-body"), lead.tab === "value" ? t("Value plans") : lead.tab === "projects" ? t("Projects") : t("Backlog"), { whole: true })],
  slides: () => [fitUnit($("deck-from")), fitUnit($("decks-box"), t("Presentations")), fitUnit($("deck-past"))],
  life: () => [fitUnit($("life-box"), t("Life"), { whole: true })],
  growth: () => GROW_TABS.flatMap(([name, where]) => [...$("growth").querySelectorAll(where)].map((x) => fitUnit(x, "", { group: t(name) }))),
};
const FIT_WRAPS = ".v-two>div,.v-two,#view-box,#grow-side>.groups,#grow-side,#growth-lead,#grow-main>.groups,#grow-main";

/* ---- Measuring ---- */
const fitLimit = (root) => { const bar = vPlace() !== "wide" && root.querySelector(":scope>.fit-tabs"); return root.getBoundingClientRect().bottom - (bar ? bar.offsetHeight + 4 : vPlace() === "wide" ? 18 : 6); };
/* On the desk the line to write in stands below the week, so that column ends earlier (desk.js). */
const fitLow = (x) => (document.body.classList.contains("at-desk") && x.closest("#hero,#today-body") ? $("bar").offsetHeight + 34 : x.closest("#dc-side") ? $("bar").offsetHeight + 24 : 0);
/* Everything that can be seen and reaches below the window. */
function fitOver(root, limit) { const out = []; for (const x of root.querySelectorAll("*")) { if (x.closest(".fit-tabs,.pop,.is-dc>#pt-parts,#dc-side #back-list") || x.closest(FIT_SHUT) || (x.childElementCount && !/^(BUTTON|SELECT|svg)$/.test(x.tagName)) || x.ownerSVGElement) continue; const r = x.getBoundingClientRect(); if (r.height && r.bottom + fitLow(x) > limit) out.push({ node: x, bottom: r.bottom + fitLow(x) }); } return out; }
/* The lines of a list. A table of habits has seven days and a name in each. */
function fitRows(list) { const all = [...list.children].filter((x) => !x.hidden); if (!list.matches(".v-habits")) return all.map((x) => [x]); const out = []; for (let i = 8; i < all.length; i += 8) out.push(all.slice(i, i + 8)); return out; }
function fitLists(root) {
  const seen = {}; return [...root.querySelectorAll(FIT_LISTS)].filter((x) => fitSeen(x) && !x.closest("#dc-side")).map((list) => { const rows = fitRows(list), home = list.closest("[data-part],[id]"), name = `${tab}/${home?.dataset.part || home?.id || ""}`, key = `${name}/${(seen[name] = (seen[name] || 0) + 1)}`, from = fit1.from[key] || []; while (from.length && from.at(-1) >= rows.length) from.pop(); fit1.from[key] = from; return { list, rows, key, from, at: from.at(-1) || 0, n: 0, most: Number(list.dataset.most) || FIT_MOST, foot: null }; }).filter((x) => x.rows.length > 1);
}
function fitShow(x) {
  const end = x.at + x.n, cut = x.at > 0 || end < x.rows.length; x.rows.forEach((row, i) => row.forEach((y) => y.classList.toggle("fit-out", i < x.at || i >= end)));
  if (cut && !x.foot) { const turn = (d, say, run) => { const b = leadButton("", run, "v-ic"); b.append(vIcon(d)); b.setAttribute("aria-label", say); return b; }; x.foot = el("div", "fit-foot"); x.back = turn("M14 6l-6 6 6 6", t("The ones before"), () => { x.from.pop(); fitWindow(`${x.key}<`); }); x.next = turn("M10 6l6 6-6 6", t("The next ones"), () => { x.from.push(x.at + x.n); fitWindow(`${x.key}>`); }); x.back.dataset.fit = `${x.key}<`; x.next.dataset.fit = `${x.key}>`; x.say = el("span"); x.foot.append(x.back, x.say, x.next); (x.list.closest("table") || x.list).after(x.foot); }
  if (x.foot) { x.foot.hidden = !cut; x.say.textContent = t("{from} to {to} of {n}", { from: x.at + 1, to: Math.min(end, x.rows.length), n: x.rows.length }); x.back.disabled = !x.at; x.next.disabled = end >= x.rows.length; }
}
/* Does this list push that node down? It does when what holds the list stands above it. */
function fitPush(list, node) { let up = list; while (up.parentNode && !up.parentNode.contains(node)) up = up.parentNode; if (list.contains(node)) return true; let to = node; while (to.parentNode !== up.parentNode) to = to.parentNode; const a = up.getBoundingClientRect(), b = to.getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top <= b.top; }
/* Takes lines away where it is too high, from the highest list of the column that reaches lowest, and gives some back where room is left. */
function fitTrim(root, limit, lists) {
  const fits = () => !fitOver(root, limit).length;
  for (let i = 0; i < 300; i++) {
    const over = fitOver(root, limit).sort((a, b) => b.bottom - a.bottom)[0]; if (!over) break; const all = lists.filter((x) => x.n > 1).map((x) => ({ x, r: x.list.getBoundingClientRect() })).filter(({ x, r }) => r.height && fitPush(x.list, over.node)).sort((a, b) => b.r.bottom - a.r.bottom); if (!all.length) return false;
    const low = all[0].r, { x, r } = all.filter((y) => y.r.left < low.right && y.r.right > low.left).sort((a, b) => b.r.height - a.r.height)[0]; x.n -= Math.min(x.n - 1, Math.max(1, Math.floor((over.bottom - limit) / (r.height / x.n) / 2))); fitShow(x);
  }
  for (const x of [...lists].sort((a, b) => a.n - b.n)) while (x.n < x.most && x.at + x.n < x.rows.length) { x.n += 1; fitShow(x); if (!fits()) { x.n -= 1; fitShow(x); break; } } return fits();
}

/* ---- Which part stands on which tab ---- */
function fitPut(root, units, chosen) {
  const nodes = new Map(); for (const u of units) nodes.set(u.node, nodes.get(u.node) || chosen.includes(u)); nodes.forEach((on, node) => node.classList.toggle("fit-out", !on)); for (const u of units) u.kid?.forEach((x) => x.classList.toggle("fit-out", !chosen.includes(u)));
  /* Two columns share evenly what they show. */
  root.querySelectorAll(".v-two").forEach((two) => { const parts = [...two.querySelectorAll(":scope>div>[data-part]")].sort((a, b) => units.findIndex((u) => u.node === a) - units.findIndex((u) => u.node === b)); let n = 0; for (const x of parts) { const to = two.children[x.classList.contains("fit-out") || x.hidden ? 0 : n++ % 2]; if (x.parentNode !== to) to.append(x); } two.classList.toggle("is-one", n === 1); });
  const wraps = [...root.querySelectorAll(FIT_WRAPS)]; for (const x of wraps) x.classList.toggle("fit-out", !units.some((u) => chosen.includes(u) && x.contains(u.node))); root.classList.toggle("fit-one", ["#grow-side,#grow-main"].some((pair) => { const both = [...root.querySelectorAll(pair)]; return both.length === 2 && both.some((x) => x.classList.contains("fit-out")); })); fitCells(root);
}
/* A month takes the height that is there: its weeks share it. */
function fitCells(root) { if (vPlace() !== "wide") return; for (const grid of root.querySelectorAll(".v-month")) { const day = grid.querySelector(".v-mday,.v-mout"); if (!day || !fitSeen(grid)) continue; const weeks = Math.ceil((grid.childElementCount - 7) / 7), high = (fitLimit(root) - day.getBoundingClientRect().top) / weeks - 7; grid.style.setProperty("--cell", `${Math.floor(Math.min(150, Math.max(42, high)))}px`); } }
/* What stands together. Each part goes to the first tab with room for it, so that as much as possible can be seen at once. */
function fitPack(root, units, limit, all) {
  const out = [], fits = (list) => { fitPut(root, all, list); const lists = fitLists(root); lists.forEach((x) => { x.n = Math.min(x.list.closest(".is-month") ? 1 : FIT_LEAST, x.rows.length - x.at); fitShow(x); }); const ok = !fitOver(root, limit).length; lists.forEach((x) => { x.rows.flat().forEach((y) => y.classList.remove("fit-out")); x.foot?.remove(); }); return ok; }, add = (u, from = 0) => { for (let i = from; i < out.length; i++) if (fits([...out[i], u])) { out[i].push(u); return true; } out.push([u]); return fits([u]); };
  for (const u of units) {
    if (add(u)) continue; const kids = fitKids(u.node); if (kids.length < 2) continue;
    /* Higher than the window even with short lists: its boxes stand on tabs of their own. */
    out.pop(); const from = Math.max(0, out.length - 1), parts = kids.map((kid, i) => ({ ...u, key: `${u.key}/${i}`, kid, name: kid.map((x) => (/^H[23]$/.test(x.tagName) ? fitText(x) : fitText(x.querySelector("h2,h3,summary")))).find(Boolean) || u.name })); all.splice(all.indexOf(u), 1, ...parts); parts.forEach((x) => add(x, Math.max(from, out.length - 1)));
  } return out;
}
/* The pieces of one part: its boxes, or what stands under each of its headings. */
function fitKids(node) {
  const box = node.matches(FIT_BOXES) ? node : node.querySelector(FIT_BOXES), seen = (x) => [...x.children].filter((y) => !y.hidden && y.tagName !== "SUMMARY" && fitSeen(y)); if (box) return seen(box).map((x) => [x]);
  const out = [], all = seen(node), heads = (x) => x.matches("h2,h3,.head,section,.v-below,.mores"), some = all.some(heads); for (const x of all) if (!out.length || (some ? heads(x) : !out.at(-1).every((y) => y.tagName === "P"))) out.push([x]); else out.at(-1).push(x); return out;
}
/* A tab is called what stands first in it, or like its group. */
function fitNames(sheets) {
  const used = new Set(); return sheets.map((sheet) => { const group = sheet[0].group, names = [...new Set((sheet.some((u) => !u.soft) ? sheet.filter((u) => !u.soft) : sheet).map((u) => u.name).filter(Boolean))], both = names.slice(0, 2).join(", "), one = group && !used.has(group) ? group : both.length > 30 ? names[0] : both; if (group) used.add(group); return one || t("More"); });
}
function fitTabs(root, sheets, at) {
  let bar = root.querySelector(":scope>.fit-tabs"); if (!sheets) return bar?.remove(); if (!bar) { bar = el("div", "fit-tabs"); bar.setAttribute("role", "group"); bar.setAttribute("aria-label", t("Parts of this page")); if (vPlace() !== "wide") root.append(bar); else if (root.id === "today") $("hero").after(bar); else root.querySelector(":scope>.in").before(bar); }
  const names = fitNames(sheets), few = vPlace() === "wide" && sheets.length < 9, go = (i) => { fit1.at[tab] = sheets[i][0].key; fitWindow(`tab${i}`); }; bar.classList.toggle("is-few", few);
  if (few) return bar.replaceChildren(...sheets.map((x, i) => { const b = leadButton(names[i], () => go(i)); b.setAttribute("aria-pressed", String(i === at)); b.dataset.fit = `tab${i}`; return b; }));
  const turn = (d, say, i, key) => { const b = leadButton("", () => { fit1.at[tab] = sheets[i][0].key; fitWindow(key); }, "v-ic"); b.append(vIcon(d)); b.setAttribute("aria-label", say); b.dataset.fit = key; b.disabled = !sheets[i]; return b; }, name = leadButton(names[at], () => leadOpen(t("Parts of this page"), (body) => { const box = body.appendChild(el("div", "sort-to")); names.forEach((x, i) => { const b = box.appendChild(leadButton(x, () => { leadClose(true); go(i); })); if (i === at) b.setAttribute("aria-current", "true"); }); }), "fit-name"); name.dataset.fit = "tab"; name.append(el("small", "", t("{n} of {m}", { n: at + 1, m: sheets.length }))); bar.replaceChildren(turn("M14 6l-6 6 6 6", t("The part before"), at - 1, "tab<"), name, turn("M10 6l6 6-6 6", t("The next part"), at + 1, "tab>"));
}

/* ---- Doing it ---- */
/* Runs before anything is painted, whenever something on the page has changed. key: the button that has to keep the focus. */
function fitWindow(key = "") {
  const make = FIT_PAGES[tab], root = make && $(tab); if (!root || root.hidden || fit1.busy || (!fitOn() && !root.classList.contains("fit"))) return; const at = document.activeElement, typing = root.contains(at) && /^(TEXTAREA|INPUT|SELECT)$/.test(at.tagName) && at.type !== "checkbox" && at.id !== "back-text"; if (typing && root.classList.contains("fit")) return; // the words somebody writes stay where they are; it is measured again afterwards
  fit1.busy = true; try {
    const had = key || (root.contains(at) ? at.dataset.fit || "" : ""); root.querySelectorAll(".fit-out").forEach((x) => x.classList.remove("fit-out")); root.querySelectorAll(".fit-foot").forEach((x) => x.remove()); root.classList.remove("fit-over", "fit-one", "fit-tight", "fit-less"); root.classList.toggle("fit", fitOn()); fit1.sheets = null; root.classList.remove("is-room"); if (!fitOn()) { fitTabs(root, null); if (tab === "growth") drawRoomHead(root, ""); return; } root.scrollTop = 0; deskFill(root, 0, true); dcFit(root, 0, true);
    const units = make().filter((u) => u && !u.node.hidden && fitSeen(u.node)), limit = fitLimit(root); if (!units.length) { fitTabs(root, null); return; } fitTabs(root, null); fitPut(root, units, units);
    const rooms = tab === "growth"; if (!rooms && !fitOver(root, limit).length) return; const whole = units.length === 1 && units[0].whole; if (!whole) fitTabs(root, [units, units], 0); const line = fitLimit(root), sheets = whole ? [units] : [...new Set(units.map((u) => u.group))].flatMap((name) => { const own = units.filter((u) => u.group === name); const top = root.querySelector(":scope>.back-top"); if (top) top.hidden = name === units[0].group; if (rooms && own.length > 1) { const bar = root.querySelector(":scope>.fit-tabs"); bar.hidden = true; fitPut(root, units, own); const fits = !fitOver(root, limit).length; bar.hidden = false; if (fits) return [own]; } return fitPack(root, own, line, units); }), want = fit1.at[tab], i = Math.max(0, sheets.findIndex((x) => x.some((u) => u.key === want || u.key.startsWith(`${want}/`)))), sheet = sheets[i];
    const same = rooms ? sheets.filter((x) => x[0].group === sheet[0].group) : sheets; root.classList.toggle("is-room", rooms && same[0] !== sheets[0]); fitTabs(root, same.length > 1 ? same : null, same.indexOf(sheet)); if (rooms) { const top = root.querySelector(":scope>.back-top"); if (top) top.hidden = false; drawRoomHead(root, sheet[0].group); } fitPut(root, units, sheet); const end = fitLimit(root), lists = fitLists(root); lists.forEach((x) => { x.n = Math.min(x.most, x.rows.length - x.at); fitShow(x); }); if (!fitTrim(root, end, lists)) { root.classList.add("fit-tight"); if (!fitTrim(root, fitLimit(root), lists)) { root.classList.add("fit-less"); if (!fitTrim(root, fitLimit(root), lists)) root.classList.add("fit-over"); } } fit1.sheets = sheets; // a very small window: then this one part may be moved
    if (had) { const b = [...root.querySelectorAll("[data-fit]")].find((x) => x.dataset.fit === had), to = b && !b.disabled ? b : b?.parentNode.querySelector("button:not(:disabled)"); to?.focus({ preventScroll: true }); } else if (root.contains(at) && document.activeElement !== at && fitSeen(at)) at.focus({ preventScroll: true });
  } finally { if (fitOn()) { deskFill(root, fitLimit(root)); dcFit(root, fitLimit(root)); if (tab === "today" && root.classList.contains("fit-over") && !fitOver(root, fitLimit(root)).length) root.classList.remove("fit-over"); } fit1.busy = false; fit1.eye?.takeRecords(); }
}
/* Goes to the tab and the page of the list where something stands. */
function fitTo(node) {
  const root = $(tab); if (!node || !fitOn() || !FIT_PAGES[tab] || !root.contains(node)) return; fitWindow(); const units = fit1.sheets?.flat() || [], u = units.find((x) => (x.kid || [x.node]).some((y) => y.contains(node))) || units.find((x) => x.node.contains(node)); if (u) { fit1.at[tab] = u.key; fitWindow(); }
  for (let i = 0; i < 40 && !fitSeen(node); i++) { const x = fitLists(root).find((y) => y.list.contains(node)), foot = x && (x.list.closest("table") || x.list).nextElementSibling, b = foot?.matches(".fit-foot") && foot.lastElementChild; if (!b || b.disabled) break; b.click(); }
}
const fitSoon = () => { cancelAnimationFrame(fit1.late); fit1.late = requestAnimationFrame(() => fitWindow()); };
fit1.eye = new MutationObserver(() => fitWindow()); for (const id of Object.keys(FIT_PAGES)) fit1.eye.observe($(id), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "open"] });
new ResizeObserver(fitSoon).observe(document.querySelector("main")); document.fonts?.ready.then(fitSoon); document.addEventListener("focusout", (event) => { if (/^(TEXTAREA|INPUT|SELECT)$/.test(event.target.tagName)) fitSoon(); });
/* A part that is opened gets the room it needs, on its own tab if it has to. Of the folded parts of one tab only one is open at a time. */
document.addEventListener("click", (event) => { fit1.tap = event.target.closest?.("summary")?.parentNode; }, true); // only what the person opens is followed, not what the page opens by itself
document.addEventListener("toggle", (event) => { const u = event.target.open && event.target === fit1.tap && fit1.sheets?.flat().find((x) => x.node === event.target); if (!u) return; if (u.node.matches(".groups>*")) for (const x of fit1.sheets.flat()) if (x.node !== u.node && x.group === u.group && x.node.matches(".groups>details[open]")) x.node.open = false; if (fit1.at[tab] !== u.key) { fit1.at[tab] = u.key; fitWindow(); } }, true);
/* A finger goes from part to part. */
for (const id of Object.keys(FIT_PAGES)) { let from = null; $(id).addEventListener("touchstart", (event) => { const x = event.touches; from = x.length === 1 && !event.target.closest(".v-tabs,.picks,input,textarea,select,[draggable=true]") ? [x[0].clientX, x[0].clientY] : null; }, { passive: true }); $(id).addEventListener("touchend", (event) => { if (!from || !fit1.sheets) return; const x = event.changedTouches[0], dx = x.clientX - from[0], dy = x.clientY - from[1]; from = null; if (Math.abs(dx) < 70 || Math.abs(dy) > 45) return; const at = fit1.sheets.findIndex((s) => s.some((u) => u.key === fit1.at[tab])), to = fit1.sheets[Math.max(0, at) + (dx < 0 ? 1 : -1)]; if (to) { fit1.at[tab] = to[0].key; fitWindow(); } }, { passive: true }); }
