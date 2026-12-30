"use strict";
/* What stands on a picture of a calendar. The words and their places come from a reader that runs on the device (vendor/ocr*, Tesseract). Here they become meetings with a beginning and an end:
   - a list has the times as words, so they are read;
   - a day drawn as a grid of hours has them only as places, so the hours at the side give the scale and the coloured field of a meeting gives its length;
   - a week has one column for each day, and only one of them is wanted.
   Nothing is guessed in silence: what isn't sure is marked. No picture leaves this file, and none is kept. */
const SnapRead = (() => {
  const mid = (list) => { const l = [...list].sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0; }, DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

  /* ---- The picture ---- */
  /* Even light, and dark words on white, whatever the colours were: each point against the colour that is most common around it. The distances suit letters of 20 to 40 points; for others the picture is drawn again (smaller). */
  function even({ data, width: w, height: h }) {
    const S = 4, W = Math.ceil(w / S), H = Math.ceil(h / S), near = 5, gap = 3,  g = new Float32Array(w * h), small = new Float32Array(W * H), bright = new Uint8Array(W * H), out = new Uint8ClampedArray(w * h * 4), l = new Float32Array(400);
    for (let i = 0; i < w * h; i++) g[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = Math.min(h - 1, y * S + 1) * w + Math.min(w - 1, x * S + 1), k = i * 4; small[y * W + x] = g[i]; bright[y * W + x] = Math.max(data[k], data[k + 1], data[k + 2]) - Math.min(data[k], data[k + 1], data[k + 2]) > 75 ? 1 : 0; }
    /* The narrow coloured bar at the side of a meeting is no field either, and must not join the words beside it to one. */
    const slim = (x, y) => { let n = 1; for (const d of [-1, 1]) for (let X = x + d; X >= 0 && X < W && n < 6 && bright[y * W + X]; X += d) n++; return n <= 4; }, bar = [];
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { if (!bright[y * W + x]) continue; let end = y, n = 0; for (; end < H && bright[end * W + x]; end++) if (slim(x, end)) n++; if (end - y >= 12 && n > 0.85 * (end - y) && [y, y + 1, end - 2, end - 1].every((k) => slim(x, k))) for (let k = y; k < end; k++) bar.push(k * W + x); y = end; } // higher than a letter, and slim over its whole height: between white letters on a strong colour it is slim too, but not above and below them
    const gone = new Uint8Array(W * H); for (const i of bar) { bright[i] = 0; gone[i] = gone[i + 1] = 1; if (i) gone[i - 1] = 1; } // it touches the first letter now and then, so it is painted over
    const around = (x, y, only) => { let n = 0; for (let Y = Math.max(0, y - near); Y <= Math.min(H - 1, y + near); Y++) for (let X = Math.max(0, x - near); X <= Math.min(W - 1, x + near); X += 2) if (!only || bright[Y * W + X]) l[n++] = small[Y * W + X]; return n ? l.subarray(0, n).sort()[n >> 1] : 0; }, back = new Float32Array(W * H);
    /* White words on a strong colour have the colour of the paper outside. There only the coloured points say what lies behind the words. */
    const spread = (from, want) => { const pass = (src, dx, dy) => { const to = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let hit = !want; for (let k = -gap; k <= gap; k++) { const X = x + k * dx, Y = y + k * dy, v = X < 0 || Y < 0 || X >= W || Y >= H ? 0 : src[Y * W + X]; if (want ? v : !v) { hit = Boolean(want); break; } } to[y * W + x] = hit ? 1 : 0; } return to; }; return pass(pass(from, 1, 0), 0, 1); }, strong = spread(spread(bright, true), false);
    /* Coloured words on a pale field are no field: they fill only a part of the place they take. */
    const seen = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { if (!strong[i] || seen[i]) continue; const spot = [i]; seen[i] = 1; let n = 0; for (let k = 0; k < spot.length; k++) { const c = spot[k], x = c % W; n += bright[c]; for (const d of [x ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W]) if (d >= 0 && d < W * H && strong[d] && !seen[d]) { seen[d] = 1; spot.push(d); } } if (n < 0.64 * spot.length || spot.length < 40) for (const c of spot) strong[c] = 0; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) back[y * W + x] = around(x, y, strong[y * W + x]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = gone[(y / S | 0) * W + (x / S | 0)] ? 255 : 255 * (1 - Math.min(1, Math.abs(g[y * w + x] - back[(y / S | 0) * W + (x / S | 0)]) / 110)), i = (y * w + x) * 4; out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = 255; }
    return { data: out, width: w, height: h };
  }

  /* ---- The words ---- */
  /* A piece is what stands together on one line. Two meetings side by side are two pieces. */
  function pieces(lines) {
    const out = []; for (const l of lines) {
      const size = mid(l.words.filter((x) => /[\p{L}\p{N}]/u.test(x.text)).map((x) => x.y1 - x.y0)); /* a side or a corner of a field read as a sign: it is higher than the words */
      let now = null; for (const x of l.words.filter((x) => !(x.y1 - x.y0 > 1.45 * size && !/[\p{L}\p{N}]{2}/u.test(x.text))).sort((a, b) => a.x0 - b.x0)) {
        const text = x.text.trim(); if (!text || (x.conf < 25 && text.length < 4 && !/^\d+[:.]?\d*$|^hr?s?$/i.test(text))) continue; const high = x.y1 - x.y0; if (now && x.x0 - now.x1 < 1.1 * Math.max(high, now.high)) { now.words.push(x); now.x1 = Math.max(now.x1, x.x1); now.y0 = Math.min(now.y0, x.y0); now.y1 = Math.max(now.y1, x.y1); now.high = Math.max(now.high, high); } else out.push((now = { words: [x], x0: x.x0, x1: x.x1, y0: x.y0, y1: x.y1, high }));
      } }
    /* On a crooked photo one line of words is found in two parts. */
    for (const p of out) for (let q; (q = out.find((x) => x !== p && !x.into && !p.into && x.x0 >= p.x1 - 2 && x.x0 - p.x1 < 0.6 * Math.min(p.high, x.high) && Math.abs((x.y0 + x.y1) / 2 - (p.y0 + p.y1) / 2) < 0.45 * Math.min(p.high, x.high))); ) { q.into = true; p.words.push(...q.words); p.x1 = q.x1; p.y0 = Math.min(p.y0, q.y0); p.y1 = Math.max(p.y1, q.y1); }
    return out.filter((p) => !p.into).map((p) => ({ ...p, text: tidy(p.words.map((x) => x.text).join(" ")), raw: p.words.map((x) => x.text).join(" "), conf: mid(p.words.map((x) => x.conf)) })).filter((p) => /[\p{L}\p{N}]/u.test(p.raw));
  }
  /* Edges of fields are read as brackets and strokes. They go, and so do single signs at both ends. */
  const tidy = (s) => s.replace(/^[^\p{L}\p{N}(#]+/u, "").replace(/^[([{|](?![^)]*\))\s*/, "").replace(/^(?:[b-z]|I)\s+(?=\p{Lu})/u, "").replace(/[\s|_~{}[\]—–\-,;:.'‘“"=]+$/u, "").replace(/\s{2,}/g, " ").trim();

  /* ---- Times as words ---- */
  /* 9, 9:30, 9.30 am, 14:00. half: a or p. */
  const T = String.raw`(\d{1,2})(?:\s?[:.]\s?([0-5]\d))?\s?([ap])?\.?(?:\s?m\b\.?)?`, RANGE = new RegExp(String.raw`(?:^|[\s,(])${T}\s*(?:-|–|—|~|to|until)+\s*${T}(?=$|[\s,;)|])`, "i"), LOST = new RegExp(String.raw`(?:^|[\s,(])(\d{1,2})[:.](\d\d)\s?([ap])?\.?m?\.?\s+(\d{1,2})[:.](\d\d)\s?([ap])?\.?m?\.?(?=$|[\s,;)|])`, "i"), ONE = new RegExp(String.raw`^${T}$`, "i"), LEAD = new RegExp(String.raw`^${T}(?=\s)`, "i");
  const said = (h, m, half) => { const n = Number(h); return n > (half ? 12 : 24) || (half && !n) ? null : { min: (half ? (n % 12) + (/p/i.test(half) ? 12 : 0) : n) * 60 + Number(m || 0), half: half || "", whole: Boolean(m || half), zero: h.length === 2 && h[0] === "0" }; };
  const digits = (s) => s.replace(/(^|[^\p{L}])[lI|](?=\d|[:.]\d)/gu, "$11").replace(/(\d)[lI|](?=[:.\s]|$)/g, "$11").replace(/(\d)[oO](?=[:.\s\d]|$)/g, "$10").replace(/(\d[:.]\d)[oO]/g, "$10"); // what a reader takes for a letter
  /* The end of a range tells whether its beginning is before noon. */
  function range(text) {
    const m = digits(text).match(RANGE) || digits(text).match(LOST); if (!m) return null; const a = said(m[1], m[2], m[3]), b = said(m[4], m[5], m[6]); if (!a || !b || (!a.whole && !b.whole)) return null; let { min: from } = a, { min: to } = b;
    if (b.half && !a.half && from < 720) { const later = from + 720; if (/p/i.test(b.half) && later < to) from = later; else if (/a/i.test(b.half) && from >= 720) from -= 720; } if (b.half && !a.half && Number(m[1]) === 12 && /a/i.test(b.half)) from = 0; if (to <= from && !b.half && to + 720 > from && to < 720) to += 720; if (to <= from || to - from > 960) return null;
    const rest = digits(text).replace(m[0], " "); return { from, to, half: Boolean(a.half || b.half), text: rest };
  }
  function start(text) { const s = digits(text), m = s.match(ONE) || s.match(LEAD); if (!m) return null; const x = said(m[1], m[2], m[3]); return x && x.whole && x.min < 1440 ? { ...x, text: s.slice(m[0].length) } : null; }
  /* 30 min, 1 hr, 1.5 h, 1h 30m. "Thr" is how "1 hr" is often read. */
  function long(text) { const s = digits(text).trim().replace(/^[Tt]\s?(?=hr?s?\b|hour)/, "1 "), m = s.match(/^(?:(\d{1,2}(?:[.,]\d+)?)\s?h(?:(?:ou)?rs?)?)?\s?(?:(\d{1,3})\s?m(?:in(?:ute)?s?)?)?\.?$/i); if (!m || (!m[1] && !m[2])) return 0; const n = Math.round(Number((m[1] || "0").replace(",", ".")) * 60 + Number(m[2] || 0)); return n > 0 && n <= 720 ? n : 0; }

  /* ---- The day ---- */
  const between = (v, a, b) => v >= a && v <= b, DATE = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+20\d\d\b|^(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\s+\d|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b/i;
  function dates(all, today) {
    const [year] = today.split("-").map(Number), out = []; for (const p of all) { const m = p.raw.match(/\b(\d{1,2})(?:st|nd|rd|th)?\.?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?!\d|:)/i); if (!m) continue; const d = Number(m[1] || m[4]), mon = MONTHS.indexOf((m[2] || m[3]).toLowerCase()); if (d < 1 || d > 31) continue; const near = [year - 1, year, year + 1].map((y) => new Date(Date.UTC(y, mon, d))).filter((x) => x.getUTCDate() === d).map((x) => x.toISOString().slice(0, 10)).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)))[0]; if (near && !out.includes(near)) out.push(near); }
    return out;
  }
  /* The names of the days over the columns of a week. */
  function columns(all) {
    const names = all.flatMap((p) => p.words.map((x) => ({ x: (x.x0 + x.x1) / 2, y: (x.y0 + x.y1) / 2, high: x.y1 - x.y0, day: DAYS.indexOf(x.text.replace(/[^\p{L}]/gu, "").toLowerCase().slice(0, 3)), full: /^(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?$/i.test(x.text.replace(/[^\p{L}]/gu, "")) }))).filter((x) => x.day >= 0 && x.full);
    for (const a of names) { const row = names.filter((b) => Math.abs(b.y - a.y) < 2.2 * a.high).sort((p, q) => p.x - q.x), one = row.filter((x, i) => row.findIndex((y) => y.day === x.day) === i); if (one.length >= 3 && one.every((x, i) => !i || (x.day - one[i - 1].day + 7) % 7 <= 3)) return one.map((x, i) => ({ day: x.day, y: x.y, x: x.x, from: i ? (one[i - 1].x + x.x) / 2 : x.x - (one[1].x - x.x) / 2, to: i < one.length - 1 ? (one[i + 1].x + x.x) / 2 : x.x + (x.x - one[i - 1].x) / 2 })); }
    return null;
  }

  /* ---- The hours at the side ---- */
  /* How much the picture leans: from the lines of clear words, the long ones more than the short ones. */
  function lean(lines) {
    const all = lines.map((l) => { const x = l.words.filter((y) => y.conf > 60); return l.base && x.length && l.base.x1 - l.base.x0 > 3 * (l.y1 - l.y0) ? { k: (l.base.y1 - l.base.y0) / (l.base.x1 - l.base.x0), n: l.base.x1 - l.base.x0 } : null; }).filter((x) => x && Math.abs(x.k) < 0.2).sort((a, b) => a.k - b.k), sum = all.reduce((n, x) => n + x.n, 0); if (!sum) return 0;
    let half = 0, m = 0; for (const x of all) { half += x.n; if (half >= sum / 2) { m = x.k; break; } } const near = all.filter((x) => Math.abs(x.k - m) < 0.012), n = near.reduce((a, x) => a + x.n, 0); return near.reduce((a, x) => a + x.k * x.n, 0) / n;
  }
  /* At least four hours in one column, with the same distance between them. One that was misread doesn't matter. */
  function scale(all, tilt) {
    const flat = (p) => (p.y0 + p.y1) / 2 - tilt * (p.x0 + p.x1) / 2, marks = all.map((p) => { const s = digits(p.raw.replace(/[^\p{L}\p{N}:. ]/gu, "").trim()).match(/^(\d{1,2})(?:[:.]?([03]0))?\s?([ap])?\.?[mnlit]{0,2}\.?$/i); return s && Number(s[1]) <= 24 ? { p, y: flat(p), h: Number(s[1]) + (s[2] === "30" ? 0.5 : 0), half: s[3] || "", clear: Boolean(s[2]) && !s[3] } : null; }).filter(Boolean);
    let best = null; for (const a of marks) { const col = marks.filter((b) => Math.min(b.p.x1, a.p.x1) - Math.max(b.p.x0, a.p.x0) > 0); for (const b of col) for (const c of col) {
      const step = c.y - b.y; if (b === c || step < 1.4 * b.p.high) continue; const hb = b.half ? (b.h % 12) + (/p/i.test(b.half) ? 12 : 0) : b.h, hc = c.half ? (c.h % 12) + (/p/i.test(c.half) ? 12 : 0) : c.h, gap = (((hc - hb) % 12) + 12) % 12; if (gap < 0.5 || gap > 6) continue; const per = step / gap, at = (h) => b.y + (h - hb) * per;
      const fits = col.filter((d) => { const near = (d.y - b.y) / per + hb, m = (((near - d.h) % 12) + 12) % 12; return Math.min(m, 12 - m) < 0.12 && Math.abs(d.y - at(Math.round(near * 2) / 2)) < 0.14 * per; }); if (!best || fits.length > best.fits.length) best = { fits, col, per, b, hb, clear: b.half || b.clear }; } }
    if (!best || best.fits.length < 4) return null; const { b } = best, sure = best.fits.filter((d) => d.half || d.h > 12), rough = (y) => (y - b.y) / best.per + best.hb; let shift = 0; const turn = mid(sure.map((d) => { const h = d.half ? (d.h % 12) + (/p/i.test(d.half) ? 12 : 0) : d.h; return Math.round((h - rough(d.y)) / 12) * 12; })); const early = rough(Math.min(...best.fits.map((d) => d.y))); if (sure.length > 1) shift = turn;
    /* Without am and pm, and on a photo the 1 of 10 to 19 gets lost easily. So all marks of the column are asked which way of counting explains most of them. Nobody's day begins at two in the night. */
    else shift = [0, 12, 10].map((n) => [n, best.col.reduce((sum, d) => { const at = rough(d.y) + n, h = d.half ? (d.h % 12) + (/p/i.test(d.half) ? 12 : 0) : d.h; return sum + (Math.abs(at - h) < 0.15 ? 1 : !d.half && Math.abs(at - h - 10) < 0.15 && at < 19.5 ? 0.6 : !d.half && Math.abs(at - h - 12) < 0.15 ? 0.7 : 0); }, 0) - (early + n < -0.2 ? 99 : early + n < 5 && !sure.length && best.fits.length < 12 ? 2 : 0)]).sort((p, q) => q[1] - p[1])[0][0];
    const pts = best.fits.map((d) => [d.y, Math.round((rough(d.y) + shift) * 2) / 2]), my = pts.reduce((n, x) => n + x[0], 0) / pts.length, mh = pts.reduce((n, x) => n + x[1], 0) / pts.length, k = pts.reduce((n, x) => n + (x[0] - my) * (x[1] - mh), 0) / pts.reduce((n, x) => n + (x[0] - my) ** 2, 0), hours = pts.filter((x) => pts.some((y) => Math.abs(Math.abs(x[1] - y[1]) - 1) < 0.01)).length; if (hours < 3) return null;
    /* A list of meetings on the full hour looks much the same. There a length or a title stands in the same row, close by. */
    return { tilt, first: Math.min(...pts.map((x) => x[1])) * 60, min: (y, x) => { const at = y - tilt * x, by = [...pts].sort((a, b) => Math.abs(a[0] - at) - Math.abs(b[0] - at)).slice(0, 4), cy = by.reduce((n, p) => n + p[0], 0) / 4, ch = by.reduce((n, p) => n + p[1], 0) / 4, way = by.reduce((n, p) => n + (p[0] - cy) ** 2, 0), kk = by.reduce((n, p) => n + (p[0] - cy) * (p[1] - ch), 0) / way; return (Math.abs(kk - k) < 0.12 * k ? ch + kk * (at - cy) : mh + k * (at - my)) * 60; }, /* seen from the side, an hour isn't as high everywhere, so the marks close by count */ per: 1 / k, right: Math.max(...best.fits.map((d) => d.p.x1)), marks: new Set(marks.filter((d) => d.p.x0 < Math.max(...best.fits.map((z) => z.p.x1))).map((d) => d.p)), top: Math.min(...best.fits.map((d) => d.y)), low: Math.max(...best.fits.map((d) => d.y)), flat };
  }
  /* How far the field behind a piece of text reaches, up and down, in the colours of the picture. */
  function field(p, px, per, tilt) {
    const { data, width: w, height: h } = px, step = Math.max(1, Math.round(p.high / 9)), spot = (x, y, r = 4) => { let a = 0, b = 0, c = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -r; i <= r; i++) { const X = Math.round(x + i * step), Y = Math.round(y + j); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = (Y * w + X) * 4; a += data[k]; b += data[k + 1]; c += data[k + 2]; n++; } return n ? [a / n, b / n, c / n] : null; }, far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const mark = (x) => (p.y0 + p.y1) / 2 + tilt * (x - (p.x0 + p.x1) / 2), across = (way) => { let x = way > 0 ? p.x1 + 0.6 * p.high : p.x0 - 0.25 * p.high, now = spot(x, mark(x)), off = 0; for (; now; x += way * 2) { const c = spot(x, mark(x)); if (!c) break; if (far(c, now) > 24) { if (++off >= 3) break; } else { off = 0; now = now.map((v, i) => v * 0.93 + c[i] * 0.07); } } return x - way * 6; };
    /* Other words in the field stop the way up or down early, so several places are tried, also close to both sides. The longest way that a second place confirms counts. */
    const home = spot(p.x1 + 0.6 * p.high, mark(p.x1 + 0.6 * p.high)), edge = Math.max(p.x1 + p.high, across(1)), /* a place in another colour lies outside the field */ wide = [0.9, 1.6, 2.4, 4, 7].map((k) => p.x1 + k * p.high).concat([0.3, 0.5, 0.7, 0.85].map((k) => p.x1 + k * (edge - p.x1))).filter((x) => x < edge - 0.8 * p.high || x < p.x1 + 1.7 * p.high).map((x) => [x, 4]), slim = [edge - 0.3 * p.high, edge - 0.6 * p.high, p.x0 - 0.3 * p.high].map((x) => [x, 1]), ends = [...wide, ...slim].map(([x, r]) => {
      const from = mark(x), walk = (way) => {
        /* On a photo an edge is soft. So each point is compared with the one a bit back, and the edge lies where the colour changes fastest. */
        const lag = Math.max(4, Math.round(p.high * 0.4)), was = []; let hit = 0; for (let n = 0; n < 12 * per; n++) { const c = spot(x, from + way * n, r); if (!c) return null; was.push(c); if (n >= lag && far(c, was[n - lag]) > 13) { if (++hit >= 3) { let top = 0, at = n; for (let k = 0; k < lag; k++) { const d = spot(x, from + way * (n + 1 + k), r); if (d) was.push(d); } for (let k = Math.max(2, n - lag - 2); k < was.length - 2; k++) { const d = far(was[k + 2], was[k - 2]); if (d > top) { top = d; at = k; } } return from + way * at; } } else hit = 0; } return null;
      }, up = walk(-1), down = walk(1); return up === null || down === null ? null : { up, down, x };
    }).filter((e) => e && (!home || far(spot(e.x, mark(e.x)) || home, home) < 60)).sort((a, b) => b.down - b.up - (a.down - a.up));
    if (!ends.length) return null; const span = (e) => e.down - e.up, one = ends.find((e, i) => ends[i + 1] && span(e) - span(ends[i + 1]) < 0.12 * span(e) + 3) || ends[ends.length >> 1]; return { y0: one.up, y1: one.down, x: one.x, right: edge };
  }
  /* A place on the grid is never exact. The quarter of an hour that is close by is meant, else five minutes. A photo, which is never quite straight, gives quarters only. */
  const snap = (m, photo) => { const q = Math.round(m / 15) * 15; return photo || Math.abs(m - q) < 5 && Math.abs(m - Math.round(m / 5) * 5) > 1 || Math.abs(m - q) < 3 ? q : Math.round(m / 5) * 5; };
  const DULL = /^(?:microsoft )?teams(?: meeting| call)?$|^(?:zoom|google meet|webex)(?: meeting)?$|^(?:join|chat|today|calendar|new event|new meeting|work ?week|day|week|month|agenda|meet now|filter|search|all day|no location|organi[sz]er)$|^(?:meeting id|passcode)|^https?:/i;
  const sameRow = (a, b) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.4 * Math.min(a.high, b.high);

  function grid(all, px, ax, col) {
    const out = [], left = ax.right, photo = Math.abs(ax.tilt) > 0.004, items = all.filter((p) => !ax.marks.has(p) && (p.x0 + p.x1) / 2 > left && (!col || ((p.x0 + p.x1) / 2 > col.from && (p.x0 + p.x1) / 2 < col.to)) && ax.flat(p) > ax.top - 1.4 * ax.per && ax.flat(p) < ax.low + ax.per && !(DAYS.includes(p.text.toLowerCase().slice(0, 3)) && col && Math.abs((p.y0 + p.y1) / 2 - col.y) < 3 * p.high)).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    for (const p of items) {
      const inside = out.find((e) => e.field && p.x0 < e.x1 + 3 * p.high && p.x1 > e.x0 - p.high && (p.y0 + p.y1) / 2 > e.field.y0 && (p.y0 + p.y1) / 2 < e.field.y1 && Math.abs(p.x0 - e.x0) < Math.max(4 * p.high, (e.x1 - e.x0) * 0.6)), times = range(p.raw), beside = out.find((e) => e.field && sameRow(e.row, p) && (p.x0 > e.x1 ? p.x1 < e.field.right : p.x1 < e.x0 && e.x0 - p.x1 < 3 * p.high) && Math.abs(p.high - e.high) < 0.5 * e.high);
      if (beside && !times && p.conf >= 45) { if (p.x0 > beside.x1) { beside.title += ` ${p.text}`; beside.x1 = p.x1; } else { beside.title = `${p.text} ${beside.title}`; beside.x0 = p.x0; } continue; }
      if (inside) { if (times) Object.assign(inside, { from: fitHalf(times.from, inside.from, times.half), told: true, to: fitHalf(times.from, inside.from, times.half) + times.to - times.from }); else if (!inside.more && !DULL.test(p.text) && p.y0 - inside.last < 0.9 * p.high && Math.abs(p.high - inside.high) < 0.35 * inside.high && inside.wide) { inside.title += ` ${p.text}`; inside.last = p.y1; } inside.more ||= Boolean(times) || DULL.test(p.text); continue; }
      const f = field(p, px, ax.per, ax.tilt), title = tidy(times ? times.text : p.text.replace(/,\s+\d[\w:.‘'’]*\s*[-–—]?\s*\d[\w:.‘'’]*$/, "")); const over = f ? ax.min((f.y0 + f.y1) / 2, f.x) < ax.first - 8 || ax.min(f.y1, f.x) < ax.first + 8 : ax.flat(p) < ax.top - 0.6 * ax.per; const early = over && f && between(f.y1 - f.y0, 0.4 * ax.per, 1.2 * ax.per) && !DULL.test(title); if ((over && !early) || DATE.test(p.raw) || /^\w*\s?20\d\d$/.test(title)) continue; /* what stands above the first hour is the day, or lasts the whole day. Something as high as a meeting may be one, if the first hour wasn't read */ if (!times && (p.conf < (f && title.length > 7 ? 45 : 70) || title.length < 3)) continue; if (!/\p{L}{2}/u.test(title) && !times) continue;
      /* The words below the name are in the same field. If they show it longer, it is. */
      const twin = f && !times && out.find((e) => e.field && !e.told && Math.abs(e.x0 - p.x0) < 3 * p.high && Math.abs(e.field.y0 - f.y0) < 0.35 * ax.per && p.y0 > e.row.y1 - 0.3 * p.high); if (twin) { if (f.y1 > twin.field.y1) { twin.field.y1 = f.y1; twin.to = Math.max(twin.to, snap(ax.min(f.y1, f.x), photo)); } continue; }
      let from, to, told = false, guess = false; if (f) { from = snap(ax.min(f.y0, f.x), photo); to = snap(ax.min(f.y1, f.x), photo); if (to - from < 10 || to - from > 720) { from = snap(ax.min(p.y0, p.x0), photo); to = from + 30; guess = true; } } else { from = Math.round(ax.min(p.y0, p.x0) / 15) * 15; to = from + 30; guess = true; }
      if (times) { const a = fitHalf(times.from, from, times.half); to = a + times.to - times.from; from = a; told = true; guess = false; } if (from < 0 || to > 1440) continue; const span = f ? f.y1 - f.y0 : 0; if (f && !told && span < 0.7 * p.high) continue;
      out.push({ from, to, title, told, guess: guess || early || p.conf < 45, field: f, row: p, x0: p.x0, x1: p.x1, high: p.high, last: p.y1, wide: p.x1 - p.x0 > 6 * p.high && Boolean(col), more: false });
    }
    return out.filter((e) => { const name = DULL.test(e.title) && out.find((x) => x !== e && x.from === e.from && !DULL.test(x.title)); if (name && !name.told) name.to = Math.max(name.to, e.to); return !name; });
  }
  /* A time without am or pm belongs where its field lies. */
  const fitHalf = (min, place, half) => (half ? min : [min, min + 720].filter((x) => x < 1440).sort((a, b) => Math.abs(a - place) - Math.abs(b - place))[0]);

  function rows(all, col) {
    const use = all.filter((p) => !col || ((p.x0 + p.x1) / 2 > col.from && (p.x0 + p.x1) / 2 < col.to)).sort((a, b) => (sameRow(a, b) ? a.x0 - b.x0 : a.y0 - b.y0)), marks = []; for (const p of use) { const r = range(p.raw), s = !r && start(p.raw); if (r) marks.push({ p, from: r.from, to: r.to, half: r.half, rest: tidy(r.text) }); else if (s) marks.push({ p, from: s.min, half: Boolean(s.half || s.min >= 780 || s.zero), rest: tidy(s.text) }); }
    marks.sort((a, b) => a.p.y0 - b.p.y0); const used = new Set(marks.map((m) => m.p)), out = [];
    /* A second time right under the first one is its end. */
    for (let i = 0; i < marks.length - 1; i++) { const a = marks[i], b = marks[i + 1]; if (!a.to && !b.to && !a.rest && !b.rest && Math.abs(a.p.x0 - b.p.x0) < 2 * a.p.high && b.p.y0 - a.p.y1 < 0.9 * a.p.high && b.p.y0 > a.p.y0 && b.from > a.from) { a.to = b.from; marks.splice(i + 1, 1); } else if (!a.to && !b.to && !a.rest && sameRow(a.p, b.p) && Math.abs(b.p.x0 - a.p.x1) < 5 * a.p.high && b.from > a.from) { a.rest = b.rest; a.half ||= b.half; a.to = b.from; marks.splice(i + 1, 1); } }
    marks.forEach((m, i) => {
      const next = marks.slice(i + 1).find((x) => x.p.y0 > m.p.y1), end = next ? next.p.y0 - 0.2 * m.p.high : m.p.y1 + 5 * m.p.high, close = use.filter((p) => !used.has(p) && p.y1 > m.p.y0 - 0.3 * m.p.high && (p.y0 + p.y1) / 2 < end), len = close.map((p) => ({ p, n: long(p.raw) })).find((x) => x.n), words = (p) => /\p{L}{2}/u.test(p.text) && !DULL.test(p.text) && !long(p.raw);
      let title = m.rest && /\p{L}{2}/u.test(m.rest) ? m.rest : "", { to } = m, at; const inner = title.match(/^(.*\S)?\s*\((\d[^)]*)\)$/); if (inner && long(inner[2])) { to ??= m.from + long(inner[2]); title = inner[1] || ""; } if (!title) { at = close.filter((p) => words(p) && p.x0 > m.p.x1 - 0.5 * m.p.high && p.y0 - m.p.y1 < 1.6 * m.p.high).sort((a, b) => a.y0 - b.y0)[0] || use.filter((p) => !used.has(p) && words(p) && p.y1 <= m.p.y0 + 0.3 * m.p.high && m.p.y0 - p.y1 < 1.3 * m.p.high && Math.abs(p.x0 - m.p.x0) < 3 * m.p.high).sort((a, b) => b.y0 - a.y0)[0] || close.find((p) => words(p)); if (at) { title = at.text; used.add(at); } }
      if (len) { to ??= m.from + len.n; used.add(len.p); } if (!title && !to) return; out.push({ from: m.from, to: Math.min(1440, to ?? m.from + 30), title, told: true, half: m.half, guess: to === undefined || (at ? at.conf < 45 : false) });
    });
    /* Without am and pm, the hours of a day only grow. */
    let was = 0; for (const x of out) { if (!x.half && x.from < 420 && x.from + 720 > was) { x.from += 720; x.to += 720; } was = x.from; } return out;
  }

  /* Big letters are read worse than middle-sized ones. By how much the picture should be drawn smaller, or 1. */
  const smaller = (lines) => { const high = mid(lines.flatMap((l) => l.words).filter((x) => x.conf > 50 && x.text.length > 2).map((x) => x.y1 - x.y0)); return high > 42 ? 28 / high : 1; };

  /* ---- All of it ---- */
  /* page: the lines of the reader. px: the picture in its colours. want: the day of the week that is asked for, 0 to 6. */
  function read(page, px, { today, want = null } = {}) {
    const all = pieces(page.lines), tilt = lean(page.lines), cols = columns(all), ax = px && scale(all, tilt), lens = all.filter((p) => long(p.raw)).length, day = cols && (cols.find((c) => c.day === want) || null);
    if (cols && want !== null && !day) return { meetings: [], days: cols.map((c) => c.day), dates: [], kind: "week", missing: true }; const list = ax && lens < 2 ? grid(all, px, ax, day) : rows(all, day), seen = new Set();
    const meetings = list.map(({ from, to, title, told, guess }) => ({ from, to, title: title.slice(0, 120).replace(/^[scovwxzu](?=\p{Ll}+\s)/u, (x) => x.toUpperCase()) /* these letters look the same small and big, and a name begins with a big one */, told: Boolean(told), guess: Boolean(guess), off: /^(?:cancel{1,2}ed|declined)\b/i.test(title) })).filter((x) => { const k = `${x.from}/${x.to}/${x.title.toLowerCase()}`; return !seen.has(k) && seen.add(k); }).sort((a, b) => a.from - b.from || a.to - b.to).slice(0, 40);
    return { meetings, days: cols ? cols.map((c) => c.day) : null, dates: cols ? [] : dates(all, today), kind: ax && lens < 2 ? "grid" : "list", photo: Math.abs(tilt) > 0.004 };
  }
  /* The same for words that were pasted, one line after the other. */
  const text = (words, opt) => read({ lines: String(words || "").split(/\r?\n/).slice(0, 400).map((line, i) => { let at = 0; const y0 = i * 16; return { y0, y1: y0 + 12, words: line.slice(0, 300).split(/(\s+)/).flatMap((x) => { const x0 = at; at += (/\t/.test(x) ? 4 : x.length) * 6; return x.trim() ? [{ text: x, conf: 95, x0, x1: at, y0, y1: y0 + 12 }] : []; }) }; }).filter((l) => l.words.length) }, null, opt);
  return { even, read, text, smaller, range, start, long, pieces };
})();
if (typeof module === "object") module.exports = SnapRead;
