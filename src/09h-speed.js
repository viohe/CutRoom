/* ---------- speed curve editor ---------- */
const SPEED_MIN = 0.1, SPEED_MAX = 16;
const SHAPES = [['line', 'Straight'], ['smooth', 'Smooth'], ['hold', 'Jump']];
const Speed = {
  sel: 1, zoom: 1, clip: '',
  sig: (c) => c.sp.map((p) => p[0].toFixed(3) + ':' + p[1].toFixed(3)).join(),
  /* the handles the person placed; rebuilt from the curve itself if something else changed it */
  points(c) {
    if (c.spEdit && c.spEdit.sig === this.sig(c)) return c.spEdit.pts.map((p) => p.slice());
    const EPS = 1e-4, inside = c.sp.filter((p) => p[0] > EPS && p[0] < c.dur - EPS);
    const raw = [[0, speedAt(c, EPS)], ...inside, [c.dur, speedAt(c, c.dur - EPS)]];
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const [t, s] = raw[i], next = raw[i + 1];
      const last = out[out.length - 1];
      if (last && Math.abs(last[0] * c.dur - t) < EPS) { last[1] = s; continue; } // the far side of a jump
      const flat = next && raw[i + 2] && Math.abs(next[1] - s) < 1e-6 && Math.abs(raw[i + 2][0] - next[0]) < EPS && Math.abs(raw[i + 2][1] - next[1]) > 1e-6;
      out.push([t / c.dur, s, flat ? 'hold' : 'line']);
      if (flat) i++; // the near side of the jump is part of this segment
    }
    if (out.length <= 24) return out;
    return Array.from({ length: 9 }, (_, i) => [i / 8, speedAt(c, (i / 8) * c.dur), 'line']);
  },
  expand(pts) {
    const out = [];
    pts.forEach(([u, s, mode], i) => {
      out.push([u, s]);
      const n = pts[i + 1];
      if (!n) return;
      if (mode === 'hold') out.push([n[0], s]);
      else if (mode === 'smooth') for (let k = 1; k < 10; k++) out.push([u + ((n[0] - u) * k) / 10, s + (n[1] - s) * (1 - Math.cos((Math.PI * k) / 10)) / 2]);
    });
    return out;
  },
  /* write handles into the clip (inside an edit) */
  write(c, pts) {
    const shape = this.expand(pts);
    setSpeedShape(c, shape, keepLength);
    c.spEdit = { sig: this.sig(c), pts: pts.map((p) => p.slice()) };
  },
  apply(c, pts) { edit(() => this.write(c, pts)); },
  addAt(c, pts, u) {
    u = clamp(u, 0.01, 0.99);
    const near = pts.findIndex((p) => Math.abs(p[0] - u) < 0.015);
    if (near >= 0) { this.sel = near; UI.renderPanel(); return; }
    const i = pts.findIndex((p) => p[0] > u), a = pts[i - 1], b = pts[i];
    const k = (u - a[0]) / (b[0] - a[0]);
    const s = a[2] === 'hold' ? a[1] : a[1] + (b[1] - a[1]) * (a[2] === 'smooth' ? (1 - Math.cos(Math.PI * k)) / 2 : k);
    pts.splice(i, 0, [u, s, a[2]]);
    this.sel = i;
    this.apply(c, pts);
  },
  graph(c) {
    if (this.clip !== c.id) { this.clip = c.id; this.sel = 1; this.zoom = 1; }
    const pts = this.points(c);
    this.sel = clamp(this.sel, 0, pts.length - 1);
    const vw = Math.max(280, ($('sheetBody').clientWidth || 360) - 34), W = Math.round(vw * this.zoom), H = 210, L = 12, T = 16, dpr = Math.min(3, window.devicePixelRatio || 1);
    const lo = Math.log2(SPEED_MIN), hi = Math.log2(SPEED_MAX);
    const X = (u) => L + u * (W - L * 2), Y = (s) => H - T - ((Math.log2(s) - lo) / (hi - lo)) * (H - T * 2);
    const S = (y) => Math.pow(2, clamp(lo + ((H - T - y) / (H - T * 2)) * (hi - lo), lo, hi));
    const cv = h('canvas', { class: 'graph speed', width: W * dpr, height: H * dpr, style: `width:${W}px;height:${H}px`, 'aria-label': 'Speed curve. Drag a dot. Tap the line to add one.' });
    let box = null;
    const draw = () => {
      const g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.font = '10px ui-monospace, Menlo, monospace';
      for (const s of [0.1, 0.25, 0.5, 1, 2, 4, 8, 16]) { g.fillStyle = s === 1 ? '#6b7280' : '#2c2f36'; g.fillRect(L, Y(s), W - L * 2, 1); g.fillStyle = '#8b919c'; g.fillText(s + '×', (box ? box.scrollLeft : 0) + L + 2, Y(s) - 2); }
      /* markers and beats that fall inside this clip */
      const line = (t, color) => { const u = (t - c.start) / c.dur; if (u > 0 && u < 1) { g.fillStyle = color; g.fillRect(X(u) - 0.5, 0, 1.5, H); } };
      for (const m of P.markers) line(m.t, 'rgba(255,106,85,.45)');
      for (const x of allMarks()) line(x.t, x.c === c ? 'rgba(80,200,255,.9)' : 'rgba(80,220,140,.6)');
      const now = (Player.t - c.start) / c.dur;
      if (now >= 0 && now <= 1) { g.fillStyle = '#fff'; g.fillRect(X(now) - 1, 0, 2, H); }
      g.strokeStyle = '#ffb224'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
      this.expand(pts).forEach(([u, s], i) => (i ? g.lineTo(X(u), Y(s)) : g.moveTo(X(u), Y(s)))); g.stroke();
      pts.forEach(([u, s], i) => {
        g.fillStyle = i === this.sel ? '#ffb224' : '#fff'; g.beginPath(); g.arc(X(u), Y(s), i === this.sel ? 9 : 7, 0, TAU); g.fill();
        if (i === this.sel) { g.fillStyle = '#fff'; g.font = 'bold 11px ui-monospace, Menlo, monospace'; g.fillText(+s.toFixed(2) + '×', clamp(X(u) - 14, 0, W - 40), Y(s) < 34 ? Y(s) + 22 : Y(s) - 13); g.font = '10px ui-monospace, Menlo, monospace'; }
      });
    };
    box = h('div', { class: 'graphbox' }, cv);
    box.addEventListener('scroll', draw, { passive: true });
    draw();
    UI.live.push(draw);
    cv.addEventListener('pointerdown', (e) => {
      const at = (p) => { const r = cv.getBoundingClientRect(); return [p.clientX - r.left, p.clientY - r.top]; };
      const [px, py] = at(e);
      let hit = -1, d = 24;
      pts.forEach(([u, s], i) => { const q = Math.hypot(px - X(u), py - Y(s)); if (q < d) { d = q; hit = i; } });
      const x0 = e.clientX, y0 = e.clientY;
      if (hit < 0) {
        /* a tap on empty graph adds a dot there; a swipe scrolls a zoomed graph */
        const up = (ev) => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) this.addAt(c, pts, (px - L) / (W - L * 2)); };
        window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        return;
      }
      e.preventDefault();
      this.sel = hit; draw();
      let moved = false;
      UI.drag(e.pointerId, (p) => {
        if (!moved && Math.hypot(p.clientX - x0, p.clientY - y0) < 4) return;
        moved = true;
        const [x, y] = at(p);
        let s = S(y);
        for (const snap of [0.25, 0.5, 1, 2, 4]) if (Math.abs(Y(snap) - y) < 4) s = snap;
        pts[hit][1] = s;
        if (hit > 0 && hit < pts.length - 1) pts[hit][0] = clamp((x - L) / (W - L * 2), pts[hit - 1][0] + 0.01, pts[hit + 1][0] - 0.01);
        draw();
      }, () => { if (moved) this.apply(c, pts); else UI.renderPanel(); });
    });
    /* keep the chosen dot in view on a zoomed graph */
    if (this.zoom > 1) requestAnimationFrame(() => { box.scrollLeft = X(pts[this.sel][0]) - vw / 2; });

    const i = this.sel, p = pts[i], pick = (n) => { this.sel = clamp(n, 0, pts.length - 1); Player.seek(c.start + Math.min(pts[this.sel][0] * c.dur, c.dur - 0.001)); UI.renderPanel(); };
    const speedBtn = numButton('Speed at this dot', { value: p[1], min: SPEED_MIN, max: SPEED_MAX, step: 0.05, unit: '×', def: 1, commit: (v) => { pts[i][1] = v; this.write(c, pts); } });
    const posBtn = i > 0 && i < pts.length - 1 ? numButton('Dot position', { value: p[0] * c.dur, min: (pts[i - 1][0] + 0.01) * c.dur, max: (pts[i + 1][0] - 0.01) * c.dur, step: frameDur(), unit: 's', commit: (v) => { pts[i][0] = v / c.dur; this.write(c, pts); } }) : h('span', { class: 'val wide off' }, i ? 'End' : 'Start');
    return h('div', { class: 'speededit' },
      chips([[1, '1× view'], [2, 'Zoom 2×'], [4, 'Zoom 4×']], this.zoom, (z) => { this.zoom = z; UI.renderPanel(); }),
      box,
      h('div', { class: 'line dotnav' }, btn('‹ Dot', () => pick(i - 1)), h('b', null, `Dot ${i + 1} of ${pts.length}`), btn('Dot ›', () => pick(i + 1))),
      h('div', { class: 'row two' }, h('label', null, 'Speed'), speedBtn, h('label', null, 'At'), posBtn),
      i < pts.length - 1 ? h('div', { class: 'row' }, h('label', null, 'Then'), chips(SHAPES, p[2] || 'line', (v) => { pts[i][2] = v; this.apply(c, pts); })) : null,
      line(btn('Add dot at white line', () => this.addAt(c, pts, (Player.t - c.start) / c.dur)),
        i > 0 && i < pts.length - 1 ? btn('Delete dot', () => { pts.splice(i, 1); this.sel = i - 1; this.apply(c, pts); }, 'danger') : null,
        btn('All dots smooth', () => { for (const q of pts) q[2] = 'smooth'; this.apply(c, pts); }),
        btn('Flatten', () => { this.apply(c, [[0, 1, 'line'], [1, 1, 'line']]); })));
  }
};
