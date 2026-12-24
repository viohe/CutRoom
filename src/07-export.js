/* ---------- minimal MP4 writer: H.264 video plus AAC (or Opus) audio ---------- */
function bytes(...parts) {
  return join(parts);
}
function join(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const u8 = (...v) => new Uint8Array(v);
const u16 = (...v) => bytes(...v.map((x) => u8((x >> 8) & 255, x & 255)));
const u32a = (v) => { const out = new Uint8Array(v.length * 4), d = new DataView(out.buffer); for (let i = 0; i < v.length; i++) d.setUint32(i * 4, v[i] >>> 0); return out; };
const u32 = (...v) => u32a(v);
const chars = (s) => new TextEncoder().encode(s);
const box = (type, ...parts) => { const body = bytes(...parts); return bytes(u32(body.length + 8), chars(type), body); };
const full = (type, ver, flags, ...parts) => box(type, u32((ver << 24) | flags), ...parts);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const descr = (tag, ...parts) => { const b = bytes(...parts); return bytes(u8(tag, b.length), b); };
function runLength(values) {
  const runs = [];
  for (const v of values) { const last = runs[runs.length - 1]; if (last && last[1] === v) last[0]++; else runs.push([1, v]); }
  return runs;
}
function sampleEntry(tr) {
  if (tr.type === 'video') {
    return box('avc1', new Uint8Array(6), u16(1, 0, 0), u32(0, 0, 0), u16(tr.w, tr.h), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box('avcC', tr.desc));
  }
  const head = bytes(new Uint8Array(6), u16(1), u32(0, 0), u16(2, 16, 0, 0), u32((tr.rate << 16) >>> 0));
  if (tr.codec === 'opus') return box('Opus', head, box('dOps', u8(0, 2), u16(tr.preskip), u32(tr.rate), u16(0), u8(0)));
  const cfg = descr(0x04, u8(0x40, 0x15, 0, 0, 0), u32(tr.bitrate, tr.bitrate), descr(0x05, tr.desc));
  return box('mp4a', head, full('esds', 0, 0, descr(0x03, u16(0), u8(0), cfg, descr(0x06, u8(2)))));
}
function trakBox(tr, id, offsets, movieDur) {
  const video = tr.type === 'video';
  const durs = tr.samples.map((s) => s.dur), mdur = durs.reduce((a, b) => a + b, 0);
  const stts = runLength(durs);
  const tables = [
    full('stsd', 0, 0, u32(1), sampleEntry(tr)),
    full('stts', 0, 0, u32(stts.length), u32a(stts.flat()))
  ];
  let delay = 0;
  if (video) {
    let dts = 0;
    let cts = tr.samples.map((s) => { const o = s.pts - dts; dts += s.dur; return o; });
    /* reordered (B) frames: keep offsets positive and skip the lead-in with an edit list */
    delay = -cts.reduce((a, b) => Math.min(a, b), 0);
    cts = cts.map((x) => x + delay);
    if (cts.some((x) => x)) { const r = runLength(cts); tables.push(full('ctts', 0, 0, u32(r.length), u32a(r.flat()))); }
    const keys = tr.samples.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean);
    tables.push(full('stss', 0, 0, u32(keys.length), u32a(keys)));
  }
  const stsc = [];
  tr.chunks.forEach((c, i) => { if (!stsc.length || stsc[stsc.length - 1][1] !== c.count) stsc.push([i + 1, c.count]); });
  tables.push(
    full('stsc', 0, 0, u32(stsc.length), u32a(stsc.flatMap(([f, c]) => [f, c, 1]))),
    full('stsz', 0, 0, u32(0, tr.samples.length), u32a(tr.samples.map((s) => s.data.length))),
    full('stco', 0, 0, u32(offsets.length), u32a(offsets))
  );
  return box('trak',
    full('tkhd', 0, 3, u32(0, 0, id, 0, movieDur, 0, 0), u16(0, 0, video ? 0 : 0x100, 0), MATRIX, u32(video ? tr.w * 65536 : 0, video ? tr.h * 65536 : 0)),
    delay ? box('edts', full('elst', 0, 0, u32(1, Math.round((mdur / tr.scale) * 1000), delay, 0x10000))) : new Uint8Array(0),
    box('mdia',
      full('mdhd', 0, 0, u32(0, 0, tr.scale, mdur), u16(0x55c4, 0)),
      full('hdlr', 0, 0, u32(0), chars(video ? 'vide' : 'soun'), u32(0, 0, 0), chars('Cutroom\0')),
      box('minf',
        video ? full('vmhd', 0, 1, u16(0, 0, 0, 0)) : full('smhd', 0, 0, u16(0, 0)),
        box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))),
        box('stbl', ...tables))));
}
function muxMP4(tracks) {
  const order = [];
  for (const tr of tracks) {
    tr.chunks = [];
    let time = 0, cur = null;
    for (const s of tr.samples) {
      const sec = Math.floor(time / tr.scale);
      if (!cur || cur.sec !== sec) { cur = { tr, sec, count: 0, parts: [], size: 0 }; tr.chunks.push(cur); order.push(cur); }
      cur.count++; cur.parts.push(s.data); cur.size += s.data.length; time += s.dur;
    }
    tr.seconds = time / tr.scale;
  }
  order.sort((a, b) => a.sec - b.sec);
  const movieDur = Math.round(Math.max(...tracks.map((t) => t.seconds)) * 1000);
  const ftyp = box('ftyp', chars('isom'), u32(512), chars('isomiso2avc1mp41'));
  const moov = (base) => {
    let o = base;
    for (const c of order) { c.offset = o; o += c.size; }
    return box('moov',
      full('mvhd', 0, 0, u32(0, 0, 1000, movieDur, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, tracks.length + 1)),
      ...tracks.map((t, i) => trakBox(t, i + 1, t.chunks.map((c) => c.offset), movieDur)));
  };
  const size = moov(0).length;
  const data = order.reduce((a, c) => a + c.size, 0);
  const head = moov(ftyp.length + size + 8);
  return new Blob([ftyp, head, u32(data + 8), chars('mdat'), ...order.flatMap((c) => c.parts)], { type: 'video/mp4' });
}

/* ---------- export ---------- */
function exportSize(res) {
  const [W, H] = ASPECTS[P.aspect], k = res / Math.min(W, H);
  return [even(W * k), even(H * k)];
}
const exportBitrate = (w, h, fps, q) => Math.round(w * h * fps * (q === 'high' ? 0.2 : 0.11));
async function pickVideoConfig(w, h, fps, bitrate) {
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16), rate = mbs * fps;
  const level = mbs <= 3600 && rate <= 108000 ? '1f' : mbs <= 8192 && rate <= 245760 ? '28' : mbs <= 8704 && rate <= 522240 ? '2a' : mbs <= 36864 && rate <= 983040 ? '33' : '34';
  for (const profile of ['6400', '4d00', '42e0']) {
    const cfg = { codec: `avc1.${profile}${level}`, width: w, height: h, bitrate, framerate: fps, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) { /* next */ }
  }
  return null;
}
async function exactSeek(v, t) {
  if (Math.abs(v.currentTime - t) < 0.0008 && v.readyState >= 2 && !v.seeking) return;
  const shown = v.requestVideoFrameCallback ? new Promise((r) => v.requestVideoFrameCallback(() => r())) : sleep(30);
  await seekTo(v, t);
  await Promise.race([shown, sleep(50)]);
}
const copyChunk = (chunk) => { const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); return d; };

async function encodeAudio(dur, check) {
  const mix = await renderMix(dur);
  const base = { sampleRate: SR, numberOfChannels: 2 };
  let cfg = { ...base, codec: 'mp4a.40.2', bitrate: 192000 };
  if (!(await AudioEncoder.isConfigSupported(cfg)).supported) cfg = { ...base, codec: 'opus', bitrate: 160000 };
  const opus = cfg.codec === 'opus';
  const track = { type: 'audio', codec: opus ? 'opus' : 'aac', scale: SR, rate: SR, bitrate: cfg.bitrate, preskip: 312, desc: u8(0x11, 0x90), samples: [] };
  let failed = null;
  const enc = new AudioEncoder({
    output: (chunk, meta) => {
      const d = meta && meta.decoderConfig && meta.decoderConfig.description;
      if (d) {
        const b = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
        if (!opus && b.length >= 2 && b.length < 100) track.desc = b;
        if (opus && b.length >= 12) track.preskip = b[10] | (b[11] << 8);
      }
      track.samples.push({ data: copyChunk(chunk), dur: opus ? Math.round(((chunk.duration || 20000) * SR) / 1e6) : 1024 });
    },
    error: (e) => { failed = e; }
  });
  enc.configure(cfg);
  const L = mix.getChannelData(0), R = mix.getChannelData(1), step = 4800;
  for (let i = 0; i < mix.length; i += step) {
    check();
    const n = Math.min(step, mix.length - i), data = new Float32Array(n * 2);
    data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / SR) * 1e6), data });
    enc.encode(ad); ad.close();
    while (enc.encodeQueueSize > 20) await sleep(4);
    if (failed) throw failed;
  }
  await enc.flush(); enc.close();
  if (failed) throw failed;
  return track;
}

const Exporter = {
  running: false, encoding: false, stop: false,
  async run({ res, fps, quality }, progress) {
    Player.pause();
    this.running = true; this.stop = false;
    let lock = null;
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
    const check = () => { if (this.stop) throw new Error('cancelled'); };
    try {
      const dur = projectDuration();
      const [w, h0] = exportSize(res), bitrate = exportBitrate(w, h0, fps, quality);
      const hasSound = P.clips.some(audible);
      const cfg = window.VideoEncoder ? await pickVideoConfig(w, h0, fps, bitrate) : null;
      if (!cfg || (hasSound && !window.AudioEncoder)) {
        if (!window.MediaRecorder) throw new Error('This browser cannot export video. Update iOS, then open this page in Safari.');
        if (!cfg && window.VideoEncoder && res > 1080) throw new Error('This phone cannot encode that size. Choose 1080p.');
        return await this.record(w, h0, fps, bitrate, progress, check);
      }
      this.encoding = true;
      const video = await this.encodeVideo(cfg, dur, fps, progress, check);
      const tracks = [video];
      if (hasSound) { progress(0.94, 'Mixing sound'); tracks.push(await encodeAudio(video.samples.length / fps, check)); }
      progress(0.99, 'Writing file');
      return { blob: muxMP4(tracks), ext: 'mp4', w, h: h0 };
    } finally {
      this.running = false; this.encoding = false; Player.dirty = true;
      if (lock) lock.release().catch(() => {});
    }
  },
  async encodeVideo(cfg, dur, fps, progress, check) {
    const canvas = document.createElement('canvas'), r = new Renderer(canvas);
    r.size(cfg.width, cfg.height);
    const total = Math.max(1, Math.round(dur * fps)), tick = 90000 / fps;
    const track = { type: 'video', scale: 90000, w: cfg.width, h: cfg.height, desc: null, samples: [] };
    let failed = null;
    const enc = new VideoEncoder({
      output: (chunk, meta) => {
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !track.desc) track.desc = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0));
        track.samples.push({ data: copyChunk(chunk), key: chunk.type === 'key', dur: tick, pts: Math.round((chunk.timestamp * fps) / 1e6) * tick });
      },
      error: (e) => { failed = e; }
    });
    enc.configure(cfg);
    const els = new Map();
    const source = (c) => {
      const a = assetOf(c);
      if (a && a.kind === 'video') { const v = els.get(c.id); return v ? { key: 'vid:' + v._id, el: v, dynamic: true, w: v.videoWidth, h: v.videoHeight } : null; }
      return previewSource(c);
    };
    try {
      for (let i = 0; i < total; i++) {
        check();
        if (failed) throw failed;
        const t = i / fps, used = new Set();
        els.clear();
        for (const c of Pool.videoClipsAt(t)) {
          const it = Pool.acquire(c, used);
          if (!it) continue;
          await waitMeta(it.v);
          await exactSeek(it.v, clamp(srcTime(c, t - c.start) + 0.001, 0, Math.max(0, assetOf(c).duration - 0.01)));
          if (it.v.readyState < 2) await sleep(150);
          els.set(c.id, it.v);
        }
        r.render(t, source);
        const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        enc.encode(frame, { keyFrame: i % (fps * 2) === 0 });
        frame.close();
        while (enc.encodeQueueSize > 4 && !failed) await sleep(4);
        if (i % 6 === 0) { progress((i / total) * 0.93, `Rendering frame ${i + 1} of ${total}`); await sleep(0); }
      }
      await enc.flush();
      if (failed) throw failed;
      if (!track.desc) throw new Error('The video encoder did not return its setup data');
      return track;
    } finally {
      if (enc.state !== 'closed') enc.close();
      const lose = r.gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
    }
  },
  /* older iOS: record while it plays */
  async record(w, h0, fps, bitrate, progress, check) {
    const mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    const ctx = AudioEngine.ensure();
    await Promise.race([ctx.resume().catch(() => {}), sleep(300)]);
    const dest = ctx.createMediaStreamDestination();
    AudioEngine.tap = dest;
    Player.r.size(w, h0); Player.t = 0;
    const stream = Player.r.canvas.captureStream(fps);
    for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    try {
      rec.start(500);
      await Player.play();
      while (Player.playing) { check(); progress(Player.t / projectDuration(), 'Recording in real time'); await sleep(150); }
    } finally {
      if (rec.state !== 'inactive') rec.stop();
      await done;
      Player.pause(); AudioEngine.tap = null; Player.resize();
    }
    return { blob: new Blob(parts, { type: mime.split(';')[0] }), ext: mime.includes('mp4') ? 'mp4' : 'webm', w, h: h0 };
  }
};

