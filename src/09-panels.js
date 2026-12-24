/* ---------- controls ---------- */
const fmtPct = (v) => Math.round(v * 100) + '%';
const fmtNum = (v) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2));
const fmtSec = (v) => v.toFixed(2) + 's';
const note = (text) => h('p', { class: 'note' }, text);
const heading = (text) => h('h3', null, text);
const btn = (label, fn, cls) => h('button', { onclick: fn, class: cls }, label);
const line = (...kids) => h('div', { class: 'line' }, ...kids);
const chips = (options, current, pick) => h('div', { class: 'chips' }, options.map(([v, label]) => btn(label, () => pick(v), v === current ? 'on' : '')));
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
  b.append(chips([['linear', 'Linear'], ['easeIn', 'Ease in'], ['easeOut', 'Ease out'], ['easeInOut', 'Smooth'], ['hold', 'Hold']], cur, (v) => edit(() => here.forEach((k) => { k.e = v; }))), curveEditor(c, here));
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
    catch (e) { Saver.media = 'That colour table works now but couldn’t be stored, so import it again after you close Cutroom.'; UI.saveState(); }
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

/* ---------- auto montage ---------- */
const STYLES = [['hype', 'Hype'], ['velocity', 'Velocity'], ['clean', 'Clean cuts'], ['cinema', 'Cinematic'], ['retro', 'Retro']];
const MONT = { skip: new Set(), music: '', pace: '2', style: 'hype', len: 0, moments: 'loud' };
const VELOCITY_SHAPE = [[0, 2.4], [0.35, 1.4], [0.6, 0.45], [1, 0.45]];
function sourceStarts(asset, needs, loud) {
  const rt = MEDIA.get(asset.id), D = asset.duration;
  const spread = needs.map((n, j) => (Math.max(0, D - n) * (j + 0.5)) / needs.length);
  if (!loud || !rt.peaks) return spread;
  const taken = [], found = [], step = Math.max(0.1, D / 1500);
  for (const need of needs) {
    let best = -1, at = 0;
    for (let s = 0; s + need <= D; s += step) {
      if (taken.some(([a, b]) => s < b && s + need > a)) continue;
      let e = 0, n = 0;
      for (let i = Math.floor(s * 50); i < (s + need) * 50 && i < rt.peaks.length; i += 3) { e += rt.peaks[i]; n++; }
      if (n && e / n > best) { best = e / n; at = s; }
    }
    if (best < 0) return spread;
    taken.push([at, at + need]); found.push(at);
  }
  return found.sort((a, b) => a - b);
}
function styleClip(c, k, style) {
  const zoom = (from, to, e = 'easeOut') => { c.kf.scale = [{ t: 0, v: from, e }, { t: c.dur, v: to, e: 'linear' }]; };
  const trans = (type, d) => { if (k) c.trIn = { type, d: Math.min(d, c.dur * 0.6) }; };
  const add = (type, amount, beat) => { const f = makeFx(type); if (amount !== undefined) f.p.amount = amount; if (beat) f.beat = true; c.fx.push(f); };
  if (style === 'clean') zoom(k % 2 ? 1.1 : 1, k % 2 ? 1 : 1.1);
  if (style === 'hype') {
    zoom(1.14, 1); add('punch', 0.5);
    if (k % 4 === 0) trans('flash', 0.25); else if (k % 4 === 2) trans('zoomIn', 0.3);
    if (k % 4 === 1) add('shake', 0.55, true);
    if (k % 8 >= 4) add('rgb', 26, true);
  }
  if (style === 'velocity') { trans(k % 2 ? 'whipLeft' : 'whipRight', 0.24); add('punch', 0.6); }
  if (style === 'cinema') { zoom(1.03, 1.12, 'linear'); if (k % 2 === 0) trans('dissolve', 0.6); }
  if (style === 'retro') { zoom(1.04, 1.1); if (k % 3 === 0) trans('glitch', 0.3); else if (k % 3 === 2) trans('dipBlack', 0.24); }
}
function styleLayer(style, total) {
  const looks = { hype: [['look', { preset: 6, amount: 0.7 }], ['vignette', { amount: 0.4 }]], velocity: [['look', { preset: 0, amount: 0.65 }], ['sharpen', { amount: 0.7 }]], cinema: [['look', { preset: 1, amount: 0.85 }], ['bars', { amount: 0.11 }], ['grain', { amount: 0.2 }]], retro: [['look', { preset: 4, amount: 0.7 }], ['vhs', { amount: 0.6 }]] }[style];
  if (!looks) return;
  const c = makeClip({ type: 'adjust', trackId: 'v3', start: 0, dur: total });
  for (const [type, p] of looks) { const f = makeFx(type); Object.assign(f.p, p); c.fx.push(f); }
  P.clips.push(c);
}
async function buildMontage() {
  const media = assetList('visual').filter((a) => !MONT.skip.has(a.id) && !a.name.endsWith(' freeze'));
  const song = P.assets[MONT.music] || assetList('audio')[0];
  if (!media.length) return UI.toast('Add some videos or photos first');
  if (!song) return UI.toast('Add a song first');
  UI.busy('Listening for the beat');
  await sleep(50);
  const { bpm, beats } = await beatsOf(song.id, 0, song.duration);
  if (beats.length < 4) { UI.busy(null); return UI.toast('No steady beat found in that song'); }
  UI.busy('Cutting to the beat');
  await sleep(30);
  const period = 60 / bpm, total = MONT.len ? Math.min(MONT.len, song.duration) : song.duration, cuts = [0];
  for (let i = 0; i < beats.length && beats[i] < total - 0.3;) {
    const t = beats[i];
    if (t - cuts[cuts.length - 1] > period * 0.75) cuts.push(t);
    i += MONT.pace === 'build' ? (t < total * 0.3 ? 4 : t < total * 0.65 ? 2 : 1) : +MONT.pace;
  }
  cuts.push(total);
  const segs = cuts.slice(0, -1).map((a, k) => ({ a, dur: cuts[k + 1] - a, asset: media[k % media.length], k }));
  const avg = MONT.style === 'velocity' ? 1.08 : 1;
  for (const a of media) if (a.kind === 'video') {
    const mine = segs.filter((s) => s.asset === a);
    sourceStarts(a, mine.map((s) => Math.min(a.duration, s.dur * avg)), MONT.moments === 'loud').forEach((v, j) => { mine[j].srcIn = v; });
  }
  pushUndo();
  P.ripple = true; P.clips = [];
  P.markers = [...P.markers.filter((m) => m.kind === 'user'), ...beats.filter((t) => t < total).map((t) => ({ t, kind: 'beat' }))].sort((a, b) => a.t - b.t);
  for (const s of segs) {
    const c = makeClip({ assetId: s.asset.id, trackId: mainTrack().id, start: s.a, dur: s.dur });
    if (s.asset.kind === 'video') {
      c.vol = 0.25; c.srcIn = s.srcIn || 0;
      if (MONT.style === 'velocity') setShapeInPlace(c, VELOCITY_SHAPE, s.asset.duration);
      else if (s.dur > s.asset.duration - 0.03) c.sp = [[0, (s.asset.duration - 0.03) / s.dur]];
      c.srcIn = clamp(c.srcIn, 0, Math.max(0, s.asset.duration - srcLen(c)));
    }
    styleClip(c, s.k, MONT.style);
    if (MONT.style === 'velocity' && s.asset.kind === 'image') c.kf.scale = [{ t: 0, v: 1.35, e: 'easeOut' }, { t: c.dur, v: 1, e: 'linear' }];
    P.clips.push(c);
  }
  P.clips.push(makeClip({ trackId: 'a1', assetId: song.id, start: 0, dur: total, fadeOut: Math.min(1, total / 8) }));
  styleLayer(MONT.style, total);
  UI.busy(null);
  UI.sel = null; UI.closePanel();
  changed();
  Player.seek(0);
  UI.toast(`${segs.length} cuts at about ${bpm} BPM. Press play.`);
}
function setShapeInPlace(c, shape, sourceDur) {
  let avg = 0;
  for (let i = 1; i < shape.length; i++) avg += ((shape[i][1] + shape[i - 1][1]) / 2) * (shape[i][0] - shape[i - 1][0]);
  const k = Math.min(1, (sourceDur - 0.03) / (avg * c.dur));
  c.sp = shape.map(([u, s]) => [u * c.dur, s * k]);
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
    const T = c.text;
    const area = h('textarea', { rows: 2, 'aria-label': 'Text' });
    area.value = T.str;
    area.addEventListener('input', () => { liveStart(); T.str = area.value; Player.dirty = true; saveSoon(); });
    area.addEventListener('change', () => { liveEnd(); UI.refresh(); saveSoon(); });
    const color = (label, key) => h('label', { class: 'line' }, h('input', { type: 'color', value: T[key], oninput: (e) => { liveStart(); T[key] = e.target.value; Player.dirty = true; }, onchange: () => { liveEnd(); UI.refresh(); saveSoon(); } }), label);
    b.append(area, heading('Styles'), (PV.prepare(), PV.grid(Object.entries(TEXT_PRESETS).map(([k, v]) => PV.tile(v[0], { text: k }, false, () => edit(() => { c.text = textPreset(k, c.text.str); }))))),
      heading('Font'), h('select', { 'aria-label': 'Font', onchange: (e) => edit(() => { T.font = e.target.value; }) }, Object.keys(FONTS).map((f) => h('option', { value: f, selected: f === T.font }, f))),
      slider('Size', { min: 3, max: 32, step: 0.5, get: () => c.text.size, set: (v) => { c.text.size = v; } }),
      slider('Outline', { min: 0, max: 20, step: 1, get: () => c.text.stroke, set: (v) => { c.text.stroke = v; } }),
      slider('Spacing', { min: -5, max: 40, step: 1, get: () => c.text.spacing, set: (v) => { c.text.spacing = v; } }),
      slider('Shadow', { min: 0, max: 1, step: 0.05, fmt: fmtPct, get: () => c.text.shadow, set: (v) => { c.text.shadow = v; } }),
      slider('Glow', { min: 0, max: 1, step: 0.05, fmt: fmtPct, get: () => c.text.glow, set: (v) => { c.text.glow = v; } }),
      heading('Color'), line(color('Text', 'color'), color('Outline', 'strokeColor'), color('Box', 'bgColor')),
      heading('Layout'), line(chips([['left', 'Left'], ['center', 'Center'], ['right', 'Right']], T.align, (v) => edit(() => { T.align = v; })),
        btn('Box', () => edit(() => { T.bg = T.bg === 'none' ? 'box' : 'none'; }), T.bg !== 'none' ? 'on' : ''),
        btn('All caps', () => edit(() => { T.upper = !T.upper; }), T.upper ? 'on' : '')),
      heading('Next'), line(btn('Animate', () => UI.openPanel('animate')), btn('Position and keyframes', () => UI.openPanel('transform'))));
  } },
  fx: { title: 'Effects', clip: true, render(b, c) {
    const cats = ['Color', 'Stylize', 'Motion', 'Key & mask'];
    UI.fxCat = UI.fxCat || 'Stylize';
    b.append(h('div', { class: 'tabs' }, cats.map((k) => btn(k, () => { UI.fxCat = k; UI.renderPanel(); }, k === UI.fxCat ? 'on' : ''))),
      (PV.prepare(), PV.grid(Object.entries(FX).filter(([, d]) => d.cat === UI.fxCat && !d.hidden).map(([type, d]) => PV.tile(d.name, { fx: type }, c.fx.some((f) => f.type === type), () => {
        edit(() => c.fx.push(makeFx(type)));
        UI.toast(d.name + ' added. Its sliders are below.');
      })))));
    if (!c.fx.length) return b.append(note('Effects stack from top to bottom. Each slider can be keyframed.'));
    b.append(heading('On this clip'));
    c.fx.forEach((f, i) => {
      const d = FX[f.type];
      if (!d) return; // saved by a newer version
      const move = (dir) => edit(() => { c.fx.splice(i, 1); c.fx.splice(i + dir, 0, f); });
      const card = h('div', { class: 'fxcard' }, h('div', null, h('b', null, f.name || d.name),
        i > 0 ? btn('↑', () => move(-1)) : null, i < c.fx.length - 1 ? btn('↓', () => move(1)) : null,
        btn(f.on ? 'On' : 'Off', () => edit(() => { f.on = !f.on; }), f.on ? 'on' : ''),
        btn('Remove', () => edit(() => { c.fx.splice(i, 1); for (const k of Object.keys(c.kf)) if (k.startsWith(`fx.${f.id}.`)) delete c.kf[k]; }))));
      for (const [key, label, min, max, dflt] of d.params) {
        if (d.choices && d.choices[key]) card.append(h('div', { class: 'row' }, h('label', null, label), h('select', { 'aria-label': label, onchange: (e) => edit(() => { f.p[key] = +e.target.value; }) }, d.choices[key].map((n, j) => h('option', { value: j, selected: j === Math.round(f.p[key]) }, n)))));
        else card.append(kfRow(c, `fx.${f.id}.${key}`, label, min, max, max - min > 20 ? 1 : 0.01, undefined, 0, dflt));
      }
      if (f.color) card.append(h('div', { class: 'row' }, h('label', null, f.type === 'chroma' ? 'Key color' : 'Color'), h('input', { type: 'color', value: f.color, 'aria-label': 'Color', oninput: (e) => { liveStart(); f.color = e.target.value; Player.dirty = true; }, onchange: () => { liveEnd(); UI.refresh(); saveSoon(); } })));
      if (d.pulse !== undefined) card.append(line(btn('Pulse on beats', () => { edit(() => { f.beat = !f.beat; }); }, f.beat ? 'on' : '')));
      b.append(card);
    });
    b.append(line(btn('Copy these effects to every main clip', () => { edit(() => {
      for (const o of clipsOn(mainTrack().id)) if (o !== c) {
        for (const k of Object.keys(o.kf)) if (k.startsWith('fx.')) delete o.kf[k];
        o.fx = clone(c.fx);
        for (const [k, list] of Object.entries(c.kf)) if (k.startsWith('fx.')) o.kf[k] = clone(list); // their keyframes too
      }
    }); UI.toast('Copied'); })));
    easingSection(b, c);
  } },
  color: { title: 'Color', clip: true, render(b, c) {
    const lookFx = c.fx.find((f) => f.type === 'look');
    const pickLook = (i) => edit(() => {
      if (i < 0) c.fx = c.fx.filter((f) => f.type !== 'look');
      else if (lookFx) lookFx.p.preset = i;
      else { const f = makeFx('look'); f.p.preset = i; c.fx.push(f); }
    });
    PV.prepare();
    b.append(heading('Filters'), PV.grid([noneTile(!lookFx, () => pickLook(-1)), ...LOOKS.map((n, i) => PV.tile(n, { look: i }, !!lookFx && Math.round(lookFx.p.preset) === i, () => pickLook(i)))]));
    if (lookFx) b.append(slider('Strength', { min: 0, max: 1, step: 0.01, fmt: fmtPct, get: () => lookFx.p.amount, set: (v) => { lookFx.p.amount = v; } }));
    b.append(line(btn('Import a .cube LUT', () => $('fileLut').click())), heading('Correct'));
    const find = () => c.fx.find((f) => f.type === 'adjust');
    for (const [key, label, min, max] of FX.adjust.params) {
      b.append(kfRow(c, (create) => {
        let f = find();
        if (!f && create) { f = makeFx('adjust'); c.fx.unshift(f); }
        return f ? `fx.${f.id}.${key}` : null;
      }, label, min, max, 0.01));
    }
    b.append(line(btn('Reset color', () => edit(() => {
      for (const f of c.fx.filter((q) => q.type === 'adjust' || q.type === 'look' || q.type === 'lut')) for (const k of Object.keys(c.kf)) if (k.startsWith(`fx.${f.id}.`)) delete c.kf[k];
      c.fx = c.fx.filter((f) => f.type !== 'adjust' && f.type !== 'look' && f.type !== 'lut');
    }))));
    easingSection(b, c);
  } },
  transform: { title: 'Motion', clip: true, render(b, c) {
    if (c.type === 'adjust') {
      b.append(note('How strongly this layer changes what is under it.'), kfRow(c, 'opacity', 'Strength', 0, 1, 0.01, fmtPct, 0, 1));
      return easingSection(b, c);
    }
    b.append(note('You can also drag the picture above, and pinch to resize or rotate.'),
      kfRow(c, 'x', 'Left/right', -1, 1, 0.005, fmtPct), kfRow(c, 'y', 'Up/down', -1, 1, 0.005, fmtPct),
      kfRow(c, 'scale', 'Scale', 0.05, 4, 0.01, fmtPct, 0, 1), kfRow(c, 'rot', 'Rotate', -180, 180, 1, (v) => Math.round(v) + '°'),
      kfRow(c, 'opacity', 'Opacity', 0, 1, 0.01, fmtPct, 0, 1),
      line(c.type === 'media' ? chips([['cover', 'Fill frame'], ['contain', 'Fit whole']], c.fit, (v) => edit(() => { c.fit = v; })) : null,
        btn('Mirror', () => edit(() => { c.flip = !c.flip; }), c.flip ? 'on' : ''),
        btn('Reset', () => edit(() => { for (const k of ['x', 'y', 'scale', 'rot', 'opacity']) delete c.kf[k]; Object.assign(c, { x: 0, y: 0, scale: 1, rot: 0, opacity: 1, flip: false }); }))),
      h('div', { class: 'row' }, h('label', null, 'Blend'), h('select', { 'aria-label': 'Blend mode', onchange: (e) => edit(() => { c.blend = e.target.value; }) }, BLENDS.map((m) => h('option', { value: m, selected: m === c.blend }, m)))));
    easingSection(b, c);
  } },
  speed: { title: 'Speed', clip: true, render(b, c) {
    if (!hasSource(c)) return b.append(note('Photos, titles and layers have no speed. Drag the yellow handles to change how long they stay.'));
    const avg = srcLen(c) / c.dur, lg = Math.log2, flat = (s) => setSpeedShape(c, [[0, s], [1, s]], false);
    b.append(slider('Speed', { min: lg(SPEED_MIN), max: lg(SPEED_MAX), step: 0.01, def: 0, fmt: (v) => +Math.pow(2, v).toFixed(2) + '×', disp: { to: (v) => Math.pow(2, v), from: (v) => Math.log2(v), unit: '×', step: 0.05 }, get: () => lg(avg), after: (v) => { flat(Math.pow(2, v)); UI.renderPanel(); UI.follow(); UI.updateTime(); Player.dirty = true; } }),
      chips([[0.1, '0.1×'], [0.25, '0.25×'], [0.5, '0.5×'], [1, 'Normal'], [2, '2×'], [4, '4×'], [8, '8×']], c.sp.every((p) => Math.abs(p[1] - c.sp[0][1]) < 1e-6) ? c.sp[0][1] : 0, (s) => edit(() => flat(s))),
      line(btn('Keep clip length (stays on the beat)', () => { keepLength = !keepLength; UI.renderPanel(); }, keepLength ? 'on' : '')),
      heading('Speed graph'), Speed.graph(c), note(`Length now ${fmtTime(c.dur)}. Tap the line to add a dot, drag dots up for fast and down for slow.`),
      heading('Ready-made ramps'), chips(Object.entries(RAMPS).map(([k, v]) => [k, v[0]]), '', (k) => { edit(() => { setSpeedShape(c, RAMPS[k][1], keepLength); delete c.spEdit; }); preview(c.start, Math.min(c.dur, 6)); }));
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
    const all = c.type === 'text' ? { ...ANIMS, ...TEXT_ANIMS } : ANIMS;
    PV.prepare();
    const pick = (key, out) => (v) => { edit(() => { c[key] = v; }); if (v !== 'none') preview(out ? Math.max(c.start, clipEnd(c) - 1.2) : c.start, out ? 1.2 : Math.min(c.dur, 1.6)); };
    const tiles = (list, key, out) => PV.grid(Object.entries(list).map(([v, name]) => (v === 'none' ? noneTile(c[key] === v, () => pick(key, out)(v))
      : PV.tile(name, TEXT_ANIMS[v] ? { textAnim: v } : out ? { anim: v, out: true } : { anim: v }, c[key] === v, () => pick(key, out)(v)))));
    b.append(heading('As it appears'), tiles(all, 'animIn', false), heading('As it leaves'), tiles(ANIMS, 'animOut', true),
      slider('Length', { min: 0.1, max: 2, step: 0.05, fmt: fmtSec, get: () => c.animDur, set: (v) => { c.animDur = v; } }));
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
  beats: { title: 'Beats', render(b) {
    b.append(line(btn('Find the beats in my song', findBeats, 'primary')),
      note(`${P.markers.length} markers on the timeline. You can also tap the flag button while the song plays.`),
      heading('Cut the main track on the beat'), line(btn('Every beat', () => cutOnBeats(1)), btn('Every 2', () => cutOnBeats(2)), btn('Every 4', () => cutOnBeats(4)), btn('Every 4 with zoom jumps', () => cutOnBeats(4, true))),
      heading('Line up what you have'), line(btn('Snap my cuts to beats', snapCutsToBeats), btn('Clear markers', () => edit(() => { P.markers = []; }))),
      note('Clips, trim handles and titles also snap to markers as you drag.'));
  } },
  montage: { title: 'Auto montage', render(b) {
    const media = assetList('visual'), songs = assetList('audio');
    if (!songs.some((s) => s.id === MONT.music)) MONT.music = songs[0] ? songs[0].id : '';
    const set = (k) => (v) => { MONT[k] = v; UI.renderPanel(); };
    b.append(note('Picks moments from your clips and cuts them to the beat of your song.'),
      heading('1. Clips'), line(btn('Add clips', () => UI.pick('fileMedia', 'library'))),
      media.length ? mediaGrid(media, (a, on) => { if (on) MONT.skip.delete(a.id); else MONT.skip.add(a.id); }, (a) => !MONT.skip.has(a.id)) : note('No clips yet.'),
      heading('2. Song'), line(btn('Add song', () => UI.pick('fileAudio', 'library-audio')), songs.length ? h('select', { 'aria-label': 'Song', onchange: (e) => { MONT.music = e.target.value; } }, songs.map((s) => h('option', { value: s.id, selected: s.id === MONT.music }, s.name))) : null),
      heading('3. Style'), chips(STYLES, MONT.style, set('style')),
      heading('Cut speed'), chips([['1', 'Every beat'], ['2', 'Every 2 beats'], ['4', 'Every 4 beats'], ['build', 'Build up']], MONT.pace, set('pace')),
      heading('Length'), chips([[15, '15 s'], [30, '30 s'], [60, '60 s'], [0, 'Whole song']], MONT.len, set('len')),
      heading('Moments'), chips([['loud', 'Loudest parts'], ['spread', 'Spread out']], MONT.moments, set('moments')),
      note('This replaces what is on the timeline. Undo brings it back.'),
      line(btn('Build my montage', buildMontage, 'primary')));
  } },
  marks: { title: 'Markers and sync', render(b) {
    b.append(h('div', { class: 'trio' }, btn('+ Video', () => Marks.addHere('video'), 'primary'), btn('+ Sound', () => Marks.addHere('audio'), 'primary'), btn('+ Timeline', () => UI.addMarker(true))));
    const vids = allMarks('video'), snds = allMarks('audio');
    const nearest = (list) => list.slice().sort((x, y) => Math.abs(x.t - Player.t) - Math.abs(y.t - Player.t))[0];
    let a = Marks.find(Marks.a), s = Marks.find(Marks.b);
    if (!a && vids.length) { a = nearest(vids); Marks.a = a.m.id; }
    if (!s && snds.length) { s = nearest(snds); Marks.b = s.m.id; }
    const target = s || (P.markers.length ? nearest(P.markers.map((m) => ({ t: m.t }))) : null);
    if (a && target) {
      const gap = a.t - target.t, frames = Math.round(Math.abs(gap) * P.fps);
      b.append(heading('Line them up'), note(frames === 0 ? 'These two are on the same frame.' : `The video marker is ${Math.abs(gap).toFixed(2)}s (${frames} frames) ${gap > 0 ? 'after' : 'before'} the ${s ? 'sound marker' : 'nearest timeline marker'}.`),
        h('div', { class: 'duo' }, s ? btn('Slide the sound', () => Marks.sync('sound', a, s), 'primary') : null, btn('Slide the video', () => Marks.sync('video', a, target), 'primary'),
          btn('Slip the footage', () => Marks.sync('slip', a, target)), btn('Bend the speed', () => Marks.sync('bend', a, target))),
        line(btn('Line up all markers in order', () => Marks.syncAll())));
    } else b.append(note('Put one marker on the video and one on the sound at the white line, then line them up with one tap.'));
    const sel = Marks.find(Marks.sel);
    if (sel) {
      b.append(heading(`Selected marker, on ${isSound(sel.c) ? 'the sound' : 'the video'}`),
        stepper('Move it', (d) => Marks.setTime(sel.m.id, sel.t + d), numButton('Marker time', { value: sel.t, min: sel.c.start, max: clipEnd(sel.c), step: frameDur(), unit: 's', commit: (v) => { sel.m.s = srcTime(sel.c, v - sel.c.start); } })),
        line(btn('Go to it', () => { Player.seek(sel.t); UI.renderPanel(); }), btn('Bring to white line', () => Marks.setTime(sel.m.id, Player.t)), btn('Delete', () => Marks.remove(sel.m.id), 'danger')));
    }
    const column = (title, list, current, choose) => h('div', { class: 'mcol' }, h('b', null, title), list.length ? list.map((x, i) => h('button', { class: x.m.id === current ? 'on' : '', onclick: () => { choose(x.m.id); Marks.sel = x.m.id; Player.seek(x.t); UI.refreshTimeline(); UI.renderPanel(); } }, h('span', null, `${i + 1}. ${fmtTime(x.t)}`), h('small', null, shortName(x.c)))) : h('p', { class: 'note' }, 'None yet'));
    if (vids.length || snds.length) b.append(heading('Which two'), h('div', { class: 'mcols' }, column('Video', vids, Marks.a, (v) => { Marks.a = v; }), column('Sound', snds, Marks.b, (v) => { Marks.b = v; })));
    b.append(line(btn('Mark every beat of the sound', () => Marks.beats())),
      note('Drag a flag on the timeline to move it. Flags turn green on the same frame. Nothing here cuts a clip: Slide moves it, Slip changes which footage shows, Bend changes speed so the moment arrives on time.'));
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

