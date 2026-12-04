// node --test tests/*.test.js — no dependencies. Fixture is synthetic: the old app's Export backup shape
// (read from dust2ash7/stewards-path settings.tsx @ 7ffea15) filled from the 9 seed lessons. No real user data.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Store = require("../store-v2.js");
const Imp = require("../lessons-import.js");

const root = path.join(__dirname, "..");
const { V1, EVENTS, V2 } = Store.KEYS;
const seedPath = path.join(root, "data/lessons/lessons.v1.source.json");
const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
const seedIds = seed.map((l) => l.id);
const fixtureText = fs.readFileSync(path.join(__dirname, "fixtures/lessons-backup.sample.json"), "utf8");
const fixture = JSON.parse(fixtureText);
const NOW = "2026-12-04T12:00:00.000Z";

class FakeStorage {
  constructor(seedMap = {}) { this.map = new Map(Object.entries(seedMap)); this.writes = []; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(k); this.map.set(k, String(v)); }
  removeItem(k) { this.writes.push(k); this.map.delete(k); }
}
const labsRaw = JSON.stringify({ M01: { done: { L1: true }, notes: {}, ak: {}, akAsked: {}, park: {}, pos: null } });
const evRaw = JSON.stringify([{ hook: "m01.observe.mastery", atom: "observe.name3", outcome: "Success", source: "learning", ts: "2026-11-04T20:00:00.000Z" }]);
function withV2() {
  const s = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  assert.equal(Store.migrate(s, NOW).status, "created");
  s.writes.length = 0;
  return s;
}
const run = (s, text, write) => Imp.applyImport(s, text, { write, nowIso: NOW, seedIds });
const v2Of = (s) => JSON.parse(s.getItem(V2));

test("seed file is the verbatim step-1 copy: 9 lessons, 28 quiz questions, 36 field checks", () => {
  assert.equal(crypto.createHash("sha256").update(fs.readFileSync(seedPath)).digest("hex"), "aacc63f8d4d28b2b3557ba4436c8c108eee51ac28f8c470dc35062bbc7611e66");
  assert.equal(seed.length, 9);
  assert.equal(seed.reduce((n, l) => n + (l.quiz || []).length, 0), 28);
  assert.equal(seed.reduce((n, l) => n + (l.fieldChecks || []).length, 0), 36);
});

test("fixture matches the old export shape and uses real seed lesson ids", () => {
  assert.equal(fixture.app, "Steward's Path");
  assert.deepEqual(Object.keys(fixture).sort(), ["app", "exportedAt", "importedLessons", "lastLessonId", "progress"]);
  for (const id of seedIds) assert.ok(id in fixture.progress);
  assert.equal(Imp.parseBackup(fixtureText).ok, true);
});

test("dry run is the default: reports counts, writes nothing", () => {
  const s = withV2();
  const before = s.getItem(V2);
  const r = run(s, fixtureText, undefined);
  assert.equal(r.status, "dry-run");
  assert.equal(r.check.ok, true);
  assert.equal(s.getItem(V2), before);
  assert.deepEqual(s.writes, []);
  assert.equal(r.counts.before.progressRows, 0);
  assert.equal(r.counts.incoming.progressRows, 10);
  assert.equal(r.counts.incoming.fieldChecks, 28);
  assert.equal(r.counts.after.progressRows, 10);
  assert.equal(r.counts.after.fieldChecks, 28);
  assert.equal(r.counts.after.quizScores, 7);
  assert.equal(r.counts.after.legacyChecks, 7);
  assert.equal(r.counts.after.imported, 2);
  assert.equal(r.counts.after.rejected, 1);
  assert.deepEqual(r.report.overridesSeed, [seedIds[0]]);
});

test("write: counts before/after line up, rows survive exactly, original strings and Labs keys untouched", () => {
  const s = withV2();
  const r = run(s, fixtureText, true);
  assert.equal(r.status, "written");
  const v2 = v2Of(s);
  for (const id of Object.keys(fixture.progress)) assert.deepEqual(v2.lessons[id], fixture.progress[id]);
  assert.deepEqual(v2.imported.map((l) => l.id), ["fire-wise-yard-edge", seedIds[0]]);
  assert.deepEqual(v2.imported[1], fixture.importedLessons[1]);
  assert.equal(v2.legacy.rejected.length, 1);
  assert.deepEqual(v2.legacy.rejected[0].item, fixture.importedLessons[2]);
  assert.equal(v2.legacy.lessonsBackups[0].raw, fixtureText);
  assert.equal(v2.lessonsMeta.lastLessonId, fixture.lastLessonId);
  assert.equal(s.getItem(V1), labsRaw);
  assert.equal(s.getItem(EVENTS), evRaw);
  assert.deepEqual([...new Set(s.writes)], [V2]);
  assert.deepEqual(v2.legacy.raw, { labsV1: labsRaw, eventsV1: evRaw }); // step-2 legacy copy still intact
});

test("legacy quiz scores become plain 'earlier check' rows: source legacy, no atom, no bucket data", () => {
  const s = withV2();
  run(s, fixtureText, true);
  const v2 = v2Of(s);
  const rows = v2.events.filter((e) => e.source === "legacy");
  assert.equal(rows.length, 7);
  for (const e of rows) {
    assert.match(e.hook, /^les\.[a-z0-9-]+\.legacy_check$/);
    assert.equal(e.atom, null);
    assert.equal(e.outcome, null);
    assert.equal(e.label, "Earlier check");
    assert.deepEqual(Object.keys(e).sort(), ["atom", "hook", "label", "lesson", "outcome", "source", "track", "ts"]);
  }
  assert.equal(rows[0].ts, fixture.progress[seedIds[0]].quizScore.at);
  assert.deepEqual(v2.atoms, {}); // no atoms, buckets or candidates created
});

test("round trip: export from v2 equals the original backup (progress, last lesson, imported lessons)", () => {
  const s = withV2();
  run(s, fixtureText, true);
  const out = Imp.exportLessonsBackup(v2Of(s), fixture.exportedAt);
  assert.deepEqual(out, fixture);
  // and it feeds a second import as a no-op
  const again = run(s, JSON.stringify(out), true);
  assert.equal(again.report.addedProgress, 0);
  assert.equal(again.report.identicalProgress, 10);
});

test("idempotent: importing the same file twice changes nothing the second time", () => {
  const s = withV2();
  run(s, fixtureText, true);
  const first = s.getItem(V2);
  const r = run(s, fixtureText, true);
  assert.equal(r.status, "written");
  assert.equal(s.getItem(V2), first);
  assert.deepEqual([r.report.addedProgress, r.report.addedLessons, r.report.addedLegacyChecks, r.report.rejected, r.report.newConflicts], [0, 0, 0, 0, 0]);
});

test("never replaces: a different second backup is kept aside as conflicts, existing data stays", () => {
  const s = withV2();
  run(s, fixtureText, true);
  const other = JSON.parse(fixtureText);
  other.progress[seedIds[0]].notes = "A different note";
  other.progress[seedIds[1]].completed = false;
  other.importedLessons[0].title = "A different title";
  other.lastLessonId = seedIds[2];
  const r = run(s, JSON.stringify(other), true);
  assert.equal(r.status, "written");
  const v2 = v2Of(s);
  assert.equal(v2.lessons[seedIds[0]].notes, fixture.progress[seedIds[0]].notes);
  assert.equal(v2.lessons[seedIds[1]].completed, fixture.progress[seedIds[1]].completed);
  assert.equal(v2.imported[0].title, fixture.importedLessons[0].title);
  assert.equal(v2.lessonsMeta.lastLessonId, fixture.lastLessonId);
  const kinds = v2.legacy.lessonImportConflicts.map((c) => c.kind).sort();
  assert.deepEqual(kinds, ["lastLessonId", "lesson", "progress", "progress"]);
  assert.equal(v2.legacy.lessonsBackups.length, 2);
  assert.equal(r.counts.after.progressRows, 10);
});

test("a progress row for an id nobody knows is still kept and reported", () => {
  const s = withV2();
  const f = JSON.parse(fixtureText);
  f.progress["lesson-from-elsewhere"] = { completed: true, completedAt: "2026-11-01T00:00:00.000Z", lastViewed: null, quizScore: null, notes: "kept", bookmarked: false, fieldChecks: {}, tryNotes: "" };
  const r = run(s, JSON.stringify(f), true);
  assert.deepEqual(r.report.unknownProgressIds, ["lesson-from-elsewhere"]);
  assert.equal(v2Of(s).lessons["lesson-from-elsewhere"].notes, "kept");
});

test("bad input and missing store fail safe without writing", () => {
  const s = withV2();
  for (const bad of ["{nope", "[]", JSON.stringify({ unrelated: true }), JSON.stringify({ progress: [] }), JSON.stringify({ importedLessons: {} })]) {
    assert.equal(run(s, bad, true).status, "bad-backup");
  }
  assert.deepEqual(s.writes, []);
  const none = new FakeStorage({ [V1]: labsRaw });
  assert.equal(run(none, fixtureText, true).status, "no-v2");
  assert.equal(none.getItem(V2), null);
  const broken = new FakeStorage({ [V2]: "garbage" });
  assert.equal(run(broken, fixtureText, true).status, "no-v2");
  assert.equal(broken.getItem(V2), "garbage");
  assert.equal(Imp.applyImport(null, fixtureText, { write: true }).status, "error");
});

test("storage failures: a full or lying store restores the previous v2 string", () => {
  const s = withV2();
  const prev = s.getItem(V2);
  const realSet = s.setItem.bind(s);
  s.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(run(s, fixtureText, true).status, "error");
  assert.equal(s.getItem(V2), prev);
  s.setItem = (k, v) => realSet(k, v.includes("Earlier check") ? v.replace("Earlier check", "CHANGED") : v);
  assert.equal(run(s, fixtureText, true).status, "error");
  assert.equal(s.getItem(V2), prev);
  assert.equal(s.getItem(V1), labsRaw);
});

test("a hand-pasted lesson that fails the coarse check is kept in legacy.rejected, never dropped", () => {
  assert.ok(Imp.lessonProblem({ title: "no id" }));
  assert.equal(Imp.lessonProblem(seed[0]), null);
  for (const l of seed) assert.equal(Imp.lessonProblem(l), null); // every seed lesson passes the coarse check
});

test("not wired: the app and index.html do not load or call the importer, and Labs keys are never named here", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(!html.includes("lessons-import"));
  assert.ok(!/applyImport|StewardsLessonsImport/.test(app));
  const src = fs.readFileSync(path.join(root, "lessons-import.js"), "utf8");
  assert.ok(!/stewardsPath\.v1|stewardsPath\.events\.v1/.test(src.replace(/\/\/.*$/gm, "")));
  assert.ok(!/removeItem/.test(src));
  const pages = fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");
  assert.ok(pages.includes("actions/deploy-pages@v4"));
});
