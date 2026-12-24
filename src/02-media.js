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
/* whole-file decode for normal files; big or stubborn videos go through the AAC extractor */
async function decodeAudio(blob) {
  if (blob.size < 220 * 1024 * 1024) {
    try { return await decodeBytes(await blob.arrayBuffer()); } catch (e) { /* try the extractor */ }
  }
  try {
    const x = await mp4AudioToADTS(blob);
    if (!x) return null;
    const buf = await decodeBytes(await x.adts.arrayBuffer());
    const cut = Math.round(x.prime * buf.sampleRate);
    if (!cut || cut >= buf.length) return buf;
    const out = new AudioBuffer({ numberOfChannels: buf.numberOfChannels, length: buf.length - cut, sampleRate: buf.sampleRate });
    for (let ch = 0; ch < buf.numberOfChannels; ch++) out.getChannelData(ch).set(buf.getChannelData(ch).subarray(cut));
    return out;
  } catch (e) { return null; }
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
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    rt.img = c; meta.width = c.width; meta.height = c.height;
    rt.thumbs = [{ t: 0, src: thumbCanvas(c, c.width, c.height) }];
  } else {
    if (meta.kind === 'video' && !meta.duration) {
      const v = makeVideo(rt.url); await waitMeta(v);
      if (!isFinite(v.duration)) { await new Promise((r) => { v.ondurationchange = () => isFinite(v.duration) && r(); v.currentTime = 1e7; setTimeout(r, 3000); }); }
      meta.duration = isFinite(v.duration) ? v.duration : 10; meta.width = v.videoWidth; meta.height = v.videoHeight;
      v.removeAttribute('src'); v.load();
      if (!meta.width) throw new Error('no picture found in this video');
    }
    rt.audio = await decodeAudio(blob);
    if (rt.audio) { rt.peaks = peaksOf(rt.audio); if (meta.kind === 'audio') meta.duration = rt.audio.duration; }
    else if (meta.kind === 'audio') throw new Error('this audio format can’t be decoded here');
    meta.hasAudio = !!rt.audio;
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

function demoBeat(bpm = 120, bars = 8) {
  const beat = 60 / bpm, dur = beat * 4 * bars, r = rng(23), hp = svf(), cl = svf();
  const notes = [55, 55, 65.4, 49];
  let kph = 0, bph = 0;
  return synth(dur, (t) => {
    const b = t / beat, i = Math.floor(b), u = (b - i) * beat, bar = Math.floor(i / 4);
    if (u < 1 / SR) kph = 0;
    kph += TAU * (45 + 110 * Math.exp(-u * 30)) / SR;
    const drop = bar >= 2;
    const kick = Math.sin(kph) * Math.exp(-u * 11) * (i % 4 === 0 ? 0.95 : 0.8);
    const n = r() * 2 - 1;
    const clap = i % 2 === 1 ? cl(n, 1800, 0.6).band * Math.exp(-u * 18) * 0.7 : 0;
    const hu = (t % (beat / 2));
    const hat = hp(n, 7000, 0.8).high * Math.exp(-hu * 60) * (drop ? 0.16 : 0.08);
    bph += TAU * notes[bar % 4] / SR;
    const bass = Math.tanh(3 * Math.sin(bph)) * (drop ? 0.22 : 0.12) * Math.min(1, u * 8);
    const stab = drop && i % 4 === 2 ? (Math.sin(TAU * 440 * t) + Math.sin(TAU * 523 * t) + Math.sin(TAU * 659 * t)) * 0.05 * Math.exp(-u * 8) : 0;
    const base = kick + clap + bass;
    return [(base + hat * 0.8 + stab) * 0.8, (base + hat * 1.2 + stab) * 0.8];
  });
}

/* ---------- demo pictures ---------- */
function demoScene(i) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rng(100 + i);
  const grad = (stops) => { const l = g.createLinearGradient(0, 0, 0, H); stops.forEach((s, k) => l.addColorStop(k / (stops.length - 1), s)); g.fillStyle = l; g.fillRect(0, 0, W, H); };
  const hill = (y, amp, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 60) g.lineTo(x, y + Math.sin(x / 170 + y) * amp + r() * amp * 0.6); g.lineTo(W, H); g.fill(); };
  if (i === 0) { grad(['#2b1055', '#d1495b', '#ffb347']); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(W / 2, 1020, 230, 0, TAU); g.fill(); hill(1250, 70, '#5b2a5e'); hill(1450, 90, '#2d1440'); hill(1700, 60, '#14081f'); }
  if (i === 1) { grad(['#050b2e', '#16265c', '#44337a']); for (let x = 0; x < W; x += 130) { const bh = 500 + r() * 900; g.fillStyle = '#080c1c'; g.fillRect(x + 6, H - bh, 118, bh); for (let y = H - bh + 30; y < H - 40; y += 56) for (let k = 0; k < 3; k++) if (r() > 0.55) { g.fillStyle = r() > 0.7 ? '#5ef2ff' : '#ffd36b'; g.fillRect(x + 24 + k * 32, y, 16, 26); } } }
  if (i === 2) { grad(['#aee2ff', '#3b9ad9', '#06345c']); for (let k = 0; k < 14; k++) { g.strokeStyle = `rgba(255,255,255,${0.12 + k * 0.035})`; g.lineWidth = 4 + k; g.beginPath(); for (let x = 0; x <= W; x += 20) { const y = 850 + k * 80 + Math.sin(x / (60 + k * 9) + k) * (10 + k * 3); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
  if (i === 3) { grad(['#12002f', '#5a0a6b', '#ff2e88', '#12002f']); g.strokeStyle = '#41f0ff'; g.lineWidth = 4; for (let k = -12; k <= 12; k++) { g.beginPath(); g.moveTo(W / 2 + k * 30, 1300); g.lineTo(W / 2 + k * 260, H); g.stroke(); } for (let y = 1300, s = 14; y < H; y += s, s *= 1.28) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } const s = g.createLinearGradient(0, 600, 0, 1200); s.addColorStop(0, '#ffe66d'); s.addColorStop(1, '#ff3d7f'); g.fillStyle = s; g.beginPath(); g.arc(W / 2, 950, 320, 0, TAU); g.fill(); }
  if (i === 4) { grad(['#d9f2e6', '#7fb9a2', '#1d4d3f']); for (let row = 0; row < 4; row++) { g.fillStyle = ['#5d9b84', '#3f7a66', '#245747', '#0f332a'][row]; for (let k = 0; k < 11; k++) { const x = k * 115 + r() * 70 - 40, y = 1100 + row * 230 + r() * 60, s = 130 + row * 35; g.beginPath(); g.moveTo(x, y - s * 2.200); g.lineTo(x + s * 0.7, y + 60); g.lineTo(x - s * 0.7, y + 60); g.fill(); } g.fillRect(0, 1140 + row * 230, W, H); } }
  if (i === 5) { grad(['#10131f', '#1f2a44']); for (let k = 0; k < 90; k++) { g.fillStyle = `hsla(${r() * 360},85%,62%,${0.2 + r() * 0.45})`; g.beginPath(); g.arc(r() * W, r() * H, 20 + r() * 150, 0, TAU); g.fill(); } }
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
}

async function buildDemo() {
  P = newProject('Demo montage', '9:16'); P.demo = true;
  const names = ['Sunset', 'City', 'Ocean', 'Retro', 'Forest', 'Lights'];
  const imgs = [];
  for (let i = 0; i < 6; i++) imgs.push(await addAsset(await demoScene(i), names[i] + '.jpg', 'image'));
  const music = await addAsset(wavBlob(demoBeat()), 'Demo beat 120.wav', 'audio');
  const moves = [[1, 1.18], [1.2, 1], [1, 1.15], [1.15, 1.02], [1, 1.2], [1.2, 1]];
  const trans = [null, 'flash', 'whipLeft', 'zoomIn', 'glitch', 'spin', null, 'flash'];
  let t = 0;
  for (let k = 0; k < 8; k++) {
    const dur = 2, m = moves[k % 6];
    const c = makeClip({ assetId: imgs[k % 6].id, start: t, dur });
    c.kf.scale = [{ t: 0, v: m[0], e: 'easeOut' }, { t: dur, v: m[1], e: 'linear' }];
    if (trans[k]) c.trIn = { type: trans[k], d: 0.4 };
    if (k >= 4) c.fx.push(makeFx('punch'));
    if (k === 4 || k === 5) c.fx.push(makeFx('rgb'));
    P.clips.push(c); t += dur;
  }
  P.clips.push(makeClip({ trackId: 'a1', assetId: music.id, start: 0, dur: Math.min(16, music.duration), fadeOut: 0.8 }));
  for (let x = 0; x < 16; x += 0.5) P.markers.push({ t: x, kind: 'beat' });
  P.clips.push(makeClip({ type: 'text', trackId: 'v2', start: 0.2, dur: 3.6, animIn: 'letters', animOut: 'zoomOut', text: textPreset('impact', 'DROP THE\nBEAT') }));
  P.clips.push(makeClip({ type: 'text', trackId: 'v2', start: 8, dur: 3, animIn: 'pop', animOut: 'fade', y: 0.28, text: textPreset('youtube', 'NEXT LEVEL') }));
  const adj = makeClip({ type: 'adjust', trackId: 'v3', start: 0, dur: 16 });
  const look = makeFx('look'); look.p.amount = 0.45; const vig = makeFx('vignette');
  adj.fx.push(look, vig); P.clips.push(adj);
}

