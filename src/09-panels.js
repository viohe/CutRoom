/* ---------- controls ---------- */
const fmtPct = (v) => Math.round(v * 100) + '%';
const fmtNum = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2));
const fmtSec = (v) => v.toFixed(2) + 's';
const note = (text) => h('p', { class: 'note' }, text);
const heading = (text) => h('h3', null, text);
const btn = (label, fn, cls) => h('button', { onclick: fn, class: cls }, label);
const line = (...kids) => h('div', { class: 'line' }, ...kids);
/* choices in even columns: as many as the longest word allows, and never one stretched out alone */
const chipCols = (labels) => { const n = labels.length, long = Math.max(0, ...labels.map((s) => String(s).length)), most = long <= 6 ? 4 : long <= 11 ? 3 : 2; if (n <= most) return n; for (let c = most; c > 1; c--) if (n % c === 0) return c; return most; };
const chips = (options, current, pick) => h('div', { class: 'chips', style: `grid-template-columns:repeat(${chipCols(options.map((o) => o[1]))},minmax(0,1fr))` }, options.map(([v, label]) => btn(label, () => pick(v), v === current ? 'on' : '')));
const kfSignature = (c) => 'k' + Object.values(c.kf).flat().filter((f) => Math.abs(f.t - (Player.t - c.start)) < 0.05).length;

function rangeInput(o, label) {
  const input = h('input', { type: 'range', min: o.min, max: o.max, step: o.step, 'aria-label': label });
  const out = h('button', { class: 'val', 'aria-label': label + ', tap to type' });
  const fmt = o.fmt || fmtNum;
  const show = () => { const v = o.get(); input.value = v; out.textContent = fmt(v); };
  out.addEventListener('click', () => {
    const d = o.disp || (fmt === fmtPct ? { to: (v) => v * 100, from: (v) => v / 100, unit: '%', step: 1 } : { to: (v) => v, from: (v) => v, unit: fmt === fmtSec ? 's' : '', step: o.step });
    let last = null;
    liveStart(); UI.sliding = true;
    Pad.open({ label, value: d.to(o.get()), min: d.to(o.min), max: d.to(o.max), step: d.step, unit: d.unit, def: o.def === undefined ? undefined : d.to(o.def),
      apply: (v) => { last = d.from(v); if (o.set) o.set(last); out.textContent = fmt(last); input.value = last; Player.dirty = true; },
      done: () => { UI.sliding = false; if (o.after && last !== null) o.after(last); liveEnd(); $('btnUndo').disabled = !hist.undo.length; saveSoon(); UI.refreshTimeline(); Player.resync(); } });
  });
  input.addEventListener('input', () => {
    liveStart(); UI.sliding = true;
    const v = parseFloat(input.value);
    if (o.set) o.set(v);
    out.textContent = fmt(v);
    Player.dirty = true;
  });
  input.addEventListener('change', () => {
    UI.sliding = false;
    if (o.after) o.after(parseFloat(input.value));
    liveEnd();
    $('btnUndo').disabled = !hist.undo.length;
    saveSoon(); UI.refreshTimeline(); Player.resync();
  });
  show();
  return { input, out, show };
}
function slider(label, o) {
  const r = rangeInput(o, label);
  return h('div', { class: 'row' }, h('label', null, label), r.input, r.out);
}
/* a slider with keyframe buttons. `path` may be a function that creates the property on first use */
function kfRow(c, path, label, min, max, step, fmt, fallback = 0, def) {
  const lt = () => clamp(Player.t - c.start, 0, c.dur);
  const peek = () => (typeof path === 'function' ? path(false) : path);
  const make = () => (typeof path === 'function' ? path(true) : path);
  const r = rangeInput({ min, max, step, fmt, def: def !== undefined ? def : fallback, get: () => (peek() ? valAt(c, peek(), lt()) : fallback), set: (v) => setVal(c, make(), lt(), v) }, label);
  const jump = (dir) => {
    /* keyframes outside the clip (left over from a split or trim) still shape it but aren't visited */
    const list = (c.kf[peek()] || []).map((f) => f.t).filter((t) => t >= -0.04 && t <= c.dur + 0.04 && (dir < 0 ? t < lt() - 0.04 : t > lt() + 0.04));
    if (list.length) { Player.seek(c.start + clamp(dir < 0 ? list[list.length - 1] : list[0], 0, c.dur - 0.001)); UI.renderPanel(); }
  };
  const dia = h('button', { 'aria-label': 'Keyframe ' + label, onclick: () => edit(() => toggleKf(c, make(), lt())) }, icon('diamond'));
  const prev = h('button', { 'aria-label': 'Previous keyframe', onclick: () => jump(-1) }, icon('left'));
  const next = h('button', { 'aria-label': 'Next keyframe', onclick: () => jump(1) }, icon('right'));
  const mark = () => {
    const p = peek(), has = !!(p && c.kf[p] && c.kf[p].length);
    dia.className = (has ? 'anim ' : '') + (has && kfNear(c, p, lt()) >= 0 ? 'here' : '');
    prev.disabled = next.disabled = !has;
  };
  mark();
  UI.live.push(() => { r.show(); mark(); });
  return h('div', { class: 'row kf' }, h('label', null, label), r.input, r.out, h('div', { class: 'kfbtns' }, prev, dia, next));
}
function curveEditor(c, keys) {
  const W = 680, H = 280, pad = 24;
  const cv = h('canvas', { class: 'graph', width: W, height: H, 'aria-label': 'Easing curve. Drag the two dots.' });
  const e = [...(Array.isArray(keys[0].e) ? keys[0].e : EASES[keys[0].e] || EASES.linear)];
  const X = (v) => pad + v * (W - pad * 2), Y = (v) => H - pad - ((v + 0.3) / 1.6) * (H - pad * 2);
  const draw = () => {
    const g = cv.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.strokeStyle = '#2b3342'; g.lineWidth = 2; g.strokeRect(X(0), Y(1), X(1) - X(0), Y(0) - Y(1));
    g.strokeStyle = '#95a0b4'; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(e[0]), Y(e[1])); g.moveTo(X(1), Y(1)); g.lineTo(X(e[2]), Y(e[3])); g.stroke();
    g.strokeStyle = '#ffb224'; g.lineWidth = 5; g.beginPath(); g.moveTo(X(0), Y(0)); g.bezierCurveTo(X(e[0]), Y(e[1]), X(e[2]), Y(e[3]), X(1), Y(1)); g.stroke();
    g.fillStyle = '#eef1f6';
    for (const i of [0, 2]) { g.beginPath(); g.arc(X(e[i]), Y(e[i + 1]), 13, 0, TAU); g.fill(); }
  };
  draw();
  cv.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    const at = (p) => { const r = cv.getBoundingClientRect(); return [((p.clientX - r.left) / r.width) * W, ((p.clientY - r.top) / r.height) * H]; };
    const [px, py] = at(ev);
    const i = Math.hypot(px - X(e[0]), py - Y(e[1])) < Math.hypot(px - X(e[2]), py - Y(e[3])) ? 0 : 2;
    UI.drag(ev.pointerId, (p) => {
      const [x, y] = at(p);
      e[i] = clamp((x - pad) / (W - pad * 2), 0, 1);
      e[i + 1] = clamp(((H - pad - y) / (H - pad * 2)) * 1.6 - 0.3, -0.3, 1.3);
      draw();
    }, () => edit(() => keys.forEach((k) => { k.e = [...e]; })));
  });
  return cv;
}
function easingSection(b, c) {
  if (!Object.keys(c.kf).length) { b.append(note('Tap the diamond to set a keyframe, move the white line, then change the value. The clip animates between the two.')); return; }
  UI.kfSig = kfSignature(c);
  const lt = Player.t - c.start;
  const here = Object.values(c.kf).flat().filter((f) => Math.abs(f.t - lt) < 0.05);
  b.append(heading('Keyframe easing'));
  if (!here.length) { b.append(note('Use the arrows to jump to a keyframe, then choose how it moves to the next one.')); return; }
  const cur = Array.isArray(here[0].e) ? '' : here[0].e;
  b.append(chips([['linear', 'Straight'], ['easeIn', 'Ease in'], ['easeOut', 'Ease out'], ['easeInOut', 'Smooth'], ['hold', 'Jump'], ['over', 'Overshoot'], ['snap', 'Snap'], ['slowmo', 'Linger']], cur, (v) => edit(() => here.forEach((k) => { k.e = v; }))), curveEditor(c, here));
}
function mediaGrid(assets, onTap, checked) {
  return h('div', { class: 'pick' }, assets.map((a) => {
    const rt = MEDIA.get(a.id), thumb = rt && rt.thumbs[0];
    return h('label', null,
      thumb ? h('img', { src: thumb.src, alt: '' }) : h('div', { class: 'ph' }),
      checked ? h('input', { type: 'checkbox', checked: checked(a), onchange: (e) => onTap(a, e.target.checked) }) : null,
      a.name,
      checked ? null : h('button', { style: 'position:absolute;inset:0 0 auto;height:76px;opacity:0', 'aria-label': 'Add ' + a.name, onclick: () => onTap(a) }));
  }));
}
const assetList = (kind) => Object.values(P.assets).filter((a) => MEDIA.has(a.id) && (kind === 'audio' ? a.kind === 'audio' && !a.sfx : a.kind !== 'audio'));
function preview(from, secs) {
  Player.seek(from);
  Player.play();
  const token = Player.token;
  setTimeout(() => { if (Player.token === token) { Player.pause(); } }, secs * 1000 + 350);
}
async function importLut(file) {
  try {
    const id = uid('l'), lut = parseCube(await file.text());
    LUTS.set(id, lut);
    try { if (!Saver.off) await Store.put('kv', 'lut:' + id, lut); }
    catch (e) { Saver.media = 'That colour table works now but couldn’t be stored, so import it again after you close CutRoom.'; UI.saveState(); }
    const c = clipById(UI.sel);
    if (!c) return;
    edit(() => { c.fx = c.fx.filter((f) => f.type !== 'lut'); const f = makeFx('lut'); f.lut = id; f.name = file.name.replace(/\.cube$/i, ''); c.fx.push(f); });
  } catch (e) { UI.toast(e.message); }
}

/* ---------- speed ramps ---------- */
const RAMPS = {
  velocity: ['Velocity', [[0, 3], [0.28, 3], [0.5, 0.35], [0.8, 0.35], [1, 3]]],
  hit: ['Hit', [[0, 1], [0.3, 3.5], [0.5, 0.25], [0.7, 3.5], [1, 1]]],
  up: ['Speed up', [[0, 0.35], [0.25, 0.4], [0.5, 0.7], [0.75, 1.6], [1, 3.5]]],
  down: ['Slow down', [[0, 3.5], [0.25, 1.6], [0.5, 0.7], [0.75, 0.4], [1, 0.35]]],
  bullet: ['Bullet time', [[0, 2.2], [0.3, 0.25], [0.5, 0.2], [0.7, 0.25], [1, 2.2]]],
  flash: ['Flash in', [[0, 6], [0.2, 1], [0.5, 1], [0.8, 1], [1, 1]]]
};
let keepLength = false;

/* ---------- beats ---------- */
function beatSource() {
  const sel = clipById(UI.sel);
  if (sel && audible(sel)) return sel;
  return P.clips.filter((c) => audible(c) && trackOf(c).kind === 'audio').sort((a, b) => b.dur - a.dur)[0];
}
function localOfSource(c, st) {
  const off = c.reverse ? c.srcIn + srcLen(c) - st : st - c.srcIn;
  if (off < 0 || off > srcLen(c)) return null;
  let lo = 0, hi = c.dur;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (srcOffset(c, m) < off) lo = m; else hi = m; }
  return lo;
}
/* beats of an asset's sound. Long files are only analysed over from..to; times are relative to `from`. */
async function beatsOf(assetId, from, to) {
  const rt = MEDIA.get(assetId);
  if (!rt.lazy) return { ...detectBeats(rt.audio), from: 0 };
  const end = Math.min(rt.lazy.duration, to, from + 600);
  return { ...detectBeats(await decodeRange(rt.blob, rt.lazy, from, end)), from };
}
async function findBeats() {
  const c = beatSource();
  if (!c) return UI.toast('Add a song first (Music)');
  UI.busy('Listening for the beat');
  await sleep(50);
  const { bpm, beats, from } = await beatsOf(c.assetId, c.srcIn, c.srcIn + srcLen(c));
  UI.busy(null);
  if (!beats.length) return UI.toast('No steady beat found');
  edit(() => {
    P.markers = P.markers.filter((m) => m.kind !== 'beat');
    for (const st of beats) { const lt = localOfSource(c, st + from); if (lt !== null && lt < c.dur) P.markers.push({ t: c.start + lt, kind: 'beat' }); }
    P.markers.sort((a, b) => a.t - b.t);
  });
  UI.toast(`About ${bpm} BPM. ${P.markers.length} beats marked.`);
}
function cutOnBeats(every, zoom) {
  if (!P.markers.length) return UI.toast('Find the beats first');
  const marks = P.markers.filter((_, i) => i % every === 0).map((m) => m.t);
  edit(() => {
    for (const t of marks) { const c = clipsOn(mainTrack().id).find((q) => t > q.start + 0.15 && t < clipEnd(q) - 0.15); if (c) splitClip(c, t); }
    if (zoom) clipsOn(mainTrack().id).forEach((c, i) => { if (!c.kf.scale) c.scale = i % 2 ? 1.18 : 1; });
  });
}
function snapCutsToBeats() {
  if (!P.markers.length) return UI.toast('Find the beats first');
  if (!P.ripple) return UI.toast('Turn on the magnetic main track in project settings first');
  const marks = P.markers.map((m) => m.t);
  edit(() => {
    let cur = 0;
    for (const c of clipsOn(mainTrack().id)) {
      c.start = cur;
      const end = cur + c.dur, ok = marks.filter((t) => t >= cur + 0.25);
      if (ok.length) {
        const best = ok.reduce((a, b) => (Math.abs(b - end) < Math.abs(a - end) ? b : a));
        let n = trimClip(c, 'end', best - end);
        if (Math.abs(clipEnd(n) - best) > 0.02) { const earlier = ok.filter((t) => t <= clipEnd(n) + 0.001).pop(); if (earlier) n = trimClip(c, 'end', earlier - end); }
        Object.assign(c, n);
      }
      cur += c.dur;
    }
  });
}

/* ---------- voiceover ---------- */
const Voice = {
  rec: null, along: true,
  async toggle() {
    if (this.rec) return this.stop();
    AudioEngine.ensure();
    let stream;
    try {
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) { /* optional */ }
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) { return UI.toast('No microphone here. Allow the mic, or record in Voice Memos and add the file under Music.'); }
    const mr = new MediaRecorder(stream), parts = [], start = Player.t;
    mr.ondataavailable = (e) => parts.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      this.rec = null; Player.pause();
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* optional */ }
      UI.busy('Saving the recording');
      try { const meta = await addAsset(new Blob(parts, { type: mr.mimeType }), 'Voiceover', 'audio'); edit(() => addAudioClip(meta, { start, voice: true, free: true })); }
      catch (e) { UI.toast('That recording could not be read'); }
      UI.busy(null);
    };
    this.rec = mr; mr.start();
    UI.renderPanel();
    if (this.along) Player.play();
  },
  stop() { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); }
};

/* ---------- effect stacks kept for every project ---------- */
const Presets = {
  list: [],
  async load() { try { this.list = (await Store.get('kv', 'presets')) || []; } catch (e) { /* none yet */ } },
  keep() { if (Saver.off) return UI.toast('Nothing can be stored here right now'); Store.put('kv', 'presets', this.list).catch((e) => UI.toast(storageMessage(e))); },
  save(c) {
    const kf = Object.fromEntries(Object.entries(c.kf).filter(([k]) => k.startsWith('fx.')).map(([k, v]) => [k, clone(v)]));
    Sheet.name({ title: 'Name this preset', value: 'My look ' + (this.list.length + 1), label: 'Preset name', done: (name) => { this.list.unshift({ id: uid('s'), name, fx: clone(c.fx), kf }); this.keep(); UI.fxCat = 'Saved'; UI.fxFind = ''; UI.toast('Saved. It’s in the Saved tab, in every project.'); UI.renderPanel(); } });
  },
  /* fresh ids, so the same preset can be used twice on one clip */
  use(c, s) { for (const f of s.fx) { const id = uid('f'); c.fx.push({ ...clone(f), id }); for (const [k, v] of Object.entries(s.kf || {})) if (k.startsWith(`fx.${f.id}.`)) c.kf[k.replace(f.id, id)] = clone(v); UI.fxSel = id; } },
  menu(s) { Sheet.open({ title: s.name, sub: `${s.fx.length} ${s.fx.length === 1 ? 'effect' : 'effects'}`, rows: [{ icon: 'edit', label: 'Rename', fn: () => Sheet.name({ title: 'Rename preset', value: s.name, label: 'Preset name', done: (v) => { s.name = v; this.keep(); UI.renderPanel(); } }) }, { icon: 'trash', label: 'Delete preset', danger: true, fn: () => { this.list = this.list.filter((x) => x !== s); this.keep(); UI.renderPanel(); } }] }); }
};

/* ---------- panels ---------- */
const PANELS = {
  add: { title: 'Add', render(b) {
    b.append(line(btn('Choose videos or photos', () => UI.pick('fileMedia', 'main'), 'primary'), btn('Add as overlay', () => UI.pick('fileMedia', 'overlay'))));
    const media = assetList('visual');
    if (media.length) b.append(heading('In this project. Tap to add again'), mediaGrid(media, (a) => { edit(() => addMainClip(a)); UI.toast('Added to the end of the main track'); }));
  } },
  music: { title: 'Music', render(b) {
    b.append(line(btn('Choose a song or video', () => UI.pick('fileAudio', 'music'), 'primary')), note('Pick an MP3 or M4A from Files, or a video to use its sound. Apple Music songs are locked and won’t open.'));
    const songs = assetList('audio');
    if (songs.length) b.append(heading('In this project'), h('div', { class: 'list' }, songs.map((a) => h('button', { class: 'item', onclick: () => { edit(() => addAudioClip(a)); UI.toast('Added at the white line'); } }, h('div', null, h('b', null, a.name), h('span', null, fmtTime(a.duration)))))));
  } },
  sfx: { title: 'Sound effects', render(b) {
    b.append(note('Each one is added where the white line is.'), h('div', { class: 'list' }, Object.entries(SFX).map(([key, [name, desc, make]]) => h('div', { class: 'item' },
      h('div', null, h('b', null, name), h('span', null, desc)),
      btn('Hear', () => AudioEngine.audition(make())),
      btn('Add', async () => {
        let meta = Object.values(P.assets).find((a) => a.sfx === key && MEDIA.has(a.id));
        if (!meta) { meta = await addAsset(wavBlob(make()), name, 'audio'); meta.sfx = key; }
        edit(() => addAudioClip(meta, { start: Player.t, free: true }));
        UI.toast(name + ' added');
      }, 'primary')))));
  } },
  text: { title: 'Text', clip: true, render(b, c) {
    if (c.type !== 'text') return b.append(note('Select a text clip.'));
    const T = c.text, tabs = ['Styles', 'Font', 'Color', 'Edges', 'Box', 'Shape'], tab = tabs.includes(UI.textTab) ? UI.textTab : 'Styles';
    const area = h('textarea', { rows: 2, 'aria-label': 'Text', placeholder: 'Your words' });
    area.value = T.str;
    area.addEventListener('input', () => { liveStart(); T.str = area.value; Player.dirty = true; saveSoon(); });
    area.addEventListener('change', () => { liveEnd(); UI.refresh(); saveSoon(); });
    const color = (label, key) => h('label', { class: 'line swatch' }, h('input', { type: 'color', 'aria-label': label, value: T[key] || TEXT_DEFAULT[key] || T.color, oninput: (e) => { liveStart(); T[key] = e.target.value; Player.dirty = true; }, onchange: () => { liveEnd(); UI.refresh(); saveSoon(); } }), label);
    const base = (k) => (k === 'boxOpacity' ? oldBox(T) : TEXT_DEFAULT[k]);
    const num = (k, name) => { const [label, lo, hi, step] = TEXT_NUM[k]; if (T[k] === undefined) T[k] = base(k); return kfRow(c, 'text.' + k, name || label, lo, hi, step, hi === 1 ? fmtPct : ['slant', 'angle'].includes(k) ? (v) => Math.round(v) + '°' : undefined, base(k), base(k)); };
    b.append(area, h('div', { class: 'tabs' }, tabs.map((k) => btn(k, () => { UI.textTab = k; UI.renderPanel(); }, k === tab ? 'on' : ''))));
    if (tab === 'Styles') { PV.prepare(); return b.append(PV.grid(Object.entries(TEXT_PRESETS).map(([k, v]) => PV.tile(v[0], { text: k }, false, () => edit(() => { c.text = textPreset(k, c.text.str); for (const q of Object.keys(c.kf)) if (q.startsWith('text.')) delete c.kf[q]; }))))); }
    if (tab === 'Font') { Fonts.need(Object.keys(FONTS)); return b.append(h('div', { class: 'fonts list' }, Object.keys(FONTS).map((f) => h('button', { class: f === T.font ? 'on' : '', 'aria-label': f, style: `font-family:${FONTS[f]};font-weight:${FONT_WEIGHT[f] || 400}`, onclick: () => edit(() => { T.font = f; }) }, f === 'System' ? 'iPhone' : f)))); }
    if (tab === 'Color') b.append(heading('Letters'), chips([['solid', 'One color'], ['linear', 'Gradient'], ['hollow', 'Hollow']], T.hollow ? 'hollow' : T.paint, (v) => edit(() => { T.hollow = v === 'hollow'; if (T.hollow) { if (!T.stroke) T.stroke = 2; } else T.paint = v; })),
      ...(T.hollow ? [note('Only the outline shows. Its width and color are under Edges.')] : [line(color('Color', 'color'), T.paint === 'linear' ? color('Second color', 'color2') : null), T.paint === 'linear' ? num('angle') : null]).filter(Boolean));
    if (tab === 'Edges') b.append(heading('Outline'), num('stroke', 'Width'), num('stroke2', 'Second'), line(color('Outline', 'strokeColor'), color('Second', 'stroke2Color')),
      heading('Shadow'), num('shadow', 'Strength'), num('shadowX', 'Across'), num('shadowY', 'Down'), num('shadowBlur', 'Softness'), line(color('Shadow color', 'shadowColor')),
      heading('Glow'), num('glow', 'Strength'), line(...[color('Glow color', 'glowColor'), T.glowColor ? btn('Match the letters', () => edit(() => { T.glowColor = ''; })) : null].filter(Boolean)));
    if (tab === 'Box') b.append(heading('Behind the words'), chips([['none', 'None'], ['box', 'Each line'], ['block', 'One box']], T.bg, (v) => edit(() => { T.bg = v; })), ...(T.bg === 'none' ? [] : [line(color('Box color', 'bgColor')), num('boxOpacity', 'Strength'), num('boxPad', 'Size'), num('boxRound', 'Corners')]));
    if (tab === 'Shape') b.append(heading('Size and spacing'), num('size'), num('spacing', 'Letters apart'), num('lead', 'Lines apart'), heading('Bend and lean'), num('curve'), num('slant'), heading('Layout'), chips([['left', 'Left'], ['center', 'Center'], ['right', 'Right']], T.align, (v) => edit(() => { T.align = v; })), h('div', { class: 'duo' }, btn('All caps', () => edit(() => { T.upper = !T.upper; }), T.upper ? 'on' : ''), btn('Position and 3D', () => UI.openPanel('transform'))));
    easingSection(b, c);
  } },
  fx: { title: 'Effects', clip: true, render(b, c) {
    const cats = ['Saved', ...FX_CATS]; if (!cats.includes(UI.fxCat)) UI.fxCat = c.type === 'text' || c.type === 'shape' ? 'Layer styles' : 'Blur';
    PV.prepare();
    const add = (type) => { edit(() => { const f = makeFx(type); c.fx.push(f); UI.fxSel = f.id; }); UI.toast(FX[type].name + ' added. Its controls are below.'); };
    const tile = ([type, d]) => PV.tile(d.name, { fx: type }, c.fx.some((f) => f.type === type), () => add(type));
    const tiles = h('div', { class: 'list tilebox' }), tabs = h('div', { class: 'tabs' }, cats.map((k) => btn(k, () => { UI.fxCat = k; UI.renderPanel(); }, k === UI.fxCat ? 'on' : '')));
    const find = h('input', { type: 'search', class: 'find', placeholder: 'Search effects', 'aria-label': 'Search effects', autocomplete: 'off' }); find.value = UI.fxFind || '';
    const draw = () => {
      const q = (UI.fxFind || '').trim().toLowerCase(); tabs.hidden = !!q;
      if (q) { const list = Object.entries(FX).filter(([, d]) => !d.hidden && (d.name + ' ' + d.cat).toLowerCase().includes(q)); return tiles.replaceChildren(list.length ? PV.grid(list.map(tile)) : note('Nothing by that name. Try “glow”, “shake” or “film”.')); }
      if (UI.fxCat === 'Saved') return tiles.replaceChildren(...(Presets.list.length ? [PV.grid(Presets.list.map((s) => { const el = PV.tile(s.name, { stack: s.id }, false, () => { edit(() => Presets.use(c, s)); UI.toast(s.name + ' added'); }); onHold(el, () => Presets.menu(s)); return el; })), note('Hold one to rename or delete it.')] : [note('Set up some effects you like, tap “Save as a preset” under them, and they show up here in every project.')]));
      tiles.replaceChildren(PV.grid(Object.entries(FX).filter(([, d]) => d.cat === UI.fxCat && !d.hidden).map(tile)));
    };
    find.addEventListener('input', () => { UI.fxFind = find.value; draw(); }); draw();
    b.append(h('label', { class: 'findrow foot' }, icon('search'), find), tabs, tiles);
    if (!c.fx.length) return b.append(h('p', { class: 'note foot' }, 'Effects stack from top to bottom. Every number can be typed and animated.'));
    if (UI.fxSel !== '' && !c.fx.some((f) => f.id === UI.fxSel)) UI.fxSel = c.fx[c.fx.length - 1].id;
    b.append(heading('On this clip'));
    c.fx.forEach((f, i) => {
      const d = FX[f.type];
      if (!d) return; // saved by a newer version
      const open = f.id === UI.fxSel, move = (dir) => edit(() => { c.fx.splice(i, 1); c.fx.splice(i + dir, 0, f); });
      const card = h('div', { class: 'fxcard' + (f.on ? '' : ' off') }, h('div', null, h('button', { class: 'fxname', 'aria-expanded': open ? 'true' : 'false', onclick: () => { UI.fxSel = open ? '' : f.id; UI.renderPanel(); Over.draw(); } }, icon(open ? 'down' : 'right'), h('b', null, f.name || d.name)),
        h('button', { class: 'mini' + (f.on ? '' : ' on'), 'aria-label': (f.on ? 'Turn off ' : 'Turn on ') + d.name, onclick: () => edit(() => { f.on = !f.on; }) }, icon(f.on ? 'eye' : 'eyeoff')),
        h('button', { class: 'mini danger', 'aria-label': 'Remove ' + d.name, onclick: () => edit(() => { c.fx.splice(i, 1); for (const k of Object.keys(c.kf)) if (k.startsWith(`fx.${f.id}.`)) delete c.kf[k]; }) }, icon('trash'))));
      b.append(card);
      if (!open) return;
      if (Over.points(f).length) card.append(note('Drag the dots on the picture to place it.'));
      if (d.feedback) card.append(note('Trails build up while the video plays and in the export.'));
      if (d.hidden && ['wheels', 'curves', 'hsl'].includes(f.type)) { card.append(line(btn('Edit in Color', () => { UI.colorTab = { wheels: 'Wheels', curves: 'Curves', hsl: 'Mixer' }[f.type]; UI.openPanel('color'); }))); }
      else for (const [key, label, min, max, dflt] of d.params) {
        if (d.choices && d.choices[key]) card.append(h('div', { class: 'row pickrow' }, h('label', null, label), h('select', { 'aria-label': label, onchange: (e) => edit(() => { f.p[key] = +e.target.value; }) }, d.choices[key].map((n, j) => h('option', { value: j, selected: j === Math.round(f.p[key]) }, n)))));
        else card.append(kfRow(c, `fx.${f.id}.${key}`, label, min, max, max - min > 20 ? 1 : 0.01, undefined, 0, dflt));
      }
      if (f.color) card.append(h('div', { class: 'row' }, h('label', null, f.type === 'chroma' ? 'Key color' : f.type === 'swapcolor' ? 'Color to change' : 'Color'), h('input', { type: 'color', value: f.color, 'aria-label': 'Color', oninput: (e) => { liveStart(); f.color = e.target.value; Player.dirty = true; }, onchange: () => { liveEnd(); UI.refresh(); saveSoon(); } })));
      card.append(line(...[d.pulse !== undefined ? btn('Pulse on beats', () => { edit(() => { f.beat = !f.beat; }); }, f.beat ? 'on' : '') : null, c.fx.length > 1 ? btn('Earlier', () => i && move(-1)) : null, c.fx.length > 1 ? btn('Later', () => i < c.fx.length - 1 && move(1)) : null, btn('Reset', () => edit(() => { for (const [key, , , , v] of d.params) { delete c.kf[`fx.${f.id}.${key}`]; f.p[key] = v; } if (d.color) f.color = d.color; }))].filter(Boolean)));
    });
    b.append(h('div', { class: 'duo foot' }, btn('Save as a preset', () => Presets.save(c)), btn('Copy to every main clip', () => { edit(() => {
      for (const o of clipsOn(mainTrack().id)) if (o !== c) {
        for (const k of Object.keys(o.kf)) if (k.startsWith('fx.')) delete o.kf[k];
        o.fx = clone(c.fx);
        for (const [k, list] of Object.entries(c.kf)) if (k.startsWith('fx.')) o.kf[k] = clone(list); // their keyframes too
      }
    }); UI.toast('Copied'); })));
    easingSection(b, c);
  } },
  color: { title: 'Color', clip: true, render: (b, c) => Grade.render(b, c) },
  transform: { title: 'Motion', clip: true, render(b, c) {
    if (c.type === 'adjust') {
      b.append(note('How strongly this layer changes what is under it.'), kfRow(c, 'opacity', 'Strength', 0, 1, 0.01, fmtPct, 0, 1));
      return easingSection(b, c);
    }
    const deg = (v) => Math.round(v) + '°';
    if (c.type === 'camera') {
      b.append(note('The camera moves over every layer below it. Put layers at different depths (Motion, 3D) to see them slide past each other.'),
        heading('Position'), kfRow(c, 'x', 'Left/right', -1.5, 1.5, 0.005, fmtPct), kfRow(c, 'y', 'Up/down', -1.5, 1.5, 0.005, fmtPct), kfRow(c, 'scale', 'Zoom', 0.2, 5, 0.01, fmtPct, 0, 1), kfRow(c, 'z', 'Move in', -1.5, 1.2, 0.01, fmtPct),
        heading('Turn'), kfRow(c, 'ry', 'Orbit', -90, 90, 1, deg), kfRow(c, 'rx', 'Tilt', -90, 90, 1, deg), kfRow(c, 'rot', 'Roll', -180, 180, 1, deg),
        heading('Ready-made moves'), chips([['in', 'Push in'], ['out', 'Pull out'], ['orbit', 'Orbit'], ['pan', 'Pan'], ['hand', 'Handheld'], ['none', 'Clear']], '', (v) => { edit(() => {
          const D = c.dur, set = (k, a, z) => { c.kf[k] = [{ t: 0, v: a, e: 'easeInOut' }, { t: D, v: z, e: 'linear' }]; };
          for (const k of ['x', 'y', 'z', 'scale', 'rx', 'ry', 'rot']) delete c.kf[k]; Object.assign(c, { x: 0, y: 0, z: 0, scale: 1, rx: 0, ry: 0, rot: 0 }); delete c.wig;
          if (v === 'in') set('scale', 1, 1.35); if (v === 'out') set('scale', 1.35, 1); if (v === 'orbit') { set('ry', -18, 18); c.scale = 1.2; } if (v === 'pan') { set('x', -0.08, 0.08); c.scale = 1.2; }
          if (v === 'hand') { c.scale = 1.06; c.wig = { x: { a: 0.008, f: 1.1 }, y: { a: 0.008, f: 1.3 }, rot: { a: 0.7, f: 0.9 } }; }
        }); if (v !== 'none') preview(c.start, Math.min(3, c.dur)); }));
      return easingSection(b, c);
    }
    const tabs = ['Place', 'Stretch', '3D', 'Blur'], tab = tabs.includes(UI.moveTab) ? UI.moveTab : 'Place';
    b.append(h('div', { class: 'tabs' }, tabs.map((k) => btn(k, () => { UI.moveTab = k; UI.renderPanel(); }, k === tab ? 'on' : ''))));
    if (tab === 'Place') {
      b.append(heading('Place'), kfRow(c, 'x', 'Left/right', -1, 1, 0.005, fmtPct), kfRow(c, 'y', 'Up/down', -1, 1, 0.005, fmtPct),
        kfRow(c, 'scale', 'Scale', 0.05, 4, 0.01, fmtPct, 0, 1), kfRow(c, 'rot', 'Rotate', -180, 180, 1, deg), c.type === 'null' ? null : kfRow(c, 'opacity', 'Opacity', 0, 1, 0.01, fmtPct, 0, 1),
        c.type === 'media' ? chips([['cover', 'Fill frame'], ['contain', 'Fit whole']], c.fit, (v) => edit(() => { c.fit = v; })) : null,
        c.type === 'media' ? h('p', { class: 'note' }, 'Empty space past its sides') : null,
        c.type === 'media' ? chips([['', 'Leave empty'], ['mirror', 'Mirror'], ['repeat', 'Repeat']], c.edge || '', (v) => edit(() => { if (v) c.edge = v; else delete c.edge; })) : null,
        h('div', { class: 'duo' }, c.type === 'null' ? null : btn('Mirror', () => edit(() => { c.flip = !c.flip; }), c.flip ? 'on' : ''),
          btn('Reset', () => edit(() => { for (const k of ['x', 'y', 'scale', 'rot', 'opacity', 'sx', 'sy', 'skew', 'rx', 'ry', 'z', 'ax', 'ay']) delete c.kf[k]; Object.assign(c, { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, sx: 1, sy: 1, skew: 0, rx: 0, ry: 0, z: 0, ax: 0, ay: 0, flip: false }); }))),
        note('Or drag the picture, pull its corners to resize, and use the round handle to turn it.'));
    } else if (tab === 'Stretch') {
      b.append(heading('Stretch'), kfRow(c, 'sx', 'Width', 0.05, 4, 0.01, fmtPct, 0, 1), kfRow(c, 'sy', 'Height', 0.05, 4, 0.01, fmtPct, 0, 1), kfRow(c, 'skew', 'Lean', -60, 60, 1, deg),
        heading('Anchor: the point it turns and grows around'), kfRow(c, 'ax', 'Across', -1, 1, 0.01, fmtPct), kfRow(c, 'ay', 'Down', -1, 1, 0.01, fmtPct),
        h('div', { class: 'nine' }, [-0.5, 0, 0.5].flatMap((y) => [-0.5, 0, 0.5].map((x) => h('button', { 'aria-label': 'Anchor ' + ({ '-0.5': 'top', 0: 'middle', 0.5: 'bottom' })[y] + ' ' + ({ '-0.5': 'left', 0: 'center', 0.5: 'right' })[x], class: Math.abs(c.ax - x) < 0.01 && Math.abs(c.ay - y) < 0.01 ? 'on' : '', onclick: () => edit(() => { delete c.kf.ax; delete c.kf.ay; c.ax = x; c.ay = y; }) })))), note('You can also drag the blue target on the picture.'));
    } else if (tab === '3D') {
      b.append(heading('Turn in space'), kfRow(c, 'ry', 'Left/right', -180, 180, 1, deg), kfRow(c, 'rx', 'Up/down', -180, 180, 1, deg), kfRow(c, 'z', 'Depth', -1, 4, 0.01, fmtPct), note('Depth moves the layer toward or away from you. A Camera (main tools) then flies past layers at different depths.'));
    } else {
      b.append(heading('Motion blur'), slider('Amount', { min: 0, max: 2, step: 0.05, def: 0.5, fmt: fmtPct, get: () => c.mb || 0, set: (v) => { c.mb = v; } }), h('div', { class: 'duo' }, btn('Natural (50%)', () => edit(() => { c.mb = 0.5; }), c.mb === 0.5 ? 'on' : ''), btn('On every layer', () => { edit(() => { for (const o of P.clips) if (isVisual(o) && o.type !== 'adjust') o.mb = c.mb || 0.5; }); UI.toast('Motion blur is on for every layer'); })), note('Blurs the layer only while it moves: keyframes, animations, camera moves and layers it follows.'));
    }
    easingSection(b, c);
  } },
  speed: { title: 'Speed', clip: true, render(b, c) {
    if (!hasSource(c)) return b.append(note('Photos, titles and layers have no speed. Drag the yellow handles to change how long they stay.'));
    const avg = srcLen(c) / c.dur, lg = Math.log2, flat = (s) => setSpeedShape(c, [[0, s], [1, s]], false);
    b.append(slider('Speed', { min: lg(SPEED_MIN), max: lg(SPEED_MAX), step: 0.01, def: 0, fmt: (v) => +Math.pow(2, v).toFixed(2) + '×', disp: { to: (v) => Math.pow(2, v), from: (v) => Math.log2(v), unit: '×', step: 0.05 }, get: () => lg(avg), after: (v) => { flat(Math.pow(2, v)); UI.renderPanel(); UI.follow(); UI.updateTime(); Player.dirty = true; } }),
      chips([[0.1, '0.1×'], [0.25, '0.25×'], [0.5, '0.5×'], [1, 'Normal'], [2, '2×'], [4, '4×'], [8, '8×']], c.sp.every((p) => Math.abs(p[1] - c.sp[0][1]) < 1e-6) ? c.sp[0][1] : 0, (s) => edit(() => flat(s))),
      line(btn('Keep clip length (stays on the beat)', () => { keepLength = !keepLength; UI.renderPanel(); }, keepLength ? 'on' : '')),
      heading('Speed graph'), Speed.graph(c), note(`Length now ${fmtTime(c.dur)}. Tap the line to add a dot, drag dots up for fast and down for slow.`),
      heading('Ready-made ramps'), chips(Object.entries(RAMPS).map(([k, v]) => [k, v[0]]), '', (k) => { edit(() => { setSpeedShape(c, RAMPS[k][1], keepLength); delete c.spEdit; }); preview(c.start, Math.min(c.dur, 6)); }),
      heading('Choppy movement'), chips([[0, 'Off'], [24, '24 fps'], [15, '15 fps'], [12, '12 fps'], [8, '8 fps'], [4, '4 fps']], c.hold || 0, (v) => { edit(() => { if (v) c.hold = v; else delete c.hold; }); if (v) preview(c.start, Math.min(c.dur, 3)); }), note('Holds each picture for a moment, like stop motion or an old film.'));
  } },
  trans: { title: 'Transition', clip: true, render(b, c) {
    const list = clipsOn(c.trackId), prev = list[list.indexOf(c) - 1];
    const joined = prev && Math.abs(clipEnd(prev) - c.start) < 0.05;
    const apply = (type) => {
      edit(() => { c.trIn = type ? { type, d: c.trIn ? c.trIn.d : 0.4 } : null; });
      if (type) preview(Math.max(0, c.start - 0.7), 1.4);
    };
    b.append(note(joined ? 'Plays across the cut before this clip.' : 'Plays as this clip appears.'), (PV.prepare(), PV.grid([noneTile(!c.trIn, () => apply('')), ...Object.entries(TRANSITIONS).map(([id, name]) => PV.tile(name, { trans: id }, !!c.trIn && c.trIn.type === id, () => apply(id)))])));
    if (c.trIn) b.append(slider('Length', { min: 0.1, max: 1.5, step: 0.05, fmt: fmtSec, get: () => c.trIn.d, set: (v) => { c.trIn.d = v; } }),
      line(btn('Use on every cut', () => { edit(() => clipsOn(c.trackId).forEach((o, i) => { if (i && o.type === 'media') o.trIn = { ...c.trIn }; })); UI.toast('Added to every cut'); })));
    b.append(line(btn('Remove all transitions', () => edit(() => P.clips.forEach((o) => { o.trIn = null; })))));
  } },
  animate: { title: 'Animate', clip: true, render(b, c) {
    const text = c.type === 'text', tabs = [['in', 'Coming in'], ['out', 'Going out'], ['loop', 'All the time']], tab = UI.animTab || 'in';
    PV.prepare();
    b.append(h('div', { class: 'tabs' }, tabs.map(([k, label]) => btn(label, () => { UI.animTab = k; UI.renderPanel(); }, k === tab ? 'on' : ''))));
    if (tab === 'loop') {
      const cur = c.animLoop || 'none', pick = (v) => { edit(() => { if (v === 'none') delete c.animLoop; else c.animLoop = v; }); if (v !== 'none') preview(c.start + Math.min(c.dur / 3, 0.8), Math.min(2, c.dur)); };
      if (cur !== 'none') b.append(slider('Amount', { min: 0.1, max: 3, step: 0.05, def: 1, fmt: fmtPct, get: () => (c.loopAmt === undefined ? 1 : c.loopAmt), set: (v) => { c.loopAmt = v; } }), slider('Speed', { min: 0.1, max: 4, step: 0.05, def: 1, fmt: (v) => v.toFixed(2) + '×', get: () => c.loopSpeed || 1, set: (v) => { c.loopSpeed = v; } }));
      return b.append(PV.grid([...Object.entries(LOOP_ANIMS), ...(text ? Object.entries(TEXT_LOOPS) : [])].map(([v, name]) => (v === 'none' ? noneTile(cur === v, () => pick(v)) : PV.tile(name, TEXT_LOOPS[v] ? { textLoop: v } : { loop: v }, cur === v, () => pick(v))))));
    }
    const out = tab === 'out', key = out ? 'animOut' : 'animIn';
    const pick = (v) => { edit(() => { c[key] = v; }); if (v !== 'none') preview(out ? Math.max(c.start, clipEnd(c) - Math.max(1.2, (c.animOutDur || c.animDur) + 0.4)) : c.start, out ? 1.2 : Math.min(c.dur, 1.6)); };
    if (c[key] !== 'none') b.append(slider('Length', { min: 0.1, max: Math.max(0.5, Math.min(5, c.dur / 2)), step: 0.05, def: 0.5, fmt: fmtSec, get: () => (out ? c.animOutDur || c.animDur : c.animDur), set: (v) => { if (out) c.animOutDur = v; else { if (!c.animOutDur) c.animOutDur = c.animDur; c.animDur = v; } } }));
    b.append(PV.grid([...Object.entries(ANIMS), ...(text ? Object.entries(TEXT_ANIMS) : [])].map(([v, name]) => (v === 'none' ? noneTile(c[key] === v, () => pick(v)) : PV.tile(name, TEXT_ANIMS[v] ? { textAnim: v, out } : { anim: v, out }, c[key] === v, () => pick(v))))));
  } },
  volume: { title: 'Volume', clip: true, render(b, c) {
    b.append(kfRow(c, 'vol', 'Volume', 0, 2, 0.01, fmtPct, 0, 1),
      slider('Fade in', { min: 0, max: 5, step: 0.05, fmt: fmtSec, get: () => c.fadeIn, set: (v) => { c.fadeIn = v; } }),
      slider('Fade out', { min: 0, max: 5, step: 0.05, fmt: fmtSec, get: () => c.fadeOut, set: (v) => { c.fadeOut = v; } }),
      slider('Left/right', { min: -1, max: 1, step: 0.05, get: () => c.pan, set: (v) => { c.pan = v; } }),
      line(btn(c.muted ? 'Muted' : 'Mute', () => edit(() => { c.muted = !c.muted; }), c.muted ? 'on' : ''),
        btn('Lower under voices', () => edit(() => { c.duck = c.duck ? 0 : 0.85; }), c.duck ? 'on' : ''),
        trackOf(c).kind === 'video' ? btn('Separate the sound', () => UI.detachAudio(c)) : null),
      note('“Lower under voices” turns this down whenever a video clip or voiceover is talking. Use it on music.'));
    easingSection(b, c);
  } },
  afx: { title: 'Audio effects', clip: true, render(b, c) {
    b.append(h('div', { class: 'grid' }, Object.entries(AFX).map(([type, [name, amt]]) => btn(name, () => {
      edit(() => { const i = c.afx.findIndex((f) => f.type === type); if (i >= 0) c.afx.splice(i, 1); else c.afx.push({ type, on: true, amt }); });
      if (c.afx.some((f) => f.type === type)) preview(Math.max(c.start, Math.min(Player.t, clipEnd(c) - 1)), 3);
    }, c.afx.some((f) => f.type === type) ? 'on' : ''))));
    for (const f of c.afx) b.append(slider(AFX[f.type][0], { min: 0, max: 1, step: 0.01, fmt: fmtPct, get: () => f.amt, set: (v) => { f.amt = v; } }));
    b.append(heading('Voice pitch'), chips([[-7, 'Monster'], [-4, 'Deep'], [0, 'Normal'], [4, 'High'], [7, 'Chipmunk']], c.pitch || 0, (v) => { edit(() => { c.pitch = v; }); preview(Math.max(c.start, Math.min(Player.t, clipEnd(c) - 1)), 3); }),
      slider('Semitones', { min: -12, max: 12, step: 1, fmt: (v) => (v > 0 ? '+' : '') + v, get: () => c.pitch || 0, after: (v) => { c.pitch = v; } }));
  } },
  auto: { title: 'Auto sync', render: (b) => Auto.panel(b) },
  layers: { title: 'Layers', render: (b) => Layers.panel(b) },
  layer: { title: 'Layer', clip: true, render: (b, c) => Layers.one(b, c) },
  align: { title: 'Align', render: (b) => Layers.alignPanel(b) },
  view: { title: 'View', render: (b) => View.panel(b) },
  graph: { title: 'Graph', clip: true, render: (b, c) => Graph.panel(b, c) },
  masks: { title: 'Masks', clip: true, render: (b, c) => Masks.panel(b, c) },
  shapes: { title: 'Shapes', render: (b) => Shapes.picker(b) },
  shape: { title: 'Shape', clip: true, render: (b, c) => (c.type === 'shape' ? Shapes.panel(b, c) : b.append(note('Select a shape first.'))) },
  beats: { title: 'Beats', render(b) {
    b.append(h('div', { class: 'solo' }, btn('Auto sync does it all', () => UI.openPanel('auto'), 'primary')), heading('Do it by hand'), line(btn('Find the beats in my song', findBeats)),
      note('Or tap the flag button along with the music while it plays.'),
      heading('Cut the main track on the beat'), line(btn('Every beat', () => cutOnBeats(1)), btn('Every 2', () => cutOnBeats(2)), btn('Every 4', () => cutOnBeats(4)), btn('Every 4 with zoom jumps', () => cutOnBeats(4, true))),
      heading('Line up what you have'), line(btn('Snap my cuts to beats', snapCutsToBeats), btn('Clear markers', () => edit(() => { P.markers = []; }))),
      note('Clips, trim handles and titles also snap to markers as you drag.'));
  } },
  marks: { title: 'Markers', render(b) {
    const vids = allMarks('video'), snds = allMarks('audio');
    /* add, or take away when the white line is on one */
    const here = (kind) => { const x = Marks.at(); return x && (kind === 'line' ? !x.c : x.c && (kind === 'audio') === isSound(x.c)) ? x : null; };
    const adder = (kind, ic, name) => {
      const el = h('button', { class: 'big', onclick: () => {
        const x = here(kind);
        if (x) { const back = x.c ? Marks.remove(x.m.id) : Marks.removeLine(x.m); UI.toast(back ? 'Marker removed, and the clip is back how it was' : 'Marker removed'); }
        else if (kind === 'line') UI.addMarker(true); else Marks.addHere(kind);
      } });
      const show = () => { const on = !!here(kind); if (el.dataset.on === String(on)) return; el.dataset.on = on; el.classList.toggle('danger', on); el.replaceChildren(icon(on ? 'unmark' : ic), h('span', null, on ? 'Remove' : name)); };
      show(); UI.live.push(show);
      return el;
    };
    b.append(heading('Put a marker at the white line'), h('div', { class: 'trio' }, adder('video', 'media', 'On video'), adder('audio', 'music', 'On sound'), adder('line', 'marker', 'On timeline')));

    const nearest = (list) => list.slice().sort((x, y) => Math.abs(x.t - Player.t) - Math.abs(y.t - Player.t))[0];
    let a = Marks.find(Marks.a), s = Marks.find(Marks.b);
    if (!a && vids.length) { a = nearest(vids); Marks.a = a.m.id; }
    if (!s && snds.length) { s = nearest(snds); Marks.b = s.m.id; }
    const lineMark = !s && P.markers.length ? nearest(P.markers) : null, target = s || (lineMark && { t: lineMark.t, m: lineMark });
    b.append(heading('Line up'));
    if (a && target) {
      const gap = a.t - target.t, frames = Math.round(Math.abs(gap) * P.fps);
      const choose = (list, current, name, key) => (list.length > 1 ? h('select', { 'aria-label': name, onchange: (e) => { const id = e.target.value, x = Marks.find(id); Marks[key] = id; Marks.sel = id; Player.seek(x.t); UI.refreshTimeline(); UI.renderPanel(); } }, list.map((x, i) => h('option', { value: x.m.id, selected: x.m.id === current }, `${i + 1}  ·  ${fmtTime(x.t)}`))) : h('b', null, fmtTime(list[0].t)));
      b.append(h('div', { class: 'pair' + (frames === 0 ? ' hit' : '') },
        h('div', null, h('span', null, 'Video'), choose(vids, a.m.id, 'Video marker', 'a')),
        h('div', { class: 'gap' }, icon(frames === 0 ? 'check' : 'link'), h('small', null, frames === 0 ? 'In sync' : `${Math.abs(gap).toFixed(2)}s`)),
        h('div', null, h('span', null, s ? 'Sound' : 'Timeline'), s ? choose(snds, s.m.id, 'Sound marker', 'b') : h('b', null, fmtTime(target.t)))));
      const ways = [s && ['sound', 'Move sound', 'The sound slides along. Nothing is cut.'], ['video', 'Move video', 'The video clip slides along. Nothing is cut.'], ['slip', 'Slip', 'The clip stays put and shows a different part of its footage.'], ['bend', 'Speed', 'The clip speeds up or slows down so the moment arrives on time.']].filter(Boolean);
      if (!ways.some((w) => w[0] === Marks.how)) Marks.how = ways[0][0];
      b.append(chips(ways, Marks.how, (v) => { Marks.how = v; UI.renderPanel(); }), note(ways.find((w) => w[0] === Marks.how)[2]),
        h('div', { class: 'duo' }, btn('Line up', () => Marks.sync(Marks.how, a, target), 'primary'), btn('Line up all', () => Marks.syncAll())));
    } else b.append(note('Add one marker on the video and one on the sound. A single tap then puts them on the same frame.'));

    const sel = Marks.find(Marks.sel);
    if (sel) {
      b.append(heading(`Selected marker, on ${isSound(sel.c) ? 'the sound' : 'the video'}`),
        stepper('Move', (d) => Marks.setTime(sel.m.id, sel.t + d), numButton('Marker time', { value: sel.t, min: sel.c.start, max: clipEnd(sel.c), step: frameDur(), unit: 's', commit: (v) => { sel.m.s = srcTime(sel.c, v - sel.c.start); } })),
        h('div', { class: 'trio' }, btn('Go to it', () => { Player.seek(sel.t); UI.renderPanel(); }), btn('To white line', () => Marks.setTime(sel.m.id, Player.t)), btn('Delete', () => Marks.remove(sel.m.id), 'danger')));
    }
    b.append(heading('Beats'), h('div', { class: 'duo' }, btn('Mark every beat', () => Marks.beats()), btn('Clear all markers', () => Marks.clear(), 'danger')));
  } },
  timing: { title: 'Timing', clip: true, render(b, c) {
    const move = (start) => edit(() => { Marks.place(c, start); packMain(); });
    const trim = (edge, d) => edit(() => { const n = trimClip(c, edge, d); if (edge === 'start' && trackOf(c).main && P.ripple) n.start = c.start; else if (edge === 'start' && n.start < 0) return; Object.assign(c, n); packMain(); resolveOverlap(c); });
    const at = (label, value, fn, o) => numButton(label, { value, step: frameDur(), unit: 's', commit: fn, ...o });
    b.append(note('Move and trim by exact amounts. Trimming only hides footage, so it can always be brought back.'),
      stepper('Position', (d) => move(c.start + d), at('Starts at', c.start, (v) => { Marks.place(c, v); packMain(); }, { min: 0, max: Math.max(600, projectDuration() * 2) })),
      stepper('Start trim', (d) => trim('start', d), h('span', { class: 'val wide off' }, fmtTime(c.start))),
      stepper('End trim', (d) => trim('end', d), h('span', { class: 'val wide off' }, fmtTime(clipEnd(c)))),
      h('div', { class: 'row' }, h('label', null, 'Length'), at('Length', c.dur, (v) => { const n = trimClip(c, 'end', v - c.dur); Object.assign(c, n); packMain(); resolveOverlap(c); }, { min: 0.1, max: hasSource(c) ? c.dur + Math.max(0, assetOf(c).duration - c.srcIn - srcLen(c)) / Math.max(0.1, speedAt(c, c.dur)) : 600 })));
    if (hasSource(c)) {
      const room = Math.max(0, assetOf(c).duration - srcLen(c));
      const slip = (v) => { c.srcIn = clamp(v, 0, room); };
      b.append(stepper('Slip', (d) => edit(() => slip(c.srcIn + d)), at('Footage starts at', c.srcIn, slip, { min: 0, max: room })),
        note('Slip keeps the clip where it is and changes which part of the footage plays.'));
    }
  } },
  voice: { title: 'Voiceover', render(b) {
    b.append(note('Recording starts at the white line. Headphones keep the video’s sound out of your mic.'),
      line(btn(Voice.rec ? 'Stop recording' : 'Record', () => Voice.toggle(), Voice.rec ? 'danger' : 'primary'),
        btn('Play video while recording', () => { Voice.along = !Voice.along; UI.renderPanel(); }, Voice.along ? 'on' : '')));
  } }
};

