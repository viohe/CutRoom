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
    const c = await this.cloud();
    if (!c || !await c.user.isOwner()) return null;
    try { return (await c.db.collection('members').get()).size; } catch (e) { return null; }
  },
  init() {
    if (this.me) { this.sync(); return; }
    this.show('new');
    this.cloud(); // warmed up while the form is filled in
  },
  show(mode) {
    const box = $('auth');
    box.hidden = false;
    const fresh = mode === 'new';
    const input = h('input', { type: 'email', id: 'authEmail', placeholder: 'you@example.com', autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Email' });
    const msg = h('p', { class: 'amsg', role: 'alert' });
    const go = h('button', { class: 'primary', type: 'submit' }, fresh ? 'Create account' : 'Log in');
    const say = (t) => { msg.textContent = t; go.disabled = false; };
    const form = h('form', { novalidate: '', onsubmit: async (e) => {
      e.preventDefault();
      const email = input.value.trim().toLowerCase();
      if (!this.valid(email)) return say('Enter a full email address, like you@example.com');
      go.disabled = true; msg.textContent = '';
      if (!fresh) {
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
    } }, h('label', { for: 'authEmail' }, 'Email'), input, msg, go);
    box.replaceChildren(h('div', { class: 'gut ain' }, logo(), h('h1', null, fresh ? 'Create your account' : 'Welcome back'), h('p', { class: 'note' }, fresh ? 'Sign up with your email to start editing.' : 'Log in with the email you signed up with.'), form,
      btn(fresh ? 'I already have an account' : 'Create a new account', () => this.show(fresh ? 'in' : 'new'), 'ghost'),
      h('p', { class: 'note small' }, 'Your email stays private to you. CutRoom only counts how many people have signed up.')));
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
    try { localStorage.setItem('cr.left', JSON.stringify(this.me)); } catch (e) { /* optional */ }
    await this.forget(); this.show('in');
  },
  async remove() {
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
