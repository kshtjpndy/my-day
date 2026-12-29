"use strict";
/* Where you are on the way to your goal, and the one next step. */
/* The stops of the stretch the person is on now. Exactly one is "now". */
function stretch() {
  const moment = data.about.intake && !goalChanged() ? leading() : null;
  if (moment) return momentStretch(moment);
  const focus = focusSkill();
  if (!focus) {
    const all = skillList(), essential = all.filter(([, s]) => weightOf(s) === 3), open = unscored()[0]?.[0];
    const known = (open ? essential.concat(essential.some(([key]) => key === open) ? [] : [all.find(([key]) => key === open)]) : all).sort((a, b) => Boolean(b[1].score) - Boolean(a[1].score) || (b[0] === open) - (a[0] === open));
    const stops = known.map(([key, s]) => ({ name: t("Find your level: {skill}", { skill: s.name }), state: key === open ? "now" : s.score ? "past" : "later" }));
    if (!open) return { name: t("Close to your goal"), stops: [...stops.slice(0, 6), { name: t("Mock interview"), state: "now" }] };
    return { name: t("First stretch: find where you stand"), stops: [...stops, { name: t("Train your biggest gap"), state: "later" }, { name: t("Use it at work"), state: "later" }, { name: t("See how far you've come"), state: "later" }] };
  }
  const [key, skill] = focus, path = pathOf(key), at = path ? unitOf(path) : -1;
  const used = proofOf(key) > 0;
  const sessions = path ? path.units.map((unit, i) => ({ name: unit.title, state: unit.doneAt ? "past" : i === at ? "now" : "later" }))
    : [{ name: t("Plan five short sessions"), state: "now" }, { name: t("Practise with your coach"), state: "later" }];
  return { name: t("This stretch: {skill}", { skill: skill.name }), stops: [...sessions,
    { name: t("Use it at work"), state: used ? "past" : "later", prove: key },
    { name: t("Level check: {skill}", { skill: skill.name }), state: path && at < 0 ? "now" : "later" }] };
}
const firstName = () => string(data.about.name, 40).split(/\s+/)[0] || "";
/* What the coach says first. Made from the notes in the page, so it is instant and never invented. */
function greeting() {
  const name = firstName(), hour = new Date().getHours(), scored = skillList().some(([, s]) => s.score);
  const hello = hour < 12 ? t("Good morning") : hour < 18 ? t("Good afternoon") : t("Good evening");
  const hi = name ? `${hello}, ${name}.` : `${hello}.`;
  const lastDay = [...data.sessions.map((s) => s.date), ...Object.values(data.skills).map((s) => s?.date || "")].sort().at(-1) || "";
  const late = openSteps().find((s) => s.due && s.due < day());
  if (!data.about.intake) return `${hi} ${t("I still know too little about you to coach you well.")}`;
  if (goalChanged()) return `${hi} ${t("New goal, new plan. Shall we make it?")}`;
  if (leading()) return `${hi} ${momentGreeting(leading())}`;
  if (!scored && !data.sessions.length) return `${hi} ${t("First we find out where you stand.")}`;
  if (lastDay === day()) return t("Good work today. One more step, or enough for now?");
  if (lastDay && lastDay < shift(-7)) return `${hi} ${t("Good to see you again. Ten minutes gets you moving.")}`;
  if (late) return `${hi} ${t("Is this still open: {step}?", { step: late.text.slice(0, 60) })}`;
  return `${hi} ${t("Ten minutes today moves you one step.")}`;
}
let said = "", place = "";
/* The steps of the stretch as one line, with the goal under it. A tap on a part says what it is. */
function drawTrail() {
  const { name, stops } = stretch(), at = Math.max(0, stops.findIndex((stop) => stop.state === "now"));
  daylight();
  $("stretch").textContent = name;
  const move = nextMove().title; if (place !== move) { place = move; said = ""; } // a new step, a new greeting
  if (said === "") { $("greet").textContent = greeting(); $("stop-note").textContent = ""; said = "hello"; }
  $("stops").replaceChildren(...stops.map((stop, i) => {
    const li = el("li"), button = li.appendChild(el("button", `stop ${stop.state}`));
    button.append(el("span"));
    const where = { past: t("Done"), now: t("You are here"), later: t("Later") }[stop.state];
    button.setAttribute("aria-label", `${stop.name}. ${where}`); button.title = stop.name;
    if (stop.state === "now") button.setAttribute("aria-current", "step");
    button.onclick = () => {
      $("stop-note").textContent = `${t("Step {n} of {all}", { n: i + 1, all: stops.length })}: ${stop.name}. ${stop.state === "now" ? where : stop.state === "past" ? t("You've done this one.") : stop.prove ? t("When you've used it, tell me what happened. That counts more than any score.") : t("We get there one step at a time.")}`;
      if (stop.prove && stop.state !== "past") {
        const tell = $("stop-note").appendChild(el("button", "link", t("I've used it")));
        tell.onclick = () => openRecord("evidence", { skill: stop.prove, status: "applied", basis: "none", date: day() });
      }
    };
    return li;
  }));
  $("stops").setAttribute("aria-label", t("Step {n} of {all}", { n: at + 1, all: stops.length }));
  $("summit").textContent = data.about.goal || ""; $("path-goal").hidden = !data.about.goal;
}
document.querySelectorAll(".sun").forEach(drawSun);
daylight();
$("coach-more").onclick = toCoachPage;
$("sun-talk").onclick = () => { toCoachPage(); openTalk(); };
