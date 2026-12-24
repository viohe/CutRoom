/* ---------- project actions ---------- */
function addMainClip(meta) {
  const main = mainTrack().id;
  const end = clipsOn(main).reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  const c = makeClip({ assetId: meta.id, trackId: main, start: end, dur: meta.kind === 'image' ? 3 : Math.max(0.1, meta.duration) });
  P.clips.push(c); packMain(); return c;
}
function addOverlayClip(meta) {
  const dur = meta.kind === 'image' ? 3 : meta.duration, start = Player.t;
  const c = makeClip({ assetId: meta.id, trackId: freeTrack('video', start, dur), start, dur, scale: 0.5, fit: 'contain' });
  P.clips.push(c); return c;
}
function addAudioClip(meta, opts = {}) {
  const videoEnd = P.clips.filter(isVisual).reduce((m, c) => Math.max(m, clipEnd(c)), 0);
  const start = opts.start !== undefined ? opts.start : Player.t < videoEnd - 0.2 ? Player.t : 0;
  let dur = meta.duration, fadeOut = 0;
  if (!opts.free && videoEnd > 1 && start + dur > videoEnd + 0.5) { dur = videoEnd - start; fadeOut = Math.min(1, dur / 4); }
  const c = makeClip({ assetId: meta.id, trackId: freeTrack('audio', start, dur), start, dur, fadeOut, voice: !!opts.voice });
  P.clips.push(c); return c;
}
function resolveOverlap(c) {
  if (trackOf(c).main && P.ripple) return;
  if (overlaps(c.trackId, c.start, c.dur, c.id)) c.trackId = freeTrack(trackOf(c).kind, c.start, c.dur, c.id);
}
function setSpeedShape(c, shape, keep) {
  const a = assetOf(c);
  let avg = 0;
  for (let i = 1; i < shape.length; i++) avg += ((shape[i][1] + shape[i - 1][1]) / 2) * (shape[i][0] - shape[i - 1][0]);
  const dur = keep ? c.dur : Math.max(0.1, srcLen(c) / avg);
  const k = keep && avg * dur > a.duration - 0.02 ? (a.duration - 0.02) / (avg * dur) : 1;
  const ratio = dur / c.dur;
  for (const list of Object.values(c.kf)) for (const f of list) f.t *= ratio;
  c.sp = shape.map(([u, s]) => [u * dur, s * k]);
  c.dur = dur;
  if (keep) c.srcIn = clamp(c.srcIn, 0, Math.max(0, a.duration - srcLen(c)));
  packMain(); resolveOverlap(c);
}
async function importFiles(files, role) {
  if (!files.length) return;
  await Home.pending; Home.pending = null;
  const before = snapshot(), wasEmpty = !P.clips.length;
  if (role === 'swap') files = files.slice(0, 1);
  let added = 0, relinked = 0, firstVisual = null;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    UI.busy(`Adding ${i + 1} of ${files.length}\n${f.name}`);
    try {
      const kind = role === 'music' || role === 'library-audio' ? 'audio' : kindOfFile(f);
      const base = f.name.replace(/\.[^.]+$/, '');
      /* a file that went missing from storage: picking it again reconnects its clips */
      await Loader.done; // never mistake a file that is still loading for a lost one
      const lost = Object.values(P.assets).find((a) => !MEDIA.has(a.id) && a.kind === kind && a.name === base);
      if (lost) { await loadRuntime(lost, f); await keepMedia(lost, f); relinked++; continue; }
      const meta = await addAsset(f, base, kind);
      if (role === 'library' || role === 'library-audio') { /* only added to the project */ }
      else if (role === 'swap') swapFootage(clipById(UI.swap), meta)
      else if (kind === 'audio') addAudioClip(meta);
      else if (role === 'overlay') addOverlayClip(meta);
      else addMainClip(meta);
      if (kind !== 'audio' && !firstVisual) firstVisual = meta;
      added++;
    } catch (err) { UI.toast(`${f.name}: ${err.message || 'could not be opened'}`); }
  }
  UI.busy(null);
  if (Home.open && (added || relinked)) setTimeout(() => Home.imported(), 0);
  if (relinked) { UI.toast(`Reconnected ${relinked} missing ${relinked === 1 ? 'file' : 'files'}`); changed(); }
  if (!added) { UI.after = null; return; }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (wasEmpty && firstVisual && !role.startsWith('library')) P.aspect = firstVisual.width > firstVisual.height ? '16:9' : firstVisual.width < firstVisual.height ? '9:16' : '1:1';
  if (snapshot() !== before) pushHistory(before);
  changed();
  if (UI.after) { const then = UI.after; UI.after = null; setTimeout(then, 60); }
}

/* new footage in an old clip: its place, length, effects and keyframes stay */
function swapFootage(c, meta) {
  if (!c) return;
  c.assetId = meta.id; c.marks = undefined; c.srcIn = 0;
  if (meta.kind === 'image') { c.sp = [[0, 1]]; delete c.spEdit; c.reverse = false; return; }
  const need = srcLen(c); if (need > meta.duration - 0.02) { const k = (meta.duration - 0.02) / need; if (k > 0.25) c.sp = c.sp.map(([t, s]) => [t, s * k]); else { c.sp = [[0, 1]]; c.dur = Math.max(0.1, meta.duration - 0.02); } delete c.spEdit; packMain(); }
}

/* ---------- interface ---------- */
const TRACK_BASE = ['v1', 'v2', 'v3', 'a1', 'a2'];
const UI = {
  sel: null, pps: 60, panel: null, live: [], els: new Map(), expect: -1, gesture: null, noClick: 0, half: 195, kfSig: '',

  init() {
    const set = (id, name, filled) => $(id).replaceChildren(icon(name, filled));
    set('btnUndo', 'undo'); set('btnRedo', 'redo'); set('btnStart', 'start'); set('btnPrev', 'left'); set('btnNext', 'right'); set('btnMarker', 'marker'); set('btnZoomOut', 'minus'); set('btnZoomIn', 'plus');
    this.playState();
    $('btnUndo').onclick = undo;
    $('btnRedo').onclick = redo;
    $('btnPlay').onclick = () => Player.toggle();
    $('btnStart').onclick = () => Player.seek(0); $('btnPrev').onclick = () => View.step(-1); $('btnNext').onclick = () => View.step(1);
    $('tc').onclick = () => { if (this.gesture) return; Player.pause(); let to = Player.t; Pad.open({ label: 'Go to', value: Player.t, min: 0, max: Math.max(0.1, projectDuration()), step: 1 / P.fps, unit: 's', def: 0, apply: (v) => { to = v; }, done: () => Player.seek(to) }); };
    $('btnMarker').onclick = () => Marks.toggle();
    $('btnZoomIn').onclick = () => this.zoom(this.pps * 1.6);
    $('btnZoomOut').onclick = () => this.zoom(this.pps / 1.6);
    $('btnProject').onclick = () => Modals.project();
    $('btnAspect').onclick = () => Modals.project();
    $('btnExport').onclick = () => Modals.export();
    Help.init(); Home.init();
    $('btnHelp').replaceChildren(icon('spark')); $('btnHelp').onclick = () => Help.open();
    $('sheetClose').onclick = () => this.closePanel();
    $('modalClose').onclick = () => Modals.close();
    $('btnRecent').onclick = () => { Home.shelf = 'projects'; Home.show('library'); };
    $('saveAct').onclick = () => {
      if (Saver.off === 'tab') location.reload();
      else if (Saver.problem) Saver.now();
      else { Saver.media = ''; this.saveState(); }
    };
    $('btnEmptyAdd').onclick = () => this.pick('fileMedia', 'main');
    for (const id of ['fileMedia', 'fileAudio']) $(id).onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; importFiles(files, this.role); };
    $('fileLut').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importLut(f); };
    Over.init(); this.bindTimeline(); this.bindPreview();
    new ResizeObserver(() => { if (P && !this.gesture) { this.refreshTimeline(); this.follow(); } }).observe($('timeline'));
  },
  pick(input, role) { this.role = role; $(input).click(); },

  select(id) {
    if (this.sel === id) return;
    const lk = id && clipById(id); if (lk && lk.lock) return this.toast('That layer is locked. Unlock it in Layers.');
    this.sel = id; this.closePanel(); this.refreshTimeline(); this.toolbar(); Player.dirty = true;
  },
  refresh() {
    if (this.sel && !clipById(this.sel)) this.sel = null;
    if (this.many) for (const id of this.many) if (!clipById(id)) this.many.delete(id);
    if (Player.aspect !== P.aspect) { Player.aspect = P.aspect; Player.resize(); }
    Player.t = clamp(Player.t, 0, projectDuration());
    $('btnProject').textContent = P.name;
    $('btnAspect').textContent = P.aspect;
    $('btnUndo').disabled = !hist.undo.length;
    $('btnRedo').disabled = !hist.redo.length;
    $('emptyHint').hidden = P.clips.length > 0;
    $('btnRecent').hidden = !Projects.others;
    this.refreshTimeline(); this.follow(); this.toolbar(); this.renderPanel(); this.updateTime();
    for (const id of new Set([...Player.r.texts.keys(), ...[...Player.r.sheets.keys()].map((k) => k.split(':')[1])])) if (!clipById(id)) Player.r.forget(id);
    Fonts.need(Fonts.used());
    Player.dirty = true; Over.draw();
  },

  /* shown whenever something is not being kept */
  saveState() {
    const tab = Saver.off === 'tab', off = Saver.off === 'nostore';
    const msg = tab ? 'CutRoom is open somewhere else, so this copy stopped saving.' : off ? 'Not saving: storage isn’t available. Export before you close.' : Saver.problem || Saver.media;
    $('saveBanner').hidden = !msg;
    $('saveMsg').textContent = msg;
    $('saveAct').textContent = tab ? 'Use this one' : Saver.problem ? 'Retry' : 'OK';
    $('saveAct').hidden = off;
  },

  /* ----- timeline drawing ----- */
  refreshTimeline() {
    /* never swap the elements out from under a finger; every gesture refreshes when it ends */
    if (this.gesture) return;
    const tl = $('timeline'), content = $('tlContent'), vw = tl.clientWidth || 390;
    this.half = vw / 2; this.els.clear();
    content.style.width = projectDuration() * this.pps + vw + 'px';
    const kids = P.markers.map((m) => h('div', { class: 'mk', 'data-t': m.t }));
    for (const tr of P.tracks) {
      const clips = clipsOn(tr.id);
      if (!clips.length && !tr.main && tr.id !== 'a1') continue;
      const off = tr.kind === 'video' ? tr.hidden : tr.muted;
      const row = h('div', { class: `track ${tr.kind}${tr.main ? ' main' : ''}`, 'data-id': tr.id },
        h('button', { class: 'label' + (off ? ' off' : ''), 'aria-label': (tr.kind === 'video' ? 'Show or hide ' : 'Mute ') + tr.name, onclick: () => edit(() => { if (tr.kind === 'video') tr.hidden = !tr.hidden; else tr.muted = !tr.muted; }) }, tr.name));
      clips.forEach((c, i) => {
        row.append(this.clipEl(c, tr));
        const prev = clips[i - 1];
        if (tr.kind === 'video' && prev && Math.abs(clipEnd(prev) - c.start) < 0.05 && c.type === 'media') {
          row.append(h('button', { class: 'trbtn' + (c.trIn ? ' set' : ''), 'data-t': c.start, 'aria-label': 'Transition', onclick: (e) => { e.stopPropagation(); this.sel = c.id; this.refreshTimeline(); this.toolbar(); this.openPanel('trans'); } }, c.trIn ? '⧓' : '+'));
        }
      });
      const sel = clips.find((c) => c.id === this.sel);
      if (sel) for (const edge of ['start', 'end']) row.append(h('div', { class: 'handle', 'data-edge': edge, 'aria-label': 'Trim ' + edge, onpointerdown: (e) => this.startTrim(e, edge) }));
      kids.push(row);
    }
    content.replaceChildren(...kids);
    this.layout();
  },
  clipEl(c, tr) {
    const a = assetOf(c), rt = a && MEDIA.get(a.id), H = tr.main ? 52 : tr.kind === 'video' ? 42 : 36, w = Math.max(3, c.dur * this.pps - 1);
    const kind = ['text', 'adjust', 'shape', 'null', 'camera'].includes(c.type) ? c.type : tr.kind === 'audio' ? 'audio' : tr.main ? 'main' : 'overlay';
    const el = h('div', { class: `clip ${kind}${c.id === this.sel ? ' sel' : ''}${this.many && this.many.has(c.id) ? ' many' : ''}${c.hidden ? ' off' : ''}`, 'data-id': c.id, style: c.label ? `box-shadow:inset 0 3px 0 ${c.label}` : '' });
    if (rt && a.kind !== 'audio' && tr.kind === 'video' && rt.thumbs.length) {
      el.classList.add('hasthumbs');
      const tw = Math.max(24, (H * a.width) / a.height), n = Math.min(60, Math.ceil(w / tw)), strip = h('div', { class: 'thumbs' });
      for (let i = 0; i < n; i++) {
        const lt = Math.min(c.dur, ((i + 0.5) * tw) / this.pps);
        const j = a.kind === 'image' ? 0 : clamp(Math.floor((srcTime(c, lt) / a.duration) * rt.thumbs.length), 0, rt.thumbs.length - 1);
        strip.append(h('img', { src: rt.thumbs[j].src, alt: '', draggable: 'false', style: `left:${i * tw}px;width:${tw}px` }));
      }
      el.append(strip);
    }
    if (rt && rt.peaks && (tr.kind === 'audio' || tr.main)) {
      const cw = clamp(Math.round(w), 1, 1200), cv = h('canvas', { width: cw, height: 36 }), g = cv.getContext('2d');
      g.fillStyle = 'rgba(255,255,255,.7)';
      for (let x = 0; x < cw; x += 2) {
        const p = rt.peaks[Math.floor(srcTime(c, (x / cw) * c.dur) * 50)] || 0;
        const hh = Math.max(1, p * 30 * Math.min(1.5, c.vol));
        g.fillRect(x, 20 - hh / 2, 1.4, hh);
      }
      el.append(cv);
    }
    const badges = [];
    if (hasSource(c)) { const sp = srcLen(c) / c.dur; if (c.sp.length > 2) badges.push('ramp'); else if (Math.abs(sp - 1) > 0.01) badges.push(+sp.toFixed(2) + '×'); }
    if (c.reverse) badges.push('rev');
    if (c.fx.length || c.afx.length) badges.push('fx');
    if (c.muted) badges.push('muted');
    if (c.lock) badges.push('locked');
    if (c.masks && c.masks.length) badges.push('mask');
    if (c.matte) badges.push('inside');
    const name = a && !rt ? 'Missing: ' + a.name : layerName(c);
    el.append(h('div', { class: 'cl' }, (badges.length ? badges.join(' ') + '  ' : '') + name));
    for (const t of new Set(Object.values(c.kf).flat().map((f) => Math.round(f.t * 100) / 100))) if (t >= 0 && t <= c.dur + 0.01) el.append(h('div', { class: 'kfm', style: `left:${clamp(t * this.pps, 4, w - 4)}px` }));
    el.addEventListener('click', () => {
      if (performance.now() - this.noClick < 400) return;
      if (this.many) { if (this.many.has(c.id)) this.many.delete(c.id); else this.many.add(c.id); return this.refresh(); }
      if (this.sel === c.id && c.type === 'text') this.openPanel('text'); else this.select(c.id);
    });
    el.addEventListener('pointerdown', (e) => this.watchLongPress(e, c.id));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    Marks.flags(el, c);
    this.els.set(c.id, el);
    return el;
  },
  /* cheap reposition used while fingers are down, so touch targets are never replaced mid-gesture */
  layout() {
    const content = $('tlContent'), x = (t) => this.half + t * this.pps;
    content.style.width = projectDuration() * this.pps + this.half * 2 + 'px';
    for (const [id, el] of this.els) { const c = clipById(id); if (!c) continue; el.style.left = x(c.start) + 'px'; el.style.width = Math.max(3, c.dur * this.pps - 1) + 'px'; }
    for (const el of content.querySelectorAll('[data-t]')) el.style.left = x(+el.dataset.t) + 'px';
    const c = clipById(this.sel);
    if (c) for (const el of content.querySelectorAll('.handle')) el.style.left = (el.dataset.edge === 'start' ? x(c.start) - 17 : x(clipEnd(c)) - 5) + 'px';
  },
  drawRuler() {
    const cv = $('ruler'), w = cv.clientWidth, ht = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!w) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(ht * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(ht * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, ht);
    const mid = this.gliding ? Player.t : $('timeline').scrollLeft / this.pps, step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find((s) => s * this.pps >= 52) || 300;
    g.fillStyle = '#95a0b4'; g.font = '10px "IBM Plex Mono", monospace'; g.textBaseline = 'top';
    for (let i = Math.floor((mid - w / 2 / this.pps) / (step / 5)); i * (step / 5) <= mid + w / 2 / this.pps; i++) {
      const t = (i * step) / 5, x = w / 2 + (t - mid) * this.pps;
      if (t < 0) continue;
      const major = i % 5 === 0;
      g.fillRect(x, major ? 12 : 16, 1, major ? 10 : 6);
      if (major) g.fillText(step < 1 ? t.toFixed(1) + 's' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, x + 3, 2);
    }
    g.fillStyle = '#ff6a55';
    for (const m of P.markers) { const x = w / 2 + (m.t - mid) * this.pps; if (x > -3 && x < w + 3) g.fillRect(x - 1.5, ht - 5, 3, 5); }
  },
  /* While playing, the strip is slid with a transform, which the phone's graphics chip does
     without repainting every thumbnail. Scrolling takes over again the moment it stops. */
  follow() {
    const tl = $('timeline'), content = $('tlContent'), x = Player.t * this.pps;
    if (Player.playing && !this.gesture) {
      if (!this.gliding) { this.gliding = true; content.classList.add('gliding'); }
      const at = tl.scrollLeft, shift = at - x;
      this.expect = at;
      content.style.transform = `translate3d(${shift}px,0,0)`;
      for (const l of content.getElementsByClassName('label')) l.style.transform = `translateX(${-shift}px)`;
    } else {
      if (this.gliding) {
        this.gliding = false; content.classList.remove('gliding'); content.style.transform = '';
        for (const l of content.getElementsByClassName('label')) l.style.transform = '';
      }
      this.expect = x;
      if (Math.abs(tl.scrollLeft - x) >= 0.5) tl.scrollLeft = x;
    }
    this.drawRuler();
  },
  updateTime() {
    const now = fmtTime(Player.t), total = fmtTime(projectDuration()), tc = $('tc');
    this.flagState();
    if (tc.textContent !== now + total) tc.replaceChildren(now, h('span', null, total));
    if (this.sliding) return;
    for (const f of this.live) f();
    if (this.kfSig && !Player.playing) { const c = clipById(this.sel); if (c && kfSignature(c) !== this.kfSig) this.renderPanel(); }
  },
  /* the flag button shows when a tap would take a marker away */
  flagState() {
    if (this.flagTimer) return;
    this.flagTimer = setTimeout(() => {
      this.flagTimer = 0;
      const on = !Player.playing && !!P && !!Marks.at();
      if (on === this.flagOn) return;
      this.flagOn = on;
      $('btnMarker').replaceChildren(icon(on ? 'unmark' : 'marker')); $('btnMarker').classList.toggle('on', on);
      $('btnMarker').setAttribute('aria-label', on ? 'Remove marker' : 'Add marker');
    }, 90);
  },
  playState() {
    $('btnPlay').replaceChildren(icon(Player.playing ? 'pause' : 'play', true));
    $('btnPlay').setAttribute('aria-label', Player.playing ? 'Pause' : 'Play');
  },
  zoom(pps) { this.pps = clamp(pps, 6, 500); this.refreshTimeline(); this.follow(); },

  /* ----- touch ----- */
  bindTimeline() {
    const tl = $('timeline'), content = $('tlContent');
    tl.addEventListener('scroll', () => {
      this.drawRuler();
      if (this.gesture || Math.abs(tl.scrollLeft - this.expect) < 1.5) return;
      if (Player.playing) Player.pause();
      this.expect = -1;
      Player.t = clamp(tl.scrollLeft / this.pps, 0, projectDuration());
      Player.preview = null; Player.dirty = true;
      this.updateTime();
    }, { passive: true });
    tl.addEventListener('pointerdown', () => { if (Player.playing) Player.pause(); });
    content.addEventListener('click', (e) => { if (performance.now() - this.noClick > 400 && (e.target === content || e.target.classList.contains('track'))) this.select(null); });
    const dist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    let pinch = null;
    tl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2 && !this.gesture) { this.cancelPress && this.cancelPress(); pinch = { d: dist(e) || 1, pps: this.pps }; this.gesture = 'pinch'; e.preventDefault(); }
    }, { passive: false });
    tl.addEventListener('touchmove', (e) => {
      if (pinch && e.touches.length === 2) { this.pps = clamp((pinch.pps * dist(e)) / pinch.d, 6, 500); this.layout(); this.expect = Player.t * this.pps; tl.scrollLeft = this.expect; this.drawRuler(); }
      if (this.gesture && e.cancelable) e.preventDefault();
    }, { passive: false });
    const lift = (e) => { if (pinch && e.touches.length < 2) { pinch = null; this.gesture = null; this.noClick = performance.now(); this.refreshTimeline(); this.follow(); } };
    tl.addEventListener('touchend', lift); tl.addEventListener('touchcancel', lift);
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    const ruler = $('ruler');
    ruler.addEventListener('click', (e) => { const r = ruler.getBoundingClientRect(); Player.seek(tl.scrollLeft / this.pps + (e.clientX - r.left - r.width / 2) / this.pps); });
  },
  drag(pid, onMove, onEnd) {
    const move = (e) => { if (e.pointerId === pid) onMove(e); };
    const up = (e) => {
      if (e.pointerId !== pid) return;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      onEnd(e);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  },
  watchLongPress(e, id) {
    if (this.gesture || !e.isPrimary) return;
    const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId;
    let timer = 0;
    const stop = () => { clearTimeout(timer); this.cancelPress = null; window.removeEventListener('pointermove', watch); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); $('timeline').removeEventListener('scroll', stop); };
    const watch = (ev) => { if (ev.pointerId === pid && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) stop(); };
    timer = setTimeout(() => { stop(); this.startMove(id, x0, y0, pid); }, 380);
    this.cancelPress = stop;
    window.addEventListener('pointermove', watch); window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop);
    $('timeline').addEventListener('scroll', stop);
  },
  snapPoints(self) {
    const pts = [0, Player.t];
    for (const c of P.clips) if (c !== self) pts.push(c.start, clipEnd(c));
    for (const m of P.markers) pts.push(m.t);
    for (const x of allMarks()) if (x.c !== self) pts.push(x.t);
    return pts;
  },
  snapVal(v, pts) {
    let best = v, d = 9 / this.pps;
    for (const p of pts) if (Math.abs(p - v) < d) { d = Math.abs(p - v); best = p; }
    return best;
  },
  startMove(id, x0, y0, pid) {
    const c = clipById(id), el = this.els.get(id), tl = $('timeline');
    if (!c || !el) return;
    if (c.lock) return this.toast('That layer is locked. Unlock it in Layers.');
    if (this.many && !this.many.has(id)) this.many.add(id);
    const with_ = this.many ? [...this.many].filter((q) => q !== id && this.els.get(q)).map((q) => this.els.get(q)) : [];
    Player.pause();
    this.gesture = 'move';
    el.classList.add('drag');
    if (navigator.vibrate) navigator.vibrate(12);
    const rows = [...$('tlContent').querySelectorAll('.track')].map((r) => ({ id: r.dataset.id, rect: r.getBoundingClientRect() }));
    const s0 = tl.scrollLeft;
    let x = x0, y = y0, raf = 0;
    /* a clip with markers clicks into place when one of them reaches another marker */
    const free = !(trackOf(c).main && P.ripple);
    let snapped = null;
    const paint = () => {
      let dx = x - x0 + tl.scrollLeft - s0;
      const to = free ? Marks.snapStart(c, c.start + dx / this.pps, 10 / this.pps) : null;
      if (to !== null) { dx = (to - c.start) * this.pps; if (snapped !== to && navigator.vibrate) navigator.vibrate(8); }
      snapped = to;
      el.style.transform = `translate(${dx}px, ${this.many ? 0 : y - y0}px)`;
      for (const w of with_) w.style.transform = `translateX(${dx}px)`;
    };
    const auto = () => { const r = tl.getBoundingClientRect(), v = x < r.left + 34 ? -8 : x > r.right - 34 ? 8 : 0; if (v) { tl.scrollLeft += v; paint(); } raf = requestAnimationFrame(auto); };
    raf = requestAnimationFrame(auto);
    this.drag(pid, (e) => { x = e.clientX; y = e.clientY; paint(); }, (ev) => {
      cancelAnimationFrame(raf);
      this.noClick = performance.now();
      const dt = (x - x0 + tl.scrollLeft - s0) / this.pps, moved = Math.hypot(x - x0, y - y0) > 6 || Math.abs(tl.scrollLeft - s0) > 6;
      this.gesture = null;
      el.classList.remove('drag'); el.style.transform = ''; for (const w of with_) w.style.transform = '';
      if (this.many) { if (moved && ev.type === 'pointerup') this.dropMany(dt); else this.refresh(); return; }
      this.sel = c.id;
      if (moved && ev.type === 'pointerup') this.dropClip(c, dt, y, rows); else this.refresh();
    });
  },
  dropMany(dt) {
    const list = [...this.many].map(clipById).filter((c) => c && !c.lock), stuck = list.filter((c) => trackOf(c).main && P.ripple), free = list.filter((c) => !stuck.includes(c));
    if (!free.length) { this.refresh(); return this.toast('Clips on the magnetic main track move one at a time'); }
    edit(() => {
      const d = Math.max(dt, -Math.min(...free.map((c) => c.start))), pts = this.snapPoints(null).filter((t) => !free.some((c) => Math.abs(c.start - t) < 1e-3 || Math.abs(clipEnd(c) - t) < 1e-3)), a = Math.min(...free.map((c) => c.start)) + d, by = d + this.snapVal(a, pts) - a;
      for (const c of free) c.start = Math.max(0, c.start + by);
      for (const c of free) resolveOverlap(c);
    });
    if (stuck.length) this.toast('Clips on the magnetic main track stayed where they were');
  },
  dropClip(c, dt, y, rows) {
    edit(() => {
      const from = trackOf(c), hit = rows.find((r) => y >= r.rect.top && y <= r.rect.bottom);
      let tid = c.trackId;
      if (hit) { const t = P.tracks.find((q) => q.id === hit.id); if (t && t.kind === from.kind && !(t.main && c.type !== 'media')) tid = t.id; }
      else if (rows.length && y < rows[0].rect.top && from.kind === 'video') tid = addTrack('video').id;
      else if (rows.length && y > rows[rows.length - 1].rect.bottom && from.kind === 'audio') tid = addTrack('audio').id;
      const dest = P.tracks.find((q) => q.id === tid);
      const raw = Math.max(0, c.start + dt);
      c.trackId = tid;
      if (dest.main && P.ripple) {
        const mid = raw + c.dur / 2, others = clipsOn(tid).filter((o) => o !== c);
        const at = others.filter((o) => o.start + o.dur / 2 < mid).length;
        others.splice(at, 0, c);
        let cur = 0;
        for (const o of others) { o.start = cur; cur += o.dur; }
      } else {
        const pts = this.snapPoints(c), a = this.snapVal(raw, pts), b = this.snapVal(raw + c.dur, pts) - c.dur, mk = Marks.snapStart(c, raw, 10 / this.pps);
        c.start = Math.max(0, mk !== null ? mk : a !== raw ? a : b);
        if (overlaps(tid, c.start, c.dur, c.id)) c.trackId = freeTrack(dest.kind, c.start, c.dur, c.id);
      }
      packMain();
    });
  },
  startTrim(e, edge) {
    e.preventDefault(); e.stopPropagation();
    const c = clipById(this.sel);
    if (!c || this.gesture) return;
    Player.pause();
    const tl = $('timeline'), content = $('tlContent'), before = snapshot(), orig = clone(c), x0 = e.clientX, s0 = tl.scrollLeft;
    const ripple = trackOf(c).main && P.ripple, pts = this.snapPoints(c);
    const others = clipsOn(c.trackId).filter((o) => o !== c);
    const floor = Math.max(0, ...others.filter((o) => o.start < orig.start).map(clipEnd));
    const ceil = Math.min(1e9, ...others.filter((o) => o.start > orig.start).map((o) => o.start));
    liveEnd();
    this.gesture = 'trim'; content.classList.add('busy');
    this.drag(e.pointerId, (ev) => {
      let d = (ev.clientX - x0) / this.pps;
      if (!(ripple && edge === 'start')) { const at = (edge === 'start' ? orig.start : orig.start + orig.dur) + d; d += this.snapVal(at, pts) - at; }
      if (!ripple) d = edge === 'start' ? Math.max(d, floor - orig.start) : Math.min(d, ceil - orig.start - orig.dur);
      Object.assign(c, trimClip(orig, edge, d));
      /* on the magnetic track a left-edge trim keeps its place; moving the start could jump past a neighbour */
      if (ripple && edge === 'start') c.start = orig.start;
      packMain(); this.layout();
      if (ripple && edge === 'start') tl.scrollLeft = s0 - (orig.dur - c.dur) * this.pps;
      Player.preview = edge === 'start' ? c.start + 0.001 : clipEnd(c) - 0.5 / P.fps;
      Player.dirty = true;
      $('tc').replaceChildren(fmtTime(c.dur), h('span', null, ' clip length'));
    }, (ev) => {
      this.gesture = null; content.classList.remove('busy'); Player.preview = null; this.noClick = performance.now();
      if (ev.type === 'pointercancel') { Object.assign(c, orig); packMain(); }
      if (snapshot() !== before) pushHistory(before);
      Player.t = clamp(tl.scrollLeft / this.pps, 0, projectDuration());
      changed();
    });
  },
  bindPreview() {
    const cv = $('view'), pts = new Map();
    let g = null, tap = null, z = null;
    const mid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
    const target = () => (Player.playing ? null : Over.sel());
    const gap = (p) => (p.length > 1 ? Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) : 0);
    const rebase = () => {
      const c = target(), p = [...pts.values()], two = p.length > 1;
      g = null; z = null;
      if (!p.length) return;
      /* with nothing selected, two fingers look closer at the picture */
      if (!c) { if (two || Over.zoom.k > 1) z = { m: mid(p), d: gap(p), ...Over.zoom, two }; return; }
      const lt = clamp(Player.t - c.start, 0, c.dur);
      g = { c, lt, m: mid(p), d: gap(p), a: two ? Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) : 0, x: valAt(c, 'x', lt), y: valAt(c, 'y', lt), s: valAt(c, 'scale', lt), r: valAt(c, 'rot', lt), pushed: !!(g && g.pushed) };
      /* a layer that follows another moves in its leader's directions, so the finger's movement is turned to match */
      const M = c.parent && Space.part(c.parent, Player.t) ? M4.inv(M4.mul(Space.world(Space.part(c.parent, Player.t), Player.t), c.pin || M4.I)) : null;
      g.by = M ? (dx, dy) => { const [W, H] = Space.frame(), X = dx * W, Y = dy * H; return [(M[0] * X + M[1] * Y) / W, (M[4] * X + M[5] * Y) / H]; } : (dx, dy) => [dx, dy];
    };
    cv.addEventListener('pointerdown', (e) => {
      if (Over.hot !== null) return;
      if (!pts.size && Over.down(e)) return;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) tap = { x: e.clientX, y: e.clientY, moved: false }; else if (tap) tap.moved = true;
      rebase();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 7) tap.moved = true;
      const p = [...pts.values()], m = mid(p);
      if (z && tap && tap.moved) {
        const k = z.two && z.d ? clamp((z.k * gap(p)) / z.d, 1, 8) : z.k, r = $('stage').getBoundingClientRect(), cx = z.m[0] - r.left - r.width / 2, cy = z.m[1] - r.top - r.height / 2;
        return Over.setZoom(k, (m[0] - z.m[0]) + cx - ((cx - z.x) * k) / z.k, (m[1] - z.m[1]) + cy - ((cy - z.y) * k) / z.k);
      }
      if (!g || !tap || !tap.moved) return;
      Player.pause();
      liveStart(); g.pushed = true; this.gesture = 'preview';
      const f = Over.frame(), [dx, dy] = g.by((m[0] - g.m[0]) / f.w, (m[1] - g.m[1]) / f.h);
      let x = g.x + dx, y = g.y + dy;
      /* the middle of the frame holds on gently */
      const sx = Math.abs(x) * f.w < 7, sy = Math.abs(y) * f.h < 7, was = Over.snap || {};
      if (sx) x = 0; if (sy) y = 0;
      if (((sx && !was.x) || (sy && !was.y)) && navigator.vibrate) navigator.vibrate(6);
      Over.snap = sx || sy ? { x: sx, y: sy } : null;
      setVal(g.c, 'x', g.lt, x); setVal(g.c, 'y', g.lt, y);
      if (p.length > 1 && g.d) {
        setVal(g.c, 'scale', g.lt, clamp((g.s * gap(p)) / g.d, 0.02, 12));
        let r = g.r + ((Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) - g.a) * 180) / Math.PI; if (Math.abs(r) < 2.5) r = 0; setVal(g.c, 'rot', g.lt, r);
      }
      Player.dirty = true;
    });
    const end = (e) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size) return rebase();
      Over.snap = null;
      if (tap && !tap.moved && e.type === 'pointerup') this.tapPreview(e);
      if (g && g.pushed) { this.gesture = null; liveEnd(); saveSoon(); this.refresh(); }
      g = null; tap = null; z = null;
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  },
  /* a tap on a title, shape or overlay picks it; anywhere else plays or pauses */
  tapPreview(e) {
    if (!Player.playing && !this.panel) {
      const p = Over.spotAt(e), order = P.tracks.map((x) => x.id), sel = clipById(this.sel);
      const hit = P.clips.filter((c) => isVisual(c) && !trackOf(c).main && ['media', 'text', 'shape'].includes(c.type) && !c.lock && !c.hidden && Player.t >= c.start && Player.t < clipEnd(c)).sort((a, b) => order.indexOf(a.trackId) - order.indexOf(b.trackId)).find((c) => {
        const M = M3.inv(Over.place(c)), b = Space.box(c, Over.lt(c)); if (!M) return false;
        const [u, v] = M3.at(M, p[0], p[1]); return u >= b[0] && u <= b[2] && v >= b[1] && v <= b[3] && !(b[0] <= 0 && b[2] >= 1 && valAt(c, 'scale', Over.lt(c)) > 0.98 && c.type === 'media');
      });
      if (hit && hit !== sel) return this.select(hit.id);
    }
    Player.toggle();
  },

  /* ----- actions ----- */
  /* works while the song plays, so it must not go through edit(), which pauses */
  addMarker(keep) {
    liveEnd();
    const before = snapshot(), i = P.markers.findIndex((m) => Math.abs(m.t - Player.t) < 0.08);
    if (i >= 0 && (Player.playing || keep)) return;
    if (i >= 0) P.markers.splice(i, 1); else P.markers.push({ id: uid('m'), t: Player.t, kind: 'user' });
    P.markers.sort((a, b) => a.t - b.t);
    pushHistory(before);
    $('btnUndo').disabled = false; $('btnRedo').disabled = true;
    this.refreshTimeline(); this.drawRuler(); this.renderPanel(); saveSoon();
  },
  split() {
    const t = Player.t, inside = (c) => c && t > c.start + 0.05 && t < clipEnd(c) - 0.05;
    let c = clipById(this.sel);
    if (!inside(c)) c = clipsOn(mainTrack().id).find(inside);
    if (!c) return this.toast('Move the white line over a clip, then split');
    edit(() => splitClip(c, t));
  },
  remove(c) { if (c.lock) return this.toast('That layer is locked. Unlock it in Layers.'); this.sel = null; this.closePanel(); edit(() => { this.letGo(c); P.clips = P.clips.filter((x) => x !== c); packMain(); }); },
  duplicate(c) {
    edit(() => {
      const n = clone(c);
      n.id = uid('c'); n.trIn = null; delete n.root;
      if (trackOf(c).main && P.ripple) n.start = clipEnd(c) - 0.0001;
      else { n.start = clipEnd(c); if (overlaps(c.trackId, n.start, n.dur)) n.trackId = freeTrack(trackOf(c).kind, n.start, n.dur); }
      P.clips.push(n); packMain(); this.sel = n.id;
    });
  },
  async freeze(c) {
    const a = assetOf(c), t = Player.t >= c.start && Player.t < clipEnd(c) ? Player.t : c.start;
    this.busy('Grabbing the frame');
    let v;
    try {
      v = makeVideo(MEDIA.get(a.id).url); Pool.box && Pool.box.append(v);
      await waitMeta(v); await primeVideo(v); await exactSeek(v, srcTime(c, t - c.start));
      const cv = document.createElement('canvas'); cv.width = v.videoWidth; cv.height = v.videoHeight;
      cv.getContext('2d').drawImage(v, 0, 0);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
      const meta = await addAsset(blob, a.name + ' freeze', 'image');
      edit(() => {
        /* the still looks like the moment it was taken from, including anything animated */
        const lt = t - c.start, at = (k) => valAt(c, k, lt);
        const fx = clone(c.fx).map((f) => { for (const k of Object.keys(f.p)) f.p[k] = at(`fx.${f.id}.${k}`); return f; });
        const still = makeClip({ assetId: meta.id, trackId: c.trackId, start: t - 0.00001, dur: 1.5, x: at('x'), y: at('y'), scale: at('scale'), rot: at('rot'), opacity: at('opacity'), blend: c.blend, fit: c.fit, flip: c.flip, fx });
        if (trackOf(c).main && P.ripple) splitClip(c, t); else still.trackId = freeTrack('video', t, 1.5);
        P.clips.push(still); packMain(); this.sel = still.id;
      });
    } catch (e) { this.toast(e.message || 'Could not grab that frame'); }
    if (v) { v.removeAttribute('src'); v.load(); v.remove(); }
    this.busy(null);
  },
  detachAudio(c) {
    edit(() => {
      const sound = makeClip({ assetId: c.assetId, trackId: freeTrack('audio', c.start, c.dur), start: c.start, dur: c.dur, srcIn: c.srcIn, sp: clone(c.sp), reverse: c.reverse, vol: c.vol, voice: true,
        kf: c.kf.vol ? { vol: clone(c.kf.vol) } : {}, fadeIn: c.fadeIn, fadeOut: c.fadeOut, pan: c.pan, afx: clone(c.afx), pitch: c.pitch, duck: c.duck });
      P.clips.push(sound);
      this.sel = sound.id; // the next thing anyone does is to the sound
      c.muted = true;
    });
    this.toast('Sound moved to an audio track');
  },
  addText() {
    const start = Player.t, dur = 3;
    edit(() => {
      const c = makeClip({ type: 'text', trackId: freeTrack('video', start, dur), start, dur, animIn: 'pop', animOut: 'fade', text: textPreset('impact') });
      P.clips.push(c); this.sel = c.id;
    });
    Player.seek(start + 0.6);
    this.openPanel('text');
  },
  addAdjust(panel) {
    const total = projectDuration();
    if (!total) return this.toast('Add a video or photo first');
    const whole = Player.t < 0.1 || Player.t > total - 0.3;
    const start = whole ? 0 : Player.t, dur = whole ? total : Math.min(4, total - start);
    edit(() => {
      const top = P.tracks.find((t) => t.kind === 'video');
      const tid = top.main || overlaps(top.id, start, dur) ? addTrack('video').id : top.id;
      const c = makeClip({ type: 'adjust', trackId: tid, start, dur });
      P.clips.push(c); this.sel = c.id;
    });
    this.openPanel(panel);
  },

  /* ----- bottom toolbar ----- */
  toolbar() {
    const c = clipById(this.sel), nav = $('toolbar');
    const item = (ic, label, fn, cls) => h('button', { onclick: fn, class: cls }, icon(ic), label);
    const panel = (ic, label, name, cls) => item(ic, label, () => this.openPanel(name), cls);
    let items;
    if (this.many) {
      const n = this.many.size, list = () => [...this.many].map(clipById).filter(Boolean), need = (fn) => () => (this.many.size ? fn() : this.toast('Tap the clips you want first'));
      items = [item('check', n ? `Done (${n})` : 'Done', () => this.pickMany(false), 'back'), item('pick', 'All', () => { this.many = new Set(P.clips.map((x) => x.id)); this.refresh(); }), item('right', 'After line', () => { this.many = new Set(P.clips.filter((x) => x.start >= Player.t - 0.02).map((x) => x.id)); this.refresh(); }),
        item('layers', 'Group', need(() => Layers.group())), item('align', 'Align', need(() => this.openPanel('align'))), Layers.held ? item('brush', 'Paste look', need(() => Layers.pasteSheet(list()))) : null,
        item('eyeoff', 'Hide', need(() => edit(() => { const on = list().some((x) => !x.hidden); for (const x of list()) { if (isSound(x)) x.muted = on; else if (on) x.hidden = true; else delete x.hidden; } }))),
        item('copy', 'Copy', need(() => this.copyMany())), item('trash', 'Delete', need(() => { const ids = this.many; this.many = null; edit(() => { for (const x of P.clips.filter((q) => ids.has(q.id))) this.letGo(x); P.clips = P.clips.filter((x) => !ids.has(x.id)); packMain(); }); }), 'danger')].filter(Boolean);
    } else if (!c) {
      items = [
        panel('media', 'Add', 'add'), panel('wand', 'Auto sync', 'auto', 'auto'), panel('music', 'Music', 'music'), panel('sfx', 'Sounds', 'sfx'),
        item('text', 'Text', () => this.addText()), panel('shape', 'Shapes', 'shapes'), item('pip', 'Overlay', () => this.pick('fileMedia', 'overlay')),
        item('fx', 'Effects', () => this.addAdjust('fx')), item('color', 'Color', () => this.addAdjust('color')), item('camera', 'Camera', () => Layers.addCamera()),
        panel('layers', 'Layers', 'layers'), panel('marker', 'Markers', 'marks'), panel('beat', 'Beats', 'beats'), panel('mic', 'Voice', 'voice'),
        item('split', 'Split', () => this.split()), item('pick', 'Select', () => this.pickMany(true)), panel('view', 'View', 'view')
      ];
    } else {
      const a = assetOf(c), audio = trackOf(c).kind === 'audio', video = a && a.kind === 'video';
      const del = item('trash', 'Delete', () => this.remove(c), 'danger'), copy = item('copy', 'Copy', () => this.duplicate(c)), split = item('split', 'Split', () => this.split());
      const move = panel('move', 'Motion', 'transform'), graph = panel('graph', 'Graph', 'graph'), layer = panel('layers', 'Layer', 'layer'), align = panel('align', 'Align', 'align'), mask = panel('mask', 'Masks', 'masks');
      const look = [item('brush', 'Copy look', () => Layers.take(c)), Layers.held && Layers.held.c.id !== c.id ? item('brush', 'Paste look', () => Layers.pasteSheet([c])) : null];
      const time = [panel('marker', 'Markers', 'marks'), panel('timing', 'Timing', 'timing')];
      items = [item('back', 'Back', () => this.select(null), 'back'), split, del];
      if (c.type === 'text') items.push(panel('text', 'Edit text', 'text'), panel('anim', 'Animate', 'animate'), move, panel('fx', 'Effects', 'fx'), panel('color', 'Color', 'color'), mask, graph, layer, align, ...time, ...look, copy);
      else if (c.type === 'shape') items.push(panel('shape', 'Shape', 'shape'), panel('anim', 'Animate', 'animate'), move, panel('fx', 'Effects', 'fx'), panel('color', 'Color', 'color'), mask, graph, layer, align, ...time, ...look, copy);
      else if (c.type === 'adjust') items.push(panel('fx', 'Effects', 'fx'), panel('color', 'Color', 'color'), panel('move', 'Strength', 'transform'), graph, layer, ...time, ...look, copy);
      else if (c.type === 'null' || c.type === 'camera') items.push(move, graph, layer, ...time, copy);
      else if (audio) items.push(panel('volume', 'Volume', 'volume'), panel('audio', 'Audio FX', 'afx'), panel('speed', 'Speed', 'speed'), panel('beat', 'Beats', 'beats'), graph, ...time, item('swap', 'Replace', () => Layers.replace(c)), ...look, copy);
      else {
        if (video) items.push(panel('speed', 'Speed', 'speed'), panel('volume', 'Volume', 'volume'));
        items.push(panel('fx', 'Effects', 'fx'), panel('color', 'Color', 'color'), move, panel('anim', 'Animate', 'animate'), mask, panel('trans', 'Transition', 'trans'), graph, layer);
        if (video && a.hasAudio) items.push(panel('audio', 'Audio FX', 'afx'));
        items.push(...time);
        if (video) items.push(item('reverse', c.reverse ? 'Forward' : 'Reverse', () => edit(() => { c.reverse = !c.reverse; })), item('freeze', 'Freeze', () => this.freeze(c)));
        items.push(align, item('swap', 'Replace', () => Layers.replace(c)), trackOf(c).main
          ? item('pip', 'To overlay', () => edit(() => { c.trackId = freeTrack('video', c.start, c.dur, c.id); c.trIn = null; packMain(); }))
          : item('pip', 'To main', () => edit(() => { c.trackId = mainTrack().id; packMain(); resolveOverlap(c); })), ...look, copy);
      }
      items = items.filter(Boolean);
    }
    const context = this.many ? 'many' : c ? c.id : '';
    const keep = nav.dataset.context === context ? nav.scrollLeft : 0;
    nav.dataset.context = context;
    nav.replaceChildren(...items);
    nav.scrollLeft = keep;
  },
  /* picking several clips: taps add and remove, then one tool acts on all of them */
  many: null,
  pickMany(on) { this.closePanel(); this.many = on ? new Set(clipById(this.sel) ? [this.sel] : []) : null; this.sel = null; this.refresh(); if (on) this.toast('Tap every clip you want. Hold one to drag them all.'); },
  /* layers that followed a clip about to go stay where they are */
  letGo(c) { for (const x of P.clips) { if (x.parent === c.id) Space.unlink(x, clamp(Player.t, c.start, clipEnd(c))); if (x.matte && x.matte.id === c.id) delete x.matte; } },
  copyMany() {
    const list = [...this.many].map(clipById).filter(Boolean), a = Math.min(...list.map((c) => c.start)), z = Math.max(...list.map(clipEnd)), at = Math.max(z, 0), ids = new Map();
    edit(() => { const fresh = list.map((c) => { const n = clone(c); n.id = uid('c'); delete n.root; ids.set(c.id, n.id); n.start = c.start - a + at; n.trIn = null; return n; }); for (const n of fresh) { if (ids.has(n.parent)) n.parent = ids.get(n.parent); if (n.matte && ids.has(n.matte.id)) n.matte = { ...n.matte, id: ids.get(n.matte.id) }; if (!(trackOf(n).main && P.ripple) && overlaps(n.trackId, n.start, n.dur)) n.trackId = freeTrack(trackOf(n).kind, n.start, n.dur); P.clips.push(n); } packMain(); this.many = new Set(ids.values()); });
    this.toast('Copied after the last one');
  },

  /* ----- panels ----- */
  openPanel(name) {
    const c = clipById(this.sel);
    Player.pause();
    if (c && ['fx', 'color', 'transform', 'speed', 'text', 'animate', 'masks', 'shape', 'graph', 'layer', 'align'].includes(name) && (Player.t < c.start || Player.t >= clipEnd(c))) Player.seek(c.start + Math.min(c.dur / 2, 0.6));
    this.panel = name;
    $('app').classList.add('panel-open');
    $('sheet').hidden = false;
    $('sheetBody').scrollTop = 0;
    this.renderPanel(); Over.draw();
  },
  closePanel() {
    Pad.close(); if (Over.pen) Over.penStop(); Over.spot = -1;
    liveEnd();
    Voice.stop();
    this.panel = null; this.live = []; this.kfSig = ''; this.sliding = false;
    $('sheet').hidden = true;
    $('app').classList.remove('panel-open');
    Over.draw();
  },
  renderPanel() {
    if (!this.panel) return;
    const def = PANELS[this.panel], c = clipById(this.sel);
    if (def.clip && !c) return this.closePanel();
    const body = $('sheetBody'), top = body.scrollTop;
    this.live = []; this.kfSig = ''; this.sliding = false;
    $('sheetTitle').textContent = def.title;
    body.replaceChildren();
    def.render(body, c);
    tidy(body);
    body.scrollTop = top;
  },
  toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { t.hidden = true; }, 3400);
  },
  busy(msg) { const b = $('busy'); b.hidden = !msg; b.textContent = msg || ''; }
};

