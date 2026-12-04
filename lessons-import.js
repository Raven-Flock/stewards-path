// Stewards Path — step 3 of the merge plan (MERGE-PLAN-v0.4): library for importing the old Short Lessons
// app's "Export backup" file into `stewardsPath.v2`. Library only: NOT loaded by index.html, no UI, no cutover.
// Labs keeps reading and writing stewardsPath.v1 / stewardsPath.events.v1; this file never touches them.
// Dry-run is the default. Nothing is written unless the caller passes { write: true }.
//
// Backup file shape (read from dust2ash7/stewards-path src/routes/settings.tsx @ 7ffea15):
//   { app: "Steward's Path", exportedAt, progress: { <lessonId>: { completed, completedAt, lastViewed,
//     quizScore: {correct,total,at}|null, notes, bookmarked, fieldChecks: {<checkId>: ISO}, tryNotes } },
//     lastLessonId, importedLessons: [ lesson, ... ] }
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.StewardsLessonsImport = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var V2_KEY = "stewardsPath.v2";
  var ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var LEVELS = ["beginner", "intermediate", "advanced"];

  function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function has(list, item) { return list.some(function (x) { return same(x, item); }); }
  function isV2(v) { return isObj(v) && v.schema === 2 && isObj(v.legacy); }

  // Coarse check on the required lesson fields only. Deliberately lighter than the old app's validator:
  // anything it rejects is kept in legacy.rejected (never dropped), anything it accepts is carried as received.
  function lessonProblem(l) {
    if (!isObj(l)) return "not an object";
    if (typeof l.id !== "string" || !ID_PATTERN.test(l.id)) return "id missing or not a plain slug";
    var texts = ["title", "category", "content"];
    for (var i = 0; i < texts.length; i++) if (typeof l[texts[i]] !== "string" || !l[texts[i]].trim()) return texts[i] + " missing";
    if (LEVELS.indexOf(l.level) < 0) return "level missing";
    if (typeof l.estimatedMinutes !== "number" || !isFinite(l.estimatedMinutes)) return "estimatedMinutes missing";
    if (!Array.isArray(l.keyPoints)) return "keyPoints missing";
    return null;
  }

  function parseBackup(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, errors: ["That is not valid JSON."] }; }
    if (!isObj(data) || (!("progress" in data) && !("importedLessons" in data))) return { ok: false, errors: ["That file has no progress or imported lessons in it."] };
    if (data.progress !== undefined && !isObj(data.progress)) return { ok: false, errors: ["progress is not an object."] };
    if (data.importedLessons !== undefined && !Array.isArray(data.importedLessons)) return { ok: false, errors: ["importedLessons is not a list."] };
    return { ok: true, backup: data };
  }

  function counts(v2) {
    var c = { progressRows: 0, completed: 0, bookmarks: 0, fieldChecks: 0, notesChars: 0, tryNotesChars: 0, quizScores: 0, imported: 0, rejected: 0, conflicts: 0, legacyChecks: 0 };
    var rows = isObj(v2.lessons) ? v2.lessons : {};
    Object.keys(rows).forEach(function (id) {
      var r = rows[id]; c.progressRows++;
      if (r.completed === true) c.completed++;
      if (r.bookmarked === true) c.bookmarks++;
      if (isObj(r.fieldChecks)) c.fieldChecks += Object.keys(r.fieldChecks).length;
      if (typeof r.notes === "string") c.notesChars += r.notes.length;
      if (typeof r.tryNotes === "string") c.tryNotesChars += r.tryNotes.length;
      if (isObj(r.quizScore)) c.quizScores++;
    });
    c.imported = Array.isArray(v2.imported) ? v2.imported.length : 0;
    c.rejected = Array.isArray(v2.legacy.rejected) ? v2.legacy.rejected.length : 0;
    c.conflicts = Array.isArray(v2.legacy.lessonImportConflicts) ? v2.legacy.lessonImportConflicts.length : 0;
    c.legacyChecks = Array.isArray(v2.events) ? v2.events.filter(function (e) { return e.source === "legacy"; }).length : 0;
    return c;
  }

  // Pure merge: never replaces anything already in v2. Identical data is skipped; different data is kept aside as a conflict.
  function merge(v2, backup, rawText, nowIso, seedIds) {
    var next = clone(v2);
    next.lessons = isObj(next.lessons) ? next.lessons : {};
    next.imported = Array.isArray(next.imported) ? next.imported : [];
    next.events = Array.isArray(next.events) ? next.events : [];
    next.lessonsMeta = isObj(next.lessonsMeta) ? next.lessonsMeta : {};
    var lg = next.legacy;
    lg.rejected = Array.isArray(lg.rejected) ? lg.rejected : [];
    lg.lessonImportConflicts = Array.isArray(lg.lessonImportConflicts) ? lg.lessonImportConflicts : [];
    lg.lessonsBackups = Array.isArray(lg.lessonsBackups) ? lg.lessonsBackups : [];
    var rep = { addedProgress: 0, identicalProgress: 0, addedLessons: 0, identicalLessons: 0, rejected: 0, newConflicts: 0, addedLegacyChecks: 0, overridesSeed: [], unknownProgressIds: [] };
    var conflicts = [];
    var progress = isObj(backup.progress) ? backup.progress : {};
    var imported = Array.isArray(backup.importedLessons) ? backup.importedLessons : [];
    var known = {}; (seedIds || []).forEach(function (id) { known[id] = true; });
    imported.forEach(function (l) { if (isObj(l) && typeof l.id === "string") known[l.id] = true; });

    Object.keys(progress).forEach(function (id) {
      var row = progress[id];
      if (!isObj(row)) { conflicts.push({ kind: "progress-unreadable", id: id, incoming: row }); return; }
      if (!known[id]) rep.unknownProgressIds.push(id);
      if (!(id in next.lessons)) {
        next.lessons[id] = clone(row); rep.addedProgress++;
        if (isObj(row.quizScore)) { // old quiz score becomes one plain history row; no atom, never counted toward buckets
          var ts = typeof row.quizScore.at === "string" && row.quizScore.at ? row.quizScore.at : null;
          var hook = "les." + id + ".legacy_check";
          if (!next.events.some(function (e) { return e.hook === hook && e.ts === ts; })) {
            next.events.push({ hook: hook, atom: null, outcome: null, source: "legacy", ts: ts, track: "lesson", lesson: id, label: "Earlier check" });
            rep.addedLegacyChecks++;
          }
        }
      } else if (same(next.lessons[id], row)) rep.identicalProgress++;
      else conflicts.push({ kind: "progress", id: id, incoming: clone(row) });
    });

    imported.forEach(function (l) {
      var problem = lessonProblem(l);
      if (problem) {
        var entry = { from: "lessons-backup", reason: problem, item: clone(l) };
        if (!has(lg.rejected, entry)) { lg.rejected.push(entry); rep.rejected++; }
        return;
      }
      if (seedIds && seedIds.indexOf(l.id) >= 0) rep.overridesSeed.push(l.id); // reported only; the seed file is never edited
      var at = -1;
      next.imported.forEach(function (x, i) { if (x.id === l.id) at = i; });
      if (at < 0) { next.imported.push(clone(l)); rep.addedLessons++; }
      else if (same(next.imported[at], l)) rep.identicalLessons++;
      else conflicts.push({ kind: "lesson", id: l.id, incoming: clone(l) });
    });

    if (typeof backup.lastLessonId === "string") {
      if (next.lessonsMeta.lastLessonId === undefined) next.lessonsMeta.lastLessonId = backup.lastLessonId;
      else if (next.lessonsMeta.lastLessonId !== backup.lastLessonId) conflicts.push({ kind: "lastLessonId", incoming: backup.lastLessonId });
    }
    conflicts.forEach(function (c) { if (!has(lg.lessonImportConflicts, c)) { lg.lessonImportConflicts.push(c); rep.newConflicts++; } });
    if (!lg.lessonsBackups.some(function (b) { return b.raw === rawText; })) {
      lg.lessonsBackups.push({ importedAt: nowIso, exportedAt: typeof backup.exportedAt === "string" ? backup.exportedAt : null, raw: rawText });
    }
    return { next: next, report: rep };
  }

  // Same shape as the old app's Export backup, so the result can be restored into the old app (rollback path).
  function exportLessonsBackup(v2, nowIso) {
    var rejected = (v2.legacy && Array.isArray(v2.legacy.rejected) ? v2.legacy.rejected : []).filter(function (r) { return r.from === "lessons-backup"; }).map(function (r) { return r.item; });
    return {
      app: "Steward's Path",
      exportedAt: nowIso || new Date().toISOString(),
      progress: clone(isObj(v2.lessons) ? v2.lessons : {}),
      lastLessonId: v2.lessonsMeta && typeof v2.lessonsMeta.lastLessonId === "string" ? v2.lessonsMeta.lastLessonId : null,
      importedLessons: clone((Array.isArray(v2.imported) ? v2.imported : []).concat(rejected)),
    };
  }

  // Rows of the backup that were not set aside as conflicts; each must appear in v2 exactly as received.
  function survivors(backup, next, conflictsBefore) {
    var progress = isObj(backup.progress) ? backup.progress : {};
    var skip = {};
    (next.legacy.lessonImportConflicts || []).slice(conflictsBefore).forEach(function (c) { if (c.kind === "progress" || c.kind === "progress-unreadable") skip[c.id] = true; });
    return Object.keys(progress).filter(function (id) { return isObj(progress[id]) && !skip[id]; });
  }

  function exactRows(backup, ids, exported) {
    return ids.filter(function (id) { return !same(exported.progress[id], backup.progress[id]); });
  }

  function summarizeIncoming(backup) {
    var tmp = { lessons: isObj(backup.progress) ? backup.progress : {}, imported: [], legacy: {} };
    var c = counts(tmp);
    c.importedLessons = Array.isArray(backup.importedLessons) ? backup.importedLessons.length : 0;
    return c;
  }

  // applyImport(storage, backupText, { write: false, nowIso, seedIds })
  // Returns { status, report, counts:{before,incoming,after}, check }. status: "dry-run" | "written" | "no-v2" | "bad-backup" | "error".
  function applyImport(storage, backupText, opts) {
    opts = opts || {};
    var prevRaw = null, wrote = false;
    try {
      var parsedFile = parseBackup(backupText);
      if (!parsedFile.ok) return { status: "bad-backup", errors: parsedFile.errors };
      prevRaw = storage.getItem(V2_KEY);
      var v2 = null;
      try { v2 = JSON.parse(prevRaw); } catch (e) { v2 = null; }
      if (!isV2(v2)) return { status: "no-v2" }; // the step-2 store must exist first; this never creates it
      var nowIso = opts.nowIso || new Date().toISOString();
      var m = merge(v2, parsedFile.backup, backupText, nowIso, opts.seedIds);
      var before = counts(v2), after = counts(m.next);
      var ids = survivors(parsedFile.backup, m.next, (v2.legacy.lessonImportConflicts || []).length);
      var check = { problems: exactRows(parsedFile.backup, ids, exportLessonsBackup(m.next)).map(function (id) { return "row differs: " + id; }) };
      var expectRows = before.progressRows + m.report.addedProgress;
      var expectFC = before.fieldChecks, expectNotes = before.notesChars, expectTry = before.tryNotesChars;
      var progress = isObj(parsedFile.backup.progress) ? parsedFile.backup.progress : {};
      ids.forEach(function (id) {
        if (v2.lessons && id in v2.lessons) return; // existing rows are unchanged, not re-counted
        var r = progress[id];
        if (isObj(r.fieldChecks)) expectFC += Object.keys(r.fieldChecks).length;
        if (typeof r.notes === "string") expectNotes += r.notes.length;
        if (typeof r.tryNotes === "string") expectTry += r.tryNotes.length;
      });
      if (after.progressRows !== expectRows) check.problems.push("progress row count");
      if (after.fieldChecks !== expectFC) check.problems.push("field check count");
      if (after.notesChars !== expectNotes) check.problems.push("notes length");
      if (after.tryNotesChars !== expectTry) check.problems.push("try-notes length");
      check.ok = check.problems.length === 0;
      var out = { report: m.report, counts: { before: before, incoming: summarizeIncoming(parsedFile.backup), after: after }, check: check };
      if (!opts.write) { out.status = "dry-run"; return out; }
      if (!check.ok) { out.status = "error"; return out; } // never write when the counts do not line up
      var nextRaw = JSON.stringify(m.next);
      storage.setItem(V2_KEY, nextRaw); wrote = true;
      var back = storage.getItem(V2_KEY);
      if (back !== nextRaw) throw new Error("read-back differs");
      var bad = exactRows(parsedFile.backup, ids, exportLessonsBackup(JSON.parse(back)));
      if (bad.length) throw new Error("round-trip differs");
      out.status = "written"; return out;
    } catch (e) {
      if (wrote && prevRaw !== null) { try { storage.setItem(V2_KEY, prevRaw); } catch (e2) { /* ignore */ } }
      return { status: "error" };
    }
  }

  return { parseBackup: parseBackup, applyImport: applyImport, exportLessonsBackup: exportLessonsBackup, counts: counts, lessonProblem: lessonProblem, KEY: V2_KEY };
});
