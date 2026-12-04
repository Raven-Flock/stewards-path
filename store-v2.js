// Stewards Path — versioned store v2, step 2 of the merge plan (MERGE-PLAN-v0.3).
// Creates `stewardsPath.v2` once and copies the two existing Labs keys into `v2.legacy`.
// Read-only toward the old keys: this file never writes, rewrites or deletes
// `stewardsPath.v1` or `stewardsPath.events.v1`. Labs keeps using those keys as before.
// Not included here: no import, no UI, no Lessons data, no buckets, no quiz logic, no events.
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

  return { migrate: migrate, exportBackup: exportBackup, KEYS: { V1: V1_KEY, EVENTS: EVENTS_KEY, V2: V2_KEY }, SCHEMA: SCHEMA };
});
