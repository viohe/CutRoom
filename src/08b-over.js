/* ---------- drawn over the picture: the selected layer's box and handles, guides, masks, paths ----------
   Positions here are in screen points on the stage. */
const Over = {
  cv: null, hot: null, pen: null, spot: -1, snap: null, drawn: false,
  guides: { box: true, thirds: false, grid: false, center: false, safe: false, social: false },
  zoom: { k: 1, x: 0, y: 0 },
  init() {
    this.cv = h('canvas', { id: 'over', 'aria-hidden': 'true' });
    $('view').after(this.cv);
    $('stage').append(h('button', { id: 'zoomReset', hidden: true, onclick: () => this.setZoom(1, 0, 0) }, 'Fit'));
    try { Object.assign(this.guides, JSON.parse(localStorage.getItem('cr.guides'))); } catch (e) { /* defaults */ }
    new ResizeObserver(() => this.draw()).observe($('stage'));
  },
  keep() { try { localStorage.setItem('cr.guides', JSON.stringify(this.guides)); } catch (e) { /* optional */ } },
  /* where the picture sits on the stage */
  frame() {
    const v = $('view'), s = $('stage'), W = s.clientWidth, H = s.clientHeight, k = Math.min(W / v.width, H / v.height) * this.zoom.k;
    return { W, H, x: W / 2 + this.zoom.x - (v.width * k) / 2, y: H / 2 + this.zoom.y - (v.height * k) / 2, w: v.width * k, h: v.height * k };
  },
  setZoom(k, x, y) {
    k = clamp(k, 1, 8);
    const s = $('stage'), mx = ((k - 1) * s.clientWidth) / 2 + 40, my = ((k - 1) * s.clientHeight) / 2 + 40;
    this.zoom = k <= 1.02 ? { k: 1, x: 0, y: 0 } : { k, x: clamp(x, -mx, mx), y: clamp(y, -my, my) };
    const z = this.zoom; $('view').style.transform = z.k === 1 ? '' : `translate(${z.x}px,${z.y}px) scale(${z.k})`;
    $('zoomReset').hidden = z.k === 1; $('zoomReset').textContent = `${Math.round(z.k * 100)}%  Fit`;
    this.draw();
  },
  /* a place on a layer (fractions) to the stage, and back */
  place(c, f = this.frame(), t = Player.t) { const m = Space.project(c, t), [W, H] = Space.frame(); return [m[0] * f.w / W + f.x * m[6], m[1] * f.w / W + f.x * m[7], m[2] * f.w / W + f.x * m[8], m[3] * f.h / H + f.y * m[6], m[4] * f.h / H + f.y * m[7], m[5] * f.h / H + f.y * m[8], m[6], m[7], m[8]]; },
  sel() { const c = clipById(UI.sel); return c && isVisual(c) && c.type !== 'adjust' && !c.lock && !c.hidden && Player.t >= c.start - 0.001 && Player.t < clipEnd(c) + 0.001 ? c : null; },
  lt: (c) => clamp(Player.t - c.start, 0, c.dur),
  mask() { const c = this.sel(); return UI.panel === 'masks' && c && (c.masks || []).find((m) => m.id === Masks.sel) || null; },

  handles(c) {
    const m = this.place(c), b = Space.box(c, this.lt(c)).slice(), at = (u, v) => M3.at(m, u, v), mu = (b[0] + b[2]) / 2, mv = (b[1] + b[3]) / 2, f = this.frame();
    /* a tiny layer still gets a box a finger can work with */
    { const nw = at(b[0], b[1]), ne = at(b[2], b[1]), sw = at(b[0], b[3]), wd = Math.hypot(ne[0] - nw[0], ne[1] - nw[1]), hg = Math.hypot(sw[0] - nw[0], sw[1] - nw[1]), least = 66;
      if (wd > 1 && wd < least) { const k = ((least / wd - 1) * (b[2] - b[0])) / 2; b[0] -= k; b[2] += k; } if (hg > 1 && hg < least) { const k = ((least / hg - 1) * (b[3] - b[1])) / 2; b[1] -= k; b[3] += k; } }
    const corner = { nw: at(b[0], b[1]), ne: at(b[2], b[1]), se: at(b[2], b[3]), sw: at(b[0], b[3]) }, side = { n: at(mu, b[1]), e: at(b[2], mv), s: at(mu, b[3]), w: at(b[0], mv) };
    const [W, H] = Space.frame(), pv = Space.pivot(c, this.lt(c)), sz = Space.size(c), mid = at(pv[0] / sz[0] + 0.5, pv[1] / sz[1] + 0.5), c0 = at(mu, mv);
    const up = [side.n[0] - c0[0], side.n[1] - c0[1]], L = Math.hypot(...up) || 1, inside = (p) => [clamp(p[0], 11, f.W - 11), clamp(p[1], 11, f.H - 11)];
    const turn = inside([side.n[0] + (up[0] / L) * 30, side.n[1] + (up[1] / L) * 30]);
    const wide = Math.hypot(corner.ne[0] - corner.nw[0], corner.ne[1] - corner.nw[1]), tall = Math.hypot(corner.sw[0] - corner.nw[0], corner.sw[1] - corner.nw[1]);
    return { corner, side, turn, mid, c0, wide, tall, inside };
  },
  /* an effect that sits somewhere in the frame: pairs of [across, down] controls that can be dragged on the picture */
  points(f) { const has = new Set((FX[f.type] || { params: [] }).params.map((p) => p[0])); return [['x', 'y'], ['x0', 'y0'], ['x1', 'y1'], ['x2', 'y2'], ['x3', 'y3']].filter(([a, b]) => has.has(a) && has.has(b)); },
  fxOpen() { const c = clipById(UI.sel), f = UI.panel === 'fx' && c && !Player.playing && Player.t >= c.start - 0.001 && Player.t < clipEnd(c) + 0.001 && c.fx.find((x) => x.id === UI.fxSel && x.on); return f && this.points(f).length ? { c, f, list: this.points(f) } : null; },
  fxSpots(o) { const f = this.frame(), lt = this.lt(o.c); return o.list.map(([a, b]) => [f.x + valAt(o.c, `fx.${o.f.id}.${a}`, lt) * f.w, f.y + valAt(o.c, `fx.${o.f.id}.${b}`, lt) * f.h]); },
  paintFx(g, o) {
    const s = this.fxSpots(o);
    if (s.length > 1) { g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3.5; g.beginPath(); s.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (s.length > 2) g.closePath(); g.stroke(); g.strokeStyle = '#50c8ff'; g.lineWidth = 1.6; g.stroke(); }
    for (const p of s) { const [x, y] = [clamp(p[0], 12, $('stage').clientWidth - 12), clamp(p[1], 12, $('stage').clientHeight - 12)]; g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#50c8ff'; g.stroke(); g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fillStyle = '#fff'; g.fill(); }
  },
  /* ----- drawing ----- */
  draw() {
    const cv = this.cv; if (!cv || !P) return;
    const s = $('stage'), dpr = Math.min(3, window.devicePixelRatio || 1), w = s.clientWidth, hh = s.clientHeight;
    if (!w || !hh) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(hh * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, hh);
    const f = this.frame(), G = this.guides;
    const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    const both = (fn) => { g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2.5; fn(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; fn(); };
    if (G.grid) { g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1; const n = 12, st = Math.min(f.w, f.h) / n; for (let x = f.x + (f.w / 2 % st); x < f.x + f.w; x += st) line(x, f.y, x, f.y + f.h); for (let y = f.y + (f.h / 2 % st); y < f.y + f.h; y += st) line(f.x, y, f.x + f.w, y); }
    if (G.thirds) both(() => { for (const k of [1 / 3, 2 / 3]) { line(f.x + f.w * k, f.y, f.x + f.w * k, f.y + f.h); line(f.x, f.y + f.h * k, f.x + f.w, f.y + f.h * k); } });
    if (G.center) both(() => { line(f.x + f.w / 2, f.y, f.x + f.w / 2, f.y + f.h); line(f.x, f.y + f.h / 2, f.x + f.w, f.y + f.h / 2); });
    if (G.safe) both(() => { for (const k of [0.05, 0.1]) g.strokeRect(f.x + f.w * k, f.y + f.h * k, f.w * (1 - 2 * k), f.h * (1 - 2 * k)); });
    /* where TikTok, Reels and Shorts put their own buttons and captions */
    if (G.social) { g.fillStyle = 'rgba(255,70,70,.24)'; g.fillRect(f.x, f.y, f.w, f.h * 0.09); g.fillRect(f.x, f.y + f.h * 0.79, f.w, f.h * 0.21); g.fillRect(f.x + f.w * 0.84, f.y + f.h * 0.36, f.w * 0.16, f.h * 0.43); }
    if (this.snap) { g.strokeStyle = '#ff4fa3'; g.lineWidth = 1.5; if (this.snap.x) line(f.x + f.w / 2, f.y, f.x + f.w / 2, f.y + f.h); if (this.snap.y) line(f.x, f.y + f.h / 2, f.x + f.w, f.y + f.h / 2); }
    if (Player.playing || !$('home').hidden) return;
    if (typeof Track !== 'undefined' && Track.paint(g, f)) return;
    const c = this.sel(), dots = this.fxOpen();
    if (this.pen) return this.paintPen(g);
    if (dots) return this.paintFx(g, dots);
    if (!c || Player.bypass) return;
    const m = this.mask();
    if (m) return this.paintMask(g, c, m);
    if (c.type === 'shape' && c.shape.kind === 'pen' && UI.panel === 'shape') return this.paintPoints(g, this.shapePts(c), c.shape.closed !== false);
    if (!G.box) return;
    this.paintPath(g, c, f);
    const q = this.handles(c), k = Object.values(q.corner);
    if (k.some((p) => !Number.isFinite(p[0]) || p[2] <= 0)) return;
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 3.5; g.beginPath(); k.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke();
    g.strokeStyle = '#ffb02e'; g.lineWidth = 1.5; g.stroke();
    const knob = (p, r, fill = '#fff') => { const [x, y] = q.inside(p); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); g.beginPath(); g.arc(x, y, r - 1.5, 0, TAU); g.fillStyle = fill; g.fill(); };
    if (c.type === 'null' || c.type === 'camera') { knob(q.c0, 8, c.type === 'camera' ? '#50c8ff' : '#ffb02e'); return; }
    for (const p of k) knob(p, 8);
    if (q.wide > 90) { knob(q.side.n, 6, '#ffd48a'); knob(q.side.s, 6, '#ffd48a'); }
    if (q.tall > 90) { knob(q.side.e, 6, '#ffd48a'); knob(q.side.w, 6, '#ffd48a'); }
    g.strokeStyle = '#ffb02e'; g.lineWidth = 1.5; const n = q.inside(q.side.n); line(n[0], n[1], q.turn[0], q.turn[1]); knob(q.turn, 9, '#ffb02e');
    if (UI.panel === 'transform') { const [x, y] = q.mid; g.strokeStyle = '#000'; g.lineWidth = 3.5; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.stroke(); line(x - 13, y, x + 13, y); line(x, y - 13, x, y + 13); g.strokeStyle = '#50c8ff'; g.lineWidth = 1.7; g.beginPath(); g.arc(x, y, 7, 0, TAU); g.stroke(); line(x - 13, y, x + 13, y); line(x, y - 13, x, y + 13); }
  },
  /* the trail an animated position leaves */
  paintPath(g, c, f) {
    const keys = [...(c.kf.x || []), ...(c.kf.y || [])].map((k) => k.t); if (new Set(keys.map((t) => t.toFixed(2))).size < 2) return;
    const [W, H] = Space.frame(), a = Math.max(0, Math.min(...keys)), b = Math.min(c.dur, Math.max(...keys)), at = (lt) => { const p = Space.pivot(c, lt), s = Space.size(c), m = this.place(c, f, c.start + lt); return M3.at(m, p[0] / s[0] + 0.5, p[1] / s[1] + 0.5); };
    g.fillStyle = 'rgba(255,255,255,.85)'; const n = Math.min(90, Math.max(12, Math.round((b - a) * P.fps)));
    for (let i = 0; i <= n; i++) { const p = at(a + ((b - a) * i) / n); g.beginPath(); g.arc(p[0], p[1], 1.4, 0, TAU); g.fill(); }
    for (const t of new Set(keys)) if (t >= -0.01 && t <= c.dur + 0.01) { const p = at(t); g.save(); g.translate(p[0], p[1]); g.rotate(Math.PI / 4); g.fillStyle = '#ffb02e'; g.strokeStyle = '#000'; g.lineWidth = 1; g.fillRect(-4.5, -4.5, 9, 9); g.strokeRect(-4.5, -4.5, 9, 9); g.restore(); }
  },
  maskWide(c) { const s = Space.size(c); return s[0] / s[1]; },
  /* outline points on the stage: [x, y, in x, in y, out x, out y] for each */
  maskPts(c, m) { const now = masksNow({ ...c, masks: [{ ...m, on: true }] }, this.lt(c))[0], flat = maskPoints(now, this.maskWide(c)), M = this.place(c), o = []; for (let i = 0; i < flat.length; i += 2) { const p = M3.at(M, flat[i], flat[i + 1]); o.push(p[0], p[1]); } return o; },
  shapePts(c) { const [W, H] = Space.frame(), u = Math.min(W, H) / 100, S = shapeNow(c, this.lt(c)), M = this.place(c), o = []; for (let i = 0; i < (S.pts || []).length; i += 2) { const p = M3.at(M, 0.5 + (S.pts[i] * u) / W, 0.5 + (S.pts[i + 1] * u) / H); o.push(p[0], p[1]); } return o; },
  paintMask(g, c, m) { this.paintPoints(g, this.maskPts(c, m), true); },
  paintPoints(g, pts, closed) {
    if (!pts.length) return;
    for (const [col, w] of [['rgba(0,0,0,.5)', 4], ['#ffb02e', 2]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); tracePath(g, pts, closed); g.stroke(); }
    const n = pts.length / 6, dot = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#000'; g.fill(); g.beginPath(); g.arc(x, y, r - 1.5, 0, TAU); g.fillStyle = fill; g.fill(); };
    if (this.spot >= 0 && this.spot < n) { const i = this.spot * 6; g.strokeStyle = '#50c8ff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(pts[i + 2], pts[i + 3]); g.lineTo(pts[i], pts[i + 1]); g.lineTo(pts[i + 4], pts[i + 5]); g.stroke(); dot(pts[i + 2], pts[i + 3], 6, '#50c8ff'); dot(pts[i + 4], pts[i + 5], 6, '#50c8ff'); }
    for (let i = 0; i < n; i++) dot(pts[i * 6], pts[i * 6 + 1], i === this.spot ? 9 : 7, i === this.spot ? '#ffb02e' : '#fff');
  },
  paintPen(g) {
    const p = this.pen.screen(); this.paintPoints(g, p, false);
    if (this.pen.trail) { g.strokeStyle = '#ffb02e'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); this.pen.trail.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke(); }
  },

  /* ----- fingers ----- */
  spotAt(e) { const r = $('stage').getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; },
  /* first look at a touch on the picture; true when it was meant for something drawn here */
  down(e) {
    const p = this.spotAt(e), near = (q, d = 24) => Math.hypot(p[0] - q[0], p[1] - q[1]) < d;
    if (Player.playing) return false;
    if (typeof Track !== 'undefined' && Track.down(e, p)) return true;
    if (this.pen) return this.penDown(e, p);
    const dots = this.fxOpen();
    if (dots) {
      const s = this.fxSpots(dots), W = $('stage').clientWidth, H = $('stage').clientHeight; let i = -1, d = 34; s.forEach((q, j) => { const k = Math.hypot(p[0] - clamp(q[0], 12, W - 12), p[1] - clamp(q[1], 12, H - 12)); if (k < d) { d = k; i = j; } });
      if (i < 0) return false;
      const [a, b] = dots.list[i], lt = this.lt(dots.c), f = this.frame(), at = [s[i][0] - p[0], s[i][1] - p[1]], range = (k) => FX[dots.f.type].params.find((q) => q[0] === k);
      this.drag(e, (v) => { for (const [k, u] of [[a, (v[0] + at[0] - f.x) / f.w], [b, (v[1] + at[1] - f.y) / f.h]]) setVal(dots.c, `fx.${dots.f.id}.${k}`, lt, clamp(u, range(k)[2], range(k)[3])); });
      return true;
    }
    const c = this.sel(); if (!c) return false;
    const m = this.mask();
    if (m) return this.pointsDown(e, p, c, m);
    if (c.type === 'shape' && c.shape.kind === 'pen' && UI.panel === 'shape') return this.pointsDown(e, p, c, null);
    if (!this.guides.box || c.type === 'null' || c.type === 'camera') return false;
    const q = this.handles(c), lt = this.lt(c), go = (fn) => { this.drag(e, fn); return true; };
    if (UI.panel === 'transform' && near(q.mid, 20)) {
      const s = Space.size(c), b = Space.box(c, lt), M = this.place(c), a0 = [valAt(c, 'ax', lt), valAt(c, 'ay', lt)], x0 = [valAt(c, 'x', lt), valAt(c, 'y', lt)], [W, H] = Space.frame(), f = this.frame(), c1 = M3.at(M, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
      return go((v) => {
        const uv = M3.inv(M); if (!uv) return; const u = M3.at(uv, v[0], v[1]);
        setVal(c, 'ax', lt, a0[0] * 0 + (u[0] - (b[0] + b[2]) / 2) / (b[2] - b[0])); setVal(c, 'ay', lt, (u[1] - (b[1] + b[3]) / 2) / (b[3] - b[1]));
        /* moving the anchor must not move the picture */
        setVal(c, 'x', lt, x0[0]); setVal(c, 'y', lt, x0[1]); const c2 = M3.at(this.place(c), (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
        setVal(c, 'x', lt, x0[0] + (c1[0] - c2[0]) / f.w); setVal(c, 'y', lt, x0[1] + (c1[1] - c2[1]) / f.h);
      });
    }
    if (near(q.turn, 26)) {
      const a0 = Math.atan2(p[1] - q.mid[1], p[0] - q.mid[0]), r0 = valAt(c, 'rot', lt);
      return go((v) => { let r = r0 + ((Math.atan2(v[1] - q.mid[1], v[0] - q.mid[0]) - a0) * 180) / Math.PI; r = ((((r + 180) % 360) + 360) % 360) - 180; for (const s of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) if (Math.abs(r - s) < 3) r = s; setVal(c, 'rot', lt, r); $('tc').replaceChildren(Math.round(r) + '°', h('span', null, ' turn')); });
    }
    for (const [k, v0] of Object.entries(q.corner)) if (near(q.inside(v0))) {
      const d0 = Math.max(8, Math.hypot(p[0] - q.mid[0], p[1] - q.mid[1])), s0 = valAt(c, 'scale', lt);
      return go((v) => { const s = clamp((s0 * Math.hypot(v[0] - q.mid[0], v[1] - q.mid[1])) / d0, 0.02, 12); setVal(c, 'scale', lt, s); $('tc').replaceChildren(Math.round(s * 100) + '%', h('span', null, ' size')); });
    }
    for (const [k, v0] of Object.entries(q.side)) if (((k === 'n' || k === 's') ? q.wide : q.tall) > 90 && near(q.inside(v0), 20)) {
      const ax = k === 'e' || k === 'w' ? 'sx' : 'sy', dir = [v0[0] - q.mid[0], v0[1] - q.mid[1]], L = Math.hypot(...dir) || 1, on = (v) => ((v[0] - q.mid[0]) * dir[0] + (v[1] - q.mid[1]) * dir[1]) / L, d0 = Math.max(8, on(p)), s0 = valAt(c, ax, lt);
      return go((v) => { const s = clamp((s0 * on(v)) / d0, 0.02, 10); setVal(c, ax, lt, Math.abs(s - 1) < 0.02 ? 1 : s); $('tc').replaceChildren(Math.round(s * 100) + '%', h('span', null, ax === 'sx' ? ' width' : ' height')); });
    }
    return false;
  },
  /* follow one finger; everything it changes is one undo step */
  drag(e, move, done) {
    const x0 = e.clientX, y0 = e.clientY; let moved = false;
    this.hot = e.pointerId; UI.gesture = 'over';
    UI.drag(e.pointerId, (ev) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
      if (!moved) { moved = true; liveStart(); }
      move(this.spotAt(ev), ev); Player.dirty = true;
    }, (ev) => {
      this.hot = null; UI.gesture = null; this.snap = null;
      if (moved) { liveEnd(); saveSoon(); }
      if (done) done(moved, ev);
      UI.refresh();
    });
  },
  /* the points of a mask or a drawn shape */
  pointsDown(e, p, c, m) {
    const lt = this.lt(c), pts = m ? this.maskPts(c, m) : this.shapePts(c), n = pts.length / 6, path = m ? `mask.${m.id}.pts` : 'shape.pts';
    const M = this.place(c), inv = M3.inv(M); if (!inv) return false;
    const [W, H] = Space.frame(), unit = Math.min(W, H) / 100, wide = this.maskWide(c), now = m ? masksNow({ ...c, masks: [{ ...m, on: true }] }, lt)[0] : null;
    /* a place on the stage in the outline's own units */
    const raw = () => valAt(c, path, lt).slice();
    let cx = 0, cy = 0; if (m) { const q = raw(), k = q.length / 6; for (let i = 0; i < k; i++) { cx += q[i * 6] / k; cy += q[i * 6 + 1] / k; } }
    const own = (v) => {
      const u = M3.at(inv, v[0], v[1]);
      if (!m) return [((u[0] - 0.5) * W) / unit, ((u[1] - 0.5) * H) / unit];
      const a = (-now.rot * Math.PI) / 180, x = (u[0] - cx - now.x) * wide, y = u[1] - cy - now.y; return [cx + ((x * Math.cos(a) - y * Math.sin(a)) / now.scale) / wide, cy + (x * Math.sin(a) + y * Math.cos(a)) / now.scale];
    };
    const near = (i, j, d = 22) => Math.hypot(p[0] - pts[i * 6 + j], p[1] - pts[i * 6 + j + 1]) < d;
    const back = () => { UI.renderPanel(); };
    if (this.spot >= 0 && this.spot < n) for (const j of [2, 4]) if (near(this.spot, j) && Math.hypot(pts[this.spot * 6 + j] - pts[this.spot * 6], pts[this.spot * 6 + j + 1] - pts[this.spot * 6 + 1]) > 6) {
      const i = this.spot * 6, s0 = raw(), both = Math.abs((s0[i + 2] - s0[i]) * (s0[i + 5] - s0[i + 1]) - (s0[i + 3] - s0[i + 1]) * (s0[i + 4] - s0[i])) < 1e-3 * (m ? 0.05 : 50);
      this.drag(e, (v) => { const q = s0.slice(), u = own(v); q[i + j] = u[0]; q[i + j + 1] = u[1]; if (both) { const o = 6 - j, L = Math.hypot(s0[i + o] - s0[i], s0[i + o + 1] - s0[i + 1]), D = Math.hypot(u[0] - q[i], u[1] - q[i + 1]) || 1; q[i + o] = q[i] - ((u[0] - q[i]) / D) * L; q[i + o + 1] = q[i + 1] - ((u[1] - q[i + 1]) / D) * L; } setVal(c, path, lt, q); }, back);
      return true;
    }
    for (let i = 0; i < n; i++) if (near(i, 0, 24)) {
      const s0 = raw(), k = i * 6; this.spot = i; this.draw();
      this.drag(e, (v) => { const q = s0.slice(), u = own(v), dx = u[0] - s0[k], dy = u[1] - s0[k + 1]; for (const j of [0, 2, 4]) { q[k + j] += dx; q[k + j + 1] += dy; } setVal(c, path, lt, q); }, back);
      return true;
    }
    /* on the line: a new point right there */
    const line = walkPath(pts, true).out; let best = [1e9, 0]; const per = []; let seen = 0;
    for (let i = 1; i < line.length; i++) { const A = line[i - 1], B = line[i], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, u = clamp(((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / (L * L), 0, 1), d = Math.hypot(p[0] - A[0] - (B[0] - A[0]) * u, p[1] - A[1] - (B[1] - A[1]) * u); if (d < best[0]) best = [d, i - 1 + u]; }
    if (best[0] < 14 && n >= 2) {
      let k = 0, at = best[1]; for (let i = 0; i < n; i++) { const a = i * 6, b = ((i + 1) % n) * 6, bent = pts[a] !== pts[a + 4] || pts[a + 1] !== pts[a + 5] || pts[b] !== pts[b + 2] || pts[b + 1] !== pts[b + 3], N = bent ? 24 : 1; if (at <= N) { k = i; at /= N; break; } at -= N; }
      this.drag(e, () => {}, (moved) => { if (moved) return; edit(() => { const cut = (q) => cutPath(q, k, clamp(at, 0.02, 0.98)); if (c.kf[path] && c.kf[path].length) c.kf[path].forEach((f) => { f.v = cut(f.v); }); setBase(c, path, cut(baseVal(c, path))); }); this.spot = k + 1; back(); });
      return true;
    }
    if (m && insidePath(line, p)) { const x0 = valAt(c, `mask.${m.id}.x`, lt), y0 = valAt(c, `mask.${m.id}.y`, lt), u0 = M3.at(inv, p[0], p[1]); this.drag(e, (v) => { const u = M3.at(inv, v[0], v[1]); setVal(c, `mask.${m.id}.x`, lt, x0 + u[0] - u0[0]); setVal(c, `mask.${m.id}.y`, lt, y0 + u[1] - u0[1]); }, back); return true; }
    if (this.spot >= 0) { this.spot = -1; this.draw(); back(); return true; }
    return !!m;
  },
  /* ----- the pen: tap for corners, drag for curves, or draw the whole outline with a finger ----- */
  startPen(kind, free, done) {
    const c = clipById(UI.sel); this.spot = -1;
    this.pen = { kind, free, pts: [], trail: null, done, screen: () => this.pen.pts.flat() };
    UI.toast(free ? 'Draw around it with your finger' : 'Tap to add points. Drag as you tap to curve. Tap the first point to close.'); this.draw(); UI.renderPanel();
    return c;
  },
  penDown(e, p) {
    const pen = this.pen;
    if (pen.free) { pen.trail = [p]; this.drag(e, (v) => { pen.trail.push(v); this.draw(); }, () => { const pts = smoothTrail(pen.trail); pen.trail = null; if (pts.length >= 18) this.penClose(pts); else { UI.toast('Draw all the way around it'); this.draw(); } }); return true; }
    if (pen.pts.length > 2 && Math.hypot(p[0] - pen.pts[0][0], p[1] - pen.pts[0][1]) < 24) { this.drag(e, () => {}, () => this.penClose(pen.pts.flat())); return true; }
    const q = [p[0], p[1], p[0], p[1], p[0], p[1]]; pen.pts.push(q); this.spot = pen.pts.length - 1; this.draw();
    this.drag(e, (v) => { q[4] = v[0]; q[5] = v[1]; q[2] = 2 * p[0] - v[0]; q[3] = 2 * p[1] - v[1]; this.draw(); }, () => { this.draw(); UI.renderPanel(); });
    return true;
  },
  penClose(pts) { const pen = this.pen; this.pen = null; this.spot = -1; pen.done(pts); this.draw(); },
  penStop() { this.pen = null; this.spot = -1; this.draw(); }
};
/* add a point part-way along one piece of an outline without changing its look */
function cutPath(pts, i, u) {
  const n = pts.length / 6, a = i * 6, b = ((i + 1) % n) * 6, L = (p, q) => [lerp(p[0], q[0], u), lerp(p[1], q[1], u)], P0 = [pts[a], pts[a + 1]], P1 = [pts[a + 4], pts[a + 5]], P2 = [pts[b + 2], pts[b + 3]], P3 = [pts[b], pts[b + 1]];
  const A = L(P0, P1), B = L(P1, P2), C = L(P2, P3), D = L(A, B), E = L(B, C), F = L(D, E), o = pts.slice();
  o[a + 4] = A[0]; o[a + 5] = A[1]; o[b + 2] = C[0]; o[b + 3] = C[1]; o.splice(a + 6, 0, F[0], F[1], D[0], D[1], E[0], E[1]); return o;
}
function insidePath(line, p) { let on = false; for (let i = 0, j = line.length - 1; i < line.length; j = i++) if (line[i][1] > p[1] !== line[j][1] > p[1] && p[0] < ((line[j][0] - line[i][0]) * (p[1] - line[i][1])) / (line[j][1] - line[i][1]) + line[i][0]) on = !on; return on; }
/* a finger's trail becomes a closed outline with few, smooth points */
function smoothTrail(trail) {
  if (trail.length < 6) return [];
  const thin = (pts, tol) => { if (pts.length < 3) return pts; const [a, b] = [pts[0], pts[pts.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let far = 0, at = 0; for (let i = 1; i < pts.length - 1; i++) { const d = L < 1 ? Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / L; if (d > far) { far = d; at = i; } } return far > tol ? [...thin(pts.slice(0, at + 1), tol).slice(0, -1), ...thin(pts.slice(at), tol)] : [a, b]; };
  let q = thin(trail, 3.5); if (Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 26) q = q.slice(0, -1);
  if (q.length < 3) return [];
  const n = q.length, o = []; for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], tx = (c[0] - a[0]) / 6, ty = (c[1] - a[1]) / 6; o.push(b[0], b[1], b[0] - tx, b[1] - ty, b[0] + tx, b[1] + ty); }
  return o;
}
