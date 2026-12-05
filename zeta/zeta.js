// Zeta Cauliflower pages: rotating archive images, seek links on Shows, 30 s previews on Songs.
(function(){
  const base = document.querySelector('link[href$="zeta.css"]').getAttribute("href").replace("zeta.css", "");
  const IMGS = [
    ["img/niteline-magazine.jpg", "Nite-Line Magazine, August 17: \"Greek vegetables? Not on your life.\""],
    ["img/schedule-blue-heron-1995.jpg", "1995 Great Blue Heron Music Festival: main stage and dance tent"],
    ["img/poster-blue-heron-1998.jpg", "1998 Great Blue Heron Music Festival poster"],
    ["img/poster-blue-heron-2000.jpg", "2000 Great Blue Heron Music Festival: \"Wavelength Navigators, Alt-Rock\""],
    ["img/tape-1997-05-02-wny-musicfest.jpg", "Tape: 1997-05-02 WNY Music Fest, Buffalo"],
    ["img/tape-1998-10-03-frewsburg.jpg", "Tape: 1998-10-03 Frewsburg Fire Hall"],
    ["img/tape-1998-10-30-beggars-banquet.jpg", "Tape: 1998-10-30 Beggars Banquet"],
    ["img/tape-zeta-studio.jpg", "Tape: Zeta Studio"]
  ];
  let i = Math.floor(Math.random() * IMGS.length);
  const img = document.getElementById("hl"), cap = document.getElementById("hlcap"), bd = document.getElementById("backdrop");
  function show(){ const [src, text] = IMGS[i]; if (img) { img.src = base + src; cap.textContent = text; }
                   if (bd) bd.style.backgroundImage = `url('${base + src}')`; }
  show();
  setInterval(()=>{ if (img) img.classList.add("fade");
    setTimeout(()=>{ i = (i + 1) % IMGS.length; show(); if (img) img.classList.remove("fade"); }, img ? 800 : 0); }, 7000);

  // Shows: a song link jumps that show's player to the song's (estimated) start.
  document.querySelectorAll("a.seek").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    const p = document.querySelector(`audio[data-file="${a.dataset.file}"]`);
    document.querySelectorAll("audio").forEach(x => { if (x !== p) x.pause(); });
    const go = () => { p.currentTime = +a.dataset.t; p.play(); };
    if (p.readyState >= 1) go(); else { p.preload = "metadata"; p.addEventListener("loadedmetadata", go, {once:true}); p.load(); }
  }));
  document.querySelectorAll("audio[data-file]").forEach(p => p.addEventListener("play", () =>
    document.querySelectorAll("audio").forEach(x => { if (x !== p) x.pause(); })));

  // Songs: hover (or tap) a date to hear 30 seconds from the song's start.
  const pv = document.getElementById("preview");
  if (pv) {
    let timer = null, cur = null;
    const stop = () => { pv.pause(); clearTimeout(timer); if (cur) cur.classList.remove("playing"); cur = null; };
    const play = el => {
      if (cur === el) return; stop(); cur = el; el.classList.add("playing");
      const src = base + "audio/" + el.dataset.file;
      const go = () => { pv.currentTime = +el.dataset.t; pv.play(); timer = setTimeout(stop, 30000); };
      if (pv.getAttribute("src") !== src) { pv.src = src; pv.addEventListener("loadedmetadata", go, {once:true}); pv.load(); } else go();
    };
    document.querySelectorAll(".ver").forEach(el => {
      el.addEventListener("mouseenter", () => play(el));
      el.addEventListener("mouseleave", stop);
      el.addEventListener("click", () => cur === el ? stop() : play(el));
    });
  }
})();
