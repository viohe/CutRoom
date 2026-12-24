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

/* ---------- interface ---------- */
const TRACK_BASE = ['v1', 'v2', 'v3', 'a1', 'a2'];
const UI = {
  sel: null, pps: 60, panel: null, live: [], els: new Map(), expect: -1, gesture: null, noClick: 0, half: 195, kfSig: '',

  init() {
    const set = (id, name, filled) => $(id).replaceChildren(icon(name, filled));
    set('btnUndo', 'undo'); set('btnRedo', 'redo'); set('btnStart', 'start'); set('btnMarker', 'marker'); set('btnZoomOut', 'minus'); set('btnZoomIn', 'plus');
    this.playState();
    $('btnUndo').onclick = undo;
    $('btnRedo').onclick = redo;
    $('btnPlay').onclick = () => Player.toggle();
    $('btnStart').onclick = () => Player.seek(0);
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
    this.bindTimeline(); this.bindPreview();
    new ResizeObserver(() => { if (P && !this.gesture) { this.refreshTimeline(); this.follow(); } }).observe($('timeline'));
  },
  pick(input, role) { this.role = role; $(input).click(); },

  select(id) {
    if (this.sel === id) return;
    this.sel = id; this.closePanel(); this.refreshTimeline(); this.toolbar(); Player.dirty = true;
  },
  refresh() {
    if (this.sel && !clipById(this.sel)) this.sel = null;
    if (Player.aspect !== P.aspect) { Player.aspect = P.aspect; Player.resize(); }
    Player.t = clamp(Player.t, 0, projectDuration());
    $('btnProject').textContent = P.name;
    $('btnAspect').textContent = P.aspect;
    $('btnUndo').disabled = !hist.undo.length;
    $('btnRedo').disabled = !hist.redo.length;
    $('emptyHint').hidden = P.clips.length > 0;
    $('btnRecent').hidden = !Projects.others;
    this.refreshTimeline(); this.follow(); this.toolbar(); this.renderPanel(); this.updateTime();
    for (const id of Player.r.texts.keys()) if (!clipById(id)) {
      Player.r.texts.delete(id);
      const t = Player.r.texs.get('text:' + id);
      if (t) { Player.r.gl.deleteTexture(t.tex); Player.r.texs.delete('text:' + id); }
    }
    Player.dirty = true;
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
    const kind = c.type === 'text' ? 'text' : c.type === 'adjust' ? 'adjust' : tr.kind === 'audio' ? 'audio' : tr.main ? 'main' : 'overlay';
    const el = h('div', { class: `clip ${kind}${c.id === this.sel ? ' sel' : ''}`, 'data-id': c.id });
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
    const name = c.type === 'text' ? c.text.str.replace(/\n/g, ' ') : c.type === 'adjust' ? 'Adjustment layer' : a ? (rt ? a.name : 'Missing: ' + a.name) : '';
    el.append(h('div', { class: 'cl' }, (badges.length ? badges.join(' ') + '  ' : '') + name));
    for (const t of new Set(Object.values(c.kf).flat().map((f) => Math.round(f.t * 100) / 100))) if (t >= 0 && t <= c.dur + 0.01) el.append(h('div', { class: 'kfm', style: `left:${clamp(t * this.pps, 4, w - 4)}px` }));
    el.addEventListener('click', () => {
      if (performance.now() - this.noClick < 400) return;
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
    const now = fmtTime(Player.t), total = ' / ' + fmtTime(projectDuration()), tc = $('tc');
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
      el.style.transform = `translate(${dx}px, ${y - y0}px)`;
    };
    const auto = () => { const r = tl.getBoundingClientRect(), v = x < r.left + 34 ? -8 : x > r.right - 34 ? 8 : 0; if (v) { tl.scrollLeft += v; paint(); } raf = requestAnimationFrame(auto); };
    raf = requestAnimationFrame(auto);
    this.drag(pid, (e) => { x = e.clientX; y = e.clientY; paint(); }, (ev) => {
      cancelAnimationFrame(raf);
      this.noClick = performance.now();
      const dt = (x - x0 + tl.scrollLeft - s0) / this.pps, moved = Math.hypot(x - x0, y - y0) > 6 || Math.abs(tl.scrollLeft - s0) > 6;
      this.gesture = null;
      el.classList.remove('drag'); el.style.transform = '';
      this.sel = c.id;
      if (moved && ev.type === 'pointerup') this.dropClip(c, dt, y, rows); else this.refresh();
    });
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
    let g = null, tap = null;
    const mid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
    const target = () => { const c = clipById(this.sel); return c && isVisual(c) && c.type !== 'adjust' && Player.t >= c.start - 0.001 && Player.t < clipEnd(c) + 0.001 ? c : null; };
    const rebase = () => {
      const c = target(), p = [...pts.values()];
      if (!c || !p.length) { g = null; return; }
      const lt = clamp(Player.t - c.start, 0, c.dur), two = p.length > 1;
      g = { c, lt, m: mid(p), d: two ? Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) : 0, a: two ? Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) : 0, x: valAt(c, 'x', lt), y: valAt(c, 'y', lt), s: valAt(c, 'scale', lt), r: valAt(c, 'rot', lt), pushed: !!(g && g.pushed) };
    };
    cv.addEventListener('pointerdown', (e) => {
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) tap = { x: e.clientX, y: e.clientY, moved: false }; else if (tap) tap.moved = true;
      rebase();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 7) tap.moved = true;
      if (!g || !tap || !tap.moved) return;
      Player.pause();
      liveStart(); g.pushed = true; this.gesture = 'preview';
      const p = [...pts.values()], m = mid(p), r = cv.getBoundingClientRect(), k = Math.min(r.width / cv.width, r.height / cv.height);
      setVal(g.c, 'x', g.lt, g.x + (m[0] - g.m[0]) / (cv.width * k));
      setVal(g.c, 'y', g.lt, g.y + (m[1] - g.m[1]) / (cv.height * k));
      if (p.length > 1 && g.d) {
        setVal(g.c, 'scale', g.lt, clamp((g.s * Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1])) / g.d, 0.05, 8));
        setVal(g.c, 'rot', g.lt, g.r + ((Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) - g.a) * 180) / Math.PI);
      }
      Player.dirty = true;
    });
    const end = (e) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size) return rebase();
      if (tap && !tap.moved && e.type === 'pointerup') Player.toggle();
      if (g && g.pushed) { this.gesture = null; liveEnd(); saveSoon(); this.refresh(); }
      g = null; tap = null;
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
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
  remove(c) { this.sel = null; this.closePanel(); edit(() => { P.clips = P.clips.filter((x) => x !== c); packMain(); }); },
  duplicate(c) {
    edit(() => {
      const n = clone(c);
      n.id = uid('c'); n.trIn = null;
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
    const panel = (ic, label, name) => item(ic, label, () => this.openPanel(name));
    let items;
    if (!c) {
      items = [
        panel('media', 'Add', 'add'), item('wand', 'Auto sync', () => this.openPanel('auto'), 'auto'), panel('music', 'Music', 'music'), panel('sfx', 'Sounds', 'sfx'),
        item('text', 'Text', () => this.addText()), item('pip', 'Overlay', () => this.pick('fileMedia', 'overlay')),
        item('fx', 'Effects', () => this.addAdjust('fx')), item('color', 'Color', () => this.addAdjust('color')),
        panel('marker', 'Markers', 'marks'), panel('beat', 'Beats', 'beats'), panel('mic', 'Voice', 'voice'),
        item('split', 'Split', () => this.split())
      ];
    } else {
      const a = assetOf(c), audio = trackOf(c).kind === 'audio', video = a && a.kind === 'video';
      items = [item('back', 'Back', () => this.select(null), 'back'), item('split', 'Split', () => this.split()), panel('marker', 'Markers', 'marks'), panel('timing', 'Timing', 'timing')];
      if (c.type === 'text') items.push(panel('text', 'Edit text', 'text'), panel('anim', 'Animate', 'animate'), panel('move', 'Motion', 'transform'), panel('fx', 'Effects', 'fx'));
      else if (c.type === 'adjust') items.push(panel('fx', 'Effects', 'fx'), panel('color', 'Color', 'color'), panel('move', 'Strength', 'transform'));
      else if (audio) items.push(panel('volume', 'Volume', 'volume'), panel('audio', 'Audio FX', 'afx'), panel('speed', 'Speed', 'speed'), panel('beat', 'Beats', 'beats'));
      else {
        items.push(panel('fx', 'Effects', 'fx'), panel('color', 'Color', 'color'));
        if (video) items.push(panel('speed', 'Speed', 'speed'));
        items.push(panel('move', 'Motion', 'transform'), panel('anim', 'Animate', 'animate'), panel('trans', 'Transition', 'trans'));
        if (video) {
          items.push(panel('volume', 'Volume', 'volume'));
          if (a.hasAudio) items.push(panel('audio', 'Audio FX', 'afx'));
          items.push(item('reverse', c.reverse ? 'Forward' : 'Reverse', () => edit(() => { c.reverse = !c.reverse; })), item('freeze', 'Freeze', () => this.freeze(c)));
        }
        items.push(trackOf(c).main
          ? item('layers', 'To overlay', () => edit(() => { c.trackId = freeTrack('video', c.start, c.dur, c.id); c.trIn = null; packMain(); }))
          : item('layers', 'To main', () => edit(() => { c.trackId = mainTrack().id; packMain(); resolveOverlap(c); })));
      }
      items.push(item('copy', 'Copy', () => this.duplicate(c)), item('trash', 'Delete', () => this.remove(c), 'danger'));
    }
    const context = c ? c.id : '';
    const keep = nav.dataset.context === context ? nav.scrollLeft : 0;
    nav.dataset.context = context;
    nav.replaceChildren(...items);
    nav.scrollLeft = keep;
  },

  /* ----- panels ----- */
  openPanel(name) {
    const c = clipById(this.sel);
    Player.pause();
    if (c && ['fx', 'color', 'transform', 'speed', 'text', 'animate'].includes(name) && (Player.t < c.start || Player.t >= clipEnd(c))) Player.seek(c.start + Math.min(c.dur / 2, 0.6));
    this.panel = name;
    $('app').classList.add('panel-open');
    $('sheet').hidden = false;
    $('sheetBody').scrollTop = 0;
    this.renderPanel();
  },
  closePanel() {
    Pad.close();
    liveEnd();
    Voice.stop();
    this.panel = null; this.live = []; this.kfSig = ''; this.sliding = false;
    $('sheet').hidden = true;
    $('app').classList.remove('panel-open');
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

