/* ---------- markers on individual video and sound clips, and lining them up without cutting ---------- */
/* A mark is stored as a moment in the clip's own footage, so trimming, splitting, moving and
   changing speed all carry it along with the picture or sound it was put on. */
const markLocal = (c, m) => { const l = localOfSource(c, m.s); if (l !== null) return l; return Math.abs(m.s - srcTime(c, c.dur)) < 0.002 ? c.dur : null; };
const marksOf = (c) => (c.marks || []).map((m) => ({ c, m, l: markLocal(c, m) })).filter((x) => x.l !== null).map((x) => ({ ...x, t: x.c.start + x.l })).sort((a, b) => a.t - b.t);
const isSound = (c) => trackOf(c) && trackOf(c).kind === 'audio';
const allMarks = (kind) => P.clips.filter((c) => (kind === 'audio' ? isSound(c) : kind === 'video' ? !isSound(c) : true)).flatMap(marksOf).sort((a, b) => a.t - b.t);
const isSoundAsset = (c) => { const a = assetOf(c); return !!a && a.kind === 'audio'; };
const frameDur = () => 1 / P.fps;
const shortName = (c) => { const a = assetOf(c); return c.type === 'text' ? 'Text' : c.type === 'adjust' ? 'Layer' : a ? a.name : 'Clip'; };

const Marks = {
  how: 'sound', sel: null, a: null, b: null, // selected mark, and the video / sound pair to line up
  find(id) { if (!id) return null; for (const c of P.clips) { const x = marksOf(c).find((q) => q.m.id === id); if (x) return x; } return null; },
  /* the clip a "mark here" button means: the selected one if it fits, else the top one under the white line */
  under(kind, t = Player.t) {
    const fits = (c) => c && (kind === 'audio') === isSound(c) && c.type !== 'adjust' && t >= c.start - 1e-3 && t <= clipEnd(c) + 1e-3;
    const sel = clipById(UI.sel);
    if (fits(sel)) return sel;
    const order = P.tracks.map((x) => x.id);
    return P.clips.filter(fits).sort((x, y) => order.indexOf(x.trackId) - order.indexOf(y.trackId) || (x.type === 'media' ? 0 : 1) - (y.type === 'media' ? 0 : 1))[0] || null;
  },
  /* used while the song plays too, so it does not stop playback */
  add(c, t = Player.t) {
    const l = clamp(t - c.start, 0, c.dur);
    if (marksOf(c).some((x) => Math.abs(x.l - l) < 0.04)) return null;
    liveEnd();
    const before = snapshot(), m = { id: uid('m'), s: srcTime(c, l) };
    (c.marks || (c.marks = [])).push(m);
    pushHistory(before);
    this.sel = m.id; if (isSound(c)) this.b = m.id; else this.a = m.id;
    this.changedQuietly();
    return m;
  },
  changedQuietly() {
    $('btnUndo').disabled = !hist.undo.length; $('btnRedo').disabled = !hist.redo.length;
    UI.refreshTimeline(); UI.drawRuler(); UI.renderPanel(); saveSoon();
  },
  addHere(kind) {
    const c = this.under(kind);
    if (!c) return UI.toast(kind === 'audio' ? 'Move the white line over a sound first' : 'Move the white line over a video or photo first');
    UI.toast(this.add(c) ? `Marker added to ${shortName(c)}` : 'There is already a marker right there');
  },
  /* move a mark to another moment of its clip (not while dragging) */
  setTime(id, t) {
    const x = this.find(id);
    if (!x) return;
    edit(() => { x.m.s = srcTime(x.c, clamp(t - x.c.start, 0, x.c.dur)); });
  },
  /* Taking a marker away also takes back what lining it up did: the clips it moved, slipped or
     re-timed go back to how they were before (other edits made since are left alone). */
  remove(id) {
    const x = this.find(id);
    if (!x) return false;
    let back = false;
    edit(() => { x.c.marks = x.c.marks.filter((m) => m.id !== id); back = this.restore(x.m); });
    if (this.sel === id) this.sel = null;
    return back;
  },
  removeLine(m) { let back = false; edit(() => { P.markers = P.markers.filter((q) => q !== m); back = this.restore(m); }); return back; },
  KEYS: ['start', 'dur', 'srcIn', 'sp', 'spEdit', 'trackId', 'trIn'],
  /* run a change and note, on the markers that caused it, how the clips were before */
  tied(ids, fn) {
    const look = (c) => JSON.stringify(this.KEYS.map((k) => (c[k] === undefined ? null : c[k])));
    const was = new Map(P.clips.map((c) => [c.id, look(c)])), ripple = P.ripple;
    if (fn() === false) return;
    const moved = P.clips.filter((c) => was.has(c.id) && was.get(c.id) !== look(c));
    const marks = [...P.clips.flatMap((c) => c.marks || []), ...P.markers].filter((m) => m.id && ids.includes(m.id));
    if (moved.length) for (const m of marks) {
      m.was = m.was || { ripple, clips: {} };
      for (const c of moved) if (!m.was.clips[c.id]) m.was.clips[c.id] = JSON.parse(was.get(c.id));
    }
  },
  restore(m) {
    if (!m.was) return false;
    const ids = Object.keys(m.was.clips);
    P.ripple = m.was.ripple;
    for (const id of ids) {
      const c = clipById(id);
      if (!c) continue;
      this.KEYS.forEach((k, i) => { const v = m.was.clips[id][i]; if (v === null && k === 'spEdit') delete c[k]; else c[k] = v; });
      if (!trackOf(c)) c.trackId = freeTrack(isSoundAsset(c) ? 'audio' : 'video', c.start, c.dur, c.id);
    }
    /* the partner marker holds the same "before"; it is used up now */
    for (const q of [...P.clips.flatMap((c) => c.marks || []), ...P.markers]) if (q.was) { for (const id of ids) delete q.was.clips[id]; if (!Object.keys(q.was.clips).length) delete q.was; }
    packMain();
    for (const id of ids) { const c = clipById(id); if (c) resolveOverlap(c); }
    return true;
  },
  /* the marker under the white line, if there is one */
  at(t = Player.t) {
    const reach = clamp(10 / UI.pps, 0.04, 0.3), sel = clipById(UI.sel);
    const list = [...(sel ? marksOf(sel) : allMarks()).map((x) => ({ t: x.t, m: x.m, c: x.c })), ...P.markers.map((m) => ({ t: m.t, m }))];
    if (sel && !list.some((x) => Math.abs(x.t - t) <= reach)) list.push(...allMarks().map((x) => ({ t: x.t, m: x.m, c: x.c })));
    return list.filter((x) => Math.abs(x.t - t) <= reach).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0] || null;
  },
  /* the flag button: puts a marker down, or takes away the one it is on */
  toggle() {
    const hit = !Player.playing && this.at();
    if (hit) { const back = hit.c ? this.remove(hit.m.id) : this.removeLine(hit.m); UI.toast(back ? 'Marker removed, and the clip is back how it was' : 'Marker removed'); return; }
    const c = clipById(UI.sel);
    if (c && c.type !== 'adjust' && Player.t >= c.start - 1e-3 && Player.t <= clipEnd(c) + 1e-3) this.add(c); else UI.addMarker(true);
    UI.flagState();
  },

  /* ----- moving a clip without cutting anything ----- */
  freeMain(c) {
    if (trackOf(c).main && P.ripple) { P.ripple = false; UI.toast('The main track no longer closes gaps, so this clip can sit anywhere. Project settings turns it back on.'); }
  },
  /* put a clip at `start`. Before the beginning of the video its head is hidden (the handle brings it back) */
  place(c, start) {
    this.freeMain(c);
    if (start < -1e-4) {
      const n = trimClip(c, 'start', -start);
      if (Math.abs(n.dur - (c.dur + start)) > 0.01) return false;
      Object.assign(c, n); c.start = 0;
    } else c.start = Math.max(0, start);
    c.trIn = null;
    resolveOverlap(c);
    return true;
  },
  slip(c, m, T) {
    const l = T - c.start, a = assetOf(c);
    if (!hasSource(c)) return 'Photos and titles have no footage to slip. Slide the clip instead.';
    if (l < -0.001 || l > c.dur + 0.001) return 'That moment is outside this clip. Slide the clip instead.';
    const src = c.reverse ? m.s - srcLen(c) + srcOffset(c, l) : m.s - srcOffset(c, l);
    if (src < -0.002 || src + srcLen(c) > a.duration + 0.03) return 'There isn’t enough footage on that side to slip. Slide the clip instead.';
    c.srcIn = clamp(src, 0, Math.max(0, a.duration - srcLen(c)));
    return '';
  },
  /* change the speed so that each mark lands on its time. The length of the clip stays the same. */
  bend(c, pairs) {
    if (!hasSource(c)) return 'Photos and titles have no speed. Slide the clip instead.';
    if (c.reverse) return 'Turn Reverse off first, or slide the clip instead.';
    const a = assetOf(c), knots = [[0, c.srcIn]];
    for (const p of pairs.slice().sort((x, y) => x.t - y.t)) {
      const l = p.t - c.start, prev = knots[knots.length - 1];
      if (l <= prev[0] + 0.05 || l > c.dur - 0.01) return 'A target is outside this clip, or two are too close together.';
      if (p.m.s <= prev[1] + 0.01) return 'The video markers need to be in the same order as the places they are going.';
      knots.push([l, p.m.s]);
    }
    const speeds = [];
    for (let i = 1; i < knots.length; i++) speeds.push((knots[i][1] - knots[i - 1][1]) / (knots[i][0] - knots[i - 1][0]));
    if (speeds.some((s) => s < 0.1 || s > 16)) return `That needs ${speeds.map((s) => s.toFixed(2) + '×').join(', ')}. Speed can go from 0.1× to 16×, so slide the clip closer first.`;
    const last = knots[knots.length - 1];
    const tail = Math.min(1, (a.duration - 0.01 - last[1]) / (c.dur - last[0]));
    if (tail < 0.1) return 'There isn’t enough footage after that marker to fill the clip. Trim the clip’s end first.';
    speeds.push(tail);
    const times = [...knots.map((k) => k[0]), c.dur], sp = [];
    speeds.forEach((s, i) => sp.push([times[i], s], [times[i + 1], s]));
    c.sp = sp; delete c.spEdit;
    return '';
  },
  /* line up the video mark A with the sound mark B (B may also be a timeline marker or the white line) */
  sync(how, a, b) {
    if (!a || !b) return UI.toast('Pick a video marker and a sound marker first');
    let problem = '';
    const before = snapshot();
    edit(() => this.tied([a.m.id, b.m && b.m.id], () => {
      if (how === 'sound') { if (!this.place(b.c, a.t - b.l)) problem = 'The sound is too short to move that far.'; }
      else if (how === 'video') { if (!this.place(a.c, b.t - a.l)) problem = 'That clip can’t move that far.'; }
      else if (how === 'slip') problem = this.slip(a.c, a.m, b.t);
      else problem = this.bend(a.c, [{ m: a.m, t: b.t }]);
      if (problem) { Object.assign(P, JSON.parse(before)); return false; }
      packMain();
    }));
    if (problem) return UI.toast(problem);
    const x = this.find(a.m.id), y = (b.m && this.find(b.m.id)) || b;
    if (x && y) { Player.seek(y.t); UI.toast('Lined up. Undo puts it back.'); }
  },
  /* first video mark to first sound mark, second to second... by changing speed only */
  syncAll() {
    const a = this.find(this.a) || allMarks('video')[0];
    if (!a) return UI.toast('Put some markers on a video first');
    const c = a.c, vids = marksOf(c).filter((x) => x.l > 0.05 && x.l < c.dur - 0.01);
    const targets = [...allMarks('audio').map((x) => x.t), ...(allMarks('audio').length ? [] : P.markers.map((m) => m.t))].filter((t) => t > c.start + 0.05 && t < clipEnd(c) - 0.01);
    if (!vids.length || !targets.length) return UI.toast('This needs markers on the video and on the sound beside it');
    /* each video mark takes the nearest sound mark still free, in order */
    const pairs = [];
    let from = 0;
    for (let i = 0; i < vids.length && from < targets.length; i++) {
      let best = from;
      for (let j = from; j < targets.length - 0; j++) if (Math.abs(targets[j] - vids[i].t) < Math.abs(targets[best] - vids[i].t)) best = j;
      pairs.push({ m: vids[i].m, t: targets[best] }); from = best + 1;
    }
    let problem = '';
    const before = snapshot();
    edit(() => this.tied(pairs.map((p) => p.m.id), () => { problem = this.bend(c, pairs); if (problem) { Object.assign(P, JSON.parse(before)); return false; } }));
    UI.toast(problem || `${pairs.length} markers lined up by changing speed. Nothing was cut.`);
  },
  clear() {
    if (!allMarks().length && !P.markers.length) return UI.toast('There are no markers to clear');
    edit(() => { for (const c of P.clips) delete c.marks; P.markers = []; });
    this.sel = this.a = this.b = null;
    UI.toast('All markers cleared. Undo brings them back.');
  },
  async beats() {
    const c = this.under('audio') || beatSource();
    if (!c) return UI.toast('Add a song first (Music)');
    UI.busy('Listening for the beat');
    await sleep(40);
    let found;
    try { found = await beatsOf(c.assetId, c.srcIn, c.srcIn + srcLen(c)); } finally { UI.busy(null); }
    const { beats, from, bpm } = found;
    if (!beats.length) return UI.toast('No steady beat found');
    edit(() => {
      c.marks = (c.marks || []).filter((m) => !m.beat);
      for (const st of beats) { const s = st + from; if (localOfSource(c, s) !== null) c.marks.push({ id: uid('m'), s, beat: true }); }
    });
    UI.toast(`About ${bpm} BPM. ${marksOf(c).length} beat markers on the sound.`);
  },
  /* when a clip is dragged: the start that puts one of its marks exactly on another mark */
  snapStart(c, start, reach) {
    const mine = marksOf(c).map((x) => x.l), others = [...allMarks().filter((x) => x.c !== c).map((x) => x.t), ...P.markers.map((m) => m.t)];
    let best = null, d = reach;
    for (const l of mine) for (const t of others) if (Math.abs(t - l - start) < d && t - l >= 0) { d = Math.abs(t - l - start); best = t - l; }
    return best;
  },

  /* ----- the flags on the timeline ----- */
  flags(el, c) {
    for (const x of marksOf(c)) {
      const f = h('button', { class: 'cmk', 'data-mark': x.m.id, 'aria-label': 'Marker at ' + fmtTime(x.t), style: `left:${x.l * UI.pps}px` }, h('i'));
      if (this.hit(x)) f.classList.add('hit');
      if (x.m.id === this.sel) f.classList.add('picked');
      f.addEventListener('click', (e) => e.stopPropagation());
      f.addEventListener('pointerdown', (e) => this.grab(e, c, x.m, f));
      el.append(f);
    }
  },
  /* green when a video mark and a sound mark (or timeline marker) share the same frame */
  hit(x) {
    const near = (t) => Math.abs(t - x.t) < 0.02;
    return allMarks(isSound(x.c) ? 'video' : 'audio').some((y) => near(y.t)) || P.markers.some((m) => m.kind === 'user' && near(m.t));
  },
  grab(e, c, m, f) {
    e.stopPropagation(); e.preventDefault();
    if (UI.gesture) return;
    Player.pause();
    const x0 = e.clientX, l0 = markLocal(c, m), before = snapshot();
    let moved = false;
    UI.gesture = 'mark';
    UI.drag(e.pointerId, (p) => {
      if (!moved && Math.abs(p.clientX - x0) < 4) return;
      moved = true;
      let t = c.start + clamp(l0 + (p.clientX - x0) / UI.pps, 0, c.dur);
      t = UI.snapVal(t, [Player.t, ...allMarks().filter((y) => y.m !== m).map((y) => y.t), ...P.markers.map((q) => q.t)]);
      const l = clamp(t - c.start, 0, c.dur);
      m.s = srcTime(c, l); f.style.left = l * UI.pps + 'px';
      f.classList.toggle('hit', this.hit({ c, t: c.start + l }));
      Player.preview = isSound(c) ? null : clamp(c.start + l, c.start, clipEnd(c) - 0.001); Player.dirty = true;
      $('tc').replaceChildren(fmtTime(c.start + l), h('span', null, ' marker'));
    }, (ev) => {
      UI.gesture = null; Player.preview = null; Player.dirty = true; UI.noClick = performance.now();
      this.sel = m.id; if (isSound(c)) this.b = m.id; else this.a = m.id;
      if (ev.type === 'pointercancel' && moved) Object.assign(P, JSON.parse(before));
      else if (snapshot() !== before) pushHistory(before);
      this.changedQuietly();
      if (!moved) { UI.openPanel('marks'); }
      UI.updateTime();
    });
  }
};
