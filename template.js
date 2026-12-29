"use strict";
/* The slides inside an organisation's own PowerPoint file (.pptx or .potx): on its own cover, headings, footers, letters and
   colours. The file is read here in the page and goes nowhere. First readHost() finds the layouts and the free area of the
   template; the slides are then drawn anew for that area, and intoHost() puts them into the file in place of its examples. */
const EMU = 914400, REL = NS.r, tagsOf = (node, name) => [...(node?.getElementsByTagName("*") || [])].filter((x) => x.localName === name), firstOf = (node, name) => tagsOf(node, name)[0];
const readXml = (text) => new DOMParser().parseFromString(text, "application/xml"), xmlText = (node) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${new XMLSerializer().serializeToString(node).replace(/^<\?xml[^>]*\?>\s*/, "")}`;
const relsPath = (part) => part ? part.replace(/([^/]+)$/, "_rels/$1.rels") : "_rels/.rels"; // "": the file itself
/* Where a relation leads, as a path inside the file. */
function partAt(from, target) {
  if (target.startsWith("/")) return target.slice(1);
  const way = from.split("/").slice(0, -1); for (const step of target.split("/")) if (step === "..") way.pop(); else if (step !== ".") way.push(step);
  return way.join("/");
}
/* What a file holds: its parts, and where each leads. */
function packageOf(zip) {
  const text = (part) => zip.file(part)?.async("string"), xml = async (part) => { const found = await text(part); return found ? readXml(found) : null; };
  const rels = async (part) => [...((await xml(relsPath(part)))?.getElementsByTagName("*") || [])].filter((x) => x.localName === "Relationship").map((x) => ({ id: x.getAttribute("Id"), type: (x.getAttribute("Type") || "").split("/").pop(), full: x.getAttribute("Type"), outside: x.getAttribute("TargetMode") === "External", target: x.getAttribute("TargetMode") === "External" ? x.getAttribute("Target") : partAt(part, x.getAttribute("Target") || "") }));
  return { zip, text, xml, rels };
}
const slotOf = (shape) => { const ph = firstOf(firstOf(shape, "nvPr"), "ph"); return ph ? { type: ph.getAttribute("type") || "obj", idx: ph.getAttribute("idx") || "", shape } : null; };
const slotsOf = (page) => tagsOf(page, "sp").concat(tagsOf(page, "pic"), tagsOf(page, "graphicFrame")).map(slotOf).filter(Boolean);
const placeOf = (shape) => { const xfrm = firstOf(shape, "xfrm"), off = [...(xfrm?.children || [])].find((x) => x.localName === "off"), ext = [...(xfrm?.children || [])].find((x) => x.localName === "ext"); return off && ext ? { x: Number(off.getAttribute("x")), y: Number(off.getAttribute("y")), w: Number(ext.getAttribute("cx")), h: Number(ext.getAttribute("cy")) } : null; };
const HEAD = ["title", "ctrTitle"], FOOT = ["dt", "ftr", "sldNum"], ONLY_TITLE = /title only|only title|nur titel|titre seul|solo (el )?t[ií]tulo|solo titolo|somente t[ií]tulo|alleen titel|headline only|^title$|^heading$/i, CLOSING = /thank|closing|end|contact|section|divider|chapter|quote|statement/i;

const PROMPT = /click|insert|header|footer|>>|\[|<|x{3}|your |placeholder|klicken|cliquez|haga clic/i;
/* The template: which layouts suit, and where its own slides keep their words. */
async function readHost(file) {
  if (file.size > 60 * 1024 * 1024) throw { say: t("That file is too big. The limit is 60 MB.") };
  if (!/\.(pptx|potx)$/i.test(file.name)) throw { say: t("Choose a PowerPoint file (.pptx or .potx).") };
  if (!window.JSZip) { await loadScript("vendor/pptxgen.min.js"); }
  let zip; try { zip = await window.JSZip.loadAsync(file); } catch { throw { say: t("This file is protected or damaged, so it can't be opened here. In PowerPoint, save a copy without protection and choose that one.") }; } await safeOrStop(file);
  const pack = packageOf(zip), root = (await pack.rels("")).find((x) => x.type === "officeDocument")?.target || "ppt/presentation.xml", deck = await pack.xml(root); if (!deck || deck.documentElement.namespaceURI !== NS.p) throw { say: t("This doesn't look like a normal PowerPoint file. Open it in PowerPoint and save it again as .pptx.") };
  const links = await pack.rels(root), size = firstOf(deck, "sldSz"), wide = Number(size?.getAttribute("cx")) || 12192000, high = Number(size?.getAttribute("cy")) || 6858000;
  const layouts = [];
  for (const id of tagsOf(deck, "sldMasterId")) {
    const master = links.find((x) => x.id === id.getAttributeNS(REL, "id"))?.target, page = master && await pack.xml(master); if (!page) continue;
    const near = await pack.rels(master), design = await pack.xml(near.find((x) => x.type === "theme")?.target), order = tagsOf(page, "sldLayoutId").map((x) => near.find((y) => y.id === x.getAttributeNS(REL, "id"))?.target).filter(Boolean);
    for (const path of order) { const layout = await pack.xml(path); if (layout) layouts.push({ path, page: layout, master: page, masterPath: master, design, type: layout.documentElement.getAttribute("type") || "", name: firstOf(layout, "cSld")?.getAttribute("name") || "", slots: slotsOf(layout) }); }
  }
  const shown = links.find((x) => x.id === tagsOf(deck, "sldId")[0]?.getAttributeNS(REL, "id"))?.target, first = shown && (await pack.rels(shown)).find((x) => x.type === "slideLayout")?.target; // the first example is usually the cover
  const titled = layouts.filter((x) => x.slots.some((y) => HEAD.includes(y.type)) && !["vertTx", "vertTitleAndTx"].includes(x.type)); if (!titled.length) throw { say: t("I found no slide layout with a heading in this file, so the slides can't be put into it.") };
  // A place on a layout is often only given on its master
  const up = (layout, slot) => { const kind = HEAD.includes(slot.type) ? "title" : FOOT.includes(slot.type) ? slot.type : "body"; return slotsOf(layout.master).find((x) => (kind === "title" ? HEAD.includes(x.type) : x.type === kind)); };
  const boxOf = (layout, slot) => placeOf(slot.shape) || placeOf(up(layout, slot)?.shape);
  const head = (layout) => layout.slots.find((x) => HEAD.includes(x.type)), words = (layout) => layout.slots.filter((x) => ["body", "subTitle", "obj"].includes(x.type)), others = (layout) => layout.slots.filter((x) => !HEAD.includes(x.type) && !FOOT.includes(x.type));
  const cover = titled.find((x) => x.type === "title") || titled.find((x) => x.slots.some((y) => y.type === "ctrTitle")) || titled.find((x) => /title slide|cover|opening|titelfolie|intro/i.test(x.name)) || titled.find((x) => x.path === first) || titled[0], own = titled.filter((x) => x !== cover), same = own.filter((x) => x.masterPath === cover.masterPath), pool = same.length ? same : own;
  const calm = (list) => list.find((x) => !x.night) || list[0]; for (const layout of titled) layout.night = nightOf(layout);
  // Names and types can mislead: the heading has to stand at the top, or our charts would run into it
  const above = pool.filter((x) => { const box = boxOf(x, head(x)); return box && box.y + box.h < high * 0.42 && box.w > wide * 0.4; }), plain = calm(above.filter((x) => x.type === "titleOnly")) || calm(above.filter((x) => ONLY_TITLE.test(x.name) && !others(x).length)) || calm(above.filter((x) => !others(x).length && !CLOSING.test(x.name))) || calm(above.filter((x) => x.type === "obj")) || calm(above.filter((x) => words(x).length)) || calm(above) || calm(pool) || cover;
  // The free area is where the template's own text slides keep their text, below the heading
  const text = plain.type === "obj" ? plain : pool.find((x) => x.type === "obj" && x.masterPath === plain.masterPath) || plain, field = [...words(text).map((x) => boxOf(text, x)), placeOf(slotsOf(plain.master).find((x) => x.type === "body")?.shape)].filter((x) => x && x.w > wide * 0.5 && x.h > high * 0.35)[0], top = boxOf(plain, head(plain)) || { x: wide * 0.06, y: high * 0.07, w: wide * 0.88, h: high * 0.14 };
  const bits = [plain.page, ...(plain.page.documentElement.getAttribute("showMasterSp") === "0" ? [] : [plain.master])].flatMap((page) => [...(firstOf(page, "spTree")?.children || [])].filter((x) => ["sp", "pic", "cxnSp", "grpSp"].includes(x.localName) && !slotOf(x)).map(placeOf)).filter((x) => x && x.w > 0 && x.h < high * 0.4 && x.w * x.h < wide * high * 0.25 && x.x < wide * 0.97); // lines and logos the template draws itself
  const feet = [...plain.slots, ...slotsOf(plain.master)].filter((x) => FOOT.includes(x.type)).map((x) => boxOf(plain, x)).concat(bits.filter((x) => x.h < high * 0.25)).filter((x) => x && x.y > high * 0.72 && x.y < high), floor = Math.min(high * 0.93, ...feet.map((x) => x.y)), left = field ? Math.min(field.x, top.x + wide * 0.05) : top.x, under = Math.min(top.y + top.h, high * 0.36), lines = bits.filter((x) => x.y > top.y + top.h * 0.4 && x.y + x.h < high * 0.4 && x.x < top.x + top.w * 0.6), from = Math.max(Math.min(field?.y || 0, under + high * 0.05), under + high * 0.02, ...lines.map((x) => x.y + x.h + high * 0.035));
  const area = { x: left, y: from, w: Math.min(field ? field.x + field.w : top.x + top.w, wide * 0.97) - left, h: Math.min(field ? Math.max(field.y + field.h, floor - high * 0.03) : floor, floor) - from }; if (area.h < high * 0.4) area.h = high * 0.9 - area.y;
  const scale = Math.min(area.w / EMU / 11.7, area.h / EMU / 4.2), lead = head(cover), second = [...words(cover)].filter((x) => x.type !== "obj" || x.idx).sort((a, b) => (b.type === "subTitle") - (a.type === "subTitle") || (boxOf(cover, a)?.y ?? 0) - (boxOf(cover, b)?.y ?? 0))[0];
  const styled = (layout, slot) => { const found = styleOf(layout, slot, up(layout, slot)), box = boxOf(layout, slot); return { type: slot.type, idx: slot.idx, box, ...found }; };
  const title = styled(plain, head(plain)), cut = lines.map((x) => x.y).filter((y) => y < top.y + top.h).sort((a, b) => a - b)[0]; if (cut && title.box) title.box = { ...title.box, h: cut - title.box.y }; // a line under the heading: one row only, if there is no room for two
  const { theme } = await readTemplate(file), look = hostLook(themeLook(theme), plain);
  return { pack, root, wide, high, cover: { path: cover.path, title: styled(cover, lead), sub: second ? styled(cover, second) : null, feet: cover.slots.filter((x) => FOOT.includes(x.type)) }, plain: { path: plain.path, name: plain.name, title, feet: plain.slots.filter((x) => FOOT.includes(x.type)) }, look: { ...look, corner: false, host: { scale, dx: area.x / EMU - 0.8 * scale, dy: area.y / EMU - 2 * scale, top: 2, low: 2 + area.h / EMU / scale, names: namesOf(plain) } }, examples: tagsOf(deck, "sldId").length };
}
/* The colours of a template by the names its slides use, and which colour a name or a fill stands for. */
function colorsOf(layout) {
  const own = {}, map = {}; for (const node of firstOf(layout.design, "clrScheme")?.children || []) { const color = node.children[0]; if (color) own[node.localName] = hexOf(color.localName === "sysClr" ? color.getAttribute("lastClr") : color.getAttribute("val")); }
  for (const { name, value } of firstOf(layout.master, "clrMap")?.attributes || []) map[name] = value;
  return { own, map, read: (fill) => { const node = [...(fill?.children || [])].find((x) => ["schemeClr", "srgbClr", "sysClr"].includes(x.localName)); if (!node) return ""; const value = node.getAttribute("val"), plain = node.localName === "schemeClr" ? own[map[value] || value] : hexOf(node.localName === "sysClr" ? node.getAttribute("lastClr") : value); const change = (tag) => [...node.children].find((x) => x.localName === tag)?.getAttribute("val"), mod = change("lumMod"), off = change("lumOff"); return !plain ? "" : off ? mixed(plain, "FFFFFF", Number(off) / 1e5) : mod ? mixed("000000", plain, Number(mod) / 1e5) : plain; } };
}
function namesOf(layout) { const { own, map } = colorsOf(layout), out = {}; for (const name of ["accent6", "accent5", "accent4", "accent3", "accent2", "accent1", "bg2", "tx2", "bg1", "tx1"]) if (own[map[name] || name]) out[own[map[name] || name]] = name; return out; }
/* White words on a layout mean a dark ground, whatever it is made of. */
function nightOf(layout) { const { own, map, read } = colorsOf(layout), body = firstOf(firstOf(firstOf(layout.master, "bodyStyle"), "lvl1pPr"), "defRPr"), color = read(firstOf(body, "solidFill")) || own[map.tx1 || "dk1"] || "000000", ground = groundOf(layout); return ground ? contrast(ground, "FFFFFF") > 4 : contrast(color, "FFFFFF") < 1.8; }
function groundOf(layout) {
  const { own, map, read } = colorsOf(layout);
  for (const page of [layout.page, layout.master]) { const bg = firstOf(firstOf(page, "cSld"), "bg"); if (!bg) continue; const fill = firstOf(bg, "bgPr"), ref = firstOf(bg, "bgRef"); if (ref) return read(ref); const solid = [...(fill?.children || [])].find((x) => x.localName === "solidFill"); if (solid) return read(solid); const stops = tagsOf(fill, "gs"); return stops.length ? read(stops[Math.floor(stops.length / 2)]) : ""; }
  return own[map.bg1 || "lt1"] || "FFFFFF";
}
/* The look for the slides inside: the template's colours on its own ground, light or dark. */
function hostLook(look, layout) {
  const ground = groundOf(layout), W = "FFFFFF"; const unsure = look.spare > 1 ? { spare: 1.13 } : {}; // letters this device doesn't have may be wider than those it measures with
  if (!layout.night) { if (!ground || contrast(ground, W) < 1.05) return { ...look, ...unsure }; // a coloured but light ground: nothing may drown in it
    const clear = (color) => (contrast(color, ground) >= 1.5 && apart(color, ground) > 80 ? color : [look.near, look.moment].find((x) => contrast(x, ground) >= 2) || look.ink), words = (color) => (contrast(color, ground) >= 4.5 ? color : contrast(look.deep, ground) >= 4.5 ? look.deep : "111111"), sun = clear(look.sun);
    return { ...look, ...unsure, bg: ground, tint: mixed(ground, W, 0.62), sun, mark: clear(look.mark || look.accent), accent: words(look.accent), soft: words(look.soft), ink: words(look.ink), deep: words(look.deep), pale: mixed(look.moment, ground, 0.72), leaf: mixed(look.moment, ground, 0.5), tones: [look.moment, mixed(look.moment, ground, 0.5), sun === look.moment ? look.ink : sun, mixed(look.moment, ground, 0.74)] }; }
  const bg = ground || look.moment, up = (part) => mixed(bg, W, part), bright = [look.sun, look.glow, look.near].find((x) => x && contrast(x, bg) >= 4.5) || W, box = up(0.14);
  return { ...look, ...unsure, bg, ink: W, deep: W, top: W, tint: up(0.1), near: up(0.3), sun: bright, accent: bright, leaf: up(0.5), pale: up(0.34), soft: up(0.74), light: W, moment: box, glow: contrast(bright, box) >= 3 ? bright : W, tones: [up(0.62), up(0.4), bright, up(0.26)], second: up(0.68), mark: bright, cover: bg, on: W, say: W };
}
/* Letters of a heading or line on a layout: size, width of the letters, capitals and the room inside its box. */
function styleOf(layout, slot, above) {
  const kind = HEAD.includes(slot.type) ? "titleStyle" : "bodyStyle", list = [firstOf(firstOf(slot.shape, "lstStyle"), "lvl1pPr"), firstOf(firstOf(above?.shape, "lstStyle"), "lvl1pPr"), firstOf(firstOf(layout.master, kind), "lvl1pPr")].map((x) => firstOf(x, "defRPr")).filter(Boolean), found = (key) => list.map((x) => x.getAttribute(key)).find((x) => x !== null && x !== undefined);
  const inset = firstOf(slot.shape, "bodyPr"), gap = (key, usual) => Number(inset?.getAttribute(key) ?? firstOf(above?.shape, "bodyPr")?.getAttribute(key) ?? usual) / EMU;
  return { size: Number(found("sz") || (kind === "titleStyle" ? 4400 : 2400)) / 100, bold: ["1", "true"].includes(found("b")), caps: found("cap") === "all", sides: gap("lIns", 91440) + gap("rIns", 91440), ends: gap("tIns", 45720) + gap("bIns", 45720) };
}
/* The template's own size, or the first smaller one that fits its box. Its usual size needs no mention in the file. */
function sizeInside(text, place, spare) {
  if (!place.box) return 0; const words = place.caps ? text.toUpperCase() : text, w = (place.box.w / EMU - place.sides) / spare, h = Math.max(place.box.h / EMU - place.ends, (place.size * LINE) / 72), size = sizeFor(words, { w, h, size: Math.round(place.size), min: Math.max(16, Math.round(place.size * 0.5)), bold: place.bold });
  return size < Math.round(place.size) ? size : 0;
}

/* The slides, as they were just written by deckFile(), moved into the template. */
async function intoHost(blob, host, list, five = []) {
  const mine = packageOf(await window.JSZip.loadAsync(blob)), { pack, root } = host, zip = pack.zip, P = NS.p, A = NS.a, esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
  const deck = await pack.xml(root), folder = root.split("/").slice(0, -1).join("/") || "ppt", types = "[Content_Types].xml", kinds = readXml(await pack.text(types)), mineKinds = readXml(await mine.text(types));
  const back = (from, to) => `/${to}`, link = (id, type, target, outside) => `<Relationship Id="${id}" Type="${type}" Target="${esc(target)}"${outside ? ' TargetMode="External"' : ""}/>`, relsFile = (links) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="${NS.rel}">${links.join("")}</Relationships>`;
  const old = await pack.rels(root), stale = ["slide", "viewProps", "vbaProject", "changesInfo", "revisionInfo", "commentAuthors", "authors", "printerSettings", "handoutMaster"], stay = old.filter((x) => !stale.includes(x.type));
  // The template's example slides go; everything only they needed goes below, with whatever nothing leads to any more
  for (const tag of ["sldIdLst", "custShowLst", "handoutMasterIdLst", "modifyVerifier"]) firstOf(deck, tag)?.remove();
  for (const ext of tagsOf(deck, "ext")) if (firstOf(ext, "sectionLst")) ext.remove();
  for (const part of Object.keys(zip.files)) if (new RegExp(`^${folder}/(slides|notesSlides|comments)/`).test(part) || /\/viewProps\.xml$/.test(part)) delete zip.files[part];
  const renamed = new Map(), kindOf = (part) => tagsOf(mineKinds, "Override").find((x) => x.getAttribute("PartName") === `/${part}`)?.getAttribute("ContentType");
  const addKind = (part, type) => { if (!type) { const end = part.split(".").pop().toLowerCase(); if (!tagsOf(kinds, "Default").some((x) => x.getAttribute("Extension").toLowerCase() === end)) { const one = kinds.createElementNS(kinds.documentElement.namespaceURI, "Default"); one.setAttribute("Extension", end); one.setAttribute("ContentType", tagsOf(mineKinds, "Default").find((x) => x.getAttribute("Extension").toLowerCase() === end)?.getAttribute("ContentType") || "application/octet-stream"); kinds.documentElement.prepend(one); } return; } tagsOf(kinds, "Override").filter((x) => x.getAttribute("PartName").toLowerCase() === `/${part}`.toLowerCase()).forEach((x) => x.remove()); const one = kinds.createElementNS(kinds.documentElement.namespaceURI, "Override"); one.setAttribute("PartName", `/${part}`); one.setAttribute("ContentType", type); kinds.documentElement.append(one); };
  // Notes need a master for their pages: the template's own, or the one that came along
  let notes = old.find((x) => x.type === "notesMaster")?.target || "";
  const slidePath = (n) => `${folder}/slides/slide${n}.xml`;
  /* A part of our file with everything it leads to, under a name the template doesn't have. */
  const carry = async (part) => {
    if (renamed.has(part)) return renamed.get(part);
    if (/slides\/slide\d+\.xml$/.test(part) && !/notes/.test(part)) return slidePath(part.match(/(\d+)\.xml$/)[1]);
    if (/notesMasters\//.test(part) && notes) return notes;
    let name = part.replace(/^ppt\//, `${folder}/`).replace(/([^/]+)$/, "coach-$1"); if (/slides\/|notesSlides\//.test(part)) name = part.replace(/^ppt\//, `${folder}/`); renamed.set(part, name);
    zip.file(name, await mine.zip.file(part).async("uint8array")); addKind(name, kindOf(part));
    const links = await mine.rels(part); if (links.length) zip.file(relsPath(name), relsFile(await Promise.all(links.map(async (x) => link(x.id, x.full, x.outside ? x.target : back(name, await carry(x.target)), x.outside)))));
    return name;
  };
  if (!notes) { notes = ""; const from = (await mine.rels("ppt/presentation.xml")).find((x) => x.type === "notesMaster")?.target; if (from) notes = await carry(from); stay.push({ id: "rIdCoachNotes", full: `${REL}/notesMaster`, target: notes }); const box = deck.createElementNS(P, "p:notesMasterIdLst"), one = deck.createElementNS(P, "p:notesMasterId"); one.setAttributeNS(REL, "r:id", "rIdCoachNotes"); box.append(one); firstOf(deck, "sldMasterIdLst").after(box); }
  // Notes that share the look of the slides in one part make PowerPoint refuse the file: they get a copy of their own
  if (notes) { const near = await pack.rels(notes), look = near.find((x) => x.type === "theme")?.target, shared = look && (await Promise.all(tagsOf(deck, "sldMasterId").map((x) => stay.find((y) => y.id === x.getAttributeNS(REL, "id"))?.target).filter(Boolean).map((x) => pack.rels(x)))).flat().some((x) => x.target === look);
    if (shared) { const own = "ppt/theme/coach-notes.xml", kind = kinds.createElementNS(kinds.documentElement.namespaceURI, "Override"); zip.file(own, await pack.text(look)); kind.setAttribute("PartName", `/${own}`); kind.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.theme+xml"); kinds.documentElement.append(kind); zip.file(relsPath(notes), relsFile(near.map((x) => link(x.id, x.full, x.outside ? x.target : back(notes, x.target === look ? own : x.target), x.outside)))); } }
  const ids = deck.createElementNS(P, "p:sldIdLst"); (firstOf(deck, "notesMasterIdLst") || firstOf(deck, "sldMasterIdLst")).after(ids);
  for (let i = 0; i < list.length; i++) {
    const n = i + 1, from = `ppt/slides/slide${n}.xml`, page = await mine.xml(from), opening = list[i].kind === "title", frame = opening ? host.cover : host.plain;
    fitPage(page, host, opening); const tree = firstOf(page, "spTree"), head = [...tree.children].find((x) => HEAD.includes(slotOf(x)?.type)); let id = Math.max(...tagsOf(page, "cNvPr").map((x) => Number(x.getAttribute("id")) || 0));
    const fill = (place, words, name) => { const size = sizeInside(words, place, host.look.spare || 1), set = size ? ` sz="${size * 100}"` : ""; return readXml(`<p:sp xmlns:p="${P}" xmlns:a="${A}"><p:nvSpPr><p:cNvPr id="${++id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${place.type === "obj" ? "" : ` type="${place.type}"`}${place.idx ? ` idx="${place.idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${words.split("\n").map((row, n) => `<a:p><a:r><a:rPr lang="en-US"${n ? ` sz="${Math.round((size || place.size || 32) * 0.55) * 100}"` : set} dirty="0"/><a:t>${esc(row)}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sp>`).documentElement; };
    for (const node of [...tree.children]) if (FOOT.includes(slotOf(node)?.type)) node.remove();
    head.replaceWith(page.importNode(fill(frame.title, opening && !host.cover.sub && list[i].text ? `${list[i].title}\n${list[i].text}` : list[i].title, "Title"), true)); if (opening && host.cover.sub && list[i].text) tree.append(page.importNode(fill(host.cover.sub, list[i].text, "Subtitle"), true));
    // Page number and footer words show only on slides that carry them. Words that only tell people what to fill in stay away.
    for (const foot of opening ? [] : frame.feet) { const text = (firstOf(foot.shape, "txBody")?.textContent || "").trim(); if (foot.type === "dt" || (foot.type === "ftr" && (!text || PROMPT.test(text)))) continue; tree.append(page.importNode(readXml(`<p:sp xmlns:p="${P}" xmlns:a="${A}"><p:nvSpPr><p:cNvPr id="${++id}" name="${foot.type === "ftr" ? "Footer" : "Slide number"}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${foot.type}" sz="quarter"${foot.idx ? ` idx="${foot.idx}"` : ""}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>${foot.type === "ftr" ? `<a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(text)}</a:t></a:r>` : `<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-US" dirty="0"/><a:t>${n}</a:t></a:fld>`}</a:p></p:txBody></p:sp>`).documentElement, true)); }
    const to = slidePath(n), links = await mine.rels(from); zip.file(to, xmlText(page)); addKind(to, kindOf(from));
    zip.file(relsPath(to), relsFile(await Promise.all(links.map(async (x) => link(x.id, x.full, x.outside ? x.target : back(to, x.type === "slideLayout" ? frame.path : await carry(x.target)), x.outside)))));
    const one = deck.createElementNS(P, "p:sldId"); one.setAttribute("id", String(256 + i)); one.setAttributeNS(REL, "r:id", `rIdCoach${n}`); ids.append(one); stay.push({ id: `rIdCoach${n}`, full: `${REL}/slide`, target: to });
  }
  shortShow(deck, five);
  for (const [part, name] of renamed) if (/charts\/chart\d+\.xml$/.test(part) && host.look.host.scale !== 1) zip.file(name, (await pack.text(name)).replace(/\bsz="(\d+)"/g, (_, n) => `sz="${Math.round((Number(n) * host.look.host.scale) / 100) * 100}"`));
  // The parts of the talk, as sections
  const sections = tagsOf(await mine.xml("ppt/presentation.xml"), "ext").find((x) => firstOf(x, "sectionLst")); if (sections) { let more = [...deck.documentElement.children].find((x) => x.localName === "extLst"); if (!more) { more = deck.createElementNS(P, "p:extLst"); deck.documentElement.append(more); } more.prepend(deck.importNode(sections, true)); }
  for (const more of [...deck.documentElement.children]) if (more.localName === "extLst" && !more.children.length) more.remove();
  zip.file(root, xmlText(deck)); zip.file(relsPath(root), relsFile(stay.map((x) => link(x.id, x.full, x.outside ? x.target : `/${x.target}`, x.outside))));
  const about = await mine.text("docProps/core.xml"), said = (await pack.rels("")).find((x) => x.type === "core-properties")?.target; if (about && said) zip.file(said, about); // our title, not the one of the template
  const first = (await pack.rels("")).filter((x) => !["thumbnail", "origin", "extensibility"].includes(x.type)); zip.file("_rels/.rels", relsFile(first.map((x) => link(x.id, x.full, x.outside ? x.target : x.target, x.outside))));
  await sweep(pack, root); for (const one of tagsOf(kinds, "Override")) { const part = one.getAttribute("PartName").slice(1), there = zip.file(part) || zip.file(decodeURI(part)); if (!there) one.remove(); else if (part === root) one.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"); }
  zip.file(types, xmlText(kinds));
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}
/* What nothing leads to any more is taken out of the file. (JSZip's own remove() takes a folder with everything in it.) */
async function sweep(pack, root) {
  const seen = new Set(), next = ["", root]; while (next.length) { const part = next.pop(); if (seen.has(part)) continue; seen.add(part); for (const x of await pack.rels(part)) if (!x.outside) next.push(x.target); }
  const keep = new Set([...seen].flatMap((part) => [part, relsPath(part), decodeURI(part)])); for (const name of Object.keys(pack.zip.files)) if (!keep.has(name) && name !== "[Content_Types].xml" && name !== "_rels/.rels") delete pack.zip.files[name];
}
/* Everything on a slide is moved and scaled from our page to the free area of the template. */
function fitPage(page, { look }, opening) {
  const { scale, dx, dy } = look.host, put = (node, keys, change) => keys.forEach((key) => node?.hasAttribute(key) && node.setAttribute(key, String(Math.round(change(Number(node.getAttribute(key)))))));
  for (const xfrm of tagsOf(page, "xfrm")) if (xfrm.parentNode.parentNode.localName !== "spTree" || xfrm.parentNode.localName !== "grpSpPr") for (const part of xfrm.children) { if (/^(off|chOff)$/.test(part.localName)) { put(part, ["x"], (v) => v * scale + dx * EMU); put(part, ["y"], (v) => v * scale + dy * EMU); } else put(part, ["cx", "cy"], (v) => v * scale); }
  if (scale !== 1) { for (const node of page.getElementsByTagName("*")) { if (["rPr", "endParaRPr", "defRPr"].includes(node.localName)) put(node, ["sz"], (v) => Math.max(8, Math.round((v / 100) * scale)) * 100); else if (node.localName === "ln") put(node, ["w"], (v) => v * scale); else if (node.localName === "gridCol") put(node, ["w"], (v) => v * scale); else if (node.localName === "tr") put(node, ["h"], (v) => v * scale); else if (node.localName === "tcPr") put(node, ["marL", "marR", "marT", "marB"], (v) => v * scale); } }
  if (opening) for (const node of [...firstOf(page, "spTree").children].filter((x) => ["sp", "pic", "grpSp", "graphicFrame"].includes(x.localName) && !HEAD.includes(slotOf(x)?.type))) node.remove();
}
/* The whole way, from the saved talk and a chosen file to the finished one. */
async function deckInto(d, file, short = false) {
  const host = await readHost(file); await lettersReady(host.look);
  return { file: await deckFile(d, short, host), host };
}
