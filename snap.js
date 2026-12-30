"use strict";
/* The meetings of a day from a photo or a screenshot of a calendar. The picture is read on this device by a reader that comes with the app (snap-read.js, vendor/ocr*). It is sent nowhere and never saved.
   What was found stands in a list to be checked. Only what keeps its tick goes into the day, in one step that can be taken back. */
const SNAP_PICS = 4, SNAP_WAIT = 90, SNAP_ASK = w("This is a picture of my calendar. Write down every meeting of the day, one per line, like this: 10:00-11:30 Name of the meeting. Use the 24-hour clock. Leave out cancelled ones. Write only these lines.");
const snap1 = { date: "", pics: [], rows: [], days: null, note: "", run: 0, worker: null, wide: false };
const snapFile = (name) => new URL(`vendor/${name}`, document.baseURI).href, snapCan = () => typeof WebAssembly === "object" && typeof Worker === "function" && !$("packed:vendor/pdf6.min.js"); // the copy in one single file has no reader
const snapMin = (text) => { const m = String(text).match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; }, snapClock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`, snapWeekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
/* The day with this name in the same week, from Monday on. */
const snapNear = (date, day) => Lead.plus(date, ((day + 6) % 7) - ((snapWeekday(date) + 6) % 7));

/* ---- The reader ---- */
function snapScript(name) { return new Promise((done, fail) => { const x = document.createElement("script"); x.src = snapFile(name); x.onload = done; x.onerror = () => { x.remove(); fail(new Error(name)); }; document.head.append(x); }); }
async function snapStart() {
  if (!window.Tesseract) await snapScript("ocr.min.js"); if (!window.OCR_WORDS) await snapScript("ocr-words.js"); const raw = atob(window.OCR_WORDS), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  let bad; const broken = new Promise((_, fail) => { bad = fail; }), worker = await Promise.race([broken, window.Tesseract.createWorker([{ code: "eng", data: bytes }], 1, { workerPath: snapFile("ocr-worker.min.js"), corePath: snapFile("ocr-core.js"), workerBlobURL: false, cacheMethod: "none", errorHandler: (e) => bad(new Error(String(e))) })]);
  await worker.setParameters({ tessedit_pageseg_mode: "11", user_defined_dpi: "300" }); return worker;
}
/* It takes a lot of memory, so it goes when the sheet is closed. */
function snapStop() { const was = snap1.worker; snap1.worker = null; was?.then((x) => x.terminate()).catch(() => {}); }
const snapLate = (work) => { let id; return Promise.race([work, new Promise((_, fail) => { id = setTimeout(() => fail(new Error("too long")), SNAP_WAIT * 1000); })]).finally(() => clearTimeout(id)); };
/* One picture: its colours, and the lines of words on it. */
async function snapPage(file) {
  const url = URL.createObjectURL(file); try {
    const img = await createImageBitmap(file).catch(() => new Promise((done, fail) => { const x = new Image(); x.onload = () => done(x); x.onerror = () => fail({ code: "picture" }); x.src = url; })); snap1.worker ||= snapStart(); const worker = await snapLate(snap1.worker);
    const look = async (scale) => {
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale)); const pen = c.getContext("2d", { willReadFrequently: true }); pen.imageSmoothingQuality = "high"; pen.fillStyle = "#fff"; pen.fillRect(0, 0, c.width, c.height); pen.drawImage(img, 0, 0, c.width, c.height);
      const px = pen.getImageData(0, 0, c.width, c.height), clean = SnapRead.even(px); pen.putImageData(new ImageData(clean.data, clean.width, clean.height), 0, 0); const { data: got } = await snapLate(worker.recognize(c, {}, { blocks: true, text: false })); c.width = c.height = 0;
      return { px, lines: (got.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ ...l.bbox, base: l.baseline, words: l.words.map((x) => ({ text: x.text, conf: x.confidence, ...x.bbox })) })) };
    };
    const scale = Math.min(2, 2300 / Math.max(img.width, img.height)), first = await look(scale), less = SnapRead.smaller(first.lines), page = less < 1 ? await look(scale * less) : first; img.close?.(); return page;
  } finally { URL.revokeObjectURL(url); }
}

/* ---- What was found, and what stands there already ---- */
const snapBare = (x) => x && data.views?.snap?.bare === true;
function snapRows(found) {
  const seen = new Set(); return found.filter((x) => { const k = `${x.from}/${x.to}/${bare(x.title)}`; return !seen.has(k) && seen.add(k); }).sort((a, b) => a.from - b.from || a.to - b.to).map((x) => ({ on: !x.off, from: x.from, to: x.to, title: x.title, note: x.off ? t("cancelled") : x.guess ? t("please check") : "", ask: x.guess && !x.off }));
}
/* The meetings of that day are laid beside the new ones: the same one never stands there twice, and none that is there goes without being seen. */
function snapMerge(rows, date) {
  const s = leadRaw(), had = (s.days[date]?.busy || []).map((x) => ({ ...x })), other = [...Object.values(s.meetings).filter((x) => Lead.live(x) && x.date === date && between(x.from, 0, 1439)).map((x) => ({ from: x.from, to: x.from + (x.mins || 30), title: x.title })), ...(calDays()?.[date] || []).filter((x) => !x.e?.all).map((x) => ({ from: x.from, to: x.to, title: x.e?.title || "" }))], near = (x, y) => x.from === y.from && x.to === y.to, used = new Set();
  const out = rows.map((r) => { if (other.some((x) => near(x, r))) return { ...r, on: false, ask: false, note: t("stands there already") }; const same = had.find((x) => !used.has(x) && near(x, r)) || had.find((x) => !used.has(x) && x.title && bare(x.title) === bare(r.title)); if (!same) return r; used.add(same); return near(same, r) ? { ...r, title: same.title || r.title, had: true, ask: false, note: r.on ? "" : r.note } : { ...r, had: true, note: t("was {from} to {to}", { from: Lead.clockText(same.from), to: Lead.clockText(same.to) }) }; });
  return [...out, ...had.filter((x) => !used.has(x)).map((x) => ({ on: true, from: x.from, to: x.to, title: x.title || "", old: true, had: true, note: t("was there before, not in the picture") }))].sort((a, b) => a.from - b.from || a.to - b.to);
}

/* ---- The sheets ---- */
function snapOpen(date = planDate()) {
  if (!workReady()) return openBox(); if (leadState().days[date]?.busy?.some((x) => x.priv)) return void privStop(() => snapOpen(date)); Object.assign(snap1, { date, pics: [], rows: [], days: null, note: "", told: false, slant: false }); snapFirst();
}
/* Leaving by any way ends the reading and lets go of the pictures. */
function snapSheet(title, fill, keep = false) { leadOpen(title, fill); const run = ++snap1.run, sheet = lead.sheet; sheet.end = () => { if (snap1.run === run) snap1.run++; if (!keep || !snap1.wide) { snapStop(); snap1.pics.forEach((x) => URL.revokeObjectURL(x.url)); snap1.pics = []; } snap1.wide = false; }; return run; }
const snapOn = (fill) => { snap1.wide = true; fill(); }; // from one of these sheets to the next: pictures and reader stay
function snapPick(run) {
  const file = el("input"); file.type = "file"; file.accept = "image/*"; file.multiple = true; file.hidden = true; file.id = "snap-file"; file.setAttribute("aria-label", t("Picture of your calendar")); file.onchange = () => { const files = [...file.files]; file.value = ""; if (files.length) run(files); }; return file;
}
function snapFirst(trouble = "", paste = false) {
  snapSheet(t("Meetings for {day}", { day: leadDay(snap1.date) }), (body) => {
    const can = snapCan(), file = snapPick(snapTake), wrong = el("p", "lead-wrong", trouble), row = el("div", "row lead-foot"), fold = el("details", "lead-more"), text = el("textarea"), asked = el("textarea"), go = leadButton(t("Look at the lines"), () => { if (!text.value.trim()) return text.focus(); const got = SnapRead.text(text.value, { today: leadToday(), want: snapWeekday(snap1.date) }); if (!got.meetings.length) { oops.hidden = false; return text.focus(); } snapFound([got]); }), oops = el("p", "lead-wrong", t("I found no times in it. Write one meeting per line, like 10:00-11:30 Weekly."));
    wrong.hidden = !trouble; wrong.setAttribute("role", "alert"); oops.hidden = true; oops.setAttribute("role", "alert"); const add = leadButton(t("Photo or screenshot"), () => file.click(), "main"); add.id = "snap-go";
    if (can) body.append(el("p", "", t("Take a photo of your calendar, or choose a screenshot. One day fills in best.")), el("p", "soft", t("It is read here on your device. The picture is sent nowhere and isn't kept."))); body.append(wrong, file);
    const type = leadButton(t("Type them"), () => { lead.sheet.dirty = false; leadDaySheet(snap1.date); }, can ? "" : "main"); type.id = "snap-type"; row.append(...(can ? [add] : []), type, ...(calMay() ? [leadButton(t("Connect Google Calendar"), () => calSet(), "link")] : [])); body.append(row);
    text.id = "snap-text"; text.rows = 5; text.maxLength = 8000; text.setAttribute("aria-label", t("The text of your day")); text.placeholder = t("10:00-11:30 Weekly\n14:00-14:30 Call with the supplier"); text.oninput = () => { oops.hidden = true; if (lead.sheet) lead.sheet.dirty = Boolean(text.value.trim()); }; const copy = leadButton(t("Copy the question"), () => navigator.clipboard.writeText(t(SNAP_ASK)).then(() => toast(t("Copied.")), () => { asked.hidden = false; asked.select(); }), "link");
    fold.open = paste; fold.append(el("summary", "", t("Paste text instead")), text, oops, el("p", "soft", t("ChatGPT or Copilot can read a difficult picture too: add it there yourself, with this question, and paste the answer here. The picture then goes to them.")), el("div", "row")); fold.lastChild.append(go, copy); asked.hidden = true; asked.readOnly = true; asked.rows = 4; asked.value = t(SNAP_ASK); asked.setAttribute("aria-label", t("Text to copy")); fold.append(asked); body.append(fold);
    body.onpaste = (event) => { const files = [...(event.clipboardData?.files || [])].filter((x) => x.type.startsWith("image/")); if (files.length && can) { event.preventDefault(); snapTake(files); } };
    body.ondragover = (event) => { if (can && [...(event.dataTransfer?.items || [])].some((x) => x.kind === "file")) event.preventDefault(); }; body.ondrop = (event) => { const files = [...(event.dataTransfer?.files || [])].filter((x) => x.type.startsWith("image/")); if (files.length && can) { event.preventDefault(); snapTake(files); } };
  }, true);
}
async function snapTake(files) {
  lead.sheet.dirty = false; const room = SNAP_PICS - snap1.pics.length, before = snap1.rows; if (room < 1) return toast(t("At most {n} pictures fit at once.", { n: SNAP_PICS })); let run = 0, state;
  snapOn(() => { run = snapSheet(t("Reading your calendar"), (body) => { state = el("p", "", t("This takes a few seconds, the first time a little longer. Nothing leaves this device.")); state.setAttribute("role", "status"); body.append(state, leadButton(t("Stop"), () => { snapStop(); snapOn(() => (before.length ? snapLook(before) : snapFirst())); })); }, true); });
  await new Promise((done) => setTimeout(done, 60)); const news = []; try { for (const file of files.slice(0, room)) { const page = await snapPage(file); if (snap1.run !== run) return; news.push({ ...page, url: URL.createObjectURL(file) }); } }
  catch (error) { if (snap1.run !== run) return; news.forEach((x) => URL.revokeObjectURL(x.url)); snapStop(); const bad = error?.code === "picture"; if (before.length) toast(t("That picture couldn't be read.")); return snapOn(() => (before.length ? snapLook(before) : snapFirst(bad ? t("That picture couldn't be opened. Choose a JPG or PNG, or take a screenshot.") : t("The reader doesn't start here. Try once more, or paste or type your meetings."), !bad))); }
  snap1.pics.push(...news); if (!before.length || snap1.days) return snapOn(() => snapFound());
  const mine = snapMine(), more = snapRows(news.flatMap((x) => SnapRead.read(x, x.px, { today: leadToday(), want: snapWeekday(snap1.date) }).meetings)); // what was put right by hand stays; the next picture only adds
  snap1.found = [...mine, ...more.filter((x) => !mine.some((y) => x.from === y.from && (x.to === y.to || bare(x.title) === bare(y.title))))]; snapOn(() => snapLook());
}
/* Pictures of a week are read again for the day that is wanted. */
function snapFound(given) {
  const opt = { today: leadToday(), want: snapWeekday(snap1.date) }; let got = given || snap1.pics.map((x) => SnapRead.read(x, x.px, opt)); const said = [...new Set(got.flatMap((x) => x.dates))]; snap1.note = "";
  if (!given && !snap1.told && said.length === 1 && said[0] !== snap1.date && Math.abs(Lead.gap(leadToday(), said[0])) < 60 && said[0] >= leadToday()) { snap1.date = said[0]; snap1.note = t("The picture says {day}, so I chose that day.", { day: nice(said[0]) }); }
  snap1.days = got.find((x) => x.days)?.days || null; snap1.slant = got.some((x) => x.photo && x.kind === "grid"); const all = got.flatMap((x) => x.meetings); snap1.found = snapRows(all);
  if (!all.length && !snap1.days) return snapFirst(t("I found no meetings in this picture. A screenshot works better than a photo; a photo should be straight and sharp, with the hours at the side."), true); snap1.miss = got.some((x) => x.missing) && !all.length; snapLook();
}
function snapLook(rows = snapMerge(snap1.found, snap1.date)) {
  snap1.rows = rows; const key = newId(), date = snap1.date, rev = leadRaw().days[date]?.rev || 0; snapSheet(t("Is this right?"), (body) => {
    const form = body.appendChild(el("form", "lead-form snap")), top = el("div", "snap-day"), day = el("input"), label = el("label", "", t("Day")), list = el("ul", "snap-list"), wrong = el("p", "lead-wrong"), foot = el("div", "row lead-foot"), go = el("button", "main"), file = snapPick(snapTake); form.noValidate = true; day.type = "date"; day.id = "snap-day"; label.htmlFor = day.id; day.value = date; day.min = leadToday(); wrong.hidden = true; wrong.setAttribute("role", "alert"); go.id = "snap-save";
    day.oninput = (event) => event.stopPropagation(); day.onchange = () => { if (!isDay(day.value) || day.value < leadToday()) { day.value = snap1.date; return; } snapDay(day.value); }; top.append(label, day); form.append(top); if (snap1.note) form.append(el("p", "soft", snap1.note)); if (snap1.slant) form.append(el("p", "soft", t("The photo is a little slanted, so please check the times. A screenshot is exact.")));
    if (snap1.days) { const picks = el("div", "row snap-week"); picks.setAttribute("role", "group"); picks.setAttribute("aria-label", t("Days in the picture")); snap1.days.forEach((n) => { const d = snapNear(date, n); if (d < leadToday()) return; const b = leadButton(nice(d, { weekday: "short", day: "numeric" }), () => snapDay(d), "round-text"); b.setAttribute("aria-pressed", String(d === date)); picks.append(b); }); form.append(el("p", "soft", snap1.miss ? t("The picture shows a week, but not {day}. Choose one of its days.", { day: nice(date) }) : t("The picture shows a week. This is one day of it.")), picks); }
    if (snap1.pics.length) { const see = el("details", "lead-more"); see.append(el("summary", "", snap1.pics.length > 1 ? t("Look at the pictures") : t("Look at the picture")), ...snap1.pics.map((x, i) => { const img = el("img", "snap-pic"); img.src = x.url; img.alt = t("Picture {n} of your calendar", { n: i + 1 }); return img; })); see.open = matchMedia("(min-height:900px) and (min-width:900px)").matches; form.append(see); }
    const count = () => { const n = rows.filter((r) => r.on).length, had = rows.some((r) => r.had); go.disabled = !n && !had; go.textContent = !n && had ? t("Take them out of the day") : n === 1 ? t("Put 1 meeting into the day") : t("Put {n} meetings into the day", { n }); };
    const draw = () => { list.replaceChildren(...rows.map((r, i) => snapRow(r, i, count))); count(); }, more = leadButton("", () => { const last = rows.filter((r) => r.on).at(-1), from = Math.min(1380, last ? last.to : 600); rows.push({ on: true, from, to: from + 30, title: "", note: "" }); draw(); list.lastChild.querySelector("input[type=text]").focus(); if (lead.sheet) lead.sheet.dirty = true; }, "link"); more.innerHTML = '<svg aria-hidden="true"><use href="#i-add"/></svg>'; more.append(t("One is missing")); more.id = "snap-more";
    const keep = el("label", "check"), bareBox = el("input"); bareBox.type = "checkbox"; bareBox.id = "snap-bare"; bareBox.checked = snapBare(true); keep.append(bareBox, t("Keep only the times, not the names")); list.classList.toggle("is-bare", bareBox.checked); bareBox.onchange = () => { list.classList.toggle("is-bare", bareBox.checked); vKeep({ snap: { bare: bareBox.checked } }); };
    foot.append(go, ...(snap1.pics.length && snap1.pics.length < SNAP_PICS ? [leadButton(t("Another picture"), () => file.click())] : []), leadButton(t("Start again"), () => { lead.sheet.dirty = false; snapOpen(date); }, "link")); const line = el("div", "snap-under"); line.append(more, keep); form.append(list, line, el("p", "soft", t("Names of meetings are kept in your notes. Leave out customers and anything confidential.")), wrong, file, foot); draw();
    form.onsubmit = async (event) => {
      event.preventDefault(); if (go.disabled) return; wrong.hidden = true; const on = rows.filter((r) => r.on), bad = on.findIndex((r) => !(r.from >= 0 && r.to > r.from && r.to <= 1440)); if (bad >= 0) { const r = on[bad]; wrong.textContent = Number.isFinite(r.from) && Number.isFinite(r.to) ? t("{title} has to end after it begins.", { title: r.title.trim() || t("A meeting") }) : t("{title} needs a beginning and an end.", { title: r.title.trim() || t("A meeting") }); wrong.hidden = false; list.children[rows.indexOf(r)].querySelector("input[type=time]").focus(); return; } if (on.length > 40) { wrong.textContent = t("At most 40 meetings fit into a day."); wrong.hidden = false; return; }
      go.disabled = true; const plain = bareBox.checked, busy = on.sort((a, b) => a.from - b.from || a.to - b.to).map((r) => ({ from: snapClock(r.from), to: snapClock(r.to), title: plain && !r.old ? "" : r.title.replace(/\s+/g, " ").trim().slice(0, 120) }));
      try { await leadDo({ op: "day", date, busy }, { key, expect: { [`days/${date}`]: rev }, said: on.length === 1 ? t("1 meeting is in {day}.", { day: nice(date) }) : t("{n} meetings are in {day}.", { n: on.length, day: nice(date) }) }); lead.sheet.dirty = false; leadClose(true); if (tab === "today" && date !== planDate()) planTo(date === leadToday() ? "" : date); else drawToday(); }
      catch (e) { if (!wrong.isConnected) return toast(leadError(e)); wrong.textContent = leadError(e); wrong.hidden = false; go.disabled = false; }
    };
  }, true); lead.sheet.dirty = rows.some((r) => r.on && !r.old);
}
/* Another day: what was changed by hand stays, unless the picture has other meetings for that day. */
const snapMine = () => snap1.rows.filter((r) => !r.old).map((r) => ({ ...r, had: false, note: r.ask ? r.note : "", on: r.on || r.note === t("stands there already") }));
function snapDay(date) { const mine = snapMine(); snap1.date = date; snap1.told = true; snap1.note = ""; lead.sheet.dirty = false; snapOn(() => { if (snap1.days && snap1.pics.length) return snapFound(); snap1.found = mine; snapLook(); }); }
function snapRow(r, i, count) {
  const li = el("li"), tick = el("input"), name = el("input"), times = el("span", "snap-times"), say = el("small", "", r.note), who = { n: i + 1 }, look = () => { li.classList.toggle("is-off", !r.on); li.classList.toggle("is-ask", Boolean(r.ask && r.on)); }, touched = () => { r.ask = false; if (r.note === t("please check")) r.note = say.textContent = ""; look(); if (lead.sheet) lead.sheet.dirty = true; };
  tick.type = "checkbox"; tick.checked = r.on; tick.setAttribute("aria-label", t("Take meeting {n}", who)); tick.onchange = () => { r.on = tick.checked; look(); count(); if (lead.sheet) lead.sheet.dirty = true; }; name.type = "text"; name.value = r.title; name.maxLength = 120; name.placeholder = t("Meeting"); name.setAttribute("aria-label", t("Name of meeting {n}", who)); name.oninput = () => { r.title = name.value; touched(); };
  const clock = (which, words) => { const box = el("input"); box.type = "time"; box.value = Number.isFinite(r[which]) && r[which] < 1440 ? snapClock(r[which]) : which === "to" && r.to === 1440 ? "23:59" : ""; box.setAttribute("aria-label", words); box.oninput = () => { const gap = r.to - r.from; r[which] = snapMin(box.value); if (which === "from" && gap > 0 && r.from + gap < 1440 && document.activeElement === box) { r.to = r.from + gap; to.value = snapClock(r.to); } touched(); }; return box; }, to = clock("to", t("End of meeting {n}", who)), from = clock("from", t("Beginning of meeting {n}", who));
  times.append(from, el("span", "", "–"), to); li.append(tick, times, name, say); look(); return li;
}
