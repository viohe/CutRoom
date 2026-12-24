/* ---------- the public website: Supabase accounts, updates, saving straight to Photos ----------
   window.CR_SITE is only there in the website build (see build.py). The key in it is the public
   kind: it can sign people up and in, and nothing else. */
const Site = {
  get on() { return !!window.CR_SITE; },
  ses: null,
  async call(path, body, token) {
    const { url, key } = window.CR_SITE;
    let r;
    try { r = await fetch(url + path, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) }); }
    catch (e) { throw Object.assign(new Error('offline'), { code: 'offline' }); }
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { /* not json */ }
    if (!r.ok) throw Object.assign(new Error((data && (data.msg || data.message || data.error_description)) || 'error ' + r.status), { code: (data && (data.error_code || data.code)) || r.status, status: r.status });
    return data;
  },
  keep(s) {
    this.ses = s && s.access_token ? { a: s.access_token, r: s.refresh_token, until: Date.now() + (s.expires_in || 3600) * 1000 } : null;
    try { if (this.ses) localStorage.setItem('cr.session', JSON.stringify(this.ses)); else localStorage.removeItem('cr.session'); } catch (e) { /* optional */ }
  },
  async token() {
    if (!this.ses) { try { this.ses = JSON.parse(localStorage.getItem('cr.session')); } catch (e) { /* none */ } }
    if (!this.ses) return null;
    if (this.ses.until - Date.now() < 60000) {
      try { this.keep(await this.call('/auth/v1/token?grant_type=refresh_token', { refresh_token: this.ses.r })); }
      catch (e) { if (e.status >= 400 && e.status < 500) this.keep(null); return null; }
    }
    return this.ses.a;
  },
  async rpc(name) {
    const t = await this.token();
    if (!t) throw Object.assign(new Error('not signed in'), { code: 'signed_out' });
    return this.call('/rest/v1/rpc/' + name, {}, t);
  },
  why(e) {
    return ({ offline: 'Can’t reach the internet. Check your connection and try again.', user_already_exists: 'There is already an account with that email. Log in instead.', email_exists: 'There is already an account with that email. Log in instead.',
      invalid_credentials: 'That email and password don’t match.', weak_password: 'Choose a longer password, with letters and numbers.', email_address_invalid: 'That email address doesn’t work. Check the spelling.',
      email_not_confirmed: 'Open the email we sent you and tap the link, then log in here.', over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.', over_email_send_rate_limit: 'Sign-ups are busy right now. Try again in a little while.' })[e.code] || 'That didn’t work. Try again in a moment.';
  },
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
  /* how many people have signed up; only the owner may ask */
  async count() {
    if (Site.on) { try { return await Site.rpc('user_count'); } catch (e) { return null; } }
    const c = await this.cloud();
    if (!c || !await c.user.isOwner()) return null;
    try { return (await c.db.collection('members').get()).size; } catch (e) { return null; }
  },
  init() {
    if (this.me) { this.sync(); return; }
    this.show('new');
    if (!Site.on) this.cloud(); // warmed up while the form is filled in
  },
  show(mode) {
    const box = $('auth');
    box.hidden = false;
    const fresh = mode === 'new';
    const input = h('input', { type: 'email', id: 'authEmail', placeholder: 'you@example.com', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Email' });
    const pass = Site.on ? h('input', { type: 'password', id: 'authPass', placeholder: fresh ? 'At least 8 characters' : 'Your password', autocomplete: fresh ? 'new-password' : 'current-password', 'aria-label': 'Password' }) : null;
    const msg = h('p', { class: 'amsg', role: 'alert' });
    const go = h('button', { class: 'primary', type: 'submit' }, fresh ? 'Create account' : 'Log in');
    const say = (t) => { msg.textContent = t; go.disabled = false; };
    const form = h('form', { novalidate: '', onsubmit: async (e) => {
      e.preventDefault();
      const email = input.value.trim().toLowerCase();
      if (!this.valid(email)) return say('Enter a full email address, like you@example.com');
      if (pass && pass.value.length < 8) return say(fresh ? 'Choose a password with at least 8 characters' : 'Passwords have at least 8 characters');
      go.disabled = true; msg.textContent = '';
      if (pass) {
        try {
          const s = await Site.call(fresh ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', { email, password: pass.value });
          if (!s || !s.access_token) { this.show('in'); $('auth').querySelector('.amsg').textContent = 'Almost there. Open the email we sent you, tap the link, then log in here.'; return; }
          Site.keep(s);
          this.me = { email, joined: Date.parse(s.user && s.user.created_at) || Date.now() };
        } catch (err) { return say(Site.why(err)); }
      } else if (!fresh) {
        const known = await this.known();
        if (known === undefined) return say('Accounts can’t be reached right now. Check your connection and try again.');
        if (!known || known.email !== email) return say('No account with that email. Check the spelling, or create one.');
        this.me = { ...known, synced: true };
      } else this.me = { email, joined: Date.now() };
      input.blur();
      await this.keep();
      box.hidden = true; box.replaceChildren();
      if (Home.open) Home.render(Home.tab);
      this.sync();
    } }, h('label', { for: 'authEmail' }, 'Email'), input, pass ? h('label', { for: 'authPass' }, 'Password') : null, pass, msg, go);
    box.replaceChildren(h('div', { class: 'gut ain' }, logo(), h('h1', null, fresh ? 'Create your account' : 'Welcome back'), h('p', { class: 'note' }, fresh ? 'Sign up with your email to start editing.' : 'Log in with the email you signed up with.'), form,
      btn(fresh ? 'I already have an account' : 'Create a new account', () => this.show(fresh ? 'in' : 'new'), 'ghost'),
      h('p', { class: 'note small' }, Site.on ? ['Your email is only used to log you in. Your videos never leave your phone. ', h('a', { href: 'privacy.html' }, 'Privacy')] : 'Your email stays private to you. CutRoom only counts how many people have signed up.')));
  },
  /* the account already stored for this person: undefined when it can't be looked up */
  async known() {
    let left = null;
    try { left = JSON.parse(localStorage.getItem('cr.left')); } catch (e) { /* none */ }
    if (left) return left;
    const c = await Promise.race([this.cloud(), sleep(12000).then(() => undefined)]);
    if (!c) return undefined;
    try { const s = await c.mine.get(); return s.exists ? s.data() : null; } catch (e) { return undefined; }
  },
  async forget() {
    this.me = null;
    try { localStorage.removeItem('cr.account'); } catch (e) { /* optional */ }
    try { await Store.del('kv', 'account'); } catch (e) { /* optional */ }
  },
  async logout() {
    if (Site.on) { const t = await Site.token(); if (t) Site.call('/auth/v1/logout', {}, t).catch(() => {}); Site.keep(null); await this.forget(); return this.show('in'); }
    try { localStorage.setItem('cr.left', JSON.stringify(this.me)); } catch (e) { /* optional */ }
    await this.forget(); this.show('in');
  },
  async remove() {
    if (Site.on) {
      try { await Site.rpc('delete_me'); }
      catch (e) { if (e.code === 'signed_out') { UI.toast('Log in again first, then delete your account.'); return this.logout(); } return UI.toast('The account couldn’t be deleted. Check your connection and try again.'); }
      Site.keep(null); await this.forget(); this.show('new');
      return UI.toast('Account deleted. Your projects are still on this phone.');
    }
    const c = await Promise.race([this.cloud(), sleep(8000).then(() => null)]);
    if (this.me && this.me.synced) {
      if (!c) return UI.toast('Accounts can’t be reached right now, so nothing was deleted. Try again when you’re online.');
      try { await c.mine.delete(); await c.db.doc('members/' + c.id).delete(); } catch (e) { return UI.toast('The account couldn’t be deleted. Try again in a moment.'); }
    }
    try { localStorage.removeItem('cr.left'); } catch (e) { /* optional */ }
    await this.forget(); this.show('new');
    UI.toast('Account deleted. Your projects are still on this phone.');
  }
};
