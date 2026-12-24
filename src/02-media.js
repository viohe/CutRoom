/* ---------- runtime media ---------- */
const MEDIA = new Map(); // assetId -> {blob,url,img,audio,peaks,thumbs}
const SR = 48000;

function makeVideo(url) {
  const v = document.createElement('video');
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto';
  v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('webkit-playsinline', '');
  v.src = url; v.load();
  return v;
}
function waitMeta(v) {
  return new Promise((res, rej) => {
    if (v.readyState >= 1) return res(v);
    const to = setTimeout(() => rej(new Error('timed out reading this file')), 20000);
    v.addEventListener('loadedmetadata', () => { clearTimeout(to); res(v); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(to); rej(new Error('this video format can’t be opened here')); }, { once: true });
  });
}
function seekTo(v, t, wait = 2500) {
  return new Promise((res) => {
    const max = isFinite(v.duration) ? Math.max(0, v.duration - 0.001) : t;
    const target = clamp(t, 0, max);
    if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - target) < 0.0005) return res();
    let done = false;
    const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); clearTimeout(to); res(); };
    const to = setTimeout(fin, wait);
    v.addEventListener('seeked', fin);
    v.currentTime = target;
  });
}
async function primeVideo(v) { try { await Promise.race([v.play(), sleep(600)]); } catch (e) { /* autoplay refused: seeking still works */ } if (!v._wanted) v.pause(); }

async function decodeBytes(data) {
  const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, 1, SR);
  return new Promise((res, rej) => { const p = ctx.decodeAudioData(data, res, rej); if (p && p.catch) p.catch(rej); });
}
/* Short files are decoded whole. Long or very large MP4/MOV files are only indexed here;
   the parts in use are decoded on demand (see Segments). */
async function openAudio(blob) {
  let x = null;
  try { x = await mp4AudioIndex(blob); } catch (e) { /* not an MP4, or an unusual one */ }
  if (x && (x.duration > LAZY_SECONDS || blob.size > 220e6)) {
    try {
      /* peaks a minute at a time, so memory stays flat whatever the length */
      const peaks = new Float32Array(Math.ceil(x.duration * 50) + 1);
      for (let t = 0; t < x.duration; t += 60) {
        const part = peaksOf(await decodeRange(blob, x, t, Math.min(x.duration, t + 60)));
        peaks.set(part.subarray(0, peaks.length - t * 50), t * 50);
      }
      return { lazy: x, peaks };
    } catch (e) { console.warn('segmented decode failed', e); }
  }
  if (blob.size < 220e6 || !x) {
    try { const audio = await decodeBytes(await blob.arrayBuffer()); return { audio, peaks: peaksOf(audio) }; } catch (e) { /* try the extractor */ }
  }
  if (!x) return null;
  try { const audio = await decodeRange(blob, x, 0, x.duration); return { audio, peaks: peaksOf(audio) }; } catch (e) { return null; }
}
function peaksOf(buf, per = 50) {
  const d = buf.getChannelData(0), step = Math.max(1, Math.floor(buf.sampleRate / per));
  const out = new Float32Array(Math.ceil(d.length / step));
  for (let i = 0; i < out.length; i++) {
    let m = 0;
    for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 4) { const a = Math.abs(d[j]); if (a > m) m = a; }
    out[i] = m;
  }
  return out;
}
function thumbCanvas(src, w, h0) {
  const th = 80, tw = Math.max(20, Math.round((th * w) / h0));
  const c = document.createElement('canvas'); c.width = tw; c.height = th;
  c.getContext('2d').drawImage(src, 0, 0, tw, th);
  return c.toDataURL('image/jpeg', 0.6);
}
async function videoThumbs(rt, meta) {
  const v = makeVideo(rt.url);
  try {
    await waitMeta(v); await primeVideo(v);
    const n = clamp(Math.ceil(meta.duration / 1.5), 3, 24);
    for (let i = 0; i < n; i++) {
      const t = (meta.duration * (i + 0.5)) / n;
      await seekTo(v, t);
      rt.thumbs.push({ t, src: thumbCanvas(v, meta.width, meta.height) });
    }
  } catch (e) { /* thumbnails are cosmetic */ }
  v.removeAttribute('src'); v.load();
  UI.refreshTimeline();
}

/* Build runtime data for one asset. `meta` is the persisted record. */
async function loadRuntime(meta, blob) {
  const rt = { blob, url: URL.createObjectURL(blob), img: null, audio: null, peaks: null, thumbs: [] };
  if (meta.kind === 'image') {
    const im = new Image(); im.src = rt.url; await im.decode();
    const k = Math.min(1, 2160 / Math.max(im.naturalWidth, im.naturalHeight));
    let pic = im;
    if (k < 1) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      const small = await new Promise((r) => c.toBlob(r, /png|gif|webp/.test(blob.type) ? 'image/png' : 'image/jpeg', 0.93));
      c.width = c.height = 0;
      URL.revokeObjectURL(rt.url); rt.url = URL.createObjectURL(small);
      pic = new Image(); pic.src = rt.url; await pic.decode();
    }
    rt.img = pic; meta.width = pic.naturalWidth; meta.height = pic.naturalHeight;
    rt.thumbs = [{ t: 0, src: thumbCanvas(pic, meta.width, meta.height) }];
  } else {
    if (meta.kind === 'video' && !meta.duration) {
      const v = makeVideo(rt.url); await waitMeta(v);
      if (!isFinite(v.duration)) { await new Promise((r) => { v.ondurationchange = () => isFinite(v.duration) && r(); v.currentTime = 1e7; setTimeout(r, 3000); }); }
      meta.duration = isFinite(v.duration) ? v.duration : 10; meta.width = v.videoWidth; meta.height = v.videoHeight;
      v.removeAttribute('src'); v.load();
      if (!meta.width) throw new Error('no picture found in this video');
    }
    const found = await openAudio(blob);
    if (found) { Object.assign(rt, found); if (meta.kind === 'audio') meta.duration = rt.lazy ? rt.lazy.duration : rt.audio.duration; }
    else if (meta.kind === 'audio') throw new Error('this audio format can’t be decoded here');
    meta.hasAudio = !!found;
  }
  MEDIA.set(meta.id, rt);
  if (meta.kind === 'video') queueThumbs(rt, meta);
  return rt;
}
/* one video decoder at a time for thumbnails, however many files were just added */
let thumbChain = Promise.resolve();
function queueThumbs(rt, meta) { thumbChain = thumbChain.then(() => (MEDIA.get(meta.id) === rt ? videoThumbs(rt, meta) : null)).catch(() => {}); }
async function addAsset(blob, name, kind) {
  const meta = { id: uid('m'), name, kind, duration: 0, width: 0, height: 0, hasAudio: false };
  await loadRuntime(meta, blob);
  P.assets[meta.id] = meta;
  await keepMedia(meta, blob);
  if (meta.kind === 'video' && !meta.hasAudio && await hasSoundTrack(blob)) UI.toast(`The sound in “${name}” can’t be read on this phone, so that clip will be silent.`);
  return meta;
}
/* store the file itself; a failure is remembered on the asset and shown, never ignored */
async function keepMedia(meta, blob) {
  if (Saver.off) { meta.unsaved = true; return false; }
  try {
    try { await Store.put('blobs', meta.id, blob); }
    catch (e) {
      /* some iOS versions can't store a File straight from the picker: copy it first */
      if (!/Unknown|DataClone/.test(e.name) || blob.size > 300e6) throw e;
      await Store.put('blobs', meta.id, new Blob([await blob.arrayBuffer()], { type: blob.type }));
    }
    delete meta.unsaved;
    return true;
  } catch (e) {
    meta.unsaved = true;
    Saver.media = `${e.name === 'QuotaExceededError' ? 'Not enough space to keep' : 'Couldn’t store'} “${meta.name}”. It works now but will be missing after you close Cutroom.`;
    UI.saveState();
    return false;
  }
}
async function hasSoundTrack(blob) {
  try {
    let off = 0;
    while (off + 8 <= blob.size) {
      const hd = new DataView(await blob.slice(off, off + 16).arrayBuffer());
      let size = hd.getUint32(0);
      if (size === 1) size = Number(hd.getBigUint64(8)); else if (size === 0) size = blob.size - off;
      if (hd.getUint32(4) === 0x6d6f6f76) return new TextDecoder('latin1').decode(await blob.slice(off, off + size).arrayBuffer()).includes('soun');
      if (size < 8) break;
      off += size;
    }
  } catch (e) { /* not an MP4 or MOV file */ }
  return false;
}
function kindOfFile(f) {
  const t = f.type || '', n = f.name.toLowerCase();
  if (t.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic)$/.test(n)) return 'image';
  if (t.startsWith('audio/') || /\.(mp3|m4a|wav|aac|flac|ogg)$/.test(n)) return 'audio';
  return 'video';
}

/* ---------- synthesized sound (no licensing to worry about) ---------- */
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function synth(dur, fn) {
  const n = Math.floor(dur * SR), L = new Float32Array(n), R = new Float32Array(n);
  for (let i = 0; i < n; i++) { const [l, r] = fn(i / SR, i); L[i] = clamp(l, -1, 1); R[i] = clamp(r === undefined ? l : r, -1, 1); }
  return [L, R];
}
function svf() { let low = 0, band = 0; return (x, fc, q) => { const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR); low += f * band; const high = x - low - q * band; band += f * high; return { low, band, high }; }; }
function wavBlob(chs) {
  const n = chs[0].length, c = chs.length, buf = new ArrayBuffer(44 + n * c * 2), d = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); d.setUint32(4, 36 + n * c * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, c, true); d.setUint32(24, SR, true);
  d.setUint32(28, SR * c * 2, true); d.setUint16(32, c * 2, true); d.setUint16(34, 16, true); str(36, 'data'); d.setUint32(40, n * c * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { d.setInt16(o, clamp(chs[k][i], -1, 1) * 32767, true); o += 2; }
  return new Blob([buf], { type: 'audio/wav' });
}
const TAU = Math.PI * 2;
const SFX = {
  whoosh: ['Whoosh', 'For swipes and whip pans', () => { const r = rng(3), f = svf(); return synth(0.8, (t) => { const k = t / 0.8, e = Math.sin(Math.PI * k) ** 2; const v = f(r() * 2 - 1, 250 + 3500 * e, 0.5).band * e * 0.9; return [v * (1 - k * 0.7), v * (0.3 + k * 0.7)]; }); }],
  impact: ['Impact boom', 'Land it on the drop', () => { const r = rng(5); let ph = 0, lp = 0; return synth(1.6, (t) => { ph += TAU * (38 + 90 * Math.exp(-t * 14)) / SR; lp += 0.12 * (r() * 2 - 1 - lp); return [Math.tanh(1.8 * (Math.sin(ph) * Math.exp(-t * 2.6) + lp * Math.exp(-t * 9) * 1.5))]; }); }],
  riser: ['Riser', 'Build up before a drop', () => { const r = rng(7), f = svf(); let ph = 0; return synth(2, (t) => { const k = t / 2; ph += TAU * (120 * Math.pow(8, k)) / SR; const v = (f(r() * 2 - 1, 300 + 5000 * k * k, 0.35).band * 0.8 + Math.sin(ph) * 0.25) * k * k * Math.min(1, (2 - t) * 60); return [v]; }); }],
  drop: ['Bass drop', 'Deep falling sub', () => { let ph = 0; return synth(1.5, (t) => { ph += TAU * (32 + 140 * Math.exp(-t * 2.6)) / SR; return [Math.tanh(2 * Math.sin(ph)) * Math.min(1, t * 100) * Math.exp(-t * 1.2) * 0.9]; }); }],
  glitch: ['Glitch', 'Digital stutter', () => { const r = rng(11); let hold = 0, f = 400, on = 1, ph = 0; return synth(0.6, (t, i) => { if (i % 1700 === 0) { f = 100 + r() * 3000; on = r() > 0.3 ? 1 : 0; } if (i % 9 === 0) hold = r() * 2 - 1; ph += f / SR; return [((ph % 1 > 0.5 ? 0.35 : -0.35) + hold * 0.2) * on]; }); }],
  shutter: ['Camera shutter', 'Freeze frames', () => { const r = rng(13); return synth(0.25, (t) => [(r() * 2 - 1) * (Math.exp(-t * 90) + (t > 0.09 ? Math.exp(-(t - 0.09) * 70) : 0)) * 0.8]); }],
  pop: ['Pop', 'Text appearing', () => { let ph = 0; return synth(0.15, (t) => { ph += TAU * (300 + 6000 * t) / SR; return [Math.sin(ph) * Math.exp(-t * 30) * 0.8]; }); }],
  click: ['Click', 'UI and typing', () => { const r = rng(17); return synth(0.06, (t) => [(r() * 2 - 1) * Math.exp(-t * 300) * 0.7]); }],
  ding: ['Ding', 'Correct answer, points', () => synth(1.2, (t) => [(Math.sin(TAU * 1318 * t) * 0.5 + Math.sin(TAU * 2637 * t) * 0.25 + Math.sin(TAU * 3951 * t) * 0.1) * Math.exp(-t * 4) * 0.8])],
  scratch: ['Record scratch', 'Hard stop, comedy', () => { const r = rng(19), f = svf(); return synth(0.55, (t) => { const w = Math.sin(t * 34) * Math.exp(-t * 2); return [f(r() * 2 - 1, 400 + 2200 * Math.abs(w), 0.15).band * Math.abs(w) * 0.9]; }); }],
  tapestop: ['Tape stop', 'Slow to a halt', () => { let ph = 0; return synth(1.1, (t) => { const k = Math.max(0, 1 - t / 1.1); ph += TAU * 220 * k * k / SR; return [(Math.sin(ph) + 0.5 * Math.sin(ph * 2) + 0.3 * Math.sin(ph * 3)) * 0.4 * Math.min(1, k * 3)]; }); }],
  heart: ['Heartbeat', 'Tension', () => synth(2, (t) => { const u = t % 1; const b = (x) => (x >= 0 ? Math.sin(TAU * 55 * x) * Math.exp(-x * 18) : 0); return [(b(u) + b(u - 0.25) * 0.7) * 0.95]; })]
};
