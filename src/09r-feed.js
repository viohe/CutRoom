/* ---------- watching: the feed, one video at a time, and everything that can be done with one ---------- */
/* Three video players are shared by every list of videos: the one on screen and its neighbours.
   iOS lets a player make sound only once a finger has touched the screen for it, so they are all
   woken inside that first tap and then reused. */
const Deck = {
  all: [], sound: true, woken: false,
  make() {
    const v = document.createElement('video'); v.playsInline = true; v.loop = true; v.preload = 'metadata';
    for (const k of ['playsinline', 'webkit-playsinline', 'x-webkit-airplay', 'disableremoteplayback']) v.setAttribute(k, k === 'x-webkit-airplay' ? 'deny' : '');
    return v;
  },
  /* call from inside a tap */
  wake() {
    while (this.all.length < 3) this.all.push(this.make());
    if (this.woken) return; this.woken = true;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* optional */ }
    for (const v of this.all) { v.muted = !this.sound; const p = v.play(); if (p) p.catch(() => {}); v.pause(); }
  },
  rest() { for (const v of this.all) { v.pause(); } },
  drop() { for (const v of this.all) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); v.post = null; } }
};
/* a tall list that snaps from video to video */
class Reel {
  /* o: more(items) resolves to the next posts; items; at; empty() */
  constructor(box, o) {
    this.o = o; this.items = []; this.slides = []; this.i = -1; this.busy = false; this.done = !o.more; this.off = false; this.seen = new Set();
    this.box = h('div', { class: 'reel', tabindex: '0', 'aria-label': 'Videos' }); this.foot = h('div', { class: 'vfoot' });
    box.replaceChildren(this.box); this.add(o.items || []);
    this.box.addEventListener('scroll', () => { clearTimeout(this.t); this.t = setTimeout(() => this.settle(), 70); }, { passive: true });
    if (o.at) { this.box.style.scrollSnapType = 'none'; this.box.scrollTop = o.at * this.box.clientHeight; requestAnimationFrame(() => { this.box.scrollTop = o.at * this.box.clientHeight; this.box.style.scrollSnapType = ''; this.settle(); }); }
    if (!this.items.length) this.load(); else this.settle();
  }
  add(list) { for (const p of list) { if (this.items.some((x) => x.id === p.id && (x.via || {}).h === (p.via || {}).h)) continue; this.items.push(p); const el = slide(p, this); this.slides.push(el); this.box.append(el); } }
  async load() {
    if (this.busy || this.done) return; this.busy = true;
    if (!this.items.length) this.box.replaceChildren(h('div', { class: 'vid wait' }, loading()));
    try {
      const list = await this.o.more(this.items); if (!this.items.length) this.box.replaceChildren();
      const n = this.items.length; this.add(list); if (this.items.length === n) this.done = true;
      if (!this.items.length) this.box.replaceChildren(h('div', { class: 'vid wait' }, this.o.empty ? this.o.empty() : nothing('compass', 'Nothing here yet')));
      this.busy = false; this.settle();
    } catch (e) { this.busy = false; if (!this.items.length) this.box.replaceChildren(h('div', { class: 'vid wait' }, retry(e.message, () => this.load()))); else setTimeout(() => this.load(), 4000); }
  }
  settle() {
    if (this.off || !this.items.length) return;
    const H = this.box.clientHeight || 1, i = clamp(Math.round(this.box.scrollTop / H), 0, this.items.length - 1);
    if (i >= this.items.length - 3) this.load();
    if (i !== this.i) this.show(i); else this.play();
  }
  /* gives the shared players to this video and the ones beside it */
  show(i) {
    this.i = i; const want = [i, i + 1, i - 1].filter((k) => this.items[k]), free = Deck.all.filter((v) => !want.some((k) => v.post === this.items[k].id && v.reel === this));
    for (const k of want) {
      const p = this.items[k]; let v = Deck.all.find((x) => x.post === p.id && x.reel === this);
      if (!v) { v = free.shift(); if (!v) continue; v.pause(); v.classList.remove('ready'); v.post = p.id; v.reel = this; v.src = Net.file('videos', p.video); v.preload = k === i ? 'auto' : 'metadata'; v.load(); }
      const el = this.slides[k]; if (v.parentNode !== el.stage) el.stage.append(v);
      v.classList.toggle('whole', p.w / p.h > this.box.clientWidth / (this.box.clientHeight || 1) * 1.12);
      v.onplaying = () => v.classList.add('ready'); v.onwaiting = () => el.classList.add('slow'); v.ontimeupdate = () => { el.classList.remove('slow'); el.bar.style.width = `${(100 * v.currentTime) / (v.duration || 1)}%`; if (v.reel === this && this.items[this.i] === p && v.currentTime > Math.min(2, (v.duration || 4) * 0.4)) this.count(p); };
    }
    for (const v of Deck.all) if (v.post !== this.items[i].id) { v.pause(); }
    this.play(true);
  }
  get video() { const p = this.items[this.i]; return p && Deck.all.find((v) => v.post === p.id && v.reel === this); }
  async play(fresh) {
    const v = this.video; if (!v || this.off || document.hidden) return; const el = this.slides[this.i];
    if (fresh) { try { v.currentTime = 0; } catch (e) { /* not ready */ } el.classList.remove('held'); } else if (el.classList.contains('held')) return;
    v.muted = !Deck.sound;
    try { await v.play(); } catch (e) { if (e.name !== 'NotAllowedError') return; v.muted = true; try { await v.play(); } catch (x) { el.classList.add('held'); } }
    if (this.video === v) el.classList.toggle('quiet', v.muted);
  }
  toggle() { const v = this.video, el = this.slides[this.i]; if (!v) return; if (v.muted && Deck.sound) { v.muted = false; v.play().catch(() => {}); el.classList.remove('quiet'); return; } if (v.paused) { el.classList.remove('held'); this.play(); } else { v.pause(); el.classList.add('held'); } }
  pause() { this.off = true; Deck.rest(); }
  resume() { this.off = false; if (this.i >= 0 && !this.video) { const i = this.i; this.i = -1; this.show(i); } else this.settle(); }
  count(p) { if (this.seen.has(p.id) || p.mine) return; this.seen.add(p.id); Site.device().then((d) => Net.rpc('viewed', { id: p.id, viewer: d.slice(0, 32) })).catch(() => {}); }
  remove(id) { const k = this.items.findIndex((p) => p.id === id); if (k < 0) return; this.items.splice(k, 1); this.slides.splice(k, 1)[0].remove(); this.i = -1; if (this.items.length) this.settle(); else { Deck.rest(); this.done = !this.o.more; if (this.o.more) this.load(); else Pages.back(); } }
}
/* one video with its buttons */
function slide(p, reel) {
  const el = h('article', { class: 'vid' }), need = (fn) => (Net.in ? fn() : Account.join('Make a free account to do that.'));
  el.stage = h('div', { class: 'vstage' }, h('img', { class: 'vback', src: Net.file('pictures', p.cover), alt: '', loading: 'lazy' }), h('img', { class: 'vcover' + (p.w / p.h > 0.72 ? ' whole' : ''), src: Net.file('pictures', p.cover), alt: '', loading: 'lazy' }));
  el.bar = h('u');
  const act = (ic, label, n, on, fn, cls) => { const b = h('button', { class: cls + (on ? ' on' : ''), 'aria-label': label, 'aria-pressed': on ? 'true' : 'false' }, icon(ic, on), h('span', null, short(n))); b.addEventListener('click', (e) => { e.stopPropagation(); fn(b); }); return b; };
  const flip = (b, key, num, rpc) => need(async () => {
    const yes = !p[key]; p[key] = yes || undefined; p[num] = Math.max(0, (p[num] || 0) + (yes ? 1 : -1));
    const paint = () => { b.classList.toggle('on', !!p[key]); b.setAttribute('aria-pressed', p[key] ? 'true' : 'false'); b.querySelector('svg').classList.toggle('fill', !!p[key]); b.querySelector('span').textContent = short(p[num]); };
    paint(); if (yes) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); if (navigator.vibrate) navigator.vibrate(8); }
    try { p[num] = await Net.rpc(rpc, { id: p.id, yes }); paint(); } catch (e) { p[key] = !yes || undefined; p[num] = Math.max(0, p[num] + (yes ? -1 : 1)); paint(); UI.toast(e.message); }
  });
  const like = act('heart', 'Like', p.likes, p.liked, (b) => flip(b, 'liked', 'likes', 'like_post'), 'a-like'), talk = act('talk', 'Comments', p.comments, false, () => Talk.open(p, () => { talk.querySelector('span').textContent = short(p.comments); }), 'a-talk'),
    rep = act('repost', 'Repost', p.reposts, p.reposted, (b) => (p.mine ? UI.toast('This one is already yours') : flip(b, 'reposted', 'reposts', 'repost')), 'a-rep'), save = act('save', 'Save', p.saves, p.saved, (b) => flip(b, 'saved', 'saves', 'save_post'), 'a-save'), share = act('share', 'Share', 0, false, () => Posts.share(p), 'a-share'), more = h('button', { 'aria-label': 'More', onclick: (e) => { e.stopPropagation(); Posts.menu(p, reel); } }, icon('more'));
  share.querySelector('span').textContent = 'Share';
  const plus = p.mine || p.follows ? null : h('button', { class: 'vplus', 'aria-label': `Follow @${p.by.h}`, onclick: (e) => { e.stopPropagation(); need(async () => { const r = await ask(() => Net.rpc('follow', { who: p.by.id, yes: true })); if (r) { p.follows = true; plus.remove(); UI.toast(`Following @${p.by.h}`); } }); } }, icon('plus'));
  const cap = p.cap ? h('p', { class: 'vcap', onclick: (e) => { e.stopPropagation(); cap.classList.toggle('all'); } }, rich(p.cap)) : null;
  el.append(el.stage, h('div', { class: 'vtap' }), h('div', { class: 'vhush' }, icon('volume'), 'Tap for sound'), h('div', { class: 'vplay' }, icon('play', true)), h('div', { class: 'vload' }, loading()),
    h('div', { class: 'vinfo gut' }, p.via ? h('div', { class: 'vvia' }, icon('repost'), `@${p.via.h} reposted`) : null, p.asks_me ? h('div', { class: 'vask' }, h('span', null, `@${p.by.h} says you worked on this.`), btn('Yes', () => Posts.answer(p, true, el), 'primary'), btn('No', () => Posts.answer(p, false, el))) : null,
      h('button', { class: 'vwho', onclick: (e) => { e.stopPropagation(); Profile.open(p.by.h); } }, nameTag(p.by)), p.with ? h('div', { class: 'vwith' }, 'with ', p.with.map((c, i) => [i ? ', ' : '', h('button', { class: 'word', onclick: (e) => { e.stopPropagation(); Profile.open(c.h); } }, '@' + c.h)])) : null, cap, h('small', { class: 'vmeta' }, [p.see === 'me' ? 'Only you' : p.see === 'followers' ? 'Followers only' : null, ago(p.at), count(p.views, 'view')].filter(Boolean).join(' · '))),
    h('div', { class: 'vact' }, h('div', { class: 'vface' }, face(p.by, 46), plus), like, talk, rep, save, share, more), h('div', { class: 'vbar' }, el.bar));
  /* one tap pauses, two like */
  let last = 0, wait = 0; const tap = el.querySelector('.vtap');
  tap.addEventListener('click', (e) => {
    const now = performance.now();
    if (now - last < 300) { clearTimeout(wait); last = 0; if (!p.liked) like.click(); const s = h('div', { class: 'vheart', style: `left:${e.offsetX}px;top:${e.offsetY}px` }, icon('heart', true)); el.append(s); setTimeout(() => s.remove(), 800); return; }
    last = now; wait = setTimeout(() => reel.toggle(), el.classList.contains('quiet') ? 0 : 230);
  });
  return el;
}

const Posts = {
  link: (p) => `${location.origin}${location.pathname}#v/${p.code}`,
  async share(p) {
    const url = this.link(p);
    const out = async () => { try { if (navigator.share) await navigator.share({ url, title: 'CutRoom', text: p.cap ? p.cap.slice(0, 100) : `A video by @${p.by.h}` }); else { await navigator.clipboard.writeText(url); UI.toast('Link copied'); } if (Net.in) Net.rpc('shared', { id: p.id }).catch(() => {}); } catch (e) { if (e.name !== 'AbortError') UI.toast('Couldn’t share it here'); } };
    if (!Net.in) return out();
    Sheet.open({ title: 'Share this video', build: (box) => { const row = h('div', { class: 'sendrow' }, loading()); box.append(row); Net.rpc('chats', {}).then((l) => row.replaceChildren(...(l.length ? l.slice(0, 12).map((c) => h('button', { onclick: async () => { Sheet.close(); if (await ask(() => Net.rpc('say', { chat: c.id, body: '', post: p.id }))) UI.toast(`Sent to @${c.with.h}`); } }, face(c.with, 52, false), h('small', null, c.with.n || '@' + c.with.h))) : [note('People you message show up here.')]))).catch(() => row.replaceChildren()); },
      rows: [{ icon: 'share', label: navigator.share ? 'Share outside CutRoom' : 'Copy link', fn: out }, navigator.share ? { icon: 'chain', label: 'Copy link', fn: async () => { try { await navigator.clipboard.writeText(url); UI.toast('Link copied'); } catch (e) { UI.toast(url); } } } : null, { icon: 'send', label: 'Send to someone else…', fn: () => Finder.people((c) => { Pages.back(); ask(async () => { const chat = await Net.rpc('chat_open', { who: c.id }); await Net.rpc('say', { chat: chat.id, body: '', post: p.id }); UI.toast(`Sent to @${c.h}`); }); }, 'Send to') }] });
  },
  menu(p, reel) {
    if (p.mine) return Sheet.open({ title: 'Your video', sub: `${count(p.views, 'view')} · ${count(p.likes, 'like')}`, rows: [
      { icon: 'edit', label: 'Edit caption and settings', fn: () => this.change(p) }, { icon: 'team', label: 'Collaborators', value: p.with || p.asked ? String((p.with || []).length + (p.asked || []).length) : '', fn: () => this.team(p) },
      { icon: 'trash', label: 'Delete video', danger: true, fn: () => Sheet.ask({ title: 'Delete this video?', sub: 'Its likes and comments go with it. The project on your phone is not touched.', yes: 'Delete', fn: async () => { if (await ask(async () => { await Net.rpc('post_remove', { id: p.id }); return true; })) { UI.toast('Video deleted'); if (reel) reel.remove(p.id); Net.account('sweep').catch(() => {}); Home.refresh('me'); } } }) }] });
    Sheet.open({ title: `@${p.by.h}`, rows: [{ icon: 'user', label: 'View profile', fn: () => Profile.open(p.by.h) }, { icon: 'eyeoff', label: 'Not interested', fn: () => { Feed.skip.add(p.id); if (reel) reel.remove(p.id); } }, { icon: 'flag', label: 'Report', fn: () => Safety.report('post', p.id, 'this video') }, { icon: 'block', label: `Block @${p.by.h}`, danger: true, fn: () => Safety.block(p.by, () => reel && reel.remove(p.id)) }] });
  },
  change(p) {
    Sheet.open({ title: 'Edit video', build: (box) => {
      const cap = h('textarea', { rows: 4, maxlength: 600, 'aria-label': 'Caption' }); cap.value = p.cap || ''; let see = p.see || 'all', talk = p.talk !== false; const opts = h('div');
      const draw = () => opts.replaceChildren(h('p', { class: 'note' }, 'Who can watch'), chips([['all', 'Everyone'], ['followers', 'Followers'], ['me', 'Only me']], see, (v) => { see = v; draw(); }), h('p', { class: 'note' }, 'Comments'), chips([[true, 'On'], [false, 'Off']], talk, (v) => { talk = v; draw(); })); draw();
      box.append(h('div', { class: 'aform col' }, cap, opts, btn('Save', async () => { const r = await ask(() => Net.rpc('post_edit', { id: p.id, p: { caption: cap.value, see, talk } })); if (r) { Object.assign(p, r, { cap: r.cap, see: r.see }); Sheet.close(); UI.toast('Saved'); } }, 'primary wide')));
    } });
  },
  /* who made it together: the author asks, each person says yes themselves */
  team(p) {
    Pages.push('Collaborators', (b, page) => {
      const draw = () => {
        const row = (c, ok) => h('div', { class: 'prow' }, face(c, 44), h('div', null, nameTag(c, { plain: true }), h('small', null, ok ? 'Collaborator' : 'Waiting for their yes')), btn('Remove', async () => { const r = await ask(() => Net.rpc('collab_set', { id: p.id, handle: c.h, yes: false })); if (r) { p.with = r.with; p.asked = r.asked; draw(); } }));
        b.replaceChildren(note('Add the people you made this with. It shows on their profile too once they say yes.'), btn('Add someone', () => Finder.people(async (c) => { Pages.back(); const r = await ask(() => Net.rpc('collab_set', { id: p.id, handle: c.h, yes: true })); if (r) { p.with = r.with; p.asked = r.asked; draw(); } }, 'Add a collaborator'), 'primary wide'), h('div', { class: 'rows' }, (p.with || []).map((c) => row(c, true)), (p.asked || []).map((c) => row(c, false))));
      }; draw();
    });
  },
  async answer(p, yes, el) { if (await ask(async () => { await Net.rpc('collab_answer', { id: p.id, yes }); return true; })) { delete p.asks_me; const q = el && el.querySelector('.vask'); if (q) q.remove(); if (yes) { p.with = [...(p.with || []), Account.me]; UI.toast('Added to your profile'); } } },
  /* a grid of covers; tapping one opens it with the rest to swipe through */
  grid(list, o = {}) { return h('div', { class: 'pgridv' }, list.map((p) => this.cell(p, () => list, o))); },
  cell(p, all) { return h('button', { class: 'pcell', 'aria-label': p.cap ? p.cap.slice(0, 60) : 'Video', onclick: () => Viewer.open(all(), p) }, h('img', { src: Net.file('pictures', p.cover), alt: '', loading: 'lazy' }), p.see ? h('i', null, icon('lock')) : null, p.with ? h('i', null, icon('team')) : null, h('span', null, icon('eye'), short(p.views))); }
};
/* a set of videos, full screen, over whatever page it was opened from */
const Viewer = {
  open(items, at) {
    Deck.wake(); let reel;
    const page = Pages.push('Video', (b) => { reel = new Reel(b, { items, at: Math.max(0, items.indexOf(at)) }); }, { bare: true, cls: 'black', gone: () => { reel.pause(); Deck.drop(); } });
    page.pause = () => reel.pause(); page.resume = () => reel.resume(); page.body.classList.remove('gut');
  },
  async byCode(code) {
    Deck.wake();
    const p = await ask(() => Net.rpc('post_get', { code })); if (p) this.open([p], p); return p;
  }
};

const Feed = {
  kind: 'you', reel: null, skip: new Set(),
  /* called inside the tap on the tab */
  show() {
    if (!Net.on) return this.elsewhere();
    Deck.wake(); const box = $('feed'); box.hidden = false;
    if (this.reel && box.childElementCount) { this.reel.resume(); return; }
    this.draw();
  },
  hide() { if (this.reel) this.reel.pause(); $('feed').hidden = true; },
  draw() {
    const box = $('feed'), kinds = Net.in ? [['following', 'Following'], ['you', 'For you']] : [['you', 'For you']], stage = h('div', { class: 'fstage' });
    box.replaceChildren(stage, h('header', { class: 'gut fhead' }, h('button', { class: 'round', 'aria-label': 'Post a video', onclick: () => (Net.in ? Poster.start() : Account.join('Make a free account to post.')) }, icon('plus')), h('div', { class: 'ftabs' }, kinds.map(([k, label]) => btn(label, () => { this.kind = k; this.draw(); }, k === this.kind ? 'on' : ''))), h('button', { class: 'round', 'aria-label': 'Search', onclick: () => Finder.open() }, icon('search'))));
    if (this.reel) this.reel.pause(); Deck.drop();
    this.reel = new Reel(stage, { more: async (had) => { const l = this.kind === 'following' ? await Net.rpc('feed', { kind: 'following', before: had.length ? had[had.length - 1]._at : undefined }) : await Net.rpc('feed', { kind: 'you', seen: had.map((p) => p.id).concat([...this.skip]).slice(-400) }); return l.filter((p) => !this.skip.has(p.id)); },
      empty: () => (this.kind === 'following' ? nothing('group', 'No videos yet', 'Follow people and their videos show up here.', btn('Find people', () => Finder.open(), 'primary')) : nothing('compass', 'Be the first', 'Nobody has posted yet. Post a video and it shows up here for everyone.', btn('Post a video', () => (Net.in ? Poster.start() : Account.join()), 'primary'))) });
  },
  reset() { if (this.reel) this.reel.pause(); this.reel = null; Deck.drop(); $('feed').replaceChildren(); if (Home.open && Home.tab === 'feed') this.show(); },
  /* the copy of CutRoom inside Claude can't reach the community */
  elsewhere() { const box = $('feed'); box.hidden = false; box.replaceChildren(h('div', { class: 'vid wait' }, Community.card())); }
};
const Community = { card: () => h('div', { class: 'none' }, icon('compass'), h('b', null, 'The community is on the website'), h('p', { class: 'note' }, 'Profiles, posting, followers and messages live at viohe.github.io/CutRoom. Your projects here stay as they are.'), h('a', { class: 'button primary', href: 'https://viohe.github.io/CutRoom/', target: '_blank', rel: 'noopener' }, 'Open the website')) };

/* ---------- comments ---------- */
const Talk = {
  open(p, changed) {
    let reply = null; const list = h('div', { class: 'tlist gut' }), box = h('textarea', { rows: 1, maxlength: 500, placeholder: p.talk === false && !p.mine ? 'Comments are off' : 'Add a comment', 'aria-label': 'Comment', disabled: p.talk === false && !p.mine }), to = h('div', { class: 'treply', hidden: true }), head = h('b', null, '');
    const title = () => { head.textContent = count(p.comments, 'comment'); }; title();
    const aim = (c) => { reply = c; to.hidden = !c; to.replaceChildren(...(c ? [`Replying to @${c.by.h}`, h('button', { 'aria-label': 'Cancel reply', onclick: () => aim(null) }, icon('close'))] : [])); if (c) box.focus(); };
    const row = (c, kids) => {
      const heart = h('button', { class: 'theart' + (c.liked ? ' on' : ''), 'aria-label': 'Like comment', onclick: () => { if (!Net.in) return Account.join(); const yes = !c.liked; c.liked = yes; c.likes = Math.max(0, c.likes + (yes ? 1 : -1)); paint(); Net.rpc('comment_like', { id: c.id, yes }).catch(() => {}); } }), paint = () => { heart.classList.toggle('on', !!c.liked); heart.replaceChildren(icon('heart', c.liked), h('small', null, c.likes ? short(c.likes) : '')); }; paint();
      const el = h('div', { class: 'tcom' }, face(c.by, kids ? 36 : 28), h('div', { class: 'tbody' }, h('div', { class: 'twho' }, nameTag(c.by, { badges: false }), c.author ? h('span', { class: 'mark' }, 'Author') : null), h('p', null, rich(c.body)), h('div', { class: 'tfoot' }, h('small', null, ago(c.at)), h('button', { onclick: () => (Net.in ? aim(c) : Account.join()) }, 'Reply'))), heart);
      onHold(el, () => Sheet.open({ title: `@${c.by.h}`, sub: c.body.slice(0, 80), rows: [{ icon: 'copy', label: 'Copy', fn: () => navigator.clipboard.writeText(c.body).then(() => UI.toast('Copied')).catch(() => {}) }, c.mine ? null : { icon: 'flag', label: 'Report', fn: () => Safety.report('comment', c.id, 'this comment') }, c.mine || p.mine ? { icon: 'trash', label: 'Delete comment', danger: true, fn: async () => { if (await ask(async () => { await Net.rpc('comment_remove', { id: c.id }); return true; })) { p.comments = Math.max(0, p.comments - 1 - (c.replies || 0)); el.remove(); title(); changed(); } } } : null] }));
      if (!kids) return el;
      const under = h('div', { class: 'tkids' }), wrap = h('div', { class: 'twrap' }, el, under); wrap.add = (r) => under.append(row(r));
      if (c.replies) { const show = h('button', { class: 'tmore', onclick: async () => { const l = await ask(() => Net.rpc('comments', { id: p.id, parent: c.id })); if (l) { show.remove(); under.replaceChildren(...l.map((r) => row(r))); } } }, `View ${count(c.replies, 'reply', 'replies')}`); under.append(show); }
      wrap.id = 'com' + c.id; return wrap;
    };
    const send = async () => {
      const body = box.value.trim(); if (!body || go.disabled) return; if (!Net.in) return Account.join('Make a free account to comment.');
      go.disabled = true; const c = await ask(() => Net.rpc('comment_add', { id: p.id, body, parent: reply ? reply.id : undefined })); go.disabled = false; if (!c) return;
      box.value = ''; grow(); p.comments++; title(); changed(); const home = c.parent && document.getElementById('com' + c.parent); if (home) home.add(c); else { const e = feed.holder; if (!e.isConnected) list.replaceChildren(e); e.prepend(row(c, true)); list.scrollTop = 0; } aim(null);
    };
    const go = h('button', { class: 'round primary', 'aria-label': 'Send comment', onclick: send }, icon('send')), grow = () => { box.style.height = 'auto'; box.style.height = Math.min(110, box.scrollHeight) + 'px'; };
    box.addEventListener('input', grow); box.addEventListener('focus', () => { if (!Net.in) { box.blur(); Account.join('Make a free account to comment.'); } });
    const close = () => { this.el = null; sheet.classList.remove('in'); setTimeout(() => el.remove(), 220); };
    const sheet = h('div', { class: 'talk' }, h('header', { class: 'gut' }, head, h('button', { class: 'round', 'aria-label': 'Close comments', onclick: close }, icon('close'))), list, h('footer', { class: 'gut' }, to, h('div', { class: 'askpill' }, box, go)));
    const el = h('div', { class: 'talkshade', onclick: (e) => { if (e.target === el) close(); } }, sheet); this.el = el; $('app').append(el); requestAnimationFrame(() => sheet.classList.add('in'));
    const feed = endless(list, (last, n) => (n && n % 30 ? [] : Net.rpc('comments', { id: p.id, skip: n })), (c) => row(c, true), () => nothing('talk', 'No comments yet', p.talk === false ? 'Comments are off for this video.' : 'Say something first.'));
  }
};

/* ---------- finding people and videos ---------- */
const Finder = {
  open(start = '') {
    Pages.push('Search', (b, page) => {
      const input = h('input', { type: 'search', class: 'find', placeholder: 'People, words or #tags', 'aria-label': 'Search', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off' }), out = h('div'); input.value = start; let t = 0, turn = 0;
      page.title.replaceWith(h('label', { class: 'findrow' }, icon('search'), input));
      const draw = async () => {
        const q = input.value.trim(), mine = ++turn; out.replaceChildren(loading());
        try {
          if (!q) { const [tags, folk, vids] = await Promise.all([Net.rpc('trending'), Net.rpc('find_people', { q: '' }), Net.rpc('find_posts', { q: '', n: 12 })]); if (mine !== turn) return; out.replaceChildren(...[tags.length ? h('div', { class: 'tagrow' }, tags.map((x) => btn('#' + x.tag, () => { input.value = '#' + x.tag; draw(); }))) : null, folk.length ? h('h3', { class: 'psub' }, 'People to follow') : null, folk.length ? h('div', { class: 'rows' }, folk.slice(0, 6).map((c) => Profile.row(c))) : null, vids.length ? h('h3', { class: 'psub' }, 'New videos') : null, vids.length ? Posts.grid(vids) : null].filter(Boolean)); if (!out.childElementCount) out.append(nothing('compass', 'It’s quiet so far', 'New people and videos show up here.')); return; }
          const tag = q.startsWith('#'), [folk, vids] = await Promise.all([tag ? [] : Net.rpc('find_people', { q }), Net.rpc('find_posts', { q })]); if (mine !== turn) return;
          out.replaceChildren(...[folk.length ? h('div', { class: 'rows' }, folk.map((c) => Profile.row(c))) : null, vids.length && folk.length ? h('h3', { class: 'psub' }, 'Videos') : null, vids.length ? Posts.grid(vids) : null].filter(Boolean)); if (!folk.length && !vids.length) out.append(nothing('search', 'Nothing found', 'Check the spelling or try another word.'));
        } catch (e) { if (mine === turn) out.replaceChildren(retry(e.message, draw)); }
      };
      input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(draw, 320); }); b.append(out); draw(); if (!start) setTimeout(() => input.focus(), 280);
    });
  },
  /* pick one person, for a message, a send or a collaborator */
  people(pick, title = 'New message') {
    Pages.push(title, (b, page) => {
      const input = h('input', { type: 'search', class: 'find', placeholder: 'Search by name or @username', 'aria-label': 'Search people', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off' }), out = h('div', { class: 'rows' }); let t = 0, turn = 0;
      const draw = async () => { const q = input.value.trim(), mine = ++turn; try { const l = q ? await Net.rpc('find_people', { q }) : await Net.rpc('people', { handle: Account.me.h, kind: 'following' }); if (mine !== turn) return; const list = l.filter((c) => !c.mine); out.replaceChildren(...(list.length ? list.map((c) => h('button', { class: 'prow', onclick: () => pick(c) }, face(c, 46, false), h('div', null, nameTag(c, { plain: true }), h('small', null, c.n || count(c.followers, 'follower'))))) : [nothing('user', q ? 'Nobody by that name' : 'Search for someone', q ? 'Check the spelling.' : 'People you follow are listed here.')])); } catch (e) { if (mine === turn) out.replaceChildren(retry(e.message, draw)); } };
      input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(draw, 300); }); b.append(h('label', { class: 'findrow' }, icon('search'), input), out); draw(); setTimeout(() => input.focus(), 280);
    });
  }
};

/* ---------- reporting and blocking ---------- */
const Safety = {
  WHYS: [['spam', 'Spam or a scam'], ['harassment', 'Bullying or harassment'], ['hate', 'Hate'], ['sexual', 'Sexual content'], ['minor', 'Puts a child at risk'], ['violence', 'Violence or danger'], ['stolen', 'It’s my work, posted without asking'], ['other', 'Something else']],
  report(kind, target, what) {
    if (!Net.in) return Account.join();
    Sheet.open({ title: `Report ${what}`, sub: 'The person isn’t told who reported it.', rows: this.WHYS.map(([why, label]) => ({ icon: 'flag', label, fn: async () => { if (await ask(async () => { await Net.rpc('report', { kind, target: String(target), why }); return true; })) UI.toast('Thanks. We’ll look at it.'); } })) });
  },
  block(c, then) { Sheet.ask({ title: `Block @${c.h}?`, sub: 'You won’t see each other’s videos, and they can’t message you or follow you. They aren’t told.', yes: 'Block', icon: 'block', fn: async () => { if (await ask(async () => { await Net.rpc('block', { who: c.id, yes: true }); return true; })) { UI.toast(`@${c.h} is blocked`); Feed.reset(); if (then) then(); } } }); },
  async list() { Pages.push('Blocked people', async (b) => { b.append(loading()); const l = await ask(() => Net.rpc('blocked')); b.replaceChildren(l && l.length ? h('div', { class: 'rows' }, l.map((c) => { const el = h('div', { class: 'prow' }, face(c, 44, false), h('div', null, nameTag(c, { plain: true })), btn('Unblock', async () => { if (await ask(async () => { await Net.rpc('block', { who: c.id, yes: false }); return true; })) el.remove(); })); return el; })) : nothing('block', 'Nobody is blocked')); }); }
};
