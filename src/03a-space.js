/* ---------- where every layer sits: position, size, 3D turn, parents and the camera ----------
   Lengths are in the project's full-size pixels, measured from the middle of the frame, y down,
   z away from the viewer. Matrices are 4x4, row by row. */
const M4 = {
  I: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(...ms) {
    return ms.reduce((a, b) => { const o = new Array(16); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + a[r * 4 + 3] * b[12 + c]; return o; });
  },
  move: (x, y, z = 0) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1],
  scale: (x, y) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  skew: (d) => [1, Math.tan((clamp(d, -80, 80) * Math.PI) / 180), 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  rx(d) { const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1]; },
  ry(d) { const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; },
  rz(d) { const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  inv(m) {
    const n = 4, a = []; for (let r = 0; r < n; r++) a.push([...m.slice(r * 4, r * 4 + 4), ...[0, 1, 2, 3].map((c) => (c === r ? 1 : 0))]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
      if (Math.abs(a[p][i]) < 1e-12) return M4.I.slice();
      [a[i], a[p]] = [a[p], a[i]];
      const d = a[i][i]; for (let c = 0; c < 8; c++) a[i][c] /= d;
      for (let r = 0; r < n; r++) if (r !== i) { const f = a[r][i]; if (f) for (let c = 0; c < 8; c++) a[r][c] -= f * a[i][c]; }
    }
    return a.flatMap((r) => r.slice(4));
  }
};
/* 3x3, row by row: a flat layer seen in perspective */
const M3 = {
  at(m, u, v) { const w = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w, w]; },
  inv(m) {
    const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-14) return null;
    return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((x) => x / det);
  }
};

const Space = {
  frame: () => ASPECTS[P.aspect],
  /* the picture's own size in the frame, before scaling */
  size(c) {
    const [W, H] = this.frame(), a = assetOf(c);
    if (c.type !== 'media' || !a || !a.width) return [W, H];
    const k = (c.fit === 'contain' ? Math.min : Math.max)(W / a.width, H / a.height);
    return [a.width * k, a.height * k];
  },
  /* the part of the layer that shows something, as fractions of size(): titles and shapes are drawn on a frame-sized sheet */
  box(c, lt = 0) {
    if (c.type === 'shape') { const [W, H] = this.frame(), b = shapeBounds(c, lt); return [0.5 + b[0] / W, 0.5 + b[1] / H, 0.5 + b[2] / W, 0.5 + b[3] / H]; }
    if (c.type === 'text') return LayerBox.get(c.id) || [0.2, 0.4, 0.8, 0.6];
    if (c.type === 'null' || c.type === 'camera') { const [W, H] = this.frame(), s = 0.06 * Math.min(W, H); return [0.5 - s / W, 0.5 - s / H, 0.5 + s / W, 0.5 + s / H]; }
    return [0, 0, 1, 1];
  },
  /* the point a layer turns and grows around, from the middle of the frame-sized sheet or picture */
  pivot(c, lt) {
    const s = this.size(c), b = c.type === 'media' ? [0, 0, 1, 1] : this.box(c, lt);
    return [((b[0] + b[2]) / 2 - 0.5 + liveAt(c, 'ax', lt) * (b[2] - b[0])) * s[0], ((b[1] + b[3]) / 2 - 0.5 + liveAt(c, 'ay', lt) * (b[3] - b[1])) * s[1]];
  },
  own(c, lt) {
    const [W, H] = this.frame(), v = (k) => liveAt(c, k, lt), an = animState(c, lt);
    const px = (c.type === 'media' || c.type === 'text') && !v('ax') && !v('ay') ? [0, 0] : this.pivot(c, lt);
    const s = v('scale') * an.s;
    return M4.mul(M4.move((v('x') + an.dx) * W + px[0], (v('y') + an.dy) * H + px[1], (v('z') + an.z) * Math.max(W, H)),
      M4.rz(v('rot') + an.r), M4.ry(v('ry') + an.ry), M4.rx(v('rx') + an.rx), M4.skew(v('skew')), M4.scale(s * v('sx') * an.sx, s * v('sy') * an.sy), M4.move(-px[0], -px[1]));
  },
  /* a clip that was split still leads its followers: use whichever part is on at that moment */
  part(id, t) {
    const c = clipById(id);
    if (!c || !c.root) return c;
    const all = P.clips.filter((x) => x.root === c.root);
    return all.find((x) => t >= x.start && t < clipEnd(x)) || all.sort((a, b) => Math.min(Math.abs(a.start - t), Math.abs(clipEnd(a) - t)) - Math.min(Math.abs(b.start - t), Math.abs(clipEnd(b) - t)))[0];
  },
  world(c, t, deep = 0) {
    const m = this.own(c, clamp(t - c.start, 0, c.dur));
    if (!c.parent || deep > 8) return m;
    const p = this.part(c.parent, t);
    return p && p !== c ? M4.mul(this.world(p, t, deep + 1), c.pin || M4.I, m) : m;
  },
  /* follow another layer from this moment on, without jumping */
  link(c, parent, t) {
    if (!parent) return this.unlink(c, t);
    for (let q = parent, n = 0; q && n < 20; q = q.parent && clipById(q.parent), n++) if (q === c) return false; // would go round in a circle
    if (c.parent) this.unlink(c, t);
    c.parent = parent.id; c.pin = M4.inv(this.world(parent, t)).map((x) => +x.toPrecision(9));
    return true;
  },
  /* stop following, staying where it is now */
  unlink(c, t) {
    const p = c.parent && this.part(c.parent, t);
    if (p) {
      const [W, H] = this.frame(), lt = clamp(t - c.start, 0, c.dur), by = M4.mul(this.world(p, t), c.pin || M4.I);
      const px = (c.type === 'media' || c.type === 'text') && !valAt(c, 'ax', lt) && !valAt(c, 'ay', lt) ? [0, 0] : this.pivot(c, lt), at = [valAt(c, 'x', lt) * W + px[0], valAt(c, 'y', lt) * H + px[1]];
      const nx = by[0] * at[0] + by[1] * at[1] + by[3], ny = by[4] * at[0] + by[5] * at[1] + by[7], turn = (Math.atan2(by[4], by[0]) * 180) / Math.PI, grow = Math.hypot(by[0], by[4]);
      const shift = (k, fn) => { if (c.kf[k] && c.kf[k].length) c.kf[k].forEach((f) => { f.v = fn(f.v); }); else setBase(c, k, fn(baseVal(c, k))); };
      const dx = (nx - at[0]) / W, dy = (ny - at[1]) / H;
      shift('x', (v) => v + dx); shift('y', (v) => v + dy); shift('rot', (v) => v + turn); shift('scale', (v) => v * grow);
    }
    delete c.parent; delete c.pin;
    return true;
  },
  /* the camera that looks at this clip: the nearest one above it that is on */
  camera(c, t) {
    if (!P.clips.some((x) => x.type === 'camera')) return null;
    const at = (id) => P.tracks.findIndex((x) => x.id === id), mine = at(c.trackId);
    return P.clips.filter((x) => x.type === 'camera' && !x.hidden && t >= x.start - 1e-4 && t < clipEnd(x) && at(x.trackId) < mine && !(trackOf(x) || {}).hidden).sort((a, b) => at(b.trackId) - at(a.trackId))[0] || null;
  },
  view(cam, t) {
    const [W, H] = this.frame(), lt = clamp(t - cam.start, 0, cam.dur), v = (k) => liveAt(cam, k, lt);
    return M4.mul(M4.move(0, 0, -v('z') * Math.max(W, H)), M4.rz(-v('rot')), M4.rx(-v('rx')), M4.ry(-v('ry')), M4.move(-v('x') * W, -v('y') * H));
  },
  DEPTH: 1.4, // how far the viewer stands, in frame lengths: about a 50 mm lens
  /* from fractions of the layer (0..1 across, 0..1 down) to frame pixels, seen in perspective */
  project(c, t, size) {
    const [W, H] = this.frame(), D = this.DEPTH * Math.max(W, H), cam = c.flat || c.type === 'camera' ? null : this.camera(c, t), s = size || this.size(c);
    let m = this.world(c, t), f = 1;
    if (cam) { m = M4.mul(this.view(cam, t), m); f = Math.max(0.05, liveAt(cam, 'scale', clamp(t - cam.start, 0, cam.dur))); }
    const w = [m[8] / D, m[9] / D, m[11] / D + 1];
    const X = [f * m[0] + (W / 2) * w[0], f * m[1] + (W / 2) * w[1], f * m[3] + (W / 2) * w[2]], Y = [f * m[4] + (H / 2) * w[0], f * m[5] + (H / 2) * w[1], f * m[7] + (H / 2) * w[2]];
    const uv = (r) => [r[0] * s[0], r[1] * s[1], r[2] - (r[0] * s[0] + r[1] * s[1]) / 2];
    return [...uv(X), ...uv(Y), ...uv(w)];
  }
};
