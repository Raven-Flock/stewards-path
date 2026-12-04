// Stewards Path — lesson rows for the Progress log (step 6 of the merge plan, MERGE-PLAN-v0.6).
// Rules: Progress & Assessment, LESSON-HOOKS-LOCK-v0.1 (ladder and gap clock: Brain Researcher). Stack: Game Fixer. Look: Visual Polish.
// DISPLAY ONLY. Reads v2 (events with track "lesson" + the legacy seed rows) at render time and merges them into the
// existing Progress log. Writes nothing: not stewardsPath.v1, not events.v1, not v2. No probe, ladder or bucket logic
// (Phase D), no cross-track credit, no counts-as-pressure, no scores, no view tracking.
// The tracks stay independent: a Lesson row never reads or changes a Lab atom, and the other way round.
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StewardsLessonLog = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  var track = "all", lastF = "recent", attempted = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function humanize(id) { return String(id || "").replace(/-/g, " ").replace(/^./, function (c) { return c.toUpperCase(); }); }
  function dayKey(ts) {
    try { return new Date(ts).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); } catch (e) { return String(ts).slice(0, 10); }
  }
  function lessonById(lessons, id) { return (lessons || []).filter(function (l) { return l.id === id; })[0]; }

  // Pure. Returns [{ ts|null, text, sub, lesson, kind, dim }] for the Lesson track, newest first (undated last).
  function lessonRows(v2, lessons) {
    var rows = [], out = [];
    if (!v2 || typeof v2 !== "object") return rows;
    var title = function (id) { var l = lessonById(lessons, id); return l ? l.title : humanize(id); };
    var evs = (Array.isArray(v2.events) ? v2.events : []).filter(function (e) { return e && e.track === "lesson" && typeof e.hook === "string" && e.lesson; });
    var practice = {}, probes = {};
    evs.forEach(function (e) {
      var id = e.lesson, h = e.hook, t = title(id);
      if (e.source === "probe") { // any lesson probe event => "Checked again", no score
        var k = id + "|" + dayKey(e.ts);
        if (!probes[k] || e.ts > probes[k].ts) probes[k] = { ts: e.ts, text: "Checked again: " + t, lesson: id, kind: "again" };
        return;
      }
      if (/\.done$/.test(h) && !/\.check\.done$|\.try\.done$/.test(h)) rows.push({ ts: e.ts, text: "Read: " + t, lesson: id, kind: "read" });
      else if (/\.check\.done$/.test(h)) {
        var l = lessonById(lessons, id), fc = l && (l.fieldChecks || []).filter(function (c) { return c.id === e.check; })[0];
        rows.push({ ts: e.ts, text: "Field check: " + (fc ? fc.label : t), sub: fc ? t : "", lesson: id, kind: "check" });
      } else if (/\.quiz\.q\d+$/.test(h)) {
        var pk = id + "|" + dayKey(e.ts), g = practice[pk] || (practice[pk] = { ts: e.ts, qs: {}, lesson: id });
        g.qs[e.q != null ? e.q : h] = true; if (e.ts > g.ts) g.ts = e.ts;
      } else if (/\.park$/.test(h)) rows.push({ ts: e.ts, text: "Set aside for later: " + t, lesson: id, kind: "park", park: true });
      else if (/\.legacy_check$/.test(h)) rows.push({ ts: e.ts || null, text: "Earlier check: " + t, lesson: id, kind: "earlier-check" });
      // done_today, candidate, mastery, gap and anything else: display-only or Phase D, no row here.
    });
    Object.keys(practice).forEach(function (k) {
      var g = practice[k], n = Object.keys(g.qs).length;
      rows.push({ ts: g.ts, text: "Practiced: " + title(g.lesson) + " (" + n + " answered)", lesson: g.lesson, kind: "practiced" });
    });
    Object.keys(probes).forEach(function (k) { rows.push(probes[k]); });
    // Legacy seed rows. Sean (6:48 PM PT, Dec 3 2026): "just mark all the old lessons as complete" => every seeded lesson shows.
    // A date appears only if the legacy record has completedAt; seededAt is when the seed ran, never a completion date.
    var seen = {};
    Object.keys(v2.lessons || {}).forEach(function (id) {
      var r = v2.lessons[id];
      if (r && r.completed === true && r.source === "legacy") {
        var d = typeof r.completedAt === "string" && r.completedAt ? r.completedAt : null;
        rows.push({ ts: d, text: "Completed earlier: " + title(id), lesson: id, kind: "earlier" });
        seen[id] = 1;
      }
    });
    out = rows.slice().sort(function (a, b) {
      if (a.ts && b.ts) return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : 0;
      if (a.ts) return -1; if (b.ts) return 1; return 0;
    });
    return out;
  }

  function rowHtml(r, fmt) {
    var when = r.ts ? fmt(r.ts) : "";
    var kind = "Lesson" + (when ? " · " + esc(when) : "") + (r.sub ? " · " + esc(r.sub) : "");
    return '<div class="card"><div class="kind">' + kind + "</div><p>" + esc(r.text) + "</p></div>";
  }

  // Pure merge: labItems are [{ts, html}] already rendered by app.js. Returns [{ts, html}] for the chosen filter.
  function merge(labItems, v2, lessons, f, since, fmt, trackFilter) {
    var tf = trackFilter || "all", out = [];
    var labs = tf === "lessons" ? [] : (labItems || []).map(function (x) { return { ts: x.ts || null, html: x.html }; });
    var les = tf === "labs" ? [] : lessonRows(v2, lessons).filter(function (r) {
      if (f === "parks") return !!r.park;
      if (f === "since") return !since || (r.ts && r.ts > since);
      return true;
    }).map(function (r) { return { ts: r.ts, html: rowHtml(r, fmt) }; });
    out = labs.concat(les);
    // stable sort, newest first; undated last
    out = out.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) {
      if (a.ts && b.ts && a.ts !== b.ts) return a.ts < b.ts ? 1 : -1;
      if (a.ts && !b.ts) return -1; if (!a.ts && b.ts) return 1;
      return a.i - b.i;
    });
    if (f !== "parks" && f !== "since") out = out.slice(0, 30);
    return out;
  }

  function filterHtml(t) {
    function b(id, label) {
      return '<button type="button" aria-pressed="' + (t === id ? "true" : "false") + '" onclick="StewardsLessonLog.setTrack(\'' + id + '\')">' + label + "</button>";
    }
    return '<div class="sp-switch sp-filter" role="group" aria-label="Show Labs, Lessons, or both">' + b("all", "All") + b("labs", "Labs") + b("lessons", "Lessons") + "</div>";
  }

  function readV2() {
    try { return root.StewardsShelf && root.StewardsShelf.readV2 ? root.StewardsShelf.readV2(root.localStorage) : null; } catch (e) { return null; }
  }
  function hasLessonContent(v2) {
    if (!v2) return false;
    if (Object.keys(v2.lessons || {}).length) return true;
    return (v2.events || []).some(function (e) { return e && e.track === "lesson"; });
  }

  var api = {
    lessonRows: lessonRows, merge: merge, filterHtml: filterHtml, rowHtml: rowHtml,
    // Titles come from the lessons JSON. Ask once; if it cannot load, rows fall back to the lesson id as plain words.
    needsData: function () {
      if (attempted || !root.StewardsShelf || !root.StewardsShelf.hasData || root.StewardsShelf.hasData()) return false;
      return hasLessonContent(readV2());
    },
    load: function (cb) { root.StewardsShelf.ensure(function () { attempted = true; cb(); }); },
    // Called by progressLog(): returns the filter switch plus the merged rows as HTML.
    mixHtml: function (labItems, f, since, fmt) {
      lastF = f || "recent";
      var items = merge(labItems, readV2(), root.StewardsShelf && root.StewardsShelf.getData ? root.StewardsShelf.getData() : null, lastF, since, fmt, track);
      return filterHtml(track) + (items.length ? items.map(function (x) { return x.html; }).join("") : "<p>Nothing here yet.</p>");
    },
    setTrack: function (t) {
      track = t === "labs" || t === "lessons" ? t : "all";
      if (typeof root.progressLog === "function") root.progressLog(lastF);
      try { var el = root.document && root.document.querySelector('.sp-filter button[aria-pressed="true"]'); if (el && el.focus) el.focus(); } catch (e) { /* ignore */ }
    },
    _reset: function () { track = "all"; lastF = "recent"; attempted = false; },
  };
  return api;
});
