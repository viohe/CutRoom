/* ---------- color grading ---------- */
const GRADE_TABS = ['Filters', 'Adjust', 'Curves', 'Wheels', 'Mixer', 'Scopes'];
const GRADE_TYPES = ['adjust', 'look', 'lut', 'wheels', 'curves', 'hsl'];
const Grade = {
  lookCat: 'All', curve: 'm', band: 0, scope: 'wave', clipboard: null,
  find: (c, type) => c.fx.find((f) => f.type === type),
  /* the grading effect of a kind, made the first time it is needed */
  need(c, type) {
    let f = this.find(c, type);
    if (!f) { f = makeFx(type); if (type === 'adjust') c.fx.unshift(f); else c.fx.push(f); }
    return f;
  },
  drop(c, types) {
    for (const f of c.fx.filter((q) => types.includes(q.type))) for (const k of Object.keys(c.kf)) if (k.startsWith(`fx.${f.id}.`)) delete c.kf[k];
    c.fx = c.fx.filter((f) => !types.includes(f.type));
  },
  render(b, c) {
    UI.colorTab = UI.colorTab || 'Filters';
    b.append(h('div', { class: 'tabs' }, GRADE_TABS.map((k) => btn(k, () => { UI.colorTab = k; UI.renderPanel(); $('sheetBody').scrollTop = 0; }, k === UI.colorTab ? 'on' : ''))));
    this['tab' + UI.colorTab](b, c);
    b.append(h('div', { class: 'duo foot' },
      btn('Copy grade to all clips', () => { this.copyAll(c); }),
      btn('Reset all color', () => edit(() => this.drop(c, GRADE_TYPES)), 'danger')));
    const hold = h('button', { class: 'hold' }, 'Hold to see the original');
    const show = (on) => { Player.bypass = on; Player.dirty = true; };
    hold.addEventListener('pointerdown', () => { show(true); const up = () => { show(false); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); });
    b.append(line(hold));
    easingSection(b, c);
  },
  copyAll(c) {
    const grade = c.fx.filter((f) => GRADE_TYPES.includes(f.type));
    if (!grade.length) return UI.toast('This clip has no color changes to copy');
    edit(() => {
      for (const o of P.clips) if (o !== c && isVisual(o) && o.type === 'media') { this.drop(o, GRADE_TYPES); o.fx.unshift(...clone(grade).map((f) => ({ ...f, id: uid('f') }))); }
    });
    UI.toast('Every video and photo now has this color');
  },
  tabFilters(b, c) {
    const lookFx = this.find(c, 'look');
    const pick = (i) => edit(() => {
      if (i < 0) this.drop(c, ['look']);
      else this.need(c, 'look').p.preset = i;
    });
    PV.prepare();
    b.append(h('div', { class: 'cats' }, LOOK_CATS.map((k) => btn(k, () => { this.lookCat = k; UI.renderPanel(); }, k === this.lookCat ? 'on' : ''))));
    if (lookFx) b.append(kfRow(c, `fx.${lookFx.id}.amount`, 'Strength', 0, 1, 0.01, fmtPct, 0, 0.8));
    b.append(PV.grid([noneTile(!lookFx, () => pick(-1)), ...LOOK_LIST.map((g, i) => [g, i]).filter(([g]) => this.lookCat === 'All' || g.cat === this.lookCat).map(([g, i]) => PV.tile(g.name, { look: i }, !!lookFx && Math.round(lookFx.p.preset) === i, () => pick(i)))]));
    b.append(line(btn('Import a .cube LUT', () => $('fileLut').click())));
  },
  tabAdjust(b, c) {
    const groups = [['Light', ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'gamma']], ['Color', ['temp', 'tint', 'saturation', 'vibrance', 'hue']], ['Detail', ['clarity', 'dehaze', 'fade']]];
    for (const [title, keys] of groups) {
      b.append(heading(title));
      for (const key of keys) {
        const [, label, min, max] = FX.adjust.params.find((p) => p[0] === key);
        b.append(kfRow(c, (create) => { const f = create ? this.need(c, 'adjust') : this.find(c, 'adjust'); return f ? `fx.${f.id}.${key}` : null; }, label, min, max, 0.01, undefined, 0, 0));
      }
    }
    const sharp = this.find(c, 'sharpen');
    b.append(h('div', { class: 'duo' }, btn('Sharpen', () => edit(() => { if (sharp) this.drop(c, ['sharpen']); else c.fx.push(makeFx('sharpen')); }), sharp ? 'on' : ''),
      btn('Auto fix', () => this.auto(c)), btn('Vignette', () => edit(() => { if (this.find(c, 'vignette')) this.drop(c, ['vignette']); else c.fx.push(makeFx('vignette')); }), this.find(c, 'vignette') ? 'on' : ''),
      btn('Film grain', () => edit(() => { if (this.find(c, 'grain')) this.drop(c, ['grain']); else c.fx.push(makeFx('grain')); }), this.find(c, 'grain') ? 'on' : '')));
  },
  /* a picture of the finished frame, small enough to measure quickly */
  sample(w, hh) {
    if (Player.dirty) Player.draw();
    const cv = this.meter || (this.meter = document.createElement('canvas'));
    cv.width = w; cv.height = hh;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage($('view'), 0, 0, w, hh);
    return g.getImageData(0, 0, w, hh).data;
  },
  /* stretch the darkest and brightest parts to black and white and even out a color cast */
  auto(c) {
    Player.bypass = true; Player.dirty = true;
    const px = this.sample(96, 160);
    Player.bypass = false; Player.dirty = true;
    const lum = [], sum = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; if (l > 4) lum.push(l); for (let k = 0; k < 3; k++) sum[k] += px[i + k]; }
    if (lum.length < 200) return UI.toast('Move the white line to a brighter part of the clip, then try again');
    lum.sort((a, z) => a - z);
    const lo = lum[Math.floor(lum.length * 0.02)] / 255, hi = lum[Math.floor(lum.length * 0.98)] / 255, mid = lum[lum.length >> 1] / 255;
    const total = sum[0] + sum[1] + sum[2] + 1;
    edit(() => {
      const f = this.need(c, 'adjust');
      f.p.contrast = +clamp((0.9 / Math.max(0.2, hi - lo) - 1) * 0.6, -0.2, 0.45).toFixed(2);
      f.p.exposure = +clamp(Math.log2(0.46 / Math.max(0.08, mid)) * 0.35, -0.5, 0.6).toFixed(2);
      f.p.temp = +clamp(((sum[2] - sum[0]) / total) * 1.6, -0.3, 0.3).toFixed(2);
      f.p.vibrance = 0.15;
    });
    UI.toast('Adjusted light and color. Fine-tune with the sliders.');
  },
  tabCurves(b, c) {
    const W = 320, H = 320, pad = 10, key = this.curve, colors = { m: '#fff', r: '#ff5a5a', g: '#4ade80', b: '#5a9cff' };
    const current = () => { const f = this.find(c, 'curves'); return ((f && f.curves && f.curves[key]) || [[0, 0], [1, 1]]).map((p) => p.slice()); };
    let pts = current();
    const cv = h('canvas', { class: 'graph curves', width: W * 2, height: H * 2, 'aria-label': 'Color curve. Drag the line to bend it.' });
    const X = (u) => pad + u * (W - pad * 2), Y = (v) => H - pad - v * (H - pad * 2);
    const draw = () => {
      const g = cv.getContext('2d');
      g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H); g.lineWidth = 1;
      g.strokeStyle = '#2c2f36';
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(X(i / 4), Y(0)); g.lineTo(X(i / 4), Y(1)); g.moveTo(X(0), Y(i / 4)); g.lineTo(X(1), Y(i / 4)); g.stroke(); }
      g.strokeStyle = '#555b66'; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(1), Y(1)); g.stroke();
      const table = curveTable(pts);
      g.strokeStyle = colors[key]; g.lineWidth = 2.5; g.beginPath(); table.forEach((v, i) => (i ? g.lineTo(X(i / 255), Y(v)) : g.moveTo(X(0), Y(v)))); g.stroke();
      g.fillStyle = colors[key]; for (const [u, v] of pts) { g.beginPath(); g.arc(X(u), Y(v), 7, 0, TAU); g.fill(); }
    };
    draw();
    const write = () => { const f = this.need(c, 'curves'); f.curves = { ...(f.curves || {}), [key]: pts.map((p) => [+p[0].toFixed(4), +p[1].toFixed(4)]) }; Player.dirty = true; };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const at = (p) => { const r = cv.getBoundingClientRect(); return [clamp(((p.clientX - r.left) / r.width * W - pad) / (W - pad * 2), 0, 1), clamp((H - pad - (p.clientY - r.top) / r.height * H) / (H - pad * 2), 0, 1)]; };
      const [u, v] = at(e);
      let i = -1, d = 0.09;
      pts.forEach((p, k) => { const q = Math.hypot(p[0] - u, (p[1] - v) * 0.8); if (q < d) { d = q; i = k; } });
      liveStart();
      if (i < 0) { if (pts.length >= 10) return; i = pts.findIndex((p) => p[0] > u); if (i < 0) i = pts.length; pts.splice(i, 0, [u, v]); write(); draw(); }
      UI.drag(e.pointerId, (p) => {
        const [x, y] = at(p);
        pts[i] = [clamp(x, i ? pts[i - 1][0] + 0.02 : 0, i < pts.length - 1 ? pts[i + 1][0] - 0.02 : 1), y];
        this.chosen = i; write(); draw();
      }, () => { this.chosen = i; liveEnd(); saveSoon(); UI.refresh(); });
      this.chosen = i;
    });
    const set = (list) => edit(() => { pts = list; write(); });
    b.append(h('div', { class: 'cats' }, [['m', 'All'], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']].map(([k, n]) => btn(n, () => { this.curve = k; this.chosen = -1; UI.renderPanel(); }, k === key ? 'on' : ''))),
      cv, note('Touch the line to add a point, drag it up to brighten that range and down to darken it.'),
      h('div', { class: 'duo' }, btn('Delete point', () => { const i = this.chosen; if (i > 0 && i < pts.length - 1) { pts.splice(i, 1); this.chosen = -1; set(pts); } else UI.toast('Tap a point in the middle of the line first'); }),
        btn('Reset this curve', () => set([[0, 0], [1, 1]])),
        btn('S-curve', () => set([[0, 0], [0.25, 0.18], [0.5, 0.5], [0.75, 0.83], [1, 1]])), btn('Matte fade', () => set([[0, 0.12], [0.25, 0.27], [0.75, 0.75], [1, 0.93]]))));
  },
  tabWheels(b, c) {
    const wheel = (key, title) => {
      const S = 150, R = 62, cv = h('canvas', { class: 'wheel', width: S * 2, height: S * 2, 'aria-label': title + ' color wheel' });
      const val = (k) => { const f = this.find(c, 'wheels'); return f ? valAt(c, `fx.${f.id}.${key}${k}`, clamp(Player.t - c.start, 0, c.dur)) : 0; };
      const draw = () => {
        const g = cv.getContext('2d');
        g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, S, S);
        for (let i = 0; i < 72; i++) { g.strokeStyle = `hsl(${i * 5},80%,55%)`; g.lineWidth = 6; g.beginPath(); g.arc(S / 2, S / 2, R, (-(i + 1) * 5 * Math.PI) / 180, (-i * 5 * Math.PI) / 180); g.stroke(); }
        g.strokeStyle = '#333842'; g.lineWidth = 1; g.beginPath(); g.moveTo(S / 2 - R, S / 2); g.lineTo(S / 2 + R, S / 2); g.moveTo(S / 2, S / 2 - R); g.lineTo(S / 2, S / 2 + R); g.stroke();
        const x = S / 2 + val('X') * R, y = S / 2 - val('Y') * R;
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
      };
      const put = (k, v) => { const f = this.need(c, 'wheels'); setVal(c, `fx.${f.id}.${key}${k}`, clamp(Player.t - c.start, 0, c.dur), v); };
      let lastTap = 0;
      cv.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        liveStart();
        const now = performance.now();
        if (now - lastTap < 320) { put('X', 0); put('Y', 0); Player.dirty = true; draw(); liveEnd(); saveSoon(); lastTap = 0; return; }
        lastTap = now;
        /* the puck moves by how far the finger moves, at half speed, for fine control */
        const x0 = e.clientX, y0 = e.clientY, sx = val('X'), sy = val('Y'), k = (cv.getBoundingClientRect().width * R) / S * 2;
        UI.drag(e.pointerId, (p) => {
          let x = sx + (p.clientX - x0) / k, y = sy - (p.clientY - y0) / k;
          const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
          put('X', +x.toFixed(3)); put('Y', +y.toFixed(3)); Player.dirty = true; draw();
        }, () => { liveEnd(); saveSoon(); UI.refresh(); });
      });
      draw(); UI.live.push(draw);
      const level = rangeInput({ min: -1, max: 1, step: 0.01, def: 0, get: () => val('L'), set: (v) => put('L', v) }, title + ' level');
      UI.live.push(level.show);
      return h('div', { class: 'wheelbox' }, h('b', null, title), cv, level.input, level.out);
    };
    b.append(h('div', { class: 'wheels' }, wheel('lift', 'Shadows'), wheel('gamma', 'Midtones'), wheel('gain', 'Highlights'), wheel('offset', 'Everything')),
      note('Drag a wheel toward a color. The slider under it is brightness. Double-tap a wheel to center it.'),
      line(btn('Reset wheels', () => edit(() => this.drop(c, ['wheels'])))));
  },
  tabMixer(b, c) {
    const bands = [['red', '#ff4d4d'], ['orange', '#ff9933'], ['yellow', '#ffdd33'], ['green', '#44cc55'], ['aqua', '#33cccc'], ['blue', '#4488ff'], ['purple', '#9955ee'], ['magenta', '#ee55bb']];
    const [name] = bands[this.band];
    b.append(h('div', { class: 'swatches' }, bands.map(([n, color], i) => h('button', { class: i === this.band ? 'on' : '', 'aria-label': n, style: `background:${color}`, onclick: () => { this.band = i; UI.renderPanel(); } }))),
      note(`Changes only the ${name} parts of the picture.`));
    for (const [suffix, label] of [['H', 'Hue'], ['S', 'Saturation'], ['L', 'Brightness']]) b.append(kfRow(c, (create) => { const f = create ? this.need(c, 'hsl') : this.find(c, 'hsl'); return f ? `fx.${f.id}.${name}${suffix}` : null; }, label, -1, 1, 0.01, undefined, 0, 0));
    b.append(line(btn('Reset mixer', () => edit(() => this.drop(c, ['hsl'])))));
  },
  tabScopes(b) {
    const cv = h('canvas', { class: 'scope', width: 512, height: 320, 'aria-label': 'Video scope' });
    const draw = () => {
      if (!cv.isConnected) return;
      const W = 160, H = 160, px = this.sample(W, H), g = cv.getContext('2d');
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#07080a'; g.fillRect(0, 0, 512, 320);
      g.strokeStyle = '#2c2f36'; g.lineWidth = 1;
      if (this.scope === 'vector') {
        g.beginPath(); g.arc(256, 160, 140, 0, TAU); g.moveTo(116, 160); g.lineTo(396, 160); g.moveTo(256, 20); g.lineTo(256, 300); g.stroke();
        g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(120,255,150,.16)';
        for (let i = 0; i < px.length; i += 4) { const r = px[i] / 255, gg = px[i + 1] / 255, bb = px[i + 2] / 255; g.fillRect(255 + (-0.169 * r - 0.331 * gg + 0.5 * bb) * 280, 159 - (0.5 * r - 0.419 * gg - 0.081 * bb) * 280, 2, 2); }
        return;
      }
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, 10 + i * 75); g.lineTo(512, 10 + i * 75); g.stroke(); }
      g.globalCompositeOperation = 'lighter';
      if (this.scope === 'hist') {
        const bins = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
        for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) bins[k][px[i + k]]++;
        const top = Math.max(1, ...bins.map((q) => Math.max(...q.slice(2, 254))));
        ['#c22', '#2a2', '#26c'].forEach((col, k) => { g.fillStyle = col; for (let v = 0; v < 256; v++) { const hh = Math.min(300, (bins[k][v] / top) * 300); g.fillRect(v * 2, 310 - hh, 2, hh); } });
        return;
      }
      const parade = this.scope === 'parade';
      for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
        const i = (y * W + x) * 4;
        if (parade) ['rgba(255,70,70,.3)', 'rgba(70,255,110,.3)', 'rgba(90,150,255,.35)'].forEach((col, k) => { g.fillStyle = col; g.fillRect(k * 172 + x, 309 - (px[i + k] / 255) * 300, 1.5, 1.5); });
        else { g.fillStyle = 'rgba(130,255,160,.14)'; g.fillRect(x * 3.2, 309 - ((0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255) * 300, 3, 2); }
      }
    };
    b.append(h('div', { class: 'cats' }, [['wave', 'Waveform'], ['parade', 'RGB parade'], ['hist', 'Histogram'], ['vector', 'Vectorscope']].map(([k, n]) => btn(n, () => { this.scope = k; UI.renderPanel(); }, k === this.scope ? 'on' : ''))),
      cv, note('Measures the frame at the white line. Top is pure white, bottom is pure black.'));
    requestAnimationFrame(draw);
    let at = Player.t;
    UI.live.push(() => { if (Math.abs(Player.t - at) > 0.2 || !Player.playing) { at = Player.t; draw(); } });
  }
};
