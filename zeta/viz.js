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
  const NB = 64, HSTEP = 0.1, OOZE = 0.15;                   // bass: 6.4 s of history, oozing out at 0.15 screen units a second
  // layer 2 (Steve 2026-12-26): the snare in a different dimension: a neutral horizontal line across the middle that
  // flares into a sharp, jagged oscilloscope trace on every snare hit (the laczi-snare lane), against the round rings
  // of the beat. Colour and decay are Steve's to change.
  const COLORS = {green: [0.3, 1.0, 0.45], white: [0.95, 0.95, 0.95], amber: [1.0, 0.7, 0.2], red: [1.0, 0.3, 0.3], cyan: [0.3, 0.95, 1.0], magenta: [1.0, 0.35, 0.9], violet: [0.55, 0.3, 1.0], yellow: [1.0, 0.9, 0.25]};
  let spaceObj = null, spaceObjs = [], three = null, root = null, renderer = null, mat = null, raf = 0, beats = [], snares = [], snareAng = [], per = 0.5, eff = {per: 0.5, decay: 1, sdecay: 0.125, sdecaySec: 0.125, lfoHz: 0}, bass = null, bassTone = null, highs = null, spec = null, specNow = new Array(24).fill(0), rainX = 11.5, rainW = 3, rainLvl = 0, beatsFor = "", au = null;
  const store = JSON.parse(localStorage.getItem("zetaViz") || "{}");
  const set = { decayB: store.decayB || 2, noise: store.noise || 0.3, lfoB: store.lfoB ?? 8,
                sdecayB: store.sdecayB || 0.25, scolor: store.scolor || "green", ssize: store.ssize || 1, sstyle: store.sstyle || "swirl", bcolor: store.bcolor || "violet", rcolor: store.rcolor || "yellow", bratio: store.bratio || 1, followB: store.followB || 0.5, rsens: store.rsens || 1, ropac: store.ropac ?? 0.5, rsize: store.rsize || 0.4, rmot: store.rmot ?? 0.3, scene: ["A", "B", "C"].includes(store.scene) ? store.scene : "A" };
  const save = () => localStorage.setItem("zetaViz", JSON.stringify(set));
  const here = (document.querySelector('script[src*="zeta.js"]') || {}).src || location.href;

  const FRAG = `
    precision highp float;
    uniform float uTime, uAspect, uDecay, uNoise, uLfoPh, uLfoOn;
    uniform float uAge[${MAXR}];
    uniform float uSnAge[${MAXS}], uSnSeed[${MAXS}], uSnAng[${MAXS}], uSnDecay;
    uniform vec3 uSnColor;
    uniform float uSnTone[${MAXS}], uSnMatch, uSnSize, uSnSwirl;
    uniform float uScope, uStars;
    uniform float uBass[${NB}], uBTone[${NB}], uBassTone, uHigh, uBPal;
    uniform float uSpec[24];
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
      vec3 base = vec3(0.04, 0.05, 0.09) + field * vec3(0.25, 0.4, 0.9);
      vec3 col = base + rings * vec3(0.55, 0.75, 1.0);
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
      for (int i = 0; i < ${MAXS}; i++) {
        float a = uSnAge[i]; if (a < 0.0) continue;
        {
          float ang = uSnAng[i], spd = 2.2;
          vec2 dir = vec2(cos(ang), sin(ang));
          float along = dot(p, dir), sp = p.x * dir.y - p.y * dir.x;
          float wid = (0.0025 + 0.002 * along) * uSnSize;
          float head = a * spd, tail = (0.12 + 0.25 * a * spd) * uSnSize;
          float on = step(0.0, along) * smoothstep(head - tail, head, along) * step(along, head + 0.004);
          if (on <= 0.0) continue;
          float brush = 1.0;
          if (uSnSwirl > 0.5) {
            // the swirl (Steve 2026-12-26: "instead of a uniform laser beam, like a laminar flow, more like a starry night
            // swirl that's moving"): the beam bends in slow curls that travel outward, and its body breaks into brush
            // strokes, a domain-warped noise in the beam's own frame, drifting with the beat clock
            float seed = uSnSeed[i];
            sp += wid * 2.5 * sin(along * 7.0 - uTime * 2.5 + seed) * smoothstep(0.0, 0.3, along);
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
      col += stars * uStars;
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
      float phi = atan(-p.y, abs(p.x));                         // 0 = horizontal, 1.57 = straight down, < 0 = above
      float lean = mix(0.35 + 0.65 * sin(max(phi, 0.0)), 0.55 + 0.45 * cos(max(phi, 0.0)), uBassTone);
      float below = smoothstep(0.015, -0.03, p.y);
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
        float bx2 = clamp(p.x / uAspect + 0.5, 0.0, 1.0) * 23.0, sv = 0.0;
        for (int b = 0; b < 24; b++) sv += uSpec[b] * max(0.0, 1.0 - abs(bx2 - float(b)));
        float on = step(hash(vec2(id, cell + 31.0 * fl)), 0.005 + 0.95 * sv);
        float len = 0.18 + 0.12 * hash(vec2(cell, id));
        rain += on * step(0.0, fy) * smoothstep(len, 0.0, fy) * exp(-pow(fx / 0.09, 2.0)) * (1.0 - 0.45 * fl);
      }
      col += uRColor * rain * (0.35 + 0.65 * uHigh) * 0.9;
      col += bcol * pow(bl, 1.6) * lean * below * tex * smoothstep(0.0, 0.05, r) * 1.1;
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
      highs = j.lanes.find(l => l.kind === "curve" && /^highs/i.test(l.label)) || null;
      bassTone = j.lanes.find(l => l.kind === "curve" && /^bass tone/i.test(l.label)) || null;
      if (bassTone) {
        const v = bassTone.values.filter(x => x > 0).sort((a, b) => a - b);
        bassTone.lo = v[Math.floor(v.length * 0.05)]; bassTone.hi = v[Math.floor(v.length * 0.95)];
      }
    } catch (_) { beats = []; snares = []; snareAng = []; bass = bassTone = highs = spec = null; }                              // no beats yet for this tape: the field alone
  }

  function panel() {
    const sel = "font:13px Segoe UI,sans-serif;background:#111c;color:#ddd;border:1px solid #666;border-radius:6px;padding:2px 4px;margin:0 10px 0 4px";
    const beatsTxt = v => ({0.0625: "1/16", 0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}[v] || v) + (v <= 1 ? " beat" : " beats");
    const opt = (vals, cur, fmt) => vals.map(v => `<option value="${v}"${v === cur ? " selected" : ""}>${fmt(v)}</option>`).join("");
    const div = document.createElement("div");
    div.style.cssText = "position:absolute;left:12px;bottom:12px;font:13px Segoe UI,sans-serif;color:#ccc;background:#0008;padding:6px 10px;border-radius:10px";
    div.innerHTML = `<select data-k="scene" style="${sel}">${[["A", "A: ripple"], ["B", "B: space"], ["C", "C: blizzard"]].map(([c, n]) => `<option value="${c}"${c === set.scene ? " selected" : ""}>${n}</option>`).join("")}</select>` +
      `decay <select data-k="decayB" style="${sel}">${opt([0.25, 0.5, 1, 2, 3, 4, 8], set.decayB, beatsTxt)}</select>` +
      `noise <select data-k="noise" style="${sel}">${opt([0, 0.1, 0.3, 0.6, 1, 2], set.noise, v => v)}</select>` +
      `LFO <select data-k="lfoB" style="${sel}">${opt([0, 1, 2, 4, 8, 16, 32], set.lfoB, v => v ? "every " + beatsTxt(v) : "off")}</select>` +
      `| snare <select data-k="sdecayB" style="${sel}">${opt([0.0625, 0.125, 0.25, 0.5, 1, 2], set.sdecayB, beatsTxt)}</select>` +
      `<select data-k="ssize" title="snare star size" style="${sel}">${opt([0.5, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32], set.ssize, v => "size " + v)}</select>` +
      `<select data-k="sstyle" style="${sel}">${["swirl", "laser"].map(c => `<option value="${c}"${c === set.sstyle ? " selected" : ""}>${c}</option>`).join("")}</select>` +
      `<select data-k="scolor" title="snare colour; bass = the bass's colour at the moment of the hit" style="${sel}">${[...Object.keys(COLORS), "bass"].map(c => `<option value="${c}"${c === set.scolor ? " selected" : ""}>${c}</option>`).join("")}</select>` +
      `| rain <select data-k="rcolor" style="${sel}">${Object.keys(COLORS).map(c => `<option value="${c}"${c === set.rcolor ? " selected" : ""}>${c}</option>`).join("")}</select>` +
      `<select data-k="rsens" title="rain sensitivity" style="${sel}">${opt([0.125, 0.25, 0.5, 1, 2], set.rsens, v => "sens " + ({0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}[v] || v))}</select>` +
      `<select data-k="followB" title="how fast the rain follows the music: its time constant in beats" style="${sel}">${opt([0.125, 0.25, 0.5, 1, 2, 4], set.followB, v => "follow " + beatsTxt(v))}</select>` +
      `| bass <select data-k="bratio" title="how fast the bass oozes out, against the beat rings: 1 = in sync" style="${sel}">${opt([0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4], set.bratio, v => v === 1 ? "= beat" : v + "x beat")}</select>` +
      `<select data-k="bcolor" style="${sel}">${[...Object.keys(COLORS), "rainbow", "blanket"].map(c => `<option value="${c}"${c === set.bcolor ? " selected" : ""}>${c}</option>`).join("")}</select>` +
      `| rosette <select data-k="ropac" title="the rosette's opacity" style="${sel}">${opt([0, 0.1, 0.25, 0.5, 0.75, 1], set.ropac, v => v ? Math.round(v * 100) + "%" : "off")}</select>` +
      `<select data-k="rsize" title="the rosette's size, a share of the screen height" style="${sel}">${opt([0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1], set.rsize, v => "size " + v)}</select>` +
      `<select data-k="rmot" title="the rosette's motion" style="${sel}">${opt([0, 0.15, 0.3, 0.6, 1], set.rmot, v => ({0: "still", 0.15: "drift", 0.3: "undulate", 0.6: "swirl", 1: "wild"})[v])}</select>` +
      `<span data-info style="color:#888"></span>`;
    div.querySelectorAll("select").forEach(s => {
      s.onchange = () => { set[s.dataset.k] = /color|scene|style/.test(s.dataset.k) ? s.value : +s.value; save(); s.blur(); };
      s.addEventListener("keydown", e => e.stopPropagation());
    });
    return div;
  }

  async function open(audio) {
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
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(innerWidth, innerHeight);
    const ros = document.createElement("canvas");
    ros.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none";
    root.append(renderer.domElement, ros, close, panel());
    let rosKey = "", rosT = 0;
    document.body.appendChild(root);
    const scene = new three.Scene(), cam = new three.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    mat = new three.ShaderMaterial({vertexShader: VERT, fragmentShader: FRAG, uniforms: {
      uTime: {value: 0}, uAspect: {value: innerWidth / innerHeight}, uDecay: {value: set.decayB * 0.5},
      uNoise: {value: set.noise}, uLfoPh: {value: 0}, uLfoOn: {value: 1}, uAge: {value: new Array(MAXR).fill(-1)},
      uSnAge: {value: new Array(MAXS).fill(-1)}, uSnSeed: {value: new Array(MAXS).fill(0)}, uSnAng: {value: new Array(MAXS).fill(Math.PI / 2)}, uSnDecay: {value: set.sdecayB * 0.5},
      uSnColor: {value: new three.Vector3(...(COLORS[set.scolor] || COLORS.green))}, uScope: {value: 0}, uStars: {value: 1}, uSnTone: {value: new Array(MAXS).fill(0.5)}, uSnMatch: {value: 0}, uSnSize: {value: 1}, uSnSwirl: {value: 1},
      uBass: {value: new Array(NB).fill(0)}, uBassTone: {value: 0.5}, uHigh: {value: 0}, uSpec: {value: new Array(24).fill(0)}, uBTone: {value: new Array(NB).fill(0.5)}, uBPal: {value: 0}, uRColor: {value: new three.Vector3(...COLORS[set.rcolor] || COLORS.yellow)}, uBColor: {value: new three.Vector3(...COLORS[set.bcolor] || COLORS.violet)}}});
    scene.add(new three.Mesh(new three.PlaneGeometry(2, 2), mat));
    const space = spaceObj = buildSpace("wave"), blizzard = buildSpace("blizzard");
    let clk = 0, lastFrame = performance.now();
    const info = root.querySelector("[data-info]");
    info.textContent = beats.length ? `${beats.length} beats` + (snares.length ? `, ${snares.length} snare hits` : "") + (bass ? ", bass" : "") + (highs ? ", highs" : "") : "no beats for this tape yet";
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const rk = [set.ropac, set.rsize, innerWidth, innerHeight].join();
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
      // the ages of the most recent beats (in half beats since each one), newest first; -1 = empty slot
      const ages = new Array(MAXR).fill(-1);
      let k = 0;
      for (let i = beats.length - 1; i >= 0 && k < MAXR; i--) {
        const a = U(now - beats[i]);
        if (a < 0) continue;
        if (a > eff.decay * 5) break;
        ages[k++] = a;
      }
      u.uAge.value = ages;
      const sa = new Array(MAXS).fill(-1), ss = new Array(MAXS).fill(0), sg = new Array(MAXS).fill(Math.PI / 2), sh = new Array(MAXS).fill(-1);
      k = 0;
      for (let i = snares.length - 1; i >= 0 && k < MAXS; i--) {
        const a = U(now - snares[i]);
        if (a < 0) continue;
        if (a > eff.sdecay * 6) break;
        sa[k] = a; ss[k] = (i * 7.31) % 97; sg[k] = snareAng[i] ?? Math.PI / 2; sh[k] = snares[i]; k++;               // each hit its own jagged shape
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
      u.uBass.value = Array.from({length: NB}, (_, k) => bass ? at(bass, now - k * hs) : 0);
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
      if (spec) {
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
      u.uRColor.value.set(...COLORS[set.rcolor] || COLORS.yellow);
      u.uBColor.value.set(...COLORS[set.bcolor] || COLORS.violet);
      if (set.scene === "B") { space.step(now, ages); renderer.render(space.scene, space.cam); }
      else if (set.scene === "C") { blizzard.step(now, ages); renderer.render(blizzard.scene, blizzard.cam); }
      else renderer.render(scene, cam);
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
  // 2D canvas over the Viz. Moving by default (Steve 2026-12-26: "slowly moving, undulating"): as on the rosette page's
  // Motion slider, the hole breathes, the loops swirl (a phase shift, so the line always closes) and the figure turns,
  // all on the beat clock; "still" draws it once
  function sizeRosette(cv) {
    const px = Math.round(set.rsize * Math.min(innerWidth, innerHeight)), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.style.width = cv.style.height = px + "px"; cv.style.opacity = set.ropac;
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
    g.clearRect(0, 0, size, size); g.strokeStyle = "#e8e2cf"; g.lineWidth = Math.max(1, 5 * size / 450); g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = 2 * Math.PI * laps * i / steps;
      const x = cc * Math.cos(t) + dd * Math.cos(k * t + phi), y = cc * Math.sin(t) - dd * Math.sin(k * t + phi);
      const X = size / 2 + x * Math.cos(rot) - y * Math.sin(rot), Y = size / 2 + x * Math.sin(rot) + y * Math.cos(rot);
      i ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    g.stroke();
  }
  function onResize() { if (!renderer) return; renderer.setSize(innerWidth, innerHeight); mat.uniforms.uAspect.value = innerWidth / innerHeight;
    for (const o of spaceObjs) { o.cam.aspect = innerWidth / innerHeight; o.cam.updateProjectionMatrix(); } }
  function onKey(e) { if (e.key === "Escape") { e.preventDefault(); shut(); } }
  function shut() {
    cancelAnimationFrame(raf); removeEventListener("resize", onResize); removeEventListener("keydown", onKey, true);
    if (renderer) { renderer.dispose(); renderer = null; }
    if (root) { root.remove(); root = null; }
  }
  return {open, shut, isOpen: () => !!root};
})();
