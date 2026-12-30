"use strict";
/* What a saved note may look like. Everything that comes from Claude or from a backup is checked here first. */
const BAD_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const plain = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const own = (object, key) => (Object.hasOwn(object, key) ? object[key] : undefined);
/* Refuses keys that could change how the page itself works, at any depth. */
function safe(value, depth = 0) {
  if (depth > 12) throw new Error("too deep");
  if (Array.isArray(value)) value.forEach((item) => safe(item, depth + 1));
  else if (plain(value)) for (const key of Object.keys(value)) {
    if (BAD_KEYS.has(key)) throw new Error("unsafe key");
    safe(value[key], depth + 1);
  }
  return value;
}
/* A real calendar day, so 2026-02-31 is refused. */
function isDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/* Strict: a field that isn't listed here is refused. A change to a note (partial) may leave fields out. */
const { isNote, isSlide, COLLECTIONS } = (() => {
  const text = (max = 4000, min = 1) => (v) => typeof v === "string" && v.length <= max && v.trim().length >= min;
  const maybe = (test) => (v) => v === undefined || v === null || v === "" || test(v);
  const whole = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
  const number = (v) => Number.isFinite(v);
  const flag = (v) => typeof v === "boolean";
  const oneOf = (...values) => (v) => values.includes(v);
  const list = (test, min = 0, max = 200) => (v) => Array.isArray(v) && v.length >= min && v.length <= max && v.every((item) => test(item));
  const past = (v) => isDay(v) && v <= new Date(Date.now() + 864e5).toISOString().slice(0, 10); // one day of room for time zones
  const web = (v) => text(2000)(v) && v.startsWith("https://");
  const shape = (spec, also = () => true) => (v, partial = false) => plain(v) && Object.keys(v).every((key) => Object.hasOwn(spec, key))
    && Object.entries(spec).every(([key, test]) => (partial && !Object.hasOwn(v, key)) || test(own(v, key))) && (partial || also(v));
  const level = whole(1, 5), at = number;
  const distinct = (items) => new Set(items.map((item) => item.trim().toLowerCase())).size === items.length;

  const isSkill = shape({
    name: text(200), off: maybe(flag), weight: maybe(whole(1, 3)), need: maybe(level), order: maybe(number), score: maybe(level),
    levels: maybe((v) => list(text(600), 5, 5)(v) && distinct(v)), reason: maybe(text()), why: maybe(text()), next: maybe(text()), date: maybe(past), sure: maybe(oneOf("low", "medium", "high")),
    history: maybe(list(shape({ id: maybe(text(200)), date: past, score: level, levels: maybe(list(level, 3, 3)), rubric: maybe(text(40)) }))),
    quotes: maybe(list(text(400), 0, 3)), rubric: maybe(text(40)), criterion: maybe(text(600)), agreed: maybe(flag),
  }, (v) => !v.score || past(v.date));
  const isUnit = shape({ title: text(300), idea: text(2000), drill: text(2000), use: text(2000), doneAt: maybe(past), note: maybe(text()) });
  const isPath = shape({ from: level, to: level, at, rubric: maybe(text(40)), units: list(isUnit, 5, 5), learn: maybe(list(shape({ title: text(400), url: web, why: maybe(text()) }), 0, 10)) }, (v) => v.to >= v.from);
  const isSpeech = shape({ count: maybe(number), secs: maybe(number), pace: maybe(number), fillers: maybe(number), edited: maybe(flag) });
  const isStoryId = oneOf("answer", "fix", "tomorrow", "day", "mystery", "myth", "past", "three", "explain");
  /* The strategist's plan (strategy.js) and the coach's marks (quality.js). Ids that the lists don't know any more are ignored when read. */
  const isId20 = text(20), short = (most, long) => maybe(list(text(long), 0, most));
  const oneIn = (list) => (v) => typeof v === "string" && Object.hasOwn(list(), v); // only what the app knows today
  const isPlan = shape({ goal: oneIn(() => GOALS), also: maybe(list(oneIn(() => GOALS), 0, 2)), who: oneIn(() => AUDIENCES), listeners: maybe(text(200)), level: oneIn(() => LEVELS), care: short(3, 160), message: maybe(text(400)), gets: maybe(text(300)), kind: oneOf("thing", "topic", "own"), frame: list(oneIn(() => FRAMES), 1, 2), why: maybe(text(300)), style: oneIn(() => DIRECTIONS), use: oneIn(() => USES), minutes: whole(1, 120), count: maybe(whole(4, 60)), sure: short(4, 200), guess: short(4, 200) });
  const isAskId = oneOf("problem", "change", "how", "limit", "next"), isQuiz = list(shape({ id: isAskId, q: text(240), want: text(500) }), 4, 6);
  const isBlind = shape({ by: oneOf("pictures", "words"), print: text(60), score: whole(0, 12), most: whole(1, 12), before: maybe(whole(0, 12)), list: list(shape({ id: isAskId, got: text(600), slide: whole(0, 60), mark: whole(0, 2), gap: maybe(text(300)) }), 4, 6), lost: list(shape({ slide: whole(0, 60), what: text(300) }), 0, 3) });
  const isMarks = shape({ total: whole(0, 100), after: whole(0, 60), list: list(shape({ id: isId20, mark: whole(1, 5), why: maybe(text(200)) }), 1, 9) });
  const isTurn = shape({
    role: oneOf("user", "assistant"), text: text(200000, 0), key: maybe(text(60)), question: maybe(whole(1, 3)), speech: maybe(isSpeech), saved: maybe(text(8000)), look: maybe(text(200)), ways: maybe(list(shape({ shape: isStoryId, line: text(200) }), 0, 2)), kept: maybe(text(20000)),
    sources: maybe(list(shape({ url: maybe(text(2000)), title: maybe(text(1000)) }), 0, 20)),
    items: maybe(list(shape({ type: oneOf("score", "session", "practice", "job", "about", "step", "done", "win", "evidence", "milestones", "handovers", "moments", "moment", "debrief", "panel", "day", "close", "deck", "tip"), title: text(9000), detail: maybe(text(9000)), value: plain, on: flag }), 0, 100)),
  });
  const isLeader = (v) => typeof v === "string" && Object.hasOwn(LEADER_ROLES, v), isFour = shape({ point: flag, value: flag, tradeoff: flag, ask: flag });
  const isTry = shape({ text: text(), speech: maybe(isSpeech) });
  const pair = list(flag, 2, 2);
  const isPractice = shape({ scenario: text(400), first: isTry, second: isTry, checks: shape({ point: pair, value: pair, tradeoff: pair, ask: pair }), next: maybe(text(400)) });
  const STAGE = oneOf("saved", "applied", "interview", "offer", "closed");
  const isStep = { text: text(), due: maybe(isDay), when: maybe(text(400)) };
  /* The look of an organisation: its colours, how its covers are made, its letters, its logo and where all that comes from. */
  const isHex = (v) => typeof v === "string" && /^[0-9A-Fa-f]{6}$/.test(v), isAsset = (v) => typeof v === "string" && /^[\w-]{8,64}$/.test(v);
  const isTheme = shape({ name: text(60), main: isHex, second: maybe(isHex), dark: maybe(isHex), bright: maybe(isHex), cover: oneOf("main", "dark", "white"), scene: oneIn(() => SCENES), square: maybe(flag), thin: maybe(flag), corner: maybe(flag), title: maybe(oneOf("main", "dark")),
    font: maybe(text(40)), head: maybe(text(40)), logo: maybe(isAsset), wide: maybe(number), from: maybe(oneOf("web", "file", "own", "picture")), note: maybe(text(300)), sources: maybe(list(shape({ url: web, title: maybe(text(200)) }), 0, 4)) });
  /* A slide holds words and numbers only; the app draws it. Each kind has its own parts. */
  const named = shape({ name: text(120), text: text(400) });
  const isScene = maybe((v) => isPlace(v)), isMood = maybe((v) => FEELINGS.includes(v)), isHair = maybe((v) => HAIRS.includes(v)), sided = shape({ name: text(120), text: text(400), place: isScene, mood: isMood });
  const card = shape({ name: text(120), text: text(400), icon: maybe(text(20)), place: isScene, mood: isMood }), figure = shape({ value: text(40), label: text(120), change: maybe(text(80)), down: maybe(flag), good: maybe(flag) });
  const amount = (v) => number(v) && v >= 0, row = shape({ name: text(120), values: list(amount, 2, 12) }), even = (v) => v.series.every((x) => x.values.length === v.labels.length), isId = (v) => typeof v === "string" && /^[\w-]{8,64}$/.test(v);
  const slideOf = (spec, also) => shape({ kind: text(20), title: text(200), so: maybe(text(300)), part: maybe(text(60)), notes: maybe(text(2600)), cue: maybe(text(200)), main: maybe(flag), tap: maybe(flag), from: maybe(text(300)), sum: maybe(text(200)), invented: maybe(flag), ground: maybe(oneOf("plain", "soft", "dark", "side")), check: maybe(list(text(40), 0, 12)), read: maybe(text(500)), limit: maybe(text(240)), talk: maybe(text(240)), quiz: maybe(text(240)), reply: maybe(text(300)), extra: maybe(flag), keep: maybe(list(oneOf("words", "data", "look"), 0, 3)), ...spec }, also);
  const SLIDES = {
    number: slideOf({ number: text(40), label: text(240), points: maybe(list(text(240), 0, 2)) }),
    compare: slideOf({ left: sided, right: sided, choice: maybe(flag) }),
    bars: slideOf({ labels: list(text(40), 2, 10), values: list((v) => number(v) && v >= 0, 2, 10), mark: maybe(whole(0, 9)), callout: maybe(text(100)), unit: text(120) }, (v) => v.labels.length === v.values.length),
    points: slideOf({ items: list(named, 2, 4) }), path: slideOf({ items: list(named, 3, 5) }), risks: slideOf({ items: list(named, 1, 3) }),
    options: slideOf({ head: list(text(60), 2, 3), rows: list(shape({ name: text(80), cells: list(text(120), 2, 3) }), 2, 4), pick: maybe(whole(0, 2)) }, (v) => v.rows.every((row) => row.cells.length === v.head.length) && !(v.pick >= v.head.length)),
    summary: slideOf({ items: list(shape({ name: text(120), text: text(400), value: maybe(text(30)), icon: maybe(text(20)) }), 2, 4) }),
    cards: slideOf({ items: list(card, 2, 6), star: maybe(whole(0, 5)) }), kpis: slideOf({ items: list(figure, 2, 6), star: maybe(whole(0, 5)) }),
    report: slideOf({ items: list(figure, 2, 4), labels: list(text(40), 2, 12), values: list(amount, 2, 12), form: maybe(oneOf("bars", "lines")), mark: maybe(whole(0, 11)), unit: text(120), points: maybe(list(text(240), 0, 3)) }, (v) => v.labels.length === v.values.length),
    trend: slideOf({ labels: list(text(40), 3, 12), series: list(row, 1, 3), mark: maybe(whole(0, 11)), callout: maybe(text(100)), unit: text(120) }, even),
    stack: slideOf({ labels: list(text(40), 2, 8), series: list(row, 2, 4), form: maybe(oneOf("stack", "side")), unit: text(120) }, even),
    area: slideOf({ labels: list(text(40), 3, 12), series: list(row, 2, 4), unit: text(120) }, even),
    spread: slideOf({ items: list(shape({ name: text(60), low: amount, mid: amount, high: amount }, (x) => x.low <= x.mid && x.mid <= x.high && x.high > 0), 2, 7), mark: maybe(whole(0, 6)), unit: text(120) }),
    scatter: slideOf({ across: text(80), up: text(80), items: list(shape({ name: maybe(text(60)), first: number, second: number }), 5, 40), star: maybe(whole(0, 39)), line: maybe(flag) }),
    share: slideOf({ items: list(shape({ name: text(60), value: amount }), 2, 5), mark: maybe(whole(0, 4)), unit: maybe(text(120)) }),
    bridge: slideOf({ start: shape({ name: text(60), value: amount }), items: list(shape({ name: text(60), value: number }), 1, 6), end: text(60), unit: text(120) }, (v) => { let now = v.start.value; return v.items.every((x) => (now += x.value) >= 0); }),
    funnel: slideOf({ items: list(shape({ name: text(80), text: maybe(text(200)), value: maybe(amount) }), 3, 5) }),
    cycle: slideOf({ items: list(card, 3, 6), center: maybe(text(80)) }), pyramid: slideOf({ items: list(card, 3, 5) }),
    matrix: slideOf({ across: text(60), up: text(60), fields: maybe(list(text(60), 0, 4)), pick: maybe(whole(0, 3)), items: list(shape({ name: text(80), x: whole(1, 10), y: whole(1, 10) }), 2, 6), star: maybe(whole(0, 5)) }),
    roadmap: slideOf({ labels: list(text(40), 2, 8), lanes: list(shape({ name: text(60), bars: list(shape({ name: text(80), from: whole(1, 8), to: whole(1, 8), star: maybe(flag) }, (b) => b.from <= b.to), 1, 4) }), 1, 4) }, (v) => v.lanes.every((lane) => lane.bars.every((bar) => bar.to <= v.labels.length))),
    tree: slideOf({ root: text(100), branches: list(shape({ name: text(80), leaves: list(text(120), 0, 3) }), 2, 4), star: maybe(whole(0, 3)) }),
    crowd: slideOf({ number: whole(1, 100), of: whole(2, 100), label: text(240), icon: maybe(text(20)), points: maybe(list(text(240), 0, 2)) }, (v) => v.number <= v.of),
    quote: slideOf({ text: text(400), who: text(120) }),
    scenes: slideOf({ person: maybe(text(100)), hair: isHair, items: list(card, 3, 4), star: maybe(whole(0, 3)) }),
    like: slideOf({ known: text(80), fresh: text(80), pairs: list(shape({ left: text(120), right: text(120) }), 2, 3), stops: maybe(text(200)) }),
    picture: slideOf({ place: isScene, mood: isMood, icons: maybe(list(text(20), 0, 3)), photo: maybe(isId), alt: maybe(text(200)), points: maybe(list(text(240), 0, 4)) }),
    layers: slideOf({ layers: list(shape({ name: text(60), outside: maybe(flag), items: list(shape({ name: text(60), icon: maybe(text(20)), star: maybe(flag) }), 1, 5) }), 2, 4), links: maybe(list(shape({ from: text(60), to: text(60), text: maybe(text(40)) }), 0, 6)) }),
    flow: slideOf({ lanes: list(text(80), 1, 4), items: list(shape({ name: text(80), lane: whole(1, 4), time: maybe(text(30)) }), 3, 6), star: maybe(whole(0, 5)) }, (v) => v.items.every((x) => x.lane <= v.lanes.length)),
    journey: slideOf({ person: maybe(text(100)), hair: isHair, items: list(shape({ name: text(80), text: text(200), mood: whole(1, 5) }), 3, 6) }),
    status: slideOf({ items: list(shape({ name: text(100), state: (v) => Object.hasOwn(STATES, v), text: text(200), who: maybe(text(60)) }), 2, 6) }),
    target: slideOf({ items: list(shape({ name: text(80), value: amount, goal: amount }), 1, 6), less: maybe(flag), unit: maybe(text(120)) }),
    change: slideOf({ names: list(text(40), 2, 2), items: list(shape({ name: text(80), before: amount, after: amount }), 1, 5), unit: maybe(text(120)) }),
    heat: slideOf({ items: list(shape({ name: text(100), text: text(200), chance: whole(1, 3), harm: whole(1, 3) }), 2, 6) }),
    functions: slideOf({ items: list(shape({ name: text(80), text: text(200), example: maybe(text(140)), icon: maybe(text(20)) }), 3, 6) }),
    gains: slideOf({ items: list(shape({ problem: text(120), name: text(80), text: text(160), gain: text(120) }), 2, 4) }),
    decision: slideOf({ items: list(shape({ name: text(120), text: text(120) }), 2, 4), end: text(120) }),
    capabilities: slideOf({ rows: list(shape({ name: text(60), items: list(shape({ name: text(60), star: maybe(flag) }), 1, 5) }), 2, 5), legend: maybe(text(80)) }),
    exercise: slideOf({ text: text(300), steps: list(text(160), 1, 4), minutes: maybe(whole(1, 60)), result: maybe(text(160)) }),
    chain: slideOf({ items: list(shape({ name: text(80), who: text(60), text: maybe(text(140)) }), 3, 8), star: maybe(whole(0, 7)) }),
    dialog: slideOf({ who: maybe(text(60)), text: text(300), answer: text(300), points: maybe(list(text(160), 0, 3)), items: maybe(list(shape({ name: text(60), text: text(160) }), 0, 3)) }),
    cases: slideOf({ items: list(shape({ name: text(80), text: text(180), result: text(120), icon: maybe(text(20)) }), 2, 4), star: maybe(whole(0, 3)) }),
    shift: slideOf({ names: list(text(40), 2, 2), items: list(shape({ name: text(60), before: text(140), after: text(140) }), 2, 5) }),
    measures: slideOf({ items: list(shape({ name: text(80), text: text(120), today: maybe(text(60)), goal: maybe(text(60)), icon: maybe(text(20)) }), 2, 4) }),
    idea: slideOf({ text: maybe(text(400)) }), ask: slideOf({ points: maybe(list(text(240), 0, 3)), steps: maybe(list(shape({ name: text(140), who: maybe(text(80)), when: maybe(text(60)) }), 0, 3)) }),
  };
  const isSlide = (v) => plain(v) && Boolean(own(SLIDES, v.kind)?.(v));
  const isParts = (v) => plain(v) && Object.keys(v).length <= 3500 && Object.entries(v).every(([name, id]) => /^[a-z]{2,12}(-\d{1,3}-\d{1,3})?$/.test(name) && typeof id === "string" && id.length <= 60 && id.startsWith(`${name}-`));
  const SHAPES = {
    // The workspace for leaders: texts that are never written again, and one note that says which of them count (lead-store.js). The parts come first, so that a copy is brought back in the right order.
    workparts: shape({ at, name: text(40), text: text(240000) }),
    work: shape({ at, v: whole(1, 99), rev: whole(0, 1e9), key: text(140), parts: (v) => isParts(v) && Boolean(v.base), prev: maybe(isParts) }),
    steps: shape({ ...isStep, done: flag, doneAt: maybe(past), at }),
    wins: shape({ text: text(), date: past, at }),
    advice: shape({ kind: oneOf("daily", "weekly", "monthly"), date: past, title: text(400), body: text(60000), steps: maybe(list(shape(isStep), 0, 10)) }),
    chats: shape({ title: text(400), mode: text(40), skill: maybe(text(200)), rubric: maybe(text(40)), scored: maybe(flag), finished: maybe(flag), path: maybe(number), unit: maybe(whole(0, 4)), job: maybe(text(200)), moment: maybe(text(120)), panel: maybe(list(isLeader, 1, 3)), day: maybe(isDay), deck: maybe(text(120)), found: maybe(text(6000)), advert: maybe(text(20000)), date: past, updated: number, turns: list(isTurn, 0, 200) }),
    paths: isPath,
    sessions: shape({ skill: maybe(text(200)), name: text(200), title: text(1000), date: past, at, practice: maybe(isPractice) }),
    jobs: shape({ role: text(300), company: maybe(text(300)), stage: STAGE, moved: past, moves: maybe(list(shape({ stage: STAGE, date: past }), 0, 50)), at, url: maybe(web), fit: maybe(oneOf("strong", "possible", "stretch")), why: maybe(text()), gaps: maybe(list(text())), advert: maybe(text(20000)), deadline: maybe(isDay) }),
    // Real work can't lie in the future, a confirmation needs someone who confirmed, and only finished work has a measured result.
    evidence: shape({ what: text(), skill: maybe(text(200)), event: maybe(text(200)), status: oneOf("planned", "rehearsed", "applied", "confirmed"), result: maybe(text()), basis: oneOf("none", "projection", "observed"), date: maybe(isDay), who: maybe(text(1000)), feedback: maybe(text()), next: maybe(text()), at },
      (v) => { const real = ["applied", "confirmed"].includes(v.status); return (v.status !== "confirmed" || text()(v.who)) && (!real || !v.date || past(v.date)) && (real || v.basis !== "observed"); }),
    milestones: shape({ what: text(), by: maybe(isDay), proof: maybe(text()), state: oneOf("proposed", "agreed", "done"), at }),
    handovers: shape({ what: text(), to: maybe(text()), rights: maybe(text()), limit: maybe(text()), check: maybe(isDay), due: maybe(isDay), state: oneOf("open", "done", "back"), outcome: maybe(text()), at }),
    // A real event: prepared (plan), rehearsed (tries) and looked back on (debrief). Only one that was looked back on is done.
    moments: shape({ what: text(200), date: maybe(isDay), who: maybe(text(800)), want: maybe(text(800)), care: maybe(text(800)), state: oneOf("open", "done", "off"), rest: maybe(isDay), at, doneAt: maybe(past), task: maybe(text(200)), raw: maybe(text(6000)),
      plan: maybe(shape({ open: text(1000), points: list(text(600), 0, 4), ask: text(600), pushback: list(shape({ q: text(500), a: text(1000) }), 0, 4), note: maybe(text(800)) })),
      tries: maybe(list(shape({ id: text(120), date: past, stage: whole(0, 1), next: maybe(text(500)), say: maybe(shape({ text: maybe(text(2600)), secs: whole(1, 3600), own: maybe(isFour), marks: maybe(isFour), quote: maybe(text(400)), good: maybe(text(400)), change: maybe(text(500)) })) }), 0, 20)),
      // The made-up leaders who asked, each answer in the person's own words, and its later tries.
      panel: maybe(shape({ date: past, who: list(isLeader, 1, 3), answers: list(shape({ id: text(20), who: isLeader, q: text(400), said: text(1600), mark: whole(0, 2), why: maybe(text(400)), better: maybe(text(400)), tries: maybe(list(shape({ date: past, text: text(1600), mark: whole(0, 2), why: maybe(text(400)), change: maybe(text(400)) }), 0, 5)) }), 1, 6) })),
      debrief: maybe(shape({ result: oneOf("yes", "partly", "no", "unknown"), went: text(1200), learned: maybe(text(800)), next: maybe(text(800)), said: maybe(list(shape({ who: maybe(text(120)), what: text(400), due: maybe(isDay) }), 0, 12)) })) }, (v) => v.state !== "done" || plain(v.debrief)),
    // One day, under its date: at most three things that matter, and how it ended.
    days: shape({ items: list(shape({ text: text(400), step: maybe(text(120)), minutes: maybe(whole(5, 480)), time: maybe((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v)), cue: maybe(text(400)), done: flag }), 1, 3), guard: maybe(text(500)), later: maybe(list(text(300), 0, 6)), note: maybe(text(1000)), next: maybe(text(400)), closed: maybe(number), settled: maybe(list(text(400), 0, 30)), at }),
    // What a deep check in Claude Code suggests for a presentation: its slides in their new order, each with the number it had (0: new) and its new content, if any.
    reviews: shape({ say: text(2000), open: maybe(list(text(400), 0, 6)), found: maybe(list(shape({ text: text(500), source: text(160), url: web }), 0, 10)), was: text(40), slides: list((v) => shape({ old: whole(0, 60), slide: maybe(isSlide) })(v) && (v.old > 0 || Boolean(v.slide)), 1, 60), at }),
    // What the app did while it made a presentation, step by step, under the number of the presentation.
    logs: shape({ runs: list(shape({ at, secs: whole(0, 1000000), list: list(shape({ at: whole(0, 1000000), phase: oneOf("plan", "search", "outline", "design", "write", "check", "repair", "save"), text: text(800), state: oneOf("done", "odd", "bad"), secs: maybe(whole(0, 1000000)), more: maybe(list(text(800), 0, 60)), links: maybe(list(shape({ url: web, name: maybe(text(160)) }), 0, 40)) }), 0, 300) }), 1, 5), at }),
    // A presentation: its story (lines) first, then the slides made from it.
    drafts: shape({ key: text(16000), at, n: whole(1, 60), plan: list(shape({ kind: text(20, 0), title: text(200), part: text(60, 0), shows: text(1200, 0), main: flag }), 0, 60), slides: list(shape({ i: whole(0, 59), slide: isSlide }), 0, 60) }),
    pulses: shape({ win: text(20), at, step: text(200, 0), note: text(200, 0), done: whole(0, 60), all: whole(1, 60), left: whole(0, 600) }),
    decks: shape({ title: text(200), sub: maybe(text(300)), who: maybe(text(600)), minutes: maybe(whole(1, 120)), ask: maybe(text(600)), idea: maybe(text(600)), lines: list(text(200), 1, 60), chapters: maybe(list(shape({ name: text(60), asks: maybe(text(200)), take: maybe(text(260)), n: whole(1, 60), join: maybe(whole(-1, 60)) }), 1, 8)), terms: maybe(list(shape({ name: text(80), means: text(200) }), 0, 10)), shape: maybe(isStoryId), aim: maybe(oneOf("explain", "decide", "story")), edition: maybe(oneIn(() => USES)), dress: maybe(flag), style: maybe(oneIn(() => TALK_STYLES)), quiz: maybe(isQuiz), blind: maybe(isBlind), plan: maybe(isPlan), marks: maybe(isMarks), texts: maybe(shape({ pitch: maybe(text(3000)), page: maybe(text(5000)), mail: maybe(text(3000)) })), opening: maybe(text(800)), example: maybe(shape({ kind: oneOf("own", "public", "imagined"), text: text(600) })), like: maybe(shape({ text: text(500), stops: maybe(text(400)) })), facts: maybe(text(12000)), found: maybe(text(36000)), about: maybe(text(200)), asks: maybe(list(shape({ ask: text(200), now: maybe(text(200)), options: maybe(list(text(120), 0, 4)) }), 0, 3)), origin: maybe(shape({ brief: text(120), seal: text(80), title: text(200), sources: plain, lines: list(shape({ id: text(8), text: text(300), refs: list(text(160), 0, 12) }), 0, 80) })), look: oneIn(() => ({ ...LOOKS, own: 1, company: 1 })), brand: maybe(isHex), theme: maybe(isTheme), plain: maybe(flag), build: maybe(flag), smart: maybe(flag), zoom: maybe(flag), moment: maybe(text(120)), label: maybe(text(60)), asked: maybe(list(shape({ role: text(80), q: text(400), a: text(900), slide: maybe(whole(0, 60)), open: flag }), 0, 6)),
      slides: maybe(list(isSlide, 1, 60)), tries: maybe(list(shape({ id: text(120), date: past, level: whole(0, 3), secs: maybe(number), pace: maybe(number), short: maybe(flag), next: maybe(text(500)) }), 0, 30)), at }),
  };
  const ABOUT = Object.fromEntries(["name", "began", "now", "experience", "goal", "timeline", "location", "strengths", "grow", "matters", "language", "notes", "mappedFor", "focus", "route", "scope", "proud", "feedback", "tried", "support", "hours", "limits", "intake", "asked", "noMoment", "noDay", "week", "noWeek", "news", "first", "apart"].map((key) => [key, maybe(text(8000))]));
  /* The views of Plan (views.js): which one opens where, what the person made of them, and what was picked. Then their notes and habits. Parts the app doesn't know any more are left out when read. */
  const byId = (test, most) => (v) => plain(v) && Object.keys(v).length <= most && Object.entries(v).every(([key, x]) => /^[\w-]{1,60}$/.test(key) && !BAD_KEYS.has(key) && maybe(test)(x)), isKey = text(400), isClock = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), viewSet = (v) => plain(v) && Object.keys(v).length <= 12 && Object.values(v).every((x) => typeof x === "boolean" || whole(0, 500)(x) || text(120, 0)(x) || list((y) => whole(0, 20)(y) || text(120, 0)(y), 0, 12)(x));
  const isView = shape({ name: text(60), base: maybe(text(60)), top: oneOf("picture", "date"), days: flag, tone: text(20), size: oneOf("normal", "large"), room: oneOf("airy", "close"), parts: list(shape({ k: text(20), wide: flag, set: viewSet }), 1, 12) });
  const isHabit = shape({ id: text(60), name: text(60), part: maybe(oneOf("morning", "day", "evening")), after: maybe(text(60)), at: maybe(isClock), mins: maybe(whole(1, 240)), small: maybe(text(60)), days: maybe(list(whole(0, 6), 1, 7)), want: maybe(whole(1, 7)) });
  const COACH = {
    views: shape({ use: maybe(shape({ phone: maybe(text(60)), wide: maybe(text(60)) })), open: maybe(shape({ phone: maybe(flag), wide: maybe(flag) })), made: maybe(byId(isView, 500)), last: maybe(list(text(60), 0, 6)), pick: maybe(shape({ date: isDay, keys: list((v) => v === "" || isKey(v), 0, 12) })), week: maybe(shape({ from: isDay, ids: list(text(120), 0, 3) })), aim: maybe(isKey), size: maybe(oneOf("small", "medium", "large")), fit: maybe(flag), snap: maybe(shape({ bare: maybe(flag) })), shut: maybe(shape({ phone: maybe(list(oneOf("morning", "day", "evening", "work"), 0, 4)), wide: maybe(list(oneOf("morning", "day", "evening", "work"), 0, 4)) })), day: maybe(shape({ phone: maybe(oneOf("now", "work", "own", "all", "hours")), wide: maybe(oneOf("now", "work", "own", "all", "hours")) })) }),
    pad: shape({ notes: maybe(byId(text(4000), 4000)), ticks: maybe(byId(list(text(60), 0, 40), 4000)),
      // The whole day (rhythm.js): its habits, when it begins and ends, hard days, habits left out on a day, days that were closed, and what was drafted in the evening for the next one (ready.js).
      habits: maybe(list(isHabit, 0, 14)), frame: maybe(shape({ up: isClock, bed: isClock })), hard: maybe(byId(flag, 4000)), off: maybe(byId(list(text(60), 0, 14), 4000)), shut: maybe(byId(flag, 4000)), asked: maybe(isDay), draft: maybe(shape({ date: isDay, ids: list(text(80), 0, 20), mine: maybe(isDay) })),
      // The ready week (ready-week.js): the week that was planned or put off, and which slip was put aside.
      week: maybe(shape({ from: isDay, no: maybe(text(40)) })),
      // The backlog (shelf.js): the order of what can wait, and the day the suggestion was sent away.
      shelf: maybe(shape({ order: maybe(oneOf("first", "short", "old", "project")), no: maybe(isDay) })),
      // The real start (real.js): when it began or was put off, the last question, the answers, and which kinds of task take longer or shorter, in percent.
      start: maybe(shape({ from: maybe(isDay), no: maybe(isDay), last: maybe(isDay), end: maybe(flag), got: maybe(byId(text(12), 8)), pace: maybe(byId(whole(50, 200), 60)) })) }),
    // Life (life.js): areas in focus, what is wanted from them, their habits, those that rest, how the days were, and small choices; ai: which AI answers (anyai.js). A document of its own, so that an earlier version of the app isn't disturbed by it.
    life: shape({ on: maybe(byId(flag, 5)), want: maybe(byId(text(120), 5)), habit: maybe(byId(text(60), 5)), kept: maybe(byId(isHabit, 5)), since: maybe(byId(isDay, 5)), mood: maybe(byId(oneOf("good", "okay", "hard"), 4000)), no: maybe(isDay), old: maybe(flag), apart: maybe(flag), copied: maybe(isDay), later: maybe(isDay), ai: maybe(oneOf("claude", "chatgpt", "copilot")) }),
    // The area of life a task was given by hand (areas.js); "none" is plain work.
    areas: shape({ of: maybe(byId(oneOf("health", "mind", "learning", "career", "money", "none"), 5000)) }),
    // The weekly check (weekly.js): for each week, under its Monday, what went well, what got in the way, how far each area came, and what was chosen for the days after it.
    weeks: shape({ w: maybe(byId(shape({ at: number, went: maybe(text(900)), hard: maybe(list(text(20), 0, 7)), of: maybe(byId(whole(0, 3), 5)), next: maybe(list(shape({ id: text(120), title: text(300) }), 0, 3)) }), 1000)) }),
    // Whether only work is shown in the hours of work (private.js).
    private: shape({ off: maybe(flag) }),
    // The person's own calendar (calendar.js): whether it is in use, the busy times of the next weeks without any words, and the entries this page put into it.
    calendar: shape({ on: maybe(flag), asked: maybe(isDay), at: maybe(number), lead: maybe(whole(0, 120)), also: maybe(flag), day: maybe(flag), from: maybe(list(text(300), 0, 8)), leave: maybe(list(text(400), 0, 60)), seen: maybe(list(shape({ d: isDay, b: list(whole(0, 1440), 0, 80) }), 0, 60)),
      puts: maybe(byId(shape({ e: text(1100), what: oneOf("session", "day", "habit"), item: maybe(text(120)), date: isDay, from: whole(0, 1439), mins: whole(1, 1440), title: text(200), days: maybe(list(whole(0, 6), 1, 7)) }), 2000)) }),
    look: shape({ themes: list(isTheme, 0, 8), use: maybe(text(60)) }),
    about: shape({ ...ABOUT, extra: maybe(list(shape({ q: text(300), why: maybe(text(200)), options: maybe(list(text(80), 0, 4)), a: maybe(text(2000)) }), 0, 5)),
      firstRead: maybe(shape({ build: maybe(text(800)), risk: maybe(text(800)), pace: maybe(text(800)), start: maybe(text(800)) })), web: maybe(oneOf("yes", "no")), space: maybe(oneOf("lead", "classic")), style: maybe(oneOf("ask", "advise", "rehearse")) }),
    skills: (v, partial) => plain(v) && Object.values(v).every((skill) => isSkill(skill, partial)),
    resume: shape({ name: text(300), date: past, text: text(60000), cut: maybe(flag) }),
    words: (v, partial) => shape({ language: text(200), code: text(40), dir: oneOf("ltr", "rtl"), text: plain })(v, partial) && Object.entries(v.text || {}).every(([english, value]) => text(4000)(value) && holes(english) === holes(value)),
  };
  const isNote = (path, body, partial = false) => {
    const [name, id, extra] = path.split("/");
    if (extra !== undefined || !id || !/^[\w-]{1,120}$/.test(id) || BAD_KEYS.has(id) || (name === "days" && !isDay(id)) || (name === "work" && id !== "head")) return false;
    const test = name === "coach" ? own(COACH, id) : own(SHAPES, name);
    return Boolean(test?.(body, partial));
  };
  return { isNote, isSlide, COLLECTIONS: ["coach", ...Object.keys(SHAPES)] };
})();
/* A change laid over a note, the way the storage does it. */
const laidOver = (note, change) => { const out = { ...note }; for (const key of Object.keys(change)) out[key] = plain(change[key]) && plain(own(note, key)) ? laidOver(note[key], change[key]) : change[key]; return out; };
/* The one door to storage: nothing is written that doesn't pass the checks above, whoever wrote it. A change is also
   checked together with the note it changes, so a good note can't become a bad one. An old note that already breaks
   today's rules can still be changed. */
function guarded(store) {
  const check = (path, body, partial) => { if (!isNote(path, safe(body), partial)) throw { code: "invalid_note" }; };
  return {
    collection: (name) => store.collection(name),
    doc: (path) => ({
      async set(body) { check(path, body, false); await store.doc(path).set(body); },
      async update(body) {
        check(path, body, true);
        const now = await store.doc(path).get(), old = now.exists && safe(now.data());
        if (old && isNote(path, old)) check(path, laidOver(old, safe(body)), false);
        await store.doc(path).update(body);
      },
      get: () => store.doc(path).get(),
      ...(store.doc(path).acquire && { acquire: ({ holder, ttlMs }) => store.doc(path).acquire({ holder, ttlMs }) }), // a short right to be the only writer
      delete: () => store.doc(path).delete(),
    }),
  };
}
/* The {places} to fill in must survive a translation. */
const holes = (value) => (value.match(/\{\w+\}/g) || []).sort().join();

/* A short fingerprint of a skill's levels. A score only counts for the levels it was given on. */
function fingerprint(value) {
  let hash = 5381;
  for (const char of JSON.stringify(value)) hash = ((hash * 33) ^ char.codePointAt(0)) >>> 0;
  return hash.toString(36);
}
/* Words only, for comparing what was said with what was quoted or sent. */
const bare = (value) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
