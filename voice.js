"use strict";
/* Hearing and speaking, wherever this browser allows it. Without them everything still works by typing.
   Hearing: the browser's own speech recognition can listen again by itself, so a conversation needs no taps.
   Where that is refused, Claude's dictation is used, which needs a tap for each answer.
   Speaking: a Claude voice where offered, otherwise the browser's own voice. */
let ears = null, voice = null;
const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
const refused = { free: !Recognizer, ears: false, voice: false, browser: !("speechSynthesis" in window) };
const canHear = () => (!refused.free ? "free" : ears && !refused.ears ? "tap" : "");
const canSpeak = () => Boolean((voice && !refused.voice) || (!voice && !refused.voice && !refused.browser));

let heard = { text: "", ms: 0, since: 0 };
let reading = null; // the button of the reply being read aloud
let catcher = null; // set while a conversation, not the message box, is taking what the dictation hears
const FILLERS = /\b(um+|uh+|erm+|hmm+|you know|sort of|kind of|basically|actually|i mean)\b/gi;
/* Languages such as Japanese and Thai don't put spaces between words, so the browser finds them where it can. */
const countWords = (text) => window.Intl?.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)].filter((part) => part.isWordLike).length
  : text.split(/\s+/).filter((part) => /[\p{L}\p{N}]/u.test(part)).length;

function setUpVoice(dictation, tts) {
  ears = dictation; voice = tts;
  $("mic").hidden = !ears;
  $("aloud").closest("label").hidden = !canSpeak();
  ears?.onPartial(({ text }) => { if (catcher) return catcher.partial(text); $("status").textContent = text; });
  ears?.onFinal(({ text }) => {
    if (catcher) return catcher.final(text);
    const box = $("text");
    heard.text += text;
    box.value = box.value ? box.value + text : text.trimStart();
    fit(box);
  });
  ears?.onState(({ state, reason }) => {
    if (reason === "not_granted" || reason === "unavailable") refused.ears = true;
    if (catcher) return catcher.state(state, reason);
    if (state === "listening") heard.since = Date.now();
    if (heard.since && (state === "finishing" || state === "idle")) { heard.ms += Date.now() - heard.since; heard.since = 0; }
    const on = state !== "idle";
    $("mic").setAttribute("aria-label", on ? t("Stop speaking") : t("Speak into the box"));
    $("mic").setAttribute("aria-pressed", on);
    if (on && state !== "finishing") $("status").textContent = state === "listening" ? t("Listening") : t("Opening the microphone");
    if (!on) {
      if (!control) $("status").textContent = "";
      if (reason === "unavailable") $("mic").hidden = true;
      if (["not_granted", "unavailable"].includes(reason)) $("error").textContent = t("Speaking isn't available here. You can type instead.");
      if (["rate_limited", "upstream_error"].includes(reason)) $("error").textContent = t("The microphone stopped. Try again, or type instead.");
    }
  });
  voice?.onState(({ state, reason }) => {
    if (reason === "not_granted") refused.voice = true;
    if (state !== "idle" || !reading) return;
    if (reason === "replaced") return;
    reading.textContent = t("Listen");
    reading = null;
    if (!control && !ears?.active()) $("status").textContent = "";
  });
}
/* Must run straight from the click, before anything is awaited. */
function micClick() {
  $("error").textContent = "";
  if (ears.active()) return ears.stop().catch(() => {});
  if (reading) mouth.stop();
  ears.start().catch(() => {}); // onState tells the person what happened
}
async function endSpeech() { if (ears?.active()) await ears.stop().catch(() => {}); }

/* How a spoken answer was delivered. Only for words sent exactly as they were heard: once the text is edited, the numbers no longer describe it. */
function takeSpeech(text) {
  const now = heard;
  heard = { text: "", ms: 0, since: 0 };
  return measure(text, now.text, now.ms);
}
function measure(text, said, ms) {
  const count = countWords(said), secs = Math.round(ms / 1000);
  if (count < 15 || secs < 5) return null;
  if (bare(text) !== bare(said)) return { edited: true };
  const pace = Math.round((count / secs) * 60);
  if (pace < 50 || pace > 220) return null; // the words arrived late or all at once, so this says nothing about the person
  return { count, secs, pace, fillers: isEnglish(data.about.language) ? (said.match(FILLERS) || []).length : null };
}
const speechForCoach = (s) => (s?.pace ? `\n\n[Spoken aloud, estimates from a transcript: ${s.count} words in about ${s.secs} seconds, about ${s.pace} words a minute${s.fillers === null ? "" : `, about ${s.fillers} filler words`}. Tone, volume and clarity are unknown.]` : "");
const speechLine = (s) => (s.edited ? t("Edited after speaking, so no pace is shown.") : t("Spoken: {count} words in about {secs} seconds, about {pace} a minute", s) + (s.fillers === null || s.fillers === undefined ? "" : `. ${t("Filler words: about {fillers}", s)}`));

/* ---- Speaking ---- */
const spokenLanguage = () => (words.code !== ENGLISH.code ? words.code : isEnglish(data.about.language) ? (/^en/i.test(navigator.language) ? navigator.language : "en-US") : navigator.language);
const mouth = {
  rest: 0, // until when the browser's voice stands in for Claude's
  /* Says this after whatever is being said. Resolves true when it was spoken, false when it was cut off or could not be. */
  async say(text) {
    if (!text.trim() || !canSpeak()) return false;
    if (!voice || Date.now() < this.rest) return this.browser(text);
    try { await voice.add([{ text: text.slice(0, 2000) }]); return true; }
    catch (error) {
      if (error?.code === "not_granted") refused.voice = true; // their choice, so no other voice takes over
      if (["rate_limited", "unavailable", "upstream_error"].includes(error?.code) && !refused.browser) { // the hour's allowance is used up, or it failed: a long talk goes on in the browser's voice
        this.rest = Date.now() + (error.retryAfterMs || 300000);
        return this.browser(text);
      }
      return error?.reason === "stopped" || error?.reason === "replaced" ? false : "quiet"; // "quiet": say nothing more of this reply
    }
  },
  browser(text) {
    return new Promise((done) => {
      const line = new SpeechSynthesisUtterance(text);
      line.lang = spokenLanguage();
      this.line = line; // some browsers forget a line that nothing holds on to
      let started = false;
      line.onstart = () => { started = true; };
      line.onend = () => done(true);
      line.onerror = () => done(false);
      speechSynthesis.speak(line);
      const ahead = speechSynthesis.pending && speechSynthesis.speaking;
      if (!ahead) setTimeout(() => { if (!started && !speechSynthesis.speaking) { refused.browser = true; done(false); } }, 4000); // no voice here
    });
  },
  /* Phones only allow sound that a tap has started, so a tap wakes the voice up. */
  wake() { if (!voice && !refused.browser) speechSynthesis.speak(new SpeechSynthesisUtterance("")); },
  stop() { if (voice) voice.stop().catch(() => {}); if (!refused.browser) speechSynthesis.cancel(); },
};
function readAloud(node, button) {
  const stop = () => { button.textContent = t("Listen"); reading = null; if (!control) $("status").textContent = ""; };
  if (reading === button) { mouth.stop(); return voice ? undefined : stop(); }
  if (reading) reading.textContent = t("Listen");
  reading = button;
  button.textContent = t("Stop listening");
  $("status").textContent = t("Your coach is speaking.");
  const lines = [...node.children].map((part) => ({ text: part.innerText.trim().slice(0, 2000) })).filter((line) => line.text).slice(0, 100);
  if (!voice) { speechSynthesis.cancel(); Promise.all(lines.map((line) => mouth.browser(line.text))).then(() => { if (reading === button) stop(); }); return; }
  voice.speak(lines).catch((error) => {
    if (reading === button && error?.reason !== "replaced") { button.textContent = t("Listen"); reading = null; }
    if (["not_granted", "unavailable"].includes(error?.code)) { button.hidden = true; $("aloud").closest("label").hidden = true; }
    if (error?.code === "rate_limited") toast(t("Too much listening for now. Try again later."));
  });
}

/* ---- Hearing one answer. Ends by itself after a pause. ---- */
const BLOCKED = ["not-allowed", "service-not-allowed", "language-not-supported"];
const listener = {
  active: false, worked: false,
  /* told: {live(text), done(text, ms, after), stop(reason)}. Must start straight from a tap when canHear() is "tap".
     pause: how long a silence ends the answer, in ms, or a function of the words so far.
     In a conversation (stay), silence and lost connections never end it: it reconnects and waits. It also keeps hearing
     after handing over, until the coach speaks, so that someone who was only thinking can go on: told.more().
     said: words from before an interruption, which this answer continues. */
  start(told, pause, { stay = false, said = "", wait = 15000 } = {}) {
    this.end();
    const run = { told, pause, stay, text: said, live: "", at: Date.now(), first: 0, last: 0, began: 0, timer: 0, tries: 0, sent: 0, over: false };
    this.run = run; this.active = true;
    run.wait = setTimeout(() => { if (run.first) return; if (stay) told.idle?.(); else this.fail(run, "quiet"); }, stay ? 45000 : wait);
    if (canHear() === "free") this.free(run); else this.dictate(run);
  },
  words: (run) => `${run.text} ${run.live}`.replace(/\s+/g, " ").trim(),
  got(run) {
    if (run.over || !this.words(run)) return;
    if (run.sent) { // already handed over: only real extra words count, not a second hearing of the same ones
      if (countWords(this.words(run)) < run.sent + 2) return;
      run.sent = 0; run.told.more();
    }
    run.first ||= Date.now(); run.last = Date.now();
    run.told.live(this.words(run));
    clearTimeout(run.timer);
    run.timer = setTimeout(() => this.finish(), typeof run.pause === "function" ? run.pause(this.words(run)) : run.pause);
  },
  free(run) {
    if (run.over) return;
    const ear = (run.ear = new Recognizer()), before = run.text, began = Date.now();
    ear.continuous = !/Android/i.test(navigator.userAgent); // Android repeats earlier words when it listens without a break
    ear.interimResults = true; ear.lang = spokenLanguage();
    ear.onstart = () => { if (run.lost && !run.over) { run.lost = false; run.told.back?.(); } };
    ear.onspeechstart = () => { run.began ||= Date.now(); };
    ear.onresult = ({ results }) => {
      if (run.over) return;
      this.worked = true; run.tries = 0;
      const parts = [...results];
      run.text = `${before} ${parts.filter((part) => part.isFinal).map((part) => part[0].transcript).join(" ")}`;
      run.live = parts.filter((part) => !part.isFinal).map((part) => part[0].transcript).join(" ");
      this.got(run);
    };
    ear.onerror = ({ error }) => { run.error = error; };
    ear.onend = () => {
      if (run.over) return;
      const error = run.error; run.error = "";
      if (BLOCKED.includes(error)) return this.fail(run, error);
      if (run.live) { run.text += ` ${run.live}`; run.live = ""; }
      const broken = ["audio-capture", "network"].includes(error);
      if (!broken && Date.now() - began >= 400) { run.tries = 0; return this.free(run); } // it stopped after a phrase; keep listening until the pause is long enough
      run.tries++;
      this.lost(run, error || "network", broken);
    };
    try { ear.start(); } catch { run.tries++; this.lost(run, "network", true); }
  },
  /* The browser stopped hearing. A conversation that has worked before reconnects, for as long as it takes. */
  lost(run, reason, broken) {
    const patient = run.stay && this.worked && !(reason === "audio-capture" && run.tries > 12);
    if (!patient && (broken || run.tries > 3)) return this.fail(run, reason);
    if (run.tries > 1) { run.lost = true; run.told.lost?.(); }
    run.again = setTimeout(() => this.free(run), Math.min(8000, 150 * 2 ** run.tries));
  },
  dictate(run) {
    catcher = {
      partial: (text) => { run.live = text; this.got(run); },
      final: (text) => { run.text += text; run.live = ""; this.got(run); },
      state: (state, reason) => { if (state === "idle" && !run.over && !run.ending) this.words(run) ? this.finish() : this.fail(run, reason); },
    };
    ears.start().catch((error) => { if (!run.over) this.fail(run, error?.code); });
  },
  /* The person has finished: hand over what was heard. */
  async finish() {
    const run = this.run;
    if (!run || run.over || run.ending || run.sent) return;
    const goesOn = run.stay && !catcher;
    run.ending = !goesOn;
    if (catcher) await ears.stop().catch(() => {}); // the last words are still arriving
    if (run.over) return;
    const text = this.words(run), ms = run.last - (run.began || run.first), after = run.first ? run.first - run.at : Infinity;
    if (goesOn && text) { clearTimeout(run.timer); run.sent = countWords(text); } else this.end();
    text ? run.told.done(text, ms, after) : run.told.stop("quiet");
  },
  heard() { return this.run ? this.words(this.run) : ""; },
  fail(run, reason) { if (run.over) return; this.end(); run.told.stop(reason || "stopped"); },
  end() {
    const run = this.run;
    this.run = null; this.active = false;
    if (!run || run.over) return;
    run.over = true;
    clearTimeout(run.timer); clearTimeout(run.wait); clearTimeout(run.again);
    try { run.ear?.abort(); } catch { /* already stopped */ }
    if (catcher) { catcher = null; if (!run.ending) ears.stop().catch(() => {}); }
  },
};
