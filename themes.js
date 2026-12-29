"use strict";
/* The look of an organisation: a few colours, letters, a cover and perhaps a logo become a whole slide look.
   They come from the organisation's own PowerPoint template (exact), from the web (found by Claude, with sources) or by hand. */
const SCENES = { slant: w("Slanting shapes"), blocks: w("Blocks"), arcs: w("Curves"), rings: w("Circles"), lines: w("Fine lines"), plain: w("No drawing") };
const COVERS = { main: w("Main colour"), dark: w("Dark"), white: w("White") };
/* Letters that Office has, each with a free twin of the same width for the screen, so that what fits here fits there. */
const FACES = { Calibri: "Carlito", Arial: "Arimo", Georgia: "Gelasio", Cambria: "Caladea", "Times New Roman": "Tinos" };
/* Letters many organisations use that are free: shown as they are, but a computer without them swaps them in PowerPoint. */
const FREE = { Epilogue: "Epilogue", "Source Sans Pro": "Source Sans 3", "Source Sans 3": "Source Sans 3", "Open Sans": "Open Sans", Lato: "Lato", Roboto: "Roboto", Montserrat: "Montserrat", Poppins: "Poppins", Inter: "Inter" };
const faceOf = (font) => FACES[font] || FREE[font] || (/georgia|serif|times|garamond|minion|cambria|playfair|merriweather|book|roman|tiempos|canela/i.test(font || "") && !/sans/i.test(font) ? "Gelasio" : "Arimo");
const hexOf = (value) => { const hex = string(value, 20).replace(/^#/, "").toUpperCase(); return isColor(hex) ? hex : ""; };
/* How strong a colour is: 0 for greys, up to 1. */
const strength = (hex) => { const n = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return Math.max(...n) - Math.min(...n); };
const apart = (a, b) => Math.hypot(...[0, 2, 4].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
/* Darker, step by step, until it stands out enough from the other colour. */
function until(color, other, least) {
  for (let part = 0; part < 1; part += 0.04) { const now = mixed(color, "000000", part); if (contrast(now, other) >= least) return now; }
  return "1D2327";
}
/* The rules: white space rules, the dark tone carries the words, the main colour appears where it matters and nowhere else, greys do the rest. */
function themeLook(theme) {
  const WHITE = "FFFFFF", main = theme.main, second = isColor(theme.second) ? theme.second : "", bright = isColor(theme.bright) ? theme.bright : "";
  const deepMain = contrast(main, WHITE) >= 7, dark = isColor(theme.dark) && contrast(theme.dark, WHITE) >= 7 ? theme.dark : deepMain ? main : strength(main) > 0.15 && contrast(main, WHITE) < 7 && !second ? until(mixed(main, "20262A", 0.86), WHITE, 11) : until(second || main, WHITE, 9);
  const others = [second, bright].filter((x) => x && apart(x, dark) > 60 && apart(x, WHITE) > 60);
  // What draws the eye on white slides: the main colour, or the brightest other one if the main colour is as dark as the words
  const star = deepMain && apart(main, dark) < 60 ? [...others].sort((a, b) => strength(b) - strength(a))[0] || mixed(main, WHITE, 0.45) : main;
  const words = contrast(star, WHITE) >= 4.5 ? star : contrast(star, WHITE) >= 2.6 ? until(star, WHITE, 4.5) : contrast(second || WHITE, WHITE) >= 4.5 ? second : dark; // a yellow never becomes a brown: the words take the dark tone
  const quiet = (x) => (strength(x) < 0.15 ? until(x, WHITE, 4.6) : x), calm = quiet(others.find((x) => apart(x, star) > 70 && contrast(x, WHITE) >= 3 && apart(x, dark) > 90) || mixed(dark, WHITE, 0.32)), grey = mixed(dark, "8A9299", 0.45);
  const least = (color, n) => until(color, WHITE, n), leaf = least(mixed(grey, WHITE, 0.45), 1.9), pale = least(mixed(grey, WHITE, 0.72), 1.45);
  const cover = theme.cover === "white" ? WHITE : theme.cover === "dark" ? dark : main, on = theme.cover === "white" ? dark : contrast(WHITE, cover) >= 4.4 ? WHITE : contrast(dark, cover) >= 4.4 ? dark : inkOn(cover, { light: WHITE });
  const light = contrast(on, WHITE) < 1.2, show = theme.cover === "white" ? star : [star, ...others, main].find((x) => contrast(x, cover) >= 2.2 && apart(x, cover) > 90) || on;
  const shades = theme.cover === "white" ? [main, contrast(main, WHITE) < 4 ? dark : mixed(main, dark, 0.45), others.find((x) => apart(x, main) > 90 && apart(x, dark) > 90) || mixed(main, WHITE, 0.55)] : light ? [mixed(cover, theme.cover === "dark" ? main : dark, theme.cover === "dark" ? 0.75 : 0.3), mixed(cover, WHITE, 0.16), show] : [mixed(cover, WHITE, 0.35), mixed(cover, dark, 0.12), dark];
  return { name: theme.name, theme, scene: theme.scene || "slant", square: Boolean(theme.square), lined: Boolean(theme.lined), bg: WHITE, ink: mixed(dark, "1B1F22", 0.6), deep: dark, top: theme.title === "main" && contrast(main, WHITE) >= 4.35 ? main : dark, tint: mixed(dark, WHITE, 0.945), near: calm, sun: star, accent: words, leaf, pale, soft: least(mixed(dark, "7A8288", 0.55), 5), light: WHITE, moment: dark,
    tones: [dark, leaf, star, pale], second: contrast(calm, WHITE) >= 3 && apart(calm, words) > 70 ? calm : grey, glow: contrast(star, dark) >= 2.4 ? star : [...others, WHITE].find((x) => contrast(x, dark) >= 3), cover, on, say: contrast(show, cover) >= 4.5 && contrast(show, on) >= 1.3 ? show : contrast(dark, cover) >= 4.5 ? dark : on, thin: Boolean(theme.thin), corner: Boolean(theme.corner), shades, line: theme.cover === "main" ? mixed(cover, light ? "000000" : dark, 0.32) : star, flat: true,
    mark: contrast(star, WHITE) >= 2.2 ? star : words, font: theme.font || "Arial", head: theme.head || theme.font || "Arial", spare: [theme.font || "Arial", theme.head || "Arial"].every((x) => Object.hasOwn(FACES, x)) ? 1 : 1.07, face: faceOf(theme.font || "Arial"), headFace: faceOf(theme.head || theme.font || "Arial") };
}
/* The drawing on the opening and other cover slides. It stays on the right and leaves the words alone. */
function themeScene(look, tools, top) {
  if (LOOK_SCENES[look.scene]) return LOOK_SCENES[look.scene](look, tools, top); // looks.js
  const { rect, path, disc } = tools, [a, b, c] = look.shades, W = WIDE, H = HIGH;
  if (look.scene === "slant") { path(polygon([10.0, 0], [W, 0], [W, H], [7.6, H]), a, "Shape"); path(polygon([11.75, 0], [W, 0], [W, H], [9.9, H], [10.55, 4.3]), b, "Shape"); path(polygon([W, 3.3], [W, H], [10.9, H]), c, "Shape"); }
  else if (look.scene === "blocks") { rect(9.4, 0, W - 9.4, H, a, "Shape"); rect(11.35, 0, W - 11.35, 3.75, b, "Shape"); rect(9.4, 5.6, 1.95, 1.9, c, "Shape"); }
  else if (look.scene === "arcs") { path(`M${W} 0L${W} ${H}L6.9 ${H}C9.9 ${H} 12.1 4.4 ${W} 0Z`, a, "Shape"); path(`M${W} 2.6L${W} ${H}L9.3 ${H}C11.2 ${H} 12.6 5.4 ${W} 2.6Z`, b, "Shape"); path(`M${W} 5.2L${W} ${H}L11.3 ${H}C12.2 ${H} 12.9 6.5 ${W} 5.2Z`, c, "Shape"); }
  else if (look.scene === "lines") { // one folded line, again and again, fading into the ground
    const fold = [[8.9, 3.4], [9.8, 1.7], [10.5, 2.6], [11.9, 1.0], [12.5, 2.2], [W, 1.5]], n = 11;
    for (let i = n - 1; i >= 0; i--) { const thick = i ? 0.05 : 0.11, down = i * 0.46, points = fold.map(([x, y]) => [x, Math.min(H, y + down)]); path(polygon(...points, ...points.map(([x, y]) => [x, Math.min(H, y + thick)]).reverse()), mixed(look.line, look.cover, i ? 0.25 + (i / n) * 0.65 : 0), "Shape"); }
  }
  else if (look.scene === "rings") { disc(8.9, 2.4, 7, 7, a, "Shape"); disc(10.2, 3.7, 4.4, 4.4, b, "Shape"); disc(11.4, 4.9, 2, 2, c, "Shape"); }
}

/* ---- Finding it ---- */
function readTheme(value) {
  if (!plain(value)) return null;
  const main = hexOf(value.main), name = string(value.name, 60), font = (x) => (/^[\p{L}\p{N} .'-]{2,40}$/u.test(string(x)) ? string(x) : "");
  if (!main || !name) return null;
  const theme = { name, main, second: hexOf(value.second), bright: hexOf(value.bright), dark: hexOf(value.dark), cover: Object.hasOwn(COVERS, string(value.cover)) ? value.cover : "main", scene: Object.hasOwn(SCENES, string(value.scene)) ? value.scene : "slant", square: value.square === true, thin: value.thin === true, corner: value.corner === true, title: value.title === "main" ? "main" : "dark", font: font(value.font), head: font(value.head), logo: "", wide: null, from: "own", note: string(value.note, 300), sources: [] };
  if (theme.second === main) theme.second = ""; if (contrast(main, "FFFFFF") < 1.12) return null; // white is a background, not a look
  return theme;
}
const themeAsk = (name, logo = "") => `Find how an organisation's presentations look, so that slides can be drawn in its colours. Today is ${day()}.

Organisation: ${name}${logo ? `
Main colour of its logo, measured in the picture: ${logo}` : ""}

Search for its official brand guidelines, design system, and recent public presentations or annual reports; then for pages that list its brand colours. Prefer the organisation's own pages, and what it uses today over an older look. If the name is short or used by several organisations, take the best known one and say which one in "note". If you find nothing about it, reply {"none":true}. Descriptions of its published slide decks by others help too, for how the slides are built.
Colours: best is a value that you found or know. If you know well which colour it is but found no exact value, give the closest value and set "exact" to false; the app then says so. Reply none only if you don't even know its main colour.
Then judge how its slides look:
- "main": the colour people know it by. "second": the next most used colour, "dark": the dark colour of its text or dark areas, such as black, charcoal or navy, "bright": one more accent. Leave out what it doesn't have; white never belongs here. Name no colour twice.
- "cover": how its opening slides mostly look: "main" (full of the main colour), "dark" or "white".
- "scene": which plain shapes come nearest to its design: "slant" (angles, stars, triangles), "blocks" (squares, straight fields), "arcs" (waves, curves), "rings" (circles, dots), "lines" (thin outlines) or "plain".
- "square": true if its boxes have sharp corners. "title": "main" if its headlines are in the main colour, else "dark". "thin": true if its headlines are in regular weight, not bold. "corner": true if its logo stands at the top right of its slides.
- "font": the typeface of its running text by name, "head": the one of its headlines if that is another one; leave out what you don't know. A typeface that only it owns is of no use here: then name the free or common one it uses in office documents, if known.
After searching, end with only this JSON: {"name":"the organisation, in its short usual form","main":"RRGGBB","exact":true,"second":"","dark":"","bright":"","cover":"main","scene":"slant","square":false,"title":"dark","thin":false,"corner":false,"font":"","head":"","note":"in under 25 words: which organisation, and how sure the colours are"}`;
async function findTheme(name, logo = "") {
  const result = await askWeb(themeAsk(name, logo)), at = result.text.lastIndexOf("{");
  let value = null; try { value = safe(JSON.parse(result.text.slice(at, result.text.lastIndexOf("}") + 1))); } catch { throw { code: "invalid_json" }; }
  if (value.none) return null;
  const near = value.exact === false || !hexOf(value.main); if (near && logo) value.main = logo; // measured beats remembered
  const theme = readTheme(value); if (!theme) throw { code: "invalid_json" };
  const seen = new Set(), sources = (result.sources || []).filter((s) => /^https:\/\//.test(s?.url || "")).map((s) => { try { return { url: string(s.url, 1000), title: string(s.title, 200) || new URL(s.url).host }; } catch { return null; } }).filter((s) => s && !seen.has(s.url) && seen.add(s.url)).slice(0, 4);
  // Only letters that the app can measure; others would be swapped by PowerPoint for something of another width
  const known = (font) => Object.hasOwn(FACES, font) || Object.hasOwn(FREE, font);
  return { ...theme, font: known(theme.font) ? theme.font : faceOf(theme.font) === "Gelasio" ? "Georgia" : "Arial", head: known(theme.head) ? theme.head : "", from: "web", sources, note: near && !logo ? string(`${t("I found no exact value for its main colour, so this is close.")} ${theme.note}`, 300) : theme.note };
}
/* The colours of a logo, counted in the picture itself. Nothing is sent anywhere. */
async function logoColors(blob) {
  const bitmap = await createImageBitmap(blob), canvas = document.createElement("canvas"), side = 96; canvas.width = side; canvas.height = side; const pen = canvas.getContext("2d", { willReadFrequently: true }); pen.drawImage(bitmap, 0, 0, side, side);
  const { data: dots } = pen.getImageData(0, 0, side, side), seen = new Map();
  for (let i = 0; i < dots.length; i += 4) if (dots[i + 3] > 220) { const key = [0, 1, 2].map((k) => dots[i + k] >> 4).join(), one = seen.get(key) || { n: 0, sum: [0, 0, 0] }; one.n++; [0, 1, 2].forEach((k) => { one.sum[k] += dots[i + k]; }); seen.set(key, one); }
  const all = [...seen.values()].sort((a, b) => b.n - a.n).map(({ n, sum }) => ({ n, hex: sum.map((x) => Math.round(x / n).toString(16).padStart(2, "0")).join("").toUpperCase() })).filter(({ n, hex }) => n > 25 && contrast(hex, "FFFFFF") >= 1.12), strong = all.filter(({ hex }) => strength(hex) > 0.25), main = strong[0]?.hex; if (!main) return null;
  return { main, second: strong.find(({ n, hex }) => apart(hex, main) > 110 && n > strong[0].n * 0.12)?.hex || "", dark: all.find(({ hex }) => strength(hex) < 0.25 && contrast(hex, "FFFFFF") >= 7)?.hex || "" };
}
/* A look from a photo or screenshot of one slide: its ground is what runs along its edges, its main colour what is strongest on it. Counted here, nothing is sent. */
async function pictureTheme(blob) {
  const bitmap = await createImageBitmap(blob), canvas = document.createElement("canvas"), W = 160, H = 90; canvas.width = W; canvas.height = H; const pen = canvas.getContext("2d", { willReadFrequently: true }); pen.drawImage(bitmap, 0, 0, W, H); const { data: dots } = pen.getImageData(0, 0, W, H);
  const count = (test) => { const seen = new Map(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (test(x, y)) { const i = (y * W + x) * 4, key = [0, 1, 2].map((k) => dots[i + k] >> 4).join(), one = seen.get(key) || { n: 0, sum: [0, 0, 0] }; one.n++; [0, 1, 2].forEach((k) => { one.sum[k] += dots[i + k]; }); seen.set(key, one); } return [...seen.values()].map(({ n, sum }) => ({ n, hex: sum.map((x) => Math.round(x / n).toString(16).padStart(2, "0")).join("").toUpperCase() })).sort((a, b) => b.n - a.n); };
  const all = count(() => true), edge = count((x, y) => x < 6 || y < 5 || x >= W - 6 || y >= H - 5)[0].hex, strong = all.filter((x) => x.n > 30 && strength(x.hex) > 0.22 && contrast(x.hex, "FFFFFF") >= 1.12).sort((a, b) => b.n * strength(b.hex) - a.n * strength(a.hex)), greys = all.filter((x) => x.n > 30 && contrast(x.hex, "FFFFFF") >= 7);
  const main = strong[0]?.hex || greys[0]?.hex; if (!main) return null; const far = (...from) => strong.find(({ hex }) => from.every((x) => !x || apart(hex, x) > 90))?.hex || "", second = far(main), bright = far(main, second), dark = greys.find(({ hex }) => apart(hex, main) > 40)?.hex || "";
  const cover = contrast(edge, "FFFFFF") < 1.25 ? "white" : apart(edge, main) < 70 ? "main" : contrast(edge, "FFFFFF") >= 7 ? "dark" : "main"; return { ...readTheme({ name: "x", main, second, dark: cover === "dark" && apart(edge, main) >= 70 ? edge : dark, bright, cover, scene: "shapes" }), from: "picture" };
}
/* The organisation's own PowerPoint file: its colours as they are really used, its letters and its logo. */
async function readTemplate(file) {
  if (file.size > 4 * FILE_LIMIT) throw { say: t("That file is too big. The limit is 32 MB.") };
  if (!/\.(pptx|potx)$/i.test(file.name)) throw { say: t("Choose a PowerPoint file (.pptx or .potx).") };
  if (await partsIn(file).catch(() => null)) await safeOrStop(file, { reading: true });
  // A presentation made here says itself which look it has
  const kept = (await unzip(file, /^docProps\/custom\.xml$/))["docProps/custom.xml"], card = kept && new DOMParser().parseFromString(kept, "application/xml").querySelector('property[name="Career coach look"]')?.textContent;
  if (card) try { const theme = readTheme(safe(JSON.parse(card))); if (theme) return { theme: { ...theme, from: "file" }, logo: null, ready: true }; } catch { /* read it like any other file */ }
  const parts = await unzip(file, /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|theme\/theme\d+\.xml|slideMasters\/(_rels\/)?slideMaster\d+\.xml(\.rels)?|slideLayouts\/(_rels\/)?slideLayout\d+\.xml(\.rels)?|slides\/slide\d+\.xml)$/), xml = (name) => (parts[name] ? new DOMParser().parseFromString(parts[name], "application/xml") : null), byName = (node, tag) => [...(node?.getElementsByTagName("*") || [])].filter((x) => x.localName === tag);
  const number = (name) => Number(name.match(/\d+/)?.[0] || 0), relsOf = (name) => Object.fromEntries(byName(xml(name.replace(/([^/]+)$/, "_rels/$1.rels")), "Relationship").map((x) => [x.getAttribute("Id"), { target: x.getAttribute("Target").replace(/^\.\.\//, "ppt/").replace(/^\//, ""), type: x.getAttribute("Type") || "" }]));
  const masters = Object.keys(parts).filter((name) => /slideMasters\/slideMaster/.test(name)).sort((a, b) => number(a) - number(b)), master = masters[0]; if (!master) throw new Error("no master");
  const layouts = Object.values(relsOf(master)).filter((x) => /slideLayout$/.test(x.type)).map((x) => x.target), themeName = Object.values(relsOf(master)).find((x) => /\/theme$/.test(x.type))?.target || "ppt/theme/theme1.xml", design = xml(themeName);
  // The file's own colours, by name
  const scheme = {}; for (const node of byName(design, "clrScheme")[0]?.children || []) { const color = node.children[0]; if (color) scheme[node.localName] = hexOf(color.localName === "sysClr" ? color.getAttribute("lastClr") : color.getAttribute("val")); }
  const map = {}; for (const { name, value } of byName(xml(master), "clrMap")[0]?.attributes || []) map[name] = value;
  // Which colours are really used, and how much: shapes and backgrounds count more than letters, the opening layout most
  const use = new Map(), count = (hex, n) => hex && use.set(hex, (use.get(hex) || 0) + n);
  for (const name of [master, ...layouts, ...Object.keys(parts).filter((x) => /slides\/slide\d/.test(x)).slice(0, 25)]) for (const node of xml(name)?.getElementsByTagName("*") || []) if (["schemeClr", "srgbClr"].includes(node.localName)) {
    const key = node.getAttribute("val"), hex = node.localName === "srgbClr" ? hexOf(key) : scheme[map[key] || key]; if ([...node.children].some((x) => /^lum|^tint|^shade|^alpha/.test(x.localName)) && node.localName === "schemeClr") { count(hex, 0.3); continue; }
    count(hex, node.parentNode?.parentNode?.localName === "bgPr" ? 12 : node.parentNode?.parentNode?.localName === "spPr" ? 4 : 1);
  }
  ["accent1", "accent2", "dk2", "accent3"].forEach((key, i) => count(scheme[key], 3 - i * 0.7));
  const ranked = [...use].map(([hex, n]) => ({ hex, n })).filter(({ hex }) => contrast(hex, "FFFFFF") >= 1.12).sort((a, b) => b.n - a.n), strong = ranked.filter(({ hex }) => strength(hex) > 0.25), main = (strong[0] || ranked[0])?.hex; if (!main) throw new Error("no colours");
  const far = (list, ...from) => list.find(({ hex }) => from.every((x) => !x || apart(hex, x) > 70))?.hex || "", second = far(strong.slice(1), main), dark = [...[scheme.dk2, scheme.dk1].sort((a, b) => (b ? strength(b) > 0.15 : 0) - (a ? strength(a) > 0.15 : 0)), ...ranked.map((x) => x.hex)].find((hex) => hex && (hex !== "000000" || use.get(hex) >= 12) && contrast(hex, "FFFFFF") >= 7) || "1D2327", bright = far(strong.slice(1), main, second);
  const letters = (kind) => { const face = byName(byName(design, `${kind}Font`)[0], "latin")[0]?.getAttribute("typeface") || ""; return /^[\p{L}\p{N} .'-]{2,40}$/u.test(face) ? face : ""; };
  // Letters set by hand all over the file count more than those its theme names
  const set = new Map(); for (const [name, text] of Object.entries(parts)) if (/slide(Layout|Master|s\/)/.test(name)) for (const [, face] of text.matchAll(/<a:latin [^>]*typeface="([^"+][^"]*)"/g)) { const plainName = face.replace(/ (Light|Medium|Semi ?Bold|Demi|Book|Black|Bold|Regular|Roman).*$/i, ""); set.set(plainName, (set.get(plainName) || 0) + 1); }
  const [hand, times] = [...set].sort((a, b) => b[1] - a[1])[0] || ["", 0], uses = Object.values(parts).join("").match(/typeface="\+m[jn]-lt"/g)?.length || 0, byHand = times > 12 && times > uses && /^[\p{L}\p{N} .'-]{2,40}$/u.test(hand) ? hand : "";
  // The opening layout: its ground
  const opening = layouts.map(xml).find((x) => x?.documentElement.getAttribute("type") === "title") || xml(layouts[0]), ground = byName(opening, "bg")[0] || byName(xml(master), "bg")[0], paint = [...(ground?.getElementsByTagName("*") || [])].find((x) => ["schemeClr", "srgbClr"].includes(x.localName)), base = paint ? (paint.localName === "srgbClr" ? hexOf(paint.getAttribute("val")) : scheme[map[paint.getAttribute("val")] || paint.getAttribute("val")]) : "FFFFFF";
  const lead = byName(byName(byName(xml(master), "titleStyle")[0], "lvl1pPr")[0], "defRPr")[0], tone = byName(lead, "solidFill")[0]?.firstElementChild, toneHex = tone ? (tone.localName === "srgbClr" ? hexOf(tone.getAttribute("val")) : scheme[map[tone.getAttribute("val")] || tone.getAttribute("val")]) : "";
  const cover = !base || contrast(base, "FFFFFF") < 1.2 ? "white" : apart(base, main) < 60 ? "main" : "dark", round = Object.keys(parts).some((name) => /slideLayout|slides\//.test(name) && /prst="round/.test(parts[name]));
  // A small picture on the master or on many layouts is the logo
  const pictures = new Map(); for (const name of [master, ...layouts]) { const rels = relsOf(name); for (const pic of byName(xml(name), "pic")) { const id = byName(pic, "blip")[0]; const target = rels[id?.getAttribute("r:embed")]?.target, size = byName(pic, "ext").find((x) => x.getAttribute("cx")), wide = Number(size?.getAttribute("cx")) / 914400, high = Number(size?.getAttribute("cy")) / 914400; if (target && /\.(png|jpe?g)$/i.test(target) && wide < 5 && high < 2.2 && high > 0.1) pictures.set(target, (pictures.get(target) || 0) + (name === master ? 20 : 1)); } }
  const best = [...pictures].sort((a, b) => b[1] - a[1])[0]?.[0]; let logo = null; if (best) try { logo = (await unzip(file, new RegExp(`^${best.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), true))[best]; } catch { logo = null; }
  const theme = readTheme({ name: file.name.replace(/\.\w+$/, "").replace(/[_-]+/g, " ").slice(0, 60), main, second, dark, bright, cover, scene: "blocks", square: !round, title: toneHex && apart(toneHex, main) < 40 ? "main" : "dark", thin: Boolean(lead) && !/^(1|true)$/.test(lead.getAttribute("b") || "") });
  return { theme: { ...theme, font: byHand || letters("minor"), head: byHand || letters("major"), from: "file" }, logo };
}
