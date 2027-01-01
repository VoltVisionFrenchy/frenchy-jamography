// Edit mode, first build (Steve 2026-12-19, GL#37): the same player fans see, plus annotation lanes.
// Loaded by zeta.js only on Steve's laptop preview (http://127.0.0.1:8765/site/zeta/...), never on the public site:
// Recording Markup's server reads the JAMS files from the vov1607 repo (annotations/, the master record).
// Step 1 and 2: an Edit button in the Tapes player bar; each JAMS file for the playing tape becomes a lane under the
// waveform, shown or hidden with one click, and played as clicks with one click ("a markup layer, then play or mute it").
(function () {
  // today's date on the laptop's clock (Steve 2026-12-28: ratings made in the evening were dated tomorrow, in UTC)
  const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const BAR = "#nowbar .nbtop, .hlbar";                       // the player bar on by Show, by Song and Highlights
  const ready = () => window.zetaTapeWave && window.zetaTapePlayer && document.querySelector(BAR);
  const wait = setInterval(() => { if (ready()) { clearInterval(wait); start(); } }, 300);
  setTimeout(() => clearInterval(wait), 20000);

  function start() {
    const wave = window.zetaTapeWave, au = window.zetaTapePlayer, top = document.querySelector(BAR);
    const css = "font:12px Segoe UI,sans-serif;padding:1px 9px;border-radius:9px;border:1px solid #888;background:#0008;color:#ddd;cursor:pointer;margin-left:6px";
    const btn = document.createElement("button"); btn.type = "button"; btn.textContent = "✎ Edit"; btn.classList.add("edbtn"); btn.title = "edit mode (laptop only); key E";
    btn.style.cssText = css; top.appendChild(btn);
    const panel = document.createElement("div");
    panel.style.cssText = "display:none;gap:6px;flex-wrap:wrap;align-items:center;font:12px Segoe UI,sans-serif;color:#ccc;padding:3px 0";
    top.after(panel);
    // lane headers sit in a column left of the time axis, one per lane row, like Ableton (Steve 2026-12-24)
    const GUT = 300, canvas = document.getElementById("wave"), heads = document.createElement("div");
    heads.style.cssText = "position:absolute;left:0;top:0;width:" + GUT + "px;display:none;font:12px Segoe UI,sans-serif";
    canvas.parentNode.appendChild(heads);
    // the top of the header column (beside the waveform) holds the controls, so nothing wordy sits above the waveform
    // (Steve 2026-12-26: "waveform pushed to the right", "way too many words above the waveform")
    const side = document.createElement("div");
    side.style.cssText = "position:absolute;left:0;top:14px;width:" + (GUT - 10) + "px;display:none;flex-direction:column;gap:6px;font:12px Segoe UI,sans-serif;color:#ccc";
    canvas.parentNode.appendChild(side);
    // edit buttons never take keyboard focus, so Enter or Space can't press one by accident mid-pass (Steve 2026-12-25:
    // "I accidentally hit Enter and it stopped")
    const nofocus = x => { x.tabIndex = -1; x.addEventListener("mousedown", e => e.preventDefault()); };
    nofocus(btn);
    let on = false, index = [], lanes = [];
    const COLORS = ["#ffd27a", "#ff9ec7", "#8cc8ff", "#7fe08f", "#c9a7ff", "#ffb36b", "#9ee6e6", "#e6e69e", "#b0b0b0"];

    btn.onclick = async () => {
      on = !on; btn.style.background = on ? "#759ef0" : "#0008"; btn.style.color = on ? "#000" : "#ddd";
      panel.style.display = "none"; heads.style.display = on ? "block" : "none"; side.style.display = on ? "flex" : "none";
      // a soft shadow where the tall edit panel meets the page above, instead of a hard cut (Steve 2026-12-26)
      const nb = document.getElementById("nowbar"); if (nb) nb.style.boxShadow = on ? "0 -18px 30px 8px #000c" : "";
      cal.style.display = on ? "flex" : "none"; if (on) showCal();
      rate.style.display = on ? "flex" : "none"; if (on) loadMaster().then(() => { drawRate(true); overview(true); }); else overview(false);
      wave.gutter(on ? GUT : 0); if (!on) wave.select(null); if (!on) canvas.style.height = "";
      if (on) { index = await (await fetch("/annotations/index.json", {cache: "no-store"})).json(); await safeLoad(au.dataset.file); await loadMaster(); setMode(mode); }
      else { lanes = []; wave.lanes([]); table.style.display = "none"; }
    };
    document.addEventListener("zeta:tape", e => { if (on) safeLoad(e.detail.file).then(() => { openBat = -1; if (mode === "review") setMode("review"); }); });
    document.addEventListener("keydown", e => {
      if (!e.repeat && (e.key === "e" || e.key === "E") && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.target.isContentEditable) {
        // E switches edit mode on, and off again, but never within 5 s of typing in a text box (Steve 2026-12-27: an
        // "e" typed just after a box lost its focus threw him out 10 to 20 times; then: "E won't exit edit mode")
        if (on && Date.now() - lastTyped < 5000) return;
        e.preventDefault(); btn.click();
      }
      // zoom keys (+ - F) and time keys live in zeta.js for every listener (Steve 2026-12-24)
    });

    async function load(file) {
      lanes = [];
      let n = 0;
      // the Viz's data (bass, highs, spectrum from bass_curve.py; files titled "... (Viz)") is not markup: never a lane
      // here, and never fetched (megabytes) (Steve 2026-12-26)
      for (const a of index.filter(x => x.recording === file && !/\(Viz\)$/.test(x.label || ""))) {
        const j = await (await fetch("/annotations/" + a.path, {cache: "no-store"})).json(), off = a.offset_s || 0;
        for (const an of j.annotations || []) {
          if ((an.sandbox || {}).viz) continue;
          // dense namespaces (pitch_contour) are stored column-wise: {time: [...], value: [...], ...}; make rows
          if (!Array.isArray(an.data)) { const c = an.data; an.data = c.time.map((t, k) => ({time: t, duration: c.duration[k], value: c.value[k], confidence: c.confidence[k]})); }
          const sb = an.sandbox || {}, color = COLORS[n++ % COLORS.length], times = an.data.map(d => off + d.time);
          if (sb.kind === "gate" && an.data.length) {
            lanes.push({name: sb.label || a.label, color, hidden: false, kind: "gate", times, durs: an.data.map(d => d.duration || 0)});
          } else if (an.namespace === "beat" || an.namespace === "onset") {
            lanes.push({name: sb.label || a.label, color, hidden: false, click: false, times, conf: an.data.map(d => d.confidence)});
          } else if (sb.kind === "curve") {
            // a curve: the control value (blob) or the frequency (pitch_contour, drawn on a log scale)
            const hzScale = an.namespace === "pitch_contour";
            const v = an.data.map(d => hzScale ? Math.log2(Math.max(1, (d.value || {}).frequency || 1)) : +d.value);
            const lo = Math.min(...v), hi = Math.max(...v), norm = v.map(x => hi > lo ? (x - lo) / (hi - lo) : 0.5);
            lanes.push({name: sb.label || a.label, color, hidden: false, kind: "curve", times, norm});
          } else {
            // planned lanes with nothing in them yet (sections, notes, ...): an empty band, so the plan is visible
            lanes.push({name: sb.label || a.label, color, hidden: false, times, empty: !times.length, kind: sb.kind});
          }
        }
      }
      lanes.forEach(l => { if (!l.times.length) l.empty = true; });       // any lane with nothing in it yet reads "empty"
      // a filled lane replaces its empty placeholder in place (laczi-snare once it has hits), keeping the planned order
      const filled = new Map(lanes.filter(l => !l.empty && !isPass(l)).map(l => [l.name, l]));
      lanes = lanes.map(l => l.empty && filled.has(l.name) ? Object.assign(filled.get(l.name), {color: l.color}) : l)
                   .filter((l, i, a) => a.indexOf(l) === i);           // the filled lane sits where its placeholder was
      lanes = lanes.filter(l => !isPass(l)).concat(lanes.filter(isPass));   // raw passes go last, folded into one row
      show();
    }
    async function safeLoad(file) {
      try { await load(file); } catch (err) { say(`could not load the lanes: ${err.message}`, true); }
    }

    // the raw tap passes fold into one row, "tap passes (9)", that opens with one click (Steve 2026-12-26: too many rows)
    const isPass = l => /^(tap|gate|edit) pass/.test(l.name);
    let passesOpen = false;
    const groupRow = {name: "", group: true, times: [], empty: true, color: "#888"};
    function visible() {
      const passes = lanes.filter(isPass), rest = lanes.filter(l => !isPass(l));
      if (!passes.length) return rest;
      groupRow.name = `tap passes (${passes.length})`;
      return rest.concat([groupRow], passesOpen ? passes : []);
    }
    function show() {
      const v = visible();
      canvas.style.height = (150 + v.length * wave.laneRow) + "px";   // the waveform keeps its size; each lane adds a row
      wave.lanes(v); draw();
    }
    function draw() {
      if (!lanes.length) say("No annotations for this tape yet.");
      heads.innerHTML = "";
      const vis = visible();
      const R = wave.laneRow, H = parseFloat(canvas.style.height) || canvas.getBoundingClientRect().height;
      const ib = "font:12px Segoe UI Emoji,Segoe UI,sans-serif;padding:0 5px;margin-left:3px;border-radius:6px;border:1px solid #666;background:#111;color:#ddd;cursor:pointer;line-height:18px";
      vis.forEach((l, i) => {
        const row = document.createElement("div");
        row.style.cssText = `position:absolute;left:0;width:${GUT - 6}px;top:${H - vis.length * R + i * R}px;height:${R}px;display:flex;align-items:center;gap:2px;` +
                            `border-left:3px solid ${l.color};padding-left:5px;box-sizing:border-box;opacity:${l.hidden ? 0.45 : 1}`;
        row.innerHTML = `<span style="color:${l.color};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1" title="${l.name}">${l.name}</span>` +
                        `<span style="color:#777;font-size:11px">${l.empty ? "empty" : l.times.length}</span>`;
        const b = (label, title, fn) => { const x = document.createElement("button"); x.type = "button"; x.style.cssText = ib; x.textContent = label; x.title = title; x.onclick = fn; nofocus(x); row.appendChild(x); };
        if (l.group) {
          row.querySelector("span:last-child").textContent = "";
          b(passesOpen ? "\u25BE" : "\u25B8", passesOpen ? "fold the raw passes away" : "show each raw pass", () => { passesOpen = !passesOpen; show(); });
          heads.appendChild(row); return;
        }
        b("\u{1F441}", l.hidden ? "show this lane" : "hide this lane", () => { l.hidden = !l.hidden; show(); });
        // record into this lane (Steve 2026-12-26: "the snare on its own track"): the red dot arms a pass for this lane
        if (l.kind !== "curve" && !isPass(l) && l !== recLane)
          b(armed && target === l.name ? "⏹" : "●", armed && target === l.name ? "stop and save this pass" : `record a tap pass into ${l.name} (R repeats the last lane)`,
            () => { if (armed && target !== l.name) return; target = l.name; toggleArm(); });
        if (l.kind !== "curve" && !l.empty) b(l.click ? "\u{1F50A}" : "\u{1F507}", l.click ? "clicks on: click to mute" : "clicks off: click to hear this lane", () => { l.click = !l.click; sched.clear(); draw(); });
        if (!l.empty && l.kind !== "curve" && !isPass(l) && l !== recLane && !/ beats/.test(l.name))
          b("\u270E", "edit this lane: click to add, drag to move, select to delete", () => startEdit(l));
        if (!l.empty) b("⇥", "jump to where this lane starts", () => { au.currentTime = Math.max(0, l.times[0] - 2); if (au.paused) au.play(); });
        heads.appendChild(row);
      });
    }
    window.addEventListener("resize", () => { if (on) draw(); });

    // Step 3, calibration (Steve 2026-12-24): 1 bar of count-in, then 2 bars of clicks at 120 per minute; Steve taps ";"
    // (or the pad, through Web MIDI) on each of the 8 clicks; the average lateness of his taps is his delay (fingers,
    // keyboard, audio together). Saved in this browser and subtracted from every later tap pass.
    const cal = document.createElement("div");
    cal.style.cssText = "display:none;align-items:center;gap:8px;font:12px Segoe UI,sans-serif;color:#ccc;padding:2px 0";
    side.appendChild(cal);
    const msgEl = document.createElement("div"); msgEl.style.cssText = "font-size:11px;color:#999;min-height:14px";
    side.appendChild(msgEl);
    let msgT = 0, lastTyped = 0;
    document.addEventListener("keydown", e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) lastTyped = Date.now(); }, true);
    // the lane editor's bar (GL#47): shown while a lane is edited; icons only (Steve 2026-12-26: no sentences)
    const edBar = document.createElement("div"); edBar.style.cssText = "display:none;flex-wrap:nowrap;white-space:nowrap;align-items:center;gap:3px;font:12px Segoe UI,sans-serif;color:#ccc;padding:2px 0";
    side.insertBefore(edBar, msgEl);
    // The drone (Steve 2026-12-26, GL#37): "is the bass on G, is Prez in B?" is settled by ear, not by a detector: hold
    // a note under the tape and hear whether it feels like home. Two clicks: the note button opens the keys; a key
    // starts (or stops) a soft held tone; in "tap" mode a key just sounds once. Octave, level and tuning (A = 440 by
    // default; the tapes run within about 0.5% of true speed, GL#31) are in the same row. Its own audio context, so it
    // mixes under the tape without touching the tape's volume chain.
    const droneBar = document.createElement("div");
    droneBar.style.cssText = "display:none;flex-direction:column;gap:3px;font:12px Segoe UI,sans-serif;color:#ccc";
    side.insertBefore(droneBar, msgEl);
    let droneOpen = false, dctx = null, dNode = null, dNote = -1;
    const dset = Object.assign({oct: 3, lvl: 0.25, a4: 440, mode: "hold"}, JSON.parse(localStorage.getItem("zetaDrone") || "{}"));
    const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
    const hzOf = n => dset.a4 * Math.pow(2, (n + 12 * (dset.oct + 1) - 69) / 12);
    function tone(n, secs) {
      dctx = dctx || new AudioContext(); dctx.resume();
      const f = hzOf(n), g = dctx.createGain(), lp = dctx.createBiquadFilter(), o1 = dctx.createOscillator(), o2 = dctx.createOscillator(), g2 = dctx.createGain();
      o1.type = "sine"; o1.frequency.value = f; o2.type = "triangle"; o2.frequency.value = f * 2; g2.gain.value = 0.25;
      lp.type = "lowpass"; lp.frequency.value = Math.min(4000, f * 6);
      o1.connect(g); o2.connect(g2).connect(g); g.connect(lp).connect(dctx.destination);
      const t = dctx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(dset.lvl, t + 0.08);
      o1.start(t); o2.start(t);
      const stop = (at = dctx.currentTime) => { g.gain.cancelScheduledValues(at); g.gain.setValueAtTime(g.gain.value, at); g.gain.linearRampToValueAtTime(0, at + 0.15); o1.stop(at + 0.2); o2.stop(at + 0.2); };
      if (secs) stop(t + secs);
      return {stop, g};
    }
    function droneStop() { if (dNode) { dNode.stop(); dNode = null; } dNote = -1; }
    function droneRender() {
      droneBar.style.display = droneOpen ? "flex" : "none";
      if (!droneOpen) { droneStop(); return; }
      const save = () => localStorage.setItem("zetaDrone", JSON.stringify(dset));
      const kb = n => { const on = n === dNote, black = NAMES[n].includes("#");
        return `<button type="button" data-dk="${n}" title="${NAMES[n]}${dset.oct}" style="font:11px Segoe UI,sans-serif;width:21px;padding:2px 0;border-radius:4px;cursor:pointer;border:1px solid ${on ? "#ffd27a" : "#666"};background:${on ? "#6b5520" : black ? "#111" : "#333"};color:${on ? "#fff" : "#ccc"}">${NAMES[n].replace("#", "\u266F")}</button>`; };
      const sel = (k, vals, fmt) => `<select data-dset="${k}" style="${css};margin-left:0;padding:1px 2px">${vals.map(v => `<option value="${v}"${v === dset[k] ? " selected" : ""}>${fmt(v)}</option>`).join("")}</select>`;
      droneBar.innerHTML = `<div style="display:flex;gap:2px">${NAMES.map((_, n) => kb(n)).join("")}</div>` +
        `<div style="display:flex;gap:3px;align-items:center;white-space:nowrap">` +
        sel("mode", ["hold", "tap"], v => v) + sel("oct", [1, 2, 3, 4, 5], v => "oct " + v) +
        sel("lvl", [0.05, 0.1, 0.25, 0.5, 0.8], v => "vol " + Math.round(v * 100)) +
        sel("a4", [436, 438, 439, 440, 441, 442, 444], v => "A " + v) + `</div>`;
      droneBar.querySelectorAll("[data-dk]").forEach(b => { nofocus(b); b.onclick = () => {
        const n = +b.dataset.dk;
        if (dset.mode === "tap") { tone(n, 0.9); return; }
        if (n === dNote) droneStop(); else { droneStop(); dNode = tone(n); dNote = n; }
        droneRender(); say(dNote >= 0 ? "drone " + NAMES[dNote] + dset.oct + " " + hzOf(dNote).toFixed(1) + " Hz" : "");
      }; });
      droneBar.querySelectorAll("[data-dset]").forEach(x => { x.addEventListener("keydown", e => e.stopPropagation()); x.onchange = () => {
        const k = x.dataset.dset; dset[k] = k === "mode" ? x.value : +x.value; save(); x.blur();
        if (dNote >= 0 && k !== "mode") { const n = dNote; droneStop(); dNode = tone(n); dNote = n; }   // retune the held note
        droneRender();
      }; });
    }
    let ed = null;
    function gridSnap(t) {
      if (!ed || !ed.div) return t;
      const g = lanes.filter(l => / beats/.test(l.name) && !isPass(l) && l.times.length > 8)
                     .find(l => l.times[0] <= t && l.times[l.times.length - 1] >= t);
      if (!g) return t;
      const T = g.times; let i = T.findIndex(x => x > t) - 1; if (i < 0) return t;
      const step = (T[i + 1] - T[i]) / ed.div; return T[i] + Math.round((t - T[i]) / step) * step;
    }
    function edRender() {
      // one compact line, and the calibrate / arm row steps aside while editing (Steve 2026-12-26: the bar's text
      // overlapped the lane names below it)
      if (!ed) { edBar.style.display = "none"; if (cal._d != null) { cal.style.display = cal._d; cal._d = null; } return; }
      if (cal._d == null) { cal._d = cal.style.display; cal.style.display = "none"; }
      const L = ed.lane, n = L.times.length, bt = (txt, title, fn) => { const x = document.createElement("button"); x.type = "button"; x.style.cssText = css + ";margin-left:0;padding:1px 6px"; x.textContent = txt; x.title = title; x.onclick = () => { x.blur(); fn(); }; nofocus(x); edBar.appendChild(x); };
      edBar.innerHTML = `<span title="editing ${L.name}" style="white-space:nowrap;padding:1px 6px;border-radius:9px;border:1px solid ${L.color};color:${L.color}">\u270E ${n}</span>`;
      const sn = document.createElement("select"); sn.style.cssText = css + ";margin-left:0;padding:1px 2px"; sn.title = "snap to the beat grid";
      sn.innerHTML = [[0, "free"], [1, "1/4"], [2, "1/8"], [4, "1/16"], [8, "1/32"]].map(([v, w]) => `<option value="${v}"${v === ed.div ? " selected" : ""}>${w}</option>`).join("");
      sn.onchange = () => { ed.div = +sn.value; sn.blur(); }; sn.addEventListener("keydown", e => e.stopPropagation()); edBar.appendChild(sn);
      bt("\u{1F5D1}", "delete the selected one", () => { if (ed.sel < 0) return; ed.push(); ["times", "durs", "conf"].forEach(f => { if (L[f]) L[f].splice(ed.sel, 1); }); ed.sel = Math.min(ed.sel, L.times.length - 1); wave.lanes(visible()); edRender(); });
      bt("\u21B6", "undo", () => { const u = ed.undo.pop(); if (!u) return; L.times = u.times; if (u.durs) L.durs = u.durs; if (u.conf) L.conf = u.conf; ed.sel = -1; wave.lanes(visible()); edRender(); });
      bt("\u2713", "save this lane", saveEdit);
      bt("\u2715", "stop editing without saving", async () => { ed = null; wave.editLane(null); edRender(); await safeLoad(au.dataset.file); });
      edBar.style.display = "flex";
    }
    function startEdit(l) {
      ed = {lane: l, sel: -1, div: 0, undo: [], changed: false,
            snap: t => gridSnap(t),
            push() { this.undo.push({times: l.times.slice(), durs: l.durs && l.durs.slice(), conf: l.conf && l.conf.slice()}); if (this.undo.length > 200) this.undo.shift(); this.changed = true; },
            onChange: () => edRender()};
      wave.editLane(ed); edRender();
    }
    async function saveEdit() {
      if (!ed) return;
      const L = ed.lane;
      const r = await fetch("/annotations/lane-edit", {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify(Object.assign({recording: au.dataset.file, target: L.name, times: L.times}, L.durs ? {durs: L.durs} : {}))});
      const res = await r.json().catch(() => ({}));
      say(r.ok ? `\u2713 ${res.n}` : "\u2717 " + (res.error || r.status), !r.ok);
      if (!r.ok) return;
      ed = null; wave.editLane(null); edRender();
      index = await (await fetch("/annotations/index.json", {cache: "no-store"})).json();
      await safeLoad(au.dataset.file);
    }
    const say = (m, bad) => { msgEl.style.color = bad ? "#ff8a8a" : "#9a9"; msgEl.textContent = m || ""; clearTimeout(msgT); if (m && !bad) msgT = setTimeout(() => msgEl.textContent = "", 6000); };
    const saved = () => { try { return JSON.parse(localStorage.getItem("zetaTapCal") || "null"); } catch (_) { return null; } };
    const showCal = msg => {
      const s = saved();
      if (msg) say(msg.replace(/<[^>]+>/g, ""));
      const tip = s ? `your delay ${s.ms} ms: ${(s.runs || [s.ms]).length} runs, lowest and highest dropped; last run ${s.last != null ? s.last : s.ms} ms, steady \u00B1${s.sd} ms (${s.at}). Click to calibrate again.` : "calibrate: 4 count-in clicks, then tap ; on the next 8";
      cal.innerHTML = `<button type="button" style="${css};margin-left:0" title="${tip}">\u23F1 ${s ? (s.ms > 0 ? "+" : "") + s.ms + " ms" : "Calibrate"}</button>`;
      cal.querySelector("button").onclick = calibrate;
      const arm = document.createElement("button"); arm.type = "button";
      arm.style.cssText = css + (armed ? ";background:#d33;color:#fff;border-color:#f66" : "");
      arm.textContent = armed ? `● REC ${recTaps.length}` : "● Arm";      // short (Steve 2026-12-24); R or a click toggles
      arm.title = armed ? "recording: click or R to stop and save" : "arm a tap pass (R): play, tap ; or the pad; stop saves it as a new lane";
      // the button gives up focus at once, so Space (play/pause) can never press it by accident (attempt 1 seemed to hang)
      arm.style.marginLeft = "0"; arm.onclick = () => { arm.blur(); toggleArm(); }; arm.onfocus = () => arm.blur(); cal.prepend(arm);
      // the pad is opt-in: opening MIDI freezes Chrome for seconds on Windows, and doing it on Arm froze the tap counter
      // (Steve 2026-12-24: "stayed at 0 for several measures, then jumped to 30-40"). Turn it on once, before a pass.
      const pad = document.createElement("button"); pad.type = "button"; pad.style.cssText = css;
      pad.textContent = midiAsked ? "\u{1F3B9} on" : "\u{1F3B9}";
      pad.title = midiAsked ? "MIDI pad taps count" : "use the MIDI pad too (Chrome may pause a few seconds while it connects; do this before a pass)";
      pad.onclick = () => { pad.blur(); openMidi(); showCal("Pad connected (if Chrome asked, allow MIDI)."); }; cal.append(pad);
      // Publish, here too (Steve 2026-12-26: "the whole point was to move things out of the special utility"): the same
      // route as Recording Markup's button, only on Steve's click and after a confirm. Everything edit mode does is saved
      // as it happens (passes, ratings, sound), so there is no unsaved state to check first.
      const pub = document.createElement("button"); pub.type = "button";
      pub.style.cssText = css + ";color:#6fcf7f;border-color:#6fcf7f;line-height:1.25";   // shaped like its neighbours (Steve: "a little weird")
      pub.innerHTML = "⇧<br>Publish"; pub.title = "put everything saved on the public site (both repos); asks first";
      pub.onclick = async () => {
        pub.blur();
        if (!confirm("Publish to the public site?\n\nThe saved markup and the site pages go to both repos; live in 1 to 3 minutes.")) return;
        pub.disabled = true; pub.innerHTML = "⇧<br>wait...";
        try {
          const j = await (await fetch("/publish", {method: "POST"})).json();
          if (j.ok) say("Published " + j.stamp + ": " + (j.log || []).join("; "));
          else say("PUBLISH FAILED: " + j.error + " " + (j.log || []).join("; "), true);
        } catch (e) { say("PUBLISH FAILED: " + e, true); }
        pub.disabled = false; pub.innerHTML = "⇧<br>Publish";
      };
      cal.append(pub);
      const dr = document.createElement("button"); dr.type = "button"; dr.style.cssText = css + (droneOpen ? ";border-color:#7aa2ff;color:#dde6ff" : "");
      dr.textContent = "\u{1F3B5}"; dr.title = "the drone: a note to hold under the tape (and keys to tap)";
      dr.onclick = () => { dr.blur(); droneOpen = !droneOpen; droneRender(); showCal(); }; cal.append(dr);
      cal.querySelectorAll("button").forEach(nofocus);
    };
    // Step 4, tap passes (Steve 2026-12-24 "how do I arm recording?"): Arm (or R), play, tap ; along with the tape.
    // Each tap lands at the tape's time minus Steve's calibrated delay; Stop saves the pass as its own JAMS file
    // (annotations/passes/) and it appears as a new lane. Merging passes into the master beats comes next.
    let armed = false, recTaps = [], recLane = null, target = "";   // target = the lane a pass records into ("" = the beats)
    // a gate lane (Steve 2026-12-26, frenchy-bass-envelope): hold ; (or a pad key) while the note sounds; each hold is
    // a region from the press to the release
    let gateMode = false, recOffs = [], held = null;
    const tapTime = ts => (au.currentTime || 0) - (performance.now() - ts) / 1000 - (((saved() || {}).ms) || 0) / 1000;
    const releaseTap = ts => {
      if (!gateMode || held == null) return;
      const t = tapTime(ts); recOffs[held] = Math.max(t, recTaps[held] + 0.02); held = null;
      recLane.durs = recTaps.map((s, k) => recOffs[k] != null ? recOffs[k] - s : 0); wave.lanes(visible());
    };
    const recordTap = ts => {
      const s = saved(), delay = (s && s.ms) || 0, lag = (performance.now() - ts) / 1000;
      const t = (au.currentTime || 0) - lag - delay / 1000;
      // say why a tap didn't count, so a silent counter never leaves Steve guessing (2026-12-24)
      if (au.paused) { showCal("Tap ignored: the tape is paused (press Space to play)."); return; }
      if (t < 0) return;
      recTaps.push(t); recLane.times = recTaps; recLane.empty = false;
      if (gateMode) { held = recTaps.length - 1; recLane.durs = recTaps.map((s, k) => recOffs[k] != null ? recOffs[k] - s : 0); }
      wave.lanes(visible()); showCal();
      if (countIn && recTaps.length >= 2) countIn = null;     // the guide steps aside once Steve is tapping
    };
    // Seamless punch-in with a guide click (Steve 2026-12-25: "jumping out of time is not musical; I want a lead-in"):
    // Arm never moves the playhead or stops the music. While armed, a guide click plays the known beats (the master lane,
    // or the beat lane covering this spot), with 4 lead-in clicks at the song's tempo before its very first beat, so the
    // first beat is never a surprise; the guide goes quiet as soon as Steve's own taps take over (2 taps).
    let countIn = null;
    function startCountIn() {
      const now = au.currentTime || 0;
      // the lane whose next beat comes soonest after the playhead (2026-12-24: Bee's lane was listed first)
      const nextOf = l => l.times.find(t => t > now + 0.05);
      const cands = lanes.filter(l => l !== recLane && !l.kind && !l.empty && l.times.length > 8 && !/^tap pass/.test(l.name) && nextOf(l) != null);
      const src = cands.sort((a, b) => nextOf(a) - nextOf(b))[0];
      if (!src) return;
      const ts = src.times, gaps = ts.slice(0, 5).map((t, i, a) => i ? t - a[i - 1] : null).filter(g => g);
      const g = gaps.length ? gaps.sort((a, b) => a - b)[gaps.length >> 1] : 0.5;
      const lead = [4, 3, 2, 1].map(n => ts[0] - n * g);    // lead-in before the song's first beat
      countIn = {times: lead.concat(ts).filter(t => t > now), click: true};
      sched.clear();
    }
    async function toggleArm() {
      if (!armed) {
        armed = true; recTaps = []; recOffs = []; held = null; tapHook = recordTap;
        if (!target) target = (lanes.find(l => / beats/.test(l.name) && !/^tap pass/.test(l.name)) || {}).name || "beats";
        gateMode = ((lanes.find(l => l.name === target) || {}).kind === "gate");
        recLane = {name: "● rec → " + target, color: "#ff5c5c", hidden: false, click: false, times: recTaps, empty: false, kind: gateMode ? "gate" : undefined, durs: []};
        lanes.unshift(recLane); show(); showCal();
        startCountIn();
        return;
      }
      armed = false; tapHook = null; countIn = null;
      if (gateMode && held != null) releaseTap(performance.now());   // a key still down when stopping: release it now
      lanes = lanes.filter(l => l !== recLane);
      if (recTaps.length) {
        const s = saved();
        const r = await fetch("/annotations/pass", {method: "POST", headers: {"Content-Type": "application/json"},
          body: JSON.stringify(Object.assign({recording: au.dataset.file, taps: recTaps, delay_ms: (s && s.ms) || 0, device: "keyboard ; or pad", target},
            gateMode ? {offs: recTaps.map((t, k) => recOffs[k] != null ? recOffs[k] : t + 0.05)} : {}))});
        const res = await r.json();
        showCal(r.ok ? `Saved: ${res.taps} taps into ${res.target || "the beats"}.` : `Could not save the pass: ${res.error}`);
        index = await (await fetch("/annotations/index.json", {cache: "no-store"})).json();
        await safeLoad(au.dataset.file);
      } else { await safeLoad(au.dataset.file); showCal("Nothing tapped: no pass saved."); }
    }
    document.addEventListener("keydown", e => {
      if (on && !e.repeat && (e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest("input, textarea, select, [contenteditable]")) { e.preventDefault(); toggleArm(); }
    });
    let tapHook = null;                                       // while calibrating, every tap goes here (performance-clock ms)
    const tapKey = e => { if (e.key === ";" && tapHook && !e.repeat) { e.preventDefault(); tapHook(e.timeStamp); } };
    document.addEventListener("keydown", tapKey, true);
    document.addEventListener("keyup", e => { if (e.key === ";" && armed && gateMode) { e.preventDefault(); releaseTap(e.timeStamp); } }, true);
    // MIDI is opened only when a calibration or tap pass starts, never on page load: Chrome can stall for seconds
    // while it opens MIDI on Windows (Steve 2026-12-24: each reload froze Chrome about 10 s)
    let midiAsked = false;
    const openMidi = () => {
      if (midiAsked || !navigator.requestMIDIAccess) return; midiAsked = true;
      navigator.requestMIDIAccess().then(m => {
        const hook = i => { i.onmidimessage = ev => { const [st, , vel] = ev.data;
          if ((st & 0xf0) === 0x90 && vel > 0 && tapHook) tapHook(ev.timeStamp);
          else if (((st & 0xf0) === 0x80 || ((st & 0xf0) === 0x90 && vel === 0)) && armed && gateMode) releaseTap(ev.timeStamp); }; };
        m.inputs.forEach(hook); m.onstatechange = () => m.inputs.forEach(hook);
      }).catch(() => {});
    };
    function calibrate() {
      // the tape pauses: calibration is a plain, steady 4/4 click and nothing else (Steve 2026-12-24); it plays on after
      const wasPlaying = !au.paused; au.pause();
      const c = new AudioContext(), beat = 0.5, t0 = c.currentTime + 0.3, p0 = performance.now(), c0 = c.currentTime;
      const clicks = [];
      for (let i = 0; i < 12; i++) {                          // 4 count-in + 8 measured
        const at = t0 + i * beat, o = c.createOscillator(), gn = c.createGain();
        o.frequency.value = i % 4 === 0 ? 1800 : 1200;        // the one of each bar a little higher, like a metronome
        gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(0.6, at + 0.002); gn.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
        o.connect(gn).connect(c.destination); o.start(at); o.stop(at + 0.06);
        if (i >= 4) clicks.push(p0 + (at - c0) * 1000);       // when the click is due, on the same clock as key and MIDI events
      }
      const taps = [];
      tapHook = t => taps.push(t);
      showCal("Count-in: 4 clicks... then tap <b>;</b> on the next 8.");
      setTimeout(() => {
        tapHook = null; c.close(); if (wasPlaying) au.play();
        const d = clicks.map(ck => { const near = taps.filter(t => Math.abs(t - ck) < 250); return near.length ? near.reduce((a, b) => Math.abs(b - ck) < Math.abs(a - ck) ? b : a) - ck : null; }).filter(x => x !== null);
        if (d.length < 5) { showCal(`Only ${d.length} of 8 taps landed near a click: try again.`); return; }
        // throw out stumbles (Steve 2026-12-24): inside a run, the 2 taps furthest from the run's median are dropped;
        // across runs, the lowest and the highest run are dropped (once there are 5 or more) and the rest averaged
        const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
        const dm = [...d].sort((a, b) => a - b)[d.length >> 1];
        const kept = [...d].sort((a, b) => Math.abs(a - dm) - Math.abs(b - dm)).slice(0, Math.max(3, d.length - 2));
        const ms = Math.round(mean(kept)), sd = Math.round(Math.sqrt(mean(kept.map(x => (x - ms) ** 2))));
        const prev = saved();
        let runs = (prev && prev.runs) || (prev ? [65, 70, 85, 64, 44] : []);   // Steve's first runs, 2026-12-24 23:01 to 23:03 (the 6th, 70, is prev.ms)
        if (prev && !prev.runs) runs.push(prev.ms);
        runs = runs.concat(ms).slice(-10);
        const srt = [...runs].sort((a, b) => a - b), use = Math.round(mean(srt.length >= 5 ? srt.slice(1, -1) : srt));
        localStorage.setItem("zetaTapCal", JSON.stringify({ms: use, last: ms, sd, n: d.length, runs, at: new Date().toLocaleString()}));
        showCal();
      }, (0.3 + 12 * beat + 0.6) * 1000);
    }

    // Ratings in edit mode (Steve 2026-12-25): the song under the playhead shows every band rating; Steve sets his own
    // (frenchy, 0 to 10 in tenths) with a slider, and the tape's sound score (0 to 10). Saved to songs-master.json through
    // Recording Markup's server (/rate, /sound), which also rebuilds the site data, the same as Recording Markup's Save.
    const rate = document.createElement("div");
    rate.style.cssText = "display:none;align-items:center;gap:6px;flex-wrap:wrap;font:12px Segoe UI,sans-serif;color:#ccc";
    side.prepend(rate);
    let master = null, curKey = "";
    const isMoment = t => /^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:/i.test(t);
    // The review overview (Steve 2026-12-27, retirement checklist item 39): on the by Show list, in edit mode only, a dot
    // and counts on every tape, and a summary line on top. A song's three everyday passes: listened (listened through,
    // with Frenchy's rating and a sound score: the tape's or its own), timed (start confirmed), banter done. Green = every
    // song has all three; red = no song listened yet; yellow = in between; purple = a song still unidentified ("?").
    function overview(show) {
      document.querySelectorAll(".zov, #zov-sum").forEach(x => x.remove());
      if (!show || !master) return;
      const isM = t => /^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:/i.test(t);
      const tally = {green: 0, yellow: 0, red: 0, purple: 0};
      const st = sh => {
        const real = sh.songs.filter(x => !isM(x.title)), n = real.length;
        const L = real.filter(x => x.listened && (x.reviews || []).some(r => r.by === "frenchy") && (x.sound != null || sh.sound != null)).length;
        const T = real.filter(x => x.confirmed).length, B = real.filter(x => x.passes && x.passes.banter).length;
        const unk = real.some(x => /\?/.test(x.title));
        // banters still without an end (GL#57, Steve 2026-12-31: "we cannot use default lengths"): a tape isn't done until 0
        const E = sh.songs.filter(x => /^\s*\(?\s*banter/i.test(x.title) && !(x.end > x.start)).length;
        const dot = !n ? "white" : unk ? "purple" : L === n && T === n && B === n && !E ? "green" : real.some(x => x.listened) ? "yellow" : "red";
        return {n, L, T, B, E, dot};
      };
      const C = {green: "#7fe08f", yellow: "#ffd27a", red: "#ff8a8a", purple: "#c9a7ff", white: "#999"};
      document.querySelectorAll("details.show[data-file], .sideblk[data-file]").forEach(el => {
        const sh = master.shows.find(x => x.file === el.dataset.file); if (!sh) return;
        if (el.matches("details.show") && el.querySelector(".sideblk[data-file]")) return;    // its sides carry their own
        const r = st(sh); if (r.dot in tally) tally[r.dot]++;
        const b = document.createElement("span"); b.className = "zov";
        b.title = `${r.n} songs: ${r.L} listened (rated, sound), ${r.T} timed, ${r.B} banter done` + (r.E ? `; ${r.E} banter without an end (GL#57)` : "");
        b.style.cssText = "display:inline-flex;align-items:center;gap:5px;font:12px Segoe UI,sans-serif;color:#bbb;margin:0 8px;white-space:nowrap";
        b.innerHTML = `<span style="width:11px;height:11px;border-radius:50%;background:${C[r.dot]};display:inline-block"></span>` +
          `<span>\u{1F442}${r.L} \u23F1${r.T} \u{1F4AC}${r.B} / ${r.n}</span>` + (r.E ? `<span style="color:#ff9f1a" title="banters without an end (GL#57)">\u21E5${r.E}</span>` : "");
        const host = el.querySelector(":scope > summary") || el;
        host.insertBefore(b, host.firstChild);
      });
      const first = document.querySelector("details.show"); if (!first) return;
      const sum = document.createElement("div"); sum.id = "zov-sum";
      sum.style.cssText = "font:13px Segoe UI,sans-serif;color:#ccc;margin:8px 0;padding:6px 10px;border:1px solid #3a3f4d;border-radius:8px;background:#0b0d14";
      sum.innerHTML = `Review: <b style="color:${C.green}">${tally.green} done</b> \u00b7 <span style="color:${C.yellow}">${tally.yellow} in progress</span> \u00b7 ` +
        `<span style="color:${C.red}">${tally.red} not started</span>` + (tally.purple ? ` \u00b7 <span style="color:${C.purple}">${tally.purple} with an unidentified song</span>` : "") +
        ` <span style="color:#888">(\u{1F442} listened \u00b7 \u23F1 timed \u00b7 \u{1F4AC} banter, of the songs)</span>`;
      // above the View / filter bar (Steve 2026-12-27: "it should go above" it); the first show if there is no bar
      const fbar = document.querySelector(".fbar");
      if (fbar) fbar.parentNode.insertBefore(sum, fbar); else first.parentNode.insertBefore(sum, first);
      // every song and moment of every tape, with a filter (Recording Markup's "All markers"); a click plays it
      const box = document.createElement("div"); box.style.cssText = "margin-top:6px";
      box.innerHTML = `<input placeholder="find any song or moment on any tape, e.g. fire, banter, Prez" style="width:60%;font:13px Segoe UI,sans-serif;background:#141414;color:#ddd;border:0;border-radius:3px;padding:3px 6px">` +
        `<div class="zov-list" style="max-height:30vh;overflow:auto;margin-top:4px"></div>`;
      sum.appendChild(box);
      const inp = box.querySelector("input"), out = box.querySelector(".zov-list"), mm2 = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
      inp.addEventListener("keydown", e => e.stopPropagation());
      inp.oninput = () => { const qv = inp.value.trim().toLowerCase(); out.innerHTML = "";
        if (qv.length < 2) return;
        const hits = []; master.shows.forEach(sh => sh.songs.forEach(x => { if ((x.title + " " + sh.where + " " + sh.date).toLowerCase().includes(qv)) hits.push([sh, x]); }));
        out.innerHTML = hits.slice(0, 200).map(([sh, x], k) => `<div data-hit="${k}" style="cursor:pointer;padding:1px 4px">${sh.date} \u00b7 ${mm2(x.start)} \u00b7 ${x.title.replace(/</g, "&lt;")} <span style="color:#777">${sh.where}</span></div>`).join("") +
          (hits.length > 200 ? `<div style="color:#888">\u2026 ${hits.length - 200} more</div>` : "");
        out.querySelectorAll("[data-hit]").forEach(d => d.onclick = () => { const [sh, x] = hits[+d.dataset.hit];
          if (window.zetaPlayFrom) zetaPlayFrom(sh.file, x.start, `${sh.date} ${sh.where} \u00b7 ${x.title}`); }); };
    }

    // ---- Review mode (Steve 2026-12-27, GL#37; replaces Recording Markup's "Songs and moments" table, its "main
    // worksurface"). Edit mode has two modes, Review | Lanes; Review (default) shows the tape's songs and moments as rows
    // under the player: gold star, the ear battery (the five passes, tap for the ticks), the start time (type it, or
    // the fixed nudges -1 -0.5 +0.5 +1: "you need consistency when tuning timing"), the title, Frenchy's rating, play
    // from here, start = playhead, end = playhead for moments, remove. Every change saves at once through the server's
    // /save (the same route Recording Markup used), with its stale-tab guard.
    let mode = localStorage.getItem("zetaEditMode") || "review", openBat = -1, openNote = -1, litRow = -1, saving = null, pendingDraw = false;
    const modeBar = document.createElement("div"); modeBar.style.cssText = "display:flex;gap:4px";
    side.prepend(modeBar);
    const table = panel;                                     // the row under the player's top line
    // an Ableton-like look, the dark theme (Steve 2026-12-27: "the Ableton dark mode rather than the tan"; "lots of black with some outlines; more ableton-esque?"): mid-grey panels,
    // flat filled buttons with no outlines, a colour strip per row like Ableton's clip colours (songs blue, banter
    // violet, fire orange, notes yellow, flubs red, grooves teal), the playing row lit, orange for what is on
    table.classList.add("zrev");
    const abl = document.createElement("style");
    abl.textContent = `
      .zrev { background:#1e1e1e; border-radius:4px; padding:4px 6px !important; margin:4px 0; }
      .zrev table { border-collapse:separate !important; border-spacing:0 2px; }
      .zrev tr { background:#262626; }
      .zrev tr.alt { background:#232323; }
      .zrev tr.live { background:#2e3a48 !important; }
      .zrev td { padding:2px 3px; }
      .zrev td.strip { width:6px; padding:0; }
      .zrev button, .zrev select, .zrev input { border:0 !important; border-radius:3px !important; background:#3a3a3a !important; color:#cfcfcf !important; }
      .zrev button:hover { background:#4a4a4a !important; }
      .zrev input { background:#141414 !important; }
      .zrev input.ok { box-shadow: inset 3px 0 0 #7fd17f; }
      .zrev input.est { box-shadow: inset 3px 0 0 #d99a4e; }
      .zrev button.star { background:none !important; }
      .zrev .bat { white-space:nowrap; }
      .zrev .bat b { display:inline-block; width:6px; height:11px; margin-left:2px; background:#444; vertical-align:-1px; }
      .zrev .bat b.y { background:#ff9f1a; }`;
    document.head.appendChild(abl);
    const WHO = ["Frenchy", "Jonny", "Jeff", "N8", "Chris", "Drama", "Crowd"];
    const WHO_RE = /^\s*(frenchy|jonny|jeff|n8|chris|drama|crowd)(\s+said)?\s*:\s*/i;   // a name at the start of the words
    const WHO_OF = t => { const m = t.replace(/^\s*\(?\s*(?:banter|joke|note|moment|flub|fire|groove|quote)!*\s*:\s*/i, "").match(WHO_RE);
      return m ? WHO.find(w => w.toLowerCase() === m[1].toLowerCase()) : ""; };
    const KIND = t => { const m = t.match(/^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)/i), k = m ? m[1].toLowerCase() : "song";
      return {song: "#5ec4ff", banter: "#b28dd4", joke: "#b28dd4", quote: "#b28dd4", moment: "#b28dd4", fire: "#ff8a3d", note: "#e6d34a", flub: "#ff6b6b", groove: "#4fd1b8"}[k]; };
    const mmss = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
    const parseT = v => { const m = String(v).trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+(m[1] || 0)) * 60 + +m[2] : null; };
    function drawModes() {
      const pill = (k, w) => `<button type="button" data-mode="${k}" style="${css};margin-left:0;${mode === k ? "background:#759ef0;color:#000;border-color:#759ef0" : ""}">${w}</button>`;
      modeBar.innerHTML = pill("review", "Review") + pill("lanes", "Lanes");
      modeBar.querySelectorAll("button").forEach(b => { nofocus(b); b.onclick = () => setMode(b.dataset.mode); });
    }
    table.addEventListener("focusout", () => setTimeout(() => {
      if (pendingDraw && !(document.activeElement && table.contains(document.activeElement))) drawTable(); }, 0));
    function setMode(m) {
      mode = m; localStorage.setItem("zetaEditMode", m); drawModes();
      if (!on) return;
      if (m === "review") {
        heads.style.display = "none"; rate.style.display = "none"; wave.lanes([]); canvas.style.height = "";
        table.style.display = "block"; drawTable();
      } else {
        table.style.display = "none"; heads.style.display = "block"; rate.style.display = "flex"; show(); drawRate(true);
      }
    }
    const tapeNow = () => master && master.shows.find(x => x.file === au.dataset.file);
    async function saveTape(sh) {
      clearTimeout(saving);
      saving = setTimeout(async () => {
        const r = await fetch("/save", {method: "POST", headers: {"Content-Type": "application/json"},
          body: JSON.stringify({file: sh.file, rev: sh._rev, songs: sh.songs, sound: sh.sound, hidden: !!sh.hidden, who: "frenchy"})});
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) { say("\u2717 " + (j.error || r.status), true); await loadMaster(); drawTable(); return; }
        sh.songs = j.songs; sh._rev = j.rev; say("\u2713 saved " + j.stamp);
        const fe = document.activeElement;
        if (fe && table.contains(fe) && /INPUT|TEXTAREA|SELECT/.test(fe.tagName)) pendingDraw = true; else drawTable();
        overview(true);
      }, 600);
    }
    function drawTable() {
      if (!on || mode !== "review") return;
      pendingDraw = false;
      // keep the list where it was (Steve 2026-12-27: "the scroll suddenly jumps way up; very jarring"): every click
      // redraws the table, so its scroll position is carried over
      const keepScroll = (table.querySelector(".zscroll") || {}).scrollTop || 0;
      const sh = tapeNow();
      if (!sh) { table.innerHTML = `<div style="color:#999;padding:4px">Play a tape to review it.</div>`; return; }
      // a moment at the very same time as a song is part of that song (Steve 2026-12-27: "should the intro be part of the
      // song as opposed to before the song?"): it is listed under the song, not above it
      sh.songs.sort((a, b) => a.start - b.start || isMoment(a.title) - isMoment(b.title));
      const now = au.currentTime || 0;
      let n = 0;
      const sel = "font:12px Segoe UI,sans-serif;background:#111;color:#ddd;border:1px solid #555;border-radius:6px;padding:1px 3px";
      const nb = "font:12px Segoe UI,sans-serif;padding:1px 6px;border-radius:6px;border:1px solid #555;background:#0008;color:#ddd;cursor:pointer";
      const rows = sh.songs.map((x, i) => {
        const mo = isMoment(x.title), num = mo ? "" : ++n;
        const nextStart = (sh.songs[i + 1] || {}).start ?? 1e9, live = now >= x.start && now < nextStart;
        const P = x.passes || {}, checks = [!!x.listened, !!x.confirmed, !!P.banter, !!P.sections, !!P.beats], done = checks.filter(Boolean).length;
        const mine = (x.reviews || []).find(r => r.by === "frenchy"), cur = mine && mine.stars != null ? +mine.stars : null;
        const halves = Array.from({length: 21}, (_, k) => k / 2); if (cur != null && !halves.includes(cur)) halves.push(cur);
        // moments are rated too (Steve 2026-12-27: "I liked rating banter for the good ones")
        const rating = `<select data-i="${i}" data-f="stars" title="your rating" style="${sel}"><option value="">unrated</option>` +
          halves.sort((a, b) => b - a).map(v => `<option value="${v}"${v === cur ? " selected" : ""}>${v}</option>`).join("") + `</select>`;
        const bat = mo ? "" : `<button type="button" class="bat" data-bat="${i}" title="review passes: ${done} of 5 (tap for the ticks)" style="${nb}">\u{1F442}${checks.map(c => `<b class="${c ? "y" : ""}"></b>`).join("")}</button>`;
        const batRow = i === openBat && !mo ? `<tr><td class="strip" style="background:${KIND(x.title)}"></td><td></td><td colspan="9" style="padding:2px 0 6px">` +
          [["listened", "listened through"], ["timed", "start right"], ["banter", "banter done"], ["sections", "sections done"], ["beats", "beats tapped"]]
            .map(([k, w], j) => `<label style="margin-right:10px;white-space:nowrap"><input type="checkbox" data-pass="${i}:${k}"${checks[j] ? " checked" : ""}> ${w}</label>`).join("") +
          `<label title="sound quality of this song only, when it differs from the rest of the tape (rare)">sound quality, this song <select data-i="${i}" data-f="sound" style="${sel}"><option value="">same as the tape${sh.sound != null ? " (" + sh.sound + ")" : ""}</option>` +
            Array.from({length: 11}, (_, k) => 10 - k).map(v => `<option value="${v}"${x.sound === v ? " selected" : ""}>${v}</option>`).join("") + `</select></label>` +
          `<div style="display:flex;gap:6px;margin-top:4px"><input data-i="${i}" data-f="comment" placeholder="your comment with the rating" value="${((mine && mine.text) || "").replace(/"/g, "&quot;")}" style="${sel};flex:2">` +
          `<input data-i="${i}" data-f="credits" placeholder="credits: guest or different line-up" value="${(x.credits || "").replace(/"/g, "&quot;")}" style="${sel};flex:1"></div></td></tr>` : "";
        return `<tr class="${live ? "live" : i % 2 ? "alt" : ""}"><td class="strip" style="background:${KIND(x.title)}"></td>` +
          `<td><button type="button" class="star" data-gold="${i}" title="gold" style="${nb};color:${x.gold ? "#ff9f1a" : "#666"} !important">\u2605</button></td>` +
          `<td>${bat}</td>` +
          `<td><input class="${x.confirmed ? "ok" : "est"}" data-i="${i}" data-f="start" value="${mmss(x.start)}" title="start (m:ss.s); type and press Enter. Green edge: start right; brown: estimated" style="${sel};width:5.2em"></td>` +
          `<td style="color:#9ab;text-align:right">${num || `<select data-kindof="${i}" title="kind of moment" style="${sel}">` +
             ["Banter", "Fire", "Note", "Flub", "Groove", "Quote"].map(k => `<option${x.title.toLowerCase().startsWith(k.toLowerCase()) ? " selected" : ""}>${k}</option>`).join("") + `</select>`}</td>` +
          `<td style="width:100%"><input data-i="${i}" data-f="title" value="${x.title.replace(/"/g, "&quot;")}" style="${sel};width:100%;font-weight:${mo ? 400 : 700}"></td>` +
          // who said it: only on talk (banter, quotes, jokes) or where a name is already written (Steve 2026-12-27: "why
          // does Fire! have a who?")
          `<td style="white-space:nowrap">${mo ? (() => { const who = WHO_OF(x.title);       // shows who is already named in the text (Steve 2026-12-27)
             if (!who && !/^\s*\(?\s*(banter|quote|joke)/i.test(x.title)) return rating;
             return `<select data-who="${i}" title="who said it (written into the text as 'Name said:')" style="${sel}"><option value="">\u{1F5E3} who</option>` +
             WHO.map(w => `<option${w === who ? " selected" : ""}>${w}</option>`).join("") + `</select> ` + rating; })() : rating}</td>` +
          `<td style="white-space:nowrap"><button type="button" data-play="${i}" title="play from here" style="${nb}">\u25B6</button>` +
            [-1, -0.5, 0.5, 1].map(d => `<button type="button" data-nudge="${i}:${d}" style="${nb}">${d > 0 ? "+" : ""}${d}</button>`).join("") +
            `<button type="button" data-here="${i}" title="start = the playhead" style="${nb}">\u2193now</button>` +
            (mo ? "" : `<button type="button" data-atstart="${i}" title="a moment exactly at this song's start (the kind picked in the toolbar), part of the song" style="${nb}">\u2795\u{1F4AC}</button>`) +
            (mo ? `<button type="button" data-end="${i}" title="this moment ends at the playhead${x.end ? " (now " + mmss(x.end) + ")" : ""}" style="${nb}">\u21E5${x.end ? mmss(x.end) : "end"}</button>` +
              `<button type="button" data-endsong="${i}" title="this moment ends where the song ends (the next song's start): a whole song as a highlight" style="${nb}">\u21E5song</button>` : "") +
            (mo && /^\s*\(?\s*(banter|quote|joke)/i.test(x.title) ? `<button type="button" data-note="${i}" title="the full transcript of this moment${x.note ? " (written)" : ""}" style="${nb}${x.note ? ";color:#ff9f1a !important" : ""}">\u{1F4DD}</button>` : "") +
            `<button type="button" data-del="${i}" title="remove" style="${nb}">\u2715</button></td></tr>` + batRow +
          (i === openNote ? `<tr><td class="strip" style="background:${KIND(x.title)}"></td><td colspan="10" style="padding:3px 0 6px">` +
            `<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin-bottom:3px">` +
            WHO.map(w => `<button type="button" data-say="${w}" style="${nb}">${w}</button>`).join("") +
            `<button type="button" data-back3 title="play the last 3 seconds again (Ctrl+Space in the box)" style="${nb}">\u27F23</button>` +
            `<button type="button" data-pp2 title="play or pause" style="${nb}">\u23EF</button>` +
            `<span style="color:#888;margin-left:6px">one line per speaker; saves as you go</span></div>` +
            `<textarea data-notebox="${i}" rows="6" style="width:100%;box-sizing:border-box;font:13px Segoe UI,sans-serif;background:#141414;color:#ddd;border:0;border-radius:3px;padding:6px">${(x.note || "").replace(/</g, "&lt;")}</textarea></td></tr>` : "");
      }).join("");
      const kinds = ["Banter", "Fire", "Note", "Flub", "Groove"];
      const tp = [["\u23EE", "prev", "previous song or moment"], ["-10", -10], ["-5", -5], ["-1", -1], ["\u23EF", "pp", "play or stop"], ["+1", 1], ["+5", 5], ["+10", 10], ["\u23ED", "next", "next song or moment"]]
        .map(([w, k, tt]) => `<button type="button" data-tp="${k}" title="${tt || (k > 0 ? k + " s ahead" : -k + " s back")}" style="${nb};min-width:2.6em">${w}</button>`).join("");
      table.innerHTML = `<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin:2px 0 4px">${tp}` +
        `<span data-clock style="margin-left:10px;font:13px Segoe UI,sans-serif;font-variant-numeric:tabular-nums;color:#ddd"></span>` +
        // the tape's badges (Recording Markup's RECORDING line: tracked, listened, gold, special credits)
        (() => { const real = sh.songs.filter(x => !isMoment(x.title)), c = f => real.filter(f).length;
          return `<span style="margin-left:auto;color:#aaa;font:12px Segoe UI,sans-serif;white-space:nowrap">\u23F1 ${c(x => x.confirmed)}/${real.length} tracked \u00b7 ` +
            `\u{1F442} ${c(x => x.listened)}/${real.length} listened \u00b7 \u2605 ${c(x => x.gold)} gold \u00b7 \u{1F465} ${c(x => x.credits)} credits</span>`; })() + `</div>` +
        `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:4px 0">` +
        `<button type="button" data-add="song" style="${nb}">\u2795 song here</button>` +
        `<button type="button" data-add="moment" style="${nb}">\u2795 moment here</button><select data-kind style="${sel}">${kinds.map(k => `<option>${k}</option>`).join("")}</select>` +
        `<button type="button" data-add="quick" title="banter here, words later" style="${nb}">\u{1F4AC}? quick banter</button>` +
        `<span style="margin-left:auto" title="sound quality of the whole tape, 0 to 10; every song uses it unless it has its own">sound quality <select data-tape="sound" style="${sel}"><option value="">--</option>${Array.from({length: 11}, (_, k) => 10 - k).map(v => `<option value="${v}"${sh.sound === v ? " selected" : ""}>${v}</option>`).join("")}</select></span>` +
        `<label title="hidden: kept here, left off every public page"><input type="checkbox" data-tape="hidden"${sh.hidden ? " checked" : ""}> \u{1F648}</label>` +
        `<button type="button" data-copy="name" title="copy the recording's date and place" style="${nb}">\u{1F4CB} name</button>` +
        `<button type="button" data-copy="all" title="copy everything about this recording, as plain text" style="${nb}">\u{1F4CB} all</button>` +
        `<a href="https://docs.google.com/spreadsheets/d/1-vog95VYSZ7K9SgIcoUjwi74c59xaVGTN0FVwRSzdjE/edit" target="zetavotes" title="the Zeta votes Google Sheet" style="${nb};text-decoration:none">\u{1F4CA} votes</a>` +
        `<button type="button" data-quit title="stop the local server (start it again with scripts\\recording-markup.cmd)" style="${nb}">\u23FB</button></div>` +
        `<div class="zscroll" style="max-height:38vh;overflow:auto"><table style="border-collapse:collapse;width:100%;font:13px Segoe UI,sans-serif;color:#ddd">${rows}</table></div>`;
      const T = table, songs = sh.songs, changed = () => saveTape(sh);
      const zs = T.querySelector(".zscroll"); if (zs) zs.scrollTop = keepScroll;
      T.querySelectorAll("button").forEach(nofocus);
      T.querySelectorAll("input, select").forEach(x => x.addEventListener("keydown", e => e.stopPropagation()));
      T.querySelectorAll("[data-gold]").forEach(b => b.onclick = () => { const x = songs[b.dataset.gold]; x.gold = !x.gold; changed(); drawTable(); });
      T.querySelectorAll("[data-bat]").forEach(b => b.onclick = () => { openBat = openBat === +b.dataset.bat ? -1 : +b.dataset.bat; drawTable(); });
      T.querySelectorAll("[data-pass]").forEach(c => c.onchange = () => { const [i, k] = c.dataset.pass.split(":"), x = songs[i];
        if (k === "listened") x.listened = c.checked; else if (k === "timed") x.confirmed = c.checked;
        else { x.passes = Object.assign({}, x.passes, {[k]: c.checked}); }
        changed(); drawTable(); });
      T.querySelectorAll("[data-f]").forEach(inp => {
        const i = +inp.dataset.i, f = inp.dataset.f, x = songs[i];
        if (inp.tagName === "SELECT") inp.onchange = () => { inp.blur();
          if (f === "stars") { const rv = (x.reviews || []).filter(r => r.by !== "frenchy"), old = (x.reviews || []).find(r => r.by === "frenchy");
            if (inp.value !== "" || (old && old.text)) rv.push({by: "frenchy", stars: inp.value === "" ? null : +inp.value, text: (old && old.text) || "", at: localDay()});
            x.reviews = rv; }
          if (f === "sound") { if (inp.value === "") delete x.sound; else x.sound = +inp.value; }
          changed(); };
        else inp.addEventListener("keydown", e => { if (e.key !== "Enter") return; inp.blur(); });
        if (inp.tagName === "INPUT") inp.onchange = () => {
          if (f === "start") { const t = parseT(inp.value); if (t == null) { inp.style.borderColor = "#f66"; return; } x.start = Math.round(t * 10) / 10; x.confirmed = true; }
          if (f === "title") { if (!inp.value.trim()) return; x.title = inp.value.trim(); }
          if (f === "credits") { if (inp.value.trim()) x.credits = inp.value.trim(); else delete x.credits; }
          if (f === "comment") { const rv = (x.reviews || []).filter(r => r.by !== "frenchy"), me = (x.reviews || []).find(r => r.by === "frenchy") || {by: "frenchy", stars: null};
            rv.push(Object.assign({}, me, {text: inp.value.trim(), at: me.at || localDay()})); x.reviews = rv; }
          changed(); drawTable(); };
      });
      T.querySelectorAll("[data-kindof]").forEach(c => c.onchange = () => { const x = songs[c.dataset.kindof];
        x.title = x.title.replace(/^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:\s*/i, c.value + ": "); changed(); drawTable(); });
      // who said it: "Kind: Name said: words" (the form of the 150-odd banter lines already in the archive); picking a
      // name replaces the one already there, or puts it right after the kind; picking "who" takes it out
      T.querySelectorAll("[data-who]").forEach(c => c.onchange = () => { const x = songs[c.dataset.who];
        const m = x.title.match(/^(\s*\(?\s*(?:banter|joke|note|moment|flub|fire|groove|quote)!*\s*:\s*)(.*)$/i) || ["", "", x.title];
        let rest = m[2].replace(WHO_RE, "");
        x.title = m[1] + (c.value ? c.value + " said: " : "") + rest; changed(); drawTable();   // the archive's own form: "Name said:"
        const inp = T.querySelector(`[data-i="${c.dataset.who}"][data-f="title"]`); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } });
      T.querySelectorAll("[data-note]").forEach(b => b.onclick = () => { openNote = openNote === +b.dataset.note ? -1 : +b.dataset.note; drawTable();
        const box = table.querySelector("[data-notebox]"); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } });
      const nbx = T.querySelector("[data-notebox]");
      if (nbx) {
        const x = songs[+nbx.dataset.notebox]; let nt = null;
        const back3 = () => { au.currentTime = Math.max(0, (au.currentTime || 0) - 3); au.play(); };
        nbx.addEventListener("keydown", e => { e.stopPropagation(); if (e.ctrlKey && e.code === "Space") { e.preventDefault(); back3(); } });
        nbx.addEventListener("input", () => { x.note = nbx.value; clearTimeout(nt); nt = setTimeout(changed, 900); });
        T.querySelectorAll("[data-say]").forEach(b => b.onclick = () => { const v = nbx.value.replace(/\s+$/, "");
          nbx.value = (v ? v + "\n" : "") + b.dataset.say + ": "; x.note = nbx.value; changed(); nbx.focus(); nbx.setSelectionRange(nbx.value.length, nbx.value.length); });
        const b3 = T.querySelector("[data-back3]"); if (b3) b3.onclick = () => { back3(); nbx.focus(); };
        const p2 = T.querySelector("[data-pp2]"); if (p2) p2.onclick = () => { au.paused ? au.play() : au.pause(); nbx.focus(); };
      }
      T.querySelectorAll("[data-play]").forEach(b => b.onclick = () => { au.currentTime = songs[b.dataset.play].start; au.play(); });
      // the row being worked on lights its stretch of the waveform, up to the next row's start (checklist row 41)
      T.onfocusin = T.onclick = e => { const tr = e.target.closest && e.target.closest("tr"), d = tr && tr.querySelector("[data-del]");
        if (!d) return; const i = +d.dataset.del, x = songs[i]; if (!x) return; litRow = i;
        const nx = songs.find((y, k) => k > i && y.start > x.start);
        wave.select(x.start, x.end || (nx ? nx.start : (au.duration || x.start + 30))); };
      if (litRow >= 0 && !songs[litRow]) { litRow = -1; wave.select(null); }
      T.querySelectorAll("[data-nudge]").forEach(b => b.onclick = () => { const [i, d] = b.dataset.nudge.split(":"), x = songs[i];
        x.start = Math.max(0, Math.round((x.start + +d) * 10) / 10); x.confirmed = true; au.currentTime = x.start; changed(); drawTable(); });
      // a moment exactly at a song's start (Steve 2026-12-27: "a Banter: introduction right at the exact moment Prez starts")
      T.querySelectorAll("[data-atstart]").forEach(b => b.onclick = () => { const i = +b.dataset.atstart, x = songs[i];
        const what = prompt(T.querySelector("[data-kind]").value + " at " + mmss(x.start) + " (the start of " + x.title + "):"); if (!what) return;
        songs.splice(i + 1, 0, {title: T.querySelector("[data-kind]").value + ": " + what.trim(), start: x.start, confirmed: true}); changed(); drawTable(); });
      T.querySelectorAll("[data-here]").forEach(b => b.onclick = () => { const x = songs[b.dataset.here]; x.start = Math.round((au.currentTime || 0) * 10) / 10; x.confirmed = true; changed(); drawTable(); });
      // a whole song as a highlight without catching the moment by ear (Steve 2026-12-28: pressing the next song's
      // number starts it playing, so the end button then catches the wrong spot)
      T.querySelectorAll("[data-endsong]").forEach(b => b.onclick = () => { const x = songs[+b.dataset.endsong];
        const nx = songs.find(y => y.start > x.start + 1 && !isMoment(y.title));
        x.end = nx ? nx.start : Math.round((au.duration || x.start) * 10) / 10; changed(); drawTable(); });
      T.querySelectorAll("[data-end]").forEach(b => b.onclick = () => { const x = songs[b.dataset.end]; const t = Math.round((au.currentTime || 0) * 10) / 10; if (t > x.start) { x.end = t; changed(); drawTable(); } });
      T.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { const x = songs[b.dataset.del]; if (!confirm("Remove \u201c" + x.title + "\u201d?")) return; songs.splice(+b.dataset.del, 1); changed(); drawTable(); });
      T.querySelectorAll("[data-add]").forEach(b => b.onclick = () => {
        const t = Math.round((au.currentTime || 0) * 10) / 10, k = b.dataset.add;
        let title = k === "quick" ? "Banter: ?" : prompt(k === "song" ? "Song title:" : "What happens here?");
        if (!title) return;
        if (k === "moment") title = T.querySelector("[data-kind]").value + ": " + title;
        const nw = {title, start: t, confirmed: true}; songs.push(nw); changed(); drawTable();
        // straight into its text box, the cursor at the end ("?" selected for a quick banter), so typing just goes on
        const k2 = songs.indexOf(nw), box = table.querySelector(`[data-i="${k2}"][data-f="title"]`);
        if (box) { box.focus(); const q2 = box.value.lastIndexOf("?"); if (k === "quick" && q2 >= 0) box.setSelectionRange(q2, q2 + 1); else box.setSelectionRange(box.value.length, box.value.length); } });
      const copy = async (text, what) => { try { await navigator.clipboard.writeText(text); say("\u2713 copied " + what); } catch (_) { prompt("Copy:", text); } };
      T.querySelectorAll("[data-copy]").forEach(b => b.onclick = () => {
        if (b.dataset.copy === "name") return copy(`${sh.date} ${sh.where}`, "the name");
        const real = songs.filter(s2 => !isMoment(s2.title)), L = [`${sh.date} ${sh.where}`, `file: ${sh.file}`, `length: ${mmss(sh.duration || 0)}`,
          `sound: ${sh.sound != null ? sh.sound + "/10" : "unrated"}`, ...(sh.note ? [`note: ${sh.note}`] : []), `${real.length} songs, ${songs.length - real.length} moments`, ""];
        for (const s2 of songs) { const mo2 = isMoment(s2.title), P2 = s2.passes || {};
          const flags = mo2 ? [] : [s2.confirmed ? "time checked" : "time estimated", s2.listened ? "listened" : "", P2.banter ? "banter done" : "", s2.gold ? "gold" : ""].filter(Boolean);
          L.push(`${(mmss(s2.start) + (s2.end > s2.start ? " to " + mmss(s2.end) : "")).padEnd(17)}${mo2 ? "  -> " : ""}${s2.title}${flags.length ? "  [" + flags.join(", ") + "]" : ""}`);
          for (const r of s2.reviews || []) L.push(`${"".padEnd(19)}${r.by}: ${r.stars != null ? r.stars + "/10" : ""}${r.text ? " " + r.text : ""}`);
          if (s2.credits) L.push(`${"".padEnd(19)}credits: ${s2.credits}`); }
        copy(L.join("\n"), "everything"); });
      T.querySelectorAll("[data-tp]").forEach(b => b.onclick = () => { const k = b.dataset.tp, now = au.currentTime || 0;
        if (k === "pp") { au.paused ? au.play() : au.pause(); return; }
        if (k === "prev" || k === "next") { const T2 = songs.map(x => x.start);
          const t = k === "next" ? T2.find(x => x > now + 0.3) : T2.filter(x => x < now - 2).pop();
          au.currentTime = t != null ? t : k === "next" ? now : 0; return; }
        au.currentTime = Math.max(0, Math.min(au.duration || 1e9, now + +k)); });
      tick();
      const q = T.querySelector("[data-quit]"); if (q) q.onclick = async () => { if (!confirm("Stop the local server? Edit mode stops saving until it is started again.")) return;
        await fetch("/quit", {method: "POST"}).catch(() => {}); say("server stopped", true); };
      T.querySelectorAll("[data-tape]").forEach(c => c.onchange = () => {
        if (c.dataset.tape === "sound") sh.sound = c.value === "" ? null : +c.value; else sh.hidden = c.checked;
        changed(); });
    }
    // the clock in tenths, the length and the time left (Recording Markup's "3:24.0 / 19:20.3  -15:56.3 left")
    function tick() { const c = table.querySelector("[data-clock]"); if (!c) return; const t = au.currentTime || 0, d = au.duration || 0;
      c.textContent = `${mmss(t)} / ${mmss(d)}   \u2212${mmss(Math.max(0, d - t))} left`; }
    au.addEventListener("timeupdate", () => { if (on && mode === "review") tick(); });
    au.addEventListener("timeupdate", () => { if (on && mode === "review" && document.activeElement && !table.contains(document.activeElement)) {
      const sh = tapeNow(); if (!sh) return; const now = au.currentTime || 0;
      const rows = table.querySelectorAll("table > tbody > tr, table > tr"); let r = 0;
      sh.songs.forEach((x, i) => { const live = now >= x.start && now < ((sh.songs[i + 1] || {}).start ?? 1e9); const tr = rows[r++]; if (tr) { tr.classList.toggle("live", live); tr.classList.toggle("alt", !live && i % 2 === 1); } if (i === openBat) r++; if (i === openNote) r++; }); } });

    async function loadMaster() { master = await (await fetch("/songs.json", {cache: "no-store"})).json(); curKey = ""; }
    function songNow() {
      const show = master && master.shows.find(s => s.file === au.dataset.file); if (!show) return [null, null];
      const t = au.currentTime || 0, songs = show.songs.filter(x => !isMoment(x.title)).sort((a, b) => a.start - b.start);
      return [show, songs.filter(x => x.start <= t + 0.5).pop() || null];
    }
    function drawRate(force) {
      if (!on || !master) return;
      const [show, song] = songNow(), key = (show ? show.file : "") + "|" + (song ? song.start : "");
      if (key === curKey && !force) return; curKey = key;
      if (!show) { rate.innerHTML = ""; return; }
      const revs = (song && song.reviews) || [], mine = revs.find(r => r.by === "frenchy");
      const others = revs.filter(r => r.by !== "frenchy" && r.stars != null).map(r => `${r.by} ${r.stars}`).join(" · ");
      // dropdowns, not sliders (Steve 2026-12-25): ratings in half steps 0 to 10, plus his exact value if it has tenths
      const cur = mine && mine.stars != null ? +mine.stars : null, snd = show.sound != null ? +show.sound : null;
      const halves = Array.from({length: 21}, (_, k) => k / 2);
      if (cur != null && !halves.includes(cur)) halves.push(cur);
      const opts = (vals, sel) => `<option value="">not rated</option>` + vals.sort((a, b) => b - a).map(x => `<option value="${x}"${x === sel ? " selected" : ""}>${x}</option>`).join("");
      const sel = "font:12px Segoe UI,sans-serif;background:#111;color:#ddd;border:1px solid #666;border-radius:6px;padding:1px 4px";
      rate.innerHTML = (song ? `<div style="width:100%;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">\u2605 ${song.title}</div>` +
        `<label title="your rating of this song">me <select data-k="stars" style="${sel}">${opts(halves, cur)}</select></label>` +
        (others ? `<span style="color:#999">${others}</span>` : "") : `<div style="color:#999">no song here</div>`) +
        `<label title="the tape's sound quality">\u{1F50A} <select data-k="sound" style="${sel}">${opts(Array.from({length: 11}, (_, k) => k), snd)}</select></label>`;
      rate.querySelectorAll("select").forEach(inp => {
        inp.addEventListener("change", async () => {
          inp.blur(); if (inp.value === "") return;
          const body = inp.dataset.k === "stars" ? {file: show.file, start: song.start, stars: +inp.value, by: "frenchy"} : {file: show.file, sound: +inp.value};
          const r = await fetch(inp.dataset.k === "stars" ? "/rate" : "/sound", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
          const res = await r.json();
          say(r.ok ? `Saved: ${res.what}.` : `Could not save: ${res.error}`, !r.ok);
          await loadMaster(); drawRate(true);
        });
        inp.addEventListener("keydown", e => e.stopPropagation());   // keys pick in the dropdown, not move the tape
      });
    }
    setInterval(() => drawRate(false), 500);

    // clicks: Web Audio, scheduled a little ahead of the playhead so they land on time
    let ctx = null; const sched = new Set();
    au.addEventListener("seeked", () => sched.clear());
    setInterval(() => {
      const all = countIn ? lanes.concat([countIn]) : lanes;        // the count-in clicks ride along with the lanes
      if (!on || au.paused || !all.some(l => l.click)) return;
      ctx = ctx || new AudioContext(); if (ctx.state === "suspended") ctx.resume();
      const now = au.currentTime, rate = au.playbackRate || 1, ahead = 0.15;
      all.forEach((l, li) => {
        if (!l.click) return;
        l.times.forEach((t, k) => {
          const key = li + ":" + k;
          if (t < now || t > now + ahead || sched.has(key)) return;
          sched.add(key);
          const at = ctx.currentTime + (t - now) / rate, o = ctx.createOscillator(), gn = ctx.createGain();
          o.frequency.value = 1500;                 // one steady click (Steve 2026-12-24: a changing tone is not musical; accents come with bar 1)
          gn.gain.setValueAtTime(0.0001, at); gn.gain.exponentialRampToValueAtTime(0.5, at + 0.002); gn.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
          o.connect(gn).connect(ctx.destination); o.start(at); o.stop(at + 0.05);
        });
      });
    }, 25);
  }
})();
