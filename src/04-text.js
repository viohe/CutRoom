/* ---------- titles and clip animations ---------- */
const FONTS = {
  Anton: "'Anton','Impact','DIN Condensed',sans-serif",
  Montserrat: "'Montserrat','Avenir Next',sans-serif",
  'Bebas Neue': "'Bebas Neue','DIN Condensed',sans-serif",
  Inter: "'Inter',-apple-system,sans-serif",
  Bangers: "'Bangers','Chalkboard SE',cursive",
  'Permanent Marker': "'Permanent Marker','Marker Felt',cursive",
  'Playfair Display': "'Playfair Display','Didot',Georgia,serif",
  'Press Start 2P': "'Press Start 2P',Menlo,monospace",
  Poppins: "'Poppins','Avenir Next',sans-serif", Oswald: "'Oswald','DIN Condensed',sans-serif", 'Archivo Black': "'Archivo Black','Arial Black',sans-serif", 'Alfa Slab One': "'Alfa Slab One','Rockwell',serif",
  Bungee: "'Bungee','Futura',sans-serif", Righteous: "'Righteous','Futura',sans-serif", Orbitron: "'Orbitron','Futura',sans-serif", 'Russo One': "'Russo One','Futura',sans-serif", 'Black Ops One': "'Black Ops One','Impact',sans-serif",
  Teko: "'Teko','DIN Condensed',sans-serif", Lobster: "'Lobster','Snell Roundhand',cursive", Pacifico: "'Pacifico','Snell Roundhand',cursive", Caveat: "'Caveat','Bradley Hand',cursive", 'Dancing Script': "'Dancing Script','Snell Roundhand',cursive",
  Cinzel: "'Cinzel','Trajan Pro',Georgia,serif", 'Abril Fatface': "'Abril Fatface','Didot',serif", 'DM Serif Display': "'DM Serif Display',Georgia,serif", 'Special Elite': "'Special Elite','American Typewriter',monospace", VT323: "'VT323',Menlo,monospace",
  Monoton: "'Monoton','Futura',sans-serif", Creepster: "'Creepster','Papyrus',fantasy", 'Rubik Mono One': "'Rubik Mono One','Arial Black',sans-serif", System: '-apple-system,system-ui,sans-serif'
};
const FONT_WEIGHT = { Montserrat: 900, Inter: 800, 'Playfair Display': 700, Poppins: 800, Oswald: 700, Orbitron: 800, Teko: 600, Caveat: 700, 'Dancing Script': 700, Cinzel: 700, System: 800 };
/* title fonts are fetched only when a title uses them, or when the list of fonts is on screen */
const Fonts = {
  asked: new Set(),
  need(names) {
    const fresh = [...new Set(names)].filter((n) => FONTS[n] && n !== 'System' && !this.asked.has(n));
    fresh.forEach((n) => this.asked.add(n));
    if (!fresh.length || !document.fonts) return Promise.resolve(false);
    return Promise.all(fresh.map((n) => document.fonts.load(`${FONT_WEIGHT[n] || 400} 40px '${n}'`).catch(() => {}))).then(() => { this.redraw(); return true; });
  },
  used: () => (P ? P.clips.filter((c) => c.type === 'text').map((c) => c.text.font) : []),
  redraw() {
    if (Player.r) { Player.r.texts.forEach((e) => { e.sig = ''; }); Player.dirty = true; }
    if (typeof PV !== 'undefined') { for (const k of [...PV.frames.keys()]) if (/"text/.test(k)) PV.frames.delete(k); if (PV.tiles.size) PV.wake(); }
  }
};
const TEXT_DEFAULT = { str: 'YOUR TEXT', font: 'Anton', size: 13, color: '#ffffff', paint: 'solid', color2: '#ffb02e', angle: 90, stroke: 0, strokeColor: '#000000', stroke2: 0, stroke2Color: '#ffffff', shadow: 0.5, shadowColor: '#000000', shadowX: 0, shadowY: 7, shadowBlur: 14,
  glow: 0, glowColor: '', bg: 'none', bgColor: '#000000', boxPad: 30, boxRound: 0, align: 'center', upper: true, spacing: 0, lead: 118, curve: 0, slant: 0, hollow: false };
const TEXT_PRESETS = {
  impact: ['Big impact', { font: 'Anton', size: 16, stroke: 5, shadow: 0.7 }],
  youtube: ['YouTube pop', { font: 'Montserrat', size: 10, color: '#ffe21f', stroke: 9, shadow: 0.9 }],
  lower: ['Lower third', { font: 'Inter', size: 5.5, bg: 'box', bgColor: '#d92d4a', upper: false, shadow: 0, align: 'left' }],
  caption: ['Caption', { font: 'Inter', size: 5.5, bg: 'box', bgColor: '#000000', upper: false, shadow: 0 }],
  neon: ['Neon', { font: 'Bebas Neue', size: 15, color: '#62f6ff', glow: 1, shadow: 0, spacing: 4 }],
  cinema: ['Cinematic', { font: 'Playfair Display', size: 8, spacing: 18, shadow: 0.4 }],
  comic: ['Comic', { font: 'Bangers', size: 14, color: '#ff5a36', stroke: 8, strokeColor: '#ffffff', shadow: 0.6 }],
  marker: ['Marker', { font: 'Permanent Marker', size: 11, upper: false, shadow: 0.8 }],
  retro: ['8-bit', { font: 'Press Start 2P', size: 6.5, color: '#7dff6b', stroke: 6, shadow: 0 }],
  gold: ['Gold', { font: 'Cinzel', size: 11, paint: 'linear', color: '#fff3b0', color2: '#c98a1b', shadow: 0.7, spacing: 3 }],
  sunset: ['Sunset', { font: 'Archivo Black', size: 11, paint: 'linear', color: '#ffd34d', color2: '#ff3d77', shadow: 0.5 }],
  ice: ['Ice', { font: 'Russo One', size: 12, paint: 'linear', color: '#ffffff', color2: '#4db8ff', stroke: 3, strokeColor: '#0b2a4a', shadow: 0.4 }],
  hollow: ['Outline', { font: 'Archivo Black', size: 12, hollow: true, stroke: 2.2, strokeColor: '#ffffff', shadow: 0 }],
  sticker: ['Sticker', { font: 'Rubik Mono One', size: 9, color: '#ff4d8d', stroke: 6, strokeColor: '#ffffff', stroke2: 5, stroke2Color: '#1a1a1a', shadow: 0.35, shadowY: 10 }],
  pill: ['Pill', { font: 'Poppins', size: 6, bg: 'box', bgColor: '#ffb02e', color: '#1a1204', boxRound: 100, boxPad: 45, upper: false, shadow: 0 }],
  hard: ['Hard shadow', { font: 'Alfa Slab One', size: 11, color: '#fff7e0', shadow: 1, shadowColor: '#e0452c', shadowX: 7, shadowY: 7, shadowBlur: 0 }],
  script: ['Script', { font: 'Pacifico', size: 11, upper: false, shadow: 0.6 }],
  hand: ['Handwritten', { font: 'Caveat', size: 13, upper: false, shadow: 0.5 }],
  scifi: ['Sci-fi', { font: 'Orbitron', size: 9, color: '#b7f3ff', glow: 0.6, glowColor: '#1d7bff', shadow: 0, spacing: 8 }],
  stamp: ['Army', { font: 'Black Ops One', size: 12, color: '#d8d2a8', shadow: 0.6 }],
  typed: ['Typewriter', { font: 'Special Elite', size: 7.5, upper: false, shadow: 0.4 }],
  arcade: ['Arcade', { font: 'Bungee', size: 11, paint: 'linear', color: '#41f0ff', color2: '#ff3df2', stroke: 4, strokeColor: '#1b0b3d', shadow: 0.6 }],
  disco: ['Disco', { font: 'Monoton', size: 11, color: '#ff7bd5', glow: 0.8, glowColor: '#ff2aa6', shadow: 0 }],
  horror: ['Horror', { font: 'Creepster', size: 14, color: '#d3121f', shadow: 0.9, stroke: 2 }],
  vogue: ['Magazine', { font: 'Abril Fatface', size: 14, upper: false, shadow: 0.35 }],
  news: ['News bar', { font: 'Oswald', size: 6, bg: 'box', bgColor: '#0c4da2', shadow: 0, align: 'left', boxPad: 40 }],
  arch: ['Arch', { font: 'Righteous', size: 11, curve: 45, color: '#ffe8b8', shadow: 0.6 }]
};
const textPreset = (key, str) => ({ ...TEXT_DEFAULT, ...TEXT_PRESETS[key][1], str: str || TEXT_DEFAULT.str });
const ANIMS = { none: 'None', fade: 'Fade', pop: 'Pop', zoomIn: 'Zoom in', zoomOut: 'Zoom out', slideUp: 'Slide up', slideDown: 'Slide down', slideLeft: 'Slide left', slideRight: 'Slide right', spin: 'Spin', shake: 'Shake',
  drop: 'Drop and bounce', elastic: 'Elastic', swingIn: 'Swing in', roll: 'Roll in', flip: 'Flip', flipUp: 'Flip up', door: 'Door', tumble: 'Tumble', far: 'Fly in', stretch: 'Stretch', squash: 'Squash', whirl: 'Whirl', blink: 'Blink' };
const TEXT_ANIMS = { typewriter: 'Typewriter', words: 'Word by word', letters: 'Bouncing letters', glitchText: 'Glitch in',
  fadeL: 'Letters fade', riseL: 'Letters rise', dropL: 'Letters drop', zoomL: 'Letters zoom', spinL: 'Letters spin', flipL: 'Letters flip', scatter: 'Scatter in', cascade: 'Cascade', popW: 'Words pop', riseW: 'Words rise', fadeW: 'Words fade', lineUp: 'Line by line', track: 'Spread out', wipe: 'Wipe on', scramble: 'Decode' };
/* movement that goes on for as long as the clip is there */
const LOOP_ANIMS = { none: 'None', pulse: 'Pulse', heart: 'Heartbeat', float: 'Float', sway: 'Sway', swing: 'Swing', wobble: 'Wobble', shiver: 'Shiver', bounce: 'Bounce', drift: 'Slow zoom', turn: 'Spin', twist: 'Turn around', tilt: '3D tilt', flicker: 'Flicker', blinkOn: 'Blink' };
const TEXT_LOOPS = { waveL: 'Letter wave', jumpL: 'Jumping letters', jitterL: 'Jitter', rainbow: 'Rainbow', shine: 'Shine' };

const bounceOut = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) { x -= 1.5 / d; return n * x * x + 0.75; } if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + 0.9375; } x -= 2.625 / d; return n * x * x + 0.984375; };
const elasticOut = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : Math.pow(2, -10 * x) * Math.sin(((x * 10 - 0.75) * TAU) / 3) + 1);
const backOut = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

/* extra movement at time `lt` of a clip: offset (fractions of the frame), scale, turn, opacity */
function animState(c, lt) {
  const st = { dx: 0, dy: 0, s: 1, r: 0, o: 1, rx: 0, ry: 0, sx: 1, sy: 1, z: 0 };
  const dIn = Math.min(c.animDur, c.dur / 2) || 0.001, dOut = Math.min(c.animOutDur || c.animDur, c.dur / 2) || 0.001;
  const apply = (name, k) => {
    const e = 1 - Math.pow(1 - k, 3), quick = Math.min(1, k * 2.5);
    switch (name) {
      case 'fade': st.o *= k; break;
      case 'pop': st.s *= Math.max(0, backOut(k)); st.o *= quick; break;
      case 'zoomIn': st.s *= lerp(0.55, 1, e); st.o *= quick; break;
      case 'zoomOut': st.s *= lerp(1.7, 1, e); st.o *= quick; break;
      case 'slideUp': st.dy += (1 - e) * 0.3; st.o *= quick; break;
      case 'slideDown': st.dy -= (1 - e) * 0.3; st.o *= quick; break;
      case 'slideLeft': st.dx += (1 - e) * 0.6; st.o *= quick; break;
      case 'slideRight': st.dx -= (1 - e) * 0.6; st.o *= quick; break;
      case 'spin': st.r -= (1 - e) * 180; st.s *= 0.2 + 0.8 * e; st.o *= quick; break;
      case 'shake': st.dx += Math.sin(k * 38) * (1 - k) * 0.06; st.dy += Math.cos(k * 29) * (1 - k) * 0.03; break;
      case 'drop': st.dy -= (1 - bounceOut(k)) * 0.7; st.o *= Math.min(1, k * 5); break;
      case 'elastic': st.s *= Math.max(0, elasticOut(k)); st.o *= Math.min(1, k * 5); break;
      case 'swingIn': st.r += (1 - elasticOut(k)) * -38; st.o *= quick; break;
      case 'roll': st.dx -= (1 - e) * 0.8; st.r -= (1 - e) * 270; st.o *= quick; break;
      case 'flip': st.ry += (1 - e) * 110; st.o *= quick; break;
      case 'flipUp': st.rx -= (1 - e) * 110; st.o *= quick; break;
      case 'door': st.ry -= (1 - e) * 85; st.dx -= (1 - e) * 0.35; st.o *= quick; break;
      case 'tumble': st.rx += (1 - e) * 160; st.r += (1 - e) * 60; st.dy -= (1 - e) * 0.3; st.o *= quick; break;
      case 'far': st.z += (1 - e) * 7; st.o *= quick; break;
      case 'stretch': st.sx *= lerp(2.6, 1, e); st.sy *= lerp(0.15, 1, e); st.o *= quick; break;
      case 'squash': { const b = backOut(k); st.sx *= lerp(0.2, 1, b); st.sy *= lerp(1.9, 1, b); st.o *= quick; break; }
      case 'whirl': st.r += (1 - e) * 420; st.s *= e; st.o *= quick; break;
      case 'blink': st.o *= k > 0.8 ? 1 : Math.floor(k * 10) % 2; break;
      default: break;
    }
  };
  if (c.animIn !== 'none' && lt < dIn) apply(c.animIn, clamp(lt / dIn, 0, 1));
  if (c.animOut !== 'none' && lt > c.dur - dOut) apply(c.animOut, clamp((c.dur - lt) / dOut, 0, 1));
  if (c.animLoop && c.animLoop !== 'none') {
    const a = c.loopAmt === undefined ? 1 : c.loopAmt, t = lt * (c.loopSpeed || 1), w = (hz) => Math.sin(t * TAU * hz);
    switch (c.animLoop) {
      case 'pulse': st.s *= 1 + 0.06 * a * w(1); break;
      case 'heart': { const p = t % 1; st.s *= 1 + 0.13 * a * (Math.exp(-p * 14) + 0.7 * Math.exp(-Math.abs(p - 0.24) * 22)); break; }
      case 'float': st.dy += 0.018 * a * w(0.45); st.dx += 0.007 * a * w(0.29); break;
      case 'sway': st.dx += 0.03 * a * w(0.5); st.r += 2.5 * a * w(0.5); break;
      case 'swing': st.r += 9 * a * w(0.7); break;
      case 'wobble': st.r += 4 * a * w(1.7); st.sx *= 1 + 0.05 * a * w(2.3); st.sy *= 1 - 0.05 * a * w(2.3); break;
      case 'shiver': st.dx += 0.006 * a * noise1(t * 22, 3); st.dy += 0.006 * a * noise1(t * 22, 9); st.r += 0.8 * a * noise1(t * 22, 17); break;
      case 'bounce': st.dy -= 0.07 * a * Math.abs(w(0.9)); break;
      case 'drift': st.s *= 1 + 0.03 * a * t; break;
      case 'turn': st.r += 90 * a * t; break;
      case 'twist': st.ry += 120 * a * t; break;
      case 'tilt': st.ry += 22 * a * w(0.35); st.rx += 12 * a * w(0.27); break;
      case 'flicker': st.o *= clamp(1 - a * Math.max(0, noise1(t * 14, 5)) * 0.9, 0, 1); break;
      case 'blinkOn': st.o *= t % 1 < 0.6 ? 1 : clamp(1 - a, 0, 1); break;
      default: break;
    }
  }
  return st;
}

/* how far a title's own letter-by-letter animation has got: 1 when it is all there */
const textAnimTime = (c, name, d) => { const n = c.text.str.length; return ['glitchText', 'track', 'wipe'].includes(name) ? Math.max(0.2, d) : Math.min(c.dur * 0.8, Math.max(d, n * 0.055)); };
function textProgress(c, lt) { return TEXT_ANIMS[c.animIn] ? clamp(lt / textAnimTime(c, c.animIn, c.animDur), 0, 1) : 1; }
function textLeaving(c, lt) { return TEXT_ANIMS[c.animOut] ? clamp((c.dur - lt) / textAnimTime(c, c.animOut, c.animOutDur || c.animDur), 0, 1) : 1; }
/* numbers on a title that can be animated: name, smallest, largest, step */
const TEXT_NUM = { size: ['Size', 2, 40, 0.5], spacing: ['Letter spacing', -10, 80, 1], lead: ['Line height', 60, 250, 1], curve: ['Bend', -100, 100, 1], slant: ['Slant', -30, 30, 1], angle: ['Gradient angle', 0, 360, 1], stroke: ['Outline', 0, 25, 0.5], stroke2: ['Second outline', 0, 25, 0.5],
  shadow: ['Shadow', 0, 1, 0.05], shadowX: ['Shadow across', -40, 40, 1], shadowY: ['Shadow down', -40, 40, 1], shadowBlur: ['Shadow softness', 0, 80, 1], glow: ['Glow', 0, 1, 0.05], boxPad: ['Box size', 0, 120, 1], boxRound: ['Box corners', 0, 100, 1], boxOpacity: ['Box strength', 0, 1, 0.01] };
const oldBox = (T) => (T.bgColor === '#000000' ? 0.72 : 0.94);
function textNow(c, lt) {
  const T = { ...TEXT_DEFAULT, ...c.text };
  if (T.boxOpacity === undefined) T.boxOpacity = oldBox(T);
  for (const k of Object.keys(TEXT_NUM)) if ((c.kf['text.' + k] && c.kf['text.' + k].length) || (c.wig && c.wig['text.' + k])) T[k] = +liveAt(c, 'text.' + k, lt).toFixed(4);
  return T;
}
/* where the words sit, as fractions of the frame-sized sheet they are drawn on */
const LayerBox = new Map();
function textSignature(c, lt, W, H) {
  const p = textProgress(c, lt), q = textLeaving(c, lt), loop = TEXT_LOOPS[c.animLoop] ? (lt * (c.loopSpeed || 1)).toFixed(3) + (c.loopAmt || 1) : '';
  return JSON.stringify(textNow(c, lt)) + W + 'x' + H + (p < 1 ? p.toFixed(3) : '') + '/' + (q < 1 ? q.toFixed(3) : '') + c.animIn + c.animOut + loop + (c.cap ? capAt(c, lt) : '') + (document.fonts ? document.fonts.status : '');
}
/* which spoken word is on now, for captions with timed words */
const capAt = (c, lt) => { let i = -1; const s = lt + (c.cap.from || 0); c.cap.words.forEach((w, k) => { if (s >= w[0] - 0.02) i = k; }); return i; };

/* breaks the words into lines and gives every letter its place */
function layoutText(g, T, W, H) {
  const px = Math.max(4, (T.size / 100) * Math.min(W, H));
  g.font = `${FONT_WEIGHT[T.font] || 400} ${px}px ${FONTS[T.font] || FONTS.Anton}`;
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.miterLimit = 2;
  const gap = (T.spacing / 100) * px, width = (s) => g.measureText(s).width + gap * Math.max(0, Array.from(s).length - 1), lines = [];
  for (const para of (T.upper ? T.str.toUpperCase() : T.str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) { const next = line ? line + ' ' + word : word; if (line && width(next) > W * 0.9) { lines.push(line); line = word; } else line = next; }
    lines.push(line);
  }
  const lineH = (px * T.lead) / 100, y0 = H / 2 - ((lines.length - 1) * lineH) / 2;
  let letter = 0, word = 0;
  const rows = lines.map((str, i) => {
    const w = width(str), x = T.align === 'left' ? W * 0.06 : T.align === 'right' ? W * 0.94 - w : (W - w) / 2, y = y0 + i * lineH, glyphs = [];
    let cx = x, before = '', used = 0;
    for (const ch of Array.from(str)) {
      if (ch === ' ' && before !== ' ') word++;
      const cw = g.measureText(ch).width, at = gap ? cx : x + g.measureText(str.slice(0, used)).width; // without extra spacing, letters keep their kerning
      glyphs.push({ ch, x: at, w: cw, k: letter++, word: ch === ' ' ? -1 : word }); cx += cw + gap; used += ch.length; before = ch;
    }
    word++;
    return { str, x, y, w, i, glyphs };
  });
  return { px, gap, lineH, rows, letters: letter, words: word };
}
function renderText(cv, c, lt, W, H, os = 1) {
  const CW = Math.round(W * os), CH = Math.round(H * os);
  if (cv.width !== CW || cv.height !== CH) { cv.width = CW; cv.height = CH; }
  const g = cv.getContext('2d');
  g.save(); g.setTransform(os, 0, 0, os, 0, 0); g.clearRect(0, 0, W, H);
  drawTitle(g, c, lt, W, H, os);
  g.restore();
}
function drawTitle(g, c, lt, W, H, os) {
  const T = textNow(c, lt);
  const lay = layoutText(g, T, W, H), { px, lineH, rows } = lay;
  const x0 = Math.min(...rows.map((r) => r.x)), x1 = Math.max(...rows.map((r) => r.x + r.w)), y0 = rows[0].y - lineH / 2, y1 = rows[rows.length - 1].y + lineH / 2;
  const pad = T.bg !== 'none' ? (px * T.boxPad) / 100 : px * 0.08;
  const sag = T.curve ? Math.abs(((x1 - x0) / ((T.curve / 100) * Math.PI)) * (1 - Math.cos(((T.curve / 100) * Math.PI) / 2))) : 0;
  LayerBox.set(c.id, [(x0 - pad) / W, (y0 - (T.curve < 0 ? sag : 0)) / H, (x1 + pad) / W, (y1 + (T.curve > 0 ? sag : 0)) / H]);
  const tint = (alpha, col) => { const [r, q, b] = hexRgb(col).map((v) => Math.round(v * 255)); return `rgba(${r},${q},${b},${alpha})`; };
  const paint = () => {
    if (T.paint !== 'linear') return T.color;
    const a = (T.angle * Math.PI) / 180, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, L = (Math.abs(Math.cos(a)) * (x1 - x0) + Math.abs(Math.sin(a)) * (y1 - y0)) / 2;
    const q = g.createLinearGradient(mx - Math.cos(a) * L, my - Math.sin(a) * L, mx + Math.cos(a) * L, my + Math.sin(a) * L); q.addColorStop(0, T.color); q.addColorStop(1, T.color2); return q;
  };
  const face = paint(), sw = (T.stroke / 100) * px * 2, sw2 = (T.stroke2 / 100) * px * 2, loop = TEXT_LOOPS[c.animLoop] ? c.animLoop : '', loopT = lt * (c.loopSpeed || 1), loopA = c.loopAmt === undefined ? 1 : c.loopAmt;
  /* one run of letters in every coat it needs: shadow, outlines, color, glow. fn draws it as 'fill' or 'stroke' */
  const coats = (fn, color) => {
    g.save();
    if (T.glow) { g.shadowColor = T.glowColor || T.color; g.shadowBlur = px * 0.45 * T.glow * os; }
    else if (T.shadow) { g.shadowColor = tint(T.shadow, T.shadowColor); g.shadowBlur = ((px * T.shadowBlur) / 100) * os; g.shadowOffsetX = ((px * T.shadowX) / 100) * os; g.shadowOffsetY = ((px * T.shadowY) / 100) * os; }
    if (sw2) { g.lineWidth = sw + sw2; g.strokeStyle = T.stroke2Color; fn('stroke'); g.shadowColor = 'transparent'; }
    if (sw) { g.lineWidth = sw; g.strokeStyle = T.strokeColor; fn('stroke'); if (!T.hollow) g.shadowColor = 'transparent'; }
    if (T.hollow) { g.shadowColor = 'transparent'; g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; fn('fill'); }
    else {
      g.fillStyle = color || face; fn('fill');
      if (T.glow) { fn('fill'); g.shadowBlur = 0; g.shadowColor = 'transparent'; g.fillStyle = 'rgba(255,255,255,.5)'; fn('fill'); }
    }
    g.restore();
  };
  if (T.slant) { g.translate(0, H / 2); g.transform(1, 0, Math.tan((-T.slant * Math.PI) / 180), 1, 0, 0); g.translate(0, -H / 2); }

  const pIn = textProgress(c, lt), pOut = textLeaving(c, lt), name = pIn < 1 ? c.animIn : pOut < 1 ? c.animOut : '', prog = pIn < 1 ? pIn : pOut;
  const say = c.cap ? capAt(c, lt) : -2;
  /* boxes behind the lines */
  if (T.bg === 'block') {
    const x = x0 - pad, y = y0 - pad * 0.35, w = x1 - x0 + pad * 2, hh = y1 - y0 + pad * 0.7, rr = (T.boxRound / 100) * (Math.min(w, hh) / 2);
    g.save(); g.globalAlpha = T.boxOpacity * (name ? Math.min(1, prog * 3) : 1); g.fillStyle = T.bgColor; g.beginPath(); if (rr && g.roundRect) g.roundRect(x, y, w, hh, rr); else g.rect(x, y, w, hh); g.fill(); g.restore();
  } else if (T.bg !== 'none') rows.forEach((r) => {
    let w = r.w; if (!r.str) return;
    if (name === 'typewriter') { const seen = clamp(Math.round(prog * lay.letters) - (r.glyphs[0] ? r.glyphs[0].k : 0), 0, r.glyphs.length); if (!seen) return; const q = r.glyphs[seen - 1]; w = q.x + q.w - r.x; }
    g.save(); g.globalAlpha = T.boxOpacity * (name && name !== 'typewriter' ? Math.min(1, prog * 3) : 1); g.fillStyle = T.bgColor;
    const bw = w + pad * 2, bh = lineH + 1 + Math.max(0, T.boxPad - 30) / 100 * px * 0.6, rr = (T.boxRound / 100) * (bh / 2);
    g.beginPath(); if (rr && g.roundRect) g.roundRect(r.x - pad, r.y - bh / 2, bw, bh, rr); else g.rect(r.x - pad, r.y - bh / 2, bw, bh); g.fill(); g.restore();
  });
  if (name === 'glitchText') {
    rows.forEach((r) => {
      const q = rng(Math.floor(prog * 16) + r.i * 7 + 1), amp = (1 - prog) * px;
      for (const col of ['#ff2a6d', '#05d9e8']) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = col; g.fillText(r.str, r.x + (q() - 0.5) * amp, r.y + (q() - 0.5) * amp * 0.3); g.restore(); }
      if (q() < prog + 0.2) { const ox = (q() - 0.5) * amp * 0.3; coats((how) => (how === 'fill' ? g.fillText(r.str, r.x + ox, r.y) : g.strokeText(r.str, r.x + ox, r.y))); }
    });
    return;
  }
  if (name === 'wipe') { g.beginPath(); g.rect(0, 0, x0 - px + (x1 - x0 + px * 2) * prog, H); g.clip(); }
  const spread = name === 'track' ? (1 - (1 - Math.pow(1 - prog, 3))) * px * 0.9 : 0;
  const whole = !name || name === 'wipe', plain = whole && !lay.gap && !T.curve && !loop && say < -1;
  if (plain) { rows.forEach((r) => { if (r.str) coats((how) => (how === 'fill' ? g.fillText(r.str, r.x, r.y) : g.strokeText(r.str, r.x, r.y))); }); return; }

  /* letter by letter: each one has its own offset, size, turn and opacity */
  const unit = ['words', 'popW', 'riseW', 'fadeW'].includes(name) ? 'word' : name === 'lineUp' ? 'line' : 'letter', count = unit === 'word' ? lay.words : unit === 'line' ? rows.length : lay.letters, over = unit === 'letter' ? 4 : unit === 'word' ? 1.6 : 1.3;
  const share = (k) => clamp((prog * (count - 1 + over) - k) / over, 0, 1), codes = 'ABCDEFGHKLMNPRSTUVXYZ0123456789#%&*+=?';
  const move = (q, row) => {
    const m = { dx: 0, dy: 0, sx: 1, sy: 1, r: 0, o: 1, ch: q.ch, color: null };
    if (name && name !== 'wipe') {
      const id = unit === 'word' ? q.word : unit === 'line' ? row.i : q.k, u = name === 'track' ? 1 : share(id), e = 1 - Math.pow(1 - u, 3), b = backOut(u), rnd = (n) => hash1(q.k * 13.7 + n) * 2 - 1;
      m.o = Math.min(1, u * 2);
      if (name === 'typewriter') m.o = q.k < Math.round(prog * lay.letters) ? 1 : 0;
      else if (name === 'letters') m.dy = (1 - b) * px * 0.9;
      else if (name === 'words') { m.sx = m.sy = 1 + (1 - u) * 0.6; m.o = u > 0 ? 1 : 0; m.word = true; }
      else if (name === 'fadeL' || name === 'fadeW') m.o = u;
      else if (name === 'riseL' || name === 'riseW' || name === 'lineUp') m.dy = (1 - e) * px * (name === 'lineUp' ? 1 : 0.8);
      else if (name === 'dropL') m.dy = -(1 - bounceOut(u)) * px * 1.4;
      else if (name === 'zoomL') m.sx = m.sy = lerp(3, 1, e);
      else if (name === 'spinL') { m.r = (1 - e) * -180; m.sx = m.sy = e; }
      else if (name === 'flipL') m.sx = Math.max(0.001, Math.sin((e * Math.PI) / 2));
      else if (name === 'scatter') { m.dx = (1 - e) * rnd(1) * W * 0.35; m.dy = (1 - e) * rnd(2) * H * 0.2; m.r = (1 - e) * rnd(3) * 200; }
      else if (name === 'cascade') { m.dx = (1 - e) * px * 1.6; m.dy = (1 - e) * -px * 0.8; m.r = (1 - e) * 35; }
      else if (name === 'popW') { m.sx = m.sy = Math.max(0, b); m.word = true; }
      else if (name === 'scramble') { m.o = u > 0 ? 1 : 0; if (u < 1 && u > 0 && q.ch !== ' ') m.ch = codes[Math.floor(hash1(q.k * 3.1 + Math.floor(prog * 60)) * codes.length)]; }
      else if (name === 'track') { m.dx = (q.x + q.w / 2 - (x0 + x1) / 2) / Math.max(1, (x1 - x0) / 2) * spread * -2.2; m.o = Math.min(1, prog * 1.6); }
    }
    if (loop === 'waveL') m.dy += Math.sin(loopT * 5 - q.k * 0.55) * px * 0.13 * loopA;
    else if (loop === 'jumpL') m.dy -= Math.max(0, Math.sin(loopT * 4.5 - q.k * 0.7)) * px * 0.32 * loopA;
    else if (loop === 'jitterL') { const f = Math.floor(loopT * 12); m.dx += (hash1(q.k + f * 7.1) - 0.5) * px * 0.1 * loopA; m.dy += (hash1(q.k * 2.3 + f * 3.7) - 0.5) * px * 0.1 * loopA; m.r += (hash1(q.k * 5.9 + f) - 0.5) * 12 * loopA; }
    else if (loop === 'rainbow') m.color = `hsl(${((q.k * 22 - loopT * 160) % 360 + 360) % 360} 95% 64%)`;
    else if (loop === 'shine') { const at = ((loopT * 0.55) % 1.6) * (x1 - x0 + px * 4) + x0 - px * 2, d = Math.abs(q.x + q.w / 2 - at) / (px * 1.1); if (d < 1) m.lit = (1 - d) * loopA; }
    if (say > -2) { const on = q.word === say, how = c.cap.how || 'color'; if (how === 'one') m.o *= on ? 1 : 0; else if (how === 'build') m.o *= q.word >= 0 && q.word <= say ? 1 : 0; if (on && how !== 'one') { m.color = c.cap.color || '#ffe21f'; if (how === 'pop') { m.sx = m.sy = 1.14; m.word = true; } } }
    return m;
  };
  /* words that grow do so around their own middle */
  const mids = new Map(); for (const r of rows) for (const q of r.glyphs) if (q.word >= 0) { const w = mids.get(q.word) || { a: q.x, b: q.x + q.w }; w.b = q.x + q.w; mids.set(q.word, w); }
  const bend = (T.curve / 100) * Math.PI, wide = Math.max(1, x1 - x0), R = bend ? wide / bend : 0;
  for (const r of rows) for (const q of r.glyphs) {
    if (q.ch === ' ') continue;
    const m = move(q, r); if (m.o <= 0.003 || !m.sx || !m.sy) continue;
    let cx = q.x + q.w / 2, cy = r.y, turn = m.r;
    if (bend) { const a = (cx - (x0 + x1) / 2) / R, rad = R - (r.y - (y0 + y1) / 2); cx = (x0 + x1) / 2 + Math.sin(a) * rad; cy = (y0 + y1) / 2 + R - Math.cos(a) * rad; turn += (a * 180) / Math.PI; }
    g.save(); g.globalAlpha = m.o;
    if (m.word) { const w = mids.get(q.word), wx = (w.a + w.b) / 2; g.translate(wx, cy); g.scale(m.sx, m.sy); g.translate(-wx, -cy); g.translate(cx + m.dx, cy + m.dy); } else { g.translate(cx + m.dx, cy + m.dy); if (turn) g.rotate((turn * Math.PI) / 180); g.scale(m.sx, m.sy); }
    const ink = m.color || (T.paint === 'linear' ? null : T.color);
    /* a gradient runs across the whole title, so it is moved back to where the letter would have been */
    const shade = !ink && (() => { const a = (T.angle * Math.PI) / 180, ox = q.x + q.w / 2, oy = r.y, mx = (x0 + x1) / 2 - ox, my = (y0 + y1) / 2 - oy, L = (Math.abs(Math.cos(a)) * (x1 - x0) + Math.abs(Math.sin(a)) * (y1 - y0)) / 2; const f = g.createLinearGradient(mx - Math.cos(a) * L, my - Math.sin(a) * L, mx + Math.cos(a) * L, my + Math.sin(a) * L); f.addColorStop(0, T.color); f.addColorStop(1, T.color2); return f; })();
    const hx = -q.w / 2;
    coats((how) => (how === 'fill' ? g.fillText(m.ch, hx, 0) : g.strokeText(m.ch, hx, 0)), ink || shade);
    if (m.lit) { g.fillStyle = `rgba(255,255,255,${0.85 * m.lit})`; g.fillText(m.ch, hx, 0); }
    g.restore();
  }
}
