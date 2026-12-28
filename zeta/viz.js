// Viz (Steve 2026-12-26, GL#45): a beat-driven ripple over the music, for the band and for fans. A three.js full-screen
// shader, like a TouchDesigner TOP: an LFO-breathing noise field from the centre, and every beat of the song (the master
// beat lanes, zeta/beats/<tape>.json) sends a ring out. Steve's controls: decay, noise speed, LFO rate (remembered).
// Opened by the Viz button in the player bar; the button or Esc closes it. Loaded only when first opened.
window.zetaViz = (function () {
  const MAXR = 16;                                           // rings alive at once
  const MAXS = 6;                                            // snare hits alive at once
  // Everything moves in beats, not seconds (Steve 2026-12-26: "everything should be that way ... nothing time based in
  // seconds"). One unit of the Viz's clock is half a beat (so at 120 bpm it equals a second); decays are set in beats,
  // the LFO in beats per cycle, and the noise drift, rain and ooze run on this beat clock, faster when the band speeds up.
  const RING = 0.55;                                         // beat rings travel 0.55 screen units per half beat
  const ALPH = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_-";   // the note lane's characters
  const NB = 64, HSTEP = 0.1, OOZE = 0.15;                   // bass: 6.4 s of history, oozing out at 0.15 screen units a second
  // layer 2 (Steve 2026-12-26): the snare in a different dimension: a neutral horizontal line across the middle that
  // flares into a sharp, jagged oscilloscope trace on every snare hit (the laczi-snare lane), against the round rings
  // of the beat. Colour and decay are Steve's to change.
  const COLORS = {green: [0.3, 1.0, 0.45], white: [0.95, 0.95, 0.95], amber: [1.0, 0.7, 0.2], red: [1.0, 0.3, 0.3], cyan: [0.3, 0.95, 1.0], magenta: [1.0, 0.35, 0.9], violet: [0.55, 0.3, 1.0], yellow: [1.0, 0.9, 0.25]};
  let spaceObj = null, spaceObjs = [], three = null, root = null, renderer = null, mat = null, raf = 0, beats = [], snares = [], snareAng = [], per = 0.5, eff = {per: 0.5, decay: 1, sdecay: 0.125, sdecaySec: 0.125, lfoHz: 0}, bass = null, bassTone = null, highs = null, spec = null, specNow = new Array(48).fill(0), rosKeyReset = () => {}, notes = null, gate = null, ringT = [], starEv = [], ringKey = "", md = null, meterCv = null, mdAvg = [1, 1, 1], mdCanvas = null, mdPresets = {}, mdNames = [], mdCur = "", mdMsg = "", mdLoading = false, mdSwitch = 0, panelDiv = null, rainX = 11.5, rainW = 3, rainLvl = 0, beatsFor = "", au = null;
  const firstVisit = !localStorage.getItem("zetaViz");          // a visitor who never touched a knob gets the default preset
  const store = JSON.parse(localStorage.getItem("zetaViz") || "{}");
  // the starting preset is Steve's look of 2026-12-26 04:01 ("yes to all": what a first visitor sees); every knob
  // a visitor changes is remembered in their browser
  const set = { decayB: store.decayB || 2, noise: store.noise || 0.3, lfoB: store.lfoB ?? 32,
                sdecayB: store.sdecayB || 1, scolor: store.scolor || "bass", ssize: store.ssize || 8, sstyle: store.sstyle || "swirl", bcolor: store.bcolor || "rainbow", rcolor: store.rcolor || "violet", bratio: store.bratio || 0.25, followB: store.followB || 0.5, rmode: store.rmode || "notes", rsens: store.rsens || 0.25, ropac: store.ropac ?? 1, rsize: store.rsize || 0.2, rmot: store.rmot ?? 0.3, scene: ["A", "B", "C", "M"].includes(store.scene) ? store.scene : "A", mdp: store.mdp || "", mdcyc: store.mdcyc ?? 0,
                ringDiv: store.ringDiv || "beat", strobe: store.strobe || "off", blook: store.blook || "ooze", meters: store.meters || "off",
                trk: Object.assign({rings: ["beats"], stars: ["snare"], ooze: ["bass"]}, store.trk || {}),
                ozComb: store.ozComb || "x", ozDir: store.ozDir || "down", sdir: store.sdir || "up", sdens: store.sdens || 1, res: store.res || 1,
                spath: store.spath || "wave", sbend: store.sbend || 1,
                offB: Object.assign({rings: 0, stars: 0, ooze: 0}, store.offB || {}),
                opa: Object.assign({field: 1, rings: 1, stars: 1, ooze: 1, rain: 1}, store.opa || {}) };
  const save = () => localStorage.setItem("zetaViz", JSON.stringify(set));
  // presets (Steve 2026-12-26): a preset is every look setting (not the panel's own state); saved by Steve on the laptop
  // into zeta/viz-presets.json, which every visitor's Viz lists after a Publish
  let mdCycled = false, presets = [], songPresets = [], seq = null, timed = null, seqI = 0, curSong = "", presetsApplied = false, curPreset = "", pSwitch = 0, litKey = "";
  const LOOK = s => Object.fromEntries(Object.entries(s).filter(([k]) => !["panel", "tab", "meters", "pcyc"].includes(k)));
  const laptop = location.hostname === "127.0.0.1" && location.pathname.startsWith("/site/");
  async function loadPresets() {
    try {
      const d = await (await fetch(new URL("viz-presets.json", here), {cache: "no-cache"})).json();
      presets = d.presets || []; songPresets = d.songs || [];
      // the default preset (Steve 2026-12-26: "publish 02-nice to mobile"): what a first-time visitor sees
      const def = presets.find(x => x.name === d.default);
      if (firstVisit && def && !presetsApplied) { presetsApplied = true; Object.assign(set, def.set, {panel: "closed", tab: set.tab}); ringKey = ""; }
    } catch (_) { presets = []; }
  }
  async function savePreset(name, del) {
    const r = await fetch("/viz-presets", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({name, set: LOOK(set), delete: !!del})});
    await loadPresets(); return r.ok;
  }
  const here = (document.querySelector('script[src*="zeta.js"]') || {}).src || location.href;

  const FRAG = `
    precision highp float;
    uniform float uTime, uAspect, uDecay, uNoise, uLfoPh, uLfoOn;
    uniform float uAge[${MAXR}];
    uniform float uFlash, uOzDir, uOpRain;
    uniform vec4 uOp;                                         // opacity: x background, y rings, z lasers, w ooze
    uniform float uSnAge[${MAXS}], uSnSeed[${MAXS}], uSnAng[${MAXS}], uSnDecay;
    uniform vec3 uSnColor;
    uniform float uSnTone[${MAXS}], uSnMatch, uSnSize, uSnSwirl, uSnDirM, uSnDens, uSnPath, uSnBend;
    uniform float uScope, uStars;
    uniform float uBass[${NB}], uBTone[${NB}], uBassTone, uHigh, uBPal;
    uniform float uSpec[48], uNB;
    uniform vec3 uRColor;
    uniform vec3 uBColor;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
    vec3 hsv(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
    // the blanket (Steve 2026-12-26: "like the Mexican blanket"): a serape's bold stripes, in order, with a thin dark line
    vec3 serape(float t) {
      float k = floor(clamp(t, 0.0, 0.999) * 8.0), e = fract(clamp(t, 0.0, 0.999) * 8.0);
      vec3 c = k < 1.0 ? vec3(0.75, 0.05, 0.15) : k < 2.0 ? vec3(1.0, 0.35, 0.05) : k < 3.0 ? vec3(1.0, 0.8, 0.1) :
               k < 4.0 ? vec3(0.1, 0.65, 0.3) : k < 5.0 ? vec3(0.05, 0.75, 0.75) : k < 6.0 ? vec3(0.1, 0.25, 0.85) :
               k < 7.0 ? vec3(0.6, 0.1, 0.65) : vec3(1.0, 0.3, 0.55);
      return c * (0.25 + 0.75 * smoothstep(0.0, 0.08, e) * smoothstep(1.0, 0.92, e));
    }
    vec3 bassPal(float t);
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.0; a *= 0.5; } return v; }
    void main() {
      vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
      float r = length(p);
      float lfo = mix(0.5, 0.5 + 0.5 * sin(uLfoPh), uLfoOn);   // locked to the beat: one cycle every N beats
      // the noise field drifts outward from the centre and breathes with the LFO
      float n = fbm(p * 3.0 + normalize(p + 1e-5) * (-uTime * uNoise) + vec2(uTime * uNoise * 0.3));
      float field = n * (0.25 + 0.35 * lfo) * smoothstep(1.2, 0.0, r);
      float rings = 0.0;
      for (int i = 0; i < ${MAXR}; i++) {
        float a = uAge[i]; if (a < 0.0) continue;
        float rr = a * ${RING.toFixed(3)};                    // ring radius grows with its age
        float w = 0.012 + 0.03 * a;                           // and softens as it travels
        rings += exp(-a / uDecay) * exp(-pow((r - rr) / w, 2.0)) * (0.6 + 0.6 * n);
      }
      vec3 base = vec3(0.04, 0.05, 0.09) * uOp.x + field * vec3(0.25, 0.4, 0.9) * uOp.x;
      vec3 col = base + (rings * vec3(0.55, 0.75, 1.0) + vec3(uFlash * 0.6)) * uOp.y;   // strobe: a white flash on each ring
      // the snare: a jagged trace on the horizontal line, sharp steps (no smoothing), louder in the middle
      float x = p.x, yw = 0.0, flash = 0.0;
      for (int i = 0; i < ${MAXS}; i++) {
        float a = uSnAge[i]; if (a < 0.0) continue;
        float amp = exp(-a / uSnDecay);
        float seg = floor(x * 90.0 + uSnSeed[i] * 13.0);                    // short straight segments: a scope's sharp edges
        float jag = hash(vec2(seg, uSnSeed[i])) * 2.0 - 1.0;
        jag = mix(jag, hash(vec2(seg + 1.0, uSnSeed[i])) * 2.0 - 1.0, fract(x * 90.0 + uSnSeed[i] * 13.0));
        yw += amp * 0.28 * jag * exp(-x * x * 1.2);
        flash += amp;
      }
      float d = abs(p.y - yw);
      float line = exp(-pow(d / 0.0035, 2.0)) * (0.35 + 1.4 * min(flash, 1.0)) + exp(-pow(d / 0.02, 2.0)) * 0.35 * min(flash, 1.0);
      col += line * uSnColor * uScope;                         // scene A is the original: no scope (Steve 2026-12-26)
      // scene A's snare (Steve 2026-12-26): one shooting star per hit from the centre; its angle follows the hit's tone
      // ("depending on FFT ... scale it from +45 to -45"): darker hits lean left, brighter lean right, straight up = middle
      // size and colour (Steve 2026-12-26): a size knob, and the colour either picked or "bass": the bass's colour at the
      // moment of the hit (its palette at the bass tone of that moment)
      vec3 stars = vec3(0.0);
      // direction and density (Steve 2026-12-26 16:50): up (the tone's +-45 degrees around straight up), down (the
      // same, mirrored), around (the tone spread over the whole circle), kaleidoscope (copies at equal angles round the
      // circle); density = beams per hit: 1 is a single beam, more fan out at their own angles like branching lightning
      for (int i = 0; i < ${MAXS}; i++) {
        float a = uSnAge[i]; if (a < 0.0) continue;
        for (int c = 0; c < 12; c++) {
          if (float(c) >= uSnDens) break;
          float a0 = uSnAng[i] - 1.5707963;                    // the tone's lean, -45..+45 degrees from straight up
          float ang = uSnDirM < 0.5 ? 1.5707963 + a0 : uSnDirM < 1.5 ? -1.5707963 - a0 : uSnDirM < 2.5 ? 1.5707963 + a0 * 4.0
                    : 1.5707963 + a0 + 6.2831853 * float(c) / max(uSnDens, 1.0);
          if (c > 0 && uSnDirM < 2.5) ang += (hash(vec2(uSnSeed[i], float(c) * 7.1)) - 0.5) * 2.6;   // branches fan out
          float spd = 2.2;
          vec2 dir = vec2(cos(ang), sin(ang));
          // the path (Steve 2026-12-26 "how to modify the path"): spiral bends every beam round the centre (the further
          // out, the more), so the picture is turned by an angle that grows with the distance
          vec2 pp = p;
          if (uSnPath > 1.5 && uSnPath < 2.5) { float tw = -0.9 * uSnBend * length(p); pp = vec2(p.x * cos(tw) - p.y * sin(tw), p.x * sin(tw) + p.y * cos(tw)); }
          float along = dot(pp, dir), sp = pp.x * dir.y - pp.y * dir.x;
          float wid = (0.0025 + 0.002 * along) * uSnSize;
          if (abs(sp) > wid * 12.0 + 0.02) continue;            // far from this beam: skip the costly swirl
          float head = a * spd, tail = (0.12 + 0.25 * a * spd) * uSnSize;
          // the tip: a soft taper instead of a straight cut (Steve 2026-12-26 "yes"): it fades and narrows over the last
          // stretch; the laser keeps its short sharp tip
          float tipL = uSnSwirl > 0.5 ? 0.05 * sqrt(uSnSize) : 0.004;
          float on = step(0.0, along) * smoothstep(head - tail, head - 0.5 * tipL, along) * (1.0 - smoothstep(head - tipL, head + tipL, along));
          if (on <= 0.0) continue;
          wid *= mix(1.0, 0.35, smoothstep(head - 2.0 * tipL, head + tipL, along));
          float brush = 1.0;
          if (uSnSwirl > 0.5) {
            // the swirl (Steve 2026-12-26: "instead of a uniform laser beam, like a laminar flow, more like a starry night
            // swirl that's moving"): the beam bends in slow curls that travel outward, and its body breaks into brush
            // strokes, a domain-warped noise in the beam's own frame, drifting with the beat clock
            float seed = uSnSeed[i] + float(c) * 3.3;
            // wave: slow curls travelling outward (the original); zigzag: sharp lightning kinks; straight: none
            if (uSnPath > 0.5 && uSnPath < 1.5) sp += wid * 2.5 * uSnBend * sin(along * 7.0 - uTime * 2.5 + seed) * smoothstep(0.0, 0.3, along);
            if (uSnPath > 2.5) sp += wid * 3.0 * uSnBend * (abs(fract(along * 6.0 + seed) - 0.5) * 4.0 - 1.0) * smoothstep(0.0, 0.2, along);
            vec2 q = vec2(along * 5.0 - uTime * 1.2, sp / max(wid, 1e-4) * 0.35) + seed;
            q += 1.3 * vec2(fbm(q + vec2(0.0, uTime * 0.4)), fbm(q + vec2(5.2, -uTime * 0.3)));
            float f = fbm(q * 1.4);
            brush = 0.25 + 1.6 * f * f + 0.5 * pow(0.5 + 0.5 * sin(q.y * 9.0 + f * 7.0), 6.0);
            wid *= 1.8;
          }
          vec3 sc = uSnMatch > 0.5 ? bassPal(uSnTone[i]) : uSnColor;
          stars += sc * on * brush * exp(-pow(sp / wid, 2.0)) * exp(-a / uSnDecay) * 1.6;
        }
      }
      col += stars * uStars * uOp.z;
      // the bass (Steve 2026-12-26: "horizontal and down only ... a lot slower, like an ooze coming out ... smooth, like a
      // blanket"): the low band of the mix spreads out of the centre into the lower half, never above the horizon. The
      // distance from the centre is time: what the bass did 6 s ago has oozed to the edge, what it does now is at the
      // middle. Lower notes hang more straight down, higher ones spread toward the horizontal.
      float rw = r + 0.07 * (fbm(p * 1.6 + vec2(0.0, uTime * 0.04)) - 0.5);
      float bx = rw / (${OOZE.toFixed(3)} * ${HSTEP.toFixed(3)});
      float bl = 0.0, btn = 0.0, bw = 0.0;
      for (int k = 0; k < ${NB}; k++) { float w = max(0.0, 1.0 - abs(bx - float(k))); bl += uBass[k] * w; btn += uBTone[k] * w; bw += w; }
      btn /= max(bw, 1e-3);                                     // the bass tone when this part of the ooze came out
      vec3 bcol = bassPal(btn);
      // the ooze's direction (Steve 2026-12-26, "OozeFlow, Downward"): down = the lower half (the original), up = the
      // upper half, around = every way out of the centre
      float sy = uOzDir > 0.5 && uOzDir < 1.5 ? -p.y : p.y;
      float phi = uOzDir > 1.5 ? 1.0 : atan(-sy, abs(p.x));      // 0 = horizontal, 1.57 = straight away from the centre
      float lean = mix(0.35 + 0.65 * sin(max(phi, 0.0)), 0.55 + 0.45 * cos(max(phi, 0.0)), uBassTone);
      float below = uOzDir > 1.5 ? 1.0 : smoothstep(0.015, -0.03, sy);
      float tex = 0.65 + 0.35 * fbm(p * 3.0 - normalize(p + 1e-5) * uTime * 0.05);
      // the highs (Steve 2026-12-26: "like yellow rain ... fill the whole screen, coming straight down ... the high
      // frequency FFTs"): left to right is pitch, 500 Hz to 10 kHz in 24 bands (Steve: "certain frequencies will come down
      // from the same spot ... as the MS-20 sweeps it will move"); each band's level sets how many drops fall in its
      // columns, and the 4-10 kHz level sets how bright they are; two layers of
      // columns at different speeds for depth. Cymbals and hi-hat bring a downpour, quiet parts a drizzle.
      float rain = 0.0;
      for (int L = 0; L < 2; L++) {
        float fl = float(L), cols = 90.0 + 70.0 * fl;
        float id = floor(p.x * cols), fx = fract(p.x * cols) - 0.5;
        float sp = (0.7 + 0.6 * hash(vec2(id, 3.1 + fl))) * (1.0 - 0.35 * fl);
        float yy = (p.y + uTime * sp) * 2.2 + hash(vec2(id, 7.7 + fl));
        float cell = floor(yy), fy = fract(yy);
        float bx2 = clamp(p.x / uAspect + 0.5, 0.0, 1.0) * (uNB - 1.0), sv = 0.0;
        for (int b = 0; b < 48; b++) sv += uSpec[b] * max(0.0, 1.0 - abs(bx2 - float(b)));
        float on = step(hash(vec2(id, cell + 31.0 * fl)), 0.005 + 0.95 * sv);
        float len = 0.18 + 0.12 * hash(vec2(cell, id));
        rain += on * step(0.0, fy) * smoothstep(len, 0.0, fy) * exp(-pow(fx / 0.09, 2.0)) * (1.0 - 0.45 * fl);
      }
      col += uRColor * rain * (0.35 + 0.65 * uHigh) * 0.9 * uOpRain;
      col += uOp.w * bcol * pow(bl, 1.6) * lean * below * tex * smoothstep(0.0, 0.05, r) * 1.1;
      gl_FragColor = vec4(col, 1.0);
    }
    vec3 bassPal(float t) { return uBPal < 0.5 ? uBColor : uBPal < 1.5 ? hsv(0.8 * t) : serape(t); }`;
  const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  async function loadBeats(file) {
    if (beatsFor === file) return; beatsFor = file; beats = [];
    try {
      const j = await (await fetch(new URL("beats/" + file.replace(/\.mp3$/, ".json"), here), {cache: "no-cache"})).json();
      const isSnare = l => /snare/i.test(l.label);
      beats = j.lanes.filter(l => !isSnare(l) && l.kind === "beat").flatMap(l => l.times).sort((a, b) => a - b);
      // the chip says where the beats came from (Steve 2026-12-27: "where did the master beats come from?"): tapped
      // by a player = master beats; the librosa estimate = estimated beats
      window.zetaBeatsEst = j.lanes.some(l => l.kind === "beat" && /estimated/i.test(l.label || ""));
      // where each beat lane came from, for the monitor (Steve 2026-12-27: "midi_input or librosa or other?")
      window.zetaBeatLanes = j.lanes.filter(l => !isSnare(l) && l.kind === "beat" && l.times.length)
        .map(l => ({src: /estimated|librosa/i.test(l.label || "") ? "librosa" : "tapped: " + (l.label || "?"), a: l.times[0], b: l.times[l.times.length - 1]}))
        .sort((x, y) => (x.src === "librosa") - (y.src === "librosa"));   // tapped first: they win where they exist
      // each hit's tone (spectral centroid, Hz, from merge_lane_passes.py) -> an angle: the 5th..95th percentile of
      // this tape's hits spans 135..45 degrees (+45 left of straight up to -45 right); no tone = straight up
      const hits = j.lanes.filter(isSnare).flatMap(l => l.times.map((t, i) => [t, (l.values || [])[i]])).sort((a, b) => a[0] - b[0]);
      const tones = hits.map(h => h[1]).filter(v => v > 10).sort((a, b) => a - b);
      const lo = tones[Math.floor(tones.length * 0.05)], hi = tones[Math.floor(tones.length * 0.95)];
      snares = hits.map(h => h[0]);
      snareAng = hits.map(h => {
        const f = h[1] > 10 && hi > lo ? Math.min(1, Math.max(0, (h[1] - lo) / (hi - lo))) : 0.5;
        return Math.PI * (0.75 - 0.5 * f);
      });
      // the bass curves from bass_curve.py (evenly spaced: t0, dt, values)
      bass = j.lanes.find(l => l.kind === "curve" && /^bass low/i.test(l.label)) || null;
      spec = j.lanes.find(l => l.kind === "spectrum") || null;
      notes = j.lanes.find(l => l.kind === "notes") || null;
      gate = j.lanes.find(l => l.kind === "gate" && /bass/i.test(l.label)) || null;   // frenchy-bass-notes (holds; was "envelope")
      highs = j.lanes.find(l => l.kind === "curve" && /^highs/i.test(l.label)) || null;
      bassTone = j.lanes.find(l => l.kind === "curve" && /^bass tone/i.test(l.label)) || null;
      if (bassTone) {
        const v = bassTone.values.filter(x => x > 0).sort((a, b) => a - b);
        bassTone.lo = v[Math.floor(v.length * 0.05)]; bassTone.hi = v[Math.floor(v.length * 0.95)];
      }
    } catch (_) { beats = []; snares = []; snareAng = []; bass = bassTone = highs = spec = notes = gate = null; }
    ringKey = "";                              // no beats yet for this tape: the field alone
  }

  function panel() {
    const sel = "font:13px Segoe UI,sans-serif;background:#111c;color:#ddd;border:1px solid #666;border-radius:6px;padding:2px 4px;margin:0 10px 0 4px";
    const beatsTxt = v => ({0.0625: "1/16", 0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}[v] || v) + (v <= 1 ? " beat" : " beats");
    const opt = (vals, cur, fmt) => vals.map(v => `<option value="${v}"${v === cur ? " selected" : ""}>${fmt(v)}</option>`).join("");
    // Show/hide, then sections (Steve 2026-12-26 12:50, the two-click rule): click 1 opens the panel (the gear), click 2
    // picks a section, one per visual element; each section names what drives it (the start of the audio > visual
    // mapping: one row per element, the source fixed for now). Open/closed and the section are remembered.
    const div = panelDiv = document.createElement("div");
    div.style.cssText = "position:absolute;left:12px;bottom:68px;font:13px Segoe UI,sans-serif;color:#ccc;background:#000a;padding:6px 10px;border-radius:10px;max-width:calc(100vw - 40px)";
    const col = (k, list, cur) => `<select data-k="${k}" style="${sel}">${list.map(([v, n]) => `<option value="${v}"${v === cur ? " selected" : ""}>${n}</option>`).join("")}</select>`;
    const named = list => list.map(c => [c, c]);
    const L = (txt, html) => `<label style="white-space:nowrap;margin-right:6px">${txt}${html}</label>`;
    const SECTIONS = [
      ["scene", "Scene", "the whole picture", () =>
        L("scene", col("scene", [["A", "A: ripple"], ["B", "B: space"], ["C", "C: blizzard"], ["M", "M: MilkDrop"]], set.scene)) + L("background", `<select data-opa="field" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.opa.field ?? 1, v => v ? Math.round(v * 100) + "%" : "off")}</select>`) + 
        (set.scene === "M" ? (mdNames.length
          ? L("preset", col("mdp", mdNames.map(n => [n, n.length > 48 ? n.slice(0, 46) + "..." : n]), set.mdp || mdCur)) +
            L("change", `<select data-k="mdcyc" title="move on to a random preset every N beats" style="${sel}">${opt([0, 8, 16, 32, 64], set.mdcyc, v => v ? "every " + v + " beats" : "never")}</select>`)
          : `<span style="color:#aaa;margin-right:8px">${mdMsg || "loading"}</span>`) +
          "" : "") +
        L("monitor", col("meters", named(["off", "on"]), set.meters)) +
        L("noise", `<select data-k="noise" style="${sel}">${opt([0, 0.1, 0.3, 0.6, 1, 2], set.noise, v => v)}</select>`) +
        L("LFO", `<select data-k="lfoB" style="${sel}">${opt([0, 1, 2, 4, 8, 16, 32], set.lfoB, v => v ? "every " + beatsTxt(v) : "off")}</select>`)],
      ["beat", "Element 1: Rings", "rings fire on the events of every track picked (master beats at the chosen rhythm)", () =>
        chips("rings", t => t.ev) + L("opacity", `<select data-opa="rings" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.opa.rings ?? 1, v => v ? Math.round(v * 100) + "%" : "off")}</select>`) + 
        ((set.trk.rings || []).includes("beats") ? L("rhythm", col("ringDiv", [["beat", "every beat"], ["1/2", "1/8 notes"], ["1/4", "1/16 notes"], ["1/8", "1/32 notes"],
          ["triplet", "triplets"], ["bar", "every bar"], ["stutter", "stutter"], ["zipper", "zipper"], ["clave", "clave (son 3-2)"], ["dembow", "reggaeton (dembow)"]], set.ringDiv)) : "") +
        L("strobe", col("strobe", named(["off", "on"]), set.strobe)) +
        L("decay", `<select data-k="decayB" style="${sel}">${opt([0.25, 0.5, 1, 2, 3, 4, 8], set.decayB, beatsTxt)}</select>`) + L("ahead", `<select data-off="rings" title="the visual runs this far ahead of the sound" style="${sel}">${opt([0, 0.0625, 0.125, 0.25, 0.5, 1], set.offB.rings || 0, v => v ? "+" + beatsTxt(v) : "0")}</select>`)],
      ["snare", "Element 2: Swirl lasers", "stars fire on the events of every track picked (the snare's tone sets its angle)", () =>
        chips("stars", t => t.ev) + L("opacity", `<select data-opa="stars" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.opa.stars ?? 1, v => v ? Math.round(v * 100) + "%" : "off")}</select>`) + 
        L("decay", `<select data-k="sdecayB" style="${sel}">${opt([0.0625, 0.125, 0.25, 0.5, 1, 2], set.sdecayB, beatsTxt)}</select>`) + L("ahead", `<select data-off="stars" title="the visual runs this far ahead of the sound" style="${sel}">${opt([0, 0.0625, 0.125, 0.25, 0.5, 1], set.offB.stars || 0, v => v ? "+" + beatsTxt(v) : "0")}</select>`) +
        L("size", `<select data-k="ssize" style="${sel}">${opt([0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32], set.ssize, v => v)}</select>`) +
        L("style", col("sstyle", named(["swirl", "laser"]), set.sstyle)) +
        L("direction", col("sdir", named(["up", "down", "around", "kaleidoscope"]), set.sdir)) +
        L("path", col("spath", named(["straight", "wave", "spiral", "zigzag"]), set.spath)) +
        L("bend", `<select data-k="sbend" style="${sel}">${opt([0.25, 0.5, 1, 2, 4], set.sbend, v => v)}</select>`) +
        L("density", `<select data-k="sdens" style="${sel}">${opt([1, 2, 3, 4, 6, 8, 12], set.sdens, v => v)}</select>`) +
        L("colour", col("scolor", named([...Object.keys(COLORS), "bass"]), set.scolor))],
      ["bass", "Element 3: Ooze flow", "its level from every track picked, multiplied (a gate opens and shuts it) or the loudest", () =>
        chips("ooze", t => t.cv) + L("opacity", `<select data-opa="ooze" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.opa.ooze ?? 1, v => v ? Math.round(v * 100) + "%" : "off")}</select>`) + 
        L("ahead", `<select data-off="ooze" title="the visual runs this far ahead of the sound" style="${sel}">${opt([0, 0.0625, 0.125, 0.25, 0.5, 1], set.offB.ooze || 0, v => v ? "+" + beatsTxt(v) : "0")}</select>`) +
        L("combine", col("ozComb", [["x", "multiply"], ["max", "loudest"]], set.ozComb)) +
        L("area", col("ozDir", [["down", "lower"], ["up", "upper"], ["around", "full"]], set.ozDir)) +
        L("look", col("blook", [["ooze", "ooze"], ["milkdrop", "MilkDrop"]], set.blook)) +
        (set.blook === "milkdrop" && mdNames.length ? L("preset", col("mdp", mdNames.map(n => [n, n.length > 40 ? n.slice(0, 38) + "..." : n]), set.mdp || mdCur)) : "") +
        L("speed", `<select data-k="bratio" style="${sel}">${opt([0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4], set.bratio, v => v === 1 ? "= beat" : v + "x beat")}</select>`) +
        L("colour", col("bcolor", named([...Object.keys(COLORS), "rainbow", "blanket"]), set.bcolor))],
      ["rain", "Element 4: Rain", "track: notes E3-E7 (sweep: spectrum)", () =>
L("opacity", `<select data-opa="rain" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.opa.rain ?? 1, v => v ? Math.round(v * 100) + "%" : "off")}</select>`) + 
        L("mode", col("rmode", named(["notes", "sweep"]), set.rmode)) +
        L("colour", col("rcolor", named(Object.keys(COLORS)), set.rcolor)) +
        L("sens", `<select data-k="rsens" style="${sel}">${opt([0.125, 0.25, 0.5, 1, 2], set.rsens, v => ({0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}[v] || v))}</select>`) +
        L("follow", `<select data-k="followB" title="sweep mode: how fast the curtain follows" style="${sel}">${opt([0.125, 0.25, 0.5, 1, 2, 4], set.followB, beatsTxt)}</select>`)],
      ["presets", "Presets", "", () =>
        L("cycle", `<select data-k="pcyc" title="move to the next preset every N beats" style="${sel}">${opt([0, 8, 16, 32, 64], set.pcyc || 0, v => v ? "every " + v + " beats" : "off")}</select>`) +
        L("new song", col("newSong", [["random", "random preset"], ["keep", "keep"]], set.newSong || "random")) +
        (() => { const sg = songNow(); if (!sg) return "";
          const own = songPresets.find(x => x.file === au.dataset.file && Math.abs(x.start - sg.start) < 1);
          const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, "0")}`;
          const nb = (k, d, i) => `<button type="button" data-nudge="${i}:${d}" style="${tabCss(false)};padding:1px 7px">${k}</button>`;
          const rows = own ? own.presets.map((e, i) => e && e.at != null
            ? `<div data-mat="${e.at}" style="display:flex;align-items:center;gap:4px;margin:2px 0;border-left:3px solid transparent;padding-left:4px"><b style="min-width:7em">${e.name}</b>` +
              (laptop ? `<input data-at="${i}" value="${fmt(e.at)}" title="the moment (minutes:seconds on the tape); type and press Enter" style="${sel};width:6.5em;margin:0">` +
                nb("\u25B6", "play", i).replace('data-nudge="' + i + ':play"', 'data-from="' + i + '"') + nb("-1", -1, i) + nb("-0.5", -0.5, i) + nb("+0.5", 0.5, i) + nb("+1", 1, i) +
                `<button type="button" data-tostart="${i}" title="put this mark exactly on the song's start" style="${tabCss(false)};padding:1px 7px">\u21E4 start</button>` +
                `<button type="button" data-seqdel="${i}" title="remove" style="${tabCss(false)};padding:1px 7px">\u2715</button>` : `<span>${fmt(e.at)}</span>`) + `</div>`
            : `<span>${e.name || e}</span> `).join("") : "<span style='color:#888'>random</span>";
          return `<div style="margin:4px 0">${sg.title}:<div style="margin:2px 0 0 8px">${rows}</div>` +
            (laptop ? `<button type="button" data-seqhere style="${tabCss(true)}" title="${curPreset || "the preset showing"} from this moment (snapped to the nearest beat)">\u2795 here: ${curPreset || "current"}</button>` +
                      ` <button type="button" data-seqadd style="${tabCss(false)}" title="add the preset showing now to the step-every-N-beats sequence">\u2795 ${curPreset || "current"} (step)</button>` +
                      (own ? ` <button type="button" data-seqclr style="${tabCss(false)}" title="clear this song's sequence">\u2715 all</button>` : "") : "") + `</div>`; })() +
        presets.map(x => `<button type="button" data-pre="${x.name.replace(/"/g, "&quot;")}" style="${tabCss(false)}">${x.name}</button>` +
          (laptop ? `<button type="button" data-ren="${x.name.replace(/"/g, "&quot;")}" title="rename" style="${tabCss(false)};padding:3px 7px">\u270E</button>` : "") +
          (laptop ? `<button type="button" data-del="${x.name.replace(/"/g, "&quot;")}" title="delete" style="${tabCss(false)};padding:3px 7px">\u2715</button>` : "")).join("") +
        (laptop ? `<button type="button" data-savepre style="${tabCss(true)}">\u2795 save</button>` : "")],
      ["perf", "Speed", "", () =>
        L("resolution", `<select data-k="res" style="${sel}">${opt([1, 0.75, 0.5, 0.35], set.res, v => v === 1 ? "full" : Math.round(v * 100) + "%")}</select>`) +
        `<span data-perf style="font-size:12px;color:#bfe8c6"></span>`],
      ["rosette", "Rosette", "track: beat clock", () =>
        L("opacity", `<select data-k="ropac" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.ropac, v => v ? Math.round(v * 100) + "%" : "off")}</select>`) +
        L("size", `<select data-k="rsize" style="${sel}">${opt([0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1], set.rsize, v => v)}</select>`) +
        L("motion", `<select data-k="rmot" style="${sel}">${opt([0, 0.15, 0.3, 0.6, 1], set.rmot, v => ({0: "still", 0.15: "drift", 0.3: "undulate", 0.6: "swirl", 1: "wild"})[v])}</select>`)],
    ];
    // track chips: every track this element can read; click one to add it or take it out
    const chips = (el, can) => `<div style="margin:2px 0 4px">tracks ` + TRACKS.filter(can).map(t => {
      const on = (set.trk[el] || []).includes(t.id), miss = !hasData(t);   // not on this tape: dashed and dim (Steve 2026-12-27)
      return `<button type="button" data-chip="${el}:${t.id}" style="font:12px Segoe UI,sans-serif;cursor:pointer;margin:0 4px 2px 0;padding:1px 8px;border-radius:10px;border:1px ${miss ? "dashed" : "solid"} ${on ? "#6fcf7f" : "#555"};background:${on && !miss ? "#16351c" : "#0008"};color:${miss ? "#666" : on ? "#cfe" : "#999"}" title="${miss ? "not on this tape: if no picked track is here, the element uses the live track" : t.id === "live" ? "heard from the sound as it plays: works on every tape, but only reacts (cannot run ahead)" : ""}">${on ? "\u2713 " : ""}${t.name}${miss ? " (not on this tape)" : ""}</button>`;
    }).join("") + `</div>`;
    const tabCss = on => `font:13px Segoe UI,sans-serif;cursor:pointer;margin:0 4px 0 0;padding:3px 10px;border-radius:12px;border:1px solid ${on ? "#7aa2ff" : "#555"};background:${on ? "#1c2a4a" : "#0008"};color:${on ? "#dde6ff" : "#bbb"}`;
    const render = () => {
      litKey = "";
      const open = set.panel === "open", cur = SECTIONS.find(x => x[0] === set.tab) || SECTIONS[1];
      div.innerHTML = `<button type="button" data-gear style="${tabCss(open)}" title="show or hide the Viz settings">\u2699 ${open ? "hide" : "settings"}</button>` +
        (open ? SECTIONS.map(([k, n]) => `<button type="button" data-tab="${k}" style="${tabCss(k === cur[0])}">${n}</button>`).join("") +
          `<div style="margin-top:6px">${cur[3]()}</div>` : "") +
        `<div data-info title="the tracks this tape has (green = there, grey = not yet)" style="margin-top:4px;display:${open ? "block" : "none"}"></div>`;
      div.querySelector("[data-gear]").onclick = e => { e.currentTarget.blur(); set.panel = open ? "closed" : "open"; save(); render(); };
      div.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { set.tab = b.dataset.tab; save(); render(); });
      div.querySelectorAll("[data-opa]").forEach(x => { x.onchange = () => { set.opa = Object.assign({}, set.opa, {[x.dataset.opa]: +x.value}); save(); x.blur(); };
        x.addEventListener("keydown", e => e.stopPropagation()); });
      div.querySelectorAll("[data-off]").forEach(x => { x.onchange = () => { set.offB = Object.assign({}, set.offB, {[x.dataset.off]: +x.value}); save(); x.blur(); };
        x.addEventListener("keydown", e => e.stopPropagation()); });
      div.querySelectorAll("[data-pre]").forEach(b => b.onclick = () => {
        const x = presets.find(p => p.name === b.dataset.pre); if (!x) return;
        applyPreset(x); pSwitch = null; save();            // the cycle restarts from this preset
      });
      const seqSave = async list => { const sg = songNow(); if (!sg) return;
        await fetch("/viz-presets", {method: "POST", headers: {"Content-Type": "application/json"},
          body: JSON.stringify({song: {file: au.dataset.file, start: sg.start, title: sg.title, presets: list}})});
        await loadPresets(); curSong = ""; render(); };
      const sa = div.querySelector("[data-seqadd]"); if (sa) sa.onclick = () => { const sg = songNow(); if (!sg || !curPreset) return;
        const own = songPresets.find(x => x.file === au.dataset.file && Math.abs(x.start - sg.start) < 1);
        seqSave((own ? own.presets : []).concat(curPreset)); };
      const sc = div.querySelector("[data-seqclr]"); if (sc) sc.onclick = () => seqSave([]);
      // marked moments (Steve 2026-12-27: "the time a precise transition happens"; fixed nudges because "when tuning
      // timing you need consistency"; and the time as text "just in case")
      const ownNow = () => { const sg = songNow(); return sg && songPresets.find(x => x.file === au.dataset.file && Math.abs(x.start - sg.start) < 1); };
      const list = () => (ownNow() || {presets: []}).presets.map(e => (e && e.at != null) ? {name: e.name, at: e.at} : e);
      const snap = t => { if (!beats.length) return t; let b = beats[0]; for (const x of beats) { if (Math.abs(x - t) < Math.abs(b - t)) b = x; } return Math.abs(b - t) < 0.4 ? b : t; };
      const sh = div.querySelector("[data-seqhere]");
      if (sh) sh.onclick = () => { if (!curPreset) return; const L0 = list().filter(e => e && e.at != null);
        seqSave(L0.concat({name: curPreset, at: +snap(au.currentTime || 0).toFixed(3)}).sort((a, b) => a.at - b.at)); };
      div.querySelectorAll("[data-nudge]").forEach(x => x.onclick = () => { const [i, d] = x.dataset.nudge.split(":"), L1 = list();
        if (L1[i] && L1[i].at != null) { L1[i].at = Math.max(0, +(L1[i].at + +d).toFixed(3)); seqSave(L1.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))); } });
      div.querySelectorAll("[data-tostart]").forEach(x => x.onclick = () => { const sg = songNow(), L4 = list(); const e = L4[x.dataset.tostart];
        if (sg && e && e.at != null) { e.at = sg.start; seqSave(L4.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))); } });
      div.querySelectorAll("[data-from]").forEach(x => x.onclick = () => { const e = list()[x.dataset.from]; if (e && e.at != null) { au.currentTime = Math.max(0, e.at - 2); au.play(); } });
      div.querySelectorAll("[data-seqdel]").forEach(x => x.onclick = () => { const L2 = list(); L2.splice(+x.dataset.seqdel, 1); seqSave(L2); });
      div.querySelectorAll("[data-at]").forEach(x => { x.addEventListener("keydown", e => { e.stopPropagation();
        if (e.key !== "Enter") return; const m = x.value.trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); if (!m) { x.style.borderColor = "#f66"; return; }
        const L3 = list(), t = (+(m[1] || 0)) * 60 + +m[2]; if (L3[x.dataset.at]) { L3[x.dataset.at].at = t; seqSave(L3.sort((a, b) => (a.at ?? 0) - (b.at ?? 0))); } }); });
      div.querySelectorAll("[data-ren]").forEach(b => b.onclick = async () => {
        const to = prompt("New name for \u201c" + b.dataset.ren + "\u201d:", b.dataset.ren); if (!to || !to.trim() || to.trim() === b.dataset.ren) return;
        const r = await fetch("/viz-presets", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({name: b.dataset.ren, rename: to.trim()})});
        if (!r.ok) { alert((await r.json().catch(() => ({}))).error || "rename failed"); return; }
        if (curPreset === b.dataset.ren) curPreset = to.trim();
        await loadPresets(); render();
      });
      div.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
        if (!confirm("Delete the preset \u201c" + b.dataset.del + "\u201d?")) return;
        await savePreset(b.dataset.del, true); render();
      });
      const sp = div.querySelector("[data-savepre]");
      if (sp) sp.onclick = async () => {
        const name = prompt("Name this preset:"); if (!name || !name.trim()) return;
        if (presets.some(p => p.name === name.trim()) && !confirm("Replace the preset \u201c" + name.trim() + "\u201d?")) return;
        await savePreset(name.trim()); render();
      };
      div.querySelectorAll("[data-chip]").forEach(b => b.onclick = () => {
        const [el, id] = b.dataset.chip.split(":"), list = set.trk[el] || [];
        set.trk = Object.assign({}, set.trk, {[el]: list.includes(id) ? list.filter(x => x !== id) : list.concat(id)});
        save(); render();
      });
      div.querySelectorAll("button").forEach(b => b.addEventListener("mousedown", e => e.preventDefault()));
      div.querySelectorAll("select[data-k]").forEach(s => {
        s.onchange = () => { set[s.dataset.k] = /color|scene|style|mode|mdp|Div|strobe|look|meters|Comb|Dir|sdir|spath|newSong/.test(s.dataset.k) ? s.value : +s.value; save(); s.blur(); if (/scene|blook/.test(s.dataset.k)) render(); };
        s.addEventListener("keydown", e => e.stopPropagation());
      });
      const info = div.querySelector("[data-info]"); if (info && div._info) info.innerHTML = div._info;
    };
    render(); div._render = render;
    loadPresets().then(render);
    return div;
  }

  // apply a preset's look, keeping the panel, the monitor and the cycle as they are
  function applyPreset(x) {
    const keep = {panel: set.panel, tab: set.tab, meters: set.meters, pcyc: set.pcyc};
    Object.assign(set, x.set, keep); ringKey = ""; rosKeyReset(); curPreset = x.name;
    if (panelDiv && panelDiv._render) panelDiv._render();
  }
  // open(audio, opts): a page may set this session's monitor and preset cycle (the Playground, Steve 2026-12-26:
  // "default the monitor to off; default to cycling through the presets")
  // the transport (Steve 2026-12-27, on the phone: "no playback control? play/pause/navigate ... you don't know what's
  // playing"): what is playing (song, show) and previous song / play-pause / next song, bottom centre at the bottom, like the site's own player bar (Steve 2026-12-27), with the settings just above it
  let songsData = null;
  // the song playing now (its title and start), from songs.json; null between songs or before the data loads
  function songNow() {
    const sh = songsData && songsData.shows.find(s => s.file === au.dataset.file); if (!sh) return null;
    const list = sh.songs.filter(x => !/^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:/i.test(x.title));
    const now = au.currentTime || 0; return list.filter(x => x.start <= now + 0.2).pop() || null;
  }
  function transport() {
    const bar = document.createElement("div");
    bar.style.cssText = "position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;" +
      "font:13px Segoe UI,sans-serif;color:#ddd;background:#000a;padding:6px 12px;border-radius:22px;max-width:min(92vw,560px)";
    const b = (t, title, fn) => { const x = document.createElement("button"); x.type = "button"; x.textContent = t; x.title = title;
      x.style.cssText = "font:18px Segoe UI Symbol,Segoe UI,sans-serif;width:38px;height:38px;border-radius:50%;border:1px solid #777;background:#111c;color:#eee;cursor:pointer;flex:none";
      x.addEventListener("mousedown", e => e.preventDefault()); x.onclick = () => { x.blur(); fn(); }; bar.appendChild(x); return x; };
    const starts = () => { const sh = songsData && songsData.shows.find(s => s.file === au.dataset.file);
      return sh ? {sh, list: sh.songs.filter(x => !/^\s*\(?\s*(banter|joke|note|moment|flub|fire|groove|quote)!*\s*:/i.test(x.title))} : null; };
    const jump = dir => { const st = starts(), now = au.currentTime || 0;
      if (!st || !st.list.length) { au.currentTime = Math.max(0, now + dir * 10); return; }
      // songs, plus fire and groove clips (Steve 2026-12-27: in Highlights, "a new fire section, but I cannot restart it"):
      // back goes to the start of the song or clip playing (or the one before, within its first 3 s)
      const clips = st.sh.songs.filter(x => /^\s*\(?\s*(fire|groove)/i.test(x.title)).map(x => x.start);
      const T = st.list.map(x => x.start).concat(clips).sort((a, b) => a - b);
      if (dir > 0) { const n = T.find(t => t > now + 0.5); if (n != null) au.currentTime = n; }
      else { const p = T.filter(t => t < now - 3); au.currentTime = p.length ? p[p.length - 1] : 0; } };
    // fixed steps back and ahead (Steve 2026-12-27: "how do I make the playhead go back by 1 s? 5 s?")
    const nudge = d => { au.currentTime = Math.max(0, Math.min(au.duration || 1e9, (au.currentTime || 0) + d)); };
    const sm = (t, title, fn) => { const x = b(t, title, fn); x.style.font = "12px Segoe UI,sans-serif"; x.style.width = "34px"; x.style.height = "30px"; x.style.borderRadius = "15px"; return x; };
    b("\u23EE", "previous song", () => jump(-1));
    sm("\u22125", "5 s back", () => nudge(-5)); sm("\u22121", "1 s back", () => nudge(-1));
    const pp = b("\u23EF", "play or pause", () => au.paused ? au.play() : au.pause());
    sm("+1", "1 s ahead", () => nudge(1)); sm("+5", "5 s ahead", () => nudge(5));
    b("\u23ED", "next song", () => jump(1));
    const lab = document.createElement("div"); lab.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.25";
    bar.appendChild(lab);
    const mm = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
    const upd = () => {
      if (!root) return clearInterval(tick);
      pp.textContent = au.paused ? "\u25B6" : "\u23F8";
      const st = starts(), now = au.currentTime || 0;
      const song = st ? st.list.filter(x => x.start <= now + 0.2).pop() : null;
      lab.innerHTML = `<b>${song ? song.title : ""}</b><br><span style="color:#aaa;font-size:12px">${st ? (st.sh.short || st.sh.where) : ""} \u00b7 ${mm(now)}</span>`;
    };
    const tick = setInterval(upd, 500); upd();
    if (!songsData) fetch(new URL("songs.json", here), {cache: "no-cache"}).then(r => r.json()).then(d => { songsData = d; upd(); }).catch(() => {});
    return bar;
  }
  async function open(audio, opts) {
    if (opts) { if (opts.monitor) set.meters = opts.monitor; if (opts.cycle != null) set.pcyc = opts.cycle; }
    curSong = ""; seq = null; timed = null;                  // each opening looks at the song afresh
    au = audio;
    if (!three) three = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js");
    await loadBeats(au.dataset.file || "");
    root = document.createElement("div");
    root.style.cssText = "position:fixed;inset:0;z-index:9999;background:#000";
    const close = document.createElement("button");
    close.textContent = "✕"; close.title = "close the viz (Esc)";
    close.style.cssText = "position:absolute;right:14px;top:12px;font:18px Segoe UI,sans-serif;background:#0008;color:#ddd;border:1px solid #666;border-radius:50%;width:36px;height:36px;cursor:pointer";
    close.onclick = shut;
    renderer = new three.WebGLRenderer({antialias: true});
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * (set.res || 1));
    let resNow = set.res || 1, fpsN = 0, fpsT = performance.now(), cpuMs = 0;
    const gpu = (() => { try { const gl = renderer.getContext(), x = gl.getExtension("WEBGL_debug_renderer_info");
      return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL).replace(/ANGLE \(|\)$/g, "").split(",").slice(1, 2).join("").trim() : ""; } catch (_) { return ""; } })();
    renderer.setSize(innerWidth, innerHeight);
    const ros = document.createElement("canvas");
    ros.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none";
    mdCanvas = document.createElement("canvas");
    mdCanvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;display:none";
    meterCv = document.createElement("canvas"); meterCv.width = 360; meterCv.height = 200;
    meterCv.style.cssText = "position:absolute;left:12px;top:12px;background:#000a;border-radius:10px;display:none";
    meterCv.title = "every track, the last 4 seconds; grey = empty for this tape";
    root.append(renderer.domElement, mdCanvas, ros, meterCv, close, panel(), transport());
    const ld = document.getElementById("zviz-loading"); if (ld) ld.remove();     // the "Loading..." from zeta.js
    let rosKey = "", rosT = 0;
    rosKeyReset = () => { rosKey = ""; };
    document.body.appendChild(root);
    const scene = new three.Scene(), cam = new three.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    mat = new three.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, uniforms: {
      uTime: {value: 0}, uAspect: {value: innerWidth / innerHeight}, uDecay: {value: set.decayB * 0.5},
      uNoise: {value: set.noise}, uLfoPh: {value: 0}, uLfoOn: {value: 1}, uAge: {value: new Array(MAXR).fill(-1)}, uFlash: {value: 0}, uOzDir: {value: 0},
      uSnAge: {value: new Array(MAXS).fill(-1)}, uSnSeed: {value: new Array(MAXS).fill(0)}, uSnAng: {value: new Array(MAXS).fill(Math.PI / 2)}, uSnDecay: {value: set.sdecayB * 0.5},
      uSnColor: {value: new three.Vector3(...(COLORS[set.scolor] || COLORS.green))}, uScope: {value: 0}, uStars: {value: 1}, uOp: {value: new three.Vector4(1, 1, 1, 1)}, uOpRain: {value: 1}, uSnTone: {value: new Array(MAXS).fill(0.5)}, uSnMatch: {value: 0}, uSnSize: {value: 1}, uSnSwirl: {value: 1}, uSnDirM: {value: 0}, uSnDens: {value: 1}, uSnPath: {value: 1}, uSnBend: {value: 1},
      uBass: {value: new Array(NB).fill(0)}, uBassTone: {value: 0.5}, uHigh: {value: 0}, uSpec: {value: new Array(48).fill(0)}, uNB: {value: 48}, uBTone: {value: new Array(NB).fill(0.5)}, uBPal: {value: 0}, uRColor: {value: new three.Vector3(...COLORS[set.rcolor] || COLORS.yellow)}, uBColor: {value: new three.Vector3(...COLORS[set.bcolor] || COLORS.violet)}}});
    scene.add(new three.Mesh(new three.PlaneGeometry(2, 2), mat));
    const space = spaceObj = buildSpace("wave"), blizzard = buildSpace("blizzard");
    let clk = 0, lastFrame = performance.now();
    const info = root.querySelector("[data-info]");
    // what this tape has, as one-word pills (green = there, grey = not yet)
    const pill = (on, w) => `<span style="font-size:11px;margin-right:4px;padding:0 7px;border-radius:9px;border:1px solid ${on ? "#6fcf7f" : "#555"};color:${on ? "#bfe8c6" : "#777"}">${w}</span>`;
    info.parentElement._info = info.innerHTML = pill(beats.length, "beats") + pill(snares.length, "snare") + pill(gate, "bass notes") +
      pill(bass, "bass") + pill(highs, "highs") + pill(notes, "melody");
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const fs0 = performance.now();
      // speed (Steve 2026-12-26: "show me the CPU or other performance meters ... understand, reduce and optimize"):
      // frames a second and the script's own time per frame, every second, in the Speed tab
      fpsN++;
      if (fs0 - fpsT > 1000) {
        const el = root && root.querySelector("[data-perf]");
        if (el) el.textContent = `${Math.round(fpsN * 1000 / (fs0 - fpsT))} fps \u00b7 script ${cpuMs.toFixed(1)} ms \u00b7 ${Math.round(innerWidth * (set.res || 1))}\u00d7${Math.round(innerHeight * (set.res || 1))} px` + (gpu ? ` \u00b7 ${gpu}` : "");
        fpsN = 0; fpsT = fs0;
      }
      if ((set.res || 1) !== resNow) { resNow = set.res || 1; renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * resNow); renderer.setSize(innerWidth, innerHeight); }
      const rk = [set.ropac, set.rsize, innerWidth, innerHeight, logo.complete].join();
      if (rk !== rosKey) { rosKey = rk; sizeRosette(ros); drawRosette(ros, rosT); }
      if (set.ropac && set.rmot) { rosT += 0.01 * Math.min(0.1, (performance.now() - lastFrame) / 1000) * 60 * 0.5 / per; drawRosette(ros, rosT); }
      if (au.dataset.file && au.dataset.file !== beatsFor) loadBeats(au.dataset.file);
      const now = au.currentTime || 0, u = mat.uniforms;
      // the beat here: the gap between the beats around now (kept from the last song between songs; 0.5 s = 120 bpm
      // before any beat)
      let lo = 0, hi = beats.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (beats[m] <= now) lo = m; else hi = m - 1; }
      const gap = beats.length > 1 && beats[lo] <= now && lo + 1 < beats.length ? beats[lo + 1] - beats[lo] : 0;
      const inBeat = gap > 0.2 && gap < 2;
      const beatPos = inBeat ? lo + (now - beats[lo]) / gap : null;
      const tf = performance.now(), dtf = Math.min(0.1, (tf - lastFrame) / 1000); lastFrame = tf;
      // the tempo: the median of the 8 beat gaps around now, eased over about 2 s. Taking the single gap made the rings
      // jump backwards whenever a gap was longer than the last (Steve 2026-12-26: "stuttering backwards" in a syncopated
      // intro), because a ring's radius is its age divided by the tempo
      if (inBeat) {
        const gs = [];
        for (let i = Math.max(0, lo - 4); i < Math.min(beats.length - 1, lo + 4); i++) {
          const g = beats[i + 1] - beats[i]; if (g > 0.2 && g < 2) gs.push(g);
        }
        gs.sort((a, b) => a - b);
        const target = gs.length ? gs[gs.length >> 1] : gap;
        per += (target - per) * (1 - Math.exp(-dtf / 2));
      }
      clk += dtf * 0.5 / per;                                    // the beat clock, in half beats
      const U = sec => sec * 0.5 / per;                          // seconds of music -> half beats
      eff.per = per; eff.decay = set.decayB * 0.5; eff.sdecay = set.sdecayB * 0.5; eff.sdecaySec = set.sdecayB * per;
      eff.lfoHz = set.lfoB ? 1 / (set.lfoB * per) : 0;
      u.uTime.value = clk;
      u.uDecay.value = eff.decay; u.uNoise.value = set.noise;
      u.uLfoOn.value = set.lfoB ? 1 : 0;
      u.uLfoPh.value = set.lfoB ? 6.2831853 * (beatPos ?? clk * 2) / set.lfoB : 0;
      // the ring events (Steve 2026-12-26): the chosen track; on the master beats, the chosen rhythm laid on the beat grid
      if (pSwitch == null || pSwitch > clk) pSwitch = clk;
      const sgN = songNow(), sk = sgN ? au.dataset.file + "@" + sgN.start : "";
      if (sk !== curSong && presets.length) {
        curSong = sk;
        const own = sgN && songPresets.find(x => x.file === au.dataset.file && Math.abs(x.start - sgN.start) < 1);
        timed = own && own.presets.some(e => e && e.at != null) ? own.presets.filter(e => e && e.at != null).slice().sort((a, b) => a.at - b.at) : null;
        seq = !timed && own ? own.presets.map(n => presets.find(p => p.name === (n.name || n))).filter(Boolean) : null;
        if (timed) { seqI = -1; }
        else if (seq && seq.length) { seqI = 0; applyPreset(seq[0]); pSwitch = clk; }
        else if (sgN && set.newSong !== "keep" && presets.length > 1) { seq = null;
          // a random preset that differs from the one showing, and whose MilkDrop picture differs too where possible
          // (Steve 2026-12-27: "still on the same viz as before; I thought it was random?": several presets share one
          // MilkDrop picture, and the song memory survived closing the Viz)
          const cur = presets.find(p => p.name === curPreset), md0 = cur && cur.set && cur.set.mdp;
          let pool = presets.filter(p => p.name !== curPreset && !(md0 && p.set && p.set.mdp === md0 && p.set.blook === "milkdrop"));
          if (!pool.length) pool = presets.filter(p => p.name !== curPreset);
          applyPreset(pool[Math.floor(Math.random() * pool.length)]); pSwitch = clk; }
      }
      // marked moments: the preset whose moment is the latest one passed (a jump back or ahead lands right too)
      if (timed && timed.length) {
        const now = au.currentTime || 0; let k = -1;
        timed.forEach((e, i) => { if (e.at <= now + 0.02) k = i; });
        // before this song's first mark nothing changes: the last preset of the song before carries on (Steve 2026-12-27:
        // Bee starts at 17:33 but beeA is marked 17:36.75, so the end of Prez stays on screen until then)
        if (k >= 0 && k !== seqI) { seqI = k; const x = presets.find(p => p.name === timed[k].name); if (x) applyPreset(x); }
      }
      const step = timed ? 0 : set.pcyc || (seq && seq.length > 1 ? 16 : 0);       // a sequence moves on every 16 beats unless set
      if (step && clk - pSwitch >= step * 2) {                          // clk counts half beats
        pSwitch = clk;
        if (seq && seq.length > 1) { seqI = (seqI + 1) % seq.length; applyPreset(seq[seqI]); }
        else if (!seq && presets.length > 1) { const i = presets.findIndex(x => x.name === curPreset); applyPreset(presets[(i + 1) % presets.length]); }
      }
      const rgk = [set.trk.rings, set.trk.stars, set.ringDiv, beats.length, snares.length, gate ? gate.times.length : 0, liveEv.length, liveEv[liveEv.length - 1]].join("|");
      if (rgk !== ringKey) { ringKey = rgk; ringT = eventsOf("rings").map(e => e[0]); starEv = eventsOf("stars"); }
      // the ages of the most recent ring events (in half beats since each one), newest first; -1 = empty slot
      const ages = new Array(MAXR).fill(-1);
      let k = 0;
      for (let i = ringT.length - 1; i >= 0 && k < MAXR; i--) {
        const a = U(now + (set.offB.rings || 0) * per - ringT[i]);
        if (a < 0) continue;
        if (a > eff.decay * 5) break;
        ages[k++] = a;
      }
      u.uAge.value = ages;
      u.uFlash.value = set.strobe === "on" && ages[0] >= 0 ? Math.exp(-ages[0] / 0.12) : 0;
      const sa = new Array(MAXS).fill(-1), ss = new Array(MAXS).fill(0), sg = new Array(MAXS).fill(Math.PI / 2), sh = new Array(MAXS).fill(-1);
      k = 0;
      for (let i = starEv.length - 1; i >= 0 && k < MAXS; i--) {
        const a = U(now + (set.offB.stars || 0) * per - starEv[i][0]);
        if (a < 0) continue;
        if (a > eff.sdecay * 6) break;
        sa[k] = a; ss[k] = (i * 7.31) % 97; sg[k] = starEv[i][1]; sh[k] = starEv[i][0]; k++;               // each hit its own jagged shape
      }
      u.uSnAge.value = sa; u.uSnSeed.value = ss; u.uSnAng.value = sg; u.uSnDecay.value = eff.sdecay;
      u.uSnColor.value.set(...COLORS[set.scolor] || COLORS.green);
      // the bass history: the curve at now, now - 0.25 s, ... now - 12 s (slot k oozes out to radius k * HSTEP * OOZE)
      const at = (c, t) => { const x = (t - c.t0) / c.dt, i = Math.floor(x);
        return i < 0 || i + 1 >= c.values.length ? 0 : c.values[i] + (c.values[i + 1] - c.values[i]) * (x - i); };
      // the ooze speed against the beat rings (Steve 2026-12-26: "synchronize them, and then purposely make them change
      // relative to each other"): 1 = the bass travels outward exactly as fast as the rings; sampling the history closer
      // together keeps each slot at the same radius but makes it a more recent moment
      const hs = HSTEP / ((set.bratio || 1) * RING / OOZE) * per / 0.5;
      const oz = oozeAt;
      u.uOzDir.value = {down: 0, up: 1, around: 2}[set.ozDir] || 0;
      const mdLow = set.blook === "milkdrop" && set.scene === "A";
      u.uBass.value = Array.from({length: NB}, (_, k) => mdLow ? 0 : oz(now + (set.offB.ooze || 0) * per - k * hs));
      if (bassTone && bassTone.hi > bassTone.lo) {
        const f = Math.min(1, Math.max(0, (at(bassTone, now) - bassTone.lo) / (bassTone.hi - bassTone.lo)));
        u.uBassTone.value += (f - u.uBassTone.value) * 0.03;    // eased, so the blanket changes shape slowly
      }
      u.uHigh.value = highs ? at(highs, now) : 0;
      // the rain follows the energy (Steve 2026-12-26: "too random ... doesn't follow the MS-20 ... like a PID
      // integrator ... follows energy over time rather than just being triggered"). Each frame: which pitch region is
      // louder than its usual level (the spectrum file holds each band's dB above its tape-long median), its centre of
      // mass and spread; the rain's centre, width and strength then glide toward those, an integrator with a time
      // constant in beats (the "follow" knob). The rain falls as one curtain around that centre, so a sweep drags it
      // sideways. Checked on Prez: the followed centre against the MS-20 FFT lane, r = 0.80 (at about a half beat).
      // note rain (Steve 2026-12-26: the Prez intro's guitar arpeggio "should show up as a 1-2-3 raindrop sequence that
      // moves to the right"): one column per semitone, E3 at the left to D#7 at the right; each frame (20 a second) the
      // two strongest notes (above their usual level) rain in their columns and fade over about a quarter beat. No
      // averaging, so a rising arpeggio rains as a staircase. Sensitivity 1/4 = the level as measured.
      if (set.rmode !== "sweep" && notes) {
        const fi = Math.floor((now - notes.t0) / notes.dt), ok = fi >= 0 && (fi + 1) * 4 <= notes.data.length;
        const fade = Math.exp(-dtf / (0.25 * per));
        for (let b = 0; b < 48; b++) specNow[b] *= fade;
        if (ok) for (const o of [0, 2]) {
          const n = ALPH.indexOf(notes.data[fi * 4 + o]), lv = ALPH.indexOf(notes.data[fi * 4 + o + 1]) / 63;
          if (n >= 0 && n < 48) specNow[n] = Math.max(specNow[n], Math.min(1, lv * 4 * (set.rsens || 1)));
        }
        u.uSpec.value = specNow.slice(); u.uNB.value = 48;
      } else if (spec) {
        u.uNB.value = 24;
        const fi = Math.floor((now - spec.t0) / spec.dt), ok = fi >= 0 && (fi + 1) * 24 <= spec.data.length;
        let sw = 0, sx = 0, sxx = 0;
        for (let b = 0; b < 24; b++) {
          const v = ok ? parseInt(spec.data[fi * 24 + b], 36) / 35 : 0;
          sw += v; sx += v * b; sxx += v * b * b;
        }
        const k = 1 - Math.exp(-dtf / Math.max(0.02, (set.followB || 0.5) * per));
        if (sw > 0.05) {
          const cx = sx / sw, w = Math.sqrt(Math.max(0, sxx / sw - cx * cx));
          rainX += (cx - rainX) * k; rainW += (Math.min(5, Math.max(1.2, w * 0.6)) - rainW) * k;
        }
        rainLvl += (Math.min(1, sw / 6) - rainLvl) * k;
        // sensitivity (Steve 2026-12-26: "too sensitive ... turn it down by a half, a quarter, an eighth")
        const sens = set.rsens || 1;
        for (let b = 0; b < 24; b++) specNow[b] = Math.min(1, sens * rainLvl * Math.exp(-(((b - rainX) / rainW) ** 2)));
        u.uSpec.value = specNow.slice();
      }
      const tn = t => bassTone && bassTone.hi > bassTone.lo ? Math.min(1, Math.max(0, (at(bassTone, t) - bassTone.lo) / (bassTone.hi - bassTone.lo))) : 0.5;
      u.uBTone.value = Array.from({length: NB}, (_, k) => tn(now - k * hs));
      u.uBPal.value = set.bcolor === "rainbow" ? 1 : set.bcolor === "blanket" ? 2 : 0;
      u.uSnTone.value = sh.map(t => t < 0 ? 0.5 : tn(t)); u.uSnMatch.value = set.scolor === "bass" ? 1 : 0; u.uSnSize.value = set.ssize || 1; u.uSnSwirl.value = set.sstyle === "laser" ? 0 : 1;
      u.uSnDirM.value = {up: 0, down: 1, around: 2, kaleidoscope: 3}[set.sdir] || 0; u.uSnDens.value = set.sdens || 1;
      u.uSnPath.value = {straight: 0, wave: 1, spiral: 2, zigzag: 3}[set.spath] ?? 1; u.uSnBend.value = set.sbend || 1;
      u.uRColor.value.set(...COLORS[set.rcolor] || COLORS.yellow);
      const O = set.opa; u.uOp.value.set(O.field ?? 1, O.rings ?? 1, O.stars ?? 1, O.ooze ?? 1); u.uOpRain.value = O.rain ?? 1;
      u.uBColor.value.set(...COLORS[set.bcolor] || COLORS.violet);
      const mdOn = set.scene === "M" || (set.scene === "A" && set.blook === "milkdrop");
      mdCanvas.style.display = mdOn ? "block" : "none";
      let warmSet = null;
      if (md && !mdOn && timed) {
        const now2 = au.currentTime || 0, nx = timed.find(e => e.at > now2 && e.at - now2 < 6);
        const np = nx && presets.find(p => p.name === nx.name), ns = np && np.set;
        if (ns && (ns.scene === "M" || ns.blook === "milkdrop") && ns.mdp && mdPresets[ns.mdp]) warmSet = ns;
      }
      const L = mdOn ? set : warmSet || set;
      // the bass's MilkDrop look (Steve 2026-12-26): the same visualizer, shown in the lower half only, over scene A
      // the bass's MilkDrop look: the whole preset squeezed into the lower half (not the bottom of a full-screen
      // picture: most presets put their action in the middle, so that half was nearly all black), blended with
      // "screen" so its black parts let the scene show through (Steve 2026-12-26: "milkdrop still broken for ooze")
      // Element 3's area follows its direction (Steve 2026-12-26: "lower, upper, full/around") for MilkDrop too
      const half = L.scene !== "M" && L.ozDir !== "around", mdW = innerWidth, mdH = half ? Math.round(innerHeight / 2) : innerHeight;
      mdCanvas.style.top = half && L.ozDir !== "up" ? "50%" : "0"; mdCanvas.style.height = half ? "50%" : "100%";
      mdCanvas.style.mixBlendMode = L.scene !== "M" ? "screen" : "normal";
      if (md && (mdCanvas.width !== mdW || mdCanvas.height !== mdH)) { mdCanvas.width = mdW; mdCanvas.height = mdH; md.setRendererSize(mdW, mdH); }
      meters(set.meters === "on", now);
      liveTick(now);
      // the Presets tab lights the preset showing and the song's mark now in force (Steve 2026-12-27: "it doesn't show
      // which preset is currently showing as the playhead plays")
      const gear = document.querySelector("[data-gear]"), panel = gear && gear.parentNode;
      if (panel) {
        const mk = [...panel.querySelectorAll("[data-mat]")].filter(d => +d.dataset.mat <= now + 0.05).pop();
        const key = curPreset + "|" + (mk ? mk.dataset.mat : "");
        if (key !== litKey) { litKey = key;
          panel.querySelectorAll("[data-pre]").forEach(b => { const on = b.dataset.pre === curPreset;
            b.style.outline = on ? "2px solid #ff9f1a" : ""; b.style.color = on ? "#ff9f1a" : ""; });
          panel.querySelectorAll("[data-mat]").forEach(d => { d.style.borderLeftColor = d === mk ? "#ff9f1a" : "transparent"; }); }
      }
      if (!md && !mdOn && au._zg && presets.some(p => p.set && (p.set.scene === "M" || p.set.blook === "milkdrop"))) loadMilk();
      // warm-up (Steve 2026-12-27: "PrezA to PrezB: about 5 s before MilkDrop started; PrezB to PrezC was perfect"): a
      // MilkDrop preset feeds on its own previous frames, so started cold it grows out of black for seconds. When a marked
      // MilkDrop preset is due within 6 s, it is loaded and run unseen until its mark, then simply shown
      // as Element 3's look, MilkDrop takes Element 3's opacity (Steve 2026-12-27: "opacity 25% on ooze > MilkDrop: it
      // ignores it"); as the whole scene (M) it stays full
      mdCanvas.style.opacity = String(set.scene !== "M" ? (set.opa && set.opa.ooze != null ? set.opa.ooze : 1) : 1);
      if (warmSet) {
        if (mdCur !== warmSet.mdp) { mdCur = warmSet.mdp; md.loadPreset(mdPresets[mdCur], 0); }
        mdCanvas.style.display = "block"; mdCanvas.style.opacity = "0"; mdRender(1);
      }
      if (mdOn && set.scene !== "M") {
        if (!md) loadMilk();
        else { if (set.mdp && set.mdp !== mdCur && mdPresets[set.mdp]) { mdCur = set.mdp; md.loadPreset(mdPresets[mdCur], 0); }
               mdRender(set.bratio || 1); }
      }
      if (set.scene === "M") {
        if (!md) loadMilk();
        else {
          if (set.mdp && set.mdp !== mdCur && mdPresets[set.mdp]) { const blend = mdCycled ? 2.0 : 0; mdCycled = false; mdCur = set.mdp; md.loadPreset(mdPresets[mdCur], blend); mdSwitch = clk; }
          if (set.mdcyc && clk - mdSwitch >= set.mdcyc * 2) {           // clk counts half beats
            set.mdp = mdNames[Math.floor(Math.random() * mdNames.length)]; mdCycled = true; save(); if (panelDiv && panelDiv._render) panelDiv._render();
          }
          mdRender(1);
        }
      } else if (set.scene === "B") { space.step(now, ages); renderer.render(space.scene, space.cam); }
      else if (set.scene === "C") { blizzard.step(now, ages); renderer.render(blizzard.scene, blizzard.cam); }
      else renderer.render(scene, cam);
      cpuMs += (performance.now() - fs0 - cpuMs) * 0.1;
    };
    frame();
    addEventListener("resize", onResize); addEventListener("keydown", onKey, true);
  }
  // Space (Steve 2026-12-26, "like Galaga: things come out of the centre of an infinite galaxy"): a true 3D starfield
  // flying toward the camera. Beat = a warp surge (stars jump forward and stretch into streaks, then settle with the
  // decay); snare = a few bright stars shooting past, sharp and quick (an impulse, not a waveform), in the snare colour;
  // the LFO gently banks the flight; "noise" sets the cruising speed.
  function buildSpace(mode) {
    const wave = mode === "wave";
    const N = wave ? 700 : 2600, FAR = 60, sceneS = new three.Scene();
    const cam = new three.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 200);
    const pos = new Float32Array(N * 3), seg = new Float32Array(N * 6), col = new Float32Array(N * 6);
    const rnd = () => Math.random() * 2 - 1;
    const reset = (i, anyZ) => { pos[i * 3] = rnd() * 14; pos[i * 3 + 1] = rnd() * 14; pos[i * 3 + 2] = anyZ ? -Math.random() * FAR : -FAR; };
    for (let i = 0; i < N; i++) reset(i, true);
    const g = new three.BufferGeometry();
    g.setAttribute("position", new three.BufferAttribute(seg, 3)); g.setAttribute("color", new three.BufferAttribute(col, 3));
    sceneS.add(new three.LineSegments(g, new three.LineBasicMaterial({vertexColors: true, transparent: true})));
    // snare comets: bright streaks that start near the middle and fly past fast
    const C = 40, cp = new Float32Array(C * 3), cv = new Float32Array(C * 3), cage = new Float32Array(C).fill(99);
    const cseg = new Float32Array(C * 6), ccol = new Float32Array(C * 6);
    const cg = new three.BufferGeometry();
    cg.setAttribute("position", new three.BufferAttribute(cseg, 3)); cg.setAttribute("color", new three.BufferAttribute(ccol, 3));
    sceneS.add(new three.LineSegments(cg, new three.LineBasicMaterial({vertexColors: true, transparent: true})));
    let last = -1, lastT = performance.now(), ci = 0, lfoT = 0;
    // B: the beat as a wave, like an LFO locked to the beats: speed swells to a peak on each beat and eases off between
    const swell = now => {
      let k = beats.findIndex(b => b > now);
      if (k <= 0) return 0;
      const b0 = beats[k - 1], b1 = beats[k], ph = (now - b0) / Math.max(0.05, b1 - b0);
      return ph > 3 ? 0 : 0.5 + 0.5 * Math.cos(6.2832 * Math.min(ph, 1));
    };
    function step(now, ages) {
      const t = performance.now(), dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
      const tempo = 0.5 / eff.per;                               // 1 at 120 bpm: the flight speeds up with the band
      const cruise = (wave ? 1 + set.noise * 4 : 2 + set.noise * 10) * tempo;
      const surge = wave ? swell(now) * (2 + 4 / Math.max(0.3, eff.decay)) * tempo
                         : ages.reduce((acc, a) => a >= 0 ? acc + Math.exp(-a / eff.decay) * 28 : acc, 0) * tempo;
      const v = cruise + surge, streak = wave ? 0.05 : 0.04 + v * 0.012;
      for (let i = 0; i < N; i++) {
        let z = pos[i * 3 + 2] + v * dt;
        if (z > -0.3) { reset(i, false); z = -FAR; }
        pos[i * 3 + 2] = z;
        const x = pos[i * 3], y = pos[i * 3 + 1], b = Math.min(1, (FAR + z) / FAR) ** 1.5;
        seg.set([x, y, z, x, y, z - streak * (wave ? 1 : 1 + 3 * Math.min(1, surge / 20))], i * 6);
        const bb = wave ? b * 0.7 : b;
        col.set([bb, bb, bb * 1.1, bb * 0.2, bb * 0.2, bb * 0.3], i * 6);
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
      // snare hits since the last frame spawn comets (a seek backwards just resets)
      if (now < last || now - last > 1) last = now;
      for (const h of snares) if (h > last && h <= now) for (let k = 0; k < 3; k++) {
        const a = Math.random() * 6.2832, r = 0.3 + Math.random() * 0.8;
        cp.set([Math.cos(a) * r, Math.sin(a) * r, -FAR * 0.5], ci * 3);
        cv.set([Math.cos(a) * 18, Math.sin(a) * 18, 140], ci * 3);
        cage[ci] = 0; ci = (ci + 1) % C;
      }
      last = now;
      const sc = COLORS[set.scolor] || COLORS.green;
      for (let i = 0; i < C; i++) {
        cage[i] += dt;
        const live = cage[i] < eff.sdecaySec * 2.5, f = live ? Math.exp(-cage[i] / eff.sdecaySec) : 0;
        for (let k = 0; k < 3; k++) cp[i * 3 + k] += cv[i * 3 + k] * dt;
        const [x, y, z] = [cp[i * 3], cp[i * 3 + 1], cp[i * 3 + 2]];
        cseg.set([x, y, z, x - cv[i * 3] * 0.03, y - cv[i * 3 + 1] * 0.03, z - cv[i * 3 + 2] * 0.03], i * 6);
        ccol.set([sc[0] * f, sc[1] * f, sc[2] * f, 0, 0, 0], i * 6);
      }
      cg.attributes.position.needsUpdate = true; cg.attributes.color.needsUpdate = true;
      lfoT += dt * eff.lfoHz; const ph = 6.2832 * lfoT;
      cam.rotation.z = Math.sin(ph) * 0.15; cam.position.x = Math.sin(ph * 0.7) * 0.6; cam.position.y = Math.cos(ph * 0.5) * 0.4;
    }
    const o = {scene: sceneS, cam, step}; spaceObjs.push(o); return o;
  }
  // the rosette (Steve 2026-12-26: "add the rosette in the middle, top of everything, with an opacity and size"): the
  // sticker's figure from zeta/rosette/ (13 loops, wheel 8, hole 0.49, a loop pointing straight down), drawn once on a
  // 2D canvas over the Viz (top centre, clear of the settings and the close button). Moving by default (Steve 2026-12-26: "slowly moving, undulating"): as on the rosette page's
  // Motion slider, the hole breathes, the loops swirl (a phase shift, so the line always closes) and the figure turns,
  // all on the beat clock; "still" draws it once
  function sizeRosette(cv) {
    const px = Math.round(set.rsize * Math.min(innerWidth, innerHeight)), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = cv.style.height = px + "px";                 // opacity goes on the line only (the centre stays solid)
    cv.style.display = set.ropac ? "block" : "none";
    cv.width = cv.height = Math.max(1, Math.round(px * dpr));
  }
  function drawRosette(cv, t0) {
    const M = set.rmot || 0;
    const g = cv.getContext("2d"), size = cv.width, n = 13, w = 8, gcd = (a, b) => b ? gcd(b, a % b) : a;
    const hole = Math.min(0.95, Math.max(0, 0.49 + 0.2 * M * Math.sin(t0 * 1.1)));
    const outer = 0.47 * size, inner = hole * outer, cc = (outer + inner) / 2, dd = (outer - inner) / 2;
    const phi = 2.5 * M * Math.sin(t0 * 0.45);
    const k = (n - w) / w, laps = w / gcd(n, w), rot = Math.PI / 2 + t0 * 0.5 * M, steps = 360 * laps;
    g.clearRect(0, 0, size, size);
    // the centre (Steve 2026-12-26: "black background with no transparency, with the small Zeta logo in the middle"):
    // a solid black disc filling the hole, its edge softened over the last few percent, the logo across it
    const disc = g.createRadialGradient(size / 2, size / 2, inner * 0.9, size / 2, size / 2, inner * 1.02);
    disc.addColorStop(0, "#000"); disc.addColorStop(1, "rgba(0,0,0,0)");
    g.globalAlpha = 1; g.fillStyle = disc; g.beginPath(); g.arc(size / 2, size / 2, inner * 1.02, 0, 2 * Math.PI); g.fill();
    if (logo.complete && logo.naturalWidth) {
      const lw = inner * 1.35, lh = lw * 210 / 785;
      g.drawImage(logo, size / 2 - lw / 2, size / 2 - lh / 2, lw, lh);
    }
    g.globalAlpha = set.ropac; g.strokeStyle = "#e8e2cf"; g.lineWidth = Math.max(1, 5 * size / 450); g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = 2 * Math.PI * laps * i / steps;
      const x = cc * Math.cos(t) + dd * Math.cos(k * t + phi), y = cc * Math.sin(t) - dd * Math.sin(k * t + phi);
      const X = size / 2 + x * Math.cos(rot) - y * Math.sin(rot), Y = size / 2 + x * Math.sin(rot) + y * Math.cos(rot);
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    g.stroke(); g.globalAlpha = 1;
  }
  const logo = new Image(); logo.src = new URL("img/zeta-logo.svg", here).href;
  // Tracks (Steve 2026-12-26: lanes are inputs, like DAW tracks; elements take one or more). Each has a type:
  // events (beats, hits, note-ons), curves (a level over time) or a gate (on/off holds: both its note-ons as events
  // and its on/off as a curve). An element lists only the tracks it can read.
  const TRACKS = [
    {id: "beats", get name() { return window.zetaBeatsEst ? "estimated beats (librosa)" : "master beats"; }, ev: () => beats},
    {id: "snare", name: "laczi-snare", ev: () => snares},
    {id: "envelope", name: "frenchy-bass-notes", ev: () => gate ? gate.times : [], cv: t => gateAt(t)},
    {id: "bass", name: "bass low (30-120 Hz)", cv: t => bass ? curveAt(bass, t) : 0},
    {id: "highs", name: "highs (4-10 kHz)", cv: t => highs ? curveAt(highs, t) : 0},
    // the live track (Steve 2026-12-27: "why is the ooze not doing anything with the live music?"): heard from the sound
    // as it plays, so it works on every tape; bass hits as events, the bass level as a curve. Reacting, not knowing:
    // it cannot run ahead of the sound
    {id: "live", name: "live (heard as it plays)", ev: () => liveEv, cv: t => liveAt(t)},
  ];
  // which tracks this tape really has; an element whose picked tracks are all empty falls back to the live one
  const hasData = t => t.id === "live" || (t.id === "bass" ? !!bass : t.id === "highs" ? !!highs : t.id === "envelope" ? !!gate : t.ev().length > 0);
  // live listening: the bass band (30-150 Hz) of the analyser in dB, scaled against its own recent peak, 60 times a
  // second; a bass hit = a jump well above the last tenth of a second
  let liveHist = [], liveEv = [], livePeak = -40, liveLast = -1;
  function liveTick(now) {
    if (!au._zan) return;
    if (liveHist.length && now < liveHist[liveHist.length - 1][0] - 0.5) { liveHist = []; liveEv = []; }   // a jump back
    const an = au._zan[0], f = new Float32Array(an.frequencyBinCount), hz = an.context.sampleRate / an.fftSize;
    an.getFloatFrequencyData(f);
    let pw = 0; for (let i = Math.max(1, Math.floor(30 / hz)); i < Math.ceil(150 / hz); i++) pw += Math.pow(10, f[i] / 10);
    const db = 10 * Math.log10(pw + 1e-12);
    livePeak = Math.max(db, livePeak - 0.02);
    const v = Math.max(0, Math.min(1, (db - (livePeak - 24)) / 24));
    const recent = liveHist.slice(-6).map(h => h[1]), avg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : v;
    if (!au.paused && v > 0.55 && v - avg > 0.18 && now - liveLast > 0.22) { liveEv.push(now); liveLast = now; if (liveEv.length > 64) liveEv.shift(); }
    if (!au.paused) { liveHist.push([now, v]); if (liveHist.length > 900) liveHist.shift(); }
  }
  function liveAt(t) {
    if (!liveHist.length) return 0;
    let lo = 0, hi = liveHist.length - 1;
    if (t >= liveHist[hi][0]) return liveHist[hi][1];
    if (t <= liveHist[0][0]) return 0;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (liveHist[m][0] <= t) lo = m; else hi = m; }
    return liveHist[lo][1];
  }
  function curveAt(c, t) { const x = (t - c.t0) / c.dt, i = Math.floor(x);
    return i < 0 || i + 1 >= c.values.length ? 0 : c.values[i] + (c.values[i + 1] - c.values[i]) * (x - i); }
  const trackList = el => {
    const L = (set.trk[el] || []).map(id => TRACKS.find(t => t.id === id)).filter(Boolean), ok = L.filter(hasData);
    return ok.length ? ok : [TRACKS.find(t => t.id === "live")];
  };
  // events of an element: the union of its tracks' events; the master beats carry the chosen rhythm when the element
  // is the rings; each event keeps where it came from (the snare's tone gives its star an angle)
  function eventsOf(el) {
    const out = [];
    for (const t of trackList(el)) {
      if (!t.ev) continue;
      const ts = t.id === "beats" && el === "rings" ? ringTimes() : t.ev();
      ts.forEach((x, i) => out.push([x, t.id === "snare" ? (snareAng[i] ?? Math.PI / 2) : Math.PI / 2]));
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  // the ooze's level at time t: its curve tracks multiplied (x: a gate opens and shuts the bass) or the loudest (max)
  function oozeAt(t) {
    const cs = trackList("ooze").filter(x => x.cv);
    if (!cs.length) return 0;
    return set.ozComb === "max" ? Math.max(...cs.map(c => c.cv(t))) : cs.reduce((m, c) => m * c.cv(t), 1);
  }
  // ring events: the chosen track; on the master beats, a rhythm laid on the beat grid (Steve 2026-12-26: "1/8 1/16
  // 1/32? triplet? stutter? strobe? zipper? salsa? reggaeton?"). Bars count 4 beats from each song's first beat (a
  // song = a run of beats with gaps under 2 s), so bar-based rhythms are a guess until bar 1 is marked.
  function ringTimes() {
    const d = set.ringDiv || "beat";
    if (d === "beat") return beats.slice();
    const sub = {"1/2": [0, 1 / 2], "1/4": [0, 1 / 4, 2 / 4, 3 / 4], "1/8": [0, 1, 2, 3, 4, 5, 6, 7].map(x => x / 8),
                 triplet: [0, 1 / 3, 2 / 3], stutter: [0, 1 / 8, 2 / 8, 3 / 8], zipper: [0, 1, 2, 3, 4, 5, 6, 7].map(x => x / 8)}[d];
    // patterns in sixteenths over one bar (dembow) or two bars (son clave 3-2)
    const pat = {clave: {len: 32, at: [0, 6, 12, 20, 24]}, dembow: {len: 16, at: [0, 3, 4, 6, 8, 11, 12, 14]}}[d];
    const out = []; let songStart = 0;
    for (let i = 0; i < beats.length; i++) {
      if (i && beats[i] - beats[i - 1] >= 2) songStart = i;
      const g = i + 1 < beats.length ? beats[i + 1] - beats[i] : 0;
      if (!(g > 0.2 && g < 2)) { if (d !== "bar" && !pat) out.push(beats[i]); continue; }
      const n = i - songStart;
      if (d === "bar") { if (n % 4 === 0) out.push(beats[i]); continue; }
      if (pat) { for (const p of pat.at) { const q = p - (n * 4) % pat.len; if (q >= 0 && q < 4) out.push(beats[i] + q / 4 * g); } continue; }
      for (const f of sub) out.push(beats[i] + f * g);
    }
    return out.sort((a, b) => a - b);
  }
  // the bass envelope at time t: 1 while a hold is on (a 30 ms ramp at each edge), else 0
  function gateAt(t) {
    if (!gate) return 0;
    const T = gate.times; let lo = 0, hi = T.length - 1;
    if (!T.length || t < T[0]) return 0;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T[m] <= t) lo = m; else hi = m - 1; }
    const a = t - T[lo], e = gate.durs[lo] - a;
    return e < 0 ? 0 : Math.min(1, a / 0.03, e / 0.03 + 0.001);
  }
  // MilkDrop's three inputs as meters (Steve 2026-12-26: "can I see the VU meters for these 3 so that I can understand
  // them?"): bass, mid and treble of the sound as it plays, each against its own running average, as MilkDrop does
  // (1.0 = the average line, above it = louder than lately). The band edges are an approximation of MilkDrop's thirds:
  // under 250 Hz, 250 Hz to 4 kHz, over 4 kHz.
  // the track monitor (Steve 2026-12-26: the bass / mid / treble meters "all similar level ... like white noise"; "can
  // we show all of the available tracks? which tracks have signal or emptiness"): one scrolling strip per track, the
  // last 4 seconds, the playhead at the right edge. Events are ticks, the envelope is blocks, curves are lines; the live
  // bands (what MilkDrop hears) are measured in dB on a fixed scale (-70 to -10 dBFS), so loud and quiet really differ.
  // (The first meters divided each band by its own average, as MilkDrop does, which always hovers near 1.0.)
  const LIVE = 240, live = [new Float32Array(LIVE), new Float32Array(LIVE), new Float32Array(LIVE)];
  let liveI = 0, mdState = "";
  function meters(show, now) {
    if (!meterCv) return;
    meterCv.style.display = show ? "block" : "none";
    if (!show) return;
    // live bands: power in each band from the analyser, in dB, scaled 0..1 over -70..-10 dBFS
    if (au._zan) {
      const an = au._zan[0], f = new Float32Array(an.frequencyBinCount), hz = an.context.sampleRate / an.fftSize;
      an.getFloatFrequencyData(f);
      const band = (a, b) => { let pw = 0; for (let i = Math.max(1, Math.floor(a / hz)); i < Math.min(f.length, Math.ceil(b / hz)); i++) pw += Math.pow(10, f[i] / 10); return 10 * Math.log10(pw + 1e-12); };
      // each band against its own recent peak over 24 dB, like the live track (Steve 2026-12-27: "live bass isn't
      // responding to the bass at all"; a fixed -70..-10 dBFS scale left an old tape's bass as a flat line)
      const lp = meters.lp || (meters.lp = [-40, -40, -40]);
      [band(20, 250), band(250, 4000), band(4000, 16000)].forEach((db, k) => { lp[k] = Math.max(db, lp[k] - 0.02);
        live[k][liveI % LIVE] = Math.max(0, Math.min(1, (db - (lp[k] - 24)) / 24)); });
      liveI++;
    }
    const W = meterCv.width, rows = [
      ["beats", "ev", beats], ["snare", "ev", snares], ["bass notes", "gate", gate], ["bass low", "cv", bass], ["highs", "cv", highs],
      ["melody", "notes", notes], ["live bass", "live", 0], ["live mid", "live", 1], ["live treble", "live", 2]];
    const RH = 20, top = 4, H = top + rows.length * RH + 18, X0 = 78, WW = W - X0 - 6, SPAN = 4;
    if (meterCv.height !== H) meterCv.height = H;
    const g = meterCv.getContext("2d"); g.clearRect(0, 0, W, H); g.font = "11px Segoe UI, sans-serif";
    const xt = t => X0 + (t - (now - SPAN)) / SPAN * WW;
    rows.forEach(([name, kind, d], r) => {
      const y = top + r * RH, has = kind === "live" ? !!au._zan : kind === "ev" ? d.length > 0 : !!d;
      g.fillStyle = has ? "#ccc" : "#666"; g.fillText(name, 6, y + 14);
      g.fillStyle = "#ffffff0d"; g.fillRect(X0, y + 2, WW, RH - 4);
      if (!has) { g.fillStyle = "#666"; g.fillText("empty", X0 + 4, y + 14); return; }
      g.fillStyle = g.strokeStyle = ["#9ab8ff", "#7dffa0", "#ffd27a", "#ff8ad0", "#c9a3ff", "#ffe08a", "#ff8a5c", "#ffd25c", "#7ad0ff"][r];
      if (kind === "ev") {
        let lo = 0, hi = d.length; while (lo < hi) { const m = (lo + hi) >> 1; if (d[m] < now - SPAN) lo = m + 1; else hi = m; }
        for (let i = lo; i < d.length && d[i] <= now; i++) g.fillRect(xt(d[i]), y + 3, 2, RH - 6);
      } else if (kind === "gate") {
        d.times.forEach((t, i) => { const a = Math.max(t, now - SPAN), b = Math.min(t + d.durs[i], now); if (b > a) g.fillRect(xt(a), y + 5, xt(b) - xt(a), RH - 10); });
      } else if (kind === "cv" || kind === "notes") {
        g.beginPath();
        for (let k = 0; k <= 80; k++) {
          const t = now - SPAN + k / 80 * SPAN;
          let v = 0;
          if (kind === "cv") v = curveAt(d, t);
          else { const fi = Math.floor((t - d.t0) / d.dt); if (fi >= 0 && (fi + 1) * 4 <= d.data.length) v = ALPH.indexOf(d.data[fi * 4 + 1]) / 63; }
          const yy = y + RH - 3 - v * (RH - 6); k ? g.lineTo(xt(t), yy) : g.moveTo(xt(t), yy);
        }
        g.stroke();
      } else {
        const buf = live[d]; g.beginPath();
        for (let k = 0; k < LIVE; k++) { const v = buf[(liveI + k) % LIVE], x = X0 + k / (LIVE - 1) * WW, yy = y + RH - 3 - v * (RH - 6); k ? g.lineTo(x, yy) : g.moveTo(x, yy); }
        g.stroke();
      }
    });
    g.fillStyle = "#fff"; g.fillRect(X0 + WW - 1, top, 1, rows.length * RH);          // now
    g.fillStyle = mdState.startsWith("error") ? "#ff8a8a" : "#888"; const BL = window.zetaBeatLanes || [], bc = BL.find(l => now >= l.a - 2 && now <= l.b + 2);
    g.fillText("beats from: " + (bc ? bc.src : BL.length ? "none here" : "none") + (mdState ? "  ·  MilkDrop: " + mdState : ""), 6, H - 5);
  }
  // M: MilkDrop (Steve 2026-12-26 12:54, Phase 1 exploration): the classic Winamp visualizer's presets through
  // butterchurn (MIT, a WebGL port), loaded only when scene M is picked (about 0.85 MB from the jsDelivr CDN). Unlike
  // our scenes it knows nothing of the tape's lanes: it listens to the sound itself, through the site's audio engine
  // (zeta.js routes every tape from this site; a tape played from archive.org cannot be listened to this way).
  const BC = "https://cdn.jsdelivr.net/npm/butterchurn@2.6.7/lib/butterchurn.min.js";
  const BCP = "https://cdn.jsdelivr.net/npm/butterchurn-presets@2.4.7/lib/butterchurnPresets.min.js";
  const loadScript = src => new Promise((ok, no) => { const el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = no; document.head.appendChild(el); });
  // MilkDrop's speed (Steve 2026-12-26: "the speed setting doesn't change the MilkDrop speed"): presets move a step
  // per rendered frame, so speed = how many MilkDrop frames per screen frame: the knob times the tempo (1 at 120 bpm),
  // e.g. 2x renders twice a frame, 0.25x renders every 4th frame (the picture holds in between)
  let mdAcc = 0;
  function mdRender(k) {
    mdAcc += Math.min(4, k * 0.5 / per);
    let n = 0;
    try {
      while (mdAcc >= 1 && n < 4) { md.render({elapsedTime: 1 / 60}); mdAcc -= 1; n++; }
      mdState = "ok, " + mdCur.slice(0, 30);
    } catch (e) { mdState = "error " + e; }
  }
  async function loadMilk() {
    if (mdLoading) return;
    if (!au._zg) { mdState = "waiting for the sound (play)"; if (mdMsg !== "play first") { mdMsg = "play first"; panelDiv && panelDiv._render(); } return; }
    mdLoading = true; mdState = "loading";
    try {
      if (!window.butterchurn) await loadScript(BC);
      if (!window.butterchurnPresets) await loadScript(BCP);
      const bc = window.butterchurn.default || window.butterchurn, bp = window.butterchurnPresets.default || window.butterchurnPresets;
      mdPresets = bp.getPresets(); mdNames = Object.keys(mdPresets).sort();
      // butterchurn draws into the canvas's own pixels but never sizes the canvas: size it here (Steve 2026-12-26: the
      // lower half stayed black; the 300 x 150 default canvas showed only a dark corner of the preset)
      mdCanvas.width = innerWidth; mdCanvas.height = innerHeight;
      md = bc.createVisualizer(au._zg.context, mdCanvas, {width: innerWidth, height: innerHeight, pixelRatio: 1});
      md.connectAudio(au._zg);
      mdCur = mdPresets[set.mdp] ? set.mdp : mdNames[Math.floor(Math.random() * mdNames.length)];
      set.mdp = mdCur; save(); md.loadPreset(mdPresets[mdCur], 0);
      mdMsg = "";
    } catch (e) { mdMsg = "MilkDrop could not load (" + e + ")"; mdState = "error " + e; }
    mdLoading = false; if (panelDiv && panelDiv._render) panelDiv._render();
  }
  function onResize() { if (!renderer) return; renderer.setSize(innerWidth, innerHeight); mat.uniforms.uAspect.value = innerWidth / innerHeight;
    if (md) { mdCanvas.width = 1; }                         // the frame loop sizes it again for the current look
    for (const o of spaceObjs) { o.cam.aspect = innerWidth / innerHeight; o.cam.updateProjectionMatrix(); } }
  function onKey(e) { if (e.key === "Escape") { e.preventDefault(); shut(); } }
  function shut() {
    cancelAnimationFrame(raf); removeEventListener("resize", onResize); removeEventListener("keydown", onKey, true);
    if (renderer) { renderer.dispose(); renderer = null; }
    md = null; mdCur = "";                                         // its canvas goes with the root; a new one next time
    if (root) { root.remove(); root = null; }
  }
  return {open, shut, isOpen: () => !!root};
})();
