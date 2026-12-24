/* ---------- audio effects ---------- */
const AFX = {
  voice: ['Clear voice', 0.7], punch: ['Loud and punchy', 0.6], bass: ['Bass boost', 0.5], treble: ['Crisp highs', 0.5],
  reverb: ['Reverb', 0.4], echo: ['Echo', 0.4], muffle: ['Muffled', 0.7], phone: ['Telephone', 0.8],
  distort: ['Distortion', 0.5], crush: ['Bitcrush', 0.5], robot: ['Robot', 0.7], tremolo: ['Tremolo', 0.7], wide: ['Stereo widen', 0.6]
};
const impulses = new Map();
function impulse(ctx, secs) {
  const key = secs.toFixed(1) + '@' + ctx.sampleRate;
  if (!impulses.has(key)) {
    const n = Math.floor(secs * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate), r = rng(41);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / n, 3) * 0.5; }
    impulses.set(key, b);
  }
  return impulses.get(key);
}
function shaper(ctx, fn) {
  const n = 2048, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = fn((i / (n - 1)) * 2 - 1);
  const w = ctx.createWaveShaper(); w.curve = curve; return w;
}
function beatPeriod() {
  const m = P.markers.filter((x) => x.kind === 'beat');
  return m.length > 4 ? (m[m.length - 1].t - m[0].t) / (m.length - 1) : 0.5;
}
function audioChain(ctx, c, head, when, stopAt, ls = 0) {
  let node = head;
  const link = (n) => { node.connect(n); node = n; };
  const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filt = (type, freq, db, q) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (db !== undefined) f.gain.value = db; if (q !== undefined) f.Q.value = q; link(f); };
  const comp = (th, ratio, attack, release) => { const k = ctx.createDynamicsCompressor(); k.threshold.value = th; k.ratio.value = ratio; k.attack.value = attack; k.release.value = release; k.knee.value = 6; link(k); };
  const lfo = (freq, depth, param) => { const o = ctx.createOscillator(), d = gain(depth); o.frequency.value = freq; o.connect(d); d.connect(param); o.start(when + ((1 / freq - (ls % (1 / freq))) % (1 / freq))); o.stop(stopAt); }; // same phase wherever playback starts
  const parallel = (dry, wet, build) => { const sum = gain(1), d = gain(dry), w = gain(wet); node.connect(d); d.connect(sum); build(node, w); w.connect(sum); node = sum; };
  for (const f of c.afx) {
    if (!f.on) continue;
    const a = f.amt;
    switch (f.type) {
      case 'voice': filt('highpass', 90); filt('peaking', 280, -3 * a, 1); filt('peaking', 3200, 7 * a, 0.8); comp(-10 - 16 * a, 3, 0.008, 0.2); break;
      case 'punch': comp(-6 - 28 * a, 8, 0.004, 0.12); link(gain(1 + 0.6 * a)); break;
      case 'bass': filt('lowshelf', 130, 15 * a); break;
      case 'treble': filt('highshelf', 4500, 13 * a); break;
      case 'muffle': filt('lowpass', 16000 * Math.pow(0.025, a)); filt('lowpass', 16000 * Math.pow(0.025, a)); break;
      case 'phone': filt('highpass', 300 + 300 * a); filt('lowpass', 3800 - 1200 * a); link(shaper(ctx, (x) => Math.tanh(x * (1 + 4 * a)) / Math.tanh(1 + 4 * a))); break;
      case 'reverb': parallel(1 - a * 0.35, a * 1.2, (src, w) => { const cv = ctx.createConvolver(); cv.buffer = impulse(ctx, 0.5 + 2.5 * a); src.connect(cv); cv.connect(w); }); break;
      case 'echo': parallel(1, a, (src, w) => { const d = ctx.createDelay(3), fb = gain(0.2 + a * 0.45); d.delayTime.value = clamp(beatPeriod() * 0.75, 0.08, 1.5); src.connect(d); d.connect(fb); fb.connect(d); d.connect(w); }); break;
      case 'distort': link(shaper(ctx, (x) => Math.tanh(x * (1 + 24 * a)))); link(gain(1 - 0.45 * a)); break;
      case 'crush': { const lv = Math.max(2, Math.round(48 * (1 - a) * (1 - a))); link(shaper(ctx, (x) => Math.round(x * lv) / lv)); break; }
      case 'robot': { const g = gain(1 - a); lfo(70, a * 1.3, g.gain); link(g); break; }
      case 'tremolo': { const g = gain(1 - a / 2); lfo(clamp(2 / beatPeriod(), 1, 12), a / 2, g.gain); link(g); break; }
      case 'wide': {
        const up = gain(1); up.channelCount = 2; up.channelCountMode = 'explicit'; link(up);
        const sp = ctx.createChannelSplitter(2), mg = ctx.createChannelMerger(2), d = ctx.createDelay(0.1);
        d.delayTime.value = 0.022 * a; node.connect(sp); sp.connect(mg, 0, 0); sp.connect(d, 1); d.connect(mg, 0, 1); node = mg; break;
      }
      default: break;
    }
  }
  return node;
}

/* ---------- pitch and reverse ---------- */
function pitchShift(buf, semis) {
  const r = Math.pow(2, semis / 12), G = 2400, H = G / 2, len = buf.length;
  const out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length: len, sampleRate: buf.sampleRate });
  const win = new Float32Array(G);
  for (let j = 0; j < G; j++) win[j] = 0.5 - 0.5 * Math.cos((TAU * j) / G);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const x = buf.getChannelData(ch), y = out.getChannelData(ch);
    for (let base = -H; base < len; base += H) {
      const read = base + H - H * r;
      for (let j = Math.max(0, -base); j < G && base + j < len; j++) {
        const p = read + j * r, i = Math.floor(p);
        if (i >= 0 && i + 1 < len) y[base + j] += win[j] * (x[i] + (x[i + 1] - x[i]) * (p - i));
      }
    }
  }
  return out;
}
function reverseBuffer(buf) {
  const out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length: buf.length, sampleRate: buf.sampleRate });
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const x = buf.getChannelData(ch).slice(); x.reverse(); out.getChannelData(ch).set(x); }
  return out;
}
function variant(rt, pitch, reverse) {
  if (!pitch && !reverse) return rt.audio;
  const key = (pitch || 0) + '|' + (reverse ? 1 : 0);
  rt.variants = rt.variants || new Map();
  if (!rt.variants.has(key)) {
    if (rt.variants.size > 5) rt.variants.clear();
    let b = pitch ? pitchShift(rt.audio, pitch) : rt.audio;
    if (reverse) b = reverseBuffer(b);
    rt.variants.set(key, b);
  }
  return rt.variants.get(key);
}

/* ---------- mixing ---------- */
const audible = (c) => c.type === 'media' && !c.muted && trackOf(c) && !trackOf(c).muted && !!(MEDIA.get(c.assetId) && (MEDIA.get(c.assetId).audio || MEDIA.get(c.assetId).lazy));
function voiceLevel(T, self) {
  let m = 0;
  for (const o of P.clips) {
    if (o === self || o.duck || !audible(o) || !(o.voice || isVisual(o))) continue;
    const lt = T - o.start;
    if (lt < 0 || lt >= o.dur) continue;
    const pk = MEDIA.get(o.assetId).peaks;
    m = Math.max(m, (pk[Math.floor(srcTime(o, lt) * 50)] || 0) * valAt(o, 'vol', lt));
  }
  return m;
}
function duckCurve(c) {
  const out = new Float32Array(Math.ceil(c.dur * 50) + 2);
  let g = 1;
  for (let i = 0; i < out.length; i++) {
    const target = voiceLevel(c.start + i / 50 + 0.1, c) > 0.07 ? 1 - 0.8 * c.duck : 1;
    g += (target - g) * (target < g ? 0.25 : 0.06);
    out[i] = g;
  }
  return out;
}
/* Is this clip the direct continuation of another (a split in one piece of audio)? Then no fade
   belongs at the join: it would leave an audible dip on every cut. dir: -1 before, 1 after. */
function joined(c, dir) {
  return P.clips.some((o) => {
    if (o === c || o.assetId !== c.assetId || !audible(o) || !!o.reverse !== !!c.reverse || (o.pitch || 0) !== (c.pitch || 0)) return false;
    const a = dir < 0 ? o : c, b = dir < 0 ? c : o;
    if (Math.abs(clipEnd(a) - b.start) > 0.002 || a.fadeOut || b.fadeIn) return false;
    const end = srcTime(a, a.dur), start = srcTime(b, 0);
    return Math.abs(end - start) < 0.004;
  });
}
function scheduleClip(ctx, dest, c, from, when0, cache, to = Infinity) {
  if (clipEnd(c) <= from + 0.02) return null;
  const audio = clipAudio(c, Math.max(from, c.start), Math.min(to, clipEnd(c)));
  if (!audio) return null;
  const ls = Math.max(0, from - c.start), when = when0 + Math.max(0, c.start - from), playDur = c.dur - ls, end = when + playDur;
  const buf = audio.buf;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const rate = src.playbackRate;
  rate.setValueAtTime(speedAt(c, ls), when);
  for (const [pt, s] of c.sp) if (pt > ls && pt < c.dur) rate.linearRampToValueAtTime(s, when + pt - ls);
  rate.linearRampToValueAtTime(speedAt(c, c.dur), end);
  let offset = srcTime(c, ls);
  offset -= audio.base;
  if (c.reverse) offset = buf.duration - offset;

  let duck = null;
  if (c.duck) { duck = cache && cache.get(c); if (!duck) { duck = duckCurve(c); if (cache) cache.set(c, duck); } }
  const g = ctx.createGain();
  const level = (lt) => {
    let v = valAt(c, 'vol', lt);
    if (c.fadeIn) v *= clamp(lt / c.fadeIn, 0, 1);
    if (c.fadeOut) v *= clamp((c.dur - lt) / c.fadeOut, 0, 1);
    if (duck) v *= duck[Math.min(duck.length - 1, Math.round(lt * 50))];
    return Math.max(0, v);
  };
  let prev = level(ls), skipped = false;
  /* keep the attack of a sound that starts at its own beginning; de-click only real mid-sound starts */
  const startsClean = ls < 0.001 && (srcTime(c, 0) < 0.005 || joined(c, -1));
  if (startsClean) g.gain.setValueAtTime(prev, when);
  else { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(prev, when + 0.003); }
  for (let lt = ls + 0.03; lt < c.dur - 0.01; lt += 0.03) {
    const v = level(lt), T = when + lt - ls;
    if (Math.abs(v - prev) < 0.004) { skipped = true; continue; }
    if (skipped) g.gain.setValueAtTime(prev, T - 0.03);
    g.gain.linearRampToValueAtTime(v, T); prev = v; skipped = false;
  }
  if (!joined(c, 1)) {
    g.gain.setValueAtTime(prev, Math.max(when + 0.004, end - 0.008));
    g.gain.linearRampToValueAtTime(0, Math.max(when + 0.005, end));
  }
  src.connect(g);
  let tail = audioChain(ctx, c, g, when, end + 3, ls);
  if (c.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = c.pan; tail.connect(p); tail = p; }
  tail.connect(dest);
  src.start(when, clamp(offset, 0, Math.max(0, buf.duration - 0.001)));
  src.stop(end);
  return { src, tail };
}
function masterBus(ctx, extra) {
  const input = ctx.createGain(); input.gain.value = 0.5;
  const limit = shaper(ctx, (x) => { const v = x * 2, a = Math.abs(v); return a < 0.85 ? v : Math.sign(v) * (0.85 + 0.15 * Math.tanh((a - 0.85) / 0.15)); });
  input.connect(limit); limit.connect(ctx.destination);
  if (extra) limit.connect(extra);
  return input;
}

const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const AudioEngine = {
  ctx: null, bus: null, nodes: [], tap: null,
  stale: false,
  /* must be called from a tap the first time: iOS only lets sound start inside one */
  ensure() {
    /* after the app has been in the background iOS can leave a context "running" but mute */
    if (this.ctx && this.stale) { this.stop(); const old = this.ctx; this.ctx = null; old.close().catch(() => {}); }
    this.stale = false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const made = this.ctx;
      made.addEventListener('statechange', () => { if (this.ctx === made) Player.audioState(); });
    }
    try { if (navigator.audioSession && navigator.audioSession.type !== 'play-and-record') navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    return this.ctx;
  },
  prepare() { return Segments.prepare(0, Infinity); },
  start(from, when) {
    this.stop();
    this.bus = masterBus(this.ctx, this.tap);
    for (const c of P.clips) if (audible(c)) { const n = scheduleClip(this.ctx, this.bus, c, from, when); if (n) this.nodes.push(n); }
  },
  stop() {
    for (const n of this.nodes) { try { n.src.stop(); } catch (e) { /* already stopped */ } n.tail.disconnect(); }
    this.nodes = [];
    if (this.bus) { this.bus.disconnect(); this.bus = null; }
  },
  audition(chs) {
    if (Soundtrack.on) return void new Audio(URL.createObjectURL(wavBlob(chs))).play().catch(() => UI.toast('Tap Hear again'));
    const ctx = this.ensure(), b = ctx.createBuffer(chs.length, chs[0].length, SR);
    chs.forEach((d, i) => b.getChannelData(i).set(d));
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start();
  }
};
/* The mix is rendered in 20 s blocks, so a long export never holds the whole soundtrack in
   memory. Each block starts 6 s early so reverb, echo and compressors have settled. */
async function renderMix(duration, onBlock, check) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const total = Math.max(1, Math.round(duration * SR)), BLOCK = 20 * SR, ROLL = 6 * SR, cache = new Map();
  for (let at = 0; at < total; at += BLOCK) {
    if (check) check();
    const pre = Math.min(ROLL, at), len = Math.min(BLOCK, total - at), from = (at - pre) / SR, to = (at + len) / SR;
    await Segments.prepare(from, to);
    const ctx = new Off(2, pre + len, SR), bus = masterBus(ctx);
    for (const c of P.clips) if (audible(c) && c.start < to && clipEnd(c) > from) scheduleClip(ctx, bus, c, from, 0, cache, to);
    const out = await ctx.startRendering();
    await onBlock(out.getChannelData(0).subarray(pre), out.getChannelData(1).subarray(pre), at);
  }
}

/* ---------- beat detection: onset energy, then a tempo grid fitted over the whole track ---------- */
function detectBeats(buf) {
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const hop = 512, n = Math.floor(L.length / hop), fps = buf.sampleRate / hop;
  if (n < fps * 2) return { bpm: 0, beats: [] };
  const full = new Float32Array(n), low = new Float32Array(n), on = new Float32Array(n);
  const k = 1 - Math.exp((-TAU * 150) / buf.sampleRate);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    let e = 0, el = 0;
    for (let j = i * hop; j < i * hop + hop; j++) { const x = (L[j] + R[j]) * 0.5; lp += k * (x - lp); e += x * x; el += lp * lp; }
    full[i] = Math.log(1 + (200 * e) / hop); low[i] = Math.log(1 + (400 * el) / hop);
  }
  for (let i = 1; i < n; i++) on[i] = Math.max(0, low[i] - low[i - 1]) * 1.6 + Math.max(0, full[i] - full[i - 1]);
  const sm = new Float32Array(n);
  for (let i = 1; i < n - 1; i++) sm[i] = on[i] + 0.5 * (on[i - 1] + on[i + 1]);
  let best = -1, lag = 0;
  for (let l = Math.floor((fps * 60) / 180); l <= Math.ceil((fps * 60) / 70); l++) {
    let s = 0;
    for (let i = l; i < n; i++) s += sm[i] * sm[i - l];
    const w = Math.exp(-0.5 * Math.pow(Math.log2((60 * fps) / l / 125) / 0.8, 2));
    s = (s / (n - l)) * w;
    if (s > best) { best = s; lag = l; }
  }
  let fit = -1, period = lag, phase = 0;
  const at = (x) => { const i = Math.floor(x), f = x - i; return i + 1 < n ? sm[i] * (1 - f) + sm[i + 1] * f : 0; };
  for (let p = lag - 1; p <= lag + 1; p += 0.02) {
    for (let o = 0; o < p; o += 1) {
      let s = 0, c = 0;
      for (let x = o; x < n - 1; x += p) { s += at(x); c++; }
      s /= c || 1;
      if (s > fit) { fit = s; period = p; phase = o; }
    }
  }
  const beats = [];
  for (let x = phase; x < n; x += period) beats.push(x / fps);
  return { bpm: Math.round((60 * fps) / period), beats };
}

/* ---------- AAC audio from .mp4/.mov without loading the whole file ---------- */
const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
async function mp4AudioIndex(blob) {
  const str = (d, o) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
  let off = 0, moov = null;
  while (off + 8 <= blob.size) {
    const hd = new DataView(await blob.slice(off, off + 16).arrayBuffer());
    let size = hd.getUint32(0);
    const type = str(hd, 4);
    if (size === 1) size = Number(hd.getBigUint64(8)); else if (size === 0) size = blob.size - off;
    if (type === 'moov') { moov = new DataView(await blob.slice(off, off + size).arrayBuffer()); break; }
    if (size < 8) break;
    off += size;
  }
  if (!moov) return null;
  const kids = (s, e) => { const out = []; while (s + 8 <= e) { let z = moov.getUint32(s); if (z < 8) break; out.push({ type: str(moov, s + 4), s: s + 8, e: Math.min(e, s + z) }); s += z; } return out; };
  const find = (box, ...path) => { let b = box; for (const p of path) { b = b && kids(b.s, b.e).find((x) => x.type === p); } return b; };
  for (const trak of kids(8, moov.byteLength).filter((b) => b.type === 'trak')) {
    const hdlr = find(trak, 'mdia', 'hdlr');
    if (!hdlr || str(moov, hdlr.s + 8) !== 'soun') continue;
    const stbl = find(trak, 'mdia', 'minf', 'stbl');
    const stsd = find(stbl, 'stsd'), stsz = find(stbl, 'stsz'), stsc = find(stbl, 'stsc'), stco = find(stbl, 'stco') || find(stbl, 'co64');
    if (!stsd || !stsz || !stsc || !stco || str(moov, stsd.s + 12) !== 'mp4a') continue;
    let asc = null;
    for (let i = stsd.s; i < stsd.e - 4 && !asc; i++) if (str(moov, i) === 'esds') {
      for (let j = i + 8; j < stsd.e - 3; j++) if (moov.getUint8(j) === 0x05) {
        let q = j + 1; while (moov.getUint8(q) & 0x80) q++;
        const len = moov.getUint8(q), a = moov.getUint8(q + 1), b = moov.getUint8(q + 2);
        if (len >= 2 && a >> 3 >= 1 && a >> 3 <= 4) { asc = { obj: a >> 3, freq: ((a & 7) << 1) | (b >> 7), ch: (b >> 3) & 15 }; break; }
      }
    }
    if (!asc) continue;
    const fixed = moov.getUint32(stsz.s + 4), count = moov.getUint32(stsz.s + 8);
    const sizes = Array.from({ length: count }, (_, i) => fixed || moov.getUint32(stsz.s + 12 + i * 4));
    const wide = stco.type === 'co64', nChunks = moov.getUint32(stco.s + 4);
    const runs = Array.from({ length: moov.getUint32(stsc.s + 4) }, (_, i) => [moov.getUint32(stsc.s + 8 + i * 12), moov.getUint32(stsc.s + 12 + i * 12)]);
    /* where every compressed frame sits in the file */
    const at = new Float64Array(count), len = new Uint32Array(count);
    let sample = 0, run = 0;
    for (let c = 0; c < nChunks && sample < count; c++) {
      while (run + 1 < runs.length && c + 1 >= runs[run + 1][0]) run++;
      let o = wide ? Number(moov.getBigUint64(stco.s + 8 + c * 8)) : moov.getUint32(stco.s + 8 + c * 4);
      for (let i = 0; i < runs[run][1] && sample < count; i++, sample++) { at[sample] = o; len[sample] = sizes[sample]; o += sizes[sample]; }
    }
    /* encoder delay, taken from the edit list */
    let prime = 0;
    const elst = find(trak, 'edts', 'elst'), mdhd = find(trak, 'mdia', 'mdhd');
    if (elst && moov.getUint32(elst.s + 4) > 0) {
      const v1 = moov.getUint8(elst.s) === 1;
      const mt = v1 ? Number(moov.getBigInt64(elst.s + 16)) : moov.getInt32(elst.s + 12);
      const scale = moov.getUint32(mdhd.s + (moov.getUint8(mdhd.s) === 1 ? 20 : 12));
      if (mt > 0 && mt < scale) prime = mt / scale;
    }
    const rate = AAC_RATES[asc.freq];
    if (!rate || !sample) continue;
    return { asc, prime, rate, count: sample, at, len, duration: (sample * 1024) / rate - prime };
  }
  return null;
}


/* frames a..b as a standalone AAC stream the browser can decode */
async function adtsSlice(blob, x, a, b) {
  const parts = [], { asc } = x;
  for (let i = a; i < b;) {
    let j = i + 1;
    while (j < b && x.at[j] === x.at[j - 1] + x.len[j - 1]) j++;
    const data = new Uint8Array(await blob.slice(x.at[i], x.at[j - 1] + x.len[j - 1]).arrayBuffer());
    for (let p = 0; i < j; i++) {
      const z = x.len[i], n = z + 7;
      parts.push(new Uint8Array([0xff, 0xf1, ((asc.obj - 1) << 6) | (asc.freq << 2) | (asc.ch >> 2), ((asc.ch & 3) << 6) | (n >> 11), (n >> 3) & 255, ((n & 7) << 5) | 31, 0xfc]), data.subarray(p, p + z));
      p += z;
    }
  }
  return new Blob(parts);
}
/* decoded sound for source seconds from..to; sample 0 of the result is exactly `from` */
async function decodeRange(blob, x, from, to) {
  const first = Math.max(0, Math.floor(((from + x.prime) * x.rate) / 1024) - 3);
  const last = Math.min(x.count, Math.ceil(((to + x.prime) * x.rate) / 1024) + 2);
  const raw = await decodeBytes(await (await adtsSlice(blob, x, first, Math.max(last, first + 4))).arrayBuffer());
  const skip = Math.round((from + x.prime - (first * 1024) / x.rate) * raw.sampleRate);
  const n = Math.max(1, Math.round((to - from) * raw.sampleRate));
  const out = new AudioBuffer({ numberOfChannels: raw.numberOfChannels, length: n, sampleRate: raw.sampleRate });
  for (let ch = 0; ch < raw.numberOfChannels; ch++) {
    const src = raw.getChannelData(ch), dst = out.getChannelData(ch);
    const lead = Math.max(0, -skip);
    if (lead < n) dst.set(src.subarray(Math.max(0, skip), Math.max(0, skip) + Math.min(n - lead, src.length - Math.max(0, skip))), lead);
  }
  return out;
}

/* ---------- long files keep only the stretches in use ----------
   A 10 minute video is ~230 MB as raw sound; three of them would crash Safari. */
const LAZY_SECONDS = 90;
const Segments = {
  map: new Map(), bytes: 0, limit: 150e6,
  /* segment start times sit on a 25 ms grid so pitch-shifter grains line up between segments */
  range(c, from, to, duration) {
    const a = srcTime(c, clamp(from - c.start, 0, c.dur)), b = srcTime(c, clamp(to - c.start, 0, c.dur));
    const lo = Math.max(0, Math.floor((Math.min(a, b) - 0.5) * 40) / 40), hi = Math.min(duration, Math.ceil((Math.max(a, b) + 0.5) * 40) / 40);
    return [lo, Math.max(lo + 0.1, hi)];
  },
  key: (c, lo, hi) => `${c.assetId}|${lo}|${hi}|${c.pitch || 0}|${c.reverse ? 1 : 0}`,
  find(c, from, to) {
    const rt = MEDIA.get(c.assetId), [lo, hi] = this.range(c, from, to, rt.lazy.duration);
    let hit = this.map.get(this.key(c, lo, hi));
    if (!hit) for (const s of this.map.values()) if (s.asset === c.assetId && s.pitch === (c.pitch || 0) && s.reverse === !!c.reverse && s.lo <= lo + 0.5 && s.hi >= hi - 0.5) { hit = s; break; }
    if (hit) hit.used = performance.now();
    return hit || null;
  },
  async load(c, from, to) {
    if (this.find(c, from, to)) return;
    const rt = MEDIA.get(c.assetId), [lo, hi] = this.range(c, from, to, rt.lazy.duration);
    let buf = await decodeRange(rt.blob, rt.lazy, lo, hi);
    if (c.pitch) buf = pitchShift(buf, c.pitch);
    if (c.reverse) buf = reverseBuffer(buf);
    const size = buf.length * buf.numberOfChannels * 4;
    this.map.set(this.key(c, lo, hi), { asset: c.assetId, pitch: c.pitch || 0, reverse: !!c.reverse, lo, hi, buf, size, used: performance.now() });
    this.bytes += size;
  },
  /* make everything audible between from..to ready, dropping the least recently used beyond the limit */
  async prepare(from, to) {
    const since = performance.now();
    for (const c of P.clips) {
      if (!audible(c) || c.start >= to || clipEnd(c) <= from) continue;
      const rt = MEDIA.get(c.assetId);
      if (!rt.lazy) { variant(rt, c.pitch, c.reverse); continue; }
      await this.load(c, Math.max(from, c.start), Math.min(to, clipEnd(c)));
    }
    for (const [k, s] of [...this.map].sort((a, b) => a[1].used - b[1].used)) {
      if (this.bytes <= this.limit || s.used >= since) break;
      this.map.delete(k); this.bytes -= s.size;
    }
  },
  forget(assetId) { for (const [k, s] of this.map) if (!assetId || s.asset === assetId) { this.map.delete(k); this.bytes -= s.size; } }
};
/* the buffer to play for a clip between project times from..to: {buf, base} or null */
function clipAudio(c, from, to) {
  const rt = MEDIA.get(c.assetId);
  if (!rt.lazy) return { buf: variant(rt, c.pitch, c.reverse), base: 0 };
  const s = Segments.find(c, from, to);
  return s ? { buf: s.buf, base: s.lo } : null;
}
