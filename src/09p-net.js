/* ---------- talking to the community's server (website only) ----------
   Supabase keeps the accounts. Three parts of it are used: sign-in, the functions in
   server/02_functions.sql, and file storage. The session stays on this phone. */
const Net = {
  s: null, busy: null,
  get on() { return Site.on; },
  get in() { return !!this.s; },
  file: (bucket, path) => (path ? `${window.CR_SITE.url}/storage/v1/object/public/${bucket}/${path}` : ''),
  async load() {
    let text = null;
    try { text = localStorage.getItem('cr.session'); } catch (e) { /* fall through */ }
    if (!text) { try { text = await Store.get('kv', 'session'); } catch (e) { /* no storage */ } }
    try { const s = JSON.parse(text); if (s && s.refresh && s.id) this.s = s; } catch (e) { /* signed out */ }
    return this.s;
  },
  keep() {
    const text = this.s ? JSON.stringify(this.s) : null;
    try { if (text) localStorage.setItem('cr.session', text); else localStorage.removeItem('cr.session'); } catch (e) { /* optional */ }
    (text ? Store.put('kv', 'session', text) : Store.del('kv', 'session')).catch(() => {});
  },
  take(d) { this.s = { access: d.access_token, refresh: d.refresh_token, until: Date.now() + (d.expires_in - 60) * 1000, id: d.user.id }; this.keep(); return this.s; },
  /* one request. Errors carry words that can be shown as they are. */
  async send(path, { method = 'POST', body, token, wait = 20000 } = {}) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait);
    let r, text;
    try {
      r = await fetch(window.CR_SITE.url + path, { method, signal: stop.signal, headers: { apikey: window.CR_SITE.key, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
      text = await r.text();
    } catch (e) { throw Object.assign(new Error('Can’t reach CutRoom right now. Check your connection and try again.'), { offline: true }); }
    finally { clearTimeout(timer); }
    let d = null; try { d = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }
    if (r.ok) return d;
    const code = (d && (d.error_code || d.code)) || '', ours = /^PT/.test(code) || (path.startsWith('/functions/') && r.status < 500);
    Loader.note(`server: ${path.split('?')[0]} ${r.status} ${code}`);
    if (r.status >= 500 && !ours) throw Object.assign(new Error('CutRoom’s server isn’t answering. Give it a moment.'), { status: r.status, code, offline: true });
    throw Object.assign(new Error(ours && d && d.message ? d.message : r.status === 429 ? 'That’s a lot at once. Wait a minute and try again.' : 'Something went wrong. Give it a moment.'), { status: r.status, code });
  },
  /* a token that is still good, renewed when it isn't, one renewal at a time */
  async token() {
    if (!this.s) return null;
    if (Date.now() < this.s.until) return this.s.access;
    if (!this.busy) this.busy = this.renew().finally(() => { this.busy = null; });
    await this.busy;
    return this.s && this.s.access;
  },
  async renew() {
    /* another open copy may have done it already */
    try { const o = JSON.parse(localStorage.getItem('cr.session')); if (o && o.id === this.s.id && o.refresh !== this.s.refresh && o.until > Date.now()) { this.s = o; return; } } catch (e) { /* carry on */ }
    try { this.take(await this.send('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: this.s.refresh } })); }
    catch (e) { if ([400, 401, 403].includes(e.status)) { this.s = null; this.keep(); this.live.close(); Account.ended(); } throw e; }
  },
  async rpc(name, args = {}, again) {
    const token = await this.token(), body = {};
    for (const [k, v] of Object.entries(args)) if (v !== undefined) body[k === 'p' ? 'p' : 'p_' + k] = v;
    try { return await this.send('/rest/v1/rpc/' + name, { body, token }); }
    catch (e) { if (e.status === 401 && token && !again && this.s) { this.s.until = 0; return this.rpc(name, args, true); } throw e; }
  },
  async account(what, body = {}) { return this.send('/functions/v1/account', { body: { do: what, ...body }, token: await this.token(), wait: 40000 }); },
  async signIn(login, password, address) {
    const email = address || await this.send('/rest/v1/rpc/sign_in_name', { body: { p_login: login, p_password: password } });
    if (!email) throw Object.assign(new Error('That email or username and password don’t match.'), { status: 400 });
    try { this.take(await this.send('/auth/v1/token?grant_type=password', { body: { email, password } })); }
    catch (e) { throw e.status === 400 ? Object.assign(new Error('That email or username and password don’t match.'), { status: 400 }) : e; }
  },
  async signOut() {
    const token = this.s && this.s.access; this.s = null; this.keep(); this.live.close();
    if (token) this.send('/auth/v1/logout?scope=local', { token }).catch(() => {});
  },
  /* sends a file, says how far it got, and tries again if the connection drops */
  async upload(bucket, path, blob, type, progress = () => {}, check = () => {}) {
    for (let n = 0; ; n++) {
      const token = await this.token(); check();
      try {
        await new Promise((res, rej) => {
          const x = new XMLHttpRequest(); x.open('POST', `${window.CR_SITE.url}/storage/v1/object/${bucket}/${path}`);
          for (const [k, v] of Object.entries({ apikey: window.CR_SITE.key, Authorization: 'Bearer ' + token, 'Content-Type': type, 'Cache-Control': 'max-age=31536000' })) x.setRequestHeader(k, v);
          let last = Date.now(); const watch = setInterval(() => { try { check(); if (Date.now() - last > 45000) x.abort(); } catch (e) { x.stop = e; x.abort(); } }, 500);
          x.upload.onprogress = (e) => { last = Date.now(); if (e.total) progress(e.loaded / e.total); };
          const end = (fn) => () => { clearInterval(watch); fn(); };
          x.onload = end(() => (x.status < 300 || x.status === 409 ? res() : rej(Object.assign(new Error('The upload was refused. Try again.'), { status: x.status, text: x.responseText }))));
          x.onerror = x.onabort = end(() => rej(x.stop || Object.assign(new Error('The upload was cut off. Check your connection and try again.'), { offline: true })));
          x.send(blob);
        });
        return;
      } catch (e) { if (e.cancelled || !e.offline || n >= 3) throw e; Loader.note('upload again: ' + e.message); await sleep(1500 * (n + 1)); }
    }
  },

  /* ----- live updates: one channel per person. It only says that something is new; what it is gets asked for. ----- */
  live: {
    ws: null, ok: false, n: 0, tries: 0, timer: 0, beat: 0,
    open() {
      if (!Net.in || this.ws || document.hidden || !window.WebSocket) return;
      clearTimeout(this.timer);
      let ws; try { ws = new WebSocket(`${window.CR_SITE.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(window.CR_SITE.key)}&vsn=1.0.0`); } catch (e) { return; }
      this.ws = ws; const topic = 'realtime:user:' + Net.s.id; let joined = '';
      const send = (t, event, payload) => { const ref = String(++this.n); if (ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref, join_ref: joined || ref })); return ref; };
      ws.onopen = async () => {
        let token; try { token = await Net.token(); } catch (e) { return ws.close(); }
        joined = send(topic, 'phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false, key: '' }, postgres_changes: [], private: true }, access_token: token });
        this.beat = setInterval(async () => { send('phoenix', 'heartbeat', {}); try { const t = await Net.token(); if (t && t !== token) { token = t; send(topic, 'access_token', { access_token: t }); } } catch (e) { /* next time */ } }, 20000);
      };
      ws.onmessage = (m) => {
        let d; try { d = JSON.parse(m.data); } catch (e) { return; }
        if (d.event === 'phx_reply' && d.ref === joined) { this.ok = d.payload && d.payload.status === 'ok'; if (this.ok) this.tries = 0; else { Loader.note('live: ' + JSON.stringify(d.payload).slice(0, 120)); ws.close(); } }
        else if (d.event === 'broadcast' && d.payload) Inbox.heard(d.payload.event, d.payload.payload || {});
        else if (d.event === 'phx_close' || d.event === 'phx_error') ws.close();
      };
      ws.onclose = () => { clearInterval(this.beat); if (this.ws === ws) this.ws = null; this.ok = false; if (Net.in && !document.hidden && this.tries < 8) { clearTimeout(this.timer); this.timer = setTimeout(() => this.open(), Math.min(60000, 1500 * 2 ** this.tries++)); } };
    },
    close() { clearTimeout(this.timer); clearInterval(this.beat); const ws = this.ws; this.ws = null; this.ok = false; this.tries = 0; if (ws) { ws.onclose = null; ws.close(); } }
  }
};
/* an action that needs an account and a connection; says what went wrong and gives back undefined */
async function ask(fn, quiet) {
  try { return await fn(); }
  catch (e) { if (!quiet && !e.cancelled) UI.toast(e.message || 'Something went wrong. Try again.'); if (!e.offline && !e.status) console.warn(e); return undefined; }
}

/* ---------- small pieces the community screens share ---------- */
const short = (n) => { n = n || 0; if (n < 1000) return String(n); const [d, s] = n < 1e6 ? [1e3, 'K'] : n < 1e9 ? [1e6, 'M'] : [1e9, 'B'], v = n / d; return (v < 10 ? Math.floor(v * 10) / 10 : Math.floor(v)) + s; };
const ago = (at) => { const s = (Date.now() - new Date(at)) / 1000; if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h'; if (s < 604800) return Math.floor(s / 86400) + 'd'; const d = new Date(at); return d.toLocaleDateString(undefined, d.getFullYear() === new Date().getFullYear() ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }); };
const count = (n, one, many) => `${short(n)} ${n === 1 ? one : many || one + 's'}`;
/* words with #tags and @names that can be tapped */
function rich(text) {
  const out = []; let last = 0;
  for (const m of String(text || '').matchAll(/(^|[^\p{L}\p{N}_])(?:(#)([\p{L}\p{N}_]{2,30})|(@)([A-Za-z0-9]{1,20})(?![A-Za-z0-9]))/gu)) {
    const at = m.index + m[1].length, word = m[3] || m[5], tag = !!m[2];
    out.push(text.slice(last, at)); last = at + 1 + word.length;
    out.push(h('button', { class: 'word', onclick: (e) => { e.stopPropagation(); if (tag) Finder.open('#' + word); else Profile.open(word); } }, (tag ? '#' : '@') + word));
  }
  out.push(String(text || '').slice(last)); return out;
}
/* pages that slide in over everything else, with a way back */
const Pages = {
  stack: [],
  get top() { return this.stack[this.stack.length - 1] || null; },
  /* build(body, page) fills it. o: bare (no bar), cls, right (buttons), gone() */
  push(title, build, o = {}) {
    Player.pause(); if (this.top) { if (this.top.pause) this.top.pause(); } else if (Feed.reel) Feed.reel.pause();
    const page = { title: h('h2', null, title), body: h('div', { class: 'pbody gut' }), gone: o.gone, pause: null, resume: null };
    page.el = h('section', { class: 'page' + (o.bare ? ' bare' : '') + (o.cls ? ' ' + o.cls : ''), 'aria-label': typeof title === 'string' ? title : 'Page' },
      h('header', { class: 'gut' }, h('button', { class: 'round', 'aria-label': 'Back', onclick: () => this.back() }, icon('back')), page.title, h('div', { class: 'pright' }, o.right || [])), page.body);
    this.edge(page); $('pages').append(page.el); $('pages').hidden = false; $('pages').classList.toggle('over', !$('auth').hidden); this.stack.push(page);
    build(page.body, page); requestAnimationFrame(() => page.el.classList.add('in')); return page;
  },
  back(n = 1) {
    for (let i = 0; i < n; i++) { const p = this.stack.pop(); if (!p) break; if (p.gone) p.gone(); p.el.classList.remove('in'); p.el.classList.add('out'); setTimeout(() => p.el.remove(), 240); }
    if (!this.stack.length) setTimeout(() => { if (!this.stack.length) $('pages').hidden = true; }, 240);
    if (this.top && this.top.resume) this.top.resume(); else if (!this.stack.length) { if (Account.guest) { Account.guest = false; Account.first(); } else Home.resume(); }
  },
  clear() { while (this.stack.length) { const p = this.stack.pop(); if (p.gone) p.gone(); p.el.remove(); } $('pages').hidden = true; },
  /* drag from the left edge to go back, as on the rest of the phone */
  edge(page) {
    page.el.addEventListener('pointerdown', (e) => {
      if (e.clientX - page.el.getBoundingClientRect().left > 22 || !e.isPrimary) return;
      const x0 = e.clientX, w = page.el.clientWidth; let dx = 0; page.el.classList.add('held');
      UI.drag(e.pointerId, (m) => { dx = Math.max(0, m.clientX - x0); page.el.style.transform = `translateX(${dx}px)`; }, () => { page.el.classList.remove('held'); page.el.style.transform = ''; if (dx > w * 0.3) this.back(); });
    });
  }
};
/* the on-screen keyboard covers part of the page: pages with a text box fit themselves to what is left */
const Keys = {
  init() {
    const vv = window.visualViewport; if (!vv) return;
    const fit = () => {
      const open = innerHeight - vv.height > 120 && vv.scale < 1.05, r = $('app').getBoundingClientRect(), top = Math.max(0, vv.offsetTop - r.top), root = document.documentElement.style;
      document.documentElement.classList.toggle('typing', open);
      if (open) { root.setProperty('--vt', top + 'px'); root.setProperty('--vh', Math.max(160, vv.offsetTop + vv.height - r.top - top) + 'px'); } else { root.removeProperty('--vt'); root.removeProperty('--vh'); }
      if (this.after) this.after(open);
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  },
  after: null
};
const loading = () => h('div', { class: 'spin', role: 'status', 'aria-label': 'Loading' });
const nothing = (ic, title, text, act) => h('div', { class: 'none' }, icon(ic), h('b', null, title), text ? h('p', { class: 'note' }, text) : null, act || null);
const retry = (text, fn) => h('div', { class: 'none' }, icon('open'), h('b', null, text), btn('Try again', fn));
/* a list that fetches more as its end comes into view. load(last item) gives the next items; row(item) draws one */
function endless(box, load, row, empty, group) {
  const holder = group || h('div', { class: 'rows' }), foot = h('div', { class: 'more' }); let last = null, busy = false, done = false, n = 0;
  const next = async () => {
    if (busy || done) return; busy = true; foot.replaceChildren(loading());
    try {
      const list = await load(last, n); if (!list.length) done = true;
      for (const x of list) { const el = row(x, n++); if (el) holder.append(el); last = x; }
      foot.replaceChildren(); if (!n) box.replaceChildren(empty());
    } catch (e) { foot.replaceChildren(retry(e.message, () => { busy = false; next(); })); return; }
    busy = false; if (!done && foot.isConnected && foot.getBoundingClientRect().top < innerHeight + 300) next();
  };
  box.replaceChildren(holder, foot); new IntersectionObserver((e) => { if (e[0].isIntersecting) next(); }, { rootMargin: '400px' }).observe(foot); next();
  return { holder, reload() { last = null; done = false; busy = false; n = 0; holder.replaceChildren(); box.replaceChildren(holder, foot); next(); } };
}
