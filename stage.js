"use strict";
/* The stage: one presentation on the full screen. Look at it, change it, present it, or rehearse it out loud
   while the notes fade: first all of them, then a few words, then nothing. */
let shelf = null; // where the person's own photos are kept; only they can add any
const stage = { id: "", at: 0, shown: 0, mode: "look", short: false, level: 0, busy: false, run: null, tick: 0, back: null };
const stageDeck = () => data.decks.find((d) => d.id === stage.id);
const stageSlides = () => slidesOf(stageDeck(), stage.short);
const HELP = [w("All my notes"), w("A few words"), w("No notes")];
const minutesText = (secs) => `${Math.floor(secs / 60)}:${pad(Math.floor(secs % 60))}`;

async function openStage(id, mode = "look") {
  const d = data.decks.find((x) => x.id === id);
  if (!d?.slides?.length) return;
  listener.end(); mouth.stop();
  Object.assign(stage, { id, at: 0, shown: 0, mode, short: false, busy: false, run: null, back: document.activeElement });
  stage.level = Math.min(2, Math.max(-1, ...deckTries(d).map((x) => x.level)) + 1);
  $("stage").hidden = false; document.body.classList.add("staged");
  drawStage(); $("stage-close").focus(); if (d.look === "company") mendLook(d.theme, (now) => changeDeck(d, now)).then(() => stage.id === id && drawStage());
  await lettersReady(lookOf(d));
  if (stage.id === id) drawStage();
}
function closeStage() {
  if (stage.mode === "present") return stopPresenting();
  stopRun(); stage.id = "";
  $("stage").hidden = true; document.body.classList.remove("staged");
  drawDecks(); if (stage.back?.isConnected) stage.back.focus();
}
function go(by) {
  const all = stageSlides(), to = Math.max(0, Math.min(all.length - 1, stage.at + by)), steps = stage.mode === "present" && stepped(stageDeck(), all[stage.at]) ? Number($("stage-view").firstChild?.dataset.steps || 0) : 0;
  if (by > 0 && stage.shown < steps) { stage.shown++; return drawStage(); }
  if (to === stage.at) return;
  markSlide(); stage.at = to; stage.shown = by > 0 ? 0 : 99; drawStage();
}
function goTo(number) { markSlide(); stage.at = number - 1; stage.shown = 0; drawStage(); }
/* Only when the saved presentation changes, so that nothing being typed is lost. */
function drawStageIfOpen() { if (!stage.id) return; if (!stageDeck()?.slides?.length) { stage.mode = "look"; return closeStage(); } if (!stage.busy && !$("stage-side").contains(document.activeElement?.closest("form"))) drawStage(); }
function drawStage() {
  const d = stageDeck(), all = stageSlides(), look = lookOf(d);
  stage.at = Math.min(stage.at, all.length - 1);
  const slide = all[stage.at], running = Boolean(stage.run), view = $("stage-view");
  $("stage").className = stage.mode;
  $("stage-title").textContent = { look: d.title, file: t("PowerPoint file"), rehearse: t("Rehearse"), result: t("Rehearse"), present: d.title }[stage.mode];
  $("stage-close").textContent = stage.mode === "look" ? t("Close") : t("Back");
  view.replaceChildren(drawSlide(slide, look, stage.at + 1, { full: !d.plain, onLink: goTo, quiz: stage.mode === "present", ...(stage.mode === "present" && stepped(d, slide) && { shown: stage.shown }) }));
  view.style.setProperty("--back", `#${stage.mode === "present" ? "000000" : "00000000"}`);
  $("stage-count").textContent = t("{n} of {total}", { n: stage.at + 1, total: all.length });
  $("stage-prev").disabled = stage.at === 0; $("stage-next").disabled = stage.at === all.length - 1 && !running;
  $("stage-next").textContent = running && stage.at === all.length - 1 ? t("Finish") : t("Next");
  $("stage-move").hidden = stage.mode === "result" || (stage.mode === "rehearse" && !running);
  const side = $("stage-side");
  side.replaceChildren(...{ look: () => lookSide(d, slide), file: () => fileSide(d), rehearse: () => (running ? runSide(d, slide) : readySide(d)), result: () => resultSide(d), present: () => [] }[stage.mode]());
  if (!running) side.scrollTop = 0;
}
const press = (name, run, className = "") => { const button = el("button", className, name); button.type = "button"; button.onclick = run; return button; };
const line = (...nodes) => { const row = el("div", "row"); row.append(...nodes); return row; };

/* ---- Looking and changing ---- */
function lookSide(d, slide) {
  const out = [line(press(t("Present"), present, "main"), press(t("Rehearse"), () => { stage.mode = "rehearse"; stage.at = 0; drawStage(); }), ...(saver ? [press(t("PowerPoint file"), () => { stage.mode = "file"; outbox.say = ""; drawStage(); $("file-save")?.focus(); })] : []))];
  const talkBox = el("div", "talk-box"); out.push(talkBox);
  // Changing it by asking, or by hand
  const desk = desks[d.id], form = el("form", "wish"), wish = el("textarea"); form.append(el("h3", "", desk ? t("Is there anything else?") : t("Tell me what to change")), wish); wish.id = "stage-wish"; wish.rows = 2; wish.maxLength = 900; wish.placeholder = t("For example: too long, make it six slides and add one about the costs"); wish.setAttribute("aria-label", t("Tell me what to change")); wish.oninput = () => fit(wish);
  const state = el("p", "soft"); state.setAttribute("role", "status");
  const ask = async (fresh) => {
    const text = string(wish.value, 900); if (!text) return wish.focus();
    if (stage.busy || !sample) return sample ? undefined : toast(t("Open this page in Claude while signed in to do this."));
    stage.busy = true; form.querySelectorAll("button, textarea").forEach((x) => { x.disabled = true; }); state.textContent = t("Working");
    const id = d.id, at = slide.at;
    try {
      const made = await askSlide(d, at, text, fresh), now = data.decks.find((x) => x.id === id);
      stage.busy = false;
      if (now) { if (fresh) await changeSlides(now, now.slides.toSpliced(at + 1, 0, made), t("Slide added.")); else if (await changeSlide(now, at, made)) explainAgain(id); if (fresh && stage.id === id) { stage.at++; drawStage(); } }
    } catch (error) { stage.busy = false; form.querySelectorAll("button, textarea").forEach((x) => { x.disabled = false; }); state.textContent = error?.code === "invalid_json" ? (slide.keep?.length ? t("I found nothing that keeps what you protected. Take the protection off, or ask for something else.") : t("That didn't come back complete. Please try again.")) : why(error); }
  };
  const whole = () => { const text = string(wish.value, 900); if (!text) return wish.focus(); editTalk(d, text, slide.at); };
  form.onsubmit = (event) => { event.preventDefault(); whole(); };
  const picks = el("div", "row picks"); EDIT_WISHES.forEach((name) => picks.append(press(t(name), () => { wish.value = t(name); fit(wish); wish.focus(); })));
  form.append(...(desk ? [] : [picks]), line(el("button", "main", t("Change the slides")), ...(slide.at < 0 || desk ? [] : [press(t("Only change this slide"), () => ask(false), "")]), ...(slide.at > -2 && d.slides.length < mostSlides(d) && !desk ? [press(t("Add it as a new slide"), () => ask(true), "link")] : [])), state);
  talkBox.append(...reviewBox(d), ...deskBox(d), ...(desk?.busy ? [] : [form]));
  const gaps = slide.at < 0 ? [] : holesIn(slide);
  if (gaps.length) out.push(el("p", "late", t("Still to fill in here: {list}", { list: gaps.join(", ") })));
  if (slide.at >= -1) out.push(...proofBox(d, slide));
  if (slide.notes) { const box = el("section"); box.append(el("h3", "", t("What you say")), el("p", "", slide.notes)); if (slide.sum) box.append(el("p", "soft", t("How this is worked out: {sum}", { sum: slide.sum }))); if (canSpeak()) box.append(press(t("Listen"), () => { mouth.stop(); mouth.wake(); mouth.say(slide.notes); }, "link")); out.push(box); }
  if (slide.at < -1) { out.push(el("p", "soft", slide.at === -8 ? t("The app makes this page. It leads to the slides after the end, and each of them leads back here.") : t(OWN_PAGES[slide.kind]))); return [...out, ...wholeDeck(d, slide.at)]; }
  if (slide.at === -1) out.push(...quickLook(d), ...betterBox(d), ...versionsBox(d), ...planBox(d), ...timeBox(d), ...marksBox(d)); if (slide.at < 0 && workLog[d.id]) out.push(checkedView(d));
  if (slide.at < 0) out.push(el("p", "soft", t("This opening slide is made from the title. Say in one sentence why you are here, then go on.")));
  out.push(...backPart(d)); if (slide.at >= 0) { if (sample) out.push(smartBox(d, slide)); out.push(ideasBox(d, slide)); }
  if (slide.kind === "picture" && shelf) out.push(photoBox(d, slide));
  const hand = el("details"); hand.append(el("summary", "", t("Edit the words")), handForm(d, slide)); hand.open = stage.hand === true; hand.ontoggle = () => { stage.hand = hand.open; }; out.push(hand);
  const more = el("details"); more.append(el("summary", "", t("Move, protect or delete this slide")));
  if (slide.at >= 0) {
    const move = (by) => { const list = [...d.slides], [one] = list.splice(slide.at, 1); list.splice(slide.at + by, 0, one); stage.at += by; changeSlides(d, list); };
    const keepIt = el("label", "check"), tick = keepIt.appendChild(el("input")); tick.type = "checkbox"; tick.checked = Boolean(slide.main); tick.onchange = () => changeSlide(d, slide.at, { ...slideOnly(slide), main: tick.checked }); keepIt.append(t("Keep this slide in the five-minute version"));
    const after = el("label", "check"), last = after.appendChild(el("input")); last.type = "checkbox"; last.name = "extra"; last.checked = Boolean(slide.extra); last.onchange = () => changeSlides(d, d.slides.map((x, i) => (i === slide.at ? { ...x, extra: last.checked } : x)), t("Saved")).then((ok) => { if (ok) { stage.at = Math.max(0, slidesOf(stageDeck()).findIndex((x) => x.at === slide.at)); document.activeElement?.blur(); drawStage(); } }); after.append(t("Put it after the end, only for questions"));
    const parts = Number(drawSlide(slide, lookOf(d)).dataset.steps), slow = el("label", "check"), taps = slow.appendChild(el("input")); taps.type = "checkbox"; taps.name = "tap"; taps.checked = Boolean(slide.tap || d.build); taps.disabled = Boolean(d.build); taps.onchange = () => changeSlide(d, slide.at, { ...slideOnly(slide), tap: taps.checked }); slow.append(ORDERED.includes(slide.kind) ? t("Show its {n} parts one by one when I tap. That helps here, because the order matters", { n: parts }) : t("Show its {n} parts one by one when I tap", { n: parts }));
    const earlier = press(t("Move earlier"), () => move(-1)), later = press(t("Move later"), () => move(1)), gone = press(t("Delete this slide"), () => changeSlides(d, d.slides.toSpliced(slide.at, 1), t("Deleted")), "link");
    earlier.disabled = slide.at === 0 || stage.short; later.disabled = slide.at === d.slides.length - 1 || stage.short; gone.disabled = d.slides.length < 2;
    more.append(keepIt, ...(parts > 1 && editionOf(d) !== "read" ? [slow] : []), after, protectBox(d, slide), line(earlier, later, gone));
  }
  if (slide.at >= 0) out.push(more);
  if (slide.at >= 0 && sample) out.push(press(t("Change the whole talk"), () => { goTo(1); $("better")?.scrollIntoView({ block: "start" }); }, "link"));
  out.push(...foundBox(d), ...(slide.at < 0 ? logBox(d) : [])); if (sample) out.push(askedBox(d));
  more.open = stage.more === true; more.ontoggle = () => { stage.more = more.open; };
  return [...out, ...wholeDeck(d, slide.at)];
}
/* What holds for the whole presentation: looks, how much it explains, how it appears, the short version, a second look. */
/* Right after the draft: its own opening slide in other styles. The colours of an organisation stay. */
function quickLook(d) {
  if (!d.slides?.length) return []; const box = el("section"), own = d.look === "company" && d.theme ? { look: "company", theme: d.theme } : { look: d.look }, now = Object.hasOwn(TALK_STYLES, d.style || "") ? d.style : ""; box.id = "quick-look";
  box.append(el("h3", "", t("Would another style fit better?")), styleCards({ now, first: now || styleFor({ title: d.title, who: d.plan?.who, style: d.plan?.style }, own), own, title: d.title, text: d.sub || "", small: true, few: 4, wide: stage.styles === d.id, more: () => { stage.styles = d.id; drawStage(); } }, (id) => changeDeck(d, styleLook(id, own.theme ? own : {})).then((ok) => { if (ok) lettersReady(lookOf({ ...d, ...styleLook(id, own.theme ? own : {}) })).then(() => stage.id === d.id && drawStage()); }))); return [box];
}
function wholeDeck(d, at = 0) {
  const box = el("details"); box.id = "deck-looks"; const tick = (name, on, change) => { const label = el("label", "check"), input = label.appendChild(el("input")); input.type = "checkbox"; input.checked = on; input.onchange = () => change(input.checked); label.append(name); return label; };
  box.append(el("summary", "", t("Look, organisation and settings")));
  const look = lookBox({ look: d.look, theme: d.theme || null }, ({ look: name, theme }) => changeDeck(d, { look: name, theme: theme || null }).then((ok) => { if (ok) { document.activeElement?.blur(); lettersReady(lookOf(d)).then(() => stage.id === d.id && drawStage()); } }), { title: d.title, text: d.sub || "", style: planOf(d)?.style });
  const foot = el("form", "wish"), words = foot.appendChild(el("input")); words.id = "deck-label"; words.maxLength = 40; words.value = d.label || ""; words.placeholder = t("For example: Internal"); words.setAttribute("aria-label", t("Words at the foot of every slide"));
  foot.append(line(el("button", "", t("Put it on every slide")))); foot.onsubmit = (event) => { event.preventDefault(); words.blur(); changeDeck(d, { label: string(words.value, 40) }).then((ok) => ok && toast(t("Saved"))); };
  box.append(look, el("h4", "", t("Words at the foot of every slide")), foot, tick(t("Each slide says at the foot what it means, for people who read it alone"), !d.plain, (on) => changeDeck(d, { plain: !on })), tick(t("Briefing style: white cards, a label above each headline, and the talk's name at the foot"), Boolean(d.dress || d.look === "briefing"), (on) => changeDeck(d, { dress: on, ...(!on && d.style === "briefing" && { style: null }), ...(!on && d.look === "briefing" && { look: "clean" }) }).then((ok) => { if (ok) drawStage(); })), tick(t("Show the parts of a slide one by one when I tap"), Boolean(d.build), (on) => changeDeck(d, { build: on })), el("h4", "", t("Only in the PowerPoint file")), tick(t("The overview shows small pictures of the parts, and PowerPoint zooms into the one you tap"), Boolean(d.zoom), (on) => changeDeck(d, { zoom: on })), tick(t("Steps and branches become SmartArt, so that you can edit them as a list. They then look a little different from here"), Boolean(d.smart), (on) => changeDeck(d, { smart: on })), el("p", "soft small", t("Both follow Microsoft's rules for files, but I haven't been able to try them in a real PowerPoint yet. If yours offers to repair the file, switch them off and save it again.")), line(press(t("Check and improve all slides"), () => { closeStage(); improveSlides(d); $("decks-box").scrollIntoView({ block: "start" }); }, "quiet")));
  box.open = stage.whole === true; box.ontoggle = () => { stage.whole = box.open; };
  return [tick(t("Five-minute version: only {n} slides", { n: slidesOf(d, true).length }), stage.short, (on) => { stage.short = on; stage.at = 0; drawStage(); }), box];
}
/* What the coach found and repaired in its own slides, told openly. */
function checkedView(d) {
  const { seen, notes } = workLog[d.id], box = el("div", "card"), list = el("ul", "checked");
  box.append(el("h3", "", t("What I checked")), el("p", "", `${seen ? t("I looked at every slide as a picture, and checked the space, the sums and the sources.") : t("I read every slide again, and checked the space, the sums and the sources.")} ${notes.length ? t("Then I repaired these:") : t("There was nothing to repair.")}`));
  if (workLog[d.id].retold) { const told = el("div"); told.append(el("h4", "", t("What a newcomer understood")), el("p", "", workLog[d.id].retold), el("p", "soft", t("I let a second reader, who knows nothing about your topic, read only the slides. If this isn't what you mean, change the headline that misled them."))); box.append(told); }
  notes.forEach(({ title, text }) => { const item = list.appendChild(el("li")); item.append(el("b", "", title)); if (text) item.append(el("span", "", text)); }); if (notes.length) box.append(list);
  box.append(el("p", "soft", t("I can still be wrong. Read every slide yourself before others see it.")));
  return box;
}
/* A photo of their own, or a picture drawn by Claude, in place of the signs. A photo stays with this page and is never shown to Claude. */
function photoBox(d, slide) {
  const box = el("div", "photo-box"), file = box.appendChild(el("input")), state = el("p", "soft"); file.type = "file"; file.accept = "image/*"; file.hidden = true; state.setAttribute("role", "status");
  const put = (photo, alt = slide.title) => changeSlide(d, slide.at, { ...slideOnly(slide), photo, alt: photo ? alt : "" });
  file.onchange = async () => {
    const picked = file.files[0]; if (!picked) return; state.textContent = t("Working");
    try {
      const bitmap = await createImageBitmap(picked), scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale); canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const small = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.86)); // drawn anew, so the place and time inside the photo are gone
      const { id } = await shelf.upload(small, { type: "image/jpeg" }); await put(id);
    } catch { state.textContent = t("That picture couldn't be added. Try a JPG or PNG."); }
  };
  box.append(line(press(slide.photo ? t("Choose another photo") : t("Use my own photo"), () => file.click()), ...(slide.photo ? [press(t("Remove this photo"), async () => { const id = slide.photo; if (await changeSlides(d, d.slides.map((x, i) => (i === slide.at ? { ...x, photo: "", alt: "" } : x)))) shelf.delete(id).catch(() => {}); }, "link")] : [])), state, ...artBox(d, slide, put));
  return box;
}
const slideOnly = ({ at, spot, footer, lead, flip, ground, chosen, band, reveal, ...slide }) => ({ ...slide, ...(chosen && { ground: chosen }) });
function changeSlides(d, slides, done = "") {
  keepPast(d);
  return changeDeck(d, { slides, ...(d.marks && { marks: null }) }).then((ok) => { if (!ok) pastOf[d.id].pop(); else if (done) toast(done, () => takeBack({ ...d, slides })); return ok; });
}
function changeSlide(d, at, slide) {
  if (!isSlide(slide)) { toast(t("That isn't complete or correct, so it wasn't saved.")); return Promise.resolve(false); }
  return changeSlides(d, d.slides.map((x, i) => (i === at ? slide : x)), t("Slide changed."));
}
const INSIDE = { value: w("figure"), change: w("change"), x: w("from left to right, 1 to 10"), y: w("from bottom to top, 1 to 10"), from: w("begins at"), to: w("ends at"), mood: w("feeling, 1 bad to 5 good"), lane: w("lane"), goal: w("goal"), before: w("before"), after: w("after"), chance: w("how likely, 1 to 3"), harm: w("how bad, 1 to 3"), time: w("time") };
/* A field for every word and figure on the slide. */
function handForm(d, slide) {
  const form = el("form", "more"), opening = slide.at < 0, parts = opening ? [{ way: ["title"], value: d.title }, { way: ["text"], value: d.sub || "" }] : [...leavesOf(slide), { way: ["notes"], value: slide.notes || "" }, { way: ["cue"], value: slide.cue || "" }, ...(slide.from ? [] : [{ way: ["from"], value: "" }]), ...MUST[editionOf(d)].filter((key) => !slide[key]).map((key) => ({ way: [key], value: "" }))];
  const names = { ...LEAVES, notes: w("What you say"), cue: w("In a few words") };
  const boxes = parts.map(({ way, value }) => {
    const label = el("label"), place = way.filter((x) => typeof x === "number").map((n) => n + 1).join("."), box = el(typeof value === "number" ? "input" : "textarea");
    label.append(el("span", "", `${t(names[way[0]])}${place ? ` ${place}` : ""}${INSIDE[way.at(-1)] && way.length > 1 ? `, ${t(INSIDE[way.at(-1)])}` : ""}`), box); box.value = String(value); box.name = way.join("-");
    if (typeof value === "number") box.inputMode = "decimal"; else { box.rows = 1; box.oninput = () => fit(box); }
    form.append(label); return [way, box, value];
  });
  form.append(line(el("button", "main", t("Save"))));
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (opening) { const title = string(boxes[0][1].value, 180); if (title && await changeDeck(d, { title, sub: string(boxes[1][1].value, 240) })) { document.activeElement?.blur(); toast(t("Slide changed.")); drawStage(); } return; }
    const next = structuredClone(slideOnly(slide));
    for (const [way, box, old] of boxes) { let spot = next; for (const key of way.slice(0, -1)) spot = spot[key]; spot[way.at(-1)] = typeof old === "number" ? Number(box.value.replace(",", ".")) : box.value.trim(); }
    if (next.points) next.points = next.points.filter(Boolean); // an emptied line is taken away
    const before = toLookAt(d, slide); next.check = toLookAt(d, next).filter((x) => slide.check?.includes(x) || !before.includes(x)); // what they looked at stays looked at, what is new doesn't
    if (await changeSlide(d, slide.at, next)) { document.activeElement?.blur(); drawStage(); }
  };
  setTimeout(() => boxes.forEach(([, box]) => box.tagName === "TEXTAREA" && fit(box)));
  form.addEventListener("focusin", () => boxes.forEach(([, box]) => box.tagName === "TEXTAREA" && fit(box)), { once: true });
  return form;
}
async function getFile(event) {
  const d = stageDeck(), button = event.currentTarget;
  const name = button.textContent; button.disabled = true; button.textContent = t("Making the file");
  try { const out = goingOut(d), { file, proof, plain } = await safeFile(out, stage.short); if (plain) toast(t("Zoom and SmartArt didn't come out right, so I made the file without them.")); if (proof.faults.length) { console.warn("The finished file differs:", proof.faults); throw proof; } outbox.say = await saveFile(fileName(d), file) ? proofText(proof) : ""; }
  catch { toast(t("The file couldn't be made. Reload the page and try again.")); }
  if (outbox.say && stage.id === d.id && stage.mode === "file") return drawStage();
  button.disabled = false; button.textContent = name;
}

/* The file with everything that is switched on. If the check finds a fault in it, once more without the extras. */
async function safeFile(d, short) {
  const make = async (x) => { const file = await deckFile(x, short); return { file, proof: await proveFile(file, x, short) }; }; if (!d.smart && !d.zoom) return make(d);
  const first = await make(d).catch((error) => { console.warn("The extras failed:", error); return null; }); if (first && !first.proof.faults.length) return first; if (first) console.warn("The extras differ:", first.proof.faults);
  return { ...await make({ ...d, smart: false, zoom: false }), plain: true };
}

/* ---- Presenting ---- */
function present() {
  stage.mode = "present"; stage.shown = 0; drawStage();
  $("stage").requestFullscreen?.().then(() => { if (stage.mode !== "present") document.exitFullscreen().catch(() => {}); }).catch(() => {}); // where it isn't allowed, the page itself is filled; stopped at once: not stuck in it
  toast(t("Tap the right side to go on and the left side to go back. Tap the top to stop."));
}
function stopPresenting() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); stage.mode = "look"; drawStage(); $("stage-close").focus(); }
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && stage.id && stage.mode === "present") stopPresenting(); });
let touch = null;
$("stage-view").onpointerdown = (event) => { touch = [event.clientX, event.clientY]; };
$("stage-view").onclick = (event) => {
  if (!stage.id || (stage.mode === "rehearse" && !stage.run) || stage.mode === "result") return;
  const box = $("stage-view").getBoundingClientRect(), upright = stage.mode === "present" && box.height > box.width; // on a phone held upright the slide lies on its side
  const across = (point) => (upright ? (point[1] - box.top) / box.height : (point[0] - box.left) / box.width), now = [event.clientX, event.clientY], up = upright ? 1 - (now[0] - box.left) / box.width : (now[1] - box.top) / box.height;
  const moved = touch ? across(now) - across(touch) : 0; touch = null;
  if (stage.mode === "present" && Math.abs(moved) < 0.1 && up < 0.12) return stopPresenting();
  if (Math.abs(moved) >= 0.1) return go(moved < 0 ? 1 : -1);
  go(across(now) < 0.33 ? -1 : 1);
};
$("stage-prev").onclick = () => go(-1);
$("stage-next").onclick = () => (stage.run && stage.at === stageSlides().length - 1 ? finishRun() : go(1));
$("stage-close").onclick = () => { if (stage.mode === "look") return closeStage(); if (stage.mode === "present") return stopPresenting(); stopRun(); stage.mode = "look"; drawStage(); };
document.addEventListener("keydown", (event) => {
  if (!stage.id) return;
  if (event.key === "Escape") { event.preventDefault(); return $("stage-close").click(); }
  if (event.target.closest?.("input, textarea, select") || (event.key === " " && event.target.closest?.("button"))) return;
  if (["ArrowRight", "PageDown", " "].includes(event.key)) { event.preventDefault(); if (stage.mode !== "result") go(1); }
  if (["ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); if (stage.mode !== "result") go(-1); }
});

/* ---- Rehearsing ---- */
const planned = (d) => (stage.short ? 5 : d.minutes || 0) * 60;
function readySide(d) {
  const picks = el("div", "picks"); HELP.forEach((name, i) => { const button = press(t(name), () => { stage.level = i; drawStage(); }); button.setAttribute("aria-pressed", stage.level === i); picks.append(button); });
  const can = canHear() === "free", tries = deckTries(d);
  return [el("h2", "", t("Say it out loud, slide by slide")), el("p", "", t("Speaking it aloud from memory helps more than reading it again. Start with your notes, then take them away.")), picks,
    line(press(can ? t("Start, and listen to me") : t("Start"), () => startRun(can), "main"), ...(can ? [press(t("Only time me"), () => startRun(false), "link")] : [])),
    ...(can ? [el("p", "soft", t("Your browser turns what you say into text. It goes to your coach only when you ask for feedback."))] : []),
    ...(tries.length ? [el("p", "soft", tries.slice(-3).map((x) => [nice(x.date, shortDay), t(HELP[x.level] || HELP[0]), x.secs && minutesText(x.secs)].filter(Boolean).join(", ")).join(". "))] : []),
    line(press(t("Ask me hard questions"), () => leaveFor(() => aloud(() => pitch(d, 1))), "link"))];
}
function startRun(listening) {
  stopRun(); stage.at = 0;
  stage.run = { from: Date.now(), heard: [], before: "", text: "", listening };
  if (listening) {
    rememberStage();
    listener.start({ live: (text) => { if (stage.run) stage.run.text = text; }, done: () => {}, more: () => {}, idle: () => {}, lost: () => {}, back: () => {},
      stop: () => { if (stage.run) { stage.run.listening = false; if ($("stage-ear")) $("stage-ear").textContent = t("I can't hear you here, so I only keep the time."); } } }, () => 36e5, { stay: true });
  }
  stage.tick = setInterval(() => { const clock = $("stage-clock"); if (clock && stage.run) clock.textContent = minutesText((Date.now() - stage.run.from) / 1000); }, 500);
  stayAwake(); drawStage();
}
/* What was said belongs to the slide that was on screen. */
function markSlide() { const run = stage.run; if (!run) return; const words = run.text.slice(run.before.length).trim(); if (words) run.heard.push([stage.at + 1, words]); run.before = run.text; }
function stopRun() { if (stage.run) listener.end(); clearInterval(stage.tick); stage.run = null; try { sessionStorage.removeItem("coach-talk"); } catch { /* only a convenience */ } }
function runSide(d, slide) {
  const time = el("p", "clock"), clock = time.appendChild(el("b", "", minutesText((Date.now() - stage.run.from) / 1000))); clock.id = "stage-clock";
  if (planned(d)) time.append(el("span", "soft", ` ${t("of {time}", { time: minutesText(planned(d)) })}`));
  const ear = el("p", "soft", stage.run.listening ? t("I'm listening. Tap Next when you go on.") : ""); ear.id = "stage-ear";
  const help = [slide.notes || slide.cue || t("Say in one sentence why you are here."), slide.cue || t("Say in one sentence why you are here."), ""][stage.level];
  return [time, ...(help ? [el("p", stage.level === 1 ? "cue-words" : "notes", help)] : []), ear];
}
async function finishRun() {
  markSlide();
  const run = stage.run, d = stageDeck(), secs = Math.max(1, Math.round((Date.now() - run.from) / 1000)), said = run.heard.map(([, text]) => text).join(" "), count = countWords(said), pace = Math.round((count / secs) * 60);
  stopRun();
  stage.result = { secs, level: stage.level, heard: count >= 15 ? run.heard.map(([n, text]) => `${t("Slide {n}", { n })}: ${text}`).join("\n").slice(0, 9000) : "" };
  stage.mode = "result"; drawStage();
  await changeDeck(d, { tries: [...deckTries(d), { id: newId(), date: day(), level: stage.level, secs, ...(pace >= 50 && pace <= 220 && count >= 15 && { pace }), ...(stage.short && { short: true }) }].slice(-20) });
}
function resultSide(d) {
  const { secs, level, heard } = stage.result, goal = planned(d), off = goal ? secs - goal : 0;
  const words = !goal ? t("You took {time}.", { time: minutesText(secs) }) : t("You took {time} of {goal}.", { time: minutesText(secs), goal: minutesText(goal) });
  const next = goal && off > goal * 0.1 ? t("Too long. Cut a slide or a story, don't speak faster.") : goal && off < -goal * 0.6 ? t("That was quick. Did you say every slide out loud?") : goal && off < -goal * 0.35 ? t("Well inside the time. That leaves room for questions.") : goal ? t("That fits.") : "";
  return [el("h2", "", words), ...(next ? [el("p", "", next)] : []),
    line(...(heard ? [press(t("Tell me what to improve"), () => leaveFor(() => pitch(d, 0, heard)), "main")] : []), press(level < 2 ? t("Again, with less help") : t("Once more"), () => { stage.level = Math.min(2, level + 1); stage.mode = "rehearse"; stage.at = 0; drawStage(); }, heard ? "" : "main"), press(t("Ask me hard questions"), () => leaveFor(() => aloud(() => pitch(d, 1))))),
    ...(heard ? [] : [el("p", "soft", canHear() === "free" ? t("I didn't hear enough to give feedback. Choose \"Start, and listen to me\" and speak up.") : t("For feedback on what you say, open this page in Chrome or Safari and let me listen."))])];
}
function leaveFor(work) { stopRun(); stage.mode = "look"; closeStage(); work(); }
/* Allowing the microphone reloads the page; this brings the rehearsal back. */
function rememberStage() { try { sessionStorage.setItem("coach-talk", JSON.stringify({ where: "stage", deck: stage.id, at: Date.now() })); } catch { /* only a convenience */ } }
