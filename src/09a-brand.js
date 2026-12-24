/* ---------- the CR mark, the opening screen, and the small sheet used for menus ---------- */
const LOGO = (id) => `<svg class="cr" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc84f"/><stop offset="1" stop-color="#ff8f35"/></linearGradient><clipPath id="${id}t"><path d="M0 0H120V54L0 66Z"/></clipPath><clipPath id="${id}b"><path d="M0 120H120V57L0 69Z"/></clipPath></defs><rect width="120" height="120" rx="28" fill="url(#${id}g)"/><g fill="none" stroke="#17110a" stroke-width="14" style="stroke-linecap:butt"><g clip-path="url(#${id}t)"><g class="lt"><path d="M57 41.500A24 24 0 1 0 57 78.500"/><path stroke-linejoin="round" d="M70 84V36H84.500A14 14 0 0 1 84.500 64H70M83 64L97 84"/></g></g><g clip-path="url(#${id}b)"><g class="lb"><path d="M57 41.500A24 24 0 1 0 57 78.500"/><path stroke-linejoin="round" d="M70 84V36H84.500A14 14 0 0 1 84.500 64H70M83 64L97 84"/></g></g></g></svg>`;
let logoN = 0;
const logo = () => { const s = h('span', { class: 'logo' }); s.innerHTML = LOGO('l' + logoN++); return s; };

/* The opening screen is already in the page (body.html), so it is up before any script runs.
   When the app is ready the screen is cut in two along the slash in the logo. */
const Splash = {
  born: performance.now(),
  async done() {
    const el = $('splash');
    if (!el || this.leaving) return;
    this.leaving = true;
    let seen = false;
    try { seen = !!sessionStorage.getItem('cr.seen'); sessionStorage.setItem('cr.seen', '1'); } catch (e) { /* storage is optional here */ }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!seen) await sleep(Math.max(0, 1700 - performance.now()));
    el.classList.add('full');
    if (!seen && !calm) {
      await sleep(260);
      const inner = el.querySelector('.sin');
      el.append(h('div', { class: 'shalf top' }, inner.cloneNode(true)), h('div', { class: 'shalf bottom' }, inner));
      void el.offsetWidth;
      el.classList.add('cut');
      await sleep(620);
    }
    el.remove();
  }
};

/* a menu that comes up from the bottom: title, then a list of buttons, with anything final in red at the end */
const Sheet = {
  el: null,
  close() { if (this.el) { this.el.remove(); this.el = null; } },
  open({ title, sub, img, rows, build, done = 'Cancel' }) {
    this.close();
    const box = h('div', { class: 'asheet gut' }, h('div', { class: 'grab' }),
      title ? h('div', { class: 'ahead' }, img || null, h('div', null, h('b', null, title), sub ? h('span', null, sub) : null)) : null);
    if (build) build(box);
    const list = (rows || []).filter(Boolean), last = list.filter((r) => r.danger), rest = list.filter((r) => !r.danger);
    const row = (r) => h('button', { class: 'arow' + (r.danger ? ' red' : ''), onclick: () => { if (!r.stay) this.close(); r.fn(); } }, icon(r.icon), h('span', null, r.label), r.value ? h('small', null, r.value) : null);
    if (rest.length) box.append(h('div', { class: 'agroup' }, rest.map(row)));
    if (last.length) box.append(h('div', { class: 'agroup' }, last.map(row)));
    box.append(btn(done, () => this.close(), 'acancel'));
    this.el = h('div', { class: 'shade', role: 'dialog', 'aria-label': title || 'Menu' }, box);
    const born = performance.now(); let touched = false;
    /* a menu opened by holding comes up under the finger: letting go must not press what happens to be there */
    this.el.addEventListener('pointerdown', () => { touched = true; }, true);
    this.el.addEventListener('click', (e) => { if (!touched && e.isTrusted && performance.now() - born < 900) { e.stopPropagation(); e.preventDefault(); } }, true);
    this.el.addEventListener('click', (e) => { if (e.target === this.el && performance.now() - born > 350) this.close(); });
    $('app').append(this.el);
  },
  /* a yes-or-no before something that can't be taken back */
  ask({ title, sub, yes, fn, icon = 'trash' }) { this.open({ title, sub, rows: [{ icon, label: yes, danger: true, fn }] }); },
  /* one line of text */
  name({ title, value, label, done }) {
    this.open({ title, build: (box) => {
      const input = h('input', { type: 'text', 'aria-label': label, maxlength: 60 });
      input.value = value;
      const ok = () => { const v = input.value.trim(); this.close(); if (v) done(v); };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
      box.append(h('div', { class: 'aform' }, input, btn('Save', ok, 'primary')));
      setTimeout(() => { input.focus(); input.select(); }, 60);
    } });
  }
};
/* press and hold; a short tap still does the normal thing */
function onHold(el, fn) {
  let timer = 0, x = 0, y = 0, held = -1e9;
  const stop = () => clearTimeout(timer);
  el.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; stop(); timer = setTimeout(() => { held = performance.now(); if (navigator.vibrate) navigator.vibrate(12); fn(); }, 450); });
  el.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 9) stop(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(t, stop);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('click', (e) => { if (performance.now() - held < 900) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}

/* Every panel is written as a plain list of headings and controls. This gathers each heading and
   what follows it into one card, so all the menus share the same look. */
function tidy(body) {
  const open = (el) => /\b(tabs|cats|tiles|fxcard|foot|plist|list|result|mfoot)\b/.test(el.className || '');
  const out = [];
  let card = null, bare = false;
  for (const el of [...body.children]) {
    if (el.tagName === 'H3') { card = h('section', { class: 'card' }, el); bare = false; out.push(card); continue; }
    if (open(el)) {
      if (card && card.children.length === 1) { card.className = 'plain'; card.append(el); bare = true; } else { out.push(el); card = null; }
      continue;
    }
    if (el.tagName === 'P' && !card) { out.push(el); continue; }
    if (!card || bare) { if (bare && el.tagName === 'P') { card.append(el); continue; } card = h('section', { class: 'card' }); bare = false; out.push(card); }
    card.append(el);
  }
  body.replaceChildren(...out);
}
