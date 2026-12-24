/* ---------- layers: what sits above what, what follows what, and what shows through what ---------- */
const LABELS = ['', '#ff5d5d', '#ff9438', '#ffd84d', '#4cd07d', '#4fb8ff', '#8f7bff', '#ff7bd5'];
const layerIcon = (c) => ({ text: 'text', shape: 'shape', adjust: 'fx', null: 'link', camera: 'camera' })[c.type] || (isSound(c) ? 'music' : assetOf(c) && assetOf(c).kind === 'image' ? 'media' : 'pip');
const layerName = (c) => c.name || (c.type === 'text' ? c.text.str.replace(/\n/g, ' ') : c.type === 'shape' ? SHAPE_KINDS[c.shape.kind] : c.type === 'adjust' ? 'Adjustment layer' : c.type === 'null' ? 'Control' : c.type === 'camera' ? 'Camera' : (assetOf(c) || {}).name || 'Clip');
const pickRow = (label, value, list, pick) => h('div', { class: 'row pickrow' }, h('label', null, label), h('select', { 'aria-label': label, onchange: (e) => pick(e.target.value) }, list.map(([v, name]) => h('option', { value: v, selected: v === value }, name))));

const Layers = {
  /* top layer first, as they are stacked in the picture */
  list() { const order = P.tracks.map((x) => x.id); return P.clips.slice().sort((a, b) => order.indexOf(a.trackId) - order.indexOf(b.trackId) || a.start - b.start); },
  others: (c) => Layers.list().filter((x) => x !== c && isVisual(x) && x.type !== 'adjust'),
  restack(c, dir) {
    const kind = trackOf(c).kind, tracks = P.tracks.filter((x) => x.kind === kind), i = tracks.indexOf(trackOf(c)), to = tracks[i + dir];
    if (trackOf(c).main && P.ripple) return UI.toast('Use “To overlay” first. The main track always stays at the bottom.');
    edit(() => {
      if (!to || (to.main && c.type !== 'media')) { if (dir < 0) c.trackId = addTrack(kind).id; return; }
      if (!overlaps(to.id, c.start, c.dur, c.id)) { c.trackId = to.id; return; }
      const there = clipsOn(to.id).filter((o) => c.start < clipEnd(o) - 0.002 && clipEnd(c) > o.start + 0.002), mine = c.trackId;
      /* swap places if that fits; otherwise it gets a track of its own just past the other one */
      if (!to.main && there.every((o) => !overlaps(mine, o.start, o.dur, c.id))) { c.trackId = to.id; there.forEach((o) => { o.trackId = mine; }); return; }
      const tr = { id: uid('t'), kind, name: (kind === 'video' ? 'V' : 'A') + (tracks.length + 1) }; P.tracks.splice(P.tracks.indexOf(to) + (dir > 0 ? 1 : 0), 0, tr); c.trackId = tr.id;
    });
  },
  flag(c, key) { edit(() => { if (c[key]) delete c[key]; else c[key] = true; }); },
  panel(b) {
    const list = this.list();
    if (!list.length) return b.append(note('Everything you add shows up here as a layer.'));
    b.append(note('The top layer covers the ones below it. Tap a layer to select it.'));
    const row = (c) => {
      const snd = isSound(c), on = Player.t >= c.start && Player.t < clipEnd(c);
      const tog = (ic, key, label, active) => h('button', { class: 'mini' + (active ? ' on' : ''), 'aria-label': label + ' ' + layerName(c), onclick: () => (snd && key === 'hidden' ? edit(() => { c.muted = !c.muted; }) : this.flag(c, key)) }, icon(ic));
      return h('div', { class: 'layer' + (c.id === UI.sel ? ' on' : '') + (on ? '' : ' away') }, h('i', { style: c.label ? `background:${c.label}` : '' }),
        h('button', { class: 'lname', onclick: () => { UI.sel = c.id; if (!on) Player.seek(c.start + Math.min(0.3, c.dur / 2)); UI.refresh(); } }, icon(layerIcon(c)), h('span', null, h('b', null, layerName(c)), h('small', null, `${trackOf(c).name} · ${fmtTime(c.start)}${c.parent && clipById(c.parent) ? ' · follows ' + layerName(clipById(c.parent)) : ''}`))),
        tog(snd ? 'volume' : c.hidden ? 'eyeoff' : 'eye', 'hidden', snd ? 'Mute' : 'Hide', snd ? c.muted : c.hidden), snd ? null : tog('solo', 'solo', 'Show only', c.solo), tog(c.lock ? 'lock' : 'unlock', 'lock', 'Lock', c.lock));
    };
    b.append(h('div', { class: 'layers list' }, list.map(row)));
    const c = clipById(UI.sel);
    if (c) b.append(h('div', { class: 'trio foot' }, btn('Bring forward', () => this.restack(c, -1)), btn('Send back', () => this.restack(c, 1)), isVisual(c) ? btn('More…', () => UI.openPanel('layer')) : null));
  },
  /* ----- one layer's own settings ----- */
  one(b, c) {
    const name = h('input', { type: 'text', 'aria-label': 'Layer name', placeholder: layerName(c) }); name.value = c.name || '';
    name.addEventListener('change', () => edit(() => { const v = name.value.trim(); if (v) c.name = v; else delete c.name; }));
    const others = this.others(c), names = others.map((o) => [o.id, layerName(o)]);
    if (c.type !== 'null' && c.type !== 'camera' && c.type !== 'adjust') {
      b.append(heading('Blend'), pickRow('Mode', c.blend, BLENDS.map((m) => [m, m[0].toUpperCase() + m.slice(1)]), (v) => edit(() => { c.blend = v; })), kfRow(c, 'opacity', 'Opacity', 0, 1, 0.01, fmtPct, 0, 1));
      b.append(heading('Show only inside another layer'), pickRow('Layer', c.matte ? c.matte.id : '', [['', 'Off'], ...names], (v) => edit(() => { if (v) c.matte = { id: v, how: (c.matte && c.matte.how) || 'alpha' }; else delete c.matte; })));
      if (c.matte) b.append(chips(MATTES, c.matte.how, (v) => edit(() => { c.matte.how = v; })));
      b.append(note(c.matte ? 'The other layer is now a cut-out: it isn’t seen itself.' : 'Put a video inside a title or a shape: pick the title or shape here.'));
    }
    if (c.type !== 'adjust') {
      b.append(heading('Follow another layer'), pickRow('Leader', c.parent || '', [['', 'Nothing'], ...names], (v) => { let ok = true; edit(() => { ok = Space.link(c, v ? clipById(v) : null, Player.t); }); if (!ok) UI.toast('That one already follows this layer'); }),
        note('It keeps its place now, then moves, turns and grows with its leader.'));
    }
    const any = P.clips.some((x) => x.type === 'camera');
    b.append(heading('This layer'), h('div', { class: 'trio' }, btn('Hide', () => this.flag(c, 'hidden'), c.hidden ? 'on' : ''), btn('Show only', () => this.flag(c, 'solo'), c.solo ? 'on' : ''), btn('Lock', () => this.flag(c, 'lock'), c.lock ? 'on' : '')),
      any && c.type !== 'camera' && c.type !== 'adjust' ? line(btn('Ignore the camera', () => this.flag(c, 'flat'), c.flat ? 'on' : '')) : null,
      h('div', { class: 'duo' }, btn('Bring forward', () => this.restack(c, -1)), btn('Send back', () => this.restack(c, 1))), name,
      h('div', { class: 'swatches' }, LABELS.map((col) => h('button', { 'aria-label': col ? 'Label color' : 'No label', class: (c.label || '') === col ? 'on' : '', style: `background:${col || 'var(--key)'}`, onclick: () => edit(() => { if (col) c.label = col; else delete c.label; }) }))));
  },

  /* ----- lining layers up in the frame ----- */
  bounds(c, t = Player.t) { const m = Space.project(c, t), b = Space.box(c, clamp(t - c.start, 0, c.dur)), p = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map((q) => M3.at(m, q[0], q[1])); return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]; },
  /* move a layer until `miss` says nothing is missing: [dx, dy] in frame pixels. It measures how the picture
     answers, so it is right for followers, tilted leaders and anything a camera looks at. */
  settle(c, miss) {
    const lt = clamp(Player.t - c.start, 0, c.dur), set = (x, y) => { setVal(c, 'x', lt, x); setVal(c, 'y', lt, y); }, mid = () => { const q = this.bounds(c); return [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]; };
    for (let i = 0; i < 5; i++) {
      const [dx, dy] = miss(this.bounds(c)), x = valAt(c, 'x', lt), y = valAt(c, 'y', lt), e = 0.01;
      if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02) return;
      const o = mid(); set(x + e, y); const px = mid(); set(x, y + e); const py = mid();
      const a = (px[0] - o[0]) / e, b = (py[0] - o[0]) / e, d = (px[1] - o[1]) / e, f = (py[1] - o[1]) / e, det = a * f - b * d;
      if (Math.abs(det) < 1e-6) return set(x, y);
      set(x + (dx * f - dy * b) / det, y + (dy * a - dx * d) / det);
    }
  },
  /* leaders first, so a follower is placed after its leader has finished moving */
  inOrder(list) { const deep = (c, n = 0) => { const q = c.parent && clipById(c.parent); return q && n < 12 ? deep(q, n + 1) : n; }; return list.slice().sort((a, b) => deep(a) - deep(b)); },
  /* the layers an align button means: everything picked, or the selected one */
  chosen() { const ids = UI.many && UI.many.size ? [...UI.many] : UI.sel ? [UI.sel] : []; return ids.map(clipById).filter((c) => c && isVisual(c) && c.type !== 'adjust' && Player.t >= c.start - 1e-3 && Player.t <= clipEnd(c) + 1e-3); },
  align(ax, where, toFrame) {
    const list = this.chosen(); if (!list.length) return UI.toast('Move the white line over the layer first');
    const [W, H] = Space.frame(), B = list.map((c) => this.bounds(c)), all = toFrame || list.length < 2 ? [0, 0, W, H] : [Math.min(...B.map((q) => q[0])), Math.min(...B.map((q) => q[1])), Math.max(...B.map((q) => q[2])), Math.max(...B.map((q) => q[3]))];
    const lo = ax === 'x' ? 0 : 1, mid = new Map(list.map((c, i) => [c, (B[i][1 - lo] + B[i][3 - lo]) / 2]));
    edit(() => this.inOrder(list).forEach((c) => this.settle(c, (q) => { const d = where === 0 ? all[lo] - q[lo] : where === 2 ? all[lo + 2] - q[lo + 2] : (all[lo] + all[lo + 2]) / 2 - (q[lo] + q[lo + 2]) / 2, e = mid.get(c) - (q[1 - lo] + q[3 - lo]) / 2; return ax === 'x' ? [d, e] : [e, d]; })));
  },
  spread(ax) {
    const list = this.chosen(); if (list.length < 3) return UI.toast('Pick three or more layers with Select first');
    const lo = ax === 'x' ? 0 : 1, B = new Map(list.map((c) => [c, this.bounds(c)])), mid = (c) => (B.get(c)[lo] + B.get(c)[lo + 2]) / 2, row = list.slice().sort((a, b) => mid(a) - mid(b)), a = mid(row[0]), z = mid(row[row.length - 1]);
    const to = new Map(row.map((c, i) => [c, lerp(a, z, i / (row.length - 1))])), off = new Map(row.map((c) => [c, (B.get(c)[1 - lo] + B.get(c)[3 - lo]) / 2]));
    edit(() => this.inOrder(row).forEach((c) => this.settle(c, (q) => { const d = to.get(c) - (q[lo] + q[lo + 2]) / 2, e = off.get(c) - (q[1 - lo] + q[3 - lo]) / 2; return ax === 'x' ? [d, e] : [e, d]; })));
  },
  alignPanel(b) {
    const n = this.chosen().length, many = n > 1, key = (ic, label, fn) => h('button', { class: 'big', onclick: fn }, icon(ic), h('span', null, label));
    b.append(heading(many ? `Line up ${n} layers with each other` : 'Line up in the frame'),
      h('div', { class: 'trio' }, key('alL', 'Left', () => this.align('x', 0)), key('alC', 'Center', () => this.align('x', 1)), key('alR', 'Right', () => this.align('x', 2)), key('alT', 'Top', () => this.align('y', 0)), key('alM', 'Middle', () => this.align('y', 1)), key('alB', 'Bottom', () => this.align('y', 2))));
    if (many) b.append(heading('Space out evenly'), h('div', { class: 'duo' }, btn('Across', () => this.spread('x')), btn('Down', () => this.spread('y'))), line(btn('Center in the frame', () => { this.align('x', 1, true); this.align('y', 1, true); })));
    else b.append(note('To line several layers up with each other, tap Select in the main tools and pick them first.'));
  },

  /* ----- several at once ----- */
  group() {
    const list = [...UI.many].map(clipById).filter((c) => c && isVisual(c) && c.type !== 'adjust'); if (list.length < 2) return UI.toast('Pick two or more videos, photos, titles or shapes');
    const a = Math.min(...list.map((c) => c.start)), z = Math.max(...list.map(clipEnd)); let n;
    edit(() => { n = makeClip({ type: 'null', trackId: freeTrack('video', a, z - a), start: a, dur: z - a, name: 'Group' }); P.clips.push(n); for (const c of list) Space.link(c, n, clamp(Player.t, a, z)); UI.many = null; UI.sel = n.id; });
    UI.toast('Grouped. Move, turn or resize the group and everything in it goes along.');
  },
  addControl() { const c = clipById(UI.sel), a = c ? c.start : Player.t, d = c ? c.dur : 5; edit(() => { const n = makeClip({ type: 'null', trackId: freeTrack('video', a, d), start: a, dur: d }); P.clips.push(n); if (c && isVisual(c)) Space.link(c, n, clamp(Player.t, a, a + d)); UI.sel = n.id; }); UI.openPanel('transform'); },
  addCamera() {
    if (!projectDuration()) return UI.toast('Add a video or photo first');
    const cam = P.clips.find((c) => c.type === 'camera' && Player.t >= c.start && Player.t < clipEnd(c)); if (cam) { UI.select(cam.id); return UI.openPanel('transform'); }
    edit(() => { const top = P.tracks.find((t) => t.kind === 'video'), dur = projectDuration(), id = top.main || overlaps(top.id, 0, dur) ? addTrack('video').id : top.id; const c = makeClip({ type: 'camera', trackId: id, start: 0, dur }); P.clips.push(c); UI.sel = c.id; });
    UI.openPanel('transform');
  },

  /* ----- borrowing a look ----- */
  held: null,
  PARTS: [['fx', 'Effects and color', ['fx']], ['move', 'Position and size', ['x', 'y', 'scale', 'rot', 'opacity', 'sx', 'sy', 'skew', 'rx', 'ry', 'z', 'ax', 'ay', 'mb', 'fit', 'flip']], ['anim', 'Animation', ['animIn', 'animOut', 'animDur', 'animOutDur', 'animLoop', 'loopAmt', 'loopSpeed', 'wig', 'loop']], ['mask', 'Masks', ['masks']], ['blend', 'Blend', ['blend']], ['sound', 'Volume and audio effects', ['vol', 'fadeIn', 'fadeOut', 'pan', 'afx', 'pitch', 'duck', 'eq', 'comp']], ['text', 'Title style', ['text']], ['shape', 'Shape style', ['shape']]],
  take(c) { this.held = { from: layerName(c), c: clone(c) }; UI.toast('Look copied. Select another clip and tap Paste look.'); UI.toolbar(); },
  paste(list, parts) {
    const src = this.held.c; let n = 0;
    edit(() => { for (const c of list) { if (c.id === src.id) continue; n++; for (const [key, , fields] of this.PARTS) if (parts.has(key)) {
      if (key === 'text') { if (c.type === 'text' && src.type === 'text') c.text = { ...clone(src.text), str: c.text.str }; continue; }
      if (key === 'shape') { if (c.type === 'shape' && src.type === 'shape') c.shape = { ...clone(src.shape), kind: c.shape.kind, pts: c.shape.pts, w: c.shape.w, h: c.shape.h }; continue; }
      const mine = (k) => fields.includes(k) || (key === 'fx' && k.startsWith('fx.')) || (key === 'mask' && k.startsWith('mask.'));
      for (const k of Object.keys(c.kf)) if (mine(k)) delete c.kf[k];
      for (const f of fields) if (src[f] !== undefined) c[f] = clone(src[f]); else delete c[f];
      for (const [k, v] of Object.entries(src.kf)) if (mine(k)) c.kf[k] = clone(v);
    } if (!c.fx) c.fx = []; if (!c.afx) c.afx = []; } });
    UI.toast(n === 1 ? 'Look pasted' : `Look pasted to ${n} clips`);
  },
  pasteSheet(list) {
    if (!this.held) return;
    const src = this.held.c, has = { fx: src.fx.length, move: true, anim: true, mask: (src.masks || []).length, blend: true, sound: true, text: src.type === 'text', shape: src.type === 'shape' }, parts = new Set(['fx', 'text', 'shape'].filter((k) => has[k])); if (!parts.size) parts.add('move');
    Sheet.open({ title: `Paste from “${this.held.from}”`, sub: 'Choose what to bring over', build: (box) => {
      const grid = h('div', { class: 'duo' }); const draw = () => grid.replaceChildren(...this.PARTS.filter(([k]) => has[k]).map(([k, label]) => btn(label, () => { if (parts.has(k)) parts.delete(k); else parts.add(k); draw(); }, parts.has(k) ? 'on' : ''))); draw();
      box.append(grid, btn(list.length > 1 ? `Paste to ${list.length} clips` : 'Paste', () => { Sheet.close(); this.paste(list, parts); }, 'primary wide'));
    } });
  },
  /* swap the footage and keep everything done to it */
  replace(c) { UI.swap = c.id; UI.pick('fileMedia', 'swap'); }
};

/* ---------- how the picture is shown while you work ---------- */
const View = {
  loop: false, rate: 1,
  step(n) { Player.seek(Math.round((Player.t + n / P.fps) * P.fps) / P.fps); },
  panel(b) {
    const key = (ic, label, fn, on) => h('button', { class: 'big' + (on ? ' on' : ''), 'aria-label': label, onclick: fn }, icon(ic, ['play', 'pause'].includes(ic)), h('span', null, label));
    const G = Over.guides, tog = (k, label) => btn(label, () => { G[k] = !G[k]; Over.keep(); Over.draw(); UI.renderPanel(); }, G[k] ? 'on' : '');
    b.append(heading('Playback'), h('div', { class: 'five' }, key('start', 'Start', () => Player.seek(0)), key('left', '1 frame', () => this.step(-1)), key(Player.playing ? 'pause' : 'play', 'Play', () => Player.toggle()), key('right', '1 frame', () => this.step(1)), key('end', 'End', () => Player.seek(projectDuration()))),
      line(btn('Play in a loop', () => { this.loop = !this.loop; UI.renderPanel(); }, this.loop ? 'on' : '')),
      heading('Guides'), h('div', { class: 'duo' }, tog('thirds', 'Thirds'), tog('grid', 'Grid'), tog('center', 'Center lines'), tog('safe', 'Title safe area'), tog('social', 'TikTok, Reels, Shorts'), tog('box', 'Handles on layers')),
      G.social ? note('Red areas get covered by the app’s own buttons and captions. Keep faces and words out of them.') : null,
      heading('Preview sharpness'), chips([[0, 'Auto'], [540, 'Fast'], [960, 'Normal'], [1440, 'Sharp']], Player.fixed || 0, (v) => { Player.fixed = v; Player.quality = v || 960; Player.resize(); UI.renderPanel(); }), note('Only changes what you see while editing. Exports always use full quality. Pinch the picture with nothing selected to look closer.'),
      heading('This frame'), line(btn('Save this frame as a photo', () => this.still())));
  },
  async still() {
    if (!projectDuration()) return UI.toast('Add something first');
    UI.busy('Saving the frame');
    let blob = null;
    try { blob = await Exporter.still(Player.t); } catch (e) { UI.busy(null); return UI.toast(e.message || 'That frame couldn’t be saved'); }
    UI.busy(null);
    /* saving needs a fresh tap */
    const url = URL.createObjectURL(blob);
    Sheet.open({ title: 'Your frame', sub: `${fmtTime(Player.t)} · ${(blob.size / 1e6).toFixed(1)} MB`, build: (box) => box.append(h('img', { class: 'stillpic', src: url, alt: '' }), btn('Save photo', async () => { try { await saveFile(blob, (P.name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'Frame') + '.png'); Sheet.close(); UI.toast('Saved'); } catch (e) { if (e.code !== 'declined') UI.toast(e.message || 'Could not save here'); } }, 'primary wide')) });
  }
};
