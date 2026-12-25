// Stewards Path — Short Lessons shelf (step 5, MERGE-PLAN-v0.6; look: Visual Polish v0.1; stack: Game Fixer).
// Wrapped like store-v2.js, exposes only window.StewardsShelf, loaded after app.js.
// Lessons stand on their own: they never read Labs progress, never gate on a lab and never credit one
// (Sean, Dec 3 2026: "I just don't want them tied together because lots of times I can only do the theoretical").
// Writes: only the v2 key (StewardsStoreV2.KEYS.V2), as a full read-modify-write; never stewardsPath.v1 or events.v1.
// This file never migrates or seeds; app.js already does that on load.
// New lessons (Dec 3 2026 batch, tutors credited per lesson in addedBy) live in data/lessons/lessons.added.json, so the
// original 9-lesson source file stays byte-identical. They are never seeded as complete.
// write_self_check (P&A LESSON-HOOKS-LOCK §7): write in a box, show key points (offered even without writing), mark
// "Got it" / "Got some" / "Need another look" for yourself. The typed text and the mark are never read into storage;
// only les.<id>.quiz.q<n> "answered" is logged (source learning, no outcome), the same as other practice.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StewardsShelf = api;
  // app.js paints home() before this file loads (script order). If it already did, rebuild with the switch.
  if (typeof document !== "undefined" && document.getElementById) {
    var boot = document.getElementById("app");
    var homeFn = root.home;
    if (boot && typeof homeFn === "function" && boot.innerHTML && boot.innerHTML.indexOf('role="tablist"') < 0) homeFn();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var DATA_URL = "data/lessons/lessons.v1.source.json?v=aacc63f8";
  var ADDED_URL = "data/lessons/lessons.added.json?v=8ec08617";
  var PRACTICE_KINDS = ["choice", "truefalse", "write_self_check"];
  var SELF_MARKS = [["got", "Got it"], ["some", "Got some"], ["again", "Need another look"]];
  var CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 6.2L5 8.7L9.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // Lane-level topic per lesson (MERGE-PLAN §4 topic map). Carried on events as a label only: no credit, no link to Labs.
  var TOPICS = {
    "root-zone-leave-it": "plants.rootzone", "reading-a-stream": "water.stream",
    "trail-edge-drainage": "trail.edge_drainage", "water-bar-spacing": "trail.edge_drainage", "fence-posts-that-last": "trail.edge_drainage",
    "short-span-you-can-explain": "civil.span", "solar-battery-remote": "solar.offgrid",
    "one-offer-focus": "biz.offer", "first-useful-script": "code.script",
    "getting-water-off-the-edge": "trail.edge_drainage", "mulch-ring-not-volcano": "plants.rootzone",
    "why-span-and-depth-matter": "civil.span", "daily-energy-budget": "solar.offgrid",
    "honest-offer-in-and-out": "biz.offer", "script-runs-top-to-bottom": "code.script",
    "half-rule-and-fall-line": "trail.edge_drainage", "branch-collar-not-flush-cut": "plants.rootzone",
    "load-path-tributary-area": "civil.span", "series-vs-parallel-paper": "solar.offgrid",
    "one-more-thing-scope-change": "biz.offer", "script-choices-if-else": "code.script"
  };
  var data = null, lastHead = "", lastLabs = "", lastFoot = "", pendingTab = "labs", marked = {};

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

  function statusOf(row) {
    if (!row || row.completed !== true) return null;
    return row.source === "legacy" ? "earlier" : "done";
  }
  // Lesson events (P&A LESSON-HOOKS-LOCK-v0.1): Labs payload shape + track/topic. Never written to events.v1.
  function evt(hook, id, ts, extra) {
    return Object.assign({ hook: hook, atom: null, outcome: null, source: "learning", track: "lesson", topic: TOPICS[id] || null, lesson: id, ts: ts }, extra || {});
  }
  function pushEvent(v2, e) { if (!Array.isArray(v2.events)) v2.events = []; v2.events.push(e); }
  function markDone(storage, id, nowIso) {
    var ts = nowIso || new Date().toISOString();
    return update(storage, function (v2) {
      var row = v2.lessons[id];
      if (row && row.completed === true) return false;
      v2.lessons[id] = Object.assign({}, row || {}, { completed: true, completedAt: ts, source: "lesson" });
      pushEvent(v2, evt("les." + id + ".done", id, ts)); // shown as "Read: <title>" on completion only, never on open
    });
  }
  function setCheck(storage, id, checkId, on, nowIso) {
    return update(storage, function (v2) {
      var row = v2.lessons[id] ? Object.assign({}, v2.lessons[id]) : { completed: false };
      var checks = Object.assign({}, row.fieldChecks || {});
      var ts = nowIso || new Date().toISOString();
      if (on) { if (checks[checkId]) return false; checks[checkId] = ts; }
      else { if (!checks[checkId]) return false; delete checks[checkId]; }
      row.fieldChecks = checks;
      v2.lessons[id] = row;
      // check.done is display only; one event per check, even if it is unticked and ticked again.
      var hook = "les." + id + ".check.done";
      if (on && !(v2.events || []).some(function (e) { return e.hook === hook && e.check === checkId; })) {
        pushEvent(v2, evt(hook, id, ts, { atom: (TOPICS[id] || "lesson") + "." + checkId, check: checkId }));
      }
    });
  }
  // One event per Check press: hook les.<id>.quiz.q<n>, source "learning" (practice is never a probe).
  // atom is item.atom if the quiz item has one (write_self_check slugs), else <lessonId>.q<n>.
  // Records only that a question was answered. No outcome, no Success/Miss, no correct field.
  // Outcomes belong only to real probes later (Phase D). The log shows "Practiced: <title> (n answered)".
  function practiced(storage, id, n, nowIso) {
    var ts = nowIso || new Date().toISOString();
    return update(storage, function (v2) {
      var item = (find(id) && find(id).quiz && find(id).quiz[n]) || {};
      var atom = item.atom || (id + ".q" + n);
      var e = evt("les." + id + ".quiz.q" + n, id, ts, { atom: atom, q: n });
      delete e.outcome; // practice is not scored; evt() would otherwise leave outcome: null
      pushEvent(v2, e);
    });
  }

  function renderContent(text) {
    return String(text || "").split(/\n{2,}/).map(function (block) {
      var b = block.trim();
      if (!b) return "";
      if (/^## /.test(b)) return "<h3>" + inline(b.slice(3)) + "</h3>";
      return "<p>" + inline(b).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }
  function inline(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"); }
  function isSelfCheck(q) {
    return !!q && q.kind === "write_self_check" && typeof q.prompt === "string" && !!q.prompt &&
      Array.isArray(q.keyPoints) && q.keyPoints.length >= 2 && q.keyPoints.length <= 4;
  }
  function practiceOf(lesson) {
    return (lesson.quiz || []).map(function (q, i) { return { q: q, n: i }; }).filter(function (x) {
      var k = x.q.kind || "choice";
      if (PRACTICE_KINDS.indexOf(k) < 0) return false;
      if (k === "write_self_check") return isSelfCheck(x.q);
      return Array.isArray(x.q.options) && typeof x.q.answer === "number";
    });
  }

  // Pure. The 9 original lessons, then the added ones (duplicate ids skipped), grouped by shelf in the order the
  // shelves first appear, keeping file order inside each shelf.
  function mergeLessons(base, added) {
    var seen = {}, all = [];
    (Array.isArray(base) ? base : []).concat(Array.isArray(added) ? added : []).forEach(function (l) {
      if (l && l.id && !seen[l.id]) { seen[l.id] = 1; all.push(l); }
    });
    var order = [];
    all.forEach(function (l) { if (order.indexOf(l.category) < 0) order.push(l.category); });
    return all.map(function (l, i) { return { l: l, i: i }; }).sort(function (a, b) {
      return (order.indexOf(a.l.category) - order.indexOf(b.l.category)) || (a.i - b.i);
    }).map(function (x) { return x.l; });
  }

  function selfCheckHtml(id, x) {
    var name = "pq-" + id + "-" + x.n, q = x.q;
    return '<fieldset class="sp-wsc" style="border:0;padding:0;margin:14px 0"><legend><b>' + esc(q.prompt) + "</b></legend>" +
      '<label for="' + name + '-text">Write it in your own words, if you like</label>' +
      '<textarea id="' + name + '-text" rows="4" autocomplete="off"></textarea>' +
      '<p class="sp-note" style="margin-top:6px">Just for you. Nothing you type is saved, and nothing is scored.</p>' +
      (q.hint ? '<details class="sp-hint"><summary>A hint</summary><p>' + inline(q.hint) + "</p></details>" : "") +
      '<div class="row"><button type="button" id="' + name + '-show" aria-expanded="false" aria-controls="' + name + '-kp" onclick="StewardsShelf.reveal(\'' + id + "'," + x.n + ')">Show key points</button></div>' +
      '<div id="' + name + '-kp" class="sp-kp" hidden><div class="fb"><ul>' + q.keyPoints.map(function (k) { return "<li>" + inline(k) + "</li>"; }).join("") + "</ul></div>" +
      '<p class="sp-note">How close was it? Your mark stays on this screen.</p>' +
      '<div class="sp-switch sp-selfmark" role="group" aria-label="Your own mark, not saved">' + SELF_MARKS.map(function (m) {
        return '<button type="button" aria-pressed="false" data-mark="' + m[0] + '" onclick="StewardsShelf.selfMark(\'' + id + "'," + x.n + ",'" + m[0] + "')\">" + m[1] + "</button>";
      }).join("") + "</div>" +
      '<div id="' + name + '-fb" aria-live="polite"></div></div></fieldset>';
  }

  function markHtml(st) {
    if (st !== "earlier" && st !== "done") return "";
    var label = st === "earlier" ? "Completed earlier" : "Done";
    return '<span class="sp-mark">' + CHECK + label + "</span>";
  }

  // Arrow/Home/End move and activate. Two tabs, wrapping.
  function nextTab(current, key) {
    if (key === "Home") return "labs";
    if (key === "End") return "lessons";
    if (key === "ArrowRight" || key === "ArrowLeft") return current === "labs" ? "lessons" : "labs";
    return current;
  }
  function rememberedTab() {
    if (pendingTab === "lessons") return "lessons";
    try { if (typeof sessionStorage !== "undefined" && sessionStorage.getItem("stewardsPath.tab") === "lessons") return "lessons"; } catch (e) { /* ignore */ }
    return "labs";
  }
  function remember(tab) {
    pendingTab = tab;
    try { if (typeof sessionStorage !== "undefined") sessionStorage.setItem("stewardsPath.tab", tab); } catch (e) { /* ignore */ }
  }

  function switchHtml(tab) {
    tab = tab === "lessons" ? "lessons" : "labs";
    function seg(id, label, selected) {
      return '<button type="button" role="tab" id="sp-tab-' + id + '" aria-controls="sp-panel-' + id +
        '" aria-selected="' + (selected ? "true" : "false") + '" tabindex="' + (selected ? "0" : "-1") + '">' + label + "</button>";
    }
    return '<div class="sp-switch" role="tablist" aria-label="Labs or Lessons">' +
      seg("labs", "Labs", tab === "labs") + seg("lessons", "Lessons", tab === "lessons") + "</div>";
  }

  function rowHtml(l, st) {
    var label = esc(l.title) + (st === "earlier" ? ", Completed earlier" : st === "done" ? ", Done" : "");
    return '<button type="button" class="sp-row" aria-label="' + label + '" onclick="StewardsShelf.lesson(\'' + esc(l.id) + '\')">' +
      '<span class="sp-row-title">' + esc(l.title) + "</span>" + markHtml(st) + "</button>";
  }

  function shelfHtml(lessons, v2) {
    var rows = (v2 && v2.lessons) || {};
    var list = (lessons || []).map(function (l) { return rowHtml(l, statusOf(rows[l.id])); }).join("");
    var note = '<p class="sp-note">Lessons are saved separately from Labs. Starting Labs fresh keeps them.</p>';
    if (!v2) note = '<p class="sp-note">Marks can\'t be saved on this device right now. Reading still works.</p>' + note;
    return '<h2>Read any of these on its own, in any order. No lab needed.</h2>' +
      '<div class="card sp-shelf">' + list + "</div>" + note;
  }

  function homeHtml(head, labsHtml, footHtml, tab, lessons, v2) {
    tab = tab === "lessons" ? "lessons" : "labs";
    return '<div class="sp-head">' + (head || "") + "</div>" + switchHtml(tab) +
      '<div id="sp-panel-labs" class="sp-panel-labs" role="tabpanel" aria-labelledby="sp-tab-labs"' + (tab === "labs" ? "" : " hidden") + ">" + (labsHtml || "") + "</div>" +
      '<div id="sp-panel-lessons" class="sp-panel-lessons" role="tabpanel" aria-labelledby="sp-tab-lessons"' + (tab === "lessons" ? "" : " hidden") + ">" + shelfHtml(lessons || data || [], v2) + "</div>" +
      (footHtml || "");
  }

  function lessonHtml(l, v2) {
    var row = (v2 && v2.lessons && v2.lessons[l.id]) || {};
    var st = statusOf(row), checks = row.fieldChecks || {}, id = esc(l.id);
    var h = '<p><a href="#" onclick="StewardsShelf.open();return false">← Lessons</a></p>' +
      '<div class="kind">' + esc(l.category) + (l.estimatedMinutes ? " · " + esc(l.estimatedMinutes) + " min" : "") + "</div>" +
      '<h1 tabindex="-1">' + esc(l.title) + "</h1>" + markHtml(st);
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
        if (x.q.kind === "write_self_check") return selfCheckHtml(id, x);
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

  function show(html) {
    var el = document.getElementById("app");
    el.innerHTML = html; window.scrollTo(0, 0);
  }
  function bindTabs() {
    var list = document.querySelector('[role="tablist"].sp-switch');
    if (!list) return;
    list.addEventListener("keydown", function (e) {
      var cur = list.querySelector('[aria-selected="true"]');
      var now = cur && cur.id === "sp-tab-lessons" ? "lessons" : "labs";
      var next = nextTab(now, e.key);
      if (next === now || (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End")) return;
      e.preventDefault();
      selectTab(next, true);
    });
    list.addEventListener("click", function (e) {
      var t = e.target.closest ? e.target.closest("[role=tab]") : null;
      if (t && t.id) selectTab(t.id === "sp-tab-lessons" ? "lessons" : "labs", true);
    });
  }
  function selectTab(tab, focus) {
    tab = tab === "lessons" ? "lessons" : "labs";
    remember(tab);
    var labs = document.getElementById("sp-panel-labs");
    var les = document.getElementById("sp-panel-lessons");
    var tLabs = document.getElementById("sp-tab-labs");
    var tLes = document.getElementById("sp-tab-lessons");
    if (!labs || !les || !tLabs || !tLes) return;
    var onLabs = tab === "labs";
    labs.hidden = !onLabs; les.hidden = onLabs;
    tLabs.setAttribute("aria-selected", onLabs ? "true" : "false");
    tLes.setAttribute("aria-selected", onLabs ? "false" : "true");
    tLabs.tabIndex = onLabs ? 0 : -1;
    tLes.tabIndex = onLabs ? -1 : 0;
    if (focus) (onLabs ? tLabs : tLes).focus();
    if (tab === "lessons") load(function (d) {
      var panel = document.getElementById("sp-panel-lessons");
      if (panel) panel.innerHTML = shelfHtml(d, readV2(localStorage));
    });
  }
  // Quiet loader for the Progress log (titles only). Calls back once, with or without data.
  // The original 9 are required; the added file is optional (if it fails, the 9 still show).
  function fetchJson(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function fetchAll() {
    return Promise.all([fetchJson(DATA_URL), fetchJson(ADDED_URL).catch(function () { return []; })])
      .then(function (both) { return mergeLessons(both[0], both[1]); });
  }
  function ensure(cb) {
    if (data) return cb(data);
    fetchAll().then(function (d) { data = d; cb(d); }, function () { cb(null); });
  }
  function load(cb) {
    if (data) return cb(data);
    fetchAll().then(function (d) { data = d; cb(d); })
      .catch(function () {
        var panel = document.getElementById("sp-panel-lessons");
        var card = '<div class="card"><h1 tabindex="-1">Lessons need a connection the first time</h1><p>Try again when you have signal. Labs work as before.</p>' +
          '<div class="row"><button type="button" onclick="StewardsShelf.retry()">Try again</button></div></div>';
        if (panel) panel.innerHTML = card;
        else show('<div class="sp-head"><h1>Stewards Path</h1></div>' + switchHtml("lessons") + '<div id="sp-panel-lessons" class="sp-panel-lessons">' + card + "</div>");
      });
  }
  function find(id) { return (data || []).filter(function (l) { return l.id === id; })[0]; }

  var api = {
    statusOf: statusOf, markDone: markDone, setCheck: setCheck, readV2: readV2, renderContent: renderContent,
    practiceOf: practiceOf, shelfHtml: shelfHtml, lessonHtml: lessonHtml, homeHtml: homeHtml,
    switchHtml: switchHtml, markHtml: markHtml, nextTab: nextTab, rowHtml: rowHtml, DATA_URL: DATA_URL,
    ADDED_URL: ADDED_URL, mergeLessons: mergeLessons, selfCheckHtml: selfCheckHtml, isSelfCheck: isSelfCheck, SELF_MARKS: SELF_MARKS,
    _setData: function (d) { data = d; },
    hasData: function () { return !!data; },
    getData: function () { return data; },
    ensure: ensure, practiced: practiced, TOPICS: TOPICS,
    _remember: remember,
    home: function (head, labsHtml, footHtml) {
      lastHead = head || lastHead; lastLabs = labsHtml || lastLabs; lastFoot = footHtml || lastFoot;
      var tab = rememberedTab();
      show(homeHtml(lastHead, lastLabs, lastFoot, tab, data || [], readV2(localStorage)));
      bindTabs();
      if (tab === "lessons") load(function (d) {
        var panel = document.getElementById("sp-panel-lessons");
        if (panel) panel.innerHTML = shelfHtml(d, readV2(localStorage));
      });
    },
    open: function () { remember("lessons"); if (typeof window !== "undefined" && typeof window.home === "function") window.home(); else api.home(lastHead, lastLabs, lastFoot); },
    retry: function () { data = null; selectTab("lessons", false); },
    lesson: function (id) { marked = {}; load(function () { var l = find(id); if (l) { show(lessonHtml(l, readV2(localStorage))); var h = document.querySelector("#app h1"); if (h && h.focus) h.focus(); } }); },
    done: function (id) { markDone(localStorage, id); api.lesson(id); },
    check: function (id, checkId, on) { setCheck(localStorage, id, checkId, on); },
    answer: function (id, n) {
      var l = find(id); if (!l) return;
      var q = l.quiz[n], name = "pq-" + id + "-" + n;
      var picked = document.querySelector('input[name="' + name + '"]:checked');
      var fb = document.getElementById(name + "-fb");
      if (!picked) { fb.innerHTML = '<div class="fb">Pick one first.</div>'; return; }
      var right = Number(picked.value) === q.answer;
      practiced(localStorage, id, n);
      fb.innerHTML = '<div class="fb">' + (right ? "That's it. " : "Not quite. ") + esc(q.explanation || "") + "</div>";
    },
    // Show key points: offered with or without writing. Logs nothing by itself.
    reveal: function (id, n) {
      var name = "pq-" + id + "-" + n, kp = document.getElementById(name + "-kp"), b = document.getElementById(name + "-show");
      if (!kp) return;
      kp.hidden = false;
      if (b) { b.setAttribute("aria-expanded", "true"); b.hidden = true; }
    },
    // A self-mark logs one "answered" practice event per lesson view (no outcome, no mark, no text) and only changes the
    // pressed state on screen. The textarea is never read.
    selfMark: function (id, n, mark) {
      var name = "pq-" + id + "-" + n, group = document.querySelector("#" + name + "-kp .sp-selfmark");
      if (group) Array.prototype.forEach.call(group.querySelectorAll("button"), function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-mark") === mark ? "true" : "false");
      });
      if (!marked[name]) { marked[name] = 1; practiced(localStorage, id, n); }
      var fb = document.getElementById(name + "-fb");
      if (fb) fb.innerHTML = '<div class="fb">Noted on this screen only. Come back to it any time.</div>';
    },
    selectTab: selectTab,
  };
  return api;
});
