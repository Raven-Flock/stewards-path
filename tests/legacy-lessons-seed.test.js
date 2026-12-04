// node --test tests/*.test.js — no dependencies. Step 4: seed the 9 starter lessons as complete (MERGE-PLAN-v0.6).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Store = require("../store-v2.js");

const root = path.join(__dirname, "..");
const { V1, EVENTS, V2 } = Store.KEYS;
const seedPath = path.join(root, "data/lessons/lessons.v1.source.json");
const seedFile = JSON.parse(fs.readFileSync(seedPath, "utf8"));
const NOW = "2026-12-04T02:50:00.000Z";

class FakeStorage {
  constructor(seedMap = {}) { this.map = new Map(Object.entries(seedMap)); this.writes = []; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(["set", k]); this.map.set(k, String(v)); }
  removeItem(k) { this.writes.push(["remove", k]); this.map.delete(k); }
}

const labsRaw = JSON.stringify({ M01: { done: { L1: true }, notes: {}, ak: {}, akAsked: {}, park: {}, pos: null } });
const evRaw = JSON.stringify([{ hook: "m01.observe.mastery", atom: "observe.name3", outcome: "Success", source: "learning", ts: "2026-11-04T20:00:00.000Z" }]);

function withV2() {
  const s = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  assert.equal(Store.migrate(s, NOW).status, "created");
  s.writes.length = 0;
  return s;
}

test("the seed id list is exactly the 9 lessons in the step-1 source file, and that file is unchanged", () => {
  assert.equal(crypto.createHash("sha256").update(fs.readFileSync(seedPath)).digest("hex"), "aacc63f8d4d28b2b3557ba4436c8c108eee51ac28f8c470dc35062bbc7611e66");
  assert.deepEqual(Store.SEED_LESSON_IDS, seedFile.map((l) => l.id));
  assert.equal(Store.SEED_LESSON_IDS.length, 9);
});

test("seed marks all 9 complete: source legacy, label 'Completed earlier', no scores, no Lab or atom data", () => {
  const s = withV2();
  const r = Store.seedLegacyLessons(s, NOW);
  assert.equal(r.status, "seeded");
  assert.deepEqual(r.added, Store.SEED_LESSON_IDS);
  assert.deepEqual(r.skipped, []);
  const v2 = JSON.parse(s.getItem(V2));
  assert.equal(Object.keys(v2.lessons).length, 9);
  for (const id of Store.SEED_LESSON_IDS) {
    const row = v2.lessons[id];
    assert.deepEqual(row, { completed: true, source: "legacy", label: "Completed earlier", seededAt: NOW });
    assert.equal("quizScore" in row, false);
    assert.equal("completedAt" in row, false);
  }
  assert.deepEqual(v2.atoms, {});
  assert.deepEqual(v2.labs, {});
  assert.equal(s.getItem(V1), labsRaw);
  assert.equal(s.getItem(EVENTS), evRaw);
  assert.deepEqual(s.writes, [["set", V2]]);
  assert.deepEqual(v2.legacy.raw, { labsV1: labsRaw, eventsV1: evRaw });
});

test("running it twice changes nothing", () => {
  const s = withV2();
  assert.equal(Store.seedLegacyLessons(s, NOW).status, "seeded");
  const first = s.getItem(V2);
  s.writes.length = 0;
  const r = Store.seedLegacyLessons(s, "2027-01-01T00:00:00.000Z");
  assert.equal(r.status, "unchanged");
  assert.deepEqual(r.added, []);
  assert.deepEqual(r.skipped, Store.SEED_LESSON_IDS);
  assert.equal(s.getItem(V2), first);
  assert.deepEqual(s.writes, []);
});

test("never overwrites an existing v2 lesson row, even if it looks incomplete", () => {
  const s = withV2();
  const v2 = JSON.parse(s.getItem(V2));
  v2.lessons["trail-edge-drainage"] = { completed: false, notes: "keep this", quizScore: { correct: 1, total: 3, at: "2026-10-01T00:00:00.000Z" } };
  s.setItem(V2, JSON.stringify(v2));
  s.writes.length = 0;
  const r = Store.seedLegacyLessons(s, NOW);
  assert.equal(r.status, "seeded");
  assert.ok(!r.added.includes("trail-edge-drainage"));
  assert.ok(r.skipped.includes("trail-edge-drainage"));
  assert.equal(r.added.length, 8);
  const after = JSON.parse(s.getItem(V2));
  assert.deepEqual(after.lessons["trail-edge-drainage"], v2.lessons["trail-edge-drainage"]);
  assert.deepEqual(after.lessons["one-offer-focus"], { completed: true, source: "legacy", label: "Completed earlier", seededAt: NOW });
});

test("no v2, or an unreadable v2, writes nothing", () => {
  const none = new FakeStorage({ [V1]: labsRaw });
  assert.equal(Store.seedLegacyLessons(none, NOW).status, "no-v2");
  assert.equal(none.getItem(V2), null);
  const broken = new FakeStorage({ [V2]: "garbage" });
  assert.equal(Store.seedLegacyLessons(broken, NOW).status, "no-v2");
  assert.equal(broken.getItem(V2), "garbage");
  assert.equal(Store.seedLegacyLessons(null, NOW).status, "error");
});

test("storage failures restore the previous v2 string and leave Labs keys alone", () => {
  const s = withV2();
  const prev = s.getItem(V2);
  const realSet = s.setItem.bind(s);
  s.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(Store.seedLegacyLessons(s, NOW).status, "error");
  assert.equal(s.getItem(V2), prev);
  s.setItem = (k, v) => realSet(k, v.includes("Completed earlier") ? v.replace("Completed earlier", "CHANGED") : v);
  assert.equal(Store.seedLegacyLessons(s, NOW).status, "error");
  assert.equal(s.getItem(V2), prev);
  assert.equal(s.getItem(V1), labsRaw);
  assert.equal(s.getItem(EVENTS), evRaw);
});

test("wired after migrate in app.js; the label is not hard-coded in the Labs files (only the lessons shelf shows it); migrate itself still leaves lessons empty", () => {
  const s = withV2();
  assert.deepEqual(JSON.parse(s.getItem(V2)).lessons, {}); // seed is a separate call, not inside migrate
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const lessons = fs.readFileSync(path.join(root, "lessons.js"), "utf8");
  const style = fs.readFileSync(path.join(root, "style.css"), "utf8");
  assert.ok(app.includes("seedLegacyLessons"));
  for (const src of [html, app, lessons, style]) assert.ok(!src.includes("Completed earlier"));
  const pages = fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");
  assert.ok(pages.includes("actions/deploy-pages@v4"));
});
