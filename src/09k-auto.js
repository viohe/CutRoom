/* ---------- Auto sync ----------
   Listens to the song (beats, how strong each one is, build-ups and drops) and watches the videos
   (movement, impacts, loud moments), then lays the clips out so the big moments land on the big
   beats, with speed ramps shaped around each one. Everything it makes is ordinary clips, speed
   dots and markers, so any of it can be changed by hand. */
const Auto = {
  GOOD: 0.38, // how lively a moment has to be before it counts as action
  opt: { power: 0.5, ramps: true, whole: false }, version: 0, last: '',

  /* ----- the song ----- */
  async song(c) {
    const rt = MEDIA.get(c.assetId), D = assetOf(c).duration, from = rt.lazy ? c.srcIn : 0;
    const buf = rt.lazy ? await decodeRange(rt.blob, rt.lazy, from, Math.min(D, from + 420)) : rt.audio;
    const found = detectBeats(buf);
    if (found.beats.length < 6) return null;
    const sr = buf.sampleRate, hop = 512, L = buf.getChannelData(0), n = Math.floor(L.length / hop), low = new Float32Array(n), full = new Float32Array(n), k = 1 - Math.exp((-TAU * 150) / sr);
    let lp = 0;
    for (let i = 0; i < n; i++) { let e = 0, el = 0; for (let j = i * hop; j < i * hop + hop; j++) { lp += k * (L[j] - lp); e += L[j] * L[j]; el += lp * lp; } full[i] = Math.sqrt(e / hop); low[i] = Math.log(1 + (400 * el) / hop); }
    const at = (t) => clamp(Math.round((t * sr) / hop), 1, n - 1), period = 60 / found.bpm;
    const beats = found.beats.map((t, i) => {
      const a = at(t - 0.05), b = at(t + 0.07); let hit = 0;
      for (let j = a; j <= b; j++) hit = Math.max(hit, low[j] - low[j - 1] + 3 * Math.max(0, full[j] - full[j - 1]));
      let e = 0, m = 0; for (let j = at(t); j < at(t + period); j++) { e += full[j]; m++; }
      return { t: t + from, hit, e: m ? e / m : 0, i };
    });
    this.level(beats, 'hit'); this.level(beats, 'e');
    /* the "one" of each bar is where the hits are strongest */
    let phase = 0, best = -1;
    for (let p = 0; p < 4; p++) { let s = 0, m = 0; for (let i = p; i < beats.length; i += 4) { s += beats[i].hit + 0.6 * Math.max(0, beats[i].e - (beats[i - 1] ? beats[i - 1].e : beats[i].e)); m++; } if (s / m > best) { best = s / m; phase = p; } }
    beats.forEach((b, i) => { b.one = (i - phase + 400) % 4 === 0; const w = beats.slice(Math.max(0, i - 2), i + 5); b.lift = w.reduce((s, x) => s + x.e, 0) / w.length; });
    /* the drop: the bar where the energy jumps most and stays up */
    let drop = -1, jump = 0.22;
    for (let i = 8; i < beats.length - 8; i++) if (beats[i].one) { const mean = (a, b) => beats.slice(a, b).reduce((s, x) => s + x.e, 0) / (b - a), d = mean(i, i + 8) - mean(i - 8, i) + 0.15 * beats[i].hit; if (d > jump) { jump = d; drop = i; } }
    return { beats, period, drop, bpm: found.bpm };
  },
  /* with no song the cuts still need a pulse */
  pulse(total, bpm) {
    const period = 60 / bpm, beats = [];
    for (let i = 0; i * period < total; i++) beats.push({ t: i * period, i, one: i % 4 === 0, hit: i % 4 === 0 ? 1 : 0.4, e: 0.5, lift: 0.35 + 0.4 * Math.sin((Math.PI * i * period) / total) });
    return { beats, period, drop: -1, bpm };
  },
  level(list, key) { const s = list.map((x) => x[key]).sort((a, b) => a - b), lo = s[Math.floor(s.length * 0.08)], hi = s[Math.floor(s.length * 0.94)]; for (const x of list) x[key] = hi > lo ? clamp((x[key] - lo) / (hi - lo), 0, 1) : 0.5; },

  /* ----- the videos ----- */
  async watch(a, note) {
    const rt = MEDIA.get(a.id);
    if (rt.motion) return rt.motion;
    const W = 48, H = 27, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true }), out = [];
    let prev = null, pt = 0;
    const v = makeVideo(rt.url); v.muted = true; if (Pool.box) Pool.box.append(v);
    const see = (t) => {
      g.drawImage(v, 0, 0, W, H);
      const d = g.getImageData(0, 0, W, H).data, now = new Float32Array(W * H);
      let light = 0; for (let i = 0; i < now.length; i++) { now[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; light += now[i]; }
      light /= now.length;
      if (prev && t > pt + 0.004) {
        const shift = light - prev.light; let m = 0; for (let i = 0; i < now.length; i++) m += Math.abs(now[i] - prev.now[i] - shift);
        out.push({ t, m: (m / now.length) * Math.pow(0.1 / (t - pt), 0.6), light, raw: m / now.length });
      }
      prev = { now, light }; pt = t;
    };
    try {
      await waitMeta(v); await primeVideo(v);
      const quick = a.duration <= 240 && v.requestVideoFrameCallback;
      let done = false;
      if (quick) {
        v.currentTime = 0; v.playbackRate = a.duration > 60 ? 8 : 4;
        done = await new Promise((res) => {
          let beat = performance.now(), over = false;
          const end = (ok) => { if (!over) { over = true; clearInterval(tick); res(ok); } };
          const frame = (now, meta) => { if (over) return; beat = performance.now(); see(meta.mediaTime); note(meta.mediaTime / a.duration); if (v.ended || meta.mediaTime > a.duration - 0.12) end(true); else v.requestVideoFrameCallback(frame); };
          const tick = setInterval(() => { if (v.ended) end(out.length > 3); else if (performance.now() - beat > 1800) end(false); }, 200);
          v.requestVideoFrameCallback(frame);
          v.play().catch(() => end(false));
        });
        v.pause(); v.playbackRate = 1;
      }
      /* a phone that won't play it that fast: step through instead */
      if (!done || out.length < a.duration * 2) {
        out.length = 0; prev = null; pt = 0;
        const step = Math.max(0.2, a.duration / 220);
        for (let t = 0.02; t < a.duration - 0.05; t += step) { await exactSeek(v, t); see(t); note(t / a.duration); }
      }
    } finally { v.removeAttribute('src'); v.load(); v.remove(); }
    /* an even grid, ten a second */
    const N = Math.max(1, Math.ceil(a.duration * 10)), m = new Float32Array(N), light = new Float32Array(N).fill(0.5), cuts = [];
    const typical = out.map((x) => x.raw).sort((x, y) => x - y)[Math.floor(out.length / 2)] || 0;
    for (const x of out) if (x.raw > 0.16 && x.raw > typical * 6) cuts.push(x.t);
    for (let i = 0; i < N; i++) { const t = i / 10; let s = 0, w = 0, l = 0; for (const x of out) if (Math.abs(x.t - t) < 0.2) { if (cuts.includes(x.t)) continue; const q = 1 - Math.abs(x.t - t) / 0.2; s += x.m * q; l += x.light * q; w += q; } if (w) { m[i] = s / w; light[i] = l / w; } }
    const top = Float32Array.from(m).sort()[Math.floor(N * 0.95)] || 1;
    /* sudden sounds in the clip count too: a shot, a clap, a landing */
    const snd = new Float32Array(N);
    if (rt.peaks) { const p = (i) => rt.peaks[Math.round(i * 5)] || 0; for (let i = 0; i < N; i++) { let bg = 0; for (let j = 3; j <= 12; j++) bg += p(i - j) || 0; snd[i] = Math.max(0, Math.max(p(i), rt.peaks[Math.round(i * 5) + 2] || 0) - (bg / 10) * 1.15); } const st = Float32Array.from(snd).sort()[Math.floor(N * 0.98)] || 1; for (let i = 0; i < N; i++) snd[i] = st > 0.03 ? Math.min(1, snd[i] / st) : 0; }
    const score = new Float32Array(N), lively = clamp(top / 0.05, 0.25, 1);
    for (let i = 0; i < N; i++) { const now = Math.min(1.2, m[i] / top), next = Math.min(1.2, (m[Math.min(N - 1, i + 3)] || 0) / top); score[i] = (now + 0.7 * Math.max(0, now - next)) * lively * 0.7 + snd[i] * 0.6; if (light[i] < 0.03) score[i] *= 0.1; }
    rt.motion = { score, cuts, lively };
    return rt.motion;
  },

  /* what there is to work with: each main clip as the person trimmed it */
  sources() {
    const main = clipsOn(mainTrack().id).filter((c) => c.type === 'media' && MEDIA.has(c.assetId));
    if (main.length && P.auto && main.every((c) => c.auto)) return P.auto.src.filter((s) => MEDIA.has(s.assetId));
    return main.map((c) => { const a = assetOf(c); return a.kind === 'image' ? { assetId: a.id, still: true, keep: this.dress(c) } : { assetId: a.id, from: c.srcIn, to: Math.min(a.duration, c.srcIn + srcLen(c)), marks: (c.marks || []).filter((m) => !m.beat && !m.auto).map((m) => m.s), keep: this.dress(c) }; });
  },
  /* color, effects and framing the person already gave a clip stay with it */
  dress: (c) => ({ fx: clone(c.fx.filter((f) => !Object.keys(c.kf).some((k) => k.startsWith(`fx.${f.id}.`)))), fit: c.fit, flip: c.flip, muted: c.muted, x: c.x, y: c.y, rot: c.rot, scale: c.scale }),
  music() {
    const list = P.clips.filter((c) => trackOf(c) && trackOf(c).kind === 'audio' && !c.voice && assetOf(c) && !assetOf(c).sfx && MEDIA.has(c.assetId));
    return clipById(this.pick) && list.includes(clipById(this.pick)) ? clipById(this.pick) : list.sort((a, b) => b.dur - a.dur)[0] || null;
  },

  /* moments worth landing on a beat */
  moments(src, seen) {
    const out = [];
    src.forEach((s, r) => {
      if (s.still) return;
      const { score } = seen.get(s.assetId), a = Math.ceil(s.from * 10) + 2, b = Math.floor(s.to * 10) - 3;
      for (let i = a; i <= b; i++) {
        let top = true; for (let j = Math.max(a, i - 6); j <= Math.min(b, i + 6); j++) if (score[j] > score[i] || (score[j] === score[i] && j < i)) { top = false; break; }
        if (top) out.push({ r, s: i / 10, score: score[i] });
      }
      for (const m of s.marks || []) if (m > s.from && m < s.to) out.push({ r, s: m, score: 2.5, marked: true });
    });
    return out;
  },

  /* ----- the plan: where the cuts go ----- */
  shots(song, t0, total, power) {
    const beats = song.beats.map((b) => ({ ...b, x: b.t - t0 })).filter((b) => b.x > 0.05 && b.x < total - 0.25), drop = song.drop >= 0 ? song.beats[song.drop].t - t0 : -1;
    const out = []; let start = 0, i = 0;
    while (i < beats.length) {
      const here = beats[i], heat = clamp(here.lift + (power - 0.5) * 0.9, 0, 1), toDrop = drop - start;
      let want = (2.4 - heat * 1.75) * [1, 1, 0.62, 1.35, 1, 0.8][(out.length + this.version) % 6];
      if (toDrop > 0.2 && toDrop < song.period * 4.2) want = Math.max(song.period * 0.9, toDrop / 3); // cuts speed up into the drop
      if (drop >= 0 && Math.abs(start - drop) < 0.06) want = Math.max(1.6, song.period * 4); // and the drop gets room
      let pick = null, cost = 1e9;
      for (let j = i; j < beats.length && beats[j].x - start < 5.2; j++) {
        const len = beats[j].x - start; if (len < 0.42) continue;
        const c = Math.abs(Math.log(len / want)) - 0.22 * beats[j].hit - (beats[j].one ? 0.3 : 0) + (drop > start + 0.1 && beats[j].x > drop + 0.05 ? 9 : 0) - (Math.abs(beats[j].x - drop) < 0.06 ? 3 : 0);
        if (c < cost) { cost = c; pick = j; }
      }
      if (pick === null) break;
      out.push(this.shot(start, beats[pick].x, beats, heat, drop)); start = beats[pick].x; i = pick + 1;
    }
    if (total - start > 0.5 || !out.length) out.push(this.shot(start, total, beats, 0.3, drop)); else { const z = out[out.length - 1]; Object.assign(z, this.shot(z.a, total, beats, z.heat, drop)); }
    return out;
  },
  /* one shot, and the beat inside it that the action should land on */
  shot(a, b, beats, heat, drop) {
    const L = b - a, isDrop = drop >= 0 && Math.abs(a - drop) < 0.06;
    const inside = beats.filter((x) => x.x > a + L * 0.28 && x.x < a + L * 0.72).sort((x, y) => y.hit + (y.one ? 0.2 : 0) - x.hit - (x.one ? 0.2 : 0));
    const hit = isDrop ? 0.034 : L > 0.95 && inside.length ? inside[0].x - a : L * 0.35;
    return { a, b, L, hit, heat, isDrop, real: L > 0.95 && !!inside.length || isDrop, weight: (isDrop ? 3 : 0) + heat + (L > 0.95 ? 0.4 : 0) };
  },
  /* the speed shape: rush in, slow on the hit, rush out. Handles are [where, speed, how it moves on] */
  ramp(sh, m, power) {
    const u = sh.hit / sh.L, k = clamp(sh.heat * 0.6 + power * 0.5, 0, 1);
    if (!this.opt.ramps || sh.L < 0.95 || (m.score < this.GOOD && !m.marked)) return [[0, sh.heat < 0.3 && sh.L > 1.4 ? 0.7 : 1, 'line'], [1, sh.heat < 0.3 && sh.L > 1.4 ? 0.7 : 1, 'line']];
    const fast = 1.6 + 1.7 * k, slow = 0.62 - 0.2 * k, w = clamp(0.16 / sh.L, 0.05, 0.14);
    if (sh.isDrop) return [[0, slow, 'line'], [0.02, slow, 'line'], [0.45, slow, 'smooth'], [1, 1 + 0.9 * k, 'line']];
    return [[0, fast, 'line'], [Math.max(0.04, u - w * 1.8), fast, 'smooth'], [u, slow, 'line'], [Math.min(0.9, u + clamp(0.38 / sh.L, 0.1, 0.3)), slow, 'smooth'], [1, 1 + 1.1 * k, 'line']];
  },
  area(pts, L, a, b) { const f = { sp: Speed.expand(pts).map(([u, s]) => [u * L, s]) }; return integrate(f, a, b); },

  /* ----- putting it together ----- */
  async run(style) {
    const src = this.sources(), songClip = this.music();
    if (!src.length) return UI.toast('Add some videos or photos first');
    if (!songClip && !style) return UI.toast('Add a song first');
    Player.pause();
    const seen = new Map(), power = style && style.power !== undefined ? style.power : this.opt.power;
    try {
      UI.busy('Listening to the song'); await sleep(40);
      const videos = [...new Set(src.filter((s) => !s.still).map((s) => s.assetId))];
      let room = src.reduce((t, s) => t + (s.still ? 2.2 : (s.to - s.from) / 1.3), 0);
      let song = songClip && await this.song(songClip);
      if (songClip && !song && !style) { UI.busy(null); return UI.toast('No steady beat found in that song. Try another one.'); }
      for (let i = 0; i < videos.length; i++) { const say = (p) => UI.busy(`Watching video ${i + 1} of ${videos.length}\n${Math.round(clamp(p, 0, 1) * 100)}%`); say(0); seen.set(videos[i], await this.watch(P.assets[videos[i]], say)); }
      UI.busy('Putting it together'); await sleep(40);
      /* a short edit full of good moments beats a long one with filler */
      const good = this.moments(src, seen).filter((m) => m.score >= this.GOOD).length;
      if (!this.opt.whole) room = Math.min(room, Math.max(12, good * 2.3 + (src.length - src.filter((s) => !s.still).length) * 2.2));

      /* how long, and which part of the song */
      let t0 = 0, total = Math.min(room, 45);
      if (song) {
        const c = songClip, D = assetOf(c).duration, trimmed = P.auto && c.auto ? !!P.auto.trimmed : c.srcIn > 0.2 || c.dur < Math.min(D, 1e9) - 1.5;
        const own = P.auto && c.auto ? P.auto.song : { from: c.srcIn, len: c.dur };
        this.songWas = { ...own, trimmed };
        const avail = trimmed ? own.len : D;
        total = Math.min(avail, room, this.opt.whole ? 1e9 : trimmed ? 1e9 : 60);
        t0 = trimmed ? own.from : 0;
        const ones = song.beats.filter((b) => b.one);
        if (!trimmed && total < D - 2 && ones.length > 2) {
          /* the drop about a third of the way in, else the liveliest stretch */
          const heat = (s) => { const b = song.beats.filter((x) => x.t >= s && x.t < s + total); return b.reduce((q, x) => q + x.e, 0) / (b.length || 1); };
          const fits = ones.filter((b) => b.t + total <= D + 0.1);
          if (song.drop >= 0) { const d = song.beats[song.drop].t; t0 = (fits.slice().sort((x, y) => Math.abs(d - x.t - total * 0.33) - Math.abs(d - y.t - total * 0.33))[0] || { t: 0 }).t; }
          else t0 = (fits.sort((x, y) => heat(y.t) - heat(x.t))[0] || { t: 0 }).t;
        }
        const last = song.beats.filter((b) => b.one && b.t - t0 <= total + 0.05 && b.t - t0 > 2).pop();
        if (last && total < avail - 0.6) total = last.t - t0; // finish on a bar
      } else song = this.pulse(total, style && style.bpm ? style.bpm : 100);

      const plan = this.shots(song, t0, total, power), built = this.fill(plan, src, seen, power);
      if (!built.length) { UI.busy(null); return UI.toast('These clips are too short to work with. Add longer ones.'); }
      total = built[built.length - 1].sh.b;
      pushUndo();
      P.auto = { src: clone(src), song: this.songWas ? { from: this.songWas.from, len: this.songWas.len } : null, trimmed: this.songWas && this.songWas.trimmed };
      P.ripple = true;
      const main = mainTrack().id;
      P.clips = P.clips.filter((c) => c.trackId !== main && !c.autoLayer);
      built.forEach((x, i) => P.clips.push(this.clip(x, i, src, main, power, style, built.length)));
      if (songClip) {
        Object.assign(songClip, { start: 0, srcIn: t0, dur: Math.min(total, assetOf(songClip).duration - t0), sp: [[0, 1]], reverse: false, auto: true, fadeOut: t0 + total < assetOf(songClip).duration - 0.5 ? Math.min(1.4, total / 6) : songClip.fadeOut });
        delete songClip.spEdit;
        songClip.marks = [...(songClip.marks || []).filter((m) => !m.auto && !m.beat), ...built.filter((x) => x.sh.real).map((x) => ({ id: uid('m'), s: t0 + x.sh.a + x.sh.hit, auto: true }))];
      }
      if (style && style.after) style.after(total);
      packMain();
      UI.busy(null); UI.sel = null; UI.closePanel(); changed();
      Player.seek(0);
      const hits = built.filter((x) => x.sh.real).length;
      this.last = `${built.length} cuts, ${hits} moments landed on beats${songClip ? `, ${song.bpm} BPM` : ''}`;
      UI.toast(this.last + '. Press play.');
      return true;
    } catch (e) { UI.busy(null); console.error(e); Loader.note('auto sync: ' + e.message); UI.toast('Auto sync couldn’t finish. Your edit has not changed.'); }
  },
  /* give every shot its moment: the strongest moments go to the strongest beats, clips keep roughly their order, and no footage is used twice */
  fill(plan, src, seen, power) {
    const list = this.moments(src, seen), used = src.map(() => []), total = plan[plan.length - 1].b, R = src.length;
    const rnd = (() => { let s = 1 + this.version * 7919; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const wobble = this.version ? 0.5 : 0.001;
    const gap = (r, s) => { const S = src[r], cuts = seen.get(S.assetId).cuts; let lo = S.from, hi = S.to; for (const t of cuts) { if (t <= s && t > lo) lo = t + 0.02; if (t > s && t < hi) hi = t - 0.02; } for (const [a, b] of used[r]) { if (s > a - 0.02 && s < b + 0.02) return null; if (b <= s && b > lo) lo = b; if (a >= s && a < hi) hi = a; } return [lo, hi]; };
    const got = plan.map(() => null), order = plan.map((sh, i) => [sh, i]).sort((x, y) => y[0].weight - x[0].weight);
    const place = (sh, i, m, slack) => {
      const g = gap(m.r, m.s); if (!g) return null;
      let pts = this.ramp(sh, m, power), A = this.area(pts, sh.L, 0, sh.hit), B = this.area(pts, sh.L, sh.hit, sh.L), s = m.s;
      if (g[1] - g[0] < (A + B) * slack) return null;
      let k = Math.min(1, (g[1] - g[0] - 0.02) / (A + B)); // not enough footage for the full rush: a gentler one
      if (pts.some((p) => p[1] * k < 0.3)) return null;
      if (k < 1) { pts = pts.map(([u, v, h]) => [u, v * k, h]); A *= k; B *= k; }
      const from = clamp(s - A, g[0], g[1] - A - B); // slide a little if one side is short
      return { pts, from, len: A + B, off: Math.abs(from + A - s) };
    };
    const near = (r, i) => ((got[i - 1] && got[i - 1].r === r) || (got[i + 1] && got[i + 1].r === r) ? 1 : 0);
    for (const [sh, i] of order) {
      let best = null, top = -1e9;
      const mid = (sh.a + sh.b) / 2 / total;
      for (const m of list) {
        const p = place(sh, i, m, 0.55); if (!p) continue;
        const v = Math.min(1.6, m.score) * (0.6 + sh.weight * 0.35) + (m.marked ? 2 : 0) - (R > 1 ? 0.5 * near(m.r, i) : 0) - 0.8 * Math.abs((m.r + 0.5) / R - mid) - p.off * 1.4 + rnd() * wobble;
        if (v > top) { top = v; best = { ...p, r: m.r, m }; }
      }
      src.forEach((S, r) => { if (!S.still) return; const v = 0.75 - 1.6 * used[r].length - 0.8 * Math.abs((r + 0.5) / R - mid) - 0.4 * near(r, i) - (sh.L > 2.6 ? 0.4 : 0) + rnd() * wobble; if (v > top) { top = v; best = { r, still: true }; } });
      if (!best) { // nothing lively left: any unused stretch
        let room = 0;
        src.forEach((S, r) => { if (S.still) return; for (let s = S.from + 0.1; s < S.to; s += 0.25) { const g = gap(r, s); if (g && g[1] - g[0] > room) { room = g[1] - g[0]; best = { r, plain: g }; } } });
        if (best && room > 0.3 * sh.L) { const v = Math.min(1, (room - 0.02) / sh.L); best = { r: best.r, from: best.plain[0], len: v * sh.L, pts: [[0, v, 'line'], [1, v, 'line']], m: null }; } else best = null;
      }
      if (!best) continue;
      if (best.still) used[best.r].push([-1, -1]); else used[best.r].push([best.from, best.from + best.len]);
      got[i] = best;
    }
    /* a shot that found nothing is absorbed by the one before it, so there is never a gap */
    const out = [];
    plan.forEach((sh, i) => { if (got[i]) out.push({ sh: { ...sh }, ...got[i] }); });
    for (const x of out) if (!x.m || (x.m.score < this.GOOD && !x.m.marked)) x.sh.real = false;
    return this.close(out);
  },
  /* close any gap by letting the previous shot (or, at the start, the next one) run longer at a slower speed */
  close(list) {
    const out = [];
    for (const x of list) {
      const p = out[out.length - 1], from = p ? p.sh.b : 0;
      if (x.sh.a > from + 1e-6) {
        if (!p) { const d = x.sh.a - from, L = x.sh.b - from; if (x.pts) x.pts = [[0, x.len / L, 'line'], [1, x.len / L, 'line']]; x.sh = { ...x.sh, a: from, L, hit: x.sh.hit + d, real: false }; }
        else { const L = x.sh.a - p.sh.a; if (p.pts) { const v = p.len / L; p.pts = [[0, v, 'line'], [1, v, 'line']]; } p.sh = { ...p.sh, b: x.sh.a, L, real: false }; }
      }
      out.push(x);
    }
    return out;
  },
  clip(x, i, src, track, power, style, count) {
    const S = src[x.r], sh = x.sh, k = S.keep || {}, base = k.scale || 1;
    const c = makeClip({ ...clone(k), fx: clone(k.fx || []).map((f) => ({ ...f, id: uid('f') })), assetId: S.assetId, trackId: track, start: sh.a, dur: sh.L, auto: true, vol: this.music() ? 0.18 : 1, fadeIn: 0.03, fadeOut: 0.03 });
    const hot = sh.heat * 0.6 + power * 0.5;
    if (!x.still) {
      c.srcIn = x.from;
      const sp = Speed.expand(x.pts).map(([u, s]) => [u * sh.L, s]);
      c.sp = sp;
      const room = P.assets[S.assetId].duration - 0.01 - c.srcIn, need = srcLen(c);
      if (need > room) c.sp = sp.map(([t, s]) => [t, (s * room) / need]);
      c.spEdit = { sig: Speed.sig(c), pts: x.pts.map((p) => p.slice()) };
      if (sh.real && x.m) c.marks = [{ id: uid('m'), s: srcTime(c, sh.hit), auto: true }];
    }
    /* the picture breathes: a bump on the hit, or a slow push when it is calm */
    const T = (t, v, e = 'easeOut') => ({ t: clamp(t, 0, sh.L), v: v * base, e });
    if (x.still) c.kf.scale = i % 2 ? [T(0, 1.16, 'easeInOut'), T(sh.L, 1.02)] : [T(0, 1.02, 'easeInOut'), T(sh.L, 1.16)];
    else if (sh.real && hot > 0.45) { const p = sh.isDrop ? 0.16 : 0.05 + 0.05 * hot; c.kf.scale = [T(0, 1, 'linear'), T(sh.hit - 0.05, 1, 'easeOut'), T(sh.hit + 0.04, 1 + p, 'easeOut'), T(sh.hit + 0.42, 1, 'linear')].filter((q, j, l) => !j || q.t > l[j - 1].t + 0.01); }
    else if (sh.L > 1.4) c.kf.scale = [T(0, 1, 'linear'), T(sh.L, 1.06)];
    /* most cuts are clean; a few get a move */
    const trans = style && style.trans;
    if (i) {
      if (trans) { const t = trans[i % trans.length]; if (t) c.trIn = { type: t[0], d: Math.min(t[1], sh.L * 0.5) }; }
      else if (sh.isDrop) c.trIn = { type: 'flash', d: 0.22 };
      else if (hot > 0.72 && i % 5 === 2 && sh.L > 0.6) c.trIn = { type: i % 2 ? 'zoomIn' : 'whipLeft', d: 0.2 };
      else if (hot < 0.3 && sh.L > 1.5) c.trIn = { type: 'dissolve', d: 0.4 };
    }
    if (i === count - 1 && sh.L > 1) { c.animOut = 'fade'; c.animDur = Math.min(0.8, sh.L / 2); }
    return c;
  },
  panel(b) {
    const src = this.sources(), v = src.filter((s) => !s.still).length, ph = src.length - v, song = this.music();
    const songs = P.clips.filter((c) => trackOf(c) && trackOf(c).kind === 'audio' && assetOf(c) && !assetOf(c).sfx && !c.voice);
    const ready = src.length && song;
    b.append(h('div', { class: 'pair ready' },
      h('div', null, h('span', null, 'Your clips'), src.length ? h('b', null, [v ? `${v} ${v === 1 ? 'video' : 'videos'}` : '', ph ? `${ph} ${ph === 1 ? 'photo' : 'photos'}` : ''].filter(Boolean).join(', ')) : btn('Add videos', () => UI.pick('fileMedia', 'main'), 'primary')),
      h('div', { class: 'gap' }, icon('beat')),
      h('div', null, h('span', null, 'Your song'), !song ? btn('Add song', () => UI.pick('fileAudio', 'music'), 'primary') : songs.length > 1 ? h('select', { 'aria-label': 'Song', onchange: (e) => { this.pick = e.target.value; } }, songs.map((c) => h('option', { value: c.id, selected: c === song }, assetOf(c).name))) : h('b', null, assetOf(song).name))));
    b.append(note('Finds the action in your videos and the beats, build-ups and drops in your song, then cuts and speed-ramps everything into place. Markers you’ve put on videos are used first.'));
    const go = btn(P.auto && src.length && clipsOn(mainTrack().id).every((c) => c.auto) ? 'Try another version' : 'Sync it', () => { if (P.auto && clipsOn(mainTrack().id).every((c) => c.auto)) { this.version++; const t = TEMPLATES.find((q) => q.id === P.auto.tpl); if (t) return Templates.build(t, true); } else this.version = 0; this.run(); }, 'primary');
    go.disabled = !ready;
    b.append(h('div', { class: 'solo' }, go));
    if (this.last && P.auto) b.append(note(this.last + '. Tap any clip, then Speed, to fine-tune its curve.'));
    b.append(heading('Fine-tune'), slider('Energy', { min: 0, max: 1, step: 0.05, fmt: fmtPct, def: 0.5, get: () => this.opt.power, set: (x) => { this.opt.power = x; } }),
      h('div', { class: 'duo' }, btn('Speed ramps', () => { this.opt.ramps = !this.opt.ramps; UI.renderPanel(); }, this.opt.ramps ? 'on' : ''), btn('Whole song', () => { this.opt.whole = !this.opt.whole; UI.renderPanel(); }, this.opt.whole ? 'on' : '')),
      note('To choose the part of the song yourself, trim the song first.'));
  }
};
