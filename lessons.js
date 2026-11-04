// Lesson data transcribed from content/M01-NOTICE-THE-PLACE.md and content/M02-ONE-SMALL-STEWARDSHIP-ACT.md, content/M03-KEEP-A-LIGHT-RHYTHM.md.
// Keep wording faithful to the bodies; bodies are the source of truth.
const F = (id, label) => ({ id, label });
const MODULES = {
M01: {
  title: "Notice the place",
  map: `<b>Notice the place</b> — look closely before fixing anything.<ol><li>Name what's living here</li><li>Slow down</li><li>Layers of a place</li><li>Signs of change</li><li>A three-line field note</li></ol>then, next day: <b>Remember the place</b><br>About 15 minutes at a time. Stop whenever you like — your place will still be there.`,
  days: [["Day 1", ["L1","L2"]], ["Day 2", ["L3","L4"]], ["Day 3", ["L5"]], ["Day 4 (next day)", ["P1"]]],
  lessons: {
  L1: { title: "Name what's living here", atom: "observe.name3", gapHook: "m01.observe.gap",
    steps: [
      { k: "Do", text: "Step outside or to a window. Name three living or growing things you can see right now.", fields: [F("a","1"),F("b","2"),F("c","3")], check: { min: 1 } , fbOnly: "Look at your most specific one. For a vague one, try sharpening it — 'trees' → which tree, which part, what's on it?" },
      { k: "Learn", text: "<b>Specific beats general.</b> Three levels: thing → kind → detail (“plant” → “dandelion” → “dandelion gone to seed by the fence post”). You don't need the species name; a precise description counts." },
      { k: "Do again", text: "Name three more, each at the “detail” level. One may be tiny (lichen, ants, a seedling).", fields: [F("d","1"),F("e","2"),F("f","3")], check: { min: 3 } },
      { k: "Remember", closed: true, text: "Look away or close your eyes. Which three did you name first? (No scrolling back.)", fields: [F("r","The first three")] }
    ],
    fb: ["“Moss on the shady side of the step” — that's exact.", "For the next one, add where it is or what it's touching."],
    easier: "Pick 3 from a short list — dandelion by the path, moss on a step, a street tree's lowest branch, ants along a crack, grass gone to seed, a spider web on a fence — then point to where each one is.",
    stretch: "Add one <i>process</i> to an item — growing, decaying, flowering, being eaten." },
  L2: { title: "Slow down", atom: "observe.slow", gapHook: "m01.observe.gap",
    steps: [
      { k: "Do", text: "Stand or sit in one spot (outside or at a window). For one minute, just look. No naming yet." },
      { k: "Learn", text: "Labels end looking. Once we name something, we stop seeing it. Slow looking: stay with one patch; notice texture, movement, sound, smell, light." },
      { k: "Do", text: "Choose one patch about the size of a doormat. Keep looking for about five minutes; write nothing until the end." },
      { k: "Remember", closed: true, text: "Name three things you noticed that you didn't see in the first ten seconds.", fields: [F("a","1"),F("b","2"),F("c","3")], check: { min: 1 }, retryText: "One more 2-minute look at the same patch, then name what's new." }
    ],
    fb: ["A late find — that's what slow looking gives you.", "Next time, try sound first, then look."],
    easier: "A timed 2-minute notice, then name one late find.",
    stretch: "Whole notice with no writing until the end, then name five late finds in order." },
  L3: { title: "Layers of a place", atom: "observe.layers", gapHook: "m01.observe.gap",
    ak: "Already comfortable reading a place by layers? Skip ahead — we'll check it lightly later.",
    steps: [
      { k: "Do", text: "Name one thing at your feet and one thing above your head.", fields: [F("feet","At my feet"),F("above","Above my head")] },
      { k: "Learn", text: "Five layers — <b>ground</b> (soil, rock, litter), <b>plants</b> (low → canopy), <b>water</b> (puddles, drains, damp, dew), <b>animals</b> (incl. signs: tracks, droppings, webs, nibbles), <b>human marks</b> (paths, fences, cuts, trash, plantings)." },
      { k: "Do", text: "Walk your spot (or scan your window view); one item per layer. A layer can be “none seen” — say where you looked.", fields: [F("ground","Ground"),F("plants","Plants"),F("water","Water"),F("animals","Animals"),F("human","Human marks")], check: { min: 1 } },
      { k: "Remember", cloze: true, text: "Here are four of your five layers. Which layer is missing, and what did you find there?", fields: [F("cloze","Missing layer + what you found")] },
      { k: "Explain back", text: "One sentence on how two layers touch (“the drain feeds the moss”).", fields: [F("touch","How two layers touch")] }
    ],
    fb: ["Water via the dark stain under the downspout — a good catch on an easy-to-miss layer.", "Animals are often signs, not sightings. Look for chewed leaves next time."],
    easier: "Match the five layer names to what you'd see at a typical yard or park edge, then find one real item for any two layers.",
    stretch: "Map a second spot, then name one layer that differs most between them." },
  L4: { title: "Signs of change", atom: "observe.change", gapHook: "m01.observe.gap",
    ak: "Already spot seasonal or wear signs easily? Skip — a light check comes later.",
    steps: [
      { k: "Do", text: "Find one thing here that looks different than it would have a month ago.", fields: [F("first","What's different")] },
      { k: "Learn", text: "Three kinds of change — <b>season</b> (leaf color, seed heads, bare branches), <b>weather</b> (wet edges, wind-blown litter, cracked mud), <b>wear</b> (worn path, bark rub, compacted soil, faded paint)." },
      { k: "Do", text: "Find one sign of each kind if you can; one is enough.", fields: [F("season","Season"),F("weather","Weather"),F("wear","Wear")], check: { any: 1 } },
      { k: "Decide", text: "“A bare dirt line cuts across a lawn corner.” Season, weather, or wear? Why?", fields: [F("why","Your answer and why")] },
      { k: "Remember", closed: true, text: "From memory: which sign did you find first, and what kind was it?", fields: [F("r","First sign + kind")] }
    ],
    fb: ["The shortcut path through the grass — clear wear.", "Guess what that spot looks like in a week; check when you're back."],
    easier: "Choose your sign from three options — a worn path, wet edges, seed heads — then point to it.",
    stretch: "Predict one change you'll see next week. It's saved and shown at your next visit.", stretchField: "prediction" },
  L5: { title: "A three-line field note", atom: "fieldnote.three_line", gapHook: "m01.observe.gap", doneHook: "m01.fieldnote.done",
    ak: "Already keep short field notes? Skip — P1 tomorrow checks it lightly.",
    steps: [
      { k: "Do", text: "Write one line: what's one thing you noticed today?", fields: [F("line","One line")] },
      { k: "Learn", text: "The form — <b>What:</b> specific thing · <b>Where:</b> findable spot · <b>Question:</b> something you really want to know.<br><i>What: brown, curled leaves on the lower maple branches. Where: east side, by the fence gap. Question: is it drought or the dog?</i>" },
      { k: "Do", text: "At your spot — outside or window — write one three-line note from today's spot. Label your three lines.", fields: [F("what","What"),F("where","Where"),F("question","Question")], check: { min: 2 }, note: true },
      { k: "Remember", closed: true, text: "Notes closed — what were your three lines? (Gist is fine.)", fields: [F("r","Your three lines")] }
    ],
    fb: ["“By the fence gap” — someone else could find that.", "Make the question one you could actually check."],
    easier: "Fill the three labeled blanks — What, Where, Question — one short phrase each.",
    stretch: "Two notes from two spots; then one line comparing them.", stretchField: "note2" },
  P1: { title: "Remember the place", probe: true, atoms: ["observe.layers","fieldnote.three_line"], probeHook: "m01.probe.delay",
    steps: [
      { k: "From memory", closed: true, text: "Notes stay closed. Before you look anything up: write your spot from memory — what's there, by layer, and one field note. No hints during this part.", fields: [F("ground","Ground"),F("plants","Plants"),F("water","Water"),F("animals","Animals"),F("human","Human marks"),F("what","Note — What"),F("where","Note — Where"),F("question","Note — Question")] },
      { k: "Compare", showNotes: ["L3","L5"], text: "Now open yesterday's notes (below); stand at the same spot or window if you can. What did memory keep? What did it drop?", fields: [F("kept","Kept / dropped")] },
      { k: "Optional fresh look", text: "One new specific thing today (optional).", fields: [F("fresh","New thing")] }
    ],
    fb: ["", "Pick one layer to look at closer next visit."] }
  }
},
M02: {
  title: "One small stewardship act",
  map: `<b>One small stewardship act</b> — care for your place in a way you can undo.<ol><li>What does this place need?</li><li>Keep it small</li><li>A one-line plan</li><li>Do it, then look again</li></ol>then, a day or so later: <b>Look back on the act</b><br>About 15–20 minutes at a time. Stop whenever you like — the place will still be there.`,
  days: [["Day 1", ["L1","L2"]], ["Day 2", ["L3","L4"]], ["Day 3–5", ["P1"]]],
  lessons: {
  L1: { title: "What does this place need?", atom: "steward.need", gapHook: "m02.need.gap", doneHook: "m02.need.candidate",
    steps: [
      { k: "Do", text: "Step outside or to your window spot. Name one thing here that looks like it could use a little help.", fields: [F("help","One thing")] , fbOnly: "Which layer is that? Link it back to a layer or one of your notes." },
      { k: "Learn", text: "A <b>need</b> is what the place lacks or is struggling with, seen in your notes — not a project you'd like to do. Three common kinds: <b>clear</b> (litter, blocked flow), <b>support</b> (water, shade, a stake), <b>leave be</b> (a spot that needs less foot traffic, not more work). Good needs point back to something you actually noticed." },
      { k: "Do", showNotes: ["M01"], text: "Open your M01 notes (below). Pick one need and the note it came from. (No notes yet? Use today's one-minute look.)", fields: [F("need","The need"),F("from","The note or sight it came from")] },
      { k: "Explain back", closed: true, text: "Without looking: what's the need, and why do you think the place needs it?", fields: [F("need2","The need"),F("why","Why — what you saw")], check: { field: "why", min: 3 } }
    ],
    fb: ["Bare soil by the path → it needs less trampling. That ties straight to your wear sign.", "Say what you saw that told you so."],
    easier: "Pick one of three needs — clear, support, or leave be — from your notes or today's look, then say which note or sight it came from.",
    stretch: "Name two needs and rank them — which matters more for the place, and why?" },
  L2: { title: "Keep it small", atom: "steward.small_reversible", doneHook: "m02.small_reversible.candidate", tooBig: true,
    ak: "Already good at shrinking an idea to something small you could undo? Skip — we'll check lightly later.",
    steps: [
      { k: "Do", text: "For your need, name one thing you could do about it in under ten minutes.", fields: [F("idea","One thing")] },
      { k: "Learn", text: "<b>Small</b> = one person, ≤15 minutes, no purchase needed. <b>Reversible</b> = if it turns out wrong, you could put it back (move a stone back, pull a stake, refill a dish). Too big: digging up a bed, cutting a branch, adding a plant that spreads." },
      { k: "Do", text: "Name one action that would be <i>too big</i> for this need, and why.", fields: [F("toobig","Too big, because…")] },
      { k: "Decide", text: "“Trimming the hedge back by half.” Small and reversible? If not, shrink it.", fields: [F("hedge","Your answer")] },
      { k: "Choose", text: "Your own small, reversible action.", fields: [F("action","My action")], selfCheck: "Is this one person, ≤15 minutes, no purchase — and could you put it back if you're wrong?" }
    ],
    fb: ["Moving the stepping stone a foot off the bare patch — easy to undo.", "Ask: if I'm wrong, how would I put it back?"],
    stretch: "Name two different reversible options and say which you'll try first." },
  L3: { title: "A one-line plan", atom: "steward.plan", gapHook: "m02.plan.gap",
    ak: "Already used to quick plans? Skip — you'll just write it.",
    steps: [
      { k: "Do", text: "Say your action out loud in one sentence." },
      { k: "Learn", text: "Three parts — <b>What:</b> the action · <b>When:</b> a real time today or tomorrow · <b>Done looks like:</b> what you'll see when it's finished.<br><i>Clear the leaves off the drain grate · tomorrow before breakfast · water runs straight in.</i>" },
      { k: "Do", text: "Write your one-line plan.", fields: [F("what","What"),F("when","When"),F("done","Done looks like")] },
      { k: "Remember", closed: true, text: "Plan hidden — what's your plan? All three parts.", fields: [F("rwhat","What"),F("rwhen","When"),F("rdone","Done looks like")], check: { min: 1 } }
    ],
    fb: ["“Water runs straight in” — you'll know when you're done.", "Make “when” a time you'd actually be there."],
    easier: "Fill the three labeled blanks — What, When, Done looks like.",
    stretch: "Add an <b>undo plan</b> — “If it doesn't help, I'll…”", stretchField: "undo" },
  L4: { title: "Do it, then look again", atom: "steward.act", doneHook: "m02.act.done", act: true,
    steps: [
      { k: "Do", text: "Before you start: a one-line <i>before</i> note — what does it look like right now?", fields: [F("before","Before")] },
      { k: "Act", text: "Do the plan (≤15 min). Stop if it grows bigger than planned — that's useful info.", actGate: true },
      { k: "After note", text: "One line: what looks different now.", fields: [F("after","After")] },
      { k: "Reflection", reflect: true, text: "How did that feel — one word or one sentence? (Just for you.)", fields: [F("feel","Feeling")] }
    ],
    fb: ["Before and after — that's a real change.", "Glance at it next time you pass."],
    easier: "A 5-minute micro-act — one handful, one stone, one cup of water — then the after note.",
    stretch: "A second look tomorrow — saved and shown at your next visit.", stretchField: "secondlook" },
  P1: { title: "Look back on the act", probe: true, atoms: ["steward.reflect"], probeHook: "m02.probe.delay",
    steps: [
      { k: "From memory", closed: true, text: "Notes stay closed. Before looking: what did you do, and why? Then: why you did it · what changed · what you'd do differently next time. No hints.", fields: [F("did","What I did"),F("why","Why"),F("changed","What changed"),F("diff","What I'd do differently")] },
      { k: "Compare", showNotes: ["L4"], text: "Open your before/after notes (below); go to the spot or window if you can. What did memory keep?", fields: [F("kept","What memory kept")] },
      { k: "Optional fresh look", text: "Has the place changed since? (optional)", fields: [F("fresh","Fresh look")] }
    ],
    fb: ["", "Glance at the spot again next visit."] }
  }
},
M03: {
  title: "Keep a light rhythm",
  map: `<b>Keep a light rhythm</b> — come back to your place on a calm interval.<ol><li>Why a revisit helps</li><li>Pick a light interval</li><li>A plain visit log</li><li>Return after a break</li></ol>then, after a real wait: <b>Recall before you open notes</b><br>About 10–15 minutes at a time. Stop whenever you like — no streak to keep.`,
  days: [["Day 1", ["L1","L2"]], ["Day 2", ["L3","L4"]], ["Day ~3–7", ["P1"]]],
  lessons: {
  L1: { title: "Why a revisit helps", atom: "rhythm.why_space", gapHook: "m03.rhythm.gap", doneHook: "m03.why_space.candidate",
    ak: "Already clear on why short returns beat one long cram? Skip — we'll check lightly later.",
    steps: [
      { k: "Do", text: "Think of your place. Name one thing that might look different if you came back in a few days.", fields: [F("diff","One thing")] },
      { k: "Learn", text: "Coming back after a little time lets you notice change and remember what you already saw — better than one long sit that tries to catch everything. <b>Short returns beat one long cram for noticing and remembering.</b>" },
      { k: "Explain back", text: "In your own words: why come back later instead of doing it all today?", fields: [F("why","Why come back later")], check: { min: 4 } }
    ],
    fb: ["“The drain might clog again” — that's a reason to look twice.", "Keep it about the place, not about “staying on track.”"],
    easier: "Finish the stem: “A revisit helps because ___.”",
    stretch: "Teach-a-neighbor: one sentence, said out loud as if to a friend.", stretchField: "teach" },
  L2: { title: "Pick a light interval", atom: "rhythm.choose", gapHook: "m03.choose.gap", doneHook: "m03.choose.candidate", setHook: "m03.rhythm.set",
    ak: "Already picked a return rhythm you use elsewhere? Skip — you'll just name it.",
    steps: [
      { k: "Do", text: "When could you next stand at this spot for two minutes?", fields: [F("next","When")] },
      { k: "Learn", text: "Pick an interval that fits <i>your</i> days — not a streak. Common light options: <b>tomorrow</b> · <b>in about 3 days</b> · <b>in about a week</b>. Never a required calendar entry; if life shifts, pick again." },
      { k: "Choose", text: "Pick one — or write your own if none fit. “Done for today” is just as fine.", options: ["tomorrow", "in about 3 days", "in about a week"], fields: [F("interval","My interval"), F("first","First return (date or plain phrase)")], check: { min: 1 } }
    ],
    fb: ["“About 3 days” — light, and you named a first return.", "If life shifts, pick again — no penalty."],
    easier: "Pick from the suggested intervals only — tap one, then name a first return.",
    stretch: "Optionally note two revisits on a calendar <i>you</i> choose — still an offer, never required.", stretchField: "calendar" },
  L3: { title: "A plain visit log", atom: "rhythm.log_light", gapHook: "m03.log.gap", doneHook: "m03.log_light.candidate", lightLog: true,
    steps: [
      { k: "Do", text: "Start a tiny log: today's date + one word about the place.", fields: [F("date","Date"), F("word","One word")], check: { field: "word", min: 1 } },
      { k: "Learn", text: "A <b>light log</b> is presence only — a date (or ✓) and maybe one change you noticed. A weekly visit count is fine. No streaks, nothing about missed days." },
      { k: "Do", text: "Add one change line for this visit (optional if the one word says it).", fields: [F("change","One change")] },
      { k: "Remember", closed: true, text: "Without looking: what did you put in the log just now?", fields: [F("r","What I logged")], check: { min: 1 } }
    ],
    fb: ["Date + “grate clear” — enough.", "One line is plenty."],
    easier: "Date only — or just a ✓ for today.",
    stretch: "Note one change each visit (just for you).", stretchField: "change2" },
  L4: { title: "Return after a break", atom: "rhythm.return", gapHook: "m03.park", returnPath: true,
    steps: [
      { k: "Do", text: "You're here again. Name one thing you notice before opening old notes.", fields: [F("now","What I notice")], check: { min: 1 } },
      { k: "Learn", text: "Gaps happen. Coming back is the skill — not keeping a perfect calendar. Ready when you are." },
      { k: "Warm recall", closed: true, text: "(a) What did you last do or notice here? (b) What might have changed?", fields: [F("last","Last did / noticed"), F("changed","What might have changed")], check: { any: 1 } }
    ],
    fb: ["You named the grate and wondered about leaves — that's a return.", "Glance once more before you go."],
    easier: "One question only: what do you notice right now?",
    stretch: "Compare to your last log line (below, after the recall).", stretchField: "compare" },
  P1: { title: "Recall before you open notes", probe: true, atoms: ["revisit.recall"], probeHook: "m03.probe.delay", delayGate: true,
    steps: [
      { k: "From memory", closed: true, text: "Notes stay closed. Stand at the spot or window if you can. Before opening anything: your last observation here, and your last action (or plan). No hints.", fields: [F("obs","Last observation"), F("act","Last action or plan")] },
      { k: "Compare", showNotes: ["L3","L4"], text: "Now open your log and notes (below). What did memory keep?", fields: [F("kept","What memory kept")] },
      { k: "Optional fresh look", text: "One fresh notice for the light log (optional).", fields: [F("fresh","Fresh notice")] }
    ],
    fb: ["", "Pick one thing to watch next visit."] }
  }
}};
