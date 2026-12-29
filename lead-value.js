"use strict";
/* What comes first, and what a project brings. Counted from the notes alone: no Claude, no network, nothing is saved here.
   The order weighs three things people mix up: what a task brings, how near its day is, and whether others wait for it. It is a rule of
   thumb with fixed weights that anybody can read below, not a measurement, so the page shows reasons and never a score.
   The value of a project is only what somebody measured: a first number, a target, and what was seen in between. */
const LeadValue = (() => {
  /* What it brings weighs most. A near day counts less for something that brings little (calm), because being late with it costs less. */
  const POINTS = { worth: { 1: 8, 2: 24, 3: 40 }, open: 16, mark: { 0: 28, 1: 28, 2: 18, 3: 10 }, late: 30, day: 28, soon: 22, week: 15, fortnight: 8, month: 4, waits: 8, most: 16, plan: 10, urgent: 8, calm: 0.6 }, FIRST = 5, LONG = [[30, 1.15], [60, 1.05], [240, 1], [960, 0.92], [Infinity, 0.85]];
  const { live, isOpen, isMine, isCritical, kidsOf } = Lead, kidsOpen = (s, x) => kidsOf(s, x.id).filter(isOpen);
  /* The time a whole task still takes: its own, or that of its open subtasks. sure: every length is known. */
  function minsOf(s, x) { const kids = kidsOpen(s, x), all = (kids.length ? kids.filter(isMine) : [x]).map((y) => Lead.need(s, y)); return { mins: all.reduce((n, y) => n + y.mins, 0), sure: all.every((y) => y.sure), group: kids.length > 0 }; }
  /* The nearest day that binds it, also one of a subtask. */
  const dueOf = (s, x) => [Lead.dueOf(s, x), ...kidsOpen(s, x).map((y) => Lead.dueOf(s, y))].filter(Boolean).sort()[0] || "";
  /* It can be begun: itself, or at least one of its subtasks. */
  const ready = (s, x) => { const kids = kidsOpen(s, x); return kids.length ? kids.some((y) => isMine(y) && Lead.canStart(s, y)) : Lead.canStart(s, x); };
  const measuresOf = (p) => p?.measures || [], hasPlan = (p) => live(p) && p.state !== "done" && measuresOf(p).length > 0;
  /* While nobody has said what a task brings, a priority somebody gave it counts instead (mark), but not one that came from using this order. */
  function weigh(s, x, ctx) {
    const today = Lead.todayOf(s, ctx), due = dueOf(s, x), days = due ? Lead.gap(today, due) : 999, ids = new Set([x.id, ...kidsOpen(s, x).map((y) => y.id)]), holds = Object.values(s.items).filter((y) => isOpen(y) && !ids.has(y.id) && (y.deps || []).some((id) => ids.has(id))), size = minsOf(s, x), project = s.projects[x.project], plan = hasPlan(project), worth = x.worth ?? null, mark = worth === null && (x.turn ?? null) === null ? x.prio ?? null : null;
    const brings = (worth !== null ? POINTS.worth[worth] : POINTS.mark[mark] ?? POINTS.open) + (plan ? POINTS.plan : 0), time = ((days < 0 ? POINTS.late : days <= 1 ? POINTS.day : days <= 3 ? POINTS.soon : days <= 7 ? POINTS.week : days <= 14 ? POINTS.fortnight : days <= 30 ? POINTS.month : 0) + (x.urgent ? POINTS.urgent : 0)) * (worth === 1 ? POINTS.calm : 1), others = Math.min(POINTS.most, holds.length * POINTS.waits), crit = isCritical(s, x), why = [];
    if (crit) why.push([w("carries a material risk")]); if (worth === 3) why.push([w("brings a lot")]); else if (worth === 2) why.push([w("useful")]); else if (worth === 1) why.push([w("brings a little")]); else if (mark === 1) why.push([w("you put it first")]); if (plan) why.push([w("counts for {name}"), { name: project.name }]);
    if (days < 0) why.push(days === -1 ? [w("was due yesterday")] : [w("was due {n} days ago"), { n: -days }]); else if (days === 0) why.push([w("is due today")]); else if (days === 1) why.push([w("is due tomorrow")]); else if (days <= 14) why.push([w("is due in {n} days"), { n: days }]); if (x.urgent) why.push([w("is marked as urgent")]); if (holds.length) why.push(holds.length === 1 ? [w("{name} waits for it"), { name: holds[0].title }] : [w("{n} other tasks wait for it"), { n: holds.length }]);
    return { item: x, id: x.id, due, days, worth, crit, plan, holds: holds.length, ...size, brings, time, others, points: Math.round((brings + time + others) * (size.sure ? LONG.find(([n]) => size.mins <= n)[1] : 1) * 10) / 10, why };
  }
  /* Whole tasks of one's own that can be begun. What waits, what somebody else has and what is private is counted, not ranked: nobody should have to defend their evening. */
  function order(s, ctx) {
    const all = Object.values(s.items).filter((x) => isOpen(x) && !x.parent), mine = all.filter((x) => isMine(x) || kidsOpen(s, x).some(isMine)), work = mine.filter((x) => !x.life), rows = work.filter((x) => ready(s, x)).map((x) => weigh(s, x, ctx)).sort((a, b) => Number(b.crit) - Number(a.crit) || b.points - a.points || a.days - b.days || (a.item.at || 0) - (b.item.at || 0) || (a.id < b.id ? -1 : 1));
    const first = rows.filter((x, i) => i < FIRST && (x.crit || x.worth !== 1 || x.days <= 7)).length, now = rows.map((x, i) => ({ id: x.id, i, turn: x.item.turn ?? 1e6, prio: x.item.prio ?? 2.5 })).sort((a, b) => a.prio - b.prio || a.turn - b.turn || a.i - b.i), used = rows.length > 0 && rows.every((x) => x.item.turn !== undefined && x.item.turn !== null) && now.every((x, i) => x.id === rows[i].id);
    return { rows, first: Math.max(1, first), blind: rows.length > 1 && rows.every((x) => !x.why.length), used, once: rows.some((x) => x.item.turn !== undefined), fresh: rows.filter((x) => x.item.turn === undefined).length, waits: work.length - rows.length, others: all.length - mine.length, life: mine.length - work.length };
  }
  /* What isn't known yet and would change the order. Tasks at the front are asked about first. */
  const gapsOf = (rows) => rows.filter((x) => x.worth === null || (!x.sure && !x.group));
  /* Free working time from now until the end of this week, or of the next one from Friday on. */
  function freeUntil(s, ctx) { const today = Lead.todayOf(s, ctx), to = Lead.plus(Lead.monday(today), [5, 6, 0].includes(Lead.weekday(today)) ? 11 : 4); let mins = 0; for (let d = today; d <= to; d = Lead.plus(d, 1)) mins += Math.max(0, Lead.dayOf(s, d, ctx).room); return { to, mins }; }
  /* Sentences that follow from the numbers, the most useful first. A sentence only comes if it is true and somebody can do something with it. */
  function insights(s, ctx, { rows, first } = order(s, ctx)) {
    const out = [], say = (id, text, fill = {}, ids = []) => out.push({ id, text, fill, ids }), free = freeUntil(s, ctx), top = rows.slice(0, first), sum = (list) => list.reduce((n, x) => n + x.mins, 0), big = rows.filter((x) => x.worth === 3), little = rows.filter((x) => x.worth === 1 && x.days > 14 && !x.crit), known = rows.filter((x) => x.worth !== null);
    if (top.length > 1 && top.every((x) => x.sure)) { const n = sum(top); n <= free.mins ? say("fits", w("The first {n} take about {time}. That fits into your free time until {day}."), { n: top.length, mins: n, day: free.to }) : say("over", w("The first {n} take about {time}, and until {day} you have {free}. Something has to wait."), { n: top.length, mins: n, day: free.to, free: free.mins }); }
    const push = big.filter((x) => x.days === 999); if (push.length) say("nodate", push.length === 1 ? w("{name} brings a lot but has no day. Such things get pushed back by smaller ones that have one.") : w("{n} tasks bring a lot but have no day. Such things get pushed back by smaller ones that have one."), { n: push.length, name: push[0].item.title }, push.map((x) => x.id));
    const loud = rows.filter((x) => x.worth === 1 && x.days <= 3 && !x.crit); if (loud.length) say("loud", loud.length === 1 ? w("{name} is due soon but brings little. Keep it short.") : w("{n} tasks are due soon but bring little. Keep them short."), { n: loud.length, name: loud[0].item.title }, loud.map((x) => x.id));
    const quick = big.filter((x) => x.sure && x.mins <= 30); if (quick.length) say("quick", quick.length === 1 ? w("{name} brings a lot and takes only {time}.") : w("{n} tasks bring a lot and take half an hour at most."), { n: quick.length, name: quick[0].item.title, mins: quick[0].mins }, quick.map((x) => x.id));
    if (little.length) say("little", little.length === 1 ? w("{name} brings little and nothing presses. Hand it over or let it go.") : w("{n} tasks bring little and nothing presses. Hand them over or let them go."), { n: little.length, name: little[0].item.title }, little.map((x) => x.id));
    if (known.length >= 3 && known.length === rows.length && known.every((x) => x.sure) && sum(known) > 0) { const share = Math.round((sum(big) / sum(known)) * 100); say("share", w("{n}% of the time these tasks take goes to what brings a lot."), { n: share }); } return out;
  }

  /* ---- What a project brings ---- */
  const round = (n) => Math.round(n * 100) / 100;
  /* Where one measure stands. way: how much of the way from the first number to the target is done. The straight line between the two days is a rule of thumb. */
  function standing(m, today) {
    const seen = m.readings || [], last = seen.at(-1) || null, out = { last, way: null, on: "", change: null }; if (m.base === null) return { ...out, on: "base" }; if (last) out.change = round(last.value - m.base); if (m.aim === null) return { ...out, on: "aim" }; const whole = m.aim - m.base; out.way = last ? (last.value - m.base) / whole : 0;
    if (last && out.way >= 1) return { ...out, on: "reached" }; if (m.by && today > m.by) return { ...out, on: last && last.day >= m.by ? "missed" : "late" }; if (!last) return { ...out, on: "new" }; if (!m.by || !m.from) return { ...out, on: "going" }; const time = Lead.gap(m.from, last.day) / Math.max(1, Lead.gap(m.from, m.by)); return { ...out, on: out.way >= time - 0.15 ? "well" : "behind" };
  }
  const STAND = { base: w("Measure where it stands today"), aim: w("The target is missing"), new: w("Not measured again yet"), going: w("On the way"), well: w("On the way"), behind: w("Behind the plan"), reached: w("Target reached"), missed: w("Target not reached"), late: w("The day has passed. Measure the result") };
  /* What is still missing until somebody can show the value of it. The first one that is open comes next. */
  function steps(s, p, today) {
    const ms = measuresOf(p), top = Object.values(s.items).find((x) => live(x) && !x.parent && x.from?.kind === "value" && x.from.id === p.id && x.state !== "cancelled"), stand = ms.map((m) => standing(m, today)), brief = Object.values(s.briefs).find((b) => live(b) && b.kind === "value" && b.project === p.id);
    return { list: [{ id: "what", done: Boolean(p.outcome && p.who) }, { id: "measure", done: ms.length > 0 && ms.every((m) => m.base !== null && m.aim !== null) }, { id: "plan", done: Boolean(top) }, { id: "result", done: ms.length > 0 && stand.every((x) => ["reached", "missed"].includes(x.on)) }, { id: "report", done: Boolean(brief) }], top: top || null, brief: brief || null };
  }
  /* The day somebody wants to see it: chosen, the end of the project, or the last target. */
  const showDay = (p) => p.show || p.end || measuresOf(p).map((m) => m.by).filter(Boolean).sort().at(-1) || "";
  /* A proposal of dated steps, counted back from that day. It is only a list; the person changes it and says yes. */
  function plan(s, p, ctx, day = "") {
    const today = Lead.todayOf(s, ctx), show = day || showDay(p) || Lead.plus(today, 90), work = (d, way = -1) => { let x = d < today ? today : d; for (let i = 0; i < 14 && (!s.settings.days.includes(Lead.weekday(x)) || s.days[x]?.holiday); i++) x = Lead.plus(x, x <= today ? 1 : way); return x < today ? work(today, 1) : x; }, ms = measuresOf(p), names = ms.length === 1 ? ms[0].name : "", span = Math.max(0, Lead.gap(today, show)), out = [];
    const add = (key, title, fill, due, effort, way) => out.push({ key, title, fill, due: work(due, way), effort }); if (!ms.length || ms.some((m) => m.base === null)) add("base", w("Measure where it stands today{what}"), { what: ms.filter((m) => m.base === null).length === 1 ? `: ${ms.find((m) => m.base === null).name}` : "" }, Lead.plus(today, Math.min(2, span)), 30, 1);
    if (span >= 28) add("half", w("Look at the first results{what}"), { what: names ? `: ${names}` : "" }, Lead.plus(today, Math.round(span / 2)), 30); add("result", w("Measure the result{what}"), { what: names ? `: ${names}` : "" }, Lead.plus(show, -Math.min(5, Math.floor(span / 3))), 30); add("report", w("Write the value report"), {}, Lead.plus(show, -Math.min(2, Math.floor(span / 4))), 45); add("show", p.who ? w("Show what it brought to {who}") : w("Show what it brought"), { who: p.who || "" }, show, 30, 1); add("last", w("Check whether it lasted"), {}, Lead.plus(show, 42), 15, 1); return { show, steps: out };
  }
  /* Does the open work of a project fit before its end? Counted with everything else that is open, for at most ten weeks ahead. */
  function fits(s, p, ctx) { const today = Lead.todayOf(s, ctx), end = p.end || showDay(p); if (!end || end < today || Lead.gap(today, end) > 70) return null; const got = Lead.propose(s, { from: today, to: end }, ctx), mine = (id) => s.items[id]?.project === p.id, left = got.left.filter((x) => mine(x.item)), open = Object.values(s.items).filter((x) => x.project === p.id && Lead.isLeaf(s, x) && isMine(x)); return open.length ? { end, ok: !left.length, mins: left.reduce((n, x) => n + x.mins, 0), n: left.length, sure: open.every((x) => Lead.need(s, x).sure) } : null; }
  return { POINTS, FIRST, STAND, weigh, order, gapsOf, insights, freeUntil, minsOf, dueOf, standing, steps, plan, fits, showDay, measuresOf, hasPlan };
})();
if (typeof module === "object") module.exports = LeadValue;
