/* ---------- shapes and masks: outlines drawn with a pen ----------
   An outline is a flat list of six numbers per point: x, y, and the two handles that bend the line
   coming in and going out. Shape units are hundredths of the frame's short side, from its middle. */
const SHAPE_KINDS = { rect: 'Rectangle', ellipse: 'Circle', poly: 'Polygon', star: 'Star', line: 'Line', arrow: 'Arrow', heart: 'Heart', bubble: 'Speech bubble', cross: 'Plus', check: 'Check', bolt: 'Lightning', drop: 'Drop', arc: 'Ring', full: 'Full frame', pen: 'Drawn' };
const SHAPE_DEFAULT = { kind: 'rect', w: 46, h: 46, r: 0, n: 5, inner: 48, paint: 'solid', fill: '#ffb02e', fill2: '#ff5a3d', angle: 90, stroke: '#ffffff', sw: 0, dash: 0, cap: 'round', from: 0, to: 100, shift: 0, reps: 1, rdx: 14, rdy: 0, rrot: 0, rscale: 100, rfade: 100, pts: null, closed: true };
/* numbers that can be animated: name on the slider, smallest, largest, step */
const SHAPE_NUM = { w: ['Width', 0, 200, 0.5], h: ['Height', 0, 200, 0.5], r: ['Round corners', 0, 100, 1], n: ['Points', 3, 24, 1], inner: ['Inner size', 5, 100, 1], angle: ['Gradient angle', 0, 360, 1], sw: ['Line width', 0, 30, 0.1], dash: ['Dashes', 0, 30, 0.5],
  from: ['Line start', 0, 100, 0.5], to: ['Line end', 0, 100, 0.5], shift: ['Line offset', -200, 200, 1], reps: ['Copies', 1, 40, 1], rdx: ['Step across', -100, 100, 0.5], rdy: ['Step down', -100, 100, 0.5], rrot: ['Step turn', -180, 180, 1], rscale: ['Step size', 50, 150, 1], rfade: ['Last one fades to', 0, 100, 1] };
const shapeNow = (c, lt) => { const s = { ...SHAPE_DEFAULT, ...c.shape }; for (const k of Object.keys(SHAPE_NUM)) if ((c.kf['shape.' + k] && c.kf['shape.' + k].length) || (c.wig && c.wig['shape.' + k])) s[k] = clamp(liveAt(c, 'shape.' + k, lt), SHAPE_NUM[k][1], SHAPE_NUM[k][2]); if (c.kf['shape.pts'] && c.kf['shape.pts'].length) s.pts = valAt(c, 'shape.pts', lt); return s; };

const straight = (xy) => { const o = []; for (let i = 0; i < xy.length; i += 2) o.push(xy[i], xy[i + 1], xy[i], xy[i + 1], xy[i], xy[i + 1]); return o; };
/* soften the corners of a straight-sided outline by distance d */
function roundOff(xy, d) {
  if (d <= 0.01) return straight(xy);
  const n = xy.length / 2, o = [], K = 0.4477;
  for (let i = 0; i < n; i++) {
    const p = (k) => [xy[((i + k + n) % n) * 2], xy[((i + k + n) % n) * 2 + 1]], a = p(-1), b = p(0), c = p(1);
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, e = Math.min(d, la / 2, lc / 2);
    const s = [b[0] + ((a[0] - b[0]) / la) * e, b[1] + ((a[1] - b[1]) / la) * e], f = [b[0] + ((c[0] - b[0]) / lc) * e, b[1] + ((c[1] - b[1]) / lc) * e];
    const h = (q) => [b[0] + (q[0] - b[0]) * K, b[1] + (q[1] - b[1]) * K], hs = h(s), hf = h(f);
    o.push(s[0], s[1], s[0], s[1], hs[0], hs[1], f[0], f[1], hf[0], hf[1], f[0], f[1]);
  }
  return o;
}
function shapeOutline(S) {
  const w = S.w / 2, hh = S.h / 2, box = (list) => list.map((v, i) => v * (i % 2 ? hh : w));
  const soft = (xy) => ({ pts: roundOff(xy, (S.r / 100) * Math.min(w, hh)), closed: true });
  switch (S.kind) {
    case 'ellipse': case 'arc': { const k = 0.5523; return { closed: true, pts: [0, -hh, -w * k, -hh, w * k, -hh, w, 0, w, -hh * k, w, hh * k, 0, hh, w * k, hh, -w * k, hh, -w, 0, -w, hh * k, -w, -hh * k] }; }
    case 'poly': case 'star': {
      const n = Math.max(3, Math.round(S.n)), m = S.kind === 'star' ? n * 2 : n, xy = [];
      for (let i = 0; i < m; i++) { const a = (i / m) * TAU - Math.PI / 2, q = S.kind === 'star' && i % 2 ? S.inner / 100 : 1; xy.push(Math.cos(a) * w * q, Math.sin(a) * hh * q); }
      return soft(xy);
    }
    case 'line': return { closed: false, pts: straight([-w, 0, w, 0]) };
    case 'arrow': return soft(box([-1, -0.3, 0.25, -0.3, 0.25, -1, 1, 0, 0.25, 1, 0.25, 0.3, -1, 0.3]));
    case 'cross': return soft(box([-0.33, -1, 0.33, -1, 0.33, -0.33, 1, -0.33, 1, 0.33, 0.33, 0.33, 0.33, 1, -0.33, 1, -0.33, 0.33, -1, 0.33, -1, -0.33, -0.33, -0.33]));
    case 'check': return { closed: false, pts: straight(box([-0.9, 0.05, -0.3, 0.7, 0.9, -0.7])) };
    case 'bolt': return soft(box([0.25, -1, -0.75, 0.2, -0.05, 0.2, -0.3, 1, 0.75, -0.3, 0.05, -0.3]));
    case 'heart': return { closed: true, pts: [0, -0.45, -0.12, -0.95, 0.12, -0.95, 1, -0.4, 1, -0.98, 1, 0.12, 0, 0.98, 0.42, 0.5, -0.42, 0.5, -1, -0.4, -1, 0.12, -1, -0.98].map((v, i) => v * (i % 2 ? hh : w)) };
    case 'drop': return { closed: true, pts: [0, -1, 0, -1, 0.1, -0.7, 0.8, 0.25, 0.8, -0.1, 0.8, 0.7, 0, 1, 0.45, 1, -0.45, 1, -0.8, 0.25, -0.8, 0.7, -0.8, -0.1].map((v, i) => v * (i % 2 ? hh : w)) };
    case 'bubble': return soft(box([-1, -1, 1, -1, 1, 0.5, -0.1, 0.5, -0.55, 1, -0.45, 0.5, -1, 0.5]));
    case 'pen': return { closed: S.closed !== false, pts: S.pts || [] };
    default: return soft([-w, -hh, w, -hh, w, hh, -w, hh]);
  }
}
/* put an outline on the pen, bends and all */
function tracePath(g, pts, closed, fx = (x) => x, fy = (y) => y) {
  const n = pts.length / 6; if (!n) return;
  g.moveTo(fx(pts[0]), fy(pts[1]));
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = i * 6, b = ((i + 1) % n) * 6; g.bezierCurveTo(fx(pts[a + 4]), fy(pts[a + 5]), fx(pts[b + 2]), fy(pts[b + 3]), fx(pts[b]), fy(pts[b + 1])); }
  if (closed) g.closePath();
}
/* the outline as many short straight pieces, with the distance walked so far: for lines that draw themselves */
function walkPath(pts, closed) {
  const n = pts.length / 6, out = []; let len = 0, px = 0, py = 0;
  const add = (x, y) => { if (out.length) len += Math.hypot(x - px, y - py); out.push([x, y, len]); px = x; py = y; };
  if (!n) return { out, len };
  add(pts[0], pts[1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = i * 6, b = ((i + 1) % n) * 6, bent = pts[a] !== pts[a + 4] || pts[a + 1] !== pts[a + 5] || pts[b] !== pts[b + 2] || pts[b + 1] !== pts[b + 3], N = bent ? 24 : 1;
    for (let k = 1; k <= N; k++) { const u = k / N, v = 1 - u, q = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; add(q[0] * pts[a] + q[1] * pts[a + 4] + q[2] * pts[b + 2] + q[3] * pts[b], q[0] * pts[a + 1] + q[1] * pts[a + 5] + q[2] * pts[b + 3] + q[3] * pts[b + 1]); }
  }
  return { out, len };
}
function drawShape(g, S, W, H) {
  const u = Math.min(W, H) / 100;
  if (S.kind === 'full') { S = { ...S, w: W / u + 1, h: H / u + 1, r: 0 }; }
  const o = shapeOutline(S), lineOnly = !o.closed && S.kind !== 'pen';
  const paint = () => {
    if (S.paint === 'solid') return S.fill;
    const a = (S.angle * Math.PI) / 180, L = (Math.abs(Math.cos(a)) * S.w + Math.abs(Math.sin(a)) * S.h) / 2;
    const q = S.paint === 'radial' ? g.createRadialGradient(0, 0, 0, 0, 0, Math.max(S.w, S.h) / 2 || 1) : g.createLinearGradient(-Math.cos(a) * L, -Math.sin(a) * L, Math.cos(a) * L, Math.sin(a) * L);
    q.addColorStop(0, S.fill); q.addColorStop(1, S.fill2); return q;
  };
  g.translate(W / 2, H / 2); g.scale(u, u); g.lineJoin = S.cap === 'butt' ? 'miter' : 'round'; g.lineCap = S.cap;
  const reps = clamp(Math.round(S.reps), 1, 40), cut = S.from > 0.01 || S.to < 99.99 || S.shift % 100;
  for (let i = 0; i < reps; i++) {
    g.save();
    if (i) { const k = Math.pow(S.rscale / 100, i); g.rotate((S.rrot * i * Math.PI) / 180); g.translate(S.rdx * i, S.rdy * i); g.scale(k, k); }
    g.globalAlpha = reps > 1 ? lerp(1, S.rfade / 100, i / (reps - 1)) : 1;
    if (o.closed && S.paint !== 'none' && S.kind !== 'arc') { g.beginPath(); tracePath(g, o.pts, true); g.fillStyle = paint(); g.fill(); }
    const width = S.kind === 'arc' || lineOnly ? S.sw || 4 : S.sw;
    if (width > 0) {
      g.lineWidth = width; g.strokeStyle = S.kind === 'arc' || lineOnly ? (S.paint === 'none' ? S.stroke : paint()) : S.stroke;
      g.beginPath();
      if (cut || S.dash) {
        const { out, len } = walkPath(o.pts, o.closed), a = Math.min(S.from, S.to) / 100, b = Math.max(S.from, S.to) / 100, off = (((S.shift / 100) % 1) + 1) % 1;
        if (b - a > 0.0005) {
          /* cut out the visible run (it may wrap past the start), then dash it if asked */
          const runs = [[(a + off) * len, (b + off) * len]].flatMap(([p, q]) => (b - a >= 0.9999 ? [[0, len]] : p >= len ? [[p - len, q - len]] : q > len ? [[p, len], [0, q - len]] : [[p, q]]));
          const at = (d) => { let k = 1; while (k < out.length - 1 && out[k][2] < d) k++; const A = out[k - 1], B = out[k], f = B[2] > A[2] ? (d - A[2]) / (B[2] - A[2]) : 0; return [lerp(A[0], B[0], f), lerp(A[1], B[1], f)]; };
          for (const [p, q] of runs) { g.moveTo(...at(p)); for (const v of out) if (v[2] > p && v[2] < q) g.lineTo(v[0], v[1]); g.lineTo(...at(q)); }
          if (S.dash) g.setLineDash([S.dash, S.dash + width]);
          g.stroke(); g.setLineDash([]);
        }
      } else { tracePath(g, o.pts, o.closed); g.stroke(); }
    }
    g.restore();
  }
}
/* the smallest box around a shape, copies and line width included, in frame pixels from the middle */
function shapeBounds(c, lt) {
  const [W, H] = ASPECTS[P.aspect], u = Math.min(W, H) / 100, S = shapeNow(c, lt);
  if (S.kind === 'full') return [-W / 2, -H / 2, W / 2, H / 2];
  const o = shapeOutline(S), pad = (S.kind === 'arc' || !o.closed ? S.sw || 4 : S.sw) / 2, b = [1e9, 1e9, -1e9, -1e9], line = walkPath(o.pts, o.closed).out;
  for (let i = 0; i < clamp(Math.round(S.reps), 1, 40); i++) {
    const k = Math.pow(S.rscale / 100, i), a = (S.rrot * i * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
    for (const [x0, y0] of line) { const x = x0 * k + S.rdx * i, y = y0 * k + S.rdy * i, X = x * cs - y * sn, Y = x * sn + y * cs; b[0] = Math.min(b[0], X - pad * k); b[1] = Math.min(b[1], Y - pad * k); b[2] = Math.max(b[2], X + pad * k); b[3] = Math.max(b[3], Y + pad * k); }
  }
  return b[2] < b[0] ? [-u, -u, u, u] : b.map((v) => v * u);
}
/* titles and shapes are drawn bigger when the layer is enlarged, so they never go soft */
function sharpness(c, W, H) {
  const top = (k) => Math.max(Math.abs(baseVal(c, k)), ...(c.kf[k] || []).map((f) => Math.abs(f.v)));
  const want = top('scale') * Math.max(top('sx'), top('sy'));
  return clamp(want <= 1.05 ? 1 : want <= 2 ? 2 : 3, 1, Math.max(1, 4096 / Math.max(W, H)));
}

/* ---------- masks: points are fractions of the layer, 0 to 1 ---------- */
const MASK_NUM = { feather: ['Feather', 0, 100, 0.5, 0], grow: ['Expand', -50, 50, 0.5, 0], opacity: ['Opacity', 0, 1, 0.01, 1], x: ['Left/right', -1, 1, 0.005, 0], y: ['Up/down', -1, 1, 0.005, 0], scale: ['Size', 0.05, 4, 0.01, 1], rot: ['Rotate', -180, 180, 1, 0] };
const MASK_MODES = [['add', 'Add'], ['subtract', 'Cut away'], ['intersect', 'Overlap only']];
const newMask = (pts, over) => ({ id: uid('k'), on: true, pts, closed: true, mode: 'add', invert: false, feather: 0, grow: 0, opacity: 1, x: 0, y: 0, scale: 1, rot: 0, ...over });
const masksNow = (c, lt) => (c.masks || []).filter((m) => m.on !== false).map((m) => { const o = { mode: m.mode, invert: m.invert }; for (const k of Object.keys(MASK_NUM)) o[k] = +liveAt(c, `mask.${m.id}.${k}`, lt).toFixed(5); o.pts = valAt(c, `mask.${m.id}.pts`, lt); return o; });
/* a mask's points after its own move, size and turn, in fractions of the layer; `wide` is width over height */
function maskPoints(m, wide) {
  const n = m.pts.length / 6; if (!n) return [];
  let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += m.pts[i * 6]; cy += m.pts[i * 6 + 1]; } cx /= n; cy /= n;
  const a = (m.rot * Math.PI) / 180, c = Math.cos(a) * m.scale, s = Math.sin(a) * m.scale, out = new Array(m.pts.length);
  for (let i = 0; i < m.pts.length; i += 2) { const x = (m.pts[i] - cx) * wide, y = m.pts[i + 1] - cy; out[i] = cx + m.x + (x * c - y * s) / wide; out[i + 1] = cy + m.y + x * s + y * c; }
  return out;
}
const maskSheets = [];
const maskSheet = (i, w, h) => { const s = maskSheets[i] || (maskSheets[i] = document.createElement('canvas')); if (s.width !== w || s.height !== h) { s.width = w; s.height = h; } const q = s.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; q.shadowColor = 'transparent'; q.clearRect(0, 0, w, h); return q; };
function drawMasks(g, list, w, h) {
  const u = Math.min(w, h) / 100, first = list[0];
  if (first && first.mode === 'subtract') { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
  for (const m of list) {
    if (m.pts.length < 12) continue;
    let q = maskSheet(0, w, h);
    q.fillStyle = q.strokeStyle = '#000'; q.lineJoin = 'round';
    q.beginPath(); tracePath(q, maskPoints(m, w / h), true, (x) => x * w, (y) => y * h); q.fill();
    /* grow or shrink by a band along the edge */
    if (m.grow) { q.globalCompositeOperation = m.grow < 0 ? 'destination-out' : 'source-over'; q.lineWidth = Math.abs(m.grow) * u * 2; q.stroke(); q.globalCompositeOperation = 'source-over'; }
    /* a soft edge is the blurred shadow of the shape, cast from a copy drawn far off the sheet */
    if (m.feather * u > 0.3) { const hard = q.canvas, far = w * 2; q = maskSheet(1, w, h); q.shadowColor = '#000'; q.shadowBlur = m.feather * u; q.shadowOffsetX = far; q.drawImage(hard, -far, 0); q.shadowColor = 'transparent'; }
    if (m.invert) { q.globalCompositeOperation = 'xor'; q.fillStyle = '#000'; q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'source-over'; }
    g.globalAlpha = m.opacity;
    g.globalCompositeOperation = m.mode === 'subtract' ? 'destination-out' : m.mode === 'intersect' ? 'destination-in' : 'source-over';
    g.drawImage(q.canvas, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
const MASK_SHAPES = {
  rect: ['Rectangle', () => straight([0.2, 0.2, 0.8, 0.2, 0.8, 0.8, 0.2, 0.8])],
  round: ['Circle', (wide) => { const r = 0.32, rx = wide > 1 ? r / wide : r, ry = wide > 1 ? r : r * wide, k = 0.5523; return [0.5, 0.5 - ry, 0.5 - rx * k, 0.5 - ry, 0.5 + rx * k, 0.5 - ry, 0.5 + rx, 0.5, 0.5 + rx, 0.5 - ry * k, 0.5 + rx, 0.5 + ry * k, 0.5, 0.5 + ry, 0.5 + rx * k, 0.5 + ry, 0.5 - rx * k, 0.5 + ry, 0.5 - rx, 0.5, 0.5 - rx, 0.5 + ry * k, 0.5 - rx, 0.5 - ry * k]; }],
  split: ['Half', () => straight([-0.5, 0.5, 1.5, 0.5, 1.5, 1.8, -0.5, 1.8])],
  band: ['Band', () => straight([-0.5, 0.35, 1.5, 0.35, 1.5, 0.65, -0.5, 0.65])],
  star: ['Star', (wide) => fitMask(shapeOutline({ ...SHAPE_DEFAULT, kind: 'star', w: 76, h: 76 }).pts, wide)],
  heart: ['Heart', (wide) => fitMask(shapeOutline({ ...SHAPE_DEFAULT, kind: 'heart', w: 70, h: 64 }).pts, wide)]
};
const fitMask = (pts, wide) => pts.map((v, i) => 0.5 + (v / 100) / (i % 2 ? (wide > 1 ? 1 : 1 / wide) : (wide > 1 ? wide : 1)));
