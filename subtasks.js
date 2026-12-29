"use strict";
/* A task, its subtasks, and a checklist in each of them, on one page. Three levels and no more: what is deeper than that is a project.
   A subtask opens in place and shows its points; nothing has to be looked for under More. The records are those of lead-core.js, so every older version can read them. */
const SUB = { lines: 40, title: 28 }, sub1 = { task: "", open: new Set(), list: false, edit: "", ask: "", drag: null }; // open: the subtasks that show their points; edit: the point being changed; ask: the subtask that was ticked too early
const subLeft = (x) => (x.list || []).filter((c) => !c.done && !c.free), subKids = (s, id) => Lead.kidsOf(s, id).filter((y) => y.state !== "cancelled");
/* What stands under the title of a subtask. A day it only has from its task isn't said again. */
const subLine = (x) => { const list = x.list || [], late = x.due && x.due < leadToday() && Lead.isOpen(x); return [x.due ? (late ? t("was due {day}", { day: leadDay(x.due) }) : t("due {day}", { day: leadDay(x.due) })) : "", x.effort ? leadLong(x.effort) : "", list.length ? t("{n} of {m} points", { n: list.filter((c) => c.done).length, m: list.length }) : "", Lead.isMine(x) ? "" : leadName(x.owner), ["waiting", "blocked", "doing"].includes(x.state) ? t(Lead.STATES[x.state]) : ""].filter(Boolean).join(" · "); };

/* The task that a subtask stands in, for lists where it stands alone. */
const subOf = (x) => { const top = x.kind === "item" && x.one?.parent && leadState().items[x.one.parent]; return top ? planTitle(top.title, 40) : ""; };

/* ---- Drawing it again ---- */
/* The page is drawn anew after each change, but nothing jumps: the place, the focus and half-typed words stay. focus: where to go on. */
function subAgain(id, focus = "") {
  const box = $("lead-body"), sheet = $("lead-sheet"), top = sheet.scrollTop, at = focus || box.contains(document.activeElement) && document.activeElement.dataset.keep, typed = [...box.querySelectorAll("form.sub-add input")].map((x) => [x.dataset.keep, x.value]).filter(([, x]) => x); if (lead.sheet) lead.sheet.dirty = false; leadItem(id);
  const find = (key) => [...box.querySelectorAll("[data-keep]")].find((x) => x.dataset.keep === key); typed.forEach(([key, x]) => { const y = find(key); if (y) { y.value = x; y.oninput?.(); } }); sheet.scrollTop = top; const to = at && find(at); if (to) { to.focus({ preventScroll: true }); to.scrollIntoView({ block: "nearest" }); }
}
/* A fresh look at another task: the first open subtask that has points shows them, so that one sees where they live. */
function subFresh(s, id) { if (!$("lead-sheet").open) sub1.edit = sub1.ask = ""; if (sub1.task && [id, s.items[id].parent].includes(sub1.task)) return; const first = subKids(s, id).find((y) => Lead.isOpen(y) && subLeft(y).length); Object.assign(sub1, { task: id, open: new Set(first ? [first.id] : []), list: false, edit: "", ask: "" }); }

/* ---- Several lines at once ---- */
/* A pasted list. What is set in, or has a dash below a plain or numbered line, is a point of the subtask above it. */
function subLines(text) {
  const rows = String(text).split(/\r?\n/).map((x) => { const m = x.match(/^(\s*)(?:([-*•–·▪◦])\s+|(\d{1,2}[.)])\s+)?(?:\[([ xX]?)\]\s*)?(.*)$/); return { deep: m[1].replace(/\t/g, "    ").length, kind: m[2] || m[4] !== undefined ? 2 : m[3] ? 1 : 0, done: /x/i.test(m[4] || ""), text: m[5].trim().slice(0, 300) }; }).filter((x) => x.text), least = Math.min(...rows.map((x) => x.deep)), out = [];
  for (const x of rows) if (out.length && (x.deep > least + 1 || x.kind > rows[0].kind)) out.at(-1).list.push({ text: x.text, done: x.done }); else out.push({ title: x.text, list: [] }); return out;
}
/* A line may say how long it takes and by when, as everywhere else ("Ask for the numbers 30m due Friday"). Any other sign stays part of the words. */
function subOp(parent, { title, list }) { const { item, asks } = LeadText.one(title, leadState(), leadCtx()), plain = asks.length || item.project || item.owner || !item.title; return { op: "addItem", parent, state: "backlog", ...(plain ? { title } : Object.fromEntries(["title", "effort", "due", "prio"].filter((k) => item[k] !== undefined).map((k) => [k, item[k]]))), ...(list.length && { list }) }; }
/* The line to write in. It stays where it is after each one, so that the next can be typed at once. */
function subAdd(label, key, id, ops) {
  const form = el("form", "add sub-add"), box = form.appendChild(el("input")), go = form.appendChild(el("button", "", t("Add"))); box.setAttribute("aria-label", label); box.placeholder = label; box.maxLength = 300; box.dataset.keep = key; go.hidden = true; box.oninput = () => { go.hidden = !box.value.trim(); };
  const save = async (lines, more) => { const list = ops(lines), n = lines.reduce((k, x) => k + 1 + x.list.length, 0); if (await leadTry(go, list, n > 1 ? { said: more(n) } : { quiet: true })) { box.value = ""; subAgain(id, key); } }, many = (n) => t("{n} lines added.", { n });
  form.onsubmit = (event) => { event.preventDefault(); if (!box.value.trim()) return box.focus(); save([{ title: box.value.trim(), list: [] }], many); };
  box.onpaste = (event) => { const text = event.clipboardData?.getData("text/plain") || "", lines = subLines(text); if (lines.length + lines.reduce((n, x) => n + x.list.length, 0) < 2) return; event.preventDefault(); if (lines.length > SUB.lines) return toast(t("At most {n} fit at once. Paste them in smaller pieces.", { n: SUB.lines })); save(lines, many); }; return form;
}

/* ---- Order ---- */
const subSwap = (ids, id, by) => { const at = ids.indexOf(id), to = at + by, out = [...ids]; if (at < 0 || to < 0 || to >= ids.length) return null; out.splice(at, 1); out.splice(to, 0, id); return out; };
/* Two buttons, for a finger, a keyboard and a screen reader. With a mouse a line can also be dragged. */
function subMoves(name, ids, id, go) { return [[-1, "M12 19V6M6 11l6-6 6 6", t("Move up: {name}", { name }), "u"], [1, "M12 5v13M6 13l6 6 6-6", t("Move down: {name}", { name }), "d"]].map(([by, icon, label, key]) => { const next = subSwap(ids, id, by), b = vMini(icon, label, (n) => go(n, next), `${key}${id}`); b.disabled = !next; return b; }); }
function subDrag(li, grip, group, ids, id, go) {
  if (!V_MOUSE.matches || ids.length < 2) return; grip.draggable = true; grip.ondragstart = (event) => { event.stopPropagation(); sub1.drag = { group, id }; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", ""); setTimeout(() => li.classList.add("is-drag")); }; grip.ondragend = () => { sub1.drag = null; document.querySelectorAll("#lead-body .is-drag,#lead-body .is-over").forEach((x) => x.classList.remove("is-drag", "is-over")); };
  const fits = () => sub1.drag?.group === group && sub1.drag.id !== id; li.ondragover = (event) => { if (!fits()) return; event.preventDefault(); event.stopPropagation(); li.classList.add("is-over"); }; li.ondragleave = (event) => { if (!li.contains(event.relatedTarget)) li.classList.remove("is-over"); }; li.ondrop = (event) => { if (!fits()) return; event.preventDefault(); event.stopPropagation(); const from = sub1.drag.id; sub1.drag = null; go(null, subSwap(ids, from, ids.indexOf(id) - ids.indexOf(from))); };
}

/* ---- The points of a checklist ---- */
/* x: whose points they are. page: the task whose page is open. */
function subPoints(x, page) {
  const ul = el("ul", "check-list"), list = x.list || [], ids = list.map((c) => c.id), open = Lead.isOpen(x), act = async (b, ops, more = {}, focus) => { if (await leadTry(b, ops, { quiet: !more.said, ...more })) subAgain(page, focus); }, move = (b, next) => next && act(b, { op: "order", id: x.id, checks: next });
  for (const c of list) {
    const li = ul.appendChild(el("li", c.done ? "is-ticked" : "")); if (open && sub1.edit === c.id) { li.className = "sub-edit"; li.append(...subEdit(x, c, page, act, move)); continue; }
    const l = li.appendChild(el("label", "check")), b = l.appendChild(el("input")); b.type = "checkbox"; b.checked = c.done; b.disabled = !open; b.dataset.keep = `p${c.id}`; b.onchange = () => { if (sub1.ask === x.id) sub1.ask = ""; act(b, { op: "check", id: x.id, check: c.id, done: b.checked }).finally(() => { if (b.isConnected) b.checked = c.done; }); }; l.append(el("span", "", c.text)); if (c.note) l.lastChild.append(el("small", "soft", c.note));
    if (open) li.append(vMini("M5 12h.01M12 12h.01M19 12h.01", t("Change: {name}", { name: c.text }), () => { sub1.edit = c.id; subAgain(page, `e${c.id}`); }, `m${c.id}`)); if (open) subDrag(li, li, `c${x.id}`, ids, c.id, move);
  } return ul;
}
/* One point while it is changed: its words, its place, and what else can become of it. */
function subEdit(x, c, page, act, move) {
  const form = el("form", "add sub-add"), box = form.appendChild(el("input")), go = form.appendChild(el("button", "", t("Save"))), row = el("div", "sub-foot"), end = () => { sub1.edit = ""; subAgain(page, `m${c.id}`); }; box.value = c.text; box.maxLength = 300; box.dataset.keep = `e${c.id}`; box.setAttribute("aria-label", t("Change: {name}", { name: c.text })); box.onkeydown = (event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); end(); } };
  form.onsubmit = async (event) => { event.preventDefault(); const text = box.value.trim(); if (!text) return box.focus(); if (text === c.text) return end(); if (await leadTry(go, { op: "check", id: x.id, check: c.id, text }, { quiet: true })) end(); };
  if (!x.parent) { const b = leadButton(t("Make it a subtask"), (n) => { sub1.edit = ""; act(n, { op: "promote", id: x.id, check: c.id }, { said: t("It is a subtask now: {name}", { name: c.text }) }); }, "link"); b.setAttribute("aria-label", t("Make it a subtask: {name}", { name: c.text })); row.append(b); } const no = leadButton(t("Remove"), (n) => { sub1.edit = ""; act(n, { op: "dropCheck", id: x.id, check: c.id }, { said: t("Removed: {name}", { name: c.text }) }); }, "link"); no.setAttribute("aria-label", t("Remove: {name}", { name: c.text })); row.append(no, ...subMoves(c.text, (x.list || []).map((y) => y.id), c.id, move)); return [form, row];
}
/* On a subtask's own page, and on a task that has only points. */
function subChecklist(body, x) {
  const list = x.list || [], open = Lead.isOpen(x); if (!list.length && !(open && (x.parent || sub1.list))) return; const box = body.appendChild(el("section", "sub-box")); box.append(subHead(t("Checklist"), list.filter((c) => c.done).length, list.length)); if (list.length) box.append(subPoints(x, x.id)); if (open && list.length < 100) box.append(subAdd(t("Add a point"), `add${x.id}`, x.id, (lines) => lines.flatMap((y) => [{ text: y.title }, ...y.list]).map((y) => ({ op: "addCheck", id: x.id, text: y.text }))));
}
function subHead(name, n, m) { const head = el("div", "sub-head"); head.append(el("h3", "", name)); if (m) { const bar = el("i", "sub-bar"), fill = bar.appendChild(el("i")); fill.style.width = `${Math.round((n / m) * 100)}%`; bar.setAttribute("aria-hidden", "true"); head.append(el("span", "", t("{n} of {m} done", { n, m })), bar); } return head; }

/* ---- The subtasks ---- */
/* A day that was chosen for the task goes over to its first subtask: a task with subtasks is their sum and has no day of its own. */
function subSection(body, x) {
  const s = leadState(), kids = subKids(s, x.id), gone = Lead.kidsOf(s, x.id).filter((y) => y.state === "cancelled"), open = Lead.isOpen(x); if (!kids.length && !gone.length && !open) return; const box = body.appendChild(el("section", "sub-box")), ids = [...kids, ...gone].map((y) => y.id); box.append(subHead(t("Subtasks"), kids.filter((y) => y.state === "done").length, kids.length));
  if (kids.length) { const ul = box.appendChild(el("ul", "sub-list")); kids.forEach((y) => ul.append(subRow(s, y, x, ids))); } if (open) box.append(subAdd(t("Add a subtask"), `add${x.id}+`, x.id, (lines) => [...lines.map((y) => subOp(x.id, y)), ...(kids.length ? [] : Object.keys(s.pins).filter((d) => d >= leadToday() && s.pins[d].includes(x.id)).flatMap((day) => [{ op: "pin", id: x.id, day, on: false }, { op: "pin", id: { ref: 1 }, day }]))]));
  if (open && !kids.length) { const row = box.appendChild(el("div", "sub-foot")); if (sample) row.append(leadButton(t("Let Claude suggest them"), () => leadAsk({ kind: "parts", item: x.id, words: x.title, tasks: false }), "link")); if (!(x.list || []).length && !sub1.list) row.append(leadButton(t("Only a checklist"), () => { sub1.list = true; subAgain(x.id, `add${x.id}`); }, "link")); if (!row.childElementCount) row.remove(); }
  if (gone.length) box.append(el("p", "soft", t("Let go: {title}", { title: gone.map((y) => y.title).join(", ") })));
}
function subRow(s, y, top, ids) {
  const li = el("li", y.state === "done" ? "is-done" : ""), row = li.appendChild(el("div", "sub-row")), open = Lead.isOpen(y), shown = sub1.open.has(y.id), tick = row.appendChild(leadButton("", (b) => (open ? subDone(y.id, b, top.id) : leadTry(b, { op: "reopen", id: y.id }, { said: t("Open again: {title}", { title: y.title }) }).then((got) => got && subAgain(top.id))), "tick")), move = async (b, next) => { if (next && await leadTry(b, { op: "order", id: top.id, kids: next }, { quiet: true })) subAgain(top.id); };
  tick.setAttribute("aria-label", open ? t("Done: {title}", { title: y.title }) : t("Open again: {title}", { title: y.title })); tick.setAttribute("aria-pressed", String(y.state === "done")); tick.dataset.keep = `k${y.id}`; li.dataset.id = y.id;
  const name = row.appendChild(leadButton("", () => { if (shown) sub1.open.delete(y.id); else sub1.open.add(y.id); sub1.ask = sub1.edit = ""; subAgain(top.id); }, "sub-name")), line = subLine(y); name.append(el("b", "", y.title)); if (line) name.append(el("small", "", line)); name.dataset.keep = `n${y.id}`; name.setAttribute("aria-expanded", String(shown)); if (open && Lead.isOpen(top)) subDrag(li, row, `s${top.id}`, ids, y.id, move); if (!shown) return li;
  const box = li.appendChild(el("div", "sub-in")), list = y.list || [], left = subLeft(y); if (y.next) box.append(el("p", "soft", t("Next step: {what}", { what: y.next }))); if (list.length) box.append(subPoints(y, top.id));
  if (sub1.ask === y.id && open && left.length) { const ask = box.appendChild(el("div", "sub-ask")); ask.setAttribute("role", "alert"); const b = leadButton(t("Tick them and finish"), (n) => subEnd(n, y.id, top.id)); b.dataset.keep = `q${y.id}`; ask.append(el("p", "", left.length === 1 ? t("One point is still open.") : t("{n} points are still open.", { n: left.length })), b); }
  else if (open && list.length && !left.length) { const ask = box.appendChild(el("div", "sub-ask")); ask.append(el("p", "", t("All points are ticked.")), leadButton(t("Finish the subtask"), (n) => subDone(y.id, n, top.id))); }
  if (open && list.length < 100) box.append(subAdd(t("Add a point"), `add${y.id}`, top.id, (lines) => lines.flatMap((z) => [{ text: z.title }, ...z.list]).map((z) => ({ op: "addCheck", id: y.id, text: z.text }))));
  const foot = box.appendChild(el("div", "sub-foot")), more = foot.appendChild(leadButton(t("Day, length and more"), () => leadItem(y.id), "link")); more.setAttribute("aria-label", t("Day, length and more: {name}", { name: y.title })); if (Lead.isOpen(top)) foot.append(...subMoves(y.title, ids, y.id, move)); return li;
}

/* ---- Done ---- */
async function subDone(id, node, page) {
  const s = leadState(), y = s.items[id]; if (!y) return; if (subLeft(y).length) { sub1.open.add(id); sub1.ask = id; return subAgain(page, `q${id}`); } if (Lead.waitsFor(s, y).length || (!Lead.isMine(y) && y.risk === "material" && y.give?.status !== "reported")) return leadItem(id, "finish");
  if (await leadTry(node, { op: "finish", id }, { said: t("Done: {title}", { title: y.title }) })) { sub1.open.delete(id); subAgain(page); }
}
/* Everything that is still open in it, in an order the rules allow: what others wait for comes first. */
function subEndOps(s, id) {
  const ticks = (x) => subLeft(x).map((c) => ({ op: "check", id: x.id, check: c.id, done: true })), kids = Lead.kidsOf(s, id).filter(Lead.isOpen), out = [], left = new Set(kids.map((y) => y.id));
  while (left.size) { const next = kids.find((y) => left.has(y.id) && !(y.deps || []).some((d) => left.has(d))) || kids.find((y) => left.has(y.id)); left.delete(next.id); out.push(...ticks(next), { op: "finish", id: next.id }); } return [...out, ...ticks(s.items[id]), { op: "finish", id }];
}
async function subEnd(node, id, page) { const x = leadState().items[id], got = await leadTry(node, subEndOps(leadState(), id), { said: t("Done: {title}", { title: x.title }) }); if (!got) return; sub1.ask = ""; sub1.open.delete(id); if (page) subAgain(page); else leadClose(true); }
/* Done was tapped on a task that still has something open: what it is, and one tap for all of it. */
function subStill(body, x, back) {
  const s = leadState(), kids = Lead.kidsOf(s, x.id).filter(Lead.isOpen), points = subLeft(x), ul = el("ul", "list"), names = [...kids.map((y) => { const n = subLeft(y).length; return n ? t("{name} ({n} points open)", { name: y.title, n }) : y.title; }), ...points.map((c) => c.text)], row = el("div", "row"); names.slice(0, 8).forEach((y) => ul.appendChild(el("li", "", y))); if (names.length > 8) ul.append(el("li", "soft", t("and {n} more", { n: names.length - 8 })));
  row.append(leadButton(t("All of it is done"), (b) => subEnd(b, x.id), "main"), leadButton(t("Back"), back)); body.append(el("h3", "", t("This is still open")), ul, row);
}
/* A task goes under another one. */
function subNest(body, x, back) {
  const s = leadState(), tops = Object.values(s.items).filter((y) => Lead.isOpen(y) && !y.parent && y.id !== x.id).sort((a, b) => a.title.localeCompare(b.title)).slice(0, 300); if (!tops.length) return void body.append(el("p", "", t("There is no other open task yet.")), leadButton(t("Back"), back));
  body.append(leadForm([["to", t("Which task does it belong to?"), "pick", { options: tops.map((y) => [y.id, planTitle(y.title, 80)]) }]], { to: tops[0].id }, { go: t("Move it there"), second: leadButton(t("Back"), back), run: (v, key) => leadDo({ op: "nest", id: x.id, to: v.to }, { key, said: t("It is a subtask now: {name}", { name: x.title }) }) }));
}
