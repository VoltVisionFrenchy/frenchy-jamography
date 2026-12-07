// Zeta Cauliflower pages: home rosette, seek links on Shows, 30 s previews on Songs.
(function(){
  // base folder from the style link; the link may carry a version tag, zeta.css?v=... (scripts/bump_assets.py)
  const base = document.querySelector('link[href*="zeta.css"]').getAttribute("href").replace(/zeta\.css.*$/, "");
  const ver = ((document.currentScript && document.currentScript.src) || "").split("?v=")[1] || "";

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
  const MENU = [["alpha/", "&alpha;", "Story"], ["shows/", "&beta;", "Tapes"], ["join/", "&gamma;", "Fans"],
                ["delta/", "&delta;", "Progress"], ["epsilon/", "&epsilon;", "Gallery"], ["", "&zeta;", "Home"]];
  const menu = document.querySelector("nav.top span");
  if (menu) {
    const here = location.pathname.replace(/index\.html$/, "");
    menu.innerHTML = MENU.map(([h, g, w]) => {
      const on = here.endsWith("/zeta/" + h) || (h === "shows/" && here.endsWith("/zeta/songs/"));
      return `<a class="g${on ? " on" : ""}" href="${base}${h}"><b>${g}</b><small>${w}</small></a>`;
    }).join("");
  }
  // Tapes has two views, by show and by song: a clear switch under the title on both (Steve 2026-12-05).
  const h1 = document.querySelector("main h1");
  const onShows = /\/zeta\/shows\/(index\.html)?$/.test(location.pathname), onSongs = /\/zeta\/songs\/(index\.html)?$/.test(location.pathname);
  if (h1 && (onShows || onSongs)) {
    const sw = document.createElement("div");
    sw.className = "views";
    sw.innerHTML = `<a href="${base}shows/" class="${onShows ? "on" : ""}">&#128252; by Show</a>` +
                   `<a href="${base}songs/" class="${onSongs ? "on" : ""}">&#9835; by Song</a>` +
                   `<a href="${base}highlights/">&#128293; by Highlight</a>`;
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
  // Home: the rosette from the A of the old ZETA sticker (vov1607 GL#15). One Spirograph line: a wheel of
  // w = 8 teeth rolling inside a ring of n = 13 (13 loops, the first pointing down), hole 0.49 of the outer
  // size. It rests as on the sticker, then now and then breathes and swirls with motion trails, and comes
  // back to rest exactly (every motion term is multiplied by m, which eases 0 -> 0.94 -> 0).
  const ro = document.getElementById("rosette");
  if (ro) {
    const g = ro.getContext("2d"), N = 13, W = 8, HOLE = 0.49, LAPS = 8, K = (N - W) / W;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const CYCLE = 30, REST = 9, RAMP = 3;   // seconds: rest, ramp up, swirl, ramp down
    const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : (1 - Math.cos(Math.PI * x)) / 2;
    const t0 = performance.now();
    // Steve 2026-12-05: the logo "occasionally freezes and pixelates". The old trails faded the canvas a little
    // each frame, which never quite reaches zero and left a gritty residue; and a 300-px canvas shrunk to about
    // 90 px made the thin line shimmer. Now: the canvas matches its on-screen size (sharp on any screen), every
    // frame is cleared, and the trail is the last few shapes redrawn fainter. Drawing stops while the
    // rosette is at rest or the tab is hidden.
    const shape = t => {
      const c = t % CYCLE;
      const m = still ? 0 : 0.94 * (c < REST ? 0 : c < REST + RAMP ? ease((c - REST) / RAMP)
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
      const tick = () => { nbtime.textContent = `${mm(player.currentTime || 0)} / ${mm(player.duration || 0)}`;
                           nbplay.innerHTML = player.paused ? "&#9654;" : "&#10074;&#10074;"; };
      ["timeupdate", "play", "pause", "loadedmetadata"].forEach(ev => player.addEventListener(ev, tick));
    }
    // a show holds one or more tape sides (.sideblk, one per file), played in order (Steve 2026-12-06)
    const blk = file => document.querySelector(`.sideblk[data-file="${file}"]`) || document.querySelector(`.show[data-file="${file}"]`);
    const filesOf = show => (show.dataset.files || show.dataset.file).split(" ");
    const sync = () => document.querySelectorAll(".show").forEach(s => {
      const on = filesOf(s).includes(player.dataset.file);
      s.classList.toggle("on", on);
      s.querySelector("button.play").innerHTML = on && !player.paused ? "&#10074;&#10074;" : "&#9654;";
    });
    // Timeline: the tape's waveform with its songs and moments (wave.js, peaks from zeta/peaks).
    const wv = document.getElementById("wave");
    let wave = null;
    const setWave = () => {
      const show = blk(player.dataset.file);
      if (!wave || !show) return;
      wave.load(base + "peaks/" + player.dataset.file.replace(/\.mp3$/, ".json"));
      wave.marks([...show.querySelectorAll("a.seek")].map(a => {
        const moment = a.classList.contains("moment"), pill = a.parentElement.querySelector(".est");
        const lm = a.textContent.match(/(\d+):(\d{2})\s*$/);        // fire length, 30 s unless given
        return {t: +a.dataset.t, len: a.dataset.len ? +a.dataset.len : !a.classList.contains("fire") ? 0 : lm ? +lm[1] * 60 + +lm[2] : 30,   // marked end wins (Steve 2026-12-05)
                label: a.firstChild ? a.firstChild.textContent.replace(/^\S+\s/, moment ? "" : "$&") : "",
                kind: moment ? (["fire", "note", "groove", "quote"].find(k => a.classList.contains(k)) || "moment")
                             : (pill && pill.classList.contains("ok") ? "song" : "est")};
      }));
    };
    if (wv) {
      const sc = document.createElement("script");
      sc.src = base + "wave.js" + (ver ? "?v=" + ver : "");
      sc.onload = () => { wave = ZetaWave(wv, player); if (player.dataset.file) setWave(); };
      document.head.appendChild(sc);
    }
    const playFrom = (file, t, label) => {
      document.body.classList.add("playing"); np.textContent = label;
      const go = () => { player.currentTime = t; player.play(); };
      if (player.dataset.file !== file) {
        const sh = blk(file);
        player.dataset.file = file; player.src = zetaSrc(file, sh && sh.dataset.archive); setWave();
        player.preload = "metadata"; player.addEventListener("loadedmetadata", go, {once:true}); player.load(); sync();
      } else go();
    };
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
      sc.onload = () => { wave = ZetaWave(wv, pv); };
      document.head.appendChild(sc);
      fetch(base + "songs.json").then(r => r.json()).then(d => { data = d; });
      nbplay.onclick = () => { pinned = true; clearTimeout(timer); pv.paused ? pv.play() : pv.pause(); };
      ["timeupdate", "play", "pause", "loadedmetadata"].forEach(ev => pv.addEventListener(ev, () => {
        nbtime.textContent = `${mm(pv.currentTime || 0)} / ${mm(pv.duration || 0)}`;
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
      pvFile = file; pv.src = zetaSrc(file, sh && sh.dataset.archive);
      pv.addEventListener("loadedmetadata", () => { pv.currentTime = 0; pv.play(); }, {once: true}); pv.load();
      if (wave) { wave.load(base + "peaks/" + file.replace(/\.mp3$/, ".json")); wave.zoom(0, 120); }
    });
    const play = (el, keep) => {
      if (cur === el) { if (keep) { pinned = true; clearTimeout(timer); } return; }
      stop(); cur = el; pinned = !!keep; el.classList.add("playing"); frame(el);
      const src = zetaSrc(el.dataset.file, el.dataset.archive); pvFile = el.dataset.file;
      const go = () => { pv.currentTime = +el.dataset.t; pv.play(); if (!pinned) timer = setTimeout(stop, 30000); };
      if (pv.getAttribute("src") !== src) { pv.src = src; pv.preload = "metadata"; pv.addEventListener("loadedmetadata", go, {once:true}); pv.load(); } else go();
    };
    document.querySelectorAll(".ver").forEach(el => {
      // click to play, click again to stop; no playing on hover (Steve 2026-12-06: "mouseover is a bad idea")
      el.addEventListener("click", () => cur === el ? stop() : play(el, true));
    });
  }

  // Fan votes (vov1607 GL#19, Steve 2026-12-06): on by Song, a visitor picks the best version of each song with one
  // tap, no signup. Votes go to Steve's Google Sheet (scripts/fan-votes.gs in vov1607); the count goes up at once; a
  // vote that cannot be sent waits in the browser and is sent again on the next visit. One pick per song per browser
  // (it can be changed). The version with the most votes is the "Fans' pick".
  const VOTE_URL = "https://script.google.com/macros/s/AKfycbx0wkCeVmKcc4Od1opZDNZX1hcJlyn4v9JMqwCZzHjj0QXSPRtkX0j5kRsXrwyi4BpH/exec";   // Steve's "Zeta votes" Sheet (public on purpose)
  // Tapes votes too (Steve 2026-12-06): each song line there has a "+" for that version; one pick per song across both pages
  if (VOTE_URL && document.querySelector(".song .ver, .ev.sg[data-song]")) {
    const store = (k, v) => v === undefined ? JSON.parse(localStorage.getItem(k) || "null") : localStorage.setItem(k, JSON.stringify(v));
    let voter = store("zetaVoter"); if (!voter) { voter = Math.random().toString(36).slice(2, 12); store("zetaVoter", voter); }
    const mine = store("zetaVotes") || {}, queue = store("zetaVoteQueue") || [];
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
    const askWhy = vote => {
      document.querySelectorAll(".votewhy").forEach(x => x.remove());
      const d = document.createElement("div"); d.className = "votewhy";
      d.innerHTML = '<b>Thanks, your vote counts!</b> <span>Want to say why? (optional, only the band sees it)</span>' +
        '<input maxlength="500" placeholder="what makes this one the best?"><button data-a="send">Send</button>' +
        '<button data-a="x" aria-label="close">&times;</button>';
      document.body.appendChild(d);
      const inp = d.querySelector("input");
      const close = () => d.remove();
      const go = () => { const text = inp.value.trim(); if (!text) return close();
        const c = {...vote, kind: "comment", text};
        send(c).then(() => say("Thanks! The band will read it."))
          .catch(() => { store("zetaVoteQueue", (store("zetaVoteQueue") || []).concat([c])); say("Saved; it will be sent when you are back online"); });
        close(); };
      d.addEventListener("click", e => { const a = e.target.dataset && e.target.dataset.a; if (a === "send") go(); if (a === "x") close(); });
      inp.addEventListener("keydown", e => { if (e.key === "Enter") go(); if (e.key === "Escape") close(); });
      setTimeout(() => { if (document.activeElement !== inp && !inp.value) close(); }, 15000);   // goes away if unused
    };
    const paint = () => document.querySelectorAll("button.vote").forEach(b => {
      const song = b.dataset.song, t = tallies[song] || {};
      const top = Math.max(0, ...Object.values(t)), n = t[b.dataset.version] || 0;
      b.querySelector("span").textContent = n || "";
      b.classList.toggle("mine", mine[song] === b.dataset.version);
      if (b.previousElementSibling.classList.contains("ver")) b.previousElementSibling.classList.toggle("fanpick", top > 0 && n === top);
    });
    // by Song: a "+" after each date; Tapes: a "+" at the end of each song line
    const spots = [];
    document.querySelectorAll(".song").forEach(row => row.querySelectorAll(".ver").forEach(v =>
      spots.push([row.querySelector(".st").textContent, v.dataset.file, v])));
    document.querySelectorAll(".ev.sg[data-song]").forEach(ev => {
      const a = ev.querySelector("a.seek"); spots.push([ev.dataset.song, a.dataset.file, ev.lastElementChild]); });
    spots.forEach(([song, file, v]) => {
      {
        const b = document.createElement("button");
        b.className = "vote"; b.dataset.song = song; b.dataset.version = file; b.title = "vote: the best version of " + song;
        b.innerHTML = "+<span></span>";   // a quiet "+", "+4" once a version has votes (Steve 2026-12-06)
        b.onclick = () => {
          const t = tallies[song] = tallies[song] || {}, old = mine[song];
          if (old === b.dataset.version) { say("you already picked this one"); return; }
          // the first vote asks once: sign with a name, or stay anonymous (Steve 2026-12-06); remembered after that
          if (store("zetaName") === null) { askName(() => b.onclick()); return; }
          if (old) t[old] = Math.max(0, (t[old] || 1) - 1);
          t[b.dataset.version] = (t[b.dataset.version] || 0) + 1;
          mine[song] = b.dataset.version; store("zetaVotes", mine); paint();
          const vote = {song, version: b.dataset.version, voter, name: store("zetaName") || ""};
          send(vote).then(() => canComment ? askWhy(vote) : say("Thanks, your vote counts!"))
            .catch(() => { store("zetaVoteQueue", (store("zetaVoteQueue") || []).concat([vote])); say("Saved; it will be sent when you are back online"); });
        };
        v.after(b);
      }
    });
    fetch(VOTE_URL).then(r => r.json()).then(d => { tallies = d.tallies || {}; canComment = !!d.comments; paint(); }).catch(() => paint());
    if (queue.length) flush();
  }
})();
