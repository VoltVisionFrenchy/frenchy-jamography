// Zeta Cauliflower pages: home rosette, seek links on Shows, 30 s previews on Songs.
(function(){
  // base folder from the style link; the link may carry a version tag, zeta.css?v=... (scripts/bump_assets.py)
  const base = document.querySelector('link[href*="zeta.css"]').getAttribute("href").replace(/zeta\.css.*$/, "");
  const ver = ((document.currentScript && document.currentScript.src) || "").split("?v=")[1] || "";
  // the scripts this one loads, each tagged with its own content hash, so a phone never keeps an old copy after a
  // Publish (Steve 2026-12-26: "the presets aren't on mobile"); written by scripts/bump_assets.py
  const SUBV = {"viz.js": "855533d7", "edit.js": "2d8c1046"};

  // Where a tape plays from (Steve 2026-12-05: audio must keep working until archive.org is ready, then switch
  // without a seam). A show with "archive" in songs.json ("identifier/file.mp3") plays from archive.org; if that
  // fails to load, the copy on this site takes over at the same spot. Without "archive" it plays from this site.
  window.zetaSrc = (file, archive) => archive ? "https://archive.org/download/" + archive : base + "audio/" + file;
  // If the archive.org copy fails, switch to this site's copy at the same spot (once per element).
  window.zetaFallback = (el, fileOf) => el.addEventListener("error", () => {
    const file = fileOf(); if (!file || !/archive\.org/.test(el.currentSrc || el.src)) return;
    const t = el.currentTime || +(el.dataset.t || 0);
    el.src = base + "audio/" + file; el.load();
    el.addEventListener("loadedmetadata", () => { el.currentTime = t; el.play(); }, {once: true});
  });


  // Menu: one definition for every page (Steve 2026-12-05): line 1 the Greek letter, line 2 its purpose.
  // The links written in each page are the fallback when scripts are off.
  // Tapes opens on Highlights, the best of the tapes first (Steve 2026-12-12 17:23: guide the visitor)
  // Home first as alpha, Story last as zeta (Steve 2026-12-12 21:30); folders named in words (22:10): story/, fans/,
  // progress/, gallery/; the old Greek-named folders (and home/) only forward to them
  // five tabs (GL#53, Steve 2026-12-29: seven was too many): the Viz lives in the player's Viz button, and the Lab (how
  // the project is going, the method, the rating formula) folds into Story
  const MENU = [["", "&alpha;", "Home"], ["highlights/", "&beta;", "Tapes"], ["fans/", "&gamma;", "Fans"],
                ["gallery/", "&delta;", "Gallery"], ["story/", "&epsilon;", "Story"]];
  const menu = document.querySelector("nav.top span");
  if (menu) {
    const here = location.pathname.replace(/index\.html$/, "");
    menu.innerHTML = MENU.map(([h, g, w]) => {
      const on = here.endsWith("/zeta/" + h) || (h === "highlights/" && /\/zeta\/(shows|songs)\/$/.test(here))   // all Tapes views
        || (h === "story/" && /\/zeta\/(progress|playground)\/$/.test(here));                                   // the Lab and the Viz page sit under Story
      if (on) document.body.classList.add("tabbed");
      return `<a class="g${on ? " on" : ""}" href="${base}${h}"><b>${g}</b><small>${w}</small></a>`;
    }).join("");
  }
  // Tapes has two views, by show and by song: a clear switch under the title on both (Steve 2026-12-05).
  const h1 = document.querySelector("main h1");
  const onShows = /\/zeta\/shows\/(index\.html)?$/.test(location.pathname), onSongs = /\/zeta\/songs\/(index\.html)?$/.test(location.pathname);
  const onHl = /\/zeta\/highlights\/(index\.html)?$/.test(location.pathname);   // the third view (Steve 2026-12-12 16:11)
  if (h1 && (onShows || onSongs || onHl)) {
    const sw = document.createElement("div");
    sw.className = "views";
    // Highlights first, then by Show, by Song (Steve 2026-12-12 17:23; "by Fire" renamed Highlights)
    sw.innerHTML = `<a href="${base}highlights/" class="${onHl ? "on" : ""}">&#128293; Highlights</a>` +
                   `<a href="${base}shows/" class="${onShows ? "on" : ""}">&#128252; by Show</a>` +
                   `<a href="${base}songs/" class="${onSongs ? "on" : ""}">&#9835; by Song</a>`;
    const slot = document.getElementById("browse");      // "Browse:" line (Steve 2026-12-05)
    if (slot) { sw.classList.add("inline"); slot.append(" ", sw); } else h1.after(sw);
  }
  // Opened straight from disk (file://), a folder link shows a file listing instead of the page (Steve
  // 2026-12-05), so point relative folder links at their index.html. The website itself does not need this.
  if (location.protocol === "file:")
    document.querySelectorAll("a[href]").forEach(a => {
      const h = a.getAttribute("href");
      if (!/^[a-z]+:|^#/i.test(h) && (h === "" || h.endsWith("/"))) a.setAttribute("href", h + "index.html");
    });
  // Space bar = play / pause the page's player, like a music app, instead of scrolling the page (Steve 2026-12-12 16:46).
  // Only once something has been loaded; typing in a box still types a space.
  window.addEventListener("keydown", e => {
    if (e.key !== " " || e.ctrlKey || e.altKey || e.metaKey || e.target.closest("input, textarea, select, [contenteditable]")) return;
    const aus = [...document.querySelectorAll("audio")].filter(a => a.currentSrc || a.getAttribute("src"));
    const au = aus.find(a => !a.paused) || aus[0];
    if (!au) return;
    e.preventDefault(); au.paused ? au.play() : au.pause();
  }, true);
  // One rating everywhere, out of 10 with one decimal (GL#52, Steve 2026-12-29 08:10: "nobody knows what 48 means").
  // Start from the band's average stars (0 to 10; a neutral 5 when the band hasn't rated it); each fan like closes 15%
  // of the gap that is left to 10, so likes always lift it and it never passes 10. Explained on the Lab page (#rating)
  window.zetaScore = (band, likes) => { const b = band >= 0 ? band : 5, n = likes || 0;
    return Math.round((b + (10 - b) * (1 - Math.pow(0.85, n))) * 10) / 10; };
  window.zetaScoreTip = (band, likes) => `Rating ${zetaScore(band, likes).toFixed(1)} of 10: band ${band >= 0 ? Math.round(band * 10) / 10 : "not rated yet (5)"}, lifted by ${likes || 0} fan like${likes === 1 ? "" : "s"}; how it works: Lab page`;
  // Louder (Steve 2026-12-12 16:47; 17:25: steps of 1 dB with the level shown): most tapes were never mastered and are too
  // quiet on a phone with headphones. "- [+3 dB] +" in the player bar, -6 to +12 dB, remembered per browser; the middle
  // shows the level, a tap on it goes back to 0. Web Audio gain, then a limiter so peaks don't crackle. Only for audio from
  // this site (browsers forbid boosting audio from another site without its permission).
  const DB_MIN = -6, DB_MAX = 12;
  let boostDb = Math.max(DB_MIN, Math.min(DB_MAX, Math.round(+localStorage.getItem("zetaBoost") || 0))), actx = null;
  const route = au => {
    if (au._zg || !(window.AudioContext || window.webkitAudioContext)) return;
    const src = au.currentSrc || au.getAttribute("src") || "";
    if (!src || new URL(src, location.href).origin !== location.origin) return;
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const g = actx.createGain(), lim = actx.createDynamicsCompressor();
    lim.threshold.value = -0.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1;
    actx.createMediaElementSource(au).connect(g).connect(lim).connect(actx.destination);
    g.gain.value = Math.pow(10, boostDb / 20); au._zg = g;
    // the meters listen after the boost, before the limiter: red at the top = the boost is pushing into the limiter
    const split = actx.createChannelSplitter(2); g.connect(split);
    au._zan = [0, 1].map(ch => { const a = actx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0.4; split.connect(a, ch); return a; });
  };
  // every tape from this site goes through the audio engine, so the meters always have something to show (Steve 2026-12-12 20:16)
  document.addEventListener("play", e => { if (e.target.tagName === "AUDIO") { route(e.target); if (actx) actx.resume(); meterGo(); } }, true);
  // edit mode (GL#37, laptop-first): only on the local preview, where Recording Markup's server can read and save JAMS
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && location.pathname.startsWith("/site/")) {
    const es = document.createElement("script"); es.src = new URL("edit.js" + (SUBV["edit.js"] ? "?v=" + SUBV["edit.js"] : ""), (document.querySelector('script[src*="zeta.js"]') || {}).src || location.href).href;
    document.head.appendChild(es);
  }
  // phone lock screen and media keys (Steve 2026-12-19, GL#25): what's playing, play/pause, 10 s back/ahead, scrub.
  // The title is the page's own now-playing line (Highlights #now, Tapes and Songs #np, Home #homemeta).
  if ("mediaSession" in navigator) {
    let msAu = null, msLast = "";
    const msTitle = () => { const el = ["now", "np", "homemeta"].map(id => document.getElementById(id)).find(x => x && x.textContent.trim());
      return (el ? el.textContent : document.title).replace(/\s+/g, " ").trim(); };
    const msMeta = () => { const t = msTitle(); if (t === msLast) return; msLast = t;
      navigator.mediaSession.metadata = new MediaMetadata({ title: t, artist: "Zeta Cauliflower", album: "Jamography",
        artwork: [{ src: new URL("img/first-sticker.jpg", (document.querySelector('script[src*="zeta.js"]') || {}).src || location.href).href, type: "image/jpeg" }] }); };
    const msPos = () => { try { if (msAu && isFinite(msAu.duration)) navigator.mediaSession.setPositionState(
      { duration: msAu.duration, playbackRate: msAu.playbackRate || 1, position: Math.min(msAu.currentTime, msAu.duration) }); } catch (_) {} };
    ["play", "pause", "timeupdate", "seeked"].forEach(ev => document.addEventListener(ev, e => {
      if (e.target.tagName !== "AUDIO") return;
      if (ev === "play") msAu = e.target;
      if (e.target !== msAu) return;
      navigator.mediaSession.playbackState = msAu.paused ? "paused" : "playing"; msMeta(); if (ev !== "timeupdate") msPos();
    }, true));
    const act = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (_) {} };
    act("play", () => msAu && msAu.play()); act("pause", () => msAu && msAu.pause());
    act("seekbackward", d => { if (msAu) msAu.currentTime = Math.max(0, msAu.currentTime - (d.seekOffset || 10)); });
    act("seekforward", d => { if (msAu) msAu.currentTime = Math.min(msAu.duration || 1e9, msAu.currentTime + (d.seekOffset || 10)); });
    act("seekto", d => { if (msAu) msAu.currentTime = d.seekTime; });
    // Samsung and other Android lock screens hide the 10 s buttons but show previous/next (Steve 2026-12-19 19:59):
    // a page with a playlist sets window.zetaTrack(step) (Highlights: the previous/next clip); elsewhere they jump 10 s
    const trk = step => { if (typeof window.zetaTrack === "function") window.zetaTrack(step);
      else if (msAu) msAu.currentTime = Math.max(0, Math.min(msAu.duration || 1e9, msAu.currentTime + 10 * step)); };
    act("previoustrack", () => trk(-1)); act("nexttrack", () => trk(1));
  }
  const setBoost = d => {
    boostDb = Math.max(DB_MIN, Math.min(DB_MAX, d)); localStorage.setItem("zetaBoost", boostDb);
    document.querySelectorAll("audio").forEach(au => { if (boostDb) route(au); if (au._zg) au._zg.gain.value = Math.pow(10, boostDb / 20); });
    if (actx) actx.resume();
    document.querySelectorAll(".boost").forEach(paintBoost);
  };
  const paintBoost = el => {
    el.querySelector(".lv").textContent = "\u{1F50A} " + (boostDb > 0 ? "+" : "") + boostDb + " dB";
    el.classList.toggle("on", boostDb !== 0);
    el.querySelector("[data-b='-1']").disabled = boostDb <= DB_MIN; el.querySelector("[data-b='1']").disabled = boostDb >= DB_MAX;
  };
  // VU meters (Steve 2026-12-12 20:16): two thin vertical bars, left and right channel, at the right end of the player bar.
  // Peak level, -48 to 0 dB: green, yellow from -12 dB, red from -3 dB; a short peak-hold line; they fall back when paused.
  const meters = [];
  let meterOn = false;
  const meterGo = () => { if (!meterOn && meters.length) { meterOn = true; requestAnimationFrame(meterDraw); } };
  const buf = new Float32Array(1024), lvl = [0, 0], hold = [0, 0], holdT = [0, 0];
  const meterDraw = t => {
    const au = [...document.querySelectorAll("audio")].find(a => !a.paused && a._zan);
    for (let ch = 0; ch < 2; ch++) {
      let pk = 0;
      if (au) { au._zan[ch].getFloatTimeDomainData(buf); for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i])); }
      const v = pk > 0 ? Math.max(0, Math.min(1.05, (20 * Math.log10(pk) + 48) / 48)) : 0;
      lvl[ch] = v > lvl[ch] ? v : Math.max(v, lvl[ch] - 0.02);                       // quick rise, gentle fall
      if (lvl[ch] >= hold[ch] || t - holdT[ch] > 1200) { hold[ch] = lvl[ch]; holdT[ch] = t; }
    }
    meters.forEach(cv => {
      const dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
      if (!r.height) return;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const g = cv.getContext("2d"), W = cv.width, H = cv.height, bw = (W - 2 * dpr) / 2;
      g.clearRect(0, 0, W, H);
      for (let ch = 0; ch < 2; ch++) {
        const x = ch * (bw + 2 * dpr);
        g.fillStyle = "#1c1c1c"; g.fillRect(x, 0, bw, H);
        const segs = 24;
        for (let k = 0; k < segs; k++) {
          const f = (k + 1) / segs; if (f > lvl[ch]) break;
          const db = f * 48 - 48;
          g.fillStyle = db > -3 ? "#ff4d4d" : db > -12 ? "#e3d600" : "#3ccf6e";
          const y = H - (k + 1) * H / segs;
          g.fillRect(x, y + dpr, bw, H / segs - dpr);
        }
        if (hold[ch] > 0.02) { g.fillStyle = "#fcfaed"; g.fillRect(x, H - Math.min(1, hold[ch]) * H, bw, dpr); }
      }
    });
    if (au || lvl[0] > 0.001 || lvl[1] > 0.001) requestAnimationFrame(meterDraw); else meterOn = false;
  };
  document.querySelectorAll("#nowbar > div, .dock > div").forEach(box => {
    const cv = document.createElement("canvas"); cv.className = "vu"; cv.title = "level, left and right (red: pushing into the limiter)";
    box.classList.add("hasvu"); box.append(cv); meters.push(cv);
  });
  document.querySelectorAll("#nowbar .nbtop, .hlbar").forEach(bar => {
    const el = document.createElement("span"); el.className = "boost";
    el.innerHTML = '<button type="button" data-b="-1" title="1 dB quieter">&minus;</button>' +
      '<button type="button" class="lv" title="Volume boost for quiet tapes; tap to go back to 0 dB"></button>' +
      '<button type="button" data-b="1" title="1 dB louder">+</button>';
    el.onclick = e => { const b = e.target.closest("button"); if (!b) return; setBoost(b.classList.contains("lv") ? 0 : boostDb + +b.dataset.b); };
    paintBoost(el); bar.append(el);
    // Simple (the default) or Advanced player, on every screen (Steve 2026-12-29, after Jeff: "simplify"): Simple shows
    // Play, the time, the waveform and Comment; Advanced adds the length, volume trim, Viz, Edit, level meter and zoom.
    // Remembered in the browser; zeta.css hides the extras unless body.uiadv
    const mb = document.createElement("button"); mb.type = "button"; mb.className = "uimode";
    const paintMode = () => { const adv = document.body.classList.contains("uiadv");
      mb.textContent = adv ? "Advanced" : "Simple"; mb.title = adv ? "switch to the Simple player" : "switch to the Advanced player (volume, Viz, zoom, meters)"; };
    mb.onclick = () => { const adv = document.body.classList.toggle("uiadv"); try { localStorage.setItem("zetaUI", adv ? "adv" : "simple"); } catch (e) {}
      document.querySelectorAll("button.uimode").forEach(b => b.dispatchEvent(new Event("zpaint"))); };
    mb.addEventListener("zpaint", paintMode);
    try { if (localStorage.getItem("zetaUI") === "adv") document.body.classList.add("uiadv"); } catch (e) {}
    // a phone or tablet always opens in Simple (GL#51, Steve 2026-12-30 04:42: "I don't agree with defaulting to
    // Advanced"): upright, Simple only and no button (no room); sideways, the button is back and Advanced is one tap away
    const touch = matchMedia("(pointer: coarse)"), land = matchMedia("(orientation: landscape)");
    const byTurn = () => { if (touch.matches) { document.body.classList.remove("uiadv"); paintMode(); } };
    land.addEventListener("change", byTurn); byTurn();
    paintMode(); bar.append(mb);
  });
  // Home: apparitions (Steve 2026-12-11). The logo and its tag line glide up or down (alternating) into the black space;
  // in the room left on the other side a random gallery picture fades in from black, holds, fades out; the logo glides
  // back. Pictures come from the Gallery page's own list, so new gallery items join in by themselves.
  const heroLogo = document.querySelector("main.hero .logo"), heroTag = document.querySelector("main.hero .home-tag");
  // the year slider (GL#26): 1991 at the left (Steve 2026-12-12 14:20: no influences), 1991..2000 evenly over 90%, then
  // 2000..today squeezed into the last 10%. Logo A = the first sticker (early); logo B = Chris's ZETA with "cauliflower"
  // under it (mid), alone (late), swirling (today). Logo B never moves: only "cauliflower" and the swirl change.
  // Steve 2026-12-12 14:24: the timeline is 1991 to 2001, two labels, nothing else; even all the way
  const ERAS = {early: "early Zeta", mid: "mid Zeta", late: "late Zeta"};
  const eraOf = y => y < 1996 ? "early" : y < 1998 ? "mid" : "late";   // early through 1995 (Steve 2026-12-12 22:32, option A; to confirm with the band)
  window.zetaEra = "late"; window.zetaYear = 2001; window.zetaSwirl = true;
  const eraSlider = document.getElementById("era");
  if (eraSlider && heroLogo) {
    const NOW = new Date().getFullYear() + new Date().getMonth() / 12;
    const yearAt = p => 1991 + 10 * p;                                                      // 1991..2001, even
    const art = heroLogo.querySelector(".eraart");
    let artKey = "";
    const show = (key, html) => {                       // the stage's alternative art, cross-faded (never a jump)
      if (key === artKey) return;
      const was = artKey; artKey = key; clearTimeout(art.t);
      if (!key) { heroLogo.classList.remove("alt"); return; }
      if (!was) { art.innerHTML = html; heroLogo.classList.add("alt"); return; }
      art.classList.add("swap"); art.t = setTimeout(() => { art.innerHTML = html; art.classList.remove("swap"); }, 220);
    };
    const set = () => {
      // once the gallery is in, each slider step is one picture and the year is that picture's (Steve 2026-12-12 17:40)
      const P = window.zetaPics, i = +eraSlider.value, max = +eraSlider.max || 1;
      const y = P ? P[Math.min(i, P.length - 1)].y : yearAt(i / max), era = eraOf(y);
      window.zetaEra = era; window.zetaYear = y; window.zetaSwirl = i >= max;   // the rosette swirls at the far right only (2001)
      document.getElementById("erashow").textContent = Math.floor(y) + " \u00b7 " + ERAS[era];
      if (era === "early") show("early", '<img src="img/first-sticker.jpg" alt="the first ZETA sticker, by Nate Arnone">');
      else show("", "");                                // logo B: mid, late and today
      heroLogo.classList.toggle("withcauli", era === "mid");
    };
    eraSlider.addEventListener("input", set); set();

    // the era's slideshow (Steve 2026-12-12): the Gallery's own list, each picture's era from the year in its caption
    // ("1998", "'90", "July 98"); the first sticker is early; no year = the band's 2026 scans and photos, "today"
    const box = document.getElementById("eraslides");
    if (box) fetch("gallery/").then(r => r.text()).then(html => {
      const yearIn = t => { const m = t.match(/\b(19[5-9]\d|20[0-2]\d)\b/) || t.match(/(?:'|\b(?:Jan|Feb|Mar|Apr|May|Jun|July?|Aug|Sep|Oct|Nov|Dec)\w*\.?\s+)(\d{2})\b/);
                            return m ? (m[1].length === 2 ? 1900 + +m[1] : +m[1]) : null; };
      const pics = [...html.matchAll(/\[\s*"([^"]+\.(?:jpe?g|png|webp))"\s*,\s*"(\w+)"\s*,\s*"([^"]*)"\s*(?:,\s*"([^"]*)"\s*)?\]/gi)].map(m => {
        const y = yearIn(m[3]);   // m[4]: the short caption, when there is one (Steve 2026-12-12: short text for small screens)
        return {src: m[1].startsWith("../") ? m[1].slice(3) : m[1].includes("/") ? "gallery/" + m[1] : "img/" + m[1], cap: m[4] || m[3], full: m[3],
                y, era: m[2] === "sticker" ? "early" : y ? eraOf(y) : "newest"}; })
        .filter(x => x.y && !/first-sticker/.test(x.src));    // dated pictures only; the sticker is already the early logo
      // scrub ALL the pictures (Steve 2026-12-12 17:40): oldest to newest, spread evenly along the slider, one step each.
      // in date order: the year, then the day when the caption has one (1998-09-05, New Year's Eve); no day = mid-year
      const md = p => { const m = (p.full || "").match(/\b19\d\d-(\d\d-\d\d)\b/); return m ? m[1] : /new year'?s eve/i.test(p.full || "") ? "12-31" : "06-30"; };
      pics.sort((a, b) => a.y - b.y || md(a).localeCompare(md(b)));
      if (!pics.length) return;
      window.zetaPics = pics;
      const N = pics.length, at = i => N > 1 ? i / (N - 1) : 1;
      eraSlider.min = 0; eraSlider.max = N - 1; eraSlider.step = 1; eraSlider.value = N - 1;
      const pos = f => `calc(8px + (100% - 16px) * ${f.toFixed(4)})`;
      const ticks = document.querySelector(".eraticks"), lbl = document.querySelector(".eralbl");
      // three labels only, left, centre, right (Steve 2026-12-12 17:50): the years of the first, middle and last pictures;
      // a faint tick per picture, the middle one brighter
      const mid = Math.round((N - 1) / 2);
      if (ticks) ticks.innerHTML = pics.map((x, i) => `<i style="left:${pos(at(i))}"${i === mid ? ' class="mid"' : ""}></i>`).join("");
      if (lbl) lbl.innerHTML = [[0, "left:0;transform:none"], [mid, `left:${pos(at(mid))}`], [N - 1, "right:0;left:auto;transform:none"]]
        .map(([i, st]) => `<span style="${st}">${pics[i].y}</span>`).join("");
      const imgs = box.querySelectorAll("img"), cap = box.querySelector("figcaption");
      let front = 0, shown = -1, timer = 0, gen = 0;
      const showPic = (i, snap) => {
        clearTimeout(timer);
        const k = pics[i];
        if (i !== shown) {
          shown = i;
          const back = imgs[1 - front], my = ++gen;
          back.onload = () => {
            if (my !== gen) return;                        // a newer change came first: this one is stale
            box.classList.toggle("snap", snap);
            imgs.forEach(im => im.classList.toggle("on", im === back)); front = 1 - front; cap.textContent = k.cap; };
          back.src = k.src;
        }
        // left alone, the show moves on to the next picture of the same year every 3 s (1 s cross-fade), thumb and all;
        // it never leaves that year, so the logo's era stays put
        const same = pics.map((x, j) => x.y === k.y ? j : -1).filter(j => j >= 0);
        // once the visitor has moved the slider, it stays where they left it (Steve 2026-12-12 22:46): no more auto steps
        if (same.length > 1 && !eraSlider.dataset.touched) timer = setTimeout(() => {
          const j = same[(same.indexOf(i) + 1) % same.length];
          eraSlider.value = j; set(); showPic(j, false); }, 3000);
      };
      ["pointerdown", "keydown", "touchstart"].forEach(ev => eraSlider.addEventListener(ev, () => { eraSlider.dataset.touched = "1"; clearTimeout(timer); }));
      eraSlider.addEventListener("input", () => showPic(+eraSlider.value, true));
      // First visit in a session: the thumb sweeps the whole timeline, 1990 to 2001, in about 10 s, then holds at 2001
      // (Steve 2026-12-12 20:50). The pictures are fetched first so the sweep doesn't stutter (at most 2.5 s wait). Any
      // touch on the slider stops it; no sweep when the visitor's system asks for reduced motion.
      let sweeping = false;
      // when the sweep lands on 2001: a yellow "Drag me" over the thumb for a few seconds (Steve 2026-12-12 22:17)
      const dragHint = () => {
        const box = eraSlider.parentNode, h = document.createElement("div");
        h.className = "draghint"; h.textContent = "Drag me"; box.appendChild(h);
        requestAnimationFrame(() => h.classList.add("on"));
        const bye = () => { h.classList.remove("on"); setTimeout(() => h.remove(), 600); };
        const t = setTimeout(bye, 4000);
        ["pointerdown", "keydown", "touchstart"].forEach(ev => eraSlider.addEventListener(ev, () => { clearTimeout(t); bye(); }, {once: true}));
      };
      const stopSweep = () => { sweeping = false; };
      ["pointerdown", "keydown", "touchstart"].forEach(ev => eraSlider.addEventListener(ev, stopSweep));
      const sweep = () => {
        sweeping = true; const t0 = Date.now(), DUR = 10000;   // 10 s (Steve 2026-12-12 20:58)
        const step = () => {
          if (!sweeping) return;
          const f = Math.min(1, (Date.now() - t0) / DUR), e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;   // ease in and out
          const i = Math.round(e * (N - 1));
          if (+eraSlider.value !== i) { eraSlider.value = i; set(); showPic(i, true); }
          if (f < 1) setTimeout(step, 40); else { sweeping = false; showPic(N - 1, false); dragHint(); }
        };
        step();
      };
      // also on every reload of Home (the browser's reload button, F5, Ctrl+Shift+R), so it can be watched again (20:58)
      const reloaded = (performance.getEntriesByType("navigation")[0] || {}).type === "reload";
      const firstVisit = (reloaded || !sessionStorage.getItem("zetaSwept")) && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (firstVisit) {
        sessionStorage.setItem("zetaSwept", "1");
        eraSlider.value = 0; set(); showPic(0, true);
        Promise.race([Promise.all(pics.map(p => new Promise(ok => { const im = new Image(); im.onload = im.onerror = ok; im.src = p.src; }))),
                      new Promise(ok => setTimeout(ok, 2500))]).then(() => setTimeout(sweep, 400));
      } else { set(); showPic(N - 1, false); }

      // The timeline's soundtrack (Steve 2026-12-12 17:44, GL#28): each picture finds its gig (a date in its caption, New
      // Year's Eve, or a venue name plus the year), else its year; the button plays that gig's best highlight (fire or
      // groove, best band rating) and the tape plays on. While playing, settling on a picture from another gig switches the
      // music to it. Years with no tape on the site: the button says so.
      const hb = document.getElementById("homeplay"), hau = document.getElementById("homeau");
      if (hb && hau) fetch("songs.json").then(r => r.json()).then(d => {
        const kindOf = t => (t.match(/^\s*\(?\s*(fire|groove)!*\s*:/i) || [])[1];
        const stars = x => { const r = (x.reviews || []).filter(v => v.stars != null); return r.length ? r.reduce((a, v) => a + v.stars, 0) / r.length : -1; };
        const isMo = t => /^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:/i.test(t);
        const clips = [];
        // feature: false = a recording not to show off (Steve 2026-12-12 21:24: Emanon Fest, terrible sound)
        // home: false = kept off Home only (Steve 2026-12-12 22:30: Shawbucks)
        const onHome = s => !s.hidden && s.feature !== false && s.home !== false;
        d.shows.filter(onHome).forEach(s => s.songs.filter(x => kindOf(x.title)).forEach(x => {
          const song = s.songs.filter(y => !isMo(y.title) && y.start <= x.start).sort((a, b) => b.start - a.start)[0];
          clips.push({show: s, start: x.start, stars: stars(x), song: song ? song.title : "", date: s.date, year: +s.date.slice(0, 4), clip: true}); }));
        // rated songs count too (Steve 2026-12-12 21:25: every Home link should carry a star), so a gig whose rated moments
        // are all songs (Big Blue Ball 2: Contender) still plays a starred one
        d.shows.filter(onHome).forEach(s => s.songs.filter(x => !isMo(x.title) && stars(x) >= 0).forEach(x =>
          clips.push({show: s, start: x.start, stars: stars(x), song: x.title.replace(/\s*\(.*\)\s*$/, ""), date: s.date, year: +s.date.slice(0, 4)})));
        const VENUES = [["Emanon", "Emanon"], ["WNY", "WNY"], ["10pin", "10pin"], ["Cornerstone", "Cornerstone"], ["Shawbucks", "Shawbucks"],
                        ["Blue Heron", "Blue Heron"], ["Mineral Well", "Mineral Well"], ["Frewsburg", "Frewsburg"], ["Beggars", "Beggars"],
                        ["Big Blue Ball", "Big Blue Ball"]];
        const shows = d.shows.filter(onHome), unfeatured = d.shows.filter(s => s.feature === false || s.home === false);
        const gigOf = p => {                              // the picture's gig: its best highlight, else its first song; else its year
          const full = (p.full || p.cap), dm = full.match(/\b(19\d\d-\d\d-\d\d)\b/);
          let gig = dm ? shows.filter(s => s.date === dm[1]) : [];
          if (!gig.length && /new year'?s eve/i.test(full)) gig = shows.filter(s => s.date === p.y + "-12-31");
          if (!gig.length) { const v = VENUES.find(([k]) => full.includes(k));
            if (v) gig = shows.filter(s => +s.date.slice(0, 4) === p.y && (s.short || s.where).includes(v[1])); }
          if (!gig.length && unfeatured.some(s => dm ? s.date === dm[1] : VENUES.some(([k]) => full.includes(k) && (s.short || s.where).includes(k) && +s.date.slice(0, 4) === p.y)))
            return dm || /^J-card/.test(full) ? null : clips.filter(c => c.year === p.y).sort((a, b) => b.stars - a.stars)[0] || null;   // its J-card: silent
          if (gig.length) {
            const best = clips.filter(c => gig.includes(c.show) && c.stars >= 0).sort((a, b) => zetaScore(b.stars, likesOf(b)) - zetaScore(a.stars, likesOf(a)))[0];
            if (best) return best;
            const s0 = gig[0], first = s0.songs.filter(y => !isMo(y.title)).sort((a, b) => a.start - b.start)[0];
            return {show: s0, start: first ? first.start : 0, song: first ? first.title : "", stars: -1};
          }
          return clips.filter(c => c.year === p.y && c.stars >= 0).sort((a, b) => zetaScore(b.stars, likesOf(b)) - zetaScore(a.stars, likesOf(a)))[0] || null; };
        let cur = null, settle = 0;
        // the band's rating and the fans' likes beside the button (Steve 2026-12-12 21:09), for what plays or would play
        const hm = document.getElementById("homemeta");
        let tallies = {};
        fetch(window.zetaVoteUrl).then(r => r.json()).then(v => { tallies = v.tallies || {}; label(); }).catch(() => {});
        const likesOf = c => { const k = Object.keys(tallies).find(x => x.toLowerCase() === (c.song || "").toLowerCase());
                               return k ? (tallies[k][c.show.file] || 0) : 0; };
        const meta = c => { if (!hm) return;
          if (!c) { hm.innerHTML = ""; return; }
          const n = likesOf(c), sc = zetaScore(c.stars, n);
          // one rating out of 10 (GL#52); nothing when there is neither band stars nor likes
          hm.innerHTML = c.stars >= 0 || n ? `<span class="r" title="${zetaScoreTip(c.stars, n)}">&#9733; ${sc.toFixed(1)}</span>` : ""; };
        const label = () => {                             // playing: what plays; paused or idle: what this picture would play
          const p = pics[+eraSlider.value], c = gigOf(p);
          meta(cur && !hau.paused ? cur : c);
          // ↗ beside the button: the same moment in Tapes: Highlights (a clip) or Tapes by Show (a song) (Steve 2026-12-12 22:49)
          const hj = document.getElementById("homejump"), jc = cur && !hau.paused ? cur : c;
          if (hj) { hj.hidden = !jc; if (jc) hj.href = jc.clip ? `highlights/?clip=${encodeURIComponent(jc.show.file)}@${jc.start}` : "shows/"; }
          if (cur && !hau.paused) { hb.disabled = false; hb.innerHTML = `&#10074;&#10074; ${cur.song || "Listen"} · ${cur.show.short}`; return c; }
          hb.disabled = !c;
          hb.innerHTML = c ? `&#9654; ${c.song || "Listen"} · ${c.show.short}` : `no audio for this one`;
          return c; };
        const start = c => { cur = c;
          const src = zetaSrc(c.show.file, c.show.archive), go = () => { hau.currentTime = c.start; hau.play(); };
          if (hau.getAttribute("src") !== src) { hau.src = src; hau.preload = "metadata"; hau.addEventListener("loadedmetadata", go, {once: true}); hau.load(); }
          else go(); };
        hb.onclick = () => { const c = label();
          if (cur && !hau.paused) { hau.pause(); return; }          // the button pauses whatever plays
          const same = cur && (!c || c.show.date === cur.show.date);
          if (same && hau.paused) hau.play();                     // paused on the same gig: carry on
          else if (c) start(c); };
        ["play", "pause"].forEach(ev => hau.addEventListener(ev, label));
        eraSlider.addEventListener("input", () => { label(); clearTimeout(settle);
          settle = setTimeout(() => { const c = gigOf(pics[+eraSlider.value]); if (c && cur && !hau.paused && c.show.date !== cur.show.date) start(c); }, 500); });
        new MutationObserver(label).observe(box.querySelector("figcaption"), {childList: true, characterData: true, subtree: true});
        label();
      });
    });
  }
  // switched off (Steve 2026-12-12 13:42: stop the movement while the slider idea is fleshed out; interactivity beats
  // random motion). Set to true to bring the apparitions back.
  const APPARITIONS = false;
  if (APPARITIONS && heroLogo && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const ap = document.createElement("figure"); ap.className = "apparition";
    ap.innerHTML = '<img alt=""><figcaption></figcaption>'; document.body.appendChild(ap);
    const move = y => [heroLogo, heroTag].forEach(el => el && (el.style.transform = y ? `translateY(${y}px)` : ""));
    fetch("gallery/").then(r => r.text()).then(async html => {
      // each picture's era from the year in its caption ("1998", "'90", "July 98"); the first sticker is early;
      // pictures with no year are the band's scans and photos sent in 2026, so they show with "today" (GL#26)
      const yearIn = t => { const m = t.match(/\b(19[5-9]\d|20[0-2]\d)\b/) || t.match(/(?:'|\b(?:Jan|Feb|Mar|Apr|May|Jun|July?|Aug|Sep|Oct|Nov|Dec)\w*\.?\s+)(\d{2})\b/);
                            return m ? (m[1].length === 2 ? 1900 + +m[1] : +m[1]) : null; };
      const pics = [...html.matchAll(/\[\s*"([^"]+\.(?:jpe?g|png|webp))"\s*,\s*"(\w+)"\s*,\s*"([^"]*)"\s*\]/gi)]
        .map(m => { const y = yearIn(m[3]);
          return [m[1].startsWith("../") ? m[1].slice(3) : m[1].includes("/") ? "gallery/" + m[1] : "img/" + m[1], m[3],
                  m[2] === "sticker" ? "early" : y ? eraOf(y) : "newest"]; });
      if (!pics.length) return;
      let up = true, last = "";
      await wait(3000);                                   // the logo first, alone (timings: Steve 2026-12-12)
      for (;;) {
        const nav = document.querySelector("nav.top"), navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
        const tagBottom = (heroTag || heroLogo).getBoundingClientRect().bottom;   // measured at rest, before any glide
        const top = heroLogo.getBoundingClientRect().top - navBottom, bottom = innerHeight - tagBottom;
        const shift = Math.max(0, (up ? top : bottom) - 12), room = (up ? bottom : top) + shift - 44;   // 22 px clear of the tag line and the edge
        if (room < 140 || document.hidden) { await wait(15000); continue; }
        move(up ? -shift : shift); await wait(2200);        // glide away
        const pool = pics.filter(x => x[2] === window.zetaEra);      // only the era picked on the slider (GL#26)
        if (!pool.length) { move(0); await wait(2200 + 4000); up = !up; continue; }
        let k; do { k = Math.floor(Math.random() * pool.length); } while (pool.length > 1 && pool[k][0] === last); last = pool[k][0];
        const img = ap.querySelector("img"); img.src = pool[k][0]; ap.querySelector("figcaption").textContent = pool[k][1];
        await new Promise(r => { if (img.complete) r(); else { img.onload = r; img.onerror = r; } });
        const after = up ? tagBottom - shift + 22 : navBottom + 12;   // from the planned position, not mid-glide
        Object.assign(ap.style, {top: after + "px", height: room + "px"});
        ap.classList.add("on"); await wait(3000 + 2000);    // fade in from black, hold
        ap.classList.remove("on"); await wait(3000);        // fade out
        move(0); await wait(2200 + 4000);                   // glide home, rest
        up = !up;
      }
    });
  }

  // Home: the rosette from the A of the old ZETA sticker (vov1607 GL#15). One Spirograph line: a wheel of
  // w = 8 teeth rolling inside a ring of n = 13 (13 loops, the first pointing down), hole 0.49 of the outer
  // size. It rests as on the sticker, then now and then breathes and swirls with motion trails, and comes
  // back to rest exactly (every motion term is multiplied by m, which eases 0 -> 0.94 -> 0).
  const ro = document.getElementById("rosette");
  if (ro) {
    const g = ro.getContext("2d"), N = 13, W = 8, HOLE = 0.49, LAPS = 8, K = (N - W) / W;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const CYCLE = 27, REST = 6, RAMP = 3;   // seconds: rest, ramp up, swirl, ramp down
    // start moving 1 s after the page opens (Steve 2026-12-06 22:37: it sat still 10+ s on refresh and looked frozen)
    const START = REST - 1;
    const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : (1 - Math.cos(Math.PI * x)) / 2;
    const t0 = performance.now();
    // Steve 2026-12-05: the logo "occasionally freezes and pixelates". The old trails faded the canvas a little
    // each frame, which never quite reaches zero and left a gritty residue; and a 300-px canvas shrunk to about
    // 90 px made the thin line shimmer. Now: the canvas matches its on-screen size (sharp on any screen), every
    // frame is cleared, and the trail is the last few shapes redrawn fainter. Drawing stops while the
    // rosette is at rest or the tab is hidden.
    const shape = t => {
      const c = (t + START) % CYCLE;
      const m = still || window.zetaSwirl === false ? 0 : 0.94 * (c < REST ? 0 : c < REST + RAMP ? ease((c - REST) / RAMP)
                                   : c < CYCLE - RAMP ? 1 : ease((CYCLE - c) / RAMP));
      return {m, hole: HOLE + 0.2 * m * Math.sin(t * 1.1), phi: 2.5 * m * Math.sin(t * 0.45),   // swirl keeps the line closed
              rot: Math.PI / 2 + 0.8 * m * Math.sin(t * 0.3)};
    };
    const line = (p, size, alpha) => {
      const cx = size / 2, cy = size / 2, outer = 0.46 * size, inner = p.hole * outer;
      const cc = (outer + inner) / 2, dd = (outer - inner) / 2, cr = Math.cos(p.rot), sr = Math.sin(p.rot);
      g.globalAlpha = alpha; g.beginPath();
      const steps = 360 * LAPS;
      for (let i = 0; i <= steps; i++) {
        const a = 2 * Math.PI * LAPS * i / steps;
        const x = cc * Math.cos(a) + dd * Math.cos(K * a + p.phi), y = cc * Math.sin(a) - dd * Math.sin(K * a + p.phi);
        const X = cx + x * cr - y * sr, Y = cy + x * sr + y * cr;
        i ? g.lineTo(X, Y) : g.moveTo(X, Y);
      }
      g.closePath(); g.stroke();
    };
    let restDrawn = false;
    const draw = now => {
      if (!still) requestAnimationFrame(draw);
      const t = (now - t0) / 1000, p = shape(t);
      const want = Math.max(60, Math.round(ro.getBoundingClientRect().width * (window.devicePixelRatio || 1)));
      const resized = ro.width !== want;
      if (resized) { ro.width = ro.height = want; restDrawn = false; }
      if (p.m < 0.001 && restDrawn) return;                // at rest: the picture is already there
      const size = ro.width;
      g.clearRect(0, 0, size, size);
      g.strokeStyle = "#ffffff"; g.lineWidth = Math.max(1, size / 110);   // white, like the original logo (2026-12-06) g.lineJoin = "round";
      if (p.m > 0.01) for (let k = 5; k >= 1; k--) line(shape(t - k * 0.05), size, 0.12 * p.m * (6 - k) / 5);   // trails
      line(p, size, 1); g.globalAlpha = 1;
      restDrawn = p.m < 0.001;
    };
    window.addEventListener("resize", () => { restDrawn = false; });
    requestAnimationFrame(draw);
  }

  // Viz (Steve 2026-12-26, GL#45): a button in a player bar opens the Viz; viz.js loads on first use. Used by all three
  // Tapes views (by Show, by Song, Highlights; Steve 2026-12-27)
  // "Loading..." at once when the Viz is asked for (Steve 2026-12-27: "reduces the freeze-up anxiety"): the small rosette
  // icon (already loaded as the tab icon) turning, until the Viz opens; viz.js removes it
  window.zetaVizLoading = () => {
    if (document.getElementById("zviz-loading")) return;
    const d = document.createElement("div"); d.id = "zviz-loading";
    d.style.cssText = "position:fixed;inset:0;z-index:10000;background:#000c;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:16px Segoe UI,sans-serif;color:#ddd";
    d.innerHTML = `<img src="${base}img/rosette-icon.svg" alt="" style="width:72px;height:72px;animation:zvizspin 2.4s linear infinite"><div>Loading the Viz…</div>` +
      `<style>@keyframes zvizspin { to { transform: rotate(360deg); } }</style>`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 30000);                    // never stuck: gone after 30 s whatever happens
  };
  // phone held sideways (GL#51, Steve 2026-12-30 04:46): the tabs and the filter bar slide away when scrolling down and
  // come back on a small scroll up; the player stays at the bottom (zeta.css: body.hidebars)
  { const touch = matchMedia("(pointer: coarse)"), land = matchMedia("(orientation: landscape)"), nav = document.querySelector("nav.top");
    let hi = scrollY, lo = scrollY;   // the furthest point since the bars last changed (Steve 2026-12-31: slow scrolling up never brought them back)
    const setH = () => { if (nav) document.documentElement.style.setProperty("--navh", nav.offsetHeight + "px"); };
    addEventListener("scroll", () => { if (!touch.matches || !land.matches) { document.body.classList.remove("hidebars"); return; }
      const y = scrollY, hidden = document.body.classList.contains("hidebars");
      if (hidden) { hi = Math.max(hi, y); if (hi - y > 12 || y < 30) { document.body.classList.remove("hidebars"); lo = y; } }
      else { lo = Math.min(lo, y); if (y - lo > 24 && y > 60) { document.body.classList.add("hidebars"); hi = y; } } }, {passive: true});
    addEventListener("resize", setH); setH(); }
  window.zetaAddViz = (bar, au) => {
    if (!bar || bar.querySelector("[data-viz]")) return;
    const vb = document.createElement("button");
    vb.type = "button"; vb.textContent = "◎ Viz"; vb.title = "visualization (V opens and closes)"; vb.dataset.viz = "1";
    vb.style.cssText = "font:12px Segoe UI,sans-serif;padding:1px 9px;border-radius:9px;border:1px solid #888;background:#0008;color:#ddd;cursor:pointer;margin-left:6px";
    vb.tabIndex = -1; vb.addEventListener("mousedown", e => e.preventDefault());
    const addCmt = () => { if (bar.querySelector(".cmtb")) return; if (!window.zetaCommentBtn) return setTimeout(addCmt, 300);
      // the song under the playhead, from the waveform's song labels; else the now-playing line
      const np = () => { const w = au._zwave, s = w && w.songAt(au.currentTime || 0); if (s) return s;
        const n = document.getElementById("np") || document.getElementById("now"); return (n && n.textContent.trim()) || "this tape"; };
      bar.appendChild(window.zetaCommentBtn(np, () => au.dataset.file || "", () => au.currentTime || 0)); };
    addCmt();
    // full screen (Steve 2026-12-29: "in landscape, how to hide the browser bars?"): a ⛶ button, shown on a phone held
    // sideways (zeta.css); one tap hides the browser's bars, a second brings them back. Browsers allow it only after a tap
    const de = document.documentElement;
    if (de.requestFullscreen && !bar.querySelector(".fsbtn")) {
      const fb = document.createElement("button"); fb.type = "button"; fb.className = "fsbtn"; fb.textContent = "⛶";
      fb.title = "full screen (hide the browser's bars)";
      fb.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else de.requestFullscreen().catch(() => {}); };
      bar.appendChild(fb);
    }
    vb.onclick = () => {
      if (!window.zetaViz || !window.zetaViz.isOpen()) zetaVizLoading();
      const go = () => window.zetaViz.open(au);
      if (window.zetaViz) return go();
      const s = document.createElement("script"); s.src = base + "viz.js" + (SUBV["viz.js"] ? "?v=" + SUBV["viz.js"] : ""); s.onload = go; document.head.appendChild(s);
    };
    bar.appendChild(vb);
  };
  // V opens and closes the Viz on every Tapes view (Steve 2026-12-27: "V doesn't work in Highlights"); by Show has its
  // own key handler, so this one serves the pages without it (by Song, Highlights)
  document.addEventListener("keydown", e => {
    if (document.getElementById("player") || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable) return;
    const au2 = window.zetaTapePlayer;
    // 1 to 9 = song 1 to 9 of the tape playing, arrows = 5 s (Shift: 1 s), as on by Show (Steve 2026-12-27: "the number
    // hotkeys jump to a certain song; I used it all the time")
    // Highlights: 1 to 9 = clip 1 to 9 of the reel (Steve 2026-12-27)
    const reelClips = document.querySelectorAll("#reel .clip");
    if (/^[1-9]$/.test(e.key) && reelClips.length) { const c = reelClips[+e.key - 1]; if (c) { c.click(); c.scrollIntoView({block: "nearest"}); } e.preventDefault(); return; }
    if (/^[1-9]$/.test(e.key) && au2 && au2.dataset.file) {
      const go = d => { const sh = d.shows.find(x => x.file === au2.dataset.file); if (!sh) return;
        const songs = sh.songs.filter(x => !/^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote|comment)!*\s*:/i.test(x.title)).sort((p, q) => p.start - q.start);
        const x = songs[+e.key - 1]; if (x) { au2.currentTime = x.start; au2.play(); } };
      if (window.zetaSongsData) go(window.zetaSongsData);
      else fetch(base + "songs.json").then(r => r.json()).then(d => { window.zetaSongsData = d; go(d); });
      e.preventDefault(); return;
    }
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && au2 && au2.src) {
      au2.currentTime = Math.max(0, Math.min(au2.duration || 1e9, (au2.currentTime || 0) + (e.key === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 1 : 5)));
      e.preventDefault(); return;
    }
    if (e.key !== "v" && e.key !== "V") return;
    if (window.zetaViz && window.zetaViz.isOpen()) window.zetaViz.shut();
    else { const vb = document.querySelector("[data-viz]"); if (vb) vb.click(); else return; }
    e.preventDefault();
  });
  // which tape a player holds, for edit mode and the Viz (they read au.dataset.file)
  window.zetaSetTape = (au, file) => { if (au.dataset.file !== file) { au.dataset.file = file; document.dispatchEvent(new CustomEvent("zeta:tape", {detail: {file}})); } };
  // Shows: one shared player in a bar at the bottom (Steve 2026-12-05: one thing plays at a time, so one
  // timeline). A show's play button starts it; a song link jumps the player to the song's start.
  const player = document.getElementById("player");
  if (player) {
    zetaFallback(player, () => player.dataset.file);
    const np = document.getElementById("np");
    // the bar's own play button and clock (the browser's audio bar is gone: one timeline only)
    const nbplay = document.getElementById("nbplay"), nbtime = document.getElementById("nbtime");
    const mm = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
    if (nbplay) {
      nbplay.onclick = () => { player.paused ? player.play() : player.pause(); };
      const tick = () => { nbtime.innerHTML = `${mm(player.currentTime || 0)}<span class="tdur"> / ${mm(player.duration || 0)}</span>`;
                           nbplay.innerHTML = player.paused ? "&#9654;" : "&#10074;&#10074;"; };
      ["timeupdate", "play", "pause", "loadedmetadata"].forEach(ev => player.addEventListener(ev, tick));
    }
    // a show holds one or more tape sides (.sideblk, one per file), played in order (Steve 2026-12-06)
    const blk = file => document.querySelector(`.sideblk[data-file="${file}"]`) || document.querySelector(`.show[data-file="${file}"]`);
    const filesOf = show => (show.dataset.files || show.dataset.file).split(" ");
    const sync = () => document.querySelectorAll(".show").forEach(s => {
      const on = filesOf(s).includes(player.dataset.file);
      s.classList.toggle("on", on);
      s.querySelector("button.play").innerHTML = on && !player.paused ? "&#10074;&#10074; Pause" : "&#9654; Play";   // labelled (2026-12-06)
    });
    // Timeline: the tape's waveform with its songs and moments (wave.js, peaks from zeta/peaks).
    const wv = document.getElementById("wave");
    let wave = null;
    const setWave = () => {
      const show = blk(player.dataset.file);
      if (!wave || !show) return;
      document.dispatchEvent(new CustomEvent("zeta:tape", {detail: {file: player.dataset.file}}));   // edit mode listens
      wave.load(base + "peaks/" + player.dataset.file.replace(/\.mp3$/, ".json"));
      wave.marks([...show.querySelectorAll("a.seek")].map(a => {
        const moment = a.classList.contains("moment"), pill = a.parentElement.querySelector(".est");
        const lm = a.textContent.match(/(\d+):(\d{2})\s*$/);        // fire length, 30 s unless given
        return {t: +a.dataset.t, len: a.dataset.len ? +a.dataset.len : !a.classList.contains("fire") ? 0 : lm ? +lm[1] * 60 + +lm[2] : 30,   // marked end wins (Steve 2026-12-05)
                label: a.firstChild ? a.firstChild.textContent.replace(/^\S+\s/, moment ? "" : "$&") : "",
                num: moment ? "" : ((a.parentElement.querySelector(".num") || {}).textContent || "").trim(),   // song number pill on the waveform (Steve 2026-12-24)
                kind: moment ? (["fire", "note", "groove", "quote"].find(k => a.classList.contains(k)) || "moment")
                             : (pill && pill.classList.contains("ok") ? "song" : "est")};
      }));
    };
    if (wv) {
      const sc = document.createElement("script");
      sc.src = base + "wave.js" + (ver ? "?v=" + ver : "");
      sc.onload = () => { wave = ZetaWave(wv, player); window.zetaTapeWave = wave; window.zetaTapePlayer = player; if (player.dataset.file) setWave(); };
      document.head.appendChild(sc);
    }
    zetaAddViz(document.querySelector("#nowbar .nbtop"), player);
    const playFrom = (file, t, label) => {
      document.body.classList.add("playing"); np.textContent = label;
      const go = () => { player.currentTime = t; player.play(); };
      if (player.dataset.file !== file) {
        const sh = blk(file);
        player.dataset.file = file; player.src = zetaSrc(file, sh && sh.dataset.archive); setWave();
        player.preload = "metadata"; player.addEventListener("loadedmetadata", go, {once:true}); player.load(); sync();
      } else go();
    };
    window.zetaPlayFrom = playFrom;                          // edit mode's all-marks list jumps to any tape (2026-12-27)
    document.querySelectorAll("button.play").forEach(b => b.addEventListener("click", e => {
      e.preventDefault();                       // the button sits in the fold-out line: play, do not fold
      const show = b.closest(".show"); show.open = true;
      if (filesOf(show).includes(player.dataset.file)) { player.paused ? player.play() : player.pause(); }
      else { const first = filesOf(show)[0]; playFrom(first, 0, (blk(first) || show).dataset.label); }
    }));
    document.querySelectorAll("a.seek").forEach(a => a.addEventListener("click", e => {
      e.preventDefault();
      const side = a.closest(".sideblk") || a.closest(".show");
      playFrom(side.dataset.file, +a.dataset.t, side.dataset.label + " · " + a.textContent);
    }));
    player.addEventListener("play", sync); player.addEventListener("pause", sync);
    // keyboard (Steve 2026-12-24): 1-9 = song 1-9 of the show, up/down = previous/next song (sides roll on), left/right
    // = 5 s back/ahead (Shift: 1 s), Home = start of the tape, + / - = zoom, F = fit. Never while typing in a box.
    const songsOf = show => [...show.querySelectorAll("a.seek")].filter(a => !a.classList.contains("moment"));
    const where = (show, a) => { const side = a.closest(".sideblk") || show; return [filesOf(show).indexOf(side.dataset.file), +a.dataset.t]; };
    window.addEventListener("keydown", e => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.target.closest("input, textarea, select, [contenteditable]") || !player.dataset.file) return;
      const show = [...document.querySelectorAll(".show")].find(x => filesOf(x).includes(player.dataset.file));
      const songs = show ? songsOf(show) : [], fi = show ? filesOf(show).indexOf(player.dataset.file) : 0, now = player.currentTime || 0;
      const cur = songs.reduce((c, a, i) => { const [f, t] = where(show, a); return f < fi || (f === fi && t <= now + 0.5) ? i : c; }, -1);
      // paused stays paused (Steve 2026-12-28: "it starts playing, so I cannot grab the timestamp")
      const go = i => { if (!songs[i]) return; const was = player.paused; songs[i].click();
        if (was) { const hold = () => player.pause(); player.pause(); player.addEventListener("play", hold);
          setTimeout(() => player.removeEventListener("play", hold), 1500); } };   // a side change starts playing later
      const zoom = z => { const b = document.querySelector(`#nowbar button[data-z="${z}"]`); if (b) b.click(); };
      const k = e.key;
      if (/^[1-9]$/.test(k)) go(+k - 1);
      else if (k === "ArrowDown") go(cur + 1);
      else if (k === "ArrowUp") go(now - (songs[cur] ? where(show, songs[cur])[1] : 0) > 3 || cur < 1 ? Math.max(cur, 0) : cur - 1);   // like a CD player: back to this song's start first
      else if (k === "ArrowRight" || k === "ArrowLeft") player.currentTime = Math.max(0, Math.min(player.duration || 1e9, now + (k === "ArrowRight" ? 1 : -1) * (e.shiftKey ? 1 : 5)));
      else if (k === "Home") player.currentTime = 0;
      else if (k === "+" || k === "=") zoom("in");
      else if (k === "-" || k === "_") zoom("out");
      else if (k === "f" || k === "F") zoom("all");
      else if (k === "v" || k === "V") {                       // V = Viz on/off (Steve 2026-12-26)
        if (window.zetaViz && window.zetaViz.isOpen()) window.zetaViz.shut();
        else { const vb = document.querySelector("#nowbar [data-viz]"); if (vb) vb.click(); }
      }
      else return;
      e.preventDefault();
    });
    // at the end of a side, roll on to the show's next side
    player.addEventListener("ended", () => {
      const show = [...document.querySelectorAll(".show")].find(x => filesOf(x).includes(player.dataset.file));
      if (!show) return;
      const fs = filesOf(show), next = fs[fs.indexOf(player.dataset.file) + 1];
      if (next) playFrom(next, 0, (blk(next) || show).dataset.label);
    });
    // the event list lights the line that is playing (Steve 2026-12-05)
    let lit = null;
    player.addEventListener("timeupdate", () => {
      const show = blk(player.dataset.file);
      let cur = null;
      if (show) for (const a of show.querySelectorAll(".ev a.seek")) if (+a.dataset.t <= player.currentTime + 0.5) cur = a.parentElement;
      if (cur !== lit) { if (lit) lit.classList.remove("now"); if (cur) cur.classList.add("now"); lit = cur; }
    });
  }

  // Liner notes open in a floating viewer: Esc closes, left and right arrows step through that show's scans
  // (Steve 2026-12-05). Uses the gallery's #lb look.
  document.addEventListener("click", e => {
    const a = e.target.closest("a.liner"); if (!a) return;
    e.preventDefault();
    const set = [...a.closest(".show").querySelectorAll("a.liner")].map(x => x.getAttribute("href"));
    let i = set.indexOf(a.getAttribute("href"));
    let lb = document.getElementById("lb");
    if (!lb) {
      lb = document.createElement("div"); lb.id = "lb";
      lb.innerHTML = '<button class="navb prev" aria-label="previous">&lsaquo;</button><img alt="liner notes"><p></p>' +
                     '<button class="navb next" aria-label="next">&rsaquo;</button>';
      document.body.appendChild(lb);
    }
    const img = lb.querySelector("img"), cap = lb.querySelector("p");
    const show = k => { i = (k + set.length) % set.length; img.src = set[i];
                        cap.textContent = `${a.closest(".show").dataset.label}  (${i + 1} of ${set.length})  Esc to close`; };
    show(i); lb.classList.add("on");
    lb.onclick = ev => { if (!ev.target.closest(".navb")) lb.classList.remove("on"); };
    lb.querySelector(".prev").onclick = () => show(i - 1);
    lb.querySelector(".next").onclick = () => show(i + 1);
    document.onkeydown = ev => { if (!lb.classList.contains("on")) return;
      if (ev.key === "Escape") lb.classList.remove("on");
      if (ev.key === "ArrowLeft") show(i - 1);
      if (ev.key === "ArrowRight") show(i + 1); };
  });

  // Tapes: filter by sound quality, sort by date or best sound (Steve 2026-12-05). Unrated tapes count as 0.
  const filt = document.querySelector(".filt");
  if (filt) {
    const list = filt.parentNode, items = [...list.querySelectorAll(".yr, details.show")];
    let min = 0, sort = "date";
    const apply = () => {
      const shows = items.filter(x => x.matches("details.show"));
      const snd = x => +(x.dataset.sound || 0);
      if (sort === "sound") [...shows].sort((a, b) => snd(b) - snd(a)).forEach(x => list.insertBefore(x, list.querySelector("#nowbar")));
      else items.forEach(x => list.insertBefore(x, list.querySelector("#nowbar")));
      // min -1 = "unrated": only tapes without a sound score yet
      shows.forEach(x => x.style.display = (min < 0 ? !x.dataset.sound : snd(x) >= min) ? "" : "none");
      items.filter(x => x.matches(".yr")).forEach(y => {
        let n = y.nextElementSibling, any = false;
        while (n && n.matches("details.show")) { if (n.style.display !== "none") any = true; n = n.nextElementSibling; }
        y.style.display = sort === "date" && any ? "" : "none";
      });
      filt.querySelectorAll("[data-min]").forEach(b => b.classList.toggle("on", +b.dataset.min === min));
      filt.querySelectorAll("[data-sort]").forEach(b => b.classList.toggle("on", b.dataset.sort === sort));
    };
    filt.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.min) min = +b.dataset.min; if (b.dataset.sort) sort = b.dataset.sort; apply(); });
  }

  // Songs: hover (or tap) a date to hear 30 seconds from the song's start. A click keeps it playing, with the
  // player bar and the marked-up waveform framed around the song (Steve 2026-12-05).
  const pv = document.getElementById("preview");
  if (pv) {
    let pvFile = null;
    zetaFallback(pv, () => pvFile);
    let timer = null, cur = null, pinned = false, wave = null, data = null;
    const isMo = t => /^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:/i.test(t);
    const isFire = t => /^\s*\(?\s*fire!*\s*:/i.test(t);
    const lenOf = t => { const m = t.match(/(\d+):(\d{2})\s*\)?\s*$/); return m ? +m[1] * 60 + +m[2] : 30; };
    const mm = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
    const wv = document.getElementById("wave"), nbplay = document.getElementById("nbplay"), nbtime = document.getElementById("nbtime");
    if (wv) {
      const sc = document.createElement("script");
      sc.src = base + "wave.js" + (ver ? "?v=" + ver : "");
      sc.onload = () => { wave = ZetaWave(wv, pv); window.zetaTapeWave = wave; window.zetaTapePlayer = pv;
                          zetaAddViz(document.querySelector("#nowbar .nbtop"), pv); };
      document.head.appendChild(sc);
      fetch(base + "songs.json").then(r => r.json()).then(d => { data = d; });
      nbplay.onclick = () => { pinned = true; clearTimeout(timer); pv.paused ? pv.play() : pv.pause(); };
      ["timeupdate", "play", "pause", "loadedmetadata"].forEach(ev => pv.addEventListener(ev, () => {
        nbtime.innerHTML = `${mm(pv.currentTime || 0)}<span class="tdur"> / ${mm(pv.duration || 0)}</span>`;
        nbplay.innerHTML = pv.paused ? "&#9654;" : "&#10074;&#10074;"; }));
    }
    const frame = el => {                     // the bar: this recording's waveform and marks, around the song
      document.body.classList.add("playing");
      document.getElementById("np").textContent = el.title.replace(/, start confirmed$/, "") + " · " + el.closest(".song").querySelector(".st").textContent;
      if (!wave) return;
      const show = data && data.shows.find(s => s.file === el.dataset.file), t = +el.dataset.t;
      wave.load(base + "peaks/" + el.dataset.file.replace(/\.mp3$/, ".json"));
      wave.marks(show ? show.songs.map(x => isMo(x.title)
        ? {t: x.start, kind: (x.title.match(/^\s*\(?\s*(fire|note|groove|quote)!*\s*:/i) || [, "moment"])[1].toLowerCase(), len: x.end > x.start ? x.end - x.start : isFire(x.title) ? lenOf(x.title) : 0}
        : {t: x.start, label: x.title, kind: x.confirmed ? "song" : "est"}) : []);
      const next = show ? show.songs.filter(x => !isMo(x.title) && x.start > t).map(x => x.start).sort((a, b) => a - b)[0] : null;
      wave.zoom(Math.max(0, t - 20), (next || t + 300) + 20);
    };
    const stop = () => { pv.pause(); clearTimeout(timer); if (cur) cur.classList.remove("playing"); cur = null; pinned = false; };
    // a song cut by a tape flip (pill marked A->B) plays on into the next side from its start
    pv.addEventListener("ended", () => {
      if (!cur || !cur.dataset.next) return;
      const file = cur.dataset.next, sh = document.querySelector(`.ver[data-file="${file}"]`);
      pvFile = file; zetaSetTape(pv, file); pv.src = zetaSrc(file, sh && sh.dataset.archive);
      pv.addEventListener("loadedmetadata", () => { pv.currentTime = 0; pv.play(); }, {once: true}); pv.load();
      if (wave) { wave.load(base + "peaks/" + file.replace(/\.mp3$/, ".json")); wave.zoom(0, 120); }
    });
    const play = (el, keep) => {
      if (cur === el) { if (keep) { pinned = true; clearTimeout(timer); } return; }
      stop(); cur = el; pinned = !!keep; el.classList.add("playing"); frame(el);
      const src = zetaSrc(el.dataset.file, el.dataset.archive); pvFile = el.dataset.file; zetaSetTape(pv, pvFile);
      const go = () => { pv.currentTime = +el.dataset.t; pv.play(); if (!pinned) timer = setTimeout(stop, 30000); };
      if (pv.getAttribute("src") !== src) { pv.src = src; pv.preload = "metadata"; pv.addEventListener("loadedmetadata", go, {once:true}); pv.load(); } else go();
    };
    document.querySelectorAll(".ver").forEach(el => {
      // click to play, click again to stop; no playing on hover (Steve 2026-12-06: "mouseover is a bad idea")
      el.addEventListener("click", () => cur === el ? stop() : play(el, true));
    });
  }

  // Simple view by default, a "Show details" switch on Tapes and by Song (Steve 2026-12-06 21:57); remembered per browser
  if (document.querySelector("details.show, .song .ver")) {
    // Detail: Simple · Full, a two-choice group like Sound and Sort (Steve 2026-12-06 22:35)
    const sw = document.createElement("div"); sw.className = "fgrp dtl-grp";
    sw.innerHTML = '<span class="flbl">Detail:</span><button data-d="">Simple</button><button data-d="1"' +
      ' title="banter, fire and other moments, notes, credits, ratings">Full</button>';
    const set = on => { document.body.classList.toggle("details", on); localStorage.setItem("zetaDetails", on ? "1" : "");
      sw.querySelectorAll("button").forEach(b => b.classList.toggle("on", !!b.dataset.d === on)); };
    set(!!localStorage.getItem("zetaDetails"));
    sw.querySelectorAll("button").forEach(b => b.onclick = () => set(!!b.dataset.d));
    const h1 = document.querySelector("main h1");
    // one shaded filter bar, labelled View · Filter · Sort · Detail (Steve 2026-12-06 22:29 and 22:35)
    if (h1) { const bar = document.createElement("div"); bar.className = "fbar"; h1.after(bar);
      const browse = document.getElementById("browse"), filt = document.querySelector(".filt");
      if (browse && browse.firstChild && browse.firstChild.nodeType === 3) browse.firstChild.textContent = "View: ";
      if (filt) filt.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = n.textContent
        .replace("Sound:", "Filter by sound:").replace("Sort:", "Sort:"); });
      [browse, filt, sw].forEach(x => x && bar.append(x));
      // phones: Filter, Sort and Detail fold behind one gear pill at the end of the View row (Steve 2026-12-12 16:36)
      const opt = document.createElement("button"); opt.type = "button"; opt.className = "optsw"; opt.title = "Options: filter, sort, detail";
      opt.innerHTML = "&#9881;&#xFE0E; &#9662;"; opt.setAttribute("aria-expanded", "false");
      opt.onclick = () => opt.setAttribute("aria-expanded", String(bar.classList.toggle("open")));
      (browse || bar).append(opt); }
  }
  // Tapes: by Fire gets the same shaded bar: View, then its reels (Steve 2026-12-12 16:21)
  if (onHl && h1) { const bar = document.createElement("div"); bar.className = "fbar"; h1.after(bar);
    [document.getElementById("browse"), document.querySelector(".reels")].forEach(x => x && bar.append(x)); }

  // "Band 7.5": a click opens each reviewer's rating; a click anywhere else closes it (Steve 2026-12-08)
  document.addEventListener("click", e => {
    const rt = e.target.closest && e.target.closest("button.rt");
    document.querySelectorAll(".rt.open, .more.open").forEach(x => { if (x !== rt) x.classList.remove("open"); });
    if (rt) { e.preventDefault(); e.stopPropagation(); rt.classList.toggle("open"); }
  });

  // Fan +1s (vov1607 GL#19, Steve 2026-12-06): a visitor +1s every version they like, as many as they like (21:56:
  // there is no "the best"), no signup; a second tap takes it back. They go to Steve's Google Sheet
  // (scripts/fan-votes.gs in vov1607); the count changes at once; a tap that cannot be sent waits in the browser and is
  // sent again on the next visit. Trophies = the versions with the highest counts on the site (two of one song is fine).
  const VOTE_URL = "https://script.google.com/macros/s/AKfycbx0wkCeVmKcc4Od1opZDNZX1hcJlyn4v9JMqwCZzHjj0QXSPRtkX0j5kRsXrwyi4BpH/exec";   // Steve's "Zeta votes" Sheet (public on purpose)
  window.zetaVoteUrl = VOTE_URL;
  // Tapes votes too (Steve 2026-12-06): each song line there has a "+" for that version, shared with by Song
  if (VOTE_URL && document.querySelector(".song .ver, .ev.sg[data-song], #reel, audio")) {
    const store = (k, v) => v === undefined ? JSON.parse(localStorage.getItem(k) || "null") : localStorage.setItem(k, JSON.stringify(v));
    let voter = store("zetaVoter"); if (!voter) { voter = Math.random().toString(36).slice(2, 12); store("zetaVoter", voter); }
    // liked versions, "song|file" -> true; older browsers kept one pick per song (zetaVotes): carried over
    const liked = store("zetaLikes") || Object.fromEntries(Object.entries(store("zetaVotes") || {}).map(([s, f]) => [s + "|" + f, true]));
    const queue = store("zetaVoteQueue") || [];
    let tallies = {}, canComment = false;   // comments: only once the Sheet's script says it takes them
    const send = v => fetch(VOTE_URL, {method: "POST", mode: "no-cors", headers: {"Content-Type": "text/plain"}, body: JSON.stringify(v)});
    const flush = () => { const q = store("zetaVoteQueue") || []; store("zetaVoteQueue", []);
      q.forEach(v => send(v).catch(() => store("zetaVoteQueue", (store("zetaVoteQueue") || []).concat([v])))); };
    const toast = document.createElement("div"); toast.className = "votetoast"; document.body.appendChild(toast);
    const say = t => { toast.textContent = t; toast.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => toast.classList.remove("on"), 2200); };
    // one small box before the first vote: a name for credit, or anonymous; either choice is remembered
    const askName = then => {
      const d = document.createElement("div"); d.className = "votename";
      d.innerHTML = '<div><b>Your vote counts!</b><p>Sign your votes? The band sees the names.</p>' +
        '<input maxlength="40" placeholder="your name (first name is fine)"><p>' +
        '<button data-a="name">Vote with my name</button> <button data-a="anon">Stay anonymous</button></p></div>';
      document.body.appendChild(d);
      const inp = d.querySelector("input"); inp.focus();
      const done = name => { store("zetaName", name); d.remove(); then(); };
      d.addEventListener("click", e => { const a = e.target.dataset && e.target.dataset.a;
        if (a === "anon") done(""); else if (a === "name") { if (inp.value.trim()) done(inp.value.trim()); else inp.focus(); }
        else if (e.target === d) d.remove(); });
      inp.addEventListener("keydown", e => { if (e.key === "Enter" && inp.value.trim()) done(inp.value.trim()); if (e.key === "Escape") d.remove(); });
    };
    // after a vote: an optional "say why" line (Steve 2026-12-06: comments, option B); private, the band reads them
    const askWhy = (vote, voted = true) => {
      document.querySelectorAll(".votewhy").forEach(x => x.remove());
      const d = document.createElement("div"); d.className = "votewhy";
      d.innerHTML = (voted ? '<b>Thanks, your vote counts!</b> <span>Want to say why? (optional, only the band sees it)</span>'
                           : '<b>' + (vote.song + (vote.at ? " at " + vote.at : "")).replace(/[&<>"]/g, ch => "&#" + ch.charCodeAt(0) + ";") + '</b> <span>Your comment (only the band sees it)</span>') +
        '<input maxlength="500" placeholder="what do you like about this one?"><button data-a="send">Send</button>' +
        // who it is from, and a way to change it (Steve 2026-12-29: a name typed long ago by mistake showed on the timeline)
        (voted ? "" : '<span class="asname">as <b></b> <a href="#" data-a="rename">change</a></span>') +
        (vote.atSec != null ? '<label class="pubchk" title="after the band approves it, your comment shows at this moment on the timeline for everyone"><input type="checkbox" data-a="pub"> Public (on the timeline, once approved)</label>' : "") +
        '<button data-a="x" aria-label="close">&times;</button>';
      document.body.appendChild(d);
      const inp = d.querySelector("input");
      // a tap outside the window closes it (GL#51, Steve 2026-12-30 05:41), unless the name window is open over it
      const outside = e => { if (!d.isConnected) return document.removeEventListener("pointerdown", outside, true);
        if (!d.contains(e.target) && !e.target.closest(".votename, .namebox, [data-a=anon], [data-a=name]")) close(); };
      setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
      const close = () => { d.remove(); document.removeEventListener("pointerdown", outside, true); };
      const nm = d.querySelector(".asname b"); if (nm) nm.textContent = vote.name || "anonymous";
      const go = () => { const text = inp.value.trim(); if (!text) return close();
        const pub = !!(d.querySelector("[data-a=pub]") || {}).checked;
        const {at, atSec, ...v} = vote, c = {...v, kind: "comment", text: (at ? "[at " + at + "] " : "") + text, at: atSec != null ? atSec : "", public: pub};
        send(c).then(() => say("Thanks! The band will read it."))
          .catch(() => { store("zetaVoteQueue", (store("zetaVoteQueue") || []).concat([c])); say("Saved; it will be sent when you are back online"); });
        close(); };
      d.addEventListener("click", e => { const a = e.target.dataset && e.target.dataset.a; if (a === "send") go(); if (a === "x") close();
        if (a === "rename") { e.preventDefault(); store("zetaName", null); askName(() => { vote.name = store("zetaName") || ""; if (nm) nm.textContent = vote.name || "anonymous"; inp.focus(); }); } });
      inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); if (e.key === "Escape") close(); });
      setTimeout(() => { if (document.activeElement !== inp && !inp.value) close(); }, 15000);   // goes away if unused
    };
    // a plain Comment button everywhere (GL#50, Jeff 2026-12-28 couldn't find how to comment): Tapes, by Song,
    // Highlights and the player bar; from the player it is pinned to the moment. If the Sheet isn't taking comments,
    // the button says so instead of hiding
    window.zetaComment = (song, file, t) => {
      if (!canComment) { say("Comments are off for a moment; please try again later"); return; }
      const at = t != null ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}` : "";
      const go = () => askWhy({song, version: file, voter, name: store("zetaName") || "", at, atSec: t != null ? Math.round(t * 10) / 10 : null}, false);
      store("zetaName") === null ? askName(go) : go(); };
    window.zetaCommentBtn = (song, file, t) => { const c = document.createElement("button"); c.type = "button"; c.className = "cmtb";
      c.innerHTML = "&#128172; Comment"; c.title = "Leave a comment for the band (only the band sees it)";
      c.onclick = e => { e.stopPropagation(); window.zetaComment(song(), file(), t ? t() : null); }; return c; };
    const paint = () => {
      // trophy: the 10 highest counts on the site (ties included, at least 2 +1s); two versions of one song is fine
      const all = Object.values(tallies).flatMap(t => Object.values(t)).sort((a, b) => b - a);
      const bar = Math.max(2, all[Math.min(9, all.length - 1)] || 0);
      document.querySelectorAll("button.vote:not(.cmt)").forEach(b => {
        const song = b.dataset.song, n = (tallies[song] || {})[b.dataset.version] || 0;
        b.querySelector("span").textContent = n || "";   // ♥ 3: the count inside the like pill (GitHub-star style)
        const rt = b.parentNode && b.parentNode.querySelector("button.rt[data-band]");   // the star: band x 5 + likes x 2
        if (rt) { const band = +rt.dataset.band, sc = zetaScore(band, n).toFixed(1); rt.querySelector("b").textContent = sc;
          rt.title = `Rating ${sc} = band ${Math.round(band * 10) / 10} x 5 + ${n} like${n === 1 ? "" : "s"} x 2; click to see each band rating`; }
        b.classList.toggle("mine", !!liked[song + "|" + b.dataset.version]); b.classList.toggle("has", n > 0);
        b.title = (liked[song + "|" + b.dataset.version] ? "Un-like: remove your like for this version of " + song
                                                        : "Like this version of " + song + " (one click; click again to undo)")
                  + (n ? " \u00b7 " + n + " like" + (n > 1 ? "s" : "") + " so far" : "");
        if (b.ver.classList.contains("ver")) b.ver.classList.toggle("fanpick", n >= bar);
      });
    };
    // by Song: a "+" after each date; Tapes: a "+" at the end of each song line
    const spots = [];
    document.querySelectorAll(".song").forEach(row => row.querySelectorAll(".ver").forEach(v =>
      spots.push([row.querySelector(".st").textContent, v.dataset.file, v])));
    document.querySelectorAll(".ev.sg[data-song]").forEach(ev => {
      const a = ev.querySelector("a.seek"); spots.push([ev.dataset.song, a.dataset.file, ev.lastElementChild]); });
    spots.forEach(([song, file, v]) => {
      {
        const b = document.createElement("button");
        b.className = "vote"; b.dataset.song = song; b.dataset.version = file; b.title = "Like this version of " + song;
        // one like pill, GitHub-star style (Steve 2026-12-08): ♥ and the count; yellow once it is yours
        b.innerHTML = "&#9829;<span></span>"; b.ver = v;
        b.onclick = () => {
          const t = tallies[song] = tallies[song] || {}, key = song + "|" + file, undo = !!liked[key];
          // the first +1 asks once: sign with a name, or stay anonymous (Steve 2026-12-06); remembered after that
          if (!undo && store("zetaName") === null) { askName(() => b.onclick()); return; }
          t[file] = Math.max(0, (t[file] || 0) + (undo ? -1 : 1));
          if (undo) delete liked[key]; else liked[key] = true;
          store("zetaLikes", liked); paint();
          const vote = {song, version: file, voter, name: store("zetaName") || "", action: undo ? "undo" : "+1"};
          send(vote).then(() => undo ? say("+1 taken back") : canComment ? askWhy(vote) : say("Thanks, your vote counts!"))
            .catch(() => { store("zetaVoteQueue", (store("zetaVoteQueue") || []).concat([vote])); say("Saved; it will be sent when you are back online"); });
        };
        v.after(b);
        // a date and its heart wrap together (Steve 2026-12-28: a heart alone at the start of the next line)
        if (v.classList.contains("ver")) { const g = document.createElement("span"); g.className = "vg"; v.before(g); g.append(v, b); }
        // by Song: no Comment in the list, only in the player bar (Steve 2026-12-28: "comment up top = no, in the player = yes")
        if (!v.classList.contains("ver")) b.after(window.zetaCommentBtn(() => song, () => file));
      }
    });
    fetch(VOTE_URL).then(r => r.json()).then(d => { tallies = d.tallies || {}; canComment = !!d.comments; document.body.classList.toggle("cancomment", canComment); window.zetaTimed = d.timed || {}; paint(); }).catch(() => paint());
    if (queue.length) flush();
  }
})();
