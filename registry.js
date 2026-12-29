"use strict";
/* What the coach knows about giving talks, as plain lists: what a talk is for, who listens, the ways to tell it, and how it looks.
   strategy.js chooses from these lists. A new goal, audience, way or style is one more line here, and nothing else.
   Words in w() are shown to the person; the rest goes to Claude. */

/* ---- The parts a talk can have ---- */
const BEATS = {
  problem: "the problem, whom it hits, and what is slow, costly or goes wrong", what: "what it is, in plain words", how: "how it works, step by step", can: "what it can do: its functions or parts", brings: "what it brings, and through which function or step",
  change: "what changes in people's daily work", proof: "the evidence: who did this and with what result", needs: "what it needs, costs and can't do", end: "what to remember, or what to do next",
  answer: "the conclusion, said first", reasons: "the main reasons for it", situation: "where things stand, which nobody disputes", snag: "what has changed or gets in the way", question: "the question that follows",
  finding: "what was found", meaning: "what it means for these listeners", action: "what these people should decide or do now", today: "how it is today", future: "how it will be", way: "the way there, step by step",
  purpose: "why this matters at all", chance: "the opportunity", strategy: "the choices made, and what is left out", plan: "who does what by when", harm: "what happens if nothing is done",
  options: "the ways there are, doing nothing included", criteria: "what the choice is judged by", pick: "the recommendation, with its reason", cost: "what it costs and what it brings, in money, time or effort", risk: "the biggest risk, with the answer to it",
  need: "what the customer or user wants to get done", friction: "where that goes wrong today", better: "how it goes with the new way", outcome: "what came of it, measured if known",
  demand: "what the design must fulfil", design: "the design: its parts, the data and the connections between them", tradeoffs: "what was weighed against what: what is gained and what is given up or harder now", build: "how it is put in place, in which order, and what depends on what",
  target: "the goals that were set", progress: "what is done, measured against the goals", method: "how it was looked into", lesson: "what was learned, and what to do differently", example: "one example, worked through from beginning to end", practice: "a task that the listeners do themselves; the headline after it gives the answer", recap: "the key points once more",
  control: "who keeps control: who may do what, who approves, what is checked and which data is used", rollout: "what must be ready first, who does what differently, and the steps to bring it in", worth: "what it brings, and how one will see it: what is counted, where it stands today and what it should reach",
  skill: "what they will be able to do afterwards, and where they need it", task: "what exactly the speaker had to do", deeds: "what was done, and by whom", growth: "what comes next",
};

/* ---- The ways to tell it ---- */
/* The fourth entry: what goes first when time is short, if the way has its own order. */
const FRAMES = {
  explainer: [w("Explained step by step"), ["problem", "what", "how", "can", "brings", "needs", "end"], "a product, a tool, a system or a method that people should understand"],
  psva: [w("Problem, solution, value, action"), ["problem", "what", "brings", "action"], "a proposal at work"],
  pyramid: [w("The answer first"), ["answer", "reasons", "proof", "risk", "action"], "busy people who decide"],
  scqa: [w("Situation, snag, question, answer"), ["situation", "snag", "question", "answer", "plan"], "a recommendation on strategy"],
  sowhat: [w("What, so what, now what"), ["finding", "meaning", "action"], "insights and research"],
  bridge: [w("Before, after, and the bridge"), ["today", "future", "way", "action"], "a change or a transformation"],
  whyhow: [w("Why, how, what"), ["purpose", "how", "what", "action"], "a vision or a strategy"],
  strategy: [w("Opportunity, choices, plan"), ["chance", "strategy", "plan", "action"], "strategic planning"],
  choice: [w("Options and a recommendation"), ["situation", "options", "criteria", "pick", "action"], "a choice between several ways"],
  pas: [w("The problem and its price"), ["problem", "harm", "what", "proof", "action"], "people who don't see the problem yet"],
  customer: [w("The customer's way"), ["need", "friction", "better", "outcome"], "the experience of customers or users"],
  demo: [w("A demonstration"), ["need", "can", "how", "brings"], "showing a product at work"],
  business: [w("The business case"), ["chance", "options", "cost", "risk", "action"], "money or people that must be approved"],
  technical: [w("The architecture"), ["demand", "design", "tradeoffs", "risk", "build"], "a technical design"],
  status: [w("Where we stand"), ["target", "progress", "risk", "plan"], "an update on a project"],
  science: [w("Question, method, findings"), ["question", "method", "finding", "meaning"], "research"],
  learning: [w("A lesson"), ["skill", "what", "example", "practice", "recap"], "training"],
  casestudy: [w("A case and its lessons"), ["situation", "problem", "deeds", "outcome", "lesson"], "a success or a failure to learn from"],
  star: [w("Situation, task, action, result"), ["situation", "task", "deeds", "outcome"], "an interview or one's own achievement"],
  performance: [w("Goals, results, growth"), ["target", "outcome", "proof", "growth"], "a performance review"],
  briefing: [w("Leadership briefing"), ["answer", "problem", "what", "how", "control", "example", "rollout", "worth", "action"], "leaders who must understand something new, trust it and bring it in", ["example", "rollout", "how"]],
  vision: [w("A picture of the future"), ["today", "chance", "future", "way", "action"], "winning people for something new"],
};

/* ---- What a talk is for ---- */
/* asks: the talk ends with a request. frames: the ways that fit, the best first. */
const GOALS = {
  explain: { name: w("Explain it"), gets: "understand it so well that they can explain it to others", frames: ["explainer", "demo", "briefing", "technical", "whyhow"] },
  inform: { name: w("Inform"), gets: "know the few facts that matter to them", frames: ["sowhat", "briefing", "explainer", "pyramid"] },
  educate: { name: w("Teach a subject"), gets: "understand the subject step by step and remember it", frames: ["learning", "explainer", "whyhow"] },
  train: { name: w("Train a skill"), gets: "be able to do it themselves", frames: ["learning", "demo"] },
  demonstrate: { name: w("Show how it works"), gets: "see it at work and know where they would use it", frames: ["demo", "explainer", "customer"] },
  approve: { name: w("Get a decision"), gets: "decide: say yes to a clear request", asks: true, frames: ["pyramid", "business", "choice", "psva", "briefing"] },
  persuade: { name: w("Convince"), gets: "change their mind, for good reasons", asks: true, frames: ["psva", "pas", "scqa", "bridge"] },
  sell: { name: w("Sell it"), gets: "want it, and know the next step", asks: true, frames: ["psva", "demo", "casestudy", "pas"] },
  compare: { name: w("Compare options"), gets: "see the difference and choose", asks: true, frames: ["choice", "business"] },
  align: { name: w("Get everybody in line"), gets: "share one picture of where things stand and where they go", frames: ["scqa", "whyhow", "briefing", "strategy"] },
  report: { name: w("Report progress"), gets: "know what is done, what is at risk and what comes next", frames: ["status", "sowhat", "pyramid"] },
  transform: { name: w("Lead a change"), gets: "know why it changes, what it means for them and what they do first", asks: true, frames: ["bridge", "vision", "strategy"] },
  inspire: { name: w("Inspire"), gets: "want to be part of it", frames: ["vision", "whyhow", "bridge"] },
  motivate: { name: w("Move people to act"), gets: "do one certain thing from tomorrow on", asks: true, frames: ["bridge", "vision", "psva"] },
  showcase: { name: w("Show what was achieved"), gets: "see what was achieved, how, and what it proves", frames: ["casestudy", "star", "performance"] },
  facilitate: { name: w("Lead a discussion"), gets: "think along, and agree on something in the room", asks: true, frames: ["scqa", "choice", "sowhat"] },
};

/* ---- Who listens ---- */
/* first: what they want to hear. depth: how deep it goes. out: what doesn't belong. ask: what they will want to know. likes and shuns: designs. few: fewer slides. */
const AUDIENCES = {
  board: { name: w("A board"), first: "what it means for the organisation in the long run: outcome, money, material risk, and what they must decide", depth: "Strategic only. No functions, no screens, no names of parts.", out: "how it works inside, project details", ask: "What does it bring and cost, what is the biggest risk, and who else has done it with which result?", level: "some", style: "minimal", frames: ["pyramid", "business", "choice"], likes: ["idea", "kpis", "bridge", "options", "heat", "number"], shuns: ["functions", "layers", "flow"], few: true },
  ceo: { name: w("A CEO or top leaders"), first: "the conclusion, then why it matters for customers and the business, then the decision", depth: "Two minutes must be enough to get it. How it works stands on one slide at most, in everyday words.", out: "lists of functions, technical terms, how the project is run", ask: "What do we gain, by when, what does it cost, what could go wrong, and why now?", level: "some", style: "minimal", frames: ["pyramid", "bridge", "business", "briefing", "psva"], likes: ["idea", "number", "compare", "kpis", "options", "bridge"], shuns: ["functions", "layers"], few: true },
  leaders: { name: w("Senior leaders"), first: "how it fits the strategy, what it brings that can be measured, how it is introduced and what they must do for it", depth: "The way it works in one or two slides; more room for benefits, the roadmap, and what changes for their teams.", out: "settings, technical details", ask: "What changes for our teams, what does it bring, how do we introduce it, and what does it need from us?", level: "some", style: "briefing", frames: ["briefing", "psva", "bridge", "scqa", "strategy"], likes: ["gains", "roadmap", "shift", "measures", "chain", "status", "options", "capabilities"], shuns: [] },
  business: { name: w("Business teams"), first: "what it does for their customers and their own work", depth: "Real tasks from their work, step by step, in everyday words. What they do, what it does.", out: "architecture, data models, strategy talk", ask: "What can I do with it, how does my work change, what do I need to begin?", level: "new", style: "corporate", frames: ["explainer", "demo", "customer", "psva"], likes: ["functions", "gains", "flow", "path", "compare"], shuns: [] },
  techlead: { name: w("Technology leaders"), first: "business value, the choice of architecture, whether it can be done, and what it risks", depth: "Architecture as one picture, the two or three choices that matter, effort and dependencies.", out: "code, screens, marketing words", ask: "How does it fit our landscape, what does it need, who runs it, and what do we depend on?", level: "expert", style: "technical", frames: ["technical", "choice", "briefing", "psva"], likes: ["layers", "options", "heat", "roadmap", "gains"], shuns: ["picture"] },
  architects: { name: w("Architects"), first: "the architecture: parts, data, connections, and who may do what", depth: "Exact names of parts and interfaces as the documentation has them. Trade-offs, limits, scale, security, governance.", out: "praise, everyday comparisons, basics of the field", ask: "Which parts and interfaces are there, where does the data live, how are access, scale and changes governed, and what are the limits?", level: "expert", style: "technical", frames: ["technical", "choice"], likes: ["layers", "flow", "capabilities", "options", "tree", "heat", "decision"], shuns: ["like", "picture", "quote"] },
  engineers: { name: w("Engineers"), first: "what they build, set up or change, in which order, and what depends on what", depth: "Exact terms, versions, settings, steps and limits. Examples of input and output.", out: "strategy, benefits in general words", ask: "What do I set up, in which order, with which versions and rights, how do I test it, and what breaks?", level: "expert", style: "technical", frames: ["technical", "demo", "learning"], likes: ["flow", "layers", "path", "decision", "functions", "tree"], shuns: ["picture", "quote", "like"] },
  projects: { name: w("Project managers"), first: "milestones, who depends on whom, who owns what, and the risks", depth: "Dates and roles as given. What is done, what is next, what is blocked.", out: "how the product works inside", ask: "What is due when, who does it, what depends on what, and what is at risk?", level: "some", style: "corporate", frames: ["status", "strategy", "bridge"], likes: ["roadmap", "status", "flow", "heat", "target"], shuns: [] },
  customers: { name: w("Customers"), first: "their own problem, and how it feels when it is solved", depth: "Their words, their situations. One thing at a time.", out: "words from inside the organisation, how it is built", ask: "What does it do for me, what does it cost me, and can I trust it?", level: "new", style: "product", frames: ["customer", "demo", "psva"], likes: ["compare", "path", "functions", "journey", "like"], shuns: ["layers", "heat"] },
  investors: { name: w("Investors"), first: "the opportunity, how big it is, the evidence, and what the money does", depth: "Figures with their source, the way money is made, and the risks said openly.", out: "functions one by one", ask: "How big is it, why this team, how does it earn, what has been proven, and what could stop it?", level: "some", style: "data", frames: ["business", "pyramid", "pas"], likes: ["kpis", "trend", "bridge", "number", "options"], shuns: ["layers", "functions"], few: true },
  employees: { name: w("All colleagues"), first: "why this happens, what it means for them, and what they do now", depth: "Everyday words. What stays, what changes, where to get help.", out: "strategy words, figures without meaning for them", ask: "What changes for me, when, what stays, and who helps me?", level: "new", style: "corporate", frames: ["bridge", "whyhow", "vision"], likes: ["compare", "path", "cards", "roadmap"], shuns: ["layers", "matrix"] },
  learners: { name: w("Learners"), first: "what they will be able to do afterwards", depth: "One idea on one slide, from the simple to the hard, each with an example. After at most three slides of explaining they see one example worked through, and then they do a task themselves; the mistakes that beginners make stand on a slide, not only in the notes. What it needs or what isn't known takes one line, not a slide.", out: "side topics, everything they don't need for the task", ask: "How do I do it, what does a good result look like, and which mistakes do beginners make?", level: "new", style: "lesson", frames: ["learning", "demo"], likes: ["exercise", "path", "like", "decision", "functions", "compare", "cycle"], shuns: ["heat", "kpis"] },
  panel: { name: w("An interview or review panel"), first: "what the speaker did, what came of it, and what it proves for the role", depth: "True results from the speaker's own words, with their own part in it said exactly.", out: "general knowledge about the field", ask: "What exactly did you do yourself, what was the result, what did you learn, and what would you do in this role?", level: "some", style: "minimal", frames: ["star", "performance", "casestudy"], likes: ["number", "change", "target", "path", "kpis"], shuns: ["layers", "functions"], few: true },
  mixed: { name: w("A mixed group"), first: "the main message in everyday words, so that everybody can follow", depth: "Lead with the outcome. Technical details stand at the end, on one or two slides for those who want them.", out: "terms that only half the room knows", ask: "What is it, what does it bring, and what does it mean for my part?", level: "some", style: "corporate", frames: ["psva", "explainer", "scqa"], likes: ["gains", "compare", "flow", "summary"], shuns: [] },
};

/* ---- How it looks ---- */
/* looks: those of the app that suit it, the best first; used only if the person never chose any. beat: after how many slides a side panel or a dark slide may come again; soft: tinted slides between white ones.
   words: how much stands on a slide. say: what the art director is told. */
const DIRECTIONS = {
  minimal: { name: w("Calm and few words"), looks: ["clean", "gazette", "contour"], beat: { side: 99, dark: 6, soft: false }, words: "8 to 30", say: "One thought and one focal point on a slide, much empty space. Prefer \"idea\", \"number\", \"compare\" and \"kpis\" to grids of boxes." },
  corporate: { name: w("Clear and professional"), looks: ["lagoon", "horizon", "sunrise"], beat: { side: 4, dark: 5, soft: true }, words: "15 to 50", say: "Clear pictures of steps, parts and results, in a steady order." },
  briefing: { name: w("Leadership briefing"), looks: ["briefing", "lagoon", "clean"], beat: { side: 99, dark: 99, soft: false }, words: "20 to 60", say: "White cards on a white ground, a calm order, one strong colour for what matters most on a slide and never for decoration. Prefer \"layers\", \"chain\", \"shift\", \"cases\", \"measures\", \"dialog\" and \"cards\"." },
  consulting: { name: w("Argued and exact"), looks: ["gazette", "blueprint", "clean"], beat: { side: 5, dark: 8, soft: false }, words: "20 to 55", say: "The headline is the finding, the picture proves it. Prefer \"bars\", \"options\", \"matrix\", \"gains\", \"tree\" and \"roadmap\"." },
  editorial: { name: w("Like a magazine"), looks: ["contour", "gazette", "studio"], beat: { side: 3, dark: 4, soft: false }, words: "12 to 40", say: "Strong contrasts between slides: a big sentence, then a full picture or a chart." },
  data: { name: w("Led by figures"), looks: ["blueprint", "network", "ocean"], beat: { side: 4, dark: 7, soft: false }, words: "12 to 45", say: "Figures carry the talk: \"kpis\", \"trend\", \"bars\", \"bridge\", \"report\", \"target\", wherever they are known." },
  technical: { name: w("Technical drawing"), looks: ["blueprint", "network", "ocean"], beat: { side: 99, dark: 99, soft: true }, words: "25 to 65", say: "Exact drawings: \"layers\", \"flow\", \"tree\", \"capabilities\", \"decision\". Names as in the documentation. No decoration." },
  product: { name: w("Product on show"), looks: ["studio", "network", "signal"], beat: { side: 4, dark: 3, soft: false }, words: "10 to 40", say: "The product is the star: what goes in, what comes out, one function at a time." },
  cinema: { name: w("Big pictures"), looks: ["network", "night", "horizon"], beat: { side: 99, dark: 3, soft: false }, words: "5 to 25", say: "Few words, large pictures and figures, one after the other like scenes." },
  lesson: { name: w("Made for learning"), looks: ["studio", "grove", "sunrise"], beat: { side: 4, dark: 9, soft: true }, words: "15 to 50", say: "First the idea, then an example, then an exercise. Build it up step by step, and let the same example return." },
  keynote: { name: w("Like a keynote"), looks: ["signal", "studio", "bold"], beat: { side: 99, dark: 3, soft: false }, words: "4 to 22", say: "One sentence or one figure on a slide, and a clear rise towards the end." },
  concept: { name: w("One idea in pictures"), looks: ["horizon", "contour", "berry"], beat: { side: 4, dark: 5, soft: true }, words: "10 to 40", say: "One comparison runs through the talk: \"like\", \"cycle\", \"pyramid\", \"compare\"." },
  brand: { name: w("The style of the organisation"), looks: ["lagoon", "ocean", "sunrise"], beat: { side: 4, dark: 5, soft: true }, words: "15 to 50", say: "Sober and in order, as an organisation shows itself." },
};
const LEVELS = { new: "They know nothing about it: explain every special word at once, in the same line.", some: "They know the field, but not this topic: explain what is special about it, not the basics.", expert: "They are experts: use the exact terms, skip the basics, and be precise." };
/* How the talk is used. */
const USES = {
  live: { name: w("I present it"), about: w("Few words on the slides, and what you say in the notes."), say: "Somebody speaks to these slides: few words on them, the rest is in the notes." },
  read: { name: w("People read it alone"), about: w("Every slide explains itself, all headlines stand on one page, and nothing important hides in the notes or behind a tap."), say: "Nobody speaks to these slides: every slide explains itself in short full sentences, and what matters doesn't stand only in the notes. Take the upper end of the words." },
  meeting: { name: w("We talk about it together"), about: w("Each slide has one question for the round and room for the decision, and the last page collects who does what."), say: "It is discussed at a table: every slide leads to one point that people can talk about, and the open questions are named." },
  train: { name: w("People learn from it"), about: w("Each slide has a question to check yourself, and the answers stand at the end."), say: "People learn with it, also without a teacher: one step after the other, each with an example, and a question after each step." },
};
/* Which drawing shows which thought. The person who plans the slides chooses by the thought, not by the look of a design. */
const SHOWS = { "one message": "idea, number, quote", "change over time": "trend, bars, area, report", "amounts side by side": "bars, target, crowd", "what a total is made of": "share, stack, area", "how far values lie apart": "spread", "whether two things go together": "scatter", "what explains a change": "bridge", "before and after": "compare, change, shift (several things, in words)", "how something works": "flow (who does what), chain (up to eight steps with owners), dialog (a tool that people write to), path (up to five steps), cycle (starts again)", "how parts fit together": "layers, tree", "what something can do": "functions, capabilities (a map of many)", "problem, cause of the gain, gain": "gains", "a choice": "options, matrix, decision (yes or no questions that lead to an answer)", "one rule in different cases": "cases", "benefits and how they are measured": "measures", "risks": "heat, risks", "a plan": "roadmap, path", "where work stands": "status, target, kpis", "something hard to grasp": "like, pyramid, cycle", "how customers feel": "journey", "listeners do something themselves": "exercise" };

/* ---- What makes a talk good ---- */
/* The marks are the coach's opinion. The share of each says how much it counts. */
const RUBRIC = {
  aim: [w("Fits the listeners and the goal"), 15, "Do these listeners get what they came for, first, and at the right depth? Does it reach its goal?"],
  story: [w("One clear thread"), 15, "Do the headlines alone tell it, in the right order, without a jump or a repetition?"],
  clear: [w("Easy to understand"), 15, "Is each slide understood in ten seconds, without unknown words?"],
  look: [w("Well designed"), 15, "One focal point, enough space, readable, variety without noise?"],
  true: [w("True and supported"), 15, "Does every claim stand in the facts, and is it clear what is measured, promised or assumed?"],
  worth: [w("Useful for their work"), 10, "Does it say what it means for these people and what follows from it?"],
  memory: [w("Easy to remember"), 5, "Is there one sentence or picture they will still know next week?"],
  means: [w("The right kind of slide"), 5, "Does each chart or drawing prove its headline, or would another one do it better?"],
  open: [w("Good to present and to read"), 5, "Can everybody read it and the speaker say it easily?"],
};
