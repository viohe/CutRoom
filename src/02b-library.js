/* ---------- keeping files on the phone, and bringing them back ----------
   Files are stored as plain bytes in pieces, not as the File the picker handed over: iOS can
   give a stored File back unreadable after the page is closed. Reading them back never blocks
   the editor, every step has a time limit, and what happened is written down for a report. */
const PIECE = 8 * 1024 * 1024;
const withTimeout = (promise, ms, what) => new Promise((res, rej) => {
  const to = setTimeout(() => rej(new Error(`${what} did not finish`)), ms);
  promise.then((v) => { clearTimeout(to); res(v); }, (e) => { clearTimeout(to); rej(e); });
});
const Files = {
  async put(id, blob) {
    if (!blob.size) throw new Error('the file is empty');
    const chunks = Math.ceil(blob.size / PIECE);
    for (let i = 0; i < chunks; i++) await Store.put('blobs', `${id}#${i}`, await blob.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer());
    await Store.put('blobs', id, { chunks, size: blob.size, type: blob.type });
  },
  async get(id) {
    const head = await withTimeout(Store.get('blobs', id), 15000, 'reading storage');
    if (!head) return null;
    if (head instanceof Blob) { // stored by an earlier version
      await withTimeout(head.slice(0, 64).arrayBuffer(), 10000, 'reading the stored file');
      try { await this.put(id, head); } catch (e) { return head; }
      return this.get(id);
    }
    const parts = [];
    for (let i = 0; i < head.chunks; i++) {
      const bytes = await withTimeout(Store.get('blobs', `${id}#${i}`), 15000, 'reading storage');
      if (!bytes) throw new Error('part of the stored file is gone');
      parts.push(new Blob([bytes]));
    }
    const blob = new Blob(parts, { type: head.type });
    if (blob.size !== head.size) throw new Error('the stored file is incomplete');
    return blob;
  }
};

const Loader = {
  busy: false, done: Promise.resolve(), log: [],
  note(text) { this.log.push(`${(performance.now() / 1000).toFixed(1)}s ${text}`); if (this.log.length > 80) this.log.shift(); },
  status(text) { const n = $('loadNote'); n.hidden = !text; n.textContent = text || ''; },
  start(project) {
    this.busy = true;
    this.done = this.load(project).catch((e) => this.note('loading stopped: ' + e.message))
      .finally(() => { if (P === project) { this.busy = false; this.status(''); UI.refresh(); Player.dirty = true; Soundtrack.later(); } });
    return this.done;
  },
  async load(project) {
    this.mark(project.id);
    /* the clip under the white line first */
    const rank = (a) => { const uses = project.clips.filter((c) => c.assetId === a.id); return uses.length ? Math.min(...uses.map((c) => (Player.t >= c.start && Player.t < clipEnd(c) ? -1 : c.start))) : 1e9; };
    const list = Object.values(project.assets).sort((a, b) => rank(a) - rank(b));
    for (let i = 0; i < list.length && P === project; i++) {
      const meta = list[i];
      if (MEDIA.has(meta.id)) continue;
      this.status(`Loading your files ${i + 1} of ${list.length}`);
      try {
        const blob = await Files.get(meta.id);
        if (!blob) throw new Error('not in storage');
        this.note(`${meta.kind} ${(blob.size / 1e6).toFixed(1)} MB ${blob.type || '?'} read`);
        await withTimeout(loadRuntime(meta, blob), 90000, 'opening the file');
        this.note(`${meta.kind} opened`);
      } catch (e) { this.note(`${meta.kind} failed: ${e.name} ${e.message}`); }
      if (P !== project) return;
      UI.refresh(); Player.dirty = true;
    }
    for (const c of project.clips) for (const f of c.fx) if (f.type === 'lut' && !LUTS.has(f.lut)) {
      try { const l = await Store.get('kv', 'lut:' + f.lut); if (l) LUTS.set(f.lut, l); } catch (e) { /* the look is skipped */ }
    }
    if (P !== project) return;
    const missing = Object.values(project.assets).filter((a) => !MEDIA.has(a.id));
    if (missing.length) { Saver.media = `${missing.length} ${missing.length === 1 ? 'file is' : 'files are'} missing or couldn’t be opened. Tap Add and pick ${missing.length === 1 ? 'it' : 'them'} again to reconnect.`; UI.saveState(); }
    this.mark(null);
  },
  /* remembers that a project is being loaded, so a load that kills the page can't trap anyone */
  mark(id) { try { if (id) localStorage.setItem('cutroom-loading', id); else localStorage.removeItem('cutroom-loading'); } catch (e) { /* private mode */ } },
  marked() { try { return localStorage.getItem('cutroom-loading'); } catch (e) { return null; } },
  /* iOS may not show a frame of a video until the screen has been touched */
  wake() {
    if (!P || Player.playing) return;
    Pool.unlock(); Soundtrack.touch();
    Player.dirty = true;
    for (const meta of Object.values(P.assets)) { const rt = MEDIA.get(meta.id); if (rt && meta.kind === 'video' && !rt.thumbs.length && !rt.retried) { rt.retried = true; queueThumbs(rt, meta); } }
  },
  report() {
    const videos = Pool.items.map((i) => `video ready=${i.v.readyState} error=${i.v.error ? i.v.error.code : 'none'} size=${i.v.videoWidth}x${i.v.videoHeight}`);
    return [navigator.userAgent, `project: ${P.clips.length} clips, ${Object.keys(P.assets).length} files, ${MEDIA.size} loaded`,
      `saving: ${Saver.off || Saver.problem || 'ok'}; sound: ${Soundtrack.on ? 'file' : 'live'}; graphics: ${Player.r && Player.r.lost ? 'lost' : 'ok'}`, ...videos, ...this.log].join('\n');
  }
};
window.addEventListener('error', (e) => Loader.note(`error: ${e.message} @${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => Loader.note(`error: ${e.reason && e.reason.message || e.reason}`));
