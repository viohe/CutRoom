/* ---------- masks panel: cut a layer to any outline ---------- */
const Masks = {
  sel: null,
  wide: (c) => { const s = Space.size(c); return s[0] / s[1]; },
  add(c, pts, over) { const m = newMask(pts, over); edit(() => { c.masks = [...(c.masks || []), m]; }); this.sel = m.id; Over.spot = -1; UI.renderPanel(); Over.draw(); },
  /* stage points to fractions of the layer */
  toLayer(c, pts) { const inv = M3.inv(Over.place(c)), o = []; for (let i = 0; i < pts.length; i += 2) { const u = M3.at(inv, pts[i], pts[i + 1]); o.push(+u[0].toFixed(5), +u[1].toFixed(5)); } return o; },
  draw(c, free) { Over.startPen('mask', free, (pts) => { this.add(c, this.toLayer(c, pts)); }); },
  panel(b, c) {
    const list = c.masks || []; if (!list.some((m) => m.id === this.sel)) this.sel = list.length ? list[list.length - 1].id : null;
    if (Over.pen) {
      const pen = Over.pen; b.append(heading(pen.free ? 'Draw around it with your finger' : 'Tap points on the picture'), note(pen.free ? 'Lift your finger when you get back to where you started.' : `${pen.pts.length} ${pen.pts.length === 1 ? 'point' : 'points'} so far. Drag as you tap to curve the line.`),
        h('div', { class: 'trio' }, btn('Cancel', () => { Over.penStop(); UI.renderPanel(); }), pen.free ? null : btn('Undo point', () => { pen.pts.pop(); Over.spot = pen.pts.length - 1; Over.draw(); UI.renderPanel(); }), pen.free ? null : btn('Close it', () => { if (pen.pts.length > 2) Over.penClose(pen.pts.flat()); else UI.toast('Three points or more'); }, 'primary')));
      return;
    }
    b.append(heading('Add a mask'), h('div', { class: 'duo' }, btn('Draw with a finger', () => this.draw(c, true), 'primary'), btn('Pen: tap points', () => this.draw(c, false))), chips(Object.entries(MASK_SHAPES).map(([k, v]) => [k, v[0]]), '', (k) => this.add(c, MASK_SHAPES[k][1](this.wide(c)).map((v) => +v.toFixed(5)))));
    if (!list.length) return b.append(note('Only what is inside the mask shows. Masks can be softened, moved, animated and combined.'));
    const m = list.find((x) => x.id === this.sel), i = list.indexOf(m), path = `mask.${m.id}.pts`, lt = clamp(Player.t - c.start, 0, c.dur);
    b.append(heading('Masks on this layer'), chips(list.map((x, k) => [x.id, `Mask ${k + 1}`]), this.sel, (v) => { this.sel = v; Over.spot = -1; UI.renderPanel(); Over.draw(); }),
      chips(MASK_MODES, m.mode, (v) => edit(() => { m.mode = v; })), h('div', { class: 'trio' }, btn('Flip inside out', () => edit(() => { m.invert = !m.invert; }), m.invert ? 'on' : ''), btn(m.on === false ? 'Off' : 'On', () => edit(() => { m.on = m.on === false; }), m.on === false ? '' : 'on'), btn('Delete', () => edit(() => { c.masks = list.filter((x) => x !== m); for (const k of Object.keys(c.kf)) if (k.startsWith(`mask.${m.id}.`)) delete c.kf[k]; }), 'danger')));
    b.append(heading(`Mask ${i + 1}`)); for (const [k, [label, lo, hi, step, def]] of Object.entries(MASK_NUM)) b.append(kfRow(c, `mask.${m.id}.${k}`, label, lo, hi, step, k === 'opacity' || k === 'scale' || k === 'x' || k === 'y' ? fmtPct : k === 'rot' ? (v) => Math.round(v) + '°' : undefined, def, def));
    const on = kfNear(c, path, lt) >= 0, any = c.kf[path] && c.kf[path].length;
    b.append(heading('Its outline'), h('div', { class: 'duo' }, btn(on ? 'Outline keyframe: on' : any ? 'Add outline keyframe' : 'Animate the outline', () => edit(() => toggleKf(c, path, lt)), on ? 'on' : ''), Over.spot >= 0 ? btn('Corner or curve', () => this.bend(c, path, lt)) : null, Over.spot >= 0 ? btn('Delete point', () => this.drop(c, path), 'danger') : null),
      note('Drag a dot to reshape it. Tap the line to add a dot, or drag inside to move the whole mask.'));
    easingSection(b, c);
  },
  bend(c, path, lt) {
    const pts = valAt(c, path, lt).slice(), n = pts.length / 6, i = clamp(Over.spot, 0, n - 1) * 6, a = ((Over.spot + n - 1) % n) * 6, z = ((Over.spot + 1) % n) * 6, bent = pts[i] !== pts[i + 2] || pts[i + 1] !== pts[i + 3] || pts[i] !== pts[i + 4] || pts[i + 1] !== pts[i + 5];
    if (bent) { pts[i + 2] = pts[i + 4] = pts[i]; pts[i + 3] = pts[i + 5] = pts[i + 1]; } else { const tx = (pts[z] - pts[a]) / 5, ty = (pts[z + 1] - pts[a + 1]) / 5; pts[i + 2] = pts[i] - tx; pts[i + 3] = pts[i + 1] - ty; pts[i + 4] = pts[i] + tx; pts[i + 5] = pts[i + 1] + ty; }
    edit(() => setVal(c, path, lt, pts));
  },
  drop(c, path) {
    if (baseVal(c, path).length <= 18) return UI.toast('An outline needs at least three points');
    const i = Over.spot; Over.spot = -1; const cut = (q) => { const o = q.slice(); o.splice(i * 6, 6); return o; };
    edit(() => { setBase(c, path, cut(baseVal(c, path))); if (c.kf[path]) c.kf[path].forEach((f) => { f.v = cut(f.v); }); });
  }
};

/* ---------- shapes panel ---------- */
const SHAPE_READY = [['Solid color', { kind: 'full', fill: '#ffb02e' }], ['Gradient', { kind: 'full', paint: 'linear', fill: '#ff9438', fill2: '#7a2bff' }], ['Box', { kind: 'rect', w: 50, h: 34, r: 14 }], ['Circle', { kind: 'ellipse', w: 42, h: 42 }], ['Ring', { kind: 'arc', w: 46, h: 46, sw: 5 }], ['Line', { kind: 'line', w: 60, h: 0, sw: 1.6 }], ['Arrow', { kind: 'arrow', w: 46, h: 30, r: 12 }], ['Star', { kind: 'star', w: 46, h: 46, r: 8 }], ['Heart', { kind: 'heart', w: 42, h: 38, fill: '#ff4d6d' }], ['Triangle', { kind: 'poly', n: 3, w: 46, h: 46, r: 8 }], ['Hexagon', { kind: 'poly', n: 6, w: 44, h: 44, r: 6 }], ['Bubble', { kind: 'bubble', w: 60, h: 40, r: 22, fill: '#ffffff' }], ['Plus', { kind: 'cross', w: 34, h: 34, r: 10 }], ['Check', { kind: 'check', w: 30, h: 26, sw: 6, fill: '#4cd07d' }], ['Lightning', { kind: 'bolt', w: 30, h: 48, r: 6 }], ['Drop', { kind: 'drop', w: 34, h: 44, fill: '#4fb8ff' }],
  ['Burst', { kind: 'line', w: 14, h: 0, sw: 1.4, reps: 12, rdx: 0, rdy: 0, rrot: 30 }], ['Dots', { kind: 'ellipse', w: 6, h: 6, reps: 7, rdx: 10 }], ['Frame', { kind: 'rect', w: 88, h: 88, paint: 'none', sw: 1.6, r: 6 }], ['Progress ring', { kind: 'arc', w: 40, h: 40, sw: 6, from: 0, to: 70 }]];
const Shapes = {
  add(over) {
    const start = Player.t, dur = over.kind === 'full' ? Math.max(3, Math.min(5, projectDuration() - start || 5)) : 4;
    edit(() => { const c = makeClip({ type: 'shape', trackId: freeTrack('video', start, dur), start, dur, animIn: over.kind === 'full' ? 'none' : 'pop', animDur: 0.4, shape: { ...SHAPE_DEFAULT, ...over } }); P.clips.push(c); UI.sel = c.id; });
    Player.seek(start + 0.5); UI.openPanel('shape');
  },
  /* a drawn shape, in shape units */
  draw(free) {
    const [W, H] = Space.frame(), f = Over.frame(), u = Math.min(W, H) / 100;
    Over.startPen('shape', free, (pts) => { const o = []; for (let i = 0; i < pts.length; i += 2) o.push(+((((pts[i] - f.x) / f.w - 0.5) * W) / u).toFixed(3), +((((pts[i + 1] - f.y) / f.h - 0.5) * H) / u).toFixed(3)); this.add({ kind: 'pen', pts: o, w: 100, h: 100 }); });
  },
  picker(b) {
    if (Over.pen) return Masks.panel(b, {});
    b.append(heading('Draw your own'), h('div', { class: 'duo' }, btn('Draw with a finger', () => this.draw(true), 'primary'), btn('Pen: tap points', () => this.draw(false))));
    PV.prepare();
    b.append(heading('Shapes'), PV.grid(SHAPE_READY.map(([name, s]) => PV.tile(name, { shape: s }, false, () => this.add(s)))));
    b.append(heading('For moving things together'), h('div', { class: 'duo' }, btn('Camera', () => Layers.addCamera()), btn('Control layer', () => Layers.addControl())), note('A camera moves over every layer below it. A control layer is invisible: let other layers follow it to move them as one.'));
  },
  panel(b, c) {
    const S = c.shape, tab = UI.shapeTab || 'Look', num = (k) => { const [label, lo, hi, step] = SHAPE_NUM[k]; return kfRow(c, 'shape.' + k, label, lo, hi, step, ['r', 'inner', 'from', 'to', 'shift', 'rscale', 'rfade'].includes(k) ? (v) => Math.round(v) + '%' : ['angle', 'rrot'].includes(k) ? (v) => Math.round(v) + '°' : undefined, SHAPE_DEFAULT[k], SHAPE_DEFAULT[k]); };
    const color = (label, key) => h('label', { class: 'line' }, h('input', { type: 'color', value: S[key], 'aria-label': label, oninput: (e) => { liveStart(); S[key] = e.target.value; Player.dirty = true; }, onchange: () => { liveEnd(); UI.refresh(); saveSoon(); } }), label);
    b.append(h('div', { class: 'tabs' }, ['Look', 'Size', 'Line drawing', 'Copies', 'Change shape'].map((k) => btn(k, () => { UI.shapeTab = k; UI.renderPanel(); }, k === tab ? 'on' : ''))));
    if (tab === 'Look') {
      b.append(heading('Fill'), chips([['solid', 'Color'], ['linear', 'Gradient'], ['radial', 'Round gradient'], ['none', 'None']], S.paint, (v) => edit(() => { S.paint = v; if (v === 'none' && !S.sw) S.sw = 2; })), S.paint === 'none' ? null : line(color('Color', 'fill'), S.paint === 'solid' ? null : color('Second color', 'fill2')), S.paint === 'linear' ? num('angle') : null,
        heading('Line'), num('sw'), num('dash'), line(color('Line color', 'stroke')), chips([['round', 'Round ends'], ['butt', 'Flat ends'], ['square', 'Square ends']], S.cap, (v) => edit(() => { S.cap = v; })));
    } else if (tab === 'Size') { if (S.kind === 'full') b.append(note('This one always fills the frame.')); else b.append(heading('Size'), num('w'), num('h'), ['ellipse', 'arc', 'line', 'check', 'heart', 'drop', 'pen'].includes(S.kind) ? null : num('r'), S.kind === 'poly' || S.kind === 'star' ? num('n') : null, S.kind === 'star' ? num('inner') : null); if (S.kind === 'pen') b.append(note('Drag the dots on the picture to reshape it. Tap the line to add one.')); }
    else if (tab === 'Line drawing') b.append(heading('Draw the line on or off'), num('from'), num('to'), num('shift'), note('Works on the outline. Turn up the line width under Look first.'), h('div', { class: 'duo' }, btn('Draw on', () => { edit(() => { if (!S.sw && S.kind !== 'arc') S.sw = 2; c.kf['shape.to'] = [{ t: 0, v: 0, e: 'easeInOut' }, { t: Math.min(1.2, c.dur * 0.6), v: 100, e: 'linear' }]; }); preview(c.start, Math.min(2, c.dur)); }), btn('Run around', () => { edit(() => { if (!S.sw && S.kind !== 'arc') S.sw = 2; S.from = 0; S.to = 25; delete c.kf['shape.to']; c.kf['shape.shift'] = [{ t: 0, v: 0, e: 'linear' }, { t: 1.6, v: 100, e: 'linear' }]; c.loop = { ...c.loop, 'shape.shift': 'cycle' }; }); preview(c.start, Math.min(3, c.dur)); })));
    else if (tab === 'Copies') b.append(heading('Repeat the shape'), num('reps'), num('rdx'), num('rdy'), num('rrot'), num('rscale'), num('rfade'));
    else b.append(chips(Object.entries(SHAPE_KINDS).filter(([k]) => k !== 'pen' || S.pts), S.kind, (v) => edit(() => { S.kind = v; })));
    if (tab !== 'Change shape') easingSection(b, c);
  }
};
