/* ---------- MP4 writer: H.264 video plus AAC or Apple Lossless sound ---------- */
function join(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const bytes = (...parts) => join(parts);
const u8 = (...v) => new Uint8Array(v);
const u16 = (...v) => bytes(...v.map((x) => u8((x >> 8) & 255, x & 255)));
const u32a = (v) => { const out = new Uint8Array(v.length * 4), d = new DataView(out.buffer); for (let i = 0; i < v.length; i++) d.setUint32(i * 4, v[i] >>> 0); return out; };
const u32 = (...v) => u32a(v);
const u64 = (v) => u32(Math.floor(v / 4294967296), v % 4294967296);
const chars = (s) => new TextEncoder().encode(s);
const box = (type, ...parts) => { const body = bytes(...parts); return bytes(u32(body.length + 8), chars(type), body); };
const full = (type, ver, flags, ...parts) => box(type, u32((ver << 24) | flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const descr = (tag, ...parts) => { const b = bytes(...parts); return bytes(u8(tag, b.length), b); };
const MOVIE_SCALE = 90000;
function runLength(values) {
  const runs = [];
  for (const v of values) { const last = runs[runs.length - 1]; if (last && last[1] === v) last[0]++; else runs.push([1, v]); }
  return runs;
}

/* Encoded frames are folded into one Blob per second as they arrive, which keeps them out of
   the JavaScript heap: long exports would otherwise run an iPhone out of memory. */
function newTrack(type, props) { return { type, samples: [], chunks: [], pend: [], pendSize: 0, time: 0, from: 0, ...props }; }
function addSample(tr, data, dur, extra) {
  if (tr.time - tr.from >= tr.scale) closeChunk(tr);
  tr.samples.push({ size: data.length, dur, ...extra });
  tr.pend.push(data); tr.pendSize += data.length; tr.time += dur;
}
function closeChunk(tr) {
  if (!tr.pend.length) return;
  tr.chunks.push({ at: tr.from / tr.scale, count: tr.pend.length, size: tr.pendSize, data: new Blob(tr.pend) });
  tr.pend = []; tr.pendSize = 0; tr.from = tr.time;
}

function sampleEntry(tr) {
  if (tr.type === 'video') {
    return box('avc1', new Uint8Array(6), u16(1, 0, 0), u32(0, 0, 0), u16(tr.w, tr.h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', tr.desc));
  }
  const head = bytes(new Uint8Array(6), u16(1), u32(0, 0), u16(2, 16, 0, 0), u32((tr.rate << 16) >>> 0));
  if (tr.codec === 'alac') return box('alac', head, full('alac', 0, 0, tr.desc));
  const cfg = descr(0x04, u8(0x40, 0x15, 0, 0, 0), u32(tr.bitrate, tr.bitrate), descr(0x05, tr.desc));
  return box('mp4a', head, full('esds', 0, 0, descr(0x03, u16(0), u8(0), cfg, descr(0x06, u8(2)))));
}
function trakBox(tr, id, offsets, big) {
  const video = tr.type === 'video', mdur = tr.time;
  const stts = runLength(tr.samples.map((s) => s.dur));
  const tables = [
    full('stsd', 0, 0, u32(1), sampleEntry(tr)),
    full('stts', 0, 0, u32(stts.length), u32a(stts.flat()))
  ];
  let skip = tr.skip || 0;
  if (video) {
    let dts = 0;
    let cts = tr.samples.map((s) => { const o = s.pts - dts; dts += s.dur; return o; });
    /* reordered (B) frames: keep offsets positive and skip the lead-in with the edit list */
    skip = -cts.reduce((a, b) => Math.min(a, b), 0);
    cts = cts.map((x) => x + skip);
    if (cts.some((x) => x)) { const r = runLength(cts); tables.push(full('ctts', 0, 0, u32(r.length), u32a(r.flat()))); }
    const keys = [];
    tr.samples.forEach((s, i) => { if (s.key) keys.push(i + 1); });
    tables.push(full('stss', 0, 0, u32(keys.length), u32a(keys)));
  }
  const stsc = [];
  tr.chunks.forEach((c, i) => { if (!stsc.length || stsc[stsc.length - 1][1] !== c.count) stsc.push([i + 1, c.count]); });
  tables.push(
    full('stsc', 0, 0, u32(stsc.length), u32a(stsc.flatMap(([f, c]) => [f, c, 1]))),
    full('stsz', 0, 0, u32(0, tr.samples.length), u32a(tr.samples.map((s) => s.size))),
    big ? full('co64', 0, 0, u32(offsets.length), join(offsets.map(u64))) : full('stco', 0, 0, u32(offsets.length), u32a(offsets))
  );
  const shown = Math.round((tr.length !== undefined ? tr.length : mdur / tr.scale) * MOVIE_SCALE);
  return box('trak',
    full('tkhd', 0, 3, u32(0, 0, id, 0, shown, 0, 0), u16(0, 0, video ? 0 : 0x100, 0), MATRIX, u32(video ? tr.w * 65536 : 0, video ? tr.h * 65536 : 0)),
    skip || tr.length !== undefined ? box('edts', full('elst', 0, 0, u32(1, shown, skip, 0x10000))) : new Uint8Array(0),
    box('mdia',
      full('mdhd', 0, 0, u32(0, 0, tr.scale, mdur), u16(0x55c4, 0)),
      full('hdlr', 0, 0, u32(0), chars(video ? 'vide' : 'soun'), u32(0, 0, 0), chars('CutRoom\0')),
      box('minf',
        video ? full('vmhd', 0, 1, u16(0, 0, 0, 0)) : full('smhd', 0, 0, u16(0, 0)),
        box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
        box('stbl', ...tables))));
}
function muxMP4(tracks) {
  tracks.forEach(closeChunk);
  const order = tracks.flatMap((t, i) => t.chunks.map((c) => ({ c, i }))).sort((a, b) => a.c.at - b.c.at || a.i - b.i);
  const data = order.reduce((a, o) => a + o.c.size, 0);
  const big = data > 0xf0000000; // close to 4 GB: use 64-bit offsets
  const seconds = Math.max(...tracks.map((t) => (t.length !== undefined ? t.length : t.time / t.scale)));
  const ftyp = box('ftyp', chars('isom'), u32(512), chars('isomiso2avc1mp41'));
  const moov = (base) => {
    let o = base;
    for (const { c } of order) { c.offset = o; o += c.size; }
    return box('moov',
      full('mvhd', 0, 0, u32(0, 0, MOVIE_SCALE, Math.round(seconds * MOVIE_SCALE), 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, tracks.length + 1)),
      ...tracks.map((t, i) => trakBox(t, i + 1, t.chunks.map((c) => c.offset), big)));
  };
  const mdat = big ? bytes(u32(1), chars('mdat'), u64(data + 16)) : bytes(u32(data + 8), chars('mdat'));
  const head = moov(ftyp.length + moov(0).length + mdat.length);
  return new Blob([ftyp, head, mdat, ...order.map((o) => o.c.data)], { type: 'video/mp4' });
}

/* ---------- export: sizes and encoder settings ---------- */
function exportSize(res) {
  const [W, H] = ASPECTS[P.aspect], k = res / Math.min(W, H);
  return [even(W * k), even(H * k)];
}
const exportBitrate = (w, h, fps, q, rate) => (rate ? Math.round(rate) : Math.min(160e6, Math.round(w * h * fps * (q === 'high' ? 0.2 : 0.11))));
/* stay under 3.6 GB so the finished file can still be opened and shared */
const fitBitrate = (rate, dur) => Math.round(Math.min(rate, Math.max(1e6, (3.6e9 * 8) / Math.max(dur, 1) - 2e6)));
async function pickVideoConfig(w, h, fps, bitrate) {
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16), rate = mbs * fps;
  const level = mbs <= 3600 && rate <= 108000 ? '1f' : mbs <= 8192 && rate <= 245760 ? '28' : mbs <= 8704 && rate <= 522240 ? '2a' : mbs <= 36864 && rate <= 983040 ? '33' : '34';
  for (const profile of ['6400', '4d00', '42e0']) {
    const cfg = { codec: `avc1.${profile}${level}`, width: w, height: h, bitrate, framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) { /* next */ }
  }
  return null;
}

/* Put exactly the frame at `t` on a video element before it is drawn. A frame that never
   arrives is an error: exporting a stale picture silently would be worse. */
async function exactSeek(v, t, name) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (v.error) break;
    if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - t) < 0.0008) return;
    const shown = v.requestVideoFrameCallback ? new Promise((r) => v.requestVideoFrameCallback(() => r())) : null;
    await seekTo(v, t, attempt ? 7000 : 3500);
    if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - t) < 0.05) {
      if (shown) await Promise.race([shown, sleep(60)]); else await sleep(30);
      return;
    }
    v.currentTime = Math.max(0, t - 0.05); // nudge a stuck decoder, then try again
    await sleep(150);
  }
  throw new Error(`Couldn't read a frame from “${name || 'a clip'}”. Keep CutRoom open and try again.`);
}
const copyChunk = (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; };

/* ---------- sound: AAC where the browser can encode it ---------- */
const aacConfig = () => ({ codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, bitrate: 192000 });
/* The AAC-LC / 48 kHz / stereo setup bytes. Written here instead of taking the encoder's:
   some Safari versions hand back broken ones and the file then plays silent (WebKit 302253). */
const AAC_ASC = new Uint8Array([0x11, 0x90]);
const stripADTS = (d) => (d.length > 9 && d[0] === 0xff && (d[1] & 0xf6) === 0xf0 ? d.subarray(d[1] & 1 ? 7 : 9) : d);
async function canAac() {
  if (!window.AudioEncoder || !window.AudioData) return false;
  try { return !!(await AudioEncoder.isConfigSupported(aacConfig())).supported; } catch (e) { return false; }
}
function openAac(onFrame) {
  let failed = null, pos = 0;
  const enc = new AudioEncoder({ output: (chunk) => onFrame(stripADTS(copyChunk(chunk))), error: (e) => { failed = e; } });
  enc.configure(aacConfig());
  return {
    async write(L, R) {
      for (let i = 0; i < L.length; i += 4800) {
        const n = Math.min(4800, L.length - i), data = new Float32Array(n * 2);
        data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((pos * 1e6) / SR), data });
        enc.encode(ad); ad.close(); pos += n;
        for (let waited = 0; enc.encodeQueueSize > 20 && !failed; waited += 4) { if (waited > 20000) throw new Error('the sound encoder stopped responding'); await sleep(4); }
        if (failed) throw failed;
      }
    },
    async close() { await enc.flush(); if (failed) throw failed; },
    end() { if (enc.state !== 'closed') enc.close(); }
  };
}
/* How many samples this phone's encoder puts in front of the sound. The edit list skips exactly
   that many, so picture and sound stay lined up. Measured with a test tone, once per session. */
let aacDelayKnown = null;
async function aacDelay() {
  if (aacDelayKnown !== null) return aacDelayKnown;
  let delay = /Apple/.test(navigator.vendor) ? 2112 : 1024;
  try {
    const at = 8192, len = 1024, sig = new Float32Array(20480), tone = new Float32Array(len);
    for (let i = 0; i < len; i++) tone[i] = 0.8 * Math.sin(Math.PI * i / len) * Math.sin(0.15 * i + 0.0006 * i * i);
    sig.set(tone, at);
    const frames = [];
    const w = openAac((d) => frames.push(d.slice()));
    try { await w.write(sig, sig); await w.close(); } finally { w.end(); }
    const parts = [];
    let got = 0, broke = null;
    const dec = new AudioDecoder({
      output: (a) => { const f = new Float32Array(a.numberOfFrames); a.copyTo(f, { planeIndex: 0, format: 'f32-planar' }); parts.push(f); got += f.length; a.close(); },
      error: (e) => { broke = e; }
    });
    dec.configure({ codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: 2, description: AAC_ASC });
    frames.forEach((d, i) => dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round((i * 1024e6) / SR), data: d })));
    await dec.flush(); dec.close();
    if (broke) throw broke;
    const out = new Float32Array(got);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    let best = 0, lag = -1;
    for (let l = 0; l <= 8192 && at + l + len <= out.length; l++) {
      let s = 0;
      for (let i = 0; i < len; i++) s += tone[i] * out[at + l + i];
      if (s > best) { best = s; lag = l; }
    }
    const trimmed = Math.max(0, frames.length * 1024 - got); // some decoders drop the lead-in themselves
    if (lag >= 0 && best > 10 && lag + trimmed <= 8192) delay = lag + trimmed;
  } catch (e) { /* keep the usual value for this platform */ }
  return (aacDelayKnown = delay);
}
async function aacTrack(total, progress, check) {
  /* Some Safari versions silence the first 1024 samples they are given (WebKit 328491),
     so the real sound starts after a short run of silence that the edit list then skips. */
  const delay = await aacDelay(), PAD = 2048;
  const tr = newTrack('audio', { codec: 'aac', scale: SR, rate: SR, bitrate: 192000, desc: AAC_ASC });
  const enc = openAac((d) => addSample(tr, d, 1024));
  try {
    await enc.write(new Float32Array(PAD), new Float32Array(PAD));
    await renderMix(total / SR, async (L, R, at) => { await enc.write(L, R); progress((at + L.length) / total); }, check);
    await enc.write(new Float32Array(4096), new Float32Array(4096)); // so the encoder can't clip the last sound
    await enc.close();
  } finally { enc.end(); }
  tr.skip = PAD + delay; tr.length = total / SR;
  return tr;
}

/* ---------- sound: Apple Lossless, for phones without an audio encoder ----------
   Frames use the format's "not compressed" mode, so no encoder is needed, nothing is lost,
   there is no lead-in delay, and every iPhone plays it. */
function alacFrame(L, R, n, size) {
  const partial = n < size, out = new Uint8Array(Math.ceil((26 + (partial ? 32 : 0) + n * 32) / 8));
  let acc = 0, bits = 0, p = 0;
  const put = (v, b) => {
    acc = (acc << b) | (v & ((1 << b) - 1)); bits += b;
    while (bits >= 8) { bits -= 8; out[p++] = (acc >>> bits) & 255; }
    acc &= (1 << bits) - 1;
  };
  const s16 = (x) => Math.round(clamp(x, -1, 1) * 32767);
  put(1, 3); put(0, 4); put(0, 12); put(partial ? 1 : 0, 1); put(0, 2); put(1, 1);
  if (partial) { put(n >>> 16, 16); put(n & 65535, 16); }
  for (let i = 0; i < n; i++) { put(s16(L[i]), 16); put(s16(R[i]), 16); }
  put(7, 3);
  if (bits) out[p++] = (acc << (8 - bits)) & 255;
  return out;
}
async function alacTrack(total, progress, check) {
  const N = 4096, L4 = new Float32Array(N), R4 = new Float32Array(N);
  const cookie = bytes(u32(N), u8(0, 16, 40, 10, 14, 2), u16(255), u32(N * 4 + 8, SR * 32, SR));
  const tr = newTrack('audio', { codec: 'alac', scale: SR, rate: SR, desc: cookie });
  let fill = 0;
  const push = () => { if (fill) addSample(tr, alacFrame(L4, R4, fill, N), fill); fill = 0; };
  await renderMix(total / SR, async (L, R, at) => {
    for (let i = 0; i < L.length;) {
      const k = Math.min(N - fill, L.length - i);
      L4.set(L.subarray(i, i + k), fill); R4.set(R.subarray(i, i + k), fill);
      fill += k; i += k;
      if (fill === N) push();
    }
    progress((at + L.length) / total);
    await sleep(0);
  }, check);
  push();
  return tr;
}
async function encodeSound(dur, progress, check) {
  const total = Math.max(1, Math.round(dur * SR));
  if (await canAac()) {
    try { return await aacTrack(total, progress, check); }
    catch (e) { if (e.cancelled) throw e; console.warn('AAC failed, writing lossless sound instead:', e.message); }
  }
  return alacTrack(total, progress, check);
}

/* ---------- export ---------- */
class Cancelled extends Error { constructor() { super('cancelled'); this.cancelled = true; } }
const Exporter = {
  running: false, encoding: false, job: 0, queue: Promise.resolve(),
  cancel() { this.job++; },
  /* one export at a time: a cancelled run finishes unwinding before the next one starts */
  run(opt, progress) {
    const job = ++this.job;
    const next = this.queue.then(() => this.start(job, opt, progress));
    this.queue = next.catch(() => {});
    return next;
  },
  async start(job, { res, fps, quality, rate }, progress) {
    const check = () => { if (job !== this.job) throw new Cancelled(); };
    check();
    Player.pause();
    this.running = true;
    let lock = null;
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
    try {
      const dur = projectDuration();
      const hasSound = P.clips.some(audible);
      let [w, h0] = exportSize(res);
      const cfg = window.VideoEncoder && window.VideoFrame ? await pickVideoConfig(w, h0, fps, fitBitrate(exportBitrate(w, h0, fps, quality, rate), dur)) : null;
      check();
      if (!cfg) {
        if (window.VideoEncoder && res > 1080) throw new Error('This phone cannot encode that size. Choose 1080p.');
        if (res > 1080) [w, h0] = exportSize(1080);
        return await this.record(w, h0, Math.min(fps, 60), exportBitrate(w, h0, Math.min(fps, 60), quality, rate), progress, check);
      }
      this.encoding = true;
      if (document.fonts) await Promise.race([Fonts.need(Fonts.used()).then(() => document.fonts.ready), sleep(4000)]);
      const video = await this.encodeVideo(cfg, dur, fps, progress, check);
      const tracks = [video];
      if (hasSound) tracks.push(await encodeSound(video.samples.length / fps, (k) => progress(0.9 + 0.09 * k, 'Mixing sound'), check));
      check();
      progress(0.99, 'Writing file');
      return { blob: muxMP4(tracks), ext: 'mp4', w, h: h0, fps, sound: tracks[1] ? tracks[1].codec : '' };
    } finally {
      this.running = false; this.encoding = false; Player.dirty = true;
      Pool.trim();
      if (lock) lock.release().catch(() => {});
    }
  },
  async encodeVideo(cfg, dur, fps, progress, check) {
    const canvas = document.createElement('canvas'), r = new Renderer(canvas);
    r.size(cfg.width, cfg.height);
    const total = Math.max(1, Math.round(dur * fps)), tick = MOVIE_SCALE / fps;
    const track = newTrack('video', { scale: MOVIE_SCALE, w: cfg.width, h: cfg.height, desc: null });
    let failed = null;
    const enc = new VideoEncoder({
      output: (chunk, meta) => {
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !track.desc) track.desc = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
        addSample(track, copyChunk(chunk), tick, { key: chunk.type === 'key', pts: Math.round((chunk.timestamp * fps) / 1e6) * tick });
      },
      error: (e) => { failed = e; }
    });
    const wait = async (done, what) => {
      for (let waited = 0; !done() && !failed; waited += 4) {
        if (waited > 30000) throw new Error(`The video encoder stopped responding (${what}).`);
        await sleep(4);
      }
    };
    const els = new Map();
    const source = (c) => {
      const a = assetOf(c);
      if (a && a.kind === 'video') { const v = els.get(c.id); return v ? { key: 'vid:' + v._id, el: v, dynamic: true, w: v.videoWidth, h: v.videoHeight } : null; }
      return previewSource(c);
    };
    try {
      enc.configure(cfg);
      for (let i = 0; i < total; i++) {
        check();
        if (failed) throw failed;
        const t = i / fps, used = new Set();
        els.clear();
        for (const c of Pool.videoClipsAt(t)) {
          const it = Pool.acquire(c, used, true);
          if (!it) throw new Error(`The file behind “${assetOf(c).name}” is missing. Add it again, then export.`);
          await waitMeta(it.v);
          await exactSeek(it.v, clamp(srcTime(c, heldTime(c, t - c.start)) + 0.001, 0, Math.max(0, assetOf(c).duration - 0.01)), assetOf(c).name);
          els.set(c.id, it.v);
        }
        r.render(t, source);
        if (r.lost || r.gl.isContextLost()) throw new Error('The phone ran short of graphics memory mid-export. Close other apps and try again.');
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        try { enc.encode(frame, { keyFrame: i % (fps * 2) === 0 }); } finally { frame.close(); }
        await wait(() => enc.encodeQueueSize <= 4, 'queue');
        if (i % 6 === 0) { progress((i / total) * 0.9, `Rendering frame ${i + 1} of ${total}`); await sleep(0); }
      }
      let flushed = false;
      enc.flush().then(() => { flushed = true; }, (e) => { failed = failed || e; });
      await wait(() => flushed, 'finishing');
      if (failed) throw failed;
      if (!track.desc) throw new Error('The video encoder did not return its setup data.');
      if (track.samples.length !== total) throw new Error(`The video encoder dropped frames (${track.samples.length} of ${total}). Try again.`);
      return track;
    } catch (e) {
      if (e && (e.name === 'QuotaExceededError' || /reclaimed/i.test(e.message))) throw new Error('iOS paused the video encoder. Keep CutRoom open and on screen, then try again.');
      throw e;
    } finally {
      if (enc.state !== 'closed') enc.close();
      const lose = r.gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
  },
  /* one frame at full size, as a picture */
  async still(t) {
    if (this.running) throw new Error('An export is running');
    Player.pause(); this.encoding = true;
    const canvas = document.createElement('canvas'), r = new Renderer(canvas), els = new Map();
    try {
      const big = Math.max(...P.clips.filter((c) => assetOf(c) && assetOf(c).height).map((c) => Math.min(assetOf(c).width, assetOf(c).height)), 1080), [w, hh] = exportSize(clamp(big, 1080, 2160)); r.size(w, hh);
      await Promise.race([Fonts.need(Fonts.used()).then(() => document.fonts && document.fonts.ready), sleep(4000)]);
      const used = new Set(), at = clamp(t, 0, Math.max(0, projectDuration() - 0.5 / P.fps));
      for (const c of Pool.videoClipsAt(at)) { const it = Pool.acquire(c, used, true); if (!it) continue; await waitMeta(it.v); await exactSeek(it.v, clamp(srcTime(c, heldTime(c, at - c.start)) + 0.001, 0, Math.max(0, assetOf(c).duration - 0.01)), assetOf(c).name); els.set(c.id, it.v); }
      r.render(at, (c) => { const a = assetOf(c); if (a && a.kind === 'video') { const v = els.get(c.id); return v ? { key: 'vid:' + v._id, el: v, dynamic: true, w: v.videoWidth, h: v.videoHeight } : null; } return previewSource(c); });
      return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('That frame couldn’t be saved'))), 'image/png'));
    } finally { this.encoding = false; Player.dirty = true; Pool.trim(); const lose = r.gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
  },
  /* phones without a video encoder (iOS before 16.4): record the preview while it plays */
  async record(w, h0, fps, bitrate, progress, check) {
    const cant = 'This phone can’t record video from a web page. Update iOS, then try again.';
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error(cant);
    const mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) throw new Error(cant);
    const ctx = AudioEngine.ensure();
    await Promise.race([ctx.resume().catch(() => {}), sleep(1500)]);
    const dest = ctx.createMediaStreamDestination();
    const dur = projectDuration(), parts = [];
    let hidden = false, broke = null, rec = null, done = null;
    const watch = () => { if (document.hidden) hidden = true; };
    document.addEventListener('visibilitychange', watch);
    AudioEngine.tap = dest;
    try {
      Player.r.size(w, h0); Player.t = 0;
      const stream = Player.r.canvas.captureStream(fps);
      for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
      rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate, audioBitsPerSecond: 192000 });
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onerror = (e) => { broke = e.error || new Error('recording failed'); };
      done = new Promise((res) => { rec.onstop = res; });
      await Player.play();
      rec.start(1000);
      while (Player.playing) {
        check();
        if (hidden || broke || Player.r.lost) break;
        progress(Player.t / dur, 'Recording in real time');
        await sleep(100);
      }
      if (hidden) throw new Error('Export stopped because CutRoom left the screen. Keep it open and try again.');
      if (broke || Player.r.lost) throw new Error('Recording failed. Close other apps and try again.');
      if (Player.t < dur - 0.25) throw new Error('Recording stopped early. Try again and leave the screen as it is until it finishes.');
    } finally {
      if (rec && rec.state !== 'inactive') { rec.stop(); await done; }
      document.removeEventListener('visibilitychange', watch);
      Player.pause(); AudioEngine.tap = null; Player.resize();
    }
    const blob = new Blob(parts, { type: mime.split(';')[0] });
    if (blob.size < 1000) throw new Error('The recording came out empty. Try again.');
    return { blob, ext: mime.includes('mp4') ? 'mp4' : 'webm', w, h: h0, fps, sound: 'recorded' };
  }
};
