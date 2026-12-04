// node --test tests/*.test.js — no dependencies. Step 5: Short Lessons shelf (MERGE-PLAN-v0.6; stack per Game Fixer).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Store = require("../store-v2.js");
const Shelf = require("../lessons-shelf.js");

const root = path.join(__dirname, "..");
const { V1, EVENTS, V2 } = Store.KEYS;
const lessons = JSON.parse(fs.readFileSync(path.join(root, "data/lessons/lessons.v1.source.json"), "utf8"));
const NOW = "2026-12-04T03:10:00.000Z";

class FakeStorage {
  constructor(seedMap = {}) { this.map = new Map(Object.entries(seedMap)); this.writes = []; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(k); this.map.set(k, String(v)); }
  removeItem(k) { this.writes.push("remove:" + k); this.map.delete(k); }
}
const labsRaw = JSON.stringify({ M01: { done: { L1: true }, notes: {}, ak: {}, akAsked: {}, park: {}, pos: null } });
const evRaw = JSON.stringify([{ hook: "m01.observe.mastery", atom: "observe.name3", outcome: "Success", source: "learning", ts: "2026-11-04T20:00:00.000Z" }]);
function seeded() {
  const s = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  Store.migrate(s, NOW); Store.seedLegacyLessons(s, NOW);
  s.writes.length = 0;
  return s;
}
const v2 = (s) => JSON.parse(s.getItem(V2));

test("shelf lists all 9 lessons, grouped by category, and seeded ones show only a quiet 'Completed earlier'", () => {
  const html = Shelf.shelfHtml(lessons, v2(seeded()));
  for (const l of lessons) assert.ok(html.includes(l.title.replace(/&/g, "&amp;")), l.id);
  assert.equal(html.split("Completed earlier").length - 1, 9);
  assert.ok(!/score|%|streak|overdue|due|missed|behind|hurry|don't lose/i.test(html.replace(/StewardsShelf/g, "")));
  assert.ok(html.includes("No lab needed"));
  assert.ok(html.includes("Starting Labs fresh keeps them"));
});

test("a lesson opens and reads with no Labs data at all, and shows no score", () => {
  const s = new FakeStorage();
  Store.migrate(s, NOW);
  for (const l of lessons) {
    const html = Shelf.lessonHtml(l, v2(s));
    assert.ok(html.includes("<h1"));
    assert.ok(html.includes("Mark as done"));
    assert.ok(!/\d+\s*\/\s*\d+|score|%/i.test(html.replace(/https?:\/\/[^"]+/g, "").replace("Practice · nothing is scored", "")), l.id);
  }
  assert.equal(s.getItem(V1), null);
  assert.equal(s.getItem(EVENTS), null);
});

test("seeded lesson: shows 'Completed earlier', offers no 'Mark as done', and markDone leaves the row alone", () => {
  const s = seeded();
  const l = lessons[0];
  const html = Shelf.lessonHtml(l, v2(s));
  assert.ok(html.includes("Completed earlier"));
  assert.ok(!html.includes("Mark as done"));
  const before = s.getItem(V2);
  assert.equal(Shelf.markDone(s, l.id, NOW), false);
  assert.equal(s.getItem(V2), before);
});

test("markDone on a new lesson writes only v2: row + one track 'lesson' event; second call changes nothing", () => {
  const s = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  Store.migrate(s, NOW); s.writes.length = 0;
  assert.equal(Shelf.markDone(s, "reading-a-stream", NOW), true);
  const after = v2(s);
  assert.deepEqual(after.lessons["reading-a-stream"], { completed: true, completedAt: NOW, source: "lesson" });
  assert.deepEqual(after.events, [{ hook: "les.reading-a-stream.done", atom: null, outcome: null, source: "learning", track: "lesson", lesson: "reading-a-stream", ts: NOW }]);
  assert.equal(Shelf.statusOf(after.lessons["reading-a-stream"]), "done");
  const first = s.getItem(V2);
  assert.equal(Shelf.markDone(s, "reading-a-stream", "2027-01-01T00:00:00.000Z"), false);
  assert.equal(s.getItem(V2), first);
  assert.deepEqual([...new Set(s.writes)], [V2]);
  assert.deepEqual(after.atoms, {}); // no atoms, buckets or lab credit
  assert.deepEqual(after.labs, {});
});

test("field checks: stored on the lesson row only, never change completion, never add events", () => {
  const s = seeded();
  const l = lessons[0], c = l.fieldChecks[0].id;
  assert.equal(Shelf.setCheck(s, l.id, c, true, NOW), true);
  let row = v2(s).lessons[l.id];
  assert.equal(row.fieldChecks[c], NOW);
  assert.equal(row.source, "legacy");
  assert.equal(row.label, "Completed earlier");
  assert.equal(row.completed, true);
  assert.equal(Shelf.setCheck(s, l.id, c, true, "later"), false); // already ticked: no rewrite
  assert.equal(Shelf.setCheck(s, l.id, c, false), true);
  row = v2(s).lessons[l.id];
  assert.deepEqual(row.fieldChecks, {});
  assert.equal(v2(s).events, undefined);
  const s2 = new FakeStorage(); Store.migrate(s2, NOW);
  Shelf.setCheck(s2, "reading-a-stream", "x", true, NOW);
  assert.equal(Shelf.statusOf(v2(s2).lessons["reading-a-stream"]), null);
});

test("Labs keys stewardsPath.v1 and events.v1 are byte-identical after every shelf action", () => {
  const s = seeded();
  Shelf.markDone(s, "reading-a-stream", NOW);
  Shelf.markDone(s, lessons[0].id, NOW);
  Shelf.setCheck(s, "reading-a-stream", "x", true, NOW);
  Shelf.setCheck(s, "reading-a-stream", "x", false, NOW);
  Shelf.shelfHtml(lessons, Shelf.readV2(s));
  assert.equal(s.getItem(V1), labsRaw);
  assert.equal(s.getItem(EVENTS), evRaw);
  assert.ok(s.writes.every((k) => k === V2));
});

test("fail safe: no v2, unreadable v2, full storage or a bad read-back write nothing lasting", () => {
  const none = new FakeStorage({ [V1]: labsRaw });
  assert.equal(Shelf.markDone(none, "reading-a-stream", NOW), false);
  assert.equal(none.getItem(V2), null);
  assert.ok(Shelf.shelfHtml(lessons, Shelf.readV2(none)).includes("Reading still works"));
  assert.ok(!Shelf.lessonHtml(lessons[0], null).includes("Mark as done"));
  const broken = new FakeStorage({ [V2]: "garbage" });
  assert.equal(Shelf.markDone(broken, "reading-a-stream", NOW), false);
  assert.equal(broken.getItem(V2), "garbage");
  const s = seeded(); const prev = s.getItem(V2); const realSet = s.setItem.bind(s);
  s.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(Shelf.markDone(s, "x-lesson", NOW), false);
  assert.equal(s.getItem(V2), prev);
  s.setItem = (k, v) => realSet(k, v.replace("x-lesson", "y-lesson"));
  assert.equal(Shelf.markDone(s, "x-lesson", NOW), false);
  assert.equal(s.getItem(V2), prev);
});

test("lesson text is escaped; only ## headings and **bold** become markup", () => {
  const html = Shelf.renderContent("Intro <script>x</script> & **this**\n\n## Next\n\nline");
  assert.equal(html, "<p>Intro &lt;script&gt;x&lt;/script&gt; &amp; <b>this</b></p><h3>Next</h3><p>line</p>");
});

test("practice uses only choice and true/false questions, with explanations; nothing is stored", () => {
  const all = lessons.flatMap((l) => Shelf.practiceOf(l));
  assert.equal(all.length, 17); // 9 choice + 8 true/false of the 28 quiz questions
  for (const x of all) assert.ok(["choice", "truefalse"].includes(x.q.kind));
  const src = fs.readFileSync(path.join(root, "lessons-shelf.js"), "utf8");
  assert.ok(!/answer:[^\n]*setItem|quizScore/.test(src));
});

test("independence and wiring: the shelf never reads Labs progress, never names EVKEY, and app.js changed by one home() line", () => {
  const src = fs.readFileSync(path.join(root, "lessons-shelf.js"), "utf8").replace(/^\s*\/\/.*$/gm, ""); // code only, not comments
  assert.ok(!/stewardsPath\.v1|stewardsPath\.events\.v1|EVKEY|MODULES|\bS\.cur\b/.test(src));
  assert.ok(!/migrate\(|seedLegacyLessons\(/.test(src));
  assert.ok(src.includes('"data/lessons/lessons.v1.source.json?v='));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.indexOf('<script src="app.js"></script>') < html.indexOf('<script src="lessons-shelf.js"></script>'));
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.equal(app.split("StewardsShelf").length - 1, 2); // guard + call, one link on home()
  assert.ok(app.includes("Short lessons are kept."));
  const pages = fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");
  assert.ok(pages.includes("node --check lessons-shelf.js"));
});

test("browser smoke (node vm, not a real browser): app.js + shelf load together without global clashes", () => {
  const storage = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  const el = { innerHTML: "", querySelector: () => ({ focus() {} }) };
  const ctx = { localStorage: storage, console: { debug() {}, log() {} }, document: { getElementById: () => el, querySelector: () => null }, scrollTo() {}, confirm: () => false };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["lessons.js", "store-v2.js", "app.js", "lessons-shelf.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  assert.ok(el.innerHTML.includes("Short lessons"));
  assert.equal(typeof ctx.StewardsShelf.open, "function");
  const v1AfterLabsLoad = storage.getItem(V1), evAfterLabsLoad = storage.getItem(EVENTS); // Labs itself saves cur:null on home()
  ctx.StewardsShelf._setData(lessons);
  ctx.StewardsShelf.lesson("reading-a-stream");
  assert.ok(el.innerHTML.includes("Completed earlier"));
  ctx.StewardsShelf.done("reading-a-stream");
  assert.equal(storage.getItem(V1), v1AfterLabsLoad);
  assert.equal(storage.getItem(EVENTS), evAfterLabsLoad);
  assert.equal(evAfterLabsLoad, evRaw);
});
