/* ---------- profiles ---------- */
const Profile = {
  open(handle) { handle = String(handle).toLowerCase().replace(/^@/, ''); if (Talk.el) { Talk.el.remove(); Talk.el = null; } Sheet.close(); Pages.push('@' + handle, (b, page) => this.fill(b, handle, page), { cls: 'person' }); },
  async fill(b, handle, page) {
    b.replaceChildren(loading());
    try { const p = await Net.rpc('profile', { handle }); if (!b.isConnected) return; if (page) page.el.querySelector('.pright').replaceChildren(h('button', { class: 'round', 'aria-label': 'More', onclick: () => this.menu(p) }, icon('more'))); this.draw(b, p); }
    catch (e) { b.replaceChildren(e.status === 404 ? nothing('user', 'This account isn’t here', 'It may have been renamed or closed.') : retry(e.message, () => this.fill(b, handle, page))); }
  },
  menu(p) {
    const url = `${location.origin}${location.pathname}#u/${p.h}`, share = { icon: 'share', label: 'Share profile', fn: async () => { try { if (navigator.share) await navigator.share({ url, title: '@' + p.h + ' on CutRoom' }); else { await navigator.clipboard.writeText(url); UI.toast('Link copied'); } } catch (e) { /* closed */ } } };
    Sheet.open({ title: '@' + p.h, rows: p.mine ? [share] : [share, Net.in ? { icon: 'flag', label: 'Report', fn: () => Safety.report('user', p.id, '@' + p.h) } : null, Net.in ? { icon: 'block', label: `Block @${p.h}`, danger: true, fn: () => Safety.block(p, () => Pages.back()) } : null] });
  },
  /* p is what the server says about someone; own profiles get their own buttons */
  draw(b, p) {
    const num = (n, label, fn) => h('button', { onclick: fn }, h('b', null, short(n)), h('span', null, label)), fans = num(p.followers, p.followers === 1 ? 'Follower' : 'Followers', () => this.people(p, 'followers'));
    const banner = h('div', { class: `pban ${tone(p)}` }, p.banner ? h('img', { src: Net.file('pictures', p.banner), alt: '' }) : null, p.mine ? h('button', { class: 'round pgear', 'aria-label': 'Settings', onclick: () => Settings.open() }, icon('gear')) : null);
    const follow = btn('', async () => { if (!Net.in) return Account.join('Make a free account to follow people.'); const yes = !p.follows; if (!yes) return Sheet.open({ title: `@${p.h}`, rows: [{ icon: 'user', label: 'Unfollow', danger: true, fn: () => set(false) }] }); set(true); }), set = async (yes) => { p.follows = yes || undefined; paint(); const r = await ask(() => Net.rpc('follow', { who: p.id, yes })); if (r) { p.followers = r.followers; fans.querySelector('b').textContent = short(p.followers); } else { p.follows = !yes || undefined; paint(); } }, paint = () => { follow.textContent = p.follows ? 'Following' : p.back ? 'Follow back' : 'Follow'; follow.className = p.follows ? '' : 'primary'; }; paint();
    const act = p.mine ? [btn('Edit profile', () => this.edit()), btn('Titles and badges', () => Ranks.awards())] : [follow, btn('Message', () => (Net.in ? Inbox.write(p) : Account.join('Make a free account to send messages.')))];
    const tabs = [['posts', 'Videos'], ['reposts', 'Reposts'], ['collabs', 'Collaborators'], ...(p.mine ? [['liked', 'Liked'], ['saved', 'Saved']] : [])], bar = h('div', { class: 'ptabs' }), body = h('div', { class: 'pshow' }); let tab = 'posts';
    const show = () => {
      bar.replaceChildren(...tabs.map(([k, label]) => btn(label, () => { tab = k; show(); }, k === tab ? 'on' : '')));
      if (tab === 'collabs') { body.replaceChildren(loading()); Net.rpc('collaborators', { handle: p.h }).then((l) => { if (tab === 'collabs') body.replaceChildren(l.length ? h('div', { class: 'rows' }, l.map((c) => h('button', { class: 'prow', onclick: () => this.open(c.h) }, face(c, 48, false), h('div', null, nameTag(c, { badges: false }), h('small', null, `Made ${count(c.made, 'video')} together`)), h('span', { class: 'mini3' }, (c.covers || []).slice(0, 3).map((x) => h('img', { src: Net.file('pictures', x), alt: '' })))))) : nothing('team', 'No collaborators yet', p.mine ? 'Add people when you post a video you made together. They show up here once they say yes.' : '')); }).catch((e) => body.replaceChildren(retry(e.message, show))); return; }
      const all = []; endless(body, (last, n) => (n && n % 24 ? [] : Net.rpc('profile_posts', { handle: p.h, kind: tab, before: last ? last._at : undefined })), (x) => { all.push(x); return Posts.cell(x, () => all); }, () => ({ posts: nothing('camera', p.mine ? 'Post your first video' : 'No videos yet', p.mine ? 'Finish an edit, then tap Post. It earns points too.' : '', p.mine ? btn('Post a video', () => Poster.start(), 'primary') : null), reposts: nothing('repost', 'No reposts yet'), liked: nothing('heart', 'Nothing liked yet', 'Only you can see this.'), saved: nothing('save', 'Nothing saved yet', 'Only you can see this.') })[tab], h('div', { class: 'pgridv' }));
    };
    b.replaceChildren(...[banner, h('div', { class: 'phead' }, h('div', { class: 'pface' }, face(p, 92, () => p.a && this.photo(p))), h('div', { class: 'pact' }, act)),
      h('div', { class: 'pname' }, p.n ? h('h1', null, p.n) : null, nameTag(p, { size: 22 }), p.back ? h('span', { class: 'mark' }, 'Follows you') : null),
      p.bio ? h('p', { class: 'pbio' }, rich(p.bio)) : null, p.link ? h('a', { class: 'plink', href: p.link, target: '_blank', rel: 'noopener nofollow ugc' }, icon('chain'), p.link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : null,
      h('div', { class: 'pnums' }, num(p.following, 'Following', () => this.people(p, 'following')), fans, num(p.likes, p.likes === 1 ? 'Like' : 'Likes', () => UI.toast(`${p.likes.toLocaleString()} likes on ${count(p.posts, 'video')}`))), p.mine ? Ranks.bar(p) : null, bar, body].filter(Boolean));
    show();
  },
  photo(p) { Sheet.open({ build: (box) => box.append(h('img', { class: 'stillpic', src: Net.file('pictures', p.a), alt: `Picture of @${p.h}` })) }); },
  row(c, extra) {
    const go = btn('', async () => { if (!Net.in) return Account.join(); const yes = !c.follows; c.follows = yes || undefined; paint(); if (!await ask(() => Net.rpc('follow', { who: c.id, yes }))) { c.follows = !yes || undefined; paint(); } }), paint = () => { go.textContent = c.follows ? 'Following' : c.back ? 'Follow back' : 'Follow'; go.className = c.follows ? '' : 'primary'; }; paint();
    return h('div', { class: 'prow', onclick: () => this.open(c.h) }, face(c, 48, false), h('div', null, nameTag(c, { badges: false }), h('small', null, extra || c.n || c.bio || count(c.followers || 0, 'follower'))), c.mine ? null : h('span', { onclick: (e) => e.stopPropagation() }, go));
  },
  people(p, kind) { Pages.push(kind === 'followers' ? `Followers of @${p.h}` : `@${p.h} follows`, (b) => endless(b, (last, n) => (n && n % 50 ? [] : Net.rpc('people', { handle: p.h, kind, before: last ? last._at : undefined })), (c) => this.row(c), () => nothing('group', kind === 'followers' ? 'No followers yet' : 'Not following anyone yet'))); },
  /* ----- changing your own ----- */
  edit() {
    const me = Account.me;
    Pages.push('Edit profile', (b, page) => {
      const field = (label, el, hint) => h('label', { class: 'field' }, h('span', null, label), el, hint || null);
      const input = (o) => { const e = h(o.rows ? 'textarea' : 'input', { type: o.rows ? null : 'text', maxlength: o.max, 'aria-label': o.label, rows: o.rows, autocapitalize: o.plain ? 'none' : null, autocorrect: o.plain ? 'off' : null, spellcheck: o.plain ? 'false' : null }); e.value = o.value || ''; return e; };
      const name = input({ label: 'Name', max: 40, value: me.n }), user = input({ label: 'Username', max: 20, value: me.h, plain: true }), bio = input({ label: 'Bio', max: 240, rows: 3, value: me.bio }), link = input({ label: 'Link', max: 160, value: (me.link || '').replace(/^https:\/\//, ''), plain: true }), left = h('small', null, ''), why = h('small', { class: 'bad' }, '');
      const pics = {}, tick = () => { left.textContent = `${240 - bio.value.length} left`; }; bio.addEventListener('input', tick); tick();
      Account.watchName(user, why, () => me.h);
      const ban = h('button', { class: `pban ${tone(me)}`, 'aria-label': 'Change banner', onclick: () => Crop.pick('Banner', 3, 1500, 500, (blob, url) => { pics.banner = blob; ban.replaceChildren(h('img', { src: url, alt: '' }), h('i', null, icon('image'))); }) }, me.banner ? h('img', { src: Net.file('pictures', me.banner), alt: '' }) : null, h('i', null, icon('image')));
      const pic = h('button', { class: `face ${tone(me)} big`, style: 'width:92px;height:92px;font-size:38px', 'aria-label': 'Change profile picture', onclick: () => Crop.pick('Profile picture', 1, 480, 480, (blob, url) => { pics.avatar = blob; pic.replaceChildren(h('img', { src: url, alt: '' }), h('b', null, icon('image'))); }, true) }, me.a ? h('img', { src: Net.file('pictures', me.a), alt: '' }) : h('i', null, (me.n || me.h)[0].toUpperCase()), h('b', null, icon('image')));
      const save = btn('Save', async () => {
        save.disabled = true; const p = { name: name.value.trim(), bio: bio.value.trim(), link: link.value.trim() }, h2 = user.value.trim().toLowerCase().replace(/^@/, ''); if (h2 !== me.h) p.handle = h2;
        const ok = await ask(async () => { for (const [k, blob] of Object.entries(pics)) { const path = `${Net.s.id}/${k}-${uid('').slice(0, 7)}${Date.now().toString(36)}.jpg`; await Net.upload('pictures', path, blob, 'image/jpeg'); p[k] = path; } return Net.rpc('save_profile', { p }); });
        save.disabled = false; if (!ok) return; Account.take(ok); if (pics.avatar || pics.banner) Net.account('sweep').catch(() => {}); UI.toast('Profile saved'); Pages.back(); Home.refresh('me', true);
      }, 'primary');
      page.el.querySelector('.pright').append(save);
      b.append(h('div', { class: 'pedit' }, ban, h('div', { class: 'phead' }, h('div', { class: 'pface' }, pic))), field('Name', name), field('Username', h('div', { class: 'at' }, '@', user), why), field('Bio', bio, left), field('Link', link));
    });
  }
};

/* choose a picture and frame it: drag to move, pinch or slide to zoom */
const Crop = {
  pick(title, ratio, w, hh, done, round) {
    const input = h('input', { type: 'file', accept: 'image/*', class: 'offscreen' }); document.body.append(input);
    input.onchange = async () => { const f = input.files[0]; input.remove(); if (!f) return; const img = new Image(); img.src = URL.createObjectURL(f); try { await img.decode(); } catch (e) { return UI.toast('That picture can’t be opened'); } this.frame(title, img, w, hh, done, round); };
    input.addEventListener('cancel', () => input.remove()); input.click();
  },
  frame(title, img, w, hh, done, round) {
    Pages.push(title, (b, page) => {
      const cv = h('canvas', { class: 'crop' + (round ? ' roundcrop' : ''), width: w, height: hh, 'aria-label': 'Drag to move, pinch to zoom' }), g = cv.getContext('2d'), fit = Math.max(w / img.naturalWidth, hh / img.naturalHeight); let k = 1, x = 0, y = 0;
      const draw = () => { const s = fit * k, iw = img.naturalWidth * s, ih = img.naturalHeight * s; x = clamp(x, (w - iw) / 2, (iw - w) / 2); y = clamp(y, (hh - ih) / 2, (ih - hh) / 2); g.fillStyle = '#101013'; g.fillRect(0, 0, w, hh); g.imageSmoothingQuality = 'high'; g.drawImage(img, (w - iw) / 2 + x, (hh - ih) / 2 + y, iw, ih); };
      const zoom = h('input', { type: 'range', min: 1, max: 5, step: 0.01, value: 1, 'aria-label': 'Zoom' }); zoom.addEventListener('input', () => { const n = +zoom.value; x *= n / k; y *= n / k; k = n; draw(); });
      const pts = new Map(); let from = null; const mid = () => { const p = [...pts.values()]; return [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length, p.length > 1 ? Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) : 0]; }, base = () => { from = pts.size ? { m: mid(), x, y, k } : null; };
      cv.addEventListener('pointerdown', (e) => { try { cv.setPointerCapture(e.pointerId); } catch (x2) { /* fine */ } pts.set(e.pointerId, [e.clientX, e.clientY]); base(); });
      cv.addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId) || !from) return; pts.set(e.pointerId, [e.clientX, e.clientY]); const m = mid(), r = w / cv.clientWidth; if (m[2] && from.m[2]) { k = clamp((from.k * m[2]) / from.m[2], 1, 5); zoom.value = k; } x = (from.x * k) / from.k + (m[0] - from.m[0]) * r; y = (from.y * k) / from.k + (m[1] - from.m[1]) * r; draw(); });
      for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, (e) => { pts.delete(e.pointerId); base(); });
      page.el.querySelector('.pright').append(btn('Use it', () => cv.toBlob((blob) => { Pages.back(); done(blob, URL.createObjectURL(blob)); }, 'image/jpeg', 0.86), 'primary'));
      b.append(cv, h('div', { class: 'row croprow' }, h('label', null, 'Zoom'), zoom), note('Drag the picture to move it.')); draw();
    });
  }
};

/* ---------- settings ---------- */
const Settings = {
  row: (ic, label, fn, value, cls) => h('button', { class: 'arow' + (cls ? ' ' + cls : ''), onclick: fn }, icon(ic), h('span', null, label), value instanceof Node ? value : value ? h('small', null, value) : null),
  help() {
    const row = this.row, space = h('small', null, '');
    if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { space.textContent = e.usage > 1e9 ? (e.usage / 1e9).toFixed(1) + ' GB' : Math.round((e.usage || 0) / 1e6) + ' MB'; }).catch(() => {});
    return h('div', { class: 'agroup' }, Site.on && !Site.installed() && (IS_IOS || Site.prompt) ? row('add', 'Put CutRoom on your Home Screen', () => { Pages.clear(); Account.install(); }) : null, row('learn', 'Learn CutRoom', () => { Pages.clear(); Learn.all(); }), row('spark', 'Ask AI for help', () => { Pages.clear(); Help.open(); }), row('audio', 'No sound?', () => { Pages.clear(); Modals.open('No sound?', (b) => b.append(Modals.soundTest())); }), row('help', 'Report a problem', () => { Pages.clear(); Modals.open('Report a problem', (b) => b.append(note('Copies what happened on this phone, so you can send it to be fixed.'), Modals.problemReport())); }),
      h('div', { class: 'arow still' }, icon('folder'), h('span', null, 'Space used on this phone'), space));
  },
  open() {
    const me = Account.me, row = this.row, DM = { all: 'Everyone', follow: 'People I follow', none: 'Nobody' };
    Pages.push('Settings', (b) => {
      const owner = h('div'), dm = h('small', null, DM[me.dm] || 'Everyone'), rec = h('small', null, me.recovery ? 'On' : 'Not set');
      if (me.r === 'owner') Net.rpc('owner_stats').then((n) => { if (n) owner.append(h('h3', { class: 'psub' }, 'Your community'), h('div', { class: 'stats' }, [['People', n.people], ['New today', n.today], ['This month', n.month], ['Videos', n.posts]].map(([k, v]) => h('div', null, h('b', null, v.toLocaleString()), h('span', null, k)))), h('div', { class: 'agroup' }, row('flag', 'Reports to look at', () => Mod.open(), String(n.reports)), h('div', { class: 'arow still' }, icon('folder'), h('span', null, 'Video space used', h('em', null, h('u', { style: `width:${Math.min(100, (100 * n.used_mb) / n.room_mb)}%` }))), h('small', null, `${n.used_mb} of ${n.room_mb} MB`)))); }).catch(() => {});
      else if (me.r === 'mod') owner.append(h('div', { class: 'agroup' }, row('flag', 'Reports to look at', () => Mod.open())));
      b.append(owner, h('h3', { class: 'psub' }, 'Account'), h('div', { class: 'agroup' }, row('talk', 'Who can message you', () => Sheet.open({ title: 'Who can message you', sub: 'Messages from people you don’t follow wait as requests.', rows: Object.entries(DM).map(([k, label]) => ({ icon: me.dm === k ? 'check' : 'user', label, fn: async () => { const r = await ask(() => Net.rpc('save_profile', { p: { dm: k } })); if (r) { Account.take(r); dm.textContent = DM[k]; } } })) }), dm), row('lock', 'Change password', () => this.password()), row('save', 'Recovery code', () => this.recovery(rec), rec), row('block', 'Blocked people', () => Safety.list())),
        h('h3', { class: 'psub' }, 'Help'), this.help(), h('div', { class: 'agroup' }, row('group', 'Community rules', () => this.rules()), row('eyeoff', 'Privacy', () => this.privacy())),
        h('div', { class: 'agroup' }, row('out', 'Log out', () => Sheet.open({ title: 'Log out?', sub: me.recovery ? 'Your projects stay on this phone.' : 'Your projects stay on this phone. You have no recovery code, so make sure you know your password.', rows: [{ icon: 'out', label: 'Log out', danger: true, fn: () => Account.logout() }] })), me.r !== 'owner' ? row('trash', 'Delete account', () => Sheet.ask({ title: 'Delete your account?', sub: 'Your profile, videos, comments, messages, titles and badges are removed for good. Projects on this phone stay.', yes: 'Delete account', fn: () => Account.remove() }), null, 'red') : null));
    });
  },
  password() {
    Pages.push('Change password', (b) => {
      const now = Account.secret('Current password', 'current-password'), next = Account.secret('New password', 'new-password'), go = btn('Change password', async () => {
        const p = next.input.value; if (p.length < 8) return UI.toast('Passwords need at least 8 characters.'); go.disabled = true;
        const ok = await ask(async () => { await Net.signIn(Account.me.h, now.input.value); await Net.send('/auth/v1/user', { method: 'PUT', body: { password: p }, token: await Net.token() }); return true; }); go.disabled = false; if (ok) { UI.toast('Password changed'); Pages.back(); }
      }, 'primary wide');
      b.append(now.el, next.el, note('At least 8 characters.'), go);
    });
  },
  recovery(mark) {
    Pages.push('Recovery code', (b) => {
      const code = h('output', { class: 'reccode' }, '••••-••••-••••'), more = h('div', { class: 'duo', hidden: true }), go = btn(Account.me.recovery ? 'Make a new code' : 'Get my code', async () => {
        const c = await ask(() => Net.rpc('recovery_code')); if (!c) return; code.textContent = c; more.hidden = false; go.textContent = 'Make a new code'; go.className = 'wide'; Account.me.recovery = true; Account.keep(); if (mark) mark.textContent = 'On'; Home.refresh('me');
      }, 'primary wide');
      more.append(btn('Copy', async () => { try { await navigator.clipboard.writeText(code.textContent); UI.toast('Copied'); } catch (e) { UI.toast('Take a screenshot instead'); } }), btn('Save as a photo', () => this.codePhoto(code.textContent)));
      b.append(h('div', { class: 'none' }, icon('lock'), h('b', null, 'If you forget your password'), h('p', { class: 'note' }, 'This code lets you set a new one. It works once. Keep it somewhere safe: anyone who has it can get into your account.')), code, more, go, ...(Account.me.recovery ? [note('Making a new code turns the old one off.')] : []));
    });
  },
  async codePhoto(code) {
    const c = h('canvas', { width: 1080, height: 1080 }), g = c.getContext('2d'); g.fillStyle = '#141417'; g.fillRect(0, 0, 1080, 1080); g.textAlign = 'center'; g.fillStyle = '#ffb02e'; g.font = '700 60px -apple-system, sans-serif'; g.fillText('CutRoom recovery code', 540, 380); g.fillStyle = '#fff'; g.font = '700 92px ui-monospace, Menlo, monospace'; g.fillText(code, 540, 560); g.fillStyle = '#9a9aa5'; g.font = '40px -apple-system, sans-serif'; g.fillText('@' + Account.me.h, 540, 670); g.fillText('Keep this private.', 540, 740);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png')); try { await saveFile(blob, 'CutRoom recovery code.png'); } catch (e) { if (e.code !== 'declined') UI.toast('Take a screenshot instead'); }
  },
  /* the same page the website serves, without leaving the app */
  privacy() { Pages.push('Privacy', async (b) => { b.append(loading()); try { const d = new DOMParser().parseFromString(await (await fetch('privacy.html')).text(), 'text/html'), all = [...d.body.children].filter((e) => !e.querySelector('a[href="./"]') && e.tagName !== 'H1'); b.replaceChildren(h('div', { class: 'prose' }, all.map((e) => document.importNode(e, true)))); } catch (e) { b.replaceChildren(retry('Couldn’t load it. Check your connection.', () => { Pages.back(); this.privacy(); })); } }); },
  rules() { Pages.push('Community rules', (b) => b.append(h('div', { class: 'agroup rules' }, [['Post what is yours', 'Your own work, or work you have permission to share.'], ['Be decent', 'No bullying, hate, threats or sharing someone’s private details.'], ['Keep it safe for everyone', 'No sexual content, and nothing that puts a child at risk. That is removed and the account is closed.'], ['No dangerous or illegal stuff', 'No selling drugs or weapons, no encouraging people to hurt themselves or others.'], ['No spam or fakes', 'Don’t pretend to be someone else or trade likes and follows.'], ['13 or older', 'You have to be at least 13 to have an account.']].map(([t, d]) => h('div', { class: 'arow still' }, icon('check'), h('span', null, h('b', null, t), h('small', { class: 'sub' }, d))))), note('See something that breaks these? Tap the three dots on a video, or hold a comment, then Report.'))); }
};

/* ---------- reports, for the owner and moderators ---------- */
const Mod = {
  open() {
    Pages.push('Reports', (b) => {
      const draw = async () => {
        b.replaceChildren(loading()); const l = await ask(() => Net.rpc('mod_queue')); if (!l) return b.replaceChildren(retry('Couldn’t load the reports', draw));
        const WHY = Object.fromEntries(Safety.WHYS);
        b.replaceChildren(l.length ? h('div', { class: 'rows' }, l.map((r) => {
          const who = r.user || (r.post && r.post.by) || (r.comment && r.comment.by) || (r.message && r.message.by), run = async (what) => { if (await ask(async () => { await Net.rpc('mod_act', { kind: r.kind, target: r.target, what }); return true; })) { if (what !== 'ok') Net.account('sweep').catch(() => {}); draw(); } }, act = (what, label, cls) => btn(label, () => (what === 'ban' ? Sheet.ask({ title: who ? `Close @${who.h}’s account?` : 'Close this account?', sub: 'They can’t sign in any more and their videos are taken down.', yes: 'Close the account', icon: 'block', fn: () => run(what) }) : run(what)), cls);
          return h('div', { class: 'mcard' }, h('b', null, `${{ post: 'Video', comment: 'Comment', user: 'Account', message: 'Message' }[r.kind]} · ${count(r.n, 'report')}`), h('small', null, r.whys.map((w) => WHY[w] || w).join(', ')), who ? h('div', { class: 'mwho' }, face(who, 34), nameTag(who, { plain: true })) : note('It’s already gone.'),
            r.post ? h('button', { class: 'mpost', onclick: () => Viewer.open([r.post], r.post) }, h('img', { src: Net.file('pictures', r.post.cover), alt: '' }), h('span', null, r.post.cap || 'No caption')) : r.comment || r.message ? h('blockquote', null, (r.comment || r.message).body) : r.user && r.user.bio ? h('blockquote', null, r.user.bio) : null, (r.notes || []).length ? note(r.notes.join(' / ')) : null,
            h('div', { class: 'duo' }, act('ok', 'It’s fine'), r.kind === 'user' ? null : act('remove', 'Remove it', 'danger'), act('pause', 'Remove and pause 7 days', 'danger'), act('ban', 'Close the account', 'danger')));
        })) : nothing('check', 'Nothing to look at', 'Reports from people show up here.'));
      }; draw();
    });
  }
};
