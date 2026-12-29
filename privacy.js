"use strict";
/* What may leave for a web search. Everything the person writes is private; only the words they see and send off are public.
   Every search of the app goes through askWeb(), the last door: what looks like a code name, a key, an address, a private figure
   or a name from their own words stops here, whichever part of the app asked, first time or again. */
const HARMLESS = /^(management|manager|managers|plan|plans|planning|planner|office|officer|team|teams|work|online|based|board|status|scope|zero|risk|risks|leader|leaders|leadership|professional|software|tools?|life|cycle|methods?|success|failure)$/i;
/* Things that never belong in a search, wherever they stand. */
function innerWords(text) {
  const raw = String(text), out = [], add = (kind, list) => list.forEach((what) => out.push({ kind, what }));
  add("address", raw.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []);
  add("key", raw.match(/\b(?:sk|pk|rk|ghp|gho|glpat|xox[abps])[-_][\w-]{8,}|\b(?:AKIA|AIza|eyJ)[\w-]{12,}|\b(?=[\w-]*\d)(?=[\w-]*[a-z])(?=[\w-]*[A-Z])[\w-]{28,}\b/g) || []);
  add("number", (raw.match(/(?:\+|\b00)\d[\d ()-]{8,}\d/g) || []));
  add("code", raw.match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g) || []);
  add("project", [...raw.matchAll(/\b(?:project|codename|code name|operation|initiative|programme)\s+["“]?([A-Z][\p{L}\d-]*)/giu)].filter((m) => /^[A-Z]/.test(m[1]) && !HARMLESS.test(m[1])).map((m) => m[0].trim()));
  return out;
}
let countryNames = null;
const isCountry = (name) => { countryNames ||= new Set((() => { try { const names = new Intl.DisplayNames(["en"], { type: "region" }), out = []; for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const code = String.fromCharCode(a, b); try { const x = names.of(code); if (x && x !== code) out.push(x.toLowerCase()); } catch { /* no such country */ } } return out; } catch { return []; } })()); return countryNames.has(name.toLowerCase()); };
const OPEN_NAMES = /^(I|The|A|An|We|They|He|She|It|This|That|In|On|At|If|When|Our|My|Source|Topic|Facts?|Time|Who|What|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|English|Excel|PowerPoint|Word|Teams|Europe|Asia|Africa|America|AI|IT|HR|EU|UN|UK|US|USA|KPI|KPIs|ROI|CEO|CFO|CTO|CIO|COO|GDPR|API|APIs|B2B|B2C|Q[1-4]|H[12])$/;
/* Names in their own words: people, employers, customers, products. Several capitals in a row, or one in the middle of a sentence. */
function namesIn(text) {
  const raw = String(text), found = new Set(), all = raw.match(/\p{L}{2,}/gu) || [], many = all.filter((x) => /^\p{Lu}/u.test(x)).length > all.length * 0.3; // where nouns have capitals, one capital says nothing
  for (const m of raw.matchAll(/\p{Lu}[\p{L}\d&'-]*(?:[ ]+\p{Lu}[\p{L}\d&'-]*)*/gu)) {
    const words = m[0].split(/ +/), start = m.index === 0 || /[.!?:\n"“(•-]\s*$/.test(raw.slice(Math.max(0, m.index - 3), m.index)); while (words.length && (OPEN_NAMES.test(words[0]) || (start && words.length === 1))) words.shift();
    const name = words.join(" "); if (name.length < 3 || isCountry(name) || (words.length === 1 && (many || OPEN_NAMES.test(name)))) continue; found.add(name);
  }
  for (const m of raw.matchAll(/\b[A-Z]{1,5}-?\d{2,}\b/g)) found.add(m[0]); // numbers of files, levels and tickets
  return [...found];
}
/* Why a text may not go out: an empty list means it may. own: what they told and what stays here; open: the words they agreed to send. */
function leaks(text, own = "", open = "") {
  const out = innerWords(text).filter((x) => !(x.kind === "project" && maker.allowed?.includes(x.what))), said = ` ${bare(String(text))} `, free = ` ${bare(String(open))} `;
  if (own) {
    const secret = knownFigures(own), known = knownFigures(open); for (const f of figures(text)) if (secret.has(f) && !known.has(f) && !(f.value >= 1900 && f.value <= 2100)) out.push({ kind: "figure", what: f.shown });
    for (const name of namesIn(own)) { const one = ` ${bare(name)} `; if (one.trim().length > 1 && said.includes(one) && !free.includes(one)) out.push({ kind: "name", what: name }); }
  }
  const me = string(data.about?.name, 60); if (me.length > 2 && said.includes(` ${bare(me)} `)) out.push({ kind: "name", what: me });
  return out;
}
/* The last door. say: the words of this search that didn't come from the app itself. */
async function askWeb(prompt, { say = "", own = "", open = "", ...how } = {}) {
  const held = [...innerWords(prompt).filter((x) => !(x.kind === "project" && maker.allowed?.includes(x.what))), ...leaks(say, own, open)]; if (held.length) throw { code: "private", what: [...new Set(held.map((x) => x.what))] };
  return patient(() => watched((signal, sign) => sample(prompt, { ...how, signal, webSearch: true, cache: false, onText: (x) => { sign(x?.text); how.onText?.(x); } }), how.signal, true), how.signal);
}
/* The questions that may be searched for. What is held back is kept in a list, so that the person can see it. */
const heldBack = [];
const publicOnly = (list, most, own, topic) => [...new Set((Array.isArray(list) ? list : []).map((x) => string(x, 200)).filter(Boolean))].filter((x) => { if (/https?:/.test(x)) return false; const why = leaks(x, own, topic); if (why.length) heldBack.push(x); return !why.length; }).slice(0, most);
/* Their topic as words for a search: the first line without what goes before it, and without anything that looks internal. */
function safeTopic(topic) {
  let text = String(topic || "").split(/\n/).find((x) => x.trim()) || ""; text = text.replace(/^\s*(?:please\s+)?(?:(?:i|we)\s+(?:need|want|have to|would like|must)\b|make|create|prepare|build|write|give me)\b.{0,60}?\b(?:presentation|talk|slides|deck|pitch)\b\s*(?:about|on|for|:)?\s*/i, "");
  for (const { what } of innerWords(text)) if (!maker.allowed?.includes(what)) text = text.split(what).join(" ");
  text = text.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,;:-]+$/g, "").replace(/\s+(with|for|of|by|to|from|and|about|on|in)$/i, "").trim(); return bare(text).split(" ").filter((x) => x.length > 2 && !/^(the|and|for|with|launch|our|about|from)$/.test(x)).length ? wordCut(text, 160) : "";
}
const wordCut = (text, most) => (text.length <= most ? text : text.slice(0, most + 1).replace(/\s+\S*$/, ""));
