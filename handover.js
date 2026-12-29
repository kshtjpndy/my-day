"use strict";
/* Going on with Claude outside this page: inside PowerPoint, in every other Claude chat with the person's own style as a skill, and in
   Claude Code for a deep check. The page only prepares files and sentences; the person decides what to do with them. */
/* ---- The style as a skill: a folder that Claude reads when slides are made anywhere ---- */
const SKILL_WORDS = /\b(claude|anthropic)\b/gi; // words that a skill's name may not have
const skillName = (d) => `${(d.look === "company" && d.theme?.name || "my").normalize("NFKD").replace(/\p{M}/gu, "").replace(SKILL_WORDS, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "my"}-slides`;
const oneRow = (value, most = 120) => string(String(value ?? "").replace(/\s+/g, " "), most);
/* The colours by their use. The file next to it holds the same ones as its theme. */
function skillColors(look) { const rows = [["Headlines and strong words", look.top || look.deep], ["Body text", look.ink], ["Secondary text, sources", look.soft], ["The one thing that matters on a slide", look.sun], ["Coloured words and signs", look.accent], ["Second colour in charts", look.second || look.near], ["Quiet parts of charts", look.leaf], ["Very quiet parts, lines", look.pale], ["Background of slides", look.bg], ["Background of boxes", look.tint]]; return rows.filter(([, hex]) => isColor(hex)); }
function skillText(d) {
  const look = lookOf(d), name = skillName(d), org = d.look === "company" && d.theme ? oneRow(d.theme.name, 60) : "", style = Object.hasOwn(DIRECTIONS, styleId(d) || "") ? styleId(d) : "corporate", cover = look.cover || look.moment, own = org ? `the presentation style of ${org}` : "my own presentation style";
  const about = `Makes and edits presentations, slide decks and PowerPoint files in ${own}: its colours, letters, layouts, the way the story is told and the checks before a file is handed over. Use it whenever slides, a deck, a presentation, a pitch, a briefing or a .pptx file is made, changed or reviewed.`;
  return `---
name: ${name}
description: ${JSON.stringify(about)}
---

# Slides in ${own}

The look was chosen by the person in their own presentation app.${org ? " It is a best match, not an official template. If the person has the official template file, use that file instead and keep only the rules for the story and the checks below." : ""}

## Before you make slides

1. Find out what is missing: who listens, what they should understand or decide, how many minutes. Ask at most three short questions; if the person wants to start at once, choose sensible answers and say which.
2. Choose the way to tell it from [references/storylines.md](references/storylines.md). Write only the headlines first. Read alone, they must tell the whole story.
3. For each headline choose the design that proves it from [references/slide-types.md](references/slide-types.md). No two neighbours look alike.
4. Build on [assets/starter.pptx](assets/starter.pptx): its theme, its layouts, its example slides. Replace the examples completely; none of their words may stay.

## The look

- Letters: headlines ${oneRow(look.head || look.font || SLIDE_FONT, 40)}, text ${oneRow(look.font || SLIDE_FONT, 40)}.
- Colours: use the theme colours of the starter file, so that a new theme can recolour everything.
${skillColors(look).map(([use, hex]) => `  - ${use}: #${hex}`).join("\n")}
- Opening slide: ${contrast(cover, "FFFFFF") < 1.2 ? "white ground" : `ground #${cover}`}, the title in at most 12 words, one line below it.
- Style: ${DIRECTIONS[style].say} ${DIRECTIONS[style].words} words on a slide.
- The strong colour marks the one thing that matters on a slide. It is never decoration.${d.label ? `\n- At the foot of every slide: ${JSON.stringify(oneRow(d.label, 40))}.` : ""}
- Not in this style: lines under headlines, coloured stripes at the edge of boxes, shadows on text, clip art, more than one chart on a slide.

## Every slide

- One thought. The headline says it as a full sentence with a claim, under 12 words, without a full stop.
- Something to see that proves the headline: a real, editable PowerPoint chart, a table, steps, two sides, one big figure. A list of lines is the last choice.
- Text at least 14 points, sources at least 10. If it doesn't fit, use fewer words, never smaller letters.
- Notes: what the speaker says, 60 to 120 words, in spoken language.
- Everyday words. An abbreviation is written out the first time. No stock phrases such as "leverage", "unlock", "seamless", "game-changer".

## Facts

- Use only figures the person gave or that you found in a source you opened. Write the source at the foot of the slide.
- A missing figure is written as [add figure] and named at the end. Never invent one, not even as an example.
- An imagined example is called one: "Imagine ..." or "For example: ...".
- Confidential figures, names of customers and names of colleagues don't go into web searches.

## Before you hand it over

1. Run \`python3 \${CLAUDE_SKILL_DIR}/scripts/check_slides.py FILE.pptx\` (in a chat: \`scripts/check_slides.py\` in the folder of this skill) and repair what it names. Where no program can run, go through the same points by eye.
2. Look at every slide as a picture: nothing cut off, nothing on top of something else, no word broken in two.
3. Read it as somebody who wasn't there. Where would they get lost? Repair that.
4. Tell the person in a few lines: what is still open, which figures come from the web and need their look, and what you chose yourself.
`;
}
const storyText = () => `# Ways to tell it

Choose by what people should do afterwards and who they are. One way leads through the whole talk.

## What it is for

${Object.values(GOALS).map((x) => `- ${x.name}: afterwards they ${x.gets}. Ways that fit, the best first: ${x.frames.filter((id) => FRAMES[id]).map((id) => FRAMES[id][0]).join("; ")}`).join("\n")}

## Who listens

${Object.values(AUDIENCES).map((x) => `- ${x.name}: first ${x.first}. ${x.depth} Leave out: ${x.out}. They will ask: ${x.ask}`).join("\n")}

## The ways, part by part

${Object.values(FRAMES).map(([name, parts, fits]) => `- ${name} (for ${fits}): ${parts.join(", ")}`).join("\n")}

## A briefing for people who decide

${BRIEFING_RULES}
`;
const designText = () => `# Slide types

Each one proves a different kind of headline. Choose by the headline, never for variety alone.

${Object.values(DESIGNS).map(([what], i) => `- ${KIND_NAMES[Object.keys(DESIGNS)[i]] || Object.keys(DESIGNS)[i]}: ${what}`).join("\n")}
`;
/* Example slides for the file in the folder. They speak only about slides, so no claim can slip into a real talk. */
const STARTER = [["cards", "Use it for three or four things of the same weight."], ["bars", "Use it when known figures prove the headline. The chart is real: right-click it to edit the data."], ["kpis", "Use it for two to six figures at one glance."], ["compare", "Use it for before and now, or for two choices."], ["path", "Use it for steps in a fixed order."], ["options", "Use it when people must choose. The table is real."], ["layers", "Use it to show how parts fit together."], ["shift", "Use it to show line by line what changes."], ["number", "Use it when one figure says it all."], ["idea", "Use it for the one sentence people should remember."]];
const starterDeck = (d) => ({ id: "starter", title: t("The title says what it is about"), sub: t("One line that says why it matters"), lines: ["a"], tries: [], look: d.look, theme: d.theme || null, style: d.style || null, dress: d.dress || false, label: d.label || "", slides: STARTER.map(([key, use]) => ({ ...inWords(STYLE_SHOW[key]), ground: "", notes: `${use} ${t("An invented example")}.`, cue: "", main: true })) });
async function styleSkill(d) {
  const deck = starterDeck(d); await lettersReady(lookOf(deck)); const starter = await deckFile(deck), proof = await proveFile(starter, deck); if (proof.faults.length) { console.warn("The starter file differs:", proof.faults); throw { say: t("The file couldn't be made. Reload the page and try again.") }; } // deckFile brought the packing with it
  const zip = new window.JSZip(), name = skillName(d), dir = zip.folder(name); dir.file("SKILL.md", skillText(d)); dir.file("references/storylines.md", storyText()); dir.file("references/slide-types.md", designText()); dir.file("scripts/check_slides.py", CHECK_SCRIPT); dir.file("assets/starter.pptx", starter);
  return { name, file: await zip.generateAsync({ type: "blob", compression: "DEFLATE" }) };
}
/* A small program for the folder: reads a PowerPoint file with nothing but Python itself and names what breaks the rules. It changes nothing. */
const CHECK_SCRIPT = `"""Names what breaks the rules in a PowerPoint file. Reads only, needs nothing but Python: python3 check_slides.py FILE.pptx"""
import re, sys, zipfile
from xml.etree import ElementTree as ET

A = "{http://schemas.openxmlformats.org/drawingml/2006/main}"
P = "{http://schemas.openxmlformats.org/presentationml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
STOCK = ("leverage", "unlock", "empower", "seamless", "game-changer", "transformative", "in today's fast-paced")

def links(book, part):
    folder, name = part.rsplit("/", 1)
    try:
        root = ET.fromstring(book.read(f"{folder}/_rels/{name}.rels"))
    except KeyError:
        return {}
    out = {}
    for x in root:
        target = x.get("Target", "")
        path = target.lstrip("/") if target.startswith("/") else f"{folder}/{target}"
        while "/../" in path:
            path = re.sub(r"[^/]+/\\\\.\\\\./", "", path, count=1)
        out[x.get("Id")] = (x.get("Type", "").rsplit("/", 1)[-1], path)
    return out

def words_of(node):
    return " ".join("".join(t.text or "" for t in p.iter(A + "t")) for p in node.iter(A + "p")).strip()

def check(path):
    found, seen = [], {}
    with zipfile.ZipFile(path) as book:
        deck = ET.fromstring(book.read("ppt/presentation.xml"))
        rels = links(book, "ppt/presentation.xml")
        slides = [rels[x.get(R + "id")][1] for x in deck.iter(P + "sldId")]
        for n, part in enumerate(slides, 1):
            root, say = ET.fromstring(book.read(part)), lambda text: found.append(f"Slide {n}: {text}")
            title, body = "", []
            for shape in root.iter(P + "sp"):
                place, text = shape.find(f".//{P}ph"), words_of(shape)
                if place is not None and place.get("type") in ("title", "ctrTitle"):
                    title = text
                elif text:
                    body.append(text)
                elif place is not None and place.get("type") not in ("sldNum", "ftr", "dt"):
                    say("an empty placeholder is left over")
                for run in shape.iter(A + "rPr"):
                    if run.get("sz") and int(run.get("sz")) < 1000:
                        say(f"letters of only {int(run.get('sz')) / 100:g} points")
                        break
            if not title:
                say("no headline in the title placeholder")
            else:
                if len(title.split()) > 14:
                    say(f"the headline has {len(title.split())} words")
                if title.endswith("."):
                    say("the headline ends with a full stop")
                if title.lower() in seen:
                    say(f"the same headline as slide {seen[title.lower()]}")
                seen.setdefault(title.lower(), n)
            every = " ".join([title, *body])
            for hole in re.findall(r"\\\\[[^\\\\]]{2,60}\\\\]", every):
                say(f"still to fill in: {hole}")
            for word in STOCK:
                if word in every.lower():
                    say(f"stock phrase: {word}")
            if re.search(r"lorem|ipsum|click to add|xxx", every, re.I):
                say("text of the template is left over")
            if len(every.split()) > 110:
                say(f"{len(every.split())} words are too many for one slide")
            notes = [p for kind, p in links(book, part).values() if kind == "notesSlide"]
            if not notes:
                say("no notes for the speaker")
    return found

if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Use: python3 check_slides.py FILE.pptx")
    faults = check(sys.argv[1])
    print("\\\\n".join(faults) if faults else "Nothing found. Now look at every slide as a picture.")
    sys.exit(1 if faults else 0)
`.replace(/\\\\/g, "\\");

/* ---- Sentences for this presentation ---- */
function powerpointWords(d) {
  const plan = planOf(d), who = oneRow(d.who || plan?.listeners || "", 160), gets = oneRow(plan?.gets || "", 160), gaps = slidesOf(d).map((slide, i) => (slide.at >= 0 && holesIn(slide).length ? i + 1 : 0)).filter(Boolean);
  return [
    [t("Say this first"), `This deck is about "${oneRow(d.title, 180)}"${who ? `, for ${who}` : ""}${d.minutes ? `, in ${d.minutes} minutes` : ""}.${gets ? ` Afterwards people should ${gets}.` : ""} Keep the theme, the layouts, the claims in the headlines and the sources. Never add a figure that isn't in the deck or that I didn't give you. Before you change more than one slide, tell me your plan.`],
    ...(gaps.length ? [[t("Fill the gaps"), `Slide${gaps.length > 1 ? "s" : ""} ${gaps.join(", ")} still hold${gaps.length > 1 ? "" : "s"} gaps such as [add figure]. Ask me for each one, one question at a time, then put in my answer. If I don't know it, word the slide so that it is true without it.`]] : []),
    [t("Let it read as your listeners would"), `Read the whole deck as ${who || "somebody who knows nothing about it"} would, without a speaker. Tell me the three places where you got lost or didn't believe it, and what would help. Change nothing yet.`],
    [t("Put it into our template"), "Our official template is open with this deck. Move every slide onto the layout of the template that fits it best, use its colours and letters, and keep every word, chart and note. Afterwards list the slides that no layout fits."],
    [t("Tidy one slide"), "Look at the slide I selected. Say in one sentence what makes it hard to read, then repair only that. Keep charts as real PowerPoint charts."],
  ];
}
/* The sentence that starts the deep check in Claude Code, where the repository of this app is open. */
const workshopWords = (d) => `Use the slide-workshop skill of this repository on my presentation "${oneRow(d.title, 160)}". It is the note decks/${d.id} of my private page "Career coach". Leave the note as it is, and put your suggestions into reviews/${d.id}, so that I can look at them in the app.`;
const copyPart = (text) => { const box = el("div", "to-copy"); box.append(el("p", "", text), press(t("Copy"), () => navigator.clipboard.writeText(text).then(() => toast(t("Copied.")), () => toast(t("Copying isn't allowed here. Mark the text and copy it yourself."))))); return box; };
const webLink = (name, href) => { const a = el("a", "", name); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; };
const handing = { open: "", busy: false, say: "" };
function handoverSide(d) {
  const box = el("section", "leaving"), fold = (id, name, ...parts) => { const one = el("details"); one.id = id; one.append(el("summary", "", name), ...parts); one.open = handing.open === id; one.ontoggle = () => { if (one.open) handing.open = id; else if (handing.open === id) handing.open = ""; }; return one; }, steps = (list) => { const out = el("ol"); list.forEach((x) => { const item = el("li"); item.append(...[x].flat()); out.append(item); }); return out; }, state = el("p", "soft", handing.say); box.id = "handover"; state.setAttribute("role", "status");
  const save = press(t("Save my style as a skill"), async () => { if (handing.busy) return; handing.busy = true; save.disabled = true; state.textContent = t("Making the file"); try { const { name, file } = await styleSkill(d); handing.say = await saveFile(`${name}.zip`, file) ? t("Saved as {file}. Now add it to Claude as described above.", { file: `${name}.zip` }) : ""; } catch (error) { console.warn("The skill:", error); handing.say = error?.say || t("The file couldn't be made. Reload the page and try again."); } handing.busy = false; if (stage.id === d.id && stage.mode === "file") drawStage(); }); save.id = "skill-save";
  box.append(el("h3", "", t("Go on with Claude elsewhere")), el("p", "", t("Your Claude plan can do more with these slides than this page can. All three ways use your plan's limits and no extra money.")),
    fold("go-powerpoint", t("Claude inside PowerPoint"), el("p", "", t("Claude can sit beside your slides in PowerPoint and change them there, with real charts and in your organisation's template.")), steps([t("Save the PowerPoint file above and open it on a computer, in PowerPoint for Microsoft 365 or in the browser. It doesn't work on a phone or tablet."), [t("Once: get the add-in from Microsoft's store and sign in with your Claude account."), " ", webLink("Claude for Microsoft 365", "https://marketplace.microsoft.com/en-us/product/office/WA200010725?tab=Overview")], t("Copy a sentence from below into the box on the side. Look at each change before you go on.")]), el("p", "late", t("At work, ask first whether this add-in is allowed. Claude reads the open file, so don't use it with slides your organisation doesn't let you share.")), ...powerpointWords(d).flatMap(([name, text]) => [el("h4", "", name), copyPart(text)])),
    fold("go-skill", t("My style in every Claude chat"), el("p", "", t("A skill is a folder of instructions that Claude reads by itself. This one holds the colours, letters and style of this presentation, an example file, ways to tell a story, and the checks before a file is done. Then Claude makes slides in your style in any chat, in Claude Code and inside PowerPoint.")), steps([t("Save the skill with the button below. It is one .zip file. Leave it packed."), [t("Open your skills in Claude and choose Add, then Upload skill."), " ", webLink("claude.ai/customize/skills", "https://claude.ai/customize/skills/yours")], t("Then ask in any chat: make a presentation about ... in my style.")]), el("p", "soft", t("It holds your look, no slides, no notes and nothing about you. The logo is in the example file, if your look has one.")), line(save), state),
    fold("go-code", t("A deep check in Claude Code"), el("p", "", t("Claude Code opens the finished file as real pictures, lets two fresh readers look at it who know nothing about it, and opens the web pages behind your figures. What it suggests comes back here, and you decide.")), steps([[t("Open Claude Code on the web and choose the repository of this app."), " ", webLink("claude.ai/code", "https://claude.ai/code")], t("Copy this sentence into it and send it. It takes about ten minutes and uses more of your plan's limits than a change here."), t("Open this presentation again. The suggestions wait at the top.")]), copyPart(workshopWords(d))));
  return box;
}
/* ---- What comes back from Claude Code ---- */
/* Facts that were read on their pages in Claude Code, added to those the presentation has. */
const withRead = (d, list) => (list?.length ? { ...d, found: withFinds({ what: "", facts: list.map((x) => ({ ...x })), cases: [], open: [] }, d.found, d.slides) } : d);
/* A desk with the suggestions, if they were made for the slides as they are now. */
function deskFrom(d, review) {
  const base = withRead(d, review.found), desk = newDesk(base), used = new Set(); if (base !== d) desk.more = base.found; desk.slides = review.slides.map(({ old, slide }, i) => { const from = old && d.slides[old - 1] && !used.has(old) ? old - 1 : -1; if (from >= 0) used.add(old); const was = d.slides[from], body = slide ? { ...slide, ...(was && carried(was)), check: toLookAt(base, slide) } : was; return body && !(was && broken(was, body).length) ? { id: from >= 0 ? `s${from + 1}` : `n${i + 1}`, slide: body, old: from } : was ? { id: `s${from + 1}`, slide: was, old: from } : null; }).filter(Boolean);
  d.slides.forEach((slide, i) => { if (!desk.slides.some((x) => x.old === i)) { if (slide.keep?.length) desk.slides.splice(Math.min(i, desk.slides.length), 0, { id: `s${i + 1}`, slide, old: i }); else desk.gone.push({ id: `s${i + 1}`, slide, old: i }); } });
  return Object.assign(desk, { say: review.say, open: review.open || [], title: t("What Claude Code suggests"), after: () => write(() => db.doc(`reviews/${d.id}`).delete()) });
}
const reviewOf = (d) => { const { id, ...body } = data.reviews.find((x) => x.id === d.id) || {}; return id && isNote(`reviews/${id}`, body) ? body : null; };
const slidesPrint = (d) => fingerprint(steady([d.title, d.facts, d.found, d.plan, d.style, d.look, d.edition, d.slides])); // suggestions belong to one state of the talk, not only of its slides
function reviewBox(d) {
  const review = desks[d.id] ? null : reviewOf(d); if (!review) return []; const box = el("section", "card"), fits = review.was === slidesPrint(d), drop = press(t("Delete these suggestions"), () => write(() => db.doc(`reviews/${d.id}`).delete()), "link"); box.id = "review";
  box.append(el("h3", "", t("Claude Code has looked at your slides")), el("p", "", review.say), fits ? line(press(t("Look at the suggestions"), () => { desks[d.id] = deskFrom(d, review); drawStage(); $("desk")?.scrollIntoView({ block: "start" }); }, "main"), drop) : el("p", "late", t("You have changed the slides since, so these suggestions no longer fit. Ask for a new check if you want one.")), ...(fits ? [] : [line(drop)])); return [box];
}
