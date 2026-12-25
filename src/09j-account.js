/* ---------- the public website: updates, installing ----------
   window.CR_SITE is only there in the website build (see build.py). The key in it is the public kind. */
const Site = {
  get on() { return !!window.CR_SITE; },
  /* a random code that stands for this phone */
  async device() {
    if (this.code) return this.code;
    try { this.code = localStorage.getItem('cr.device'); } catch (e) { /* fall through */ }
    if (!this.code) { try { this.code = await Store.get('kv', 'device'); } catch (e) { /* no storage */ } }
    if (!this.code) this.code = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('cr.device', this.code); } catch (e) { /* optional */ }
    Store.put('kv', 'device', this.code).catch(() => {});
    return this.code;
  },
  /* running from its own icon, not in a browser tab */
  installed: () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches,
  /* pages opened inside other apps can't be put on the Home Screen */
  inside: () => (/Instagram|FBAN|FBAV|TikTok|musical_ly|Snapchat|Twitter|Line\//i.test(navigator.userAgent) || (IS_IOS && !/Safari\//.test(navigator.userAgent))),
  /* A newer version is put on the same address. The app opens at once from the copy on this phone (see site/sw.js)
     and swaps to the new one by itself while nothing has been touched yet. Later it is offered on the home
     screen, never forced mid-edit. */
  touched: false,
  watch() {
    if (!this.on) return;
    addEventListener('pointerdown', () => { this.touched = true; }, { capture: true, once: true });
    if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.fresh) this.newer(e.data.fresh); }); }
    const look = async () => {
      try { const v = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json(); this.newer(v.build); } catch (e) { /* offline */ }
    };
    $('update').onclick = () => { UI.busy('Updating CutRoom'); this.renew(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    setInterval(look, 30 * 60 * 1000);
    setTimeout(look, 2500);
  },
  newer(build) {
    if (!build || build === window.CR_SITE.build) return;
    $('update').hidden = false; let once = false;
    /* still on the way in, with nothing typed, or not touched at all: switch without asking, once for each version */
    const waiting = !$('auth').hidden && ![...$('auth').querySelectorAll('input')].some((x) => x.value && x.type !== 'email' && x.id !== 'authLogin');
    try { once = sessionStorage.getItem('cr.fresh') !== build; if (once && (waiting || !this.touched) && !Pages.top) sessionStorage.setItem('cr.fresh', build); else once = false; } catch (e) { once = false; }
    if (once && !Exporter.running) this.renew();
  },
  /* put the newest page where the app opens from, then open it */
  async renew() {
    await Saver.now();
    try { const key = location.origin + location.pathname, r = await withTimeout(fetch(key, { cache: 'reload' }), 20000, 'the update'); if (r.ok && window.caches) await (await caches.open('cutroom-shell')).put(key, r); } catch (e) { /* the old copy still works */ }
    location.reload();
  }
};

/* ---------- accounts ----------
   On the website an account is a username and a password (see Net and server/). The email is only a
   way to sign in: the server turns it into a one-way scramble before anything is stored, so nobody
   can read it there. This phone remembers it to fill in the form.
   Inside Claude there is no community, so an email is all it asks for, and it stays in the person's
   own private part of the artifact's storage. */
const Account = {
  me: null, link: null, peek: false, guest: false, claim: null,
  valid: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
  async load() {
    let text = null;
    try { text = localStorage.getItem('cr.account'); } catch (e) { /* fall through */ }
    if (!text) { try { text = await Store.get('kv', 'account'); } catch (e) { /* no storage */ } }
    try { const a = JSON.parse(text); if (a && (a.email || a.h)) { delete a.r; this.me = a; } } catch (e) { /* none */ }
    if (Net.on) await Net.load();
    return this.me;
  },
  async keep() {
    const text = JSON.stringify(this.me);
    try { localStorage.setItem('cr.account', text); } catch (e) { /* optional */ }
    try { await Store.put('kv', 'account', text); } catch (e) { /* optional */ }
  },
  /* what the server says about me, kept so the app opens without waiting for it */
  take(m) { const email = (this.me || {}).email || ''; this.me = { ...m, email, fresh: undefined, at: Date.now() }; this.keep(); Inbox.badge(m.unread); if (Crown.on !== (m.r === 'owner')) { Crown.on = m.r === 'owner'; Crown.chip(); } return this.me; },
  async refresh() {
    if (!Net.on || !Net.in) return null;
    try {
      const m = await Net.rpc('me', { off: -new Date().getTimezoneOffset() }); if (!Net.in) return null;
      this.take(m); this.sendEdits(); Net.live.open(); if (Home.open && Home.tab === 'me' && !Pages.top) Home.refresh('me', false, true); if (!this.welcome()) Ranks.celebrate(m.fresh); return m;
    } catch (e) { if (e.status === 403) { UI.toast(e.message); this.logout(); } return null; }
  },
  soon() { clearTimeout(this.t); this.t = setTimeout(() => this.refresh(), 1200); },
  /* a finished export counts once for each project. It waits on the phone until there is a connection. */
  async madeEdit() {
    if (!Site.on || projectDuration() < 1) return;
    try {
      const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(P.id + (this.me ? this.me.id : ''))), key = [...new Uint8Array(d)].slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('');
      const list = JSON.parse(localStorage.getItem('cr.edits') || '[]'); if (!list.some((x) => x.key === key)) list.push({ key, secs: Math.round(projectDuration() * 10) / 10 }); localStorage.setItem('cr.edits', JSON.stringify(list.slice(-60)));
    } catch (e) { return; }
    this.sendEdits();
  },
  async sendEdits() {
    let list; try { list = JSON.parse(localStorage.getItem('cr.edits') || '[]'); } catch (e) { return; }
    if (!list.length || !Net.in || this.sending) return; this.sending = true;
    try { while (list.length) { await Net.rpc('made_edit', list[0]); list.shift(); localStorage.setItem('cr.edits', JSON.stringify(list)); } this.soon(); } catch (e) { /* next time */ }
    this.sending = false;
  },

  /* ----- inside Claude ----- */
  cloud() {
    if (!this.link) this.link = (async () => {
      if (!window.claude || !window.claude.use) return null;
      try {
        const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
        const id = user && await user.id();
        return db && id ? { db, user, id, mine: db.doc(`data/users/${id}/profile`) } : null;
      } catch (e) { return null; }
    })();
    return this.link;
  },
  async sync() {
    if (Site.on || !this.me || this.me.synced) return;
    const c = await this.cloud();
    if (!c || !this.me) return;
    try {
      const snap = await c.mine.get();
      if (!snap.exists || snap.data().email !== this.me.email) await c.mine.set({ email: this.me.email, joined: this.me.joined });
      await c.db.doc('members/' + c.id).set({ joined: this.me.joined });
      this.me.synced = true; this.keep();
    } catch (e) { Loader.note('account: ' + (e.code || e.message)); }
  },
  /* how many people have signed up here; only the owner may ask */
  async count() {
    const c = await this.cloud();
    if (!c || !await c.user.isOwner()) return null;
    try { return { total: (await c.db.collection('members').get()).size }; } catch (e) { return null; }
  },

  init() {
    window.addEventListener('online', () => { this.sync(); this.refresh(); });
    if (!Site.on) { window.addEventListener('online', () => this.crown()); return this.here(); }
    Keys.init();
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (Net.in) { this.refresh(); Net.live.open(); } });
    setInterval(() => { if (!Net.live.ok) Inbox.check(); }, 60000);
    const key = Route.owner(); if (key) this.claim = key;
    window.addEventListener('hashchange', () => { const k = Route.owner(); if (k && k !== this.claim) { this.claim = k; if (Net.in) this.own(); else this.first(); } else if (Net.in) Route.go(); else Route.guest(); });
    if (Net.in) { this.refresh().then(() => this.own()); return Route.go(); }
    if (this.claim) return this.first();
    if (Route.guest()) return;
    if (!this.me && !Site.installed() && !this.skipped() && (IS_IOS || Site.prompt)) return this.install();
    this.show();
  },
  /* Inside Claude, Claude already knows who is here. The account is kept with them as well as on this
     phone, so it comes back by itself if the phone has forgotten it. Nobody signs up twice. */
  async here() {
    if (this.me) { this.sync(); return this.crown(); }
    let left = false; try { left = !!localStorage.getItem('cr.left'); } catch (e) { /* optional */ }
    if (left) { this.show(); return this.crown(); }
    const box = $('auth'); box.hidden = false; box.replaceChildren(h('div', { class: 'gut away' }, logo(), h('div', { class: 'turning', role: 'status', 'aria-label': 'Opening your account' }), 'Opening your account'));
    const back = this.recall(), found = await Promise.race([back, sleep(8000)]);
    if (found) return this.enter();
    if (!this.me) this.show();
    /* a slow answer still counts, as long as the form is untouched */
    if (found === undefined) back.then((ok) => { const f = $('authEmail'); if (ok && f && !f.value) this.enter(); else if (ok && f) this.me = null; });
    this.crown();
  },
  async recall() {
    const c = await this.cloud(); if (!c) return false;
    for (let n = 0; n < 3; n++) {
      try {
        const s = await c.mine.get();
        if (s.exists) { const d = s.data(); if (!d.email) return false; this.me = { email: d.email, joined: d.joined || Date.now(), synced: true }; this.keep(); return true; }
        if (!s.metadata || !s.metadata.fromCache) return false;
      } catch (e) { Loader.note('account: ' + (e.code || e.message)); }
      await sleep(1200);
    }
    return false;
  },
  /* Is this the owner of CutRoom? Claude answers that from who is signed in to Claude, so it can't be claimed. */
  async crown() {
    if (Site.on) return;
    const c = await this.cloud(); let mine = false; try { mine = !!c && (await c.user.isOwner()) === true; } catch (e) { /* not known: no crown */ }
    if (mine !== Crown.on) { Crown.on = mine; Crown.chip(); if (Home.open && Home.tab === 'me') Home.render('me'); }
    if (!mine || !this.me || !$('auth').hidden || this.hailed) return;
    this.hailed = true;
    try { if (localStorage.getItem('cr.hailed')) return; const s = await c.mine.get(); if (s.exists && s.data().hailed) return; } catch (e) { return; }
    Crown.hail(() => { try { localStorage.setItem('cr.hailed', '1'); } catch (e) { /* optional */ } c.mine.update({ hailed: true }).catch(() => {}); });
  },
  skipped() { try { return !!localStorage.getItem('cr.noinstall'); } catch (e) { return false; } },
  /* first visit on a phone: the Home Screen version keeps projects safe and opens full screen */
  install() {
    const box = $('auth'), step = (n, ic, text) => h('li', null, h('i', null, icon(ic)), h('span', null, text));
    box.hidden = false;
    const later = () => { try { localStorage.setItem('cr.noinstall', '1'); } catch (e) { /* optional */ } if (Net.in) box.hidden = true; else this.show(); };
    const steps = Site.inside() ? [step(1, 'more', 'Tap the menu in this app (••• or the compass)'), step(2, 'open', 'Choose “Open in Safari”'), step(3, 'check', 'Come back to this page there')]
      : [step(1, 'share', ['Tap ', h('b', null, 'Share'), ' in Safari. If you don’t see it, tap ••• first']), step(2, 'add', ['Choose ', h('b', null, 'Add to Home Screen'), ', then ', h('b', null, 'Add')]), step(3, 'check', ['Open ', h('b', null, 'CutRoom'), ' from your Home Screen'])];
    box.replaceChildren(h('div', { class: 'gut ain' }, logo(), h('h1', null, Site.inside() ? 'Open CutRoom in Safari' : 'Put CutRoom on your Home Screen'),
      h('p', { class: 'note' }, Site.inside() ? 'This app’s built-in browser can’t install it or keep your projects.' : 'It opens full screen, works without internet, and keeps your projects safe.'),
      Site.prompt ? btn('Install CutRoom', async () => { const p = Site.prompt; Site.prompt = null; p.prompt(); await p.userChoice.catch(() => {}); later(); }, 'primary') : h('ol', { class: 'steps' }, steps),
      btn('Not now, use it here', later, 'ghost')));
  },

  /* ----- the way in: an email, then a username and password. Coming back is one screen. ----- */
  door(title, text, ...kids) { const box = $('auth'); box.hidden = false; box.scrollTop = 0; box.replaceChildren(h('div', { class: 'gut ain' }, logo(), h('h1', null, title), text ? h('p', { class: 'note' }, text) : null, ...kids.filter(Boolean), this.peek ? btn('Keep watching without an account', () => { this.later(); if (!Pages.top) Home.render('feed'); }, 'ghost') : null)); return box; },
  form(fields, label, go) {
    const msg = h('p', { class: 'amsg', role: 'alert' }), b = h('button', { class: 'primary', type: 'submit' }, label);
    const el = h('form', { novalidate: '', onsubmit: async (e) => { e.preventDefault(); if (b.disabled) return; msg.replaceChildren(); b.disabled = true; b.classList.add('working'); try { await go(msg); } catch (x) { const act = x.act || (x.offline && Site.on ? h('button', { type: 'button', class: 'link', onclick: () => this.later() }, 'Use CutRoom without an account for now') : null); msg.replaceChildren(x.message || 'Something went wrong. Try again.', act ? h('div', null, act) : ''); } b.disabled = false; b.classList.remove('working'); } }, fields, msg, b);
    el.say = (...x) => msg.replaceChildren(...x); return el;
  },
  emailField(value) { return h('input', { type: 'email', id: 'authEmail', name: 'email', placeholder: 'you@example.com', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', 'aria-label': 'Email', value: value || '' }); },
  /* the editor works without an account; everything shared needs one */
  later() { this.peek = true; const box = $('auth'); box.hidden = true; box.replaceChildren(); if (Home.open) Home.render(Home.tab); },
  /* a password box with an eye to look at what was typed */
  secret(label, auto) {
    const input = h('input', { type: 'password', name: 'password', 'aria-label': label, placeholder: label, autocomplete: auto, autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', maxlength: 72, enterkeyhint: 'go' });
    const eye = h('button', { type: 'button', class: 'peek', 'aria-label': 'Show password', onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; eye.replaceChildren(icon(on ? 'eyeoff' : 'eye')); eye.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); } }, icon('eye'));
    return { input, el: h('div', { class: 'secret' }, input, eye) };
  },
  /* says at once whether a username can be had */
  watchName(input, out, mine = () => '') {
    let t = 0, turn = 0;
    input.addEventListener('input', () => {
      const at = input.selectionStart, clean = input.value.toLowerCase().replace(/[^a-z0-9]/g, ''); if (clean !== input.value) { input.value = clean; try { input.setSelectionRange(at, at); } catch (e) { /* fine */ } }
      clearTimeout(t); const k = ++turn; out.className = ''; out.textContent = ''; if (!clean || clean === mine()) return;
      t = setTimeout(async () => { try { const r = await Net.rpc('handle_free', { handle: clean }); if (k !== turn) return; out.className = r.why ? 'bad' : 'good'; out.textContent = r.why || `@${r.handle} is free`; } catch (e) { /* checked again on the way in */ } }, 320);
    });
  },
  show() {
    if (Site.on) return this.me && this.me.email && !this.me.h ? this.second(this.me.email, true) : this.first();
    const input = this.emailField(); let sure = '';
    const form = this.form([h('label', { for: 'authEmail' }, 'Your email'), input], 'Continue', async (msg) => {
      const email = input.value.trim().toLowerCase(); if (!this.checkEmail(email, input, msg, form, sure === email)) { sure = email; return; }
      input.blur(); this.me = { email, joined: Date.now() }; await this.keep(); try { localStorage.removeItem('cr.left'); } catch (x) { /* optional */ } this.enter(); this.sync(); // the app never waits for this
    });
    this.door('Welcome to CutRoom', 'Enter your email to start. There is no password to remember.', form, h('p', { class: 'note small' }, 'Your email stays private to you. CutRoom only counts how many people have signed up.'));
  },
  /* true when it can be used; says what looks wrong otherwise */
  checkEmail(email, input, msg, form, sure) {
    if (!this.valid(email)) { msg.textContent = 'Enter your full email address, like you@example.com'; return false; }
    const better = this.typo(email); if (!better || sure) return true;
    msg.replaceChildren('Did you mean ', h('button', { type: 'button', class: 'link', onclick: () => { input.value = better; msg.textContent = ''; form.requestSubmit(); } }, better), '? If not, tap Continue again.'); return false;
  },
  first(value) {
    const input = this.emailField(value); let sure = '';
    const form = this.form([h('label', { for: 'authEmail' }, 'Your email'), input], 'Continue', async (msg) => { const email = input.value.trim().toLowerCase(); if (!this.checkEmail(email, input, msg, form, sure === email)) { sure = email; return; }
      if (this.claim) { const r = await Net.rpc('claim_check', { key: this.claim, email }); if (r.has) return this.login(email); }
      this.second(email); });
    this.door(this.claim ? 'Set up your owner account' : 'Welcome to CutRoom', this.claim ? 'Use the email you signed up with first. This private link works once.' : 'Edit like a pro on your phone, and share what you make.', form, h('p', { class: 'aswap' }, 'Already have an account? ', h('button', { type: 'button', class: 'link', onclick: () => this.login(input.value.trim()) }, 'Log in')), h('p', { class: 'note small' }, 'Your email is only for signing in. It’s scrambled before it’s saved, so nobody can read it. ', h('button', { type: 'button', class: 'link', onclick: () => Settings.privacy() }, 'Privacy')));
  },
  second(email, old) {
    const user = h('input', { type: 'text', id: 'authUser', name: 'username', placeholder: 'yourname', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', maxlength: 20, enterkeyhint: 'next', 'aria-label': 'Username' }), out = h('small', null, ''), pass = this.secret('Password', 'new-password'); this.watchName(user, out);
    const form = this.form([h('label', { for: 'authUser' }, 'Pick a username'), h('div', { class: 'at' }, '@', user), out, h('label', null, 'Make a password'), pass.el, h('small', null, 'At least 8 characters')], 'Create account', async () => {
      const handle = user.value.trim(), password = pass.input.value;
      if (!handle) throw new Error('Pick a username.'); if (password.length < 8) throw new Error('Your password needs at least 8 characters.');
      let r; try { r = await Net.account('join', { email, handle, password }); }
      catch (e) { if (e.status === 409 && /email/.test(e.message)) { /* the same person coming back may just have used the wrong door */ try { await Net.signIn(email, password); return this.inside(email); } catch (x) { e.act = h('button', { type: 'button', class: 'link', onclick: () => this.login(email) }, 'Log in'); } } throw e; }
      await Net.signIn('', password, r.address); this.inside(email, true);
    });
    this.door(old ? 'One more step' : 'Create your account', old ? 'Accounts now have a username and password, so you can post, follow people and get messages.' : null, h('button', { type: 'button', class: 'usemail', onclick: () => this.first(email) }, icon('mail'), h('span', null, email), h('small', null, 'Change')), form,
      h('p', { class: 'note small' }, 'By creating an account you say you’re 13 or older and agree to the ', h('button', { type: 'button', class: 'link', onclick: () => Settings.rules() }, 'community rules'), '.'), old ? h('p', { class: 'aswap' }, 'Already have a username? ', h('button', { type: 'button', class: 'link', onclick: () => this.login(email) }, 'Log in')) : null, old ? btn('Not now', () => this.later(), 'ghost') : null);
    if (!old) setTimeout(() => { if (!form.contains(document.activeElement)) user.focus(); }, 60);
  },
  login(value) {
    const user = h('input', { type: 'text', id: 'authLogin', name: 'username', placeholder: 'Email or @username', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', 'aria-label': 'Email or username', value: value || (this.me && (this.me.h || this.me.email)) || '' }), pass = this.secret('Password', 'current-password');
    const form = this.form([h('label', { for: 'authLogin' }, 'Email or username'), user, h('label', null, 'Password'), pass.el], 'Log in', async () => { const l = user.value.trim(); if (!l || !pass.input.value) throw new Error('Enter your email or username, and your password.'); await Net.signIn(l, pass.input.value); await this.inside(this.valid(l) ? l.toLowerCase() : ''); });
    this.door('Welcome back', null, form, h('p', { class: 'aswap' }, h('button', { type: 'button', class: 'link', onclick: () => this.lost(user.value.trim()) }, 'Forgot your password?')), h('p', { class: 'aswap' }, 'New here? ', h('button', { type: 'button', class: 'link', onclick: () => this.first() }, 'Create an account')));
  },
  lost(value) {
    const user = h('input', { type: 'text', placeholder: 'Email or @username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Email or username', value: value || '' }), code = h('input', { type: 'text', placeholder: 'XXXX-XXXX-XXXX', autocapitalize: 'characters', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Recovery code' }), pass = this.secret('New password', 'new-password');
    const form = this.form([h('label', null, 'Email or username'), user, h('label', null, 'Recovery code'), code, h('label', null, 'New password'), pass.el], 'Set new password', async () => { if (pass.input.value.length < 8) throw new Error('Your password needs at least 8 characters.'); const r = await Net.account('reset', { login: user.value.trim(), code: code.value, password: pass.input.value }); await Net.signIn('', pass.input.value, r.address); await this.inside(''); UI.toast('Your password is changed'); });
    this.door('Get back in', 'Use the recovery code you saved from Settings. It works once.', form, h('p', { class: 'aswap' }, h('button', { type: 'button', class: 'link', onclick: () => this.login(user.value.trim()) }, 'Back to log in')));
  },
  /* signed in: fetch who I am, then open the app */
  async inside(email, fresh) {
    this.me = { email: email || (this.me && this.me.email) || '' };
    const m = await Net.rpc('me', { off: -new Date().getTimezoneOffset() }); this.take(m); this.peek = false; if (document.activeElement) document.activeElement.blur(); this.enter(); Net.live.open(); Feed.reset(); this.sendEdits();
    if (this.claim && await this.own()) return;
    if (fresh) UI.toast(`Welcome, @${m.h}`); if (!this.welcome()) Ranks.celebrate(m.fresh);
  },
  /* The owner of CutRoom opens a private link once (#own/…). The server checks the link, the email and that
     nobody is the owner yet; this only passes the link on. */
  async own() {
    if (!this.claim || !Net.in) return false;
    if (Crown.on) { this.claim = null; Route.owner(''); return this.welcome(); }
    try { const m = await Net.rpc('claim_owner', { key: this.claim }); this.claim = null; Route.owner(''); this.take(m); if (Home.open) Home.render(Home.tab); return this.welcome(); }
    catch (e) { UI.toast(e.message); if (e.status === 410) { this.claim = null; Route.owner(''); } return false; }
  },
  enter() { const box = $('auth'); box.hidden = true; box.replaceChildren(); if (Home.open) Home.render(Home.tab); this.crown(); },
  /* asked for by something that needs an account, while someone is only looking around */
  join(why) { if (Talk.el) { Talk.el.remove(); Talk.el = null; } this.peek = true; if (this.me && this.me.h) this.login(); else this.first(); if (why) UI.toast(why); },
  /* the session was ended somewhere else */
  ended() { if (this.me && this.me.h) { UI.toast('Please log in again.'); Pages.clear(); this.login(); } },
  /* gmial.com and friends */
  typo(email) {
    const [name, host] = email.split('@'), known = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'msn.com', 'proton.me', 'comcast.net'];
    if (known.includes(host) || ['mail.com', 'gmx.com', 'gmx.net', 'me.com', 'mac.com', 'ymail.com', 'rocketmail.com', 'googlemail.com', 'protonmail.com', 'zoho.com', 'att.net', 'cox.net', 'yandex.com', 'email.com', 'fastmail.com', 'hey.com', 'pm.me', 'tutanota.com', 'inbox.com', 'live.co.uk', 'aim.com'].includes(host)) return '';
    const far = (a, b) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; };
    const best = known.map((k) => [far(host, k), k]).sort((a, b) => a[0] - b[0])[0];
    return best[0] <= 2 && host.length >= 6 ? name + '@' + best[1] : '';
  },
  /* the owner's welcome, once on each phone */
  welcome() { try { if (!Crown.on || !Home.open || localStorage.getItem('cr.hailed')) return false; localStorage.setItem('cr.hailed', '1'); } catch (e) { return false; } Crown.hail(() => Ranks.celebrate()); return true; },
  async forget() {
    this.me = null; Crown.on = false; Crown.chip();
    try { localStorage.removeItem('cr.account'); } catch (e) { /* optional */ }
    try { await Store.del('kv', 'account'); } catch (e) { /* optional */ }
  },
  async logout() {
    try { if (!Site.on) localStorage.setItem('cr.left', '1'); } catch (e) { /* optional */ }
    if (Net.on) { await Net.signOut(); Pages.clear(); Feed.reset(); Inbox.badge({ dm: 0, ask: 0, news: 0 }); Ranks.waiting = []; }
    await this.forget(); if (Home.open) Home.render('edit'); this.show();
  },
  async remove() {
    if (Net.on) {
      UI.busy('Deleting your account');
      try { await Net.account('leave'); } catch (e) { UI.busy(null); return UI.toast(e.message || 'The account couldn’t be deleted. Try again.'); }
      UI.busy(null); await this.logout(); return UI.toast('Account deleted. Your projects are still on this phone.');
    }
    const c = await Promise.race([this.cloud(), sleep(8000).then(() => null)]);
    if (this.me && this.me.synced) {
      if (!c) return UI.toast('Accounts can’t be reached right now, so nothing was deleted. Try again when you’re online.');
      try { await c.mine.delete(); await c.db.doc('members/' + c.id).delete(); } catch (e) { return UI.toast('The account couldn’t be deleted. Try again in a moment.'); }
    }
    await this.forget(); this.show();
    UI.toast('Account deleted. Your projects are still on this phone.');
  }
};

/* links to one video (#v/code) or one person (#u/name) */
const Route = {
  /* the owner's private link: remembered until it has been used, and taken out of the address bar at once */
  owner(set) {
    try {
      if (set === '') return void sessionStorage.removeItem('cr.own');
      const m = location.hash.match(/^#own\/([\w-]{30,80})$/); if (!m) return sessionStorage.getItem('cr.own');
      sessionStorage.setItem('cr.own', m[1]); history.replaceState(null, '', location.pathname + location.search); return m[1];
    } catch (e) { return null; }
  },
  read() { const m = location.hash.match(/^#([vu])\/(\w{1,40})$/); return m ? { kind: m[1], id: m[2] } : null; },
  busy: false,
  async go() { const r = this.read(); if (!r) return false; this.busy = true; try { return await this.to(r); } finally { this.busy = false; } },
  async to(r) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* fine */ } if (!Home.open) Home.show('edit'); if (r.kind === 'v') return !!await Viewer.byCode(r.id); Profile.open(r.id); return true; },
  /* someone without an account who was sent a link gets to watch first */
  guest() { if (!this.read()) return false; Account.peek = Account.guest = true; this.go().then((ok) => { if (!ok) Account.show(); }); return true; }
};
