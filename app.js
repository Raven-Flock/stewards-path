// Stewards Path play draft — Raven Flock. Calm, secular, local-only.
try { if (window.StewardsStoreV2) { StewardsStoreV2.migrate(localStorage); StewardsStoreV2.seedLegacyLessons(localStorage); } } catch (e) { /* keep using the old keys */ }
const KEY = "stewardsPath.v1", EVKEY = "stewardsPath.events.v1";
const $ = (h) => { document.getElementById("app").innerHTML = h; window.scrollTo(0, 0); };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let S = load();
const REV = new Set(); // revisit hook debounce (once per session per lesson)
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
function M(id) { S[id] ||= { done: {}, notes: {}, ak: {}, akAsked: {}, park: {}, pos: null }; return S[id]; }
// Payload: { hook, atom, outcome, source(learning|probe|baseline), ts, mod?, lesson?, adapt_choice, parked?, keep_later_note?, learner_note?, already_know_skip? }
// bucket_before/bucket_after/revisit_due intentionally omitted until Phase D.
function hook(h, atom, outcome, source, aks, extra = {}) {
  const ev = { hook: h, atom, outcome, source, ts: new Date().toISOString() };
  if (aks) ev.already_know_skip = true;
  if (S.cur?.mod) { ev.mod = S.cur.mod; ev.lesson = S.cur.lid; }
  ev.adapt_choice = null;
  Object.assign(ev, extra);
  const all = JSON.parse(localStorage.getItem(EVKEY) || "[]"); all.push(ev); localStorage.setItem(EVKEY, JSON.stringify(all));
  console.debug("[hook]", ev);
}
const isCand = (e) => e.source !== "probe" && /mastery|candidate/.test(e.hook);
const firstNote = (n) => n && Object.entries(n).find(([k, v]) => typeof v === "string" && v.trim() && k !== "keepLaterNote")?.[1];
window.progressLog = (f = "recent") => {
  const LL = window.StewardsLessonLog;
  if (LL && LL.needsData()) return LL.load(() => progressLog(f)); // lesson titles come from the lessons JSON
  const all = JSON.parse(localStorage.getItem(EVKEY) || "[]").slice().reverse();
  const since = S.logCheckedAt;
  let rows = f === "parks" ? all.filter((e) => e.parked && !(e.mod && M(e.mod).done[e.lesson])) : f === "since" ? all.filter((e) => !since || e.ts > since) : all.slice(0, 30);
  const fmt = (t) => new Date(t).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" }) + " PT";
  const labRow = (e) => `<div class="card" style="${isCand(e) ? "opacity:.6" : ""}"><div class="kind">${LL ? "Lab · " : ""}${fmt(e.ts)} · ${esc(e.mod || "—")} · ${esc(e.lesson || "—")}${isCand(e) ? " · candidate (display only)" : ""}</div>
  <p><b>${esc(e.outcome || "—")}</b> · ${esc(e.atom || "")} · ${esc(e.source)}${e.adapt_choice ? " · " + esc(e.adapt_choice) : ""}${e.parked ? " · parked" : ""}${e.keep_later ? " · kept for later" : ""}${e.already_know_skip ? " · already-know" : ""}</p>
  ${e.keep_later_note ? `<p>Kept: “${esc(e.keep_later_note)}”</p>` : ""}${e.learner_note ? `<p>Learner note saved</p>` : ""}<p class="kind">${esc(e.hook)}</p></div>`;
  $(`<h1>Progress log</h1><p class="kind">${since ? "Last checked " + fmt(since) : "Not checked yet"}</p>
  ${btns([["Recent 30", "progressLog('recent')", f !== "recent"], ["Open parks", "progressLog('parks')", f !== "parks"], ["Since last check", "progressLog('since')", f !== "since"]])}
  ${LL ? LL.mixHtml(rows.map((e) => ({ ts: e.ts, html: labRow(e) })), f, since, fmt) : rows.length ? rows.map(labRow).join("") : `<p>Nothing here yet.</p>`}
  ${btns([["Mark checked", "S.logCheckedAt=new Date().toISOString();save();progressLog('since')"], ["Back to start", "home()", true]])}`);
};
const prefix = (mod) => mod.toLowerCase();
const order = (mod) => MODULES[mod].days.flatMap((d) => d[1]);
const dayOf = (mod, lid) => MODULES[mod].days.find((d) => d[1].includes(lid))[0];
const btns = (list) => `<div class="row">${list.map(([t, f, q]) => `<button class="${q ? "quiet" : ""}" onclick="${f}">${t}</button>`).join("")}</div>`;
const DONE = ["Done for today", "doneToday()"];
window.doneToday = () => { if (S.cur?.mod) { const L = MODULES[S.cur.mod].lessons[S.cur.lid]; hook(`${prefix(S.cur.mod)}.done_today`, L?.atom, null, "learning", false, { adapt_choice: "done_today" }); } S.cur = null; save(); $(`<div class="card"><h1>Done for today</h1><p>Your place will still be there. Everything you wrote is saved on this device.</p>${btns([["Back to start", "home()"]])}</div>`); };

window.home = () => {
  S.cur = null; save();
  const head = `<h1>Stewards Path</h1><h2>Calm lessons for noticing and caring for a place — outside or from a window.</h2>`;
  const labs = ["M01", "M02", "M03"].map((m) => { const n = Object.keys(M(m).done).length; return `<div class="card"><div class="kind">${m}</div><h1>${MODULES[m].title}</h1><p>${n ? `${n} of ${order(m).length} sittings walked.` : ""}</p>${btns([["Open", `openMod('${m}')`]])}</div>`; }).join("");
  const foot = `<p class="kind" style="margin-top:30px"><a href="#" onclick="progressLog();return false">Progress log</a> · <a href="#" onclick="if(confirm('Clear Labs progress saved on this device? Short lessons are kept.')){localStorage.removeItem('${KEY}');localStorage.removeItem('${EVKEY}');S={};home()}return false">Start fresh on this device</a></p>`;
  if (window.StewardsShelf) return StewardsShelf.home(head, labs, foot);
  $(head + labs + foot);
};

window.openMod = (mod) => {
  if (mod === "M02" && !S.warnM02 && !M("M01").done.P1) {
    S.warnM02 = true; save();
    return $(`<div class="card"><p>Your M01 notes are still fresh — want a 5-minute look back at your spot first?</p>${btns([["Look back", "lookBack()"], ["Go on", "modMap('M02')"], DONE])}</div>`);
  }
  // M03 soft warn once: steward.act still settling (M02 L4 not walked or M02 P1 not Success).
  if (mod === "M03" && !S.warnM03 && !(M("M02").done.L4 && M("M02").probe?.["steward.reflect"] === "Success")) {
    S.warnM03 = true; save();
    return $(`<div class="card"><p>Your small act is still settling — want a short look back at the spot first?</p>${btns([["Look back", "lookBack('M02','M03')"], ["Go on", "modMap('M03')"], DONE])}</div>`);
  }
  modMap(mod);
};
window.lookBack = (from = "M01", to = "M02") => $(`<div class="card"><h1>Look back at your spot</h1><p>Read your notes, then take a short look at the same spot or window.</p>${notesHtml(from)}${btns([["Go on", `modMap('${to}')`], DONE])}</div>`);

window.modMap = (mod) => {
  const m = M(mod), D = MODULES[mod];
  let extra = "";
  if (mod === "M01" && m.notes.L4?.prediction && m.done.L4 && !m.revisitShown) { m.revisitShown = true; save(); hook("m01.revisit", "observe.change", null, "learning"); extra += `<div class="fb">Last time you predicted: “${esc(m.notes.L4.prediction)}”. Take a look when you're there.</div>`; }
  if (mod === "M02" && m.notes.L4?.secondlook) extra += `<div class="fb">You planned a second look: “${esc(m.notes.L4.secondlook)}”.</div>`;
  const parked = Object.keys(m.park).filter((k) => m.park[k]);
  if (parked.length) { parked.filter((l) => !REV.has(mod + l) && REV.add(mod + l)).forEach((l) => hook(`${prefix(mod)}.revisit`.replace("m02.revisit", "m02.revisit"), D.lessons[l].atom, null, "learning")); extra += `<div class="fb">Ready to revisit: ${parked.map((l) => D.lessons[l].title).join(", ")}.</div>`; }
  const next = order(mod).find((l) => !m.done[l]) || order(mod)[0];
  $(`<p><a href="#" onclick="home();return false">← Start</a></p><div class="kind">${mod}</div><div class="card"><blockquote>${D.map}</blockquote></div>${extra}
  ${D.days.map(([d, ls]) => `<div class="card"><div class="kind">${d}</div>${ls.map((l) => `<p><button class="quiet" onclick="startLesson('${mod}','${l}')">${l === "P1" ? "" : l + " · "}${D.lessons[l].title}</button> ${m.done[l] ? "· walked" : m.park[l] ? "· saved for next time" : m.ak[D.lessons[l].atom] ? "· skipped for now" : ""}</p>`).join("")}</div>`).join("")}
  ${btns([[`Begin: ${D.lessons[next].title}`, `startLesson('${mod}','${next}')`], DONE])}
  <p class="kind" style="margin-top:20px"><a href="#" onclick="progressLog();return false">Progress log</a></p>`);
};

function notesHtml(mod, only) {
  const m = M(mod), D = MODULES[mod];
  const ls = (only || order(mod)).filter((l) => m.notes[l]);
  if (!ls.length) return `<p><i>No notes saved yet — today's look counts.</i></p>`;
  return ls.map((l) => { const L = D.lessons[l], labels = {}; L.steps.forEach((s) => (s.fields || []).forEach((f) => (labels[f.id] = f.label)));
    return `<div class="fb"><b>${L.title}</b><br>${Object.entries(m.notes[l]).filter(([k, v]) => v && typeof v === "string").map(([k, v]) => `${esc(labels[k] || k)}: ${esc(v)}`).join("<br>")}</div>`; }).join("");
}

// ---- lesson runner ----
window.startLesson = (mod, lid) => {
  const L = MODULES[mod].lessons[lid], m = M(mod);
  if (L.delayGate) { const t = m.l14At ? Date.parse(m.l14At) : 0;
    if (!t || Date.now() - t < DAY) return $(`<div class="card"><h1>${L.title}</h1><p>${t ? "This one works best after a real wait — about a day or more since your last sitting, ideally 3–7 days. Memory is part of it." : "This one comes after you've walked all four sittings and had a real wait."} Ready when you are.</p>${btns([["Back to the map", `modMap('${mod}')`], DONE])}</div>`); }
  S.cur = { mod, lid, step: 0, tries: 0 }; m.notes[lid] ||= {}; m.park[lid] = false;
  if (L.returnPath) { const last = Math.max(m.lastAct ? Date.parse(m.lastAct) : 0, m.rhythmSetAt ? Date.parse(m.rhythmSetAt) : 0); S.cur.longGap = !!last && Date.now() - last >= 7 * DAY; }
  save();
  if (L.ak && !m.akAsked[L.atom]) {
    return $(`<div class="kind">${mod} · ${lid}</div><h1>${L.title}</h1><div class="card"><p>${L.ak}</p>${btns([["Skip", "akSkip()"], ["Show me", "akShow()"], DONE])}</div>`);
  }
  renderStep();
};
window.akSkip = () => { const { mod, lid } = S.cur, L = MODULES[mod].lessons[lid], m = M(mod); m.akAsked[L.atom] = true; m.ak[L.atom] = true; save(); hook(`${prefix(mod)}.already_know`, L.atom, null, "learning", true); endLesson(true); };
window.akShow = () => { const { mod, lid } = S.cur, L = MODULES[mod].lessons[lid]; M(mod).akAsked[L.atom] = true; save(); renderStep(); };

const DAY = 864e5;
function cur() { const { mod, lid, step } = S.cur; const L = MODULES[mod].lessons[lid]; return { mod, lid, L, s: L.steps[step], m: M(mod) }; }
function fieldsHtml(s, vals) { return (s.fields || []).map((f) => `<label>${esc(f.label)}</label><textarea id="f_${f.id}" rows="2">${esc(vals[f.id] || "")}</textarea>`).join(""); }

window.renderStep = (note) => {
  const { mod, lid, L, s, m } = cur(), n = m.notes[lid];
  let body = `<p>${s.text}</p>`;
  if (s.cloze) { const ks = ["ground", "plants", "water", "animals", "human"]; S.cur.hide ??= ks[Math.floor(Math.random() * 5)]; save();
    body = `<ul>${ks.filter((k) => k !== S.cur.hide).map((k) => `<li>${k === "human" ? "Human marks" : k[0].toUpperCase() + k.slice(1)}: ${esc(n[k] || "none seen")}</li>`).join("")}</ul>` + body; }
  if (s.showNotes) body += s.showNotes[0] === "M01" ? notesHtml("M01") : notesHtml(mod, s.showNotes);
  if (s.options) body += btns(s.options.map((o) => [o, `document.getElementById('f_interval').value='${o}'`, true]));
  if (s.closed) body = `<p class="kind">Notes closed</p>` + body;
  let acts;
  if (s.actGate) acts = btns([["It's done", "actDone()"], ["It didn't happen", "actMissed()"], DONE]);
  else if (s.selfCheck) acts = btns([["Save", "selfCheck()"], DONE]);
  else acts = btns([[s.fields ? "Save & continue" : "Continue", "submitStep()"], DONE]);
  $(`<div class="kind">${mod} · ${lid === "P1" ? "" : lid + " · "}${L.title} · ${dayOf(mod, lid)}</div>
  <div class="card"><div class="kind">${s.k}</div>${body}${fieldsHtml(s, s.closed ? {} : n)}${note ? `<div class="fb">${note}</div>` : ""}${acts}</div>`);
};

function collect() { const { lid, s, m } = cur(); const v = {}; (s.fields || []).forEach((f) => { v[f.id] = (document.getElementById("f_" + f.id)?.value || "").trim(); m.notes[lid][f.id] = v[f.id]; }); save(); return v; }
const words = (t) => (t || "").split(/\s+/).filter(Boolean).length;
function passes(chk, v) {
  if (chk.field) return words(v[chk.field]) >= chk.min;
  const vals = Object.values(v);
  if (chk.any) return vals.filter((x) => words(x) >= 1).length >= chk.any;
  return vals.every((x) => words(x) >= chk.min);
}

// Instant feedback: reflect back the learner's most specific item (longest), link M02 to a layer, then the sharpen tip.
const LAYERS = [["water", /water|wet|puddle|drain|downspout|rain|stream|creek|damp|mud/i], ["plants", /plant|tree|leaf|leaves|moss|grass|weed|flower|shrub|bush|root|seed/i],
  ["animals", /bird|bug|insect|ant|bee|squirrel|animal|nest|worm|spider|chew|track|droppings/i], ["ground", /soil|dirt|ground|bare|rock|stone|path|erosion|gravel|sand/i],
  ["human marks", /trash|litter|wear|trampl|bench|fence|sign|bin|step|mower|car/i]];
function echoFb(v) {
  const vals = Object.values(v).filter((x) => words(x) >= 1); if (!vals.length) return "";
  const best = vals.reduce((a, b) => (words(b) > words(a) || (words(b) === words(a) && b.length > a.length) ? b : a));
  const { mod } = cur();
  if (mod === "M02") { const ly = LAYERS.find(([, re]) => re.test(best)); return `You noticed: “${esc(best)}”${ly ? ` — that sounds like the ${ly[0]} layer.` : "."}<br>`; }
  return `Most specific: “${esc(best)}”.<br>`;
}
window.submitStep = () => {
  const { L, s } = cur(), v = collect();
  if (!L.probe && s.check && !passes(s.check, v)) return failCheck();
  if (!L.probe && s.fbOnly && !S.cur.fbShown) { S.cur.fbShown = true; save(); return renderStep(echoFb(v) + esc(s.fbOnly)); }
  S.cur.fbShown = false; S.cur.tries = 0; advance();
};
function advance() { const { L } = cur(); S.cur.step++; save(); if (S.cur.step >= L.steps.length) return L.probe ? finishProbe() : endLesson(); renderStep(); }

// Fail-cap: max 2 retries of the same check, then park. Never show outcome labels.
function failCheck() {
  const { mod, L, s } = cur(); S.cur.tries++; save();
  if (S.cur.tries > 2) return park();
  const tip = s.retryText || L.fb[1];
  $(`<div class="card"><div class="kind">${L.title}</div><p>Let's look once more. ${esc(tip)}</p>${L.easier ? `<p><i>Or an easier way:</i> ${L.easier}</p>` : ""}${btns([["Try again", "renderStep()"], ...(L.easier ? [["Try the easier way", "easierWay()"]] : []), DONE])}</div>`);
}
window.easierWay = () => { const { L } = cur(); hook(`${prefix(S.cur.mod)}.easier`, L.atom, null, "learning", false, { adapt_choice: "offer_taken" }); renderStep(L.easier); };
function park() {
  const { mod, lid, L } = cur(), m = M(mod); m.park[lid] = true; save();
  hook(L.gapHook || `${prefix(mod)}.park`, L.atom, "Miss", "learning", m.ak[L.atom], { parked: true, learner_note: firstNote(m.notes[lid]) || null });
  $(`<div class="card"><p>Saved for next time — this one is ready to revisit.</p>${btns([["Continue", `nextAfter('${mod}','${lid}')`], DONE])}</div>`);
}

// M02 L2: too-big → easier (offer, not force)
window.selfCheck = () => { collect(); $(`<div class="card"><p>${cur().s.selfCheck}</p>${btns([["Yes, it's small", "submitStep()"], ["It's a bit big", "tooBig('L2')"], DONE])}</div>`); };
window.tooBig = (where) => {
  const { mod, L } = cur(); S.cur.tries++; save();
  hook("m02.too_big→easier", L.atom, "Partial", "learning", M(mod).ak[L.atom]);
  if (S.cur.tries > 2) return park();
  if (where === "L2") return $(`<div class="card"><p>Want to shrink it?</p>${btns([["Shrink it", "shrink()"], ["Keep mine for later", `keepLater()`], DONE])}</div>`);
};
window.shrink = () => { const { L } = cur(); hook("m02.shrink", L.atom, null, "learning", false, { adapt_choice: "offer_taken" }); renderStep("Shrink your own idea: fewer minutes, one handful, one stone, or something you could put back. Write the smaller version."); };
// Declining never marks L2 walked: keep the note, return to the map.
window.keepLater = () => { const { mod, lid, L } = cur(), n = M(mod).notes[lid]; n.keptForLater = true; save();
  hook(`${prefix(mod)}.keep_later`, L.atom, null, "learning", M(mod).ak[L.atom], { parked: true, keep_later: true, adapt_choice: "declined", keep_later_note: firstNote(n) || null });
  S.cur = null; save(); modMap(mod); };
// M02 L4: plan didn't happen → shrink + equal re-time + Done; second miss → park
window.actDone = () => advance();
window.actMissed = () => {
  const { mod, L } = cur(); S.cur.tries++; save();
  hook("m02.too_big→easier", L.atom, "Partial", "learning");
  if (S.cur.tries >= 2) return park();
  $(`<div class="card"><p>That's useful to know. Two ways forward — either is fine.</p>${btns([["Shrink it", "renderStep(MODULES.M02.lessons.L4.easier)"], ["Pick a new time", "retime()"], DONE])}</div>`);
};
window.retime = () => $(`<div class="card"><p>When could you be there next?</p><textarea id="f_when"></textarea>${btns([["Save new time", "M('M02').notes.L3.when=document.getElementById('f_when').value;save();doneToday()"], DONE])}</div>`);

function endLesson(skipped) {
  const { mod, lid, L, m } = cur();
  if (!skipped) {
    m.done[lid] = true; save();
    if (mod === "M03") { m.lastAct = new Date().toISOString(); if (["L1","L2","L3","L4"].every((l) => m.done[l]) && !m.l14At) m.l14At = m.lastAct; save(); }
    if (L.setHook) { m.rhythmSetAt = new Date().toISOString(); save(); hook(L.setHook, L.atom, "Success", "learning", m.ak[L.atom], { learner_note: m.notes[lid].interval || null }); }
    if (L.lightLog) { (m.log ||= []).push({ date: m.notes[lid].date || new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles" }), word: m.notes[lid].word || "✓" }); save(); }
    if (L.returnPath) hook(S.cur.longGap ? "m03.long_gap.return" : "m03.return.candidate", L.atom, S.cur.longGap ? null : "Success", "learning", false); // never dual-fire
    else if (L.doneHook) hook(L.doneHook, L.atom, "Success", "learning", m.ak[L.atom]);
    else if (mod === "M01") hook("m01.observe.mastery", L.atom, "Success", "learning"); // Familiar candidate only; probes move buckets
  } else { m.done[lid] = true; if (mod === "M03") { m.lastAct = new Date().toISOString(); if (["L1","L2","L3","L4"].every((l) => m.done[l]) && !m.l14At) m.l14At = m.lastAct; } save(); }
  const fb = skipped ? `<p>Skipped for now — a light check comes later.</p>` : `<div class="fb">${esc(L.fb[0])}<br><i>Try next:</i> ${esc(L.fb[1])}</div>`;
  const st = !skipped && L.stretch ? `<p class="kind" style="margin-top:14px">Want more?</p><p>${L.stretch}</p>` : "";
  $(`<div class="card"><div class="kind">${L.title}</div>${fb}${st}${btns([...(st ? [["Try the stretch", "stretch()"]] : []), ["Continue", `nextAfter('${mod}','${lid}')`], DONE])}</div>`);
}
window.stretch = () => { const { mod, lid, L } = cur(); const id = L.stretchField || "stretch";
  $(`<div class="card"><p>${L.stretch}</p><textarea id="f_s"></textarea>${btns([["Save", `M('${mod}').notes['${lid}']['${id}']=document.getElementById('f_s').value;save();nextAfter('${mod}','${lid}')`], DONE])}</div>`); };

window.nextAfter = (mod, lid) => {
  const o = order(mod), i = o.indexOf(lid), nx = o[i + 1];
  if (!nx) return modMap(mod);
  const sameDay = dayOf(mod, nx) === dayOf(mod, lid);
  if (sameDay) return startLesson(mod, nx);
  $(`<div class="card"><p>That's ${dayOf(mod, lid)}. ${nx === "P1" ? "The next part works best after a day or so — memory is part of it." : "A good place to pause."}</p>${btns([[`Continue to ${MODULES[mod].lessons[nx].title}`, `startLesson('${mod}','${nx}')`], DONE])}</div>`);
};

// ---- probes: no per-item feedback; internal scoring; whole-set feedback ----
function finishProbe() {
  const { mod, L, m } = cur(), n = m.notes.P1, has = (k) => words(n[k]) >= 1, p = prefix(mod);
  const grade = (k, s, pt) => (k >= s ? "Success" : k >= pt ? "Partial" : "Miss");
  let res = {};
  if (mod === "M01") {
    res["observe.layers"] = grade(["ground", "plants", "water", "animals", "human"].filter(has).length, 4, 2);
    res["fieldnote.three_line"] = grade(["what", "where", "question"].filter(has).length, 3, 2);
  } else if (mod === "M03") res["revisit.recall"] = grade(["obs", "act"].filter(has).length, 2, 1);
  else res["steward.reflect"] = grade(["why", "changed", "diff"].filter(has).length, 3, 2);
  m.probe = res; m.done.P1 = true; save();
  for (const [atom, out] of Object.entries(res)) {
    const aks = !!m.ak[atom];
    hook(`${p}.probe.delay`, atom, out, "probe", aks);
    if (out === "Success" && mod === "M01") hook("m01.observe.mastery", atom, out, "probe", aks);
    if (atom === "revisit.recall") hook(out === "Success" ? "m03.revisit.done" : "m03.recall.gap", atom, out, "probe", aks, out === "Success" ? {} : { review_in: "~1d" });
    if (out === "Success" && atom === "steward.reflect") hook("m02.reflect.mastery", atom, out, "probe");
    if (out === "Miss" && aks) { m.ak[atom] = false; m.akAsked[atom] = true; const back = Object.entries(MODULES[mod].lessons).find(([, l]) => l.atom === atom); if (back) { m.done[back[0]] = false; hook(`${p}.revisit`, atom, out, "probe", true); } }
  }
  if (mod === "M01") { // sample skipped M01/M02 atoms too
    ["observe.change"].forEach((a) => { if (m.ak[a]) hook("m01.probe.delay", a, "Partial", "probe", true); });
  } else if (mod === "M03") ["rhythm.why_space", "rhythm.choose"].forEach((a) => { if (m.ak[a]) { hook("m03.probe.delay", a, res["revisit.recall"], "probe", true); if (res["revisit.recall"] === "Miss") { m.ak[a] = false; const back = Object.entries(MODULES.M03.lessons).find(([, l]) => l.atom === a); if (back) m.done[back[0]] = false; } } });
  else ["steward.small_reversible", "steward.plan"].forEach((a) => { if (m.ak[a]) hook("m02.probe.delay", a, words(n.did) ? "Success" : "Partial", "probe", true); });
  save();
  const kept = n.kept ? `“${esc(n.kept)}”` : "Some of it stayed, some will come back with another look.";
  const gate = mod === "M01" ? res["observe.layers"] === "Success" && res["fieldnote.three_line"] === "Success" : null;
  let adv = btns([["Back to the map", `modMap('${mod}')`], DONE]);
  if (mod === "M01") {
    if (gate) adv = `<p>Ready for M02 — One small stewardship act?</p>` + btns([["Go on", "S.warnM02=true;save();modMap('M02')"], ["Review first", "modMap('M01')"], DONE]);
    else if (!S.warnM01) { S.warnM01 = true; save(); adv = `<p>Layers are still settling — a quick review first?</p>` + btns([["Review", "modMap('M01')"], ["Go on anyway", "S.warnM02=true;save();modMap('M02')"], DONE]); }
    else adv = btns([["Review", "modMap('M01')"], ["Go on to M02", "S.warnM02=true;save();modMap('M02')"], DONE]);
  }
  $(`<div class="card"><div class="kind">${L.title}</div><div class="fb">What memory kept: ${kept}<br><i>Try next:</i> ${esc(L.fb[1])}</div>${adv}</div>`);
}

// Map first at every entry/return; Begin resumes the next lesson.
S.cur ? modMap(S.cur.mod) : home();
