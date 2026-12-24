/* ---------- project screens and start-up ---------- */
let Downloads = null;

/* ---------- projects: every launch starts a new one; earlier ones are kept ---------- */
const Projects = {
  others: false,
  /* [{key, p}] newest first; unreadable entries are left alone */
  async list() {
    const out = [];
    for (const key of await Store.keys('kv')) {
      if (!String(key).startsWith('project:')) continue;
      try { out.push({ key, p: readProject(await Store.get('kv', key)) }); } catch (e) { console.warn('unreadable project', key, e); }
    }
    return out.sort((a, b) => b.p.updated - a.p.updated);
  },
  /* drop what the current project holds in memory */
  release() {
    Player.pause(); Segments.forget(); Pool.clear();
    for (const id of Object.keys(P.assets)) {
      const rt = MEDIA.get(id); if (rt) URL.revokeObjectURL(rt.url); MEDIA.delete(id);
      const tex = Player.r.texs.get('img:' + id);
      if (tex) { Player.r.gl.deleteTexture(tex.tex); Player.r.texs.delete('img:' + id); }
    }
    hist.undo.length = 0; hist.redo.length = 0; live = null;
    Player.t = 0; UI.sel = null; MONT.skip.clear(); UI.closePanel();
    Saver.media = ''; UI.saveState();
  },
  /* make sure the current project is written before leaving it */
  async leave() {
    if (Saver.off) return true; // nothing is being saved, and the person has been told
    if (await Saver.now()) return true;
    UI.toast('This project isn’t saved yet, so it stays open. Free some space and try again.');
    return false;
  },
  async fresh() {
    if (!await this.leave()) return;
    const had = P.stored;
    this.release();
    P = newProject('', P.aspect);
    this.others = this.others || had;
    this.remember();
    changed();
  },
  async open(key) {
    if (!await this.leave()) return;
    let next;
    try { next = readProject(await Store.get('kv', key)); }
    catch (e) { return UI.toast('That project could not be opened'); }
    this.release();
    await loadProject(next);
    UI.busy(null);
    Player.t = clamp(P.at || 0, 0, projectDuration());
    this.remember();
    this.others = (await this.list()).some((x) => x.p.id !== P.id);
    changed();
  },
  /* which project to come back to next time */
  remember() { if (!Saver.off) { Saver.current = P.id; Store.put('kv', 'current', P.id).catch(() => {}); } },
  async remove(key) {
    await Store.del('kv', key);
    this.others = (await this.list()).some((x) => x.p.id !== P.id);
    UI.refresh();
    await cleanupStorage();
  }
};
const startEmpty = () => Projects.fresh();
/* remove stored files that no saved project mentions any more */
async function cleanupStorage() {
  if (Saver.off) return;
  try {
    const texts = [JSON.stringify(P)];
    for (const k of await Store.keys('kv')) if (/^(project|damaged-)/.test(String(k))) texts.push(String(await Store.get('kv', k)));
    const used = (id) => texts.some((s) => s.includes(id));
    for (const id of await Store.keys('blobs')) if (!used(String(id).split('#')[0])) await Store.del('blobs', id);
    for (const k of await Store.keys('kv')) if (String(k).startsWith('lut:') && !used(String(k).slice(4))) await Store.del('kv', k);
  } catch (e) { /* leftovers only take up space; they are retried next time */ }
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
    if (Help.ctl) Help.ctl.abort();
    $('modal').hidden = true;
    $('modalBody').replaceChildren();
    Player.dirty = true;
  },
  project() {
    this.open('Project', (b) => {
      const again = () => this.project();
      const saved = h('div', { class: 'plist' });
      this.fillProjects(saved);
      const name = h('input', { type: 'text', 'aria-label': 'Project name' });
      name.value = P.name;
      name.addEventListener('change', () => { edit(() => { P.name = name.value.trim() || 'My edit'; }); });
      b.append(heading('Name'), name,
        heading('Shape'), chips([['9:16', '9:16 Shorts, Reels'], ['16:9', '16:9 YouTube'], ['1:1', '1:1 Square'], ['4:5', '4:5 Feed']], P.aspect, (v) => { edit(() => { P.aspect = v; }); again(); }),
        heading('Frame rate'), chips([[30, '30 fps'], [60, '60 fps']], P.fps, (v) => { edit(() => { P.fps = v; }); again(); }),
        heading('Timeline'), line(btn('Magnetic main track', () => { edit(() => { P.ripple = !P.ripple; packMain(); }); again(); }, P.ripple ? 'on' : '')),
        note('When on, clips on the main track close up gaps on their own.'),
        heading('How to edit'),
        note('Tap a clip to select it, then use the bar at the bottom. Drag the yellow handles to trim. Hold a clip, then drag to move it. Swipe the timeline to scrub and pinch it to zoom. Drag the preview to move the selected picture.'),
        heading('Projects'), line(btn('New project', () => { this.close(); Projects.fresh(); })),
        saved,
        heading('No sound?'), this.soundTest(),
        heading('Something broken?'), this.problemReport(),
        note('Your project and clips are saved in this browser on this phone only. iOS can clear that storage, so export the videos you want to keep.'),
        h('claude-share'));
    });
  },
  /* two ways of making a beep, so a silent phone can be narrowed down */
  soundTest() {
    const tone = () => synth(0.6, (t) => [Math.sin(TAU * 660 * t) * 0.6 * Math.min(1, (0.6 - t) * 20)]);
    const report = note('');
    const show = () => {
      const ctx = AudioEngine.ctx;
      report.textContent = `Editor sound: ${ctx ? ctx.state : 'not started'}. Session: ${navigator.audioSession ? navigator.audioSession.type : 'default'}. Turn the volume up, then tap each button. If only one beeps, tell Claude which.`;
    };
    show();
    return h('div', null, line(
      btn('Beep A', async () => { AudioEngine.audition(tone()); await sleep(300); show(); }),
      btn('Beep B', () => { const a = new Audio(URL.createObjectURL(wavBlob(tone()))); a.play().catch((e) => { report.textContent = 'Beep B was blocked: ' + e.message; }); })), report);
  },
  /* what happened on this phone, to paste into a message to Claude */
  problemReport() {
    const box = h('textarea', { rows: 5, readonly: true, 'aria-label': 'Problem report', hidden: true });
    return h('div', null, line(btn('Copy a problem report', async () => {
      box.value = Loader.report(); box.hidden = false;
      try { await navigator.clipboard.writeText(box.value); UI.toast('Copied. Paste it to Claude.'); } catch (e) { box.select(); UI.toast('Press and hold the text to copy it'); }
    })), box);
  },
  async fillProjects(box) {
    let list = [];
    try { list = (await Projects.list()).filter((x) => x.p.id !== P.id); }
    catch (e) { return box.replaceChildren(note('Earlier projects can’t be read right now.')); }
    if (!list.length) return box.replaceChildren(note('Earlier projects will be listed here.'));
    box.replaceChildren(...list.map(({ key, p }) => {
      const dur = p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
      let armed = false;
      const del = btn('Delete', async () => {
        if (!armed) { armed = true; del.textContent = 'Tap to confirm'; del.classList.add('danger'); return; }
        await Projects.remove(key); this.fillProjects(box);
      });
      return h('div', { class: 'proj' },
        h('div', null, h('b', null, p.name), h('small', null, `${new Date(p.updated || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${fmtTime(dur)} · ${p.clips.length} ${p.clips.length === 1 ? 'clip' : 'clips'}`)),
        btn('Open', () => { this.close(); Projects.open(key); }), del);
    }));
  },
  export() {
    if (!projectDuration()) return UI.toast('Add something to the timeline first');
    if (Loader.busy) return UI.toast('Still loading your files. Try again in a moment.');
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

Player.resync = async function () {
  if (!this.playing || !this.armed) return;
  if (this.useEl) { this.pause(); return this.play(); } // the sound file has to be rendered again
  if (!this.useCtx) return;
  const token = this.token;
  await AudioEngine.prepare();
  if (token === this.token) this.begin(this.clock());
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
/* shows the project at once; its files arrive behind it */
async function loadProject(p) {
  P = p;
  Player.t = clamp(P.at || 0, 0, projectDuration());
  UI.refresh();
  Loader.start(P);
}
/* a question that must be answered before anything else happens */
function startChoice(title, text, choices) {
  UI.busy(null);
  return new Promise((res) => {
    Modals.open(title, (b) => b.append(note(text), line(...choices.map(([label, value, cls]) => btn(label, () => { Modals.close(); res(value); }, cls)))));
    $('modalClose').hidden = true;
  });
}
/* Reopens the project that was open last time. A first visit starts empty. */
async function openStorage() {
  let keys;
  try { keys = await Store.keys('kv'); }
  catch (e) {
    /* We can't tell what is stored, so nothing may be written. */
    await startChoice('Can’t reach your projects', 'Cutroom could not read its storage on this phone. Your saved work has not been touched. Trying again usually fixes it.',
      [['Try again', 'retry', 'primary'], ['Use without saving', 'skip']]).then((v) => { if (v === 'retry') { location.reload(); return new Promise(() => {}); } return v; });
    Saver.disable('nostore');
    return;
  }
  try {
    if (keys.includes('project')) {
      /* the single project of earlier versions moves into the list; the old demo is dropped */
      const text = await Store.get('kv', 'project');
      let p = null;
      try { p = readProject(text); } catch (e) { await Store.put('kv', 'damaged-' + Date.now(), text); }
      if (p && !JSON.parse(text).demo) { delete p.demo; p.stored = true; p.updated = p.updated || Date.now(); await Store.put('kv', 'project:' + p.id, JSON.stringify(p)); await Store.put('kv', 'current', p.id); }
      await Store.del('kv', 'project');
    }
    const id = await Store.get('kv', 'current');
    const text = id ? await Store.get('kv', 'project:' + id) : undefined;
    const project = text !== undefined && readProject(text);
    /* what is left of the first version's demo is not reopened; it stays in the list */
    if (project && project.name !== 'Demo montage') {
      /* the last attempt to open this never finished: ask instead of trying forever */
      const again = Loader.marked() !== project.id || await startChoice('Your project didn’t finish opening', 'It is still saved. You can try it again, or start a new project and open this one later from the project button.',
        [['Try again', true, 'primary'], ['Start a new project', false]]);
      if (again) await loadProject(project); else Loader.mark(null);
    }
    Projects.others = (await Projects.list()).some((x) => x.p.id !== P.id);
    /* straight back into the edit that was open; the home screen otherwise */
    if (!P.clips.length || await Store.get('kv', 'home') === true) Home.show();
    cleanupStorage();
  } catch (e) {
    console.warn('could not reopen', e);
    Saver.media = 'Your last project couldn’t be opened. It is still stored; try it from the project button.';
    UI.saveState();
    Projects.others = true;
  }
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
  await openStorage();
  Saver.hold = false;
  UI.busy(null);
  UI.refresh();
  if (document.fonts) {
    const redraw = () => { if (Player.r) { Player.r.texts.forEach((e) => { e.sig = ''; }); Player.dirty = true; } };
    Promise.all(Object.keys(FONTS).map((f) => document.fonts.load(`${FONT_WEIGHT[f] || 400} 40px '${f}'`).catch(() => {}))).then(redraw);
    document.fonts.addEventListener('loadingdone', redraw);
  }
  for (const type of ['touchend', 'click']) document.addEventListener(type, () => Loader.wake(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    Soundtrack.later();
    if (IS_IOS && !Voice.rec && !AudioEngine.tap) AudioEngine.stale = true;
    if (!AudioEngine.tap) Player.pause(); // a real-time recording notices this itself
    Saver.now();
  });
  window.addEventListener('pagehide', () => Saver.now());
}
main().catch((e) => { UI.busy('Something went wrong while starting: ' + e.message); console.error(e); });
