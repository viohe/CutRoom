/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const uid = (p = 'i') => p + Math.random().toString(36).slice(2, 9);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
const fmtTime = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };

function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'selected') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}

const ICONS = {
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  play: 'M7 5v14l12-7z', pause: 'M7 5h3v14H7zM14 5h3v14h-3z', start: 'M6 5v14M19 5l-10 7 10 7z',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', back: 'M15 5l-7 7 7 7',
  media: 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01',
  music: 'M9 18V5l10-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  sfx: 'M3 12h2M7 8v8M11 4v16M15 7v10M19 10v4', text: 'M5 6h14M12 6v13M9 19h6',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', wand: 'M15 3l1.5 3.5L20 8l-3.5 1.5L15 13l-1.5-3.5L10 8l3.500-1.500zM4 20l8-8',
  beat: 'M3 12h3l2-7 4 14 3-10 2 3h4', mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  split: 'M12 3v18M7 8l-4 4 4 4M17 8l4 4-4 4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', speed: 'M4 18a9 9 0 1 1 16 0M12 14l4-5',
  fx: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.500 2.500M15.500 15.500L18 18M18 6l-2.500 2.500M8.500 15.500L6 18',
  color: 'M12 3a9 9 0 1 0 0 18c2 0 1-2.500 1.500-3.500S16 17 18 16s3-2 3-4a9 9 0 0 0-9-9zM7.500 11h.01M10.500 7.500h.01M15 8h.01',
  trans: 'M4 5h6v14H4zM14 5h6v14h-6zM8 12h8', anim: 'M3 19c5 0 4-14 9-14s4 14 9 14',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  volume: 'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6M19 7a7 7 0 0 1 0 10',
  reverse: 'M11 6l-7 6 7 6zM20 6l-7 6 7 6z', freeze: 'M12 3v18M4 7.500l16 9M20 7.500l-16 9',
  marker: 'M6 21V4h12l-3 4 3 4H6', diamond: 'M12 4l8 8-8 8-8-8z', left: 'M14 7l-5 5 5 5', right: 'M10 7l5 5-5 5',
  pip: 'M3 5h18v14H3zM12 11h7v6h-7z', edit: 'M4 20h4L19 9l-4-4L4 16z', flip: 'M12 3v18M8 7l-5 5 5 5zM16 7l5 5-5 5z',
  timing: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  audio: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H4zM17 14h3v6h-3z',
  cut: 'M9 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8.600 8.600L20 19M8.600 15.400L20 5',
  spark: 'M12 3l2 6.500L20.500 12 14 14.500 12 21l-2-6.500L3.500 12 10 9.500zM19 3v3M17.500 4.500h3',
  folder: 'M3 6h6l2 2.500h10V19H3z', user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21a8 8 0 0 1 16 0', menu: 'M4 9h16M4 15h10',
  search: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.500 15.500L20 20', send: 'M12 19V5M6 11l6-6 6 6', stop: 'M7 7h10v10H7z',
  chat: 'M12 4a8 8 0 1 1-4.200 14.800L4 20l1.200-3.800A8 8 0 0 1 12 4zM12 9v6M9 12h6', close: 'M6 6l12 12M18 6L6 18', more: 'M6 12h.01M12 12h.01M18 12h.01',
  unmark: 'M6 21V4h12l-3 4 3 4H6M14 16l5 5M19 16l-5 5', link: 'M8 7l-5 5 5 5M16 7l5 5-5 5M3 12h18', slip: 'M4 6h16v12H4zM9 9l-3 3 3 3M15 9l3 3-3 3',
  learn: 'M12 4L2 9l10 5 10-5zM6 11.500V17c3 2.500 9 2.500 12 0v-5.500M22 9v6', check: 'M5 12.500l4.500 4.500L19 7.500', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', out: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  layout: 'M4 4h16v16H4zM4 10h16M10 10v10', share: 'M12 15V3M8 7l4-4 4 4M8 11H5v10h14V11h-3', open: 'M9 5H5v14h14v-4M13 5h6v6M19 5l-8 8', add: 'M4 4h16v16H4zM12 8v8M8 12h8',
  shape: 'M3 3h9v9H3zM21 15.500a5.500 5.500 0 1 1-11 0 5.500 5.500 0 0 1 11 0z', camera: 'M3 7h11v10H3zM14 11l7-4v10l-7-4', eye: 'M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', eyeoff: 'M4 4l16 16M9.500 5.900A10 10 0 0 1 12 5.500c6 0 10 6.500 10 6.500a17 17 0 0 1-3 3.600M6 7.500A17 17 0 0 0 2 12s4 6.500 10 6.500c1.500 0 2.800-.400 4-1',
  solo: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.500-2', end: 'M18 5v14M5 5l10 7-10 7z',
  alL: 'M4 3v18M8 6h12v4H8zM8 14h7v4H8z', alC: 'M12 3v18M5 6h14v4H5zM8 14h8v4H8z', alR: 'M20 3v18M4 6h12v4H4zM9 14h7v4H9z', alT: 'M3 4h18M6 8h4v12H6zM14 8h4v7h-4z', alM: 'M3 12h18M6 5h4v14H6zM14 8h4v8h-4z', alB: 'M3 20h18M6 4h4v12H6zM14 9h4v7h-4z',
  graph: 'M4 20V4M4 20h16M5 17c6 0 5-10 14-11', mask: 'M4 4h16v16H4zM17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z', swap: 'M4 8h13l-4-4M20 16H7l4 4', brush: 'M14 4l6 6-8 8-6-6zM6 12l-3 9 9-3', pick: 'M4 4h6M4 4v6M20 4h-6M20 4v6M4 20h6M4 20v-6M20 20h-6M20 20v-6M9 12l2 2 4-4', view: 'M3 5h18v12H3zM8 21h8M12 17v4',
  align: 'M12 3v18M5 6h14v4H5zM8 14h8v4H8z', down: 'M6 9l6 6 6-6', heart: 'M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z', repost: 'M4 12V9a3 3 0 0 1 3-3h11M15 3l3 3-3 3M20 12v3a3 3 0 0 1-3 3H6M9 21l-3-3 3-3', bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', save: 'M6 4h12v17l-6-4.500L6 21z', group: 'M12 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM2 20a7 7 0 0 1 14 0M15 5.500a3 3 0 0 1 0 5M18 14a7 7 0 0 1 4 6', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 4M15.500 9.500h.01', star: 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.800z', gear: 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100', flag: 'M6 21V4h12l-3 4 3 4H6', block: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM5.700 5.700l12.600 12.600', trophy: 'M7 4h10v5a5 5 0 0 1-10 0zM7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8M9.500 18h5', compass: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM15.500 8.500l-2 5-5 2 2-5z', inbox: 'M4 5h16v11h-5l-3 3.500L9 16H4z',
  flame: 'M12 3c.500 4 5.500 5.500 5.500 11a5.500 5.500 0 0 1-11 0c0-2 1-3.500 2-4.500.300 1.500 1 2 1.700 2C10 8.500 10 5.500 12 3z', rocket: 'M12 3c3.500 2 5 5.500 4.500 10l-2 2h-5l-2-2C7 8.500 8.500 5 12 3zM12 8.500h.01M7.500 12.500L5 15.500l1 3 3-2M16.500 12.500l2.500 3-1 3-3-2M12 17.500V21',
  talk: 'M12 4a8 8 0 1 1-4.200 14.800L4 20l1.200-3.800A8 8 0 0 1 12 4z', team: 'M14.500 12a5.750 5.750 0 1 1-11.500 0 5.750 5.750 0 0 1 11.500 0zM21 12a5.750 5.750 0 1 1-11.500 0 5.750 5.750 0 0 1 11.500 0z', chain: 'M10 13.500a4.200 4.200 0 0 0 6 .400l3-3a4.200 4.200 0 0 0-6-6l-1.400 1.400M14 10.500a4.200 4.200 0 0 0-6-.400l-3 3a4.200 4.200 0 0 0 6 6l1.400-1.400',
  crown: 'M3.500 8l4.500 3.500L12 5l4 6.500L20.500 8 19 18H5z', infinity: 'M12 12c-2-2.700-3.700-4.200-5.800-4.200a4.200 4.200 0 0 0 0 8.400c2.100 0 3.800-1.500 5.800-4.200zM12 12c2 2.700 3.700 4.200 5.800 4.200a4.200 4.200 0 0 0 0-8.400c-2.100 0-3.800 1.500-5.800 4.200z',
  help: 'M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.400-1 .900-1 1.700M12 17h.01'
};
function icon(name, filled) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  if (filled) s.setAttribute('class', 'fill');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', ICONS[name] || ''); s.append(p); return s;
}

/* ---------- easing ---------- */
const EASES = { linear: [0, 0, 1, 1], easeIn: [0.55, 0, 1, 0.45], easeOut: [0, 0.55, 0.45, 1], easeInOut: [0.65, 0, 0.35, 1], over: [0.3, 1.3, 0.55, 1], snap: [0.9, 0, 0.1, 1], slowmo: [0.1, 0.75, 0.9, 0.25] };
function bezierEase(x1, y1, x2, y2, x) {
  const f = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let lo = 0, hi = 1, t = x;
  for (let i = 0; i < 22; i++) { t = (lo + hi) / 2; if (f(x1, x2, t) < x) lo = t; else hi = t; }
  return f(y1, y2, t);
}
function ease(e, x) {
  if (e === 'hold') return 0;
  if (!e || e === 'linear') return x;
  const c = Array.isArray(e) ? e : EASES[e] || EASES.easeInOut;
  return bezierEase(c[0], c[1], c[2], c[3], x);
}

/* ---------- project model ---------- */
const ASPECTS = { '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:5': [1080, 1350] };
let P = null;

function newProject(name, aspect) {
  return {
    v: 1, id: uid('p'), updated: 0, stored: false, name: name || 'Edit ' + new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }), aspect: aspect || '9:16', fps: 30, ripple: true,
    tracks: [
      { id: 'v3', kind: 'video', name: 'V3' }, { id: 'v2', kind: 'video', name: 'V2' }, { id: 'v1', kind: 'video', name: 'V1', main: true },
      { id: 'a1', kind: 'audio', name: 'A1' }, { id: 'a2', kind: 'audio', name: 'A2' }
    ],
    clips: [], markers: [], assets: {}
  };
}
function makeClip(o) {
  return Object.assign({
    id: uid('c'), type: 'media', trackId: 'v1', assetId: null, start: 0, dur: 3, srcIn: 0, sp: [[0, 1]], reverse: false,
    x: 0, y: 0, scale: 1, rot: 0, opacity: 1, ax: 0, ay: 0, sx: 1, sy: 1, skew: 0, rx: 0, ry: 0, z: 0, fit: 'cover', flip: false, blend: 'normal', fx: [], kf: {}, trIn: null,
    animIn: 'none', animOut: 'none', animDur: 0.5, vol: 1, fadeIn: 0, fadeOut: 0, muted: false, pan: 0, afx: [], duck: 0, text: null
  }, o);
}
const trackOf = (c) => P.tracks.find((t) => t.id === c.trackId);
const mainTrack = () => P.tracks.find((t) => t.main);
const clipById = (id) => P.clips.find((c) => c.id === id);
const clipsOn = (tid) => P.clips.filter((c) => c.trackId === tid).sort((a, b) => a.start - b.start);
const clipEnd = (c) => c.start + c.dur;
const projectDuration = () => P.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
const assetOf = (c) => (c && c.assetId ? P.assets[c.assetId] : null);
const isVisual = (c) => trackOf(c) && trackOf(c).kind === 'video';

/* ---------- speed curves: piecewise linear [clip-local time, speed] ---------- */
function speedAt(c, t) {
  const p = c.sp;
  if (t <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (t <= p[i][0]) {
    const [t0, s0] = p[i - 1], [t1, s1] = p[i];
    return t1 === t0 ? s1 : lerp(s0, s1, (t - t0) / (t1 - t0));
  }
  return p[p.length - 1][1];
}
function integrate(c, a, b) {
  const cuts = [a];
  for (const p of c.sp) if (p[0] > a && p[0] < b) cuts.push(p[0]);
  cuts.push(b);
  let s = 0;
  /* the middle of a straight piece is its average, and this stays exact across a sudden jump */
  for (let i = 1; i < cuts.length; i++) s += speedAt(c, (cuts[i - 1] + cuts[i]) / 2) * (cuts[i] - cuts[i - 1]);
  return s;
}
const srcOffset = (c, t) => (t >= 0 ? integrate(c, 0, t) : -integrate(c, t, 0));
const srcLen = (c) => srcOffset(c, c.dur);
const srcTime = (c, t) => (c.reverse ? c.srcIn + srcLen(c) - srcOffset(c, t) : c.srcIn + srcOffset(c, t));
/* choppy, stop-motion movement: the clip only moves on `hold` times a second */
const heldTime = (c, lt) => (c.hold ? Math.floor(lt * c.hold + 1e-4) / c.hold : lt);
const hasSource = (c) => { const a = assetOf(c); return !!a && a.kind !== 'image'; };
function sourceFits(c) {
  if (!hasSource(c)) return true;
  return c.srcIn >= -0.002 && c.srcIn + srcLen(c) <= assetOf(c).duration + 0.03;
}

/* ---------- trimming and splitting (keyframes and curves shift, nothing is resampled) ---------- */
const shiftPts = (sp, d) => sp.map(([t, s]) => [t + d, s]);
const shiftKf = (kf, d) => Object.fromEntries(Object.entries(kf).map(([k, list]) => [k, list.map((f) => ({ ...f, t: f.t + d }))]));

function trimmedStart(c, delta) {
  const n = clone(c);
  n.start = c.start + delta; n.dur = c.dur - delta;
  n.sp = shiftPts(c.sp, -delta); n.kf = shiftKf(c.kf, -delta);
  if (!c.reverse) n.srcIn = c.srcIn + srcOffset(c, delta); // also keeps a title's markers in place
  return n;
}
function trimmedEnd(c, newDur) {
  const n = clone(c);
  n.dur = newDur;
  if (hasSource(c) && c.reverse) n.srcIn = c.srcIn + srcLen(c) - srcOffset(c, newDur);
  return n;
}
/* apply a trim of `edge` by `delta` seconds, clamped to the media and a minimum length */
function trimClip(orig, edge, delta) {
  const build = (d) => (edge === 'start' ? trimmedStart(orig, d) : trimmedEnd(orig, orig.dur + d));
  const ok = (n) => n.dur >= 0.1 && sourceFits(n);
  if (ok(build(delta))) return build(delta);
  let lo = 0, hi = delta;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (ok(build(m))) lo = m; else hi = m; }
  return build(lo);
}
function splitClip(c, at) {
  const local = at - c.start;
  if (local <= 0.05 || local >= c.dur - 0.05) return null;
  const right = trimmedStart(c, local);
  c.root = right.root = c.root || c.id; // both halves can still lead the layers that follow this one
  right.id = uid('c'); right.trIn = null; right.animIn = 'none'; right.fadeIn = 0;
  right.fx = right.fx.map((f) => ({ ...f }));
  const left = trimmedEnd(c, local);
  left.animOut = 'none'; left.fadeOut = 0;
  Object.assign(c, left);
  P.clips.push(right);
  return right;
}

/* ---------- keyframes ---------- */
/* A path names any number that can be animated: 'scale', 'fx.<id>.amount', 'mask.<id>.feather',
   'shape.w', 'text.size'. This finds the object it lives in. */
function propSlot(c, path) {
  const p = path.split('.');
  if (p[0] === 'fx') { const f = c.fx.find((x) => x.id === p[1]); return f ? [f.p, p[2]] : null; }
  if (p[0] === 'mask') { const m = (c.masks || []).find((x) => x.id === p[1]); return m ? [m, p[2]] : null; }
  if (p.length === 2) return c[p[0]] ? [c[p[0]], p[1]] : null;
  return [c, path];
}
function baseVal(c, path) { const s = propSlot(c, path), v = s && s[0][s[1]]; return v === undefined || v === null ? 0 : v; }
function setBase(c, path, v) { const s = propSlot(c, path); if (s) s[0][s[1]] = v; }
/* numbers, and outlines (lists of numbers) with the same count of points, move smoothly into each other */
const mixVal = (a, b, k) => (Array.isArray(a) ? (Array.isArray(b) && a.length === b.length ? a.map((x, i) => lerp(x, b[i], k)) : k < 1 ? a : b) : lerp(a, b, k));
function valAt(c, path, t) {
  const k = c.kf[path];
  if (!k || !k.length) return baseVal(c, path);
  if (t <= k[0].t) return k[0].v;
  for (let i = 1; i < k.length; i++) if (t < k[i].t) {
    const a = k[i - 1], b = k[i];
    return mixVal(a.v, b.v, ease(a.e, (t - a.t) / (b.t - a.t)));
  }
  return k[k.length - 1].v;
}
/* ---------- movement that repeats or wobbles by itself ---------- */
const hash1 = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
function noise1(x, seed) { const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10); return lerp(hash1(i + seed), hash1(i + 1 + seed), u) * 2 - 1; }
const LOOPS = { cycle: 'Repeat', pingpong: 'Back and forth', offset: 'Keep going' };
/* the value as it is drawn: keyframes, then what "Loop" and "Wiggle" add on top */
function liveAt(c, path, t) {
  const k = c.kf[path], how = c.loop && c.loop[path], w = c.wig && c.wig[path];
  let v;
  if (how && k && k.length > 1 && t > k[k.length - 1].t) {
    const a = k[0].t, T = Math.max(0.01, k[k.length - 1].t - a), n = Math.floor((t - a) / T), f = t - a - n * T;
    v = valAt(c, path, how === 'pingpong' && n % 2 ? a + T - f : a + f);
    if (how === 'offset' && typeof v === 'number') v += n * (k[k.length - 1].v - k[0].v);
  } else v = valAt(c, path, t);
  if (w && w.a && typeof v === 'number') {
    let seed = w.s || 0; for (const ch of path) seed += ch.charCodeAt(0) * 3.7;
    v += w.a * (noise1((t + 100) * w.f, seed) * 0.8 + noise1((t + 100) * w.f * 2.3, seed + 57) * 0.35);
  }
  return v;
}
const kfNear = (c, path, t) => (c.kf[path] || []).findIndex((f) => Math.abs(f.t - t) < 0.04);
function upsertKf(c, path, t, v) {
  const list = c.kf[path] || (c.kf[path] = []);
  const i = kfNear(c, path, t);
  if (Array.isArray(v)) v = v.slice();
  if (i >= 0) list[i].v = v; else { list.push({ t, v, e: 'easeInOut' }); list.sort((a, b) => a.t - b.t); }
}
function setVal(c, path, t, v) {
  if (c.kf[path] && c.kf[path].length) upsertKf(c, path, t, v); else setBase(c, path, v);
}
function toggleKf(c, path, t) {
  const i = kfNear(c, path, t);
  if (i >= 0) {
    const v = c.kf[path][i].v;
    c.kf[path].splice(i, 1);
    if (!c.kf[path].length) { delete c.kf[path]; setBase(c, path, v); }
  } else upsertKf(c, path, t, valAt(c, path, t));
}

/* ---------- what is on screen at time t (bottom layer first) ---------- */
function visualStack(t) {
  const out = [];
  const tracks = P.tracks.filter((x) => x.kind === 'video' && !x.hidden).reverse();
  const solo = P.clips.some((c) => c.solo && isVisual(c)), mattes = new Set(P.clips.filter((c) => c.matte && !c.hidden).map((c) => c.matte.id));
  const shown = (c) => !c.hidden && !mattes.has(c.id) && (!solo || c.solo || c.type === 'camera');
  for (const tr of tracks) {
    const clips = clipsOn(tr.id).filter(shown);
    let done = false;
    for (let i = 0; i < clips.length && !done; i++) {
      const b = clips[i];
      if (!b.trIn) continue;
      const prev = clips[i - 1];
      const a = prev && Math.abs(clipEnd(prev) - b.start) < 0.05 ? prev : null;
      const d = Math.min(b.trIn.d, b.dur, a ? a.dur : b.dur);
      const s = a ? b.start - d / 2 : b.start;
      if (t >= s && t < s + d) { out.push({ trans: b.trIn.type, p: (t - s) / d, a, b }); done = true; }
    }
    if (done) continue;
    const c = clips.find((x) => t >= x.start - 1e-4 && t < clipEnd(x) - 1e-4);
    if (c) out.push({ clip: c });
  }
  return out;
}

/* ---------- arranging ---------- */
function packMain() {
  if (!P.ripple) return;
  let cur = 0;
  for (const c of clipsOn(mainTrack().id)) { c.start = cur; cur += c.dur; }
}
const overlaps = (tid, start, dur, ignore) => clipsOn(tid).some((o) => o.id !== ignore && start < clipEnd(o) - 0.002 && start + dur > o.start + 0.002);
function addTrack(kind) {
  const n = P.tracks.filter((t) => t.kind === kind).length + 1;
  const tr = { id: uid('t'), kind, name: (kind === 'video' ? 'V' : 'A') + n };
  if (kind === 'video') P.tracks.unshift(tr); else P.tracks.push(tr);
  return tr;
}
function freeTrack(kind, start, dur, ignore) {
  let list = P.tracks.filter((t) => t.kind === kind && !t.main);
  if (kind === 'video') list = list.reverse();
  const found = list.find((t) => !overlaps(t.id, start, dur, ignore));
  return (found || addTrack(kind)).id;
}

/* ---------- history ---------- */
const hist = { undo: [], redo: [] };
const snapshot = () => JSON.stringify({ tracks: P.tracks, clips: P.clips, markers: P.markers, aspect: P.aspect, fps: P.fps, ripple: P.ripple, name: P.name });
function pushHistory(s) {
  if (hist.undo[hist.undo.length - 1] !== s) hist.undo.push(s);
  if (hist.undo.length > 200) hist.undo.shift();
  hist.redo.length = 0;
}
const pushUndo = () => pushHistory(snapshot());
/* a continuous change (slider, typing, dragging the picture) becomes one undo step when it ends */
let live = null;
function liveStart() { if (live === null) live = snapshot(); }
function liveEnd() {
  if (live === null) return;
  if (snapshot() !== live) pushHistory(live);
  live = null;
}
function undo() { if (UI.gesture) return; liveEnd(); if (!hist.undo.length) return; hist.redo.push(snapshot()); Object.assign(P, JSON.parse(hist.undo.pop())); changed(); }
function redo() { if (UI.gesture) return; liveEnd(); if (!hist.redo.length) return; hist.undo.push(snapshot()); Object.assign(P, JSON.parse(hist.redo.pop())); changed(); }
/* only a real change becomes an undo step (and only a real change clears redo) */
function edit(fn) {
  liveEnd();
  const before = snapshot();
  fn(); pruneTracks();
  if (snapshot() !== before) pushHistory(before);
  changed();
}
function pruneTracks() {
  P.tracks = P.tracks.filter((t) => ['v1', 'v2', 'v3', 'a1', 'a2'].includes(t.id) || P.clips.some((c) => c.trackId === t.id));
}
function changed() {
  if (Player.playing) Player.pause();
  pruneTracks();
  Player.dirty = true;
  UI.refresh();
  saveSoon();
}

/* ---------- storage on this device (IndexedDB) ----------
   Every call reports failure instead of hiding it, and a connection iOS dropped
   while the app was in the background is reopened once and the call retried. */
const Store = {
  db: null, opening: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    if (this.opening) return this.opening;
    const p = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('this browser has no storage'));
      let late = false;
      const to = setTimeout(() => { late = true; rej(new Error('storage did not answer')); }, 6000);
      let r;
      try { r = indexedDB.open('beatcut', 1); } catch (e) { clearTimeout(to); return rej(e); }
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
      };
      r.onerror = () => { clearTimeout(to); rej(r.error || new Error('storage could not be opened')); };
      r.onsuccess = () => {
        clearTimeout(to);
        const db = r.result;
        if (late) return db.close();
        db.onclose = db.onversionchange = () => { db.close(); if (this.db === db) this.db = null; };
        res(db);
      };
    });
    this.opening = p;
    p.then((db) => { this.db = db; }, () => {}).finally(() => { this.opening = null; });
    return p;
  },
  async run(store, mode, fn) {
    for (let attempt = 0; ; attempt++) {
      const db = await this.open();
      try {
        return await new Promise((res, rej) => {
          const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
          tx.oncomplete = () => res(req.result);
          tx.onabort = tx.onerror = () => {
            let err = tx.error;
            try { err = err || req.error; } catch (e) { /* request never ran */ }
            rej(err || new Error('storage stopped the request'));
          };
        });
      } catch (e) {
        if (attempt || e.name === 'QuotaExceededError' || e.name === 'DataCloneError') throw e;
        try { db.close(); } catch (x) { /* already closed */ }
        if (this.db === db) this.db = null;
      }
    }
  },
  get(s, k) { return this.run(s, 'readonly', (o) => o.get(k)); },
  put(s, k, v) { return this.run(s, 'readwrite', (o) => o.put(v, k)); },
  del(s, k) { return this.run(s, 'readwrite', (o) => o.delete(k)); },
  keys(s) { return this.run(s, 'readonly', (o) => o.getAllKeys()); }
};

/* ---------- saving: one writer at a time, newest state wins, failures are shown ---------- */
const storageMessage = (e) => (e && e.name === 'QuotaExceededError'
  ? 'Out of space: your latest changes are not saved. Free some space on your phone.'
  : 'Your latest changes are not saved yet.');
const Saver = {
  timer: 0, running: null, again: false, hold: false, off: '', problem: '', media: '',
  soon() { clearTimeout(this.timer); this.timer = setTimeout(() => this.now(), 350); Soundtrack.later(); },
  /* resolves true once the current project is safely written */
  now() {
    clearTimeout(this.timer);
    if (this.off || this.hold || !P) return Promise.resolve(false);
    this.again = true;
    if (!this.running) this.running = this.drain();
    return this.running;
  },
  async drain() {
    let ok = false;
    try {
      while (this.again && !this.off) {
        this.again = false;
        /* a new project that nothing has been put in yet isn't worth keeping */
        if (!P.stored && !P.clips.length && !P.markers.length && !Object.keys(P.assets).length) { ok = true; continue; }
        P.stored = true; P.updated = Date.now(); P.at = Player.t;
        const cover = P.clips.filter((c) => c.type === 'media' && isVisual(c)).sort((a, b) => a.start - b.start).map((c) => MEDIA.get(c.assetId)).find((rt) => rt && rt.thumbs.length);
        if (cover) P.thumb = cover.thumbs[0].src;
        try { await Store.put('kv', 'project:' + P.id, JSON.stringify(P));
          if (this.current !== P.id) { await Store.put('kv', 'current', P.id); this.current = P.id; }
          ok = true; this.report(''); }
        catch (e) { ok = false; this.report(storageMessage(e)); }
      }
      return ok;
    } finally { this.running = null; }
  },
  report(msg) { if (msg !== this.problem) { this.problem = msg; UI.saveState(); } },
  /* 'tab': the app was opened again elsewhere; 'nostore': storage can't be read, so never write over it */
  disable(why) { this.off = why; clearTimeout(this.timer); UI.saveState(); }
};
const saveSoon = () => Saver.soon();
