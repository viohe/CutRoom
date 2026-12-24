/* ---------- iPhone playback ----------
   Live Web Audio on an iPhone goes to the "ringer" channel: the silent switch and embedded
   browsers can mute it while everything looks like it is playing. So on iOS the whole mix is
   rendered to one sound file and played by an ordinary media element, the same way a video or
   a song plays. It is rendered again after an edit, ahead of the next tap when possible. */
const Soundtrack = {
  el: null, url: null, sig: null, job: null, timer: 0, broken: false,
  get on() { return IS_IOS && !this.broken && !AudioEngine.tap; }, /* recording taps the live graph */
  element() {
    if (!this.el) {
      const el = this.el = h('audio', { playsinline: true, preload: 'auto', 'aria-hidden': 'true' });
      /* a phone call, Siri or the lock screen can stop the sound underneath us */
      el.addEventListener('pause', () => { if (Player.playing && Player.armed && Player.useEl && !el.ended && el.src === this.url) Player.pause(); });
      document.body.append(el);
    }
    return this.el;
  },
  /* everything that changes what is heard */
  signature() {
    const clips = P.clips.filter(audible).map((c) => [c.assetId, c.trackId, c.start, c.dur, c.srcIn, c.sp, !!c.reverse, c.vol, c.kf.vol, c.fadeIn, c.fadeOut, c.pan, c.afx, c.pitch, c.duck, ((r) => !!(r && (r.audio || r.lazy)))(MEDIA.get(c.assetId))]);
    return JSON.stringify([P.id, projectDuration(), clips, P.markers.map((m) => m.t)]);
  },
  ready() { return this.sig === this.signature(); },
  /* must run inside a tap: afterwards iOS lets this element be started from code */
  unlock() {
    const el = this.element();
    if (!this.silence) this.silence = URL.createObjectURL(wavBlob([new Float32Array(SR / 4)]));
    el.src = this.silence; el.loop = true;
    el.play().catch(() => {});
  },
  async build() {
    while (!this.ready()) {
      if (this.job) { await this.job; continue; }
      this.job = this.render(this.signature()).finally(() => { this.job = null; });
      await this.job;
    }
  },
  async render(sig) {
    let url = null;
    if (P.clips.some(audible)) {
      const duration = projectDuration(), n = Math.max(1, Math.round(duration * SR));
      const head = new DataView(new ArrayBuffer(44));
      const str = (o, s) => { for (let i = 0; i < s.length; i++) head.setUint8(o + i, s.charCodeAt(i)); };
      str(0, 'RIFF'); head.setUint32(4, 36 + n * 4, true); str(8, 'WAVE'); str(12, 'fmt ');
      head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 2, true); head.setUint32(24, SR, true);
      head.setUint32(28, SR * 4, true); head.setUint16(32, 4, true); head.setUint16(34, 16, true); str(36, 'data'); head.setUint32(40, n * 4, true);
      const parts = [head.buffer];
      await renderMix(duration, (l, r) => {
        const out = new Int16Array(l.length * 2);
        for (let i = 0; i < l.length; i++) { out[i * 2] = clamp(l[i], -1, 1) * 32767; out[i * 2 + 1] = clamp(r[i], -1, 1) * 32767; }
        parts.push(new Blob([out])); // as a Blob, so long mixes can leave memory
      });
      url = URL.createObjectURL(new Blob(parts, { type: 'audio/wav' }));
    }
    const old = this.url;
    this.url = url; this.sig = sig;
    if (old) { if (this.el && this.el.src === old) { this.el.removeAttribute('src'); this.el.load(); } URL.revokeObjectURL(old); }
    if (!Player.playing) this.cue(Player.t);
  },
  /* have the file loaded and wound to the white line, so the next tap starts at once */
  cue(t) {
    if (!this.url || !this.on) return;
    const el = this.element();
    if (el.src !== this.url) { el.loop = false; el.src = this.url; el.load(); }
    const seek = () => { if (!Player.playing && Math.abs(el.currentTime - t) > 0.03) el.currentTime = t; };
    if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true });
  },
  /* iOS only loads sound after a touch: any touch will do, so the first tap on Play finds it ready */
  touch() { if (this.on && this.url && this.el && !this.el.readyState && !Player.playing && this.el.src === this.url) this.el.load(); },
  /* prepare the next tap's sound once editing pauses */
  later() {
    if (!this.on) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (Player.playing || UI.sliding || UI.gesture || Exporter.running || Voice.rec) return this.later();
      if (projectDuration() > 900) return; // very long edits render when Play is tapped
      this.build().catch((e) => console.warn('soundtrack', e));
    }, 250);
  },
  /* starts the rendered mix at time t; resolves false when the phone refuses */
  start(t) {
    const el = this.element();
    el.loop = false;
    if (el.src !== this.url) el.src = this.url;
    const seek = () => { if (Math.abs(el.currentTime - t) > 0.03) el.currentTime = t; };
    if (el.readyState >= 1) seek(); else el.addEventListener('loadedmetadata', seek, { once: true });
    return el.play().then(() => true, (e) => { console.warn('soundtrack blocked', e); return false; });
  },
  stop() { if (this.el) this.el.pause(); }
};
