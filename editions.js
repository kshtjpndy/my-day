"use strict";
/* One talk, four ways to use it: to present, to read without the speaker, to talk about, to learn from. They differ in what stands on the
   slides, not only in a label: a reader gets the explanation on the slide and all headlines on one page, a round gets a question and room
   for its decision, a learner gets a question and an answer. The words for it are written once and checked like everything else. */
const EXPLAIN = { read: [w("What this shows"), 460], limit: [w("Worth knowing"), 200], talk: [w("To discuss"), 200], quiz: [w("Check yourself"), 200], reply: [w("Answer"), 260] };
const TO_WRITE = { live: ["read", "limit"], read: ["read", "limit"], meeting: ["read", "limit", "talk"], train: ["read", "limit", "quiz", "reply"] };
const MUST = { live: [], read: ["read"], meeting: ["talk"], train: ["quiz", "reply"] };
const editionOf = (d) => (Object.hasOwn(USES, d.edition || "") ? d.edition : Object.hasOwn(USES, planOf(d)?.use || "") ? d.plan.use : "live");
/* Slides that still lack the words this way of using it needs. */
const unexplained = (d, use = editionOf(d)) => (d.slides || []).map((slide, i) => (MUST[use].every((key) => string(slide[key])) ? -1 : i)).filter((i) => i >= 0);
/* What stands in the band at the foot of a slide: the name of each part and its words. An empty one is room to write. */
function bandOf(slide, use) {
  const means = slide.so && [t("What it means"), slide.so], worked = slide.sum ? t("How this is worked out: {sum}", { sum: slide.sum }) : "";
  if (use === "read" && slide.read) return [[t(EXPLAIN.read[0]), slide.read], means, (slide.limit || worked) && [t(EXPLAIN.limit[0]), [slide.limit, worked].filter(Boolean).join(" ")]].filter(Boolean);
  if (use === "meeting" && slide.talk) return [[t(EXPLAIN.talk[0]), slide.talk], means, [t("What we decide"), ""]].filter(Boolean);
  if (use === "train" && slide.quiz) return [[t(EXPLAIN.quiz[0]), slide.quiz], means].filter(Boolean);
  return null;
}
/* The band: as low as its words allow, never smaller than what can be read on paper. */
function bandPlan(band, width = 11.7) {
  const n = band.length, weight = band.map(([, words]) => Math.sqrt(Math.max(45, words ? words.length : 90))), all = weight.reduce((a, b) => a + b, 0), share = weight.map((x) => x / all), inner = width - 0.5 - (n - 1) * 0.35, cols = share.map((x) => x * inner);
  const high = (size) => Math.max(...band.map(([, words], i) => (words ? heightOf(words, size, false, cols[i]) : 0.75))); let size = 17; while (size > 12 && high(size) > 1.28) size--;
  return { cols, size, high: high(size) + 0.58 };
}
function drawBand(band, { look, x, y, width, box, text, line, tap = false }) {
  const { cols, size, high } = bandPlan(band, width); let left = x + 0.25; box(x, y, width, high, look.tint, "Explanation");
  band.forEach(([name, words], i) => { text(name, { x: left, y: y + 0.12, w: cols[i], h: 0.28, size: 14, min: 11, bold: true, color: look.accent }); if (words) text(words, { x: left, y: y + 0.42, w: cols[i], h: high - 0.5, size, min: size, color: look.ink }); else [0.72, 1.08].forEach((down) => line(left, y + Math.min(down, high - 0.12), left + cols[i], y + Math.min(down, high - 0.12), look.soft, 1)); left += cols[i] + 0.35; });
  if (tap) text(t("Tap for the answer"), { x: x + width - 3.25, y: y + 0.12, w: 3, h: 0.28, size: 12, min: 10, align: "right", color: look.soft });
}
/* Does the slide stay readable with its band? If not, the explanation gets a page of its own, right after the slide. */
const bandFits = new WeakMap();
function fitsBand(saved, slide, look) {
  const key = `${look.name}|${look.font || ""}|${slide.band.flat().join("|")}|${slide.from}|${slide.ground}`, known = bandFits.get(saved) || {}; if (key in known) return known[key];
  const plainOne = shapesOf({ ...slide, band: null }, look).shapes, one = shapesOf(slide, look).shapes, small = (list) => Math.min(...list.filter((o) => (o.type === "text" && !o.native && o.y < 6.8 && String(o.text).length > 3) || o.type === "table").map((o) => o.size), 99);
  const fine = !faultsOf(slide, look).length && small(one) >= Math.min(12.5, small(plainOne)) && !one.some((o) => o.type === "chart" && o.h < 1.7); bandFits.set(saved, { ...known, [key]: fine }); return fine;
}
/* The pages the app makes itself for each way: all headlines at the start, decisions or answers at the end. goal: the slide a tap leads to. */
function withPages(d, use, own) {
  const out = [], look = lookOf(d); for (const slide of own) { const band = bandOf(slide, use); if (!band) { out.push(slide); continue; }
    const one = { ...slide, band, ground: slide.ground === "side" ? "soft" : slide.ground }; if (fitsBand(d.slides[slide.at], one, look)) out.push(one); else out.push(slide, { kind: "explained", title: slide.title, band, from: slide.from, invented: slide.invented, main: slide.main, part: slide.part, notes: "", cue: "", at: -5, extra: slide.extra }); }
  return out;
}
const sameWords = (a, b) => [a, b].map((x) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()).every((x, _, all) => x === all[0]);
const firstPage = (d, own) => (isLong(d) ? { kind: "digest", title: noStop(d.idea && d.idea.length <= 110 ? d.idea : t("The whole story in its chapters")), so: "", notes: "", cue: "", at: -4, items: d.chapters.map((x, i) => ({ name: `${x.name}: ${x.take || x.asks}`, goal: PAGE_OF(i) })) } : { kind: "digest", title: d.idea && d.idea.length <= 110 && !own.some((x) => sameWords(x.title, d.idea)) ? noStop(d.idea) : t("The whole story in its headlines"), so: "", notes: "", cue: "", at: -4, items: own.filter((x) => x.at >= 0 && !x.extra).map((x) => ({ name: x.title, goal: x.at })) });
function lastPages(use, own) {
  if (use === "meeting") { const items = own.filter((x) => x.at >= 0 && x.talk && !x.extra).slice(0, 7); return items.length ? [{ kind: "decisions", title: t("What we decided, and who does it"), notes: "", cue: "", at: -6, items: items.map((x) => ({ name: x.talk })) }] : []; }
  if (use !== "train") return []; const items = own.filter((x) => x.at >= 0 && x.quiz && x.reply).map((x) => ({ name: x.quiz, text: x.reply, goal: x.at })), pages = []; for (let i = 0; i < items.length; i += 4) pages.push({ kind: "answers", title: items.length > 4 ? t("Answers, page {n}", { n: i / 4 + 1 }) : t("Answers"), notes: "", cue: "", at: -7, items: items.slice(i, i + 4) }); return pages;
}
const OWN_PAGES = { agenda: w("I make this overview from the parts of your talk. Tap a part to go there, here and in PowerPoint."), sources: w("I make this list from the sources on your slides."), digest: w("I make this page from your headlines, so that a reader knows the whole story at once. Tap one to go there."), explained: w("The slide before is full, so its explanation has a page of its own."), decisions: w("I make this page from the questions on your slides. Fill it in together, here on paper or in PowerPoint."), answers: w("I make this page from the questions on your slides. In the show each answer waits until its question is tapped. A tap on the answer goes back to its slide.") };
const OWN_DRAWN = {
  digest(slide, pen) {
    const { look, top, room, text, disc, link, line } = pen, n = slide.items.length, cols = n > 6 ? 2 : 1, rowsOf = Math.ceil(n / cols), gap = 0.5, w = (11.7 - gap * (cols - 1)) / cols, h = Math.min(0.92, room / rowsOf), size = pen.fit(slide.items.map((x) => x.name), { w: w - 0.8, h: h - 0.12, size: 23, min: 12 });
    slide.items.forEach((item, i) => link(item.name, item.to, () => { const x = 0.8 + Math.floor(i / rowsOf) * (w + gap), y = top + (i % rowsOf) * h; if (i % rowsOf) line(x, y, x + w, y, look.pale, 1); disc(x, y + h / 2 - 0.24, 0.48, 0.48, look.near, "Number"); text(String(item.to || i + 1), { x, y: y + h / 2 - 0.24, w: 0.48, h: 0.48, size: 16, min: 12, bold: true, align: "center", valign: "middle", color: inkOn(look.near, look) }); text(item.name, { x: x + 0.72, y: y + 0.06, w: w - 0.8, h: h - 0.12, size, min: size, valign: "middle" }); }));
  },
  explained(slide, pen) {
    const { look, top, room, text, box } = pen, [first, ...rest] = slide.band, wide = rest.length ? 7.0 : 11.7; text(first[0], { x: 0.8, y: top, w: wide, h: 0.4, size: 18, min: 14, bold: true, color: look.accent }); text(first[1], { x: 0.8, y: top + 0.5, w: wide, h: room - 0.5, size: 26, min: 15 });
    const h = Math.min(2.3, (room - 0.25) / Math.max(1, rest.length)); rest.forEach(([name, words], i) => { const y = top + i * (h + 0.25); box(8.2, y, 4.3, h, look.tint, "Explanation"); text(name, { x: 8.45, y: y + 0.18, w: 3.8, h: 0.34, size: 16, min: 12, bold: true, color: look.accent }); if (words) text(words, { x: 8.45, y: y + 0.58, w: 3.8, h: h - 0.7, size: 20, min: 13 }); });
  },
  decisions(slide, pen) {
    const { look, top, room, put } = pen, rowsOf = [[t("Question"), t("What we decide"), t("Who"), t("By when")], ...slide.items.map((x) => [x.name, "", "", ""])], cols = [5.2, 3.6, 1.5, 1.4], h = Math.min(0.85, room / rowsOf.length); put("table", { x: 0.8, y: top, w: 11.7, cols, rowH: h, size: Math.min(20, ...slide.items.map((x) => sizeFor(x.name, { w: cols[0] - 0.3, h: h - 0.1, size: 20, min: 12, bold: true }))), rows: rowsOf, pick: -1, colors: look });
  },
  answers(slide, pen) {
    const { look, top, room, text, link, line } = pen, h = Math.min(1.35, room / slide.items.length), left = pen.fit(slide.items.map((x) => x.name), { w: 4.6, h: h - 0.2, size: 21, min: 13, bold: true }), right = pen.fit(slide.items.map((x) => x.text), { w: 6.5, h: h - 0.2, size: 21, min: 13 });
    // In the show an answer waits for a tap on its question; a tap on the answer leads back to its slide
    slide.items.forEach((item, i) => { const y = top + i * h; if (i) line(0.8, y, 12.5, y, look.pale, 1); pen.inGroup({ ask: `q${i + 1}` })(item.name, () => text(item.name, { x: 0.8, y: y + 0.1, w: 4.6, h: h - 0.2, size: left, min: left, bold: true, valign: "middle", color: look.deep })); pen.inGroup({ to: item.to, reply: `a${i + 1}` })(item.text, () => text(item.text, { x: 5.9, y: y + 0.1, w: 6.5, h: h - 0.2, size: right, min: right, valign: "middle" })); });
    pen.put("text", { text: t("Tap a question to see its answer"), live: true, x: 0.8, y: top - 0.42, w: 8, h: 0.34, size: 16, color: look.soft });
  },
};

/* ---- Writing the words that stand in for the speaker ---- */
const SAY_EXPLAIN = {
  read: '"read": what the speaker would say here, for somebody who reads it alone: how to read the picture or the figures, how it works or why it is so, and the one fact from "notes" that matters. 2 to 4 full sentences, 30 to 65 words. Not the headline again, not "This slide shows". Explain a special word where it first comes up.',
  limit: '"limit": the honest limit in one sentence under 24 words: what isn\'t measured, what is only the maker\'s word, what was assumed, where it doesn\'t apply. An empty text if there is none worth saying.',
  talk: '"talk": the one question these people should answer together at this slide, under 22 words. It can be decided or answered by them, and it isn\'t rhetorical.',
  quiz: '"quiz": one question under 22 words that shows whether the learner understood the point of this slide, not whether they can read. No question whose answer is a date or a name.',
  reply: '"reply": the answer to it in one or two sentences, under 40 words, only from this slide and the facts.',
};
async function askTexts(d, slides, todo, keys, signal, faults = []) {
  return askJson(`These slides will be read by somebody who can't ask the speaker. Write the words that take the speaker's place.

${deckForClaude({ ...d, slides })}
The slides, with what the speaker would say in "notes":
${JSON.stringify(slides.map((slide, i) => { const { cue, main, icon, icons, photo, alt, ground, place, ...one } = bareSlide(slide); return { slide: i + 1, ...one }; }))}
${faults.length ? `\nYour first try had faults. Mend them:\n${faults.join("\n")}\n` : ""}
Write for these slides: ${todo.map((i) => i + 1).join(", ")}. For each:
${keys.map((key) => `- ${SAY_EXPLAIN[key]}`).join("\n")}
Rules:
- Only what stands on the slide, in its notes, in their words or in the public facts. No new figure, no new claim, no promise in their name. A maker's promise stays the maker's.
- A public fact that isn't from the source on that slide doesn't belong there.
- Say what really is in the picture: rows, points, arrows; never "bars" where there are none. Don't repeat what stands there already.
- Where a thing has a name of its own, say at its first slide in plain words what it is and who uses it. Say whether something exists already, was tried or is only proposed.
- Somebody new to the topic understands it. Sentences under 20 words. No stock phrases (${STOCK}).
${languageRule()}
Reply with only JSON: {"slides":[{"slide":1,${keys.map((key) => `"${key}":"..."`).join(",")}}]}`, (answer) => (Array.isArray(answer?.slides) && answer.slides.some(plain) ? answer.slides.filter((x) => plain(x) && todo.includes(x.slide - 1)) : null), { modelTier: "complex", cache: false, ...(signal && { signal }), log: ["write", t("I write the explanations for readers: slides {list}.", { list: todo.map((i) => i + 1).join(", ") }), (list) => ({ more: list.filter((x) => string(x.read)).map((x) => `${t("Slide {n}", { n: x.slide })}: ${x.read}`) })] });
}
/* Each text is checked like the slide itself: a figure without a proof doesn't get in. */
function takeTexts(d, slide, said, keys) {
  const next = { ...slide }, faults = [], before = checkOf(d, slide);
  for (const key of keys) { const words = string(said?.[key], EXPLAIN[key][1] + 60); if (!words) continue; const text = words.length <= EXPLAIN[key][1] ? words : words.slice(0, EXPLAIN[key][1] + 1).replace(/[^.!?]*$/, "").trim(); if (!text) { faults.push(`"${key}" is too long`); continue; }
    const odd = newlyOpen(checkOf(d, { ...slide, [key]: text }), before); if (odd.length) faults.push(`"${key}" holds a figure that no fact on this slide supports: ${odd.join(", ")}`); else if (HOLE.test(text)) faults.push(`"${key}" holds a gap`); else next[key] = text; HOLE.lastIndex = 0; }
  return { next, faults };
}
async function withTexts(d, slides, use = editionOf(d), signal = undefined, again = false) {
  const keys = TO_WRITE[use], lacks = (slide) => (use === "live" ? !string(slide.read) : !string(slide.read) || !MUST[use].every((key) => string(slide[key]))); let out = [...slides], todo = again ? slides.map((_, i) => i) : slides.map((slide, i) => (lacks(slide) ? i : -1)).filter((i) => i >= 0), faults = [];
  for (let round = 0; round < 2 && todo.length; round++) {
    const got = [], parts = []; for (let i = 0; i < todo.length; i += 10) parts.push(todo.slice(i, i + 10)); const old = faults; faults = []; await Promise.all([0, 1].map(async () => { while (parts.length) { const part = parts.shift(); got.push(...await askTexts(d, out, part, keys, signal, old.filter((x) => part.some((i) => x.startsWith(`Slide ${i + 1}:`))))); } })); // some at a time, two at once
    out = out.map((slide, i) => { if (!todo.includes(i)) return slide; const { next, faults: bad } = takeTexts(d, slide, got.find((x) => x.slide === i + 1), keys); bad.forEach((x) => faults.push(`Slide ${i + 1}: ${x}`)); return next; });
    todo = todo.filter((i) => lacks(out[i]) || faults.some((x) => x.startsWith(`Slide ${i + 1}:`)));
  }
  return out;
}
/* Figures that a reader without notes would never see. */
function onlyInNotes(d) {
  return (d.slides || []).map((slide, at) => { const seen = knownList(allFigures([slide.title, ...leavesOf(slide).map((x) => x.value), slide.sum].join("\n"))); return { at, list: [...new Set(figures(slide.notes || "").filter((f) => !seen.has(f)).map((f) => f.shown))] }; }).filter((x) => x.list.length);
}

/* ---- Choosing how it will be used ---- */
const edition = { busy: "", say: "" };
async function useEdition(d, use) {
  if (edition.busy) return; stage.at = 0; const lacks = unexplained(d, use); if (!lacks.length || !sample) { edition.say = lacks.length ? t("Some slides have no words for this yet. Open this page in Claude while signed in, then I can write them.") : ""; return changeDeck(d, { edition: use }); }
  Object.assign(edition, { busy: use, say: t("Writing the words that take your place. This takes about half a minute.") }); drawStage();
  try { const slides = await withTexts(d, d.slides, use), now = data.decks.find((x) => x.id === d.id); if (now && JSON.stringify(now.slides) === JSON.stringify(d.slides)) await changeDeck(now, { edition: use, slides }); const left = unexplained({ ...d, slides }, use).length; edition.say = left ? t("{n} slides still lack a text I could prove. Write it by hand, or try again.", { n: left }) : ""; }
  catch (error) { edition.say = error?.code === "invalid_json" ? t("That didn't come back complete. Please try again.") : why(error); }
  edition.busy = ""; if (stage.id === d.id) drawStage();
}
function editionBox(d) {
  const box = el("section"), now = editionOf(d), picks = el("div", "picks"), state = el("p", "soft", edition.say); box.id = "edition"; state.setAttribute("role", "status");
  Object.entries(USES).forEach(([id, x]) => { const button = press(t(x.name), () => { if (id !== now) useEdition(d, id); }); button.setAttribute("aria-pressed", String(id === (edition.busy || now))); button.disabled = Boolean(edition.busy); button.dataset.use = id; picks.append(button); });
  box.append(el("h3", "", t("How will it be used?")), picks, el("p", "soft", t(USES[now].about)), state); if (now !== "live" && unexplained(d).length && !edition.busy) box.append(line(press(t("Write the missing texts"), () => useEdition(d, now))));
  return box;
}
