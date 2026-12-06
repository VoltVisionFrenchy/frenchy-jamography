// Zeta timeline: a waveform of the whole tape with the songs and moments marked on it, like Ableton or
// SoundCloud (Steve 2026-12-05). Used by the Tapes page player bar and by Steve's song timer.
//   const w = ZetaWave(canvas, audio);  w.load(peaksUrl);  w.marks([{t, label, kind: "song"|"est"|"moment"|"fire"}])
// Peaks come from scripts/make_peaks.py in the vov1607 project (zeta/peaks/<tape>.json, 1600 points, 0 to 100).
window.ZetaWave = function (canvas, audio) {
  const g = canvas.getContext("2d");
  let peaks = null, dur = 0, marks = [], hoverX = -1, queued = false;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const length = () => audio.duration || dur || 1;

  function draw() {
    queued = false;
    const dpr = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect();
    if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) {
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    }
    const W = canvas.width, H = canvas.height, top = 15 * dpr, bot = 14 * dpr, mid = top + (H - top - bot) / 2;
    const half = (H - top - bot) / 2, accent = css("--accent") || "#c9b6ff";
    g.clearRect(0, 0, W, H);
    if (!peaks) { g.fillStyle = "#555"; g.font = `${11 * dpr}px Segoe UI, sans-serif`; g.fillText("loading the waveform...", 6 * dpr, mid); return; }
    const n = peaks.length, bw = W / n, pos = (audio.currentTime || 0) / length() * W;
    for (let i = 0; i < n; i++) {
      const x = i * bw, h = Math.max(1, peaks[i] / 100 * half);
      g.fillStyle = x < pos ? accent : "#4d4d4d";
      g.fillRect(x, mid - h, Math.max(1, bw - 0.4), 2 * h);
    }
    // markers: songs as lines with a label on top, moments as an icon underneath
    g.font = `${10.5 * dpr}px Segoe UI, sans-serif`; g.textBaseline = "top";
    let labelEnd = -1;
    for (const m of marks) {
      const x = m.t / length() * W;
      if (m.kind === "fire") {                              // a fire clip: shaded for its length (30 s unless given)
        g.fillStyle = "#ff8c3a30"; g.fillRect(x, top, (m.len || 30) / length() * W, H - top - bot);
      }
      if (m.kind === "moment" || m.kind === "fire") {
        g.font = `${11 * dpr}px Segoe UI Emoji, sans-serif`;
        g.fillText(m.kind === "fire" ? "\u{1F525}" : "\u{1F4AC}", x - 6 * dpr, H - bot + 1 * dpr);
        g.font = `${10.5 * dpr}px Segoe UI, sans-serif`;
        continue;
      }
      g.strokeStyle = m.kind === "est" ? "#ff6b6bb0" : "#ffffffb0"; g.lineWidth = dpr;
      g.setLineDash(m.kind === "est" ? [3 * dpr, 3 * dpr] : []);
      g.beginPath(); g.moveTo(x + 0.5, top - 2 * dpr); g.lineTo(x + 0.5, H - bot); g.stroke(); g.setLineDash([]);
      const tw = g.measureText(m.label).width;
      if (x > labelEnd) {                                   // skip a label that would overlap the previous one
        g.fillStyle = m.kind === "est" ? "#ff8a8a" : "#eaeaea";
        g.fillText(m.label, Math.min(x + 3 * dpr, W - tw - 2 * dpr), 1 * dpr);
        labelEnd = x + tw + 8 * dpr;
      }
    }
    // playhead and hover time
    g.fillStyle = "#fff"; g.fillRect(pos - dpr, top - 2 * dpr, 2 * dpr, H - top - bot + 4 * dpr);
    if (hoverX >= 0) {
      const t = hoverX / W * length(), s = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
      g.fillStyle = "#ffffff60"; g.fillRect(hoverX, top, dpr, H - top - bot);
      g.fillStyle = "#fff"; g.fillText(s, Math.min(hoverX + 4 * dpr, W - 40 * dpr), H - bot - 13 * dpr);
    }
  }
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  const xOf = e => (e.clientX - canvas.getBoundingClientRect().left) * (window.devicePixelRatio || 1);
  canvas.addEventListener("click", e => { audio.currentTime = xOf(e) / canvas.width * length(); redraw(); });
  canvas.addEventListener("mousemove", e => { hoverX = xOf(e); redraw(); });
  canvas.addEventListener("mouseleave", () => { hoverX = -1; redraw(); });
  ["timeupdate", "seeked", "loadedmetadata", "play", "pause"].forEach(ev => audio.addEventListener(ev, redraw));
  window.addEventListener("resize", redraw);
  return {
    load(url) { peaks = null; redraw(); fetch(url).then(r => r.json()).then(d => { peaks = d.peaks; dur = d.duration; redraw(); }).catch(() => {}); },
    marks(list) { marks = (list || []).slice().sort((a, b) => a.t - b.t); redraw(); }
  };
};
