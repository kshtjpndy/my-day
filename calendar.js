"use strict";
/* The person's own Google Calendar, through the connector they have in Claude. Two ways, and never more than that:
   - Reading: the next five weeks. Meetings stand in Plan and take their time from the free hours. Titles stay in this window; only the times are kept
     (coach/calendar), so that a phone that can't reach the calendar still knows when the person is busy.
   - Writing: only after a tap, and only entries that this page made itself are ever changed or taken out. Nobody is invited or told.
   The names of the tools and their fields are the ones of Google's reference (Calendar MCP server, March 2026). */
const CAL = "Google Calendar", CAL_LONG = 35, CAL_AGE = 5 * 60000, CAL_LEAD = [0, 5, 10, 15, 30, 60];
const cal1 = { mcp: null, events: null, at: 0, whole: true, trouble: null, busy: null, tried: 0, lists: null, days: null, from: [], making: new Set(), stuck: new Set(), follows: false, offer: null, wrote: 0, missed: new Set() }; // events: as read in this window, null before. whole: all of the time was read. from: what days was worked out from
const calNote = () => data.calendar || {}, calOn = () => !lead.demo && !visitor && calNote().on === true, calCan = () => calOn() && Boolean(cal1.mcp), calPuts = () => Object.entries(calNote().puts || {}).filter(([, x]) => x), calKeep = (patch) => vKeep(patch, "calendar");

/* ---- Asking the connector ---- */
/* What can have happened although no answer came. After such an error nothing is sent a second time by itself. */
const CAL_SURE = ["needs_reauth", "server_not_connected", "selection_required", "server_not_found", "not_in_manifest", "blocked_by_policy", "self_only", "approval_required", "tool_error", "bad_request", "not_granted", "capability_disabled", "capability_removed", "transform_error", "consent_required", "held_export"];
const CAL_WHY = {
  needs_reauth: w("Google wants you to sign in again. In Claude, open Settings, then Connectors, and connect Google Calendar once more."), server_not_connected: w("Google Calendar isn't connected to your Claude yet. In Claude, open Settings, then Connectors, choose Google Calendar and connect it. Then come back and try again."),
  selection_required: w("Your Claude has more than one Google Calendar. Try again and choose one when Claude asks."), approval_required: w("Claude needs your permission for this. Try again and allow it when Claude asks."), blocked_by_policy: w("Your calendar isn't available to this page."), tool_error: w("Google Calendar refused this."), odd: w("The answer of your calendar can't be read here."),
  none: w("Your calendar can't be reached from here. Open this page in a browser on a computer, signed in to Claude."), quiet: w("Google Calendar didn't answer. Try again in a moment."),
};
Object.assign(CAL_WHY, { server_not_found: CAL_WHY.server_not_connected, consent_required: CAL_WHY.approval_required, not_in_manifest: CAL_WHY.approval_required, not_granted: CAL_WHY.none, capability_disabled: CAL_WHY.none, capability_removed: CAL_WHY.none, held_export: CAL_WHY.none });
const calWhy = (e) => t(CAL_WHY[e?.code] || CAL_WHY.quiet);
/* What a tool answered. Empty fields are left out by the server, so an empty calendar has no list at all. */
async function calCall(tool, input) {
  if (!cal1.mcp) throw { code: "none" }; let got; try { got = await cal1.mcp.callTool(CAL, tool, input, { cache: false }); } finally { if (!/^list_/.test(tool)) cal1.wrote = Date.now(); } let body = got?.structuredContent ?? got?.payload; if (typeof body === "string" || body === undefined) try { body = JSON.parse(body ?? got.content.find((x) => x.type === "text").text); } catch { throw { code: "odd" }; }
  if (!plain(body)) throw { code: "odd" }; return body;
}

/* ---- Reading ---- */
/* A moment as Google gives it: a day and a minute where the person is. */
function calWhen(x, zone) {
  if (!plain(x)) return null; if (isDay(x.date)) return { day: x.date, min: 0, all: true }; const text = string(x.dateTime, 40), wall = text.match(/^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?$/); if (!wall || !isDay(wall[1])) return null;
  if (!wall[4]) return { day: wall[1], min: Number(wall[2]) * 60 + Number(wall[3]) }; const ms = Date.parse(text); return Number.isFinite(ms) ? Lead.local(ms, zone) : null;
}
/* One entry, in a form the page can trust. Declined, cancelled and free ones aren't meetings. */
function calRead1(e, zone, home = "") {
  if (!plain(e) || !string(e.id, 1100) || e.status === "cancelled") return null; const from = calWhen(e.start, zone), to = calWhen(e.end, zone) || from; if (!from) return null; const me = (Array.isArray(e.attendees) ? e.attendees : []).find((x) => x?.self);
  return { id: string(e.id, 1100), series: string(e.recurringEventId, 1100), home, title: string(e.summary, 200).trim(), url: /^https:\/\/([\w-]+\.)*google\.com\//.test(e.htmlLink || "") ? e.htmlLink : "", from, to, all: Boolean(from.all), out: me?.responseStatus === "declined", free: e.availability === "AVAILABILITY_FREE" || e.transparency === "transparent", asked: me?.responseStatus === "needsAction" };
}
const calMade = (e) => calPuts().find(([, x]) => x.e === e.id || x.e === e.series); // the entry of this page that it is, if it is one
/* The pieces of an entry on each day: one that goes past midnight stands on both. */
function calPieces(e) { const out = []; for (let d = e.from.day, i = 0; d <= e.to.day && i < 60; d = Lead.plus(d, 1), i++) { const from = d === e.from.day ? e.from.min : 0, to = d === e.to.day ? e.to.min : 1440; if (e.all ? d < e.to.day || d === e.from.day : to > from) out.push({ day: d, from, to, e }); } return out; }
/* Every day that is known, with its meetings. From this window if it could read, else the times of the last time. */
function calDays() {
  if (!calOn()) return null; const now = [cal1.events, data.calendar]; if (cal1.days && now.every((x, i) => x === cal1.from[i])) return cal1.days; const days = {}; cal1.from = now;
  if (cal1.events) { for (let i = 0; i < CAL_LONG; i++) days[Lead.plus(cal1.day, i)] = []; for (const e of cal1.events) if (!e.out && !(e.free && !e.all) && !calMade(e)) for (const x of calPieces(e)) days[x.day]?.push(x); }
  else for (const { d, b } of calNote().seen || []) days[d] = b.flatMap((from, i) => (i % 2 ? [] : [{ day: d, from, to: b[i + 1], e: null }]));
  return (cal1.days = days);
}
/* For the rules of the free time: only spans, no words. All-day entries take no hours; what they mean only the person knows. */
function calOuter() { const days = calDays(); if (!days) return null; if (cal1.outerOf !== days) { cal1.outerOf = days; cal1.outer = Object.fromEntries(Object.entries(days).map(([d, list]) => [d, list.filter((x) => !x.e?.all).map((x) => [x.from, x.to])])); } return cal1.outer; }
/* The meetings of a day for Plan. What was typed in by hand, or noted here for the same time, stands there already. */
function calMeets(date, others = []) {
  return (calDays()?.[date] || []).flatMap((x) => { if (!privHidden() || !privSign(x.e?.title || "")) return [x]; const b = !x.e.all && privBlock(leadRaw(), date, x.from, x.to - x.from); return b ? [{ priv: b, from: x.from, to: x.to }] : []; }).filter((x) => x.e?.all || !others.some((y) => y.from === x.from && (y.id ? true : y.mins === x.to - x.from))).map((x) => (x.priv ? privMeet(x.priv) : { kind: "meet", key: `cal:${x.e?.id || x.from}`, title: x.e ? x.e.title || t("Meeting") : t("Busy"), cal: x.e || true, date, ...(x.e?.all ? { mins: null } : { from: x.from, mins: x.to - x.from }) }));
}
/* The next meeting of today, for the top of the page. */
const calNext = (day1) => { const x = day1.meets.filter((y) => y.from > planClock()).sort((a, b) => a.from - b.from)[0]; return x ? t("Next: {time}, {what}", { time: Lead.clockText(x.from), what: planTitle(x.title, 40) }) : ""; };
/* The free time of now, when a meeting ends it: how long it is, and one task that fits. A tap gives the task this time. */
function calFits(li, gap, day1) {
  const meet = day1.meets.find((x) => x.from === gap.from + gap.free), from = Math.ceil(gap.from / 5) * 5, room = gap.from + gap.free - from; if (!meet) return; const free = li.querySelector(".free"), one = day1.list.find((x) => x.kind === "item" && x.from === undefined && !x.guess && between(x.mins, 5, room) && Lead.isMine(x.one)); free.lastChild.textContent = t("{time} free until {when}", { time: leadLong(gap.free), when: Lead.clockText(meet.from) });
  if (one) { const b = leadButton("", (n) => leadTry(n, { op: "take", id: one.id, date: day1.date, from, mins: one.mins }, { said: t("The time is set.") }), "cal-fit"), top = one.key === day1.main?.key; b.append(top ? t("Set it for {time}", { time: Lead.clockText(from) }) : t("This fits: {title}", { title: planTitle(one.title, 50) })); if (top) b.setAttribute("aria-label", t("This fits: {title}", { title: one.title })); else b.append(el("small", "", leadLong(one.mins))); li.classList.toggle("is-top", top); b.dataset.keep = "calfit"; li.append(b); }
}
async function calList(id, day, zone) {
  const out = []; let token = ""; for (let page = 0; page < 8; page++) { const got = await calCall("list_events", { ...(id && { calendarId: id }), startTime: `${day}T00:00:00`, endTime: `${Lead.plus(day, CAL_LONG)}T00:00:00`, timeZone: zone, pageSize: 250, orderBy: "startTime", ...(token && { pageToken: token }) }); if (got.events !== undefined && !Array.isArray(got.events)) throw { code: "odd" }; out.push(...(got.events || []).map((e) => calRead1(e, zone, id)).filter(Boolean)); token = string(got.nextPageToken, 4000); if (!token) return { list: out, whole: true }; } return { list: out, whole: false };
}
/* Reads the calendar once. Two askers get the same answer. first: before the person has switched it on. */
function calLook({ first = false, from = calNote().from || [] } = {}) {
  if (cal1.busy) return cal1.busy; if (!first && !calCan()) return Promise.resolve(false); const zone = leadState().settings.zone, day = leadToday(); cal1.tried = Date.now();
  cal1.busy = (async () => { try { let got, began, turns = 0; do { began = Date.now(); got = []; for (const id of ["", ...from]) got.push(await calList(id, day, zone)); } while (cal1.wrote >= began && ++turns < 3); /* something was changed while it was read: once more */ const seen = new Set(); Object.assign(cal1, { events: got.flatMap((x) => x.list).filter((e) => !seen.has(e.id) && seen.add(e.id)), whole: got.every((x) => x.whole), at: Date.now(), day, trouble: null }); return true; }
    catch (e) { cal1.trouble = plain(e) || e?.code ? e : { code: "quiet" }; if (["needs_reauth", "server_not_connected", "server_not_found", "blocked_by_policy", "approval_required", "consent_required", "not_in_manifest"].includes(e?.code)) cal1.events = null; return false; } finally { cal1.busy = null; } })();
  return cal1.busy.then(async (good) => { if (good && !first) await calSettle(); if (loaded) drawToday(); return good; });
}
/* Keeps the times for the phone, and forgets entries of this page that the person took out of the calendar there. */
async function calSettle() {
  if (!calOn() || !cal1.events) return; const gone = cal1.whole ? calPuts().filter(([k, x]) => !cal1.making.has(k) && (x.what === "habit" || (x.date >= cal1.day && x.date < Lead.plus(cal1.day, CAL_LONG))) && !cal1.events.some((e) => e.id === x.e || e.series === x.e)).map(([k]) => k) : [], sure = gone.filter((k) => cal1.missed.has(k)), old = calPuts().filter(([, x]) => x.what !== "habit" && x.date < Lead.plus(leadToday(), -30)).map(([k]) => k), puts = Object.fromEntries([...sure, ...old].map((k) => [k, null])); cal1.missed = new Set(gone); // missing twice in a row, so that another window that is just putting something in isn't misread
  const seen = Object.entries(calDays()).map(([d, list]) => ({ d, b: list.filter((x) => !x.e?.all).slice(0, 40).flatMap((x) => [x.from, x.to]) })), same = JSON.stringify(seen) === JSON.stringify(calNote().seen); if (same && !Object.keys(puts).length && Date.now() - (calNote().at || 0) < 6 * 3600000) return;
  await calKeep({ seen, at: cal1.at, ...(Object.keys(puts).length && { puts }) });
}
/* When the page opens, comes back to the front, or has been open for a while. After a failure it waits as long as after a success. */
function calWake() { if (loaded && workReady() && calCan() && !cal1.busy && !document.hidden && Date.now() - Math.max(cal1.at, cal1.tried) > CAL_AGE) calLook(); }
document.addEventListener("visibilitychange", calWake); setInterval(calWake, 60000);

/* ---- Writing ---- */
const calClock = (date, min) => `${Lead.plus(date, Math.floor(min / 1440))}T${Lead.clockText(min % 1440)}:00`, calZone = () => leadState().settings.zone;
const calLeadText = (n) => (n ? t("{n} minutes before", { n }) : t("When it begins")), calLeadOf = () => calNote().lead ?? 10;
/* One entry of this page goes into the calendar, always the main one. The key keeps the same thing from standing there twice. */
async function calPut(key, x) {
  if (!calCan()) throw { say: CAL_WHY.none }; if (calNote().puts?.[key]) return calMove(key, x); if (cal1.making.has(key)) throw { say: w("This is on its way already.") }; cal1.making.add(key);
  try {
    const input = { summary: x.title, startTime: calClock(x.date, x.from), endTime: calClock(x.date, x.from + x.mins), timeZone: calZone(), overrideReminders: [{ method: "popup", minutes: x.lead ?? calLeadOf() }], notificationLevel: "NONE", ...(x.about && { description: x.about }), ...(x.days && { recurrenceData: [`RRULE:FREQ=WEEKLY;BYDAY=${[...x.days].sort().map((n) => ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][n]).join(",")}`], availability: "AVAILABILITY_FREE" }) }; let made;
    try { made = calRead1(await calCall("create_event", input), calZone()); } catch (e) { if (CAL_SURE.includes(e?.code)) throw { say: CAL_WHY[e.code] || CAL_WHY.quiet }; } // no clear answer: it may stand there all the same, so the calendar is asked before anything else happens
    if (!made && (await cal1.busy, await calLook())) made = cal1.events.find((e) => e.title === x.title && e.from.day === x.date && e.from.min === x.from && !calMade(e)); if (!made) throw { say: w("It isn't clear whether this went into your calendar. Look there before you try again.") };
    if (key && !(await calKeep({ puts: { [key]: { e: made.series || made.id, what: x.what, item: x.item || "", date: x.date, from: x.from, mins: x.mins, title: x.title, ...(x.days && { days: x.days }) } } }))) throw { say: w("It is in your calendar, but the page couldn't note that. If you change it here, change it there as well.") };
    if (cal1.events && !cal1.events.some((e) => e.id === made.id)) cal1.events = [...cal1.events, made]; drawToday(); return made;
  } finally { cal1.making.delete(key); }
}
/* An entry of this page gets another time. One that repeats can't be changed that way, so it is made anew. */
async function calMove(key, x) {
  const old = calNote().puts?.[key]; if (!old) return calPut(key, x); if (x.days) { await calTake(key); return calPut(key, x); }
  try { await calCall("update_event", { eventId: old.e, startTime: calClock(x.date, x.from), endTime: calClock(x.date, x.from + x.mins), timeZone: calZone(), ...(x.title && x.title !== old.title && { summary: x.title }), notificationLevel: "NONE" }); } catch (e) { throw { say: CAL_SURE.includes(e?.code) ? CAL_WHY[e.code] || CAL_WHY.quiet : w("It isn't clear whether your calendar has changed. Look there before you try again.") }; }
  if (!(await calKeep({ puts: { [key]: { ...old, date: x.date, from: x.from, mins: x.mins, ...(x.title && { title: x.title }) } } }))) throw { say: w("That didn't save. Try again.") }; if (cal1.events) cal1.events = cal1.events.map((e) => (e.id === old.e ? { ...e, from: { day: x.date, min: x.from }, to: { day: Lead.plus(x.date, Math.floor((x.from + x.mins) / 1440)), min: (x.from + x.mins) % 1440 } } : e)); drawToday(); return true;
}
/* Takes out an entry this page made. Any other is never touched. */
async function calTake(key) {
  const old = calNote().puts?.[key]; if (!old) return true; try { await calCall("delete_event", { eventId: old.e, notificationLevel: "NONE" }); } catch (e) { if (e?.code !== "tool_error") throw { say: CAL_SURE.includes(e?.code) ? CAL_WHY[e.code] || CAL_WHY.quiet : w("It isn't clear whether your calendar has changed. Look there before you try again.") }; if (!(await calLook()) || !cal1.whole || cal1.events.some((y) => y.id === old.e || y.series === old.e)) throw { say: CAL_WHY.tool_error }; } // refused because it is gone already
  if (cal1.events) cal1.events = cal1.events.filter((e) => e.id !== old.e && e.series !== old.e); await calKeep({ puts: { [key]: null } }); drawToday(); return true;
}
const calTry = async (node, run, said = "", undo) => { if (node?.disabled) return false; if (node) node.disabled = true; try { await run(); if (said) toast(said, undo); return true; } catch (e) { toast(leadError(e)); return false; } finally { if (node) node.disabled = false; } };
const calKey = (id) => `s-${id}`, calOf = (x, s) => ({ what: "session", item: x.id, title: x.title.slice(0, 200), date: s.date, from: s.from, mins: s.mins });
/* What was given a time just now goes into the calendar as well. The time in Plan stands, whatever the calendar says. */
async function calAlso(id, had, on) {
  if (!calCan()) return; if (on !== Boolean(calNote().also)) calKeep({ also: on }); if (!on) return; const x = leadRaw().items[id], fresh = (x?.sessions || []).filter((s) => !had.includes(s.id) && !s.done);
  try { for (const s of fresh) await calPut(calKey(s.id), calOf(x, s)); if (fresh.length) toast(t("The time is set, and it is in your calendar."), () => fresh.reduce((p, s) => p.then(() => calTake(calKey(s.id))), Promise.resolve()).then(() => toast(t("It is out of your calendar. The time in Plan stays.")), (e) => toast(leadError(e)))); } catch (e) { toast(`${t("The time is set in Plan.")} ${leadError(e)}`); }
}
/* The line under a planned time on the page of a task. */
function calSession(x, s) {
  if (!calCan() || s.done || s.date < leadToday()) return null; const key = calKey(s.id), there = Boolean(calNote().puts?.[key]);
  return leadButton(there ? t("Take it out of my calendar") : t("Put it into my calendar"), (b) => (there ? calTry(b, () => calTake(key), t("It is out of your calendar. The time in Plan stays.")) : calTry(b, () => calPut(key, calOf(x, s)), t("In your calendar, with a reminder."), () => calTry(null, () => calTake(key), t("It is out of your calendar. The time in Plan stays."))) ).then(() => lead.sheet?.again?.()), "link");
}
/* The plan of a day that was made with Claude. */
const calDayKey = (d, x) => `d-${d.id}-${fingerprint(x.text)}`;
async function calDayPlan(d) { let n = 0; try { for (const x of d.items) if (x.time && !x.done) { await calPut(calDayKey(d, x), { what: "day", title: x.text.slice(0, 200), date: d.id, from: planMinutes(x.time), mins: x.minutes || 30 }); n++; } toast(t("{n} times are in your calendar, each with a reminder.", { n })); } catch (e) { toast(leadError(e)); } }

/* A day that was just accepted (ready.js) goes in as a whole: what stands on it with a time and is still ahead, and what got a time on another day with it. */
const calDayAll = (date, ids = []) => { const s = leadRaw(), ahead = (d, from, mins) => d > leadToday() || (d === leadToday() && from + mins > planClock()), out = []; for (const x of Object.values(s.items)) if (Lead.isOpen(x) && Lead.isMine(x)) for (const y of x.sessions || []) if (!y.done && (y.date === date || ids.includes(x.id)) && ahead(y.date, y.from, y.mins)) out.push([calKey(y.id), calOf(x, y)]); const d = dayOf(date); for (const x of d?.items || []) if (x.time && !x.done && ahead(date, planMinutes(x.time), x.minutes || 30)) out.push([calDayKey(d, x), { what: "day", title: x.text.slice(0, 200), date, from: planMinutes(x.time), mins: x.minutes || 30 }]); return out.filter(([key]) => !calNote().puts?.[key]).sort((a, b) => (a[1].date + Lead.clockText(a[1].from) < b[1].date + Lead.clockText(b[1].from) ? -1 : 1)); };
async function calDayIn({ date, ids }, said, back) {
  const list = calDayAll(date, ids), stands = ([key, x]) => { const home = calHome(key, x); return !home.gone && calSame(home, x); }; let n = 0; if (!list.length) return true;
  try { for (const one of list) if (stands(one)) { await calPut(...one); n++; } if (n && list.some(stands)) toast(`${said} ${t("It is in your calendar too.")}`, back); return true; } catch (e) { toast(`${said} ${n ? t("{n} of {all} are in your calendar.", { n, all: list.length }) : t("Your calendar has none of it.")} ${leadError(e)}`, back); return false; } finally { drawToday(); }
}
/* After Use this day: into the calendar if that was allowed once, or the one question about it. */
function calDayUsed(day1, said, back) { if (!calCan()) { if (calOn() && calNote().day) toast(`${said} ${t("Your calendar can't be reached from here, so it isn't in there.")}`, back); return; } if (calNote().day) return void calDayIn(day1, said, back); if (calNote().day !== false && calDayAll(day1.date, day1.ids).length) { cal1.offer = { ...day1, back }; drawToday(); } }
/* While that is allowed, the entries of this page follow the plan by themselves: another time, done, or no longer planned. What the person changed over there is still asked, and so is what didn't work. */
async function calKeepUp() {
  if (cal1.follows || cal1.making.size || calNote().day !== true) return; cal1.follows = true;
  try { for (let i = 0, ask; i < 40 && (ask = calAsk(true)); i++) try { if (ask.kind === "out") await calTake(ask.key); else await calMove(ask.key, { ...ask.x, ...ask.home }); } catch { cal1.stuck.add(ask.mark); } } finally { cal1.follows = false; drawToday(); }
}

/* ---- When the two no longer say the same ---- */
/* Where the thing stands in Plan now. */
function calHome(key, x) {
  if (x.what === "session") { const one = leadRaw().items[x.item], s = one?.sessions?.find((y) => calKey(y.id) === key); return !one || one.gone || !s ? { gone: true } : !Lead.isOpen(one) || s.done ? { gone: true, done: true } : { date: s.date, from: s.from, mins: s.mins }; }
  if (x.what === "day") { const d = data.days.find((y) => y.id === x.date), one = d?.items.find((y) => calDayKey(d, y) === key); return !one || !one.time ? { gone: true } : one.done ? { gone: true, done: true } : { date: d.id, from: planMinutes(one.time), mins: one.minutes || 30 }; }
  const h = ryEvents().find((y) => `h-${y.id}` === key); return h ? { ...h, date: x.date } : { gone: true };
}
const calSame = (a, b) => a.date === b.date && a.from === b.from && a.mins === b.mins && JSON.stringify(a.days || []) === JSON.stringify(b.days || []);
/* A free time for something of this length: the same day if there is one, else one of the next days of work. */
function calSpot(mins, date) { const s = leadState(); for (let i = 0, d = date; i < 8; i++, d = Lead.plus(d, 1)) { const day1 = Lead.dayOf(s, d, leadCtx()); if (day1.off) continue; const gap = day1.free.find(([a, b]) => b - Math.ceil(a / 15) * 15 >= mins); if (gap) return { date: d, from: Math.ceil(gap[0] / 15) * 15 }; } return null; }
/* The one question about the calendar, if there is one. self: only what the page may put right without asking. */
function calAsk(self = false) {
  if (!calCan() || !cal1.events || !workReady() || leadStore().s.busy) return null; const today = leadToday(), now = planClock(), left = calNote().leave || [], ahead = (x) => x.date > today || (x.date === today && x.from + x.mins > now), marked = (mark) => left.includes(mark) || (self && cal1.stuck.has(mark));
  for (const [key, x] of calPuts()) {
    if (!self && privHidden() && (x.what === "habit" || privIds().has(x.item) || privSign(x.title))) continue; if ((self && x.what === "habit") || cal1.making.has(key) || (x.what !== "habit" && !ahead(x))) continue; const home = calHome(key, x), e = x.what !== "habit" && cal1.events.find((y) => y.id === x.e), there = e && { date: e.from.day, from: e.from.min, mins: Lead.gap(e.from.day, e.to.day) * 1440 + e.to.min - e.from.min };
    if (home.gone) { const mark = `${key}:out`; if (!marked(mark)) return { kind: "out", key, x, mark, done: home.done }; continue; }
    if (there && !e.all && !calSame(there, x) && calSame(home, x)) { if (self) continue; const mark = `${key}:${there.date} ${there.from} ${there.mins}`; if (!marked(mark)) return { kind: "theirs", key, x, there, mark }; continue; }
    if (!calSame(home, x) || (x.what === "habit" && home.title !== x.title)) { const mark = `${key}:${home.date} ${home.from} ${home.mins} ${home.days || ""} ${x.what === "habit" ? fingerprint(home.title) : ""}`; if (!marked(mark)) return { kind: "ours", key, x, home, mark }; }
  }
  if (self) return null; const days = calDays(), s = leadState(); for (const x of Object.values(s.items)) if (Lead.isOpen(x) && Lead.isMine(x)) for (const y of x.sessions || []) if (!y.done && !y.why && ahead(y)) { const hit = (days[y.date] || []).find((z) => !z.e?.all && z.from < y.from + y.mins && z.to > y.from); if (!hit) continue; const mark = `${y.id}:${hit.e?.id || hit.from}`.slice(0, 200); if (!marked(mark)) return { kind: "clash", item: x, s: y, hit, mark, spot: calSpot(y.mins, y.date) }; }
  return null;
}
const calSay = (x) => `${leadDay(x.date)}, ${Lead.clockText(x.from)}`;
/* One card above the lists: a question or what is wrong comes first on the page (fit.js), the first offer waits until nothing else asks something. */
function drawCalendar(base) {
  calWake(); if (base.own && calNote().day === true && calAsk(true)) void calKeepUp(); const ask = base.own && !cal1.follows ? calAsk() : null, box = $("cal-line"), hide = () => { box.hidden = true; box.replaceChildren(); }; if (!base.own || !base.ready || !loaded || planDate() !== leadToday()) return hide(); const card = (title, text, ...buttons) => { box.hidden = false; box.className = "ask-card"; box.dataset.now = ask || cal1.trouble || (cal1.offer && calCan()) ? "yes" : ""; leadKeep(box, () => { const row = el("div", "row"); row.append(...buttons.filter(Boolean)); return [el("h2", "", title), text && el("p", "", text), row]; }); }, named = (text, run, look = "") => { const b = leadButton(text, run, look); b.dataset.keep = `c${text}`; return b; };
  const leave = () => calKeep({ leave: [...(calNote().leave || []), ask.mark].slice(-60) });
  if (ask) {
    const { x, key } = ask, title = planTitle(ask.item?.title || x.title, 70);
    if (ask.kind === "clash") { const { item, s, spot, hit } = ask; return card(t("A meeting came in between"), t("\"{what}\" was planned for {when}. Now {meeting} is there.", { what: title, when: calSay(s), meeting: hit.e?.title && !(privHidden() && privSign(hit.e.title)) ? `"${planTitle(hit.e.title, 60)}"` : t("a meeting") }), spot && named(t("Move it: {when}", { when: calSay(spot) }), (b) => leadTry(b, { op: "moveSession", id: item.id, session: s.id, date: spot.date, from: spot.from }, { said: t("Moved to {day}.", { day: calSay(spot) }) }), "main"), named(t("Another time"), () => leadTake(item.id), spot ? "" : "main"), named(t("Leave it"), leave, "link")); }
    if (ask.kind === "out") return card(ask.done ? t("Done, but still in your calendar") : t("No longer planned, but still in your calendar"), `${title}${x.what === "habit" ? "" : ` · ${calSay(x)}`}`, named(t("Take it out"), (b) => calTry(b, () => calTake(key), t("It is out of your calendar.")), "main"), named(t("Leave it"), leave, "link"));
    if (ask.kind === "theirs") return card(t("You moved it in your calendar"), t("{what}: {there} there, {here} in Plan.", { what: title, there: calSay(ask.there), here: calSay(x) }), named(t("Use the new time here too"), (b) => calTry(b, () => calFollow(ask), t("Both say the same again.")), "main"), named(t("Put it back in the calendar"), (b) => calTry(b, () => calMove(key, x), t("Both say the same again."))), named(t("Leave it"), leave, "link"));
    return card(t("The time in Plan has changed"), x.what === "habit" ? t("{what}: your calendar still has the old time.", { what: title }) : t("{what}: {here} in Plan, {there} in your calendar.", { what: title, here: calSay(ask.home), there: calSay(x) }), named(t("Change the calendar too"), (b) => calTry(b, () => calMove(key, { ...x, ...ask.home, ...(x.what === "habit" && { about: ask.home.more, lead: 0 }) }), t("Both say the same again.")), "main"), named(t("Leave it"), leave, "link"));
  }
  if (calCan() && cal1.trouble) return card(t("Your calendar didn't come"), `${calWhy(cal1.trouble)}${calNote().at ? ` ${t("Until then the times of {when} count.", { when: calStamp(calNote().at) })}` : ""}`, named(t("Try again"), async (b) => { b.disabled = true; await calLook(); b.disabled = false; }, "main"), named(t("Calendar settings"), () => calSet(), "link"));
  if (calCan() && cal1.offer) { const day1 = cal1.offer, end = (day) => { cal1.offer = null; return calKeep({ day }); }; return card(t("Put each day you use into your calendar?"), t("Every task becomes an entry, starting with this day. What you move, finish or take back here changes there as well."), named(t("Yes, with reminders"), async (b) => { b.disabled = true; if (!(await end(true))) { cal1.offer = day1; b.disabled = false; return; } await calDayIn(day1, t("Your day is set."), day1.back); }, "main"), named(t("No"), async () => { await end(false); drawToday(); }, "link")); }
  if (cal1.mcp && !visitor && !calNote().on && !calNote().asked && $("ask-one").hidden && $("rhythm-line").className !== "ry-ask") return card(t("See your meetings in Plan"), t("Connect your Google Calendar. Then the free time here is really free, and your phone can remind you."), named(t("Connect my calendar"), () => calSet(), "main"), named(t("Not now"), () => calKeep({ asked: leadToday() }), "link"));
  hide();
}
/* The time from the calendar counts here as well. */
async function calFollow({ key, x, there }) {
  if (x.what === "session") await leadDo({ op: "moveSession", id: x.item, session: key.slice(2), date: there.date, from: there.from, mins: there.mins }, { quiet: true }); else { const d = data.days.find((y) => y.id === x.date); if (there.date !== x.date) throw { say: w("The plan of a day can't move to another day. Take it out there, or put it back.") }; if (!d || !(await changeDay(d, { items: d.items.map((y) => (calDayKey(d, y) === key ? { ...y, time: Lead.clockText(there.from), minutes: Math.min(480, Math.max(5, there.mins)) } : y)) }))) throw { say: w("That didn't save. Try again.") }; }
  await calKeep({ puts: { [key]: { ...x, date: there.date, from: there.from, mins: there.mins } } });
}

/* ---- Sheets ---- */
const calStamp = (at) => { const x = Lead.local(at, calZone()); return x.day === leadToday() ? Lead.clockText(x.min) : `${leadDay(x.day)}, ${Lead.clockText(x.min)}`; };
/* A meeting from the calendar. */
function calOpen(x) {
  const e = x.cal === true ? null : x.cal; leadOpen(x.title, (body) => {
    body.append(el("p", "lead-text", x.from === undefined ? `${leadDay(x.date)}, ${t("all day")}` : `${leadDay(x.date)}, ${t("{from} to {to}", { from: Lead.clockText(x.from), to: Lead.clockText(Math.min(1439, x.from + x.mins)) })}`), el("p", "soft", e ? [t("From your Google Calendar."), e.asked ? t("You haven't answered the invitation yet.") : ""].filter(Boolean).join(" ") : t("From your calendar. Here only the time is known, not what it is.")));
    if (!e) return; const row = el("div", "row"); if (x.from !== undefined) row.append(leadButton(t("Prepare it, or take notes"), () => leadMeeting("", { title: x.title, date: x.date, from: Lead.clockText(x.from), mins: x.mins }), "main")); if (e.url) { const a = el("a", "link", t("Open in Google Calendar")); a.href = e.url; a.target = "_blank"; a.rel = "noopener noreferrer"; row.append(a); } body.append(row);
  });
}
/* Connecting it, and everything that can be chosen about it. */
function calSet() {
  const again = () => calSet(), dot = (list) => { const ul = el("ul", "cal-says"); list.forEach((x) => ul.append(el("li", "", x))); return ul; }, typed = () => leadButton(t("Type my busy hours instead"), () => leadDaySheet(leadToday()), "link");
  leadOpen(t("My calendar"), (body) => {
    if (!cal1.mcp && !calOn()) return void body.append(el("p", "", calWhy({ code: "none" })), el("p", "soft", t("Once it is connected there, your phone knows the busy times too.")), typed());
    if (!calOn()) {
      const state = el("p", "lead-wrong"), row = el("div", "row"); state.setAttribute("role", "alert"); state.hidden = true;
      body.append(dot([t("The page reads the next five weeks, so meetings stand in Plan and take their time from your day."), t("It shows the titles, but keeps only the times. Claude gets only the times too, when it plans a day with you."), t("Nothing goes into your calendar unless you tap for it, or allow it for your days.")]), el("p", "soft", t("Connect your own calendar. A calendar of your employer belongs to them: ask before you connect it, or type the busy hours without titles.")), state, row);
      row.append(leadButton(t("Connect my calendar"), async (b) => { if (b.disabled) return; b.disabled = true; state.hidden = true; b.textContent = t("Reading your calendar"); const good = await calLook({ first: true, from: [] }); if (good && (await calKeep({ on: true, asked: leadToday() }))) { await calSettle(); drawToday(); const n = cal1.events.filter((e) => !e.out && !e.all && !e.free).length; toast(n ? t("Your calendar is connected. {n} meetings in the next five weeks.", { n }) : t("Your calendar is connected. It is empty for the next five weeks.")); return lead.sheet && calSet(); } state.textContent = good ? t("That didn't save. Try again.") : calWhy(cal1.trouble); state.hidden = false; b.disabled = false; b.textContent = t("Try again"); }, "main"), typed()); return;
    }
    const state = el("p", "", cal1.mcp ? (cal1.trouble ? calWhy(cal1.trouble) : cal1.at ? t("Connected. Read at {time}.", { time: calStamp(cal1.at) }) : t("Connected.")) : t("Your calendar can't be reached from this place. The busy times of {when} count here.", { when: calNote().at ? calStamp(calNote().at) : "?" })); state.id = "cal-state"; body.append(state);
    if (cal1.mcp) {
      const row = el("div", "row"); row.append(leadButton(t("Read it again"), async (b) => { b.disabled = true; await calLook(); if (lead.sheet) calSet(); }), leadButton(t("Keep a quiet time free"), () => calQuiet()), leadButton(t("Put my habits into it"), () => ryRemind())); body.append(row);
      const pick = el("label", "lead-field", t("Remind me")), box = pick.appendChild(el("select")); box.id = "cal-lead"; CAL_LEAD.forEach((n) => { const o = box.appendChild(el("option", "", calLeadText(n))); o.value = n; }); box.value = String(calLeadOf()); box.oninput = (event) => event.stopPropagation(); box.onchange = () => calKeep({ lead: Number(box.value) }); body.append(pick); const all = el("label", "check"), tick = all.appendChild(el("input")); tick.type = "checkbox"; tick.id = "cal-day"; tick.checked = calNote().day === true; all.append(t("Each day I use goes in, and follows what I change")); tick.oninput = (event) => event.stopPropagation(); tick.onchange = async () => { cal1.offer = null; if (!(await calKeep({ day: tick.checked }))) tick.checked = !tick.checked; }; body.append(all);
      const place = body.appendChild(el("div")); const draw = () => { place.replaceChildren(); if (!cal1.lists) return place.append(leadButton(t("Choose which calendars count"), async (b) => { b.disabled = true; try { const got = await calCall("list_calendars", { pageSize: 100 }); cal1.lists = (Array.isArray(got.calendars) ? got.calendars : []).map((x) => ({ id: string(x?.id, 300), name: string(x?.summary, 120) || string(x?.id, 120) })).filter((x) => x.id); if (!cal1.lists.length) { cal1.lists = null; throw { code: "odd" }; } draw(); } catch (e) { b.disabled = false; toast(calWhy(e)); } }, "link")); const set = place.appendChild(el("fieldset", "lead-field")); set.append(el("legend", "", t("These calendars count"))); const from = calNote().from || []; cal1.lists.forEach((x) => { const l = set.appendChild(el("label", "check")), c = l.appendChild(el("input")); c.type = "checkbox"; c.value = x.id; c.checked = from.includes(x.id); l.append(x.name); }); place.append(el("p", "soft", t("Your main calendar always counts. Tick others to add them.")), leadButton(t("Use these"), async (b) => { const list = [...set.querySelectorAll("input:checked")].map((c) => c.value).slice(0, 8); b.disabled = true; if (await calKeep({ from: list })) { cal1.events = null; await calLook(); if (lead.sheet) calSet(); } b.disabled = false; })); }; draw();
    }
    const end = el("div", "row"); end.append(leadButton(t("Stop using my calendar"), async (b) => { b.disabled = true; if (await calKeep({ on: false, seen: [], at: null })) { Object.assign(cal1, { events: null, at: 0, trouble: null, lists: null, days: null }); leadClose(true); toast(t("Plan no longer uses your calendar. What you put into it stays there.")); drawToday(); } b.disabled = false; }, "link")); body.append(el("p", "soft", t("Only entries that you put in from here are ever changed or taken out.")), end);
  }, { again });
}
/* An hour nobody can take: it stands in the calendar as busy, and Plan leaves it free too. */
function calQuiet() {
  const spot = calSpot(60, leadToday()); leadOpen(t("Keep a quiet time free"), (body) => body.append(leadForm([["title", t("What for?"), "text", { max: 120 }], ["date", t("Day"), "day"], ["from", t("From"), "time"], ["mins", t("Minutes"), "mins"]], { title: t("Quiet time"), date: spot?.date || Lead.plus(leadToday(), 1), from: Lead.clockText(spot?.from ?? 540), mins: 60 }, { go: t("Put it into my calendar"), note: t("It stands in your calendar as busy. Plan puts nothing there."), run: async (v) => {
    if (!v.title.trim()) throw { say: w("Something is missing here."), field: "title" }; if (!isDay(v.date) || v.date < leadToday()) throw { say: w("Choose a later day."), field: "date" }; if (!v.from) throw { say: w("Something is missing here."), field: "from" }; if (!between(v.mins, 5, 480)) throw { say: w("Between 5 and 480 minutes."), field: "mins" }; await calPut("", { title: v.title.trim(), date: v.date, from: Lead.clockMin(v.from), mins: v.mins }); toast(t("In your calendar, with a reminder.")); } })));
}
/* The habits, each week again. The person ticks which ones. */
function calHabits(body) {
  const all = ryEvents(), puts = calNote().puts || {}, set = el("fieldset", "lead-field"); set.append(el("legend", "", t("Each week again, and your phone rings:"))); all.forEach((h) => { const l = set.appendChild(el("label", "check")), c = l.appendChild(el("input")); c.type = "checkbox"; c.value = h.id; c.checked = true; const there = puts[`h-${h.id}`]; if (there) c.disabled = true; l.append(`${Lead.clockText(h.from % 1440)} ${planTitle(h.title, 70)}${there ? ` (${t("in your calendar")})` : ""}`); });
  const go = leadButton(t("Put them into my calendar"), async (b) => { const on = [...set.querySelectorAll("input:checked:not(:disabled)")].map((c) => all.find((h) => h.id === c.value)); if (!on.length) return toast(t("Nothing is chosen.")); b.disabled = true; let n = 0; try { for (const h of on) { await calPut(`h-${h.id}`, { what: "habit", title: h.title.slice(0, 200), date: h.date, from: h.from, mins: h.mins, days: h.days, about: h.more, lead: 0 }); n++; } leadClose(true); toast(t("{n} reminders are in your calendar.", { n })); } catch (e) { toast(`${n ? `${t("{n} reminders are in your calendar.", { n })} ` : ""}${leadError(e)}`); if (lead.sheet) ryRemind(); } b.disabled = false; }, "main");
  const mine = Object.keys(puts).filter((k) => k.startsWith("h-") && puts[k]), row = el("div", "row"); row.append(go); if (mine.length) row.append(leadButton(t("Take them all out"), async (b) => { b.disabled = true; try { for (const k of mine) await calTake(k); leadClose(true); toast(t("Your habits are out of your calendar.")); } catch (e) { toast(leadError(e)); } b.disabled = false; }, "link")); body.append(set, row);
}
/* For Claude, when it plans a day: when they are busy, never with what. */
function calTimes(date) { const list = (calOuter()?.[date] || []).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]); return list.length ? `\nTheir calendar is taken on ${date} at ${list.slice(0, 20).map(([a, b]) => `${Lead.clockText(a)}-${Lead.clockText(Math.min(1439, b))}`).join(", ")}. Plan nothing at these times.\n` : ""; }
/* Where the meetings come from: the calendar if it can be connected, else typed in by hand. */
const calMeet = (date) => (cal1.mcp && !visitor && !lead.demo && !calOn() ? calSet() : leadDaySheet(date));
