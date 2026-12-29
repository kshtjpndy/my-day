"use strict";
/* More looks of this app. Each has a cover of its own, its own letters, its own boxes and a small mark in the corner of every slide.
   They are made by the same rules as the look of an organisation (themes.js), and an organisation can use their drawings too. */
Object.assign(SCENES, { quarter: w("Quarter circles"), shapes: w("Simple shapes"), bands: w("Mountains at dusk"), waves: w("Waves"), chevron: w("A big arrow"), plan: w("Technical drawing"), leaves: w("Leaves"), net: w("Network"), contour: w("Contour lines") });
/* Drawings that lie at the foot of a cover: the words stand above them, over the whole width. */
const LOW_SCENES = ["bands", "waves"];
/* Where the words of a cover stand, and where a low drawing begins. */
function roomOf(look, kind) {
  if (!look.flat) return kind === "idea" ? { w: 10.6, h: 3.5, size: 60, min: 34, say: 7.6, end: 6.6 } : { w: kind === "title" ? 11 : 11.7, h: 2.4, size: 54, min: 32, say: kind === "title" ? 7.8 : 8, end: 6.6 };
  if (LOW_SCENES.includes(look.scene)) return { low: kind === "ask" ? 5.95 : 4.75, w: 11.2, h: kind === "idea" ? 2.3 : 2.15, size: 50, min: 26, say: 10.6, end: kind === "ask" ? 5.7 : 4.55, tight: true };
  if (look.label && look.scene === "plain") return { w: 10.6, h: kind === "idea" ? 3.5 : kind === "ask" ? 1.9 : 2.7, size: kind === "ask" ? 40 : 50, min: 26, say: 11, end: 6 };
  if (look.scene === "shapes") return { w: 7.2, h: kind === "idea" ? 3.5 : 3.1, size: 46, min: 24, say: 6.8, end: 6 };
  return kind === "idea" ? { w: 7.9, h: 3.5, size: 48, min: 28, say: 6.8, end: 6 } : { w: 7.9, h: 3.1, size: 48, min: 26, say: kind === "title" ? 7.2 : 7, end: 6 };
}
const quarterDisc = (cx, cy, r, sx = -1, sy = -1) => { const k = 0.5523 * r; return `M${near2(cx + sx * r)} ${near2(cy)}C${near2(cx + sx * r)} ${near2(cy + sy * k)} ${near2(cx + sx * k)} ${near2(cy + sy * r)} ${near2(cx)} ${near2(cy + sy * r)}L${near2(cx)} ${near2(cy)}Z`; };
const thinLine = (x, y, x2, y2, wide) => { const long = Math.hypot(x2 - x, y2 - y) || 1, a = ((y2 - y) / long) * wide / 2, b = ((x2 - x) / long) * wide / 2; return `M${(x + a).toFixed(3)} ${(y - b).toFixed(3)}L${(x2 + a).toFixed(3)} ${(y2 - b).toFixed(3)}L${(x2 - a).toFixed(3)} ${(y2 + b).toFixed(3)}L${(x - a).toFixed(3)} ${(y + b).toFixed(3)}Z`; };
const wholeRing = (cx, cy, r, wide) => ringPath(cx, cy, r + wide / 2, r - wide / 2, 0, 0.5) + ringPath(cx, cy, r + wide / 2, r - wide / 2, 0.5, 1);
/* A leaf from its foot, so long and turned so far. */
function leafPath(x, y, long, turn, wide = 0.3) {
  const at = (a, b) => [x + a * long * Math.cos(turn) - b * long * Math.sin(turn), y + a * long * Math.sin(turn) + b * long * Math.cos(turn)].map((n) => n.toFixed(3)).join(" ");
  return `M${at(0, 0)}C${at(0.25, -wide)} ${at(0.7, -wide)} ${at(1, 0)}C${at(0.7, wide)} ${at(0.25, wide)} ${at(0, 0)}Z`;
}
/* A closed line around a middle, a little uneven, as on a map. back: drawn the other way round, which cuts it out of the one before. */
function blobPath(cx, cy, r, back = false) {
  const n = 9, rough = [1, 1.12, 0.93, 1.06, 1.16, 0.96, 0.9, 1.08, 0.97], dots = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, far = r * (1 + (rough[i] - 1) * Math.min(1.4, 0.4 + r / 4)); return [cx + far * 1.12 * Math.cos(a), cy + far * Math.sin(a)]; }); if (back) dots.reverse();
  const say = (x, y) => `${x.toFixed(3)} ${y.toFixed(3)}`, dot = (i) => dots[(i + n) % n]; let d = `M${say(...dots[0])}`;
  for (let i = 0; i < n; i++) { const [a, b, c, e] = [dot(i - 1), dot(i), dot(i + 1), dot(i + 2)]; d += `C${say(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6)} ${say(c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6)} ${say(...c)}`; } return `${d}Z`;
}
/* The drawings. top: where a low one begins. */
const LOOK_SCENES = {
  quarter(look, { path }) { const [a, b, c] = look.shades, g = look.cover; [[5.3, a], [4.15, g], [3.75, b], [2.6, g], [2.2, c]].forEach(([r, fill]) => path(quarterDisc(WIDE, HIGH, r), fill, "Shape")); },
  shapes(look, { path, rect, disc }) {
    const [a, b, c] = look.shades, m = 2.5, x = WIDE - 2 * m; path(quarterDisc(x + m, m, m), a, "Shape"); rect(x + m, 0, m, m, b, "Shape"); disc(x, m, m, m, c, "Shape"); path(quarterDisc(x + m, m, m, 1, 1), a, "Shape"); path(polygon([x, 3 * m], [x + m, 3 * m], [x + m, 2 * m]), b, "Shape"); path(quarterDisc(WIDE, HIGH, m), c, "Shape");
  },
  bands(look, { path, disc }, top) {
    const [a, b, c] = look.shades, d = look.shades[3] || mixed(b, look.deep, 0.55), k = (HIGH - top) / 2.75, ridge = (...points) => polygon([0, HIGH], ...points.map(([x, y]) => [x, top + y * k]), [WIDE, HIGH]), sun = 2.3 * Math.max(0.6, k);
    disc(9.6, top - 0.2 * k, sun, sun, a, "!!Sun"); path(ridge([0, 0.95], [1.9, 0.35], [3.6, 1.0], [5.6, 0.5], [7.7, 1.25], [9.4, 0.85], [11.5, 1.3], [WIDE, 0.6]), b, "Shape"); path(ridge([0, 1.75], [2.6, 1.1], [4.9, 1.75], [7.4, 1.15], [9.9, 1.9], [12.0, 1.35], [WIDE, 1.7]), c, "Shape"); path(ridge([0, 2.1], [3.9, 2.4], [6.6, 1.95], [9.2, 2.45], [WIDE, 2.0]), d, "Shape");
  },
  waves(look, { path }, top) {
    const k = (HIGH - top) / 2.75, wave = (y, lift) => { const at = (n) => near2(top + n * k); return `M0 ${at(y)}C2.2 ${at(y - lift)} 4.2 ${at(y - lift)} 6.4 ${at(y)}C8.6 ${at(y + lift)} 10.8 ${at(y + lift)} ${WIDE} ${at(y - lift * 0.3)}L${WIDE} ${HIGH}L0 ${HIGH}Z`; };
    path(wave(0.55, 0.75), look.shades[0], "Shape"); path(wave(1.25, -0.6), look.shades[1], "Shape"); path(wave(1.95, 0.5), look.shades[2], "Shape");
  },
  chevron(look, { path }) { const [a, b] = look.shades; path(polygon([8.75, 0], [11.0, 0], [WIDE, 3.75], [11.0, HIGH], [8.75, HIGH], [11.08, 3.75]), a, "Shape"); path(polygon([11.75, 0], [WIDE, 0], [WIDE, 2.55]), b, "Shape"); path(polygon([11.75, HIGH], [WIDE, 4.95], [WIDE, HIGH]), b, "Shape"); },
  plan(look, { path }) {
    const [a, b, c] = look.shades, rows = []; for (let x = 8.83; x < WIDE; x += 0.5) rows.push(thinLine(x, 0, x, HIGH, 0.012)); for (let y = 0.25; y < HIGH; y += 0.5) rows.push(thinLine(8.83, y, WIDE, y, 0.012)); path(rows.join(""), a, "Grid");
    const [cx, cy] = [11.08, 3.75], frame = (r, wide) => [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]].map(([p, q, s, u]) => thinLine(cx + p, cy + q, cx + s, cy + u, wide)).join("");
    path(frame(1.75, 0.04) + wholeRing(cx, cy, 1.75, 0.04) + wholeRing(cx, cy, 0.85, 0.04), b, "Drawing"); path(thinLine(cx - 2.15, cy, cx + 2.15, cy, 0.02) + thinLine(cx, cy - 2.15, cx, cy + 2.15, 0.02) + thinLine(cx - 1.75, cy + 2.3, cx + 1.75, cy + 2.3, 0.02) + thinLine(cx - 1.75, cy + 2.2, cx - 1.75, cy + 2.4, 0.02) + thinLine(cx + 1.75, cy + 2.2, cx + 1.75, cy + 2.4, 0.02), b, "Measure"); path(ringPath(cx, cy, 1.31, 0.87, 0, 0.3), c, "Part");
  },
  leaves(look, { path }) {
    const [a, b, c] = look.shades, R = Math.PI, stem = [[12.6, 7.5], [12.0, 5.9], [11.75, 4.2], [11.95, 2.5], [12.5, 0.9]]; path(stem.slice(1).map((p, i) => thinLine(...stem[i], ...p, 0.06)).join(""), b, "Stem");
    [[12.3, 6.7, 2.7, -0.86, a], [12.42, 6.9, 1.9, -0.2, b], [11.95, 5.6, 2.9, -0.84, b], [11.98, 5.7, 2.0, -0.26, a], [11.76, 4.3, 2.6, -0.8, a], [11.78, 4.35, 2.0, -0.28, c], [11.88, 2.9, 2.3, -0.76, b], [11.92, 2.8, 1.7, -0.24, a], [12.3, 1.6, 1.9, -0.62, a]].forEach(([x, y, long, turn, fill]) => path(leafPath(x, y, long, turn * R, 0.24), fill, "Leaf"));
  },
  net(look, { path, disc }) {
    const [a, b, c] = look.shades, dots = [[9.3, 1.3, 0.34], [11.1, 0.75, 0.24], [12.6, 1.75, 0.44], [10.6, 2.75, 0.72], [8.85, 3.9, 0.26], [12.35, 3.9, 0.3], [10.1, 5.0, 0.4], [11.85, 5.75, 0.62], [9.0, 6.3, 0.24], [12.95, 6.75, 0.2]];
    path([[0, 1], [0, 3], [1, 2], [1, 3], [2, 3], [2, 5], [3, 4], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7], [6, 8], [7, 9], [4, 8]].map(([p, q]) => thinLine(dots[p][0], dots[p][1], dots[q][0], dots[q][1], 0.035)).join(""), b, "Links"); dots.forEach(([x, y, r], i) => disc(x - r, y - r, 2 * r, 2 * r, [3, 7].includes(i) ? c : a, "Point"));
  },
  contour(look, { path }) { const [a, , c] = look.shades; for (let i = 7; i >= 1; i--) path(blobPath(12.35, 3.5, i * 0.52) + blobPath(12.35, 3.5, i * 0.52 - 0.045, true), a, "Line"); path(blobPath(12.35, 3.5, 0.3), c, "!!Sun"); },
};
/* A small part of the cover drawing in the free corner at the top right of every slide. */
const LOOK_MARKS = {
  quarter(look, { path }) { path(quarterDisc(WIDE, 0, 0.72, -1, 1), look.sun, "Corner"); path(quarterDisc(WIDE, 0, 0.38, -1, 1), look.bg, "Corner"); },
  shapes(look, { path, rect }) { rect(WIDE - 0.36, 0, 0.36, 0.36, look.sun, "Corner"); path(quarterDisc(WIDE - 0.36, 0.36, 0.36), look.near, "Corner"); path(quarterDisc(WIDE, 0.36, 0.36, -1, 1), look.leaf, "Corner"); },
  bands(look, { path }) { path(quarterDisc(WIDE, 0, 0.62, -1, 1), look.sun, "Corner"); },
  waves(look, { path }) { path(`M12.55 0C12.7 0.36 12.95 0.2 13.05 0.44C13.12 0.62 13.2 0.7 ${WIDE} 0.72L${WIDE} 0Z`, look.near, "Corner"); },
  chevron(look, { path }) { path(polygon([12.62, 0.18], [12.82, 0.18], [13.04, 0.42], [12.82, 0.66], [12.62, 0.66], [12.84, 0.42]), look.sun, "Corner"); path(polygon([12.86, 0.18], [13.06, 0.18], [13.28, 0.42], [13.06, 0.66], [12.86, 0.66], [13.08, 0.42]), look.deep, "Corner"); },
  plan(look, { path }) { path(wholeRing(12.96, 0.38, 0.2, 0.025) + thinLine(12.66, 0.38, 13.26, 0.38, 0.02) + thinLine(12.96, 0.08, 12.96, 0.68, 0.02), look.near, "Corner"); },
  leaves(look, { path }) { path(leafPath(12.75, 0.7, 0.62, -0.5, 0.26), look.near, "Corner"); path(leafPath(12.78, 0.66, 0.5, -1.35, 0.26), look.leaf, "Corner"); },
  net(look, { path, disc }) { path(thinLine(12.72, 0.55, 12.95, 0.2, 0.025) + thinLine(12.95, 0.2, 13.2, 0.5, 0.025), look.pale, "Corner"); disc(12.64, 0.47, 0.17, 0.17, look.near, "Corner"); disc(12.85, 0.1, 0.2, 0.2, look.sun, "Corner"); disc(13.11, 0.41, 0.17, 0.17, look.near, "Corner"); },
  contour(look, { path }) { [0.62, 0.44, 0.26].forEach((r) => path(ringPath(WIDE, 0, r + 0.02, r - 0.02, 0.5, 0.75), look.leaf, "Corner")); },
};
/* The colour under the page number and the foot line of a cover. */
const footOf = (look) => { if (!look.flat) return coverOf(look); const [a, b, c, d] = look.shades; return { slant: c, blocks: a, arcs: c, rings: c, quarter: c, shapes: c, bands: d || mixed(b, look.deep, 0.55), waves: c, chevron: b }[look.scene] || coverOf(look); };

/* The looks themselves. more: what the rules alone wouldn't choose. */
const lookFrom = (theme, more = {}) => { const base = themeLook({ cover: "main", title: "dark", font: "Calibri", ...theme }); return { ...base, motif: true, ...more }; };
/* Dark on every slide, not only on the covers. */
function nightFrom(theme, bg, more = {}) {
  const W = "FFFFFF", up = (part) => mixed(bg, W, part), base = lookFrom({ ...theme, cover: "dark" });
  return { ...base, night: true, bg, ink: "F3F6F8", deep: W, top: W, tint: up(0.09), near: up(0.24), sun: theme.main, accent: theme.main, leaf: up(0.42), pale: up(0.28), soft: up(0.7), light: W, moment: up(0.15), glow: theme.main, tones: [up(0.62), up(0.4), theme.main, up(0.26)], second: theme.bright, mark: theme.main, cover: bg, on: W, say: theme.main, ...more };
}
Object.assign(LOOKS, {
  gazette: { ...lookFrom({ name: "Gazette", main: "DB3A24", dark: "1A1A1A", second: "F2B8A8", cover: "white", scene: "quarter", square: true, thin: true, head: "Georgia" }, { shades: ["DB3A24", "1A1A1A", "F2B8A8"], lined: true }), name: w("Gazette") },
  studio: { ...lookFrom({ name: "Studio", main: "2743D2", dark: "14182B", second: "FF6B4A", bright: "FFC700", cover: "main", scene: "shapes", square: true, font: "Arial" }, { shades: ["FF6B4A", "FFC700", "FFFFFF"], sun: "FF6B4A", near: "2743D2", leaf: "8FA0F0", accent: "2743D2", mark: "2743D2", glow: "FFC700", say: "FFFFFF", tones: ["2743D2", "FF6B4A", "FFC700", "B9C2EE"], second: "D9481F" }), name: w("Studio") },
  horizon: { ...lookFrom({ name: "Horizon", main: "E2543A", dark: "432036", second: "F3A183", scene: "bands" }, { cover: "FFDCCB", on: "432036", say: "7A2B34", shades: ["F0603F", "EFA184", "B4504E", "5B2A42"] }), name: w("Horizon") },
  blueprint: { ...lookFrom({ name: "Blueprint", main: "123F7C", dark: "0D2B54", second: "2F86C6", bright: "5CC8F5", scene: "plan", square: true, font: "Arial" }, { shades: ["2A5A9B", "DDEBFA", "5CC8F5"], lined: true, say: "A9DDF7" }), name: w("Blueprint") },
  lagoon: { ...lookFrom({ name: "Lagoon", main: "0C6E6D", dark: "0A3D44", second: "2AA79B", bright: "FF8A5B", scene: "waves" }, { shades: ["2AA79B", "7FD6C6", "E6F8F3"], sun: "FF8A5B", accent: "B4441A", mark: "FF8A5B", glow: "FF9C73", say: "D3F3EB" }), name: w("Lagoon") },
  signal: { ...lookFrom({ name: "Signal", main: "FFD60A", dark: "111111", scene: "chevron", square: true, font: "Arial" }, { shades: ["111111", "FFFFFF", "111111"], say: "111111" }), name: w("Signal") },
  grove: { ...lookFrom({ name: "Grove", main: "2F6B3C", dark: "17351F", second: "C9871F", cover: "dark", scene: "leaves", head: "Cambria" }, { shades: ["5B9A58", "A5CB87", "E8B53D"], sun: "E8B53D", near: "2F6B3C", leaf: "8DB97C", accent: "2F6B3C", mark: "2F6B3C", glow: "E8B53D", say: "D5E8C6", second: "A86A0C", tones: ["17351F", "5B9A58", "E8B53D", "C4D9B8"] }), name: w("Grove") },
  network: { ...nightFrom({ name: "Network", main: "4FD8B8", dark: "11161F", bright: "FF8B78", scene: "net" }, "11161F", { shades: ["35506A", "35506A", "4FD8B8"] }), name: w("Network") },
  contour: { ...lookFrom({ name: "Contour", main: "9C4327", dark: "3A2018", second: "C98A5E", scene: "contour", thin: true, head: "Times New Roman" }, { shades: ["CB7F62", "7E3119", "F6C9A8"], lined: true, say: "F9DCC6" }), name: w("Contour") },
});
