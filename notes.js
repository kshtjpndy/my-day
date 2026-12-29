"use strict";
/* What Claude is told. Each kind of chat gets only the notes it needs, and the chat says which. */
const PARTS = {
  about: w("profile"), skills: w("skills and scores"), path: w("training plan"), steps: w("steps"), wins: w("wins"), records: w("work evidence, milestones and handovers"),
  jobs: w("jobs"), advice: w("latest advice"), week: w("this week's record"), month: w("this month's record"), half: w("the last six months' record"), moments: w("big moments"), days: w("day plans"), decks: w("presentations"), resume: w("resume"),
};
const NEEDS = {
  talk: ["about", "skills", "steps", "records", "moments", "days", "decks", "advice"], explore: ["about", "skills"], assess: ["about"], train: ["about", "path"], speak: ["about", "records", "moments"],
  interview: ["about", "skills", "wins", "records"], delegate: ["about", "records"], rehearse: ["about", "steps", "moments"], resume: ["about", "wins", "records", "resume"], plan: ["about", "skills", "path", "steps", "records", "moments"],
  review: ["about", "skills", "path", "steps", "records", "moments", "days", "week"], prep: ["about", "skills", "wins", "records", "moments", "half"], fit: ["about", "skills", "wins", "records", "resume"],
  market: ["about", "skills"], raise: ["about", "skills", "wins", "records", "moments"], slides: ["about", "wins", "records", "moments"], // no practice scores on slides
  day: ["about", "skills", "steps", "records", "moments", "days", "decks"], close: ["about", "skills", "steps", "moments", "days"], deck: ["about", "wins", "records", "moments", "decks"], pitch: ["about", "decks"],
  spot: ["about", "skills", "steps", "records", "moments"], ready: ["about", "steps", "wins", "records", "moments"], dry: ["about", "moments"], after: ["about", "skills", "steps", "moments"],
  daily: ["about", "skills", "path", "steps", "records", "moments", "days", "week", "advice"], weekly: ["about", "skills", "path", "steps", "records", "moments", "jobs", "week", "advice"], monthly: ["about", "skills", "path", "steps", "records", "moments", "jobs", "month", "advice"],
};
const STYLES = { // how the coach works with this person
  ask: [w("Ask me questions so I find the answer"), "ask questions that help them find their own answer, and give advice only when they ask or are stuck"],
  advise: [w("Tell me directly what you'd do"), "act as a mentor: give a clear recommendation first, then the reason"],
  rehearse: [w("Let me practise and correct me"), "get them practising early: a short try, one correction, another try"],
};
const RESUME_LIMIT = 15000;
const partsFor = (mode) => (NEEDS[mode] || NEEDS.talk).filter((part) => part !== "resume" || data.resume);
const sentLine = ({ mode, private: hidden }) => t("Claude gets this chat and your: {parts}. {kept} Leave out customer data, colleagues' names and confidential figures.", { parts: partsFor(mode).map((part) => t(PARTS[part])).join(", "), kept: hidden ? t("This chat is private: it isn't kept, and closing it deletes it.") : DECK_MODES.includes(mode) ? t("The chat itself is kept under Slides.") : t("The chat itself is kept under Past chats.") });

/* The score a skill had at the end of a day, or null when there was none yet. */
const scoreAt = (skill, date) => historyOf(skill).filter((h) => h.date <= date).at(-1)?.score ?? null;
/* Counted by the app, so that Claude never has to work out or guess what happened. */
function record(days) {
  const from = shift(1 - days), before = shift(-days);
  const inside = (date) => isDay(date) && date >= from && date <= day(); // nothing from the future
  const lines = [`Period: ${from} to ${day()} (${days} days). These facts are counted by the app. Anything not listed was not recorded; don't assume it happened.`];
  const put = (title, items) => lines.push(`- ${title}: ${items.length ? items.join("; ") : "none recorded"}`);
  put("Training and speaking sessions finished", data.sessions.filter((s) => inside(s.date)).map((s) => `${s.date} ${s.name}: ${s.title}`));
  put("Practice scores, before the period and now", skillList().map(([, s]) => `${s.name}: ${scoreAt(s, before) ?? "no score"} -> ${s.score || "no current score"} (needs ${needOf(s)})`));
  put("Steps done", data.steps.filter((s) => s.done && inside(s.doneAt)).map((s) => `${s.doneAt} ${s.text}`));
  put("Steps late now", openSteps().filter((s) => s.due && s.due < day()).map((s) => `${s.text} (due ${s.due})`));
  if (leadOn() && lead.own.s.ready) { const s = lead.own.s.state, { plain } = LeadAgent.mask(s), mine = Object.values(s.items).filter(Lead.isMine); put("Tasks done", mine.filter((x) => x.state === "done" && inside(x.doneDay)).slice(0, 40).map((x) => `${x.doneDay} ${plain(x.title)}`)); put("Tasks late now", mine.filter((x) => Lead.isOpen(x) && Lead.isLeaf(s, x) && Lead.dueOf(s, x) && Lead.dueOf(s, x) < day()).slice(0, 40).map((x) => `${plain(x.title)} (due ${Lead.dueOf(s, x)})`)); }
  put("Wins logged", data.wins.filter((x) => inside(x.date)).map((x) => `${x.date} ${x.text}`));
  put("Work evidence dated in the period", data.evidence.filter((e) => inside(e.date)).map((e) => `${e.date} ${e.what} [${e.status}, ${e.basis}]`));
  put("Big moments that happened", data.moments.filter((m) => m.state === "done" && inside(m.date || m.doneAt)).map((m) => `${m.date || m.doneAt} ${m.what}: got what they wanted: ${m.debrief.result}`));
  const planned = data.days.filter((d) => inside(d.id));
  put("Days planned, with priorities done", planned.map((d) => `${d.id} ${d.items.filter((x) => x.done).length} of ${d.items.length}${d.note ? ` (${d.note})` : ""}`));
  put("Presentations rehearsed", data.decks.flatMap((d) => deckTries(d).filter((x) => inside(x.date)).map((x) => `${x.date} ${d.title}`)));
  put("Job applications that moved", data.jobs.filter((j) => inside(j.moved)).map((j) => `${j.moved} ${j.role}: ${j.stage}`));
  return lines.join("\n");
}

/* Everything the person told their coach. It goes into every map, plan, chat and piece of advice. */
function profile() {
  const about = data.about, read = plain(about.firstRead) ? Object.values(about.firstRead).filter(Boolean).join(" ") : "";
  return [...FIELDS.filter(([key]) => about[key]).map(([key, name]) => `- ${name} [${key}]: ${about[key]}`),
    ...(STYLES[about.style] ? [`- How they like to be coached: ${STYLES[about.style][1]}`] : []),
    ...(Array.isArray(about.extra) ? about.extra : []).filter((ask) => ask.a).map((ask) => `- You asked: ${ask.q} They answered: ${ask.a}`),
    ...(read ? [`- Your first impression at setup, a guess to correct as you learn more: ${read}`] : [])].join("\n");
}
function notesForCoach(mode) {
  const lines = [`Today is ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} (${day()}).`];
  const list = (title, items) => lines.push(`\n${title}:`, ...(items.length ? items : ["(none yet)"]));
  const write = {
    about: () => lines.push("\nAbout them:", profile() || "(none yet)"),
    skills() {
      const focus = focusSkill();
      list("Focus skill now", focus ? [`- ${focus[1].name}`] : []);
      list("Practice scores out of 5 (the coach's estimate from written answers, not proof from work)", skillList().map(([key, s]) =>
        `- ${s.name} (${WEIGHT[weightOf(s)].toLowerCase()}, goal needs ${needOf(s)}): ${s.score ? `${s.score}, ${[s.date, SURE[s.sure], s.why, s.next && `next level: ${s.next}`].filter(Boolean).join("; ")}` : "not assessed yet"}. Work evidence: ${PROOF[proofOf(key)]}.${s.criterion ? ` Their target job asks: ${s.criterion}${s.agreed ? " (agreed with their leader)" : " (not agreed yet)"}.` : ""}`));
    },
    path: () => list("Training paths", Object.keys(data.paths).filter((key) => pathOf(key) && own(data.skills, key)).flatMap((key) => { const p = pathOf(key); return [`- ${data.skills[key].name}, level ${p.from} to ${p.to}:`, ...p.units.map((u, i) => `  ${i + 1}. ${u.title}${u.doneAt ? `, done ${u.doneAt}` : ""}${u.note ? ` (${u.note})` : ""}`)]; })),
    steps() {
      if (leadOn() && lead.own?.s.ready) { lines.push(leadNotes()); if (openSteps().length) list("Open steps from earlier, not yet among the tasks", openSteps().slice(0, 30).map((s) => `- [${s.id}] ${s.text}${s.when ? `, when: ${s.when}` : ""}${s.due ? `, due ${s.due}` : ""}`)); return; }
      list("Open steps", openSteps().slice(0, 30).map((s) => `- [${s.id}] ${s.text}${s.when ? `, when: ${s.when}` : ""}${s.due ? `, due ${s.due}` : ""}`));
      list("Latest steps done", data.steps.filter((s) => s.done).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 10).map((s) => `- ${s.text}${s.doneAt ? ` (${s.doneAt})` : ""}`));
    },
    wins: () => list("Wins they logged themselves", data.wins.slice(0, 25).map((x) => `- ${x.date}: ${x.text}`)),
    records() {
      for (const [name, title] of [["milestones", "Milestones"], ["evidence", "Work evidence"], ["handovers", "Work handed over to others"]]) {
        list(title, data[name].filter((r) => inWork(name, r) !== "closed").slice(0, 25).map((r) => `- ${JSON.stringify(Object.fromEntries(RECORDS[name].fields.map(([key]) => [key, key === "skill" ? own(data.skills, r.skill || "")?.name : r[key]]).filter(([, v]) => v)))}`));
      }
    },
    days: () => lines.push(dayNotes(chat && chat.mode === mode ? chat : null)), decks: () => lines.push(deckNotes(chat && chat.mode === mode ? chat : null)),
    moments: () => lines.push(momentNotes(chat && chat.mode === mode ? chat : null)),
    jobs: () => list("Jobs they are going for", data.jobs.slice(0, 20).map((j) => `- ${j.role}${j.company ? `, ${j.company}` : ""}: ${j.stage} since ${j.moved}, ${j.fit} fit${j.deadline ? `, closes ${j.deadline}` : ""}. ${j.why || ""}`)),
    advice: () => list("Latest advice, not to be repeated", ["daily", "weekly", "monthly"].map((k) => data.advice.find((a) => a.kind === k)).filter(Boolean).map((a) => `--- ${a.kind}, ${a.date}: ${a.title}\n${string(a.body, 3000)}`)),
    week: () => lines.push("", record(7)), month: () => lines.push("", record(30)), half: () => lines.push("", record(183)),
    resume: () => lines.push("\nResume text:", data.resume.text.slice(0, RESUME_LIMIT)),
  };
  partsFor(mode).forEach((part) => write[part]());
  return lines.join("\n");
}
