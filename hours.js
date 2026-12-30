"use strict";
/* A time with its start and its end. With a mouse it is drawn onto the free hours, and a block is made longer or shorter at its edges; everywhere else, and for
   exact minutes, there is one small form with From and To. What waits in the backlog is one tap away, from the day and from that form.
   What somebody chooses by hand stands where they put it: if a meeting is there already, that is said, and they decide. */
const HOURS1 = { step: 15, usual: 30, near: 3, long: [15, 30, 45, 60, 90, 120] }, HOUR_HAND = "chosen by hand", hour1 = { drew: false, size: null };
const hourSnap = (min) => Math.round(min / HOURS1.step) * HOURS1.step, hourText = (min) => Lead.clockText(min % 1440), hourSpan = (from, mins) => t("{time} to {end}", { time: hourText(from), end: hourText(from + mins) });
/* What a field says as minutes, or null: 13:15, 1315, 13.15, 1:15 pm, or 9. whole: only what is typed to its end. An end at midnight is the end of that day. */
function hourOf(box, end = false, whole = false) {
  const m = /^\s*(\d{1,2})(?:\s*[:.h]?\s*(\d{2}))?\s*(?:([ap])\.?\s*m?\.?)?\s*$/i.exec(box.value); if (!m || (whole && !m[2] && !m[3])) return null; let h = Number(m[1]); const n = Number(m[2] || 0), half = m[3]?.toLowerCase(); if (n > 59 || h > 24 || (half && (h > 12 || !h))) return null; if (half) h = (h % 12) + (half === "p" ? 12 : 0); const out = h * 60 + n; return out > 1440 || (out === 1440 && !end) ? null : end && !out ? 1440 : out;
}

/* ---- What is there already ---- */
/* In words, or "". clash: something stands in the way, but the person may still want it. no: it can't be. */
function hourSays({ date, from, mins, x, life = Boolean(x && (x.one?.life || partLife(x))) }) {
  const base = planBase(), day1 = dayHolds(date, base), { hours } = day1, end = from + mins, own = (y) => (x?.session ? y.session === x.session : x && y.key === x.key), rows = [...day1.list, ...day1.meets].filter((y) => y.from !== undefined && !own(y)).sort((a, b) => a.from - b.from), hit = rows.find((y) => y.from < end && y.from + (y.mins || 30) > from), next = rows.find((y) => y.from >= end);
  if (date < base.today) return { no: true, text: t("This day is over.") }; if (hit) return { clash: true, text: t("{what} stands there already, {span}.", { what: planTitle(hit.title, 50), span: hourSpan(hit.from, hit.mins || 30) }) }; if (hours.off && !life) return { clash: true, text: hours.leave ? t("You are on leave.") : hours.holiday || t("A day off.") };
  if (!life && (from < hours.from || end > hours.to)) return { clash: true, text: t("That is outside your working hours, {span}.", { span: hourSpan(hours.from, hours.to - hours.from) }) }; if (date === base.today && end <= planClock()) return { clash: true, text: t("That time has passed already.") }; return { text: next ? t("Free. {what} begins at {time}.", { what: planTitle(next.title, 50), time: hourText(next.from) }) : t("Free, and nothing comes after it.") };
}

/* ---- Saving ---- */
/* Another start or end for what has a time already. It stays the same time, so what stands in a calendar follows it. */
async function hourMove(x, date, from, mins, node = null) {
  const said = date === leadToday() ? `${hourSpan(from, mins)}: ${planTitle(x.title, 60)}` : `${planBig(leadDay(date))}, ${hourSpan(from, mins)}: ${planTitle(x.title, 60)}`;
  if (x.session) return leadTry(node, { op: "moveSession", id: x.id, session: x.session, date, from, mins, why: HOUR_HAND }, { expect: leadMine(x.id), said });
  const d = data.days.find((y) => y.id === x.plan.id), was = d?.items; if (!was || was[x.at]?.text !== x.one.text) return null; if (!(await changeDay(d, { items: was.map((y, i) => (i === x.at ? { ...y, time: hourText(from), minutes: mins } : y)) }))) return null; toast(said, () => changeDay(d, { items: was })); return true;
}
/* Something new, read like every other line: a project or a date in the words is kept. Both stand, the task and its time, or neither. */
async function hourNew({ title, date, from, mins, life }, node) {
  const row = LeadText.one(boxTask(title), leadState(), leadCtx()), item = row.asks.length ? { title } : row.item, name = planTitle(item.title, 60);
  return leadTry(node, { op: "addItem", ...item, effort: item.effort || mins, ...(life && { life: true }), session: { date, from, mins, why: HOUR_HAND } }, { said: date === leadToday() ? t("Planned, {span}: {title}", { span: hourSpan(from, mins), title: name }) : t("Planned for {day}, {span}: {title}", { day: leadDay(date), span: hourSpan(from, mins), title: name }) });
}

/* ---- The form ---- */
/* date and from: where it was opened. mins: only if the length was drawn or chosen. x: what gets the time. change: it has one already. back: the sheet before. */
function hourOpen({ date = planDate(), from, mins, x = null, title = "", life = false, change = false, card = null, back } = {}) {
  if (!workReady()) return openBox({ date }); const now = { date, title, life, x, set: Boolean(mins), mins: mins || (x ? Math.min(480, deskNeed(x)) : HOURS1.usual) }, gaps = deskGaps(date, planBase(), x);
  if (from === undefined) { const spot = planSpot(gaps, now.mins); from = spot ?? gaps.map((y) => Math.ceil(y.from / 5) * 5)[0] ?? dayHolds(date).hours.from; } now.from = from; const gap = gaps.find((y) => y.from <= from + 4 && y.from + y.free > from); if (!mins && gap) now.mins = Math.max(5, Math.min(now.mins, gap.from + gap.free - from));
  const day = date === leadToday() ? t("today") : nice(date, { weekday: "long", day: "numeric", month: "long" }), ways = { back, again: () => leadClose(true) };
  leadOpen(card ? planTitle(x.title, 90) : change ? t("Change the time") : t("Add to {day}", { day }), (body) => {
    const form = el("form", "lead-form hour-form"), what = el("div", "hour-what"), near = el("ul", "hour-near"), times = el("div", "hour-times"), long = el("div", "hour-long"), say = el("p", "hour-say"), wrong = el("p", "lead-wrong"), foot = el("div", "row lead-foot"), go = el("button", "main", ""), words = el("input"); form.noValidate = true; say.setAttribute("role", "status"); wrong.setAttribute("role", "alert"); wrong.hidden = true; go.type = "submit"; long.setAttribute("role", "group"); long.setAttribute("aria-label", t("How long?"));
    const state = () => ({ date: now.date, from: now.from, mins: now.set ? now.mins : undefined, title: words.value, life: now.life }), pick = () => { const was = state(); lead.sheet.dirty = false; hourPick({ date, slot: was, back: () => hourOpen({ ...was, x, back }) }); };
    if (!x && ears) lead.sheet.end = () => { if (ears.active()) ears.stop().catch(() => {}); };
    /* What it is: words, or something from the backlog. */
    words.id = "hour-title"; words.type = "text"; words.maxLength = 300; words.value = title; words.autocomplete = "off"; words.placeholder = t("What will you do?"); words.setAttribute("aria-label", t("What will you do?"));
    if (card) what.append(...dcTop(card)); else if (x) { what.append(el("b", "", x.title)); if (!change) what.append(leadButton(t("Choose another one"), pick, "link")); } else { const line = el("div", "hour-line"), from1 = leadButton("", pick, "link"); from1.id = "hour-pick"; from1.append(planIcon("i-add"), t("Add from backlog")); line.append(words, ...micFor(words, "hour-mic", { look: "round quiet", icon: "i-mic" })); what.append(line, near, from1); }
    const drawNear = () => { const text = bare(words.value.trim()), list = text.length < 2 ? [] : hourList(planBase()).filter((y) => bare(y.title).includes(text)).slice(0, HOURS1.near); near.hidden = !list.length; near.replaceChildren(...list.map((y) => { const li = el("li"), b = li.appendChild(leadButton("", () => { const was = state(); lead.sheet.dirty = false; hourOpen({ ...was, title: "", x: y, back }); })); b.append(el("span", "", planTitle(y.title, 90)), el("small", "", t("in your backlog"))); return li; })); };
    /* From and To. Another start keeps the length; another end changes it. */
    const clock = (id, label, end) => { const box = el("div", "hour-clock"), l = box.appendChild(el("label", "", label)), row = box.appendChild(el("div")), input = el("input"), by = (n) => { const b = leadButton(n < 0 ? "−" : "+", () => step(n, end), "hour-by"); b.setAttribute("aria-label", n < 0 ? t("{what}: 15 minutes earlier", { what: label }) : t("{what}: 15 minutes later", { what: label })); return b; }; l.htmlFor = input.id = id; /* with a mouse the time is typed, in the form the hours have; a phone has its own wheel */ input.type = V_MOUSE.matches ? "text" : "time"; input.autocomplete = "off"; input.onfocus = () => { if (input.type === "text") input.select(); }; input.onkeydown = (event) => { const n = { ArrowUp: 1, ArrowDown: -1 }[event.key]; if (!n || input.type !== "text") return; event.preventDefault(); step(n * HOURS1.step, end); }; row.append(by(-HOURS1.step), input, by(HOURS1.step)); times.append(box); return input; }, a = clock("hour-from", t("From"), false), z = clock("hour-to", t("To"), true);
    const step = (n, end) => { const to = (m) => (n > 0 ? Math.floor(m / HOURS1.step) + 1 : Math.ceil(m / HOURS1.step) - 1) * HOURS1.step; if (end) { now.mins = Math.min(1440 - now.from, Math.max(5, to(now.from + now.mins) - now.from)); now.set = true; } else now.from = Math.min(1440 - now.mins, Math.max(0, to(now.from))); draw(); };
    HOURS1.long.forEach((n) => { const b = long.appendChild(leadButton(leadLong(n), () => { now.mins = n; now.set = true; draw(); })); b.dataset.mins = n; });
    const says = () => { const here = hourSays({ ...now, x }), over = now.from + now.mins > 1440; say.textContent = [leadLong(now.mins), over ? t("It has to end on the same day.") : here.text].join(". ").replace(/\.\. /, ". "); say.classList.toggle("is-clash", Boolean(over || here.clash || here.no)); go.textContent = here.clash ? (change ? t("Change it anyway") : t("Add it anyway")) : change || card ? t("Save") : t("Add"); go.disabled = Boolean(over || here.no); long.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.mins) === now.mins))); }, draw = (but) => { if (but !== a) a.value = hourText(now.from); if (but !== z) z.value = hourText(now.from + now.mins); wrong.hidden = true; [a, z].forEach((y) => y.removeAttribute("aria-invalid")); says(); };
    const begin = (whole) => { const n = hourOf(a, false, whole); if (n === null) return; now.from = n; draw(whole ? a : null); }, ends = (whole) => { const n = hourOf(z, true, whole); if (n === null || n <= now.from) return; now.mins = n - now.from; now.set = true; draw(whole ? z : null); }; a.oninput = () => begin(true); z.oninput = () => ends(true); a.onchange = () => begin(false); z.onchange = () => ends(false);
    /* A length in the words counts until the end is chosen. */
    words.oninput = () => { lead.sheet.dirty = Boolean(words.value.trim()); wrong.hidden = true; drawNear(); if (now.tick && !now.asked) now.life = now.tick.checked = life || quickOwn(words.value.trim()); says(); if (now.set || !words.value.trim()) return; const n = LeadText.one(boxTask(words.value), leadState(), leadCtx()).item?.effort; now.mins = Math.min(1440 - now.from, n || HOURS1.usual); draw(); };
    form.append(what, times, long); what.hidden = !what.childElementCount; const goes = card && (x.kind === "item" || (x.kind === "meet" && x.id)), paint = () => form.querySelectorAll(".dc-days button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.day === now.date))); let when; if (change || goes) { const box = el("div", "lead-field"), l = box.appendChild(el("label", "", t("Day"))); when = box.appendChild(el("input")); l.htmlFor = when.id = "hour-day"; when.type = "date"; when.min = leadToday(); when.value = date; when.oninput = () => { if (isDay(when.value)) { now.date = when.value; paint(); draw(); } }; if (goes) { when.before(dcDays((d) => { now.date = when.value = d; paint(); draw(); })); } if (x.session || goes) form.append(box); if (goes) paint(); }
    form.append(say); if (!x && ryFrame()) { const l = form.appendChild(el("label", "check")), c = l.appendChild(el("input")); c.type = "checkbox"; c.checked = life; c.onchange = () => { now.life = c.checked; now.asked = true; says(); }; l.append(t("It is personal")); now.tick = c; }
    foot.append(go); if (card) foot.append(...dcFoot(card, date)); if (!x) { const b = leadButton(t("It is a meeting"), () => { const text = words.value.trim(); lead.sheet.dirty = false; leadMeeting("", { title: text, date, from: now.from, mins: now.mins }); }, "link"); foot.append(b); } form.append(wrong, foot);
    const no = (text, box) => { wrong.textContent = text; wrong.hidden = false; box.setAttribute("aria-invalid", "true"); box.focus(); };
    form.onsubmit = async (event) => {
      event.preventDefault(); if (go.disabled) return; if (document.activeElement === a) begin(false); if (document.activeElement === z) ends(false); const p = hourOf(a), q = hourOf(z, true); if (!x && !words.value.trim()) return no(t("Write what you will do, or take it from your backlog."), words); if (p === null) return no(t("Choose when it begins."), a); if (q === null || q <= p) return no(t("It has to end after it begins."), z);
      const sheet1 = lead.sheet, got = card ? await dcMove(x, now.date, p, q - p, go) : change ? await hourMove(x, now.date, p, q - p, go) : x ? await deskPut(x, now.date, p, q - p, go, true) : await hourNew({ title: words.value.trim(), date: now.date, from: p, mins: q - p, life: now.life }, go); go.disabled = false; if (!got || lead.sheet !== sheet1) return; sheet1.dirty = false; if (change && back) back(); else leadClose(true);
    }; body.append(form); draw(); drawNear(); if (!x) setTimeout(() => { if (words.isConnected) words.focus(); });
  }, ways);
}
/* From, To and minutes in another form say the same. */
function hourPair({ from, to, mins }) {
  const put = () => { const a = hourOf(from), n = Number(mins.value); to.value = a === null || !n ? "" : hourText(a + n); }; from.addEventListener("input", put); mins.addEventListener("input", put); to.addEventListener("input", () => { const a = hourOf(from), b = hourOf(to, true); if (a !== null && b !== null && b > a) mins.value = b - a; }); put();
}

/* ---- From the backlog ---- */
/* Everything without a day first, in its order; then what stands on another day. */
const hourList = (base, date = planDate()) => { const { next, wait, dated } = deskList(base); return [...next, ...wait, ...dated.filter((x) => x.date !== date)].filter((x) => ["item", "step"].includes(x.kind) && (x.kind !== "item" || Lead.isMine(x.one))); };
/* slot: a time that is waiting for something. Without one, each line says the next free time, and one tap there puts it in; the list stays open for the next one. */
function hourPick({ date = planDate(), slot = null, back, find = "" } = {}) {
  if (!workReady()) return planTab("backlog"); const day = date === leadToday() ? t("today") : nice(date, { weekday: "long" }), again = () => hourPick({ date, slot, back, find });
  leadOpen(t("Add from backlog"), (body) => {
    const base = planBase(), { next, wait } = deskList(base), all = hourList(base, date), gaps = deskGaps(date, base), box = el("div", "hour-list"), search = el("input"); body.append(el("p", "soft", slot ? t("For {span}. Tap what you will do then.", { span: `${date === leadToday() ? t("today") : leadDay(date)}, ${slot.mins ? hourSpan(slot.from, slot.mins) : t("from {time}", { time: hourText(slot.from) })}` }) : t("Tap a task to choose its start and end. The time on the right is the next free one: a tap there puts it in at once.")));
    if (!all.length) return void body.append(el("p", "back-none", t("Your backlog is empty.")), leadButton(t("Write something new"), () => hourOpen({ date, ...(slot || {}), back }), "main"));
    search.type = "search"; search.id = "hour-find"; search.placeholder = t("Search"); search.setAttribute("aria-label", t("Search your backlog")); search.value = find; if (all.length > 6) body.append(search);
    const line = (x) => {
      const li = el("li", "hour-row"), b = li.appendChild(leadButton("", () => hourOpen({ date, ...(slot || {}), title: "", x, back: slot ? back : again }), "hour-take")), text = b.appendChild(el("span")), sub = [x.date ? planBig(leadDay(x.date)) : "", x.kind === "step" ? t("growth step") : backSub(x)].filter(Boolean).join(" · "), mins = deskMins(x), at = slot ? null : planSpot(gaps, Math.min(480, deskNeed(x))); li.dataset.key = x.key; text.append(el("b", "", x.title)); if (sub) text.append(el("small", "", planBig(sub))); if (mins) b.append(el("span", "len", leadLong(mins)));
      if (at !== null) { const c = leadButton(hourText(at), async (n) => { if (await deskToday(x, n, date)) again(); }, "back-today"); c.setAttribute("aria-label", t("Put it at {time}: {title}", { time: hourText(at), title: x.title })); li.append(c); } return li;
    };
    const draw = () => { find = search.value; const text = bare(find.trim()), fits = (x) => !text || bare(x.title).includes(text), part = (name, rows) => { const list = rows.filter((x) => all.includes(x) && fits(x)); if (!list.length) return []; const ul = el("ul", "hour-rows"); ul.append(...list.slice(0, 60).map(line)); return [el("h3", "", name), ul]; }, out = [...part(t("The most important on top"), [...next, ...wait]), ...part(t("On another day"), all.filter((x) => x.date))]; box.replaceChildren(...(out.length ? out : [el("p", "soft", t("Nothing in your backlog has these words."))])); };
    search.oninput = draw; body.append(box); draw(); if (all.length > 6 && V_MOUSE.matches) setTimeout(() => { if (search.isConnected) search.focus(); });
  }, { back, again });
}
$("day-pick").onclick = () => hourPick();

/* ---- Drawing on the hours, with a mouse ---- */
/* The time beside the pointer, so that a start can be aimed at. */
function hourMark(min) { const box = $("line-at"); box.hidden = min === null; if (min === null) return; box.style.top = `${deskY(min)}px`; box.textContent = hourText(min); }
/* Follows the pointer until it is let go. Escape leaves everything as it was. */
function hourFollow(move, end) {
  const stop = (keep) => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", off); removeEventListener("keydown", key, true); document.body.classList.remove("is-sizing"); hourGhost(null); end(keep); }, up = () => stop(true), off = () => stop(false), key = (event) => { if (event.key !== "Escape") return; event.preventDefault(); event.stopPropagation(); stop(false); };
  document.body.classList.add("is-sizing"); addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", off); addEventListener("keydown", key, true);
}
function hourGhost(from, mins, title = "") { const box = $("line-ghost"); box.hidden = from === null; if (from === null) return; box.style.top = `${deskY(from)}px`; box.style.height = `${Math.max(20, (mins / 60) * desk1.px - 3)}px`; box.replaceChildren(el("b", "", title ? planTitle(title, 60) : hourSpan(from, mins)), el("small", "", title ? hourSpan(from, mins) : leadLong(mins))); }
const hourIn = (min, x) => Math.max(Math.ceil(x.from / 5) * 5, Math.min(min, x.to));
{ const line = $("line"), free = (event) => { const b = V_MOUSE.matches && event.pointerType !== "touch" && event.target.closest?.(".free"); return b ? desk1.rows.get(b.closest("li")) : null; };
  line.addEventListener("pointermove", (event) => { const x = !document.body.matches(".is-sizing,.is-moving") && free(event); hourMark(x ? hourIn(hourSnap(deskMin(event.clientY)), { ...x, to: x.to - 5 }) : null); }); line.addEventListener("pointerleave", () => hourMark(null));
  line.addEventListener("pointerdown", (event) => {
    hour1.drew = false; const x = free(event); if (!x || event.button) return; const y = event.clientY, date = planDate(), start = hourIn(hourSnap(deskMin(y)), { ...x, to: x.to - 5 }); let spot = null;
    hourFollow((e) => { if (!spot && Math.abs(e.clientY - y) < 6) return; hourMark(null); const to = hourIn(hourSnap(deskMin(e.clientY)), x); spot = to >= start ? { from: start, to: hourIn(Math.max(to, start + HOURS1.step), x) } : { from: to, to: start }; hourGhost(spot.from, spot.to - spot.from); }, (keep) => { if (!spot) return; hour1.drew = true; if (keep) hourOpen({ date, from: spot.from, mins: spot.to - spot.from }); });
  }); }
/* A tap on free time. at: where it was, or null for the keyboard. */
function hourTap(event, x) { if (event.detail && hour1.drew) { hour1.drew = false; return; } hourOpen({ date: planDate(), from: hourIn(event.detail ? hourSnap(deskMin(event.clientY)) : x.from, { ...x, to: x.to - 5 }) }); }

/* ---- Longer or shorter ---- */
/* The edges of a block. It reaches as far as the thing before and the thing after it. */
function hourGrips(li, x) {
  if (!V_MOUSE.matches || x.done || x.offer || !(x.session || x.kind === "day")) return; for (const end of [false, true]) {
    const grip = li.appendChild(el("i", `grip${end ? " is-end" : ""}`)); grip.setAttribute("aria-hidden", "true"); grip.title = end ? t("Drag to change the end") : t("Drag to change the start"); grip.onclick = (event) => event.stopPropagation(); grip.onmousedown = (event) => event.preventDefault();
    grip.onpointerdown = (event) => {
      if (event.button) return; event.stopPropagation(); event.preventDefault(); const date = planDate(), day1 = dayHolds(date), stop = x.from + (x.mins || 30), others = [...day1.list, ...day1.meets].filter((y) => y.from !== undefined && (x.session ? y.session !== x.session : y.key !== x.key)), lo = Math.max(Math.min(day1.hours.from, x.from), ...others.map((y) => y.from + (y.mins || 30)).filter((m) => m <= x.from)), hi = Math.min(Math.max(day1.hours.to, stop), ...others.map((y) => y.from).filter((m) => m >= stop)); let spot = null; li.draggable = false;
      hourFollow((e) => { const m = Math.max(lo, Math.min(hi, hourSnap(deskMin(e.clientY)))); spot = end ? { from: x.from, mins: Math.max(Math.min(HOURS1.step, hi - x.from), m - x.from) } : { from: Math.min(m, stop - Math.min(HOURS1.step, stop - lo)), mins: 0 }; if (!end) spot.mins = stop - spot.from; li.classList.add("is-drag"); hourGhost(spot.from, spot.mins, x.title); }, (keep) => { li.draggable = true; li.classList.remove("is-drag"); if (keep && spot && (spot.from !== x.from || spot.mins !== (x.mins || 30))) hourMove(x, date, spot.from, spot.mins); });
    };
  }
}
