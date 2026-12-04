// Stewards Path — Short Lessons shelf (step 5 of the merge plan, MERGE-PLAN-v0.6).
// Stack per Game Fixer's notes: wrapped like store-v2.js, exposes only window.StewardsShelf, loaded after app.js.
// Lessons stand on their own: they never read Labs progress, never gate on a lab and never credit one
// (Sean, Dec 3 2026: "I just don't want them tied together because lots of times I can only do the theoretical").
// Writes: only the v2 key (StewardsStoreV2.KEYS.V2), as a full read-modify-write; never stewardsPath.v1 or events.v1.
// This file never migrates or seeds; app.js already does that on load.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.StewardsShelf = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var DATA_URL = "data/lessons/lessons.v1.source.json?v=aacc63f8"; // relative; version = sha256 prefix of the file
  var PRACTICE_KINDS = ["choice", "truefalse"]; // order/spot need figures and drag UI from the old app; left out for now
  var data = null;

  function v2Key() {
    var S = typeof globalThis !== "undefined" && globalThis.StewardsStoreV2;
    return S && S.KEYS && S.KEYS.V2 ? S.KEYS.V2 : "stewardsPath.v2";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function isV2(v) { return !!v && typeof v === "object" && v.schema === 2 && !!v.legacy && typeof v.legacy === "object"; }

  function readV2(storage) {
    try { var v = JSON.parse(storage.getItem(v2Key())); return isV2(v) ? v : null; } catch (e) { return null; }
  }
  // Full read-modify-write of the v2 blob. Returns true only when the write read back identically.
  // On any failure the previous string is put back and nothing else is touched.
  function update(storage, fn) {
    var key = v2Key(), prev = null, wrote = false;
    try {
      prev = storage.getItem(key);
      var v2 = JSON.parse(prev);
      if (!isV2(v2)) return false;
      if (!v2.lessons || typeof v2.lessons !== "object" || Array.isArray(v2.lessons)) v2.lessons = {};
      if (fn(v2) === false) return false;
      var next = JSON.stringify(v2);
      storage.setItem(key, next); wrote = true;
      if (storage.getItem(key) !== next) throw new Error("read-back differs");
      return true;
    } catch (e) {
      if (wrote && prev !== null) { try { storage.setItem(key, prev); } catch (e2) { /* ignore */ } }
      return false;
    }
  }

  // "earlier" = marked complete by the step-4 seed; "done" = marked done here; null = not yet.
  function statusOf(row) {
    if (!row || row.completed !== true) return null;
    return row.source === "legacy" ? "earlier" : "done";
  }

  function markDone(storage, id, nowIso) {
    var ts = nowIso || new Date().toISOString();
    return update(storage, function (v2) {
      var row = v2.lessons[id];
      if (row && row.completed === true) return false; // already complete (including "Completed earlier"): leave it as is
      v2.lessons[id] = Object.assign({}, row || {}, { completed: true, completedAt: ts, source: "lesson" });
      if (!Array.isArray(v2.events)) v2.events = [];
      v2.events.push({ hook: "les." + id + ".done", atom: null, outcome: null, source: "learning", track: "lesson", lesson: id, ts: ts });
    });
  }

  // Field checks are kept with the lesson row only (no event, not in any digest). Adding a check never changes completion.
  function setCheck(storage, id, checkId, on, nowIso) {
    return update(storage, function (v2) {
      var row = v2.lessons[id] ? Object.assign({}, v2.lessons[id]) : { completed: false };
      var checks = Object.assign({}, row.fieldChecks || {});
      if (on) { if (checks[checkId]) return false; checks[checkId] = nowIso || new Date().toISOString(); }
      else { if (!checks[checkId]) return false; delete checks[checkId]; }
      row.fieldChecks = checks;
      v2.lessons[id] = row;
    });
  }

  // Lesson text is plain paragraphs with "## " headings and **bold**; everything is escaped first.
  function renderContent(text) {
    return String(text || "").split(/\n{2,}/).map(function (block) {
      var b = block.trim();
      if (!b) return "";
      if (/^## /.test(b)) return "<h3>" + inline(b.slice(3)) + "</h3>";
      return "<p>" + inline(b).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }
  function inline(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"); }

  function practiceOf(lesson) {
    return (lesson.quiz || []).map(function (q, i) { return { q: q, n: i }; }).filter(function (x) {
      return PRACTICE_KINDS.indexOf(x.q.kind || "choice") >= 0 && Array.isArray(x.q.options) && typeof x.q.answer === "number";
    });
  }

  function groups(lessons) {
    var out = [];
    lessons.forEach(function (l) {
      var g = out.filter(function (x) { return x.name === l.category; })[0];
      if (!g) { g = { name: l.category, lessons: [] }; out.push(g); }
      g.lessons.push(l);
    });
    return out;
  }

  function markText(st) { return st === "earlier" ? ' · <span style="white-space:nowrap">Completed earlier</span>' : st === "done" ? " · Done" : ""; }

  function shelfHtml(lessons, v2) {
    var rows = (v2 && v2.lessons) || {};
    return '<p><a href="#" onclick="home();return false">← Labs</a></p>' +
      '<h1 tabindex="-1" style="outline:none">Short lessons</h1>' +
      "<h2>Read any of these on its own, in any order. No lab needed.</h2>" +
      groups(lessons).map(function (g) {
        return '<div class="card"><div class="kind">' + esc(g.name) + "</div>" + g.lessons.map(function (l) {
          return '<p style="margin:12px 0"><button class="quiet" style="text-align:left" onclick="StewardsShelf.lesson(\'' + esc(l.id) + '\')">' + esc(l.title) +
            '</button><span class="kind" style="display:block;padding:4px 0 0 19px">' + esc(l.estimatedMinutes) + " min · " + esc(l.level) + markText(statusOf(rows[l.id])) + "</span></p>";
        }).join("") + "</div>";
      }).join("") +
      (v2 ? "" : '<p class="kind">Marks can\'t be saved on this device right now. Reading still works.</p>') +
      '<p class="kind" style="margin-top:20px">Lessons are saved separately from Labs. Starting Labs fresh keeps them.</p>';
  }

  function lessonHtml(l, v2) {
    var row = (v2 && v2.lessons && v2.lessons[l.id]) || {};
    var st = statusOf(row), checks = row.fieldChecks || {}, id = esc(l.id);
    var h = '<p><a href="#" onclick="StewardsShelf.open();return false">← Short lessons</a></p>' +
      '<div class="kind">' + esc(l.category) + " · " + esc(l.estimatedMinutes) + " min</div>" +
      '<h1 tabindex="-1" style="outline:none">' + esc(l.title) + "</h1>" +
      (st === "earlier" ? '<p class="kind">Completed earlier</p>' : st === "done" ? '<p class="kind">Done</p>' : "");
    if ((l.keyPoints || []).length) h += '<div class="card"><div class="kind">Key points</div><ul>' + l.keyPoints.map(function (k) { return "<li>" + inline(k) + "</li>"; }).join("") + "</ul></div>";
    h += '<div class="card">' + renderContent(l.content) + "</div>";
    if (l.tryThis && (l.tryThis.steps || []).length) {
      h += '<div class="card"><div class="kind">Try this' + (l.tryThis.minutes ? " · " + esc(l.tryThis.minutes) + " min" : "") + "</div>" +
        (l.tryThis.title ? "<p><b>" + esc(l.tryThis.title) + "</b></p>" : "") +
        "<ol>" + l.tryThis.steps.map(function (s) { return "<li>" + inline(s) + "</li>"; }).join("") + "</ol></div>";
    }
    if ((l.fieldChecks || []).length) {
      h += '<div class="card"><div class="kind">Field checks · tick any that are true for you</div>' + l.fieldChecks.map(function (c) {
        var cid = "fc-" + id + "-" + esc(c.id);
        return '<p><label for="' + cid + '" style="color:inherit;display:flex;gap:10px;align-items:flex-start;margin:0">' +
          '<input type="checkbox" id="' + cid + '" style="width:auto;margin:5px 0 0" ' + (checks[c.id] ? "checked " : "") +
          "onchange=\"StewardsShelf.check('" + id + "','" + esc(c.id) + "',this.checked)\">" + esc(c.label) + "</label></p>";
      }).join("") + "</div>";
    }
    var pr = practiceOf(l);
    if (pr.length) {
      h += '<div class="card"><div class="kind">Practice · nothing is scored</div>' + pr.map(function (x) {
        var name = "pq-" + id + "-" + x.n;
        return '<fieldset style="border:0;padding:0;margin:14px 0"><legend><b>' + esc(x.q.question) + "</b></legend>" +
          x.q.options.map(function (o, i) {
            return '<label style="color:inherit;display:flex;gap:10px;align-items:flex-start"><input type="radio" name="' + name + '" value="' + i + '" style="width:auto;margin:5px 0 0">' + esc(o) + "</label>";
          }).join("") +
          '<div class="row"><button onclick="StewardsShelf.answer(\'' + id + "'," + x.n + ')">Check</button></div>' +
          '<div id="' + name + '-fb" aria-live="polite"></div></fieldset>';
      }).join("") + "</div>";
    }
    if ((l.resources || []).length || (l.videos || []).length) {
      h += '<div class="card"><div class="kind">To look at more</div><ul>' +
        (l.videos || []).map(function (v) { return '<li><a href="' + esc(v.url) + '" rel="noopener" target="_blank">' + esc(v.title) + "</a>" + (v.duration ? " · " + esc(v.duration) : "") + (v.watchFor ? "<br>" + esc(v.watchFor) : "") + "</li>"; }).join("") +
        (l.resources || []).map(function (r) { return '<li><a href="' + esc(r.url) + '" rel="noopener" target="_blank">' + esc(r.title) + "</a>" + (r.note ? "<br>" + esc(r.note) : "") + "</li>"; }).join("") +
        "</ul></div>";
    }
    var btn = [];
    if (!st && v2) btn.push('<button onclick="StewardsShelf.done(\'' + id + '\')">Mark as done</button>');
    btn.push('<button class="quiet" onclick="StewardsShelf.open()">Back to lessons</button>');
    return h + '<div class="row">' + btn.join("") + "</div>";
  }

  // ---- browser glue (not used by the node tests except through the stubs) ----
  function show(html) {
    var el = document.getElementById("app");
    el.innerHTML = html; window.scrollTo(0, 0);
    var h = el.querySelector("h1"); if (h && h.focus) h.focus();
  }
  function load(cb) {
    if (data) return cb(data);
    fetch(DATA_URL).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { data = d; cb(d); })
      .catch(function () {
        show('<div class="card"><h1 tabindex="-1" style="outline:none">Lessons need a connection the first time</h1><p>Try again when you have signal. Labs work as before.</p>' +
          '<div class="row"><button onclick="StewardsShelf.open()">Try again</button><button class="quiet" onclick="home()">Back to Labs</button></div></div>');
      });
  }
  function find(id) { return (data || []).filter(function (l) { return l.id === id; })[0]; }

  var api = {
    statusOf: statusOf, markDone: markDone, setCheck: setCheck, readV2: readV2, renderContent: renderContent,
    practiceOf: practiceOf, shelfHtml: shelfHtml, lessonHtml: lessonHtml, DATA_URL: DATA_URL,
    _setData: function (d) { data = d; },
    open: function () { load(function (d) { show(shelfHtml(d, readV2(localStorage))); }); },
    lesson: function (id) { load(function () { var l = find(id); if (l) show(lessonHtml(l, readV2(localStorage))); }); },
    done: function (id) { markDone(localStorage, id); api.lesson(id); },
    check: function (id, checkId, on) { setCheck(localStorage, id, checkId, on); },
    answer: function (id, n) {
      var l = find(id); if (!l) return;
      var q = l.quiz[n], name = "pq-" + id + "-" + n;
      var picked = document.querySelector('input[name="' + name + '"]:checked');
      var fb = document.getElementById(name + "-fb");
      if (!picked) { fb.innerHTML = '<div class="fb">Pick one first.</div>'; return; }
      var right = Number(picked.value) === q.answer;
      fb.innerHTML = '<div class="fb">' + (right ? "That's it. " : "Not quite. ") + esc(q.explanation || "") + "</div>";
    },
  };
  return api;
});
