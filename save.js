"use strict";
/* Claude can only suggest what to save. The app checks each suggestion, shows it, and saves it when the person says so.
   Every suggestion has a fixed id, so saving twice never makes a second copy. */
const MARK = "@@SAVE@@";
const MAY_SAVE = { // what each kind of chat may suggest
  assess: ["assessment", "wins"], train: ["session", "steps", "wins"], speak: ["practice", "steps"], rehearse: ["practice", "steps"], fit: ["job", "steps"],
  open: ["about", "steps", "done", "wins", "evidence", "milestones", "handovers", "moments"],
  day: ["day", "steps", "done"], close: ["close", "done", "wins", "evidence", "steps"], deck: ["deck", "steps"], pitch: ["tip", "steps"],
  spot: ["moments", "steps"], ready: ["moment", "steps"], dry: ["practice", "panel", "steps"], after: ["debrief", "moment", "evidence", "steps", "wins"],
};
const visible = (text) => {
  const at = text.indexOf(MARK);
  if (at >= 0) return text.slice(0, at).trimEnd();
  return text.replace(/\n?@{1,2}(S(A(V(E(@?)?)?)?)?)?$/, ""); // the marker, half written
};
function readSave(text) {
  const at = text.indexOf(MARK);
  if (at < 0) return null;
  try {
    const raw = text.slice(at + MARK.length);
    const found = safe(JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)));
    return plain(found) ? found : { broken: true };
  } catch { return { broken: true }; }
}

/* ---- Finding the person's own words in the chat ---- */
const holds = (said, words) => said === words || (words.length >= 12 && ` ${said} `.includes(` ${words} `)) || (words.length >= 12 && !/ /.test(words) && said.includes(words));
/* The turn that contains this quote, after a given turn. The first turn only starts the chat, so it is never an answer. */
function turnWith(quote, from, after = 0) {
  const words = bare(string(quote, 600));
  return words ? from.turns.findIndex((turn, i) => i > after && turn.role === "user" && holds(bare(turn.text), words)) : -1;
}
/* The question an answer belongs to. The coach numbers its questions 1, 2, 3. It may go back to one, but never skip one. */
const askedOf = (from) => from.turns.filter((turn) => turn.role === "assistant");
const questionNow = (from) => askedOf(from).length ? askedOf(from).findLast((turn) => turn.question)?.question || 1 : 0;
const nextQuestion = (asked, from) => Number.isInteger(asked) && asked >= 1 && asked <= Math.min(3, Math.max(0, ...askedOf(from).map((turn) => turn.question || 1)) + 1) ? asked : undefined;
const LEAST = 40; // letters in an answer, below which there is nothing to judge
/* A score needs an answer to each of the three questions, a level for each and words quoted from that same answer.
   The app works the score out: the highest level that at least two of the three answers reach.
   Gives null when the save is wrong, or { thin: [n] } with the questions that were not really answered. */
function readAssessment(value, from) {
  if (!plain(value) || !Array.isArray(value.answers) || value.answers.length !== 3) return null;
  if (!value.answers.every((answer, i) => plain(answer) && answer.question === i + 1 && typeof answer.answered === "boolean")) return null;
  const said = value.answers.map(({ question }) => from.turns.filter((turn, i) => i && turn.role === "user" && turn.question === question).map((turn) => bare(turn.text)));
  if (said.some((texts) => !texts.length)) return null;
  const thin = [1, 2, 3].filter((n) => !value.answers[n - 1].answered || said[n - 1].join(" ").length < LEAST);
  if (thin.length) return { thin };
  const levels = [], quotes = [];
  for (const [i, answer] of value.answers.entries()) {
    const words = bare(string(answer.quote, 600));
    if (!Number.isInteger(answer.level) || answer.level < 1 || answer.level > 5 || !words || !said[i].some((text) => holds(text, words))) return null;
    levels.push(answer.level); quotes.push(string(answer.quote, 300));
  }
  const short = said.some((texts) => texts.join(" ").length < 120);
  return { levels, quotes, score: [...levels].sort()[1], sure: short ? "low" : SURE[value.sure] ? value.sure : "low", why: string(value.why, 300), next: string(value.next, 300) };
}
const CHECKS = { point: w("Main point first"), value: w("Value"), tradeoff: w("Trade-off or risk"), ask: w("Clear ask") };
function readPractice(value, from) {
  if (!plain(value) || !string(value.scenario)) return null;
  const first = turnWith(value.first, from), second = turnWith(value.second, from, first);
  if (first < 0 || second < 0) return null;
  const attempt = ({ text, speech }) => ({ text: string(text, 4000), ...(speech?.pace && { speech }) });
  const checks = {};
  for (const key of Object.keys(CHECKS)) {
    const pair = plain(value.checks) ? own(value.checks, key) : null;
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((v) => typeof v === "boolean")) return null;
    checks[key] = pair;
  }
  return { scenario: string(value.scenario, 300), first: attempt(from.turns[first]), second: attempt(from.turns[second]), checks, next: string(value.next, 300) };
}

/* ---- From Claude's reply to suggestions on screen ---- */
const PROBLEM = {
  levels: w("The levels of this skill have changed since these questions. Please take the assessment again."),
  broken: w("Your coach tried to save something, but it didn't come through properly. Nothing was saved. Ask it to try again."),
  assessment: w("No score was saved. A score needs your own words from all three answers. Ask your coach to finish the assessment."),
  session: w("This session wasn't saved. It needs your first try and your second try. Carry on, or start it again under Growth."),
  practice: w("This practice wasn't saved. It needs your first try and your second try, in your own words."),
};
function suggest(text, from) {
  const found = readSave(text);
  if (!found) return {};
  if (found.broken) return { note: t(PROBLEM.broken) };
  const may = MAY_SAVE[from.mode] || MAY_SAVE.open;
  const items = [], notes = [];
  const add = (type, title, value, detail = "") => items.push({ type, title, detail, value, on: true });
  const many = (key, max) => (may.includes(key) && Array.isArray(found[key]) ? found[key].slice(0, max) : []);

  if (may.includes("assessment") && found.assessment) {
    const skill = own(data.skills, from.skill), result = skill && readAssessment(found.assessment, from);
    const rubric = skill && fingerprint(skill.levels || ANY_LEVELS);
    if (!result) notes.push(t(PROBLEM.assessment));
    else if (result.thin) notes.push(t("No score yet: there isn't enough of an answer to judge. Still open: question {n}. Answer now in your own words, or come back later.", { n: result.thin.join(", ") }));
    else if (from.rubric !== rubric) notes.push(t(PROBLEM.levels));
    else add("score", t("{skill}: practice level {score} of 5", { skill: skill.name, score: result.score }), { ...result, rubric },
      t("Your three answers showed levels {levels}. Two of them must reach a level for it to count.", { levels: result.levels.join(", ") }));
  }
  if (may.includes("session") && found.session) {
    const path = pathOf(from.skill), unit = path?.units[from.unit];
    const done = found.session.result === "done";
    const tries = from.turns.filter((turn, i) => i && turn.role === "user").length;
    if (!plain(found.session) || !["done", "again"].includes(found.session.result) || path?.at !== from.path || !unit || unit.doneAt || (done && tries < 2)) notes.push(t(PROBLEM.session));
    else add("session", done ? t("Session {n} finished: {title}", { n: from.unit + 1, title: unit.title }) : t("Try session {n} again", { n: from.unit + 1 }), { done, note: string(found.session.note, 300) }, string(found.session.note, 300));
  }
  if (may.includes("practice") && found.practice) {
    const practice = readPractice(found.practice, from);
    if (!practice) notes.push(t(PROBLEM.practice));
    else add("practice", t("Speaking practice: {scenario}", { scenario: practice.scenario }), practice, t("Keeps both tries exactly as you gave them."));
  }
  for (const value of many("moments", 2)) {
    const moment = readMoment(value, true);
    if (moment && !data.moments.some((m) => m.state === "open" && bare(m.what) === bare(moment.what))) add("moments", t("Big moment: {what}", { what: moment.what }), moment, [moment.date ? whenText(moment) : "", moment.want && t("You want: {want}", { want: moment.want })].filter(Boolean).join(". "));
  }
  if (may.includes("moment") && found.moment && momentOf(from)) {
    const moment = readMoment(found.moment), plan = moment?.plan;
    if (moment) add("moment", plan ? t("Your cue card") : t("New day or details for this moment"), moment, plan ? [`${t("Say first")}: ${plan.open}`, `${t("Your ask")}: ${plan.ask}`].join("\n") : [moment.date && nice(moment.date), moment.want].filter(Boolean).join(". "));
    else notes.push(t(PROBLEM.broken));
  }
  if (may.includes("panel") && found.panel && from.unit === 1 && momentOf(from)) {
    const panel = readPanel(found.panel, from);
    if (!panel) notes.push(t("The look back at your answers wasn't saved: it didn't match what you said. Ask your coach to sum up once more.")); else add("panel", t("Your answers to the leaders"), panel, [panelSum(panel), ...panel.answers.map((a) => `${t(LEADER_ROLES[a.who][0])}: ${a.q} ${t(HOLDS[a.mark])}`)].join("\n"));
  }
  if (may.includes("debrief") && found.debrief && momentOf(from)) {
    const debrief = readDebrief(found.debrief);
    if (debrief) add("debrief", t("How it went: {result}", { result: t(RESULTS[debrief.result]) }), debrief, [debrief.went, debrief.learned && t("Learned: {what}", { what: debrief.learned })].filter(Boolean).join(" "));
    else notes.push(t(PROBLEM.broken));
  }
  if (may.includes("day") && found.day) {
    const plan = readDay(found.day);
    if (plan) add("day", t("Plan for {date}", { date: nice(from.day, longDay) }), plan, [dayLines(plan), plan.guard && t("If the day gets away from you: {what}", { what: plan.guard })].filter(Boolean).join("\n"));
    else notes.push(t(PROBLEM.broken));
  }
  if (may.includes("close") && found.close) {
    const d = dayOf(from.day), end = readClose(found.close, d);
    if (end) add("close", t("Close the day"), end, [end.ticks.length && t("Done: {list}", { list: end.ticks.map((n) => d.items[n - 1].text).join("; ") }), end.note, end.next && t("First move tomorrow: {what}", { what: end.next })].filter(Boolean).join("\n"));
    else notes.push(t(PROBLEM.broken));
  }
  if (may.includes("deck") && found.deck) {
    const deck = readDeck(found.deck);
    if (deck) add("deck", t("The story: {title}", { title: deck.title }), deck, [...deck.lines.map((text, i) => `${i + 1}. ${text}`), ...storyExtras(deck)].join("\n"));
    else notes.push(t(PROBLEM.broken));
  }
  if (may.includes("tip") && string(found.tip) && deckOf(from)) add("tip", t("Keep in mind: {tip}", { tip: string(found.tip, 400) }), { text: string(found.tip, 400) });
  if (may.includes("job") && plain(found.job) && string(found.job.role) && from.job) {
    const job = readJob(found.job, from);
    add("job", `${jobTitle(job)}: ${t(FITS[job.fit])}`, job, job.advert ? t("Kept with the advert that starts: {start}", { start: `${job.advert.slice(0, 80)}…` }) : t("No advert text is kept with it."));
  }
  if (may.includes("about") && plain(found.about)) for (const [key, name] of FIELDS) {
    const value = string(own(found.about, key));
    if (value && value !== data.about[key]) add("about", `${t(name)}: ${value}`, { key, value }, data.about[key] ? t("Now: {old}", { old: data.about[key] }) : "");
  }
  for (const step of many("steps", 15)) if (plain(step) && string(step.text)) {
    const due = isDay(step.due) ? step.due : null;
    add("step", string(step.text, 300), { text: string(step.text, 300), due, when: string(step.when, 200) }, [step.when && t("When: {when}", { when: string(step.when, 200) }), dueText(due)].filter(Boolean).join(". "));
  }
  for (const id of many("done", 20)) {
    const step = data.steps.find((s) => s.id === id && !s.done);
    if (step) add("done", t("Tick off: {step}", { step: step.text }), { id });
    const task = leadOn() && own(lead.own.s.state.items, String(id)); if (task && Lead.isOpen(task)) add("done", t("Tick off: {step}", { step: task.title }), { id });
  }
  for (const win of many("wins", 10)) if (string(win)) add("win", string(win, 400), { text: string(win, 400) }, t("Win"));
  for (const name of ["evidence", "milestones", "handovers"]) for (const value of many(name, 8)) {
    const record = readRecord(name, value);
    if (record) add(name, record.what, record, recordLine(name, record));
  }
  return { items, note: notes.join(" ") };
}

/* ---- Showing and saving them ---- */
function drawItems(turn, from) {
  const box = el("div", "save");
  if (turn.kept) { box.append(el("p", "saved", turn.kept)); return box; }
  box.append(el("strong", "", turn.items.some((item) => item.type === "deck") ? t("Happy with the story?") : t("Save to your notes?")));
  turn.items.forEach((item) => {
    const label = box.appendChild(el("label", "check"));
    const tick = label.appendChild(el("input"));
    tick.type = "checkbox"; tick.checked = item.on;
    tick.onchange = () => { item.on = tick.checked; };
    const words = label.appendChild(el("span", "", item.title));
    if (item.detail) words.append(el("span", "soft", item.detail));
  });
  const row = box.appendChild(el("div", "row"));
  const deck = !making && turn.items.some((item) => item.type === "deck"), yes = row.appendChild(el("button", "main", deck ? t("Make the slides") : t("Save"))), only = deck && row.appendChild(el("button", "", t("Only save the story"))), no = row.appendChild(el("button", "link", t("Don't save")));
  const save = async (slides) => {
    const lock = (on) => [yes, only, no].forEach((button) => { if (button) button.disabled = on; });
    lock(true);
    const problem = await keep(turn, from);
    if (problem) { toast(problem); lock(false); return; }
    box.replaceWith(drawItems(turn, from));
    if (slides && from.finished) slidesNow(from);
  };
  yes.onclick = () => save(deck); if (only) only.onclick = () => save(false);
  no.onclick = () => { turn.kept = t("Not saved."); box.replaceWith(drawItems(turn, from)); chatChanged(from); };
  return box;
}
/* Saves the ticked suggestions. Returns what went wrong, or "" when everything is saved. */
async function keep(turn, from) {
  const picked = turn.items.filter((item) => item.on);
  for (const item of picked) {
    if (!Object.hasOwn(SAVE, item.type) || !plain(item.value)) return t(PROBLEM.broken);
    const result = await SAVE[item.type](item.value, `${turn.key}-${turn.items.indexOf(item)}`, from);
    if (result !== true) return typeof result === "string" ? result : t("Some of this didn't save. Tap Save again: nothing is saved twice.");
  }
  const types = picked.map((item) => item.type);
  if (types.includes("score")) from.scored = true;
  if (["session", "practice", "panel", "moment", "debrief", "day", "close", "deck"].some((type) => types.includes(type)) || (from.mode === "spot" && types.includes("moments"))) from.finished = true;
  turn.kept = picked.length ? t("Saved: {list}", { list: picked.map((item) => item.title).join("; ") }) : t("Not saved.");
  chatChanged(from);
  return "";
}
/* A new note under a fixed id. If it is already there, an earlier try saved it. */
const once = (name, id, body) => (data[name].some((item) => item.id === id) ? true : write(() => db.doc(`${name}/${id}`).set(body)));
const SAVE = {
  day: (plan, id, from) => keepDay(plan, from.day),
  close: (end, id, from) => { const d = dayOf(from.day); return d ? endDay(end, d) : false; },
  deck: (story, id, from) => keepDeck(story, id, from),
  tip: ({ text }, id, from) => { const d = deckOf(from), tries = d ? deckTries(d) : []; return Boolean(d) && changeDeck(d, { tries: tries.length ? tries.map((x, i) => (i === tries.length - 1 ? { ...x, next: text } : x)) : [{ id, date: day(), level: 0, next: text }] }); },
  about: ({ key, value }) => write(() => merge("coach/about", { [key]: value, ...goalMark(key) }, data.hasAbout)),
  step: ({ text, due, when = "" }, id) => leadOn() ? leadKeepOne({ op: "addItem", title: text, due: due || "", next: when }, id) : once("steps", id, { text, due, when, done: false, doneAt: null, at: Date.now() }),
  done: ({ id }, key) => leadOn() && !data.steps.some((x) => x.id === id) ? leadKeepOne({ op: "finish", id }, key) : endStep(id, true),
  win: ({ text }, id) => once("wins", id, { text, date: day(), at: Date.now() }),
  job: (job, id, from) => keepJob(job, from.job),
  evidence: (record, id) => once("evidence", id, { ...record, at: Date.now() }),
  milestones: (record, id) => once("milestones", id, { ...record, at: Date.now() }),
  handovers: (record, id) => once("handovers", id, { ...record, at: Date.now() }),
  async practice(practice, id, from) {
    if (!(await once("sessions", id, { skill: "", name: t("Speaking"), title: practice.scenario, date: day(), at: Date.now(), practice }))) return false;
    const moment = momentOf(from);
    return !moment || changeMoment(moment, { tries: [...triesOf(moment).filter((x) => x.id !== id), { id, date: day(), stage: from.unit === 1 ? 1 : 0, next: practice.next }].slice(-20) });
  },
  panel: (panel, id, from) => (momentOf(from) ? keepPanel(panel, id, momentOf(from)) : t("This moment is no longer in your notes.")),
  moments: (moment, id) => once("moments", id, { ...moment, state: "open", at: Date.now() }),
  moment: (patch, id, from) => (momentOf(from) ? changeMoment(momentOf(from), { ...patch, ...(patch.date && { rest: null }) }) : t("This moment is no longer in your notes.")),
  debrief: (debrief, id, from) => (momentOf(from) ? changeMoment(momentOf(from), { state: "done", debrief, doneAt: day(), ...(!momentOf(from).date && { date: day() }) }) : t("This moment is no longer in your notes.")),
  async score(result, id, from) {
    const skill = own(data.skills, from.skill);
    if (!skill) return t("This skill is no longer on your map.");
    if (result.rubric !== fingerprint(skill.levels || ANY_LEVELS)) return t(PROBLEM.levels);
    const { score, sure, why, next, levels, quotes, rubric } = result;
    const history = (skill.history || []).filter((h) => h.id !== id);
    const patch = { [from.skill]: { score, sure, why, next, quotes, rubric, date: day(), history: [...history, { id, date: day(), score, levels, rubric }].slice(-200) } };
    const path = own(data.paths, from.skill);
    if (!(await write(() => merge("coach/skills", patch, data.hasSkills)))) return false;
    if (path && (path.from !== score || path.rubric !== rubric || unitOf(path) < 0)) return write(() => db.doc(`paths/${from.skill}`).delete()); // the next path starts from the new level
    return true;
  },
  async session({ done, note }, id, from) {
    const path = pathOf(from.skill), unit = path?.units[from.unit];
    if (!unit || path.at !== from.path) return t("Your training plan has changed since this session, so it can't be ticked off.");
    if (done && !(await once("sessions", id, { skill: from.skill, name: data.skills[from.skill].name, title: unit.title, date: day(), at: Date.now() }))) return false;
    const units = structuredClone(path.units);
    units[from.unit] = { ...units[from.unit], doneAt: done ? day() : null, note };
    return write(() => db.doc(`paths/${from.skill}`).update({ units }));
  },
};
