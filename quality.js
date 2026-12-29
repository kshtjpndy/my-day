"use strict";
/* How good is it, and may it go out? Three things that are never mixed up:
   the marks are the opinion of a reviewer in the role of the listeners; the checks are measured by the app; and the file
   is opened again after it was made. What the app can't know stands there as "look at it yourself". */

/* ---- The marks ---- */
const GOOD_ENOUGH = 90, MARK_WHO = "You sit among the listeners of this talk. You didn't make it, and nobody told you how it came about.";
const totalOf = (list) => Math.round(list.reduce((sum, x) => sum + (x.mark / 5) * RUBRIC[x.id][1], 0));
/* Where the app measured a fault, no reviewer can give the full mark. */
const capFor = (slides, found) => ({ look: found.some((x) => x.length) ? 3 : 5, true: slides.some((slide) => slide.kind !== "main" && holesIn(slide).length) ? 4 : 5 });
async function finalLook(d, slides, found, signal, pictures = []) {
  const cap = capFor(slides, found);
  return askJson(`${MARK_WHO} Give it marks, strictly and with reasons.

${deckForClaude(d)}
The slides as they are now${pictures.length ? ", in the pictures and here in words" : ""}: ${JSON.stringify(slides.map((slide, i) => ({ slide: i + 1, ...bareSlide(slide) })))}
What the app measured: ${JSON.stringify(found.map((list, i) => ({ slide: i + 1, faults: list })).filter((x) => x.faults.length))}

Marks from 1 to 5: 5 = nothing I would change, 4 = good with a small weakness, 3 = usable, 2 = weak, 1 = fails. A 5 is rare and needs a reason too.
${Object.entries(RUBRIC).map(([id, [, , ask]]) => `- "${id}": ${ask}`).join("\n")}
- "why": the one thing on these slides that decided this mark, with the slide's number, under 16 words. No general words.
- "worst": at most three slides where one change would help these listeners most, with that change. Only if it is worth it; none is a fine answer. Don't ask for facts that nobody has.
${languageRule()}
Reply with only JSON: {"marks":[{"id":"aim","mark":4,"why":"..."}],"worst":[{"slide":3,"problem":"one sentence","fix":"what exactly to change, in one or two sentences"}]}`, (answer) => {
    const list = Object.keys(RUBRIC).map((id) => { const one = (Array.isArray(answer?.marks) ? answer.marks : []).find((x) => plain(x) && x.id === id); return one && between(one.mark, 1, 5) ? { id, mark: Math.min(Math.round(one.mark), cap[id] || 5), why: string(one.why, 200) } : null; }).filter(Boolean);
    if (list.length !== Object.keys(RUBRIC).length) return null; // half a set of marks would give a wrong sum
    return { marks: { total: totalOf(list), after: 0, list }, worst: (Array.isArray(answer.worst) ? answer.worst : []).filter((x) => plain(x) && between(x.slide, 1, slides.length) && string(x.problem)).slice(0, 3) };
  }, { log: ["check", t("I give the whole talk marks, like a strict judge."), (x) => ({ text: t("Marks for the whole: {n} of 100.", { n: x.marks.total }), more: x.marks.list.map((y) => `${t(RUBRIC[y.id][0])}: ${y.mark}/5. ${y.why}`) })], modelTier: "complex", cache: false, signal, ...(pictures.length && { images: pictures }) }).catch((error) => { if (["cancelled", "not_granted", "session_expired"].includes(error?.code)) throw error; return null; }); // the slides are good without marks too
}
function marksBox(d) {
  if (!d.marks?.list?.length) return []; const box = el("details"), list = el("ul", "checked"); box.id = "deck-marks";
  [...d.marks.list].filter((x) => RUBRIC[x.id]).sort((a, b) => a.mark - b.mark).forEach((x) => { const item = el("li"); item.append(el("b", "", `${t(RUBRIC[x.id][0])}: ${t("{n} of 5", { n: x.mark })}`)); if (x.why) item.append(el("br"), x.why); list.append(item); });
  box.append(el("summary", "", t("How good I think it is: {n} of 100", { n: d.marks.total })), el("p", "soft", t("This is my own opinion in the role of your listeners, not a measurement. The weakest point stands first.")), ...(d.marks.after ? [el("p", "soft", d.marks.after === 1 ? t("I repaired 1 slide after these marks and didn't mark it again.") : t("I repaired {n} slides after these marks and didn't mark them again.", { n: d.marks.after }))] : []), list);
  box.open = stage.marks === true; box.ontoggle = () => { stage.marks = box.open; }; return [box];
}

/* ---- The checks before it goes out: measured, or said openly that they can't be ---- */
/* About 130 words are spoken in a minute. */
const spokenMinutes = (d) => (d.slides || []).reduce((n, slide) => n + String(slide.notes || "").split(/\s+/).filter(Boolean).length, 0) / 130;
/* "ok" was measured and is fine, "look" needs a look, "you" can only be judged by the person. */
function gatesOf(d) {
  const list = slidesOf(d, stage.short), look = lookOf(d), own = list.filter((slide) => slide.at >= 0), checks = new Map(list.filter((slide) => slide.at >= -1).map((slide) => [slide, checkOf(d, slide.at < 0 ? coverOfTalk(d) : slide)])), odd = [...checks].filter(([, x]) => x.odd.length).map(([slide]) => slide), unsure = [...checks].filter(([, x]) => x.unsure.length).map(([slide]) => slide), imagined = [...checks].filter(([, x]) => x.imagined.length).map(([slide]) => slide), stray = [...checks].filter(([, x]) => x.stray.length).map(([slide]) => slide), tight = list.filter((slide) => slide.at > -2 && faultsOf(slide, look).length), holes = list.filter((slide) => slide.at >= -1 && holesIn(slide).length);
  const shares = own.filter((slide) => slide.kind === "share" && /%|percent/i.test(slide.unit || "") && Math.abs(slide.items.reduce((n, x) => n + x.value, 0) - 100) > 1.5), contact = list.filter((slide) => /[\w.+-]+@[\w-]+\.\w{2,}|(?:\+|\b00)\d[\d ()-]{8,}\d/.test(JSON.stringify(slide))), asked = askedOdd(d), said = spokenMinutes(d), aim = isLong(d) ? lastsOfDeck(d).talk : d.minutes || 0;
  const twins = own.filter((slide, i) => { const twin = twinOf(own, i); return twin >= 0 && twin < i; });
  const row = (ok, good, bad) => ({ state: ok ? "ok" : "look", text: ok ? good : bad }), on = (slides) => slides.map((slide) => list.indexOf(slide) + 1).join(", ");
  return [
    { ...row(!odd.length, t("Every figure stands in your words or in the source named on its slide."), t("Figures without a proof, or under the wrong source, on slides: {list}", { list: on(odd) })), hard: true },
    ...(unsure.length ? [{ ...row(false, "", t("Figures that say more than their proof, or something else, on slides: {list}", { list: on(unsure) })), hard: true }] : []),
    ...(imagined.length ? [{ state: "you", text: t("Imagined figures to practise on stand on slides: {list}. The slides say so. Never quote them as facts.", { list: on(imagined) }) }] : []),
    { ...row(!stray.length, t("Every source named on a slide stands in what I found or in your words."), t("A source that I can't find anywhere is named on slides: {list}", { list: on(stray) })), hard: true },
    ...(asked.length ? [{ ...row(false, "", t("Your answers to the questions hold figures without a proof: {list}", { list: asked.join(", ") })), hard: true }] : []),
    ...(own.some((slide) => ["bars", "trend", "stack", "area", "spread", "share", "report", "bridge", "target", "change", "funnel"].includes(slide.kind)) ? [row(!shares.length, t("The charts add up, and their bars begin at zero."), t("Parts that don't add up to 100, on slides: {list}", { list: on(shares) }))] : []),
    row(!tight.length, t("Nothing is cut off or too small, as far as I can measure it here."), t("Too many words for the space, on slides: {list}", { list: on(tight) })),
    ...(editionOf(d) === "read" ? [{ ...row(!unexplained(d).length, t("Every slide has its explanation for people who read it alone."), t("Slides without an explanation for readers: {list}", { list: on(own.filter((x) => unexplained(d).includes(x.at))) })), hard: true }, { ...row(!onlyInNotes(d).length, t("No figure stands only in your notes."), t("Figures that stand only in your notes, so readers won't see them: {list}", { list: onlyInNotes(d).map((x) => `${x.list.join(", ")} (${t("Slide {n}", { n: list.findIndex((y) => y.at === x.at) + 1 })})`).join("; ") })), hard: true }] : []),
    ...briefingGates(d, own, look, row, on),
    ...(wishesLeft(d).length ? [row(false, "", t("I don't find these wishes from your prompt on the slides: {list}", { list: wishesLeft(d).map((x) => `“${string(x.text, 100)}”`).join(", ") }))] : []),
    row(!twins.length, t("No two slides say the same."), t("These slides say the same as another one: {list}", { list: on(twins) })),
    { ...row(!holes.length, t("No gap is left open."), t("Something is still to fill in, on slides: {list}", { list: on(holes) })), gap: true },
    { ...row(!contact.length, t("No email address or phone number stands on a slide."), t("An email address or phone number stands on slides: {list}", { list: on(contact) })), hard: true },
    ...(aim && said >= 1 && !stage.short ? [row(said <= aim * 1.25 && said >= aim * 0.45, t("Your notes take about {n} minutes to say.", { n: Math.max(1, Math.round(said)) }), t("Your notes take about {n} minutes to say, and you planned {aim}.", { n: Math.max(1, Math.round(said)), aim }))] : []),
    { state: "you", text: t("Is everything on it allowed to be seen by these people? Only you can know that.") },
    { state: "you", text: t("How it looks in your PowerPoint. I can't open PowerPoint here.") },
  ];
}
function gatesView(d) {
  const all = gatesOf(d), box = el("details"), list = el("ul", "gates"), bad = all.filter((x) => x.state === "look").length, names = { ok: t("Checked"), look: t("Look at it"), you: t("Check it yourself") }; box.id = "deck-gates";
  for (const one of all) { const item = el("li", `is-${one.state}`); item.append(el("b", "", `${names[one.state]}: `), one.text); list.append(item); }
  box.append(el("summary", "", bad ? t("What I checked: {n} need a look", { n: bad }) : t("What I checked, and what only you can")), list); box.open = stage.gates ?? bad > 0; box.ontoggle = () => { stage.gates = box.open; }; return box;
}
