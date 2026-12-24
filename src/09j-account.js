/* ---------- the public website: accounts, updates, installing ----------
   window.CR_SITE is only there in the website build (see build.py). The key in it is the public
   kind. The database offers three things: join_app, leave_app and member_stats. It keeps emails
   and phone codes only as one-way scrambles, so nobody can read them back. */
const Site = {
  get on() { return !!window.CR_SITE; },
  async call(name, body) {
    const { url, key } = window.CR_SITE, stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
      const text = await r.text(), data = text ? JSON.parse(text) : null;
      if (!r.ok) throw Object.assign(new Error((data && data.message) || 'error ' + r.status), { status: r.status });
      return data;
    } finally { clearTimeout(timer); }
  },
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
  /* a newer version is put on the same address; it is offered on the home screen, never forced mid-edit */
  watch() {
    if (!this.on) return;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    const look = async () => {
      try {
        const v = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json();
        if (v.build && v.build !== window.CR_SITE.build) $('update').hidden = false;
      } catch (e) { /* offline */ }
    };
    $('update').onclick = async () => { UI.busy('Updating CutRoom'); await Saver.now(); location.reload(); };
    document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
    setInterval(look, 30 * 60 * 1000);
    setTimeout(look, 4000);
  }
};

/* ---------- accounts ----------
   The account is kept on the phone so the app opens without waiting for a network. When a shared
   store is there, the email goes into the person's own private part of it, which nobody else can
   read (the owner included), and one line without an email or a name goes into "members", which is
   only there to be counted. */
const Account = {
  me: null, link: null,
  valid: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v),
  async load() {
    let text = null;
    try { text = localStorage.getItem('cr.account'); } catch (e) { /* fall through */ }
    if (!text) { try { text = await Store.get('kv', 'account'); } catch (e) { /* no storage */ } }
    try { const a = JSON.parse(text); if (a && a.email) this.me = a; } catch (e) { /* none */ }
    return this.me;
  },
  async keep() {
    const text = JSON.stringify(this.me);
    try { localStorage.setItem('cr.account', text); } catch (e) { /* optional */ }
    try { await Store.put('kv', 'account', text); } catch (e) { /* optional */ }
  },
  /* the shared store, or null where there is none */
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
    if (Site.on) {
      /* once a day, so the owner can see how many people still use it */
      const today = new Date().toISOString().slice(0, 10);
      if (!this.me || this.me.day === today) return;
      try { await Site.call('join_app', { email: this.me.email, device: await Site.device() }); this.me.day = today; this.keep(); }
      catch (e) { Loader.note('account: ' + e.message); }
      return;
    }
    if (!this.me || this.me.synced) return;
    const c = await this.cloud();
    if (!c || !this.me) return;
    try {
      const snap = await c.mine.get();
      if (!snap.exists || snap.data().email !== this.me.email) await c.mine.set({ email: this.me.email, joined: this.me.joined });
      await c.db.doc('members/' + c.id).set({ joined: this.me.joined });
      this.me.synced = true; this.keep();
    } catch (e) { Loader.note('account: ' + (e.code || e.message)); }
  },
  /* how many people have signed up; only the owner may ask */
  async count() {
    if (Site.on) { try { return await Site.call('member_stats', { device: await Site.device() }); } catch (e) { return null; } }
    const c = await this.cloud();
    if (!c || !await c.user.isOwner()) return null;
    try { return { total: (await c.db.collection('members').get()).size }; } catch (e) { return null; }
  },
  init() {
    window.addEventListener('online', () => { this.sync(); this.crown(); });
    if (!Site.on) return this.here();
    if (this.me) { this.sync(); return; }
    if (Site.on && !Site.installed() && !this.skipped() && (IS_IOS || Site.prompt)) return this.install();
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
  enter() { const box = $('auth'); box.hidden = true; box.replaceChildren(); if (Home.open) Home.render(Home.tab); this.crown(); },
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
    const later = () => { try { localStorage.setItem('cr.noinstall', '1'); } catch (e) { /* optional */ } this.show(); };
    const steps = Site.inside() ? [step(1, 'more', 'Tap the menu in this app (••• or the compass)'), step(2, 'open', 'Choose “Open in Safari”'), step(3, 'check', 'Come back to this page there')]
      : [step(1, 'share', ['Tap ', h('b', null, 'Share'), ' in Safari. If you don’t see it, tap ••• first']), step(2, 'add', ['Choose ', h('b', null, 'Add to Home Screen'), ', then ', h('b', null, 'Add')]), step(3, 'check', ['Open ', h('b', null, 'CutRoom'), ' from your Home Screen'])];
    box.replaceChildren(h('div', { class: 'gut ain' }, logo(), h('h1', null, Site.inside() ? 'Open CutRoom in Safari' : 'Put CutRoom on your Home Screen'),
      h('p', { class: 'note' }, Site.inside() ? 'This app’s built-in browser can’t install it or keep your projects.' : 'It opens full screen, works without internet, and keeps your projects safe.'),
      Site.prompt ? btn('Install CutRoom', async () => { const p = Site.prompt; Site.prompt = null; p.prompt(); await p.userChoice.catch(() => {}); this.show(); }, 'primary') : h('ol', { class: 'steps' }, steps),
      btn('Not now, use it here', later, 'ghost')));
  },
  /* new or coming back, it is the same single step */
  show() {
    const box = $('auth');
    box.hidden = false;
    const input = h('input', { type: 'email', id: 'authEmail', name: 'email', placeholder: 'you@example.com', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': 'Email' });
    const msg = h('p', { class: 'amsg', role: 'alert' });
    let sure = '';
    const form = h('form', { novalidate: '', onsubmit: async (e) => {
      e.preventDefault();
      const email = input.value.trim().toLowerCase();
      if (!this.valid(email)) { msg.textContent = 'Enter your full email address, like you@example.com'; return; }
      const better = this.typo(email);
      if (better && sure !== email) { sure = email; msg.replaceChildren('Did you mean ', btn(better, () => { input.value = better; msg.textContent = ''; form.requestSubmit(); }, 'link'), '? If not, tap Continue again.'); return; }
      input.blur();
      this.me = { email, joined: Date.now() };
      await this.keep(); try { localStorage.removeItem('cr.left'); } catch (x) { /* optional */ }
      this.enter();
      this.sync(); // the app never waits for this
    } }, h('label', { for: 'authEmail' }, 'Your email'), input, msg, h('button', { class: 'primary', type: 'submit' }, 'Continue'));
    box.replaceChildren(h('div', { class: 'gut ain' }, logo(), h('h1', null, 'Welcome to CutRoom'), h('p', { class: 'note' }, 'Enter your email to start. There is no password to remember.'), form,
      h('p', { class: 'note small' }, Site.on ? ['Your email is scrambled before it is saved, so nobody can read it. It only counts you as one person. Your videos never leave your phone. ', h('a', { href: 'privacy.html' }, 'Privacy')] : 'Your email stays private to you. CutRoom only counts how many people have signed up.')));
  },
  /* gmial.com and friends */
  typo(email) {
    const [name, host] = email.split('@'), known = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'msn.com', 'proton.me', 'comcast.net'];
    if (known.includes(host)) return '';
    const far = (a, b) => { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; };
    const best = known.map((k) => [far(host, k), k]).sort((a, b) => a[0] - b[0])[0];
    return best[0] <= 2 && host.length >= 6 ? name + '@' + best[1] : '';
  },
  async forget() {
    this.me = null;
    try { localStorage.removeItem('cr.account'); } catch (e) { /* optional */ }
    try { await Store.del('kv', 'account'); } catch (e) { /* optional */ }
  },
  async logout() { try { if (!Site.on) localStorage.setItem('cr.left', '1'); } catch (e) { /* optional */ } await this.forget(); this.show(); },
  async remove() {
    if (Site.on) {
      try { await Site.call('leave_app', { device: await Site.device() }); }
      catch (e) { return UI.toast('The account couldn’t be deleted. Check your connection and try again.'); }
      await this.forget(); this.show();
      return UI.toast('Account deleted. Your projects are still on this phone.');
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
