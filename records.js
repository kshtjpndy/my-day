"use strict";
/* What really happened at work, kept apart from practice scores: milestones, evidence and work handed over. */
const EVIDENCE = { planned: w("Planned"), rehearsed: w("Rehearsed only"), applied: w("Done, my own account"), confirmed: w("Someone gave me feedback on it") };
const BASIS = { none: w("No number yet"), projection: w("Projection, not a result yet"), observed: w("Measured result") };
const MILESTONE = { proposed: w("My proposal"), agreed: w("Agreed with my leader"), done: w("Done") };
const HANDOVER = { open: w("In progress"), done: w("They finished it"), back: w("I took it back") };
const RECORDS = {
  milestones: { title: (r) => r.what, fields: [
    ["what", w("Outcome")], ["by", w("By"), "day"], ["proof", w("What will prove it")], ["state", w("Where it stands"), MILESTONE]] },
  evidence: { title: (r) => r.what, fields: [
    ["what", w("The decision or work, and your part in it"), "long"], ["skill", w("Skill it shows"), "skill"], ["status", w("Where it stands"), EVIDENCE],
    ["result", w("Before, target and result, without confidential figures"), "long"], ["basis", w("How solid the result is"), BASIS], ["date", w("When"), "day"],
    ["event", w("Is it the same event as an earlier note?"), "event"], ["who", w("Who gave the feedback, by role, not name")], ["feedback", w("What they said")], ["next", w("Next action")]] },
  handovers: { title: (r) => r.what, fields: [
    ["what", w("What you handed over")], ["to", w("To whom, by role, not name")], ["rights", w("What they decide without you")], ["limit", w("When they come back to you")],
    ["check", w("Next check-in"), "day"], ["due", w("Due"), "day"], ["state", w("Where it stands"), HANDOVER], ["outcome", w("What happened, and why if you took it back"), "long"]] },
};
/* Keeps only known fields with sensible values. Returns null when there is nothing to keep. */
function readRecord(name, value) {
  if (!plain(value) || !string(value.what)) return null;
  const record = {};
  for (const [key, , type] of RECORDS[name].fields) {
    const given = own(value, key);
    if (plain(type)) record[key] = typeof given === "string" && Object.hasOwn(type, given) ? given : Object.keys(type)[0];
    else if (type === "day") record[key] = isDay(given) ? given : null;
    else if (type === "event") record[key] = data.evidence.find((e) => e.id === given)?.id || "";
    else if (type === "skill") record[key] = skillList().find(([id, s]) => id === given || s.name.toLowerCase() === string(given).toLowerCase())?.[0] || "";
    else record[key] = string(given, 1000);
  }
  if (name === "evidence") {
    if (record.status === "confirmed" && !record.who) record.status = "applied"; // feedback needs someone who gave it
    if (["applied", "confirmed"].includes(record.status) && record.date > day()) record.status = "planned"; // it hasn't happened yet
    if (["planned", "rehearsed"].includes(record.status) && record.basis === "observed") record.basis = "projection"; // nothing to measure yet
  }
  return record;
}
function recordLine(name, r) {
  const skill = own(data.skills, r.skill || "")?.name;
  const parts = name === "milestones" ? [r.by && t("By {date}", { date: nice(r.by) }), t(MILESTONE[r.state]), r.proof]
    : name === "evidence" ? [t(EVIDENCE[r.status]), r.who, skill, r.date && nice(r.date), r.result && `${r.result} (${t(BASIS[r.basis])})`]
    : [r.to, t(HANDOVER[r.state]), r.check && r.state === "open" && t("Check in {date}", { date: nice(r.check) }), r.outcome];
  return parts.filter(Boolean).join(". ");
}
const editing = {}; // the record open in each form
/* A milestone or a handover that was brought into Work: is it open there, or closed? "" when it isn't there, or is closed here as well. */
function inWork(name, x) {
  const kind = { milestones: "goals", handovers: "items" }[name]; if (!kind || (name === "handovers" ? x.state !== "open" : x.state === "done") || !broughtIn(name, x.id, kind)) return ""; const now = own(lead.own.s.state[kind], LeadImport.idOf(name, x.id));
  return !now || !Lead.live(now) ? "" : (kind === "goals" ? now.state === "open" : Lead.isOpen(now)) ? "open" : "closed";
}
function drawRecords(name) {
  const there = (x) => inWork(name, x) === "open";
  const items = data[name].filter((x) => !there(x)).sort((a, b) => name === "milestones" ? (a.state === "done") - (b.state === "done") || (a.by || "9").localeCompare(b.by || "9") : b.at - a.at);
  $(name).replaceChildren(...items.map((record) => {
    const li = el("li");
    const words = li.appendChild(el("div", "", record.what));
    words.append(el("div", "soft", recordLine(name, record))); if (inWork(name, record) === "closed") words.append(el("div", "soft", t("In your plan this is closed.")));
    const edit = li.appendChild(el("button", "link", t("Edit")));
    edit.setAttribute("aria-label", t("Edit: {name}", { name: record.what }));
    edit.onclick = () => openRecord(name, record);
    li.append(remove(`${name}/${record.id}`, record, record.what));
    return li;
  })); const gone = data[name].length - items.length; if (gone) $(name).append(el("li", "soft", name === "milestones" ? t("{n} more stand above, with what a broader role asks for.", { n: gone }) : t("{n} more stand under All tasks.", { n: gone })));
}
function openRecord(name, record = null) {
  show("growth");
  editing[name] = record;
  const form = $(`${name}-form`);
  form.replaceChildren(...RECORDS[name].fields.map(([key, label, type]) => {
    const wrap = el("label", "", t(label));
    const options = plain(type) ? Object.entries(type).map(([id, words]) => [id, t(words)]) : type === "skill" ? [["", t("Choose")], ...skillList().map(([id, s]) => [id, s.name])]
      : type === "event" ? [["", t("No, a new event")], ...data.evidence.filter((e) => e.id !== record?.id && !e.event).map((e) => [e.id, e.what.slice(0, 80)])] : null;
    if (type === "event" && options.length < 2) return "";
    const box = wrap.appendChild(el(options ? "select" : type === "day" ? "input" : "textarea"));
    if (type === "day") box.type = "date"; else if (!options) box.rows = type === "long" ? 2 : 1;
    options?.forEach(([id, words]) => { box.appendChild(el("option", "", words)).value = id; });
    box.name = key;
    box.value = record?.[key] || options?.[0][0] || "";
    return wrap;
  }));
  const row = form.appendChild(el("div", "row"));
  row.append(el("button", "main", t("Save")));
  const cancel = row.appendChild(el("button", "link", t("Cancel")));
  cancel.type = "button"; cancel.onclick = () => closeRecord(name);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const given = Object.fromEntries(new FormData(form));
    if (!given.what.trim()) return form.elements.what.focus();
    if (name === "evidence" && given.status === "confirmed" && !given.who.trim()) { toast(t("Say who gave the feedback, by role. Otherwise choose \"Done, my own account\".")); return form.elements.who.focus(); }
    if (name === "evidence" && ["applied", "confirmed"].includes(given.status) && given.date > day()) { toast(t("That day is still to come. Choose \"Planned\" or an earlier day.")); return form.elements.date.focus(); }
    const saved = { ...readRecord(name, given), at: record?.at || Date.now() };
    if (await write(() => db.doc(`${name}/${record?.id || newId()}`).set(saved))) { closeRecord(name); toast(t("Saved")); }
  };
  form.hidden = false;
  reveal(form);
  $(`${name}-add`).hidden = true;
  form.elements.what.focus();
}
function closeRecord(name) { $(`${name}-form`).hidden = true; $(`${name}-add`).hidden = false; editing[name] = null; }
for (const name of Object.keys(RECORDS)) $(`${name}-add`).onclick = () => openRecord(name);

/* How far the work evidence for a skill goes. Practice never counts here. */
const PROOF = [w("Nothing from work yet"), w("Done at work, your own account"), w("Feedback recorded by you"), w("Feedback on more than one event")];
/* Several notes about one event count once, and nothing that is still to come counts. */
function proofOf(key) {
  const found = data.evidence.filter((e) => e.skill === key && ["applied", "confirmed"].includes(e.status) && !(e.date > day()));
  const root = (e) => (e.event && data.evidence.some((x) => x.id === e.event) ? data.evidence.find((x) => x.id === e.event) : e);
  const events = new Set(found.filter((e) => e.status === "confirmed").map((e) => { const first = root(e); return `${first.date || ""} ${bare(first.what)}`; })).size;
  return events > 1 ? 3 : events ? 2 : found.length ? 1 : 0;
}

/* What needs attention soon, for Today. */
function ahead() {
  const week = shift(7), items = [];
  const next = data.milestones.filter((m) => m.state !== "done" && m.by && inWork("milestones", m) !== "closed").sort((a, b) => a.by.localeCompare(b.by))[0];
  data.evidence.filter((e) => e.status === "planned" && e.date && e.date < day()).forEach((e) => items.push([t("Did this happen? {what}", { what: e.what }), t("Planned for {date}. Update it.", { date: nice(e.date) }), "evidence", e]));
  data.handovers.filter((h) => h.state === "open" && h.check && h.check <= week && inWork("handovers", h) !== "closed").forEach((h) => items.push([t("Check in: {what}", { what: h.what }), [h.to, nice(h.check)].filter(Boolean).join(", "), "handovers", h]));
  data.jobs.filter((j) => j.stage === "saved" && j.deadline && j.deadline >= day() && j.deadline <= week).forEach((j) => items.push([t("Apply: {job}", { job: jobTitle(j) }), t("Closes {date}", { date: nice(j.deadline) }), "jobs", j]));
  if (next) items.unshift([next.what, t("Your next milestone, by {date}", { date: nice(next.by) }), "milestones", next]);
  const told = data.steps.filter((s) => s.done && isDay(s.doneAt) && s.doneAt >= shift(-2) && !data.evidence.some((e) => e.id === `from-${s.id}`)).sort((a, b) => b.doneAt.localeCompare(a.doneAt))[0];
  if (told) items.unshift([t("What came of it? {step}", { step: told.text }), t("Write down the result while it's fresh, or leave it."), "evidence", { id: `from-${told.id}`, what: told.text, status: "applied", basis: "none", date: told.doneAt }]);
  return items;
}
const shift = (days, from = new Date()) => { const d = new Date(from); d.setDate(d.getDate() + days); return day(d); };
