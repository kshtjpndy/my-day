"use strict";
/* One subject, many talks: a version for other listeners, another goal or another length. It starts from the same research,
   so the facts stay the same; the story is planned again, not cut down. And short texts from the finished slides. */

/* ---- The research back from its text ---- */
/* Reads what foundText (maker.js) wrote. What doesn't fit the form is left out, never guessed. */
function foundFrom(text) {
  if (!string(text)) return null; const found = { what: "", facts: [], cases: [], open: [] }; let head = "";
  const sides = Object.fromEntries(Object.entries(SIDES).map(([id, [name]]) => [name, id]));
  for (const row of provenOnly(text).split("\n")) {
    if (row.startsWith("WHAT IT IS: ")) { found.what = row.slice(12); continue; } if (!row.startsWith("- ")) { head = row.trim(); continue; }
    if (head === "STILL OPEN") { found.open.push(row.slice(2)); continue; }
    const at = row.lastIndexOf(" ("), ends = at > 0 && row.endsWith(")"), notes = ends ? row.slice(at + 2, -1).split("; ") : [], url = notes.find((x) => /^https:\/\//.test(x)) || "", maker = notes.includes("the maker's own claim"), source = notes.filter((x) => x !== url && x !== "the maker's own claim" && x !== t("source not named")).join("; "), body = row.slice(2, ends ? at : undefined);
    if (head === "REAL CASES") { const cut = body.indexOf(": "), [story, teaches = ""] = body.slice(cut + 2).split(" It shows: "); if (cut > 0) found.cases.push({ name: body.slice(0, cut), story, teaches, maker, source, url }); }
    else found.facts.push({ text: body, maker, source, url, ...(sides[head] && { part: sides[head] }) });
  }
  return foundSize(found) ? found : null;
}

/* ---- A version for others ---- */
const version = { id: "", who: "", goal: "", minutes: 0, use: "" };
function startVersion(d, wish) {
  if (making || maker.stop) return toast(t("I am still working on your slides. Wait until they are ready.")); const plan = planOf(d), fresh = freshMaker(), goal = wish.goal === "story" ? "" : wish.goal || plan?.goal || "", minutes = wish.minutes || fitMinutes(d.minutes || Number(String(d.facts || "").match(/^Time: (\d+)/m)?.[1]));
  closeStage(); maker = { ...fresh, goal, aim: wish.goal === "story" ? "story" : GOALS[goal]?.asks ? "decide" : "explain", audience: wish.who || plan?.who || "", use: wish.use || "", timed: minutes > 0, minutes: minutes || 10, words: "", about: d.about || "", mayWeb: Boolean(d.about || d.found), /* a talk made without a search stays private */ base: foundFrom(d.found), moment: d.moment || "",
    from: { title: d.title, idea: d.idea || "", lines: d.lines }, brief: { ...fresh.brief, topic: saidIn(d, "topic") || d.about || d.title, who: wish.who && wish.who !== plan?.who ? "" : saidIn(d, "who"), want: wish.goal && wish.goal !== plan?.goal ? "" : saidIn(d, "want"), real: saidIn(d, "real"), facts: [saidIn(d, "facts"), saidLater(d)].filter(Boolean).join("\n") } };
  openMaker(); maker.words = webWords(); return askStyle();
}
function versionsBox(d) {
  if (!sample) return []; const plan = planOf(d); if (version.id !== d.id) Object.assign(version, { id: d.id, who: "", goal: "", minutes: 0, use: "" });
  const box = el("details"), form = el("form", "wish"), state = el("p", "late"), now = t("As it is now"); box.id = "deck-versions"; state.setAttribute("role", "status");
  form.append(pickList("version-audience", t("Who is it for?"), audienceNames().filter(([id]) => id !== plan?.who), version.who, plan ? t("As now: {name}", { name: t(AUDIENCES[plan.who].name) }) : now, (value) => { version.who = value; }), pickList("version-goal", t("What should it achieve?"), [...goalNames().filter(([id]) => id !== plan?.goal), ...(d.aim === "story" ? [] : [["story", t("Tell a story")]])], version.goal, plan ? t("As now: {name}", { name: t(GOALS[plan.goal].name) }) : now, (value) => { version.goal = value; }),
    pickList("version-minutes", t("How long?"), MINUTES.map((n) => [String(n), lengthName(n)]), version.minutes ? String(version.minutes) : "", d.minutes ? t("As now: {name}", { name: lengthText(d.minutes) }) : now, (value) => { version.minutes = Number(value) || 0; }), pickList("version-use", t("How will it be used?"), Object.entries(USES).map(([id, x]) => [id, t(x.name)]), version.use, t("Choose for me"), (value) => { version.use = value; }), state, line(el("button", "", t("Make this version"))));
  form.onsubmit = (event) => { event.preventDefault(); if (!version.who && !version.goal && !version.minutes && !version.use) { state.textContent = t("Choose at least one thing that should be different."); return; } startVersion(d, { ...version }); };
  box.append(el("summary", "", t("Make a version for others")), el("p", "soft", d.found ? t("I plan the story again for them, from the same facts, and search only for what is missing. This presentation stays as it is.") : t("I plan the story again for them. This presentation stays as it is.")), form, ...textsPart(d)); box.open = stage.versions === true; box.ontoggle = () => { stage.versions = box.open; }; return [box];
}

/* ---- Short texts from the finished slides ---- */
const TEXTS = {
  pitch: [w("60 seconds to say"), "what somebody can say in 60 seconds without slides, in a lift or at the start of a meeting: 120 to 145 words, spoken language, short sentences. Begin with what matters to these listeners, end with what you want from them or what they should remember", 160],
  page: [w("One page to read"), "one page that somebody reads instead of the talk: the conclusion first in two sentences, then three to five short paragraphs, each with a heading of a few words on a line of its own, then what happens next. 250 to 380 words. Name the source of each outside figure in brackets", 420],
  mail: [w("Email with the main points"), "an email that goes out with the slides: a first line \"Subject: ...\", the main point in the first sentence, at most three short points, and one clear next step. 90 to 140 words. No name in the greeting or at the end", 170],
};
const textAsk = (d, id) => `Write a short text from a finished presentation: ${TEXTS[id][1]}.

${deckForClaude(d)}
The slides: ${JSON.stringify(d.slides.map(({ icon, icons, photo, alt, cue, main, check, ...slide }, i) => ({ slide: i + 1, ...slide })))}

- It says the same as the slides: no new figure, fact or promise, and nothing sounds more certain than there. What is expected stays expected.
- Plain text without marks for bold or headings.
${FAIR}
${languageRule()}
Reply with only JSON: {"text":"..."}`;
let writing = "";
function textsPart(d) {
  const out = [el("h3", "", t("Or a short text"))], state = el("p", "soft"), row = line(); state.id = "texts-state"; state.setAttribute("role", "status");
  for (const [id, [name, , most]] of Object.entries(TEXTS)) { const button = press(t(name), async () => {
    if (writing) return; writing = id; button.disabled = true; state.textContent = t("Working"); const known = knownFigures(`${factsFor(d)}\n${withoutLinks(provenOnly(d.found))}\n${JSON.stringify(d.slides.map(bareSlide))}`);
    try { const text = await askJson(textAsk(d, id), (answer) => { const text = string(answer?.text, id === "page" ? 4900 : 2900); return text && text.split(/\s+/).length <= most * 1.3 ? text : null; }, { modelTier: "complex", cache: false }); known.add(60); const odd = [...new Set(figures(text).filter((x) => !known.has(x)).map((x) => x.shown))]; await changeDeck(d, { texts: { pitch: null, page: null, mail: null, ...(d.texts || {}), [id]: text } }); if (odd.length) toast(t("Check these figures, they aren't from you or a source: {list}", { list: odd.join(", ") })); }
    catch (error) { state.textContent = error?.code === "invalid_json" ? t("That didn't come back complete. Please try again.") : why(error); } finally { writing = ""; button.disabled = false; }
  }, ""); button.dataset.text = id; row.append(button); }
  out.push(row, state);
  for (const [id, [name]] of Object.entries(TEXTS)) if (d.texts?.[id]) { const card = el("div", "card short-text"); card.append(el("h4", "", t(name))); d.texts[id].split(/\n+/).forEach((x) => card.append(el("p", "", x))); card.append(line(press(t("Copy"), () => navigator.clipboard.writeText(d.texts[id]).then(() => toast(t("Copied.")), () => toast(t("Copying isn't allowed here. Mark the text and copy it yourself.")))), press(t("Remove"), () => changeDeck(d, { texts: { ...d.texts, [id]: null } }), "link"))); out.push(card); }
  return out;
}

/* ---- Wishes to tap ---- */
const WISHES = [w("Use simpler words"), w("Make it more convincing"), w("Only five slides"), w("Give stronger business reasons"), w("More drawings, less text"), w("A better opening"), w("More for top leaders"), w("More technical detail")];
function wishBox(add) { const box = el("div", "wishes"), row = el("div", "row picks"); box.append(el("p", "soft", t("Or tap a wish")), row); for (const name of WISHES) { const button = press(t(name), () => { add(`${t(name)}.`); button.disabled = true; }); row.append(button); } return box; }
