/* ---------- titles and clip animations ---------- */
const FONTS = {
  Anton: "'Anton','Impact','DIN Condensed',sans-serif",
  Montserrat: "'Montserrat','Avenir Next',sans-serif",
  'Bebas Neue': "'Bebas Neue','DIN Condensed',sans-serif",
  Inter: "'Inter',-apple-system,sans-serif",
  Bangers: "'Bangers','Chalkboard SE',cursive",
  'Permanent Marker': "'Permanent Marker','Marker Felt',cursive",
  'Playfair Display': "'Playfair Display','Didot',Georgia,serif",
  'Press Start 2P': "'Press Start 2P',Menlo,monospace"
};
const FONT_WEIGHT = { Montserrat: 900, Inter: 800, 'Playfair Display': 700 };
const TEXT_DEFAULT = { str: 'YOUR TEXT', font: 'Anton', size: 13, color: '#ffffff', stroke: 0, strokeColor: '#000000', shadow: 0.5, glow: 0, bg: 'none', bgColor: '#000000', align: 'center', upper: true, spacing: 0 };
const TEXT_PRESETS = {
  impact: ['Big impact', { font: 'Anton', size: 16, stroke: 5, shadow: 0.7 }],
  youtube: ['YouTube pop', { font: 'Montserrat', size: 10, color: '#ffe21f', stroke: 9, shadow: 0.9 }],
  lower: ['Lower third', { font: 'Inter', size: 5.5, bg: 'box', bgColor: '#d92d4a', upper: false, shadow: 0, align: 'left' }],
  caption: ['Caption', { font: 'Inter', size: 5.5, bg: 'box', bgColor: '#000000', upper: false, shadow: 0 }],
  neon: ['Neon', { font: 'Bebas Neue', size: 15, color: '#62f6ff', glow: 1, shadow: 0, spacing: 4 }],
  cinema: ['Cinematic', { font: 'Playfair Display', size: 8, spacing: 18, shadow: 0.4 }],
  comic: ['Comic', { font: 'Bangers', size: 14, color: '#ff5a36', stroke: 8, strokeColor: '#ffffff', shadow: 0.6 }],
  marker: ['Marker', { font: 'Permanent Marker', size: 11, upper: false, shadow: 0.8 }],
  retro: ['8-bit', { font: 'Press Start 2P', size: 6.5, color: '#7dff6b', stroke: 6, shadow: 0 }]
};
const textPreset = (key, str) => ({ ...TEXT_DEFAULT, ...TEXT_PRESETS[key][1], str: str || TEXT_DEFAULT.str });
const ANIMS = { none: 'None', fade: 'Fade', pop: 'Pop', zoomIn: 'Zoom in', zoomOut: 'Zoom out', slideUp: 'Slide up', slideDown: 'Slide down', slideLeft: 'Slide left', slideRight: 'Slide right', spin: 'Spin', shake: 'Shake' };
const TEXT_ANIMS = { typewriter: 'Typewriter', words: 'Word by word', letters: 'Bouncing letters', glitchText: 'Glitch in' };

function animState(c, lt) {
  const st = { dx: 0, dy: 0, s: 1, r: 0, o: 1 };
  const d = Math.min(c.animDur, c.dur / 2) || 0.001;
  const apply = (name, k) => {
    const e = 1 - Math.pow(1 - k, 3), quick = Math.min(1, k * 2.5);
    switch (name) {
      case 'fade': st.o *= k; break;
      case 'pop': st.s *= Math.max(0, 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2)); st.o *= quick; break;
      case 'zoomIn': st.s *= lerp(0.55, 1, e); st.o *= quick; break;
      case 'zoomOut': st.s *= lerp(1.7, 1, e); st.o *= quick; break;
      case 'slideUp': st.dy += (1 - e) * 0.3; st.o *= quick; break;
      case 'slideDown': st.dy -= (1 - e) * 0.3; st.o *= quick; break;
      case 'slideLeft': st.dx += (1 - e) * 0.6; st.o *= quick; break;
      case 'slideRight': st.dx -= (1 - e) * 0.6; st.o *= quick; break;
      case 'spin': st.r -= (1 - e) * 180; st.s *= 0.2 + 0.8 * e; st.o *= quick; break;
      case 'shake': st.dx += Math.sin(k * 38) * (1 - k) * 0.06; st.dy += Math.cos(k * 29) * (1 - k) * 0.03; break;
      default: break;
    }
  };
  if (c.animIn !== 'none' && lt < d) apply(c.animIn, clamp(lt / d, 0, 1));
  if (c.animOut !== 'none' && lt > c.dur - d) apply(c.animOut, clamp((c.dur - lt) / d, 0, 1));
  return st;
}
function textProgress(c, lt) {
  if (!TEXT_ANIMS[c.animIn]) return 1;
  const n = c.text.str.length;
  const d = c.animIn === 'glitchText' ? c.animDur : Math.min(c.dur * 0.8, Math.max(c.animDur, n * 0.055));
  return clamp(lt / d, 0, 1);
}
function textSignature(c, lt, W, H) {
  const p = textProgress(c, lt);
  return JSON.stringify(c.text) + W + 'x' + H + (p < 1 ? p.toFixed(3) : '') + c.animIn + (document.fonts ? document.fonts.status : '');
}
function renderText(cv, c, lt, W, H) {
  const T = c.text;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const px = Math.max(4, (T.size / 100) * Math.min(W, H));
  g.font = `${FONT_WEIGHT[T.font] || 400} ${px}px ${FONTS[T.font] || FONTS.Anton}`;
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.miterLimit = 2;
  const gap = (T.spacing / 100) * px;
  const width = (s) => g.measureText(s).width + gap * Math.max(0, s.length - 1);
  const lines = [];
  for (const para of (T.upper ? T.str.toUpperCase() : T.str).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && width(next) > W * 0.9) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  const lineH = px * 1.18, y0 = H / 2 - ((lines.length - 1) * lineH) / 2;
  const prog = textProgress(c, lt);
  const total = lines.join(' ').length || 1, totalWords = lines.join(' ').split(' ').length;
  let seen = 0, seenWords = 0;
  const paint = (s, x, y) => {
    const chars = gap ? Array.from(s) : [s];
    const each = (fn) => { let cx = x; for (const ch of chars) { fn(ch, cx); cx += g.measureText(ch).width + gap; } };
    g.save();
    if (T.glow) { g.shadowColor = T.color; g.shadowBlur = px * 0.45 * T.glow; }
    else if (T.shadow) { g.shadowColor = `rgba(0,0,0,${T.shadow})`; g.shadowBlur = px * 0.14; g.shadowOffsetY = px * 0.07; }
    if (T.stroke) { g.lineWidth = (T.stroke / 100) * px * 2; g.strokeStyle = T.strokeColor; each((ch, cx) => g.strokeText(ch, cx, y)); g.shadowColor = 'transparent'; }
    g.fillStyle = T.color; each((ch, cx) => g.fillText(ch, cx, y));
    if (T.glow) { each((ch, cx) => g.fillText(ch, cx, y)); g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.55)'; each((ch, cx) => g.fillText(ch, cx, y)); }
    g.restore();
  };
  lines.forEach((line, i) => {
    const w = width(line), y = y0 + i * lineH;
    const x = T.align === 'left' ? W * 0.06 : T.align === 'right' ? W * 0.94 - w : (W - w) / 2;
    let shown = line;
    if (c.animIn === 'typewriter' && prog < 1) shown = line.slice(0, Math.max(0, Math.round(prog * total) - seen));
    if (T.bg !== 'none' && shown) {
      g.fillStyle = T.bgColor; g.globalAlpha = T.bgColor === '#000000' ? 0.72 : 0.94;
      g.fillRect(x - px * 0.3, y - lineH / 2, width(shown) + px * 0.6, lineH + 1); g.globalAlpha = 1;
    }
    if (c.animIn === 'letters' && prog < 1) {
      let cx = x;
      Array.from(line).forEach((ch, k) => {
        const u = clamp(prog * (total + 4) - (seen + k), 0, 4) / 4;
        if (u > 0) { const b = 1 + 2.7 * Math.pow(u - 1, 3) + 1.7 * Math.pow(u - 1, 2); g.save(); g.globalAlpha = Math.min(1, u * 2); paint(ch, cx, y + (1 - b) * px * 0.9); g.restore(); }
        cx += g.measureText(ch).width + gap;
      });
    } else if (c.animIn === 'words' && prog < 1) {
      let cx = x;
      line.split(' ').forEach((word, k) => {
        const u = clamp(prog * totalWords - (seenWords + k), 0, 1);
        const ww = width(word);
        if (u > 0) { const s = 1 + (1 - u) * 0.6; g.save(); g.translate(cx + ww / 2, y); g.scale(s, s); paint(word, -ww / 2, 0); g.restore(); }
        cx += ww + g.measureText(' ').width + gap * 2;
      });
    } else if (c.animIn === 'glitchText' && prog < 1) {
      const r = rng(Math.floor(prog * 16) + i * 7 + 1), amp = (1 - prog) * px;
      for (const col of ['#ff2a6d', '#05d9e8']) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = col; g.fillText(line, x + (r() - 0.5) * amp, y + (r() - 0.5) * amp * 0.3); g.restore(); }
      if (r() < prog + 0.2) paint(line, x + (r() - 0.5) * amp * 0.3, y);
    } else if (shown) paint(shown, x, y);
    seen += line.length + 1; seenWords += line.split(' ').length;
  });
}

