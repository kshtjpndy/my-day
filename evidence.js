"use strict";
/* What proves a figure. A figure is never only a number: 50 minutes, 50% and 50 customers are three different things, so each is
   read with its unit, its direction and its size. The person's own words and every page that was found are kept apart, and a
   figure under the name of a source counts only if that very source says it. Nothing here is asked of Claude; it is counted. */

/* ---- Reading figures ---- */
const MONEY = { "₹": "₹", rs: "₹", inr: "₹", rupee: "₹", rupees: "₹", "$": "$", usd: "US$", dollar: "$", dollars: "$", a$: "A$", aud: "A$", us$: "US$", "€": "€", eur: "€", euro: "€", euros: "€", "£": "£", gbp: "£", pound: "£", pounds: "£", "¥": "¥", yen: "¥", jpy: "¥" };
const SCALES = { k: 1e3, thousand: 1e3, thousands: 1e3, m: 1e6, mn: 1e6, mio: 1e6, million: 1e6, millions: 1e6, bn: 1e9, b: 1e9, billion: 1e9, billions: 1e9, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7 };
const CLOCK = { s: 1, sec: 1, secs: 1, second: 1, seconds: 1, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, day: 86400, days: 86400, week: 604800, weeks: 604800 }, SPAN = { month: 1, months: 1, quarter: 3, quarters: 3, year: 12, years: 12 };
const COUNTED = /^(customers?|users?|people|persons?|patients?|clients?|employees|workers|staff|compan(y|ies)|firms?|banks?|shops?|stores?|depots?|branches|sites|hospitals?|schools?|countries|cities|orders|calls|complaints|errors|incidents|accidents|deaths|jobs|respondents|participants|students|households|vehicles|trucks)$/i;
const UP = /\b(rose|rise[sn]?|rising|increas\w*|grew|grow[ns]?|growing|growth|gain(s|ed)?|climb\w*|jump\w*|higher|more|up)\b/i, DOWN = /\b(fell|falls?|fallen|falling|decreas\w*|declin\w*|dropp?(s|ed|ing)?|reduc\w*|shrank|shrinks?|cuts?|lower(s|ed)?|less|fewer|down)\b/i;
/* What is counted, in groups: customers and clients are the same people, complaints are not. */
const GROUPS = [["customer", "client", "buyer", "consumer", "subscriber", "user"], ["employee", "worker", "staff", "colleague"], ["executive", "leader", "manager", "director"], ["company", "firm", "bank", "business", "employer"], ["shop", "store", "branch", "site", "depot"], ["respondent", "participant"], ["person", "people"], ["patient"], ["hospital"], ["school"], ["student"], ["household"], ["country"], ["city"], ["order", "sale", "purchase"], ["call"], ["complaint"], ["error", "defect"], ["incident", "accident"], ["death"], ["job", "role"], ["vehicle", "truck"], ["revenue", "income"], ["cost", "spending"], ["profit", "margin"], ["project"], ["team"]], WHO = new Set(["respondent", "person"]);
const singular = (x) => x.toLowerCase().replace(/ies$/, "y").replace(/(ch|sh|ss)es$/, "$1").replace(/([^s])s$/, "$1"), groupOf = (word) => GROUPS.find((list) => list.includes(singular(word)))?.[0] || "", groupsIn = (words) => [...new Set(String(words).split(/[^\p{L}]+/u).map(groupOf).filter(Boolean))];
/* Said about a figure in its own sentence: how often ("per month"), whether it is only meant to come true, and for which year. */
const PER = /\b(?:per|an?|each|every)\s+(hour|day|week|month|quarter|year)\b(?!\s+(?:ago|earlier|later|before|after))|\b(hourly|daily|weekly|monthly|quarterly|yearly|annual)(?:ly)?\b/i, OFTEN = { hourly: "hour", daily: "day", weekly: "week", monthly: "month", quarterly: "quarter", yearly: "year", annual: "year" }, perIn = (text) => { const m = text.match(PER); return m ? (m[1] || OFTEN[m[2].toLowerCase()]).toLowerCase() : ""; };
const MEANT = /\b(targets?|goals?|aim(s|ed|ing)?|plan(s|ned|ning)? (to|for)|planned|expect\w*|forecast\w*|project(ed|ion|ions)|predict\w*|should|will|would|could|might|may be|hope[sd]?|budget\w*|estimat\w*|by (19|20)\d\d)\b/i, YEARS = /\b(?:19|20)\d\d\b/g;
const amount = (raw) => { const text = raw.replace(/[ \u00a0\u202f']/g, ""); if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) || /^\d{1,2}(,\d{2})+,\d{3}(\.\d+)?$/.test(text)) return Number(text.replace(/,/g, "")); if (/^\d{1,3}(\.\d{3}){2,}(,\d+)?$/.test(text)) return Number(text.replace(/\./g, "").replace(",", ".")); return Number(text.replace(",", ".")); };
/* Every figure in a text, with what the words around it say about it.
   kind: "%" share, "pp" percentage points, "money", "time" (in seconds), "span" (in months), "x" times, "n" things that are counted, "" not said. */
function allFigures(raw) {
  const text = String(raw).replace(/\b([01]?\d|2[0-3])(:[0-5]\d\b| ?o['’]clock\b)/gi, (x) => " ".repeat(x.length)), out = []; // a time of day is no figure to check
  for (const m of text.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const at = m.index, end = at + m[0].length, before = text.slice(Math.max(0, at - 60), at), row = text.slice(end, end + 60).split(/[\n;:()"]|[.,](?=\s|$)/)[0], value = amount(m[0]); if (!Number.isFinite(value)) continue;
    let rest = row.replace(/^[\s\u00a0-]+/, ""), scale = 1, kind = "", cur = "", noun = "", soft = false; const stuck = row[0] && /\S/.test(row[0]);
    const next = () => rest.match(/^(us\$|a\$|[₹$€£¥%]|\p{L}+)\s*/iu), take = (found) => { rest = rest.slice(found[0].length).replace(/^-/, ""); };
    const front = before.match(/(us\$|a\$|[₹$€£¥]|\b(?:rs|inr|usd|aud|eur|gbp|jpy)\b\.?)\s*[-−–+]?\s*$/i); if (front) { kind = "money"; cur = MONEY[front[1].toLowerCase().replace(".", "")]; }
    let word = next(), key = word?.[1].toLowerCase();
    if (word && Object.hasOwn(SCALES, key) && !(["m", "b", "k"].includes(key) && !stuck && !cur)) { if (key === "m" && !cur && word[1] === "m") soft = true; else scale = SCALES[key]; take(word); word = next(); key = word?.[1].toLowerCase(); if (word && Object.hasOwn(SCALES, key) && key.length > 2) { scale *= SCALES[key]; take(word); word = next(); key = word?.[1].toLowerCase(); } } // "5 lakh crore"
    if (word && !kind) {
      const share = rest.match(/^(%|percent(?:age)?\b|per\s?cent(?:age)?\b|pct\b|prozent\b|por ciento\b|pour cent\b|procent\b|प्रतिशत)\s*-?\s*(points?\b|pts?\b)?/i);
      if (share) kind = share[2] ? "pp" : "%"; else if (/^(pp|ppt)$/.test(key)) kind = "pp"; else if (Object.hasOwn(MONEY, key)) { kind = "money"; cur = MONEY[key]; }
      else if (key === "x" || /^(times|fold)$/.test(key)) kind = "x"; else if (Object.hasOwn(CLOCK, key) && !(key === "s" && !stuck)) { kind = "time"; scale *= CLOCK[key]; } else if (Object.hasOwn(SPAN, key)) { kind = "span"; scale *= SPAN[key]; }
      else { const words = rest.split(/\s+/), second = (words[1] || "").toLowerCase().replace(/[^\p{L}]/gu, ""); if (/^(to|and|or|bis|of|in|from|by|per|a|an|the|until|since|with|for|at|on|is|was|are|were|than|then|so|but|that|who|which|when|if|before|after|afterwards|now|today|later|earlier|already|only|instead)$/.test(key)) { /* says nothing about what is counted */ } else if (Object.hasOwn(CLOCK, second) && second.length > 2) { kind = "time"; scale *= CLOCK[second]; } else if (Object.hasOwn(SPAN, second)) { kind = "span"; scale *= SPAN[second]; } else { kind = "n"; noun = words.map((x) => x.replace(/[^\p{L}]/gu, "")).filter(Boolean).slice(0, 2).join(" "); } }
    }
    // The direction: a sign that belongs to the figure, or a word right beside it
    let sign = 0; const mark = before.match(/(^|[\s(\[:=₹$€£¥])([-−–+])\s?(?:[₹$€£¥]\s*)?$/); if (mark && !(mark[2] !== "+" && /[-−–]\s$/.test(before))) sign = mark[2] === "+" ? 1 : -1;
    else if (["%", "pp", "x"].includes(kind) || /\bby\s*(about|around|nearly|almost|over|some)?\s*[₹$€£¥]?$/i.test(before)) { const near = before.split(/[.,;:\n]/).at(-1).split(/\s+/).slice(-6).join(" ").replace(/\b(more|less|fewer|higher|lower) than\b|\bup to\b|\bno (more|less)\b/gi, ""), after = rest.replace(/^(%|percent\w*|per\s?cent|points?|pp)\s*(points?)?\s*/i, "").split(/\s+/).slice(0, 2).join(" "); const said = /^(more|less|fewer|higher|lower|up|down|increase|decrease|rise|drop|fall|reduction|growth|decline|cut|gain)\b/i.exec(after)?.[0] || near.match(new RegExp(`(${UP.source}|${DOWN.source})(?!.*(${UP.source}|${DOWN.source}))`, "i"))?.[0] || ""; sign = said ? (DOWN.test(said) ? -1 : UP.test(said) ? 1 : 0) : 0; }
    out.push({ shown: m[0], value, scaled: value * scale, scale, kind, cur, noun, sign, ...(soft && { soft }), at, end, gap: row });
  }
  // What its own sentence says beside it
  const ends = [...text.matchAll(/[.!?](?=\s)|[\n;|]/g)].map((m) => m.index); for (const f of out) { const from = (ends.findLast((x) => x < f.at) ?? -1) + 1, to = ends.find((x) => x >= f.end) ?? text.length; f.line = text.slice(from, to).trim(); f.per = perIn(f.gap.split(/\s+/).slice(0, 7).join(" ")) || perIn(text.slice(from, f.at).split(/[,:]/).at(-1).split(/\s+/).slice(-4).join(" ")); f.meant = MEANT.test(f.line); if (/^>> /.test(f.line)) f.asked = true; f.years = (f.line.match(YEARS) || []).filter((x) => x !== f.shown); if (f.kind === "%") f.of = groupsIn(f.gap.match(/^[^\d]*?\bof\s+(.*)$/i)?.[1].split(/\s+/).slice(0, 4).join(" ") || ""); }
  // "4 to 27 percent", "4-27%", "from 9 to 5 minutes": the first one has the unit of the second
  for (let i = out.length - 2; i >= 0; i--) { const [a, b] = [out[i], out[i + 1]], between = text.slice(a.end, b.at); if (!a.kind && b.kind && b.kind !== "n" && /^\s*(-|–|−|to|and|or|bis|a|à)\s*[₹$€£¥]?$/i.test(between)) Object.assign(a, { kind: b.kind, cur: b.cur, scale: b.scale, scaled: a.value * b.scale }); }
  return out;
}
/* Which figures need a proof. Small numbers that only count what stands on the slide, such as "3 ways", do not. */
const needsProof = (f) => f.value > 12 || !Number.isInteger(f.value) || f.scale === 1e3 || f.scale > 5e5 || ["%", "pp", "money", "x"].includes(f.kind) || (f.kind === "n" && f.noun.split(" ").some((x) => COUNTED.test(x)));
const figures = (raw) => allFigures(raw).filter(needsProof);
const withoutLinks = (text) => String(text || "").replace(/https:\/\/\S+/g, ""); // the numbers in an address are no figures
const near = (a, b) => Math.abs(a - b) <= Math.max(1e-9, Math.abs(a) * 1e-9);
/* Is it the same amount of the same thing? 0: no. 2: yes. 1: the number is there, but the claim says more about it than its proof, or something else:
   another people, another period, a unit nobody gave, a plan told as a result. A claim may say less than its proof, never more.
   60 minutes are 1 hour, 5 lakh are 500,000. a is the claim, b is what is known. */
function likeness(a, b) {
  if (a.sign && b.sign && a.sign !== b.sign) return 0; const plainOne = (x) => (x.kind === "" ? [x.value, x.scaled] : x.soft ? [x.value, x.value * 1e6] : [x.scaled]), size = (x, y) => plainOne(x).some((p) => plainOne(y).some((q) => near(p, q)));
  if (b.free) return size(a, b) || near(a.value, b.value) ? 2 : 0; // a number the app itself knows, such as the length of the talk
  if (a.per && b.per && a.per !== b.per) return 0; let sure = 2; const doubt = (when) => { if (when) sure = 1; };
  if (!a.kind) { if (!size(a, b) && !near(a.value, b.value)) return 0; }
  else if (!b.kind) { if (!size(b, a) && !near(a.value, b.value)) return 0; const line = b.mates || []; doubt((a.kind !== "n" && !line.some((x) => x.kind === a.kind && (!a.cur || x.cur === a.cur))) || (["money", "n"].includes(a.kind) && !size(a, b) && !line.some((x) => x.scale === a.scale))); }
  else { if (a.kind !== b.kind || !size(a, b)) return 0; if (a.kind === "money" && a.cur !== b.cur) { if (a.cur !== "$" && !(b.cur === "$" && a.cur.endsWith("$"))) return 0; if (a.cur === "$" && !b.cur.endsWith("$")) return 0; doubt(a.cur !== "$"); } }
  const apart = (x = [], y = []) => x.length > 0 && y.length > 0 && !x.some((z) => y.includes(z)); if (a.kind === "n" && b.kind === "n") doubt(apart(groupsIn(a.noun), groupsIn(b.noun))); if (a.kind === "%" && b.kind === "%") doubt(apart(a.of, b.of));
  doubt(a.per && !b.per && !perIn(b.line || "")); doubt(b.meant && a.meant === false); doubt(b.asked); doubt(apart(a.years, b.years)); return sure;
}
const sameFigure = (a, b) => likeness(a, b) > 0;
/* A collection of figures one may use. A bare number is asked for without a unit. */
function knownList(list = []) {
  const typed = (x) => (typeof x === "number" ? { shown: String(x), value: x, scaled: x, scale: 1, kind: "", cur: "", noun: "", sign: 0, free: true } : x), all = [...list].map(typed);
  const best = (x) => { const one = typed(x); let how = 0, fig = null; for (const y of all) { const now = likeness(one, y); if (now > how) { how = now; fig = y; if (how === 2) break; } } return { how, fig }; };
  return { all, best, has: (x) => { const one = typed(x); return all.some((y) => sameFigure(one, y)); }, add(x) { all.push(typed(x)); return this; }, plus: (more) => knownList([...all, ...[...more].map(typed)]), [Symbol.iterator]: () => all[Symbol.iterator]() };
}
const knownFigures = (text) => { const all = allFigures(text), lines = new Map(); for (const f of all) lines.set(f.line, [...(lines.get(f.line) || []), f]); for (const f of all) if (!f.kind) f.mates = lines.get(f.line).filter((x) => x !== f); return knownList(all); };
/* What a chart measures, read from its unit: "hours", "% of customers", "₹ lakh". Two readings are no reading. */
function kindOfUnit(unit) {
  const text = String(unit || ""); if (!text || /\bper\b|\/|\ba (day|week|month|year)\b/i.test(text)) return null; const seen = [];
  if (/%|\bper ?cent/i.test(text)) seen.push({ kind: "%" }); const money = text.match(/[₹$€£¥]|\b(rupees?|dollars?|euros?|inr|usd|aud|gbp)\b/i); if (money) seen.push({ kind: "money", cur: MONEY[money[0].toLowerCase()] });
  const words = text.toLowerCase().split(/[^\p{L}]+/u), clock = words.find((x) => x.length > 2 && Object.hasOwn(CLOCK, x)), span = words.find((x) => Object.hasOwn(SPAN, x)), scale = words.find((x) => x.length > 2 && Object.hasOwn(SCALES, x)); if (clock) seen.push({ kind: "time", scale: CLOCK[clock] }); if (span) seen.push({ kind: "span", scale: SPAN[span] });
  if (seen.length > 1) return null; return { kind: "", cur: "", ...seen[0], scale: (seen[0]?.scale || 1) * (scale ? SCALES[scale] : 1), ...(scale && !seen.length && { sized: true }) };
}

/* ---- Worked out ---- */
/* A figure may be worked out from known ones, such as "240 x 25 / 60 = 100", if the sum is shown and right. */
const DAILY = new Set([2, 4, 5, 7, 8, 10, 12, 20, 22, 24, 30, 40, 48, 52, 60, 100, 365]); // hours, days, weeks and shares anyone knows
function workedOut(sum, known) {
  const [left, right, extra] = String(sum || "").replace(/,(?=\d{3})/g, "").split("="), parts = (left || "").replace(/[x×]/gi, "*").replace(/÷/g, "/").match(/\d+(?:\.\d+)?|[*/+-]/g) || [], result = Number(right?.match(/\d+(?:\.\d+)?/)?.[0]);
  if (extra !== undefined || parts.length < 3 || parts.length > 9 || parts.length % 2 === 0 || !Number.isFinite(result) || !parts.every((x, i) => (i % 2 ? /[*/+-]/.test(x) : /\d/.test(x)))) return null;
  const given = parts.filter((_, i) => i % 2 === 0).map(Number); if (!given.some((x) => known.has(x)) || !given.every((x) => known.has(x) || DAILY.has(x))) return null;
  // "50 customers x 365" is a year's total only if the 50 come each day: a number that nobody gave multiplies only what is told as a rate or a time
  const freely = parts.some((x, i) => i % 2 === 0 && Number(x) !== 100 && !known.has(Number(x)) && (parts[i - 1] === "*" || parts[i + 1] === "*")), rate = () => { const all = known.all || [...known]; return given.some((x) => all.some((y) => typeof y === "object" && (y.per || ["time", "span"].includes(y.kind)) && near(y.value, x))); }; if (freely && !rate()) return null;
  const terms = [[1, given[0]]]; for (let i = 1; i < parts.length; i += 2) { const next = Number(parts[i + 1]), last = terms.at(-1); if (parts[i] === "*") last[1] *= next; else if (parts[i] === "/") last[1] /= next; else terms.push([parts[i] === "+" ? 1 : -1, next]); }
  const exact = terms.reduce((all, [way, x]) => all + way * x, 0); return Number.isFinite(exact) && Math.abs(exact - result) <= Math.max(0.051, Math.abs(exact) * 0.03) ? result : null;
}

/* ---- The figures on a slide ---- */
/* Each with the words it stands in, so that the person can see which one is meant. */
function figuresOn(slide) {
  const all = kindOfUnit(slide.unit), out = [], add = (list, words) => list.forEach((f) => out.push({ ...f, words })), label = (way) => { let spot = slide; for (const key of way.slice(0, -1)) spot = spot?.[key]; return spot?.label || spot?.name || (way[0] === "values" ? slide.labels?.[way[1]] : way[0] === "number" ? slide.label : "") || ""; };
  const sides = slide.kind === "scatter" ? { first: kindOfUnit(slide.across), second: kindOfUnit(slide.up) } : {};
  for (const { way, value } of leavesOf(slide)) {
    const unit = sides[way.at(-1)] || all;
    if (["from", "sum"].includes(way[0]) || (way.length > 1 && PLACES.has(way.at(-1)))) continue;
    if (typeof value === "number") { if (slide.kind === "exercise" || ["minutes", "of"].includes(way[0]) && value <= 12) continue; const size = Math.abs(value), f = { shown: String(size), value: size, scale: unit?.scale || 1, scaled: size * (unit?.scale || 1), kind: unit?.kind || "", cur: unit?.cur || "", noun: "", sign: value < 0 ? -1 : 0 }; add([f], [label(way), value, slide.kind === "scatter" ? slide[way.at(-1) === "first" ? "across" : "up"] : slide.unit].filter((x) => x !== "" && x !== undefined).join(" ")); continue; }
    const list = allFigures(value), after = label(way), counts = (f) => needsProof(f) || (["time", "span"].includes(f.kind) && !["exercise", "agenda", "roadmap"].includes(slide.kind)); // how long something takes is a claim, however short // a big number says what it is only in the words below it
    if (after && list.length === 1 && !list[0].kind && /^[\d.,\s+−–-]+$/.test(value)) { const whole = allFigures(`${value} ${after}`)[0]; add([whole].filter((f) => f && needsProof(f)), `${value} ${after}`); } else add(list.filter(counts), value);
  }
  add(figures(slide.notes || ""), slide.notes || ""); return out;
}
/* The figures that stand in none of the known ones. */
function strange(slide, known) {
  const list = known.plus ? known : knownList(known), extra = workedOut(slide.sum, list), all = extra === null ? list : list.plus([extra]);
  return [...new Set(figuresOn(slide).filter((f) => !all.has(f)).map((f) => f.shown))].slice(0, 12);
}

/* ---- Where it comes from ---- */
/* What the person told: their words, their moment and their notes. What Claude wrote, such as the title, proves nothing. */
/* Only what they wrote themselves. Days, marks and other numbers that the app keeps beside it would otherwise "prove" any claim with the same number. */
const wordsOfRecord = (record, fields) => fields.map((key) => record?.[key]).filter((x) => typeof x === "string" && x).join(". ");
const ownRecords = () => [...FIELDS.map(([key]) => data.about?.[key]), ...(data.about?.extra || []).map((x) => x.a), ...data.wins.slice(0, 25).map((x) => x.text), ...["milestones", "evidence", "handovers"].flatMap((name) => data[name].slice(0, 25).map((r) => wordsOfRecord(r, RECORDS[name].fields.filter(([key, , kind]) => !["skill", "event", "day"].includes(kind) && typeof kind !== "object").map(([key]) => key))))].filter((x) => typeof x === "string" && x);
/* The prompt says what to talk about. It proves nothing: what Claude wrote in it is left out here, and a figure that stands only in a wish of theirs counts as not proven yet. */
const factsFor = (d) => [theirFacts(d.facts), wordsOfRecord(data.moments.find((m) => m.id === d.moment), ["what", "who", "want", "care"]), ...ownRecords()].filter(Boolean).join("\n");
const LOOSE = "NOT CONFIRMED"; // finds whose page the search never opened: shown to the person, never used
const provenOnly = (found) => String(found || "").split(`\n${LOOSE}`)[0].replace(new RegExp(`^${LOOSE}[\\s\\S]*`), "");
/* A search in a chat brings plain text, one fact to a line. Everything else has headings and rows. */
const isFree = (found) => !/^(WHAT IT IS|FACTS|REAL CASES|STILL OPEN|- )/m.test(String(found || ""));
/* Each find as one piece of evidence: what it says, who says it, on which page. */
const foundRows = (found) => { let part = "", loose = false; const free = isFree(found); return String(found || "").split("\n").flatMap((row) => { if (free) return row.trim() ? [{ id: `e${fingerprint(row)}`, text: withoutLinks(row).trim(), source: "", maker: false, url: row.match(/https:\/\/[^\s)\]>"']+/)?.[0] || "", loose: false }] : []; if (row === LOOSE) loose = true; if (!row.startsWith("- ")) { part = row.split(":")[0]; return []; } if (part === "STILL OPEN") return []; const url = row.match(/https:\/\/[^\s)\]>"']+/)?.[0] || "", end = row.replace(url, "").match(/\(((?:[^()]|\([^()]*\))*)\)\s*$/), bits = (end?.[1] || "").split(";").map((x) => x.trim()).filter(Boolean); return [{ id: `e${fingerprint(row)}`, text: withoutLinks(end ? row.slice(2, row.lastIndexOf(end[0].slice(0, 12))) : row.slice(2)).trim(), source: bits[0] && bits[0] !== "the maker's own claim" ? bits[0] : "", maker: bits.includes("the maker's own claim"), url, loose }]; }); };
const proofs = new Map(); // the last few talks, so that the same text isn't read again for every slide
function evidenceOf(d) {
  const own = factsFor(d), key = `${own}\u0000${d.found || ""}`, old = proofs.get(key); if (old) return old;
  const rows = foundRows(d.found).map((row) => ({ ...row, known: knownFigures(row.text) })), made = { text: own, own: knownFigures(own), rows, all: knownList(rows.filter((x) => !x.loose).flatMap((x) => x.known.all)) };
  if (proofs.size > 12) proofs.delete(proofs.keys().next().value); proofs.set(key, made); return made;
}
const sourceNames = (slide) => (slide.from || "").split(/;\s+/).map((x) => x.trim()).filter(Boolean);
/* The names of sources that stand neither in what was found nor in what the person told. */
const wordsOfName = (name) => name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1 && !COMMON.test(x));
function saysItself(name, text) { const words = wordsOfName(name), has = new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u)); return words.length > 0 && words.filter((x) => has.has(x)).length / words.length >= 0.6; }
/* Everything a slide claims, looked up anew each time. seen: said by the source that is named. odd: said by nobody, or only by another one.
   stray: a named source nobody found. The saved list "check" only remembers which public figures the person hasn't looked at yet. */
function checkOf(d, slide) {
  if (slide.at < -1 || slide.kind === "sources" || slide.kind === "agenda") return { seen: [], odd: [], unsure: [], imagined: [], stray: [], cross: [], rows: [] };
  const proof = evidenceOf(d), names = sourceNames(slide), rowsOf = (name) => rowsFor(name, d.found).map((row) => proof.rows.find((x) => x.id === `e${fingerprint(row)}`)).filter(Boolean), named = names.map((name) => ({ name, rows: rowsOf(name), own: saysItself(name, proof.text) })), cover = slide.kind === "title";
  const usable = cover ? proof.rows.filter((x) => !x.loose) : [...new Set(named.flatMap((x) => x.rows))].filter((x) => !x.loose), extra = workedOut(slide.sum, proof.own.plus(usable.flatMap((x) => x.known.all))), own = extra === null ? proof.own : proof.own.plus([extra]), found = [];
  const madeUp = slide.invented && !slide.from && (d.slides || []).some((x) => x.kind === "exercise"), hoped = madeUp || MEANT.test(leavesOf(slide).map((x) => x.value).join(" ")); // a made-up case to practise on, marked as one on the slide
  for (const f of figuresOn(slide)) {
    if (hoped) f.meant = true; const mine = own.best(f), rows = usable.map((row) => ({ row, ...row.known.best(f) })), row = rows.find((x) => x.how === 2), half = mine.how === 1 ? mine : rows.find((x) => x.how === 1), all = proof.all.best(f), year = f.kind !== "%" && !f.cur && Number.isInteger(f.value) && f.value >= 1800 && f.value <= 2100;
    const by = mine.how === 2 ? (mine.fig.free ? "sum" : "own") : row ? "source" : year && all.how ? "year" : all.how === 2 ? "other" : half ? "unsure" : all.how ? "other" : "none"; if (madeUp && by !== "own" && !OURS.test(String(f.words))) { found.push({ ...f, by: "imagined" }); continue; }
    found.push({ ...f, by, row: (row || (by === "unsure" && half.row ? half : null))?.row, ...(by === "unsure" && { told: string(half.fig.line, 160) }) });
  }
  const pick = (...by) => [...new Set(found.filter((f) => by.includes(f.by)).map((f) => f.shown))].slice(0, 12);
  return { seen: pick("source"), odd: pick("none", "other"), unsure: pick("unsure"), imagined: pick("imagined"), cross: pick("other"), stray: slide.invented || cover ? [] : named.filter((x) => !x.own && !x.rows.some((row) => !row.loose)).map((x) => x.name), rows: usable, found };
}
/* Everything that isn't proven as it stands. Whatever Claude writes anew may not add to it. */
const notProven = (check) => [...check.odd, ...(check.unsure || [])], newlyOpen = (after, before) => { const was = notProven(before); return notProven(after).filter((x) => !was.includes(x)); };
const OURS = /\b(we|our|ours|us)\b/i; // an imagined case speaks of others: what "we" reached is a claim, whatever it is marked as
/* What a doubtful figure is measured against, in words. */
const doubtsOf = (check) => [...new Map((check.found || []).filter((f) => f.by === "unsure").map((f) => [f.shown, f])).values()].slice(0, 6);
/* The fields of the talk itself, as slides are read: the cover, and the answers to the questions that may come. */
const coverOfTalk = (d) => ({ kind: "title", title: d.title, text: d.sub || "", notes: d.hello || "" });
const askedOdd = (d) => { const proof = evidenceOf(d); return [...new Set((d.asked || []).flatMap((x) => figures(x.a)).filter((f) => !proof.own.has(f) && !proof.all.has(f)).map((f) => f.shown))]; };
/* A figure or source the person stands for: it needs the words where it comes from, and then it is part of what they told. */
const withProof = (d, text) => `${string(d.facts, 12000).slice(0, 11600 - text.length)}\n${text}`.trim();
/* What still needs a proof on one slide, and the way to give it: whoever says "this is right" also says where it comes from. */
function proofBox(d, slide) {
  const cover = slide.at < 0, sure = checkOf(d, cover ? coverOfTalk(d) : slide), { seen, odd, unsure, cross, stray, found = [] } = sure, open = cover ? [] : (slide.check || []).filter((x) => seen.includes(x)), alone = odd.filter((x) => !cross.includes(x)); if (!open.length && !odd.length && !unsure.length && !stray.length) return [];
  const box = el("div", "card"); box.id = "slide-proof"; if (open.length) box.append(el("p", "", t("Public figures, from {source}: {list}. Open the source once before anyone sees this.", { source: slide.from, list: open.join(", ") })), line(press(t("I checked them"), () => changeSlide(d, slide.at, { ...slideOnly(slide), check: [] }))));
  if (alone.length) box.append(el("p", "", t("I find no proof for: {list}. It stands neither in your words nor in the source on this slide.", { list: alone.join(", ") }))); if (cross.length) box.append(el("p", "", t("The source on this slide doesn't say this, another one does: {list}", { list: cross.join(", ") }))); if (stray.length) box.append(el("p", "", t("I can't find this source in your words or in what I found: {list}", { list: stray.join("; ") })));
  doubtsOf(sure).forEach((x) => box.append(el("p", "", t("{n} stands in the facts, but the slide says more or something else with it. The facts say: “{told}”", { n: x.shown, told: x.told }))));
  if (!odd.length && !unsure.length && !stray.length) return [box]; const form = box.appendChild(el("form", "wish")), label = form.appendChild(el("label", "", t("If it is right: where does it come from?"))), input = label.appendChild(el("input")); input.id = "proof-from"; input.maxLength = 200; input.placeholder = t("For example: our weekly report, May"); form.append(line(el("button", "", t("Keep it with this proof"))));
  form.onsubmit = (event) => { event.preventDefault(); const from = string(input.value, 200); if (!from) return input.focus(); const words = [...new Set(found.filter((f) => ["none", "other", "unsure"].includes(f.by)).map((f) => string(String(f.words), 240)))]; changeDeck(d, { facts: withProof(d, `What they stand for themselves, from ${from}: ${[...words, ...stray].join(" | ")}`) }).then((ok) => ok && toast(t("Saved"))); };
  return [box];
}
/* The whole ledger: every figure of the talk, on which slide it stands and who says it. */
const PROOF_NAMES = { own: w("your words"), sum: w("worked out from your figures"), source: w("the source on the slide"), year: w("the sources"), other: w("another source than the one on the slide"), unsure: w("the number stands there, but with another meaning"), imagined: w("imagined, to practise on"), none: w("nobody: not in your words and not in what I found") };
function ledgerOf(d, short = false) {
  return slidesOf(d, short).flatMap((slide, i) => { const seen = new Set(); return (checkOf(d, slide.at === -1 ? coverOfTalk(d) : slide).found || []).filter((f) => !seen.has(f.shown + f.by) && seen.add(f.shown + f.by)).map((f) => ({ slide: i + 1, shown: f.shown, words: string(String(f.words), 90), by: f.by, told: f.told, invented: Boolean(slide.invented), row: f.row })); });
}

function ledgerBox(d) {
  const all = ledgerOf(d, stage.short), box = el("details"), list = el("ul", "found"); box.id = "deck-ledger"; box.append(el("summary", "", t("Where each figure comes from")));
  all.forEach((x) => { const item = list.appendChild(el("li", ["none", "other", "unsure"].includes(x.by) ? "is-look" : "")), p = el("p", "soft", `${t("Slide {n}", { n: x.slide })}. ${x.invented ? t("Imagined example") : t(PROOF_NAMES[x.by])}${x.row ? `: ${[x.row.source || t("source not named"), x.row.maker && t("told by the maker")].filter(Boolean).join(", ")}` : ""}${x.told ? `: “${x.told}”` : ""}`); item.append(el("b", "", x.shown), ` ${x.words === x.shown ? "" : x.words}`, p); if (x.row?.url) { const a = el("a", "", hostOf(x.row.url)); a.href = x.row.url; a.target = "_blank"; a.rel = "noopener noreferrer"; p.append(" ", a); } });
  box.append(all.length ? list : el("p", "", t("There are no figures on these slides that need a proof."))); box.open = stage.ledger === true; box.ontoggle = () => { stage.ledger = box.open; }; return box;
}

/* ---- Alike or opposite ---- */
/* Two claims in nearly the same words can say the opposite: "saves time" and "does not save time". */
const NOT = /\b(not|no|never|none|without|cannot|can't|don't|doesn't|didn't|isn't|aren't|won't|nicht|kein\w*|nie|ohne|pas|jamais|sans|nunca|sin|não|sem|नहीं)\b/gi;
const stanceOf = (text) => { const up = (String(text).match(new RegExp(UP.source, "gi")) || []).length, down = (String(text).match(new RegExp(DOWN.source, "gi")) || []).length; return `${(String(text).match(NOT) || []).length % 2}${up > down ? "+" : down > up ? "-" : ""}`; };
const against = (a, b) => { const [x, y] = [stanceOf(a), stanceOf(b)]; return x[0] !== y[0] || (x.length > 1 && y.length > 1 && x[1] !== y[1]); };
