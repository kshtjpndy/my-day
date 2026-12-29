"use strict";
/* Big moments: a real meeting, talk, interview or conversation that matters for the goal.
   We prepare it, rehearse it aloud, rehearse it against pushback, and look back afterwards.
   While one needs work, it takes the place of the skill training among the next steps. */
const RESULTS = { yes: w("I got what I wanted"), partly: w("I got part of it"), no: w("Not this time"), unknown: w("Too early to say") };
const STOPS = [["prepare", w("Arrange your thoughts")], ["rehearse", w("Say it in 60 seconds")], ["push", w("Answer hard questions")], ["today", w("The big moment")], ["after", w("Look back")]];
const SOON = 21; // days before a moment from which it leads

const daysTo = (date) => Math.round((new Date(`${date}T12:00:00Z`) - new Date(`${day()}T12:00:00Z`)) / 864e5);
const triesOf = (m) => (Array.isArray(m.tries) ? m.tries : []);
/* What a moment needs next, or "ready" when there is nothing to do before the day. */
function stageOf(m) {
  if (m.date && m.date < day()) return "after";
  if (m.date === day()) return "today";
  if (!m.plan) return "prepare";
  if (!triesOf(m).length) return "rehearse";
  return triesOf(m).some((x) => x.stage === 1) ? "ready" : "push";
}
const openMoments = () => (privHidden() ? [] : data.moments).filter((m) => m.state === "open").sort((a, b) => (a.date || "9").localeCompare(b.date || "9") || a.at - b.at);
/* The moment that leads now. What has passed comes first, because memories fade. "Not now" rests it until tomorrow. */
function leading() {
  const found = openMoments().filter((m) => !(m.rest >= day()) && stageOf(m) !== "ready" && (!m.date || daysTo(m.date) <= SOON));
  const urgent = { after: 0, today: 1 };
  return found.sort((a, b) => (urgent[stageOf(a)] ?? 2) - (urgent[stageOf(b)] ?? 2))[0] || null;
}
function whenText(m) {
  if (!m.date) return t("No day yet");
  const n = daysTo(m.date), date = nice(m.date, { weekday: "long", day: "numeric", month: "long" });
  return n < 0 ? date : n === 0 ? t("Today") : n === 1 ? t("Tomorrow, {date}", { date }) : t("{date}, in {n} days", { date, n });
}

/* ---- As the next step ---- */
const changeMoment = (m, patch) => write(() => db.doc(`moments/${m.id}`).update(patch));
/* The next move for a moment, or an offer to find one when real work is going on and none is planned. */
function momentMove() {
  const m = leading();
  if (!m) {
    const asked = data.about.noMoment;
    if (data.moments.length || !openSteps().length || Object.keys(data.paths).length || data.sessions.length || (isDay(asked) && asked > shift(-14))) return null;
    return { title: t("What's your next big moment?"), text: t("A meeting, a talk, an interview or a hard conversation that could move your goal. We prepare it, rehearse it out loud and look back afterwards."), button: t("Help me find one"), run: findMoment,
      second: [t("Not now"), () => keepAbout({ noMoment: day() }).then(drawToday)] };
  }
  const rest = [t("Not now"), () => changeMoment(m, { rest: day() })], where = whenText(m), run = () => openRoom(m, { prepare: "sort", rehearse: "say", push: "panel", after: "after" }[stageOf(m)]);
  return {
    prepare: { title: t("Prepare: {what}", { what: m.what }), text: t("{when}. Say what is on your mind, in any order. I turn it into your main point, your reasons and what you ask for.", { when: where }), button: t("Arrange my thoughts"), run, second: rest },
    rehearse: { title: t("Rehearse: {what}", { what: m.what }), text: t("{when}. Say it in 60 seconds, hear one change, say it again. About five minutes.", { when: where }), button: t("Say it in 60 seconds"), run, second: rest },
    push: { title: t("Now the hard questions: {what}", { what: m.what }), text: t("{when}. Made-up leaders ask and cut in, so the real talk feels easier.", { when: where }), button: t("Answer hard questions"), run, second: rest },
    today: { title: t("Today: {what}", { what: m.what }), text: t("Read your cue card, say your opening once out loud, then go. Come back when it's done."), button: m.plan ? t("Show my card") : t("Arrange my thoughts"), run: () => openRoom(m, m.plan ? "none" : "sort"), second: [t("It's done"), () => openRoom(m, "after")] },
    after: { title: t("How did it go? {what}", { what: m.what }), text: t("Two minutes while it's fresh: what happened, who promised what and what comes next."), button: t("Look back"), run, second: [t("It didn't happen"), () => openMoment(m)] },
  }[stageOf(m)];
}
/* The stops of a moment, for the line on Today. */
function momentStretch(m) {
  const at = STOPS.findIndex(([id]) => id === stageOf(m));
  const done = { prepare: Boolean(m.plan), rehearse: triesOf(m).length > 0, push: triesOf(m).some((x) => x.stage === 1) };
  return { name: t("Your next big moment"), stops: STOPS.map(([id, name], i) => ({ name: t(name), state: i === at ? "now" : i < at && done[id] !== false ? "past" : "later" })) };
}
function momentGreeting(m) {
  return { today: t("Today is the day. Main point first, then your ask."), after: t("I've been wondering how it went. Tell me."), prepare: t("Something real is coming up. Let's make it count."),
    rehearse: t("You have your card. Now say it out loud."), push: t("Good. Now let me make it hard for you.") }[stageOf(m)];
}

/* ---- The list on Today ---- */
function cueCard(m) {
  const box = el("div", "cue"), plan = m.plan, last = triesOf(m).at(-1);
  const part = (name, ...nodes) => box.append(el("h4", "", name), ...nodes);
  part(t("Say first"), el("p", "say", plan.open));
  if (plan.points?.length) { const list = el("ul"); plan.points.forEach((point) => list.appendChild(el("li", "", point))); part(t("Your points"), list); }
  part(t("Your ask"), el("p", "say", plan.ask));
  if (plan.pushback?.length) part(t("If they push back"), ...plan.pushback.map(({ q, a }) => { const p = el("p"); p.append(el("b", "", q), el("br"), a); return p; }));
  if (last?.next) part(t("Keep in mind"), el("p", "", last.next));
  if (plan.note && !m.date) { const copy = el("button", "link", t("Copy the message")); copy.type = "button"; copy.onclick = () => navigator.clipboard.writeText(plan.note).then(() => toast(t("Copied.")), () => toast(t("Copying isn't allowed here. Mark the text and copy it."))); part(t("Ask for the time"), el("p", "lead-text", plan.note), copy); }
  return box;
}
function momentItem(m) {
  const stage = stageOf(m), card = el("article", "card moment");
  card.id = `moment-${m.id}`;
  card.append(el("h3", "", m.what), el("p", "soft", [whenText(m), m.who].filter(Boolean).join(". ")));
  if (m.want) card.append(el("p", "", t("You want: {want}", { want: m.want })));
  const row = card.appendChild(el("div", "row")), begun = Boolean(m.plan || triesOf(m).length), go = row.appendChild(el("button", stage === "after" ? "main" : "", stage === "after" ? t("Look back") : stage === "today" && m.plan ? t("Show my card") : begun ? t("Go on getting ready") : t("Get ready")));
  go.onclick = () => openRoom(m);
  const edit = row.appendChild(el("button", "link", t("Edit")));
  edit.setAttribute("aria-label", t("Edit: {name}", { name: m.what })); edit.onclick = () => openMoment(m);
  row.append(remove(`moments/${m.id}`, m, m.what));
  return card;
}
function pastMoment(m) {
  const li = el("li"), words = li.appendChild(el("div", "", m.what)), d = m.debrief;
  words.append(el("div", "soft", [m.date && nice(m.date), d && t(RESULTS[d.result])].filter(Boolean).join(". ")));
  if (d?.learned) words.append(el("div", "soft", t("Learned: {what}", { what: d.learned })));
  li.append(remove(`moments/${m.id}`, m, m.what));
  return li;
}
const cues = new Set(), momentsSeen = new Set(); // cards that are open; moments that were shown once
function drawMoments() {
  const open = openMoments(), past = data.moments.filter((m) => m.state === "done").sort((a, b) => (b.date || b.doneAt || "").localeCompare(a.date || a.doneAt || ""));
  $("moments").replaceChildren(...open.map(momentItem)); $("moments-name").textContent = open.length ? t("Big moments ({n})", { n: open.length }) : t("Big moments");
  if (open.some((m) => !momentsSeen.has(m.id))) { open.forEach((m) => momentsSeen.add(m.id)); $("moments-box").open = true; } // open while there is one; a fold the person closed stays closed
  $("moments-why").hidden = open.length > 0;
  $("moments-past").hidden = !past.length;
  $("moments-done").replaceChildren(...past.slice(0, 20).map(pastMoment));
}
const MOMENT_FIELDS = () => [["what", t("What is it?"), "text", { max: 160, hint: t("For example: 15 minutes with my department head") }], ["who", t("Who will be there? Roles, not names"), "text", { max: 600, hint: t("For example: head of the department, my own leader") }],
  ["want", t("What should be different afterwards?"), "long", { max: 600, rows: 2, hint: t("For example: they invite me to present to their team") }], ["date", t("Which day? Leave it empty if you don't know yet"), "day"]];
/* A new one or a change. more: words and the task it comes from. */
function openMoment(m = null, more = {}) {
  leadOpen(m ? t("Change it") : t("Which talk is it?"), (body) => {
    const again = (patch) => async () => { if (await changeMoment(m, patch)) { leadClose(true); drawRoom(true); } }, form = leadForm(MOMENT_FIELDS(), m || more, { go: m ? t("Save") : t("Get ready"), second: m && m.date && m.date < day() ? leadButton(t("It was called off"), again({ state: "off" }), "link") : null, run: async (v) => {
      const what = string(v.what, 160); if (!what) throw { say: w("Something is missing here."), field: "what" }; const now = { what, date: isDay(v.date) ? v.date : null, who: string(v.who, 600), want: string(v.want, 600) }, wrong = { say: w("That didn't save. Try again.") };
      if (m) { if (!(await changeMoment(m, { ...now, ...(now.date !== (m.date || null) && { rest: null }) }))) throw wrong; if (room1.id === m.id) room1.at = ""; return void setTimeout(() => { if (tab === "room") openRoom(roomNow()); }, 60); }
      const id = newId(); if (!(await write(() => db.doc(`moments/${id}`).set({ ...now, state: "open", at: Date.now(), ...(more.task && { task: more.task }) })))) throw wrong; const made = await momentCame(id); setTimeout(() => openRoom(made)); } }); form.id = "moment-form"; body.append(form);
  });
}
$("moment-add").onclick = () => openMoment();
$("moment-find").onclick = () => findMoment();

/* ---- The conversations ---- */
const aloud = (work) => { if (canHear() && canSpeak()) { mouth.wake(); listener.end(); mouth.stop(); talk.round++; talk.soon = true; } work(); };
function findMoment() {
  if (control) return show("coach");
  if (reopen((c) => c.mode === "spot" && !c.finished)) return;
  begin({ id: "spot", name: t("Find my next big moment") }); show("coach");
  send(t("Help me find my next big moment."));
}
const MOMENT_CHATS = { // step: [kind of chat, name, first message]
  prepare: ["ready", w("Prepare: {what}"), w("Help me prepare this: {what}.")], rehearse: ["dry", w("Rehearse: {what}"), w("Let me rehearse this: {what}.")],
  push: ["dry", w("Hard questions: {what}"), w("Ask me hard questions about this: {what}.")], after: ["after", w("Look back: {what}"), w("It's done: {what}. Let's look back.")],
};
function workOn(m, step = stageOf(m), who = roomPick) {
  if (control) return show("coach");
  const [mode, name, first] = MOMENT_CHATS[step] || MOMENT_CHATS.prepare, unit = step === "push" ? 1 : 0;
  if (reopen((c) => c.mode === mode && c.moment === m.id && (c.unit || 0) === unit && (!unit || leadersOf(c.panel).join() === who.join()) && !c.finished)) { if (talk.on) yourTurn(); return; }
  begin({ id: mode, name: t(name, { what: m.what }) });
  chat.moment = m.id; chat.unit = unit; if (unit) chat.panel = [...who];
  show("coach");
  send(t(first, { what: m.what }));
}
const MOMENT_MODES = ["spot", "ready", "dry", "after"];
const momentOf = (from) => data.moments.find((m) => m.id === from?.moment);
/* The moment of this chat, or all of them, for Claude. */
function momentNotes(from) {
  const tell = (m) => JSON.stringify({ id: m.id, what: m.what, date: m.date || "no day yet", state: m.state === "open" ? stageOf(m) : m.state, who: m.who, want: m.want, care: m.care, ...(m.plan && { plan: m.plan }), rehearsals: triesOf(m).map((x) => `${x.date}${x.stage ? ", with pushback" : ""}: ${x.next}`), debrief: m.debrief, ...panelNotes(m) });
  const mine = momentOf(from), others = data.moments.filter((m) => m !== mine && m.state !== "off").sort((a, b) => (b.date || "9").localeCompare(a.date || "9"));
  return `${mine ? `\nThe big moment this chat is about:\n${tell(mine)}\n` : ""}\nBig moments (real events they prepare for)${mine ? ", the others" : ""}:\n${others.slice(0, 8).map((m) => `- ${tell({ ...m, plan: null })}`).join("\n") || "(none yet)"}`;
}
const HONEST = "Do not flatter and do not agree just to be nice: if the plan is weak or the wish is vague, say so kindly and say why. Use only facts from them or their notes, and mark a hole like this: [number to check]. Roles, not names; no confidential figures or customer data.";
function momentRule(from) {
  const early = "If they ask to stop early, close kindly and save nothing.";
  if (from.mode === "spot") return `Find the one real event in the next few weeks that would move their goal most. Look first at their open steps, evidence, milestones, the people who decide and what holds them back. ${HONEST}
Lead: in your first message propose one event, with the reason in one sentence, and ask whether it is right and whether there is a day. It can be one that exists (a review, a presentation, an interview, a hard conversation) or one they can create, such as fifteen minutes with someone who decides about their next step but rarely sees their work. If you are wrong, ask what else is coming up. At most three questions, one at a time.
When they agree, say in one line what should be different afterwards, and suggest saving: {"moments":[{"what":"the event, under 10 words","date":"YYYY-MM-DD, or leave out when there is no day","who":"roles","want":"what these people do, decide or believe afterwards"}]}. Tell them the next stop is to prepare it.`;
  if (from.mode === "ready") return `Prepare one real event with them: the big moment in the notes. ${HONEST}
1. Ask only for what the notes don't say, one question at a time and at most four in all: who is there and what they care about or worry about; what these people should do, decide or believe afterwards; which piece of work or result carries it; the question they fear most. Challenge a vague wish: "more visibility" is not an outcome, "agrees that I present to the department head in February" is.
2. Then write their message, in words they would really say: an opening of at most two sentences with the main point first; two or three points, each with proof from their work; one clear ask; and the two or three hardest questions with short, honest answers. If the event has no day yet, also give the message that asks for the time, under 60 words, and suggest sending it as a step.
3. Ask what doesn't sound like them, and change it once if needed.
In the message where you give the plan, and again if it changes, suggest saving: {"moment":{"who":"roles","want":"...","care":"what the people there care about or worry about","date":"YYYY-MM-DD, only if they gave a new day","plan":{"open":"...","points":["...","..."],"ask":"...","pushback":[{"q":"their hard question","a":"the answer"}]}},"steps":[{"text":"...","due":"YYYY-MM-DD"}]}. If they are speaking with you, say only the opening and the ask out loud and tell them that the rest is on the cue card. ${early}`;
  if (from.mode === "dry" && from.unit === 1) return panelRule(from, early);
  if (from.mode === "dry") return `Rehearse the opening of the big moment in the notes. ${HONEST}
Set the scene in one line and ask them to say their opening, their points and their ask now, as if the people were in the room, in about 60 seconds. Don't read their plan to them: they have it on a card. After the first try, quote their words, name one thing that worked and the one change that matters most, and ask for a second try. Do not write it for them. Then compare the two tries plainly: what improved and what didn't.
Judge each try on four things only: main point first, value in money or customers, the trade-off or risk, and a clear ask.
${PRACTICE_SAVE} Here "next" is the one thing to keep in mind on the day, and steps are only for something they must still prepare. ${early}`;
  return `Look back at a real event: the big moment in the notes. ${HONEST}
One question at a time, at most five: what happened, compared with what they wanted; what they did that worked; what they would do differently; how the people reacted, in words or actions, not guesses; what was agreed, by whom and until when. Keep facts and impressions apart. If it went badly, stay steady: no false comfort and no blame; find what they can change and the next chance. Don't call it a success unless they got what they wanted. If it hasn't happened or was moved, ask for the new day and suggest only {"moment":{"date":"YYYY-MM-DD"}}.
Then sum it up in three short lines: the result, what they learned, the next move. In that last message suggest saving: {"debrief":{"result":"yes, partly, no or unknown: did they get what they wanted","went":"what happened, in one or two sentences","learned":"what to do again or differently, in one sentence","next":"the next move"},"evidence":[{"what":"the event and their part in it","skill":"skill name","status":"applied, or confirmed only if someone there gave them feedback","result":"what came of it","basis":"none or observed","date":"YYYY-MM-DD","who":"role of the person who gave feedback","feedback":"..."}],"steps":[{"text":"the next move","due":"YYYY-MM-DD"}]}. If they want to finish early, ask nothing more: sum up from what they have told you and suggest saving it. Only when they told you nothing about the event, save nothing.`;
}

/* ---- What Claude suggests about moments, checked ---- */
function readPlan(value) {
  if (!plain(value) || !string(value.open) || !string(value.ask)) return null;
  const lines = (list) => (Array.isArray(list) ? list : []);
  return { open: string(value.open, 800), points: lines(value.points).map((x) => string(x, 500)).filter(Boolean).slice(0, 4), ask: string(value.ask, 500),
    pushback: lines(value.pushback).filter((x) => plain(x) && string(x.q) && string(x.a)).slice(0, 4).map((x) => ({ q: string(x.q, 400), a: string(x.a, 800) })) };
}
/* A new moment, or changes to one. Returns null when there is nothing to keep. */
function readMoment(value, fresh) {
  if (!plain(value) || (fresh && !string(value.what))) return null;
  const found = { ...(fresh && { what: string(value.what, 160) }) };
  for (const key of ["who", "want", "care"]) if (string(value[key])) found[key] = string(value[key], 600);
  if (isDay(value.date)) found.date = value.date;
  const plan = readPlan(value.plan);
  if (plan) found.plan = plan;
  return Object.keys(found).length ? found : null;
}
function readDebrief(value) {
  if (!plain(value) || !Object.hasOwn(RESULTS, string(value.result)) || !string(value.went)) return null;
  return { result: string(value.result), went: string(value.went, 1000), learned: string(value.learned, 600), next: string(value.next, 600) };
}
