/* ---------- project screens and start-up ---------- */
let Downloads = null;

/* replace the project. Old files are deleted only after the new project is safely written. */
async function startEmpty() {
  Player.pause();
  const old = Object.keys(P.assets);
  P = newProject('My edit', P.aspect);
  hist.undo.length = 0; hist.redo.length = 0;
  for (const id of old) { const rt = MEDIA.get(id); if (rt) URL.revokeObjectURL(rt.url); MEDIA.delete(id); }
  Pool.clear();
  Player.t = 0; UI.sel = null; MONT.skip.clear(); UI.closePanel();
  Saver.media = ''; UI.saveState();
  changed();
  if (await Saver.now()) await cleanupStorage();
}
/* remove stored files no project uses any more */
async function cleanupStorage() {
  try {
    for (const id of await Store.keys('blobs')) if (!P.assets[id]) await Store.del('blobs', id);
    const used = new Set(P.clips.flatMap((c) => c.fx.map((f) => (f.type === 'lut' ? 'lut:' + f.lut : ''))));
    for (const k of await Store.keys('kv')) if (String(k).startsWith('lut:') && !used.has(k)) await Store.del('kv', k);
  } catch (e) { /* leftovers only take up space; they are retried next time */ }
}
async function loadDemo() {
  UI.busy('Setting up the demo');
  try { await buildDemo(); }
  catch (e) { UI.toast('The demo could not be built: ' + e.message); }
  UI.busy(null);
  changed(); Player.seek(0);
}
async function saveFile(blob, filename) {
  const downloads = Downloads && await Downloads;
  if (downloads) return downloads.save({ filename, data: blob });
  if (window.claude) throw new Error('Saving isn’t available in this view. Open your Cutroom link in Safari, signed in to Claude.');
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a); a.click(); a.remove();
  return { status: 'saved' };
}

const Modals = {
  open(title, build) {
    Player.pause(); UI.closePanel();
    $('modalTitle').textContent = title;
    $('modal').hidden = false;
    $('modalClose').hidden = false;
    const body = $('modalBody');
    body.replaceChildren(); body.scrollTop = 0;
    build(body);
  },
  close() {
    if (Exporter.running) Exporter.cancel();
    $('modal').hidden = true;
    $('modalBody').replaceChildren();
    Player.dirty = true;
  },
  project() {
    this.open('Project', (b) => {
      const again = () => this.project();
      const name = h('input', { type: 'text', 'aria-label': 'Project name' });
      name.value = P.name;
      name.addEventListener('change', () => { edit(() => { P.name = name.value.trim() || 'My edit'; }); });
      const confirm = (label, ask, run) => {
        let armed = false;
        const el = btn(label, () => {
          if (!armed) { armed = true; el.textContent = ask; el.classList.add('danger'); return; }
          this.close(); run();
        });
        return el;
      };
      b.append(heading('Name'), name,
        heading('Shape'), chips([['9:16', '9:16 Shorts, Reels'], ['16:9', '16:9 YouTube'], ['1:1', '1:1 Square'], ['4:5', '4:5 Feed']], P.aspect, (v) => { edit(() => { P.aspect = v; }); again(); }),
        heading('Frame rate'), chips([[30, '30 fps'], [60, '60 fps']], P.fps, (v) => { edit(() => { P.fps = v; }); again(); }),
        heading('Timeline'), line(btn('Magnetic main track', () => { edit(() => { P.ripple = !P.ripple; packMain(); }); again(); }, P.ripple ? 'on' : '')),
        note('When on, clips on the main track close up gaps on their own.'),
        heading('How to edit'),
        note('Tap a clip to select it, then use the bar at the bottom. Drag the yellow handles to trim. Hold a clip, then drag to move it. Swipe the timeline to scrub and pinch it to zoom. Drag the preview to move the selected picture.'),
        heading('Start over'), line(
          confirm('Start a new empty project', 'Tap again to erase this project', () => startEmpty()),
          confirm('Load the demo edit', 'Tap again to replace this project', async () => { await startEmpty(); await loadDemo(); })),
        note('Your project and clips are saved in this browser on this phone only. iOS can clear that storage, so export the videos you want to keep.'),
        h('claude-share'));
    });
  },
  export() {
    if (!projectDuration()) return UI.toast('Add something to the timeline first');
    const opt = { res: 1080, fps: P.fps, quality: 'standard' };
    const draw = () => this.open('Export', (b) => {
      const [w, ht] = exportSize(opt.res);
      const mb = ((fitBitrate(exportBitrate(w, ht, opt.fps, opt.quality), projectDuration()) + 192000) * projectDuration()) / 8 / 1e6;
      const set = (k) => (v) => { opt[k] = v; draw(); };
      b.append(heading('Size'), chips([[720, '720p'], [1080, '1080p'], [2160, '4K']], opt.res, set('res')),
        heading('Frame rate'), chips([[30, '30 fps'], [60, '60 fps']], opt.fps, set('fps')),
        heading('Quality'), chips([['standard', 'Standard'], ['high', 'High']], opt.quality, set('quality')),
        note(`${w} × ${ht}, ${fmtTime(projectDuration())} long, up to about ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB. 4K needs a recent iPhone.`),
        line(btn('Export video', () => this.runExport(opt), 'primary')));
    });
    draw();
  },
  url: '',
  async runExport(opt) {
    AudioEngine.ensure();
    const body = $('modalBody');
    const fill = h('i'), status = note('Starting');
    body.replaceChildren(h('div', { class: 'bar' }, fill), status, note('Keep this screen open until it finishes.'),
      line(btn('Cancel', () => { Exporter.cancel(); this.export(); })));
    /* false once this screen was closed or replaced */
    const here = () => fill.isConnected && !$('modal').hidden;
    try {
      const out = await Exporter.run(opt, (p, text) => { fill.style.width = Math.round(p * 100) + '%'; status.textContent = `${text} (${Math.round(p * 100)}%)`; });
      if (!here()) return;
      const filename = (P.name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'My edit') + '.' + out.ext;
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = URL.createObjectURL(out.blob);
      body.replaceChildren(
        h('video', { class: 'result', src: this.url, controls: true, playsinline: true, preload: 'metadata' }),
        note(`${out.w} × ${out.h}, ${out.fps} fps, ${(out.blob.size / 1e6).toFixed(1)} MB`),
        line(btn('Save video', async () => {
          try { await saveFile(out.blob, filename); UI.toast('Saved'); }
          catch (e) {
            if (e.code === 'declined') return;
            const why = { too_large: 'That file is too large to save here. Export at a smaller size.', rate_limited: 'Too many saves in a row. Wait a moment, then tap Save again.' };
            UI.toast(why[e.code] || e.message || 'Could not save here');
          }
        }, 'primary'), btn('Back to editing', () => this.close())),
        note('If it lands in the Files app, open it there, tap Share, then Save Video to put it in Photos.'));
    } catch (e) {
      if (e.cancelled || !here()) return;
      console.error(e);
      body.replaceChildren(note('Export failed: ' + e.message), line(btn('Try again', () => this.export(), 'primary')));
    }
  }
};

Player.resync = function () {
  if (!this.playing || !this.armed || !this.useCtx) return;
  const t = this.clock();
  this.startT = t; this.startWhen = AudioEngine.ctx.currentTime + 0.05;
  AudioEngine.start(this.startT, this.startWhen);
};

/* ---------- opening the saved project ---------- */
const num = (v, d) => (Number.isFinite(v) ? v : d);
/* turn saved text into a project that is safe to run; throws if it is beyond repair */
function readProject(text) {
  const raw = JSON.parse(text);
  if (!raw || !Array.isArray(raw.clips) || !Array.isArray(raw.tracks) || !raw.assets || typeof raw.assets !== 'object') throw new Error('not a project');
  const p = Object.assign(newProject(), raw);
  if (!ASPECTS[p.aspect]) p.aspect = '9:16';
  p.fps = num(p.fps, 30);
  p.tracks = raw.tracks.filter((t) => t && t.id && (t.kind === 'video' || t.kind === 'audio'));
  for (const t of newProject().tracks) if (!p.tracks.some((o) => o.id === t.id)) p.tracks.push(t);
  if (!p.tracks.some((t) => t.main)) p.tracks.find((t) => t.id === 'v1').main = true;
  for (const [id, a] of Object.entries(p.assets)) { if (!a || !a.kind) delete p.assets[id]; else a.id = id; }
  p.clips = raw.clips.filter((c) => c && typeof c === 'object').map((c) => {
    const n = makeClip(c);
    n.start = Math.max(0, num(c.start, 0)); n.dur = Math.max(0.05, num(c.dur, 3)); n.srcIn = Math.max(0, num(c.srcIn, 0));
    if (!Array.isArray(n.sp) || !n.sp.length || !n.sp.every((s) => Array.isArray(s) && num(s[0], null) !== null && s[1] > 0)) n.sp = [[0, 1], [n.dur, 1]];
    if (!n.kf || typeof n.kf !== 'object') n.kf = {};
    if (!Array.isArray(n.fx)) n.fx = [];
    if (!Array.isArray(n.afx)) n.afx = [];
    if (n.type === 'text') n.text = Object.assign({}, TEXT_DEFAULT, n.text);
    if (!p.tracks.some((t) => t.id === n.trackId)) n.trackId = n.type === 'media' && p.assets[n.assetId] && p.assets[n.assetId].kind === 'audio' ? 'a1' : 'v1';
    return n;
  });
  p.markers = (Array.isArray(raw.markers) ? raw.markers : []).filter((m) => m && Number.isFinite(m.t)).sort((a, b) => a.t - b.t);
  return p;
}
async function loadProject(p) {
  P = p;
  UI.busy('Opening your project');
  for (const meta of Object.values(P.assets)) {
    try {
      const blob = await Store.get('blobs', meta.id);
      if (blob) await loadRuntime(meta, blob);
    } catch (e) { console.warn('could not load', meta.name, e); } // shown as missing on the timeline
  }
  for (const c of P.clips) for (const f of c.fx) if (f.type === 'lut' && !LUTS.has(f.lut)) {
    try { const l = await Store.get('kv', 'lut:' + f.lut); if (l) LUTS.set(f.lut, l); } catch (e) { /* the look is skipped */ }
  }
  const missing = Object.values(P.assets).filter((a) => !MEDIA.has(a.id));
  if (missing.length) { Saver.media = `${missing.length} ${missing.length === 1 ? 'file is' : 'files are'} missing. Tap Add and pick ${missing.length === 1 ? 'it' : 'them'} again to reconnect.`; UI.saveState(); }
}
/* a question that must be answered before anything else happens */
function startChoice(title, text, choices) {
  UI.busy(null);
  return new Promise((res) => {
    Modals.open(title, (b) => b.append(note(text), line(...choices.map(([label, value, cls]) => btn(label, () => { Modals.close(); res(value); }, cls)))));
    $('modalClose').hidden = true;
  });
}
async function openSaved() {
  let saved;
  try { saved = await Store.get('kv', 'project'); }
  catch (e) {
    /* We can't tell whether there is a project, so nothing may be written over it. */
    await startChoice('Can’t open your project', 'Cutroom could not read its storage on this phone. Your saved work has not been touched. Trying again usually fixes it.',
      [['Try again', 'retry', 'primary'], ['Use without saving', 'skip']]).then((v) => { if (v === 'retry') { location.reload(); return new Promise(() => {}); } return v; });
    Saver.disable('nostore');
    await loadDemo();
    return;
  }
  if (saved !== undefined) {
    let p = null;
    try { p = readProject(saved); } catch (e) { console.warn(e); }
    if (p) return loadProject(p);
    const v = await startChoice('Your project is damaged', 'The saved project can’t be read. A copy of it is kept before anything new is started.',
      [['Try again', 'retry'], ['Keep a copy and start over', 'over', 'primary']]);
    if (v === 'retry') { location.reload(); return new Promise(() => {}); }
    try { await Store.put('kv', 'damaged-' + Date.now(), saved); }
    catch (e) { Saver.disable('nostore'); }
  }
  await loadDemo();
}

async function main() {
  if (window.claude && window.claude.use) Downloads = window.claude.use('downloads').catch(() => null);
  UI.busy('Opening');
  try { Player.init($('view')); } catch (e) { UI.busy(e.message + '. Open this page in Safari on iOS 16 or later.'); return; }
  UI.init();
  P = newProject();
  /* only the newest open copy may save, so two tabs can't overwrite each other */
  if (navigator.locks) navigator.locks.request('cutroom-editor', { steal: true }, () => new Promise(() => {})).catch(() => Saver.disable('tab'));
  Saver.hold = true;
  await openSaved();
  Saver.hold = false;
  Saver.now();
  UI.busy(null);
  UI.refresh();
  if (document.fonts) {
    const redraw = () => { if (Player.r) { Player.r.texts.forEach((e) => { e.sig = ''; }); Player.dirty = true; } };
    Promise.all(Object.keys(FONTS).map((f) => document.fonts.load(`${FONT_WEIGHT[f] || 400} 40px '${f}'`).catch(() => {}))).then(redraw);
    document.fonts.addEventListener('loadingdone', redraw);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (!AudioEngine.tap) Player.pause(); // a real-time recording notices this itself
    Saver.now();
  });
  window.addEventListener('pagehide', () => Saver.now());
}
main().catch((e) => { UI.busy('Something went wrong while starting: ' + e.message); console.error(e); });
