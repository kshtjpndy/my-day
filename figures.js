"use strict";
/* The richer slide designs: reports, charts and infographics. Each gets a pen (see shapesOf in slides.js) and
   draws with it, in inches. What belongs together is drawn inside pen.step(), so that it can appear with one click
   and moves as one group in PowerPoint. */

/* ---- Small tools for drawing ---- */
const near2 = (n) => Math.round(n * 1000) / 1000;
const polar = (cx, cy, r, turn) => [cx + r * Math.sin(turn * 2 * Math.PI), cy - r * Math.cos(turn * 2 * Math.PI)]; // turn 0 is at the top, 0.25 at the right
/* An arc as curves that both SVG and PowerPoint know. */
function arcTo(cx, cy, r, from, to) {
  const parts = Math.max(1, Math.ceil(Math.abs(to - from) * 8)), step = (to - from) / parts, k = (4 / 3) * Math.tan((step * 2 * Math.PI) / 4) * r;
  let d = "";
  for (let i = 0; i < parts; i++) {
    const a = from + i * step, b = a + step, [x1, y1] = polar(cx, cy, r, a), [x2, y2] = polar(cx, cy, r, b), A = a * 2 * Math.PI, B = b * 2 * Math.PI;
    d += `C${[x1 + k * Math.cos(A), y1 + k * Math.sin(A), x2 - k * Math.cos(B), y2 - k * Math.sin(B), x2, y2].map(near2).join(" ")}`;
  }
  return d;
}
const ringPath = (cx, cy, outer, inner, from, to) => `M${polar(cx, cy, outer, from).map(near2).join(" ")}${arcTo(cx, cy, outer, from, to)}L${polar(cx, cy, inner, to).map(near2).join(" ")}${arcTo(cx, cy, inner, to, from)}Z`;
const polygon = (...points) => `M${points.map((p) => p.map(near2).join(" ")).join("L")}Z`;
/* The path as steps of numbers: [["M", x, y], ["C", ...], ["Z"]]. */
const pathSteps = (d) => [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, kind, rest]) => [kind, ...(rest.trim() ? rest.trim().split(/[\s,]+/).map(Number) : [])]);
/* A top for the scale a little above the highest value. */
const scaleTop = (most) => (most > 0 ? most * 1.12 : 1);
const lightness = (hex) => { const [r, g, b] = [0, 2, 4].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lightness(a), lightness(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/* The letters that can be read on a colour. */
const inkOn = (fill, look) => (contrast(look.light, fill) >= contrast("17252A", fill) ? look.light : "17252A");
const iconOr = (name, other) => (Object.hasOwn(ICONS, name || "") ? name : other);

/* A scale with round steps that holds all values with a little air: for charts that don't begin at zero. */
function roundScale(values) {
  const low = Math.min(...values), high = Math.max(...values), range = high - low || Math.abs(high) || 1, rough = range / 4, unit = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].find((x) => x * unit >= rough) * unit, neat = (x) => Number(x.toPrecision(12));
  let from = Math.floor((low - range * 0.04) / step) * step, to = Math.ceil((high + range * 0.04) / step) * step; if (low >= 0) from = Math.max(0, from); const marks = []; for (let x = from; x <= to + step / 100; x += step) marks.push(neat(x)); return { from: neat(from), to: marks.at(-1), marks };
}
/* The straight line that lies closest to all points, and how well it fits (0 to 1). */
function bestLine(points) {
  const n = points.length, mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n, xx = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0), xy = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0), yy = points.reduce((s, p) => s + (p[1] - my) ** 2, 0);
  return xx && yy ? { at: (x) => my + (xy / xx) * (x - mx), fit: (xy * xy) / (xx * yy) } : null;
}

/* ---- Charts, as the shapes seen on the screen. PowerPoint gets a real chart in the same place. ---- */
const chartRoom = (o) => ({ left: o.x, right: o.x + o.w, top: o.y, bottom: o.y + o.h - (["share", "dots"].includes(o.form) ? 0 : 0.42) });
function chartParts(o, look) {
  const out = [], { left, right, top, bottom } = chartRoom(o), high = bottom - top, wide = right - left, y = (value) => bottom - (value / o.top) * high;
  const words = (text, x, at, width, more = {}) => out.push({ type: "text", text: String(text), x, y: at, w: width, h: 0.36, size: sizeFor(String(text), { w: width, h: 0.36, size: o.small || 16, min: 10 }), color: look.ink, align: "center", valign: "middle", ...more });
  if (o.form === "share") {
    const all = o.values.reduce((a, b) => a + b, 0) || 1, r = Math.min(o.w, o.h) / 2, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    let from = 0; o.values.forEach((value, i) => { const to = from + value / all; if (value > 0) out.push({ type: "path", d: ringPath(cx, cy, r, r * 0.62, from, Math.min(to, from + 0.9999)), fill: o.colors[i], edge: look.bg }); from = to; });
    return out;
  }
  if (o.form === "dots") {
    const px = (x) => left + ((x - o.across.from) / (o.across.to - o.across.from)) * wide, py = (value) => bottom - ((value - o.up.from) / (o.up.to - o.up.from)) * high;
    o.across.marks.forEach((x) => out.push({ type: "line", x: px(x), y: top, x2: px(x), y2: bottom, color: look.tint, width: 1 })); o.up.marks.forEach((x, i) => out.push({ type: "line", x: left, y: py(x), x2: right, y2: py(x), color: i ? look.tint : look.pale, width: i ? 1 : 1.5 }));
    if (o.line) out.push({ type: "line", x: px(o.line[0][0]), y: py(o.line[0][1]), x2: px(o.line[1][0]), y2: py(o.line[1][1]), color: look.soft, width: 2, dash: true });
    o.points.forEach(([x, value], i) => out.push({ type: "disc", x: px(x) - 0.1, y: py(value) - 0.1, w: 0.2, h: 0.2, fill: o.colors[i], edge: look.bg })); return out;
  }
  const n = o.labels.length, slot = wide / n;
  out.push({ type: "line", x: left, y: bottom, x2: right, y2: bottom, color: look.pale, width: 1.5 });
  o.labels.forEach((label, i) => words(label, left + i * slot, bottom + 0.06, slot));
  if (o.form === "lines") {
    o.series.forEach((series, s) => { const points = series.values.map((value, i) => [left + (i + 0.5) * slot, y(value)]); points.slice(1).forEach((p, i) => out.push({ type: "line", x: points[i][0], y: points[i][1], x2: p[0], y2: p[1], color: o.colors[s], width: s ? 3 : 4.5 })); points.forEach((p) => out.push({ type: "disc", x: p[0] - 0.07, y: p[1] - 0.07, w: 0.14, h: 0.14, fill: o.colors[s] })); });
  } else if (o.form === "bridge") {
    const bar = slot * 0.66;
    o.steps.forEach(({ base, size }, i) => out.push({ type: "rect", x: left + i * slot + (slot - bar) / 2, y: y(base + size), w: bar, h: Math.max(0.02, (size / o.top) * high), fill: o.colors[i] }));
    o.steps.slice(1).forEach((_, i) => out.push({ type: "line", x: left + i * slot + (slot + bar) / 2, y: y(o.levels[i]), x2: left + (i + 1) * slot + (slot - bar) / 2, y2: y(o.levels[i]), color: look.soft, width: 1 }));
  } else if (o.form === "areas") {
    let under = o.labels.map(() => 0); o.series.forEach((series, s) => { const over = under.map((x, i) => x + series.values[i]), at = (i) => left + (i + 0.5) * slot; out.push({ type: "path", d: polygon(...over.map((x, i) => [at(i), y(x)]), ...under.map((x, i) => [at(i), y(x)]).reverse()), fill: o.colors[s], edge: look.bg }); under = over; });
  } else if (o.form === "ranges") {
    const bar = slot / 1.9; o.labels.forEach((_, i) => { const at = left + i * slot + (slot - bar) / 2, [low, mid, high2] = o.spans[i]; [[low, mid, o.colors[i][0]], [mid, high2, o.colors[i][1]]].forEach(([a, b, fill]) => out.push({ type: "rect", x: at, y: y(b), w: bar, h: Math.max(0.01, y(a) - y(b)), fill })); });
  } else if (o.form === "stacked") {
    const bar = slot * 0.62;
    o.labels.forEach((_, i) => { let base = 0; o.series.forEach((series, s) => { const size = (series.values[i] / o.top) * high; if (series.values[i] > 0) { out.push({ type: "rect", x: left + i * slot + (slot - bar) / 2, y: y(base + series.values[i]), w: bar, h: size, fill: o.colors[s] }); if (size > 0.32) words(roundNumber(series.values[i]), left + i * slot + (slot - bar) / 2, y(base + series.values[i]) + size / 2 - 0.18, bar, { color: inkOn(o.colors[s], look), bold: true }); } base += series.values[i]; }); });
  } else {
    const many = o.series.length, bar = (slot * 0.74) / many;
    o.labels.forEach((_, i) => o.series.forEach((series, s) => { const x = left + i * slot + slot * 0.13 + s * bar, at = y(series.values[i]); out.push({ type: "rect", x, y: at, w: bar * (many > 1 ? 0.94 : 1), h: Math.max(0.015, bottom - at), fill: many > 1 ? o.colors[s] : o.colors[i] }); words(roundNumber(series.values[i]), x - 0.1, at - 0.38, bar + 0.2, { bold: true }); }));
  }
  return out;
}

/* ---- The designs ---- */
const FIGURES = {
  /* An answer in one page: three or four statements, each with its figure or sign. */
  summary(slide, pen) {
    const { look, top, room, text, disc, icon, line, step } = pen, n = slide.items.length, h = Math.min(1.55, room / n), figures = slide.items.some((item) => item.value), first = figures ? 2.9 : 1.15, { X, W } = pen, w = W - first;
    const values = pen.fit(slide.items.map((x) => x.value), { w: first - 0.3, h: h - 0.2, size: 44, min: 20, bold: true }), head = pen.fit(slide.items.map((x) => x.name), { w, h: h * 0.46, size: 29, min: 18, bold: true }), body = Math.min(...slide.items.map((x) => pen.fit(x.text, { w, h: h - heightOf(x.name, head, true, w) - 0.2, size: 23, min: 15 })));
    slide.items.forEach((item, i) => step(item.name, () => {
      const y = top + i * h; if (i) line(X, y, X + W, y, look.pale, 1);
      if (item.value) text(item.value, { x: X, y: y + 0.1, w: first - 0.3, h: h - 0.2, size: values, min: values, bold: true, color: look.accent, valign: "middle" });
      else { disc(X, y + h / 2 - 0.4, 0.8, 0.8, look.moment, "Sign"); icon(iconOr(item.icon, "check"), X + 0.2, y + h / 2 - 0.2, 0.4, look.light); }
      const x = X + first, high = heightOf(item.name, head, true, w), all = high + heightOf(item.text, body, false, w), start = y + Math.max(0.06, (h - all) / 2);
      text(item.name, { x, y: start, w, h: high + 0.02, size: head, min: head, bold: true, color: look.deep }); text(item.text, { x, y: start + high, w, h: Math.max(0.3, y + h - start - high), size: body, min: body });
    }));
  },
  /* A grid of cards with signs; the most important card stands out. */
  cards(slide, pen) {
    const { look, top, room, box, text, disc, icon, step, X, W, side } = pen, n = slide.items.length, gap = 0.22, cols = side ? (n < 4 ? 1 : 2) : n === 4 || n === 2 ? 2 : 3, rowsOf = Math.ceil((n === 5 ? 6 : n) / cols), w = (W - gap * (cols - 1)) / cols, h = Math.min(rowsOf === 1 ? 3.7 : 2.5, (room - gap * (rowsOf - 1)) / rowsOf);
    const small = h < 2.9, inner = small ? w - 1.47 : w - 0.53, heads = Math.min(...slide.items.map((one) => pen.fit(one.name, { w: inner, h: small ? 0.8 : 0.9, size: small ? 25 : 30, min: 16, bold: true })));
    const bodies = Math.min(...slide.items.filter((one) => one.text).map((one) => pen.fit(one.text, { w: inner, h: h - (small ? 0.52 : 1.69) - heightOf(one.name, heads, true, inner), size: small ? 21 : 25, min: 13 }))); // the same sizes on every card
    let col = 0, row = 0;
    slide.items.forEach((item, i) => step(item.name, () => {
      const wide = n === 5 && i === 0 ? 2 : 1, x = X + col * (w + gap), y = top + row * (h + gap), own = w * wide + gap * (wide - 1), mine = slide.star === i, star = mine && !look.label, fill = star ? look.moment : look.tint, ink = star ? look.light : look.ink, sign = h > 2.9 ? 0.95 : 0.72, beside = h < 2.9;
      box(x, y, own, h, fill, "Card", mine && !star ? look.sun : ""); /* in a briefing the most important card has a strong edge */ disc(x + 0.28, y + 0.28, sign, sign, star ? glowOf(look) : look.near, "Sign"); icon(iconOr(item.icon, "spark"), x + 0.28 + sign * 0.24, y + 0.28 + sign * 0.24, sign * 0.52, inkOn(star ? glowOf(look) : look.near, look));
      const tx = beside ? x + 0.28 + sign + 0.22 : x + 0.28, tw = own - (tx - x) - 0.25, ty = beside ? y + 0.26 : y + 0.28 + sign + 0.2, head = heads, high = heightOf(item.name, head, true, tw), alone = beside && high < sign ? (sign - high) / 2 : 0;
      text(item.name, { x: tx, y: ty + alone, w: tw, h: high + 0.02, size: head, min: head, bold: true, color: ink });
      const under = beside ? Math.max(ty + high + 0.08 + alone, 0) : ty + high + 0.08; text(item.text, { x: tx, y: under, w: tw, h: y + h - under - 0.18, size: Math.max(13, bodies), min: 13, color: ink });
      col += wide; if (col >= cols) { col = 0; row++; }
    }));
  },
  /* A dashboard: two to six figures with the direction they move in. */
  kpis(slide, pen) {
    const { look, top, room, step, X, W, side } = pen, n = slide.items.length, cols = side ? (n < 4 ? 1 : 2) : n <= 3 ? n : n === 4 ? 2 : 3, rowsOf = Math.ceil(n / cols), gap = 0.22, w = (W - gap * (cols - 1)) / cols, h = Math.min(rowsOf === 1 ? 3.4 : 2.45, (room - gap * (rowsOf - 1)) / rowsOf), broad = n === 5 ? slide.star ?? 0 : -1; // of five, the most important one is twice as wide
    let col = 0, row = 0;
    slide.items.forEach((item, i) => step(item.label, () => { const wide = i === broad && cols > 1 ? 2 : 1; if (col + wide > cols) { col = 0; row++; } kpiTile(item, pen, X + col * (w + gap), top + row * (h + gap), w * wide + gap * (wide - 1), h, slide.star === i, slide.items, w); col += wide; }));
  },
  /* A one-page report: figures on top, the chart that explains them, and what it means. */
  report(slide, pen) {
    const { look, top, foot, text, chart, disc, step } = pen, n = slide.items.length, gap = 0.2, w = (11.7 - gap * (n - 1)) / n, h = Math.min(1.65, pen.room * 0.34);
    slide.items.forEach((item, i) => kpiTile(item, pen, 0.8 + i * (w + gap), top, w, h, false, slide.items, w));
    const y = top + h + 0.25, high = foot - y, wide = slide.points?.length ? 7.2 : 11.7;
    text(slide.unit, { x: 0.8, y, w: wide, h: 0.34, size: 16, min: 12, color: look.soft });
    const lines = slide.form === "lines";
    chart({ form: lines ? "lines" : "columns", x: 0.8, y: y + 0.42 + (lines ? 0.2 : 0.36), w: wide, h: high - 0.42 - (lines ? 0.2 : 0.36), labels: slide.labels, series: [{ name: slide.unit, values: slide.values }], colors: lines ? [(look.mark || look.accent)] : slide.values.map((_, i) => (i === slide.mark ? (look.mark || look.accent) : look.pale)), small: 14 });
    if (lines) pen.ends(slide.labels, [{ name: "", values: slide.values }], [(look.mark || look.accent)], slide.mark);
    const each = high / (slide.points?.length || 1), said = pen.fit(slide.points || [], { w: 3.55, h: each - 0.12, size: 21, min: 14 });
    (slide.points || []).forEach((point, i) => step(point, () => { const at = y + i * each; disc(8.4, at + 0.1, 0.34, 0.34, look.sun, "Point"); text(point, { x: 8.95, y: at + 0.04, w: 3.55, h: each - 0.12, size: said, min: said }); }));
  },
  /* How something moves over time, one to three lines with their names at the end. */
  trend(slide, pen) {
    const { look, top, room, text, chart, X, W } = pen, many = slide.series.length, colors = [(look.mark || look.accent), secondOf(look), look.leaf].slice(0, many), names = many > 1 || slide.series[0].name !== slide.unit, wide = names ? W - 2 : W;
    text(slide.unit, { x: X, y: top - 0.1, w: 6, h: 0.4, size: 18, min: 14, color: look.soft });
    chart({ form: "lines", x: X, y: top + 0.95, w: wide, h: room - 0.95, labels: slide.labels, series: slide.series, colors });
    pen.ends(slide.labels, names ? slide.series : slide.series.map((x) => ({ ...x, name: "" })), colors, slide.mark, slide.callout);
  },
  /* Parts that add up, side by side or on top of each other, over time or between groups. */
  stack(slide, pen) {
    const { look, top, room, text, disc, chart, X, W, side } = pen, colors = tonesOf(look).slice(0, slide.series.length);
    text(slide.unit, { x: X, y: side ? top - 0.5 : top - 0.1, w: side ? W : 4.6, h: 0.4, size: 18, min: 14, color: look.soft });
    let x = X + W; [...slide.series].reverse().forEach((series, i) => { const width = Math.min(3, widthOf(series.name, 17, false) + 0.1); x -= width; text(series.name, { x, y: top - 0.1, w: width, h: 0.4, size: 17, min: 12, valign: "middle" }); x -= 0.3; disc(x, top, 0.2, 0.2, colors[slide.series.length - 1 - i], "Key"); x -= 0.3; });
    chart({ form: slide.form === "side" ? "columns" : "stacked", x: X, y: top + 0.75, w: W, h: room - 0.75, labels: slide.labels, series: slide.series, colors });
  },
  /* A total that grows or shrinks over time, and what it is made of: the parts lie on each other, each named at its end. */
  area(slide, pen) {
    const { look, top, room, text, chart, X, W, side } = pen, colors = tonesOf(look).slice(0, slide.series.length), wide = W - 2.2, n = slide.labels.length, sums = slide.labels.map((_, i) => slide.series.reduce((all, x) => all + x.values[i], 0));
    text(slide.unit, { x: X, y: side ? top - 0.5 : top - 0.1, w: side ? W : 8, h: 0.4, size: 18, min: 14, color: look.soft });
    const o = chart({ form: "areas", x: X, y: top + 0.75, w: wide, h: room - 0.75, labels: slide.labels, series: slide.series, colors }), area = chartRoom(o), slot = wide / n, y = (value) => area.bottom - (value / o.top) * (area.bottom - area.top);
    for (const i of [0, n - 1]) text(roundNumber(sums[i]), { x: X + (i ? (i + 0.5) * slot - 1.4 : 0.5 * slot), y: y(sums[i]) - 0.42, w: 1.4, h: 0.38, size: 20, min: 13, bold: true, align: i ? "right" : "left", valign: "bottom" });
    // The names stand beside the end of their part, never on each other
    let under = 0; const h = Math.min(0.72, (area.bottom - area.top) / slide.series.length), places = slide.series.map((x, s) => { const mid = y(under + x.values[n - 1] / 2); under += x.values[n - 1]; return { s, y: mid }; }); let floor = area.bottom + 0.1; for (const p of places) { p.y = Math.min(p.y, floor - h / 2); floor = p.y - h / 2; } let roof = area.top - 0.35; for (const p of [...places].reverse()) { p.y = Math.max(p.y, roof + h / 2); roof = p.y + h / 2; }
    const x = X + wide - slot / 2 + 0.15, w = X + W - x - 0.32, size = pen.fit(slide.series.map((one) => `${one.name} 0000`), { w, h, size: 18, min: 12, bold: true }); places.forEach(({ s, y: mid }) => { pen.disc(x, mid - 0.09, 0.18, 0.18, colors[s], "Key"); text(`${slide.series[s].name} ${roundNumber(slide.series[s].values[n - 1])}`, { x: x + 0.3, y: mid - h / 2, w, h, size, min: size, bold: !s, valign: "middle" }); });
  },
  /* How far values lie apart in each group: from the lowest to the highest, with the middle one marked by the change of tone. */
  spread(slide, pen) {
    const { look, top, room, text, chart, X, W, side } = pen, n = slide.items.length, mark = slide.mark ?? -1, main = look.mark || look.accent, y0 = side ? top - 0.5 : top - 0.1;
    text(slide.unit, { x: X, y: y0, w: side ? W : 6.4, h: 0.4, size: 18, min: 14, color: look.soft }); text(t("Lowest, middle and highest value"), side ? { x: X, y: top - 0.1, w: W, h: 0.36, size: 15, min: 12, color: look.soft } : { x: X + W - 5, y: y0, w: 5, h: 0.4, size: 15, min: 12, align: "right", valign: "middle", color: look.soft });
    const spans = slide.items.map((x) => [x.low, x.mid, x.high]), o = chart({ form: "ranges", x: X, y: top + 0.85, w: W, h: room - 0.85, labels: slide.items.map((x) => x.name), spans, series: [{ name: slide.unit, values: slide.items.map((x) => x.high) }], colors: slide.items.map((_, i) => (i === mark ? [main, mixed(main, look.bg, 0.5)] : [look.leaf, look.pale])) }), area = chartRoom(o), slot = W / n, y = (value) => area.bottom - (value / o.top) * (area.bottom - area.top), bar = slot / 1.9;
    spans.forEach(([low, mid, high], i) => { const at = X + i * slot, strong = i === mark, gap = y(low) - y(high) > 0.5; text(roundNumber(high), { x: at, y: y(high) - 0.4, w: slot, h: 0.36, size: 17, min: 12, align: "center", valign: "bottom" }); if (area.bottom - y(low) > 0.38) text(roundNumber(low), { x: at, y: y(low) + 0.03, w: slot, h: 0.34, size: 17, min: 12, align: "center" }); else if (y(low) - y(mid) > 0.36) text(roundNumber(low), { x: at, y: y(low) - 0.35, w: slot, h: 0.34, size: 17, min: 12, align: "center", color: inkOn(o.colors[i][0], look) }); if (gap) text(roundNumber(mid), { x: at + (slot + bar) / 2 + 0.06, y: y(mid) - 0.2, w: (slot - bar) / 2 - 0.06, h: 0.4, size: strong ? 24 : 20, min: 12, bold: true, valign: "middle", color: strong ? look.accent : look.ink }); });
  },
  /* Do two measures go together? Each point is one case; the line is counted, never given. */
  scatter(slide, pen) {
    const { look, top, room, text, chart, X, W, side } = pen, points = slide.items.map((x) => [x.first, x.second]), across = roundScale(points.map((p) => p[0])), up = roundScale(points.map((p) => p[1])), best = slide.line ? bestLine(points) : null, main = look.mark || look.accent;
    const x0 = X + 0.85, wide = W - 1.05, y0 = side ? top : top + 0.42, high = room - (side ? 0.85 : 1.2), ends = points.map((p) => p[0]).sort((a, b) => a - b), clip = best && best.fit >= 0.25 ? [ends[0], ends.at(-1)].map((x) => [x, best.at(x)]) : null, line = clip && clip.every(([, v]) => v >= up.from && v <= up.to) ? clip : null;
    text(slide.up, { x: X, y: side ? top - 0.5 : top - 0.1, w: side ? W : 7, h: 0.4, size: 18, min: 13, bold: true, color: look.deep });
    chart({ form: "dots", x: x0, y: y0, w: wide, h: high, labels: slide.items.map((x) => x.name || ""), points, across, up, line, series: [{ name: slide.up, values: points.map((p) => p[1]) }], colors: points.map((_, i) => (i === slide.star ? main : look.leaf)), axes: [slide.across, slide.up] });
    const px = (x) => x0 + ((x - across.from) / (across.to - across.from)) * wide, py = (v) => y0 + high - ((v - up.from) / (up.to - up.from)) * high, taken = points.map(([x, v]) => [px(x) - 0.13, py(v) - 0.13, 0.26, 0.26]);
    up.marks.forEach((v) => text(roundNumber(v), { x: X, y: py(v) - 0.17, w: 0.75, h: 0.34, size: 14, min: 10, align: "right", valign: "middle", color: look.soft })); across.marks.forEach((v) => text(roundNumber(v), { x: px(v) - 0.5, y: y0 + high + 0.05, w: 1, h: 0.32, size: 14, min: 10, align: "center", color: look.soft }));
    text(slide.across, { x: x0, y: y0 + high + 0.38, w: wide, h: 0.38, size: 18, min: 13, bold: true, align: "right", color: look.deep });
    // Names stand beside their point where there is room; the others are in the notes for screen readers and in the data sheet
    const order = slide.items.map((x, i) => i).sort((a, b) => (b === slide.star) - (a === slide.star)); let named = 0; for (const i of order) { const name = slide.items[i].name; if (!name || (named >= 8 && slide.items.length > 10)) continue; const star = i === slide.star, size = star ? 18 : 15, w = widthOf(name, size, star) + 0.12, h = 0.32, [cx, cy] = [px(points[i][0]), py(points[i][1])], spot = [[cx + 0.16, cy - h / 2], [cx - 0.16 - w, cy - h / 2], [cx - w / 2, cy - 0.46], [cx - w / 2, cy + 0.14]].find(([x, y]) => x >= x0 && x + w <= x0 + wide + 0.2 && y >= y0 - 0.02 && y + h <= y0 + high && taken.every(([a, b, c, d], k) => k === i || x + w <= a || x >= a + c || y + h <= b || y >= b + d) && !(line && [0, 0.5, 1].some((k) => { const v = across.from + ((x + k * w - x0) / wide) * (across.to - across.from), at = py(best.at(v)); return v >= line[0][0] && v <= line[1][0] && at > y && at < y + h; }))); if (!spot) continue; named++; taken.push([...spot, w, h]); text(name, { x: spot[0], y: spot[1], w, h, size, min: 11, bold: star, valign: "middle" }); }
  },
  /* Parts of a whole, with one that matters. */
  share(slide, pen) {
    const { look, top, room, text, disc, chart, line, step } = pen, size = Math.min(room, 4.6), fades = [tonesOf(look)[0], secondOf(look), tonesOf(look)[1], look.pale, look.soft], others = slide.items.map((_, i) => i).filter((i) => i !== slide.mark), colors = slide.items.map((_, i) => (i === slide.mark ? (look.mark || look.accent) : fades[others.indexOf(i) + (others.length < 4 ? 1 : 0)])), star = slide.items[slide.mark] || slide.items[0], unit = slide.unit || "";
    const shown = (value) => `${roundNumber(value)}${/%|percent/i.test(unit) ? "%" : ""}`;
    chart({ form: "share", x: 0.8, y: top, w: size, h: size, labels: slide.items.map((x) => x.name), values: slide.items.map((x) => x.value), series: [{ name: unit || slide.title, values: slide.items.map((x) => x.value) }], colors });
    text(shown(star.value), { x: 0.8 + size * 0.24, y: top + size * 0.34, w: size * 0.52, h: size * 0.22, size: 46, min: 20, bold: true, align: "center", valign: "middle", color: look.ink }); text(star.name, { x: 0.8 + size * 0.29, y: top + size * 0.55, w: size * 0.42, h: size * 0.16, size: 15, min: 11, align: "center", color: look.soft });
    const x = 0.8 + size + 0.8, w = 12.5 - x, h = Math.min(0.95, (room - 0.5) / slide.items.length), names = pen.fit(slide.items.map((one) => one.name), { w: w - 2.2, h, size: 23, min: 14, bold: true }); text(unit, { x, y: top, w, h: 0.4, size: 17, min: 12, color: look.soft });
    slide.items.forEach((item, i) => step(item.name, () => { const y = top + 0.5 + i * h, strong = item === star; if (i) line(x, y, 12.5, y, look.pale, 1); disc(x, y + h / 2 - 0.14, 0.28, 0.28, colors[i], "Key"); text(item.name, { x: x + 0.5, y, w: w - 2.2, h, size: names, min: names, bold: strong, valign: "middle" }); text(shown(item.value), { x: 12.5 - 1.6, y, w: 1.6, h, size: 25, min: 16, bold: true, align: "right", valign: "middle", color: strong ? look.accent : look.ink }); }));
  },
  /* From one total to the next: what added and what took away. The last total is counted, never given. */
  bridge(slide, pen) {
    const { look, top, room, text, chart } = pen, names = [slide.start.name, ...slide.items.map((x) => x.name), slide.end], levels = [slide.start.value]; slide.items.forEach((x) => levels.push(levels.at(-1) + x.value));
    const steps = [{ base: 0, size: slide.start.value }, ...slide.items.map((x, i) => ({ base: Math.min(levels[i], levels[i + 1]), size: Math.abs(x.value) })), { base: 0, size: levels.at(-1) }];
    text(slide.unit, { x: 0.8, y: top - 0.1, w: 11, h: 0.4, size: 18, min: 14, color: look.soft });
    const o = chart({ form: "bridge", x: 0.8, y: top + 0.75, w: 11.7, h: room - 0.75, labels: names, steps, levels: [...levels], colors: steps.map((_, i) => (i === 0 || i === steps.length - 1 ? tonesOf(look)[0] : slide.items[i - 1].value >= 0 ? look.sun : tonesOf(look)[1])), series: [{ name: slide.unit, values: steps.map((s) => s.base + s.size) }] }), area = chartRoom(o), slot = 11.7 / names.length;
    steps.forEach((s, i) => { const value = i === 0 ? slide.start.value : i === steps.length - 1 ? levels.at(-1) : slide.items[i - 1].value; text(`${i && i < steps.length - 1 && value > 0 ? "+" : ""}${roundNumber(value).replace("-", "\u2212")}`, { x: 0.8 + i * slot, y: area.bottom - ((s.base + s.size) / o.top) * (area.bottom - area.top) - 0.46, w: slot, h: 0.42, size: 22, min: 14, bold: true, align: "center", valign: "bottom" }); });
  },
  /* Many go in, few come out. The share that goes on is counted from the figures. */
  funnel(slide, pen) {
    const { look, top, room, text, path, step } = pen, n = slide.items.length, gap = 0.1, h = Math.min(1.25, (room - gap * (n - 1)) / n), counted = slide.items.every((x) => Number.isFinite(x.value)), full = 6.4, cx = 0.8 + full / 2, half = (i) => (full / 2) * (1 - (0.62 * i) / n), fills = [tonesOf(look)[0], look.near, look.leaf, look.pale, look.sun];
    const side = (key, box) => pen.fit(slide.items.map((x) => x[key]), { w: counted && n > 1 ? 3.7 : 4.9, ...box }), names = side("name", { h: h * 0.45, size: 25, min: 15, bold: true }), words = side("text", { h: counted ? h * 0.46 : h, size: 21, min: 13 });
    slide.items.forEach((item, i) => step(item.name, () => { const y = top + i * (h + gap), a = half(i), b = half(i + 0.88), fill = i === n - 1 ? look.sun : fills[i];
      path(polygon([cx - a, y], [cx + a, y], [cx + b, y + h], [cx - b, y + h]), fill, "Stage"); text(counted ? roundNumber(item.value) : item.name, { x: cx - b + 0.1, y, w: b * 2 - 0.2, h, size: counted ? 32 : 24, min: 14, bold: true, align: "center", valign: "middle", color: inkOn(fill, look) });
      const share = counted && i && slide.items[i - 1].value > 0 ? `${Math.round((item.value / slide.items[i - 1].value) * 100)}%` : "", tw = share ? 3.7 : 4.9; if (counted) text(item.name, { x: 7.6, y: y + 0.05, w: tw, h: h * 0.45, size: names, min: names, bold: true, valign: "bottom", color: look.deep }); text(item.text, { x: 7.6, y: counted ? y + h * 0.52 : y, w: tw, h: counted ? h * 0.46 : h, size: words, min: words, valign: counted ? "top" : "middle" });
      if (share) { text(share, { x: 11.4, y: y + 0.05, w: 1.1, h: h * 0.5, size: 26, min: 16, bold: true, align: "right", valign: "bottom", color: look.accent }); text(t("go on"), { x: 11.4, y: y + h * 0.52, w: 1.1, h: h * 0.4, size: 14, min: 12, align: "right", color: look.soft }); } }));
  },
  /* Something that starts again after the last step. */
  cycle(slide, pen) {
    const { look, top, room, text, path, disc, icon, step } = pen, n = slide.items.length, r = Math.min(2.25, room / 2 - 0.45), cx = 3.55, cy = top + room / 2, h = Math.min(1.3, room / n), begin = top + (room - h * n) / 2, sign = 0.92;
    const turn = 1 / (2 * Math.PI * r), away = (sign / 2 + 0.1) * turn, tipLong = 0.3;
    for (let i = 0; i < n; i++) { const from = i / n + away, to = (i + 1) / n - away - tipLong * turn; path(ringPath(cx, cy, r + 0.05, r - 0.05, from, to), look.leaf, "Way"); path(polygon(polar(cx, cy, r + 0.21, to), polar(cx, cy, r, to + tipLong * turn), polar(cx, cy, r - 0.21, to)), look.leaf, "Arrow"); }
    text(slide.center, { x: cx - r * 0.62, y: cy - 0.7, w: r * 1.24, h: 1.4, size: 24, min: 14, bold: true, align: "center", valign: "middle", color: look.deep });
    slide.items.forEach((item, i) => step(item.name, () => { const [x, y] = polar(cx, cy, r, i / n), first = i === 0, fill = first ? look.sun : look.near, at = begin + i * h;
      disc(x - sign / 2, y - sign / 2, sign, sign, fill, "Sign"); icon(iconOr(item.icon, "repeat"), x - 0.24, y - 0.24, 0.48, inkOn(fill, look));
      disc(7.0, at + h / 2 - 0.27, 0.54, 0.54, fill, "Sign"); icon(iconOr(item.icon, "repeat"), 7.13, at + h / 2 - 0.14, 0.28, inkOn(fill, look)); pen.pair(item, 7.8, at, 4.7, h); }));
  },
  /* What rests on what; the top is the point of it all. */
  pyramid(slide, pen) {
    const { look, top, room, path, line, step, text } = pen, n = slide.items.length, h = Math.min(1.35, room / n), all = h * n, wide = Math.min(6.2, all * 1.35), cx = 0.8 + wide / 2, fills = [look.sun, look.near, tonesOf(look)[0], look.leaf, look.pale];
    slide.items.forEach((item, i) => step(item.name, () => { const y = top + i * h, a = (wide / 2) * (i / n), b = (wide / 2) * ((i + 0.94) / n), end = y + h * 0.94, fill = fills[i % fills.length];
      path(i ? polygon([cx - a, y], [cx + a, y], [cx + b, end], [cx - b, end]) : polygon([cx, y], [cx + b, end], [cx - b, end]), fill, "Layer"); if (i) text(String(i + 1), { x: cx - 0.5, y, w: 1, h: h * 0.94, size: 24, min: 14, bold: true, align: "center", valign: "middle", color: inkOn(fill, look) });
      const middle = y + h * 0.47; line(cx + (a + b) / 2 + 0.1, middle, 7.35, middle, look.pale, 1.5); pen.pair(item, 7.55, y, 4.95, h * 0.94); }));
  },
  /* Choices placed on two questions, such as effort and value. */
  matrix(slide, pen) {
    const { look, top, room, text, box, disc, line, step } = pen, side = Math.min(room - 0.45, 5), wide = 6.6, x0 = 1.35, half = side / 2, fields = slide.fields || [];
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([c, r], i) => { const best = i === (slide.pick ?? 1), x = x0 + c * (wide / 2 + 0.04), y = top + r * (half + 0.04); box(x, y, wide / 2 - 0.04, half - 0.04, best ? look.moment : look.tint, "Field"); if (fields[i]) text(fields[i], { x: x + 0.15, y: r ? y + half - 0.5 : y + 0.1, w: wide / 2 - 0.34, h: 0.36, size: 17, min: 12, bold: true, color: best ? look.light : look.soft }); });
    text(`${slide.across} →`, { x: x0, y: top + side + 0.08, w: wide, h: 0.36, size: 17, min: 13, bold: true, align: "center", color: look.deep }); text(`${slide.up} →`, { x: 0.35 - side / 2 + 0.55, y: top + half - 0.2, w: side, h: 0.4, size: 17, min: 13, bold: true, align: "center", color: look.deep, turn: -90 });
    const h = Math.min(1.05, room / slide.items.length), names = pen.fit(slide.items.map((x) => x.name), { w: 3.45, h: h - 0.08, size: 21, min: 14, bold: true });
    slide.items.forEach((item, i) => step(item.name, () => { const px = x0 + 0.42 + ((item.x - 1) / 9) * (wide - 0.84), py = top + side - 0.42 - ((item.y - 1) / 9) * (side - 0.84), y = top + i * h, star = slide.star === i, fill = star ? look.sun : look.leaf, ink = inkOn(fill, look);
      disc(px - 0.27, py - 0.27, 0.54, 0.54, fill, "Place"); text(String(i + 1), { x: px - 0.27, y: py - 0.27, w: 0.54, h: 0.54, size: 20, bold: true, align: "center", valign: "middle", color: ink });
      if (i) line(8.4, y, 12.5, y, look.pale, 1); disc(8.4, y + h / 2 - 0.23, 0.46, 0.46, fill, "Number"); text(String(i + 1), { x: 8.4, y: y + h / 2 - 0.23, w: 0.46, h: 0.46, size: 17, bold: true, align: "center", valign: "middle", color: ink }); text(item.name, { x: 9.05, y: y + 0.04, w: 3.45, h: h - 0.08, size: names, min: names, bold: star, valign: "middle" }); }));
  },
  /* Who does what when: lanes over time. */
  roadmap(slide, pen) {
    const { look, top, room, text, box, line, step } = pen, n = slide.labels.length, first = 2.35, slot = (11.7 - first) / n, h = Math.min(1.35, (room - 0.6) / slide.lanes.length), fills = [tonesOf(look)[0], look.near, look.leaf, look.pale], bottom = top + 0.6 + h * slide.lanes.length;
    slide.labels.forEach((label, i) => { const x = 0.8 + first + i * slot; line(x, top + 0.5, x, bottom, look.pale, 1); text(label, { x: x + 0.05, y: top, w: slot - 0.1, h: 0.42, size: 18, min: 12, bold: true, align: "center", valign: "middle", color: look.soft }); });
    slide.lanes.forEach((lane, l) => step(lane.name, () => { const y = top + 0.6 + l * h; line(0.8, y, 12.5, y, look.pale, 1); text(lane.name, { x: 0.8, y, w: first - 0.2, h, size: 21, min: 14, bold: true, valign: "middle", color: look.deep });
      const levels = lane.bars.map((bar, i) => (lane.bars.slice(0, i).some((x) => x.from <= bar.to && x.to >= bar.from) ? 1 : 0)), two = levels.includes(1), high = two ? (h - 0.3) / 2 : Math.min(0.8, h - 0.24);
      lane.bars.forEach((bar, i) => { const x = 0.8 + first + (bar.from - 1) * slot + 0.05, w = (bar.to - bar.from + 1) * slot - 0.1, at = two ? y + 0.1 + levels[i] * (high + 0.1) : y + (h - high) / 2, fill = bar.star ? look.sun : fills[l % fills.length]; box(x, at, w, high, fill, "Work"); text(bar.name, { x: x + 0.1, y: at, w: w - 0.2, h: high, size: 18, min: 11, bold: Boolean(bar.star), align: "center", valign: "middle", color: inkOn(fill, look) }); }); }));
    line(0.8, bottom, 12.5, bottom, look.pale, 1);
  },
  /* What a result is made of, or who reports to whom. */
  tree(slide, pen) {
    const { look, top, room, text, box, line, step } = pen, n = slide.branches.length, h = room / n, high = Math.min(1.25, h - 0.2), root = Math.min(2.2, room * 0.5), middle = top + room / 2, bone = (x1, y1, x2, y2) => { const x = (x1 + x2) / 2; line(x1, y1, x, y1, look.pale, 2.5); if (y1 !== y2) line(x, Math.min(y1, y2), x, Math.max(y1, y2), look.pale, 2.5); line(x, y2, x2, y2, look.pale, 2.5); };
    const room2 = (branch) => (h - 0.12) / (branch.leaves.length || 1), names = pen.fit(slide.branches.map((x) => x.name), { w: 2.9, h: high - 0.1, size: 23, min: 14, bold: true }), leaves = Math.min(...slide.branches.map((x) => pen.fit(x.leaves, { w: 4.05, h: room2(x), size: 20, min: 13 })));
    box(0.8, middle - root / 2, 3, root, look.moment, "Root"); text(slide.root, { x: 1.0, y: middle - root / 2 + 0.1, w: 2.6, h: root - 0.2, size: 28, min: 16, bold: true, align: "center", valign: "middle", color: look.light });
    slide.branches.forEach((branch, i) => step(branch.name, () => { const y = top + i * h + h / 2, star = slide.star === i, fill = star ? look.sun : look.near; bone(3.8, middle, 4.5, y); box(4.5, y - high / 2, 3.2, high, fill, "Branch"); text(branch.name, { x: 4.65, y: y - high / 2 + 0.05, w: 2.9, h: high - 0.1, size: names, min: names, bold: true, align: "center", valign: "middle", color: inkOn(fill, look) });
      const each = room2(branch); branch.leaves.forEach((leaf, k) => { const at = y - (h - 0.12) / 2 + (k + 0.5) * each; bone(7.7, y, 8.3, at); text(leaf, { x: 8.45, y: at - each / 2, w: 4.05, h: each, size: leaves, min: leaves, valign: "middle" }); }); }));
  },
  /* Seven of ten people: a share that can be seen. */
  crowd(slide, pen) {
    const { look, top, room, text, icon, step } = pen, cols = slide.of > 10 ? 10 : slide.of, rowsOf = Math.ceil(slide.of / cols), size = Math.min((slide.of > 12 ? 7.4 : 11.7) / cols, (room - 0.2) / rowsOf, slide.of > 12 ? 1.5 : (room - 2.5) / rowsOf, 1.5), wide = size * cols, sign = iconOr(slide.icon, "person");
    for (let i = 0; i < slide.of; i++) icon(sign, 0.8 + (i % cols) * size + size * 0.04, top + 0.1 + Math.floor(i / cols) * size, size * 0.92, i < slide.number ? look.accent : look.pale);
    const under = slide.of <= 12, x = under ? 0.8 : Math.max(0.8 + wide + 0.6, 6.4), y = under ? top + size * rowsOf + 0.35 : top, w = 12.5 - x, big = under ? 60 : 66;
    text(t("{n} of {total}", { n: slide.number, total: slide.of }), { x, y, w: under ? 4 : w, h: 1.1, size: big, min: 30, bold: true, color: look.accent }); text(slide.label, { x: under ? 5 : x, y: under ? y + 0.12 : y + 1.15, w: under ? 7.5 : w, h: 1.3, size: 27, min: 17 });
    (slide.points || []).forEach((point, i) => step(point, () => text(point, { x: under ? 0.8 + i * 6 : x, y: (under ? y + 1.35 : y + 2.6) + (under ? 0 : i * 0.95), w: under ? 5.6 : w, h: 0.9, size: 22, min: 14, color: look.soft })));
  },
  /* Words somebody really said. */
  quote(slide, pen) {
    const { look, top, room, text, icon, box } = pen; box(0.8, top, 11.7, room, look.tint, "Quote"); icon("quotes", 1.15, top + 0.3, 1.05, look.sun);
    const size = pen.fit(slide.text, { w: 9.4, h: room - 1.4, size: 42, min: 20, bold: true }), high = heightOf(slide.text, size, true, 9.4), y = top + Math.max(0.35, (room - high - 0.75) / 2); text(slide.text, { x: 2.5, y, w: 9.4, h: high + 0.05, size, min: size, bold: true, color: look.deep }); text(slide.who, { x: 2.5, y: y + high + 0.25, w: 9.4, h: 0.5, size: 22, min: 15, color: look.soft });
  },
  /* What happens to one person or one case, picture by picture. */
  scenes(slide, pen) {
    const { look, top, room, text, box, disc, icon, step, scene } = pen, n = slide.items.length, who = slide.person ? 0.6 : 0, gap = 0.34, w = (11.7 - gap * (n - 1)) / n, y = top + who, h = Math.min(room - who, 4.9), places = placesFor(slide.items);
    const heads = pen.fit(slide.items.map((x) => x.name), { w: w - 0.1, h: 0.5, size: 25, min: 15, bold: true }), high = Math.max(...slide.items.map((x) => heightOf(x.name, heads, true, w - 0.1)));
    // The picture gives way until the words can be read from the back of the room.
    const plan = (tall) => ({ tall, bodies: pen.fit(slide.items.map((x) => x.text), { w: w - 0.1, h: h - tall - 0.2 - high, size: 21, min: 14 }) }), { tall, bodies } = [0.66, 0.6, 0.54, 0.48].map((part) => plan(Math.min(w * 0.8, h * part))).reduce((best, one) => (best.bodies >= 19 || one.bodies <= best.bodies ? best : one));
    if (who) text(slide.person, { x: 0.8, y: top - 0.1, w: 11.7, h: 0.5, size: 23, min: 15, bold: true, color: look.accent });
    slide.items.forEach((item, i) => step(item.name, () => {
      const x = 0.8 + i * (w + gap), star = slide.star === i, ty = y + tall + 0.14; if (star) box(x - 0.09, y - 0.09, w + 0.18, tall + 0.18, look.sun, "What matters"); scene(places[i], { x, y, w, h: tall }, item.mood);
      text(item.name, { x: x + 0.05, y: ty, w: w - 0.1, h: high + 0.02, size: heads, min: heads, bold: true, color: star ? look.accent : look.deep }); text(item.text, { x: x + 0.05, y: ty + high + 0.03, w: w - 0.1, h: Math.max(0.3, y + h - ty - high - 0.03), size: bodies, min: bodies });
      if (i) { const cx = x - gap / 2, cy = y + tall / 2; disc(cx - 0.27, cy - 0.27, 0.54, 0.54, look.deep, "Then"); icon("right", cx - 0.14, cy - 0.14, 0.28, contrast(look.bg, look.deep) > 3 ? look.bg : "FFFFFF"); }
    }));
  },
  /* A known thing beside the new one: which part is which, and where it stops. */
  like(slide, pen) {
    const { look, top, room, text, box, disc, step, line } = pen, n = slide.pairs.length, last = slide.stops ? 0.72 : 0, w = 5.4, right = 7.1, head = 0.95, gap = 0.16, h = Math.min(1.15, (room - head - last - gap * n) / n), low = top + head + n * (h + gap), words = pen.fit(slide.pairs.flatMap((x) => [x.left, x.right]), { w: w - 0.5, h, size: 24, min: 14 }), names = pen.fit([slide.known, slide.fresh], { w: w - 0.4, h: head, size: 30, min: 16, bold: true });
    box(0.8, top, w, head, look.near, "Known"); text(slide.known, { x: 1.0, y: top, w: w - 0.4, h: head, size: names, min: names, bold: true, align: "center", valign: "middle", color: inkOn(look.near, look) }); box(right, top, w, head, look.moment, "New"); text(slide.fresh, { x: right + 0.2, y: top, w: w - 0.4, h: head, size: names, min: names, bold: true, align: "center", valign: "middle", color: look.light });
    slide.pairs.forEach((pair, i) => step(pair.left, () => { const y = top + head + gap + i * (h + gap); box(0.8, y, w, h, look.tint, "Part"); box(right, y, w, h, look.tint, "Part"); line(0.8 + w, y + h / 2, right, y + h / 2, look.leaf, 3); disc(6.45, y + h / 2 - 0.2, 0.4, 0.4, look.sun, "Same"); for (const [said, x] of [[pair.left, 0.8], [pair.right, right]]) text(said, { x: x + 0.25, y, w: w - 0.5, h, size: words, min: words, align: "center", valign: "middle" }); }));
    if (last) text(t("It stops here: {what}", { what: slide.stops }), { x: 0.8, y: low + 0.16, w: 11.7, h: last - 0.16, size: 20, min: 13, color: look.soft });
  },
  /* A picture that fills the right side, with a few words beside it. */
  picture(slide, pen) {
    const { apart, look, top, foot, text, image, step, disc } = pen, n = (slide.points || []).length; if (apart) image(slide, 7.35, top, 5.15, foot - top); else image(slide, slide.flip ? 0 : 7.35, 0, 5.983, 7.5);
    const x = slide.flip && !apart ? 7.2 : 0.8, wide = slide.flip && !apart ? 4.75 : 5.45, each = n ? Math.min(1.35, (foot - top) / n) : 0, said = pen.fit(slide.points || [], { w: wide, h: each - 0.12, size: 26, min: 15 }); (slide.points || []).forEach((point, i) => step(point, () => { disc(x, top + i * each + 0.12, 0.26, 0.26, look.sun, "Point"); text(point, { x: x + 0.55, y: top + i * each, w: wide, h: each - 0.12, size: said, min: said }); }));
  },
  /* Made by the app: where the talk goes. Each part opens with a click. */
  agenda(slide, pen) {
    const { look, top, room, text, box, disc, link, scene } = pen, n = slide.items.length;
    if (slide.items.every((x) => x.peek)) { // small pictures of the slides themselves
      const beside = n === 4, cols = n <= 3 ? n : beside ? 2 : n <= 6 ? 3 : 4, rowsOf = Math.ceil(n / cols), gap = 0.35, cell = (11.7 - gap * (cols - 1)) / cols, words = beside ? 0 : 0.66, low = 0.25, h = Math.min((beside ? 3.5 : cell) * 0.5625, (room - low * (rowsOf - 1)) / rowsOf - words), w = h / 0.5625, names = pen.fit(slide.items.map((x) => x.name), beside ? { w: cell - w - 0.75, h: h - 0.2, size: 24, min: 13, bold: true } : { w: cell - 0.6, h: words - 0.1, size: 22, min: 12, bold: true }), y0 = top + Math.max(0, (room - rowsOf * (h + words) - low * (rowsOf - 1)) / 3);
      slide.items.forEach((item, i) => link(item.name, item.to, () => { const x = 0.8 + (i % cols) * (cell + gap), y = y0 + Math.floor(i / cols) * (h + words + low), nx = beside ? x + w + 0.15 : x, ny = beside ? y + h / 2 - 0.22 : y + h + 0.12; pen.put("mini", { x, y, w, h, slide: item.peek, name: item.name }); disc(nx, ny, 0.44, 0.44, look.moment, "Number"); text(String(i + 1), { x: nx, y: ny, w: 0.44, h: 0.44, size: 17, bold: true, align: "center", valign: "middle", color: look.light }); text(item.name, beside ? { x: nx + 0.56, y: y + 0.1, w: cell - w - 0.75, h: h - 0.2, size: names, min: names, bold: true, valign: "middle", color: look.deep } : { x: nx + 0.56, y: ny - 0.05, w: cell - 0.6, h: words - 0.1, size: names, min: names, bold: true, valign: "middle", color: look.deep }); }));
      return;
    }
    if (n <= 4 && !look.host) { // the parts as stops on a way, each with a picture
      const gap = 0.35, w = (11.7 - gap * (n - 1)) / n, said = slide.items.some((x) => x.text), tall = said ? Math.min(w * 0.72, 2.75, room * 0.55) : Math.min(w * 0.95, 3.3, room * 0.7), y = top + Math.max(0, (room - tall - (said ? 1.75 : 1.2)) / 2.6), names = pen.fit(slide.items.map((x) => x.name), { w: w - 0.7, h: 0.75, size: 27, min: 16, bold: true }), bodies = pen.fit(slide.items.map((x) => x.text), { w: w - 0.1, h: 0.95, size: 19, min: 13 }), way = y + tall + 0.5;
      slide.items.forEach((item, i) => link(item.name, item.to, () => { const x = 0.8 + i * (w + gap); scene(item.seen, { x, y, w, h: tall }); disc(x, way - 0.27, 0.54, 0.54, look.moment, "Number"); text(String(i + 1), { x, y: way - 0.27, w: 0.54, h: 0.54, size: 20, bold: true, align: "center", valign: "middle", color: look.light });
        const high = heightOf(item.name, names, true, w - 0.7), one = high < 0.5; text(item.name, { x: x + 0.68, y: one ? way - 0.27 : way - 0.24, w: w - 0.7, h: one ? 0.54 : high + 0.02, size: names, min: names, bold: true, valign: one ? "middle" : "top", color: look.deep }); if (item.text) text(item.text, { x: x + 0.05, y: way + (one ? 0.42 : 0.7), w: w - 0.1, h: 0.95, size: bodies, min: bodies }); }));
      return;
    }
    const two = n > 4, cols = two ? 2 : 1, rowsOf = Math.ceil(n / cols), gap = 0.18, w = (11.7 - gap * (cols - 1)) / cols, h = Math.min(1.3, (room - gap * (rowsOf - 1)) / rowsOf);
    slide.items.forEach((item, i) => link(item.name, item.to, () => { const x = 0.8 + Math.floor(i / rowsOf) * (w + gap), y = top + (i % rowsOf) * (h + gap); box(x, y, w, h, look.tint, "Part"); disc(x + 0.25, y + h / 2 - 0.31, 0.62, 0.62, look.moment, "Number"); text(String(i + 1), { x: x + 0.25, y: y + h / 2 - 0.31, w: 0.62, h: 0.62, size: 24, bold: true, align: "center", valign: "middle", color: look.light }); pen.pair(item, x + 1.15, y, w - 1.4, h); }));
  },
  /* Made by the app: every source named on the slides, with its link. */
  sources(slide, pen) {
    const { look, top, room, text } = pen, n = slide.items.length, cols = n > 7 ? 2 : 1, rowsOf = Math.ceil(n / cols), h = Math.min(0.8, room / rowsOf), w = cols > 1 ? 5.7 : 11.7, say = (item, i) => `${item.n || i + 1}. ${item.name}${item.on?.length ? (item.on.length === 1 ? `, ${t("on slide {n}", { n: item.on[0] })}` : `, ${t("on slides {list}", { list: item.on.join(", ") })}`) : ""}`, size = pen.fit(slide.items.map((x) => say(x, 9)), { w, h: h - 0.06, size: 20, min: 12 });
    slide.items.forEach((item, i) => text(say(item, i), { x: 0.8 + Math.floor(i / rowsOf) * 6, y: top + (i % rowsOf) * h, w, h: h - 0.06, size, min: size, web: item.url }));
  },
};
function kpiTile(item, pen, x, y, w, h, star, all, slim) { // all: the figures beside it, slim: the narrowest of them; they share their sizes
  const { look, box, text, icon } = pen, fill = star ? look.moment : look.tint, ink = star ? look.light : look.ink, flat = h < 1.7, move = item.change || "", mark = star ? glowOf(look) : item.good === false ? look.accent : item.good ? secondOf(look) : look.soft;
  box(x, y, w, h, fill, "Figure");
  const vh = flat ? h * 0.5 : h * 0.44, size = pen.fit(all.map((one) => one.value), { w: slim - 0.5, h: vh, size: flat ? 40 : 66, min: 20, bold: true }); text(item.value, { x: x + 0.25, y: y + (flat ? 0.1 : 0.22), w: w - 0.5, h: vh, size, min: size, bold: true, color: star ? look.light : look.deep, valign: "middle" });
  const ly = y + (flat ? 0.12 : 0.3) + vh, value = widthOf(item.value, size, true), side = (one) => !one.change || widthOf(one.value, size, true) + widthOf(one.change, 14, true) + 1.1 < slim, beside = move && flat && all.every(side), lh = move && !beside ? (y + h - ly) * (flat ? 0.5 : 0.52) : y + h - ly - 0.12; const label = pen.fit(all.map((one) => one.label), { w: slim - 0.5, h: all.some((one) => one.change) && !(flat && all.every(side)) ? (y + h - ly) * (flat ? 0.5 : 0.52) : lh, size: flat ? 16 : 21, min: 12 }); text(item.label, { x: x + 0.25, y: ly, w: w - 0.5, h: lh, size: label, min: label, color: ink });
  if (beside) { const s = 0.26, tw = w - 0.5 - value - 0.2 - s; icon(item.down ? "down" : "trend", x + w - 0.25 - Math.min(tw, widthOf(move, 14, true) + 0.05) - s - 0.08, y + 0.1 + (vh - s) / 2, s, mark); text(move, { x: x + w - 0.25 - tw, y: y + 0.1, w: tw, h: vh, size: 14, min: 11, bold: true, align: "right", valign: "middle", color: star ? look.light : ink }); }
  else if (move) { const my = ly + lh, mh = y + h - my - 0.08, s = Math.min(0.32, mh); icon(item.down ? "down" : "trend", x + 0.25, my + (mh - s) / 2, s, mark); text(move, { x: x + 0.25 + s + 0.12, y: my, w: w - 0.62 - s, h: mh, size: flat ? 14 : 18, min: 11, bold: true, valign: "middle", color: star ? look.light : ink }); }
}
