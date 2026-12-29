"use strict";
/* The style of a talk, chosen from real slides before anything is built. A style is more than colours: it says how a slide is
   laid out, how much stands on it and how the opening looks. With the look of an organisation every style keeps its colours,
   letters and logo, and changes only the opening, its drawing and the boxes; else each style has a look of its own. */
const TALK_STYLES = {
  brand: { line: w("Its own colours, shapes and opening slide"), org: {}, show: ["cards", "bars"] },
  corporate: { line: w("Steps, parts and results in a steady order. Fits most meetings"), look: "lagoon", org: {}, show: ["cards", "bars"] },
  briefing: { line: w("White cards and a small label above each headline. For senior leaders"), look: "briefing", org: {}, show: ["cards", "shift"] },
  minimal: { line: w("One thought on a slide, and much empty space"), look: "gazette", org: { cover: "white", scene: "plain", thin: true, lined: true }, show: ["idea", "number"] },
  keynote: { line: w("One big sentence or figure at a time. For a stage"), look: "signal", org: { cover: "dark", scene: "chevron", square: true }, show: ["dark", "number"] },
  data: { line: w("Charts and figures carry the talk"), look: "ocean", org: { cover: "dark", scene: "lines" }, show: ["bars", "kpis"] },
  editorial: { line: w("Big sentences next to full pictures, with strong contrasts"), look: "contour", org: { cover: "white", scene: "contour", lined: true, square: true }, show: ["side", "compare"] },
  lesson: { line: w("Step by step, with examples. For training"), look: "studio", org: { cover: "main", scene: "shapes", square: false }, show: ["path", "cards"] },
  cinema: { line: w("Few words and large pictures, one after the other"), look: "network", org: { cover: "dark", scene: "net" }, show: ["picture", "dark"] },
  consulting: { line: w("The headline is the finding, and the picture proves it"), look: "clean", org: { cover: "white", scene: "quarter", lined: true, square: true }, show: ["bars", "options"] },
  product: { line: w("Shows what goes in, what comes out, one function at a time"), look: "bold", org: { cover: "main", scene: "rings", square: false }, show: ["compare", "path"] },
  technical: { line: w("Exact drawings of parts and connections"), look: "blueprint", org: { cover: "dark", scene: "plan", lined: true, square: true }, show: ["layers", "path"] },
  concept: { line: w("One comparison runs through the whole talk"), look: "horizon", org: { cover: "main", scene: "waves", square: false }, show: ["cycle", "compare"] },
};
const FIRST_STYLES = ["brand", "corporate", "briefing", "minimal", "keynote", "data", "editorial"];
/* Small slides to look at. They speak about the slide itself, so nothing on them is an invented claim. */
const THREE = [{ name: w("First"), text: w("What matters most"), icon: "star" }, { name: w("Second"), text: w("What helps it"), icon: "people" }, { name: w("Third"), text: w("What keeps it going"), icon: "clock" }];
const STYLE_SHOW = {
  cards: { kind: "cards", part: w("The answer first"), title: w("Three things carry the result"), so: w("Start with the first one"), items: THREE, star: 0 },
  bars: { ...TRY_LOOK[2] },
  shift: { kind: "shift", part: w("What changes"), title: w("The work changes line by line"), names: [w("Today"), w("Tomorrow")], items: [{ name: w("First"), before: w("How it is"), after: w("How it will be") }, { name: w("Second"), before: w("How it is"), after: w("How it will be") }, { name: w("Third"), before: w("How it is"), after: w("How it will be") }], so: w("Everybody sees what is new") },
  idea: { kind: "idea", ground: "white", title: w("One thought fills the slide"), text: w("You say the rest") },
  dark: { kind: "idea", ground: "dark", title: w("One thought fills the slide"), text: w("You say the rest") },
  number: { kind: "number", ground: "white", title: w("One figure says it all"), number: "1", label: w("figure on the slide, nothing else"), points: [] },
  side: { kind: "number", ground: "side", title: w("A strong sentence stands beside the figure"), number: "1 : 2", label: w("sentence to picture"), points: [w("An invented example")] },
  kpis: { kind: "kpis", title: w("All figures at one glance"), items: [{ value: "27", label: w("First") }, { value: "64%", label: w("Second") }, { value: "3.5", label: w("Third") }], star: 0, so: w("An invented example") },
  compare: { kind: "compare", title: w("Two sides show the difference"), left: { name: w("Before"), text: w("How it was") }, right: { name: w("Now"), text: w("How it is today") }, so: w("The right side is the one to remember") },
  path: { kind: "path", title: w("One step follows the other"), items: THREE.map(({ name, text }) => ({ name, text })), so: w("The last step is the goal") },
  picture: { kind: "picture", place: "team", mood: "good", title: w("A picture says it faster"), points: [w("You say the rest")] },
  options: { kind: "options", title: w("The second way is the better one"), head: [w("First way"), w("Second way")], rows: [{ name: w("Time"), cells: [w("Longer"), w("Shorter")] }, { name: w("Effort"), cells: [w("More"), w("Less")] }], pick: 1, so: w("An invented example") },
  layers: { kind: "layers", title: w("Every part has its place"), layers: [{ name: w("People"), items: [{ name: w("First"), icon: "people" }, { name: w("Second"), icon: "people" }] }, { name: w("Tools"), items: [{ name: w("Third"), icon: "gear", star: true }] }], links: [], so: w("The lines show what is connected") },
  cycle: { kind: "cycle", title: w("The end is a new beginning"), items: THREE, center: w("Again"), so: w("Each round gets better") },
};

/* ---- What a choice means ---- */
const styleId = (d) => (Object.hasOwn(TALK_STYLES, d.style || "") ? d.style : planOf(d)?.style);
/* The colours of an organisation, dressed for this style. The saved look itself is never changed. */
const styledTheme = (d) => { const theme = themeOf(d); return theme && d.look === "company" && Object.hasOwn(TALK_STYLES, d.style || "") ? { ...theme, ...TALK_STYLES[d.style].org } : theme; };
/* What the presentation keeps. own: the look the person chose, an organisation's or one of the app's. */
const styleLook = (id, own = {}) => ({ style: id, ...(own.look === "company" && own.theme ? { look: "company", theme: own.theme } : { look: own.look && Object.hasOwn(LOOKS, own.look) ? own.look : TALK_STYLES[id].look || "lagoon", theme: null }), dress: id === "briefing" });
const ownLook = () => (data.look?.use ? startLook() : {});
/* Which style suits: the listeners decide, then the words of the topic, else the style of the organisation. */
function styleFor({ title = "", who = "", style = "" }, own = {}) {
  const org = own.look === "company", id = (who && AUDIENCES[who]?.style) || style || LOOK_WORDS.find(([test]) => test.test(title))?.[1] || "corporate";
  return org ? (["briefing", "keynote", "lesson"].includes(id) ? id : "brand") : id === "brand" ? "corporate" : id;
}
function stylesFor(first, org) { const all = [first, ...FIRST_STYLES, ...Object.keys(TALK_STYLES)].filter((id) => id !== (org ? "corporate" : "brand")); return all.filter((id, i) => all.indexOf(id) === i); }
const styleName = (id, own) => (id === "brand" && own?.theme ? t("The style of {name}", { name: own.theme.name }) : t(DIRECTIONS[id].name));

/* ---- The cards ---- */
/* now: the chosen style. own: the look they keep. small: only the opening slide of each. The look of an app that was chosen by hand goes with the chosen style. */
function styleCards({ now, first, own, title = "", text = "", small = false, few = 6, wide = false, more }, choose) {
  const box = el("div", `style-cards${small ? " is-small" : ""}`), org = own.look === "company" && own.theme, all = stylesFor(first, org), shown = wide ? all : [...new Set([...all.slice(0, few), ...(now ? [now] : [])])], heading = title.length > 3 && title.length < 90 ? title : t(TRY_LOOK[0].title);
  const lookFor = (id) => ({ ...styleLook(id, org ? own : id === now ? own : {}), lines: [] });
  const draw = () => box.replaceChildren(...shown.map((id) => {
    const d = lookFor(id), look = lookOf(d), button = press("", () => choose(id), "style-card"), pics = el("span", "style-pics"), name = styleName(id, own), words = el("span", "style-words"); button.dataset.style = id;
    pics.append(...[{ kind: "title", title: heading, text: text || t("Your request, in one line"), ...(d.dress && { over: t("Leadership briefing") }) }, ...(small ? [] : TALK_STYLES[id].show.map((key) => inWords(STYLE_SHOW[key])))].map((slide) => drawSlide(slide, look))); pics.setAttribute("aria-hidden", "true"); pics.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    if (id === first && !small) words.append(el("span", "mine", t("My suggestion"))); words.append(el("b", "", name), ...(small ? [] : [el("span", "soft", t(TALK_STYLES[id].line))])); button.append(pics, words); button.setAttribute("aria-label", `${t("Style: {name}", { name })}. ${t(TALK_STYLES[id].line)}`); button.setAttribute("aria-pressed", String(id === now)); return button;
  }), ...(shown.length < all.length ? [press(t("Show all {n} styles", { n: all.length }), more, "link")] : []));
  draw(); Promise.all(shown.map((id) => lettersReady(lookOf(lookFor(id))))).then(() => box.isConnected && !box.contains(document.activeElement) && draw()); return box;
}

/* ---- The step before the slides ---- */
/* next: what the button says, and what it starts. talk: the title and the listeners, for the pictures and the suggestion. */
function toStyle({ name, run, back = null, note = "", title = "", who = "", style = "", other = null }) {
  Object.assign(maker, { step: "style", next: { name, run, back, note, title, who, style, other }, styleWide: false, trouble: "" }); drawMaker(); $("maker-body").querySelector("h2")?.closest("section")?.focus({ preventScroll: true }); mendLook(startLook().theme);
}
function stylePage() {
  const { next } = maker;
  const place = el("div"), foot = el("div", "style-foot"), state = el("p", "late", maker.trouble), begin = (button, run) => { if (making) { state.textContent = t("I am still working on your slides. Wait until they are ready."); return; } button.disabled = true; Promise.resolve(run()).finally(() => { button.disabled = false; }); }, go = press(next.name, () => begin(go, next.run), "main"), other = next.other && press(next.other.name, () => begin(other, next.other.run)), line2 = el("p", "soft small"); place.id = "style-place"; go.id = "style-go"; state.id = "style-state"; line2.id = "style-now"; state.setAttribute("role", "status"); line2.setAttribute("role", "status");
  const top = el("div", "style-top"); top.append(line2, press(t("Back"), () => (next.back ? next.back() : closeMaker()), "link")); if (other) other.id = "style-other"; foot.append(top, state, go, ...(other ? [other] : [])); setTimeout(() => { drawLook(); drawStyleStep(); });
  return [part(t("Choose a style"), t("A style decides how your slides look and how much stands on them. You can change it later."), lookPart(), place), ...(next.note ? [el("p", "soft small", next.note)] : []), foot];
}
/* What they took last time stands ready the next time; the one that suits this talk stays marked among the cards. */
function lastStyle(own) { const id = [...data.decks].sort((a, b) => b.at - a.at).find((d) => Object.hasOwn(TALK_STYLES, d.style || ""))?.style || "", org = own.look === "company"; return org && id === "corporate" ? "brand" : !org && id === "brand" ? "corporate" : id; }
/* Before they chose one themselves, it is the one of last time, and the first time the style follows the listeners. The style of an organisation needs its look; with the look of one, it stands for the plain professional style. */
function settleFeel(next, own) { if (!maker.feelOwn || !maker.feel || (maker.feel === "brand" && own.look !== "company")) maker.feel = lastStyle(own) || styleFor(next, own); if (maker.feel === "corporate" && own.look === "company") maker.feel = "brand"; }
function drawStyleStep() {
  const place = $("style-place"); if (!place || maker.step !== "style") return; const { next } = maker, own = ownLook(), held = place.contains(document.activeElement);
  if (!maker.feel || (maker.feel === "brand" && own.look !== "company")) maker.feel = lastStyle(own) || styleFor(next, own); if (maker.feel === "corporate" && own.look === "company") maker.feel = "brand";
  place.replaceChildren(styleCards({ now: maker.feel, first: styleFor(next, own), own, title: string(next.title).split("\n")[0], wide: maker.styleWide, more: () => { maker.styleWide = true; drawStyleStep(); } }, (id) => { Object.assign(maker, { feel: id, feelOwn: true }); drawStyleStep(); }));
  $("style-now").textContent = t("Chosen: {name}", { name: styleName(maker.feel, own) }); if (held) place.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
}
/* A saved story whose slides aren't made yet: first the style, then the slides. A style that was chosen already isn't asked again. */
function slidesInStyle(d) {
  if (making || !sample || d.slides?.length || d.style) return makeSlides(d); if (maker.stop) return toast(t("I am still working on your slides. Wait until they are ready."));
  const kept = maker; maker = { ...freshMaker(), on: true, back: document.activeElement, prior: kept }; $("maker").hidden = false; document.body.classList.add("staged");
  toStyle({ name: t("Make the slides"), title: d.title, who: d.plan?.who || "", style: d.plan?.style || "", run: async () => {
    await settleLook(); const id = maker.feel, patch = { ...styleLook(id, ownLook()), ...(planOf(d) && { plan: { ...d.plan, style: id } }) }; if (!(await changeDeck(d, patch))) return; closeMaker(); show("slides"); makeSlides({ ...(data.decks.find((x) => x.id === d.id) || d), ...patch }); $("decks-box").scrollIntoView({ block: "start" });
  } });
}
