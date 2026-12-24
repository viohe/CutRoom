/* ---------- home: start something, carry on with something, or jump to a tool ---------- */
const Home = {
  tab: 'edit', after: null, pending: null,
  get open() { return !$('home').hidden; },
  init() {
    $('btnHome').replaceChildren(icon('back'));
    $('btnHome').onclick = () => this.show();
    for (const [id, ic, label, fn] of [['tabEdit', 'edit', 'Edit', () => this.render('edit')], ['tabProjects', 'media', 'Projects', () => this.render('projects')], ['tabAsk', 'wand', 'Ask AI', () => Help.open()]]) {
      $(id).replaceChildren(icon(ic), label); $(id).onclick = fn;
    }
  },
  async show() {
    Player.pause(); UI.closePanel(); UI.sel = null;
    $('home').hidden = false;
    this.render('edit');
    this.flag(true);
    if (!Saver.off) { await Saver.now(); if (this.open) this.render(this.tab); }
  },
  hide() {
    if (!this.open) return;
    $('home').hidden = true;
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
  card(x) {
    const p = x.p, dur = p.clips.reduce((m, c) => Math.max(m, clipEnd(c)), 0);
    return h('button', { class: 'recent', onclick: () => this.openProject(x.key, p.id) },
      p.thumb && /^data:image\//.test(p.thumb) ? h('img', { src: p.thumb, alt: '' }) : h('i', null, icon('media')),
      h('b', null, p.name), h('span', null, fmtTime(dur)));
  },
  async openProject(key, id) {
    if (id !== P.id) await Projects.open(key);
    this.hide();
  },
  async render(tab) {
    this.tab = tab;
    const body = $('homeBody');
    $('tabEdit').classList.toggle('on', tab === 'edit'); $('tabProjects').classList.toggle('on', tab === 'projects');
    let list = [];
    try { list = await Projects.list(); } catch (e) { /* storage unavailable: nothing to list */ }
    /* the open project belongs in the list even before its first save has landed */
    if (P.clips.length && !list.some((x) => x.p.id === P.id)) list.unshift({ key: 'project:' + P.id, p: P });
    if (this.tab !== tab) return;
    if (tab === 'projects') {
      body.replaceChildren(h('h2', null, 'Your projects'), list.length ? h('div', { class: 'plist' }, list.map((x) => {
        let armed = false;
        const del = btn('Delete', async () => {
          if (!armed) { armed = true; del.textContent = 'Tap to confirm'; return; }
          if (x.p.id === P.id) await Projects.fresh();
          await Projects.remove(x.key); this.render('projects');
        }, 'danger');
        return h('div', { class: 'proj' }, this.card(x), del);
      })) : note('Videos you work on are kept here.'));
      return;
    }
    const tools = [
      ['wand', 'Auto montage', () => this.tool(() => UI.openPanel('montage'))],
      ['beat', 'Cut to beat', () => this.tool(() => UI.openPanel('beats'))],
      ['speed', 'Slow motion', () => this.tool(() => this.firstVideo(() => UI.openPanel('speed')))],
      ['color', 'Filters', () => this.tool(() => this.firstVideo(() => UI.openPanel('color')))],
      ['fx', 'Effects', () => this.tool(() => this.firstVideo(() => UI.openPanel('fx')))],
      ['text', 'Text', () => this.tool(() => UI.addText())],
      ['audio', 'Extract audio', () => this.tool(() => this.firstVideo((c) => { UI.detachAudio(c); UI.openPanel('volume'); }))],
      ['music', 'Add music', () => this.tool(() => UI.openPanel('music'))],
      ['mic', 'Voiceover', () => this.tool(() => UI.openPanel('voice'))]
    ];
    body.replaceChildren(...[
      h('div', { class: 'starts' },
        h('button', { class: 'start main', onclick: () => this.create() }, h('i', null, icon('plus')), h('b', null, 'New video')),
        h('button', { class: 'start', onclick: () => this.create(() => UI.openPanel('montage')) }, h('i', null, icon('wand')), h('b', null, 'Montage'))),
      list.length ? h('h2', null, 'Carry on') : null,
      list.length ? h('div', { class: 'recents' }, list.slice(0, 8).map((x) => this.card(x))) : null,
      h('h2', null, 'Tools'),
      h('div', { class: 'tools' }, tools.map(([ic, label, fn]) => h('button', { onclick: fn }, icon(ic), h('span', null, label))))].filter(Boolean));
  }
};
