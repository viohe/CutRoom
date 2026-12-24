/* ---------- video elements are expensive on phones, so a small pool is shared ---------- */
const Pool = {
  items: [], seq: 0, max: 4, box: null,
  drop(it) {
    it.v.pause(); it.v.removeAttribute('src'); it.v.load(); it.v.remove();
    const tex = Player.r && Player.r.texs.get('vid:' + it.v._id);
    if (tex) { Player.r.gl.deleteTexture(tex.tex); Player.r.texs.delete('vid:' + it.v._id); }
  },
  clear() { this.items.forEach((it) => this.drop(it)); this.items = []; },
  trim() { this.items.sort((a, b) => b.last - a.last).splice(this.max).forEach((it) => this.drop(it)); },
  make(assetId) {
    if (!this.box) { this.box = h('div', { style: 'position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1', 'aria-hidden': 'true' }); document.body.append(this.box); }
    const v = makeVideo(MEDIA.get(assetId).url);
    v._id = ++this.seq;
    for (const ev of ['seeked', 'loadeddata', 'loadedmetadata']) v.addEventListener(ev, () => { v._frame = (v._frame || 0) + 1; v._frameAt = performance.now(); Player.dirty = true; });
    if (v.requestVideoFrameCallback) {
      const seen = () => { v._frame = (v._frame || 0) + 1; v._frameAt = performance.now(); v.requestVideoFrameCallback(seen); };
      v.requestVideoFrameCallback(seen);
    }
    this.box.append(v);
    primeVideo(v);
    return v;
  },
  acquire(clip, used, overflow) {
    if (!MEDIA.get(clip.assetId)) return null;
    let it = this.items.find((x) => x.clipId === clip.id && x.asset === clip.assetId && !used.has(x));
    if (!it) {
      const want = srcTime(clip, 0);
      it = this.items.filter((x) => x.asset === clip.assetId && !used.has(x)).sort((a, b) => Math.abs(a.v.currentTime - want) - Math.abs(b.v.currentTime - want))[0];
    }
    /* export must get every frame it asks for, so it may briefly exceed the pool size */
    if (!it && (this.items.length < this.max || (overflow && !this.items.some((x) => !used.has(x))))) { it = { v: this.make(clip.assetId), asset: clip.assetId }; this.items.push(it); }
    if (!it) {
      it = this.items.filter((x) => !used.has(x)).sort((a, b) => a.last - b.last)[0];
      if (!it) return null;
      this.drop(it); it.v = this.make(clip.assetId); it.asset = clip.assetId; it.unlocked = false;
    }
    it.clipId = clip.id; it.last = performance.now(); used.add(it);
    return it;
  },
  videoClipsAt(t) {
    const out = [];
    const take = (c, deep) => {
      if (!c) return;
      if (c.type === 'media' && assetOf(c) && assetOf(c).kind === 'video' && !out.includes(c)) out.push(c);
      const by = c.matte && deep < 2 && Space.part(c.matte.id, t); // a video used as a cut-out has to play as well
      if (by && by !== c && t >= by.start - 1e-4 && t < clipEnd(by)) take(by, deep + 1);
    };
    for (const item of visualStack(t)) for (const c of item.trans ? [item.a, item.b] : [item.clip]) take(c, 0);
    return out;
  },
  sync(t, playing) {
    const used = new Set();
    let busy = false;
    for (const c of this.videoClipsAt(t)) {
      const it = this.acquire(c, used);
      if (!it) continue;
      const v = it.v, lt = t - c.start;
      if (v.readyState < 2 || v.seeking) busy = true;
      if (v.readyState < 1) continue;
      const want = clamp(srcTime(c, playing ? lt : heldTime(c, lt)), 0, Math.max(0, assetOf(c).duration - 0.03));
      const rate = clamp(speedAt(c, lt), 0.1, 16);
      v._wanted = playing && !c.reverse;
      if (v._wanted) {
        const drift = v.currentTime - want;
        if (v.paused) { if (Math.abs(drift) > 0.06 && !v.seeking) v.currentTime = want; v.playbackRate = rate; v.play().catch(() => {}); }
        else if (Math.abs(drift) > Math.max(0.3, rate * 0.25) && !v.seeking) v.currentTime = want;
        else {
          /* nudge only after real drift and until it is gone: constant rate changes stutter on iOS */
          if (Math.abs(drift) > 0.09) v._nudge = drift > 0 ? 0.93 : 1.07;
          else if (Math.abs(drift) < 0.02 || (v._nudge < 1) !== (drift > 0)) v._nudge = 1;
          const r = clamp(rate * (v._nudge || 1), 0.0625, 16);
          if (Math.abs(v.playbackRate - r) > 0.02) v.playbackRate = r;
        }
      } else {
        if (!v.paused) v.pause();
        if (!v.seeking && Math.abs(v.currentTime - want) > 0.015) { v.currentTime = want; busy = true; }
      }
    }
    if (playing) {
      for (const c of P.clips) {
        const lead = c.trIn ? c.trIn.d / 2 : 0, wait = c.start - lead - t;
        if (wait <= 0 || wait > 0.8 || c.type !== 'media' || !isVisual(c) || !assetOf(c) || assetOf(c).kind !== 'video') continue;
        const it = this.acquire(c, used);
        if (it && it.v.readyState >= 1 && !it.v.seeking) { const want = clamp(srcTime(c, -lead), 0, assetOf(c).duration); it.v.pause(); if (Math.abs(it.v.currentTime - want) > 0.05) it.v.currentTime = want; }
      }
    }
    for (const it of this.items) if (!used.has(it)) { it.v._wanted = false; if (!it.v.paused) it.v.pause(); }
    return busy;
  },
  pauseAll() { for (const it of this.items) { it.v._wanted = false; it.v.pause(); } },
  /* called inside the Play tap: Low Power Mode only lets a video start if it was touched by a tap once */
  unlock() {
    const videos = P.clips.filter((c) => assetOf(c) && assetOf(c).kind === 'video' && MEDIA.get(c.assetId));
    for (let i = 0; this.items.length < Math.min(this.max, videos.length); i++) this.items.push({ v: this.make(videos[i % videos.length].assetId), asset: videos[i % videos.length].assetId, last: 0 });
    for (const it of this.items) if (!it.unlocked) { it.unlocked = true; const p = it.v.play(); if (p) p.then(() => { if (!it.v._wanted) it.v.pause(); }).catch(() => { it.unlocked = false; }); }
  }
};

function previewSource(c) {
  const a = assetOf(c), rt = a && MEDIA.get(a.id);
  if (!rt) return null;
  if (a.kind === 'image') return { key: 'img:' + a.id, el: rt.img, dynamic: false, w: a.width, h: a.height };
  const it = Pool.items.find((x) => x.clipId === c.id);
  if (!it) return null;
  const v = it.v, ready = v.readyState >= 2 && !v.seeking;
  /* the same stamp means the same picture, so it need not be sent to the GPU again */
  const stamp = c.hold && Player.playing ? 'h' + heldTime(c, Player.t - c.start).toFixed(3) : performance.now() - v._frameAt < 120 ? 'f' + v._frame : 't' + v.currentTime;
  return { key: 'vid:' + v._id, el: ready ? v : null, dynamic: true, stamp, w: v.videoWidth || a.width, h: v.videoHeight || a.height };
}
const even = (x) => Math.max(2, Math.round(x / 2) * 2);

const Player = {
  t: 0, playing: false, armed: false, dirty: true, preview: null, token: 0, r: null, busyFrames: 0,
  init(canvas) {
    this.r = new Renderer(canvas);
    const loop = () => { requestAnimationFrame(loop); this.tick(); };
    requestAnimationFrame(loop);
  },
  reinit() { this.resize(); },
  /* the audio context changed state underneath us (a phone call, Siri, a slow start) */
  audioState() {
    if (!this.playing || !this.armed || this.useEl) return;
    const running = AudioEngine.ctx.state === 'running';
    if (running && !this.useCtx) this.begin(this.clock());
    else if (!running && this.useCtx) this.pause();
  },
  /* start picture and sound together from time t */
  begin(t) {
    this.useEl = false;
    const ctx = AudioEngine.ctx;
    this.startT = t; this.useCtx = ctx.state === 'running';
    this.startWhen = ctx.currentTime + 0.08; this.startPerf = performance.now() + 80;
    if (this.useCtx) AudioEngine.start(t, this.startWhen); else AudioEngine.stop();
  },
  quality: 960, slow: 0, lastDraw: 0, drawn: '',
  resize() {
    const [W, H] = ASPECTS[P.aspect], k = this.quality / Math.max(W, H);
    this.r.size(even(W * k), even(H * k));
    this.dirty = true;
  },
  async play() {
    if (this.playing) return;
    const dur = projectDuration();
    if (!dur) return;
    if (this.t >= dur - 0.05) this.t = 0;
    if (Soundtrack.on && P.clips.some(audible)) return this.playFile();
    const ctx = AudioEngine.ensure(), token = ++this.token;
    this.playing = true; this.armed = false; this.preview = null; this.useEl = false;
    UI.playState();
    /* everything that needs the tap (sound, video) starts before the first await */
    const woke = ctx.state === 'running' ? null : ctx.resume().catch(() => {});
    Pool.unlock();
    Pool.sync(this.t, false);
    if (woke) await Promise.race([woke, sleep(1500)]);
    const until = performance.now() + 400;
    while (performance.now() < until && Pool.items.some((i) => i.v.seeking)) await sleep(16);
    if (token !== this.token) return;
    const slow = setTimeout(() => { if (token === this.token) UI.toast('Getting the sound ready…'); }, 500);
    try { await AudioEngine.prepare(); } catch (e) { console.warn(e); UI.toast('Part of the sound couldn’t be read'); }
    clearTimeout(slow);
    if (token !== this.token) return;
    this.begin(this.t);
    this.armed = true;
    if (!this.useCtx && P.clips.some(audible)) UI.toast('Sound is still starting up. If you hear nothing, pause and press play again.');
  },
  /* iPhone: picture follows a rendered sound file (see Soundtrack) */
  async playFile() {
    const token = ++this.token;
    this.playing = true; this.armed = false; this.preview = null; this.useEl = true; this.useCtx = false;
    UI.playState();
    const ready = Soundtrack.ready();
    let started = ready ? Soundtrack.start(this.t) : null;
    if (!ready) Soundtrack.unlock();
    Pool.unlock();
    Pool.sync(this.t, false);
    if (!ready) {
      const slow = setTimeout(() => { if (token === this.token) UI.toast('Getting the sound ready…'); }, 500);
      let failed = false;
      try { await Soundtrack.build(); } catch (e) { console.warn(e); failed = true; }
      clearTimeout(slow);
      if (token !== this.token) return;
      if (failed || !Soundtrack.url) return this.fallBack('Couldn’t prepare the sound. Press play again.');
      started = Soundtrack.start(this.t);
    }
    /* the picture starts at once; the clock settles onto the sound as it comes in */
    this.startT = this.t; this.startPerf = performance.now();
    this.armed = true;
    const ok = await started;
    if (token !== this.token) return;
    if (!ok) {
      if (!Soundtrack.el.error) { this.pause(); return UI.toast('Press play again to start the sound'); }
      return this.fallBack('Press play again');
    }
  },
  /* the file route failed: use live audio from the next tap on */
  fallBack(message) { this.pause(); Soundtrack.broken = true; UI.toast(message); },
  pause() {
    if (!this.playing) return;
    this.token++; this.playing = false; this.armed = false;
    AudioEngine.stop(); Soundtrack.stop(); Pool.pauseAll();
    this.dirty = true;
    UI.playState(); UI.follow(); UI.updateTime();
    Soundtrack.cue(this.t);
  },
  toggle() { if (this.playing) this.pause(); else this.play(); },
  seek(t) {
    this.pause();
    this.t = clamp(t, 0, projectDuration());
    this.preview = null; this.dirty = true;
    UI.follow(); UI.updateTime();
    Soundtrack.cue(this.t);
  },
  clock() {
    if (this.useEl) {
      const el = Soundtrack.el, now = performance.now();
      let t = this.startT + (now - this.startPerf) / 1000;
      if (!el.paused && !el.ended && Math.abs(t - el.currentTime) > 0.07) { t = el.currentTime; this.startT = t; this.startPerf = now; }
      return t;
    }
    const el = this.useCtx ? AudioEngine.ctx.currentTime - this.startWhen : (performance.now() - this.startPerf) / 1000;
    return this.startT + Math.max(0, el);
  },
  tick() {
    if (!P || Exporter.encoding) return;
    if (this.playing && this.armed) {
      const dur = projectDuration(), t = this.clock();
      this.t = Math.min(t, dur);
      UI.follow(); UI.updateTime();
      if (Math.floor(t * P.fps) !== this.drawn) this.dirty = true;
      this.pace();
      if (t >= dur) { this.pause(); if (View.loop && !Voice.rec && !AudioEngine.tap) { this.t = 0; this.play(); } }
    }
    if (this.dirty) this.draw();
  },
  /* measures how smoothly playback runs and trades preview sharpness for speed */
  pace() {
    const now = performance.now(), gap = now - this.lastDraw;
    this.lastDraw = now;
    if (gap > 500 || document.hidden || this.fixed) return;
    this.slow = this.slow * 0.95 + (gap > 45 ? 0.05 : 0);
    if (this.slow > 0.35 && this.quality > 540) { this.quality = this.quality > 720 ? 720 : 540; this.slow = 0; this.resize(); }
  },
  draw() {
    this.dirty = false;
    const dur = projectDuration();
    const t = Math.max(0, Math.min(this.preview !== null ? this.preview : this.t, dur - 0.5 / P.fps));
    const busy = Pool.sync(t, this.playing && this.armed);
    this.drawn = this.playing ? Math.floor(t * P.fps) : '';
    this.r.bypass = !!this.bypass;
    this.r.render(t, previewSource);
    if (!this.playing) Over.draw(); else if (!Over.drawn) Over.draw();
    Over.drawn = this.playing; // while playing, only the guides stay, and those need drawing once
    if (busy && !this.playing && this.busyFrames++ < 120) this.dirty = true; else this.busyFrames = 0;
  }
};

