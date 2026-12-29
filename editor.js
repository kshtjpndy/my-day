"use strict";
/* Talking to the whole presentation. The person says in their own words what should be different, and Claude works on a copy with
   the tools below: it changes, adds, moves and takes out slides, searches, and gets every fault back at once, so that it can
   repair it. The saved slides stay as they are until the person has seen each change and keeps it. */
const desks = {}; // for each talk: the copy with its changes, or what is being done right now. Gone when the page is closed
const talks = {}; // what was asked and answered, so that "now shorter" is understood
const EDIT_WISHES = [w("Make it shorter"), w("Add a slide about the risks"), w("Explain it to somebody new"), w("Find weak slides and make them better")];
/* A copy to work on. Every slide has a name that stays with it, wherever it moves. */
const newDesk = (d, wish = "") => ({ d, wish, was: JSON.stringify(d.slides), slides: d.slides.map((slide, i) => ({ id: `s${i + 1}`, slide, old: i })), gone: [], talk: {}, more: "", made: 0, log: [], off: new Set(), say: "", open: [], busy: false, stop: null });
const deskDeck = (desk) => ({ ...desk.d, ...desk.talk, slides: desk.slides.map((x) => x.slide) });
const ofDesk = (desk, id) => { const at = desk.slides.findIndex((x) => x.id === String(id)); if (at < 0) throw new Error(`There is no slide "${id}". The slides now: ${desk.slides.map((x) => x.id).join(", ")}`); return at; };
/* Faults this slide has now and didn't have before. */
function newFaults(desk, at, old) {
  const d = deskDeck(desk), now = measureSlides(d.slides, lookOf(d), d, beatOf(d))[at], before = old ? measureSlides(desk.d.slides, lookOf(desk.d), desk.d, beatOf(desk.d))[old.old] || [] : []; return now.filter((x) => !before.includes(x)).slice(0, 5);
}
/* ---- What Claude can do ---- */
const DESK = {
  /* One slide, changed or new. What isn't complete, isn't proven or is protected never gets onto the copy. */
  put_slide(desk, { id, after, slide: value }) {
    if (typeof value === "string") try { value = JSON.parse(value); } catch { /* it is refused below */ }
    const at = id ? ofDesk(desk, id) : -1, place = at >= 0 ? at : ["", "start"].includes(String(after ?? "")) ? 0 : ofDesk(desk, after) + 1, now = at >= 0 ? desk.slides[at] : null, old = now?.slide, kind = string(value?.kind, 20); if (!plain(value)) throw new Error("Send the whole slide as an object in \"slide\".");
    if (!now && desk.slides.length >= mostSlides(desk.d)) throw new Error("This talk is as long as its time allows. Take one out first, or put the thought on another slide.");
    const { photo, alt, ...safeValue } = value, made = readSlide({ ...safeValue, title: safeValue.title || old?.title, notes: safeValue.notes || old?.notes, cue: safeValue.cue || old?.cue, part: safeValue.part || old?.part || desk.slides[Math.max(0, place - 1)]?.slide.part, ground: safeValue.ground || (kind === old?.kind ? old.ground : ""), ...(kind === old?.kind && { photo: old.photo, alt: old.alt }) });
    if (!made) throw new Error(Object.hasOwn(DESIGNS, kind) ? `Not complete for the design "${kind}". It needs: ${DESIGNS[kind].join(". ")}` : `There is no design "${kind}". Choose one from the list.`);
    if (made.cuts) throw new Error(`Too long, so it would be cut off: ${made.cuts.map((x) => `"${x}..."`).join(", ")}. Say it in fewer words.`);
    const hurt = old ? broken(old, made) : []; if (hurt.length) throw new Error(`The person protected this and it must stay exactly as it is: ${hurt.map((x) => ({ words: "every word", data: "every figure", look: "the design" })[x]).join(", ")}. Leave this slide as it is, and say so at the end.`);
    const talk = deskDeck(desk), sure = checkOf(talk, made), before = old ? checkOf(talk, old) : { odd: [], stray: [] }, odd = newlyOpen(sure, before), stray = sure.stray.filter((x) => !before.stray.includes(x));
    if (odd.length) throw new Error(`Nobody gave these figures, or not with this unit: ${odd.join(", ")}. Leave them out, take the known ones with their source in "from", or write [add figure].`); if (stray.length) throw new Error(`This source stands nowhere in the facts: ${stray.join("; ")}. Write the name as the public facts have it, or leave "from" out.`);
    const { cuts, ...clean } = made, body = { ...clean, ...(old ? carried(old) : { main: false }), check: toLookAt(talk, clean) }, entry = now ? { ...now, slide: body } : { id: `n${++desk.made}`, slide: body, old: -1 };
    if (now) desk.slides[at] = entry; else desk.slides.splice(place, 0, entry); desk.log.push(old ? t("Changed: {name}", { name: body.title }) : t("Added: {name}", { name: body.title }));
    const better = newFaults(desk, at >= 0 ? at : place, now); return { done: true, id: entry.id, ...(better.length && { stillToImprove: better }) };
  },
  move_slide(desk, { id, after }) {
    const first = ["", "start"].includes(String(after ?? "")); if (!first) ofDesk(desk, after); if (String(id) === String(after)) throw new Error("A slide can't stand behind itself."); const [one] = desk.slides.splice(ofDesk(desk, id), 1); desk.slides.splice(first ? 0 : ofDesk(desk, after) + 1, 0, one);
    desk.log.push(t("Moved: {name}", { name: one.slide.title })); return { done: true, order: desk.slides.map((x) => x.id) };
  },
  remove_slide(desk, { id, keep_for_questions: later }) {
    const at = ofDesk(desk, id), one = desk.slides[at]; if (later) { desk.slides[at] = { ...one, slide: { ...one.slide, extra: true } }; desk.log.push(t("Put after the end: {name}", { name: one.slide.title })); return { done: true }; }
    if (one.slide.keep?.length) throw new Error("The person protected this slide. It can't be taken out."); if (desk.slides.length < 3) throw new Error("At least two slides stay.");
    desk.slides.splice(at, 1); if (one.old >= 0) desk.gone.push({ ...one, after: desk.slides[at - 1]?.id || "" }); desk.log.push(t("Taken out: {name}", { name: one.slide.title })); return { done: true, left: desk.slides.map((x) => x.id) };
  },
  set_talk(desk, value) {
    const next = {}; for (const [key, most] of [["title", 180], ["sub", 240]]) if (string(value[key])) next[key] = noStop(string(value[key], most)); if (typeof value.foot === "string") next.label = string(value.foot, 40); if (between(value.minutes, 1, 90)) next.minutes = value.minutes; if (typeof value.one_by_one === "boolean") next.build = value.one_by_one;
    if (value.style !== undefined) { if (!Object.hasOwn(TALK_STYLES, string(value.style))) throw new Error(`There is no such style. Choose from: ${Object.keys(TALK_STYLES).join(", ")}`); if (value.style === "brand" && desk.d.look !== "company") throw new Error('"brand" needs the look of an organisation, and this talk has none.'); Object.assign(next, styleLook(value.style, desk.d.look === "company" ? { look: "company", theme: desk.d.theme } : {})); }
    const odd = notProven(checkOf(deskDeck(desk), { kind: "idea", title: next.title || "", text: next.sub || "", notes: "" })); if (odd.length) throw new Error(`Nobody gave these figures: ${odd.join(", ")}.`);
    if (!Object.keys(next).length) throw new Error("Nothing to set. Send title, sub, foot, minutes, style or one_by_one."); Object.assign(desk.talk, next); desk.log.push(t("Changed the title, the style or the settings")); return { done: true };
  },
  async search_web(desk, { question }, signal) {
    const own = `${desk.wish}\n${theirFacts(desk.d.facts)}`, open = desk.d.about || "", [safeWords] = publicOnly([question], 1, own, open); if (!safeWords) throw new Error("This question holds something private, so it wasn't sent. Ask in general words, without names and figures of theirs.");
    desk.log.push(t("Searched: {what}", { what: safeWords })); drawDesk(desk); const { found } = await searchAll([{ prompt: angleAsk(desk.d.about || safeWords, safeWords), read: readAngle, say: safeWords }], signal, () => {}, { own, open }); if (!foundSize(found)) return { found: "Nothing reliable. Go on without it, and don't guess." };
    desk.more = withFinds(found, desk.more || desk.d.found, desk.d.slides); desk.d = { ...desk.d, found: desk.more }; return { found: provenOnly(foundText(found)).slice(0, 6000) };
  },
};
const DESK_SAYS = {
  put_slide: ["Change one slide (id) or add a new one (after: the id it comes behind, or \"start\"). Send the whole slide with all parts of its design. Returns what still to improve, or an error that says why it was refused.", { id: { type: "string" }, after: { type: "string" }, slide: { type: "object", description: "kind, title, the parts of that design, so, notes, cue, from" } }, ["slide"]],
  move_slide: ["Move a slide behind another one (after: its id, or \"start\"). Returns the new order.", { id: { type: "string" }, after: { type: "string" } }, ["id", "after"]],
  remove_slide: ["Take a slide out. With keep_for_questions true it stays, but after the end, for questions.", { id: { type: "string" }, keep_for_questions: { type: "boolean" } }, ["id"]],
  set_talk: ["Set the title, sub (the line below it), foot (words at the foot of every slide), minutes, style, or one_by_one (parts appear on a tap).", { title: { type: "string" }, sub: { type: "string" }, foot: { type: "string" }, minutes: { type: "integer" }, style: { type: "string" }, one_by_one: { type: "boolean" } }, []],
  search_web: ["Search the web for one public fact, figure or case that stands nowhere in the facts. Returns facts with their sources. Only general words: never a person, a customer, or a figure of theirs.", { question: { type: "string" } }, ["question"]],
};
async function useDesk(desk, name, input, signal) { if (signal?.aborted) throw new Error("Stopped."); try { return await DESK[name](desk, plain(input) ? safe(input) : {}, signal); } finally { drawDesk(desk); } }
const deskWeb = (d) => Boolean(search && (d.about || d.found)); // a talk made without a search stays private
const deskAsk = (desk, at, tools) => { const d = deskDeck(desk), past = (talks[d.id] || []).slice(-4), seen = at < 0 ? null : desk.slides.find((x) => x.old === at); return `You are the editor of a presentation. The person tells you what should be different, and you do it${tools ? " with your tools" : ""}, on a copy. They see every change and decide what to keep. The app draws the slides.

${deckForClaude(d)}
The slides, in their order:
${JSON.stringify(desk.slides.map(({ id, slide: x }) => ({ id, ...bareSlide(x), ...(x.keep && { protected: x.keep }), ...(x.extra && { afterTheEnd: true }) })))}
Style: ${styleId(d) || "corporate"}. Styles you may set: ${Object.entries(TALK_STYLES).map(([id, x]) => `${id} (${x.line})`).join("; ")}
${past.length ? `What was said before: ${JSON.stringify(past)}\n` : ""}${desk.goesOn ? "These slides already hold your last changes, which the person sees but hasn't kept yet.\n" : ""}${seen ? `They are looking at slide ${seen.id} now. "This slide" means that one.` : "They are looking at the opening slide."}
What they ask for: ${JSON.stringify(desk.wish)}

How you work:
- Think first about what the wish means for the whole talk, then do it completely: a new thought may need a slide, a changed headline here may contradict a slide there, and a summary must still say what the slides say.
- Change only what the wish concerns. A slide that is good stays as it is. If they ask for weak slides, judge as a strict colleague: a headline without a claim, a list where a picture would prove it, words that any company could use.
- What is protected stays exactly as it is.
- If something can't be done honestly with what is known, don't invent it: do what is possible, and say what you need from them.
${tools ? `- You have only about five rounds. Call several tools in one round. When a tool says what to improve, repair it once in the next round, then finish.${deskWeb(d) ? " Search only if the wish needs a public fact that stands nowhere above, and in the first round." : ""}\n` : ""}The designs, each with its own parts:
${kindList(Object.keys(DESIGNS))}
${signList()}
Rules for slides:
- "title" is a full sentence with a claim, under 12 words. "notes" are what the speaker says, ${noteLength(d)} words.
${slideRules(d)}
${languageRule()}
`; };
const DESK_END = 'Reply with only JSON: {"say":"what you did and why, in one to three plain sentences to the person, under 50 words together","open":["what you need from them, or what you could not do; often empty"]}';
/* Where a view can't lend its functions to Claude, Claude writes down what it wants done, and the page does it. */
async function deskByHand(desk, at, how) {
  let log = [], answer = null; const names = Object.keys(DESK).filter((x) => x !== "search_web" || deskWeb(desk.d));
  for (let round = 0; round < 3; round++) {
    const { images, ...rest } = how; answer = await askJson(`${deskAsk(desk, at, false)}You work in steps. In each step you say what the app should do, and the app tells you how it went. At most three steps; the last one only ends.
What the app can do:
${names.map((x) => `- ${x}: ${DESK_SAYS[x][0]} Input: ${JSON.stringify(DESK_SAYS[x][1])}`).join("\n")}
${log.length ? `What was done already, and how it went: ${JSON.stringify(log).slice(0, 30000)}\nRepair what was refused, or end.` : ""}
Reply with only JSON: {"do":[{"tool":"put_slide","input":{...}}],"say":"what you did and why, in one to three plain sentences to the person, under 50 words together","open":["what you need from them; often empty"]}. An empty "do" ends the work.`, (x) => (plain(x) && (Array.isArray(x.do) || string(x.say)) ? x : null), { ...rest, cache: false, ...(!round && images && { images }) });
    const jobs = (Array.isArray(answer.do) ? answer.do : []).filter((x) => plain(x) && names.includes(x.tool)).slice(0, 14); let again = false; if (!jobs.length) break;
    for (const { tool, input } of jobs) { try { const out = await useDesk(desk, tool, input, how.signal); if (tool === "search_web" || out.stillToImprove) again = true; log.push({ tool, id: input?.id, out }); } catch (error) { if (how.signal.aborted) throw { code: "cancelled" }; if (error?.code) throw error; again = true; log.push({ tool, id: input?.id, refused: String(error?.message || error) }); } }
    if (!again) break;
  }
  return answer;
}
/* The slides as pictures, under the names Claude uses for them. They are sent again in every round, so two sheets are the most. */
async function deskPictures(desk) { const d = deskDeck(desk), look = lookOf(d), list = slidesOf(d).filter((x) => x.at >= 0).map((slide) => ({ slide, name: desk.slides[slide.at].id })), out = []; for (let i = 0; i < list.length && out.length < Math.min(2, eyes); i += 6) out.push(await sheetOf(list.slice(i, i + 6), look)); return out; }
/* ---- One wish, from the words to the changes ---- */
async function editTalk(d, wish, at = -1) {
  if (desks[d.id]?.busy || making) return toast(t("I am still working on your slides. Wait until they are ready.")); if (!sample) return toast(t("Open this page in Claude while signed in to do this."));
  const told = desks[d.id]?.d || d, facts = figures(wish).length && !String(told.facts || "").includes(wish) ? withProof(told, `What they said later: ${wish}`) : "", prior = desks[d.id], stop = new AbortController(), base = facts ? { ...d, facts } : d; // what is shown but not kept yet is worked on further
  const desk = prior ? { ...prior, d: { ...prior.d, ...(facts && { facts }) }, wish, log: [], goesOn: true } : newDesk(base, wish); Object.assign(desk, { busy: true, stop, facts: facts || prior?.facts || "" }); desks[d.id] = desk; drawDesk(desk); keepLit(); let answer = null, trouble = "";
  try {
    await lettersReady(lookOf(d)); const images = eyes ? await deskPictures(desk).catch(() => []) : [], how = { modelTier: "complex", signal: stop.signal, ...(images.length && { images }) };
    if (handsOn) answer = await sample.json(`${deskAsk(desk, at, true)}${DESK_END}`, { ...how, tools: Object.keys(DESK).filter((x) => x !== "search_web" || deskWeb(d)).map((name) => ({ name, description: DESK_SAYS[name][0], inputSchema: { type: "object", properties: DESK_SAYS[name][1], required: DESK_SAYS[name][2] }, execute: (input, context) => useDesk(desk, name, input, context?.signal || stop.signal) })) }).catch((error) => { if (stop.signal.aborted) throw error; if (["tools_unavailable", "invalid_request", "capability_removed"].includes(error?.code) || (shaky(error) && !touched(desk))) { if (!shaky(error)) handsOn = false; return deskByHand(desk, at, how); } if (error?.code === "invalid_json") return null; throw error; });
    else answer = await deskByHand(desk, at, how);
  } catch (error) { trouble = error?.code === "cancelled" ? "" : error?.code === "invalid_json" ? t("That didn't come back complete. Please try again.") : why(error); if (error?.code === "cancelled" && !touched(desk)) { delete desks[d.id]; return drawDesk(desk); } }
  desk.busy = false; letDark(); desk.say = [string(answer?.say, 900), trouble].filter(Boolean).join(" ") || (touched(desk) ? t("Look at each change and keep what you like.") : t("I found nothing to change for that. Tell me which slide you mean, or what it should say.")); desk.open = (Array.isArray(answer?.open) ? answer.open : []).map((x) => string(x, 300)).filter(Boolean).slice(0, 4);
  (talks[d.id] ||= []).push({ they: wish, you: desk.say }); drawDesk(desk, true);
}
let handsOn = false; // whether this view lets Claude call functions of the page
/* ---- What is different ---- */
const sameSlide = (a, b) => JSON.stringify({ ...a, check: null, extra: null }) === JSON.stringify({ ...b, check: null, extra: null });
/* Whether the slides that were there before stand in another order now. */
const moved = (desk) => { const order = desk.slides.filter((x) => x.old >= 0).map((x) => x.old); return order.some((x, i) => i && x < order[i - 1]); };
function rowsOf(desk) {
  const rows = [], { d } = desk; desk.slides.forEach((x, i) => { const old = d.slides[x.old]; if (x.old < 0) rows.push({ key: x.id, name: t("New slide {n}", { n: i + 1 }), made: x.slide, list: [x.slide.title] }); else if (!sameSlide(old, x.slide)) rows.push({ key: x.id, name: t("Slide {n}", { n: x.old + 1 }), old, made: x.slide, list: changesOf(old, x.slide) }); if (old && Boolean(old.extra) !== Boolean(x.slide.extra)) rows.push({ key: `${x.id}-end`, name: t("Slide {n}", { n: x.old + 1 }), list: [t("After the end, for questions: {name}", { name: x.slide.title })] }); });
  desk.gone.forEach((x) => rows.push({ key: x.id, name: t("Slide {n}", { n: x.old + 1 }), old: x.slide, list: [t("Taken out: {name}", { name: x.slide.title })] }));
  if (moved(desk)) rows.push({ key: "order", name: t("Order"), list: desk.slides.map((x, i) => `${i + 1}. ${x.slide.title}`) });
  const { talk } = desk, said = [talk.title && talk.title !== d.title && t("Title: {new}", { new: talk.title }), talk.sub && talk.sub !== d.sub && t("Below the title: {new}", { new: talk.sub }), talk.minutes && talk.minutes !== d.minutes && t("Time: {n} minutes", { n: talk.minutes }), typeof talk.label === "string" && talk.label !== (d.label || "") && t("At the foot: {new}", { new: talk.label || t("nothing") }), typeof talk.build === "boolean" && talk.build !== Boolean(d.build) && (talk.build ? t("Parts appear one by one") : t("Everything appears at once")), talk.style && talk.style !== d.style && t("Style: {name}", { name: styleName(talk.style, { theme: d.theme }) })].filter(Boolean); if (said.length) rows.push({ key: "talk", name: t("The whole presentation"), list: said });
  return rows;
}
const touched = (desk) => rowsOf(desk).length > 0;
/* The slides with only the changes that are ticked. */
function takenFrom(desk) {
  const off = desk.off, { d } = desk; let list = desk.slides.filter((x) => x.old >= 0 || !off.has(x.id)).map((x) => { const old = d.slides[x.old]; if (!old) return x; const base = off.has(x.id) ? old : x.slide, late = off.has(`${x.id}-end`) ? old.extra : x.slide.extra, { extra, ...rest } = base; return { ...x, slide: late ? { ...rest, extra: true } : rest }; });
  if (off.has("order")) { const head = [], packs = []; list.forEach((x) => (x.old >= 0 ? packs.push([x]) : (packs.at(-1) || head).push(x))); list = [...head, ...packs.sort((a, b) => a[0].old - b[0].old).flat()]; } // a new slide stays behind the one it follows
  desk.gone.filter((x) => off.has(x.id)).sort((a, b) => a.old - b.old).forEach((x) => { const before = list.findLastIndex((y) => y.old >= 0 && y.old < x.old); list.splice(before + 1, 0, x); });
  return list.map((x) => x.slide);
}
/* More slides than a talk can hold are never cut off in silence: the person decides which one goes. */
const tooMany = (desk) => Math.max(0, takenFrom(desk).length - Math.max(MOST_SLIDES - 8, desk.d.slides.length)), tooManyText = (n) => t("That is {n} too many slides. Untick a new slide, or tick one that goes. Nothing is cut off without you.", { n });
async function keepDesk(desk) {
  const d = data.decks.find((x) => x.id === desk.d.id); if (!d) return; if (JSON.stringify(d.slides) !== desk.was) { delete desks[d.id]; drawStage(); return toast(t("The slides have changed in the meantime, so I didn't put these in. Please ask again.")); }
  const over = tooMany(desk); if (over) return toast(tooManyText(over));
  const slides = takenFrom(desk).map((x) => ({ ...x })); if (!slides.some((x) => x.main)) slides[slides.length - 1].main = true;
  const patch = { slides, lines: slides.filter((x) => x.kind !== "summary").map((x) => x.title).slice(0, MOST_SLIDES), ...regroup(d, slides), marks: null, ...(desk.off.has("talk") ? {} : desk.talk), ...(desk.facts && { facts: desk.facts }), ...(desk.more && { found: desk.more }) }, before = Object.fromEntries(Object.keys(patch).map((key) => [key, d[key] ?? null]));
  keepPast(d, before); if (!(await changeDeck(d, patch))) return void pastOf[d.id].pop();
  desk.after?.(); delete desks[d.id]; stage.at = Math.min(stage.at, slidesOf({ ...d, ...patch }).length - 1); document.activeElement?.blur(); if (stage.id === d.id) { drawStage(); lettersReady(lookOf({ ...d, ...patch })).then(() => stage.id === d.id && drawStage()); } toast(t("Your changes are in."), () => takeBack({ ...d, ...patch })); explainAgain(d.id);
}
/* ---- On the page ---- */
function drawDesk(desk, look = false) { const form = document.activeElement?.closest("form"), writing = $("stage-side").contains(form) && !form.contains($("stage-wish")); if (stage.id !== desk.d.id || stage.mode !== "look" || writing) return look && toast(t("Your changes are ready. Open the presentation to see them.")); // nothing being typed is lost
  const typed = $("stage-wish")?.value; drawStage(); if (typed && $("stage-wish")) $("stage-wish").value = typed; if (look) $("desk")?.scrollIntoView({ block: "start" }); }
function deskBox(d) {
  const desk = desks[d.id]; if (!desk) return []; const box = el("section", "card"); box.id = "desk"; const said = el("p", "", desk.say); said.setAttribute("role", "status");
  if (desk.busy) { const list = el("ul", "checked"); desk.log.slice(-8).forEach((x) => list.append(el("li", "", x))); box.append(el("h3", "", t("I am working on it")), el("p", "soft", desk.wish)); if (desk.log.length) box.append(list); box.append(el("p", "soft", t("This takes one to three minutes. Your saved slides stay as they are.")), line(press(t("Stop"), () => desk.stop.abort(), "link"))); return [box]; }
  const rows = rowsOf(desk), look = [lookOf(d), lookOf(deskDeck(desk))]; box.append(el("h3", "", rows.length ? desk.title || t("What I would change") : t("My answer")), said); if (desk.open.length) { const list = el("ul", "checked"); desk.open.forEach((x) => list.append(el("li", "", x))); box.append(el("h4", "", t("What I need from you")), list); }
  const end = (name) => press(name, () => { desk.after?.(); delete desks[d.id]; drawStage(); }, "link"); if (!rows.length) { box.append(line(end(t("Close")))); return [box]; }
  box.append(el("p", "soft", t("Nothing is changed yet. Untick what you don't want.")));
  for (const row of rows) {
    const item = el("article", "desk-row"), label = el("label", "check"), tick = label.appendChild(el("input")), list = el("ul", "soft"); tick.type = "checkbox"; tick.name = row.key; tick.checked = !desk.off.has(row.key); tick.onchange = () => { if (tick.checked) desk.off.delete(row.key); else desk.off.add(row.key); mayKeep(); }; label.append(row.name); item.append(label);
    if (row.old || row.made) { const pair = el("div", "pair"); [[row.old, t("Now"), 0], [row.made, t("New"), 1]].forEach(([slide, name, n]) => { if (!slide) return; const one = el("figure"), frame = el("div", "mini"); frame.append(drawSlide(slide, look[n])); frame.inert = true; one.append(frame, el("figcaption", "soft", name)); pair.append(one); }); item.append(pair); }
    row.list.slice(0, 12).forEach((x) => list.append(el("li", "", x))); item.append(list); box.append(item);
  }
  function mayKeep() { const over = tooMany(desk); full.textContent = over ? tooManyText(over) : ""; keep.disabled = Boolean(over) || rows.every((x) => desk.off.has(x.key)); }
  const keep = press(t("Keep the ticked changes"), () => { keep.disabled = true; keepDesk(desk).finally(() => { keep.disabled = false; }); }, "main"); keep.id = "desk-keep"; const full = el("p", "late"); full.setAttribute("role", "status"); mayKeep(); box.append(full, line(keep, end(t("Leave my slides as they are")))); return [box];
}
