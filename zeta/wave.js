// Zeta timeline: a waveform of the whole tape with the songs and moments marked on it, like Ableton or
// SoundCloud (Steve 2026-12-05). Used by the Tapes page player bar and by Steve's Recording Markup.
//   const w = ZetaWave(canvas, audio);  w.load(peaksUrl);  w.marks([{t, label, kind: "song"|"est"|"moment"|"note"|"fire", len}])  len: fire 30 s by default, others 0 (no span)
// Peaks come from scripts/make_peaks.py in the vov1607 project (zeta/peaks/<tape>.json, 0 to 100).
// Zoom (Steve 2026-12-05): mouse wheel zooms around the pointer, Shift+wheel or dragging pans. While zoomed in, the
// view follows the playhead. Buttons in the top-right corner (Steve 2026-12-06, replacing double-click, which also
// counted as two clicks and made the playhead jump): + zoom in, - zoom out, Fit (the whole tape).
window.ZetaWave = function (canvas, audio) {
  const g = canvas.getContext("2d");
  // the zoom buttons sit over the canvas's top-right corner, in a wrapper that takes the canvas's place
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:relative";
  canvas.parentNode.insertBefore(wrap, canvas); wrap.appendChild(canvas);
  const bar = document.createElement("div");
  bar.className = "wzoom";                                  // phones move it to the bottom right (zeta.css)
  bar.style.cssText = "position:absolute;right:2px;top:16px;display:flex;gap:3px;z-index:2";
  bar.innerHTML = [["in", "+", "zoom in (or mouse wheel)"], ["out", "&minus;", "zoom out"], ["all", "&#10530; Fit", "zoom to fit: show the whole tape"]]
    .map(([k, t, tip]) => `<button type="button" data-z="${k}" title="${tip}" style="font:12px Segoe UI,sans-serif;padding:1px 8px;` +
         `border-radius:6px;border:1px solid #666;background:#000b;color:#ddd;cursor:pointer;line-height:1.4">${t}</button>`).join("");
  wrap.appendChild(bar);

  let peaks = null, dur = 0, marks = [], lanes = [], hoverX = -1, queued = false, sel = null;
  let bubbles = [], pinTip = null;                          // comment bubbles as last drawn; the one tapped open (phones)   // sel = [t0, t1] lit (edit mode)
  let gutter = 0;                                           // css px on the left for lane headers (edit mode, Ableton style)
  const LANE = 24;                                          // css px per lane row
  let v0 = 0, v1 = 0;                                       // visible window in seconds; v1 = 0 means the whole tape
  let drag = null, dragged = false, pending = null;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const length = () => audio.duration || dur || 1;
  const view = () => v1 > v0 ? [v0, v1] : [0, length()];
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

  function clampView(a, b) {
    const L = length(), w = Math.max(5, Math.min(L, b - a));  // never narrower than 5 s
    a = Math.max(0, Math.min(L - w, a));
    if (w >= L - 0.01) { v0 = v1 = 0; } else { v0 = a; v1 = a + w; }
  }

  function draw() {
    queued = false;
    const dpr = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect();
    if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) {
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    }
    // lanes (edit mode) get their own strip under the waveform, so the waveform shrinks instead of being covered
    const laneH = lanes.length * LANE * dpr;               // every lane keeps its row (hidden = empty row), like Ableton
    const W = canvas.width, H = canvas.height, top = 19 * dpr, bot = 14 * dpr + laneH, mid = top + (H - top - bot) / 2;
    const half = (H - top - bot) / 2, accent = css("--accent") || "#759ef0";
    g.clearRect(0, 0, W, H);
    const G = gutter * dpr, WW = W - G;                     // the time axis runs from G to W
    if (!peaks) { g.fillStyle = "#555"; g.font = `${11 * dpr}px Segoe UI, sans-serif`; g.fillText("loading the waveform...", 6 * dpr, mid); return; }
    // follow the playhead while zoomed in and playing
    const now = audio.currentTime || 0;
    if (v1 > v0 && !audio.paused && !drag && (now > v1 || now < v0)) clampView(now - (v1 - v0) * 0.1, now + (v1 - v0) * 0.9);
    const [a, b] = view(), span = b - a, X = t => G + (t - a) / span * WW, L = length();
    const n = peaks.length, pos = X(now);
    // one bar per pixel column: the loudest peak that falls in it
    const cols = Math.max(1, Math.floor(WW / Math.max(1, dpr)));
    for (let c = 0; c < cols; c++) {
      const t0 = a + c / cols * span, t1 = a + (c + 1) / cols * span;
      let i0 = Math.floor(t0 / L * n), i1 = Math.max(i0 + 1, Math.ceil(t1 / L * n)), p = 0;
      for (let i = i0; i < i1 && i < n; i++) p = Math.max(p, peaks[i] || 0);
      const x = G + c / cols * WW, h = Math.max(1, p / 100 * half);
      g.fillStyle = x < pos ? accent : "#4d4d4d";
      g.fillRect(x, mid - h, Math.max(1, WW / cols - 0.4), 2 * h);
    }
    // the selected song lit, as in Recording Markup (Steve 2026-12-27, retirement checklist row 41)
    if (sel) { g.fillStyle = "rgba(255,159,26,0.16)"; g.fillRect(X(sel[0]), top, Math.max(2, X(sel[1]) - X(sel[0])), H - top - bot); }
    // markers: songs as lines with a label on top, moments as an icon underneath
    g.font = `700 ${13.5 * dpr}px Segoe UI, sans-serif`; g.textBaseline = "top";
    const rowEnd = [-1, -1];                                // two label rows, so close songs both keep their names
    // song flags (Steve 2026-12-29): each name in a small tab on its song line; the song playing now has its flag lit
    const curM = marks.filter(o => o.label && o.t <= now + 0.05).pop();
    for (const m of marks) {
      const x = X(m.t);
      if (m.kind === "fire") {                              // a fire clip: shaded for its length (30 s unless given)
        g.fillStyle = "#ff7d4c30";   // cover orange (2026-12-06) g.fillRect(x, top, (m.len || 30) / span * WW, H - top - bot);
      } else if (m.kind !== "song" && m.kind !== "est" && m.len > 0) {   // any other moment with an end (Steve 2026-12-06)
        g.fillStyle = {note: "#7fb6ff2a", groove: "#3ad0c033", quote: "#c07aff33"}[m.kind] || "#ffffff1c";
        g.fillRect(x, top, m.len / span * WW, H - top - bot);
      }
      if (x < G - 20 * dpr || x > W + 2) continue;
      if (m.kind !== "song" && m.kind !== "est") {   // moments: fire, note, groove, quote, other (Steve 2026-12-06)
        g.font = `${11 * dpr}px Segoe UI Emoji, sans-serif`;
        g.fillText({fire: "\u{1F525}", note: "\u{1F3B5}", groove: "\u{1F30A}", quote: "\u{1F3AD}"}[m.kind] || "\u{1F4AC}", x - 6 * dpr, H - bot + 1 * dpr);
        g.font = `700 ${13.5 * dpr}px Segoe UI, sans-serif`;
        continue;
      }
      g.strokeStyle = m.kind === "est" ? "#ff6b6bb0" : "#ffffffb0"; g.lineWidth = dpr;
      g.setLineDash(m.kind === "est" ? [3 * dpr, 3 * dpr] : []);
      g.beginPath(); g.moveTo(x + 0.5, top - 2 * dpr); g.lineTo(x + 0.5, H - bot); g.stroke(); g.setLineDash([]);
      // the song's number as an inverse pill before its name, matching keys 1-9 (Steve 2026-12-24)
      const num = /^\d+$/.test(m.num || "") ? m.num : "", pw = num ? (num.length > 1 ? 18 : 13) * dpr : 0;
      // every song keeps its label, cut short with an ellipsis to fit its own stretch (GL#51, Steve 2026-12-28 22:51)
      const nx = marks.find(o => o.t > m.t + 0.01 && o.label), room = (nx ? X(nx.t) : W) - x - 6 * dpr - (num ? pw + 3 * dpr : 0);
      const lf = `${m === curM ? 700 : 400} ${13.5 * dpr}px Segoe UI, sans-serif`;   // only the song playing is bold (Steve 2026-12-29)
      g.font = lf;
      let lab = m.label;
      if (g.measureText(lab).width > room) {
        while (lab.length > 1 && g.measureText(lab + "…").width > room) lab = lab.slice(0, -1);
        lab = lab.length > 1 ? lab + "…" : "";
      }
      const tw = g.measureText(lab).width + (num ? pw + 3 * dpr : 0);
      const lx = Math.max(G, Math.min(x + 3 * dpr, W - tw - 2 * dpr));
      const row = lx > rowEnd[0] ? 0 : lx > rowEnd[1] ? 1 : (rowEnd[0] <= rowEnd[1] ? 0 : 1);
      const ly = row === 0 ? 1 * dpr : top + 1 * dpr;
      const isCur = m === curM, fh = 17.5 * dpr, cy = ly - 1 * dpr + fh / 2;   // text centred in its flag (Steve 2026-12-29)
      // the playing song: a filled blue flag; the others: an outline only (Steve 2026-12-29), on the page's own black so
      // the waveform doesn't show through the name
      if (lab || num) { g.beginPath(); g.roundRect(lx - 3 * dpr + 0.5, ly - 1 * dpr + 0.5, tw + 6 * dpr - 1, fh - 1, 3 * dpr);
        g.fillStyle = isCur ? accent : "#0b0b0b"; g.fill();
        if (!isCur) { g.strokeStyle = "#8a8a8a"; g.lineWidth = dpr; g.stroke(); } }
      let tx = lx;
      if (num) {
        const ph = 13 * dpr, r = ph / 2, py = cy - ph / 2;
        g.fillStyle = isCur ? "#111" : m.kind === "est" ? "#ff8a8a" : (css("--accent") || "#759ef0");
        g.beginPath(); g.moveTo(lx + r, py); g.lineTo(lx + pw - r, py); g.arc(lx + pw - r, py + r, r, -Math.PI / 2, Math.PI / 2);
        g.lineTo(lx + r, py + ph); g.arc(lx + r, py + r, r, Math.PI / 2, 3 * Math.PI / 2); g.fill();
        g.fillStyle = isCur ? accent : "#111"; g.font = `bold ${11 * dpr}px Segoe UI, sans-serif`; g.textAlign = "center";
        g.textBaseline = "middle"; g.fillText(num, lx + pw / 2, cy + 0.5 * dpr); g.textAlign = "left"; g.font = lf;
        tx = lx + pw + 3 * dpr;
      }
      g.fillStyle = isCur ? "#111" : m.kind === "est" ? "#ff8a8a" : "#eaeaea";
      g.textBaseline = "middle"; g.fillText(lab, tx, cy + 0.5 * dpr); g.textBaseline = "top";
      rowEnd[row] = lx + tw + 8 * dpr;
    }
    // timed comments (GL#55, like SoundCloud): the public, band-approved comments for this tape as small bubbles under
    // the waveform; nearby ones merge with a count; hovering shows the words
    let tipDraw = null; bubbles = [];
    const tfile = audio.dataset.file || decodeURIComponent((audio.currentSrc || audio.src || "").split("/").pop() || "");
    const tc = ((window.zetaTimed || {})[tfile] || []).filter(c => c.at >= a && c.at <= b).sort((p, q) => p.at - q.at);
    if (tc.length) {
      const groups = [];
      tc.forEach(c => { const x = X(c.at), gL = groups[groups.length - 1];
        if (gL && x - gL.x < 14 * dpr) gL.list.push(c); else groups.push({x, list: [c]}); });
      const by = H - bot + 1 * dpr;
      let tip = null;
      groups.forEach(gr => {
        g.fillStyle = "#ffd23f"; g.beginPath(); g.roundRect(gr.x - 6 * dpr, by, 12 * dpr, 10 * dpr, 3 * dpr); g.fill();
        g.beginPath(); g.moveTo(gr.x - 2 * dpr, by + 10 * dpr); g.lineTo(gr.x, by + 13 * dpr); g.lineTo(gr.x + 2 * dpr, by + 10 * dpr); g.fill();
        if (gr.list.length > 1) { g.fillStyle = "#111"; g.font = `bold ${8.5 * dpr}px Segoe UI, sans-serif`; g.textAlign = "center"; g.textBaseline = "top";
          g.fillText(String(gr.list.length), gr.x, by + 1 * dpr); g.textAlign = "left"; }
        if (hoverX >= 0 && Math.abs(hoverX - gr.x) < 8 * dpr) tip = gr;
        if (pinTip != null && gr.list.some(c => c.at === pinTip)) tip = tip || gr;
      });
      bubbles = groups.map(gr => ({x: gr.x, y: by, at: gr.list[0].at}));
      // drawn last, over the playhead and the hover time (Steve 2026-12-29: superimposed text)
      if (tip) tipDraw = () => {
        g.font = `${11 * dpr}px Segoe UI, sans-serif`; g.textBaseline = "top";
        const lines = tip.list.slice(0, 4).map(c => (c.name || "someone") + ": " + c.text.replace(/^\[at [^\]]*\]\s*/, ""));
        const w = Math.min(W * 0.7, Math.max(...lines.map(l => g.measureText(l).width)) + 12 * dpr), h = lines.length * 14 * dpr + 6 * dpr;
        const tx = Math.max(G, Math.min(tip.x - w / 2, W - w)), ty = Math.max(0, by - h - 2 * dpr);
        g.fillStyle = "#111e"; g.fillRect(tx, ty, w, h); g.strokeStyle = "#ffd23f"; g.lineWidth = dpr; g.strokeRect(tx + 0.5, ty + 0.5, w - 1, h - 1);
        g.fillStyle = "#eee"; lines.forEach((l, k) => g.fillText(l, tx + 6 * dpr, ty + 4 * dpr + k * 14 * dpr, w - 12 * dpr));
      };
    }
    // annotation lanes (edit mode, GL#37): one thin band per shown lane above the bottom edge, a tick per event,
    // brighter for higher confidence; lanes = [{name, color, times: [s on this tape], conf: [0..1]}]
    // curve lanes (kind "curve": a control value over time, e.g. the MS-20 sweep) get a taller band with a line;
    // l.norm holds each point already scaled to 0..1
    lanes.forEach((l, i) => {
      const hh = (LANE - 2) * dpr, y = H - laneH + i * LANE * dpr + 1 * dpr;
      g.fillStyle = i % 2 ? "#ffffff08" : "#ffffff10"; g.fillRect(G, y, WW, hh);
      if (l.hidden) return;
      if (l.kind === "curve") {
        if (!l.norm || !l.norm.length) return;
        g.strokeStyle = l.color || "#8cc8ff"; g.lineWidth = 1.5 * dpr; g.beginPath(); let started = false;
        l.times.forEach((t, k) => { const x = X(t); if (x < G - 2 || x > W + 2) return; const yy = y + hh - 2 * dpr - l.norm[k] * (hh - 4 * dpr);
          if (!started) { g.moveTo(x, yy); started = true; } else g.lineTo(x, yy); });
        g.stroke(); return;
      }
      if (edit && l === edit.lane && l.kind === "gate") {
        g.strokeStyle = "#ffffffaa"; g.lineWidth = dpr; g.strokeRect(G + 0.5, y + 0.5, WW - 1, hh - 1);
        const k = edit.sel; if (k >= 0 && k < l.times.length) { g.fillStyle = "#ffffff55"; g.fillRect(X(l.times[k]), y, Math.max(2, X(l.times[k] + l.durs[k]) - X(l.times[k])), hh); }
      }
      if (l.kind === "gate" && l.durs) {                    // a gate lane: a filled block from each press to its release
        g.fillStyle = l.color || "#ffd27a"; g.globalAlpha = 0.8;
        l.times.forEach((t, k) => { const x0 = Math.max(G, X(t)), x1 = Math.min(W, X(t + (l.durs[k] || 0)));
          if (x1 > x0) g.fillRect(x0, y + 4 * dpr, Math.max(1, x1 - x0), hh - 8 * dpr); });
        g.globalAlpha = 1; return;
      }
      if (edit && l === edit.lane) {                       // the lane being edited: outlined, its selection white
        g.strokeStyle = "#ffffffaa"; g.lineWidth = dpr; g.strokeRect(G + 0.5, y + 0.5, WW - 1, hh - 1);
        const k = edit.sel; if (k >= 0 && k < l.times.length) { const x = X(l.times[k]); g.fillStyle = "#fff";
          g.fillRect(x - dpr, y, 3 * dpr, hh); if (l.durs) g.fillRect(X(l.times[k] + l.durs[k]) - dpr, y, 3 * dpr, hh); }
      }
      l.times.forEach((t, k) => {
        const x = X(t); if (x < G || x > W) return;
        const c = l.conf && l.conf[k] != null ? l.conf[k] : 1;
        g.globalAlpha = 0.35 + 0.65 * c; g.fillStyle = l.color || "#ffd27a"; g.fillRect(x, y + 3 * dpr, Math.max(1, dpr), hh - 6 * dpr);
      });
      g.globalAlpha = 1;
    });
    if (G) { g.fillStyle = "#000"; g.fillRect(0, 0, G, H); }   // the header column stays clean
    // playhead, hover time, zoom badge
    if (pos >= G && pos <= W) { g.fillStyle = "#fff"; g.fillRect(pos - dpr, top - 2 * dpr, 2 * dpr, H - top + 2 * dpr); }   // the playhead runs through the lanes too
    if (hoverX >= G && !tipDraw) {
      const t = a + (hoverX - G) / WW * span;
      g.fillStyle = "#ffffff60"; g.fillRect(hoverX, top, dpr, H - top - bot);
      g.fillStyle = "#fff"; g.fillText(mmss(t), Math.min(hoverX + 4 * dpr, W - 40 * dpr), H - bot - 13 * dpr);
    }
    if (v1 > v0) {
      const s = `zoom ${mmss(a)} to ${mmss(b)}`, tw = g.measureText(s).width;
      g.fillStyle = "#000a"; g.fillRect(W - tw - 10 * dpr, H - bot - 14 * dpr, tw + 8 * dpr, 13 * dpr);
      g.fillStyle = "#759ef0"; g.fillText(s, W - tw - 6 * dpr, H - bot - 13 * dpr);
    }
    if (tipDraw) tipDraw();
  }
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  // the lane editor (Steve 2026-12-26, GL#47): one lane at a time. In its row: click an empty spot to add (a hit, or a
  // short hold on a gate lane), drag a hit or a hold to move it, drag a hold's right end to change its length, click
  // to select (the side panel deletes it). The waveform keeps its own click (seek) and drag (pan) everywhere else.
  let edit = null, eDrag = null, eAct = false;
  const yOf = e => (e.clientY - canvas.getBoundingClientRect().top) * (window.devicePixelRatio || 1);
  const laneAt = e => { const dpr = window.devicePixelRatio || 1, top = canvas.height - lanes.length * LANE * dpr, i = Math.floor((yOf(e) - top) / (LANE * dpr)); return i >= 0 && i < lanes.length ? i : -1; };
  const Xt = t => { const [a, b] = view(), G = gutter * (window.devicePixelRatio || 1); return G + (t - a) / (b - a) * (canvas.width - G); };
  function sortLane(L, keep) {                              // keep the arrays aligned; return keep's new index
    const idx = L.times.map((_, k) => k).sort((p, q) => L.times[p] - L.times[q]);
    ["times", "durs", "conf"].forEach(f => { if (L[f]) L[f] = idx.map(k => L[f][k]); });
    return idx.indexOf(keep);
  }
  canvas.addEventListener("mousedown", e => {
    if (!edit) return; const li = laneAt(e); if (li < 0 || lanes[li] !== edit.lane) return;
    e.stopImmediatePropagation(); e.preventDefault(); eAct = true;
    const L = edit.lane, px = xOf(e), dpr = window.devicePixelRatio || 1;
    let best = -1, bd = 7 * dpr, part = "move";
    L.times.forEach((t, k) => {
      const d = Math.abs(Xt(t) - px); if (d < bd) { bd = d; best = k; part = "move"; }
      if (L.durs) { const de = Math.abs(Xt(t + L.durs[k]) - px); if (de < bd) { bd = de; best = k; part = "end"; } }
    });
    if (best < 0 && L.durs) L.times.forEach((t, k) => { if (px > Xt(t) && px < Xt(t + L.durs[k])) { best = k; part = "move"; } });
    edit.push();
    if (best < 0) {                                         // an empty spot: add
      const t = edit.snap(tOf(e)); L.times.push(t);
      if (L.durs) L.durs.push(0.12); if (L.conf) L.conf.push(1);
      best = sortLane(L, L.times.length - 1); part = L.durs ? "end" : "move";
    }
    edit.sel = best; eDrag = {k: best, part, t0: tOf(e), orig: L.times[best], od: L.durs ? L.durs[best] : 0};
    redraw(); edit.onChange();
  });
  window.addEventListener("mousemove", e => {
    if (!eDrag || !edit) return;
    const L = edit.lane, d = tOf(e) - eDrag.t0;
    if (eDrag.part === "move") L.times[eDrag.k] = edit.snap(eDrag.orig + d);
    else L.durs[eDrag.k] = Math.max(0.03, edit.snap(eDrag.orig + eDrag.od + d) - L.times[eDrag.k]);
    redraw();
  });
  window.addEventListener("mouseup", () => { if (!eDrag || !edit) return; edit.sel = sortLane(edit.lane, eDrag.k); eDrag = null; redraw(); edit.onChange(); });
  canvas.addEventListener("click", e => { if (eAct) { eAct = false; e.stopImmediatePropagation(); } });
  canvas.addEventListener("click", e => { if (dragged) { dragged = false; return; } audio.currentTime = tOf(e); redraw(); });
  const xOf = e => (e.clientX - canvas.getBoundingClientRect().left) * (window.devicePixelRatio || 1);
  const tOf = e => { const [a, b] = view(), G = gutter * (window.devicePixelRatio || 1); return a + Math.max(0, xOf(e) - G) / (canvas.width - G) * (b - a); };
  // zoom around the playhead when it is in view, otherwise around the middle of the view
  const zoomBy = f => {
    const [a, b] = view(), now = audio.currentTime || 0, c = now >= a && now <= b ? now : (a + b) / 2;
    clampView(c - (c - a) * f, c + (b - c) * f); redraw();
  };
  bar.addEventListener("click", e => {
    const k = e.target.closest("button") && e.target.closest("button").dataset.z; if (!k) return;
    e.stopPropagation();
    if (k === "in") zoomBy(0.5); else if (k === "out") zoomBy(2); else { v0 = v1 = 0; redraw(); }
  });
  bar.addEventListener("mousedown", e => e.stopPropagation());
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const [a, b] = view(), span = b - a;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {   // pan
      const d = (e.shiftKey ? e.deltaY : e.deltaX) / 400 * span; clampView(a + d, b + d);
    } else {                                                        // zoom around the pointer
      const t = tOf(e), f = Math.exp(e.deltaY / 400);
      clampView(t - (t - a) * f, t + (b - t) * f);
    }
    redraw();
  }, {passive: false});
  // drag the playhead (GL#50, Jeff 2026-12-28: he put his finger on the playhead and dragged; nothing happened): press,
  // drag, let go, and it plays from there; the playhead follows the finger. A finger always scrubs; a mouse scrubs when
  // the whole tape shows or when it grabs the playhead (zoomed in, dragging elsewhere still pans). Not in edit mode
  let scrub = null;
  // two fingers (GL#58, Steve 2026-12-31: no modes, the finger count decides, like phone maps): pinch zooms around the
  // fingers, sliding both pans. A first finger that turns into a pinch never moved the playhead: a finger seeks only once
  // it moves or lifts
  const pts = new Map(); let pinch = null;
  const pinchState = () => { const [p1, p2] = [...pts.values()]; return {d: Math.max(8, Math.abs(p1 - p2)), m: (p1 + p2) / 2}; };
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", e => {
    if (edit || gutter || e.button > 0) return;
    if (e.pointerType !== "mouse") {
      pts.set(e.pointerId, xOf(e));
      if (pts.size === 2) {
        scrub = null; dragged = true; const st = pinchState(), [a0, b0] = view(), G = gutter * (window.devicePixelRatio || 1);
        pinch = {d0: st.d, span: b0 - a0, tm: a0 + (st.m - G) / (canvas.width - G) * (b0 - a0)};
        canvas.setPointerCapture(e.pointerId); return;
      }
      if (pts.size > 2) return;
    }
    // a tap on a comment bubble opens its words (phones have no hover; Steve 2026-12-29); a tap elsewhere closes them
    { const dpr = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect(), px = xOf(e), py = (e.clientY - r.top) * dpr;
      // a finger is wide: a generous zone, anywhere in the lower half of the waveform near the bubble (Steve 2026-12-31: "it scrubbed instead")
      const fat = e.pointerType !== "mouse", hit = bubbles.find(bb => Math.abs(px - bb.x) < (fat ? 24 : 12) * dpr && py >= (fat ? canvas.height * 0.5 : bb.y - 6 * dpr));
      if (hit) { pinTip = pinTip === hit.at ? null : hit.at; dragged = true; redraw(); e.preventDefault(); return; }
      if (pinTip != null) { pinTip = null; redraw(); } }
    const dpr = window.devicePixelRatio || 1, [a, b] = view(), G = gutter * dpr;
    const near = Math.abs(xOf(e) - (G + ((audio.currentTime || 0) - a) / (b - a) * (canvas.width - G))) < 12 * dpr;
    if (e.pointerType === "mouse" && v1 > v0 && !near) return;
    scrub = e.pointerId; drag = null; canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === "mouse") { audio.currentTime = tOf(e); redraw(); }
  });
  canvas.addEventListener("pointermove", e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, xOf(e));
    if (pinch && pts.size >= 2) {
      const st = pinchState(), G = gutter * (window.devicePixelRatio || 1), WW = canvas.width - G;
      const span = Math.max(5, Math.min(length(), pinch.span * pinch.d0 / st.d)), a1 = pinch.tm - (st.m - G) / WW * span;
      clampView(a1, a1 + span); redraw(); return;
    }
    if (scrub !== e.pointerId) return; audio.currentTime = tOf(e); redraw();
  });
  const lift = e => {
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) pinch = null; scrub = null; dragged = true; return; }
    if (scrub !== e.pointerId) return; scrub = null;
    if (e.type === "pointerup") { dragged = true; audio.currentTime = tOf(e); audio.play(); redraw(); }
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("mousedown", e => { if (scrub != null) return; drag = {x: e.clientX, v: view()}; dragged = false; });
  window.addEventListener("mousemove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x; if (Math.abs(dx) > 3) dragged = true;
    if (dragged && v1 > v0) { const [a, b] = drag.v, d = -dx / canvas.getBoundingClientRect().width * (b - a); clampView(a + d, b + d); redraw(); }
  });
  window.addEventListener("mouseup", () => { drag = null; });
  canvas.addEventListener("mousemove", e => { hoverX = xOf(e); redraw(); });
  canvas.addEventListener("mouseleave", () => { hoverX = -1; redraw(); });
  ["timeupdate", "seeked", "loadedmetadata", "play", "pause"].forEach(ev => audio.addEventListener(ev, redraw));
  window.addEventListener("resize", redraw);
  const api = {
    load(url) { peaks = null; v0 = v1 = 0; pending = null; redraw();
                fetch(url).then(r => r.json()).then(d => { peaks = d.peaks; dur = d.duration;
                  if (pending) { clampView(...pending); pending = null; } redraw(); }).catch(() => {}); },
    // show only seconds a to b (used by the Highlights reel to frame a fire clip)
    zoom(a, b) { if (peaks) clampView(a, b); else pending = [a, b]; redraw(); },
    // the song playing at time t (its label on the waveform), for comments from the player (Steve 2026-12-29)
    songAt(t) { const m = marks.filter(o => o.label && o.t <= t + 0.05).pop(); return m ? m.label : ""; },
    select(a, b) { sel = a == null ? null : [a, b]; redraw(); },
    marks(list) { marks = (list || []).slice().sort((a, b) => a.t - b.t); redraw(); },
    lanes(list) { lanes = list || []; redraw(); },
    gutter(px) { gutter = px || 0; redraw(); },
    editLane(ed) { edit = ed || null; eDrag = null; redraw(); },
    laneRow: LANE
  };
  audio._zwave = api;
  return api;
};
