"use strict";
/* Changing one slide with a tap: up to three finished suggestions to look at, each with what is new and what is gone. Nothing changes before
   the person takes one, and every change can be taken back. What the person protected stays, whatever Claude sends. */
const ACTIONS = {
  simpler: [w("Simpler"), "Say the same so that somebody new to the topic gets it at once: fewer words, everyday words, one thought."],
  visual: [w("More visual"), "Show the thought instead of telling it: a drawing, a chart from known figures, or a diagram, with as few words as possible."],
  example: [w("Explain with an example"), "Make it concrete with one example: first a real one from the public facts with its source, else one from their own words, else a plainly imagined one with \"invented\": true and without figures."],
  compare: [w("Compare"), "Set two or three things side by side that this slide speaks of, or before and now, so that the difference is seen at once. Only with what the facts say about each side."],
  data: [w("Show the data"), "Show the known figures of this slide or topic as the chart that proves the headline. Only figures that stand in their words or in the public facts, with their source."],
  boss: [w("For the leaders"), "Make it ready for people who decide in one minute: the answer first, what it brings, what it needs, the one figure that counts if it is known."],
  reader: [w("For people who read it alone"), "Everything needed to understand it stands on the slide in short full sentences: what it is, how to read it, why it matters."],
  risks: [w("Show the risks"), "Say openly what could go wrong or isn't proven at this point, and what is done about it. Only risks that the facts or their words support; an open point is said as open."],
  fit: [w("Tidy the layout"), "Keep the words nearly as they are. Choose the design, the lengths and the balance so that it is calm, readable and not crowded."],
};
/* ---- What the person protected ---- */
const PROTECT = { words: w("The words"), data: w("The figures"), look: w("The design") };
const saidOn = (slide) => leavesOf(slide).filter(({ way, value }) => typeof value === "string" && !Object.hasOwn(EXPLAIN, way[0]) && !["sum", "unit"].includes(way[0]) && value).map((x) => x.value.trim());
/* Every figure with what it belongs to: its name, its line, its sign and its unit. Then "North 20, South 80" can't quietly become "North 80, South 20". */
const countsOn = (slide) => {
  const { read, limit, talk, quiz, reply, notes, ...own } = slide, names = (way) => { const out = []; let spot = own; for (const key of way.slice(0, -1)) { spot = spot?.[key]; if (plain(spot)) out.push(spot.name || spot.label || ""); } const last = way.at(-1); if (way.at(-2) === "values") out.push(own.labels?.[last] || ""); else if (typeof last === "string" && way.length > 1 && last !== "value") out.push(last); return out.filter(Boolean).join(" > "); };
  const all = leavesOf(own).filter(({ way }) => !["from", "sum", "unit"].includes(way[0])).map(({ way, value }) => { const text = String(value), list = typeof value === "number" ? [value] : allFigures(text).map((f) => `${f.sign}${f.kind}${f.cur}${f.scaled}`).concat(text.match(/\d+(?:[.,:]\d+)*/g) || []); return list.length ? `${names(way)}: ${list.join(" ")}` : ""; }).filter(Boolean); // small ones too: whoever protects figures means all of them
  return [...all, `unit: ${own.unit || ""}`, `from: ${own.from || ""}`, `sum: ${own.sum || ""}`];
};
function broken(old, made) {
  const keep = old?.keep || [], same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]); // in the same order: words in another order say something else
  return keep.filter((what) => (what === "words" ? !same(saidOn(old), saidOn(made)) : what === "data" ? !same(countsOn(old), countsOn(made)) : old.kind !== made.kind || (old.ground || "") !== (made.ground || "") || (old.photo || "") !== (made.photo || "")));
}
const keepRules = (slide) => (slide?.keep?.length ? `\nThe person protected this and it must stay exactly as it is: ${slide.keep.map((x) => ({ words: "every word on the slide, in the same order, and its source", data: "every figure with its name, sign, unit, order and source", look: `the design "${slide.kind}"` })[x]).join(", ")}. The app refuses anything else.\n` : "");
/* What goes on with a slide when Claude writes it again: its place, its protection, whether it is in the short version. */
const carried = (old) => ({ main: Boolean(old?.main), ...(old?.extra && { extra: true }), ...(old?.tap && { tap: true }), ...(old?.keep?.length && { keep: old.keep }) });
/* ---- What is new, what is gone ---- */
function changesOf(old, made) {
  const [a, b] = [saidOn(old), saidOn(made)], rows = [], cut = (x) => (x.length > 90 ? `${x.slice(0, 87)}...` : x), kindName = (x) => t(KIND_NAMES[x.kind] || "Slide"), [f, g] = [figuresOn(old), figuresOn(made)].map((list) => [...new Set(list.map((x) => (x.kind === "%" ? `${x.shown}%` : x.shown)))]);
  if (old.kind !== made.kind) rows.push(t("Design: {old} becomes {new}", { old: kindName(old), new: kindName(made) })); if (old.title !== made.title) rows.push(t("Headline: {new}", { new: made.title }));
  const gone = f.filter((x) => !g.includes(x)), fresh = g.filter((x) => !f.includes(x)); if (gone.length) rows.push(t("Figures no longer on it: {list}", { list: gone.join(", ") })); if (fresh.length) rows.push(t("Figures new on it: {list}", { list: fresh.join(", ") }));
  const lost = a.filter((x) => x !== old.title && !b.includes(x)), added = b.filter((x) => x !== made.title && !a.includes(x)); if (added.length) rows.push(t("New words: {list}", { list: added.slice(0, 3).map(cut).join(" / ") + (added.length > 3 ? " ..." : "") })); if (lost.length) rows.push(t("Words that go: {list}", { list: lost.slice(0, 3).map(cut).join(" / ") + (lost.length > 3 ? " ..." : "") }));
  return rows.length ? rows : [t("Only small things change.")];
}
const KIND_NAMES = { chain: w("Steps with their owners"), dialog: w("A conversation"), cases: w("Cases and what follows"), shift: w("What changes, line by line"), measures: w("Benefits and how to see them"), summary: w("Summary"), number: w("One figure"), kpis: w("Figures"), report: w("Report"), bars: w("Columns"), trend: w("Lines"), stack: w("Stacked columns"), area: w("Areas"), spread: w("From lowest to highest"), scatter: w("Points"), share: w("Parts of a whole"), bridge: w("Steps of a change"), compare: w("Two sides"), points: w("Points"), cards: w("Cards"), options: w("Options"), matrix: w("Two directions"), risks: w("Risks"), heat: w("Map of risks"), path: w("Way"), roadmap: w("Plan in time"), cycle: w("Cycle"), funnel: w("Funnel"), pyramid: w("Pyramid"), tree: w("Tree"), crowd: w("Share of people"), quote: w("Quote"), idea: w("One sentence"), ask: w("Request"), picture: w("Picture"), scenes: w("Scenes"), like: w("Like something known"), layers: w("Layers"), flow: w("Handovers"), journey: w("Journey"), status: w("Status"), target: w("Goals"), change: w("Before and now"), functions: w("Functions"), gains: w("Problem and gain"), decision: w("Questions that lead to an answer"), capabilities: w("Map of abilities"), exercise: w("Exercise") };
/* ---- Three suggestions for one wish ---- */
async function askChoices(d, slide, id) {
  const now = d.slides[slide.at], before = checkOf(d, now), look = lookOf(d), { check, main, ground, ...words } = bareSlide(now), whole = editionOf(d);
  return askJson(`Change one slide of a talk in the way the person asks, so that they can choose between finished versions. The app draws them.

${deckForClaude(d)}
The headlines of all slides: ${d.slides.map((x, i) => `${i + 1}. ${x.title}`).join(" ")}
The slide, number ${slide.at + 1}: ${JSON.stringify(words)}
What they want: ${ACTIONS[id][1]}
${keepRules(now)}
- Make up to three versions that differ from each other in how they do it, the best first. One good version is better than three weak ones.
- The slide keeps its own thought in the talk. No new facts and no new figures beyond their words and the public facts.
- If it can't be done honestly with what is known, such as a chart without figures, reply with only {"none":"why, in one plain sentence to the person, and what they could tell you"}.
The designs, each with its own parts:
${kindList(Object.keys(DESIGNS))}
${signList()}
Rules:
- "title" is a full sentence with a claim, under 12 words. It may stay as it is.
${slideRules(d)}
${languageRule()}
Reply with only JSON: {"slides":[{"kind":"...","title":"...", ...the parts of that design..., "notes":"...","cue":"..."}]}`, (reply) => {
    if (string(reply?.none) && !Array.isArray(reply.slides)) return { none: string(reply.none, 300) }; const out = [];
    for (const one of Array.isArray(reply?.slides) ? reply.slides.slice(0, 3) : []) {
      const made = plain(one) && readSlide({ ...one, notes: one.notes || now.notes, cue: one.cue || now.cue, part: now.part, ground: now.ground, photo: one.kind === now.kind ? now.photo : "", alt: one.kind === now.kind ? now.alt : "" }); if (!made || made.cuts || faultsOf(made, look).length) continue;
      const sure = checkOf(d, made); if (newlyOpen(sure, before).length || sure.stray.some((x) => !before.stray.includes(x)) || broken(now, made).length) continue; // nothing out of nowhere, nothing protected
      if (out.some((x) => JSON.stringify(saidOn(x)) === JSON.stringify(saidOn(made)) && x.kind === made.kind)) continue; const seen = toLookAt(d, now); out.push({ ...made, ...carried(now), check: toLookAt(d, made).filter((x) => (check || []).includes(x) || !seen.includes(x)) });
    }
    return out.length ? { slides: out } : null;
  }, { modelTier: "complex", cache: false });
}
/* After a change the words for readers no longer fit; they are written again where the chosen way needs them. */
async function explainAgain(id) {
  const d = data.decks.find((x) => x.id === id); if (!d?.slides || !sample || edition.busy || editionOf(d) === "live" || !unexplained(d).length) return;
  try { const slides = await withTexts(d, d.slides), now = data.decks.find((x) => x.id === id); if (now && JSON.stringify(now.slides) === JSON.stringify(d.slides)) await changeDeck(now, { slides }); if (stage.id === id) drawStageIfOpen(); } catch { /* the panel says which slides lack them */ }
}
function smartBox(d, slide) {
  const box = el("section"), key = ideaKey(d, slide), mine = ideas.key === key, picks = el("div", "picks"), state = el("p", "soft", mine ? ideas.wishSay || "" : ""); box.id = "smart"; state.setAttribute("role", "status");
  Object.entries(ACTIONS).forEach(([id, [name]]) => { const button = press(t(name), async () => {
    if (ideas.busy) return; if (!sample) return toast(t("Open this page in Claude while signed in to do this.")); Object.assign(ideas, { key, busy: true, slides: null, choices: null, say: "", wishSay: t("Making up to three suggestions") }); drawStage();
    try { const made = await askChoices(d, slide, id); Object.assign(ideas, { choices: made.slides || null, wishSay: made.none || "" }); } catch (error) { ideas.wishSay = error?.code === "invalid_json" ? (d.slides[slide.at].keep?.length ? t("I found nothing that keeps what you protected. Take the protection off, or ask for something else.") : t("I found no better way that keeps your facts. Tell me what should be different.")) : why(error); }
    ideas.busy = false; if (stage.id === d.id) { drawStage(); $("smart")?.scrollIntoView({ block: "nearest" }); }
  }, "quiet"); button.dataset.act = id; button.disabled = ideas.busy; picks.append(button); });
  box.append(el("h3", "", t("Change it with one tap")), picks, state);
  if (mine && ideas.choices) { const list = el("div", "choices"); ideas.choices.forEach((one, i) => { const card = el("article", "card"), rows = el("ul", "soft"); changesOf(d.slides[slide.at], one).forEach((x) => rows.append(el("li", "", x))); const take = press(t("Take this one"), async () => { const id = d.id; Object.assign(ideas, { choices: null, key: "", wishSay: "" }); if (await changeSlide(d, slide.at, one)) explainAgain(id); }, "main"), frame = el("div", "mini"); frame.append(drawSlide({ ...one, lead: slide.lead }, lookOf(d))); frame.inert = true; card.append(el("h4", "", t("Suggestion {n}", { n: i + 1 })), frame, rows, line(take)); list.append(card); });
    box.append(el("p", "soft", t("Above is your slide as it is now. Below is what it would look like.")), list, line(press(t("Keep my slide as it is"), () => { Object.assign(ideas, { choices: null, wishSay: "" }); drawStage(); }, "link"))); }
  return box;
}
function protectBox(d, slide) {
  const box = el("fieldset"), now = d.slides[slide.at], keep = now.keep || []; box.id = "protect"; box.append(el("legend", "", t("Protect it when Claude changes slides")));
  Object.entries(PROTECT).forEach(([id, name]) => { const label = el("label", "check"), tick = label.appendChild(el("input")); tick.type = "checkbox"; tick.name = id; tick.checked = keep.includes(id); tick.onchange = () => { const list = Object.keys(PROTECT).filter((x) => (x === id ? tick.checked : keep.includes(x))); changeSlides(d, d.slides.map((x, i) => (i === slide.at ? { ...x, keep: list.length ? list : null } : x)), t("Saved")); }; label.append(t(name)); box.append(label); });
  return box;
}

/* ---- Taking changes back, one after the other ---- */
const pastOf = {}; // what the slides were before, for each talk, until the page is closed
function keepPast(d, old = { slides: d.slides, edition: d.edition || null, marks: d.marks || null }) { const list = (pastOf[d.id] ||= []); list.push(old); if (list.length > 20) list.shift(); }
async function takeBack(d) { const last = pastOf[d.id]?.pop(); if (last && await changeDeck(d, last)) { ideas.key = ""; stage.at = Math.min(stage.at, slidesOf({ ...d, slides: last.slides }).length - 1); document.activeElement?.blur(); drawStage(); toast(t("Taken back.")); } }
const backPart = (d) => (pastOf[d.id]?.length ? [press(t("Take back the last change"), () => takeBack(d), "link")] : []);
