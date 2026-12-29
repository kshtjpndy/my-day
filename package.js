"use strict";
/* Files that come in and files that go out. A PowerPoint file is a zip: before anything of it is used, its list of parts is read,
   and what could run, hide or blow up is refused, whatever the file is called. A finished file is opened again and compared with the
   slides, part by part: words, notes, charts with their data sheets, links, numbers of shapes. A file that differs isn't handed over. */
const PACK_MOST = { parts: 6000, size: 500 * 1024 * 1024, ratio: 400 };
/* The list of parts, read from the end of the zip, without unpacking anything. */
async function partsIn(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer), names = new TextDecoder(), out = []; let end = bytes.length - 22; while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--; if (end < 0) return null;
  let at = view.getUint32(end + 16, true); for (let n = view.getUint16(end + 10, true); n > 0; n--) { if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) return null; const long = view.getUint16(at + 28, true); out.push({ name: names.decode(bytes.subarray(at + 46, at + 46 + long)), locked: Boolean(view.getUint16(at + 8, true) & 1), packed: view.getUint32(at + 20, true), size: view.getUint32(at + 24, true) }); at += 46 + long + view.getUint16(at + 30, true) + view.getUint16(at + 32, true); }
  return out;
}
const RUNS = /(^|\/)vba|\.(exe|dll|com|scr|bat|cmd|ps1|vbs|vbe|js|jse|wsf|hta|jar|msi|lnk|reg|app|sh|py|docm|xlsm|xlsb|pptm|ppam|xlam|xla|dotm|potm)$|(^|\/)(activeX|ctrlProps|macrosheets|customUI)\//i;
/* What speaks against a file, in words the person can act on. reading: only its words are read, nothing of it is taken over. */
async function packageFaults(file, { reading = false } = {}) {
  const parts = await partsIn(file).catch(() => null); if (!parts) return [t("it is damaged or protected")]; const out = [], files = parts.filter((x) => !x.name.endsWith("/")), total = files.reduce((n, x) => n + x.size, 0);
  if (parts.some((x) => x.locked)) out.push(t("it is protected with a password"));
  if (files.length > PACK_MOST.parts || total > PACK_MOST.size || files.some((x) => x.size > 20 * 1024 * 1024 && x.size / Math.max(1, x.packed) > PACK_MOST.ratio)) out.push(t("it unpacks to far more than its size"));
  if (parts.some(({ name }) => /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^[a-z]:|\\|\u0000/i.test(name)) || new Set(files.map((x) => x.name.toLowerCase())).size !== files.length) out.push(t("it has parts in places where they don't belong"));
  if (out.length) return out; // not even looked into
  if (files.some(({ name }) => RUNS.test(name))) out.push(t("it holds a macro or another program"));
  if (!reading && files.some(({ name }) => /oleObject|\.bin$/i.test(name) && !/printerSettings/i.test(name))) out.push(t("it holds an embedded object of another program"));
  const read = await unzip(file, /^\[Content_Types\]\.xml$|\.rels$/).catch(() => null); if (!read) return [...out, t("it is damaged or protected")];
  if (/macroEnabled|vbaProject|activeX/i.test(read["[Content_Types].xml"] || "") && !out.length) out.push(t("it holds a macro or another program"));
  for (const [name, text] of Object.entries(read)) { if (/<!DOCTYPE|<!ENTITY/i.test(text)) { out.push(t("it holds instructions that don't belong in a PowerPoint file")); break; }
    if (reading) continue; const bad = [...text.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).filter((x) => /TargetMode="External"/i.test(x)).find((x) => !(/\/(hyperlink)"/.test(x) && /Target="(https?:|mailto:|#)/i.test(x)) && !(/\/(video|audio|media)"/.test(x) && /Target="https:/i.test(x))); if (bad && !/slides\/_rels|notesSlides\/_rels/.test(name)) { out.push(t("it takes parts from another place, such as a linked picture or file")); break; } }
  return [...new Set(out)];
}
/* For the places where somebody chooses a file. */
async function safeOrStop(file, how) { const faults = await packageFaults(file, how); if (faults.length) throw { say: t("I don't use this file, because {why}. In PowerPoint, save a clean copy as .pptx without macros and linked or embedded objects, and choose that one.", { why: faults.join("; ") }) }; }

/* ---- The finished file, opened again ---- */
const flatText = (text) => String(text).replace(/[\s\u00a0]+/g, " ").trim();
const textsOf = (page) => tagsOf(page, "txBody").map((box) => ({ text: flatText(tagsOf(box, "p").map((p) => [...p.children].filter((x) => ["r", "br"].includes(x.localName)).map((x) => (x.localName === "br" ? " " : tagsOf(x, "t").map((y) => y.textContent).join(""))).join("")).join(" ")), foot: FOOT.includes(slotOf(box.parentNode)?.type) })).filter((x) => x.text);
/* The data sheet inside a chart, cell by cell. */
async function sheetIn(bytes) {
  const book = await window.JSZip.loadAsync(bytes), read = async (name) => { const text = await book.file(name)?.async("string"); return text ? readXml(text) : null; }, shared = tagsOf(await read("xl/sharedStrings.xml"), "si").map((x) => tagsOf(x, "t").map((y) => y.textContent).join("")), page = await read("xl/worksheets/sheet1.xml"), out = {};
  for (const cell of tagsOf(page, "c")) { const value = firstOf(cell, "v")?.textContent ?? ""; out[cell.getAttribute("r")] = cell.getAttribute("t") === "s" ? shared[Number(value)] : value; } return out;
}
const pointsIn = (node) => tagsOf(node, "pt").sort((a, b) => Number(a.getAttribute("idx")) - Number(b.getAttribute("idx"))).map((x) => firstOf(x, "v")?.textContent ?? "");
/* Everything the slides say, looked for in the file that was really made. host: the template it was put into. */
async function proveFile(file, d, short = false, host = null) {
  const faults = new Set((await packageFaults(file)).map((x) => `package: ${x}`)), counts = { slides: 0, notes: 0, charts: 0, words: 0 }, done = async () => ({ faults: [...faults].slice(0, 12), ...counts, hash: await hashOf(file) }); if (faults.size) return done();
  const zip = await window.JSZip.loadAsync(file), pack = packageOf(zip), names = Object.keys(zip.files).filter((x) => !zip.files[x].dir), pages = new Map();
  await Promise.all(names.filter((x) => /\.(xml|rels)$/.test(x)).map(async (name) => { const page = readXml(await zip.file(name).async("string")); if (page.getElementsByTagName("parsererror").length) faults.add(`broken: ${name}`); else pages.set(name, page); }));
  // Every part has a kind, and everything that is pointed to is there
  const kinds = pages.get("[Content_Types].xml"), ends = new Set(tagsOf(kinds, "Default").map((x) => x.getAttribute("Extension").toLowerCase())), own = new Set(tagsOf(kinds, "Override").map((x) => decodeURI(x.getAttribute("PartName")).slice(1).toLowerCase())); for (const name of names) if (name !== "[Content_Types].xml" && !own.has(name.toLowerCase()) && !ends.has(name.split(".").pop().toLowerCase())) faults.add(`no kind: ${name}`);
  for (const [name, page] of pages) if (name.endsWith(".rels")) { const from = name.replace(/_rels\/([^/]+)\.rels$/, "$1"), seen = new Set(); for (const one of tagsOf(page, "Relationship")) { const id = one.getAttribute("Id"); if (seen.has(id)) faults.add(`twice the same number: ${name}`); seen.add(id); if (one.getAttribute("TargetMode") === "External") continue; const to = one.getAttribute("Target").split("#")[0], full = to && partAt(from === "_rels/.rels" ? "" : from, to); if (full && !zip.file(full) && !zip.file(decodeURI(full))) faults.add(`missing: ${full}`); } }
  const root = (await pack.rels("")).find((x) => x.type === "officeDocument")?.target || "ppt/presentation.xml", main = pages.get(root); if (!main) { faults.add(`missing: ${root}`); return done(); }
  const links = await pack.rels(root), ids = tagsOf(main, "sldId").filter((x) => x.parentNode.localName === "sldIdLst" && x.hasAttributeNS(REL, "id")), order = ids.map((x) => links.find((y) => y.id === x.getAttributeNS(REL, "id"))?.target), look = host?.look || lookOf(d), full = !d.plain, want = slidesOf(d, short), last = want.findLast((slide) => slide.at >= 0) || want[0]; await lettersReady(look);
  if (order.length !== want.length) faults.add(`slides: ${order.length} instead of ${want.length}`); if (new Set(ids.map((x) => x.getAttribute("id"))).size !== ids.length || new Set(order).size !== order.length) faults.add("a slide stands twice"); if (!tagsOf(main, "sldMasterId").length) faults.add("no design");
  for (const show of tagsOf(main, "custShow")) for (const one of tagsOf(show, "sld")) if (!links.some((x) => x.id === one.getAttributeNS(REL, "id") && order.includes(x.target))) faults.add("the short show leads nowhere");
  counts.slides = order.length;
  for (const [i, slide] of want.entries()) {
    const at = i + 1, path = order[i], page = path && pages.get(path); if (!page) { faults.add(`missing: slide ${at}`); continue; } const near = await pack.rels(path), { head, shapes } = slideShapes(slide, look, full), smart = isSmart(d, slide, look), kept = shapes.filter((o) => !o.native && !o.master && !(smart && o.art));
    // Words: all of them, and none that nobody wrote
    const said = [head.text, ...(host && slide.kind === "title" ? [slide.text || ""] : kept.flatMap((o) => (o.type === "text" ? [o.text] : o.type === "table" ? o.rows.flat() : [])))].map(flatText).filter(Boolean), got = textsOf(page); if (host && slide.kind === "title" && !host.cover.sub && slide.text) said.splice(0, 2, flatText(`${head.text} ${slide.text}`));
    for (const text of said) { const k = got.findIndex((x) => !x.foot && x.text === text); if (k < 0) faults.add(`words on slide ${at}: ${text.slice(0, 40)}`); else { got.splice(k, 1); counts.words++; } } if (got.some((x) => !x.foot)) faults.add(`words on slide ${at} that nobody wrote: ${got.find((x) => !x.foot).text.slice(0, 40)}`);
    // SmartArt: the list behind it, the drawing saved with it, and everything that belongs to it
    const graphic = near.filter((x) => x.type === "diagramData"); if (graphic.length !== (smart ? 1 : 0)) faults.add(`SmartArt on slide ${at}`);
    if (smart && graphic.length) { const data = pages.get(graphic[0].target), entries = tagsOf(data, "pt").filter((x) => !x.getAttribute("type") || x.getAttribute("type") === "node"), wantWords = smartWords(slide).map((x) => flatText(x.filter(Boolean).join(" "))), listWords = entries.map((x) => flatText(tagsOf(x, "t").filter((y) => !y.children.length).map((y) => y.textContent).join(" "))), drawing = pages.get(near.find((x) => x.type === "diagramDrawing")?.target), drawnWords = tagsOf(drawing, "txBody").map((x) => flatText(tagsOf(x, "t").map((y) => y.textContent).join(" "))), same = (a) => a.length === wantWords.length && wantWords.every((x) => a.includes(x)), known = tagsOf(data, "pt").map((x) => x.getAttribute("modelId")), all = new Set(known);
      if (!same(listWords) || !same(drawnWords)) faults.add(`words of the SmartArt on slide ${at}`); else counts.words += wantWords.length; if (all.size !== known.length || tagsOf(data, "cxn").some((x) => !all.has(x.getAttribute("srcId")) || !all.has(x.getAttribute("destId"))) || tagsOf(drawing, "sp").some((x) => !all.has(x.getAttribute("modelId")))) faults.add(`parts of the SmartArt on slide ${at}`); for (const type of ["diagramLayout", "diagramQuickStyle", "diagramColors"]) if (!near.some((x) => x.type === type && pages.has(x.target))) faults.add(`${type} on slide ${at}`); }
    // Zoom: each small picture leads to the slide it shows, found by its number and by the mark on the slide itself
    const minis = kept.filter((o) => o.type === "mini"), zooms = tagsOf(page, "sldZmObj"); if (zooms.length !== minis.length) faults.add(`zooms on slide ${at}`); for (const o of minis) { const n = Number(o.group.to), mark = tagsOf(pages.get(order[n - 1]), "creationId")[0]?.getAttribute("val"); if (!zooms.some((x) => x.getAttribute("sldId") === ids[n - 1]?.getAttribute("id") && x.getAttribute("cId") === mark)) faults.add(`a zoom on slide ${at} leads elsewhere`); }
    // Notes: the page hangs on its slide and says what was written
    const notes = notesOf(slide, d, last), paper = near.find((x) => x.type === "notesSlide"), sheet = paper && pages.get(paper.target); if (notes || sheet) { const body = sheet && textsOf({ getElementsByTagName: () => tagsOf(sheet, "sp").filter((x) => slotOf(x)?.type === "body").flatMap((x) => [...x.getElementsByTagName("*")]) }).map((x) => x.text).join(" "); if (!sheet) faults.add(`notes of slide ${at} are missing`); else if (flatText(notes) !== flatText(body || "")) faults.add(`notes of slide ${at}`); else if (notes) counts.notes++; }
    // Charts: what the chart shows, and the sheet that opens behind it
    const wanted = kept.filter((o) => o.type === "chart"), drawn = near.filter((x) => x.type === "chart"); if (wanted.length !== drawn.length) faults.add(`charts on slide ${at}`);
    for (const [k, o] of wanted.entries()) { const part = drawn[k]?.target, chart = part && pages.get(part); if (!chart) continue; const rows = chartRows(o), lines = tagsOf(chart, "ser"), away = (await pack.rels(part)).find((x) => x.type === "package" || /xlsx$/.test(x.target))?.target, cells = away && zip.file(away) ? await sheetIn(await zip.file(away).async("uint8array")).catch(() => null) : null; counts.charts++;
      if (lines.length !== rows.length) faults.add(`lines in the chart on slide ${at}`); if (!cells) faults.add(`data sheet of the chart on slide ${at}`);
      rows.forEach((row, r) => { const dots = Boolean(row.across), values = pointsIn(firstOf(lines[r], dots ? "yVal" : "val")), labels = pointsIn(firstOf(lines[r], dots ? "xVal" : "cat")), sameName = dots ? (a, n) => near2Same(a, row.across[n]) : (a, n) => flatText(a ?? "") === flatText(row.labels[n]); row.values.forEach((value, n) => { if (!near2Same(values[n], value) || !sameName(labels[n], n)) faults.add(`chart on slide ${at}`); if (cells && (!near2Same(cells[`${String.fromCharCode(66 + r)}${n + 2}`], value) || !sameName(cells[`A${n + 2}`], n))) faults.add(`data sheet of the chart on slide ${at}`); }); if (values.length !== row.values.length) faults.add(`chart on slide ${at}`); }); }
    // Shapes have numbers of their own, animations and links lead somewhere, and to where they should
    const numbers = tagsOf(page, "cNvPr").filter((x) => !within(x, "Fallback")).map((x) => x.getAttribute("id")); if (new Set(numbers).size !== numbers.length) faults.add(`two shapes with one number on slide ${at}`); for (const one of tagsOf(page, "spTgt")) if (!numbers.includes(one.getAttribute("spid"))) faults.add(`an animation without its shape on slide ${at}`);
    const jumps = new Set(near.filter((x) => x.type === "slide").map((x) => order.indexOf(x.target) + 1)), goal = new Set(host && slide.kind === "title" ? [] : kept.map((o) => Number(o.group?.to)).filter(Boolean)); if ([...goal].some((x) => !jumps.has(x)) || [...jumps].some((x) => !goal.has(x))) faults.add(`links on slide ${at}`);
    const web = new Set(kept.map((o) => o.web).filter(Boolean)); for (const x of near) if (x.outside && !(x.type === "hyperlink" && [...web].some((url) => samePlace(url, x.target)))) faults.add(`a link nobody made on slide ${at}`); if (!near.some((x) => x.type === "slideLayout" && pages.has(x.target))) faults.add(`design of slide ${at}`);
  }
  return done();
}
const within = (node, name) => { for (let x = node.parentNode; x; x = x.parentNode) if (x.localName === name) return true; return false; };
const near2Same = (text, value) => (value === 0 && text === "") || (text !== undefined && text !== "" && Math.abs(Number(text) - value) < 1e-6 * Math.max(1, Math.abs(value)));
const samePlace = (a, b) => { try { return new URL(a).href === new URL(b).href; } catch { return a === b; } };
/* A fingerprint of the finished file: two people can see that they talk about the same one. */
async function hashOf(file) { try { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))].map((x) => x.toString(16).padStart(2, "0")).join(""); } catch { return ""; } }
const proofText = (proof) => t("I opened the finished file again and compared it with your slides: {n} slides, all {words} texts, {notes} with notes, {charts} charts with their data sheets, and every link. That isn't a test in PowerPoint itself, so look through it once there.", { n: proof.slides, words: proof.words, notes: proof.notes, charts: proof.charts }) + (proof.hash ? ` ${t("Mark of this file: {mark}", { mark: proof.hash.slice(0, 10) })}` : "");

/* ---- How far it is: draft, review copy or checked ---- */
/* Nothing here can be waved through: a gap is filled, a figure gets its proof, an address goes. Until then the file says what it is, in its name and on every slide. */
const RELEASES = { draft: [w("Draft"), w("Something is still to fill in, so the file is marked as a draft, in its name and on every slide."), w("Save as a draft")], review: [w("Review copy"), w("Something isn't proven or explained yet, so the file is marked as a review copy, in its name and on every slide. Send it to people who help you check it."), w("Save a review copy")], checked: [w("Checked by the app"), w("Every figure has a proof, no gap is open, and nothing private was found. Whether it is right for these people, only you can know."), w("Save the PowerPoint file")] };
function releaseOf(d) { const bad = gatesOf(d).filter((x) => x.state === "look"); return bad.some((x) => x.gap) ? "draft" : bad.some((x) => x.hard) ? "review" : "checked"; }
/* The talk as it goes out: the mark stands at the foot of every slide. */
const goingOut = (d) => { const state = releaseOf(d); return state === "checked" ? d : { ...d, label: [string(d.label, 40), t(RELEASES[state][0])].filter(Boolean).join(" | ") }; };
