// node --test tests/*.test.js — step 6: lesson rows in the Progress log (display only).
// Rules: P&A LESSON-HOOKS-LOCK-v0.1 (§5 display lock). Stack: Game Fixer.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Store = require("../store-v2.js");
const Shelf = require("../lessons-shelf.js");
const Log = require("../lesson-log.js");

const root = path.join(__dirname, "..");
const { V1, EVENTS, V2 } = Store.KEYS;
const lessons = JSON.parse(fs.readFileSync(path.join(root, "data/lessons/lessons.v1.source.json"), "utf8"));
const SEEDED = Store.SEED_LESSON_IDS.length;
const NOW = "2026-12-04T03:10:00.000Z";
const fmt = (t) => "T:" + t;

class FakeStorage {
  constructor(seedMap = {}) { this.map = new Map(Object.entries(seedMap)); this.writes = []; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(k); this.map.set(k, String(v)); }
  removeItem(k) { this.writes.push("remove:" + k); this.map.delete(k); }
}
const labsRaw = JSON.stringify({ M01: { done: { L1: true }, notes: {}, ak: {}, akAsked: {}, park: {}, pos: null } });
const evRaw = JSON.stringify([
  { hook: "m01.observe.mastery", atom: "observe.name3", outcome: "Success", source: "learning", mod: "M01", lesson: "L1", ts: "2026-11-04T20:00:00.000Z" },
  { hook: "m01.park", atom: null, outcome: null, source: "learning", mod: "M01", lesson: "L2", parked: true, ts: "2026-11-05T20:00:00.000Z" },
]);
function seeded() {
  const s = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  Store.migrate(s, NOW); Store.seedLegacyLessons(s, NOW);
  s.writes.length = 0;
  return s;
}
const v2 = (s) => JSON.parse(s.getItem(V2));
// All 9 shipped lessons are seeded as completed, so in-app completion is a no-op for them. To exercise "Read:" we take
// one lesson's seeded row away first (a device where that lesson was never done), exactly as a fresh device would be.
function without(s, ...ids) { const d = v2(s); for (const id of ids) delete d.lessons[id]; s.map.set(V2, JSON.stringify(d)); s.writes.length = 0; return s; }
const titleOf = (id) => lessons.find((l) => l.id === id).title;
const SCORE = /\d+\s*\/\s*\d+|\d+\s*%|\bscore|\bright\b|\bwrong\b|\bcorrect\b|incorrect|streak|overdue|missed|behind|hurry|Success|Miss\b/i;

test("seeded legacy rows: all 9 read 'Completed earlier: <title>', no score, no date (seededAt is never a completion date)", () => {
  const rows = Log.lessonRows(v2(seeded()), lessons);
  assert.equal(rows.length, SEEDED);
  assert.equal(SEEDED, 9);
  for (const id of Store.SEED_LESSON_IDS) {
    const r = rows.find((x) => x.lesson === id);
    assert.equal(r.text, "Completed earlier: " + titleOf(id));
    assert.equal(r.ts, null);
    const html = Log.rowHtml(r, fmt);
    assert.ok(!html.includes("T:") && !html.includes("2026"));
    assert.ok(!SCORE.test(html.replace(/<[^>]+>/g, "")), html);
  }
});

test("a legacy record with completedAt shows that date; a lesson done in-app is 'Read:', not 'Completed earlier'", () => {
  const s = seeded();
  const d = v2(s); const id = Store.SEED_LESSON_IDS[0];
  d.lessons[id].completedAt = "2026-10-01T18:00:00.000Z";
  const rows = Log.lessonRows(d, lessons);
  assert.equal(rows.find((x) => x.lesson === id).ts, "2026-10-01T18:00:00.000Z");
  assert.ok(Log.rowHtml(rows.find((x) => x.lesson === id), fmt).includes("T:2026-10-01"));
  without(s, "reading-a-stream"); Shelf.markDone(s, "reading-a-stream", NOW);
  const r2 = Log.lessonRows(v2(s), lessons).filter((x) => x.lesson === "reading-a-stream");
  assert.deepEqual(r2.map((x) => x.text), ["Read: " + titleOf("reading-a-stream")]);
});

test("row copy per the §5 lock: Read, Field check, Practiced (n answered), Checked again, Set aside for later, Earlier check", () => {
  const s = without(seeded(), "reading-a-stream");
  const l = lessons.find((x) => x.id === "reading-a-stream"), c = l.fieldChecks[0];
  Shelf.markDone(s, l.id, "2026-12-04T03:10:00.000Z");
  Shelf.setCheck(s, l.id, c.id, true, "2026-12-04T03:11:00.000Z");
  Shelf.practiced(s, l.id, 1, "2026-12-04T03:12:00.000Z");
  Shelf.practiced(s, l.id, 2, "2026-12-04T03:13:00.000Z");
  Shelf.practiced(s, l.id, 2, "2026-12-04T03:14:00.000Z"); // retry of the same question: still 2 answered
  const d = v2(s);
  d.events.push({ hook: "les.reading-a-stream.quiz.q3", atom: "water.stream.q3", outcome: "Miss", source: "probe", track: "lesson", topic: "water.stream", lesson: l.id, ts: "2026-12-05T03:00:00.000Z" });
  d.events.push({ hook: "les.one-offer-focus.park", atom: null, outcome: null, source: "learning", track: "lesson", topic: "biz.offer", lesson: "one-offer-focus", ts: "2026-12-05T04:00:00.000Z" });
  d.events.push({ hook: "les.first-useful-script.legacy_check", atom: null, outcome: null, source: "legacy", track: "lesson", lesson: "first-useful-script", ts: "2026-12-05T05:00:00.000Z" });
  d.events.push({ hook: "les.reading-a-stream.candidate", atom: "water.stream", outcome: null, source: "learning", track: "lesson", lesson: l.id, ts: "2026-12-05T06:00:00.000Z" });
  d.events.push({ hook: "les.reading-a-stream.opened", atom: null, outcome: null, source: "learning", track: "lesson", lesson: l.id, ts: "2026-12-05T06:30:00.000Z" }); // view tracking is not part of the lock: never a row
  d.events.push({ hook: "les.reading-a-stream.done_today", atom: null, outcome: null, source: "learning", track: "lesson", lesson: l.id, ts: "2026-12-05T06:00:00.000Z" });
  const texts = Log.lessonRows(d, lessons).filter((x) => x.ts).map((x) => x.text);
  assert.ok(texts.includes("Read: " + l.title));
  assert.ok(texts.includes("Field check: " + c.label));
  assert.ok(texts.includes("Practiced: " + l.title + " (2 answered)"));
  assert.ok(texts.includes("Checked again: " + l.title));
  assert.ok(texts.includes("Set aside for later: " + titleOf("one-offer-focus")));
  assert.ok(texts.includes("Earlier check: " + titleOf("first-useful-script")));
  assert.equal(texts.length, 6); // candidate, done_today and opened make no row
  for (const t of texts) assert.ok(!SCORE.test(t), t);
  assert.ok(!texts.some((t) => /opened|viewed/i.test(t)));
});

test("no score, percent or right/wrong text anywhere in a lesson row", () => {
  const s = seeded();
  for (const i of [1, 2, 3]) Shelf.practiced(s, "reading-a-stream", i, NOW);
  const html = Log.merge([], v2(s), lessons, "recent", null, fmt, "lessons").map((x) => x.html).join("");
  assert.ok(html.includes("Practiced: " + titleOf("reading-a-stream") + " (3 answered)"));
  assert.ok(!SCORE.test(html.replace(/<[^>]+>/g, "")));
});

test("practice events carry no outcome or correct field — only that a question was answered", () => {
  const s = without(seeded(), "reading-a-stream");
  assert.equal(Shelf.practiced(s, "reading-a-stream", 1, NOW), true);
  assert.equal(Shelf.practiced(s, "reading-a-stream", 2, NOW), true);
  const evs = v2(s).events.filter((e) => /\.quiz\.q\d+$/.test(e.hook));
  assert.equal(evs.length, 2);
  for (const e of evs) {
    assert.equal(e.hook, "les.reading-a-stream.quiz.q" + e.q);
    assert.equal(e.track, "lesson");
    assert.equal(e.source, "learning");
    assert.ok(!("outcome" in e), JSON.stringify(e));
    assert.ok(!("correct" in e), JSON.stringify(e));
    assert.ok(!("success" in e), JSON.stringify(e));
    assert.ok(!/Success|Miss|right|wrong|correct/i.test(JSON.stringify(e)), JSON.stringify(e));
  }
  const html = Log.merge([], v2(s), lessons, "recent", null, fmt, "lessons").map((x) => x.html).join("");
  assert.ok(html.includes("Practiced: " + titleOf("reading-a-stream") + " (2 answered)"));
});

test("merge: Labs and Lesson rows mix newest first, undated legacy rows last; All/Labs/Lessons filters; default All", () => {
  const s = without(seeded(), "reading-a-stream");
  Shelf.markDone(s, "reading-a-stream", "2026-11-04T21:00:00.000Z");
  const labs = [{ ts: "2026-11-05T20:00:00.000Z", html: "<LAB2>" }, { ts: "2026-11-04T20:00:00.000Z", html: "<LAB1>" }];
  const all = Log.merge(labs, v2(s), lessons, "recent", null, fmt, "all").map((x) => x.html);
  assert.equal(all.length, 2 + 1 + SEEDED - 1);
  assert.equal(all[0], "<LAB2>");
  assert.ok(all[1].includes("Read: ") && all[2] === "<LAB1>");
  assert.ok(all.slice(3).every((h) => h.includes("Completed earlier")));
  assert.deepEqual(Log.merge(labs, v2(s), lessons, "recent", null, fmt, "labs").map((x) => x.html), ["<LAB2>", "<LAB1>"]);
  const onlyLessons = Log.merge(labs, v2(s), lessons, "recent", null, fmt, "lessons").map((x) => x.html);
  assert.equal(onlyLessons.length, 1 + SEEDED - 1);
  assert.ok(!onlyLessons.includes("<LAB1>"));
  assert.deepEqual(Log.merge(labs, v2(s), lessons, "recent", null, fmt).map((x) => x.html), all); // default = all
  assert.match(Log.filterHtml("all"), /aria-pressed="true"[^>]*>All</);
  assert.ok(Log.filterHtml("lessons").includes('role="group"'));
});

test("recent keeps 30 rows; 'since last check' leaves out undated legacy rows; open parks include set-aside lessons only", () => {
  const s = seeded();
  for (let i = 0; i < 40; i++) Shelf.practiced(s, "reading-a-stream", i, `2026-12-${String(1 + (i % 28)).padStart(2, "0")}T10:00:00.000Z`);
  assert.equal(Log.merge([], v2(s), lessons, "recent", null, fmt, "all").length, 30);
  const since = Log.merge([], v2(s), lessons, "since", "2026-12-20T00:00:00.000Z", fmt, "all");
  assert.ok(since.length > 0 && since.every((x) => !x.html.includes("Completed earlier")));
  const d = v2(s);
  d.events.push({ hook: "les.one-offer-focus.park", source: "learning", track: "lesson", lesson: "one-offer-focus", ts: "2026-12-06T00:00:00.000Z" });
  const parks = Log.merge([], d, lessons, "parks", null, fmt, "all");
  assert.equal(parks.length, 1);
  assert.ok(parks[0].html.includes("Set aside for later: " + titleOf("one-offer-focus")));
});

test("titles fall back to plain words when the lessons file cannot load; text is escaped", () => {
  const d = v2(seeded());
  const rows = Log.lessonRows(d, null);
  assert.ok(rows.some((r) => r.text === "Completed earlier: Root zone leave it"));
  const html = Log.rowHtml({ ts: null, text: "Read: <img src=x onerror=1>", lesson: "x", kind: "read" }, fmt);
  assert.ok(!html.includes("<img") && html.includes("&lt;img"));
});

test("shelf events carry track + topic; hooks keep the locked names; atoms and labs stay empty; nothing goes to v1 or events.v1", () => {
  const s = without(seeded(), "water-bar-spacing");
  Shelf.markDone(s, "water-bar-spacing", NOW);
  Shelf.setCheck(s, "water-bar-spacing", lessons.find((l) => l.id === "water-bar-spacing").fieldChecks[0].id, true, NOW);
  Shelf.practiced(s, "water-bar-spacing", 1, NOW);
  const d = v2(s);
  assert.deepEqual(d.events.map((e) => e.hook), ["les.water-bar-spacing.done", "les.water-bar-spacing.check.done", "les.water-bar-spacing.quiz.q1"]);
  for (const e of d.events) { assert.equal(e.track, "lesson"); assert.equal(e.topic, "trail.edge_drainage"); assert.equal(e.source, "learning"); assert.ok(!("bucket" in e)); }
  assert.deepEqual(d.atoms, {});
  assert.deepEqual(d.labs, {});
  assert.equal(s.getItem(V1), labsRaw);
  assert.equal(s.getItem(EVENTS), evRaw);
  assert.ok(s.writes.every((k) => k === V2));
  for (const id of Store.SEED_LESSON_IDS.concat(["reading-a-stream"])) assert.ok(Shelf.TOPICS[id], id);
});

function boot() {
  const storage = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  const el = { innerHTML: "", querySelector: () => ({ focus() {} }), querySelectorAll: () => [] };
  const ctx = { localStorage: storage, sessionStorage: { getItem: () => null, setItem() {} }, console: { debug() {}, log() {} }, document: { getElementById: (id) => id === "app" ? el : null, querySelector: () => null }, scrollTo() {}, confirm: () => false, setTimeout, clearTimeout };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["lessons.js", "store-v2.js", "app.js", "lessons-shelf.js", "lesson-log.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  return { storage, el, ctx };
}
const text = (h) => h.replace(/<[^>]+>/g, " ");

test("browser smoke (node vm): the real progressLog shows Lab and Lesson rows together; v1 and events.v1 byte-identical after rendering and after lesson actions", () => {
  const { storage, el, ctx } = boot();
  ctx.StewardsShelf._setData(lessons);
  { const d = JSON.parse(storage.getItem(V2)); delete d.lessons["reading-a-stream"]; storage.map.set(V2, JSON.stringify(d)); }
  const v1 = storage.getItem(V1), ev = storage.getItem(EVENTS);
  assert.equal(ctx.StewardsLessonLog.needsData(), false);
  ctx.progressLog();
  assert.ok(el.innerHTML.includes("Progress log") && el.innerHTML.includes('aria-label="Show Labs, Lessons, or both"'));
  assert.match(el.innerHTML, /aria-pressed="true"[^>]*>All</);
  assert.equal((el.innerHTML.match(/Completed earlier: /g) || []).length, 8);
  assert.ok(el.innerHTML.includes("Lab · ") && el.innerHTML.includes("Lesson"));
  assert.ok(el.innerHTML.includes("m01.observe.mastery")); // Lab row unchanged
  assert.ok(!SCORE.test(text(el.innerHTML.slice(el.innerHTML.indexOf("Completed earlier")))));
  ctx.progressLog("parks"); ctx.progressLog("since");
  assert.equal(storage.getItem(V1), v1);
  assert.equal(storage.getItem(EVENTS), ev);
  ctx.StewardsShelf.done("reading-a-stream");
  ctx.progressLog();
  assert.ok(el.innerHTML.includes("Read: " + titleOf("reading-a-stream")));
  ctx.StewardsLessonLog.setTrack("labs");
  assert.ok(el.innerHTML.includes("m01.observe.mastery") && !el.innerHTML.includes("Completed earlier"));
  ctx.StewardsLessonLog.setTrack("lessons");
  assert.ok(!el.innerHTML.includes("m01.observe.mastery") && el.innerHTML.includes("Completed earlier"));
  ctx.StewardsLessonLog.setTrack("all");
  assert.equal(storage.getItem(V1), v1);
  assert.equal(storage.getItem(EVENTS), ev);
  assert.ok(storage.writes.every((k) => k !== EVENTS));
});

test("independence both ways (vm): a Lab hook never touches v2; lesson actions never touch Lab atoms or v1", () => {
  const { storage, ctx } = boot();
  ctx.StewardsShelf._setData(lessons);
  const v2Before = storage.getItem(V2);
  ctx.hook("m01.observe.mastery", "observe.name3", "Success", "learning");
  assert.equal(storage.getItem(V2), v2Before); // Lab event wrote events.v1 only
  assert.ok(JSON.parse(storage.getItem(EVENTS)).length > 2);
  const evAfterLab = storage.getItem(EVENTS), v1AfterLab = storage.getItem(V1);
  ctx.StewardsShelf.done("reading-a-stream");
  Shelf.practiced(storage, "reading-a-stream", 1);
  assert.equal(storage.getItem(EVENTS), evAfterLab);
  assert.equal(storage.getItem(V1), v1AfterLab);
  assert.deepEqual(JSON.parse(storage.getItem(V2)).atoms, {});
});

test("needsData asks once for titles when v2 has lessons; if the file cannot load, the log still renders (humanized titles)", () => {
  const { storage, el, ctx } = boot();
  assert.equal(ctx.StewardsLessonLog.needsData(), true);
  let loaded = 0;
  ctx.StewardsShelf.ensure = (cb) => { loaded++; cb(null); };
  ctx.StewardsLessonLog.load(() => ctx.progressLog());
  assert.equal(loaded, 1);
  assert.equal(ctx.StewardsLessonLog.needsData(), false);
  assert.ok(el.innerHTML.includes("Completed earlier: Root zone leave it"));
  assert.ok(el.innerHTML.includes("m01.observe.mastery"));
});

test("Labs-only device (no v2): the log is the Labs log, plus the filter and no lesson rows", () => {
  const storage = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  const el = { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] };
  const ctx = { localStorage: storage, console: { debug() {}, log() {} }, document: { getElementById: () => el, querySelector: () => null }, scrollTo() {}, confirm: () => false };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["lessons.js", "app.js", "lessons-shelf.js", "lesson-log.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  assert.equal(ctx.StewardsLessonLog.needsData(), false);
  ctx.progressLog();
  assert.ok(el.innerHTML.includes("m01.observe.mastery") && !el.innerHTML.includes("Completed earlier"));
});

test("wiring and display-only guard: lesson-log.js never writes storage; app.js change is small; CI checks the new file", () => {
  const src = fs.readFileSync(path.join(root, "lesson-log.js"), "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!/setItem|removeItem|\.clear\(|stewardsPath\.v1|stewardsPath\.events\.v1|EVKEY|\bKEY\b|bucket|mastery\(|\.atoms/.test(src));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.indexOf('<script src="lessons-shelf.js"></script>') < html.indexOf('<script src="lesson-log.js"></script>'));
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(app.includes("StewardsLessonLog") && !/StewardsLessonLog[^\n]*(setItem|save\()/.test(app));
  assert.ok(fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8").includes("node --check lesson-log.js"));
  assert.ok(fs.readFileSync(path.join(root, ".github/workflows/store-v2-tests.yml"), "utf8").includes("lesson-log.js"));
});
