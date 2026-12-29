"use strict";
/* Before the file leaves: what is really still open, the normal PowerPoint file or one inside the organisation's own
   template, and the questions the listeners may ask. */
/* Only what is worth stopping for. A source that is named but has no link isn't a fault. */
function openPoints(d) {
  const look = lookOf(d), list = slidesOf(d, stage.short), out = [], fromWeb = [], add = (i, text) => out.push({ at: i, text });
  list.forEach((slide, i) => {
    const gaps = slide.at < -1 ? [] : holesIn(slide); if (gaps.length) add(i, t("Still to fill in here: {list}", { list: gaps.join(", ") }));
    if (slide.at >= -1) { const sure = checkOf(d, slide.at < 0 ? coverOfTalk(d) : slide), { seen, odd, cross, stray } = sure, alone = odd.filter((x) => !cross.includes(x)); if (alone.length) add(i, t("I find no proof for: {list}", { list: alone.join(", ") })); if (cross.length) add(i, t("The source on this slide doesn't say this, another one does: {list}", { list: cross.join(", ") })); doubtsOf(sure).forEach((x) => add(i, t("{n} stands in the facts, but the slide says more or something else with it. The facts say: “{told}”", { n: x.shown, told: x.told }))); if (stray.length) add(i, t("I can't find this source in your words or in what I found: {list}", { list: stray.join("; ") })); if (slide.at >= 0 && slide.check?.some((x) => seen.includes(x))) fromWeb.push(i); }
    const sum = slide.kind === "share" ? slide.items.reduce((n, x) => n + x.value, 0) : 0; if (/%|percent/i.test(slide.unit || "") && sum && Math.abs(sum - 100) > 1.5) add(i, t("The parts add up to {n}, not to 100", { n: roundNumber(sum) }));
    if (slide.at > -2 && faultsOf(slide, look).length) add(i, t("There are too many words for the space, so some are very small or cut off"));
  });
  const asked = askedOdd(d); if (asked.length) add(list.findLastIndex((slide) => slide.at >= 0), t("Your answers to the questions hold figures without a proof: {list}", { list: asked.join(", ") }));
  if (fromWeb.length) out.push({ at: fromWeb[0], text: t("Figures from the web, on these slides: {list}. Open their sources once; the last slide and the notes name them.", { list: fromWeb.map((i) => i + 1).join(", ") }), done: () => changeSlides(d, d.slides.map((slide) => (slide.check?.length ? { ...slide, check: [] } : slide)), t("Saved")) });
  return out;
}
/* The names on a slide's source line, each with the page it was found on, if there is one. */
const sourcesOf = (slide, d) => (slide.from || "").split(/;\s+/).map((x) => x.trim()).filter(Boolean).map((name) => { const url = linkFor(name, d.found); return url ? `${name}, ${url}` : name; });
const fileName = (d, state = releaseOf(d)) => `${d.title.replace(/[^\p{L}\p{N} -]+/gu, "").trim().slice(0, 80) || "Presentation"}${stage.short ? " 5 min" : ""}${{ read: ` - ${t("to read")}`, meeting: ` - ${t("to discuss")}`, train: ` - ${t("to learn")}` }[editionOf(d)] || ""}${state === "checked" ? "" : ` - ${t(RELEASES[state][0]).toUpperCase()}`}.pptx`;
const outbox = { say: "", busy: false };
function fileSide(d) {
  const points = openPoints(d), lost = leftOut(d), out = [], state = el("p", "soft", outbox.say); state.id = "file-state"; state.setAttribute("role", "status");
  const first = el("section", "leaving"); first.append(el("h3", "", t("Before you take the file"))); out.push(editionBox(d), strangerBox(d), first);
  if (points.length) { const list = first.appendChild(el("ul", "open-points")); points.slice(0, 12).forEach(({ at, text, done }) => { const item = list.appendChild(el("li")); item.append(el("span", "", text), press(t("Go to slide {n}", { n: at + 1 }), () => { outbox.say = ""; stage.mode = "look"; stage.at = at; drawStage(); }, "link"), ...(done ? [press(t("I checked them"), done, "link")] : [])); }); first.append(el("p", "soft", t("You can take the file anyway and finish it in PowerPoint."))); }
  else first.append(el("p", "", t("I found nothing that is still open. Read every slide once yourself before others see it.")));
  if (lost.length) first.append(el("p", "", t("These figures of your old slides aren't on the new ones: {list}. Add those you need.", { list: lost.slice(0, 14).join(", ") })));
  const state0 = releaseOf(d), release = el("p", `release is-${state0}`); release.id = "release"; release.append(el("b", "", `${t(RELEASES[state0][0])}. `), t(RELEASES[state0][1]), ...(state0 === "checked" && gatesOf(d).some((x) => x.state === "look") ? [` ${t("Some points about the design or the length still need a look: see what I checked.")}`] : [])); first.append(gatesView(d), ledgerBox(d), release); const normal = press(t(RELEASES[state0][2]), getFile, "main"); normal.id = "file-save"; first.append(line(normal));
  const own = el("section", "leaving"), pick = el("input"); pick.type = "file"; pick.id = "host-file"; pick.accept = ".pptx,.potx"; pick.hidden = true; pick.setAttribute("aria-label", t("Choose a PowerPoint file"));
  const choose = press(t("Put the slides into our template"), () => pick.click()); choose.id = "host-pick";
  pick.onchange = async () => {
    const file = pick.files[0]; pick.value = ""; if (!file || outbox.busy) return; outbox.busy = true; choose.disabled = true; normal.disabled = true; state.textContent = t("Putting the slides into {file}", { file: file.name });
    try { const out = { ...goingOut(d), smart: false, zoom: false }, { file: made, host } = await deckInto(out, file, stage.short), proof = await proveFile(made, out, stage.short, host); if (proof.faults.length) { console.warn("The finished file differs:", proof.faults); throw { say: t("I opened the finished file again, and it wasn't the same as your slides. So I didn't save it. Try another template file, or take the normal PowerPoint file.") }; } const saved = await saveFile(fileName(d), made); outbox.say = saved ? [t("Done. Your slides stand on the layouts of {file}, with its cover, headings and footer.", { file: file.name }), host.examples && t("Its {n} example slides are left out.", { n: host.examples }), proofText(proof), t("If a line crosses a heading, make the heading shorter.")].filter(Boolean).join(" ") : ""; }
    catch (error) { outbox.say = error?.say || t("I couldn't put the slides into this file. Try another template file, or take the normal PowerPoint file."); }
    outbox.busy = false; if (stage.id === d.id && stage.mode === "file") drawStage(); else toast(outbox.say);
  };
  own.append(el("h3", "", t("In your organisation's own template")), el("p", "", t("Choose the PowerPoint template your organisation uses (.potx or .pptx). The slides take its cover, headings, footer, letters and colours, and stay editable.")), el("p", "soft", t("The file is read on this device. It is not sent anywhere and not kept.")), line(choose), pick, state); out.push(own, pdfSide(d), handoverSide(d));
  return out;
}

/* ---- Tough questions ---- */
/* What the people in the room may ask, and an honest answer from the facts. They go into the notes of the last slide. */
const askedNotes = (d) => (d.asked?.length ? [t("Questions that may come"), ...d.asked.map((x) => `${x.role}: ${x.q}\n${x.a}`)].join("\n\n") : "");
async function findQuestions(d, signal) {
  const known = evidenceOf(d).own.plus(evidenceOf(d).all);
  return askJson(`A person gives this talk soon. Think of the questions that the listeners will really ask, so that nobody is caught out.

${deckForClaude(d)}
The slides: ${JSON.stringify(d.slides.map(({ icon, icons, photo, alt, cue, main, check, ...slide }, i) => ({ slide: i + 1, ...slide })))}

- Choose three roles that sit in such a room, from who listens; else somebody who guards the money, somebody who guards against risk, and somebody who has to make it work every day. By role, never by name.
- 5 or 6 questions, the hardest first. Each is about a certain claim, figure or gap on these slides, said as a busy leader would say it, in one sentence. Not "What are the risks?", but the one risk that this talk leaves open.
- The answer: what they can say out loud, two or three short sentences, the point first. Only from their words, the notes and the public facts; no new figure, no promise, no guess. If the facts don't hold the answer, "open" is true, and the answer says honestly what is known, what is not, and how they will find out.
${FAIR}
${languageRule()}
Reply with only JSON: {"questions":[{"role":"under 5 words","q":"...","a":"...","slide":3,"open":false}]}`, (answer) => {
    const list = (Array.isArray(answer?.questions) ? answer.questions : []).filter((x) => plain(x) && string(x.role) && string(x.q) && string(x.a)).slice(0, 6).map((x) => ({ role: string(x.role, 60), q: string(x.q, 300), a: string(x.a, 700), slide: between(x.slide, 1, d.slides.length) ? x.slide : 0, open: x.open === true || figures(x.a).some((f) => !known.has(f)) })); return list.length >= 3 ? list : null;
  }, { modelTier: "complex", cache: false, ...(signal && { signal }) });
}
let asking = false;
function askedBox(d) {
  const box = el("details"), state = el("p", "soft"), list = el("ul", "asked"); box.id = "deck-asked"; state.setAttribute("role", "status"); box.append(el("summary", "", t("Questions that may come")));
  box.open = stage.asked === true; box.ontoggle = () => { stage.asked = box.open; };
  (d.asked || []).forEach((x) => { const item = list.appendChild(el("li")); item.append(el("b", "", x.q), el("p", "soft", x.role), el("p", "", x.a)); if (x.open) item.append(el("p", "late", t("Your facts don't answer this fully. Find out before the talk."))); });
  box.append(el("p", "soft", d.asked?.length ? t("These stand in the notes of your last slide too.") : t("I think like the people in the room and prepare honest answers from your facts.")), ...(d.asked?.length ? [list] : []));
  const go = press(d.asked?.length ? t("Find them again") : t("Which questions will come?"), async () => {
    if (asking) return; if (!sample) return toast(t("Open this page in Claude while signed in to do this.")); asking = true; go.disabled = true; state.textContent = t("Working"); const before = d.asked || null;
    try { const asked = await findQuestions(d), done = await changeDeck(d, { asked }); if (done && before) toast(t("New questions found."), () => changeDeck(d, { asked: before })); } catch (error) { state.textContent = error?.code === "invalid_json" ? t("That didn't come back complete. Please try again.") : why(error); } finally { asking = false; go.disabled = false; }
  }); box.append(line(go), state); return box;
}
