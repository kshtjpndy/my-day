"use strict";
/* Last to load: brings back what was typed before a reload, then opens the notes. */
const hot = window.claude?.hot;
const whatIsOpen = () => ({ tab: tab === "room" ? "growth" : tab, setup: SETUP.map((key) => $(`set-${key}`).value), step: quiz.at, draft: $("text").value, box: $("box-text").value, adding: $("add").open, chat: control || chat?.private ? null : chat, kept: Boolean(chat && keptChats.has(chat.id)) });
hot?.snapshot(whatIsOpen);
const restore = (old = {}) => {
  if (old.draft && !$("text").value) $("text").value = old.draft;
  (old.setup || []).forEach((value, i) => { if (value && SETUP[i] && !$(`set-${SETUP[i]}`).value) $(`set-${SETUP[i]}`).value = value; });
  if (askOf(old.step) && quiz.at === "hello") quiz.at = old.step;
  if (old.chat && !chat) { chat = old.chat; if (old.kept) keptChats.add(chat.id); drawChat(); }
  if (old.box && !$("box-text").value) $("box-text").value = old.box;
  if (VIEWS.includes(old.tab)) show(old.tab); else if (old.tab === "people") { lead.tab = "people"; show("work"); } if (old.adding) openBox();
};
if (hot?.ready) hot.ready(restore); else restore(hot?.data || phoneBack());

show(tab);
drawToday();
$("build").textContent = BUILD;

/* here: go on with notes kept in this browser, because the page's own storage can't be reached or this is a copy without Claude. */
async function connect(here = ALONE) {
  const use = async (name) => { try { return (await window.claude?.use(name)) || null; } catch { return null; } };
  use("sample").then(async (value) => {
    ai1.claude = aiWatch(value); aiUse(); if ($("where").dataset.what !== "notes") drawWhere(value || aiHand() ? "" : "chat"); if (loaded) drawToday();
    const limits = await value?.limits().catch(() => null);
    Object.assign(ai1, { search: Boolean(limits?.webSearch), eyes: limits?.images?.maxCount || 0, hands: Boolean(limits?.tools) }); aiUse();
    drawHealth({ chat: Boolean(value), search: ai1.search });
    if (loaded) { useWords(); drawPlan(); }
  });
  Promise.all([use("dictation"), use("tts")]).then(([dictation, tts]) => { setUpVoice(dictation, tts); drawHealth({ speak: Boolean(canHear()), listen: canSpeak() }); drawAsk(); $("coach").classList.toggle("typing", !canHear()); comeBack(); drawBox(); if (chat && !control) drawChat(); });
  use("mcp").then((value) => { cal1.mcp = value; drawHealth({ calendar: Boolean(value) }); if (loaded) { drawToday(); calWake(); } });
  use("assets").then((value) => { shelf = value; drawStageIfOpen(); });
  use("downloads").then((value) => { saver = value; drawHealth({ files: Boolean(value) }); if (loaded) drawToday(); drawStageIfOpen(); });
  $("web").closest("label").hidden = true;
  const slow = setTimeout(() => { $("notice").hidden = false; $("notice").textContent = t("Your notes are taking a while to load. Check your connection."); drawWhere("slow"); }, 10000);
  const failed = () => { clearTimeout(slow); $("notice").hidden = false; $("notice").textContent = t("Your notes can't be reached. Reload the page to try again."); drawWhere("notes"); loaded = false; };
  // Only a confirmed owner opens the page's own notes. Anyone Claude can't identify gets neither those nor a place to write.
  let isOwner = here || null, person = null;
  for (let tries = 0; tries < 2 && typeof isOwner !== "boolean"; tries++) {
    if (tries) await new Promise((done) => setTimeout(done, 1500));
    try {
      const user = await use("user");
      isOwner = await user?.isOwner();
      if (isOwner === false) person = await user.id().catch(() => null);
    } catch { isOwner = null; }
  }
  visitor = isOwner === false;
  const known = /^[\w.:@+-]{1,100}$/.test(person || "") ? person : null; // without an id, notes last only while the page is open
  try { const store = here ? await ownStore() : isOwner === true ? await use("db") : visitor ? browserStore(known) : null; db = store && guarded(store); } catch { db = null; }
  drawNameless(visitor ? known : null);
  $("brief").hidden = !visitor || Boolean(known);
  $("mine").hidden = !visitor || !known;
  $("owner").hidden = visitor || here; $("alone").hidden = !here;
  if (!db) {
    clearTimeout(slow);
    drawHealth({ notes: false });
    $("notice").hidden = false; drawWhere("notes");
    $("notice").textContent = visitor ? t("This browser doesn't allow saving, so your notes can't be kept. Allow site data and reload.")
      : isOwner === true ? t("Your notes can't be reached. Reload the page to try again.") : t("Claude couldn't confirm who you are, so no notes were opened. Sign in to Claude and reload the page.");
    return;
  }

  if (here) aiFirst();
  const waiting = new Set(["coach", "steps", "wins", "advice", "chats", "paths", "sessions", "jobs", "moments", "days", "decks", "reviews", "logs", "drafts", "pulses", "work", ...Object.keys(RECORDS)]);
  const listen = (name, query, take) => query.onSnapshot((snap) => {
    take(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
    if (!snap.metadata.fromCache) waiting.delete(name);
    if (!waiting.size && !loaded) { loaded = true; drawHealth({ notes: true }); clearTimeout(slow); $("notice").hidden = true; drawWhere(sample === null && health.chat === false && !aiHand() ? "chat" : ""); drawToday(); drawPlan(); drawLead(); phoneAfter(); }
  }, failed);
  listen("coach", db.collection("coach"), (docs) => {
    const get = (id) => { const doc = docs.find((d) => d.id === id); if (!doc) return null; const { id: _, ...body } = doc; return body; };
    data.hasAbout = Boolean(get("about")); data.hasSkills = Boolean(get("skills"));
    data.about = get("about") || {}; data.skills = get("skills") || {}; data.resume = get("resume"); data.words = get("words"); data.look = get("look"); data.views = vFresh("views", get("views")); data.pad = vFresh("pad", get("pad")); data.calendar = vFresh("calendar", get("calendar")); data.life = vFresh("life", get("life")); data.areas = vFresh("areas", get("areas")); data.private = vFresh("private", get("private")); data.weeks = vFresh("weeks", get("weeks")); aiUse(); vSize();
    for (const key of SETUP) if (!$(`set-${key}`).value && document.activeElement !== $(`set-${key}`)) $(`set-${key}`).value = data.about[key] || "";
    if (!$("setup").contains(document.activeElement)) $("set-web").checked = data.about.web === "yes";
    useWords();
    drawToday(); drawPlan(); drawLead();
  });
  listen("work", db.collection("work"), leadStart());
  listen("steps", db.collection("steps"), (docs) => { data.steps = docs.sort((a, b) => a.at - b.at); slipFresh(); drawToday(); drawPlan(); });
  for (const name of Object.keys(RECORDS)) listen(name, db.collection(name), (docs) => { data[name] = docs; drawToday(); drawPlan(); });
  listen("moments", db.collection("moments"), (docs) => { data.moments = docs; drawToday(); drawPlan(); drawRoom(); });
  listen("days", db.collection("days").orderBy("at", "desc").limit(120), (docs) => { data.days = docs; drawToday(); });
  listen("decks", db.collection("decks"), (docs) => { data.decks = docs; drawToday(); drawStageIfOpen(); if (chat?.mode === "deck" && chat.finished && !control) drawChat(); });
  listen("logs", db.collection("logs"), (docs) => { data.logs = docs; drawStageIfOpen(); });
  for (const name of ["drafts", "pulses"]) listen(name, db.collection(name), (docs) => { data[name] = docs; if (!making) drawDecks(); drawMakingBar(); });
  listen("reviews", db.collection("reviews"), (docs) => { data.reviews = docs; drawStageIfOpen(); });
  listen("jobs", db.collection("jobs"), (docs) => { data.jobs = docs; drawToday(); drawPlan(); });
  listen("wins", db.collection("wins"), (docs) => { data.wins = docs.sort((a, b) => b.at - a.at); drawPlan(); });
  listen("paths", db.collection("paths"), (docs) => { data.paths = Object.fromEntries(docs.map((d) => [d.id, d])); drawToday(); drawPlan(); });
  listen("sessions", db.collection("sessions").orderBy("at", "desc").limit(500), (docs) => { data.sessions = docs; drawPlan(); });
  listen("advice", db.collection("advice").orderBy("date", "desc").limit(60), (docs) => { data.advice = docs; drawToday(); });
  listen("chats", db.collection("chats").orderBy("updated", "desc").limit(15), (docs) => {
    data.chats = docs; docs.forEach((d) => keptChats.add(d.id));
    drawPast();
    const newer = chat && !control && docs.find((d) => d.id === chat.id && d.updated > chat.updated);
    if (newer) { chat = structuredClone(newer); drawChat(); }
  });
}
connect();
