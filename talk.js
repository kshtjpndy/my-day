"use strict";
/* A spoken conversation: the coach speaks, listens until you pause, answers, and listens again.
   It ends only when the person ends it, by a tap or by saying so. Silence, something to save, a lost connection or
   a look at another page never do. Tap the light to finish your turn, to interrupt or to pause. */
const talk = { on: false, state: "ready", round: 0, away: null, words: "", merging: false, bye: false, said: 0, last: Promise.resolve(true), ask: null, quiet: false, heard: false, tap: false, soon: false };
const MIC_LINK = "";
const TALK_RULE = `You are speaking with them out loud right now, and they only hear your reply. Talk the way a warm, sharp coach talks: short plain sentences, usually under 60 words, no lists, headings, tables, links or symbols, and one question at the end. Say numbers the way people say them. Go longer only for a scenario they must hear in full or for a final verdict. Their words come from speech recognition, so expect small mistakes and unfinished sentences: ask when something is unclear, never judge spelling, and read a strange name or term as the closest one in their notes. When your instructions hold a long question, ask it in one or two short sentences. Never mention their pace unless a [Spoken aloud] line is there. The rules about the @@SAVE@@ line still apply; it is never spoken. What you suggest there waits on their screen until they are ready, so never ask them to save or tap anything, and carry on talking. Only when they clearly say they want to end this conversation: say a short goodbye with their one next step, ask nothing, and add "end":true to the JSON after @@SAVE@@.`;
const MOODS = { ready: w("Tap the light and talk"), listening: w("I'm listening. Pause when you're done, or tap the light"), thinking: w("Thinking"), speaking: w("Tap the light to interrupt") };

function mood(state, note = "") {
  talk.state = state;
  const box = talk.ask ? $("setup") : $("voice");
  for (const sun of [$("voice"), $("setup")]) { sun.classList.remove("listening", "thinking", "speaking"); }
  if (state !== "ready") box.classList.add(state);
  const line = note || t(MOODS[state]);
  $(talk.ask ? "ask-state" : "voice-state").textContent = line;
  $("voice-pause").hidden = state === "ready";
}
/* How long a silence ends your turn. Longer answers have longer pauses. */
const LONG = ["assess", "speak", "rehearse", "interview", "dry", "after", "deck", "pitch"], PRACTISED = ["speak", "rehearse", "interview", "dry"];
const UNFINISHED = /\b(and|but|or|so|because|that|which|the|a|an|to|of|in|on|with|for|my|is|are|was|were|if|when|like|then|um+|uh+)$/i;
function patience(text = "") { return (LONG.includes(chat?.mode) ? 4000 : 2200) + (UNFINISHED.test(text.trim()) ? 1800 : 0); }
/* The microphone can pick up the end of what the coach just said. Those words come at once and in the same order. */
function isEcho(text, after) {
  const said = bare(text).split(" "), own = bare(talk.words).split(" ").slice(-80);
  if (after > 1500 || said.length < 4) return false;
  let row = new Array(own.length + 1).fill(0); // the longest run of words both share, in order
  for (const word of said) { const next = [0]; own.forEach((mine, i) => next.push(mine === word ? row[i] + 1 : Math.max(row[i + 1], next[i]))); row = next; }
  return row.at(-1) >= said.length * 0.55;
}
let awake = null; // keeps a phone's screen on during a conversation, where the browser allows it
const stayAwake = async () => { try { awake = await navigator.wakeLock.request("screen"); if (!talk.on) awake.release(); } catch { /* only a convenience */ } };

/* Shows the spoken conversation. It does not listen yet. */
function enterTalk() {
  if (aiHand()) { talk.soon = false; return toast(t("Talking out loud needs Claude. {name} has a voice of its own in its app.", { name: aiName() })); }
  talk.on = true; talk.ask = null; talk.soon = false; talk.away = null; talk.bye = false;
  stayAwake();
  $("voice").hidden = false; $("coach").classList.add("voicing"); $("coach").classList.toggle("typing", !canHear());
  $("voice-help").hidden = Boolean(canHear()); $("voice-saves").hidden = true; drawWaiting();
  const last = chat?.turns.findLast((turn) => turn.role === "assistant");
  $("caption").textContent = control ? "" : last ? unmark(last.text) : t("What's on your mind?");
  $("you").textContent = "";
  $("voice-next").hidden = Boolean(chat) || !skillList().length || !data.about.began;
  $("voice-next").textContent = nextMove().title;
  if (control) mood("thinking"); else mood("ready", canHear() ? "" : t("Type below, and I'll answer out loud"));
}
/* The coach takes the lead: it says hello and offers the next step, then listens. */
async function openTalk() {
  mouth.wake();
  enterTalk();
  if (control || !canHear()) return;
  if (chat || canHear() !== "free" || !canSpeak()) return listen(); // dictation has to start straight from this tap
  const round = ++talk.round, hello = `${greeting()} ${$("voice-next").hidden ? t("What's on your mind?") : t("Shall we do your next step, or is something else on your mind?")}`;
  mood("speaking"); $("caption").textContent = talk.words = hello;
  await mouth.say(hello);
  if (round === talk.round && talk.on) listen();
}
/* The next step, by voice. Some steps prepare something first, so the voice view opens when their chat does. */
const runAloud = () => aloud(() => nextMove().run());
$("voice-next").onclick = runAloud;
$("next-talk").onclick = runAloud;
function closeTalk() {
  talk.on = false; talk.round++; talk.away = null;
  listener.end(); mouth.stop();
  awake?.release().catch(() => {}); awake = null;
  $("voice").hidden = true; $("coach").classList.remove("voicing");
  mood("ready");
  drawChat();
  if (waitingTurns().length) $("log").querySelector(".save .main")?.closest(".save").scrollIntoView({ block: "center" }); // now is the time to look at what to save
}
function listen(said = "") {
  mouth.stop();
  talk.round++;
  $("you").textContent = said;
  mood("listening");
  remember("coach");
  listener.start({
    live: (text) => { $("you").textContent = text; bounce($("voice")); if (talk.state === "listening") mood("listening"); },
    done: heardYou,
    more: () => { talk.merging = Boolean(control); talk.round++; control?.abort(); mood("listening"); }, // they were only thinking: the answer waits and hears it all
    idle: () => { if (talk.state === "listening") mood("listening", t("Take your time. I'm still listening")); },
    lost: () => mood("listening", t("The microphone dropped out. Reconnecting")),
    back: () => mood("listening"),
    stop: (reason) => stopped(reason, () => mood("ready", canHear() ? t("The microphone stopped. Tap the light to go on") : "")),
  }, patience, { stay: true, said });
}
async function heardYou(text, ms, after) {
  talk.heard = true;
  if (isEcho(text, after)) { listen(); return mood("listening", t("That was my own voice. Go on, I'm listening")); }
  $("you").textContent = text; mood("thinking");
  const round = talk.round;
  for (let i = 0; control && i < 100; i++) await new Promise((done) => setTimeout(done, 30)); // the answer they talked over is still closing
  if (round !== talk.round || !talk.on) return;
  send(text, PRACTISED.includes(chat?.mode) ? measure(text, text, ms) : null);
  if (!control) { listener.end(); mood("ready", $("error").textContent || " "); } // Claude isn't available here
}
/* A message that didn't get through is given back in the message box. Speaking goes on from there. */
function givenBack() { const box = $("text"), said = canHear() ? box.value : ""; if (said) { box.value = ""; fit(box); } return said; }
/* The person's turn, without a tap wherever the browser allows it. */
function yourTurn(said = "") {
  if (!talk.on) return;
  if (document.hidden && canHear()) { talk.away = said || givenBack(); return mood("ready", t("Paused while you were away")); }
  if (canHear() === "free" && !talk.tap) return listen(said || givenBack());
  if (canHear()) $("you").textContent = $("text").value;
  mood("ready", canHear() ? t("Your turn. Tap the light and talk") : t("Type below, and I'll answer out loud"));
}
function pauseTalk() { listener.end(); mouth.stop(); talk.round++; mood("ready", t("Paused. Tap the light to go on")); }
/* Why the microphone stopped. Allowing it for the first time reloads the page, so a refusal only counts if the page is still here. */
function stopped(reason, then) {
  if (["not-allowed", "service-not-allowed"].includes(reason)) {
    if (talk.heard) { talk.tap = true; return mood("ready", t("Your turn. Tap the light and talk")); } // allowed, but this browser wants a tap each time
    mood("ready", t("Asking for the microphone"));
    return setTimeout(() => { refused.free = true; then(); hearingChanged(); }, 1500);
  }
  if (["network", "language-not-supported"].includes(reason)) refused.free = true; // the browser can't, dictation may
  then(); hearingChanged();
  if (reason === "audio-capture") mood("ready", t("No microphone was found"));
}
function hearingChanged() {
  $("voice-help").hidden = Boolean(canHear()); $("coach").classList.toggle("typing", !canHear());
  if (!canHear()) mood("ready", t("Type below, and I'll answer out loud"));
  drawHealth({ speak: Boolean(canHear()) });
}
/* A small bounce for each word that arrives, so the person sees that they are heard. */
function bounce(box) { const sun = box.querySelector(".sun"); sun.classList.toggle("a"); sun.classList.toggle("b", !sun.classList.contains("a")); }

$("orb").onclick = () => {
  if (!canHear()) return $("text").focus();
  if (talk.state === "listening") return listener.heard() ? listener.finish() : pauseTalk();
  if (talk.state === "thinking") { listener.end(); return control?.abort(); } // replyEnds gives the turn back, with the same words
  control?.abort(); // interrupting a reply that is still being written
  listen(givenBack());
};
$("talk").onclick = openTalk;
$("talk-now").onclick = openTalk;
$("voice-end").onclick = closeTalk;
$("voice-link").onclick = () => navigator.clipboard.writeText(MIC_LINK).then(() => toast(t("Link copied. Paste it into Chrome or Safari.")), () => toast(MIC_LINK));
/* Looking at another page is a pause, not an end: the conversation goes on when they come back. */
document.addEventListener("visibilitychange", () => {
  if (!talk.on) { if (document.hidden && (listener.active || talk.state === "speaking")) { listener.end(); mouth.stop(); talk.round++; mood("ready"); } return; }
  if (document.hidden) { if (talk.state === "listening") { const said = listener.heard(); listener.end(); talk.round++; yourTurn(said); } return; }
  stayAwake();
  if (talk.away !== null) { const said = talk.away; talk.away = null; yourTurn(said); }
});

/* ---- The coach's side: spoken while it is still being written ---- */
const unmark = (text) => text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/^\s*(#{1,6}|>|[-*])\s+/gm, "").replace(/[*_`|#]/g, "").replace(/\n{2,}/g, "\n");
function replyStarts() { $("voice-next").hidden = true; talk.reply = ++talk.round; talk.said = 0; talk.quiet = false; talk.bye = false; talk.last = Promise.resolve(true); talk.words = ""; $("caption").textContent = ""; mood("thinking"); }
function replyGrows(full, end = false) {
  if (!talk.on || talk.reply !== talk.round) return;
  const rest = full.slice(talk.said), round = talk.round; // counted before marks are taken out, because half a link reads differently
  // The first sentence starts at once; after that, bigger pieces sound smoother.
  const enough = talk.said ? 140 : 40;
  let cut = end ? rest.length : 0;
  if (!end) for (const match of rest.matchAll(/[.!?]["')\]]?(?=\s)|[。！？।]|\n/g)) if (match.index + match[0].length >= enough && !/\[[^\]]*$/.test(rest.slice(0, match.index))) { cut = match.index + match[0].length; break; }
  const piece = unmark(rest.slice(0, cut)).trim();
  if (cut) talk.said += cut;
  if (!piece) return;
  listener.end(); // from here on it would hear the coach
  talk.words += ` ${piece}`;
  if (!canSpeak() || talk.quiet) { $("caption").textContent = unmark(full).trim(); return; }
  const before = talk.last, spoken = mouth.say(piece);
  talk.last = (async () => {
    await before;
    if (round !== talk.round) return false;
    mood("speaking"); $("caption").textContent = piece;
    const result = await spoken;
    if (result === "quiet") talk.quiet = true;
    return result;
  })();
}
const HALT = ["not_granted", "sampling_disabled", "session_expired", "usage_limit"]; // going on would not help
async function replyEnds(full, failed, reason) {
  if (!talk.on || talk.reply !== talk.round) return; // left, or interrupted
  if (failed) {
    $("caption").textContent = failed;
    listener.end();
    if (HALT.includes(reason) || !canHear()) return mood("ready", " ");
    const round = talk.round, sorry = t("I lost the connection for a moment. I kept what you said. Please go on.");
    mood("speaking"); $("caption").textContent = talk.words = sorry;
    await mouth.say(sorry);
    if (round === talk.round) yourTurn();
    return;
  }
  if (!full) return yourTurn(); // they stopped the answer
  replyGrows(full, true);
  const round = talk.round;
  drawWaiting();
  await talk.last;
  if (round !== talk.round || !talk.on) return; // interrupted
  if (!canSpeak() || talk.quiet) $("caption").textContent = unmark(full).trim();
  if (talk.bye && !/[?？]\s*$/.test(full)) { if (!canSpeak() || talk.quiet) await new Promise((done) => setTimeout(done, 4000)); return round === talk.round && closeTalk(); }
  yourTurn();
}
$("voice-pause").onclick = () => { control?.abort(); pauseTalk(); };

/* What the coach suggested keeping. It waits, and the conversation goes on. */
const waitingTurns = () => (chat?.turns || []).filter((turn) => turn.items?.length && !turn.kept);
function drawWaiting() {
  const turns = waitingTurns(), count = turns.reduce((sum, turn) => sum + turn.items.length, 0);
  $("voice-keep").hidden = !count;
  if (!count) $("voice-saves").hidden = true;
  $("voice-keep").textContent = count === 1 ? t("1 thing to save, whenever you like") : t("{n} things to save, whenever you like", { n: count });
  $("voice-keep").setAttribute("aria-expanded", !$("voice-saves").hidden);
  $("voice-saves").replaceChildren(...turns.map((turn) => drawItems(turn, chat)));
}
$("voice-keep").onclick = () => { $("voice-saves").hidden = !$("voice-saves").hidden; drawWaiting(); };

/* Allowing the microphone reloads the page. This brings the person back to where they were. */
function remember(where) { try { sessionStorage.setItem("coach-talk", JSON.stringify({ where, chat: chat?.private ? "" : chat?.id || "", at: Date.now() })); } catch { /* only a convenience */ } }
function comeBack() {
  try {
    const was = JSON.parse(sessionStorage.getItem("coach-talk") || "null");
    sessionStorage.removeItem("coach-talk");
    if (!was || Date.now() - was.at > 90000) return;
    if (was.where === "stage" && data.decks.some((d) => d.id === was.deck)) { show("slides"); return openStage(was.deck, "rehearse"); }
    if (was.where === "room") { const m = data.moments.find((x) => x.id === was.moment); if (!m) return; openRoom(m, was.step); if (was.step === "sort" && was.words) room1.words = was.words; if (was.step === "say") room1.said.say = was.words || ""; if (was.step === "weak") room1.said.weak = was.words || ""; drawRoom(true); return toast(t("The microphone is ready. Tap Speak.")); }
    if (was.where !== "coach") return;
    const found = data.chats.find((item) => item.id === was.chat);
    if (found && !chat) { chat = structuredClone(found); drawChat(); }
    show("coach");
    enterTalk();
    mood("ready", t("The microphone is ready. Tap the light and talk"));
  } catch { /* only a convenience */ }
}
