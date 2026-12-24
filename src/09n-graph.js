/* ---------- graph editor: every animated property as a line you can pull on ---------- */
const PROP_NAMES = { x: 'Left/right', y: 'Up/down', scale: 'Scale', rot: 'Rotate', opacity: 'Opacity', sx: 'Width', sy: 'Height', skew: 'Lean', rx: 'Turn up/down', ry: 'Turn left/right', z: 'Depth', ax: 'Anchor across', ay: 'Anchor down', vol: 'Volume' };
const PCT = new Set(['x', 'y', 'scale', 'opacity', 'sx', 'sy', 'z', 'ax', 'ay', 'vol']);
function propName(c, path) {
  const p = path.split('.');
  if (p[0] === 'fx') { const f = c.fx.find((x) => x.id === p[1]), d = f && FX[f.type], q = d && d.params.find((x) => x[0] === p[2]); return d ? `${f.name || d.name}: ${q ? q[1] : p[2]}` : path; }
  if (p[0] === 'mask') { const i = (c.masks || []).findIndex((x) => x.id === p[1]); return `Mask ${i + 1}: ${p[2] === 'pts' ? 'Outline' : MASK_NUM[p[2]][0]}`; }
  if (p[0] === 'shape') return p[1] === 'pts' ? 'Outline' : SHAPE_NUM[p[1]][0];
  if (p[0] === 'text') return TEXT_NUM[p[1]][0];
  return PROP_NAMES[path] || path;
}
/* smallest, largest and default for typing a value */
function propRange(c, path) {
  const p = path.split('.');
  if (p[0] === 'fx') { const f = c.fx.find((x) => x.id === p[1]), q = f && FX[f.type] && FX[f.type].params.find((x) => x[0] === p[2]); return q ? [q[2], q[3], q[4]] : [-1e4, 1e4, 0]; }
  if (p[0] === 'mask') { const m = MASK_NUM[p[2]]; return m ? [m[1], m[2], m[4]] : [0, 1, 0]; }
  if (p[0] === 'shape') { const m = SHAPE_NUM[p[1]]; return m ? [m[1], m[2], SHAPE_DEFAULT[p[1]]] : [0, 1, 0]; }
  if (p[0] === 'text') { const m = TEXT_NUM[p[1]]; return [m[1], m[2], TEXT_DEFAULT[p[1]]]; }
  return { x: [-3, 3, 0], y: [-3, 3, 0], scale: [0, 12, 1], rot: [-3600, 3600, 0], opacity: [0, 1, 1], sx: [0, 10, 1], sy: [0, 10, 1], skew: [-80, 80, 0], rx: [-3600, 3600, 0], ry: [-3600, 3600, 0], z: [-1.3, 12, 0], ax: [-3, 3, 0], ay: [-3, 3, 0], vol: [0, 2, 1] }[path] || [-1e4, 1e4, 0];
}
const Graph = {
  path: '', key: 0, zoom: 1, held: null,
  animated: (c) => Object.keys(c.kf).filter((k) => c.kf[k] && c.kf[k].length && propSlot(c, k)),
  /* what can be started from here without opening another panel */
  basics: (c) => (isSound(c) ? ['vol'] : c.type === 'adjust' ? ['opacity'] : c.type === 'camera' ? ['x', 'y', 'scale', 'z', 'rx', 'ry', 'rot'] : ['x', 'y', 'scale', 'rot', 'opacity', 'rx', 'ry', 'z', ...(c.type === 'media' && hasSource(c) ? ['vol'] : [])]),
  fmt: (path, v) => (Array.isArray(v) ? 'Outline' : PCT.has(path) ? Math.round(v * 100) + '%' : ['rot', 'rx', 'ry', 'skew'].includes(path) ? Math.round(v) + '°' : fmtNum(v)),
  panel(b, c) {
    const live = this.animated(c), all = [...new Set([...live, ...this.basics(c)])];
    if (!all.includes(this.path)) { this.path = live[0] || all[0]; this.key = 0; }
    const path = this.path, keys = c.kf[path] || [], outline = path.endsWith('.pts');
    b.append(pickRow('Property', path, all.map((k) => [k, (live.includes(k) ? '◆ ' : '') + propName(c, k)]), (v) => { this.path = v; this.key = 0; UI.renderPanel(); }));
    if (!keys.length) {
      b.append(note('Nothing is animated here yet. Put a keyframe at the white line, move the line, then change the value.'), line(btn('Add a keyframe here', () => { edit(() => toggleKf(c, path, this.lt(c))); this.key = 0; }, 'primary')));
      return this.moves(b, c, path);
    }
    this.key = clamp(this.key, 0, keys.length - 1);
    b.append(this.chart(c, path), h('div', { class: 'line dotnav' }, btn('‹ Key', () => this.go(c, path, this.key - 1)), h('b', null, `Key ${this.key + 1} of ${keys.length}`), btn('Key ›', () => this.go(c, path, this.key + 1))));
    const k = keys[this.key], [lo, hi, def] = propRange(c, path), pc = PCT.has(path);
    b.append(h('div', { class: 'row two' }, h('label', null, 'Value'), outline ? h('span', { class: 'val wide off' }, 'Outline') : numButton('Key value', { value: pc ? k.v * 100 : k.v, min: pc ? lo * 100 : lo, max: pc ? hi * 100 : hi, step: pc ? 1 : Math.max(0.01, (hi - lo) / 200 > 5 ? 1 : +((hi - lo) / 200).toPrecision(1)), unit: pc ? '%' : '', def: pc ? def * 100 : def, commit: (v) => { k.v = pc ? v / 100 : v; } }),
      h('label', null, 'At'), numButton('Key time', { value: k.t, min: this.key ? keys[this.key - 1].t + 0.02 : 0, max: this.key < keys.length - 1 ? keys[this.key + 1].t - 0.02 : c.dur, step: frameDur(), unit: 's', commit: (v) => { k.t = v; } })),
      h('div', { class: 'trio' }, btn('Add here', () => { edit(() => { if (kfNear(c, path, this.lt(c)) < 0) upsertKf(c, path, this.lt(c), valAt(c, path, this.lt(c))); }); this.key = Math.max(0, kfNear(c, path, this.lt(c))); UI.renderPanel(); }), btn('To white line', () => { edit(() => { k.t = this.lt(c); keys.sort((x, y) => x.t - y.t); }); this.key = keys.indexOf(k); UI.renderPanel(); }), btn('Delete', () => edit(() => { const v = k.v; keys.splice(this.key, 1); if (!keys.length) { delete c.kf[path]; setBase(c, path, v); } }), 'danger')));
    b.append(heading('How it moves to the next key'), chips([['linear', 'Straight'], ['easeIn', 'Ease in'], ['easeOut', 'Ease out'], ['easeInOut', 'Smooth'], ['hold', 'Jump'], ['over', 'Overshoot'], ['snap', 'Snap'], ['slowmo', 'Linger']], typeof k.e === 'string' ? k.e : '', (v) => edit(() => { k.e = v; })), curveEditor(c, [k]));
    b.append(heading('All keys on this property'), h('div', { class: 'duo' }, btn('Smooth them all', () => edit(() => keys.forEach((f) => { f.e = 'easeInOut'; }))), btn('Flip in time', () => edit(() => { const a = keys[0].t, z = keys[keys.length - 1].t; keys.forEach((f) => { f.t = a + z - f.t; }); keys.reverse(); })), btn('Copy keys', () => { this.held = { path, keys: clone(keys) }; UI.toast('Keys copied'); UI.renderPanel(); }), btn('Remove them all', () => edit(() => { const v = valAt(c, path, this.lt(c)); delete c.kf[path]; setBase(c, path, v); }), 'danger')));
    this.moves(b, c, path);
  },
  /* repeating and wobbling, and pasting */
  moves(b, c, path) {
    const keys = c.kf[path] || [], outline = path.endsWith('.pts'), loop = (c.loop && c.loop[path]) || '', w = c.wig && c.wig[path], [lo, hi] = propRange(c, path), big = { x: 0.3, y: 0.3, scale: 0.5, rot: 45, opacity: 1, rx: 60, ry: 60, z: 1, vol: 1 }[path] || (hi - lo) / 2, pc = PCT.has(path);
    if (this.held && !outline && !this.held.path.endsWith('.pts')) b.append(line(btn(`Paste ${this.held.keys.length} keys at the white line`, () => edit(() => { const off = this.lt(c) - this.held.keys[0].t; for (const f of clone(this.held.keys)) { upsertKf(c, path, f.t + off, f.v); const i = kfNear(c, path, f.t + off); if (i >= 0) c.kf[path][i].e = f.e; } }))));
    if (keys.length > 1) b.append(heading('After the last key'), chips([['', 'Stop'], ...Object.entries(LOOPS)], loop, (v) => edit(() => { c.loop = { ...c.loop }; if (v) c.loop[path] = v; else delete c.loop[path]; })));
    if (outline) return;
    const set = (o) => { c.wig = { ...c.wig }; const q = { a: big * 0.12, f: 2, ...c.wig[path], ...o }; if (q.a <= 0) delete c.wig[path]; else c.wig[path] = q; };
    b.append(heading('Wiggle'), slider('Amount', { min: 0, max: big, step: big / 100, def: 0, fmt: (v) => this.fmt(path, v), disp: pc ? { to: (v) => v * 100, from: (v) => v / 100, unit: '%', step: 1 } : undefined, get: () => (w ? w.a : 0), set: (v) => set({ a: v }) }), slider('Speed', { min: 0.2, max: 15, step: 0.1, def: 2, fmt: (v) => v.toFixed(1) + '/s', get: () => (c.wig && c.wig[path] ? c.wig[path].f : 2), set: (v) => { if (c.wig && c.wig[path]) set({ f: v }); } }));
  },
  lt: (c) => clamp(Player.t - c.start, 0, c.dur),
  go(c, path, i) { const keys = c.kf[path]; this.key = clamp(i, 0, keys.length - 1); Player.seek(c.start + clamp(keys[this.key].t, 0, c.dur - 0.001)); UI.renderPanel(); },
  chart(c, path) {
    const outline = path.endsWith('.pts'), keys = c.kf[path], vw = Math.max(280, ($('sheetBody').clientWidth || 360) - 24), W = vw, H = 190, L = 14, R = 14, T = 18, B = 22, dpr = Math.min(3, window.devicePixelRatio || 1);
    const cv = h('canvas', { class: 'graph keys', width: Math.round(W * dpr), height: Math.round(H * dpr), style: `width:${W}px;height:${H}px`, 'aria-label': 'Animation graph. Drag a dot to change when and how much.' });
    const span = () => { if (outline) return [0, 1]; const v = []; for (let i = 0; i <= 80; i++) v.push(valAt(c, path, (i / 80) * c.dur)); for (const k of keys) v.push(k.v); let a = Math.min(...v), z = Math.max(...v); const pad = Math.max((z - a) * 0.18, (propRange(c, path)[1] - propRange(c, path)[0]) * 0.004, 1e-3); return [a - pad, z + pad]; };
    let [a, z] = span();
    const X = (t) => L + (t / c.dur) * (W - L - R), Y = (v) => (outline ? H / 2 : T + (1 - (v - a) / (z - a)) * (H - T - B)), tOf = (x) => clamp(((x - L) / (W - L - R)) * c.dur, 0, c.dur), vOf = (y) => a + (1 - (y - T) / (H - T - B)) * (z - a);
    const draw = () => {
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1; g.font = '10px ui-monospace, monospace'; g.fillStyle = '#8e8e99';
      if (!outline) for (let i = 0; i <= 3; i++) { const v = lerp(a, z, i / 3), y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillText(this.fmt(path, v), L + 2, y - 3); }
      for (const m of [...P.markers, ...allMarks()]) { const t = m.t - c.start; if (t > 0 && t < c.dur) { g.fillStyle = m.c ? 'rgba(80,200,255,.6)' : 'rgba(255,106,85,.6)'; g.fillRect(X(t) - 0.5, T, 1, H - T - B); } }
      const px = X(this.lt(c)); g.fillStyle = '#fff'; g.fillRect(px - 1, T - 6, 2, H - T - B + 12);
      g.strokeStyle = '#ffb02e'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath();
      if (outline) { g.moveTo(X(Math.max(0, keys[0].t)), H / 2); g.lineTo(X(Math.min(c.dur, keys[keys.length - 1].t)), H / 2); }
      else for (let i = 0; i <= 240; i++) { const t = (i / 240) * c.dur, y = clamp(Y(c.loop && c.loop[path] ? liveAt({ ...c, wig: null }, path, t) : valAt(c, path, t)), 2, H - 2); if (i) g.lineTo(X(t), y); else g.moveTo(X(t), y); }
      g.stroke();
      keys.forEach((k, i) => { if (k.t < -0.05 || k.t > c.dur + 0.05) return; const x = X(clamp(k.t, 0, c.dur)), y = Y(k.v), on = i === this.key; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); const s = on ? 8 : 6; g.fillStyle = on ? '#ffb02e' : '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.fillRect(-s, -s, s * 2, s * 2); g.strokeRect(-s, -s, s * 2, s * 2); g.restore(); if (on) { g.fillStyle = '#fff'; g.font = '600 11px ui-monospace, monospace'; const s2 = this.fmt(path, k.v), w = g.measureText(s2).width; g.fillText(s2, clamp(x - w / 2, 2, W - w - 2), y < 30 ? y + 24 : y - 14); } });
      g.font = '10px ui-monospace, monospace'; g.fillStyle = '#8e8e99'; g.fillText('0s', L, H - 7); const e = c.dur.toFixed(2) + 's'; g.fillText(e, W - R - g.measureText(e).width, H - 7);
    };
    draw(); UI.live.push(draw);
    cv.addEventListener('pointerdown', (e) => {
      const at = (p) => { const r = cv.getBoundingClientRect(); return [((p.clientX - r.left) / r.width) * W, ((p.clientY - r.top) / r.height) * H]; }, p0 = at(e);
      let i = -1, d = 26; keys.forEach((k, j) => { const q = Math.hypot(p0[0] - X(k.t), outline ? 0 : p0[1] - Y(k.v)); if (q < d) { d = q; i = j; } });
      if (i < 0) { e.preventDefault(); UI.drag(e.pointerId, (p) => { Player.seek(c.start + tOf(at(p)[0])); draw(); }, (p) => { if (p.type === 'pointerup') Player.seek(c.start + Math.min(tOf(at(p)[0]), c.dur - 0.001)); UI.renderPanel(); }); return; }
      e.preventDefault(); this.key = i; const k = keys[i], t0 = k.t, v0 = k.v, lo = i ? keys[i - 1].t + 0.02 : 0, hi = i < keys.length - 1 ? keys[i + 1].t - 0.02 : c.dur, [mn, mx] = propRange(c, path); let way = '', moved = false;
      draw(); UI.gesture = 'graph';
      UI.drag(e.pointerId, (p) => {
        const q = at(p), dx = q[0] - p0[0], dy = q[1] - p0[1]; if (!moved && Math.hypot(dx, dy) < 4) return;
        if (!moved) { moved = true; liveStart(); way = Math.abs(dx) > Math.abs(dy) * 2.2 ? 'x' : Math.abs(dy) > Math.abs(dx) * 2.2 ? 'y' : ''; }
        if (way !== 'y') k.t = clamp(t0 + (dx / (W - L - R)) * c.dur, lo, hi); if (way !== 'x' && !outline) { const v = clamp(v0 - (dy / (H - T - B)) * (z - a), mn, mx); k.v = v; }
        Player.preview = clamp(c.start + k.t, c.start, clipEnd(c) - 0.001); Player.dirty = true; draw();
      }, () => { UI.gesture = null; Player.preview = null; Player.dirty = true; if (moved) { liveEnd(); saveSoon(); UI.refresh(); } else this.go(c, path, i); });
    });
    return cv;
  }
};
