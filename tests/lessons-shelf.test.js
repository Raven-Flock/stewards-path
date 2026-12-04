// node --test tests/*.test.js — no dependencies. Step 5: Short Lessons shelf (look: Visual Polish v0.1; stack: Game Fixer).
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
const HEAD = `<h1>Stewards Path</h1><h2>Calm lessons for noticing and caring for a place — outside or from a window.</h2>`;
const LABS = `<div class="card"><div class="kind">M01</div><h1>Notice the place</h1></div>`;
const FOOT = `<p class="kind"><a href="#">Progress log</a> · <a href="#">Start fresh on this device</a></p>`;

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

test("shelf is one card of 9 full-width rows in source order, with no category, level, duration, pills or scores", () => {
  const html = Shelf.shelfHtml(lessons, v2(seeded()));
  assert.equal(html.split("<button type=\"button\" class=\"sp-row\"").length - 1, 9);
  assert.equal(html.split("class=\"card").length - 1, 1);
  for (const l of lessons) assert.ok(html.includes(l.title));
  assert.ok(html.includes("No lab needed"));
  assert.ok(html.includes("sp-note") && html.includes("Lessons are saved separately from Labs. Starting Labs fresh keeps them."));
  assert.ok(!/beginner|intermediate/i.test(html));
  assert.ok(!/\d+ min/.test(html));
  assert.ok(!/kind/.test(html));
  assert.ok(!/score|%|streak|overdue|due|missed|behind|hurry|Not yet/i.test(html));
  assert.equal((html.match(/class="sp-mark"/g) || []).length, 9);
  assert.ok(html.includes("Completed earlier"));
  assert.ok(!html.includes("COMPLETED EARLIER"));
  assert.ok(html.includes("sp-mark") && html.includes("<svg") && !html.includes("✅"));
});

test("a lesson opens and reads with no Labs data at all, and shows no score", () => {
  const s = new FakeStorage();
  Store.migrate(s, NOW);
  for (const l of lessons) {
    const html = Shelf.lessonHtml(l, v2(s));
    assert.ok(html.includes("<h1"));
    assert.ok(html.includes("Mark as done"));
    assert.ok(html.includes("Practice · nothing is scored") || Shelf.practiceOf(l).length === 0);
    assert.ok(!/\d+\s*\/\s*\d+|score|%/i.test(html.replace(/https?:\/\/[^"]+/g, "").replace("Practice · nothing is scored", "")), l.id);
  }
  assert.equal(s.getItem(V1), null);
  assert.equal(s.getItem(EVENTS), null);
});

test("seeded lesson: sentence-case mark with check icon, no 'Mark as done', and markDone leaves the row alone", () => {
  const s = seeded();
  const l = lessons[0];
  const html = Shelf.lessonHtml(l, v2(s));
  assert.ok(html.includes("Completed earlier"));
  assert.ok(!html.includes("COMPLETED EARLIER"));
  assert.ok(html.includes("<svg") && html.includes("sp-mark"));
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
  assert.deepEqual(after.events, [{ hook: "les.reading-a-stream.done", atom: null, outcome: null, source: "learning", track: "lesson", lesson: "reading-a-stream", topic: "water.stream", ts: NOW }]);
  assert.equal(Shelf.statusOf(after.lessons["reading-a-stream"]), "done");
  const first = s.getItem(V2);
  assert.equal(Shelf.markDone(s, "reading-a-stream", "2027-01-01T00:00:00.000Z"), false);
  assert.equal(s.getItem(V2), first);
  assert.deepEqual([...new Set(s.writes)], [V2]);
  assert.deepEqual(after.atoms, {});
  assert.deepEqual(after.labs, {});
});

test("field checks: stored on the lesson row, never change completion; one display-only check.done event per check, v2 only", () => {
  const s = seeded();
  const l = lessons[0], c = l.fieldChecks[0].id;
  assert.equal(Shelf.setCheck(s, l.id, c, true, NOW), true);
  let row = v2(s).lessons[l.id];
  assert.equal(row.fieldChecks[c], NOW);
  assert.equal(row.source, "legacy");
  assert.equal(row.label, "Completed earlier");
  assert.equal(row.completed, true);
  assert.equal(Shelf.setCheck(s, l.id, c, true, "later"), false);
  assert.equal(Shelf.setCheck(s, l.id, c, false), true);
  row = v2(s).lessons[l.id];
  assert.deepEqual(row.fieldChecks, {});
  const evs = v2(s).events;
  assert.equal(evs.length, 1); // ticked, unticked: still one event, and ticking again adds no second one
  assert.deepEqual(evs[0], { hook: `les.${l.id}.check.done`, atom: `${evs[0].topic}.${c}`, outcome: null, source: "learning", track: "lesson", topic: evs[0].topic, lesson: l.id, ts: NOW, check: c });
  assert.ok(evs[0].topic);
  Shelf.setCheck(s, l.id, c, true, "later2");
  assert.equal(v2(s).events.length, 1);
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
  Shelf.homeHtml(HEAD, LABS, FOOT, "lessons", lessons, Shelf.readV2(s));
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

test("practice uses only choice and true/false questions, with explanations; only a quiz event goes to v2, no score field", () => {
  const all = lessons.flatMap((l) => Shelf.practiceOf(l));
  assert.equal(all.length, 17);
  for (const x of all) assert.ok(["choice", "truefalse"].includes(x.q.kind));
  const src = fs.readFileSync(path.join(root, "lessons-shelf.js"), "utf8");
  assert.ok(!/answer:[^\n]*setItem|quizScore/.test(src));
});

test("tablist: default is Labs; aria-selected and hidden follow the selected tab; no badges or counts", () => {
  const labs = Shelf.homeHtml(HEAD, LABS, FOOT, "labs", lessons, v2(seeded()));
  assert.ok(labs.includes('role="tablist"') && labs.includes('aria-label="Labs or Lessons"'));
  assert.match(labs, /id="sp-tab-labs"[^>]*aria-selected="true"/);
  assert.match(labs, /id="sp-tab-lessons"[^>]*aria-selected="false"/);
  assert.match(labs, /id="sp-tab-labs"[^>]*tabindex="0"/);
  assert.match(labs, /id="sp-tab-lessons"[^>]*tabindex="-1"/);
  assert.ok(labs.includes('id="sp-panel-labs"') && !/id="sp-panel-labs"[^>]*hidden/.test(labs));
  assert.match(labs, /id="sp-panel-lessons"[^>]*hidden/);
  assert.ok(labs.includes(LABS));
  assert.ok(!/\bbadge\b|\bnew\b|\bred\b/i.test(Shelf.switchHtml("labs")));
  const les = Shelf.homeHtml(HEAD, LABS, FOOT, "lessons", lessons, v2(seeded()));
  assert.match(les, /id="sp-tab-lessons"[^>]*aria-selected="true"/);
  assert.match(les, /id="sp-panel-labs"[^>]*hidden/);
  assert.ok(!/id="sp-panel-lessons"[^>]*hidden/.test(les));
  assert.ok(!les.includes("<h1>Short lessons</h1>"));
  assert.ok(FOOT.includes("Start fresh on this device"));
});

test("keyboard: arrow keys, Home and End move between the two tabs (and wrap)", () => {
  assert.equal(Shelf.nextTab("labs", "ArrowRight"), "lessons");
  assert.equal(Shelf.nextTab("lessons", "ArrowLeft"), "labs");
  assert.equal(Shelf.nextTab("labs", "ArrowLeft"), "lessons");
  assert.equal(Shelf.nextTab("lessons", "ArrowRight"), "labs");
  assert.equal(Shelf.nextTab("lessons", "Home"), "labs");
  assert.equal(Shelf.nextTab("labs", "End"), "lessons");
  assert.equal(Shelf.nextTab("labs", "Enter"), "labs");
  assert.equal(Shelf.nextTab("labs", "Tab"), "labs");
});

test("independence and wiring: the shelf never reads Labs progress, never names EVKEY; app.js changes only home() and progressLog(); Start fresh label restored", () => {
  const src = fs.readFileSync(path.join(root, "lessons-shelf.js"), "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!/stewardsPath\.v1|stewardsPath\.events\.v1|EVKEY|MODULES|\bS\.cur\b/.test(src));
  assert.ok(!/migrate\(|seedLegacyLessons\(/.test(src));
  assert.ok(src.includes('"data/lessons/lessons.v1.source.json?v='));
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.indexOf('<script src="app.js"></script>') < html.indexOf('<script src="lessons-shelf.js"></script>'));
  assert.ok(html.includes('id="sp-shelf-css"') && html.includes("180ms ease-out") && html.includes("prefers-reduced-motion"));
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(app.includes("StewardsShelf.home("));
  assert.ok(app.includes("Start fresh on this device"));
  assert.ok(!app.includes("Start Labs fresh"));
  assert.ok(app.includes("Short lessons are kept."));
  assert.ok(!app.includes("StewardsShelf.open"));
  const pages = fs.readFileSync(path.join(root, ".github/workflows/pages.yml"), "utf8");
  assert.ok(pages.includes("node --check lessons-shelf.js"));
});

test("browser smoke (node vm, not a real browser): app.js + shelf load together without global clashes; Labs default; v1 unchanged by a lesson write", () => {
  const storage = new FakeStorage({ [V1]: labsRaw, [EVENTS]: evRaw });
  const el = { innerHTML: "", querySelector: () => ({ focus() {} }), querySelectorAll: () => [] };
  const ctx = { localStorage: storage, sessionStorage: { getItem: () => null, setItem() {} }, console: { debug() {}, log() {} }, document: { getElementById: (id) => id === "app" ? el : null, querySelector: () => null }, scrollTo() {}, confirm: () => false };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of ["lessons.js", "store-v2.js", "app.js", "lessons-shelf.js"]) vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), ctx, { filename: f });
  assert.ok(el.innerHTML.includes("Stewards Path"));
  assert.ok(el.innerHTML.includes('role="tablist"'));
  assert.match(el.innerHTML, /id="sp-tab-labs"[^>]*aria-selected="true"/);
  assert.ok(el.innerHTML.includes("Notice the place"));
  assert.ok(el.innerHTML.includes("Start fresh on this device"));
  assert.ok(!el.innerHTML.includes("Start Labs fresh"));
  const v1AfterLabsLoad = storage.getItem(V1), evAfterLabsLoad = storage.getItem(EVENTS);
  assert.equal(typeof ctx.StewardsShelf.nextTab, "function");
  ctx.StewardsShelf._setData(lessons);
  ctx.StewardsShelf.lesson("reading-a-stream");
  assert.ok(el.innerHTML.includes("Completed earlier"));
  assert.ok(el.innerHTML.includes("sp-mark"));
  ctx.StewardsShelf.done("reading-a-stream");
  assert.equal(storage.getItem(V1), v1AfterLabsLoad);
  assert.equal(storage.getItem(EVENTS), evAfterLabsLoad);
  assert.equal(evAfterLabsLoad, evRaw);
});
