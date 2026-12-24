/* ---------- posting a video: pick it, write about it, choose a cover, send it ---------- */
const Poster = {
  busy: false,
  start() {
    if (!Net.in) return Account.join('Make a free account to post.');
    const here = P.clips.some((c) => isVisual(c)) && projectDuration() > 0.5;
    const phone = () => { const input = h('input', { type: 'file', accept: 'video/*', class: 'offscreen' }); document.body.append(input); input.onchange = () => { const f = input.files[0]; input.remove(); if (f) this.borrow(f); }; input.addEventListener('cancel', () => input.remove()); input.click(); };
    if (!here) return phone();
    Sheet.open({ title: 'Post a video', rows: [{ icon: 'cut', label: `“${P.name}”`, value: fmtTime(projectDuration()), fn: () => this.compose() }, { icon: 'media', label: 'A video from my phone', fn: phone }, { icon: 'folder', label: 'Another project', fn: () => { Pages.clear(); Home.shelf = 'projects'; Home.show('library'); UI.toast('Open the project, then tap Export and Post'); } }] });
  },
  /* a video straight from the phone: it stands in for the open project while it is made ready, then the project comes back */
  async borrow(file) {
    if (this.busy) return; UI.busy('Opening your video'); await Saver.now(); const held = Saver.hold, real = { P, t: Player.t }; Saver.hold = true; Player.pause();
    const meta = { id: uid('m'), name: file.name.replace(/\.[^.]+$/, ''), kind: 'video', duration: 0, width: 0, height: 0, hasAudio: false };
    const back = () => { if (P === real.P) return; const rt = MEDIA.get(meta.id); if (rt) URL.revokeObjectURL(rt.url); MEDIA.delete(meta.id); Segments.forget(); Pool.clear(); P = real.P; Player.t = real.t; Saver.hold = held; UI.sel = null; UI.refresh(); };
    try {
      const temp = newProject(meta.name, '9:16'); await loadRuntime(meta, file); const r = meta.width / meta.height, near = Object.entries(ASPECTS).map(([k, [a, b]]) => [Math.abs(Math.log(a / b / r)), k]).sort((a, b) => a[0] - b[0])[0]; temp.aspect = near[1];
      temp.assets[meta.id] = meta; temp.clips = [makeClip({ assetId: meta.id, trackId: 'v1', start: 0, dur: Math.max(0.1, meta.duration), fit: near[0] > 0.1 ? 'contain' : 'cover' })]; Pool.clear(); P = temp; Player.t = 0; UI.sel = null; UI.refresh(); UI.busy(null);
      this.compose(back);
    } catch (e) { UI.busy(null); MEDIA.delete(meta.id); if (P !== real.P) back(); else Saver.hold = held; UI.toast(e.message || 'That video can’t be opened'); }
  },
  MOST: 360, // seconds
  compose(gone) {
    const dur = projectDuration(); if (Loader.busy) { UI.toast('Still loading your files. Try again in a moment.'); return gone && gone(); }
    if (dur > this.MOST) { UI.toast(`Videos here can be up to ${this.MOST / 60} minutes. This one is ${fmtTime(dur)}.`); return gone && gone(); }
    let see = 'all', talk = true, at = Math.min(dur * 0.25, 1.5), team = [], sent = false; const name = P.name, job = P;
    const cv = h('canvas', { class: 'pcover', 'aria-label': 'Cover' }), cap = h('textarea', { rows: 4, maxlength: 600, placeholder: 'Write a caption. Add #tags so people find it, @names to mention someone.', 'aria-label': 'Caption' }), left = h('small', null, '600'), who = h('div', { class: 'pteam' }), opts = h('div'), [W, H] = ASPECTS[P.aspect];
    cv.width = 360; cv.height = Math.round((360 * H) / W);
    let t = 0; const paint = () => { cv.getContext('2d').drawImage($('view'), 0, 0, cv.width, cv.height); }, look = () => { clearInterval(t); if (P !== job) return; Player.seek(at); let n = 0; t = setInterval(() => { if (P !== job) return clearInterval(t); Player.draw(); paint(); if (++n > 14) clearInterval(t); }, 90); };
    const slide_ = h('input', { type: 'range', min: 0, max: Math.max(0.1, dur - 0.05), step: 0.03, value: at, 'aria-label': 'Choose the cover' }); slide_.addEventListener('input', () => { at = +slide_.value; look(); });
    cap.addEventListener('input', () => { left.textContent = String(600 - cap.value.length); });
    const drawTeam = () => who.replaceChildren(...team.map((c) => h('button', { class: 'tchip', 'aria-label': `Remove @${c.h}`, onclick: () => { team = team.filter((x) => x !== c); drawTeam(); } }, face(c, 26, false), '@' + c.h, icon('close'))), team.length < 10 ? h('button', { class: 'tchip add', onclick: () => Finder.people((c) => { Pages.back(); if (!team.some((x) => x.id === c.id)) team.push(c); drawTeam(); }, 'Add a collaborator') }, icon('plus'), team.length ? 'Add' : 'Add collaborators') : ''); drawTeam();
    const drawOpts = () => opts.replaceChildren(h('p', { class: 'note' }, 'Who can watch'), chips([['all', 'Everyone'], ['followers', 'Followers'], ['me', 'Only me']], see, (v) => { see = v; drawOpts(); }), h('p', { class: 'note' }, 'Comments'), chips([[true, 'On'], [false, 'Off']], talk, (v) => { talk = v; drawOpts(); })); drawOpts();
    const go = () => this.send({ cap: cap.value.trim(), see, talk, at, team, name }, (post) => { sent = true; Pages.back(); this.posted(post); });
    const page = Pages.push('New post', (b, pg) => {
      pg.el.querySelector('.pright').append(btn('Post', go, 'primary'));
      b.append(h('div', { class: 'pnew' }, h('div', null, cv, h('div', { class: 'row' }, slide_), h('small', null, 'Slide to pick the cover')), h('div', { class: 'pwords' }, cap, left)), h('h3', { class: 'psub' }, 'Made with'), who, note('They’re asked first. Once they say yes, it shows on both profiles.'), h('div', { class: 'agroup pad' }, opts), btn('Post', go, 'primary wide'), note('Only post what’s yours. By posting you agree to the community rules.'));
    }, { gone: () => { clearInterval(t); if (gone) gone(); } });
    look(); return page;
  },
  /* makes a smaller copy for the web, sends it, and only then does the post exist */
  async send(o, done) {
    if (this.busy) return; this.busy = true; let stop = false; const check = () => { if (stop) throw new Cancelled(); };
    const fill = h('i'), say = h('b', null, 'Getting your video ready'), pct = h('span', null, ''), box = h('div', { class: 'party send', role: 'dialog', 'aria-label': 'Posting' }, h('div', { class: 'pcardbig' }, h('div', { class: 'ring n8' }, icon('send')), say, h('div', { class: 'bar' }, fill), pct, note('Keep CutRoom open until it’s done.'), btn('Cancel', () => { stop = true; Exporter.cancel(); box.remove(); }, 'wide')));
    let slot = null; const step = (k, text) => { fill.style.width = Math.round(k * 100) + '%'; pct.textContent = Math.round(k * 100) + '%'; if (text) say.textContent = text; }; $('app').append(box);
    try {
      const dur = projectDuration(), rate = clamp((36e6 * 8) / dur - 2e5, 8e5, 3e6), out = await Exporter.run({ res: 720, fps: 30, quality: 'post', rate }, (k) => step(k * 0.7, 'Getting your video ready')); check();
      if (out.ext !== 'mp4') throw new Error('This phone can’t make a video the website can play. Update iOS, then try again.');
      const cover = await this.cover(out.blob, Math.min(o.at, dur - 0.05)); check();
      slot = await Net.rpc('post_start', { bytes: out.blob.size }); check(); say.textContent = 'Uploading';
      await Net.upload('pictures', slot.cover, cover, 'image/jpeg', () => {}, check);
      await Net.upload('videos', slot.video, out.blob, 'video/mp4', (k) => step(0.7 + k * 0.28, 'Uploading'), check); check();
      const post = await Net.rpc('post_new', { p: { code: slot.code, caption: o.cap, w: out.w, h: out.h, secs: dur, see: o.see, talk: o.talk, with: o.team.map((c) => c.h) } });
      slot = null; step(1, 'Posted'); done(post); Net.account('sweep').catch(() => {});
    } catch (e) { if (!e.cancelled) { console.warn('post', e); UI.toast(e.message || 'It couldn’t be posted. Try again.'); }
      if (slot) Net.rpc('post_drop', { code: slot.code }).then(() => Net.account('sweep')).catch(() => {}); }
    this.busy = false; box.remove();
  },
  async cover(blob, at) {
    const v = makeVideo(URL.createObjectURL(blob)); (Pool.box || document.body).append(v);
    try { await waitMeta(v); await primeVideo(v); await exactSeek(v, at); const k = Math.min(1, 720 / Math.max(v.videoWidth, 1)), c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return await new Promise((res, rej) => c.toBlob((x) => (x ? res(x) : rej(new Error('The cover couldn’t be made'))), 'image/jpeg', 0.8)); }
    finally { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); v.remove(); }
  },
  posted(p) {
    Feed.reset(); Home.refresh('me'); Account.soon();
    Sheet.open({ title: 'Your video is up', sub: p.asked ? `We asked ${p.asked.map((c) => '@' + c.h).join(', ')} to confirm.` : 'People can see it now.', img: h('img', { src: Net.file('pictures', p.cover), alt: '' }), rows: [{ icon: 'play', label: 'Watch it', fn: () => Viewer.open([p], p) }, { icon: 'share', label: 'Share it', fn: () => Posts.share(p) }], done: 'Done' });
  }
};
