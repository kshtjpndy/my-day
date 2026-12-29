"use strict";
/* Slides. A slide is saved as words and numbers; fixed designs turn it into shapes, once.
   The same shapes are then drawn on the screen (here), looked over by the coach (as a picture, here)
   and written into the PowerPoint file (pptx.js), so all three are alike. The richer designs are in figures.js.
   Sizes are inches on a slide of 13.33 by 7.5; letter sizes are points. */
const LOOKS = {
  sunrise: { name: w("Sunrise"), scene: "hills", bg: "FFFFFF", ink: "17322C", deep: "18534A", tint: "E9F3EC", near: "2C7466", sun: "FFC93C", accent: "D8431C", leaf: "7FB5A3", pale: "B9CFC7", soft: "4C655E", light: "FFFFFF", moment: "18534A" },
  night: { name: w("Night"), scene: "stars", bg: "10242B", ink: "F2F7F4", deep: "FFFFFF", tint: "1C3A43", near: "22505B", sun: "FFC93C", accent: "FFC93C", leaf: "2F6470", pale: "4A727D", soft: "A9C2BA", light: "FFFFFF", moment: "081419", tones: ["5E9AA7", "3B7480", "FFC93C", "A9C2BA"], second: "8FC7D1" },
  bold: { name: w("Bold"), scene: "circle", bg: "FFFFFF", ink: "2A1510", deep: "8F2410", tint: "FCE8E0", near: "8F2410", sun: "FFC93C", accent: "C8371B", leaf: "E9866C", pale: "EBC4B7", soft: "75544A", light: "FFFFFF", moment: "C8371B" },
  ocean: { name: w("Ocean"), scene: "hills", bg: "FFFFFF", ink: "0F2A3D", deep: "0B4A6F", tint: "E6F1F7", near: "1B6E99", sun: "FFB84D", accent: "C2410C", leaf: "6FB1CF", pale: "B5D3E1", soft: "466273", light: "FFFFFF", moment: "0B3C5D" },
  berry: { name: w("Berry"), scene: "hills", bg: "FFFFFF", ink: "2B1420", deep: "6D1F45", tint: "F8E9F0", near: "8E2F5E", sun: "FFC24B", accent: "B4235A", leaf: "CF86A8", pale: "E6BFD1", soft: "6E4C5C", light: "FFFFFF", moment: "5A1839" },
  clean: { name: w("Clean"), scene: "circle", bg: "FFFFFF", ink: "1D2327", deep: "1D2327", tint: "F0F2F3", near: "4A5860", sun: "F2B632", accent: "B8400E", leaf: "97A5AC", pale: "CBD3D7", soft: "56636A", light: "FFFFFF", moment: "242C31" },
};
/* Two colours mixed: 0 is the first, 1 the second. */
const mixed = (a, b, part) => [0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - part) + parseInt(b.slice(i, i + 2), 16) * part).toString(16).padStart(2, "0")).join("").toUpperCase();
/* The colours of parts in charts and drawings, in a fixed order, and of the second line in a chart. */
const tonesOf = (look) => look.tones || [look.moment, look.leaf, look.sun, look.pale];
const secondOf = (look) => look.second || look.near;
/* Looks that are dark on every slide. */
const isNight = (look) => look.scene === "stars" || Boolean(look.night);
const isColor = (value) => /^[0-9A-Fa-f]{6}$/.test(value || "");
/* The colour that shines on dark boxes, and what covers (the opening and the other full-colour slides) are made of. */
const glowOf = (look) => look.glow || look.sun, coverOf = (look) => look.cover || look.moment, onCover = (look) => look.on || look.light;
const themeOf = (d) => (d.look === "company" && d.theme ? d.theme : d.look === "own" && isColor(d.brand) ? { name: "My colour", main: d.brand.toUpperCase(), cover: "main", scene: "rings", title: "main", font: "Calibri" } : null); // "own": one colour, from before there were themes
const lookOf = (d) => wornBy(d, themeOf(d) ? themeLook(styledTheme(d)) : Object.hasOwn(LOOKS, d.look) ? LOOKS[d.look] : LOOKS.sunrise); // briefing.js: the dress of a briefing, if it has one
/* The ground a slide stands on: white, soft, dark, or with the headline in a coloured side panel. The same design works on all of them. */
const GROUNDS = { plain: w("White"), soft: w("Soft"), dark: w("Dark"), side: w("Side panel") };
const SIDE_KINDS = ["summary", "number", "kpis", "cards", "points", "bars", "trend", "stack", "area", "spread", "scatter", "status", "target", "change", "exercise"], DEEP_KINDS = ["number", "kpis", "crowd", "quote", "share", "compare", "points", "cards", "summary", "like", "change", "target", "risks", "options", "exercise"];
const PANEL = 4.45, panelOf = (look) => (coverOf(look) === "FFFFFF" ? look.moment : coverOf(look)), onPanel = (look) => (coverOf(look) === "FFFFFF" ? look.light : onCover(look));
function lookOn(look, ground) {
  if (ground === "soft") return { ...look, bg: look.tint, tint: isNight(look) ? look.near : "FFFFFF" };
  if (ground !== "dark") return look;
  const g = look.moment, up = (part) => mixed(g, "FFFFFF", part), sun = contrast(glowOf(look), g) >= 3 ? glowOf(look) : "FFFFFF", strong = look.flat && contrast(look.accent, "FFFFFF") >= 4.5 && apart(look.accent, g) > 90;
  return { ...look, lined: false, bg: g, ink: "FFFFFF", deep: "FFFFFF", top: "FFFFFF", tint: up(0.12), near: up(0.3), sun, accent: contrast(sun, g) >= 4.5 ? sun : "FFFFFF", leaf: up(0.45), pale: up(0.32), soft: up(0.74), moment: strong ? look.accent : mixed(g, "000000", 0.42), glow: strong ? "FFFFFF" : sun, tones: [up(0.8), up(0.45), sun, up(0.25)], second: up(0.62), mark: sun };
}
const headWide = (look) => (look.corner ? 9.9 : 11.7); // the corner at the top right stays free for the logo
/* Words that shine on a strong box. */
const glowText = (look) => (contrast(glowOf(look), look.moment) >= 4.5 ? glowOf(look) : look.light);
/* A cell of a table. An organisation's tables have a dark top row and greys, never tints of its colour; the choice is marked by its words. */
function cellOf(look, o, r, c) {
  const mine = c > 0 && c - 1 === o.pick, bold = r === 0 || c === 0 || mine;
  if (look.flat) return r === 0 ? { bold, fill: look.moment, color: mine ? glowOf(look) : look.light } : { bold, fill: r % 2 ? look.bg : look.tint, color: mine ? look.accent : look.ink };
  return { bold, fill: mine ? look.moment : r % 2 ? look.tint : look.bg, color: mine ? look.light : look.ink };
}
const LABELLED = 0.76; // where a headline stands that has a label above it
const SLIDE_FONT = "Calibri", LINE = 1.2, WIDE = 13.333, HIGH = 7.5, DARK = ["title", "idea", "ask"];

/* ---- Letters that fit ---- */
let ruler = null, face = "Carlito", spare = 1; // the letters of the look that is being drawn
const facesOf = (name) => `${name}, ${name === "Carlito" ? "Calibri, " : ""}${["Gelasio", "Caladea", "Tinos"].includes(name) ? "Georgia, serif" : "Arial, sans-serif"}`;
function widthOf(text, size, bold) { // in inches
  ruler ||= document.createElement("canvas").getContext("2d");
  ruler.font = `${bold ? 700 : 400} 100px ${facesOf(face)}`;
  return (ruler.measureText(text).width / 100) * (size / 72) * spare;
}
/* The text as the lines it breaks into. */
function wrapped(text, size, bold, width) {
  const out = [];
  for (const part of String(text).split("\n")) {
    let line = "";
    for (let word of part.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (widthOf(longer, size, bold) <= width * 0.98) { line = longer; continue; }
      if (line) out.push(line);
      while (word.length > 1 && widthOf(word, size, bold) > width) { let n = word.length - 1; while (n > 1 && widthOf(word.slice(0, n), size, bold) > width) n--; out.push(word.slice(0, n)); word = word.slice(n); } // languages without spaces
      line = word;
    }
    out.push(line);
  }
  return out;
}
const heightOf = (text, size, bold, width) => (wrapped(text, size, bold, width).length * size * LINE) / 72;
/* Waits, but not long, until the letters of a look have arrived. */
async function lettersReady(look) {
  const names = [...new Set([look.face || "Carlito", look.headFace || "Carlito"])];
  try { await Promise.race([Promise.all(names.flatMap((name) => [document.fonts.load(`700 40px ${name}`), document.fonts.load(`400 40px ${name}`)])), new Promise((done) => setTimeout(done, 1500))]); } catch { /* other letters fit too */ }
}
/* The biggest size at which the text fits, never below the smallest that a room can read. */
function sizeFor(text, { w: width, h: height, size, min = 16, bold = false }) {
  const longest = Math.max(...String(text).split(/\s+/).map((word) => widthOf(word, 1, bold)));
  for (let now = size; now > min; now--) if (longest * now <= width * 0.98 && heightOf(text, now, bold, width) <= height) return now;
  return min;
}

/* ---- The designs. Each returns shapes, back to front. ----
   full: the slide explains itself, with the sentence that says what it means at the foot. */
function shapesOf(slide, look, { full = true, place = null } = {}) {
  const band = slide.band && slide.kind !== "explained" ? slide.band : null, ground = look.host || !band && DARK.includes(slide.kind) || slide.kind === "picture" ? "" : slide.ground || "", plainLook = look; look = lookOn(look, ground); // drawings keep their colours on every ground
  const side = ground === "side", X = side ? PANEL + 0.55 : 0.8, W = side ? 12.5 - X : 11.7;
  face = look.face || "Carlito"; spare = look.spare || 1; // room for letters this device can't measure
  const out = [], host = look.host, dark = DARK.includes(slide.kind) && !host && !band, ink = dark ? onCover(look) : look.ink;
  let group = null, groups = 0, last = null;
  const put = (type, o) => { out.push({ type, ...(group && { group }), ...o }); return o; };
  const text = (words, o) => { if (!words) return null; const box = { color: ink, min: 16, ...o }; box.size = sizeFor(words, box); return put("text", { ...box, text: String(words) }); };
  const box = (x, y, width, h, fill, name, edge = "") => { const card = look.lined && ground !== "dark" && (fill === look.tint || Boolean(edge)); return put(look.square ? "rect" : "box", { x, y, w: width, h, fill: card ? "FFFFFF" : fill, name, ...((card || edge) && { edge: edge || look.edge || look.leaf }), ...(edge && edge !== look.edge && { thick: true }), ...(card && look.label && { soft: true }) }); }; // some looks draw their boxes as outlines
  const disc = (x, y, width, h, fill, name) => put("disc", { x, y, w: width, h, fill, name });
  const line = (x, y, x2, y2, color, width) => put("line", { x, y, x2, y2, color, width });
  const icon = (sign, x, y, size, color) => put("icon", { sign, x, y, w: size, h: size, fill: color });
  const path = (d, fill, name) => put("path", { d, fill, name });
  const inGroup = (more) => (name, work) => { group = { n: ++groups, name: String(name).slice(0, 80), ...more }; work(); group = null; };
  const step = inGroup({ step: true }), link = (name, to, work) => inGroup({ to })(name, work);
  const fit = (words, o) => Math.min(o.size, ...[words].flat().filter(Boolean).map((one) => sizeFor(one, o))); // one size for all that stand side by side
  /* A name with its text below, in the middle of the height. */
  const pair = (item, x, y, width, h) => {
    const others = slide.items?.includes(item) ? slide.items : [item], head = Math.min(...others.map((one) => fit(one.name, { w: width, h: h * (one.text ? 0.5 : 0.95), size: 28, min: 15, bold: true }))), high = heightOf(item.name, head, true, width);
    const body = Math.min(...others.filter((one) => one.text).map((one) => fit(one.text, { w: width, h: h - heightOf(one.name, head, true, width) - 0.05, size: 22, min: 13 }))), all = high + (item.text ? heightOf(item.text, body, false, width) : 0), start = y + Math.max(0, (h - all) / 2);
    text(item.name, { x, y: start, w: width, h: high + 0.02, size: head, min: head, bold: true, color: look.deep });
    if (item.text) text(item.text, { x, y: start + high, w: width, h: Math.max(0.25, y + h - start - high), size: body, min: body });
  };
  const chart = (o) => { const most = ["stacked", "areas"].includes(o.form) ? Math.max(...o.labels.map((_, i) => o.series.reduce((sum, x) => sum + x.values[i], 0))) : Math.max(...o.series.flatMap((x) => x.values)); last = { ...o, top: scaleTop(most), title: slide.title, tell: [] }; put("chart", last); return last; };
  /* Lines say who they are and where they end; only the point that matters says more. */
  const ends = (labels, series, colors, mark = null, callout = "") => {
    const area = chartRoom(last), slot = last.w / labels.length, y = (value) => area.bottom - (value / last.top) * (area.bottom - area.top), n = labels.length - 1, places = series.map((x, s) => ({ s, y: y(x.values[n]) })).sort((a, b) => a.y - b.y);
    places.forEach((p, i) => { p.at = Math.max(p.y - 0.25, i ? places[i - 1].at + 0.42 : area.top - 0.3); });
    for (const p of places) if (series[p.s].name) text(series[p.s].name, { x: last.x + last.w - slot / 2 + 0.3, y: p.at, w: X + W - (last.x + last.w - slot / 2 + 0.3), h: 0.5, size: 20, min: 12, bold: p.s === 0, valign: "middle", color: p.s ? look.ink : look.accent });
    series.forEach((x, s) => [...new Set([0, mark, n])].filter((i) => i !== null && i !== undefined && i <= n && (i === mark ? s === 0 : true)).forEach((i) => {
      const own = y(x.values[i]), falls = i === n && n > 0 && own - y(x.values[n - 1]) > 0.35 && area.bottom - own > 0.6 && !series.some((other, k) => k !== s && y(other.values[i]) > own && y(other.values[i]) - own < 0.6), below = falls || series.some((other, k) => k !== s && y(other.values[i]) < own && own - y(other.values[i]) < 0.6); last.tell.push({ s, i, below });
      put("text", { text: roundNumber(x.values[i]), x: last.x + i * slot, y: below ? own + 0.08 : own - 0.46, w: slot, h: 0.36, size: 18, bold: true, align: "center", valign: "middle", color: look.ink, native: true });
    }));
    if (callout && mark !== null && mark !== undefined) { const heights = series.map((one) => y(one.values[mark])), under = heights[0] > Math.min(...heights) + 0.05 && heights[0] + 1.22 < area.bottom; // beside the line it is about, on the side where no other line is in the way
      const width = Math.min(4.6, widthOf(callout, 20, true) + 0.2), at = last.x + (mark + 0.5) * slot, x = Math.max(X, Math.min(X + W - width, at - width / 2)), high = Math.min(...heights), low = Math.max(...heights); if (under) line(at, low + 0.48, at, low + 0.8, look.pale, 1.5); else line(at, area.top - 0.28, at, high - 0.42, look.pale, 1.5); text(callout, { x, y: under ? low + 0.82 : area.top - 0.68, w: width, h: 0.38, size: 20, min: 14, bold: true, align: "center", color: look.accent }); }
  };
  /* The person's own photo, or a picture made of signs. */
  const image = (from, x, y, width, h) => {
    if (from.photo) return put("image", { photo: from.photo, x, y, w: width, h, alt: from.alt || from.title, name: "Photo" });
    const seen = isPlace(from.place) ? from.place : guessPlace((from.icons || [])[0]); if (seen) { const old = group; if (!group) group = { n: ++groups, name: placeWords(seen) }; scene(seen, { x, y, w: width, h, full: h === HIGH }, from.mood); group = old; return; }
    const signs = (from.icons || []).filter((sign) => Object.hasOwn(ICONS, sign)), cx = x + width / 2;
    put("rect", { x, y, w: width, h, fill: look.moment, name: "Picture" });
    const part = Math.min(1, h / 5.6), cy = y + h * 0.45, r = 2.15 * part;
    disc(cx - r, cy - r, r * 2, r * 2, glowOf(look), "!!Sun");
    icon(signs[0] || "mountain", cx - 1.25 * part, cy - 1.25 * part, 2.5 * part, inkOn(glowOf(look), look));
    if (!look.flat && !host) put("path", { d: `M${near2(x)} ${near2(h)}L${near2(x)} ${near2(h * 0.86)}C${near2(x + width * 0.3)} ${near2(h * 0.74)} ${near2(x + width * 0.62)} ${near2(h * 0.78)} ${near2(x + width)} ${near2(h * 0.9)}L${near2(x + width)} ${near2(h)}Z`, fill: look.near, name: "Hill" });
    signs.slice(1, 3).forEach((sign, i) => { const at = [x + 0.55, x + width - 1.75][i], up = [y + 0.55 * part, y + 4.6 * (h / 7.5)][i]; disc(at, up, 1.2, 1.2, look.leaf, "Sign"); icon(sign, at + 0.3, up + 0.3, 0.6, inkOn(look.leaf, look)); });
  };
  /* People in a place, see cast.js. */
  const scene = (name, where, mood) => drawPlace(put, name, where, plainLook, slide.lead || castOf(slide.person || slide.title), mood);
  const tools = { rect: (x, y, w, h, fill, name) => put("rect", { x, y, w, h, fill, name }), path, disc }, stage = roomOf(look, slide.kind);
  const hills = () => {
    if (look.flat) { themeScene(look, tools, stage.low); if (!(look.theme?.logo && look.theme.wide) && !stage.low && !look.label && look.scene !== "contour") disc(0.8, 6.55, 0.34, 0.34, look.say, "!!Sun"); return; }
    if (look.scene === "circle") { disc(9.0, 2.7, 6.6, 6.6, look.near, "Circle"); disc(10.1, 4.0, 2.1, 2.1, look.sun, "!!Sun"); return; }
    if (look.scene === "stars") [[12.6, 0.5], [12.9, 2.6], [9.1, 3.9], [12.4, 3.5], [8.3, 4.9]].forEach(([x, y], i) => disc(x, y, 0.05 + (i % 2) * 0.03, 0.05 + (i % 2) * 0.03, look.light, "Star"));
    disc(9.9, 3.7, 2.2, 2.2, look.sun, "!!Sun"); disc(7.4, 5.35, 9, 5, look.leaf, "Hill"); disc(4.6, 6.15, 7.6, 4, look.near, "Near hill");
  };
  const title = (o) => { face = look.headFace || face; const bold = !look.thin, size = sizeFor(slide.title, { ...o, bold }), bottom = o.y + Math.min(o.h, heightOf(slide.title, size, bold, o.w)); face = look.face || "Carlito"; return { ...o, size, bold, text: slide.title, bottom, face: look.headFace }; };
  /* The logo: on covers below the words, on the other slides in the corner, where the way through the talk would be. */
  const logo = () => { const { logo: id, wide = 1 } = look.theme || {}; if (!id || !wide || half || host) return false; const most = dark ? [2.6, wide < 1.5 ? 0.95 : 0.75] : [1.7, wide < 1.5 ? 0.62 : 0.42], w = Math.min(most[0], most[1] * wide), h = w / wide; if (look.corner) { const at = { x: 12.73 - w, y: 0.5 }; if (dark && (coverOf(look) !== "FFFFFF" || look.theme.scene !== "plain")) put("rect", { x: at.x - 0.18, y: at.y - 0.15, w: w + 0.36, h: h + 0.3, fill: "FFFFFF", name: "Logo ground" }); put("image", { photo: id, fit: true, ...at, w, h, alt: t("Logo: {name}", { name: look.theme.name }), name: "Logo" }); return false; } if (dark && coverOf(look) !== "FFFFFF") put("rect", { x: 0.8, y: 6.12, w: w + 0.36, h: h + 0.3, fill: "FFFFFF", name: "Logo ground" }); put("image", { photo: id, fit: true, x: dark ? (coverOf(look) !== "FFFFFF" ? 0.98 : 0.8) : 11.85 - w, y: dark ? 6.27 : 6.95 - h / 2 + 0.12, w, h, alt: t("Logo: {name}", { name: look.theme.name }), name: "Logo" }); return true; };
  const half = slide.kind === "picture" && !host && !band;
  if (host && slide.kind === "title") return { dark, look, ground, head: { text: slide.title, size: 38 }, shapes: [] };
  if (dark) {
    if (slide.footer) text(slide.footer, { x: 0.8, y: 6.93, w: 5, h: 0.35, size: 13, min: 10, color: stage.low ? inkOn(footOf(look), look) : onCover(look) });
    if (slide.kind === "idea") {
      if (look.flat) hills(); else if (look.scene === "circle") disc(8.6, 3.4, 7.2, 7.2, look.near, "Circle"); else disc(8.9, 4.5, 6.4, 6.4, look.sun, "!!Sun");
      const head = title({ x: 0.8, y: 0.9, w: stage.w, h: stage.h, size: stage.size, min: stage.min, color: onCover(look) });
      const gap = stage.tight ? 0.25 : 0.45; text(slide.text, { x: 0.8, y: head.bottom + gap, w: stage.say, h: stage.end - head.bottom - gap, size: 26, min: 18 }); logo();
      return { dark, look, ground, head, shapes: out };
    }
    hills();
    const first = slide.kind === "title"; if (first && slide.over) text(slide.over, { x: 0.8, y: 0.52, w: stage.w, h: 0.4, size: 19, min: 14, bold: true, color: look.say || onCover(look) });
    const head = title({ x: 0.8, y: first ? 1.0 : 0.8, w: stage.w, h: slide.steps?.length ? 1.7 : stage.h, size: stage.size, min: stage.min, color: onCover(look) });
    if (first) text(slide.text, { x: 0.8, y: Math.max(stage.tight ? 2.4 : 3.3, head.bottom + 0.35), w: stage.say, h: stage.tight ? 1.2 : 1.3, size: 26, min: 18, color: look.say || look.sun });
    else {
      let y = Math.max(stage.tight || slide.steps?.length ? 2.6 : 3.1, head.bottom + 0.4);
      if (slide.steps?.length) { const say = slide.points?.[0]; if (say) { y = head.bottom + 0.25; const o = text(say, { x: 0.8, y, w: stage.say, h: 0.8, size: 22, min: 16 }); y += heightOf(say, o.size, false, stage.say) + 0.3; } nextSteps(slide, { look, text, box, disc, step, fit }, y, Math.min(2.9, (stage.low ? 5.85 : 6.0) - y)); } else
      for (const point of slide.points || []) { const o = text(point, { x: 0.8, y, w: stage.say, h: 0.95, size: 26, min: 18, bold: true }); y += heightOf(point, o.size, true, o.w) + 0.2; }
    }
    logo();
    return { dark, look, ground, head, shapes: out };
  }
  const labelled = look.label && !half && !side && !host, beside = half && slide.flip ? 6.4 : 0; // every second picture stands on the left
  if (side) put("rect", { x: 0, y: 0, w: PANEL, h: HIGH, fill: panelOf(look), name: "Panel", master: true });
  const wide = half ? 6.1 : headWide(look), head = side ? title({ x: 0.55, y: 0.75, w: PANEL - 1.0, h: 3.75, size: 34, min: 20, color: onPanel(look) }) : title({ x: 0.8 + beside, y: labelled ? LABELLED : 0.55, w: wide - (beside ? 0.75 : 0), h: half ? 2.3 : band ? 1.05 : labelled ? 1.25 : 1.4, size: band ? 31 : look.label ? 33 : 38, min: band ? 24 : 26, color: look.top || look.deep });
  if (labelled && slide.part) text(slide.part, { x: 0.8, y: 0.4, w: 8, h: 0.32, size: 16, min: 14, bold: true, color: look.accent });
  if (look.motif && !half && !host && !(look.corner && look.theme?.logo)) LOOK_MARKS[look.scene]?.(look, tools);
  const so = full && slide.so && !half && !band ? slide.so : "", soSize = so ? sizeFor(so, { w: 10.6, h: 0.72, size: 20, min: 14, bold: true }) : 0, soHigh = so && !side ? Math.max(0.56, heightOf(so, soSize, true, 10.6) + 0.2) : 0;
  const top = host ? host.top : side ? (look.corner && look.theme?.logo ? 1.35 : 0.8) : head.bottom + (band ? 0.35 : 0.45), under = slide.from || slide.invented || slide.footer, low = host ? host.low - (under ? 0.42 : 0) : under ? 6.72 : 6.85, bandHigh = band ? bandPlan(band).high : 0, foot = band ? low - bandHigh - 0.28 : so && !side ? low - soHigh - 0.2 : low, room = foot - top;
  const draw = {
    number() {
      const points = slide.points || [], sized = (h) => sizeFor(slide.number, { w: W, h, size: side ? 120 : 150, min: 54, bold: true }), first = sized(2.6), beside = !side && points.length && widthOf(slide.number, first, true) < 6.2;
      const size = beside || side ? first : Math.min(first, sized(Math.max(1.2, room - 1.15 - (points.length ? 1.05 : 0)))); // the lines below keep their room
      const own = beside ? 6.6 : W, high = heightOf(slide.number, size, true, W), y = side ? top + 0.3 : top;
      put("text", { text: slide.number, x: X, y, w: Math.max(own, W * !beside), h: high, size, bold: true, color: look.accent });
      const label = text(slide.label, { x: X, y: y + high + 0.05, w: own, h: beside ? 1.6 : 0.95, size: 28, min: 20 });
      const after = label.y + heightOf(slide.label, label.size, false, own) + 0.45, each = (foot - after) / Math.max(1, points.length);
      points.forEach((point, i) => (beside ? text(point, { x: 8.0, y: top + 0.55 + i * 1.75, w: 4.5, h: 1.6, size: 24, min: 18, color: look.soft }) : side ? text(point, { x: X, y: after + i * Math.min(1.2, each), w: W, h: Math.min(1.1, each - 0.1), size: 24, min: 16, color: look.soft }) : text(point, { x: 0.8 + i * 6.0, y: after, w: 5.6, h: Math.max(0.6, foot - after), size: 22, min: 16, color: look.soft })));
    },
    compare() {
      const seen = isPlace(slide.left.place) && isPlace(slide.right.place) && room > 3, pic = seen ? Math.min(2.5, room * 0.46) : 0; if (seen) return pictured(pic);
      const tall = (part, width) => { const text = { w: width, h: room - 1.7, size: 32, min: 16 }; return heightOf(part.name, 28, true, width) + heightOf(part.text, sizeFor(part.text, text), false, width); };
      const h = Math.min(room, Math.max(3.2, tall(slide.left, 4.3) + 1.3, tall(slide.right, 5.25) + 1.3));
      box(0.8, top, 5.2, h, look.tint, "Before"); box(6.2, top, 6.3, h, look.moment, "After");
      const heads = Math.min(...[[slide.left, 4.3], [slide.right, 5.25]].map(([part, w]) => fit(part.name, { w, h: 0.9, size: 28, min: 20, bold: true }))), under = (part, w) => h - 0.95 - heightOf(part.name, heads, true, w), bodies = Math.min(...[[slide.left, 4.3], [slide.right, 5.25]].map(([part, w]) => fit(part.text, { w, h: under(part, w), size: 32, min: 16 })));
      const side = (part, x, width, color) => { text(part.name, { x, y: top + 0.4, w: width, h: 0.9, size: heads, min: heads, bold: true, color }); text(part.text, { x, y: top + 0.55 + heightOf(part.name, heads, true, width), w: width, h: under(part, width), size: bodies, min: bodies, color }); };
      side(slide.left, 1.15, 4.3, look.ink); side(slide.right, 6.9, 5.25, look.light);
      disc(5.65, top + h / 2 - 0.45, 0.9, 0.9, look.sun, slide.choice ? "Or" : "Then"); put("text", { text: slide.choice ? t("or") : "→", x: 5.65, y: top + h / 2 - 0.45, w: 0.9, h: 0.9, size: slide.choice ? 20 : 30, bold: true, color: inkOn(look.sun, look), align: "center", valign: "middle" });
    },
    bars() {
      text(slide.unit, { x: X, y: top - 0.1, w: Math.min(W, 5.4), h: 0.4, size: 18, min: 14, color: look.soft });
      if (slide.callout) { const n = slide.labels.length, slot = W / n, middle = X + slot * ((slide.mark ?? n - 1) + 0.5), width = Math.min(6, widthOf(slide.callout, 22, true) + 0.2), x = Math.min(X + W - width, Math.max(X, middle - width / 2));
        text(slide.callout, { x, y: top + 0.3, w: width, h: 0.45, size: 22, min: 14, bold: true, color: look.accent, align: x + width >= X + W - 0.01 ? "right" : x <= X + 0.01 ? "left" : "center" }); }
      chart({ form: "columns", x: X, y: top + 1.0, w: W, h: room - 1.0, labels: slide.labels, series: [{ name: slide.unit, values: slide.values }], colors: slide.values.map((_, i) => (i === (slide.mark ?? -1) ? (look.mark || look.accent) : look.pale)) });
    },
    points() { rows(slide.items, look.deep, () => {}); },
    risks() {
      text(t("What could go wrong"), { x: 0.8, y: top - 0.1, w: 5.4, h: 0.4, size: 18, min: 14, color: look.soft }); text(t("What we do about it"), { x: 7.1, y: top - 0.1, w: 5.4, h: 0.4, size: 18, min: 14, color: look.soft });
      const n = slide.items.length, gap = 0.2, h = Math.min(1.45, (room - 0.5 - gap * (n - 1)) / n), heads = fit(slide.items.map((x) => x.name), { w: 4.8, h: h - 0.2, size: 24, min: 16, bold: true }), bodies = fit(slide.items.map((x) => x.text), { w: 5.4, h: h - 0.1, size: 22, min: 16 });
      slide.items.forEach((item, i) => step(item.name, () => { const y = top + 0.5 + i * (h + gap);
        box(0.8, y, 5.4, h, look.tint, "Risk"); text(item.name, { x: 1.1, y: y + 0.1, w: 4.8, h: h - 0.2, size: heads, min: heads, bold: true, valign: "middle" });
        icon("right", 6.42, y + h / 2 - 0.2, 0.4, look.accent); text(item.text, { x: 7.1, y: y + 0.05, w: 5.4, h: h - 0.1, size: bodies, min: bodies, valign: "middle" }); }));
    },
    path() { // the way climbs, like a way uphill
      const n = slide.items.length, slot = 11.7 / n, r = 0.36, width = slot - 0.35, inOne = fit(slide.items.map((x) => x.name), { w: width, h: 0.48, size: 26, min: 12, bold: true }), heads = inOne >= 19 ? inOne : fit(slide.items.map((x) => x.name), { w: width, h: 0.85, size: 26, min: 16, bold: true });
      const plan = (rise) => { const yOf = (i) => top + rise + 0.45 - (rise * i) / (n - 1), under = (i) => yOf(i) + 0.72 + heightOf(slide.items[i].name, heads, true, width); return { yOf, under, bodies: Math.min(...slide.items.map((x, i) => fit(x.text, { w: width, h: Math.max(0.6, foot - under(i)), size: 23, min: 14 }))) }; };
      const steep = Math.min(1.7, room * 0.32), { yOf, under, bodies } = [1, 0.75, 0.5, 0.3].map((part) => plan(steep * part)).reduce((best, one) => (best.bodies >= 19 || one.bodies <= best.bodies ? best : one)); // a gentler slope when the words need the room
      if (!so && !band) { disc(-3.5, 6.35, 12, 4, look.tint, "Hill"); disc(6.2, 5.75, 11, 5, look.tint, "Hill"); }
      line(0.8 + r, yOf(0), 0.8 + r + slot * (n - 1), yOf(n - 1), look.pale, 6);
      slide.items.forEach((item, i) => step(item.name, () => { const x = 0.8 + i * slot, y = yOf(i), last = i === n - 1;
        disc(x, y - r, r * 2, r * 2, last ? look.sun : look.near, "Stop");
        text(item.name, { x, y: y + 0.6, w: width, h: 0.85, size: heads, min: heads, bold: true, color: look.deep });
        text(item.text, { x, y: under(i), w: width, h: Math.max(0.6, foot - under(i)), size: bodies, min: bodies }); }));
    },
    options() {
      const rowsOf = [["", ...slide.head], ...slide.rows.map((row) => [row.name, ...row.cells])], first = 2.9, other = (11.7 - first) / slide.head.length, h = Math.min(1.05, room / rowsOf.length);
      const size = Math.min(...rowsOf.flatMap((row, r) => row.map((cell, c) => (cell ? sizeFor(cell, { w: (c ? other : first) - 0.3, h: h - 0.15, size: 24, min: 14, bold: r === 0 || c === 0 || c - 1 === slide.pick }) : 24))));
      put("table", { x: 0.8, y: top, w: 11.7, cols: [first, ...slide.head.map(() => other)], rowH: h, size, rows: rowsOf, pick: slide.pick ?? -1, colors: look });
    },
  };
  // Inside an organisation's template the big statements stand on its normal slides
  if (host || band) { draw.idea = () => { box(0.8, top, 11.7, room, look.moment, "Thought"); icon("bulb", 1.3, top + room / 2 - 0.9, 1.8, glowOf(look)); text(slide.text || slide.title, { x: 3.8, y: top + 0.3, w: 8.2, h: room - 0.6, size: 38, min: 20, bold: true, valign: "middle", color: look.light }); };
    draw.ask = () => { if (slide.steps?.length) { const say = slide.points?.[0]; if (say) text(say, { x: 0.8, y: top, w: 11.7, h: 0.6, size: 22, min: 14 }); return nextSteps(slide, { look, text, box, disc, step, fit }, top + (say ? 0.75 : 0), Math.min(2.9, room - (say ? 0.75 : 0))); } const points = slide.points || [], n = Math.max(1, points.length), h = Math.min(1.35, room / n), size = fit(points, { w: 10.2, h: h - 0.3, size: 30, min: 18, bold: true }); points.forEach((point, i) => step(point, () => { const y = top + i * h; if (i) line(0.8, y, 12.5, y, look.pale, 1); disc(0.8, y + h / 2 - 0.36, 0.72, 0.72, i ? look.near : look.sun, "Sign"); icon("check", 0.98, y + h / 2 - 0.18, 0.36, inkOn(i ? look.near : look.sun, look)); text(point, { x: 1.95, y: y + 0.15, w: 10.2, h: h - 0.3, size, min: size, bold: true, valign: "middle", color: look.deep }); })); }; }
  function rows(items, color) {
    const n = items.length, h = Math.min(side ? 1.9 : 1.6, room / n), first = side ? 2.6 : 3.9, x2 = X + first + 0.3, w2 = X + W - x2, heads = fit(items.map((x) => x.name), { w: first, h: h - 0.24, size: 30, min: 18, bold: true }), bodies = fit(items.map((x) => x.text), { w: w2, h: h - 0.24, size: 26, min: 16 });
    items.forEach((item, i) => step(item.name, () => { const y = top + i * h; if (i) line(X, y, X + W, y, look.pale, 1);
      text(item.name, { x: X, y: y + 0.12, w: first, h: h - 0.24, size: heads, min: heads, bold: true, color, valign: "middle" }); text(item.text, { x: x2, y: y + 0.12, w: w2, h: h - 0.24, size: bodies, min: bodies, valign: "middle" }); }));
  }
  /* Two sides, each with its picture. */
  function pictured(high) {
    const parts = [[slide.left, X], [slide.right, X + W / 2 + 0.3]], w = W / 2 - 0.3, h = room, names = fit(parts.map(([part]) => part.name), { w: w - 0.5, h: 0.5, size: 27, min: 16, bold: true }), bodies = fit(parts.map(([part]) => part.text), { w: w - 0.5, h: h - high - 0.98, size: 24, min: 14 });
    parts.forEach(([part, x], i) => step(part.name, () => { box(x, top, w, h, i ? look.moment : look.tint, i ? "After" : "Before"); scene(part.place, { x: x + 0.14, y: top + 0.14, w: w - 0.28, h: high }, part.mood); text(part.name, { x: x + 0.25, y: top + high + 0.24, w: w - 0.5, h: 0.5, size: names, min: names, bold: true, valign: "middle", color: i ? glowText(look) : look.deep }); text(part.text, { x: x + 0.25, y: top + high + 0.8, w: w - 0.5, h: h - high - 0.95, size: bodies, min: bodies, color: i ? look.light : look.ink }); }));
    const cx = X + W / 2, cy = top + 0.14 + high / 2; disc(cx - 0.38, cy - 0.38, 0.76, 0.76, look.sun, "Then"); icon("right", cx - 0.19, cy - 0.19, 0.38, inkOn(look.sun, look));
  }
  const before = out.length; if (Object.hasOwn(draw, slide.kind)) draw[slide.kind](); else (OWN_DRAWN[slide.kind] || FIGURES[slide.kind])(slide, { apart: !half, look, top, foot, room, text, box, disc, line, icon, path, chart, ends, image, step, link, pair, fit, scene, X, W, side, put, inGroup });
  for (const o of out.slice(before)) o.art = true; // the drawing itself, without what stands on every slide
  if (band) { const draw = () => drawBand(band, { look, x: 0.8, y: low - bandHigh, width: 11.7, box, text, line, tap: Boolean(slide.reveal) }); if (slide.reveal) inGroup({ to: slide.reveal })(t("To the answer"), draw); else draw(); }
  if (so && side) { const high = Math.min(2.2, HIGH - 0.75 - head.bottom - 0.45), size = sizeFor(so, { w: PANEL - 1.0, h: high, size: 21, min: 14 }), real = heightOf(so, size, false, PANEL - 1.0); text(so, { x: 0.55, y: 6.55 - real, w: PANEL - 1.0, h: real + 0.05, size, min: size, color: onPanel(look) }); }
  else if (so) { const y = low - soHigh; disc(0.8, y + soHigh / 2 - 0.23, 0.46, 0.46, look.sun, "What it means"); icon("bulb", 0.9, y + soHigh / 2 - 0.13, 0.26, inkOn(look.sun, look)); text(so, { x: 1.45, y, w: 10.6, h: soHigh, size: soSize, min: soSize, bold: true, valign: "middle", color: look.deep }); }
  const below = [slide.footer, slide.extra && t("Appendix"), slide.invented && t("Imagined example"), slide.from && t("Source: {source}", { source: slide.from })].filter(Boolean).join(". ");
  if (below) text(below, { x: half ? 0.8 + beside : X, y: host ? host.low - 0.33 : 6.93, w: half ? 5.8 : host ? 11.7 : side ? 3.8 : 7.6, h: 0.35, size: 13, min: 10, color: look.soft });
  // Where we are in the talk: the sun of the opening slide wanders along. In PowerPoint it really moves.
  if (logo()) { /* the corner is taken */ } else if (place && !half && !host) { const from = 9.0, to = 11.8, x = from + (to - from) * place.part; line(from, 7.09, to, 7.09, look.pale, 1.5); put("disc", { x: x - 0.1, y: 6.99, w: 0.2, h: 0.2, fill: look.sun, name: "!!Sun" }); }
  if (place?.home && !half && !host) inGroup({ to: place.home })(t("To the overview"), () => { disc(0.22, 6.92, 0.36, 0.36, look.tint, "Button"); icon("house", 0.3, 7.0, 0.2, look.deep); });
  if (look.label && ground !== "dark" && !half) paleSigns(out);
  return { dark, look, ground, head, shapes: out, area: { x: X, y: top, w: W, h: room } };
}
/* The line at the foot: the person's own words, and in a briefing the name of the talk, if a source leaves room for it. */
const footerOf = (d, slide, look) => { const words = [d.label, look.label && !DARK.includes(slide.kind) && (slide.from || "").length < 45 && firstWords(noStop(d.title))].filter(Boolean).join(". "); return words ? { footer: words } : {}; };
/* All slides of a talk, with the slides the app makes itself: the opening, the overview of the parts, and the sources. at: the place in the saved list. */
function slidesOf(d, short = false) {
  const every = d.slides || [], look = lookOf(d), under = groundsOf(every, look, beatOf(d)), cast = castFor(every, d); let pictures = 0;
  const use = editionOf(d), all = every.map((slide, i) => ({ ...slide, at: i, ground: under[i], ...(slide.ground && { chosen: slide.ground }), lead: cast(slide), ...(slide.kind === "picture" && { flip: slide.ground ? slide.ground === "side" : pictures++ % 2 === 1 }) })).filter((slide) => !short || slide.main && !slide.extra), own = [...all.filter((x) => !x.extra), ...all.filter((x) => x.extra)], list = [{ kind: "title", ...(look.label && isBriefing(planOf(d)) && { over: t(FRAMES.briefing[0]) }), title: d.title, text: d.sub || "", main: true, notes: d.hello || "", cue: "", at: -1 }, ...withPages(d, use, own)];
  const starts = own.filter((slide, i) => slide.part && slide.part !== own[i - 1]?.part), parts = starts.filter((slide, i) => starts.findIndex((x) => x.part === slide.part) === i);
  const plan = planOf(d), first = plan && (AUDIENCES[plan.who].few || isBriefing(plan)) && (d.minutes || 10) <= 10; // people who decide get the answer at once, without an overview before it
  if (use === "read" && !short && own.length >= 3) list.splice(1, 0, firstPage(d, own));
  else if (!short && !first && parts.length >= 2 && own.length >= 5) {
    const agenda = { kind: "agenda", title: !d.opening && d.idea && d.idea.length <= 90 ? noStop(d.idea) : t("The way through this talk"), notes: t("Say in one breath where the talk goes, then start with the first part."), cue: "", at: -2, items: parts.slice(0, 8).map((slide) => ({ name: slide.part, text: d.opening ? "" : (own.find((x) => x.part === slide.part && x.kind !== "summary") || slide).title, goal: isLong(d) ? chapterGoal(d, slide) : slide.at, ...(d.zoom && !look.host && { peek: slide }) })) }; agendaPlaces(agenda, own);
    list.splice(1, 0, agenda);
  }
  if (!short) list.splice(0, list.length, ...withChapters(d, list, look, use));
  const sources = [...new Set(own.flatMap((slide) => (slide.from || "").split(/;\s+/)).map((name) => name.trim()).filter(Boolean))];
  const more = own.filter((x) => x.extra); if (more.length >= 2) list.splice(list.findIndex((x) => x.extra), 0, { kind: "digest", title: t("If you want to know more"), so: "", notes: "", cue: "", at: -8, extra: true, items: more.map((x) => ({ name: x.title, goal: x.at })) });
  if (!short) list.push(...lastPages(use, own));
  if (!short) { const pages = Math.ceil(sources.length / 14), shown = [...list]; for (let k = 0; k < pages; k++) list.push({ kind: "sources", title: `${t("Where the figures and facts come from")}${pages > 1 ? ` (${k + 1}/${pages})` : ""}`, notes: "", cue: "", at: k ? -60 - k : -3, items: sources.slice(k * 14, k * 14 + 14).map((name, i) => ({ n: k * 14 + i + 1, on: shown.flatMap((x, at) => ((x.from || "").split(/;\s+/).some((y) => y.trim() === name) ? [at + 1] : [])), name: rowsFor(name, d.found).some((row) => /the maker's own claim/.test(row)) ? `${name} (${t("told by the maker")})` : name, url: linkFor(name, d.found) })) }); }
  const placeOf = (at) => list.findIndex((x) => x.at === at) + 1; for (const page of list) if (page.items && page.at < -1) page.items = page.items.map((x) => (x.goal === undefined ? x : { ...x, to: placeOf(x.goal) }));
  if (!short && use !== "read" && isLong(d)) { const clock = clockOf(d, list); list.forEach((x, i) => { if (["chapter", "pause", "recap"].includes(x.kind)) x.notes = `${t("Minute {a} of {b}.", { a: Math.round(clock[i]), b: d.minutes })} ${x.notes}`; }); }
  const answerTo = (slide) => (slide.band && slide.quiz && slide.reply ? list.findIndex((x) => x.kind === "answers" && x.items.some((y) => y.goal === slide.at)) + 1 : 0);
  return list.map((slide, i) => ({ ...slide, ...(answerTo(slide) && { reveal: answerTo(slide) }), ...footerOf(d, slide, look), spot: i ? { part: i / Math.max(1, list.length - 1), home: slide.extra && slide.at !== -8 && placeOf(-8) ? placeOf(-8) : ["agenda", "digest"].includes(list[1]?.kind) && (slide.at === -8 || !["agenda", "digest"].includes(slide.kind)) ? 2 : 0 } : null }));
}
/* Which ground each slide gets, so that neighbours never look alike and the talk has a rhythm. What the person chose stays. */
const sideFits = new WeakMap();
function fitsSide(slide, look) {
  const key = `${look.name}|${look.font || ""}`, known = sideFits.get(slide) || {}; if (key in known) return known[key];
  const one = { ...slide, ground: "side" }, fine = !faultsOf(one, look).length && shapesOf(one, look).shapes.every((o) => o.type !== "text" || o.size >= 14 || o.y > 6.8);
  sideFits.set(slide, { ...known, [key]: fine }); return fine;
}
function groundsOf(slides, look, beat = { side: 4, dark: 5, soft: true }) {
  let side = -beat.side - 5, deep = 2 - beat.dark, before = ""; const night = isNight(look);
  return slides.map((slide, i) => {
    let ground = ""; const special = ["side", "dark"].includes(before);
    if (look.host || DARK.includes(slide.kind) || slide.kind === "picture") { before = "dark"; return ""; }
    if (slide.ground) ground = slide.ground === "plain" ? "" : slide.ground;
    else if (look.label) ground = ""; // a briefing stays white, unless the person chooses something else
    else if (!special && i - side >= beat.side && i > 0 && SIDE_KINDS.includes(slide.kind) && fitsSide(slide, look)) ground = "side";
    else if (!special && !night && i - deep >= beat.dark && DEEP_KINDS.includes(slide.kind)) ground = "dark";
    else if (!night && beat.soft && before === "") ground = "soft";
    if (ground === "side") side = i; if (ground === "dark") deep = i; before = ground; return ground;
  });
}
/* The web address of a source, from the line of the public facts that names it. No link is better than a wrong one: a month or a year alone is no match. */
const COMMON = /^(the|and|for|with|from|news|report|undated|january|february|march|april|may|june|july|august|september|october|november|december|\d+)$/;
/* The finds that a source on a slide names: those that share most of its words, and its month or year if both say one. */
function rowsFor(name, found) {
  const split = (text) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1), all = split(name), words = all.filter((word) => !COMMON.test(word));
  let most = 0, best = []; if (!words.length) return [];
  for (const row of String(found || "").split("\n")) {
    if (!row.startsWith("- ") && !(isFree(found) && row.trim())) continue; const url = row.match(/https:\/\/[^\s)\]>"']+/)?.[0] || "", text = row.replace(url, ""), end = text.match(/\(([^()]*)\)\s*$/), has = new Set(split(end ? end[1].split(";")[0] : text)), share = words.filter((word) => has.has(word)).length / words.length;
    if (share < 0.6) continue; const score = share + all.filter((word) => /\d/.test(word) && has.has(word)).length / 100; if (score > most + 1e-9) { most = score; best = []; } if (score >= most - 1e-9) best.push(row);
  }
  return best;
}
/* Its page, if the finds that name it stand on one. No link is better than a wrong one. */
const linkFor = (name, found) => { const rows = rowsFor(name, provenOnly(found)), page = rows.map((row) => row.match(/https:\/\/[^\s)\]>"']+/)?.[0]).find(Boolean) || ""; return page.replace(/[.,;]+$/, ""); };
const slideShapes = (slide, look, full = true) => shapesOf(slide, look, { full, place: slide.spot });

/* ---- On the screen ---- */
/* Gaps such as [add figure] are marked, so that they are filled before the talk. */
const HOLE = /\[[^\][\n]{2,80}\]/g;
function withHoles(node, text) {
  let last = 0;
  for (const m of String(text).matchAll(HOLE)) { node.append(text.slice(last, m.index), el("mark", "", m[0])); last = m.index + m[0].length; }
  node.append(String(text).slice(last));
  return node;
}
const roundNumber = (value) => new Intl.NumberFormat(words.code, { maximumFractionDigits: 2 }).format(value);
const SVG_NS = "http://www.w3.org/2000/svg";
const photoUrl = (id) => `/_blob/${id}`;
const chartWords = (o) => (o.form === "dots" ? o.points.map(([x, y], i) => `${o.labels[i] ? `${o.labels[i]}: ` : ""}${roundNumber(x)}, ${roundNumber(y)}`).join("; ") : o.form === "ranges" ? o.spans.map((x, i) => `${o.labels[i]} ${x.map(roundNumber).join(", ")}`).join("; ") : `${o.series.map((x) => `${x.name}: ${o.labels.map((label, i) => `${label} ${roundNumber(x.values[i])}`).join(", ")}`).join(". ")}`);
/* onLink: what a tap on a part of the overview does. quiz: in the show, an answer waits for a tap on its question. shown: with step by step, how many parts are already visible. */
function drawSlide(slide, look, number = 0, { full = true, onLink = null, shown = Infinity, quiz = false } = {}) {
  const { dark, head, shapes, look: own } = slideShapes(slide, look, full), node = el("div", "slide"), paint = (hex) => `#${hex}`;
  const given = look; look = own; node.style.background = !dark ? paint(look.bg) : look.flat ? paint(coverOf(look)) : `linear-gradient(135deg, ${paint(look.moment)}, ${paint(duskOf(look))})`; node.style.color = paint(dark ? onCover(look) : look.ink); if (look.face) node.style.fontFamily = facesOf(look.face);
  const at = (child, { x, y, w: width, h }) => { for (const [key, value] of Object.entries({ x, y, w: width, h })) child.style.setProperty(`--${key}`, Number(value).toFixed(3)); return child; };
  const words = (tag, o) => { const p = at(el(tag, "words"), o); if (o.web) { const a = p.appendChild(el("a", "", o.text)); a.href = o.web; a.target = "_blank"; a.rel = "noopener noreferrer"; a.style.color = "inherit"; } else p.append(withHoles(el("span"), o.text)); p.style.setProperty("--size", o.size); p.style.color = paint(o.color); if (o.bold) p.style.fontWeight = 700; else if (tag === "h2") p.style.fontWeight = 400; if (o.align) p.style.textAlign = o.align; if (o.valign === "middle") p.style.alignContent = "center"; if (o.valign === "bottom") p.style.alignContent = "end"; if (o.turn) p.style.transform = `rotate(${o.turn}deg)`; if (o.face) p.style.fontFamily = facesOf(o.face); return p; };
  const vector = (d, fill, edge, box, view) => { const svg = document.createElementNS(SVG_NS, "svg"), p = svg.appendChild(document.createElementNS(SVG_NS, "path")); svg.setAttribute("viewBox", view); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); p.setAttribute("fill", paint(fill)); if (edge) { p.setAttribute("stroke", paint(edge)); p.setAttribute("stroke-width", "0.03"); } return at(svg, box); };
  const whole = { x: 0, y: 0, w: WIDE, h: HIGH, look: given }, holders = new Map();
  const add = (o, into) => {
    if (o.type === "text") into.append(words("p", o));
    else if (o.type === "disc" && Math.max(o.w, o.h) < 0.3 && !dark) { const [rx, ry] = [near2(o.w / 2 * 100) / 100, near2(o.h / 2 * 100) / 100]; into.append(vector(`M${o.x} ${o.y + ry}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`, o.fill, "", whole, `0 0 ${WIDE} ${HIGH}`)); } // tiny ones, such as eyes, as drawings: boxes would jump to whole pixels
    else if (["box", "disc", "rect"].includes(o.type)) { const i = into.appendChild(at(el("i", o.type), o)); i.style.background = paint(o.fill); if (o.edge) i.style.boxShadow = `inset 0 0 0 ${o.thick ? ".24" : ".11"}cqw ${paint(o.edge)}${o.soft ? ", 0 .12cqw .45cqw rgba(20,30,40,.13)" : ""}`; }
    else if (o.type === "line") { const i = into.appendChild(at(el("i", "way"), { x: o.x, y: o.y, w: Math.hypot(o.x2 - o.x, o.y2 - o.y), h: o.width / 72 })); i.style.background = o.dash ? `repeating-linear-gradient(90deg, ${paint(o.color)} 0 6px, transparent 6px 11px)` : paint(o.color); i.style.transform = `translateY(-50%) rotate(${Math.atan2(o.y2 - o.y, o.x2 - o.x)}rad)`; }
    else if (o.type === "join") joinParts(o).forEach((part) => add(part, into));
    else if (o.type === "path") into.append(vector(o.d, o.fill, o.edge, whole, `0 0 ${WIDE} ${HIGH}`));
    else if (o.type === "icon") into.append(vector(ICONS[o.sign], o.fill, "", o, "0 0 256 256"));
    else if (o.type === "image") { const img = into.appendChild(at(el("img", "photo"), o)); img.alt = o.alt; img.src = photoUrl(o.photo); if (o.fit) { img.style.objectFit = "contain"; img.onerror = () => img.remove(); } }
    else if (o.type === "mini") { const small = into.appendChild(at(el("div", "mini"), o)); small.append(drawSlide(o.slide, whole.look, 0, { full })); small.querySelectorAll("h2").forEach((x) => { x.setAttribute("role", "presentation"); }); small.setAttribute("aria-hidden", "true"); small.firstChild.inert = true; } // the picture can be tapped, nothing inside it
    else if (o.type === "chart") { const chart = into.appendChild(at(el("div", "part"), whole)); chart.setAttribute("role", "img"); chart.setAttribute("aria-label", chartWords(o)); chartParts(o, look).forEach((part) => add(part, chart)); }
    else {
      const table = into.appendChild(at(el("table"), { ...o, h: o.rowH * o.rows.length })), widths = table.appendChild(el("colgroup")); table.style.setProperty("--size", o.size);
      o.cols.forEach((width) => { widths.appendChild(el("col")).style.width = `${(width / o.w) * 100}%`; });
      o.rows.forEach((row, r) => { const tr = table.appendChild(el("tr")); row.forEach((cell, c) => { const td = withHoles(tr.appendChild(el(r === 0 || c === 0 ? "th" : "td")), cell), own = cellOf(look, o, r, c); td.style.background = paint(own.fill); td.style.color = paint(own.color); if (own.bold) td.style.fontWeight = 700; }); });
    }
  };
  let steps = 0, main = null; const star = starOf(slide).slice(0, 80);
  for (const o of shapes) {
    if (!o.group) { add(o, node); continue; }
    if (!holders.has(o.group.n)) {
      const asks = quiz && o.group.ask, live = o.group.to && onLink || asks, holder = at(el(live ? "button" : "div", `part${live ? " jump" : ""}`), whole); holders.set(o.group.n, holder); node.append(holder);
      if (live) { holder.type = "button"; holder.setAttribute("aria-label", o.group.name); if (asks) { holder.setAttribute("aria-expanded", "false"); holder.setAttribute("aria-label", t("{question} Tap to see the answer", { question: o.group.name })); } holder.onclick = (event) => { event.stopPropagation(); if (!asks) return onLink(o.group.to); const reply = [...node.children].find((x) => x.dataset.reply === `a${asks.slice(1)}`), open = reply?.classList.toggle("later") === false; holder.setAttribute("aria-expanded", open); }; }
      if (o.group.reply) { holder.dataset.reply = o.group.reply; if (quiz) holder.classList.add("later"); }
      if (o.group.step && ++steps > shown) holder.classList.add("later"); if (o.group.step && star && o.group.name === star) main = holder;
    }
    add(o, holders.get(o.group.n));
  }
  node.dataset.steps = steps; if (main && steps > 1 && shown === steps) main.classList.add("swell"); // the part that matters, once at the end
  node.prepend(...[...node.children].filter((child) => (child.tagName === "I" || (child.tagName === "svg" && look.flat)) && dark)); // drawings behind the words
  node.append(words("h2", head));
  if (number && (slide.band || slide.kind !== "idea" && slide.kind !== "picture")) { const no = node.appendChild(words("p", { x: 12.0, y: 6.93, w: 0.7, h: 0.3, size: 12, color: dark ? inkOn(footOf(look), look) : look.soft, align: "right", text: String(number) })); no.setAttribute("aria-hidden", "true"); }
  return node;
}
/* The far end of the colour behind the opening and other dark slides. */
const duskOf = (look) => mixed(look.moment, "000000", 0.28);

/* ---- As a picture, so that the coach can look at its own slides ---- */
function paintSlide(pen, slide, look, x0, y0, scale, full = true, photos = {}) { // photos: only for the PDF, which stays with the person
  const { dark, head, shapes: all, look: own } = slideShapes(slide, look, full), paint = (hex) => `#${hex}`, given = look, shapes = all.filter((o) => !o.live); look = own; // live: a hint that is only true in a show
  pen.save(); pen.beginPath(); pen.rect(x0, y0, WIDE * scale, HIGH * scale); pen.clip(); pen.translate(x0, y0); pen.scale(scale, scale);
  pen.fillStyle = paint(dark ? coverOf(look) : look.bg); if (dark && !look.flat) { const flow = pen.createLinearGradient(1.5, -1.5, WIDE - 1.5, HIGH + 1.5); flow.addColorStop(0, paint(look.moment)); flow.addColorStop(1, paint(duskOf(look))); pen.fillStyle = flow; } pen.fillRect(0, 0, WIDE, HIGH);
  const words = (o) => {
    pen.save(); pen.fillStyle = paint(o.color); pen.font = `${o.bold ? 700 : 400} ${o.size / 72}px ${facesOf(o.face || look.face || "Carlito")}`; pen.textBaseline = "alphabetic";
    if (o.turn) { pen.translate(o.x + o.w / 2, o.y + o.h / 2); pen.rotate((o.turn * Math.PI) / 180); pen.translate(-o.x - o.w / 2, -o.y - o.h / 2); }
    face = o.face || look.face || "Carlito"; const rows = wrapped(o.text, o.size, o.bold, o.w), each = (o.size * LINE) / 72, all = rows.length * each, y = o.valign === "middle" ? o.y + (o.h - all) / 2 : o.valign === "bottom" ? o.y + o.h - all : o.y;
    pen.textAlign = o.align || "left"; const x = o.align === "center" ? o.x + o.w / 2 : o.align === "right" ? o.x + o.w : o.x;
    rows.forEach((row, i) => pen.fillText(row, x, y + (i + 0.78) * each)); pen.restore();
  };
  const edge = (o) => { pen.strokeStyle = paint(o.edge); pen.lineWidth = o.thick ? 0.032 : 0.015; pen.stroke(); };
  const add = (o) => {
    pen.fillStyle = paint(o.fill || o.color || look.ink);
    if (o.type === "text") words(o);
    else if (o.type === "box") { pen.beginPath(); pen.roundRect(o.x, o.y, o.w, o.h, 0.16); pen.fill(); if (o.edge) edge(o); } else if (o.type === "rect") { pen.beginPath(); pen.rect(o.x, o.y, o.w, o.h); pen.fill(); if (o.edge) edge(o); }
    else if (o.type === "disc") { pen.beginPath(); pen.ellipse(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2, 0, 0, 7); pen.fill(); }
    else if (o.type === "line") { pen.strokeStyle = paint(o.color); pen.lineWidth = o.width / 72; pen.setLineDash(o.dash ? [0.09, 0.07] : []); pen.beginPath(); pen.moveTo(o.x, o.y); pen.lineTo(o.x2, o.y2); pen.stroke(); pen.setLineDash([]); }
    else if (o.type === "join") joinParts(o).forEach(add);
    else if (o.type === "path") pen.fill(new Path2D(o.d));
    else if (o.type === "icon") { pen.save(); pen.translate(o.x, o.y); pen.scale(o.w / 256, o.h / 256); pen.fill(new Path2D(ICONS[o.sign])); pen.restore(); }
    else if (o.type === "image" && photos[o.photo]) { const photo = photos[o.photo], cover = o.fit ? 0 : 1, k = Math[cover ? "max" : "min"](o.w / photo.width, o.h / photo.height), w = photo.width * k, h = photo.height * k; pen.save(); pen.beginPath(); pen.rect(o.x, o.y, o.w, o.h); pen.clip(); pen.drawImage(photo, cover ? o.x + (o.w - w) / 2 : o.x, cover ? o.y + (o.h - h) / 2 : o.y, w, h); pen.restore(); }
    else if (o.type === "image") { pen.fillStyle = paint(look.pale); pen.fillRect(o.x, o.y, o.w, o.h); } // the person's photo itself is never sent
    else if (o.type === "mini") { pen.save(); paintSlide(pen, o.slide, given, o.x, o.y, o.w / WIDE, full, photos); pen.restore(); pen.strokeStyle = paint(look.pale); pen.lineWidth = 0.015; pen.strokeRect(o.x, o.y, o.w, o.h); }
    else if (o.type === "chart") chartParts(o, look).forEach(add);
    else if (o.type === "table") o.rows.forEach((row, r) => { let x = o.x; row.forEach((cell, c) => { const own = cellOf(look, o, r, c), y = o.y + r * o.rowH; pen.fillStyle = paint(own.fill); pen.fillRect(x, y, o.cols[c], o.rowH); if (cell) words({ text: cell, x: x + 0.1, y, w: o.cols[c] - 0.2, h: o.rowH, size: o.size, bold: own.bold, color: own.color, align: c ? "center" : "left", valign: "middle" }); x += o.cols[c]; }); });
  };
  const back = (o) => ["disc", "rect", "path"].includes(o.type) || o.fit; shapes.filter((o) => !dark || back(o)).forEach(add); if (dark) shapes.filter((o) => !back(o)).forEach(add);
  words(head); pen.restore();
}
/* One slide as a small picture, for the overview in the file. */
async function miniOf(o, look, full, photos = {}) { const pictures = {}, own = o.slide.photo, canvas = document.createElement("canvas"); canvas.width = 960; canvas.height = 540; if (own && photos[own]) { const img = new Image(); img.src = photos[own].data; await img.decode().then(() => { pictures[own] = img; }, () => {}); } paintSlide(canvas.getContext("2d"), o.slide, look, 0, 0, 960 / WIDE, full, pictures); return canvas.toDataURL("image/png"); }
/* Several slides on one sheet, each under its number. */
function sheetOf(list, look, cols = 2, wide = 620) {
  const canvas = document.createElement("canvas"), high = Math.round((wide * 9) / 16), rows = Math.ceil(list.length / cols); canvas.width = cols * (wide + 12) + 12; canvas.height = rows * (high + 40) + 8;
  const pen = canvas.getContext("2d"); pen.fillStyle = "#777"; pen.fillRect(0, 0, canvas.width, canvas.height);
  list.forEach(({ slide, name }, i) => { const x = 12 + (i % cols) * (wide + 12), y = Math.floor(i / cols) * (high + 40); pen.fillStyle = "#fff"; pen.font = "700 22px Arial"; pen.textAlign = "left"; pen.fillText(name, x, y + 27); paintSlide(pen, slide, look, x, y + 36, wide / WIDE); });
  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("no picture"))), "image/png"));
}

/* ---- What the app can measure itself ---- */
/* Words that don't fit even at the smallest size, or that leave the slide: a list of plain sentences for the coach. */
function faultsOf(slide, look, full = true) {
  const { head, shapes } = slideShapes(slide, look, full), out = [];
  const tight = (o) => { const high = heightOf(o.text, o.size, o.bold, o.w), longest = Math.max(...o.text.split(/\s+/).map((word) => widthOf(word, o.size, o.bold))); return high > o.h + 0.06 || longest > o.w * 1.01; };
  const short = (text) => (text.length > 60 ? `${text.slice(0, 57)}...` : text);
  if (tight(head)) out.push(`The headline is too long: "${short(head.text)}"`);
  for (const o of shapes) if (o.type === "text" && !o.native) { if (tight(o)) out.push(`Too many words for their place: "${short(o.text)}"`); else if (o.x < 0 && !o.turn || o.x + o.w > WIDE || o.y + o.h > (look.host ? look.host.low + 0.1 : HIGH) + 0.05) out.push(`Leaves the slide: "${short(o.text)}"`); }
  return [...new Set(out)].slice(0, 6);
}

/* ---- Handing a file to the person ---- */
let saver = null; // Claude's way to save a file; not offered everywhere
const SAVE_WHY = { declined: "", rate_limited: w("Another save is still open. Finish that one first, then try again."), host_unavailable: w("This app can't save files. Open the page in a browser or on a computer to get it."), extension_not_enabled: w("This kind of file can't be saved here. Open the page in a browser on a computer."), too_large: w("The file is too big to save here.") };
async function saveFile(filename, contents) {
  if (!saver && ALONE) { const handed = await phoneSave(filename, contents); if (handed !== null) return handed; const a = el("a"); a.href = URL.createObjectURL(contents instanceof Blob ? contents : new Blob([contents])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast(t("Saved. Look in your downloads.")); return true; }
  if (!saver) return toast(t(SAVE_WHY.host_unavailable));
  try { await saver.save({ filename, data: contents }); toast(t("Saved. Look in your downloads.")); return true; }
  catch (error) { const why = Object.hasOwn(SAVE_WHY, error?.code || "") ? SAVE_WHY[error.code] : w("The file couldn't be saved here. Try again, or open the page in a browser on a computer."); if (why) toast(t(why)); return false; }
}
