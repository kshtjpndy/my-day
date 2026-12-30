"use strict";
/* The page's own words in the person's language. English text is the key.
   t("Hello {name}", { name }) translates and fills in. w("Hello") only marks text that is translated later.
   words-list.js is made from these calls by ../tools/words.js. */
const ENGLISH = { language: "", code: "en-GB", dir: "ltr", text: {} };
let words = ENGLISH;
const $ = (id) => document.getElementById(id);
const w = (text) => text;
const t = (text, values = {}) => aiSays(text).replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(values, key) ? values[key] : all));
/* When another AI answers, these name it instead of Claude. What is about Claude itself, such as signing in there, isn't in the list. */
let nameInstead = "";
const AI_NAMED = new Set(["Ask Claude", "Let Claude draft it", "Sorting happens on this device. Only the draft goes to Claude.", "Let Claude sort my notes", "Let Claude sort my words", "Let Claude suggest subtasks", "Let Claude suggest them", "Let Claude suggest", "Let Claude word it", "Plan my day with Claude", "With Claude: at most three priorities", "Claude suggests", "Claude suggests the changes. Nothing is saved before you say yes.", "Claude is reading", "Claude may see my open tasks, projects and goals for this", "Exactly what Claude gets to read", "My exact question to Claude", "Keep it without Claude", "Do it without Claude", "Right away, without Claude", "suggested by Claude", "Suggested by Claude, approved by you", "Claude's own idea, not in your words.", "They never go into a brief to share, and never to Claude.", "This is long. Claude can turn it into tasks, and you approve them.", "Claude's answer didn't keep to the rules, so I used none of it. Try other words, or do it without Claude.", "Claude's answer didn't keep to the rules, so I used none of it. Your words are still here. Try once more.", "Leave out names, customers and confidential figures. Claude reads these words and what the talk is about.", "Claude gets this chat and your: {parts}. {kept} Leave out customer data, colleagues' names and confidential figures.", "Claude gets only this draft for sharing. Nothing is saved.", "Claude's wording of your draft. Read it against what you know; every figure in it stands in your records.", "Claude changed facts in it, so I didn't take the text over.", "{time}, Claude is thinking"]);
const AI_OTHER = { "Your coach is Claude. When you send a message, that chat and the notes named above it go to Claude through your own account. How long Claude keeps them depends on your account's settings. Your resume is sent when you add it, when your skill map is made or renewed, when you review it and when you check a job advert. Email addresses and phone numbers in it are removed first. A web search in a chat gets only the words you see, your target role and your country.": w("The answers come from Claude. This page sends nothing there by itself: you copy each question over, and you can see and change it first. It can hold parts of your notes. How long Claude keeps it depends on your account there. Email addresses and phone numbers in your resume are removed first."), "Claude reads it through your own account. Email addresses and phone numbers are left out. Remove anything confidential first.": w("Claude reads it once you have copied it over. Email addresses and phone numbers are left out. Remove anything confidential first."), "It counts towards your Claude plan like one chat message, sometimes two. Nothing is saved before you approve it.": w("You copy the question over and paste the answer back. Nothing is saved before you approve it."), "Claude reads these words to make tasks of them. It counts like one chat message. Leave out confidential details.": w("Claude makes tasks of these words: you copy them over and paste the answer back. Leave out confidential details."), "Give me a topic. I do the research and make a first draft with sources, in your organisation's look. Then you tell me what to change, and take it along as a PowerPoint file.": w("Give me a topic. Claude gets a complete brief from here and makes the PowerPoint file.") };
const aiSays = (text) => { if (!nameInstead) return words.text[text] || text; const other = AI_OTHER[text]; return other || AI_NAMED.has(text) ? (words.text[other || text] || other || text).replaceAll("Claude", nameInstead) : words.text[text] || text; };
const isEnglish = (language) => !language || /^\s*en(glish|-|_|\s|$)/i.test(language);

/* The words already in the page, remembered before anything is drawn. */
const fixedWords = [];
{
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 3) {
      if (node.data.trim() && node.parentNode.tagName !== "SCRIPT") fixedWords.push([node.data.trim(), (value) => (node.data = value)]);
    } else for (const name of ["placeholder", "aria-label"]) {
      if (node.hasAttribute(name)) fixedWords.push([node.getAttribute(name), (value) => node.setAttribute(name, value)]);
    }
  }
}
const allWords = () => [...new Set([...fixedWords.map(([text]) => text), ...WORDS])];
const missingWords = () => allWords().filter((text) => !words.text[text]);

function useWords() {
  const saved = data.words?.language === data.about.language ? data.words : null;
  const next = saved && !isEnglish(saved.language) ? { ...ENGLISH, ...saved, text: saved.text || {} } : ENGLISH;
  $("translate").hidden = isEnglish(data.about.language) || !sample || (next !== ENGLISH && allWords().every((text) => next.text[text]));
  if (JSON.stringify(next) === JSON.stringify(words)) return;
  words = next;
  try { new Date().toLocaleDateString(words.code); } catch { words.code = ENGLISH.code; }
  document.documentElement.lang = words.code;
  document.documentElement.dir = words.dir === "rtl" ? "rtl" : "ltr";
  for (const [text, put] of fixedWords) put(t(text));
  drawModes(); drawFields(); drawStyles(); drawPicks(); drawToday(); drawPlan(); drawPast();
}

let translating = false;
async function translatePage() {
  const language = string(data.about.language, 60);
  if (translating || !sample || isEnglish(language)) return;
  translating = true;
  $("translate").disabled = true;
  try {
    const old = data.words?.language === data.about.language ? data.words : { text: {} };
    const todo = allWords().filter((text) => !old.text?.[text]);
    const parts = [];
    for (let i = 0; i < todo.length; i += 60) parts.push(todo.slice(i, i + 60));
    const answers = await Promise.all(parts.map((part) => sample.json(`Translate the buttons, headings and messages of a career coaching app into this language: ${language}. If it names more than one language, use the first that is not English.
Use the simple, friendly wording a good local app would use. Buttons must stay short. Keep anything in {curly brackets} exactly as it is. Keep the order and the number of items.

${JSON.stringify(part)}

Reply with only JSON: {"code":"the language's BCP 47 code, such as pt-BR","dir":"ltr or rtl","text":["the ${part.length} translations in order"]}`, { cache: false })));
    const text = { ...old.text };
    answers.forEach((answer, n) => {
      if (answer?.text?.length !== parts[n].length) return; // these stay in English and can be tried again
      parts[n].forEach((english, i) => { const value = string(answer.text[i], 1000); if (value && holes(value) === holes(english)) text[english] = value; });
    });
    const code = string(answers[0]?.code, 20) || old.code || ENGLISH.code;
    if (string(data.about.language, 60) !== language) return; // they chose another language meanwhile
    await write(() => db.doc("coach/words").set({ language: data.about.language, code, dir: answers[0]?.dir === "rtl" ? "rtl" : old.dir || "ltr", text }));
  } catch (error) { toast(why(error)); }
  finally {
    translating = false;
    $("translate").disabled = false;
    if (string(data.about.language, 60) !== language) translatePage();
  }
}
