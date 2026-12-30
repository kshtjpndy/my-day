"use strict";
/* The one box, behind the plus of every page. Whatever somebody writes or says goes to the place it belongs: a task, the coach or a meeting. Slides are made under Slides only.
   The rules here are plain and run in the page. Where they aren't sure, nobody guesses: the places are offered. Nothing is sent
   anywhere before the arrow or one of the places is tapped, and the line under the box says where it would go. */
const BOX_DO = /^(call|phone|ring|send|ask|email|mail|message|write|finish|complete|review|check|book|order|buy|pay|fix|read|reply|answer|submit|share|follow up|remind|update|draft|decide|discuss|talk to|speak to|agree|confirm|collect|clean|tidy|file|sign|approve|close|open|test|run|look (at|into)|find|get|give|bring|add|remove|move|cancel|renew|arrange|organi[sz]e|invite|prepare|plan|set up|schedule|create|make|build|start|begin|try|learn|go to|register|apply|upload|download|print|note|chase|compare|collate|document|publish|present|train|hire|onboard|return|sort out|work on)\b/;
const BOX_DECK = /\b(presentation|powerpoint|pptx?|slides?|slide deck|deck)\b/, BOX_MEET = /\b(meeting|call|1:1|one[- ]on[- ]one|one[- ]to[- ]one|catch[- ]?up|stand[- ]?up|sync|interview|workshop|townhall|town hall|appointment)\b/;
/* What comes before the task itself: "add a task to", "remind me to", "I need to". */
const BOX_LEAD = /^\s*(?:please\s+)?(?:(?:can|could) you\s+(?:please\s+)?)?(?:(?:add|create|make|note)\s+(?:me\s+)?(?:a\s+)?(?:new\s+)?(?:task|to-?do|reminder)(?:\s+(?:to|for)|\s*:)?|remind me (?:to|about)|to-?do\s*:|task\s*:|i (?:need|have|want) to remember to)\s+/i;
const BOX_MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)", BOX_DATE = `(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)? ${BOX_MONTH}|${BOX_MONTH} \\d{1,2}(?:st|nd|rd|th)?)`;
const BOX_DAY = new RegExp(`\\b(?:tonight|${BOX_DATE})\\b`), BOX_FEEL = /\b(nervous|worried|anxious|stressed|afraid|scared|stuck|unhappy|overwhelmed|struggling|frustrated|not sure|unsure)\b/;
/* "A short presentation", "ten slides", "a 1 hour presentation". With "the" it is one that is there already, so that isn't a new one. */
const BOX_NEW = "(?:(?:a|an|some)\\s+)?(?:(?:new|short|quick|long|good|great|simple|strong)\\s+)*(?:\\d+[- ]?(?:minutes?|mins?|hours?|slides?)\\s+(?=\\S))?(?:\\d+\\s+)?(?:slide deck|presentation|powerpoint|slides|deck)\\b", BOX_ON = " (?:about|on|covering|explaining|that explains?|which explains?)\\b";
const BOX_MAKE = new RegExp(`^(?:(?:can|could) you |(?:i want|i would like|i'd like)(?: you)?(?: to)? |i have to |let's )?(?:(?:make|create|build|design|generate|do)(?: me| us)? ${BOX_NEW}(?! (?:reviews?|templates?|shorter|longer|better)\\b)|(?:prepare|draft|write)(?: me| us)? ${BOX_NEW}${BOX_ON})`), BOX_NAMED = new RegExp(`^(?:(?:i want|i need|i would like|i'd like) )?${BOX_NEW}(?:${BOX_ON}|$)`);
/* A meeting is a name, not something to do: "Sync with finance", but not "sync the data" or "stand up the server". */
const BOX_PRE = "^(?:(?:a|the|my|our|weekly|monthly|daily|quarterly|team|status|project|review|board|first|new)\\s+)*", BOX_ONE = new RegExp(`${BOX_PRE}(?:1:1|one[- ]on[- ]one|one[- ]to[- ]one)\\b(?! (?:notes|minutes|prep|template|questions|agenda)\\b)`), BOX_WHEN = `(?: (?:with|at|every|tonight|${BOX_DATE}|\\d{1,2}(?:[:.]\\d\\d|\\s?[ap]m)|in \\d+ (?:days?|weeks?)|on (?:${BOX_DATE}|the \\d+)|(?:next|this) (?:week|month|\\w+day))\\b|[,:.]|$)`;
const BOX_MEETS = new RegExp(`${BOX_PRE}(?:(?:meeting|catch[- ]?up|stand[- ]?up|sync|interview|workshop|town ?hall|appointment)${BOX_WHEN}|call with\\b|(?:meeting|workshop|town ?hall) (?:on|about)\\b)`);
/* Something is said about a meeting or slides that are there already. */
const BOX_SAYS = /\b(is|are|isn't|aren't|was|were|wasn't|weren't|has|have|had|needs?|must|should|went|goes|looks?|from|reuse|cancell?ed|postponed|moved|didn't|doesn't|don't)\b/;
/* "" means: not sure. */
function boxRoute(text) {
  const rows = String(text || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean); if (!rows.length) return "";
  if (rows.length > 1) return rows.every((x) => x.length <= 160 && !/\?$/.test(x)) ? "task" : ""; // a list: every line is shown before anything is saved
  const x = rows[0].toLowerCase().replace(/’/g, "'").replace(/^(please|pls|hey|hi|ok|okay|so|and|also|well)[\s,]+/, ""), due = /\b(due|by|until|before)\s+(today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d|the end|next)/.test(x), dated = due || BOX_DAY.test(x), asks = /\?$/.test(x);
  if (/^plan (?:(?:my|the) day(?: (?:today|tomorrow|with me|for me|around)\b.*)?|today|tomorrow)(?:[.!:,;].*)?$/.test(x)) return "day"; if (/^(review|look back (at|on)|close) (my |the |this )?week( with me)?[.!]?$/.test(x)) return "week"; if (/^(?:(?:read|take|use|add|import|here is|here's|from)\s+)?(?:(?:a|the|my)\s+)?(?:photo|picture|screenshot)\s+(?:of|from)\s+(?:(?:my|the|today's|todays)\s+)*calendar[.!]?$/.test(x) || /^(?:add|import|read|bring in)\s+(?:(?:my|all|today's|todays|the)\s+)*(?:meetings|calendar)(?: (?:for )?today| from (?:a |my )?(?:photo|picture|screenshot|calendar))?[.!]?$/.test(x)) return "photo";
  if (BOX_LEAD.test(rows[0])) return "task"; if ((/^(practi[sc]e|rehearse)\b/.test(x) && !dated) || /^(i want to |i need to |i'd like to )?(improve|be better|get better|work on) .*\bskills?\b/.test(x) || (/^(i|i'm|my|we)\b/.test(x) && BOX_FEEL.test(x)) || /\bhelp me[.!]?$/.test(x)) return "coach";
  if (BOX_MAKE.test(x)) return "task"; if (BOX_NAMED.test(x)) return dated || BOX_SAYS.test(x) ? "" : "task"; // something to do; the line below the box says where slides are made
  if (/^(can|could|will|would) you (please )?(send|call|phone|ring|email|mail|book|pay|buy|order|submit|forward|print|remind|invite)\b/.test(x)) return ""; // the coach can't do these; a note of it may be meant
  if (/^(i've|i have|i've got|i have got) to\b/.test(x)) return "task";
  if (asks || /^(how|what|why|which|who|(when|where) (do|does|did|is|are|am|was|can|could|should|would|will|to)|do (i|you|we|they)|(should|shall|can|could|would|does|did|is|are|am|will) (i|you|we|they|he|she|it|my|the|this|that|there)|help me|tell me|explain|advise|teach me|coach me|i feel|i need (help|advice)|i want (help|advice|to (talk|understand|know|learn|become|grow|get better)))\b/.test(x)) return "coach";
  if (/^(i am|i'm|i've|i have a (problem|question)|i don't|i can't|my (boss|manager|leader|goal|career|team))\b/.test(x)) return dated || /\b(wants?|needs?|ask(s|ed)|expects?)\b/.test(x) ? "" : "coach"; // "my manager wants the numbers by friday" can be a task as well
  if (BOX_DECK.test(x) && !BOX_DO.test(x)) return "";
  if (/^(set up|schedule|arrange|organi[sz]e|plan|prepare)\b/.test(x) && BOX_MEET.test(x)) return ""; // the meeting itself, or the work of arranging it?
  if (BOX_ONE.test(x) || BOX_MEETS.test(x)) return BOX_SAYS.test(x) ? "" : "meeting"; if (/^(meeting|1:1|catch[- ]?up|stand[- ]?up|sync|interview|workshop|town ?hall|appointment)\b/.test(x)) return "";
  if (BOX_DO.test(x) || /^(do|i (need|have) to|i must)\b/.test(x) || due || /(^|\s)(![0-4]|[@#][\p{L}\p{N}]|\d+\s?(m|min|h|hours?)$)/u.test(x)) return x.length <= 300 ? "task" : "";
  return "";
}
const BOX_GOES = { task: w("Goes to your tasks"), coach: w("Goes to your coach"), meeting: w("Goes to your meetings"), day: w("Plans the day with this"), week: w("Opens the review of your week"), photo: w("Reads your meetings from a picture") };
/* Words that ask for slides are kept as a task, and the person hears where slides are made. */
const boxSlides = (text) => { const x = text.trim().toLowerCase().replace(/^(please|pls)\s+/, ""); return !/\n/.test(x) && (BOX_MAKE.test(x) || BOX_NAMED.test(x)); };
const box1 = { ask: false, wait: false, slot: null, wish: null, picked: {} }; // slot: the free time or the day it was opened from. ask: they tapped the arrow and it wasn't clear where to. wait: the last spoken words are still arriving. picked: what was tapped on the card (quick.js)
/* One short line that isn't plainly for another place is something to add: it is shown first, and the other places stay one tap away. */
const boxLine = (text) => { const x = text.trim(); return Boolean(x) && x.length <= 160 && !/\n|\?$/.test(x) && /\p{L}/u.test(x) && workReady(); };
const boxTo = (text = $("box-text").value) => boxRoute(text) || (text.trim() && (box1.slot || boxLine(text)) ? "task" : "");
function openBox(slot = null) { const add = $("add"); box1.slot = slot; box1.picked = {}; $("box-ask").textContent = slot?.part ? (slot.part === "morning" ? t("What do you want to do in the morning?") : slot.part === "evening" ? t("What do you want to do in the evening?") : t("What do you want to do?")) : !slot ? t("What do you want to do?") : slot.life ? t("What do you want to do for yourself?") : slot.from !== undefined ? t("What will you do at {time}?", { time: Lead.clockText(slot.from) }) : slot.date === leadToday() ? t("What has to be done today?") : t("What has to be done on {day}?", { day: nice(slot.date, { weekday: "long" }) }); $("box-life").checked = Boolean(slot?.life); if (!add.open) { add.showModal(); add.append($("toast")); } drawBox(); fit($("box-text")); $("box-text").focus(); }
/* What was typed stays in the box until something has taken it. */
function closeBox() { const add = $("add"); if (!add.open) return; boxQuiet(); add.close(); document.body.append($("toast")); box1.slot = null; box1.picked = {}; }
function drawBox() {
  const text = $("box-text").value, to = boxTo(text), says = !loaded ? "" : box1.ask && !to && text.trim() ? t("Where should this go? Tap one.") : to ? t(BOX_GOES[to]) : ""; if ($("box-goes").textContent !== says) $("box-goes").textContent = says;
  $("box-to").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.to === to))); $("box-to").classList.toggle("asks", says !== "" && !to); $("box-to").querySelector('[data-to="coach"]').hidden = !text.trim() || !["", "coach"].includes(boxRoute(text)); // the coach is offered for words that may be a question
 
  if (ears && !refused.ears && !$("box-mic").childElementCount) $("box-mic").append(...micFor($("box-text"), "box-speak", { look: "round quiet", icon: "i-mic" })); if (refused.ears) $("box-mic").replaceChildren(); drawWish();
}
/* Once, for somebody who knows the app as it was: where things are now. */
function drawNews() {
  const box = $("news"); box.hidden = data.about.news === "s4" || (ALONE && !data.hasAbout); if (box.hidden || box.childElementCount) return; const list = el("ul"), row = el("div", "row");
  [t("Your day stands there as blocks of time. What has no day yet waits under Backlog, and one tap gives it the next free time."), t("The line at the bottom takes whatever you want to do, on every page, and shows it to you first."), t("Your layouts and the text size are behind the small sign at the top right.")].forEach((x) => list.append(el("li", "", x))); row.append(leadButton(t("Got it"), (b) => { b.disabled = true; keepAbout({ news: "s4" }).then((ok) => { b.disabled = false; if (ok) { data.about.news = "s4"; drawNews(); drawFront(); } }); })); box.append(el("h2", "", t("This page is simpler now")), list, row);
}
const boxEmpty = () => { $("box-text").value = ""; box1.ask = false; box1.picked = {}; fit($("box-text")); drawBox(); };
/* Spoken words go on arriving until listening has really ended. */
async function boxQuiet() { if (ears?.active() && micFor.at === "box-speak") await Promise.race([ears.stop().catch(() => {}), new Promise((done) => setTimeout(done, 2500))]); } // if listening never answers, the box goes on without it
/* What keeps the words here instead of sending them to the coach. A private chat is kept nowhere, so it is never replaced by this. */
const boxStays = () => (control ? t("Your coach is still answering. Your words stay here.") : !sample ? t("Your coach can't be reached here. Your words stay in the box.") : chat?.private && chat.turns.length ? t("A private chat is open in Coach, and it isn't kept anywhere. Tap \"New chat\" there first. Your words stay here.") : "");
/* Planning the day: the words in the box go along, unless they are plainly for another place. */
async function boxDay() { await boxQuiet(); const text = $("box-text").value.trim(), goes = text && ["", "day"].includes(boxRoute(text)), why = goes ? boxStays() : ""; if (why) return toast(why); if (control) return show("coach"); if (goes) boxEmpty(); return planDay(goes ? text : ""); }

/* Sends the words to a place. An empty box simply opens it. The box is only emptied by what has taken the words. */
async function boxGo(to) {
  if (box1.wait) return; box1.wait = true; try { await boxQuiet(); } finally { box1.wait = false; }
  const box = $("box-text"), text = box.value.trim(); if (!loaded) return toast(t("Your notes are still loading. Try again in a moment."));
  if (to === "task") { if (!text) { box.focus(); return; } if (text.length > 300 && !/\n/.test(text)) return sample ? leadAsk({ words: text }) : leadRows(text, { box }); if (/\n/.test(text)) return leadRows(text, { box }); if (!(await quickGo(text, box))) await leadCapture(box, $("box-go"), boxTask(text), box1.slot); if (!box.value.trim()) closeBox(); return; }
  if (to === "meeting") return leadMeeting("", { ...(text ? boxMeeting(text) : {}), ...(box1.slot && { date: box1.slot.date, ...(box1.slot.from !== undefined && { from: box1.slot.from }) }) }, text ? box : null);
  if (to === "week") { openWeek(); return boxEmpty(); } if (to === "photo") { snapOpen(); return boxEmpty(); }
  if (to === "day") return boxDay();
  const why = text ? boxStays() : ""; if (why) return toast(why); if (text) { boxEmpty(); chat = null; $("web").checked = false; drawQuery(""); drawChat(); show("coach"); return send(text); } show("coach");
}
/* "Remind me to call the bank tomorrow": the task without what leads to it, and a clear day at its end as its due date. The note that it is saved names the day.
   Where the day belongs to the thing itself ("Black Friday", "the recap of monday", "tell them I am off on monday", "the note Ravi wrote on monday"), the words stay as they are. */
const BOX_HOLDS = /\b(next|last|this|that|every|each|from|since|after|before|for|and|or|to|about|of|than|with|between|the|a|black|good|cyber|easter|casual|\w+'s)$/i, BOX_TOLD = /\b(that|when|who|what|which|where|why|how|whether|if|i|we|they|he|she|you|i'm|we're|is|are|was|were|will|be|had|has|have|did|does|said|wrote|sent|gave|made|went|came|took|got|held|met|found|left|saw|told|brought|built|began|spoke|ran|lost|won|starts?|presents?|leaves?|happens?|\w{3,}ed)\b/i, BOX_TAIL = new RegExp(`\\s+(by (?:the )?(?:end of )?|on |until |due )?(${BOX_DATE})$`, "i");
function boxTask(text) {
  const plain = text.replace(BOX_LEAD, "").replace(/[.!\s]+$/, "") || text, tail = plain.match(BOX_TAIL), front = tail ? plain.slice(0, tail.index) : "", told = tail && !/^(by|until|due) /i.test(tail[1] || "") && (BOX_TOLD.test(front) || !/\s/.test(front.trim()));
  const out = tail && !BOX_HOLDS.test(front) && !told && LeadText.readDay(tail[2], leadToday()) ? `${front} due ${tail[2]}` : plain; return out[0].toUpperCase() + out.slice(1);
}
/* The day, if it is written in a clear form. "Next monday" can mean two days, and "the 5th" isn't read, so there the person chooses. A long text stays whole, in the notes. */
const BOX_ANY = new RegExp(`\\b(?:on )?(${BOX_DATE}|in \\d{1,3} (?:day|week)s?|mon|tues?|wed|thu(?:rs?)?|fri)\\b`, "i"), BOX_VAGUE = new RegExp(`\\b(?:(?:next|last|this|every|each)\\s+(?:week|month|quarter|\\w+day|${BOX_MONTH})|(?:on |by )?the \\d{1,2}(?:st|nd|rd|th)|${BOX_MONTH}(?= the \\d)|in \\d+ months?|\\d{1,2}[/.]\\d{1,2})\\b`, "i");
function boxMeeting(text) {
  const q = quickRead(text); if (q?.from !== undefined && !q.each && !BOX_VAGUE.test(text)) { const now = q.from < planClock(), title = q.title.slice(0, 200); return { title, date: q.date || (now ? Lead.plus(leadToday(), 1) : leadToday()), from: q.from, ...(q.mins && { mins: q.mins }) }; }
  const vague = BOX_VAGUE.test(text), found = vague ? null : text.match(BOX_ANY), read = found ? LeadText.readDay(found[1], leadToday()) || "" : "", date = found ? read : vague ? "" : leadToday();
  const bare1 = (read ? text.replace(found[0], " ") : text).replace(/^\s*(add|note)\s+/i, "").replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim() || text.trim(), title = bare1[0].toUpperCase() + bare1.slice(1);
  return title.length > 200 ? { title: `${title.slice(0, 190).replace(/\s+\S*$/, "")}…`, date, notes: text } : { title, date };
}
$("box-form").onsubmit = async (event) => { event.preventDefault(); if (box1.wait) return; box1.wait = true; try { await boxQuiet(); } finally { box1.wait = false; } const text = $("box-text").value, to = boxTo(text); if (!text.trim()) return $("box-text").focus(); if (box1.wish) { const first = $("box-picks").querySelector("button"); return first ? first.focus() : void wishRun(box1.wish.run, $("box-yes")); } if (to) return void boxGo(to); box1.ask = true; drawBox(); $("box-to").querySelector("button").focus(); };
$("box-text").oninput = () => { if (!$("box-text").value.trim()) { box1.ask = false; box1.picked = {}; } fit($("box-text")); drawBox(); };
$("box-text").onkeydown = (event) => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer:fine)").matches) { event.preventDefault(); $("box-form").requestSubmit(); } };
$("box-to").onclick = (event) => { const b = event.target.closest("[data-to]"); if (b) boxGo(b.dataset.to); }; $("box-life").onchange = () => { box1.picked.life = $("box-life").checked; drawBox(); };
const boxFrom = () => (tab === "today" && planDate() > leadToday() ? { date: planDate() } : null); $("nav-add").onclick = () => openBox(boxFrom()); $("bar-mic").onclick = () => { openBox(boxFrom()); $("box-mic").querySelector("button")?.click(); }; $("add-close").onclick = closeBox; $("add").addEventListener("cancel", (event) => { event.preventDefault(); closeBox(); }); $("add").onclick = (event) => { if (event.target === $("add")) closeBox(); };
