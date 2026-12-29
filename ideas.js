"use strict";
/* Design ideas for one slide: other grounds at once, and three other ways to show the same thought when asked.
   Each idea is a finished slide to look at; nothing changes before the person taps one. */
const GROUND_NAMES = { plain: w("White"), soft: w("Soft"), dark: w("Dark"), side: w("Side panel") };
const ideas = { key: "", slides: null, busy: false, say: "" };
const ideaKey = (d, slide) => `${d.id}|${slide.at}|${slide.kind}|${slide.title}`;
/* The grounds this slide can stand on. A picture only changes its side. */
function groundsFor(slide, look) {
  if (look.host || slide.at < 0 || DARK.includes(slide.kind)) return [];
  if (slide.kind === "picture") return [["plain", t("Picture on the right")], ["side", t("Picture on the left")]];
  return Object.keys(GROUND_NAMES).filter((name) => name !== "side" || (SIDE_KINDS.includes(slide.kind) && fitsSide(slide, look))).map((name) => [name, t(GROUND_NAMES[name])]);
}
const onGround = (slide, name) => (slide.kind === "picture" ? { ...slide, flip: name === "side" } : { ...slide, ground: name === "plain" ? "" : name });
function thumb(slide, look, name, chosen, run) { // the button lies over the drawing, so that its own style can't change the slide
  const box = el("div", "thumb"), frame = el("div"), button = el("button", "", name); button.type = "button"; button.onclick = run; if (chosen !== null) button.setAttribute("aria-pressed", String(chosen));
  frame.setAttribute("aria-hidden", "true"); frame.inert = true; frame.append(drawSlide(slide, look)); box.append(frame, button); return box;
}
/* Three slides with the same facts, each in another design. */
async function askIdeas(d, slide) {
  const now = d.slides[slide.at], before = checkOf(d, now), look = lookOf(d), { check, main, ground, ...words } = bareSlide(now);
  const near = [d.slides[slide.at - 1]?.kind, d.slides[slide.at + 1]?.kind].filter(Boolean);
  return askJson(`One slide of a talk should be shown in three other ways, so that the person can choose. The app draws them.

${deckForClaude(d)}
The slide: ${JSON.stringify(words)}
${near.length ? `The slides beside it use: ${near.join(", ")}.` : ""}

Make three slides that prove the same headline with the same facts, each with a different design, none of them "${now.kind}", and rather not the designs of the slides beside it.
- First the design that proves the thought best. Then one that a newcomer understands at a glance, with a drawn place if one fits. Then a bolder one that you would not think of first.
- ${keepRules(now).trim()} No new facts and no new figures. A design that needs figures nobody gave is the wrong one.
The designs, each with its own parts:
${kindList(Object.keys(DESIGNS).filter((name) => name !== now.kind))}
${signList()}
Rules:
- "title" is a full sentence with a claim, under 12 words. It may stay as it is.
${slideRules(d)}
${languageRule()}
Reply with only JSON: {"slides":[{"kind":"...","title":"...", ...the parts of that design..., "notes":"...","cue":"..."}]}`, (reply) => {
    const seen = new Set([now.kind]), out = [];
    for (const one of Array.isArray(reply?.slides) ? reply.slides : []) {
      const made = plain(one) && readSlide({ ...one, notes: one.notes || now.notes, cue: one.cue || now.cue, part: now.part }); if (!made || made.cuts || seen.has(made.kind) || faultsOf(made, look).length) continue;
      const sure = checkOf(d, made); if (broken(now, made).length || newlyOpen(sure, before).length || sure.stray.some((name) => !before.stray.includes(name))) continue; // no figure may appear out of nowhere
      seen.add(made.kind); out.push({ ...made, ...carried(now), check: toLookAt(d, made).filter((x) => (check || []).includes(x) || !toLookAt(d, now).includes(x)) });
    }
    return out.length ? out.slice(0, 3) : null;
  }, { modelTier: "complex", cache: false });
}
function ideasBox(d, slide) {
  const box = el("section"), look = lookOf(d), grounds = groundsFor(slide, look), key = ideaKey(d, slide); if (ideas.key !== key && !ideas.busy) Object.assign(ideas, { key, slides: null, choices: null, say: "", wishSay: "" });
  box.id = "ideas"; box.append(el("h3", "", t("Design ideas")));
  if (grounds.length > 1) { const row = box.appendChild(el("div", "thumbs")), at = slide.kind === "picture" ? (slide.flip ? "side" : "plain") : slide.ground || "plain"; grounds.forEach(([name, label]) => row.append(thumb(onGround(slide, name), look, label, name === at, () => { if (name !== at) changeSlide(d, slide.at, { ...slideOnly(slide), ground: name }); }))); }
  const mine = ideas.key === key, state = el("p", "soft", mine ? ideas.say : ""), row = el("div", "thumbs"); state.setAttribute("role", "status");
  if (mine && ideas.slides) ideas.slides.forEach((one, i) => row.append(thumb({ ...one, lead: slide.lead, ground: "" }, look, t("Idea {n}", { n: i + 1 }), null, () => { ideas.slides = null; ideas.key = ""; const id = d.id; changeSlide(d, slide.at, one).then((ok) => ok && explainAgain(id)); })));
  if (mine && ideas.slides) box.append(el("p", "soft", t("Tap one to use it. The words may differ a little, the facts stay the same.")), row);
  const go = press(mine && ideas.slides ? t("Three more ideas") : t("Three other ways to show this"), async () => {
    if (ideas.busy) return; if (!sample) return toast(t("Open this page in Claude while signed in to do this.")); Object.assign(ideas, { key, busy: true }); go.disabled = true; state.textContent = t("Drawing three ideas");
    try { ideas.slides = await askIdeas(d, slide); ideas.say = ""; } catch (error) { ideas.say = error?.code === "invalid_json" ? t("I found no better way that keeps your facts. Tell me what should be different.") : why(error); }
    ideas.busy = false; if (stage.id === d.id) { drawStage(); $("ideas")?.scrollIntoView({ block: "nearest" }); }
  }); go.id = "ideas-go"; go.disabled = ideas.busy; box.append(line(go), state); return box;
}
