// Plain node --test, no dependencies. Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const Store = require("../store-v2.js");

const { V1, EVENTS, V2 } = Store.KEYS;
const root = path.join(__dirname, "..");

class FakeStorage {
  constructor(seed = {}) { this.map = new Map(Object.entries(seed)); this.writes = []; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.writes.push(["set", k]); this.map.set(k, String(v)); }
  removeItem(k) { this.writes.push(["remove", k]); this.map.delete(k); }
}

const labsV1 = {
  M01: { done: { L1: true, L2: true }, notes: { L1: { a: "moss on the step", b: "ants", c: "dandelion gone to seed" } }, ak: { "observe.layers": true }, akAsked: { "observe.layers": true }, park: { L3: true }, pos: null },
  M02: { done: {}, notes: {}, ak: {}, akAsked: {}, park: {}, pos: "L1" },
  M03: { done: {}, notes: {}, ak: {}, akAsked: {}, park: {}, pos: null, rhythmSetAt: "2026-11-05T01:00:00.000Z" },
  cur: { mod: "M02", lid: "L1", step: 1, tries: 0 },
  logCheckedAt: "2026-11-06T02:00:00.000Z",
};
const events = [
  { hook: "m01.observe.mastery", atom: "observe.name3", outcome: "Success", source: "learning", ts: "2026-11-04T20:00:00.000Z", mod: "M01", lesson: "L1", adapt_choice: null },
  { hook: "m01.already_know", atom: "observe.layers", outcome: null, source: "learning", already_know_skip: true, ts: "2026-11-04T20:05:00.000Z", mod: "M01", lesson: "L3", adapt_choice: null },
  { hook: "m01.observe.gap", atom: "observe.change", outcome: "Miss", source: "learning", ts: "2026-11-04T20:06:00.000Z", mod: "M01", lesson: "L4", adapt_choice: null, parked: true, learner_note: "kept this one" },
  { hook: "m01.done_today", atom: "observe.change", outcome: null, source: "learning", ts: "2026-11-04T20:07:00.000Z", adapt_choice: "done_today" },
  { hook: "m01.probe.delay", atom: "observe.layers", outcome: "Partial", source: "probe", ts: "2026-11-05T20:07:00.000Z", adapt_choice: null },
];
const seedWith = () => ({ [V1]: JSON.stringify(labsV1), [EVENTS]: JSON.stringify(events) });
const NOW = "2026-12-04T10:00:00.000Z";

test("fresh device: creates an empty v2 skeleton and writes nothing else", () => {
  const s = new FakeStorage();
  assert.deepEqual(Store.migrate(s, NOW), { status: "created" });
  const v2 = JSON.parse(s.getItem(V2));
  assert.equal(v2.schema, 2);
  assert.deepEqual([v2.atoms, v2.lessons, v2.labs, v2.imported], [{}, {}, {}, []]);
  assert.equal(v2.legacy.labsV1, null);
  assert.equal(v2.legacy.eventsV1, null);
  assert.equal(s.getItem(V1), null);
  assert.equal(s.getItem(EVENTS), null);
  assert.deepEqual(s.writes, [["set", V2]]);
});

test("existing v1 data: zero loss, legacy deep-equals the originals, originals byte-identical", () => {
  const seed = seedWith();
  const s = new FakeStorage(seed);
  assert.equal(Store.migrate(s, NOW).status, "created");
  const v2 = JSON.parse(s.getItem(V2));
  assert.deepEqual(v2.legacy.labsV1, labsV1);
  assert.deepEqual(v2.legacy.eventsV1, events);
  assert.equal(v2.legacy.raw.labsV1, seed[V1]);
  assert.equal(v2.legacy.raw.eventsV1, seed[EVENTS]);
  assert.equal(s.getItem(V1), seed[V1]);
  assert.equal(s.getItem(EVENTS), seed[EVENTS]);
  assert.deepEqual(v2.legacy.unreadable, { labsV1: false, eventsV1: false });
});

test("only the v2 key is ever written; old keys are never set or removed", () => {
  const s = new FakeStorage(seedWith());
  Store.migrate(s, NOW);
  Store.migrate(s, NOW);
  assert.ok(s.writes.length > 0);
  for (const [, key] of s.writes) assert.equal(key, V2);
});

test("events keep their order, including duplicate timestamps and 200 rows", () => {
  const many = Array.from({ length: 200 }, (_, i) => ({ hook: "m01.x", atom: "a" + (i % 7), outcome: i % 3 ? "Success" : "Miss", source: "learning", ts: "2026-11-04T20:00:00.000Z", n: i }));
  const s = new FakeStorage({ [EVENTS]: JSON.stringify(many) });
  Store.migrate(s, NOW);
  const got = JSON.parse(s.getItem(V2)).legacy.eventsV1;
  assert.deepEqual(got.map((e) => e.n), many.map((e) => e.n));
  assert.deepEqual(got, many);
});

test("idempotent: a re-run changes nothing, and later Labs writes never overwrite the legacy copy", () => {
  const s = new FakeStorage(seedWith());
  Store.migrate(s, NOW);
  const first = s.getItem(V2);
  assert.equal(Store.migrate(s, "2027-01-01T00:00:00.000Z").status, "exists");
  assert.equal(s.getItem(V2), first);
  s.setItem(V1, JSON.stringify({ ...labsV1, logCheckedAt: "later" })); // Labs keeps writing its own key
  s.setItem(EVENTS, JSON.stringify([...events, { hook: "later" }]));
  assert.equal(Store.migrate(s, NOW).status, "exists");
  assert.equal(s.getItem(V2), first);
});

test("corrupt v1 and wrong-shape events: still created, raw strings kept, flagged, originals untouched", () => {
  const s = new FakeStorage({ [V1]: "{not json", [EVENTS]: JSON.stringify({ not: "an array" }) });
  assert.equal(Store.migrate(s, NOW).status, "created");
  const v2 = JSON.parse(s.getItem(V2));
  assert.equal(v2.legacy.labsV1, null);
  assert.equal(v2.legacy.eventsV1, null);
  assert.equal(v2.legacy.raw.labsV1, "{not json");
  assert.equal(v2.legacy.raw.eventsV1, JSON.stringify({ not: "an array" }));
  assert.deepEqual(v2.legacy.unreadable, { labsV1: true, eventsV1: true });
  assert.equal(s.getItem(V1), "{not json");
});

test("missing keys: v1 only, events only", () => {
  const a = new FakeStorage({ [V1]: JSON.stringify(labsV1) });
  Store.migrate(a, NOW);
  assert.deepEqual(JSON.parse(a.getItem(V2)).legacy.labsV1, labsV1);
  assert.equal(JSON.parse(a.getItem(V2)).legacy.eventsV1, null);
  const b = new FakeStorage({ [EVENTS]: JSON.stringify(events) });
  Store.migrate(b, NOW);
  assert.deepEqual(JSON.parse(b.getItem(V2)).legacy.eventsV1, events);
  assert.equal(JSON.parse(b.getItem(V2)).legacy.labsV1, null);
});

test("fail safe: an unreadable existing v2 key is left alone", () => {
  const seed = { ...seedWith(), [V2]: "garbage" };
  const s = new FakeStorage(seed);
  assert.equal(Store.migrate(s, NOW).status, "error");
  assert.equal(s.getItem(V2), "garbage");
  assert.equal(s.getItem(V1), seed[V1]);
  assert.deepEqual(s.writes, []);
});

test("fail safe: full storage, throwing reads, and missing storage never throw and leave old keys alone", () => {
  const seed = seedWith();
  const full = new FakeStorage(seed);
  full.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.equal(Store.migrate(full, NOW).status, "error");
  assert.equal(full.getItem(V2), null);
  assert.equal(full.getItem(V1), seed[V1]);
  const noRead = { getItem() { throw new Error("blocked"); }, setItem() {}, removeItem() {} };
  assert.equal(Store.migrate(noRead, NOW).status, "error");
  assert.equal(Store.migrate(null, NOW).status, "error");
  assert.equal(Store.migrate(undefined, NOW).status, "error");
});

test("fail safe: a copy that does not read back identically is removed (only the v2 key)", () => {
  const seed = seedWith();
  const s = new FakeStorage(seed);
  const realSet = s.setItem.bind(s);
  s.setItem = (k, v) => realSet(k, k === V2 ? v.replace("moss on the step", "CHANGED") : v);
  assert.equal(Store.migrate(s, NOW).status, "error");
  assert.equal(s.getItem(V2), null);
  assert.equal(s.getItem(V1), seed[V1]);
  assert.equal(s.getItem(EVENTS), seed[EVENTS]);
  for (const [, key] of s.writes) assert.equal(key, V2);
});

test("exportBackup returns the exact old strings and does not write", () => {
  const seed = seedWith();
  const s = new FakeStorage(seed);
  const b = Store.exportBackup(s, NOW);
  assert.equal(b.keys[V1], seed[V1]);
  assert.equal(b.keys[EVENTS], seed[EVENTS]);
  assert.deepEqual(s.writes, []);
  assert.equal(Store.exportBackup(new FakeStorage(), NOW).keys[V1], null);
});

test("v2 skeleton carries no buckets, events, quiz data or lesson data in this step", () => {
  const s = new FakeStorage(seedWith());
  Store.migrate(s, NOW);
  const v2 = JSON.parse(s.getItem(V2));
  assert.deepEqual(Object.keys(v2).sort(), ["atoms", "createdAt", "imported", "labs", "legacy", "lessons", "schema"]);
  assert.deepEqual(v2.atoms, {});
});

test("wiring: entry points are unchanged apart from one guarded call and one script tag", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const order = ["lessons.js", "store-v2.js", "app.js"].map((f) => html.indexOf(`<script src="${f}"></script>`));
  assert.ok(order.every((i) => i > -1) && order[0] < order[1] && order[1] < order[2]);
  assert.equal(app.split("StewardsStoreV2").length - 1, 3); // the guard, migrate, and seedLegacyLessons, on one line
  assert.ok(app.includes("StewardsStoreV2.seedLegacyLessons"));
  assert.ok(app.includes('const KEY = "stewardsPath.v1", EVKEY = "stewardsPath.events.v1";'));
  assert.ok(app.indexOf("StewardsStoreV2.migrate") < app.indexOf("let S = load();"));
  assert.ok(app.indexOf("StewardsStoreV2.seedLegacyLessons") < app.indexOf("let S = load();"));
  assert.ok(!app.includes("Completed earlier")); // label lives in the store, not in the UI
  assert.ok(!/stewardsPath\.v2/.test(app));
  assert.ok(!app.includes("data/lessons"));
  const pages = fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");
  assert.ok(pages.includes("actions/deploy-pages@v4") && pages.includes("node --check app.js && node --check lessons.js"));
});

function bootLabs(seed) {
  const storage = new FakeStorage(seed);
  const els = {};
  const ctx = {
    localStorage: storage, console: { debug() {}, log() {}, warn() {}, error() {} },
    document: { getElementById: (id) => (els[id] ||= { innerHTML: "" }), addEventListener() {}, body: {} },
    confirm: () => false, setTimeout, clearTimeout, Date, Math, JSON,
  };
  ctx.window = ctx; ctx.window.scrollTo = () => {};
  vm.createContext(ctx);
  for (const f of ["lessons.js", "store-v2.js", "app.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  return { storage, html: els.app.innerHTML };
}

test("Labs smoke (node vm, not a browser): app boots on existing data, v1 data survives, legacy copy exact", () => {
  const seed = seedWith();
  const { storage, html } = bootLabs(seed);
  assert.ok(html.length > 50);
  const v2 = JSON.parse(storage.getItem(V2));
  assert.equal(v2.legacy.raw.labsV1, seed[V1]);
  assert.equal(v2.legacy.raw.eventsV1, seed[EVENTS]);
  assert.deepEqual(JSON.parse(storage.getItem(EVENTS)), events); // app did not touch the events log on load
  assert.ok(storage.getItem(V1)); // v1 still present
  assert.deepEqual(JSON.parse(storage.getItem(V1)).M01, labsV1.M01);
});

test("Labs smoke (node vm, not a browser): app boots on a fresh device", () => {
  const { storage, html } = bootLabs({});
  assert.ok(html.length > 50);
  assert.equal(JSON.parse(storage.getItem(V2)).legacy.labsV1, null);
});

test("Labs smoke: app still boots if the store module throws", () => {
  const storage = new FakeStorage(seedWith());
  const els = {};
  const ctx = { localStorage: storage, console: { debug() {} }, document: { getElementById: (id) => (els[id] ||= { innerHTML: "" }), addEventListener() {} }, confirm: () => false, Date, Math, JSON };
  ctx.window = ctx; ctx.window.scrollTo = () => {};
  ctx.StewardsStoreV2 = { migrate() { throw new Error("boom"); } };
  vm.createContext(ctx);
  for (const f of ["lessons.js", "app.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  assert.ok(els.app.innerHTML.length > 50);
});
