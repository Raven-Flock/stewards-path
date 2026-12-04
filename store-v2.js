// Stewards Path — versioned store v2 (steps 2 and 4 of the merge plan; MERGE-PLAN-v0.6).
// Creates `stewardsPath.v2` once and copies the two existing Labs keys into `v2.legacy`.
// Read-only toward the old keys: this file never writes, rewrites or deletes
// `stewardsPath.v1` or `stewardsPath.events.v1`. Labs keeps using those keys as before.
// Step 4: seedLegacyLessons() marks the 9 seed lesson ids complete in v2.lessons
// (source "legacy", label "Completed earlier", no scores). Idempotent; never overwrites
// an existing lessons row; writes no Lab or atom data. The app calls it after migrate;
// the Labs UI does not read v2.lessons, so nothing on screen changes.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.StewardsStoreV2 = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var V1_KEY = "stewardsPath.v1";
  var EVENTS_KEY = "stewardsPath.events.v1";
  var V2_KEY = "stewardsPath.v2";
  var SCHEMA = 2;

  function readRaw(storage, key) {
    var v = storage.getItem(key);
    return v === undefined ? null : v;
  }

  // Returns { raw, value, ok }: raw is the exact stored string (or null); value is the parsed copy
  // (or null when missing/unparseable/wrong shape); ok is false only when a stored value was unusable.
  function capture(storage, key, wantArray) {
    var raw = readRaw(storage, key);
    if (raw === null) return { raw: null, value: null, ok: true };
    try {
      var value = JSON.parse(raw);
      var shapeOk = wantArray ? Array.isArray(value) : value !== null && typeof value === "object" && !Array.isArray(value);
      return shapeOk ? { raw: raw, value: value, ok: true } : { raw: raw, value: null, ok: false };
    } catch (e) {
      return { raw: raw, value: null, ok: false };
    }
  }

  function deepEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function isV2(value) {
    return !!value && typeof value === "object" && value.schema === SCHEMA && !!value.legacy && typeof value.legacy === "object";
  }

  // The 9 starter lessons from data/lessons/lessons.v1.source.json (sha256 aacc63f8…; tests check the file).
  var SEED_LESSON_IDS = [
    "trail-edge-drainage",
    "water-bar-spacing",
    "fence-posts-that-last",
    "reading-a-stream",
    "root-zone-leave-it",
    "short-span-you-can-explain",
    "solar-battery-remote",
    "one-offer-focus",
    "first-useful-script",
  ];
  var SEED_LABEL = "Completed earlier";

  function seedRow(nowIso) {
    return { completed: true, source: "legacy", label: SEED_LABEL, seededAt: nowIso };
  }

  function applySeed(v2, nowIso, ids) {
    ids = ids || SEED_LESSON_IDS;
    if (!v2.lessons || typeof v2.lessons !== "object" || Array.isArray(v2.lessons)) v2.lessons = {};
    var added = [], skipped = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (Object.prototype.hasOwnProperty.call(v2.lessons, id)) skipped.push(id);
      else { v2.lessons[id] = seedRow(nowIso); added.push(id); }
    }
    return { added: added, skipped: skipped };
  }

  // Idempotent. Returns { status, added, skipped }: "seeded" | "unchanged" | "no-v2" | "error". Never throws.
  // Writes only the v2 key, and only when at least one new row is added. On failure, restores the previous v2 string.
  function seedLegacyLessons(storage, nowIso, ids) {
    var prevRaw = null, wrote = false;
    try {
      prevRaw = readRaw(storage, V2_KEY);
      var parsed = null;
      try { parsed = JSON.parse(prevRaw); } catch (e) { parsed = null; }
      if (!isV2(parsed)) return { status: "no-v2", added: [], skipped: [] };
      var next = JSON.parse(JSON.stringify(parsed));
      var r = applySeed(next, nowIso || new Date().toISOString(), ids);
      if (r.added.length === 0) return { status: "unchanged", added: [], skipped: r.skipped };
      var nextRaw = JSON.stringify(next);
      storage.setItem(V2_KEY, nextRaw); wrote = true;
      if (readRaw(storage, V2_KEY) !== nextRaw) throw new Error("read-back differs");
      return { status: "seeded", added: r.added, skipped: r.skipped };
    } catch (e) {
      if (wrote && prevRaw !== null) { try { storage.setItem(V2_KEY, prevRaw); } catch (e2) { /* ignore */ } }
      return { status: "error", added: [], skipped: [] };
    }
  }

  // Idempotent. Returns { status }: "created" | "exists" | "error". Never throws.
  function migrate(storage, nowIso) {
    try {
      var existing = readRaw(storage, V2_KEY);
      if (existing !== null) {
        var parsed = null;
        try { parsed = JSON.parse(existing); } catch (e) { parsed = null; }
        // Present and valid: nothing to do. Present but unreadable: leave it alone, keep using the old stores.
        return { status: isV2(parsed) ? "exists" : "error" };
      }
      var labs = capture(storage, V1_KEY, false);
      var events = capture(storage, EVENTS_KEY, true);
      var v2 = {
        schema: SCHEMA,
        createdAt: nowIso || new Date().toISOString(),
        // Skeleton only; later steps fill these. atoms[].bucket is never written in this step.
        atoms: {},
        lessons: {},
        labs: {},
        imported: [],
        legacy: {
          capturedAt: nowIso || new Date().toISOString(),
          note: "Copy of the Labs keys as they were when this store was first created. The originals are untouched.",
          labsV1: labs.value,
          eventsV1: events.value,
          // Exact stored strings, kept so nothing is lost even if a value could not be parsed.
          raw: { labsV1: labs.raw, eventsV1: events.raw },
          unreadable: { labsV1: !labs.ok, eventsV1: !events.ok },
        },
      };
      storage.setItem(V2_KEY, JSON.stringify(v2));
      // Read back and compare before trusting the copy; on any mismatch remove only the key we just wrote.
      var back = JSON.parse(readRaw(storage, V2_KEY));
      var same =
        isV2(back) &&
        back.legacy.raw.labsV1 === labs.raw &&
        back.legacy.raw.eventsV1 === events.raw &&
        deepEqual(back.legacy.labsV1, labs.value) &&
        deepEqual(back.legacy.eventsV1, events.value);
      if (!same) {
        try { storage.removeItem(V2_KEY); } catch (e) { /* ignore */ }
        return { status: "error" };
      }
      return { status: "created" };
    } catch (e) {
      return { status: "error" };
    }
  }

  // Pure helper for a later "export a backup" screen: the exact old strings, nothing else. No UI here.
  function exportBackup(storage, nowIso) {
    return {
      app: "Stewards Path",
      kind: "stewardsPath.backup.v1",
      exportedAt: nowIso || new Date().toISOString(),
      keys: { "stewardsPath.v1": readRaw(storage, V1_KEY), "stewardsPath.events.v1": readRaw(storage, EVENTS_KEY) },
    };
  }

  return { migrate: migrate, seedLegacyLessons: seedLegacyLessons, exportBackup: exportBackup, KEYS: { V1: V1_KEY, EVENTS: EVENTS_KEY, V2: V2_KEY }, SCHEMA: SCHEMA, SEED_LESSON_IDS: SEED_LESSON_IDS, SEED_LABEL: SEED_LABEL };
});
