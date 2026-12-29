"use strict";
/* The PowerPoint file. PptxGenJS (in vendor/) writes real text, tables, shapes and charts, so everything can still be
   changed in PowerPoint. finishFile() then adds what the library can't: the look as the file's own colours, groups, links,
   colours that flow, slides that move into each other, parts that appear on a tap, and names for screen readers. */
/* In the copy that is one single file, the libraries are inside it (tools/single.js). */
const packed = (path) => { const x = $(`packed:${path}`); return x ? URL.createObjectURL(new Blob([x.textContent.replaceAll("<\\/script", "</script")], { type: "text/javascript" })) : ""; };
const loadScript = (src) => new Promise((done, fail) => { const tag = el("script"); tag.src = packed(src) || src; tag.onload = done; tag.onerror = fail; document.head.append(tag); });
const NS = { p: "http://schemas.openxmlformats.org/presentationml/2006/main", a: "http://schemas.openxmlformats.org/drawingml/2006/main", r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships", c: "http://schemas.openxmlformats.org/drawingml/2006/chart", rel: "http://schemas.openxmlformats.org/package/2006/relationships" };
/* A path in inches as the points of a PowerPoint shape, with the box around it. */
function freeform(d, { x: dx = 0, y: dy = 0, scale = 1 } = {}) {
  const steps = pathSteps(d).map(([kind, ...n]) => [kind, ...n.map((v, i) => v * scale + (i % 2 ? dy : dx))]), xs = steps.flatMap(([, ...n]) => n.filter((_, i) => i % 2 === 0)), ys = steps.flatMap(([, ...n]) => n.filter((_, i) => i % 2));
  const x = Math.min(...xs), y = Math.min(...ys), width = Math.max(0.01, Math.max(...xs) - x), h = Math.max(0.01, Math.max(...ys) - y);
  const points = steps.map(([kind, ...n]) => { const m = n.map((v, i) => Math.max(0, v - (i % 2 ? y : x))); return kind === "Z" ? { close: true } : kind === "M" ? { x: m[0], y: m[1], moveTo: true } : kind === "L" ? { x: m[0], y: m[1] } : { x: m[4], y: m[5], curve: { type: "cubic", x1: m[0], y1: m[1], x2: m[2], y2: m[3] } }; });
  return { x, y, w: width, h, points };
}
/* A photo as text, for the file; a little smaller than it was. */
async function photoData(id, clear = false) {
  const blob = await (await fetch(photoUrl(id))).blob(), bitmap = await createImageBitmap(blob), canvas = document.createElement("canvas");
  canvas.width = bitmap.width; canvas.height = bitmap.height; canvas.getContext("2d").drawImage(bitmap, 0, 0);
  return { data: clear ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.88), wide: bitmap.width / bitmap.height };
}
/* What stands in the notes of a slide: what is said, how a figure was worked out, where it comes from, and at the end the questions. */
const notesOf = (slide, d, last) => [editionOf(d) === "read" ? "" : slide.notes, slide.sum && t("How this is worked out: {sum}", { sum: slide.sum }), d.plain && slide.so ? `${t("What it means")}: ${slide.so}` : "", slide.from && t("Source: {source}", { source: sourcesOf(slide, d).join("; ") }), slide === last && askedNotes(d)].filter(Boolean).join("\n\n");
async function deckFile(d, short = false, host = null) { // host: an organisation's own file that takes the slides in, see template.js
  if (!window.PptxGenJS) await loadScript("vendor/pptxgen.min.js");
  const look = host?.look || lookOf(d), P = new window.PptxGenJS(), C = P.SchemeColor, list = slidesOf(d, short), full = !d.plain, bands = (slide) => Boolean(slide.band) && slide.kind !== "explained";
  // The look's colours become the file's own colour theme, so that another theme can recolour the slides.
  const slots = { ink: C.text1, bg: C.background1, deep: C.text2, tint: C.background2, near: C.accent1, sun: C.accent2, accent: C.accent3, leaf: C.accent4, pale: C.accent5, soft: C.accent6 };
  const ink = (hex) => { if (host) return look.host.names[hex] || hex; const found = Object.entries(slots).find(([key]) => look[key] === hex); return found ? found[1] : hex; };
  P.layout = "LAYOUT_WIDE"; P.title = d.title; P.subject = d.sub || ""; P.author = ""; P.company = ""; P.theme = { headFontFace: look.head || SLIDE_FONT, bodyFontFace: look.font || SLIDE_FONT };
  const foot = inkOn(footOf(look), look), cover = coverOf(look), on = onCover(look);
  const frame = (name, fill, color, o, more = []) => P.defineSlideMaster({ title: name, background: { color: ink(fill) }, ...(!["Idea", "Picture", "Picture left"].includes(name) && { slideNumber: { x: 12.0, y: 6.93, w: 0.7, h: 0.3, fontSize: 12, color: ink(color), align: "right" } }),
    objects: [...more, { placeholder: { options: { name: "title", type: "title", ...o, bold: !look.thin, align: "left", valign: "top", margin: 0 }, text: "" } }] });
  const high = look.label && !host ? { y: LABELLED, h: 1.25 } : { y: 0.55, h: 1.4 }; frame("Content", look.bg, look.soft, { x: 0.8, ...high, w: headWide(look), color: ink(look.top || look.deep) });
  if (!host) {
    const soft = lookOn(look, "soft"), deep = lookOn(look, "dark"), wide = { x: 0.8, ...high, w: headWide(look) };
    frame("Content soft", soft.bg, look.soft, { ...wide, color: ink(look.top || look.deep) }); frame("Content dark", deep.bg, deep.soft, { ...wide, color: "FFFFFF" });
    frame("Content side", look.bg, look.soft, { x: 0.55, y: 0.75, w: PANEL - 1.0, h: 3.75, color: ink(onPanel(look)) }, [{ rect: { x: 0, y: 0, w: PANEL, h: HIGH, fill: { color: ink(panelOf(look)) } } }]);
    frame("Picture left", look.bg, look.soft, { x: 7.2, y: 0.55, w: 5.35, h: 2.3, color: ink(look.top || look.deep) });
  }
  frame("Picture", look.bg, look.soft, { x: 0.8, y: 0.55, w: 6.1, h: 2.3, color: ink(look.top || look.deep) });
  for (const [name, kind, y] of [["Opening", "title", 1.0], ["Ask", "ask", 0.8], ["Idea", "idea", 0.9]]) { const { w: wide, h } = roomOf(look, kind); frame(name, cover, foot, { x: 0.8, y, w: wide, h, color: ink(on) }); }
  const parts = !short && (["agenda", "digest"].includes(list[1]?.kind) && list.some((slide) => slide.part)), photos = {}, last = list.findLast((slide) => slide.at >= 0) || list[0];
  for (const photo of [host ? "" : look.theme?.logo, ...list.map((slide) => slide.photo)]) if (photo && !photos[photo]) photos[photo] = await photoData(photo, photo === look.theme?.logo).catch(() => null);
  let part = t("Opening"); const sections = new Set();
  for (const slide of list) {
    if (parts) { part = slide.kind === "sources" ? t("Sources") : slide.kind === "answers" ? t("Answers") : slide.kind === "decisions" ? t("Decisions") : slide.extra ? t("Appendix") : slide.part || part; if (!sections.has(part)) { sections.add(part); P.addSection({ title: part }); } }
    const { head, shapes, look: own, ground } = slideShapes(slide, look, full), page = P.addSlide({ masterName: (!bands(slide) && { title: "Opening", ask: "Ask", idea: "Idea", picture: slide.flip && !host ? "Picture left" : "Picture" }[slide.kind]) || (ground && !host ? `Content ${ground}` : "Content"), ...(parts && { sectionTitle: part }) });
    page.addText([{ text: head.text, options: { fontSize: head.size } }], { placeholder: "title" });
    const smart = isSmart(d, slide, look); for (const o of shapes) if (!o.native && !o.master && !(smart && o.art)) {
      // The group, its link and its name travel in the shape's name; finishFile() reads them.
      const place = { x: o.x, y: o.y, w: o.w, h: o.h }, called = (name) => ({ objectName: `${o.group ? `${o.group.n}|${o.group.to || ""}|${o.group.step ? 1 : o.group.ask || o.group.reply || ""}|${o.group.name.replace(/\|/g, " ")}` : "|||"}|${name}` });
      const free = (d, fill, name, where) => { const { points, ...box } = freeform(d, where); page.addShape(P.ShapeType.custGeom, { ...box, points, fill: { color: ink(fill) }, ...called(name) }); };
      if (o.type === "text") page.addText(o.web ? [{ text: o.text, options: { hyperlink: { url: o.web } } }] : o.text, { ...place, isTextBox: true, margin: 0, fontSize: o.size, bold: Boolean(o.bold), color: ink(o.color), align: o.align || "left", valign: o.valign || "top", ...(o.turn && { rotate: 360 + o.turn }), ...called("Text") });
      else if (o.type === "box") page.addShape(P.ShapeType.roundRect, { ...place, rectRadius: Math.min(0.16, o.h / 3), fill: { color: ink(o.fill) }, ...(o.edge && { line: { color: ink(o.edge), width: o.thick ? 2.25 : 1 } }), ...(o.soft && { shadow: { type: "outer", color: "14202A", opacity: 0.14, blur: 5, offset: 1.5, angle: 90 } }), ...called(o.name) });
      else if (o.type === "rect") page.addShape(P.ShapeType.rect, { ...place, fill: { color: ink(o.fill) }, ...(o.edge && { line: { color: ink(o.edge), width: o.thick ? 2.25 : 1 } }), ...called(o.name) });
      else if (o.type === "disc") page.addShape(P.ShapeType.ellipse, { ...place, fill: { color: ink(o.fill) }, ...called(o.name) });
      else if (o.type === "line") page.addShape(P.ShapeType.line, { x: Math.min(o.x, o.x2), y: Math.min(o.y, o.y2), w: Math.abs(o.x2 - o.x), h: Math.abs(o.y2 - o.y), flipV: (o.y2 < o.y) !== (o.x2 < o.x), line: { color: ink(o.color), width: o.width, ...(o.dash && { dashType: "dash" }) }, ...called("Line") });
      else if (o.type === "join") page.addShape(P.ShapeType.line, { x: Math.min(o.x, o.x2), y: Math.min(o.y, o.y2), w: Math.abs(o.x2 - o.x), h: Math.abs(o.y2 - o.y), line: { color: ink(o.color), width: o.width, [o.way === "up" ? "beginArrowType" : "endArrowType"]: "triangle" }, ...called(`Arrow>${o.way}>${[o.x, o.y, o.x2, o.y2].map(near2).join(",")}>${o.joins.join(">")}`) });
      else if (o.type === "path") free(o.d, o.fill, o.name || "Shape");
      else if (o.type === "icon") free(ICONS[o.sign], o.fill, "Icon", { x: o.x, y: o.y, scale: o.w / 256 });
      else if (o.type === "image") { const photo = photos[o.photo]; if (photo && o.fit) page.addImage({ data: photo.data, ...place, altText: o.alt, ...called("Photo") }); else if (photo) { const box = o.w / o.h, wide = photo.wide > box; page.addImage({ data: photo.data, x: o.x, y: o.y, w: wide ? o.h * photo.wide : o.w, h: wide ? o.h : o.w / photo.wide, sizing: { type: "crop", x: wide ? (o.h * photo.wide - o.w) / 2 : 0, y: wide ? 0 : (o.w / photo.wide - o.h) / 2, w: o.w, h: o.h }, altText: o.alt, ...called("Photo") }); } }
      else if (o.type === "mini") page.addImage({ data: await miniOf(o, look, full, photos), ...place, altText: o.name, objectName: `|||${o.group?.name.replace(/\|/g, " ") || ""}|Zoom>${o.group?.to}` });
      else if (o.type === "chart") addChart(P, page, o, own, ink, called(o.title).objectName);
      else page.addTable(o.rows.map((row, r) => row.map((cell, c) => { const own = cellOf(o.colors, o, r, c); return { text: cell, options: { bold: own.bold, fontSize: o.size, color: ink(own.color), fill: { color: ink(own.fill) }, align: c ? "center" : "left", valign: "middle", margin: 0.1 } }; })), { x: o.x, y: o.y, w: o.w, colW: o.cols, rowH: o.rows.map(() => o.rowH), border: { type: "none" }, ...called(slide.title) });
    }
    const said = notesOf(slide, d, last); if (said) page.addNotes(said);
  }
  const five = short ? [] : list.flatMap((slide, i) => (slide.at === -1 || slide.main ? [i] : []));
  const done = await finishFile(await P.write({ outputType: "blob" }), look, { build: list.map((slide) => stepped(d, slide)), stars: list.map(starOf), arts: list.map((slide) => { if (!isSmart(d, slide, look)) return null; const { shapes, look: own, area } = slideShapes(slide, look, full); return shapes.some((o) => o.art) ? { slide, look: own, area } : null; }), zoom: Boolean(d.zoom), kinds: list.map((slide) => slide.kind), moves: movesOf(list, look, full, editionOf(d) === "read").map((x, i) => (stepped(d, list[i]) ? { same: new Set(), way: CALM } : x)), five, charts: list.flatMap((slide) => { const { shapes, look: own } = slideShapes(slide, look, full); return shapes.filter((o) => o.type === "chart").map((o) => ({ ...o, own })); }) });
  return host ? intoHost(done, host, list, five) : done;
}
/* 4,100 is easier to read than 4100; figures with a comma stay as they are. */
const formOf = (o) => (o.series.every((x) => x.values.every(Number.isInteger)) ? "#,##0" : "General");
/* The rows of a chart, as they stand in its data sheet. */
const chartRows = (o) => (o.form === "share" ? [{ name: o.series[0].name, labels: o.labels, values: o.values }] : o.form === "bridge" ? [{ name: t("Starts at"), labels: o.labels, values: o.steps.map((x) => x.base) }, { name: o.series[0].name, labels: o.labels, values: o.steps.map((x) => x.size) }] : o.form === "ranges" ? [t("Lowest"), t("Up to the middle"), t("Up to the highest")].map((name, k) => ({ name, labels: o.labels, values: o.spans.map((x) => (k ? near2(x[k] - x[k - 1]) : x[0])) })) : o.form === "dots" ? [{ name: o.axes[1], across: o.points.map((p) => p[0]), values: o.points.map((p) => p[1]) }] : o.series.map((x) => ({ name: x.name, labels: o.labels, values: x.values })));
/* A real chart with its own data sheet, in the place where the screen shows one. */
function addChart(P, page, o, look, ink, objectName) {
  const place = { x: o.x, y: o.y, w: o.w, h: o.h }, about = { objectName, altText: `${o.title}. ${chartWords(o)}`.slice(0, 900) }, font = "+mn-lt";
  if (o.form === "share") return page.addChart(P.charts.DOUGHNUT, chartRows(o), { ...place, ...about, layout: { x: 0.001, y: 0.001, w: 0.998, h: 0.998 }, holeSize: 62, chartColors: o.colors.map(ink), dataBorder: { pt: 2, color: look.bg }, showLegend: false, showLabel: false, showValue: false, showPercent: false, showLeaderLines: false });
  if (o.form === "dots") { const whole = o.points.flat().every(Number.isInteger) ? "#,##0" : "General", axis = (key, { from, to, marks }) => ({ [`${key}AxisHidden`]: true, [`${key}AxisMinVal`]: from, [`${key}AxisMaxVal`]: to, [`${key}AxisMajorUnit`]: near2(marks[1] - marks[0]) || undefined }); return page.addChart(P.charts.SCATTER, [{ name: o.axes[0], values: o.points.map((p) => p[0]) }, { name: o.axes[1], values: o.points.map((p) => p[1]) }], { ...place, ...about, layout: { x: 0.001, y: 0.001, w: 0.998, h: 0.998 }, lineSize: 0, lineDataSymbol: "circle", lineDataSymbolSize: 14, chartColors: [ink(look.leaf)], showLegend: false, showValue: false, valLabelFormatCode: whole, ...axis("cat", o.across), ...axis("val", o.up), valGridLine: { color: look.tint, size: 1 }, catGridLine: { color: look.tint, size: 1 } }); }
  const areas = o.form === "areas", lines = o.form === "lines" || areas, stacked = ["stacked", "bridge", "ranges"].includes(o.form), one = o.series.length === 1 && o.form === "columns";
  const rows = chartRows(o);
  page.addChart(areas ? P.charts.AREA : lines ? P.charts.LINE : P.charts.BAR, rows, { ...place, ...about, layout: { x: 0.001, y: 0.001, w: 0.998, h: (o.h - 0.42) / o.h },
    ...(areas ? { barGrouping: "stacked" } : lines ? { lineSize: 3.5, lineDataSymbol: "circle", lineDataSymbolSize: 9 } : { barDir: "col", barGrouping: stacked ? "stacked" : "clustered", barGapWidthPct: o.form === "ranges" ? 90 : stacked ? 58 : 35, ...(o.series.length > 1 && !stacked && { barOverlapPct: -4 }) }),
    chartColors: one ? o.colors : o.form === "bridge" ? [look.bg, look.moment] : o.form === "ranges" ? [look.bg, look.leaf, look.pale] : o.colors.map(ink), showLegend: false,
    showValue: !lines && !["bridge", "ranges"].includes(o.form), ...(!lines && { dataLabelPosition: stacked ? "ctr" : "outEnd" }), dataLabelFormatCode: formOf(o), dataLabelFontSize: o.small || 16, dataLabelFontBold: true, dataLabelColor: ink(look.ink), dataLabelFontFace: font,
    catAxisLabelFontSize: Math.min(...o.labels.map((label) => sizeFor(label, { w: o.w / o.labels.length, h: 0.36, size: o.small || 16, min: 10 }))), catAxisLabelColor: ink(look.ink), catAxisLabelFontFace: font, catAxisLineColor: look.pale, valAxisHidden: true, valAxisLineShow: false, valAxisMinVal: 0, valAxisMaxVal: near2(o.top), valGridLine: { style: "none" }, catGridLine: { style: "none" } });
}

/* ---- What the library can't write ---- */
/* Things that stand on two neighbouring slides move from one place to the other, so that people see they are the same. Everything else changes calmly; a file to read doesn't move at all. */
const CALM = '<p:transition spd="med"><p:fade/></p:transition>', MOVE = '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159"><p:transition spd="slow" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="900"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="med"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';
/* Each part in its turn, after a tap (timing() in extras.js): what goes from left to right is drawn from left to right, the rest appears softly. */
const WAYS = ["path", "flow", "journey", "scenes", "plan"];
function movesOf(list, look, full, still) {
  const names = list.map((slide) => { const seen = new Map(); for (const o of slideShapes(slide, look, full).shapes) if (o.group?.step) { const at = seen.get(o.group.name) || new Set(); at.add(o.group.n); seen.set(o.group.name, at); } return new Set([...seen].filter(([, at]) => at.size === 1).map(([name]) => name.replace(/\|/g, " "))); });
  const shared = names.map((own, i) => { const same = i ? [...own].filter((name) => names[i - 1].has(name)) : []; return !still && same.length >= 2 ? same : []; });
  return list.map((slide, i) => ({ same: new Set([...shared[i], ...(shared[i + 1] || [])]), way: still ? "" : shared[i].length ? MOVE : CALM }));
}
function finishSlide(text, rels, build, way, shift, star = "") {
  const doc = new DOMParser().parseFromString(text, "application/xml"), links = new DOMParser().parseFromString(rels, "application/xml"), make = (ns, name) => doc.createElementNS(NS[ns], `${ns}:${name}`), kids = (node) => [...node.children];
  const tree = doc.getElementsByTagNameNS(NS.p, "spTree")[0], nameOf = (node) => node.getElementsByTagNameNS(NS.p, "cNvPr")[0], taps = [], waits = {}; let main = 0; let id = Math.max(...[...doc.getElementsByTagNameNS(NS.p, "cNvPr")].map((x) => Number(x.getAttribute("id")) || 0));
  const used = new Set(); for (const node of doc.getElementsByTagNameNS(NS.p, "cNvPr")) { const own = node.getAttribute("id"); if (used.has(own)) node.setAttribute("id", String(++id)); used.add(node.getAttribute("id")); } // the library numbers every page number 25
  const jump = (props, to) => {
    const target = `slide${to}.xml`, all = [...links.getElementsByTagNameNS(NS.rel, "Relationship")]; let rel = all.find((x) => x.getAttribute("Target") === target);
    if (!rel) { rel = links.createElementNS(NS.rel, "Relationship"); rel.setAttribute("Id", `rId${Math.max(0, ...all.map((x) => Number(x.getAttribute("Id").replace(/\D/g, "")) || 0)) + 1}`); rel.setAttribute("Type", `${NS.r}/slide`); rel.setAttribute("Target", target); links.documentElement.append(rel); }
    const link = make("a", "hlinkClick"); link.setAttributeNS(NS.r, "r:id", rel.getAttribute("Id")); link.setAttribute("action", "ppaction://hlinksldjump"); props.prepend(link);
  };
  let open = null;
  for (const node of kids(tree)) {
    const props = nameOf(node); if (!props || node.localName === "nvGrpSpPr") continue;
    const bits = props.getAttribute("name").split("|"), [n, to, step, label] = bits; if (bits.length < 5) { open = null; continue; }
    const name = bits.slice(4).join("|"); props.setAttribute("name", name);
    if (!["Text", "Photo"].includes(name) && !name.startsWith("Zoom>") && node.localName !== "graphicFrame") { // a drawing that says nothing by itself: screen readers pass over it
      const list = make("a", "extLst"), ext = make("a", "ext"), mark = doc.createElementNS("http://schemas.microsoft.com/office/drawing/2017/decorative", "adec:decorative"); ext.setAttribute("uri", "{C183D7F6-B498-43B3-948B-1728B52AA6E4}"); mark.setAttribute("val", "1"); ext.append(mark); list.append(ext); props.append(list);
    }
    if (!n) { open = null; continue; }
    if (open?.n !== n) {
      const group = make("p", "grpSp"), about = make("p", "nvGrpSpPr"), own = make("p", "cNvPr"); own.setAttribute("id", String(++id)); own.setAttribute("name", shift.same.has(label) ? `!!${label}` : label); about.append(own, make("p", "cNvGrpSpPr"), make("p", "nvPr")); group.append(about, make("p", "grpSpPr"));
      tree.insertBefore(group, node); open = { n, group, box: null }; if (step === "1") { taps.push(id); if (star && label === star.slice(0, 80).replace(/\|/g, " ")) main = id; } else if (step) waits[step] = id;
    }
    if (to) jump(props, Number(to));
    const move = node.getElementsByTagNameNS(NS.a, "xfrm")[0], read = (tag, key) => Number(move.getElementsByTagNameNS(NS.a, tag)[0].getAttribute(key)), [x, y] = [read("off", "x"), read("off", "y")], [x2, y2] = [x + read("ext", "cx"), y + read("ext", "cy")], b = open.box;
    open.box = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x2), Math.max(b[3], y2)] : [x, y, x2, y2]; open.group.append(node);
    const frame = open.group.children[1], area = make("a", "xfrm"); for (const [tag, kind, i] of [["off", "xy", 0], ["ext", "size", 0], ["chOff", "xy", 0], ["chExt", "size", 0]]) { const part = make("a", tag), [p, q, r, s] = open.box; part.setAttribute(kind === "xy" ? "x" : "cx", String(kind === "xy" ? p : r - p)); part.setAttribute(kind === "xy" ? "y" : "cy", String(kind === "xy" ? q : s - q)); area.append(part); } frame.replaceChildren(area);
  }
  // Arrows hold on to their boxes: bent at right angles, and moved along by PowerPoint when somebody moves a box
  const EMU = 914400, whole = (n) => String(Math.round(n * EMU)), idOf = (name) => [...doc.getElementsByTagNameNS(NS.p, "cNvPr")].find((x) => x.getAttribute("name") === name)?.getAttribute("id");
  for (const props of [...doc.getElementsByTagNameNS(NS.p, "cNvPr")].filter((x) => x.getAttribute("name").startsWith("Arrow>"))) {
    const [, way, places, from, to] = props.getAttribute("name").split(">"), [x, y, x2, y2] = places.split(",").map(Number), old = props.parentNode.parentNode, down = way !== "across", straight = Math.abs(down ? x2 - x : y2 - y) < 0.02; props.setAttribute("name", `Arrow from ${from} to ${to}`);
    const node = make("p", "cxnSp"), about = make("p", "nvCxnSpPr"), holds = make("p", "cNvCxnSpPr"); about.append(props, holds, make("p", "nvPr")); node.append(about, old.getElementsByTagNameNS(NS.p, "spPr")[0]); old.replaceWith(node); // the library writes a plain line
    const move = node.getElementsByTagNameNS(NS.a, "xfrm")[0], off = move.getElementsByTagNameNS(NS.a, "off")[0], ext = move.getElementsByTagNameNS(NS.a, "ext")[0], w = Math.abs(x2 - x), h = Math.abs(y2 - y); for (const key of ["rot", "flipH", "flipV"]) move.removeAttribute(key);
    if (down && !straight) { const cx = (x + x2) / 2, cy = (y + y2) / 2; off.setAttribute("x", whole(cx - h / 2)); off.setAttribute("y", whole(cy - w / 2)); ext.setAttribute("cx", whole(h)); ext.setAttribute("cy", whole(w)); move.setAttribute("rot", x2 < x ? "5400000" : "16200000"); if (x2 > x) move.setAttribute("flipH", "1"); }
    else { off.setAttribute("x", whole(Math.min(x, x2))); off.setAttribute("y", whole(Math.min(y, y2))); ext.setAttribute("cx", whole(straight && down ? 0 : w)); ext.setAttribute("cy", whole(straight && !down ? 0 : h)); if (y2 < y - 0.01) move.setAttribute("flipV", "1"); }
    node.getElementsByTagNameNS(NS.a, "prstGeom")[0].setAttribute("prst", straight ? "straightConnector1" : "bentConnector3");
    const ends = [["stCxn", idOf(from), down ? 2 : 3], ["endCxn", idOf(to), down ? 0 : 1]]; if (ends.every(([, id]) => id)) for (const [tag, id, idx] of ends) { const end = make("a", tag); end.setAttribute("id", id); end.setAttribute("idx", String(idx)); holds.append(end); }
  }
  const pairs = Object.keys(waits).filter((key) => key[0] === "q" && waits[`a${key.slice(1)}`]).map((key) => [waits[key], waits[`a${key.slice(1)}`]]), shown = build ? taps : [], motion = shown.length || pairs.length ? timing(shown, way, pairs, main) : "";
  const out = (node) => new XMLSerializer().serializeToString(node).replace(/^<\?xml[^>]*\?>\s*/, ""), begin = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  return [begin + out(doc).replace("</p:sld>", () => `${shift.way}${motion}</p:sld>`), begin + out(links)];
}
/* The library writes some parts of a chart in an order, or in a number, that Microsoft's own rules don't allow. PowerPoint forgives that today; the file is written as the rules say. */
const CHART_ORDER = "barDir scatterStyle grouping varyColors ser dLbls gapWidth overlap marker firstSliceAng holeSize smooth axId extLst".split(" "), SERIES_ORDER = "idx order tx spPr invertIfNegative marker explosion dPt dLbls trendline cat val xVal yVal smooth extLst".split(" "), POINT_ORDER = "idx invertIfNegative marker bubble3D explosion spPr extLst".split(" ");
function tidyChart(text) {
  const page = readXml(text), all = (name) => [...page.getElementsByTagNameNS(NS.c, name)], sort = (node, order) => { const kids = [...node.children]; node.replaceChildren(...kids.map((x, i) => [order.indexOf(x.localName) < 0 ? 99 : order.indexOf(x.localName), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2])); }, add = (node, name, value) => { const x = page.createElementNS(NS.c, `c:${name}`); x.setAttribute("val", value); node.append(x); };
  for (const kind of ["barChart", "lineChart", "areaChart", "scatterChart", "doughnutChart"]) for (const chart of all(kind)) {
    const kids = (name) => [...chart.children].filter((x) => x.localName === name); if (["lineChart", "areaChart"].includes(kind) && !kids("grouping").length) add(chart, "grouping", "standard"); kids("axId").slice(2).forEach((x) => x.remove());
    for (const one of kids("ser")) { if (kind !== "barChart") [...one.children].filter((x) => x.localName === "invertIfNegative").forEach((x) => x.remove()); sort(one, SERIES_ORDER); } sort(chart, CHART_ORDER);
  }
  if (all("scatterChart").length) for (const axis of all("valAx")) { [...axis.children].filter((x) => ["auto", "lblAlgn", "lblOffset", "noMultiLvlLbl", "tickLblSkip"].includes(x.localName)).forEach((x) => x.remove()); if (![...axis.children].some((x) => x.localName === "crossBetween")) { add(axis, "crossBetween", "midCat"); const unit = [...axis.children].find((x) => x.localName === "majorUnit"); if (unit) axis.append(unit); } }
  all("dPt").forEach((x) => { if (x.parentNode.parentNode.localName !== "barChart") [...x.children].filter((y) => y.localName === "invertIfNegative").forEach((y) => y.remove()); sort(x, POINT_ORDER); }); return xmlText(page);
}
function finishChart(text, o, look) {
  const cut = (part, change) => { let n = -1; return part.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (one) => change(one, ++n)); }, fill = (hex) => `<c:spPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></c:spPr>`;
  if (o.form === "bridge") return cut(text, (one, n) => (n === 0 ? one.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, "<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>") : one.replace(/(<c:invertIfNegative val="\d"\/>)/, (_, start) => start + o.colors.map((hex, i) => `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/>${fill(hex)}</c:dPt>`).join(""))));
  if (o.form === "ranges") return cut(text, (one, n) => (n === 0 ? one.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, "<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>") : one.replace("<c:cat>", () => `${o.colors.map((pair, i) => `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/>${fill(pair[n - 1])}</c:dPt>`).join("")}<c:cat>`)));
  // One point stands out, and the line through all of them is counted by PowerPoint itself, so it moves along when somebody corrects a value
  if (o.form === "dots") return cut(text, (one) => { const dot = (hex, size) => `<c:marker><c:symbol val="circle"/><c:size val="${size}"/><c:spPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="${look.bg}"/></a:solidFill></a:ln></c:spPr></c:marker>`, star = o.colors.findIndex((hex) => hex !== look.leaf); return one.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/, '<c:spPr><a:ln w="19050"><a:noFill/></a:ln></c:spPr>').replace(/<c:marker>[\s\S]*?<\/c:marker>/, () => dot(look.leaf, 14)).replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, "").replace("<c:xVal>", () => `${star >= 0 ? `<c:dPt><c:idx val="${star}"/>${dot(o.colors[star], 16)}<c:bubble3D val="0"/></c:dPt>` : ""}${o.line ? `<c:trendline><c:spPr><a:ln w="25400"><a:solidFill><a:srgbClr val="${look.soft}"/></a:solidFill><a:prstDash val="dash"/></a:ln></c:spPr><c:trendlineType val="linear"/><c:dispRSqr val="0"/><c:dispEq val="0"/></c:trendline>` : ""}<c:xVal>`); });
  const letters = (hex, size) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr b="1" sz="${size * 100}"><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:pPr><a:endParaRPr lang="en-US"/></a:p></c:txPr>`, shows = (value) => `<c:showLegendKey val="0"/><c:showVal val="${value}"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/>`;
  const labels = (one, inner) => (/<c:dLbls>[\s\S]*?<\/c:dLbls>/.test(one) ? one.replace(/<c:dLbls>[\s\S]*?<\/c:dLbls>/, () => inner) : one.replace("<c:cat>", () => `${inner}<c:cat>`));
  // On a line, only the points that matter carry their value.
  if (o.form === "lines") return cut(text, (one, s) => labels(one, `<c:dLbls>${o.tell.filter((x) => x.s === s).sort((a, b) => a.i - b.i).map((x) => `<c:dLbl><c:idx val="${x.i}"/><c:numFmt formatCode="${formOf(o)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${letters(look.ink, 18)}<c:dLblPos val="${x.below ? "b" : "t"}"/>${shows(1)}</c:dLbl>`).join("")}${shows(0)}</c:dLbls>`));
  if (o.form === "stacked") return cut(text, (one, s) => labels(one, `<c:dLbls><c:numFmt formatCode="${formOf(o)}" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${letters(inkOn(o.colors[s], look), 16)}<c:dLblPos val="ctr"/>${shows(1)}</c:dLbls>`));
  return text;
}
/* A second show inside the same file: only the slides that carry the talk. In PowerPoint: Slide Show, Custom Slide Show. */
function shortShow(deck, five) {
  const ids = [...deck.getElementsByTagNameNS(NS.p, "sldId")]; if (five.length < 3 || five.length >= ids.length) return;
  const make = (name) => deck.createElementNS(NS.p, `p:${name}`), all = make("custShowLst"), one = make("custShow"), list = make("sldLst"); one.setAttribute("name", t("Five minutes")); one.setAttribute("id", "0");
  for (const i of five) { const slide = make("sld"); slide.setAttributeNS(NS.r, "r:id", ids[i].getAttributeNS(NS.r, "id")); list.append(slide); } one.append(list); all.append(one);
  deck.documentElement.insertBefore(all, [...deck.documentElement.children].find((x) => ["photoAlbum", "custDataLst", "kinsoku", "defaultTextStyle", "modifyVerifier", "extLst"].includes(x.localName)) || null);
}
async function finishFile(blob, look, { build, stars, arts, zoom, charts, kinds, moves, five }) {
  const zip = await window.JSZip.loadAsync(blob), read = (part) => zip.file(part).async("string"), numbers = (test) => Object.keys(zip.files).filter((name) => test.test(name)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]);
  // The look's colours as the file's own
  const esc = (value) => String(value).replace(/[&<>"']/g, " ").trim(), theme = "ppt/theme/theme1.xml", color = (name, hex) => `<a:${name}><a:srgbClr val="${hex}"/></a:${name}>`;
  const scheme = `<a:clrScheme name="${esc(look.theme?.name || "Career coach")}">${Object.entries({ dk1: look.ink, lt1: look.bg, dk2: look.deep, lt2: look.tint, accent1: look.near, accent2: look.sun, accent3: look.accent, accent4: look.leaf, accent5: look.pale, accent6: look.soft, hlink: look.accent, folHlink: look.soft }).map(([name, hex]) => color(name, hex)).join("")}</a:clrScheme>`;
  zip.file(theme, (await read(theme)).replace(/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/, () => scheme).replace(/(<a:(?:theme|fontScheme)\b[^>]*?\bname=")[^"]*"/g, (_, start) => `${start}${esc(look.theme?.name || "Career coach")}"`));
  // Dark slides: a colour that flows into a deeper one
  for (const part of numbers(/^ppt\/slideLayouts\/slideLayout\d+\.xml$/)) { const text = await read(part); if (!look.flat && /<p:cSld name="(Opening|Ask|Idea)"/.test(text)) zip.file(part, text.replace(/<p:bgPr>\s*<a:solidFill>[\s\S]*?<\/a:solidFill>/, () => `<p:bgPr><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${look.moment}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${duskOf(look)}"/></a:gs></a:gsLst><a:lin ang="2700000" scaled="0"/></a:gradFill>`)); }
  for (const part of numbers(/^ppt\/slides\/slide\d+\.xml$/)) { const rels = part.replace("slides/", "slides/_rels/") + ".rels", at = part.match(/(\d+)\.xml$/)[1] - 1, [slide, links] = finishSlide(await read(part), await read(rels), build[at], WAYS.includes(kinds[at]), moves[at], stars[at]); zip.file(part, slide); zip.file(rels, links); }
  const main = "ppt/presentation.xml", deck = readXml(await read(main)); shortShow(deck, five); zip.file(main, xmlText(deck).replace(/(<p14:section\b[^>]*?\bid=")(\{[0-9a-f-]+\})"/g, (_, start, id) => `${start}${id.toUpperCase()}"`));
  if (zoom) await addZooms(zip); await addSmart(zip, arts);
  let n = 0; for (const part of numbers(/^ppt\/charts\/chart\d+\.xml$/)) if (charts[n]) zip.file(part, tidyChart(finishChart(await read(part), charts[n], charts[n++].own)));
  // The library lists parts that don't exist and one wrong picture type; PowerPoint may then want to repair the file
  const types = "[Content_Types].xml"; zip.file(types, (await read(types)).replace(/<Override PartName="\/([^"]+)"[^>]*\/>/g, (all, part) => (zip.file(part) ? all : "")).replace('image/jpg"', 'image/jpeg"'));
  // The look goes along, so that it can be used again from this file: colours, letters and shapes, nothing else
  if (look.theme && look.theme.name && !zip.file("docProps/custom.xml")) {
    const { name, main, second, dark, bright, cover, scene, square, title, thin, corner, font, head } = look.theme, card = JSON.stringify({ name, main, second, dark, bright, cover, scene, square, title, thin, corner, font, head }).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), rels = "_rels/.rels";
    zip.file("docProps/custom.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="Career coach look"><vt:lpwstr>${card}</vt:lpwstr></property></Properties>`);
    zip.file(types, (await read(types)).replace("</Types>", '<Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>'));
    zip.file(rels, (await read(rels)).replace("</Relationships>", '<Relationship Id="rIdLook" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/></Relationships>'));
  }
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}
