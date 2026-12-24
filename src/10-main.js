/* ---------- project screens and start-up ---------- */
let Downloads = null;

function startEmpty() {
  Player.pause();
  const old = Object.keys(P.assets);
  P = newProject('My edit', P.aspect);
  hist.undo.length = 0; hist.redo.length = 0;
  for (const id of old) { const rt = MEDIA.get(id); if (rt) URL.revokeObjectURL(rt.url); MEDIA.delete(id); Store.del('blobs', id); }
  for (const it of Pool.items) { it.v.removeAttribute('src'); it.v.load(); it.v.remove(); }
  Pool.items = [];
  Player.t = 0; UI.sel = null; MONT.skip.clear(); UI.closePanel();
  changed();
}
async function saveFile(blob, filename) {
  if (Downloads) return Downloads.save({ filename, data: blob });
  if (window.claude) throw new Error('Saving isn’t available in this view. Open the page in Safari.');
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a); a.click(); a.remove();
  return { status: 'saved' };
}

const Modals = {
  open(title, build) {
    Player.pause(); UI.closePanel();
    $('modalTitle').textContent = title;
    $('modal').hidden = false;
    $('modalClose').disabled = false;
    const body = $('modalBody');
    body.replaceChildren(); body.scrollTop = 0;
    build(body);
  },
  close() {
    if (Exporter.running) Exporter.stop = true;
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
      let armed = false;
      const fresh = btn('Start a new empty project', () => {
        if (!armed) { armed = true; fresh.textContent = 'Tap again to erase this project'; fresh.classList.add('danger'); return; }
        startEmpty(); this.close();
      });
      b.append(heading('Name'), name,
        heading('Shape'), chips([['9:16', '9:16 Shorts, Reels'], ['16:9', '16:9 YouTube'], ['1:1', '1:1 Square'], ['4:5', '4:5 Feed']], P.aspect, (v) => { edit(() => { P.aspect = v; }); again(); }),
        heading('Frame rate'), chips([[30, '30 fps'], [60, '60 fps']], P.fps, (v) => { edit(() => { P.fps = v; }); again(); }),
        heading('Timeline'), line(btn('Magnetic main track', () => { edit(() => { P.ripple = !P.ripple; packMain(); }); again(); }, P.ripple ? 'on' : '')),
        note('When on, clips on the main track close up gaps on their own.'),
        heading('How to edit'),
        note('Tap a clip to select it, then use the bar at the bottom. Drag the yellow handles to trim. Hold a clip, then drag to move it. Swipe the timeline to scrub and pinch it to zoom. Drag the preview to move the selected picture.'),
        heading('Start over'), line(fresh, btn('Load the demo edit', async () => {
          startEmpty(); this.close(); UI.busy('Setting up the demo');
          await buildDemo(); UI.busy(null); changed(); Player.seek(0);
        })),
        note('Your project and clips are saved in this browser on this phone only. iOS can clear that storage, so export the videos you want to keep.'),
        h('claude-share'));
    });
  },
  export() {
    if (!projectDuration()) return UI.toast('Add something to the timeline first');
    const opt = { res: 1080, fps: P.fps, quality: 'standard' };
    const draw = () => this.open('Export', (b) => {
      const [w, ht] = exportSize(opt.res);
      const mb = ((exportBitrate(w, ht, opt.fps, opt.quality) + 192000) * projectDuration()) / 8 / 1e6;
      const set = (k) => (v) => { opt[k] = v; draw(); };
      b.append(heading('Size'), chips([[720, '720p'], [1080, '1080p'], [2160, '4K']], opt.res, set('res')),
        heading('Frame rate'), chips([[30, '30 fps'], [60, '60 fps']], opt.fps, set('fps')),
        heading('Quality'), chips([['standard', 'Standard'], ['high', 'High']], opt.quality, set('quality')),
        note(`${w} × ${ht}, ${fmtTime(projectDuration())} long, up to about ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB. 4K needs a recent iPhone.`),
        line(btn('Export video', () => this.runExport(opt), 'primary')));
    });
    draw();
  },
  async runExport(opt) {
    AudioEngine.ensure();
    const body = $('modalBody');
    const fill = h('i'), status = note('Starting');
    body.replaceChildren(h('div', { class: 'bar' }, fill), status, note('Keep this screen open until it finishes.'), line(btn('Cancel', () => { Exporter.stop = true; })));
    try {
      const out = await Exporter.run(opt, (p, text) => { fill.style.width = Math.round(p * 100) + '%'; status.textContent = `${text} (${Math.round(p * 100)}%)`; });
      this.last = out;
      const filename = (P.name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'My edit') + '.' + out.ext;
      const url = URL.createObjectURL(out.blob);
      body.replaceChildren(
        h('video', { class: 'result', src: url, controls: true, playsinline: true, preload: 'metadata' }),
        note(`${out.w} × ${out.h}, ${(out.blob.size / 1e6).toFixed(1)} MB`),
        line(btn('Save video', async () => {
          try { await saveFile(out.blob, filename); UI.toast('Saved'); }
          catch (e) { if (e.code !== 'declined') UI.toast(e.message || 'Could not save here'); }
        }, 'primary'), btn('Back to editing', () => this.close())),
        note('If it lands in the Files app, open it there, tap Share, then Save Video to put it in Photos.'));
    } catch (e) {
      if ($('modal').hidden) return;
      body.replaceChildren(note(e.message === 'cancelled' ? 'Export cancelled.' : 'Export failed: ' + e.message), line(btn('Try again', () => this.export(), 'primary')));
    }
  }
};

Player.resync = function () {
  if (!this.playing || !this.armed || !this.useCtx) return;
  const t = this.clock();
  this.startT = t; this.startWhen = AudioEngine.ctx.currentTime + 0.05;
  AudioEngine.start(this.startT, this.startWhen);
};

async function main() {
  if (window.claude && window.claude.use) window.claude.use('downloads').then((d) => { Downloads = d; }).catch(() => {});
  UI.busy('Opening');
  await Store.open();
  try { Player.init($('view')); } catch (e) { UI.busy(e.message + '. Open this page in Safari on iOS 16 or later.'); return; }
  UI.init();
  let restored = false;
  try {
    const saved = await Store.get('kv', 'project');
    if (saved) {
      P = JSON.parse(saved);
      UI.busy('Opening your project');
      for (const meta of Object.values(P.assets)) {
        const blob = await Store.get('blobs', meta.id);
        if (blob) { try { await loadRuntime(meta, blob); } catch (e) { /* shown as missing on the timeline */ } }
      }
      for (const c of P.clips) for (const f of c.fx) if (f.type === 'lut' && !LUTS.has(f.lut)) { const l = await Store.get('kv', 'lut:' + f.lut); if (l) LUTS.set(f.lut, l); }
      restored = true;
    }
  } catch (e) { restored = false; }
  if (!restored) { UI.busy('Setting up the demo'); await buildDemo(); saveSoon(); }
  UI.busy(null);
  UI.refresh();
  if (document.fonts) {
    const redraw = () => { if (Player.r) { Player.r.texts.forEach((e) => { e.sig = ''; }); Player.dirty = true; } };
    Promise.all(Object.keys(FONTS).map((f) => document.fonts.load(`${FONT_WEIGHT[f] || 400} 40px '${f}'`).catch(() => {}))).then(redraw);
    document.fonts.addEventListener('loadingdone', redraw);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { Player.pause(); Store.put('kv', 'project', JSON.stringify(P)); } });
}
main().catch((e) => { UI.busy('Something went wrong while starting: ' + e.message); console.error(e); });
