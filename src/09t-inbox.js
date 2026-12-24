/* ---------- inbox: messages, requests and what happened ---------- */
const Inbox = {
  tab: 'dm', n: { dm: 0, ask: 0, news: 0 }, chat: null, timer: 0,
  /* the numbers on the tab */
  badge(n) {
    if (n) this.n = n; const all = this.n.dm + this.n.ask + this.n.news, t = $('tab_inbox'); if (!t) return;
    let dot = t.querySelector('.dot'); if (!all) { if (dot) dot.remove(); return; }
    if (!dot) { dot = h('span', { class: 'dot' }); t.querySelector('i').append(dot); } dot.textContent = all > 99 ? '99+' : String(all); dot.setAttribute('aria-label', `${all} new`);
  },
  async check() { if (!Net.in || document.hidden) return; try { this.badge(await Net.rpc('unread')); } catch (e) { /* next time */ } },
  /* something arrived over the live channel */
  heard(what, d) {
    if (what === 'read') { if (this.chat && this.chat.id === d.chat) this.chat.seen(d.id); return; }
    if (what === 'dm' && this.chat && this.chat.id === d.chat) { this.chat.fresh(d.gone); return; }
    clearTimeout(this.soon); this.soon = setTimeout(async () => { const was = this.n; await this.check(); if (Home.open && Home.tab === 'inbox' && !Pages.top) Home.refresh('inbox'); if (what === 'dm' && this.n.dm > was.dm && !Pages.top && Home.open && Home.tab !== 'inbox') UI.toast('New message'); if (what === 'notice') Account.soon(); }, 400);
  },
  /* the tab itself */
  page() {
    if (!Net.on) return [h('h2', { class: 'big' }, 'Inbox'), Community.card()];
    const body = h('div', { class: 'inbody' }), seg = h('div', { class: 'seg' }), pill = (n) => (n ? h('b', { class: 'cnt' }, n > 99 ? '99+' : String(n)) : null);
    const draw = () => {
      seg.replaceChildren(h('button', { class: this.tab === 'dm' ? 'on' : '', onclick: () => { this.tab = 'dm'; draw(); } }, 'Messages', pill(this.n.dm + this.n.ask)), h('button', { class: this.tab === 'news' ? 'on' : '', onclick: () => { this.tab = 'news'; draw(); } }, 'Activity', pill(this.n.news)));
      if (this.tab === 'news') return this.news(body);
      this.list(body, false);
    };
    draw();
    return [h('div', { class: 'hrow top0' }, h('h2', { class: 'big' }, 'Inbox'), h('button', { class: 'round', 'aria-label': 'New message', onclick: () => Finder.people((c) => { Pages.back(); this.write(c); }) }, icon('edit'))), seg, body];
  },
  async list(body, asks) {
    if (!body.childElementCount) body.append(loading());
    let l; try { l = await Net.rpc('chats', { ask: asks }); } catch (e) { return body.replaceChildren(retry(e.message, () => this.list(body, asks))); }
    if (!asks && this.tab !== 'dm') return;
    const row = (c) => {
      const m = c.last || {}, says = m.gone ? 'Message removed' : m.body || (m.post ? 'Sent a video' : ''), el = h('button', { class: 'prow cchat' + (c.n ? ' new' : ''), onclick: () => this.open(c.id, c.with) }, face(c.with, 52, false), h('div', null, nameTag(c.with, { badges: false }), h('small', null, (m.mine ? 'You: ' : '') + says)), h('span', { class: 'cside' }, h('small', null, ago(c.at)), c.muted ? icon('eyeoff') : c.n ? h('b', { class: 'cnt' }, String(c.n)) : null));
      onHold(el, () => Sheet.open({ title: '@' + c.with.h, rows: [{ icon: 'user', label: 'View profile', fn: () => Profile.open(c.with.h) }, { icon: 'eyeoff', label: c.muted ? 'Turn alerts back on' : 'Mute', fn: async () => { await ask(() => Net.rpc('chat_set', { chat: c.id, what: 'mute', yes: !c.muted })); this.list(body, asks); } }, { icon: 'trash', label: 'Delete chat', danger: true, fn: async () => { await ask(() => Net.rpc('chat_set', { chat: c.id, what: 'clear', yes: true })); el.remove(); this.check(); } }] }));
      return el;
    };
    const knock = !asks && this.n.ask ? h('button', { class: 'prow asks', onclick: () => Pages.push('Message requests', (b) => { b.append(note('From people you don’t follow. They can’t see that you’ve read a message until you answer.')); const box = h('div'); b.append(box); this.list(box, true); }) }, h('span', { class: 'face', style: 'width:52px;height:52px' }, icon('mail')), h('div', null, h('b', null, 'Message requests'), h('small', null, `${this.n.ask} waiting`)), h('span', { class: 'cside' }, icon('right'))) : null;
    body.replaceChildren(...(l.length || knock ? [h('div', { class: 'rows' }, knock, l.map(row))] : [asks ? nothing('mail', 'No requests') : nothing('talk', 'No messages yet', 'Message someone you’d like to make something with.', btn('New message', () => Finder.people((c) => { Pages.back(); this.write(c); }), 'primary'))]));
  },
  news(body) {
    const SAY = { like: 'liked your video', comment: 'commented:', reply: 'replied:', mention: 'mentioned you', clike: 'liked your comment', repost: 'reposted your video', follow: 'started following you', collab: 'says you made this together', joined: 'said yes to working together' };
    let lastDay = '';
    const row = (n) => {
      const day = Date.now() - new Date(n.at) < 864e5 ? 'Today' : Date.now() - new Date(n.at) < 6048e5 ? 'This week' : 'Earlier', head = day !== lastDay ? h('h3', { class: 'psub' }, day) : null; lastDay = day;
      const go = () => (n.kind === 'follow' ? Profile.open(n.by.h) : n.kind === 'level' ? Ranks.page() : n.kind === 'award' ? Ranks.awards() : n.post && Viewer.byCode(n.post.code));
      const pic = n.by ? face(n.by, 46) : h('span', { class: `face n${n.kind === 'level' ? tierOf(n.n) : 8}`, style: 'width:46px;height:46px' }, n.award && n.award.kind === 'badge' ? badge(n.award.key, 30) : icon(n.kind === 'level' ? 'star' : 'trophy'));
      const words = n.kind === 'level' ? h('p', null, h('b', null, `You reached level ${n.n}`)) : n.kind === 'award' ? h('p', null, h('b', null, n.award ? n.award.name : 'Something new'), ` ${n.award && n.award.kind === 'title' ? 'title' : 'badge'} unlocked`) : h('p', null, nameTag(n.by, { plain: true }), ' ', SAY[n.kind] || '', n.body && n.kind !== 'clike' ? ' ' + n.body : '');
      let side = n.post ? h('img', { class: 'nthumb', src: Net.file('pictures', n.post.cover), alt: '' }) : null;
      if (n.kind === 'follow') { const c = { ...n.by, follows: n.follows, back: true }, b = btn('', async () => { const yes = !c.follows; if (await ask(() => Net.rpc('follow', { who: c.id, yes }))) { c.follows = yes; paint(); } }), paint = () => { b.textContent = c.follows ? 'Following' : 'Follow back'; b.className = c.follows ? '' : 'primary'; }; paint(); side = b; }
      const el = h('div', { class: 'prow news' + (n.fresh ? ' new' : ''), onclick: go }, pic, h('div', null, words, h('small', null, ago(n.at)), n.open ? h('div', { class: 'duo' }, btn('Yes, we did', (e) => answer(e, true), 'primary'), btn('No', (e) => answer(e, false))) : null), side ? h('span', { onclick: (e) => { if (side.tagName === 'BUTTON') e.stopPropagation(); } }, side) : null);
      const answer = async (e, yes) => { e.stopPropagation(); if (await ask(async () => { await Net.rpc('collab_answer', { id: n.post.id, yes }); return true; })) { el.querySelector('.duo').remove(); UI.toast(yes ? 'It’s on your profile too now' : 'Okay, you’re not on it'); Account.soon(); } };
      return head ? h('div', null, head, el) : el;
    };
    endless(body, async (last, n) => { const l = n && n % 40 ? [] : await Net.rpc('notices', { before: last ? last.id : undefined }); if (!last) { this.n.news = 0; this.badge(); } return l; }, row, () => nothing('bell', 'Nothing yet', 'Likes, comments and new followers show up here.'));
  },
  /* start (or carry on) a chat with someone */
  async write(c) { const chat = await ask(() => Net.rpc('chat_open', { who: c.id })); if (chat) this.open(chat.id, chat.with, chat); },
  open(id, who, known) {
    let info = known || null, first = null, last = 0, readTo = 0, done = false; const log = h('div', { class: 'clog gut' }), box = h('textarea', { rows: 1, maxlength: 2000, placeholder: 'Message', 'aria-label': 'Message' }), notice = h('div', { class: 'cnote gut', hidden: true });
    const down = () => { log.scrollTop = log.scrollHeight; };
    const bubble = (m) => {
      const el = h('div', { class: 'cmsg' + (m.mine ? ' me' : '') + (m.gone ? ' gone' : ''), id: 'msg' + m.id }, m.gone ? 'Message removed' : m.post ? (m.post.gone ? h('span', { class: 'cpost off' }, 'This video isn’t available') : h('button', { class: 'cpost', onclick: () => Viewer.byCode(m.post.code) }, h('img', { src: Net.file('pictures', m.post.cover), alt: '' }), h('span', null, h('b', null, '@' + m.post.h), m.post.cap || ''))) : null, m.body ? h('span', { class: 'cbub' }, rich(m.body)) : null);
      if (!m.gone) onHold(el, () => Sheet.open({ title: m.mine ? 'Your message' : '@' + who.h, rows: [m.body ? { icon: 'copy', label: 'Copy', fn: () => navigator.clipboard.writeText(m.body).then(() => UI.toast('Copied')).catch(() => {}) } : null, m.mine ? { icon: 'trash', label: 'Take it back', danger: true, fn: async () => { if (await ask(async () => { await Net.rpc('message_remove', { id: m.id }); return true; })) swap({ ...m, gone: true, body: null, post: null }); } } : { icon: 'flag', label: 'Report', fn: () => Safety.report('message', m.id, 'this message') }] }));
      return el;
    };
    const swap = (m) => { const o = document.getElementById('msg' + m.id); if (o) o.replaceWith(bubble(m)); };
    let lastAt = 0;
    const put = (m, top) => { const at = new Date(m.at).getTime(), line = at - lastAt > 36e5 ? h('small', { class: 'cday' }, new Date(m.at).toLocaleString(undefined, Date.now() - at < 864e5 ? { hour: 'numeric', minute: '2-digit' } : { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : null; if (!top) lastAt = at; return line ? [line, bubble(m)] : [bubble(m)]; };
    const mark = () => { for (const x of log.querySelectorAll('.seenmark')) x.remove(); const mine = [...log.querySelectorAll('.cmsg.me')].pop(); if (mine && +mine.id.slice(3) <= readTo) mine.after(h('small', { class: 'seenmark' }, 'Seen')); };
    const read = () => { if (last && !(info && info.ask)) Net.rpc('chat_read', { chat: id, id: last }).then(() => this.check()).catch(() => {}); };
    const load = async () => {
      try {
        const [i, l] = await Promise.all([info || Net.rpc('chat_get', { chat: id }), Net.rpc('messages', { chat: id })]); info = i; readTo = i.read || 0; if (!log.isConnected) return;
        log.replaceChildren(...l.flatMap((m) => put(m))); if (l.length) { first = l[0].id; last = l[l.length - 1].id; done = l.length < 40; } else { done = true; log.append(h('div', { class: 'none' }, face(who, 84, false), nameTag(who, { size: 20 }), h('p', { class: 'note' }, 'Say hi, or ask them to make something with you.'))); }
        state(); mark(); down(); read();
      } catch (e) { log.replaceChildren(retry(e.message, load)); }
    };
    const older = async () => { if (done || !first || older.busy) return; older.busy = true; const l = await ask(() => Net.rpc('messages', { chat: id, before: first }), true); older.busy = false; if (!l) return; if (!l.length) { done = true; return; } first = l[0].id; done = l.length < 40; const was = log.scrollHeight, keep = lastAt; lastAt = 0; const els = l.flatMap((m) => put(m, true)); lastAt = keep; log.prepend(...els); log.scrollTop += log.scrollHeight - was; };
    log.addEventListener('scroll', () => { if (log.scrollTop < 80) older(); }, { passive: true });
    const fresh = async (gone) => { if (gone) { swap({ id: gone, gone: true, at: new Date() }); return; } const l = await ask(() => Net.rpc('messages', { chat: id, after: last }), true); if (!l || !l.length || !log.isConnected) return; const near = log.scrollHeight - log.scrollTop - log.clientHeight < 160; if (!last) log.replaceChildren(); for (const m of l) if (m.id > last) { log.append(...put(m)); last = m.id; } mark(); if (near) down(); read(); };
    const state = () => {
      const off = info && info.blocked; box.disabled = !!off; notice.hidden = !(info && (info.ask || info.waiting || off));
      if (off) notice.replaceChildren('You can’t message this account.');
      else if (info && info.ask) notice.replaceChildren(h('span', null, `@${who.h} wants to message you. Answering accepts it.`), h('div', { class: 'trio' }, btn('Accept', async () => { await ask(() => Net.rpc('chat_answer', { chat: id, yes: true })); delete info.ask; state(); read(); }, 'primary'), btn('Delete', async () => { await ask(() => Net.rpc('chat_answer', { chat: id, yes: false })); Pages.back(); this.check(); }), btn('Block', () => Safety.block(who, () => Pages.back()), 'danger')));
      else if (info && info.waiting) notice.replaceChildren(`Waits as a request until @${who.h} answers.`);
    };
    const send = async () => {
      const body = box.value.trim(); if (!body || go.disabled) return; go.disabled = true; const m = await ask(() => Net.rpc('say', { chat: id, body })); go.disabled = false; if (!m) return;
      if (!last) log.replaceChildren(); box.value = ''; grow(); if (m.id > last) { log.append(...put(m)); last = m.id; } if (info && info.ask) { delete info.ask; state(); this.check(); } mark(); down();
    };
    const go = h('button', { class: 'round primary', 'aria-label': 'Send', onclick: send }, icon('send')), grow = () => { box.style.height = 'auto'; box.style.height = Math.min(120, box.scrollHeight) + 'px'; }; box.addEventListener('input', grow);
    const page = Pages.push('', (b, pg) => {
      pg.body.classList.remove('gut'); pg.title.replaceWith(h('button', { class: 'cwho', onclick: () => Profile.open(who.h) }, face(who, 36, false), h('div', null, nameTag(who, { badges: false }), who.n ? h('small', null, who.n) : null)));
      b.append(log, notice, h('footer', { class: 'gut cfoot' }, h('button', { class: 'round', 'aria-label': 'Send one of your videos', onclick: () => this.pickPost((p) => ask(async () => { const m = await Net.rpc('say', { chat: id, body: '', post: p.id }); if (!last) log.replaceChildren(); log.append(...put(m)); last = m.id; down(); })) }, icon('plus')), h('div', { class: 'askpill' }, box, go))); log.append(loading());
    }, { cls: 'chatpage', gone: () => { clearInterval(tick); if (this.chat && this.chat.id === id) this.chat = null; Keys.after = null; if (Home.tab === 'inbox') Home.refresh('inbox'); } });
    Keys.after = () => down(); this.chat = { id, fresh, seen: (n) => { readTo = Math.max(readTo, n); mark(); } };
    /* the live channel tells us at once; this is for when it is down */
    let k = 0; const tick = setInterval(() => { if (!document.hidden && (!Net.live.ok || ++k % 6 === 0)) fresh(); }, 5000);
    page.resume = () => { this.chat = { id, fresh, seen: (n) => { readTo = Math.max(readTo, n); mark(); } }; fresh(); }; load();
  },
  pickPost(done) { Pages.push('Send a video', (b) => { const box = h('div'); b.append(box); endless(box, (last, n) => (n && n % 24 ? [] : Net.rpc('profile_posts', { handle: Account.me.h, kind: 'posts', before: last ? last._at : undefined })), (p) => { const c = Posts.cell(p, () => [p]); c.replaceWith(c); const el = h('button', { class: 'pcell', onclick: () => { Pages.back(); done(p); } }, h('img', { src: Net.file('pictures', p.cover), alt: '' })); return el; }, () => nothing('camera', 'You haven’t posted yet', 'Post a video first, then you can send it here.'), h('div', { class: 'pgridv' })); }); }
};
