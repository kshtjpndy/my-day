"use strict";
/* Deleted tasks, and the way back. Nothing is stored for this but the receipts of the changes: lead-store.js keeps those of deletions for 30 days
   and Lead.restore puts a task back with its subtasks. What was only let go is still among the tasks, so it is opened again. */
/* The tasks that are gone, the last deletion of each, newest first. A subtask that went with its task stands with it. */
function binGone(s = leadState(), log = leadStore()?.s.log || [], now = Date.now()) {
  const seen = new Set(), out = []; for (const x of privLog([...log]).reverse()) { if (!Lead.deletion(x) || x.at < now - Lead.BIN) continue; const went = Lead.deleted(x).filter((y) => !s.items[y.id] && !seen.has(y.id)); went.forEach((y) => seen.add(y.id)); went.filter((y) => !went.some((z) => z.id === y.parent)).forEach((y) => out.push({ receipt: x.id, at: x.at, id: y.id, title: y.title, one: y, kids: went.filter((z) => z.parent === y.id) })); } return out;
}
const binLetGo = (s = leadState(), now = Date.now()) => Object.values(s.items).filter((x) => Lead.live(x) && x.state === "cancelled" && (x.doneAt || x.upd || 0) >= now - Lead.BIN && !(x.parent && s.items[x.parent]?.state === "cancelled")).map((x) => ({ id: x.id, at: x.doneAt || x.upd, title: x.title, one: x, kids: [], open: true })).sort((a, b) => b.at - a.at);
/* "today, 09:36", "yesterday, 16:22", "on Sat 26 Dec" */
function binWhen(at) { const zone = leadState().settings.zone, on = Lead.local(at, zone), n = Lead.gap(on.day, leadToday()), time = Lead.clockText(on.min); return n === 0 ? t("today, {time}", { time }) : n === 1 ? t("yesterday, {time}", { time }) : t("on {day}", { day: leadDay(on.day) }); }
/* Where it stands after it has come back. */
function binWhere(id) { const x = leadState().items[id], s = (x?.sessions || []).find((y) => !y.done), name = planTitle(x?.title || "", 60); if (!s) return t("Back in your tasks: {title}", { title: name }); const time = hourSpan(s.from, s.mins); return s.date === leadToday() ? t("Back in your day, {time}: {title}", { time, title: name }) : t("Back on {day}, {time}: {title}", { day: leadDay(s.date), time, title: name }); }
async function binBack(row, node) {
  if (node?.disabled) return null; if (node) node.disabled = true;
  try { const got = await (row.open ? leadDo({ op: "reopen", id: row.id }, { quiet: true, expect: leadMine(row.id), label: t("Open again: {title}", { title: row.title }) }) : leadStore().restore(row.receipt, row.id, t("Brought back: {title}", { title: row.title }))); toast(binWhere(row.id), got.receipt && (() => leadUndo(got.receipt.id))); binAgain(); return got; } catch (e) { toast(leadError(e)); return null; } finally { if (node) node.disabled = false; }
}
const binAgain = () => { if (lead.sheet?.again === binOpen) binOpen(); };
function binRow(row) {
  const li = el("li", "bin-row"), text = li.appendChild(el("div")), n = row.kids.length, top = row.one.parent && leadState().items[row.one.parent]; text.append(el("b", "", row.title), el("p", "soft", [row.open ? t("let go {when}", { when: binWhen(row.at) }) : t("deleted {when}", { when: binWhen(row.at) }), n && (n === 1 ? t("with 1 subtask") : t("with {n} subtasks", { n })), top && t("subtask of {title}", { title: planTitle(top.title, 40) })].filter(Boolean).join(" · ")));
  const b = leadButton(t("Bring back"), () => binBack(row, b), "bin-back"); b.setAttribute("aria-label", t("Bring back: {title}", { title: row.title })); li.append(b); return li;
}
function binOpen() {
  leadOpen(t("Deleted tasks"), (body) => {
    const gone = binGone(), went = binLetGo(), part = (title, rows) => { const ul = el("ul", "bin-list"); rows.forEach((x) => ul.append(binRow(x))); body.append(...(title ? [el("h3", "", title)] : []), ul); };
    body.append(el("p", "soft", gone.length || went.length ? t("A task comes back with its subtasks, and with its time if that is still free. It stays here for up to 30 days.") : t("Nothing was deleted in the last 30 days. When you delete a task, it waits here, so that you can bring it back.")));
    if (gone.length) part(went.length ? t("Deleted") : "", gone); if (went.length) part(t("Let go"), went); if (!gone.length) return;
    const foot = body.appendChild(el("div", "row bin-foot")), first = () => foot.replaceChildren(leadButton(gone.length === 1 ? t("Delete it for good") : t("Delete all {n} for good", { n: gone.length }), sure, "link")), sure = () => { const yes = leadButton(gone.length === 1 ? t("Yes, delete it for good") : t("Yes, delete all {n} for good", { n: gone.length }), async () => { if (yes.disabled) return; yes.disabled = true; try { await leadStore().empty(gone.flatMap((x) => [x.id, ...x.kids.map((y) => y.id)])); toast(t("Gone for good.")); binOpen(); } catch (e) { yes.disabled = false; toast(leadError(e)); } }), no = leadButton(t("Keep them"), first); foot.replaceChildren(el("p", "", t("This can't be taken back.")), yes, no); no.focus(); }; first();
  }, { again: binOpen });
}
/* On the Backlog page, only while there is something to bring back. */
function drawBin() { const b = $("back-bin"), n = loaded && leadStore()?.s.ready ? binGone().length + binLetGo().length : 0; b.hidden = !n; b.setAttribute("aria-label", n === 1 ? t("Deleted tasks: 1") : t("Deleted tasks: {n}", { n })); b.lastElementChild.textContent = String(n); }
$("back-bin").onclick = () => binOpen();
