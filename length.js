"use strict";
/* The length counts. The app works out in minutes what fits into the time: how long is spoken, what the listeners do themselves, how long
   questions take, and from that how many chapters and slides there are. Claude fills this frame, it doesn't choose it.
   No study says how many slides are right. These are careful assumptions: about a minute and a half for a slide, 130 words a minute. */

const LONGEST = 120, MOST_SLIDES = 60, PER_MINUTE = 130;
/* minutes in the room: spoken, together with the listeners, questions, to spare, chapters, slides at least, at most */
const SLOTS = [[20, 14, 0, 5, 1, 3, 9, 10], [30, 21, 2, 6, 1, 3, 13, 16], [45, 29, 4, 10, 2, 4, 19, 22], [60, 37, 8, 12, 3, 4, 25, 29], [90, 50, 20, 15, 5, 5, 35, 39], [120, 66, 29, 18, 7, 6, 43, 47]];
/* few: people who decide. They want fewer slides and more time to talk. count: the number of slides somebody asked for. */
function lastsOf(minutes, few = false, count = 0) {
  const n = Math.min(LONGEST, Math.max(1, minutes || 10)), short = n <= 3 ? [3, 4] : n <= 5 ? [5, 6] : n <= 10 ? (few ? [6, 7] : [8, 9]) : few ? [8, 9] : [9, 10], round = Math.round;
  let one = { minutes: n, talk: round(n * 0.75), join: 0, ask: round(n * 0.2), chapters: 0, lines: short, pause: 0 };
  if (n > 20) {
    const at = SLOTS.findIndex((x) => x[0] >= n), high = SLOTS[Math.max(1, at)], low = SLOTS[Math.max(1, at) - 1], part = (n - low[0]) / (high[0] - low[0]), mix = high.map((x, i) => low[i] + (x - low[i]) * part), talk = round(mix[1] * (few ? 0.75 : 1)), join = round(mix[2]), spare = round(mix[4]);
    one = { minutes: n, talk, join, ask: n - talk - join - spare, chapters: Math.max(3, round(mix[5])), lines: [round(mix[6] * (few ? 0.75 : 1)), round(mix[7] * (few ? 0.75 : 1))], pause: n >= 120 ? 10 : n >= 90 ? 5 : 0 };
  }
  if (count) { // the cover, the overview, the chapter pages and the last page belong to the number they asked for
    const chapters = count >= 16 ? Math.max(3, Math.min(6, round(count / 8))) : 0, own = Math.max(3, Math.min(MOST_SLIDES - 10, count - (chapters ? 3 + chapters : 1))); one = { ...one, chapters, lines: [own, own], pause: chapters >= 4 ? one.pause : 0 };
    if (chapters && !one.join) one.join = Math.max(1, round(n * 0.08));
  }
  return { ...one, count, long: one.chapters >= 3, joins: one.chapters >= 3 ? Math.max(1, Math.min(one.chapters, round((one.join - one.pause) / 2))) : 0 };
}
const lastsOfDeck = (d) => { const plan = planOf(d); return lastsOf(d.minutes || 10, Boolean(plan && AUDIENCES[plan.who].few), plan?.count || 0); };
/* How many pages the whole talk has: with the cover, the overview, the chapters and the sources. */
const pagesOf = (slot) => { const more = slot.long ? slot.chapters + 4 + (slot.pause ? 1 : 0) : 2; return slot.count ? [slot.count, slot.count + 1] : [slot.lines[0] + more - 1, slot.lines[1] + more]; };
/* A long talk is one that was planned in chapters, and still has them. */
const isLong = (d) => (d.chapters?.length || 0) >= 3;

/* ---- Reading a length out of words ---- */
const HOUR = "(?:hours?|hrs?|h|stunden?|std|heures?|horas?|ore|uur|uren|ghante|ghanta|घंटे|घंटा)", MINUTE = "(?:minut\\p{L}*|mins?|मिनट)";
/* "1 hour", "an hour and a half", "1 h 30", "90 min", "45 to 60 minutes". 0 if there is no length in it. bare: a number alone counts as minutes. */
function minutesIn(text, bare = false) {
  const said = String(text || "").toLowerCase().replace(/(\d),(\d)/g, "$1.$2").replace(/half an hour|a half hour|half-hour/g, "30 min").replace(/(\d+|one|an?) and a half hours?/g, (_, n) => `${(Number(n) || 1) + 0.5} hour`).replace(/(?:three[ -]quarters? of an hour)/g, "45 min").replace(/\b(?:an?|one|eine[rn]?)[ -](?=(?:hour|stunde))/g, "1 ").replace(/\btwo[ -](?=hour)/g, "2 ").replace(/1 hour and a half/g, "1.5 hour").replace(/(\d) ?½/g, "$1.5").replace(/½/g, "0.5").replace(/\b(sixty|ninety|forty-five|thirty|twenty)(?=[ -]min)/g, (x) => ({ sixty: 60, ninety: 90, "forty-five": 45, thirty: 30, twenty: 20 })[x]);
  const hours = said.match(new RegExp(`(\\d*\\.?\\d+)(?:\\s*(?:-|–|to|bis)\\s*(\\d*\\.?\\d+))?[ -]*${HOUR}(?![\\p{L}])(?:[ ,]*(?:and\\s+)?(\\d{1,2})(?:\\s*${MINUTE})?(?![\\d.%]))?`, "u")); // of "1 to 2 hours" the longer one counts
  if (hours) return Math.round(Number(hours[2] || hours[1]) * 60 + (Number(hours[3]) || 0));
  const some = said.match(new RegExp(`(\\d+)(?:\\s*(?:-|–|to|bis)\\s*(\\d+))?[ -]*${MINUTE}`, "u")); if (some) return Number(some[2] || some[1]);
  return bare ? Number(said.match(/\d+/)?.[0]) || 0 : 0;
}
const lengthName = (n) => (n < 60 ? t("{n} minutes", { n }) : lengthText(n));
const fitMinutes = (n) => (n ? Math.max(1, Math.min(LONGEST, Math.round(n))) : 0);
/* "25 slides", "20 to 25 slides", "Slides: 25". */
const slidesIn = (text) => { const m = String(text || "").match(/(?:^|[^\d.])(\d{1,2})(?:\s*(?:-|–|to)\s*(\d{1,2}))?\s*(?:slides|folien|diapositivas|diapositives|slide)\b/iu) || String(text || "").match(/^\s*(?:number of )?slides\s*:\s*(\d{1,2})(?:\s*(?:-|–|to)\s*(\d{1,2}))?/imu); const n = Number(m?.[2] || m?.[1]) || 0; return n >= 4 ? Math.min(MOST_SLIDES, n) : 0; };
/* What the time means, for the page with the prompt. */
function lastsText(slot) {
  const [least, most] = pagesOf(slot), n = least === most ? String(most) : `${least}–${most}`, time = lengthText(slot.minutes);
  return slot.long ? t("{time}: about {n} slides in {c} chapters. {talk} minutes for you, {join} for what your listeners do, {ask} for questions.", { time, n, c: slot.chapters, talk: slot.talk, join: slot.join, ask: slot.ask }) : t("{time}: about {n} slides, with time left for questions.", { time, n });
}

/* ---- The frame, in words for Claude ---- */
const longRules = (slot, few) => `- This is a long talk: ${slot.minutes} minutes in the room. ${slot.talk} of them are for speaking, ${slot.join} for what the listeners do${slot.pause ? `, a break of ${slot.pause} minutes included` : ""}, ${slot.ask} for questions at the end.
- It has ${slot.chapters} chapters. Each answers one question these listeners really have, and leaves them with something they can use. The chapters follow from each other. The one that matters most gets the most headlines, none has fewer than three.
- ${slot.lines[0] === slot.lines[1] ? `Exactly ${slot.lines[0]}` : `${slot.lines[0]} to ${slot.lines[1]}`} headlines in all chapters together. Count them. Fewer would leave minutes empty, and that is the worst fault of all here.
- Depth, not padding. Every headline makes a new claim with a proof of its own. Where you need more, take the thing apart: one example worked through step by step over two or three slides; one function, step or role in detail; what goes in and what comes out; a real case with its result; what goes wrong and how one notices; what people object; how to begin on the first day. Never the same thing in other words, never general remarks.
- ${slot.joins === slot.chapters ? "Every chapter ends" : slot.joins === 1 ? "One chapter in the middle ends" : `${slot.joins} of the chapters end`} with something the listeners do, with "part":"join": ${few ? "a question that these people discuss or decide on the spot, never a quiz" : "a question they answer from memory, a show of hands with a reason, a case they decide in pairs, a step they try, each time another kind"}. Its headline is that very question or task, about what this chapter said, never "Exercise" or "Discussion".
- The app itself makes the cover, the overview, a page for each chapter, ${slot.pause ? "the break, " : ""}the last page with what each chapter leaves behind, and the sources. So no headline for a welcome, an agenda, a chapter title, a summary, thanks or questions.
- "terms": the 3 to 10 names and expert words that come back, each with the one form that is used everywhere, and what it means in everyday words, under 16 words.`;
const LONG_SHAPE = `{"title":"what the talk explains or claims, naming the thing or the topic, under 10 words","sub":"one line: for whom and what they will take away","who":"who listens, by role, and what they want to know","ask":"what people should know, decide or do afterwards","idea":"the one sentence people repeat","opening":"what they say first, word for word, two or three short sentences: why it matters to these listeners, and what they get from this talk","chapters":[{"name":"2 to 5 words that say something, such as \\"How a draft is made\\"","asks":"the question it answers, as a listener would ask it, under 14 words","take":"what they know or can do after it, one full sentence under 18 words","lines":[{"text":"headline","part":"the name of its part, or join"}]}],"terms":[{"name":"...","means":"..."}],"example":{"kind":"imagined, own or public","text":"the one example of use, in two sentences: what goes in, what comes out"},"like":{"text":"X works like Y: what matches","stops":"where the comparison ends"}}`;
/* The chapters of an outline, cleaned, with all headlines in one row. */
function readChapters(value) {
  if (!Array.isArray(value?.chapters)) return null;
  const list = value.chapters.filter(plain).map((x) => ({ name: noStop(string(x.name, 50)), asks: string(x.asks, 160), take: noStop(string(x.take, 220)), lines: (Array.isArray(x.lines) ? x.lines : []).map((y) => (plain(y) ? { text: noStop(string(y.text, 180)), part: string(y.part, 30) } : { text: noStop(string(y, 180)), part: "" })).filter((y) => y.text) })).filter((x) => x.name && x.lines.length).slice(0, 8), names = new Set();
  for (const x of list) { let name = x.name; for (let n = 2; names.has(bare(name)); n++) name = `${x.name} ${n}`; x.name = name; names.add(bare(name)); } // two chapters of one name would run into each other
  return list.length >= 2 ? list : null;
}
const readTerms = (value) => (Array.isArray(value) ? value : []).filter((x) => plain(x) && string(x.name) && string(x.means)).slice(0, 10).map((x) => ({ name: string(x.name, 60), means: string(x.means, 160) }));
/* What the app itself finds wrong with an outline, in words for Claude. The first fault is the worst. */
function outlineFaults(lines, chapters, slot, lost) {
  const out = [], n = lines.length, [least, most] = slot.lines;
  if (n < least) out.push(`Only ${n} headlines, but ${slot.minutes} minutes need ${least} to ${most}. Add ${least - n} or more, each with a new claim and a proof from the facts`); if (n > most + 1) out.push(`${n} headlines are too many for ${slot.minutes} minutes: ${least} to ${most}`);
  if (slot.long) { const joins = lines.filter((x) => x.part === "join").length; if ((chapters?.length || 0) < 3) out.push(`It needs ${slot.chapters} chapters`); if (joins < slot.joins) out.push(`Only ${joins} of ${slot.joins} places where the listeners do something ("part":"join")`); chapters?.forEach((x) => { if (x.lines.length < 2) out.push(`The chapter "${x.name}" has only one headline`); }); }
  if (lost.length) out.push(`Missing altogether: ${lost.map((x) => BEATS[x]).join("; ")}`);
  const words = lines.map((x) => new Set(bare(x.text).split(" ").filter((y) => y.length > 3)));
  lines.forEach((x, i) => { if (x.text.split(/\s+/).length > 16) out.push(`Too long: "${x.text}"`); const twin = words.findIndex((y, k) => k < i && y.size > 2 && [...words[i]].filter((z) => y.has(z)).length / Math.max(1, Math.min(y.size, words[i].size)) >= 0.8); if (twin >= 0) out.push(`"${x.text}" says the same as "${lines[twin].text}"`); });
  return out;
}

/* ---- What everyone who writes a slide knows ---- */
/* The book of the talk: its chapters, and one name for each thing. The same for all, so that thirty slides speak with one voice. */
const bookOf = (d) => (isLong(d) ? `<book>\n${JSON.stringify({ chapters: d.chapters.map((x, i) => ({ chapter: i + 1, name: x.name, answers: x.asks, leaves: x.take })), ...(d.terms?.length && { terms: d.terms }) })}\n</book>\nThe book holds for the whole talk. Use each term exactly as it stands there, never a second word for the same thing. What an earlier chapter explained isn't explained again, only named.` : "");
/* Which chapter each headline belongs to. Nothing, if the headlines were changed in number since. */
function chapterRows(d) { if (!isLong(d) || d.chapters.reduce((n, x) => n + (x.n || 0), 0) !== d.lines.length) return null; return d.chapters.flatMap((x, i) => Array(x.n).fill(i)); }
/* After slides came or went, the chapters are counted again. A chapter without a slide goes. */
function regroup(d, slides) {
  if (!d.chapters?.length) return {}; const names = d.chapters.map((x) => bare(x.name)), n = names.map(() => 0); let now = 0;
  for (const slide of slides) { const k = names.indexOf(bare(slide.part || "")); if (k >= 0) now = k; if (slide.kind !== "summary") n[now]++; }
  const chapters = d.chapters.map(({ join, ...x }, i) => ({ ...x, n: n[i] })).filter((x) => x.n); return { chapters: chapters.length >= 3 ? chapters : null };
}
/* The slides are planned chapter by chapter, some nine at a time, one group after the other. */
function planGroups(rows, n) {
  if (!rows) return Array.from({ length: Math.ceil(n / 9) }, (_, i) => [i * 9, Math.min(n, i * 9 + 9)]); const out = []; let from = 0;
  for (let i = 1; i <= n; i++) if (i === n || (rows[i] !== rows[i - 1] && (rows.lastIndexOf(rows[i]) + 1 - from > 11))) { out.push([from, i]); from = i; } return out;
}
/* The minutes for what the listeners do, shared out over the places where they do it: a quick one first, the longest at the end. */
function joinMinutes(d, n) {
  const slot = lastsOfDeck(d), all = Math.max(n, slot.join - slot.pause), list = Array.from({ length: n }, (_, k) => Math.max(1, Math.floor(all / n) + (k >= n - (all % n) ? 1 : 0))); if (n > 2 && list[0] > 1) { list[0]--; list[n - 1]++; } return list;
}
function shareJoin(d, slides) {
  if (!isLong(d)) return slides; const at = slides.map((x, i) => (x?.kind === "exercise" ? i : -1)).filter((i) => i >= 0), list = joinMinutes(d, at.length);
  return slides.map((x, i) => { const k = at.indexOf(i); return k < 0 ? x : { ...x, minutes: list[k] }; });
}
/* Do the words of a task promise more minutes than it has? */
const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
function overTime(slide) {
  if (slide.kind !== "exercise" || !slide.minutes) return ""; const read = (text, lead) => [...text.matchAll(new RegExp(`${lead}(\\d+|${COUNTS.join("|")})[\\s-]min`, "gi"))].map((x) => Number(x[1]) || COUNTS.indexOf(x[1].toLowerCase()) + 1), shown = read([slide.text, ...(slide.steps || [])].join(". "), "\\b"), said = read(String(slide.notes || ""), "\\b(?:have|take|for|after|then|give you) (?:the |about )?"), all = shown.reduce((sum, x) => sum + x, 0), most = Math.max(all, ...said);
  return most > slide.minutes ? `The words speak of ${most} minutes, but this task has ${slide.minutes === 1 ? "one minute" : `${slide.minutes} minutes`} in the timetable. Fit the task, its steps and the notes into that time` : "";
}

/* ---- The pages the app makes itself ---- */
const mostSlides = (d) => (isLong(d) ? MOST_SLIDES - 8 : 12);
const chapterGoal = (d, slide) => { const k = d.chapters.findIndex((x) => bare(x.name) === bare(slide.part || "")); return k < 0 ? slide.at : PAGE_OF(k); };
const PAGE_OF = (i) => -20 - i, PAUSE_AT = -40, RECAP_AT = -9;
function withChapters(d, list, look, use) {
  if (!isLong(d)) return list; const out = [], done = new Set(), names = d.chapters.map((x) => bare(x.name)), slot = lastsOfDeck(d), here = names.filter((x) => list.some((y) => !y.extra && bare(y.part || "") === x)), rest = slot.pause && use !== "read" && here.length >= 4 ? here[Math.ceil(here.length / 2)] : ""; if (here.length < 3) return list;
  for (const slide of list) {
    const k = slide.extra || slide.at < -1 && slide.kind !== "explained" ? -1 : names.indexOf(bare(slide.part || ""));
    if (k >= 0 && !done.has(k)) {
      done.add(k); const one = d.chapters[k], before = done.size > 1 ? d.chapters[[...done].at(-2)] : null, items = here.map((x) => ({ name: d.chapters[names.indexOf(x)].name, now: x === names[k], past: done.has(names.indexOf(x)) && x !== names[k] }));
      if (rest === names[k]) out.push({ kind: "pause", title: t("Break"), text: t("{n} minutes", { n: slot.pause }), next: one.name, minutes: slot.pause, ground: "", so: "", notes: t("Say at what time you go on, and keep to it."), cue: "", at: PAUSE_AT, part: slide.part });
      out.push({ kind: "chapter", title: one.name, asks: one.asks, number: done.size, items, so: "", ground: look.host || look.label || isNight(look) ? "" : "dark", notes: [before?.take && t("So far: {what}.", { what: before.take }), one.asks && t("Now: {what}", { what: one.asks })].filter(Boolean).join(" "), cue: "", at: PAGE_OF(k), part: slide.part });
    }
    out.push(slide);
  }
  const items = here.map((x) => { const k = names.indexOf(x), one = d.chapters[k]; return { name: one.name, text: one.take, goal: PAGE_OF(k) }; }).filter((x) => x.text), last = out.findLastIndex((x) => x.at >= 0 && !x.extra), asks = out[last]?.kind === "ask";
  // Who asks for something ends with the request; it stays up during the questions. Everybody else ends with what each chapter leaves behind
  if (items.length >= 3) out.splice(last + (asks ? 0 : 1), 0, { kind: "recap", title: t("What you take with you"), items, so: "", ground: "", notes: asks ? t("Go through it in one breath, then ask for what you want.") : t("Leave this page up during the questions. They take about {n} minutes.", { n: slot.ask }), cue: "", at: RECAP_AT, part: out[last]?.part });
  return out;
}
/* At which minute each page begins, if the notes are spoken as they stand. The spoken part is stretched to the time that is planned for it. */
function clockOf(d, list) {
  const slot = lastsOfDeck(d), words = (x) => String(x.notes || "").split(/\s+/).filter(Boolean).length, own = (x) => (x.kind === "exercise" ? x.minutes || 2 : x.kind === "pause" ? x.minutes : 0), said = (x) => (x.extra || ["sources", "answers", "decisions", "pause", "digest"].includes(x.kind) ? 0 : x.kind === "exercise" ? 0 : { title: 0.7, agenda: 0.7, chapter: 0.35, recap: 0.6 }[x.kind] ?? Math.max(0.5, words(x) / PER_MINUTE)), all = list.reduce((n, x) => n + said(x), 0) || 1, by = slot.talk / all; let now = 0;
  return list.map((x) => { const at = now; now += said(x) * by + own(x); return at; });
}
/* The timetable: from when to when each chapter runs. */
function timetable(d) {
  if (!isLong(d)) return []; const list = slidesOf(d), clock = clockOf(d, list), out = [], from = (i) => Math.round(clock[i]), put = (name, i, slides = 0) => out.push({ name, at: from(i), slides });
  put(t("Opening"), 0); list.forEach((x, i) => { if (x.kind === "pause") put(t("Break"), i); if (x.kind === "chapter") { const next = list.findIndex((y, k) => k > i && ["chapter", "pause", "recap", "sources"].includes(y.kind)); put(x.title, i, (next < 0 ? list.length : next) - i); } });
  const slot = lastsOfDeck(d), end = slot.talk + slot.join; out.push({ name: t("Questions"), at: Math.min(slot.minutes, end), slides: 0 }); return out.map((x, i) => ({ ...x, to: out[i + 1]?.at ?? slot.minutes }));
}
function timeBox(d) {
  const rows = timetable(d); if (!rows.length || editionOf(d) === "read") return []; const box = el("details"), list = el("ol", "times"); box.id = "deck-times";
  rows.forEach((x) => { const item = list.appendChild(el("li")); item.append(el("span", "clock", `${x.at}–${x.to}`), el("span", "", x.name), ...(x.slides ? [el("span", "soft", x.slides === 1 ? t("1 slide") : t("{n} slides", { n: x.slides }))] : [])); });
  box.append(el("summary", "", t("Timetable: {time}", { time: lengthText(d.minutes) })), el("p", "soft", t("In minutes, worked out from your notes at a calm pace. Your own pace shows when you rehearse.")), list); box.open = stage.times === true; box.ontoggle = () => { stage.times = box.open; }; return [box];
}
Object.assign(OWN_PAGES, { chapter: w("I make this page for each chapter. Its name comes from the slides of the chapter."), pause: w("A break belongs to a talk of this length. Leave it out if you don't need it."), recap: w("I make this page from your chapters: what each of them leaves behind. A tap leads back to the chapter.") });

Object.assign(FIGURES, {
  /* A new chapter: its question large, and below where we are on the way. */
  chapter(slide, pen) {
    const { look, top, room, text, disc, line } = pen, n = slide.items.length, way = 1.35, y = top + room - way, w = 11.7 / n, dot = 0.46, size = pen.fit(slide.items.map((x) => x.name), { w: w - 0.25, h: 0.72, size: 18, min: 12 }), pale = look.pale;
    if (slide.asks) text(slide.asks, { x: 0.8, y: top + 0.25, w: 10.6, h: Math.max(1, room - way - 0.7), size: 40, min: 24, color: look.ink });
    line(0.8 + dot / 2, y + dot / 2, 0.8 + (n - 1) * w + dot / 2, y + dot / 2, pale, 1.5);
    slide.items.forEach((item, i) => { const x = 0.8 + i * w, fill = item.now ? look.sun : item.past ? look.near : look.tint; disc(x, y, dot, dot, fill, "Chapter"); text(String(i + 1), { x, y, w: dot, h: dot, size: 16, min: 12, bold: true, align: "center", valign: "middle", color: inkOn(fill, look) }); text(item.name, { x, y: y + dot + 0.1, w: w - 0.25, h: 0.74, size, min: size, bold: item.now === true, color: item.now ? look.ink : look.soft }); });
  },
  pause(slide, pen) {
    const { look, top, room, text, disc, icon } = pen, big = Math.min(2.2, room * 0.55), y = top + Math.max(0, (room - big) / 3);
    disc(0.8, y, big, big, look.tint, "Break"); icon("hourglass", 0.8 + big * 0.28, y + big * 0.28, big * 0.44, look.deep); text(slide.text, { x: 0.8 + big + 0.5, y, w: 11.2 - big, h: big * 0.55, size: 48, min: 28, bold: true, valign: "bottom", color: look.deep });
    text(t("Then we go on with: {name}", { name: slide.next }), { x: 0.8 + big + 0.5, y: y + big * 0.6, w: 11.2 - big, h: big * 0.45, size: 24, min: 16, color: look.soft });
  },
  /* What each chapter leaves behind. */
  recap(slide, pen) {
    const { look, top, room, text, disc, link, line } = pen, n = slide.items.length, h = Math.min(1.25, room / n), dot = Math.min(0.56, h - 0.2), names = pen.fit(slide.items.map((x) => x.name), { w: 3.6, h: h - 0.16, size: 22, min: 14, bold: true }), bodies = pen.fit(slide.items.map((x) => x.text), { w: 6.9, h: h - 0.16, size: 23, min: 14 });
    slide.items.forEach((item, i) => link(item.name, item.to, () => { const y = top + i * h; if (i) line(0.8, y, 12.5, y, look.pale, 1); disc(0.8, y + (h - dot) / 2, dot, dot, look.sun, "Chapter"); text(String(i + 1), { x: 0.8, y: y + (h - dot) / 2, w: dot, h: dot, size: 18, min: 12, bold: true, align: "center", valign: "middle", color: inkOn(look.sun, look) }); text(item.name, { x: 1.6, y: y + 0.08, w: 3.6, h: h - 0.16, size: names, min: names, bold: true, valign: "middle", color: look.deep }); text(item.text, { x: 5.6, y: y + 0.08, w: 6.9, h: h - 0.16, size: bodies, min: bodies, valign: "middle" }); }));
  },
});
