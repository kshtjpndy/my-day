"use strict";
/* The app on its own web address, without Claude: put on the Home Screen of a phone it opens like any other app, also without a connection (tools/phone.js makes the files).
   All notes stay on the device, unless the person connects a second one: then they also lie, locked, in the person's own private place on GitHub (sync.js), the only address the page may talk to. Without that, the person's copy as a file is the only second place there is, and the app asks for it once a week.
   None of this shows on the page in Claude. */
const OWN_APP = ALONE && location.protocol !== "file:", IN_APP = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true, phone1 = { reg: null, safe: null, back: null, off: false };

/* ---- Where the notes are kept ---- */
/* A browser gives a page only about five million letters of the simple store. The big one has room for years. Everything is read once at the start, and each change is written at once.
   A phone may close the big store while the app is in the background, so a failed write opens it again and tries once more. A change that can't be written is taken back and reported. */
async function bigBox(name = "my-day") {
  const open = () => new Promise((done, fail) => { const ask = indexedDB.open(name, 1); ask.onupgradeneeded = () => ask.result.createObjectStore("notes"); ask.onsuccess = () => done(ask.result); ask.onerror = ask.onblocked = () => fail(ask.error || new Error("no store")); });
  const run = (mode, work) => new Promise((done, fail) => { const go = store.transaction("notes", mode), ask = work(go.objectStore("notes")); go.oncomplete = () => done(ask.result); go.onerror = go.onabort = () => fail(go.error || new Error("not written")); });
  let store = await open(), waiting = [], told = () => {}; const again = async (mode, work) => { try { return await run(mode, work); } catch { try { store.close(); } catch { /* closed already */ } store = await open(); return run(mode, work); } };
  const keys = await again("readonly", (x) => x.getAllKeys()), values = await again("readonly", (x) => x.getAll()), all = new Map(keys.map((key, i) => [key, values[i]])), air = "BroadcastChannel" in window ? new BroadcastChannel(name) : null;
  if (air) air.onmessage = async ({ data: key }) => { const value = await again("readonly", (x) => x.get(key)).catch(() => undefined); if (value === undefined) all.delete(key); else all.set(key, value); told(); };
  const keep = (key, value) => { out.wrote?.(key); const old = all.get(key); if (value === undefined) all.delete(key); else all.set(key, value); waiting.push(again("readwrite", (x) => (value === undefined ? x.delete(key) : x.put(value, key))).then(() => air?.postMessage(key), (error) => { if (all.get(key) === value) { if (old === undefined) all.delete(key); else all.set(key, old); } throw error; })); };
  const out = { getItem: (key) => all.get(key) ?? null, setItem: (key, value) => keep(key, value), removeItem: (key) => { if (all.has(key)) keep(key); }, keys: () => [...all.keys()], saved: () => { const now = waiting; waiting = []; return Promise.all(now); }, onchange: (run2) => { told = run2; } }; return out;
}
const ownStore = async () => { if (!OWN_APP) return browserStore(OWN_PLACE, null); const box = await bigBox(), store = browserStore(OWN_PLACE, box); syncStart(box, store); return store; };

/* ---- Handing over a file ---- */
/* An app on the Home Screen of an iPhone can't download. It hands the file to the sheet for sharing instead, where "Save to Files" keeps it. That sheet only opens right after a tap, so if too much time has passed the page asks for one more. */
const FILE_KINDS = { json: "application/json", ics: "text/calendar", pdf: "application/pdf", txt: "text/plain", zip: "application/zip", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
const canHand = (file) => { try { return Boolean(phoneKind() && navigator.canShare?.({ files: [file] })); } catch { return false; } };
async function phoneSave(filename, contents) {
  const kind = FILE_KINDS[filename.split(".").pop()] || "application/octet-stream", file = [new File([contents], filename, { type: kind }), new File([contents], `${filename}.txt`, { type: "text/plain" })].find((x, i) => (!i || kind === FILE_KINDS.json) && canHand(x)); if (!file) return null;
  const give = async () => { try { await navigator.share({ files: [file] }); toast(filename.endsWith(".ics") ? t("If you saved it to Files, open it there and add the entries to your calendar.") : t("Handed over. Keep it in a private place.")); return true; } catch (error) { return error?.name === "AbortError" ? false : null; } };
  const first = await give(); if (first !== null) return first;
  return new Promise((done) => { const box = $("phone-file"), end = (value) => { box.close(); done(value); }; $("phone-file-go").onclick = async () => { const now = await give(); if (now === null) toast(t("This phone doesn't take the file. Use Copy my notes instead.")); end(Boolean(now)); }; $("phone-file-no").onclick = () => end(false); box.oncancel = (event) => { event.preventDefault(); end(false); }; $("phone-file-name").textContent = filename; box.showModal(); });
}

/* ---- The first time ---- */
/* On an iPhone the app on the Home Screen and the same page in Safari keep separate notes. So the app comes first, and the notes come into it afterwards. */
const phoneSteps = () => (phoneKind() === "apple" ? [t("Open this page in Safari, if it isn't already."), t("Tap Share: the square with the arrow. In newer versions it is behind the three dots beside the address."), t("Scroll down and tap Add to Home Screen. Leave Open as Web App on, and tap Add."), t("Close Safari and open the new icon. Your notes come in there.")] : [t("Tap the menu of your browser: the three dots."), t("Tap Add to Home screen or Install, and confirm."), t("Open the new icon. Your notes come in there.")]);
function phoneInstall(first = false) {
  leadOpen(t("Put it on your Home Screen"), (body) => { const list = el("ol", "where-steps"), row = el("div", "row"); phoneSteps().forEach((x) => list.append(el("li", "", x))); row.append(leadButton(first ? t("Go on here without it") : t("Close"), () => { leadClose(true); if (first) aiFirst(true); }, "link")); body.append(el("p", "", t("Then it opens like any other app, also without a connection.")), list, el("p", "soft", t("The app and this page in your browser keep separate notes. So don't fill it in here first.")), row); });
}
/* What stands under "Choose my saved copy" while there are no notes yet. */
function phoneFirst(body) {
  const how = el("details"), list = el("ol", "where-steps"), paste = el("details"), text = el("textarea"), wrong = el("p", "lead-wrong"); wrong.hidden = true; wrong.setAttribute("role", "alert"); text.rows = 4; text.id = "phone-paste"; text.placeholder = t("Paste the whole copy here"); text.setAttribute("aria-label", text.placeholder);
  const other = el("div", "row"); other.append(leadButton(t("I have a set-up code"), () => syncJoin(), "link")); body.append(el("p", "soft", t("Do you use this app on another device? Then connect the two.")), other);
  [t("Open your page in Claude and tap More, Settings, Save a copy of my notes."), t("Choose Save to Files."), t("Come back here and choose that file.")].forEach((x) => list.append(el("li", "", x))); how.append(el("summary", "", t("Where do I get the file?")), list);
  paste.append(el("summary", "", t("Paste it instead")), el("p", "soft", t("In Claude, search All tools for Copy my notes. That copies everything as text.")), text, wrong, leadButton(t("Bring these notes in"), async () => { const found = readBackup(text.value.trim()); wrong.textContent = t("That isn't a complete copy of your notes. Nothing was changed."); wrong.hidden = Boolean(found); if (!found) return; leadClose(true); await swap(found.notes, t("Your notes are back.")); })); body.append(how, paste);
}

/* ---- The copy once a week ---- */
const COPY_DAYS = 7;
/* One line on top of Plan. Without it nobody would think of the copy before the phone is lost. */
function phoneLine() { if (!OWN_APP || !loaded || phone1.off) return; const now = $("where").dataset.what || "", on = tab === "today" && !lead.demo, due = on && syncTrouble() ? "sync" : on && lifeCopy() ? "copy" : ""; if (due && (!now || now === "copy")) drawWhere(due); else if (!due && ["copy", "sync"].includes(now)) drawWhere(""); }
const phoneCopy = () => { const row = el("div", "row"); row.append(leadButton(t("Save a copy"), async () => { await copyFile(); phoneLine(); }), leadButton(t("Later"), async () => { await vKeep({ later: leadToday() }, "life"); phoneLine(); }, "link")); return [el("p", "", t("Your notes are only on this device.")), row]; };

/* ---- About this app ---- */
async function phoneSheet() {
  let kept = null; try { kept = await navigator.storage?.persisted?.() ?? null; } catch { /* not known */ } const last = data.life?.copied;
  leadOpen(t("About this app"), (body) => { const part = (title, text, ...more) => body.append(el("h3", "", title), el("p", "", text), ...more), row = (...x) => { const r = el("div", "row"); r.append(...x); return r; }, state = el("p", "soft"); state.setAttribute("role", "status");
    const link = syncLink(); part(t("Your notes"), link ? t("They are kept on this device and, locked with your password, in your own place on GitHub.") : t("They are kept on this device and nowhere else. The app doesn't send them anywhere by itself."), el("p", "soft", kept ? t("This device has promised not to clear them to make room.") : t("This device may clear them if it runs out of room, so keep a copy.")), el("p", "", last ? t("Last copy: {date}", { date: nice(last) }) : t("No copy yet.")), row(leadButton(t("Save a copy"), () => copyFile(), "main"), leadButton(t("Bring back a copy"), () => $("copy-pick").click(), "link")));
    part(t("Phone and computer"), link ? syncWords() : t("The same notes on all your devices, kept up to date by themselves."), row(leadButton(link ? t("Look at it") : t("Connect"), () => syncSheet(), "link"))); if (!IN_APP) body.append(row(leadButton(t("Put it on your Home Screen"), () => phoneInstall(), "link")));
    part(t("Version"), BUILD, row(leadButton(t("Look for a new version"), async () => { state.textContent = t("Looking"); try { await phone1.reg?.update(); } catch { state.textContent = t("That needs a connection."); return; } if (!phone1.reg) state.textContent = t("This browser doesn't keep the app, so it is always the newest."); else if (phone1.reg.installing || phone1.reg.waiting) { state.textContent = t("There is a new one. It opens in a moment."); phoneTurn(); } else state.textContent = t("You have the newest one."); }, "link")), state); });
}
/* What only works in Claude has no door here. */
const ONLY_CLAUDE = new Set(["My calendar", "A reminder in my calendar", "What works here", "Open it in Safari or Chrome", "Check the job market"]);

/* ---- Working without a connection, and new versions ---- */
/* A new version is fetched quietly and takes over when the app is left, so the next start has it and nothing changes in the middle of something. */
let turning = false; const phoneTurn = () => { turning = true; const next = phone1.reg?.waiting; if (next) return next.postMessage("go"); const coming = phone1.reg?.installing; coming?.addEventListener("statechange", () => { if (coming.state === "installed") coming.postMessage("go"); }); };
async function phoneKeep() {
  if (!OWN_APP) return; try { await navigator.storage?.persist?.(); } catch { /* then the weekly copy has to do */ } if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (turning) { turning = false; phoneLeave(); location.reload(); } });
  try { phone1.reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }); } catch { return; }
  let seen = Date.now(); document.addEventListener("visibilitychange", () => { if (document.hidden) return phone1.reg.waiting?.postMessage("go"); if (Date.now() - seen > 36e5) { seen = Date.now(); phone1.reg.update().catch(() => {}); } });
}

/* ---- Coming back from the other AI ---- */
/* A phone closes an app in the background when it needs the room, for example while the person is in ChatGPT. What was open is written down when the app is left and comes back for two hours. */
const AWAY_KEY = "my-day:left";
function phoneLeave() { if (!OWN_APP || !loaded) return; const open = whatIsOpen(), last = control && $("hand").open && chat && !chat.private && chat.turns.at(-1)?.role === "user" && chat.turns.at(-1); if (last) Object.assign(open, { chat: { ...chat, turns: chat.turns.slice(0, -1) }, kept: keptChats.has(chat.id), draft: last.text }); try { localStorage.setItem(AWAY_KEY, JSON.stringify({ at: Date.now(), hand: $("hand").open, open })); } catch { /* no room: then it starts fresh */ } }
function phoneBack() {
  if (!OWN_APP) return undefined; let was = null; try { was = safe(JSON.parse(localStorage.getItem(AWAY_KEY))); localStorage.removeItem(AWAY_KEY); } catch { /* damaged: start fresh */ } if (!was?.open || !(Date.now() - was.at < 72e5)) return undefined;
  if (was.hand) phone1.back = was.open.chat ? "chat" : "hand"; return was.open;
}
/* The question was over there when the app was closed: say how to go on. */
function phoneAfter() { if (!phone1.back) return; const what = phone1.back; phone1.back = null; toast(what === "chat" ? t("Your phone closed the app in between. Send your message again, then paste the answer you copied.") : t("Your phone closed the app in between. Start the same step again, then paste the answer you copied.")); }

if (OWN_APP) {
  document.body.classList.add("own-app"); $("life-app").hidden = false; $("life-app").onclick = () => phoneSheet(); document.addEventListener("visibilitychange", () => { if (document.hidden) phoneLeave(); }); addEventListener("pagehide", phoneLeave); phoneKeep();
}
if (ALONE) { $("voice-link").hidden = true; $("voice-help").firstElementChild.textContent = t("To speak, use the microphone key on your keyboard."); }
