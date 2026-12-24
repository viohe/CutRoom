/* ---------- home: start something, carry on with something, or jump to a tool ---------- */
const Home = {
  tab: 'edit', after: null, pending: null, shelf: 'projects',
  /* the community needs the website; the copy inside Claude keeps the Library there instead */
  get TABS() { return Site.on ? [['edit', 'cut', 'Edit'], ['templates', 'layout', 'Templates'], ['feed', 'compass', 'Feed'], ['ai', 'spark', 'AI'], ['inbox', 'inbox', 'Inbox'], ['me', 'user', 'Me']] : [['edit', 'cut', 'Edit'], ['templates', 'layout', 'Templates'], ['ai', 'spark', 'AI'], ['library', 'folder', 'Library'], ['me', 'user', 'Me']]; },
  get open() { return !$('home').hidden; },
  init() {
    $('btnHome').replaceChildren(icon('back'));
    $('btnHome').onclick = () => this.show();
    $('homeLogo').replaceChildren(logo(), h('h1', null, 'CutRoom'));
    $('homeTabs').replaceChildren(...this.TABS.map(([key, ic, label]) => h('button', { id: 'tab_' + key, 'data-tab': key, onclick: () => { if (key !== 'ai') return this.render(key); if (Feed.reel) Feed.reel.pause(); Help.open(); } }, h('i', null, icon(ic)), label)));
  },
  async show(tab = 'edit') {
    Player.pause(); UI.closePanel(); UI.sel = null;
    $('home').hidden = false;
    this.render(tab);
    this.flag(true);
    if (!Saver.off) { await Saver.now(); if (this.open) this.render(this.tab, true); }
  },
  hide() {
    if (!this.open) return;
    $('home').hidden = true; Feed.hide(); Pages.clear();
    this.flag(false);
    UI.refresh(); Player.dirty = true; UI.follow();
  },
  flag(atHome) { if (!Saver.off) Store.put('kv', 'home', atHome).catch(() => {}); },
  hasVideo() { return P.clips.some((c) => c.type === 'media' && isVisual(c)); },
  /* opens the picker inside the tap, then carries on in a fresh project */
  create(then) {
    this.after = then || null;
    this.pending = P.clips.length ? Projects.fresh() : null;
    UI.pick('fileMedia', 'main');
  },
  /* called when files have been added from here */
  imported() {
    if (this.tab === 'library' && !this.after) return this.render('library');
    this.hide();
    const then = this.after; this.after = null;
    if (then && this.hasVideo()) then();
  },
  tool(run, needsVideo = true) {
    if (needsVideo && !this.hasVideo()) return this.create(run);
    this.hide(); run();
  },
  firstVideo(run) {
    const c = P.clips.filter((x) => x.type === 'media' && isVisual(x) && assetOf(x) && assetOf(x).kind === 'video').sort((a, b) => a.start - b.start)[0];
    if (!c) return UI.toast('This needs a video clip');
    Player.seek(c.start + Math.min(0.6, c.dur / 2)); UI.select(c.id); run(c);
  },
  cover(p) { return p.thumb && /^data:image\//.test(p.thumb) ? h('img', { src: p.thumb, alt: '', draggable: 'false' }) : h('i', null, icon('media')); },
  length: (p) => p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0),
  card(x) {
    const p = x.p;
    const el = h('button', { class: 'recent', onclick: () => this.openProject(x.key, p.id) }, this.cover(p), h('b', null, p.name), h('span', null, `${fmtTime(this.length(p))} · ${new Date(p.updated || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`));
    onHold(el, () => this.menu(x));
    return h('div', { class: 'pcard' }, el, h('button', { class: 'dots', 'aria-label': 'Options for ' + p.name, onclick: () => this.menu(x) }, icon('more')));
  },
  /* held down on a project (or tapped its dots) */
  menu(x) {
    const p = x.p, mine = p.id === P.id, again = () => this.render(this.tab), n = p.clips.length;
    Sheet.open({ title: p.name, sub: `${fmtTime(this.length(p))} · ${n} ${n === 1 ? 'clip' : 'clips'} · ${p.aspect} · ${p.fps} fps`, img: this.cover(p), rows: [
      { icon: 'edit', label: 'Open', fn: () => this.openProject(x.key, p.id) },
      { icon: 'text', label: 'Rename', fn: () => Sheet.name({ title: 'Rename project', label: 'Project name', value: p.name, done: async (v) => {
        if (mine) { edit(() => { P.name = v; }); await Saver.now(); } else { p.name = v; await Store.put('kv', x.key, JSON.stringify(p)); }
        again();
      } }) },
      { icon: 'copy', label: 'Duplicate', fn: async () => {
        if (mine) await Saver.now();
        try { const copy = JSON.parse(await Store.get('kv', x.key)); copy.id = uid('p'); copy.name = p.name + ' copy'; copy.updated = Date.now(); await Store.put('kv', 'project:' + copy.id, JSON.stringify(copy)); UI.toast('Project duplicated'); }
        catch (e) { UI.toast('That project could not be copied'); }
        again();
      } },
      mine ? { icon: 'layout', label: 'Shape and frame rate', value: `${p.aspect} · ${p.fps}`, fn: () => { this.hide(); Modals.project(); } } : null,
      { icon: 'trash', label: 'Delete project', danger: true, fn: () => Sheet.ask({ title: `Delete “${p.name}”?`, sub: 'Its edit and the copies of its clips are removed from CutRoom. The originals in Photos are not touched.', yes: 'Delete', fn: async () => {
        if (mine) await Projects.fresh();
        await Projects.remove(x.key); UI.toast('Project deleted'); again();
      } }) }
    ] });
  },
  async openProject(key, id) {
    if (id !== P.id) await Projects.open(key);
    this.hide();
  },
  async projects() {
    let list = [];
    try { list = await Projects.list(); } catch (e) { /* storage unavailable: nothing to list */ }
    /* the open project belongs in the list even before its first save has landed */
    if (P.clips.length && !list.some((x) => x.p.id === P.id)) list.unshift({ key: 'project:' + P.id, p: P });
    return list;
  },
  /* back from a page that was on top */
  resume() { if (this.open && this.tab === 'feed' && $('ai').hidden && $('auth').hidden) Feed.show(); setTimeout(() => Ranks.celebrate(), 400); },
  /* draw a tab again, if it is the one showing. quiet: only when what it shows has changed */
  refresh(tab, force, quiet) { if (this.open && this.tab === tab && (!quiet || this.mine !== this.meSig())) this.render(tab); },
  meSig() { const m = { ...Account.me }; delete m.at; delete m.unread; delete m.fresh; return JSON.stringify(m); },
  async render(tab, onlyIfNew) {
    const from = this.tab; this.tab = tab;
    for (const [k] of this.TABS) $('tab_' + k).classList.toggle('on', k === tab || (tab === 'library' && Site.on && k === 'edit'));
    $('home').classList.toggle('feeding', tab === 'feed'); $('home').classList.toggle('mine', tab === 'me' && Net.on && Net.in);
    if (tab === 'feed') { this.sig = ''; if (from !== 'feed' || !onlyIfNew) Feed.show(); return; }
    Feed.hide();
    const list = ['me', 'templates', 'inbox'].includes(tab) ? [] : await this.projects();
    if (this.tab !== tab) return;
    /* don't swap a list out from under a finger when nothing in it changed */
    const sig = tab + this.shelf + list.map((x) => x.key + x.p.name + (x.p.thumb || '').length + this.length(x.p)).join();
    if (onlyIfNew && sig === this.sig) return;
    this.sig = sig;
    if (Ranks.waiting.length) setTimeout(() => Ranks.celebrate(), 350);
    const body = $('homeBody'), top = body.dataset.tab === tab ? body.scrollTop : 0;
    body.replaceChildren(...this[tab](list).filter(Boolean)); body.dataset.tab = tab; body.scrollTop = top;
  },
  edit(list) {
    const tools = [
      ['wand', 'Auto sync', () => this.tool(() => UI.openPanel('auto'))],
      ['speed', 'Speed', () => this.tool(() => this.firstVideo(() => UI.openPanel('speed')))],
      ['color', 'Filters', () => this.tool(() => this.firstVideo(() => UI.openPanel('color')))],
      ['fx', 'Effects', () => this.tool(() => this.firstVideo(() => UI.openPanel('fx')))],
      ['text', 'Text', () => this.tool(() => UI.addText())],
      ['music', 'Add music', () => this.tool(() => UI.openPanel('music'))],
      ['audio', 'Extract audio', () => this.tool(() => this.firstVideo((c) => { UI.detachAudio(c); UI.openPanel('volume'); }))],
      ['mic', 'Voiceover', () => this.tool(() => UI.openPanel('voice'))],
      ['marker', 'Markers', () => this.tool(() => UI.openPanel('marks'))]
    ];
    return [
      h('button', { class: 'start main', onclick: () => this.create() }, h('i', null, icon('plus')), h('b', null, 'New video')),
      list.length ? h('div', { class: 'hrow' }, h('h2', null, 'Your projects'), btn('See all', () => { this.shelf = 'projects'; this.render('library'); }, 'link')) : null,
      list.length ? h('div', { class: 'recents' }, list.slice(0, 8).map((x) => this.card(x))) : null,
      h('div', { class: 'hrow' }, h('h2', null, 'Tools')),
      h('div', { class: 'tools' }, tools.map(([ic, label, fn]) => h('button', { onclick: fn }, icon(ic), h('span', null, label)))),
      h('div', { class: 'hrow' }, h('h2', null, 'Learn'), btn('See all', () => Learn.all(), 'link')),
      h('div', { class: 'recents lessons' }, [...Learn.LESSONS].sort((a, b) => Learn.done.has(a.id) - Learn.done.has(b.id)).slice(0, 7).map((l) => Learn.tile(l)))];
  },
  templates() {
    PV.prepare();
    return [h('h2', { class: 'big' }, 'Templates'), note('Pick a style, add your clips and a song. The cuts, speed, color and titles are done for you, and you can change any of it after.'), h('div', { class: 'tiles two' }, TEMPLATES.map((t) => Templates.card(t)))];
  },
  library(list) {
    const shelves = [['projects', 'Projects'], ['media', 'Videos and photos'], ['sounds', 'Sounds']];
    const head = h('div', { class: 'seg' }, shelves.map(([k, label]) => btn(label, () => { this.shelf = k; this.render('library'); }, k === this.shelf ? 'on' : '')));
    if (this.shelf === 'projects') return [h('h2', { class: 'big' }, 'Library'), head, list.length ? h('div', { class: 'pgrid' }, list.map((x) => this.card(x))) : h('div', { class: 'none' }, icon('folder'), h('b', null, 'No projects yet'), btn('New video', () => this.create(), 'primary')),
      list.length ? note('Press and hold a project to rename, duplicate or delete it.') : null];
    const audio = this.shelf === 'sounds', files = assetList(audio ? 'audio' : 'visual');
    const add = btn(audio ? 'Add sounds' : 'Add videos or photos', () => { this.after = null; UI.pick(audio ? 'fileAudio' : 'fileMedia', audio ? 'library-audio' : 'library'); }, 'primary');
    const use = (a) => { edit(() => (audio ? addAudioClip(a) : addMainClip(a))); this.hide(); UI.toast('Added to the timeline'); };
    return [h('h2', { class: 'big' }, 'Library'), head, note(`Files in “${P.name}”. Tap one to put it on the timeline.`),
      files.length ? h('div', { class: audio ? 'list' : 'mgrid' }, files.map((a) => { const rt = MEDIA.get(a.id), t = rt && rt.thumbs && rt.thumbs[0]; return audio
        ? h('button', { class: 'item', onclick: () => use(a) }, icon('music'), h('div', null, h('b', null, a.name), h('span', null, fmtTime(a.duration))))
        : h('button', { onclick: () => use(a), 'aria-label': 'Add ' + a.name }, t ? h('img', { src: t.src, alt: '' }) : icon('media'), a.kind === 'video' ? h('span', null, fmtTime(a.duration)) : null); }))
        : h('div', { class: 'none' }, icon(audio ? 'music' : 'media'), h('b', null, audio ? 'No sounds yet' : 'No videos or photos yet')), add];
  },
  inbox() { return Inbox.page(); },
  me() {
    if (Net.on) {
      if (!Net.in) return [h('div', { class: 'none' }, icon('user'), h('b', null, 'You’re not logged in'), btn('Log in or sign up', () => Account.join(), 'primary')), Settings.help()];
      const m = Account.me, s = m.stats || {}, box = h('div'); this.mine = this.meSig(); setTimeout(() => Account.soon(), 0);
      Profile.draw(box, { ...m, mine: true, followers: s.followers || 0, following: s.following || 0, likes: s.likes || 0, posts: s.posts || 0, xp: s.xp || 0 });
      if (!m.recovery && Date.now() - new Date(m.joined) > 36e5 / 6) box.insertBefore(h('button', { class: 'arow nudge', onclick: () => Settings.recovery() }, icon('lock'), h('span', null, 'Save a recovery code', h('small', { class: 'sub' }, 'So you can get back in if you forget your password')), icon('right')), box.querySelector('.ptabs'));
      return [box];
    }
    const a = Account.me || { email: '', joined: Date.now() };
    const row = (ic, label, fn, value, cls) => h('button', { class: 'arow' + (cls ? ' ' + cls : ''), onclick: fn }, icon(ic), h('span', null, label), value instanceof Node ? value : value ? h('small', null, value) : null);
    /* only the owner's phone gets these numbers */
    const people = h('div', { class: 'stats', hidden: true });
    Account.count().then((n) => { if (!n) return; people.replaceChildren(...[['People signed up', n.total], ['Used it this month', n.month], ['New today', n.today]].filter((x) => x[1] !== undefined).map(([k, v]) => h('div', null, h('b', null, v.toLocaleString()), h('span', null, k)))); people.hidden = false; });
    const space = h('small', null, '');
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { space.textContent = e.usage > 1e9 ? (e.usage / 1e9).toFixed(1) + ' GB' : Math.round((e.usage || 0) / 1e6) + ' MB'; }).catch(() => {});
    const word = (a.email || 'Owner').split('@')[0];
    return [
      Crown.on ? h('div', { class: 'owncard' }, h('div', { class: 'ownsky' }, icon('crown', true)), h('div', { class: 'ownface' }, word[0].toUpperCase()), h('div', { class: 'ownname' }, h('b', { class: 'un own' }, word), Crown.level(), Crown.pill(), Crown.badge(28)), h('small', null, a.email),
        h('div', { class: 'ownbar' }, h('div', null, h('b', null, 'Level', icon('infinity')), h('span', null, 'Nothing is above this')), h('i'))) : h('div', { class: 'mecard' }, h('div', { class: 'avatar' }, (a.email[0] || 'C').toUpperCase()), h('div', null, h('b', null, a.email || 'Your account'), h('span', null, 'Joined ' + new Date(a.joined).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })))),
      people,
      h('a', { class: 'arow webrow', href: 'https://viohe.github.io/CutRoom/', target: '_blank', rel: 'noopener' }, icon('compass'), h('span', null, 'CutRoom on the web', h('small', { class: 'sub' }, 'Profiles, posting, followers and messages')), icon('right')),
      h('div', { class: 'agroup' }, row('learn', 'Learn CutRoom', () => Learn.all()), row('spark', 'Ask AI for help', () => Help.open()), row('audio', 'No sound?', () => Modals.open('No sound?', (b) => b.append(Modals.soundTest()))), row('help', 'Report a problem', () => Modals.open('Report a problem', (b) => b.append(note('Copies what happened on this phone, so you can send it to be fixed.'), Modals.problemReport()))),
        h('div', { class: 'arow still' }, icon('folder'), h('span', null, 'Space used on this phone'), space)),
      h('div', { class: 'agroup' }, row('out', 'Log out', () => Account.logout()),
        row('trash', 'Delete account', () => Sheet.ask({ title: 'Delete your account?', sub: 'You are removed from the count. Projects on this phone stay until you delete them.', yes: 'Delete account', fn: () => Account.remove() }), null, 'red')),
      note('Projects are saved on this phone. Export the videos you want to keep.')];
  }
};
