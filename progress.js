"use strict";
/* The history part of Growth: where each skill started, where it is now, and the work in between. */
const shortDay = { day: "numeric", month: "short" };
const historyOf = (skill) => (skill.history?.length ? skill.history : skill.score ? [{ date: skill.date, score: skill.score }] : []);

/* Everything that happened, newest first. */
function events() {
  const list = [];
  for (const skill of Object.values(data.skills)) {
    if (!skill?.name) continue;
    historyOf(skill).forEach(({ date, score }, i, all) => {
      const before = all[i - 1]?.score;
      const text = !before ? t("{skill}: first score, level {score}", { skill: skill.name, score })
        : score > before ? t("{skill} rose from level {before} to {score}", { skill: skill.name, before, score })
        : score < before ? t("{skill} moved from level {before} to {score}", { skill: skill.name, before, score })
        : t("{skill} checked again: still level {score}", { skill: skill.name, score });
      list.push({ date, text, kind: t("Practice score"), score: true });
    });
  }
  data.sessions.forEach((s) => list.push({ date: s.date, text: s.title, kind: t("Session, {skill}", { skill: s.name }) }));
  data.moments.filter((m) => m.state === "done").forEach((m) => list.push({ date: m.date || m.doneAt, text: `${m.what}. ${t(RESULTS[m.debrief.result])}`, kind: t("Big moment") }));
  data.steps.filter((s) => s.done && s.doneAt).forEach((s) => list.push({ date: s.doneAt, text: s.text, kind: t("Step done") }));
  data.wins.forEach((w) => list.push({ date: w.date, text: w.text, kind: t("Win") }));
  data.evidence.filter((e) => e.date && ["applied", "confirmed"].includes(e.status)).forEach((e) => list.push({ date: e.date, text: e.what, kind: t(EVIDENCE[e.status]) }));
  data.jobs.forEach((j) => list.push({ date: j.moved, text: jobTitle(j), kind: t("Job: {stage}", { stage: t(STAGES[j.stage] || STAGES.saved) }) }));
  return list.filter((e) => isDay(e.date)).sort((a, b) => b.date.localeCompare(a.date));
}

function drawProgress() {
  const skills = skillList();
  const scored = skills.filter(([, s]) => s.score);
  const all = events();
  const latest = all.find((e) => e.score);
  const reached = scored.filter(([, s]) => !gapOf(s)).length;
  $("progress-title").textContent = latest ? latest.text
    : scored.length ? t("{n} of {total} skills at the level you need", { n: reached, total: skills.length })
    : t("Your first score sets your starting point");
  const month = shift(-29);
  const count = (list, field) => list.filter((x) => x[field] >= month).length;
  $("progress-sum").textContent = all.length
    ? t("Last 30 days: training sessions {sessions}, steps done {steps}, wins {wins}.", { sessions: count(data.sessions, "date"), steps: count(data.steps.filter((s) => s.done), "doneAt"), wins: count(data.wins, "date") })
    : t("Scores, training sessions, steps and wins appear here as you go.");
  $("progress-go").hidden = !skills.length || scored.length > 0;
  $("progress-go").onclick = () => assess(nextSkill());

  drawFocus(skills);
  drawSpeaking();
  $("lanes-box").hidden = !skills.length;
  $("lanes").replaceChildren(...skills.sort(byPriority).map(([, skill]) => drawLane(skill)));

  $("weeks-box").hidden = !data.sessions.length;
  drawWeeks();

  $("events-box").hidden = !all.length;
  $("events").replaceChildren(...all.slice(0, 40).map((event) => {
    const li = el("li");
    const body = li.appendChild(el("div"));
    body.append(el("div", event.score ? "score" : "", event.text), el("div", "soft", `${nice(event.date, shortDay)}. ${event.kind}`));
    return li;
  }));
  $("events-more").textContent = all.length > 40 ? t("Showing the latest 40 of {total}.", { total: all.length }) : "";
}

/* One skill on a line from level 1 to 5. The text says the same as the picture. */
function drawLane(skill) {
  const start = historyOf(skill)[0]?.score, now = skill.score, need = needOf(skill);
  const node = el("div", "lane");
  const head = node.appendChild(el("div", "skill-head"));
  const text = !now ? t("Not assessed, needs {need}", { need }) : start === now ? t("Level {now}, needs {need}", { now, need }) : t("Level {start} to {now}, needs {need}", { start, now, need });
  head.append(el("strong", "", skill.name), el("span", "soft", text));
  const track = node.appendChild(el("div", "track"));
  track.setAttribute("aria-hidden", "true");
  const at = (level) => `${(level - 1) * 25}%`;
  const put = (className, level) => { const mark = track.appendChild(el("i", className)); mark.style.left = at(level); return mark; };
  for (let n = 1; n <= 5; n++) put("tick", n);
  put("goal", need);
  if (now) {
    if (start !== now) {
      put("gain", Math.min(start, now)).style.width = `${Math.abs(now - start) * 25}%`;
      put("began", start);
    }
    put("now", now);
  }
  return node;
}

/* Training sessions in each of the last eight weeks, Monday to Sunday. */
function drawWeeks() {
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const weeks = [];
  for (let back = 7; back >= 0; back--) {
    const from = new Date(monday); from.setDate(from.getDate() - back * 7);
    const to = new Date(from); to.setDate(to.getDate() + 6);
    const total = data.sessions.filter((s) => s.date >= day(from) && s.date <= day(to)).length;
    weeks.push({ from: day(from), total });
  }
  const most = Math.max(1, ...weeks.map((w) => w.total));
  $("weeks").replaceChildren(...weeks.map((week, i) => {
    const column = el("li");
    const name = i === 7 ? t("This week") : nice(week.from, shortDay);
    column.title = `${name}: ${week.total}`;
    const plot = column.appendChild(el("div", "plot"));
    plot.append(el("span", "", String(week.total)));
    const bar = plot.appendChild(el("i"));
    bar.style.height = `${(week.total / most) * 100}px`;
    column.append(el("span", "soft", name.replace(" ", "\n")));
    return column;
  }));
}

/* The few skills that matter now, each with three things that are never mixed: what the job asks, practice, and real work. */
function drawFocus(skills) {
  const [focus] = focusSkill() || [];
  const top = [...skills].sort((a, b) => (b[0] === focus) - (a[0] === focus) || weightOf(b[1]) - weightOf(a[1]) || byPriority(a, b)).slice(0, 3);
  $("focus-box").hidden = !skills.length;
  $("focus").replaceChildren(...top.map(([key, skill]) => {
    const li = el("li"), body = li.appendChild(el("div"));
    const line = (name, text, strong) => { const p = body.appendChild(el("div", "fact")); p.append(el("span", "soft", name), el("span", strong ? "" : "soft", text)); };
    body.append(el("strong", "", skill.name));
    line(t("The job asks"), skill.criterion ? `${skill.criterion} (${skill.agreed ? t("agreed with your leader") : t("not agreed yet")})` : t("Not written down yet"), skill.criterion);
    line(t("Practice"), skill.score ? t("Level {score} of 5, needs {need}. {sure}, {date}.", { score: skill.score, need: needOf(skill), sure: t(SURE[skill.sure] || SURE.low), date: nice(skill.date, shortDay) }) : t("Not assessed"), skill.score);
    const last = data.evidence.filter((e) => e.skill === key && e.date && e.date <= day() && ["applied", "confirmed"].includes(e.status)).sort((a, b) => b.date.localeCompare(a.date))[0];
    line(t("Real work"), `${t(PROOF[proofOf(key)])}${last ? `. ${last.what}` : ""}`, proofOf(key));
    const open = li.appendChild(el("button", "link", t("Open")));
    open.setAttribute("aria-label", t("Open: {name}", { name: skill.name }));
    open.onclick = () => { openDetails.add(key); drawPlan(); reveal($(`skill-${key}`)); };
    return li;
  }));
}
/* After every seventh practice, what the last seven show, counted from both tries. Fewer say too little, so nothing stands there. */
function sevenTries(all) {
  if (all.length < 7) return []; const seven = all.slice(all.length % 7, (all.length % 7) + 7), n = (key, at) => seven.filter((s) => s.practice.checks[key][at]).length, keys = Object.keys(CHECKS), weak = [...keys].sort((a, b) => n(a, 1) - n(b, 1))[0], box = el("div", "card"), list = el("ul", "found"); box.id = "seven-tries";
  box.append(el("h3", "", t("Your last seven practices")), list, el("p", "", n(weak, 1) < 7 ? t("Work on this next: {what}", { what: t(CHECKS[weak]) }) : t("All four were there each time. Practise with a harder listener.")), el("p", "soft", t("Counted from the words of your practice, {from} to {to}. It says nothing about your voice, and it doesn't prove that you are ready for a role.", { from: nice(seven.at(-1).date, shortDay), to: nice(seven[0].date, shortDay) }))); keys.forEach((key) => list.append(el("li", "", t("{what}: {a} of 7 at the first try, {b} of 7 at the second", { what: t(CHECKS[key]), a: n(key, 0), b: n(key, 1) })))); return [box];
}
/* The first and second try of the latest speaking practices. */
function drawSpeaking() {
  const found = data.sessions.filter((s) => s.practice).slice(0, 5);
  $("speaking-box").hidden = !found.length;
  $("speaking").replaceChildren(...sevenTries(data.sessions.filter((s) => s.practice)), ...found.map(({ date, practice: p }) => {
    const node = el("details", "skill");
    node.append(el("summary", "", `${nice(date, shortDay)}: ${p.scenario}`));
    for (const [title, which, n] of [[t("First try"), p.first, 0], [t("Second try"), p.second, 1]]) {
      const met = Object.keys(CHECKS).filter((key) => p.checks[key][n]).map((key) => t(CHECKS[key]));
      node.append(el("p", "score", title), el("p", "", which.text), el("p", "soft", [which.speech ? speechLine(which.speech) : t("Typed or edited, so no pace"), t("Had: {list}", { list: met.join(", ") || t("none of the four") })].join(". ")));
    }
    if (p.next) node.append(el("p", "", t("Use it next: {next}", { next: p.next })));
    return node;
  }));
}
