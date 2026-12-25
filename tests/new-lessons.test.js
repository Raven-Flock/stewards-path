// node --test tests/*.test.js — no dependencies. New Short lessons (Batch 1, Dec 3 2026; Batch 2, Dec 24 2026) and the write_self_check practice kind.
// Rules: P&A LESSON-HOOKS-LOCK §7 (labels "Got it" / "Got some" / "Need another look"; key points offered without
// writing; nothing typed or marked is stored; practice logs only les.<id>.quiz.q<n>, source learning, no outcome).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Store = require("../store-v2.js");
const Shelf = require("../lessons-shelf.js");
const Log = require("../lesson-log.js");

const root = path.join(__dirname, "..");
const { V1, EVENTS, V2 } = Store.KEYS;
const baseRaw = fs.readFileSync(path.join(root, "data/lessons/lessons.v1.source.json"));
const addedRaw = fs.readFileSync(path.join(root, "data/lessons/lessons.added.json"));
const base = JSON.parse(baseRaw);
const added = JSON.parse(addedRaw);
const all = Shelf.mergeLessons(base, added);
const NOW = "2026-12-04T05:30:00.000Z";
const BATCH1_IDS = ["getting-water-off-the-edge", "mulch-ring-not-volcano", "why-span-and-depth-matter", "daily-energy-budget", "honest-offer-in-and-out", "script-runs-top-to-bottom"];
const BATCH2_IDS = ["half-rule-and-fall-line", "branch-collar-not-flush-cut", "load-path-tributary-area", "series-vs-parallel-paper", "one-more-thing-scope-change", "script-choices-if-else"];
const NEW_IDS = BATCH1_IDS.concat(BATCH2_IDS);
const batch1 = added.filter((l) => BATCH1_IDS.includes(l.id));
const batch2 = added.filter((l) => BATCH2_IDS.includes(l.id));
const TUTORS = {
  "getting-water-off-the-edge": "Trails & Civil Tutor", "mulch-ring-not-volcano": "Land, Plants & Water Tutor",
  "why-span-and-depth-matter": "Trails & Civil Tutor", "daily-energy-budget": "Solar & Batteries Tutor",
  "honest-offer-in-and-out": "Raven Flock Business Tutor", "script-runs-top-to-bottom": "Small Coding Tutor",
  "half-rule-and-fall-line": "Trails & Civil Tutor", "branch-collar-not-flush-cut": "Land, Plants & Water Tutor",
  "load-path-tributary-area": "Trails & Civil Tutor", "series-vs-parallel-paper": "Solar & Batteries Tutor",
  "one-more-thing-scope-change": "Raven Flock Business Tutor", "script-choices-if-else": "Small Coding Tutor",
};
const TOPICS2 = {
  "half-rule-and-fall-line": "trail.edge_drainage", "branch-collar-not-flush-cut": "plants.rootzone",
  "load-path-tributary-area": "civil.span", "series-vs-parallel-paper": "solar.offgrid",
  "one-more-thing-scope-change": "biz.offer", "script-choices-if-else": "code.script",
};

class FakeStorage {
  constructor(seedMap = {}) { this.map = new Map(Object.entries(seedMap)); this.writes = []; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(k); this.map.set(k, String(v)); }
  removeItem(k) { this.writes.push("remove:" + k); this.map.delete(k); }
}
const labsRaw = JSON.stringify({ M01: { done: { L1: true }, notes: { L1: "oak by the gate" }, ak: {}, akAsked: {}, park: {}, pos: null } });
const evRaw = JSON.stringify([{ hook: "m01.observe.mastery", atom: "observe.name3", outcome: "Success", source: "learning", ts: "2026-11-04T20:00:00.000Z" }]);
function seeded() {
  const s = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  Store.migrate(s, NOW); Store.seedLegacyLessons(s, NOW);
  s.writes.length = 0;
  return s;
}
const v2 = (s) => JSON.parse(s.getItem(V2));

test("original 9-lesson source file is untouched; the added file is pinned by README and by the shelf's ?v=", () => {
  assert.equal(crypto.createHash("sha256").update(baseRaw).digest("hex"), "aacc63f8d4d28b2b3557ba4436c8c108eee51ac28f8c470dc35062bbc7611e66");
  const h = crypto.createHash("sha256").update(addedRaw).digest("hex");
  const readme = fs.readFileSync(path.join(root, "data/lessons/README.md"), "utf8");
  assert.ok(readme.includes("added-sha256: " + h));
  assert.equal(Shelf.ADDED_URL, "data/lessons/lessons.added.json?v=" + h.slice(0, 8));
  assert.ok(!Shelf.ADDED_URL.startsWith("/"));
  assert.equal(Shelf.DATA_URL, "data/lessons/lessons.v1.source.json?v=aacc63f8");
});

test("added lessons fit the schema: 12 kebab-case ids (Batch 1 then Batch 2), existing shelves, 10-20 min, tutor in addedBy, dateAdded set", () => {
  assert.deepEqual(added.map((l) => l.id), NEW_IDS);
  assert.deepEqual(added.slice(0, 6).map((l) => l.id), BATCH1_IDS);
  assert.deepEqual(added.slice(6).map((l) => l.id), BATCH2_IDS);
  const cats = new Set(base.map((l) => l.category));
  const ids = new Set(base.map((l) => l.id));
  for (const l of added) {
    assert.match(l.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(!ids.has(l.id), l.id); ids.add(l.id);
    assert.ok(cats.has(l.category), l.id);
    assert.ok(Number.isInteger(l.estimatedMinutes) && l.estimatedMinutes >= 10 && l.estimatedMinutes <= 20, l.id);
    assert.equal(l.addedBy, TUTORS[l.id]);
    assert.equal(l.dateAdded, BATCH1_IDS.includes(l.id) ? "2026-12-03" : "2026-12-24", l.id);
    assert.ok(["beginner", "intermediate"].includes(l.level));
    assert.ok(l.keyPoints.length >= 3 && l.content.includes("## What you do"));
    assert.ok(l.tryThis && l.tryThis.steps.length >= 2);
    assert.ok(l.fieldChecks.length <= 2);
    assert.ok(l.resources.length >= 1 && l.resources.every((r) => /^https:\/\//.test(r.url) && r.note));
    assert.equal(Shelf.TOPICS[l.id] != null, true, l.id);
  }
  // one lesson per shelf in each batch
  assert.equal(new Set(batch1.map((l) => l.category)).size, 6);
  assert.equal(new Set(batch2.map((l) => l.category)).size, 6);
  for (const l of batch2) assert.equal(Shelf.TOPICS[l.id], TOPICS2[l.id], l.id);
});

test("practice items: 2-3 choice/true-false with a numeric answer, and one write_self_check with a prompt and 2-4 key points", () => {
  let n = 0;
  for (const l of added) {
    const pr = Shelf.practiceOf(l);
    assert.equal(pr.length, l.quiz.length, l.id); // every item renders
    const sel = pr.filter((x) => x.q.kind !== "write_self_check");
    const wsc = pr.filter((x) => x.q.kind === "write_self_check");
    assert.ok(sel.length >= 2 && sel.length <= 4, l.id);
    assert.ok(wsc.length >= 1, l.id);
    for (const x of sel) { assert.ok(["choice", "truefalse"].includes(x.q.kind)); assert.ok(Number.isInteger(x.q.answer) && x.q.answer < x.q.options.length && x.q.explanation); }
    for (const x of wsc) { assert.ok(x.q.prompt && x.q.keyPoints.length >= 2 && x.q.keyPoints.length <= 4); assert.equal(x.q.options, undefined); assert.equal(x.q.answer, undefined); }
    n += pr.length;
  }
  assert.equal(n, 48);
  assert.equal(batch1.flatMap((l) => Shelf.practiceOf(l)).length, 24);
  assert.equal(batch2.flatMap((l) => Shelf.practiceOf(l)).length, 24);
  assert.equal(base.flatMap((l) => Shelf.practiceOf(l)).length, 17); // the original 9 render the same 17 as before
  assert.ok(!Shelf.isSelfCheck({ kind: "write_self_check", prompt: "x", keyPoints: ["one"] }));
  assert.ok(!Shelf.isSelfCheck({ kind: "write_self_check", prompt: "x", keyPoints: ["1", "2", "3", "4", "5"] }));
});

test("tone: no streaks, 'made with care', 'Not yet' or Scripture in the added lessons", () => {
  const text = addedRaw.toString("utf8");
  assert.ok(!/made with care/i.test(text));
  assert.ok(!/Not yet/.test(text));
  assert.ok(!/streak/i.test(text));
  assert.ok(!/\bESV\b|Crossway|scripture/i.test(text));
});

test("mergeLessons: 21 lessons, original 9 keep their order, new ones sit in their own shelf, duplicates skipped, added file optional", () => {
  assert.equal(all.length, 21);
  assert.deepEqual(all.filter((l) => !NEW_IDS.includes(l.id)).map((l) => l.id), base.map((l) => l.id));
  const cats = all.map((l) => l.category);
  for (let i = 1; i < cats.length; i++) if (cats[i] !== cats[i - 1]) assert.ok(!cats.slice(0, i - 1).includes(cats[i]), "shelf split: " + cats[i]);
  assert.equal(Shelf.mergeLessons(base, []).length, 9);
  assert.equal(Shelf.mergeLessons(base, null).length, 9);
  assert.equal(Shelf.mergeLessons(base, [base[0]]).length, 9);
});

test("shelf shows all 21; the 9 seeded show 'Completed earlier', the 12 added show no mark", () => {
  const s = seeded();
  const html = Shelf.shelfHtml(all, v2(s));
  assert.equal(html.split('<button type="button" class="sp-row"').length - 1, 21);
  assert.equal((html.match(/class="sp-mark"/g) || []).length, 9);
  for (const l of added) {
    const row = html.split('<button type="button" class="sp-row"').find((r) => r.includes(">" + l.title.replace(/&/g, "&amp;").replace(/'/g, "&#39;").replace(/"/g, "&quot;") + "<"));
    assert.ok(row, l.id);
    assert.ok(!row.includes("sp-mark") && !row.includes("Completed earlier"), l.id);
  }
  assert.ok(!/score|%|streak|overdue|hurry|Not yet/i.test(html));
});

test("new lessons are never seeded as complete and show as not completed", () => {
  for (const id of NEW_IDS) assert.ok(!Store.SEED_LESSON_IDS.includes(id));
  const s = seeded();
  for (const id of NEW_IDS) {
    assert.equal(v2(s).lessons[id], undefined);
    assert.equal(Shelf.statusOf(v2(s).lessons[id]), null);
  }
  const rows = Log.lessonRows(v2(s), all);
  assert.equal(rows.filter((r) => r.kind === "earlier").length, 9);
  for (const l of added) assert.ok(!rows.some((r) => r.lesson === l.id), l.id);
});

test("every one of the 21 lessons opens; added ones offer 'Mark as done'; write_self_check renders box, Show key points, three marks and plain copy", () => {
  const s = seeded();
  for (const l of all) {
    const html = Shelf.lessonHtml(l, v2(s));
    assert.ok(html.includes("<h1"), l.id);
    if (NEW_IDS.includes(l.id)) assert.ok(html.includes("Mark as done") && !html.includes("Completed earlier"), l.id);
    else assert.ok(!html.includes("Mark as done") && html.includes("Completed earlier"), l.id);
  }
  for (const l of added) {
    const html = Shelf.lessonHtml(l, v2(s));
    const n = l.quiz.findIndex((q) => q.kind === "write_self_check");
    const name = "pq-" + l.id + "-" + n;
    assert.ok(html.includes('<textarea id="' + name + '-text"'), l.id);
    assert.ok(html.includes(">Show key points</button>"));
    assert.ok(html.includes("Just for you. Nothing you type is saved, and nothing is scored."));
    assert.match(html, new RegExp('id="' + name + '-kp" class="sp-kp" hidden'));
    for (const lbl of ["Got it", "Got some", "Need another look"]) assert.ok(html.includes(">" + lbl + "</button>"), lbl);
    assert.ok(!/Not yet/.test(html));
    for (const k of l.quiz[n].keyPoints) assert.ok(html.includes(k.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")), k);
    // Show key points is never disabled or gated on writing
    assert.ok(!/-show"[^>]*disabled/.test(html));
  }
});

// Minimal DOM for the two handlers (node, not a browser).
function fakeDom(name) {
  const mk = (attrs = {}) => ({ hidden: true, innerHTML: "", value: "", attrs, setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] == null ? null : this.attrs[k]; } });
  const buttons = Shelf.SELF_MARKS.map((m) => mk({ "data-mark": m[0], "aria-pressed": "false" }));
  const els = { [name + "-kp"]: mk(), [name + "-show"]: mk({ "aria-expanded": "false" }), [name + "-fb"]: mk(), [name + "-text"]: mk() };
  els[name + "-show"].hidden = false;
  const group = { querySelectorAll: () => buttons };
  return { els, buttons, document: { getElementById: (id) => els[id] || null, querySelector: (sel) => (sel === "#" + name + "-kp .sp-selfmark" ? group : null) } };
}

test("write_self_check stores no text and no mark: Show key points writes nothing; a mark logs one quiz.q<n> 'answered' with no outcome", () => {
  const l = added.find((x) => x.id === "daily-energy-budget");
  const n = l.quiz.findIndex((q) => q.kind === "write_self_check");
  const name = "pq-" + l.id + "-" + n;
  const s = seeded();
  const before = { v1: s.getItem(V1), ev: s.getItem(EVENTS), v2: s.getItem(V2) };
  const dom = fakeDom(name);
  dom.els[name + "-text"].value = "SECRET-ANSWER 168 Wh, 60 W, 210 Wh";
  const g = globalThis; const saved = { document: g.document, localStorage: g.localStorage };
  g.document = dom.document; g.localStorage = s;
  try {
    Shelf._setData(all);
    Shelf.reveal(l.id, n); // without writing anything first is allowed too
    assert.equal(dom.els[name + "-kp"].hidden, false);
    assert.equal(dom.els[name + "-show"].attrs["aria-expanded"], "true");
    assert.equal(s.getItem(V2), before.v2, "reveal writes nothing");
    assert.equal(s.writes.length, 0);
    Shelf.selfMark(l.id, n, "some");
    assert.deepEqual(dom.buttons.map((b) => b.attrs["aria-pressed"]), ["false", "true", "false"]);
    Shelf.selfMark(l.id, n, "again");
    Shelf.selfMark(l.id, n, "got");
    assert.deepEqual(dom.buttons.map((b) => b.attrs["aria-pressed"]), ["true", "false", "false"]);
  } finally { g.document = saved.document; g.localStorage = saved.localStorage; }
  const after = v2(s);
  const evs = after.events.filter((e) => e.track === "lesson" && e.lesson === l.id);
  assert.equal(evs.length, 1, "one answered event per lesson view, however many times the mark changes");
  const e = evs[0];
  assert.equal(e.hook, "les." + l.id + ".quiz.q" + n);
  assert.equal(e.atom, l.quiz[n].atom, "slug atom from the item, not q<n>");
  assert.equal(e.source, "learning");
  assert.equal("outcome" in e, false);
  assert.deepEqual(Object.keys(e).sort(), ["atom", "hook", "lesson", "q", "source", "topic", "track", "ts"]);
  const raw = s.getItem(V2);
  for (const bad of ["SECRET-ANSWER", "168 Wh", "Got it", "Got some", "Need another look", '"got"', '"some"', '"again"', "mark"]) assert.ok(!raw.includes(bad), bad);
  assert.equal(after.lessons[l.id], undefined, "a self-check does not complete the lesson");
  assert.equal(s.getItem(V1), before.v1);
  assert.equal(s.getItem(EVENTS), before.ev);
  assert.ok(s.writes.every((k) => k === V2));
  // Progress log shows it as practice, with no right/wrong
  const rows = Log.lessonRows(after, all);
  assert.ok(rows.some((r) => r.text === "Practiced: " + l.title + " (1 answered)"));
  assert.ok(!rows.some((r) => /Got|Need another|correct|score/i.test(r.text)));
});

test("Labs v1 and events.v1 stay byte-identical across every new-lesson action (open, check, practice, self-check, mark done)", () => {
  const s = seeded();
  Shelf._setData(all);
  const v1 = s.getItem(V1), ev = s.getItem(EVENTS);
  for (const l of added) {
    Shelf.lessonHtml(l, v2(s));
    Shelf.setCheck(s, l.id, l.fieldChecks[0].id, true, NOW);
    Shelf.practiced(s, l.id, 0, NOW);
    Shelf.practiced(s, l.id, l.quiz.length - 1, NOW);
    Shelf.markDone(s, l.id, NOW);
    assert.equal(s.getItem(V1), v1, l.id);
    assert.equal(s.getItem(EVENTS), ev, l.id);
  }
  assert.equal(v1, labsRaw);
  assert.equal(ev, evRaw);
  for (const id of NEW_IDS) assert.equal(v2(s).lessons[id].source, "lesson");
});

test("choice answers in the added lessons do not all share one option index", () => {
  const idx = added.flatMap((l) => l.quiz.filter((q) => q.kind === "choice").map((q) => q.answer));
  assert.equal(idx.length, 25);
  const uniq = new Set(idx);
  assert.ok(uniq.size >= 3, "spread across at least 3 positions, got " + [...uniq]);
  assert.ok(![0, 1, 2, 3].some((i) => idx.every((x) => x === i)));
});

test("practice events keep hook quiz.q<n> and log atom: item.atom ?? lessonId.q<n>", () => {
  const s = seeded();
  Shelf._setData(all);
  const wsc = added.find((l) => l.id === "getting-water-off-the-edge");
  const n = wsc.quiz.findIndex((q) => q.kind === "write_self_check");
  assert.ok(wsc.quiz[n].atom && wsc.quiz[n].atom !== wsc.id + ".q" + n);
  Shelf.practiced(s, wsc.id, n, NOW);
  const choice = added.find((l) => l.id === "mulch-ring-not-volcano");
  assert.equal(choice.quiz[0].atom, undefined);
  Shelf.practiced(s, choice.id, 0, NOW);
  const evs = v2(s).events.filter((e) => e.track === "lesson");
  const a = evs.find((e) => e.lesson === wsc.id);
  const b = evs.find((e) => e.lesson === choice.id);
  assert.equal(a.hook, "les." + wsc.id + ".quiz.q" + n);
  assert.equal(a.atom, wsc.quiz[n].atom);
  assert.equal(b.hook, "les." + choice.id + ".quiz.q0");
  assert.equal(b.atom, choice.id + ".q0");
  assert.equal("outcome" in a, false);
  assert.equal("outcome" in b, false);
});

test("Batch 2: one lesson per shelf sits right after that shelf's Batch 1 lesson; Batch 1 lessons stay intact", () => {
  assert.equal(batch2.length, 6);
  for (const l of batch2) {
    const shelf = all.filter((x) => x.category === l.category).map((x) => x.id);
    assert.equal(shelf[shelf.length - 1], l.id, l.id);
    assert.ok(BATCH1_IDS.includes(shelf[shelf.length - 2]), l.id + " follows Batch 1: " + shelf.join(","));
  }
  const biz = all.filter((x) => x.category === "Business for Raven Flock").map((x) => x.id);
  assert.deepEqual(biz.slice(-2), ["honest-offer-in-and-out", "one-more-thing-scope-change"]);
  // Batch 1 content pins: ids, dates, and the frozen Trails atom
  assert.deepEqual(batch1.map((l) => l.dateAdded), Array(6).fill("2026-12-03"));
  const trails = batch1.find((l) => l.id === "getting-water-off-the-edge");
  assert.equal(trails.quiz.find((q) => q.kind === "write_self_check").atom, "getting-water-off-the-edge.say-inslope-dip-outlet");
});

test("Batch 2 practice: choice answers spread 4/3/3/3, true/false is 2 True and 3 False, self-check atoms unchanged", () => {
  const choice = batch2.flatMap((l) => l.quiz.filter((q) => q.kind === "choice").map((q) => q.answer));
  assert.equal(choice.length, 13);
  assert.deepEqual([0, 1, 2, 3].map((i) => choice.filter((x) => x === i).length), [4, 3, 3, 3]);
  const tf = batch2.flatMap((l) => l.quiz.filter((q) => q.kind === "truefalse"));
  assert.equal(tf.length, 5);
  assert.equal(tf.filter((q) => q.answer === 0).length, 2);
  assert.equal(tf.filter((q) => q.answer === 1).length, 3);
  for (const q of tf) assert.deepEqual(q.options, ["True", "False"]);
  const atoms = batch2.map((l) => l.quiz.find((q) => q.kind === "write_self_check").atom).sort();
  assert.deepEqual(atoms, [
    "branch-collar-not-flush-cut.say-collar", "half-rule-and-fall-line.say-half-rule", "load-path-tributary-area.say-path-and-share",
    "one-more-thing-scope-change.write-calm-reply", "script-choices-if-else.trace-boundary", "series-vs-parallel-paper.say-battery-pair",
  ]);
  const text = JSON.stringify(batch2);
  assert.ok(!/\bSean\b/.test(batch2.map((l) => l.content + " " + JSON.stringify(l.quiz) + " " + l.keyPoints.join(" ")).join(" ")));
  assert.ok(batch2.find((l) => l.id === "one-more-thing-scope-change").content.includes("the owner's own OK"));
  assert.ok(batch2.find((l) => l.id === "one-more-thing-scope-change").content.includes("$200 flat"));
  assert.ok(!/first option|second option|third option|fourth option/i.test(text));
});

test("Batch 2 write_self_check stores no text and no mark", () => {
  const l = batch2.find((x) => x.id === "one-more-thing-scope-change");
  const n = l.quiz.findIndex((q) => q.kind === "write_self_check");
  const name = "pq-" + l.id + "-" + n;
  const s = seeded();
  const before = { v1: s.getItem(V1), ev: s.getItem(EVENTS), v2: s.getItem(V2) };
  const dom = fakeDom(name);
  dom.els[name + "-text"].value = "SECRET-BATCH2-REPLY";
  const g = globalThis; const saved = { document: g.document, localStorage: g.localStorage };
  g.document = dom.document; g.localStorage = s;
  try {
    Shelf._setData(all);
    Shelf.reveal(l.id, n);
    assert.equal(dom.els[name + "-kp"].hidden, false);
    assert.equal(s.writes.length, 0);
    Shelf.selfMark(l.id, n, "got");
  } finally { g.document = saved.document; g.localStorage = saved.localStorage; }
  const raw = s.getItem(V2);
  for (const bad of ["SECRET-BATCH2-REPLY", "Got it", '"got"', "mark"]) assert.ok(!raw.includes(bad), bad);
  const evs = v2(s).events.filter((e) => e.track === "lesson" && e.lesson === l.id);
  assert.equal(evs.length, 1);
  assert.equal(evs[0].atom, "one-more-thing-scope-change.write-calm-reply");
  assert.equal("outcome" in evs[0], false);
  assert.equal(s.getItem(V1), before.v1);
  assert.equal(s.getItem(EVENTS), before.ev);
  assert.equal(v2(s).lessons[l.id], undefined);
});
