"use strict";
/* Private at work: during the hours of a working day the page shows only work, so that nobody at the next desk reads the rest. Habits, steps of Growth, big moments and every task that is personal
   or belongs to an area of life (areas.js) wait until the day of work is over; Life, Growth and the coach stand behind one tap. That tap shows everything for five minutes.
   Nothing is changed by this: leadState() hands the pages a copy without the private things, and whatever is saved goes to the real one (leadRaw). It is a curtain for the eyes, not a lock. */
const PRIV_SHOWN = 5 * 60000;
const priv1 = { until: 0, was: null, off: false, ids: null, state: null, work: null };
const privNote = () => data.private || {}, privOn = () => !priv1.off && !lead.demo && !privNote().off;

/* ---- When ---- */
/* The hours of a working day, with what was said about that very day: leave, a holiday, other hours. A day that was closed is over. */
function privHours(s, date) { const own1 = s.days[date] || {}, { settings } = s; return { off: Boolean(own1.leave || own1.holiday) || (!settings.days.includes(Lead.weekday(date)) && !own1.open), from: own1.from ?? settings.from, to: own1.to ?? settings.to }; }
function privNow() {
  const s = leadRaw(), at = Math.floor(Date.now() / 1000), was = priv1.work; if (was?.at === at && was.s === s && was.pad === data.pad) return was.now; const { day: date, min } = Lead.local(Date.now(), s.settings.zone), hours = privHours(s, date), now = !hours.off && min >= hours.from && min < hours.to && !vPad().shut?.[date] ? hours : null; priv1.work = { at, s, pad: data.pad, now }; return now;
}
/* A talk that is going on is never interrupted. */
const privHidden = () => privOn() && priv1.until <= Date.now() && !talk.on && !roomEar && Boolean(privNow());
const privOver = () => Lead.clockText(privNow()?.to ?? leadRaw().settings.to);

/* ---- What ---- */
/* A subtask goes with its task. The words of a task count only where the area stands on its page, so that it can be changed there. */
function privIds(s = leadRaw()) {
  const picks = areaPicks(), guess = lifeNew(), was = priv1.ids; if (was?.s === s && was.picks === picks && was.guess === guess) return was.ids; const ids = new Set(), is = (x) => { if (x.life) return true; const { id, sure } = areaOf(x, s); return Boolean(id) && (sure || guess); };
  for (const x of Object.values(s.items)) if (is((x.parent && s.items[x.parent]) || x) || is(x)) ids.add(x.id); priv1.ids = { s, picks, guess, ids }; return ids;
}
const privSign = (text) => lifeNew() && Boolean(areaSign(text)), privKeep = (one) => Boolean(one.life) || (privOn() && privIds().has(one.id)), privGone = (id) => privHidden() && privIds().has(id);
const privRow = (x) => (x.kind === "item" ? privKeep(x.one) : ["step", "moment"].includes(x.kind) || (x.kind === "day" && (Boolean(x.id) || privSign(x.title)))); // any line of Plan
/* A line of the plan of a day: a step of Growth, or words that say it. */
function privLine(x) { if (!privHidden()) return false; const { items } = leadRaw(), one = x.step && (own(items, x.step) || own(items, LeadImport.idOf("steps", x.step))); return one ? privIds().has(one.id) : Boolean(x.step) || privSign(x.text); }
/* What the change of a receipt was about. */
const privLog = (log) => (privHidden() ? log.filter((x) => !x.changes.some((c) => [c.before, c.after].some((y) => y && (y.life || privIds().has(y.id) || privSign(y.title || y.name || ""))))) : log);
/* What stays of a private time: that the person is busy, if it lies in the hours of work. */
function privBlock(s, date, from, mins) { const h = privHours(s, date), a = Math.max(from, h.from), b = Math.min(from + mins, h.to); return h.off || b <= a ? null : { from: a, to: b, title: t("Private"), priv: true }; }
const privMeet = (x) => ({ kind: "meet", key: `priv:${x.from}`, title: x.title, from: x.from, mins: x.to - x.from, priv: true });
/* The workspace as it is shown while only work is shown. The same state gives the same copy, because much is worked out once for each. */
function privState(s) {
  if (!privHidden()) return s; const ids = privIds(s), was = priv1.state; if (was?.s === s && was.ids === ids) return was.out;
  const blocks = {}, block = (date, from, mins) => { const b = privBlock(s, date, from, mins); if (b) (blocks[date] ||= []).push(b); }, name = t("Private"), without = (all, gone) => Object.fromEntries(Object.entries(all).map(([id, x]) => [id, gone(x) ? { ...x, title: name, name, note: "", notes: "", next: "", state: "cancelled", gone: true, sessions: [], deps: [], checks: [], milestones: [] } : x]));
  for (const id of ids) { const x = s.items[id]; if (Lead.isOpen(x) && Lead.isMine(x)) for (const y of x.sessions || []) if (!y.done) block(y.date, y.from, y.mins); }
  for (const x of Object.values(s.meetings)) if (Lead.live(x) && privSign(x.title) && Number.isInteger(x.from)) block(x.date, x.from, x.mins || 30);
  const items = without(s.items, (x) => ids.has(x.id)), all = Object.values(s.items), whole = new Set(Object.keys(s.projects).filter((id) => { const mine = all.filter((x) => x.project === id && Lead.live(x)); return mine.length && mine.every((x) => ids.has(x.id)); }));
  const days = Object.fromEntries([...new Set([...Object.keys(s.days), ...Object.keys(blocks)])].map((d) => { const x = s.days[d] || {}, busy = [...(x.busy || []).flatMap((y) => (privSign(y.title || "") ? [privBlock(s, d, y.from, y.to - y.from)].filter(Boolean) : [y])), ...(blocks[d] || [])]; return [d, busy.length || x.busy ? { ...x, busy } : x]; }));
  const out = { ...s, items, projects: without(s.projects, (x) => whole.has(x.id)), series: without(s.series, (x) => privSign(x.title || "")), meetings: without(s.meetings, (x) => privSign(x.title || "")), evidence: without(s.evidence, (x) => ids.has(x.item) || whole.has(x.project) || privSign(x.what || "")), days, pins: Object.fromEntries(Object.entries(s.pins).map(([d, list]) => [d, list.filter((id) => !ids.has(id))])) };
  priv1.state = { s, ids, out }; return out;
}

/* ---- Seeing it ---- */
function privTurn() {
  const now = privHidden(); priv1.was = now; if (now) { const box = $("lead-sheet"); if (box.open && !lead.sheet?.dirty && !box.querySelector("input[type=file], .stays")) { lead.after = null; leadClose(true); } if (!$("box-text")?.value) closeBox(); }
  if (loaded) { drawToday(); drawLead(); if (tab === "room" && !now) drawRoom(true); }
}
function privShow() { priv1.until = Date.now() + PRIV_SHOWN; privTurn(); }
function privHide() { priv1.until = 0; privTurn(); }
/* For what opens something private from elsewhere: asks first, then goes there. */
function privStop(go) {
  if (!privHidden()) return false; leadOpen(t("Private"), (body) => { const row = el("div", "row"); row.append(leadButton(t("Show all"), () => { leadClose(true); privShow(); go?.(); }, "main")); body.append(el("p", "", t("It is private and waits until {time}.", { time: privOver() })), row); }); return true;
}
/* The line on top of the pages of Plan, and the page that stands before Life, Growth and the coach. */
function privDraw() {
  const hidden = privHidden(), shown = !hidden && privOn() && priv1.until > Date.now() && Boolean(privNow()), plan = loaded && ["today", "work"].includes(tab) && !document.body.classList.contains("new"), line = $("priv-line"), cover = $("priv-cover"), covered = loaded && hidden && (["life", "growth", "room"].includes(tab) || (tab === "coach" && !deckChat()));
  line.hidden = !plan || !(hidden || shown) || partsOn(); if (!line.hidden) leadKeep(line, () => { const n = hidden ? Object.values(leadRaw().items).filter((x) => privIds().has(x.id) && Lead.isLeaf(leadRaw(), x) && Lead.isMine(x)).length : 0; return [vKept(leadButton(hidden ? t("Only work until {time}", { time: privOver() }) : t("Everything is shown"), () => privSheet(), "link"), "priv-what"), vKept(leadButton(hidden ? (n ? t("Show all ({n})", { n }) : t("Show all")) : t("Hide again"), () => (hidden ? privShow() : privHide()), "link"), "priv-go")]; });
  cover.hidden = !covered; if (["life", "growth", "room", "coach"].includes(tab)) $(tab).hidden = covered; if (covered) leadKeep(cover, () => { const row = el("div", "row"); row.append(vKept(leadButton(t("Show all"), () => privShow(), "main"), "priv-open"), vKept(leadButton(t("Private at work"), () => privSheet(), "link"), "priv-set")); return [el("h1", "", t("Only work until {time}", { time: privOver() })), el("p", "", t("This page is private. If you open it now, it hides again after five quiet minutes, or when you leave the page.")), row]; });
}
/* What it does, and the way to switch it off. */
function privSheet() {
  leadOpen(t("Private at work"), (body) => {
    const on = !privNote().off, h = leadRaw().settings, row = el("div", "row"), p = (text, look = "") => body.append(el("p", look, text));
    p(on ? t("On working days from {from} to {to} you see only work. Before that, after that and on days off you see everything.", { from: Lead.clockText(h.from), to: Lead.clockText(h.to) }) : t("It is off. Everything is shown at any time."));
    p(t("Private is what belongs to an area of life or is marked as personal, with your habits, Growth and the coach. If a task of work is hidden by mistake, open it and set its life area to None.")); p(t("It keeps your screen private from people nearby. Whoever manages the computer or its network may still see more, so your own phone is the safer place."), "soft");
    row.append(leadButton(on ? t("Turn it off") : t("Turn it on"), async (b) => { b.disabled = true; const ok = await vKeep({ off: on || null }, "private"); if (!ok) { b.disabled = false; return toast(t("That didn't save. Try again.")); } priv1.until = 0; leadClose(true); privTurn(); toast(on ? t("Everything is shown at any time.") : t("While you work, you see only work.")); }, on ? "" : "main"), leadButton(t("Change my hours"), () => leadSettings(), "link")); body.append(row);
  });
}

/* ---- The clock ---- */
/* Five quiet minutes: every touch and every key begins them anew. Leaving the page ends them. */
for (const what of ["pointerdown", "keydown"]) document.addEventListener(what, () => { if (priv1.until > Date.now()) priv1.until = Date.now() + PRIV_SHOWN; }, true);
function privTick() { if (!loaded) return; const now = privHidden(); if (priv1.was === null) priv1.was = now; else if (now !== priv1.was) privTurn(); else if (!now && !$("priv-line").hidden && priv1.until <= Date.now()) privDraw(); }
setInterval(privTick, 5000); document.addEventListener("visibilitychange", () => { if (document.hidden) priv1.until = 0; privTick(); });
$("life-private").onclick = () => privSheet();
