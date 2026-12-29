"use strict";
/* Three more designs: questions that lead to an answer, a map of everything something covers, and a task for the listeners.
   They draw with the same pen as figures.js, so the screen and the PowerPoint file show the same editable shapes. */
Object.assign(FIGURES, {
  /* One question under the other. No leads to the right, to what to do then; yes leads down, to the next question. */
  decision(slide, pen) {
    const { look, top, room, text, box, path, step } = pen, n = slide.items.length, gap = n > 3 ? 0.31 : 0.4, h = Math.min(1.2, (room - gap * n) / (n + 1)), x1 = 0.8, w1 = 5.7, way = 1.15, x2 = x1 + w1 + way, w2 = 12.5 - x2, begin = top + Math.max(0, (room - (h * (n + 1) + gap * n)) / 3), ink = inkOn(look.moment, look), good = inkOn(look.sun, look);
    const asks = pen.fit(slide.items.map((x) => x.name), { w: w1 - 0.5, h: h - 0.16, size: 23, min: 14, bold: true }), dos = pen.fit(slide.items.map((x) => x.text), { w: w2 - 0.5, h: h - 0.16, size: 21, min: 14 }), last = pen.fit([slide.end], { w: w1 - 0.5, h: h - 0.16, size: 23, min: 14, bold: true });
    slide.items.forEach((item, i) => step(item.name, () => { const y = begin + i * (h + gap), m = y + h / 2, low = y + h, cx = x1 + 0.7;
      box(x1, y, w1, h, look.moment, "Question"); text(item.name, { x: x1 + 0.25, y: y + 0.08, w: w1 - 0.5, h: h - 0.16, size: asks, min: asks, bold: true, valign: "middle", color: ink });
      text(t("No"), { x: x1 + w1 + 0.12, y: m - 0.19, w: 0.55, h: 0.38, size: 18, min: 13, bold: true, valign: "middle", color: look.soft }); path(polygon([x2 - 0.4, m - 0.16], [x2 - 0.14, m], [x2 - 0.4, m + 0.16]), look.soft, "Way");
      box(x2, y, w2, h, look.tint, "Answer"); text(item.text, { x: x2 + 0.25, y: y + 0.08, w: w2 - 0.5, h: h - 0.16, size: dos, min: dos, valign: "middle" });
      path(polygon([cx - 0.16, low + 0.06], [cx + 0.16, low + 0.06], [cx, low + gap - 0.06]), look.soft, "Way"); text(t("Yes"), { x: cx + 0.3, y: low + 0.01, w: 0.8, h: gap - 0.02, size: 18, min: 13, bold: true, valign: "middle", color: look.soft }); }));
    step(slide.end, () => { const y = begin + n * (h + gap); box(x1, y, w1, h, look.sun, "Answer"); text(slide.end, { x: x1 + 0.25, y: y + 0.08, w: w1 - 0.5, h: h - 0.16, size: last, min: last, bold: true, valign: "middle", color: good }); });
  },
  /* Everything it covers, field by field. What is marked stands out by its colour, and the legend says why. */
  capabilities(slide, pen) {
    const { look, top, room, text, box, step } = pen, n = slide.rows.length, foot = slide.legend ? 0.5 : 0, gap = 0.18, h = Math.min(1.35, (room - foot - gap * (n - 1)) / n), head = 2.7, x0 = 0.8 + head + 0.2, wide = 12.5 - x0, most = Math.max(...slide.rows.map((x) => x.items.length)), w = (wide - 0.14 * (most - 1)) / most;
    const names = pen.fit(slide.rows.map((x) => x.name), { w: head - 0.35, h: h - 0.14, size: 22, min: 14, bold: true }), parts = pen.fit(slide.rows.flatMap((x) => x.items.map((y) => y.name)), { w: w - 0.24, h: h - 0.14, size: 20, min: 13 });
    slide.rows.forEach((row, i) => step(row.name, () => { const y = top + i * (h + gap); box(0.8, y, head, h, look.moment, "Field"); text(row.name, { x: 0.98, y: y + 0.07, w: head - 0.35, h: h - 0.14, size: names, min: names, bold: true, valign: "middle", color: inkOn(look.moment, look) });
      row.items.forEach((item, k) => { const x = x0 + k * (w + 0.14), fill = item.star ? look.sun : look.tint; box(x, y, w, h, fill, "Capability"); text(item.name, { x: x + 0.12, y: y + 0.07, w: w - 0.24, h: h - 0.14, size: parts, min: parts, bold: item.star === true, align: "center", valign: "middle", color: item.star ? inkOn(look.sun, look) : look.ink }); }); }));
    if (slide.legend) { const y = top + n * (h + gap) + 0.02; box(x0, y + 0.06, 0.3, 0.3, look.sun, "Legend"); text(slide.legend, { x: x0 + 0.42, y, w: wide - 0.42, h: 0.42, size: 18, min: 13, valign: "middle", color: look.soft }); }
  },
  /* What the listeners do now: the task large, then the steps, the time and what a good result looks like. */
  exercise(slide, pen) {
    const { look, top, room, text, box, disc, icon, step, X, W } = pen, n = slide.steps.length, task = Math.min(1.9, room * (n > 2 ? 0.3 : 0.36)), clock = slide.minutes ? 1.9 : 0, foot = slide.result ? Math.min(0.85, room * 0.22) : 0, h = Math.min(0.85, (room - task - 0.25 - foot) / n), size = pen.fit(slide.steps, { w: W - 0.8, h: h - 0.1, size: 23, min: 14 }), dot = Math.min(0.5, h - 0.08), ink = inkOn(look.moment, look);
    box(X, top, W, task, look.moment, "Task"); text(slide.text, { x: X + 0.3, y: top + 0.12, w: W - 0.6 - clock, h: task - 0.24, size: 30, min: 17, bold: true, valign: "middle", color: ink });
    if (clock) { icon("hourglass", X + W - clock, top + task / 2 - 0.25, 0.5, ink); text(t("{n} min", { n: slide.minutes }), { x: X + W - clock + 0.58, y: top + task / 2 - 0.25, w: clock - 0.68, h: 0.5, size: 21, min: 14, bold: true, valign: "middle", color: ink }); }
    slide.steps.forEach((one, i) => step(one, () => { const y = top + task + 0.25 + i * h; disc(X, y + (h - dot) / 2, dot, dot, look.sun, "Step"); text(String(i + 1), { x: X, y: y + (h - dot) / 2, w: dot, h: dot, size: 18, min: 12, bold: true, align: "center", valign: "middle", color: inkOn(look.sun, look) }); text(one, { x: X + 0.75, y: y + 0.05, w: W - 0.75, h: h - 0.1, size, min: size, valign: "middle" }); }));
    if (slide.result) step(slide.result, () => { const y = top + room - foot + 0.1; box(X, y, W, foot - 0.1, look.tint, "Result"); text(`${t("A good result")}: ${slide.result}`, { x: X + 0.25, y: y + 0.05, w: W - 0.5, h: foot - 0.2, size: 20, min: 13, valign: "middle", color: look.deep }); });
  },
});
