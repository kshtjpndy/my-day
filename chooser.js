"use strict";
/* Choosing how the slides look: an organisation's own look (found by name, read from its PowerPoint file, or set by hand)
   or one of the app's looks. The same box stands at the presentation form and on the stage. */
const lookWork = { draft: null, logo: null, say: "", busy: false, old: "", name: "", touched: false }; // a look being made; kept while the page draws itself again
const savedThemes = () => (Array.isArray(data.look?.themes) ? data.look.themes : []);
/* What new presentations start with. */
function startLook() {
  const use = data.look?.use || "", theme = use.startsWith("company:") && savedThemes().find((x) => x.name === use.slice(8));
  return theme ? { look: "company", theme } : { look: Object.hasOwn(LOOKS, use) ? use : "sunrise", theme: null };
}
/* The colours a look by hand starts with. They are the app's, not anybody's: a look that still has them isn't finished. */
const PLAIN = "1F5FA8", isBare = (theme) => theme?.from === "own" && theme.main === PLAIN;
let fixing = null; // the look being finished by itself, if any
const mended = new Set(); // names already finished, or taken back
/* An organisation by its name alone: from the web, else from the colours of its logo. */
async function lookFor(name, blob = null) {
  let theme = null, trouble = null; const colors = blob ? await logoColors(blob).catch(() => null) : null; if (search) try { theme = await findTheme(name, colors?.main); } catch (error) { if (!blob) throw error; trouble = error; }
  if (!theme && colors) theme = { name, ...colors, bright: "", cover: "main", scene: "slant", square: false, title: "dark", font: "Arial", head: "", logo: "", wide: null, from: "own", note: "", sources: [] };
  if (!theme && trouble) throw trouble; if (!theme) throw { say: t("I found no colours for {name}. Add its logo, use its PowerPoint file, or choose the colours yourself.", { name }) };
  return { ...theme, name };
}
/* Keeps a look and puts it to use, also on the presentations that have the look of that name. One tap takes it all back. */
async function useTheme(theme, blob, old, choose = null, asIs = false) {
  fixing = null; // what the person chooses beats what the app is still looking up
  const before = data.look, looks = Object.fromEntries(data.decks.map((d) => [d.id, { look: d.look || "sunrise", theme: d.theme || null }])), was = savedThemes().find((x) => x.name === old || x.name === theme.name); let lost = false;
  if (blob) try { theme = { ...theme, ...(await storeLogo(blob)) }; } catch { lost = true; } else if (!theme.logo && was?.logo && !asIs) theme = { ...theme, logo: was.logo, wide: was.wide };
  if (!(await saveLooks([theme, ...savedThemes().filter((x) => ![theme.name, old].includes(x.name))].slice(0, 8), `company:${theme.name}`))) return null;
  const decks = data.decks.filter((d) => d.look === "company" && d.theme && [old, theme.name].includes(d.theme.name) && JSON.stringify(d.theme) !== JSON.stringify(theme));
  for (const d of decks) await changeDeck(d, { theme });
  if (choose) await choose({ look: "company", theme }); drawLook();
  toast(lost ? t("The logo couldn't be saved. The look is kept without it.") : decks.length ? t("The look of {name} is in use, also on the presentations you already have with it.", { name: theme.name }) : t("The look of {name} is in use.", { name: theme.name }), async () => { await write(() => (before ? db.doc("coach/look").set(before) : db.doc("coach/look").delete())); mended.add(theme.name); for (const d of data.decks) if (looks[d.id] && JSON.stringify(looks[d.id]) !== JSON.stringify({ look: d.look || "sunrise", theme: d.theme || null })) await changeDeck(d, looks[d.id]); drawLook(); if (stage.id) drawStage(); });
  return theme;
}
const logoOf = async (theme) => { if (!theme?.logo) return null; try { const answer = await fetch(photoUrl(theme.logo)); return answer.ok ? await answer.blob() : null; } catch { return null; } };
/* A name that was typed but not tapped, or a look that still has the app's colours: finished without another question. */
async function settleLook() {
  if (fixing) await fixing.done; if (lookWork.busy || lookWork.draft) return; const now = startLook().theme, name = string(lookWork.name, 60) || (isBare(now) && !mended.has(now.name) ? now.name : ""); if (!name) return;
  const same = savedThemes().find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (same && !isBare(same)) { lookWork.name = ""; await saveLooks(savedThemes(), `company:${same.name}`); return; }
  if (!search && !same?.logo) return;
  lookWork.busy = true;
  try { const blob = await logoOf(same), theme = await lookFor(same?.name || name, blob); lookWork.name = ""; lookWork.say = ""; await useTheme(theme, blob, same?.name || ""); }
  catch (error) { lookWork.say = error?.say || why(error); } finally { lookWork.busy = false; }
}
/* Opening something that has an unfinished look finishes it, once per visit. */
async function mendLook(theme, choose = null) {
  if (!isBare(theme) || fixing || lookWork.busy || lookWork.draft || mended.has(theme.name)) return; mended.add(theme.name);
  const same = savedThemes().find((x) => x.name === theme.name); if (same && !isBare(same)) { if (choose) await choose({ look: "company", theme: same }); return; }
  if (!sample) return; let end; const mine = fixing = { done: new Promise((ok) => { end = ok; }) }; lookWork.say = t("Getting the look of {name}. This can take a minute", { name: theme.name }); toast(lookWork.say);
  try { const blob = await logoOf(theme); const found = await lookFor(theme.name, blob); if (fixing !== mine || lookWork.draft) return; await useTheme(found, blob, theme.name, choose); lookWork.say = ""; }
  catch (error) { if (fixing === mine) { lookWork.say = error?.say || why(error); toast(lookWork.say); } } finally { if (fixing === mine) fixing = null; end(); if (!lookWork.busy) drawLook(); }
}
const saveLooks = (themes, use) => write(() => db.doc("coach/look").set({ themes, use }));
const lookTitle = ({ look, theme }) => (look === "company" && theme ? theme.name : look === "own" ? t("My own colour") : t(LOOKS[look]?.name || LOOKS.sunrise.name));
const TRY_LOOK = [
  { kind: "title", title: w("The claim of your talk in one line"), text: w("Your request, in one line") },
  { kind: "cards", title: w("Three things carry the result"), so: w("Start with the first one"), items: [{ name: w("First"), text: w("What matters most"), icon: "star" }, { name: w("Second"), text: w("What helps it"), icon: "people" }, { name: w("Third"), text: w("What keeps it going"), icon: "clock" }], star: 0 },
  { kind: "bars", title: w("The last month was the best one"), so: w("The new way works"), labels: ["1", "2", "3", "4"], values: [12, 15, 19, 27], mark: 3, unit: w("An invented example") },
];
const inWords = (value) => (typeof value === "string" ? (Object.hasOwn(ICONS, value) || /^(title|cards|bars|\d)$/.test(value) ? value : t(value)) : Array.isArray(value) ? value.map(inWords) : plain(value) ? Object.fromEntries(Object.entries(value).map(([key, x]) => [key, inWords(x)])) : value);
const lookDots = (...colors) => { const box = el("span", "dots"); colors.filter(isColor).forEach((hex) => { box.appendChild(el("i")).style.background = `#${hex}`; }); return box; };
const themeDots = (theme) => lookDots(theme.main, theme.second, theme.dark, theme.bright);

/* Which looks suit a talk: its style if there is one, else its words, else the ones that suit most. */
const LOOK_WORDS = [[/software|\bapp\b|data|\bai\b|digital|cyber|cloud|system|technolog|platform/i, "technical"], [/health|climate|nature|food|garden|water|energy|sustainab|school|learn|teach/i, "lesson"], [/launch|product|sale|customer|market|brand/i, "product"], [/cost|budget|finance|revenue|result|report|quarter|figure/i, "consulting"], [/history|book|culture|travel|story|art\b/i, "editorial"], [/idea|vision|future|change/i, "concept"]];
function looksFor(title, style) { const first = DIRECTIONS[style || LOOK_WORDS.find(([test]) => test.test(title || ""))?.[1]]?.looks || [], all = [...first, "lagoon", "studio", "gazette", "horizon", ...Object.keys(LOOKS)]; return all.filter((x, i) => all.indexOf(x) === i); }
/* Real opening slides to choose from, with the words of this talk. A few that suit it come first. */
function coverPicks(now, choose, { title = "", text = "", style = "" } = {}) {
  const box = el("div", "cover-picks"), fits = looksFor(title, style), chosen = Object.hasOwn(LOOKS, now.look || "") ? [now.look] : [], first = [...new Set([...fits.slice(0, 3), ...chosen, ...fits])].slice(0, 4), says = { kind: "title", title: title.length > 3 && title.length < 90 ? title : t(TRY_LOOK[0].title), text: text || (title.length > 3 && title.length < 90 ? "" : t(TRY_LOOK[0].text)) };
  const draw = () => { const list = lookWork.wide ? [...first, ...fits.filter((x) => !first.includes(x))] : first; box.replaceChildren(...list.map((key) => { const button = press("", () => choose({ look: key, theme: null }), "cover-pick"), slide = drawSlide(says, LOOKS[key]); slide.setAttribute("aria-hidden", "true"); slide.querySelectorAll("h2").forEach((x) => x.removeAttribute("id")); button.append(slide, el("span", "", t(LOOKS[key].name))); button.setAttribute("aria-label", t("Look: {name}", { name: t(LOOKS[key].name) })); button.setAttribute("aria-pressed", now.look === key); return button; }), ...(lookWork.wide ? [] : [press(t("Show all {n} looks", { n: fits.length }), () => { lookWork.wide = true; draw(); box.children[4]?.focus({ preventScroll: true }); }, "link")])); };
  draw(); Promise.all(fits.map((key) => lettersReady(LOOKS[key]))).then(() => box.isConnected && draw()); return box;
}
/* now: what is chosen. choose(patch): saves the choice where the box stands. talk: its title and style, for the covers. */
function lookBox(now, choose, talk = {}) {
  const box = el("div", "look-box"), again = () => box.isConnected && box.replaceWith(lookBox(now, choose, talk)); box.again = again;
  const group = (name, nodes) => { const row = el("div", "row looks"); row.append(...nodes); const part = el("div"); part.append(el("h4", "", name), row); part.setAttribute("role", "group"); part.setAttribute("aria-label", name); return part; };
  const pick = (name, on, dots, run) => { const button = press("", run); button.append(dots, name); button.setAttribute("aria-pressed", on); return button; };
  if (lookWork.draft) { box.append(themeForm(now, choose, again)); return box; }
  const mine = savedThemes(), extra = now.look === "company" && now.theme && !mine.some((x) => x.name === now.theme.name) ? [now.theme] : [];
  const ours = [...extra, ...mine].map((theme) => pick(theme.name, now.look === "company" && now.theme?.name === theme.name, themeDots(theme), () => (isBare(theme) ? mend(theme) : choose({ look: "company", theme }))));
  if (ours.length) {
    const part = group(t("Your organisations"), ours), chosen = now.look === "company" ? now.theme : null;
    if (isBare(chosen)) part.append(el("p", "late", t("{name} still has the app's starting colours, not its own.", { name: chosen.name })), line(press(t("Get the look of {name}", { name: chosen.name }), () => mend(chosen), "main")));
    if (chosen) part.append(press(t("Change the look of {name}", { name: chosen.name }), () => { Object.assign(lookWork, { draft: structuredClone(chosen), logo: null, say: "", old: chosen.name, touched: false }); again(); }, "link"));
    box.append(part);
  }
  const find = el("div", "find-look"), label = el("label", "", ours.length ? t("Another organisation") : t("Name of the organisation, such as your employer")), input = el("input"), id = newId();
  input.id = `look-${id}`; label.htmlFor = input.id; input.maxLength = 60; input.value = lookWork.name; input.autocomplete = "organization"; input.oninput = () => { lookWork.name = input.value; }; input.onkeydown = (event) => { if (event.key === "Enter") { event.preventDefault(); seek(); } };
  const state = el("p", "soft", lookWork.say), help = el("p", "soft", search ? t("Only the name is sent to the web search. Even better is a PowerPoint file made with its template: it is read on your device, and only its colours, letters and logo are kept.") : t("Use a PowerPoint file made with its template: it is read here on your device, and only its colours, letters and logo are kept.")); state.setAttribute("role", "status"); help.id = `look-help-${id}`; input.setAttribute("aria-describedby", help.id);
  const seek = async () => {
    const name = string(input.value, 60); if (!name) { lookWork.say = t("Type the name of the organisation first."); state.textContent = lookWork.say; input.focus(); return; }
    const same = savedThemes().find((x) => x.name.toLowerCase() === name.toLowerCase()); await mend(same || { name });
  };
  const mend = (theme) => work(t("Getting the look of {name}. This can take a minute", { name: theme.name }), async () => { const logo = await logoOf(theme); return { theme: await lookFor(theme.name, logo), logo, old: theme.name, ready: true }; });
  const work = async (say, run) => {
    if (lookWork.busy) return; Object.assign(lookWork, { busy: true, say }); state.textContent = say; find.querySelectorAll("button").forEach((button) => { button.disabled = true; });
    try { const { theme, logo = null, old = "", ready = false } = await run(); if (ready) { await useTheme(theme, logo, old, choose); Object.assign(lookWork, { say: "", name: "" }); } else Object.assign(lookWork, { draft: theme, logo, say: "", old: "", name: "", touched: false }); }
    catch (error) { lookWork.say = error?.say || (error?.code ? why(error) : t("I couldn't read that file. Open it in PowerPoint, save it as .pptx and try again.")); }
    lookWork.busy = false; document.querySelectorAll(".look-box").forEach((one) => one.again()); // the box may have been drawn anew meanwhile
  };
  const file = el("input"); file.type = "file"; file.accept = ".pptx,.potx"; file.hidden = true; file.setAttribute("aria-label", t("Choose a PowerPoint file")); file.onchange = () => { const picked = file.files[0]; file.value = ""; if (picked) work(t("Reading {file}", { file: picked.name }), () => readTemplate(picked)); };
  const picture = el("input"); picture.type = "file"; picture.accept = "image/png,image/jpeg,image/webp"; picture.hidden = true; picture.setAttribute("aria-label", t("Choose a picture of a slide")); picture.onchange = () => { const picked = picture.files[0]; picture.value = ""; if (picked) work(t("Reading {file}", { file: picked.name }), async () => { const found = await pictureTheme(picked).catch(() => null); if (!found) throw { say: t("I found no colours in this picture. Use a photo or screenshot of one slide.") }; return { theme: { ...found, name: string(input.value, 60) } }; }); };
  const buttons = [...(search ? [press(t("Use the look of this organisation"), seek, "main")] : []), press(t("Use its PowerPoint file"), () => file.click(), "quiet"), press(t("Take the colours of a picture"), () => picture.click(), "quiet"), press(t("Choose the colours myself"), () => { Object.assign(lookWork, { draft: { name: string(input.value, 60), main: PLAIN, second: "", dark: "", bright: "", cover: "main", scene: "slant", square: false, title: "dark", font: "Arial", head: "", logo: "", wide: null, from: "own", note: "", sources: [] }, logo: null, say: "", old: "", name: "", touched: false }); again(); }, "link")];
  if (lookWork.busy) buttons.forEach((button) => { button.disabled = true; });
  find.append(label, input, help, line(...buttons), file, picture, state); box.append(find);
  const covers = el("div"); covers.append(el("h4", "", t("Looks of this app")), coverPicks(now, choose, talk)); covers.setAttribute("role", "group"); covers.setAttribute("aria-label", t("Looks of this app")); if (ours.length) box.append(covers); else box.prepend(covers);
  return box;
}
/* A found or new look, shown on real slides before anything is saved. Everything in it can be changed. */
function themeForm(now, choose, again) {
  const draft = lookWork.draft, form = el("div", "theme-form"), show = el("div", "try-look"), logoUrl = lookWork.logo ? URL.createObjectURL(lookWork.logo) : "";
  const preview = () => { const look = themeLook({ ...draft, name: draft.name || t("Preview") }); show.replaceChildren(...TRY_LOOK.map((slide) => drawSlide(inWords(slide), look))); if (logoUrl) { const mark = el("img", "try-logo"); mark.src = logoUrl; mark.alt = t("The logo from the file"); show.firstChild.append(mark); } };
  const field = (name, input) => { const label = el("label", "", name); label.append(input); return label; };
  const name = el("input"); name.value = draft.name; name.maxLength = 60; name.oninput = () => { draft.name = string(name.value, 60); };
  const colors = el("div", "swatches"); for (const [key, title] of [["main", t("Main colour")], ["second", t("Second colour")], ["dark", t("Dark colour")], ["bright", t("Accent")]]) {
    const input = el("input"), label = el("label", draft[key] ? "" : "is-none", title); input.type = "color"; input.value = `#${draft[key] || "FFFFFF"}`; input.onchange = () => { lookWork.touched = true; draft[key] = hexOf(input.value) === "FFFFFF" ? (key === "main" ? draft.main : "") : hexOf(input.value); label.classList.toggle("is-none", !draft[key]); code.textContent = draft[key] ? `#${draft[key]}` : t("none"); preview(); };
    const code = el("span", "soft", draft[key] ? `#${draft[key]}` : t("none")); label.append(input, code); colors.append(label);
  }
  const choice = (key, names) => { const input = el("select"); for (const [value, text] of Object.entries(names)) { const o = input.appendChild(el("option", "", t(text))); o.value = value; } input.value = draft[key]; input.onchange = () => { draft[key] = input.value; preview(); }; return input; };
  const tick = (title, on, change) => { const label = el("label", "check"), input = label.appendChild(el("input")); input.type = "checkbox"; input.checked = on; input.onchange = () => { change(input.checked); preview(); }; label.append(title); return label; };
  const pickLogo = el("input"); pickLogo.type = "file"; pickLogo.accept = "image/png,image/jpeg"; pickLogo.hidden = true; pickLogo.setAttribute("aria-label", t("Choose a logo")); pickLogo.onchange = () => { const picked = pickLogo.files[0]; if (picked && picked.size < 4e6) { lookWork.logo = picked; draft.logo = ""; if (isBare(draft) && !lookWork.touched) logoColors(picked).then((colors) => { if (colors) { Object.assign(draft, colors); lookWork.touched = true; } }).catch(() => {}).finally(again); else again(); } else if (picked) toast(t("That picture is too big.")); };
  const state = el("p", "soft"); state.setAttribute("role", "status");
  const leave = () => { Object.assign(lookWork, { draft: null, logo: null, say: "" }); if (logoUrl) URL.revokeObjectURL(logoUrl); };
  const keep = press(t("Use this look"), async () => {
    if (!draft.name) { state.textContent = t("Give this look a name, such as the name of the organisation."); name.focus(); return; }
    keep.disabled = true; state.textContent = t("Saving");
    if (isBare(draft) && !lookWork.touched && search) { // the app's own blue is nobody's look
      state.textContent = t("Getting the look of {name}. This can take a minute", { name: draft.name });
      try { const found = await lookFor(draft.name, lookWork.logo || (await logoOf(draft))); Object.assign(draft, found, { logo: draft.logo, wide: draft.wide, corner: found.corner || draft.corner }); }
      catch (error) { keep.disabled = false; state.textContent = error?.say || why(error); return; }
    }
    const blob = lookWork.logo, old = lookWork.old; const theme = await useTheme({ ...draft }, blob, old, choose, true); if (!theme) { keep.disabled = false; state.textContent = ""; return; }
    leave(); drawLook(); again();
  }, "main");
  const drop = lookWork.old && savedThemes().some((x) => x.name === lookWork.old) ? [press(t("Delete this look"), async () => { const old = lookWork.old, before = data.look; if (await saveLooks(savedThemes().filter((x) => x.name !== old), data.look?.use === `company:${old}` ? "sunrise" : data.look?.use || "")) { leave(); toast(t("Look deleted."), () => write(() => db.doc("coach/look").set(before))); drawLook(); again(); } }, "link")] : [];
  const more = el("details"); more.append(el("summary", "", t("Shapes, letters and logo")), field(t("Opening slides"), choice("cover", COVERS)), field(t("Drawing on them"), choice("scene", SCENES)), tick(t("Boxes with sharp corners"), draft.square, (on) => { draft.square = on; }), tick(t("Headlines in the main colour"), draft.title === "main", (on) => { draft.title = on ? "main" : "dark"; }), tick(t("Headlines in regular weight, not bold"), Boolean(draft.thin), (on) => { draft.thin = on; }), tick(t("Logo at the top right"), Boolean(draft.corner), (on) => { draft.corner = on; }),
    field(t("Letters"), choice("font", Object.fromEntries([...new Set([draft.font, ...Object.keys(FACES), ...Object.keys(FREE)])].filter(Boolean).map((x) => [x, x])))),
    ...(shelf ? [line(press(draft.logo || lookWork.logo ? t("Choose another logo") : t("Add a logo"), () => pickLogo.click(), "quiet"), ...(draft.logo || lookWork.logo ? [press(t("Without a logo"), () => { lookWork.logo = null; draft.logo = ""; draft.wide = null; again(); }, "link")] : [])), pickLogo, el("p", "soft", t("Use a logo only if you may, such as your employer's in slides for work. It is never changed or redrawn."))] : []));
  const from = el("div", "soft"); if (draft.from === "web") { from.append(el("p", "", `${t("This is my best match from the web, not an official template. Compare it with slides you know, and correct a colour if it is off.")}${draft.note ? ` ${draft.note}` : ""}`)); if (draft.sources?.length) { const list = from.appendChild(el("ul", "links")); draft.sources.forEach(({ url, title }) => { const a = list.appendChild(el("li")).appendChild(el("a", "", title || url)); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; }); } }
  else if (draft.from === "picture") from.append(el("p", "", t("These colours were counted in your picture. It stayed on your device and is not kept. Choose a drawing and letters that come near it."))); else if (draft.from === "file") from.append(el("p", "", t("These are the colours your file really uses. Is something off? Tap a colour to change it.")));
  else if (isBare(draft) && !lookWork.touched) from.append(el("p", "", t("These are only colours to start with. Add a logo and I take its colours, or tap a colour to change it.")));
  form.append(el("h4", "", draft.name ? t("Is this how {name} looks?", { name: draft.name }) : t("Your own look")), show, field(t("Name"), name), colors, from, more, state, line(keep, press(t("Cancel"), () => { leave(); again(); }, "link"), ...drop));
  preview(); lettersReady(themeLook({ ...draft, name: "x" })).then(() => show.isConnected && preview());
  return form;
}
/* The part of a picture that isn't empty: a logo often comes with a wide white or clear edge. */
function inkBox(bitmap) {
  const k = Math.min(1, 300 / Math.max(bitmap.width, bitmap.height)), w = Math.max(1, Math.round(bitmap.width * k)), h = Math.max(1, Math.round(bitmap.height * k)), canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; const pen = canvas.getContext("2d", { willReadFrequently: true }); pen.drawImage(bitmap, 0, 0, w, h);
  const { data: dots } = pen.getImageData(0, 0, w, h); let [x1, y1, x2, y2] = [w, h, -1, -1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (dots[i + 3] > 20 && Math.min(dots[i], dots[i + 1], dots[i + 2]) < 244) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); } }
  if (x2 < x1) return [0, 0, bitmap.width, bitmap.height]; // white letters on a clear ground: left as it is
  x1 = Math.max(0, x1 - 2); y1 = Math.max(0, y1 - 2); x2 = Math.min(w, x2 + 3); y2 = Math.min(h, y2 + 3); return [x1 / k, y1 / k, (x2 - x1) / k, (y2 - y1) / k];
}
/* The logo as a small picture of its own: drawn once, so nothing hidden in the file goes along. */
async function storeLogo(blob) {
  const bitmap = await createImageBitmap(blob), [x, y, w, h] = inkBox(bitmap), scale = Math.min(1, 900 / Math.max(w, h)), canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale)); canvas.getContext("2d").drawImage(bitmap, x, y, w, h, 0, 0, canvas.width, canvas.height);
  const small = await new Promise((done) => canvas.toBlob(done, "image/png")), { id } = await shelf.upload(small, { type: "image/png" });
  return { logo: id, wide: near2(w / h) };
}
