"use strict";
/* The leadership briefing: a way to dress any look, five more designs, and the rules such a talk must keep.
   The dress works on the looks of this app and on the colours of an organisation: white cards with a fine edge, pale signs,
   a small label above each headline, and the name of the talk at the foot. The way to tell it stands in registry.js. */

/* ---- The dress ---- */
/* Dark looks keep their own dress: white cards would hide their light words. */
const dressed = (look) => (isNight(look) || look.host ? look : { ...look, lined: true, label: true, square: false, motif: false, edge: look.pale, top: look.ink, bg: "FFFFFF", tint: look.bg === "FFFFFF" ? look.tint : mixed(look.moment, "FFFFFF", 0.95) });
/* In the colours of an organisation the cover is plain as well. */
const wornBy = (d, look) => (d.dress ? dressed(themeOf(d) && look.flat ? { ...look, scene: "plain" } : look) : look);
LOOKS.briefing = { ...dressed(lookFrom({ name: "Briefing", main: "343A8C", dark: "20244F", second: "1E8A7A", bright: "E07A1F", cover: "main", scene: "plain", font: "Arial" })), name: w("Briefing") };
/* The signs become pale, with the drawing in the full colour, but only on white: on a strong box they stay as they are. */
function paleSigns(shapes) {
  const boxes = [];
  shapes.forEach((o, i) => {
    if (["box", "rect"].includes(o.type)) boxes.push(o); if (o.type !== "disc" || o.name !== "Sign") return; const sign = shapes[i + 1], under = boxes.findLast((b) => b.x <= o.x && b.y <= o.y && b.x + b.w >= o.x + o.w && b.y + b.h >= o.y + o.h); if (sign?.type !== "icon" || (under && under.fill !== "FFFFFF")) return;
    const full = o.fill, pale = mixed(full, "FFFFFF", 0.86); if (contrast(full, "FFFFFF") < 1.3) return; o.fill = pale; sign.fill = until(full, pale, 3.2);
  }); return shapes;
}

/* ---- Five designs ---- */
Object.assign(FIGURES, {
  /* One piece of work on its way: each step with the role that owns it. Up to eight, in two rows. */
  chain(slide, pen) {
    const { look, top, room, text, box, disc, path, step } = pen, n = slide.items.length, cols = n > 4 ? Math.ceil(n / 2) : n, rows = Math.ceil(n / cols), way = 0.42, gap = 0.3, w = (11.7 - way * (cols - 1)) / cols, h = Math.min(rows === 1 ? 3.1 : 2.3, (room - gap * (rows - 1)) / rows), inner = w - 0.4, dot = 0.44, words = h - 0.36 - dot;
    const whos = pen.fit(slide.items.map((x) => x.who), { w: inner - dot - 0.12, h: dot, size: 17, min: 14, bold: true }), [heads, bodies] = pairFit(slide.items.map((x) => [x.name, x.text]), { w: inner, h: words, size: 23, min: 15, ratio: 0.93, bold: [true, false] });
    slide.items.forEach((item, i) => step(item.name, () => {
      const row = Math.floor(i / cols), x = 0.8 + (i % cols) * (w + way), y = top + row * (h + gap), star = slide.star === i, m = y + h / 2; box(x, y, w, h, look.tint, "Step", star ? look.sun : ""); disc(x + 0.2, y + 0.16, dot, dot, star ? look.sun : look.moment, "Number"); text(String(i + 1), { x: x + 0.2, y: y + 0.16, w: dot, h: dot, size: 17, min: 12, bold: true, align: "center", valign: "middle", color: inkOn(star ? look.sun : look.moment, look) });
      text(item.who, { x: x + 0.32 + dot, y: y + 0.16, w: inner - dot - 0.12, h: dot, size: whos, min: whos, bold: true, valign: "middle", color: look.accent }); const high = heightOf(item.name, heads, true, inner), y1 = y + 0.24 + dot;
      text(item.name, { x: x + 0.2, y: y1, w: inner, h: high + 0.02, size: heads, min: heads, bold: true, color: look.ink }); if (item.text) text(item.text, { x: x + 0.2, y: y1 + high, w: inner, h: Math.max(0.25, y + h - 0.08 - y1 - high), size: bodies, min: bodies });
      if (i < n - 1 && (i + 1) % cols) path(polygon([x + w + 0.12, m - 0.15], [x + w + 0.31, m], [x + w + 0.12, m + 0.15]), look.soft, "Way");
    }));
  },
  /* What somebody types, what comes back, and what works behind it. */
  dialog(slide, pen) {
    const { look, top, room, text, box, disc, icon, step } = pen, behind = slide.items || [], w = behind.length ? 6.85 : 11.7, h = Math.min(room, 4.6), y0 = top + 0.44, all = h - 0.44, own = Math.min(all * 0.36, Math.max(0.8, heightOf(slide.text, 20, false, w - 1.9) + 0.34)), y1 = y0 + own + 0.2, rest = all - own - 0.2, bubble = w - 0.75, ink = inkOn(look.moment, look);
    text(t("For example"), { x: 0.8, y: top - 0.06, w, h: 0.38, size: 17, min: 14, bold: true, color: look.soft }); const said = pen.fit([slide.text], { w: bubble - 0.5, h: own - 0.2, size: 21, min: 14 }), points = slide.points || [], lines = [slide.answer, ...points], size = (() => { for (let s = 22; s > 14; s--) if (lines.reduce((sum, x, i) => sum + heightOf(x, s, !i, bubble - (i ? 0.9 : 0.5)) + 0.08, 0) <= rest - 0.3) return s; return 14; })();
    step(slide.who || t("You write"), () => { disc(0.8, y0 + 0.08, 0.56, 0.56, look.near, "Sign"); icon("person", 0.94, y0 + 0.22, 0.28, inkOn(look.near, look)); box(1.55, y0, bubble, own, look.tint, "Question"); text(slide.text, { x: 1.8, y: y0 + 0.1, w: bubble - 0.5, h: own - 0.2, size: said, min: said, valign: "middle" }); });
    step(slide.answer, () => { disc(0.8, y1 + 0.08, 0.56, 0.56, look.sun, "Sign"); icon("chat", 0.94, y1 + 0.22, 0.28, inkOn(look.sun, look)); box(1.55, y1, bubble, rest, look.moment, "Answer"); let y = y1 + 0.15;
      lines.forEach((one, i) => { const high = heightOf(one, size, !i, bubble - (i ? 0.9 : 0.5)); if (i) icon("check", 1.82, y + 0.05, 0.24, ink); text(one, { x: i ? 2.2 : 1.8, y, w: bubble - (i ? 0.9 : 0.5), h: high + 0.02, size, min: size, bold: !i, color: ink }); y += high + 0.08; }); });
    if (!behind.length) return; const x = 7.95, wide = 4.55, gap = 0.16, each = (all - gap * (behind.length - 1)) / behind.length, [heads, bodies] = pairFit(behind.map((b) => [b.name, b.text]), { w: wide - 0.5, h: each - 0.16, size: 22, min: 15, ratio: 0.94, bold: [true, false] }); text(t("What works behind it"), { x, y: top - 0.06, w: wide, h: 0.38, size: 17, min: 14, bold: true, color: look.soft });
    behind.forEach((b, i) => step(b.name, () => { const y = y0 + i * (each + gap), high = heightOf(b.name, heads, true, wide - 0.5), start = y + Math.max(0.08, (each - high - heightOf(b.text, bodies, false, wide - 0.5)) / 2); box(x, y, wide, each, look.tint, "Behind it"); text(b.name, { x: x + 0.25, y: start, w: wide - 0.5, h: high + 0.02, size: heads, min: heads, bold: true, color: look.ink }); text(b.text, { x: x + 0.25, y: start + high, w: wide - 0.5, h: Math.max(0.25, y + each - 0.08 - start - high), size: bodies, min: bodies }); }));
  },
  /* The same rule in several situations: who it is, what is known, and what follows. */
  cases(slide, pen) {
    const { look, top, room, text, box, disc, icon, path, step } = pen, n = slide.items.length, gap = 0.3, w = (11.7 - gap * (n - 1)) / n, inner = w - 0.5, h = Math.min(room, 4.5), low = Math.max(1.05, h * 0.34), up = h - low - 0.42, sign = 0.6, [heads, bodies] = pairFit(slide.items.map((x) => [x.name, x.text]), { w: inner, h: up - sign - 0.42, size: 24, min: 15, ratio: 0.9, bold: [true, false] }), ends = pen.fit(slide.items.map((x) => x.result), { w: inner, h: low - 0.2, size: 22, min: 14, bold: true });
    slide.items.forEach((item, i) => step(item.name, () => { const x = 0.8 + i * (w + gap), star = slide.star === i, fill = star ? look.sun : look.moment, high = heightOf(item.name, heads, true, inner), y1 = top + 0.3 + sign, y2 = top + h - low, cx = x + w / 2;
      box(x, top, w, up, look.tint, "Case"); disc(x + 0.25, top + 0.2, sign, sign, look.near, "Sign"); icon(Object.hasOwn(ICONS, item.icon || "") ? item.icon : "person", x + 0.25 + sign * 0.24, top + 0.2 + sign * 0.24, sign * 0.52, inkOn(look.near, look)); text(item.name, { x: x + 0.25, y: y1, w: inner, h: high + 0.02, size: heads, min: heads, bold: true, color: look.ink }); text(item.text, { x: x + 0.25, y: y1 + high, w: inner, h: Math.max(0.25, top + up - 0.08 - y1 - high), size: bodies, min: bodies });
      path(polygon([cx - 0.18, top + up + 0.1], [cx + 0.18, top + up + 0.1], [cx, top + up + 0.32]), look.soft, "Way"); box(x, y2, w, low, fill, "What follows"); text(item.result, { x: x + 0.25, y: y2 + 0.1, w: inner, h: low - 0.2, size: ends, min: ends, bold: true, align: "center", valign: "middle", color: inkOn(fill, look) }); }));
  },
  /* What changes, line by line: how it is, and how it will be. */
  shift(slide, pen) {
    const { look, top, room, text, box, path, step } = pen, n = slide.items.length, gap = 0.14, h = Math.min(1.05, (room - 0.46 - gap * (n - 1)) / n), first = 2.5, w = 4.25, x1 = 0.8 + first + 0.15, x2 = 12.5 - w, heads = pen.fit(slide.items.map((x) => x.name), { w: first, h: h - 0.1, size: 21, min: 14, bold: true }), bodies = pen.fit(slide.items.flatMap((x) => [x.before, x.after]), { w: w - 0.44, h: h - 0.14, size: 20, min: 14 }), ink = inkOn(look.moment, look);
    [[slide.names[0], x1], [slide.names[1], x2]].forEach(([name, x], i) => text(name, { x, y: top - 0.06, w, h: 0.4, size: 19, min: 14, bold: true, valign: "middle", color: i ? look.accent : look.soft }));
    slide.items.forEach((item, i) => step(item.name, () => { const y = top + 0.44 + i * (h + gap), m = y + h / 2; text(item.name, { x: 0.8, y: y + 0.05, w: first, h: h - 0.1, size: heads, min: heads, bold: true, valign: "middle", color: look.ink });
      box(x1, y, w, h, look.tint, "Before"); text(item.before, { x: x1 + 0.22, y: y + 0.07, w: w - 0.44, h: h - 0.14, size: bodies, min: bodies, valign: "middle" }); path(polygon([x1 + w + 0.17, m - 0.15], [x1 + w + 0.38, m], [x1 + w + 0.17, m + 0.15]), look.soft, "Way"); box(x2, y, w, h, look.moment, "After"); text(item.after, { x: x2 + 0.22, y: y + 0.07, w: w - 0.44, h: h - 0.14, size: bodies, min: bodies, valign: "middle", color: ink }); }));
  },
  /* No benefit without a way to see it: what is counted, where it stands today, and what it should reach. */
  measures(slide, pen) {
    const { look, top, room, text, box, disc, icon, step } = pen, n = slide.items.length, gap = 0.16, h = Math.min(1.25, (room - 0.44 - gap * (n - 1)) / n), cols = [[0.8, 4.2], [5.25, 3.05], [8.55, 1.85], [10.6, 1.7]], names = [t("What gets better"), t("What is counted"), t("Today"), t("Goal")], open = [t("Count it before the start"), t("Set it after the first count")];
    const heads = pen.fit(slide.items.map((x) => x.name), { w: cols[0][1] - 1.05, h: h - 0.12, size: 21, min: 14, bold: true }), says = pen.fit(slide.items.map((x) => x.text), { w: cols[1][1], h: h - 0.12, size: 19, min: 14 }), known = (x) => x && x.length <= 18, values = pen.fit(slide.items.flatMap((x) => [x.today, x.goal]).filter(known), { w: cols[3][1], h: h - 0.12, size: 26, min: 16, bold: true });
    names.forEach((name, i) => text(name, { x: cols[i][0] + (i ? 0 : 0.2), y: top - 0.06, w: cols[i][1], h: 0.38, size: 17, min: 14, bold: true, color: look.soft }));
    slide.items.forEach((item, i) => step(item.name, () => { const y = top + 0.4 + i * (h + gap), sq = Math.min(0.6, h - 0.2), cell = (value, k, color) => { const real = known(value); text(value || open[k - 2], { x: cols[k][0], y: y + 0.06, w: cols[k][1], h: h - 0.12, size: real ? values : 16, min: real ? values : 14, bold: real, valign: "middle", color: value ? color : look.soft }); };
      box(0.8, y, 11.7, h, look.tint, "Measure"); disc(0.98, y + (h - sq) / 2, sq, sq, look.sun, "Sign"); icon(Object.hasOwn(ICONS, item.icon || "") ? item.icon : "chart", 0.98 + sq * 0.24, y + (h - sq) / 2 + sq * 0.24, sq * 0.52, inkOn(look.sun, look)); text(item.name, { x: 1.75, y: y + 0.06, w: cols[0][1] - 1.05, h: h - 0.12, size: heads, min: heads, bold: true, valign: "middle", color: look.ink }); text(item.text, { x: cols[1][0], y: y + 0.06, w: cols[1][1], h: h - 0.12, size: says, min: says, valign: "middle" }); cell(item.today, 2, look.ink); cell(item.goal, 3, look.accent); }));
  },
});
/* The request as up to three cards: what happens next, who does it, and by when. */
function nextSteps(slide, pen, y, h) {
  const { look, text, box, disc, step } = pen, n = slide.steps.length, gap = 0.3, w = Math.min(5.7, (11.7 - gap * (n - 1)) / n), inner = w - 0.5, ink = "17252A", foot = (x) => [x.who, x.when].filter(Boolean).join("\n"), feet = pen.fit(slide.steps.map(foot), { w: inner, h: 0.72, size: 18, min: 14 }), dot = 0.46, heads = pen.fit(slide.steps.map((x) => x.name), { w: inner, h: h - dot - 1.05, size: 23, min: 15, bold: true });
  slide.steps.forEach((one, i) => step(one.name, () => { const x = 0.8 + i * (w + gap); box(x, y, w, h, "FFFFFF", "Next step", look.pale); disc(x + 0.25, y + 0.22, dot, dot, look.sun, "Number"); text(String(i + 1), { x: x + 0.25, y: y + 0.22, w: dot, h: dot, size: 18, min: 12, bold: true, align: "center", valign: "middle", color: inkOn(look.sun, look) });
    text(one.name, { x: x + 0.25, y: y + dot + 0.36, w: inner, h: h - dot - 1.05, size: heads, min: heads, bold: true, color: ink }); text(foot(one), { x: x + 0.25, y: y + h - 0.86, w: inner, h: 0.72, size: feet, min: feet, valign: "bottom", color: "4A5960" }); }));
}

/* ---- What such a talk must keep ---- */
const isBriefing = (plan) => plan?.frame?.[0] === "briefing";
const BRIEFING_RULES = `- This is a briefing for people who lead others. Within the first two headlines they hear the answer and the two or three facts that calm or convince them most, such as what it costs, which data it uses and who approves. Look for these in the facts; none of them may be missing or stand only at the end.
- One headline says who keeps control: who may do what, who approves, what is checked. One example is worked through from the request to the result. If it decides about people or cases, one headline shows two or three different ones and what follows for each.
- Every benefit comes with a way to see it: what is counted, where that stands today if it is known, and what it should reach. A figure nobody gave is not invented and not left as a question: the headline says that it is counted before the start.
- Each statement stands once, at the place where it matters most. A reassurance that comes back on every slide sounds like doubt.
- The last headline is the next step or the decision, with who and by when. A note to yourself, such as "to be confirmed", never stands in the talk: say openly what is open and who will answer it, or leave it out.`;
const BRIEFING_SLIDES = `- Designs made for this: "chain" for one piece of work with the role that owns each step, "dialog" for what somebody types and what comes back, "cases" for what follows in different situations, "shift" for how the work changes line by line, "measures" for benefits and how you will see them. "layers" shows how the parts fit together.
- The last slide is an "ask" with "steps": what, who and by when.
- A detail that only some will ask for gets a slide of your own with "extra":true: it stands after the end, for questions. What everybody must know is never "extra".`;
const BRIEFING_REVIEW = `It is a briefing for leaders: is the answer there at once, does any statement come back although it was said, does each benefit have a measure, and does the last slide say who does what by when?`;
/* Words that only the person who makes the slides should read. */
const TO_SELF = /\b(tbc|tbd|tba|to be (confirmed|decided|defined|determined|clarified|validated|checked)|needs? (to be )?(confirmation|confirmed|validation|validated)|please (confirm|check|validate)|still to (confirm|check|validate))\b/i;
const selfNotes = (slide) => leavesOf(slide).filter(({ way, value }) => way[0] !== "from" && typeof value === "string" && TO_SELF.test(value)).map(({ value }) => value);
/* The same statement on two slides, also if a word or two differ. The summary may say what comes later. */
const sayings = (slide) => leavesOf(slide).filter(({ way, value }) => typeof value === "string" && !["from", "unit", "label", "names", "labels", "head"].includes(way[0])).map(({ value }) => ({ text: value, words: new Set(value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 3)) })).filter((x) => x.words.size >= 4);
function echoesOf(slides) {
  const said = [], out = slides.map(() => []);
  slides.forEach((slide, i) => { if (!slide || slide.kind === "summary") return; const mine = sayings(slide); for (const one of mine) { const old = said.find((x) => !against(x.text, one.text) && [...one.words].filter((y) => x.words.has(y)).length / new Set([...one.words, ...x.words]).size >= 0.75); if (old) out[i].push({ at: old.at, text: one.text }); } said.push(...mine.map((x) => ({ ...x, at: i }))); });
  return out;
}
/* Letters that nobody reads from the back of a room. The line at the foot and the marks of a chart don't count. */
const tooSmall = (slide, look) => slideShapes(slide, look).shapes.filter((o) => o.type === "text" && !o.native && o.size < 13.5 && o.y < 6.8 && String(o.text).length > 2).map((o) => o.text);
/* Does the end say who does what by when? A gap such as [add date] doesn't count. */
const clearEnd = (slides) => { const last = slides.filter((x) => !x.extra).at(-1); return last?.kind === "ask" && Boolean(last.steps?.length) && last.steps.every((x) => x.who && x.when && !/\[/.test(`${x.who}${x.when}`)); };
/* Faults the repair gets to know, in words for Claude. */
function briefingFaults(slides, look, plan, i) {
  const slide = slides[i], out = [], own = selfNotes(slide)[0], again = echoesOf(slides)[i][0]; if (own) out.push(`A note to yourself stands on the slide: "${own.slice(0, 80)}". Say what is open and who answers it, or leave it out`);
  if (again) out.push(`Says again what slide ${again.at + 1} already says: "${again.text.slice(0, 80)}". Say it once, where it matters most`); if (!isBriefing(plan)) return out;
  const small = tooSmall(slide, look)[0]; if (small) out.push(`Letters under 14 points: "${small.slice(0, 60)}". Fewer words, or fewer parts`); const end = slides.filter((x) => !x.extra).at(-1); if (slide === end && (slide.kind !== "ask" || !slide.steps?.length)) out.push(`The last slide must be an "ask" with "steps": what, who and by when. Where nobody gave the role or the date, write [add role] or [add date]`); return out;
}
/* The same as rows of the check before it goes out. on: which slides, in words. */
function briefingGates(d, own, look, row, on) {
  const plan = planOf(d), notes = own.filter((x) => selfNotes(x).length), twice = echoesOf(own), again = own.filter((_, i) => twice[i].length), out = [row(!notes.length, t("No note to yourself is left on a slide."), t("Notes to yourself, such as \"to be confirmed\", are left on slides: {list}", { list: on(notes) })), row(!again.length, t("Each statement stands only once."), t("Something that was said before comes back on slides: {list}", { list: on(again) }))];
  if (plan && (isBriefing(plan) || AUDIENCES[plan.who].few) && d.minutes && !isLong(d)) { const n = own.filter((x) => !x.extra).length, most = headlineRange(d.minutes, AUDIENCES[plan.who].few, plan.count)[1] + 2; out.push(row(n <= most, t("The number of slides fits the time."), t("{n} slides are many for {m} minutes. Put details after the end, for questions.", { n, m: d.minutes }))); }
  if (!isBriefing(plan)) return out; const small = own.filter((x) => tooSmall(x, look).length);
  return [...out, row(!small.length, t("All letters are big enough for a room."), t("Letters under 14 points stand on slides: {list}", { list: on(small) })), row(clearEnd(own), t("The end says who does what by when."), t("The end doesn't say who does what by when. Add it on the last slide."))];
}
