/* ---------- moving previews: every filter, effect, transition and title style shown, not just named ----------
   A second renderer runs the real effect on a small sample (a frame of your own clip when one is
   on screen) and keeps a short loop of frames for each tile. */
const PV = {
  W: 132, H: 165, N: 14, r: null, frames: new Map(), queue: [], tiles: new Set(), timer: 0, step: 0, sampleKey: '', a: null, b: null, running: false,
  /* a picture with sky, ground and a person, so color and movement both read */
  scene(alt) {
    const c = document.createElement('canvas'); c.width = 264; c.height = 330;
    const g = c.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, 230);
    (alt ? ['#141a4a', '#7b3fa0', '#ff8a5c'] : ['#2f7fd6', '#8ec9f0', '#ffd7a0']).forEach((col, i) => sky.addColorStop(i / 2, col));
    g.fillStyle = sky; g.fillRect(0, 0, 264, 330);
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(alt ? 60 : 200, 80, 28, 0, 7); g.fill();
    g.fillStyle = alt ? '#2b2350' : '#3d6b73'; g.beginPath(); g.moveTo(0, 230); g.lineTo(80, 130); g.lineTo(150, 230); g.lineTo(215, 160); g.lineTo(264, 215); g.lineTo(264, 330); g.lineTo(0, 330); g.fill();
    g.fillStyle = alt ? '#182b2b' : '#2e8b57'; g.fillRect(0, 250, 264, 80);
    const x = alt ? 175 : 112;
    g.fillStyle = alt ? '#35c4c4' : '#e2483d'; g.beginPath(); g.roundRect ? g.roundRect(x - 40, 210, 80, 130, 28) : g.rect(x - 40, 210, 80, 130); g.fill();
    g.fillStyle = '#e8b48c'; g.beginPath(); g.arc(x, 180, 32, 0, 7); g.fill();
    g.fillStyle = '#3a2418'; g.beginPath(); g.arc(x, 170, 33, Math.PI, 0); g.fill();
    g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(14 + i * 44, 292, 22, 6);
    return c;
  },
  /* the current frame of the selected (or visible) clip */
  ownFrame() {
    if (!P) return null;
    const here = (c) => c && c.type === 'media' && isVisual(c) && MEDIA.get(c.assetId);
    const sel = clipById(UI.sel);
    const c = here(sel) ? sel : P.clips.find((x) => here(x) && Player.t >= x.start && Player.t < clipEnd(x)) || P.clips.find(here);
    if (!c) return null;
    const rt = MEDIA.get(c.assetId);
    let el = rt.img, w = el && el.naturalWidth, hh = el && el.naturalHeight;
    if (!el) {
      const it = Pool.items.find((x) => x.clipId === c.id && x.v.readyState >= 2 && x.v.videoWidth);
      if (!it) return null;
      el = it.v; w = el.videoWidth; hh = el.videoHeight;
    }
    const cv = document.createElement('canvas'); cv.width = 264; cv.height = 330;
    const k = Math.max(264 / w, 330 / hh), g = cv.getContext('2d');
    g.drawImage(el, (264 - w * k) / 2, (330 - hh * k) / 2, w * k, hh * k);
    const px = g.getImageData(0, 0, 264, 330).data;
    let light = 0; for (let i = 0; i < px.length; i += 4000) light += px[i] + px[i + 1] + px[i + 2];
    return light / (px.length / 4000) > 60 ? { canvas: cv, key: c.id } : null; // a black frame shows nothing
  },
  prepare() {
    const own = this.ownFrame(), key = own ? own.key : 'scene';
    if (key === this.sampleKey) return;
    this.sampleKey = key; this.frames.clear(); this.queue = [];
    this.a = own ? own.canvas : this.scene(false); this.b = this.scene(true);
  },
  /* renders one frame of a made-up one-clip project with the real engine */
  shot(spec, t) {
    if (!this.r) { this.r = new Renderer(document.createElement('canvas')); this.r.size(this.W, this.H); }
    const real = P;
    const clip = (id, over) => makeClip({ id, assetId: id, trackId: 'v1', start: 0, dur: 1.6, ...over });
    const fx = (type, p, id = 'pv') => { const f = makeFx(type); f.id = id; Object.assign(f.p, p); return f; };
    let clips = [clip('pa')];
    if (spec.look !== undefined) clips[0].fx = [fx('look', { preset: spec.look, amount: 1 })];
    const T = spec.tpl && TEMPLATES.find((q) => q.id === spec.tpl);
    if (T) {
      const dress = [fx('look', { preset: lookId(T.look), amount: 0.85 }, 'pl'), ...T.layer.map(([k, p, beat], i) => { const f = fx(k, p, 'p' + i); if (beat) f.beat = true; return f; })], tr = T.trans.find(Boolean) || ['flash', 0.2];
      const zoom = (d) => ({ scale: [{ t: 0, v: 1 + T.power * 0.35, e: 'easeOut' }, { t: d, v: 1, e: 'linear' }] });
      clips = [clip('pa', { dur: 0.8, fx: dress, kf: zoom(0.8) }), clip('pb', { start: 0.8, dur: 0.8, fx: dress, kf: zoom(0.8), trIn: { type: tr[0], d: Math.max(0.35, tr[1]) } })];
    }
    if (spec.stack) { const s = Presets.list.find((x) => x.id === spec.stack); if (s) { if (s.fx.every((f) => FX[f.type] && (FX[f.type].alpha || FX[f.type].cat === 'Layer styles'))) clips = [clip('pa', { opacity: 0.55 }), makeClip({ id: 'pt', type: 'text', trackId: 'v2', start: 0, dur: 1.6, text: Object.assign(textPreset('impact', 'Aa'), { size: 46, stroke: 0, shadow: 0, upper: false }), fx: clone(s.fx) })]; else { clips[0].fx = clone(s.fx); clips[0].kf = clone(s.kf || {}); } } }
    /* layer styles work on an outline, so they are shown on letters */
    else if (spec.fx && (FX[spec.fx].alpha || FX[spec.fx].cat === 'Layer styles')) { const T2 = textPreset('impact', 'Aa'); Object.assign(T2, { size: 46, stroke: 0, shadow: 0, color: '#ff7a3d', upper: false }); clips = [clip('pa', { opacity: 0.55 }), makeClip({ id: 'pt', type: 'text', trackId: 'v2', start: 0, dur: 1.6, text: T2, fx: [fx(spec.fx, {})] })]; }
    else if (spec.fx === 'echo') clips = [clip('pa', { opacity: 0.4 }), makeClip({ id: 'ps', type: 'shape', trackId: 'v2', start: 0, dur: 1.6, shape: { ...SHAPE_DEFAULT, kind: 'ellipse', w: 26, h: 26 }, fx: [fx('echo', {})], kf: { x: [{ t: 0, v: -0.35, e: 'easeInOut' }, { t: 0.8, v: 0.35, e: 'easeInOut' }, { t: 1.6, v: -0.35, e: 'linear' }] } })];
    else if (spec.fx === 'cornerpin') clips[0].fx = [fx('cornerpin', { x0: 0.12, y0: 0.18, x1: 0.9, y1: 0.05, x2: 0.82, y2: 0.92, x3: 0.05, y3: 0.76 })];
    else if (spec.fx) clips[0].fx = [fx(spec.fx, spec.fx === 'adjust' ? { saturation: 0.5, contrast: 0.3 } : spec.fx === 'mono' ? { contrast: 0.4 } : spec.fx === 'chmix' ? { rr: 0.2, rg: 0.9, gr: 0.6, gg: 0.3, bb: 1.1 } : {})];
    if (spec.shape) { clips = [clip('pa', { opacity: 0.35 }), makeClip({ id: 'ps', type: 'shape', trackId: 'v2', start: 0, dur: 1.6, scale: 1.25, shape: { ...SHAPE_DEFAULT, ...spec.shape }, ...(spec.anim ? { animIn: spec.anim, animDur: 0.8 } : { animIn: 'pop', animDur: 0.5 }) })]; if (spec.shape.kind === 'full') clips = [clips[1]]; }
    else if (spec.loop) Object.assign(clips[0], { animLoop: spec.loop, scale: 0.8 });
    else if (spec.anim) Object.assign(clips[0], spec.out ? { animOut: spec.anim, animDur: 0.9 } : { animIn: spec.anim, animDur: 0.9 });
    if (spec.trans) clips = [clip('pa', { dur: 0.8 }), clip('pb', { start: 0.8, dur: 0.8, trIn: { type: spec.trans, d: 0.8 } })];
    try {
      P = { id: 'preview', aspect: '4:5', fps: 30, ripple: true, tracks: [{ id: 'v2', kind: 'video' }, { id: 'v1', kind: 'video', main: true }], markers: [{ t: 0.1 }, { t: 0.8 }], clips,
        assets: { pa: { id: 'pa', kind: 'image', width: 264, height: 330 }, pb: { id: 'pb', kind: 'image', width: 264, height: 330 } } };
      if (spec.text) {
        const text = textPreset(spec.text, 'Aa Bb'); text.size = 25; text.y = 0;
        P.clips.push(makeClip({ id: 'pt', type: 'text', trackId: 'v2', start: 0, dur: 1.6, text, animIn: spec.out ? 'none' : spec.textAnim || 'none', animOut: spec.out ? spec.textAnim || 'none' : 'none', animLoop: spec.textLoop || 'none', animDur: 0.9 }));
      }
      if (T && T.title) { const text = Object.assign(textPreset(T.title[0], T.title[1]), T.title[3]); text.size = Math.min(text.size, 12); text.y = 0; P.clips.push(makeClip({ id: 'pt', type: 'text', trackId: 'v2', start: 0, dur: 1.6, text, animIn: T.title[2], animDur: 0.6 })); }
      if ((spec.textAnim || spec.textLoop) && !spec.text) {
        const text = textPreset('impact', 'Hello'); text.size = 25; text.y = 0;
        P.clips.push(makeClip({ id: 'pt', type: 'text', trackId: 'v2', start: 0, dur: 1.6, text, animIn: spec.out ? 'none' : spec.textAnim || 'none', animOut: spec.out ? spec.textAnim : 'none', animLoop: spec.textLoop || 'none', animDur: 0.9 }));
      }
      this.r.render(t, (c) => ({ key: 'pv:' + c.assetId + ':' + this.sampleKey, el: c.assetId === 'pb' ? this.b : this.a, dynamic: false, w: 264, h: 330 }));
    } finally { P = real; }
    return this.r.canvas;
  },
  /* effects that stand still are shown sweeping across the picture, so before and after are side by side */
  make(spec) {
    const still = spec.look !== undefined || (spec.fx && !FX[spec.fx].anim);
    const list = [];
    const before = still ? this.copy(this.shot({}, 0.5)) : null, after = still ? this.copy(this.shot(spec, 0.5)) : null;
    for (let i = 0; i < this.N; i++) {
      if (!still) { list.push(this.copy(this.shot(spec, spec.out ? 0.6 + (i / this.N) * 0.99 : (i / this.N) * 1.55))); continue; }
      const k = clamp(i / (this.N * 0.55), 0, 1), x = Math.round(this.W * k);
      const c = this.copy(before), g = c.getContext('2d');
      if (x > 0) g.drawImage(after, 0, 0, x, this.H, 0, 0, x, this.H);
      if (k > 0 && k < 1) { g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2, this.H); }
      list.push(c);
    }
    return list;
  },
  copy(src) { const c = document.createElement('canvas'); c.width = this.W; c.height = this.H; c.getContext('2d').drawImage(src, 0, 0); return c; },
  /* a button with a moving picture and the name under it */
  tile(label, spec, on, onclick) {
    const key = JSON.stringify(spec), view = h('canvas', { width: this.W, height: this.H, 'aria-hidden': 'true' });
    const el = h('button', { class: 'tile' + (on ? ' on' : ''), onclick }, view, h('span', null, label));
    this.tiles.add({ el, view, key, spec });
    this.wake();
    return el;
  },
  grid(tiles) { return h('div', { class: 'tiles' }, tiles); },
  wake() {
    if (!this.timer) this.timer = setInterval(() => this.animate(), 110);
    if (!this.running) { this.running = true; setTimeout(() => this.build(), 0); }
  },
  /* one tile at a time, so taps stay responsive while the rest fill in */
  build() {
    const next = [...this.tiles].find((t) => !this.frames.has(t.key) && this.visible(t));
    if (!next || Player.playing || Exporter.running) { this.running = false; return; }
    try { this.frames.set(next.key, this.make(next.spec)); this.paint(next); this.trim(); }
    catch (e) { this.frames.set(next.key, []); Loader.note('preview: ' + e.message); }
    setTimeout(() => this.build(), 8);
  },
  visible(t) {
    if (!t.el.isConnected) return false;
    const r = t.el.getBoundingClientRect();
    return r.width > 0 && r.bottom > -60 && r.top < innerHeight + 60;
  },
  LIMIT: 42,
  trim() {
    if (this.frames.size <= this.LIMIT) return;
    const shown = new Set([...this.tiles].filter((t) => this.visible(t)).map((t) => t.key));
    for (const k of this.frames.keys()) { if (this.frames.size <= this.LIMIT) break; if (!shown.has(k)) this.frames.delete(k); }
  },
  paint(t) { const list = this.frames.get(t.key); if (list && list.length) t.view.getContext('2d').drawImage(list[this.step % list.length], 0, 0); },
  animate() {
    this.step = (this.step + 1) % (this.N * 100);
    for (const t of this.tiles) { if (!t.el.isConnected) this.tiles.delete(t); else if (this.visible(t)) this.paint(t); }
    if (!this.tiles.size) { clearInterval(this.timer); this.timer = 0; }
    else if (!this.running && [...this.tiles].some((t) => !this.frames.has(t.key) && this.visible(t))) this.wake();
  }
};
/* the "nothing" choice at the start of a grid */
const noneTile = (on, onclick) => h('button', { class: 'tile none' + (on ? ' on' : ''), onclick }, h('i', { 'aria-hidden': 'true' }, '⊘'), h('span', null, 'None'));
