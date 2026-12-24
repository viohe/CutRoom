/* ---------- the owner of CutRoom ----------
   One account is the owner, and only that one: its own title, its own badge and the level ∞.
   This file is only how that looks. Who the owner is gets decided elsewhere: inside Claude by Claude
   itself (user.isOwner), on the website by the database (app.owner in server/01_community.sql), which
   cannot hold a second one. */
const Crown = {
  on: false, // set in this visit, once one of those two has said so. It is never kept on the phone.
  level: () => h('span', { class: 'lv own', role: 'img', 'aria-label': 'Level infinity' }, icon('infinity')),
  pill: () => h('span', { class: 'pill own' }, icon('crown', true), h('i', null, 'Owner')),
  n: 0,
  badge(size = 18) {
    const id = 'own' + this.n++, s = h('span', { class: 'badge own', role: 'img', 'aria-label': 'Owner badge', style: `width:${size}px;height:${size}px` });
    const burst = Array.from({ length: 32 }, (_, i) => { const r = i % 2 ? 16.4 : 19.4, a = (i * Math.PI) / 16; return `${i ? 'L' : 'M'}${(20 + r * Math.sin(a)).toFixed(2)} ${(20 - r * Math.cos(a)).toFixed(2)}`; }).join('') + 'z';
    s.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b8"/><stop offset=".45" stop-color="#ffb02e"/><stop offset="1" stop-color="#ff7a2a"/></linearGradient><clipPath id="${id}c"><path d="${burst}"/></clipPath></defs><path d="${burst}" fill="url(#${id})"/><circle cx="20" cy="20" r="13.6" fill="#120c04" stroke="#fff3b8" stroke-width=".7"/><g transform="translate(9.6 8.6) scale(.867)"><path d="${ICONS.crown}" fill="url(#${id})" stroke="url(#${id})" stroke-width="1.2" stroke-linejoin="round"/></g><g clip-path="url(#${id}c)"><path class="glint" d="M-16-4L-6-4 14 44 4 44z" fill="#fff" opacity=".55"/></g></svg>`;
    return s;
  },
  /* the mark beside the CutRoom name on the home screen */
  chip() { const old = $('homeLogo').querySelector('.ownchip'); if (old) old.remove(); if (this.on) $('homeLogo').append(h('button', { class: 'ownchip', 'aria-label': 'Owner. Open my page', onclick: () => Home.render('me') }, icon('crown', true), h('i', null, 'Owner'), icon('infinity'))); },
  /* shown once, the first time the owner comes in */
  hail(done) {
    const paper = h('canvas', { class: 'confetti', 'aria-hidden': 'true' }), el = h('div', { class: 'hail', role: 'dialog', 'aria-label': 'Owner' }, paper, h('div', { class: 'hailcard' }, h('div', { class: 'ownring' }, icon('infinity')), h('h2', null, 'You own CutRoom'), h('p', { class: 'note' }, 'This account is the owner, and it’s the only one there will ever be.'),
      h('div', { class: 'hailrow' }, this.pill(), h('span', null, 'Your title')), h('div', { class: 'hailrow' }, this.badge(38), h('span', null, 'Your badge')), h('div', { class: 'hailrow' }, this.level(), h('span', null, 'Your level')), btn('Let’s go', () => { el.remove(); if (done) done(); }, 'primary wide')));
    $('app').append(el); this.shower(paper);
  },
  shower(cv) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const w = cv.width = innerWidth, hh = cv.height = innerHeight, g = cv.getContext('2d'), cols = ['#ffb02e', '#ffe08a', '#ff8f35', '#fff6d8'], bits = Array.from({ length: 120 }, () => ({ x: Math.random() * w, y: -Math.random() * hh * 0.7, v: 2 + Math.random() * 3.5, r: Math.random() * 6, s: 3 + Math.random() * 6, c: cols[Math.floor(Math.random() * 4)], w: Math.random() * 6 }));
    let n = 0; const go = () => { if (!cv.isConnected || n++ > 420) { g.clearRect(0, 0, w, hh); return; } g.clearRect(0, 0, w, hh); for (const b of bits) { b.y += b.v; b.x += Math.sin(b.w + n / 22) * 0.9; b.r += 0.07; if (b.y > hh + 10 && n < 260) b.y = -10; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.globalAlpha = n > 340 ? (420 - n) / 80 : 1; g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore(); } requestAnimationFrame(go); }; go();
  }
};
