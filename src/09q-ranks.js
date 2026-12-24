/* ---------- levels, titles and badges ----------
   The server decides what is unlocked (app.awards and app.levels in server/01_community.sql).
   This file only knows how each one looks. */
const TIERS = [[1, 'Paper'], [5, 'Mint'], [10, 'Azure'], [20, 'Violet'], [30, 'Rose'], [40, 'Ruby'], [50, 'Ember'], [60, 'Gold'], [70, 'Aurora'], [80, 'Nova'], [90, 'Prism'], [100, 'Legend']];
const tierOf = (level) => { let i = 0; while (i < TIERS.length - 1 && (level || 1) >= TIERS[i + 1][0]) i++; return i + 1; };
/* key: [name, color, effect] */
const TITLES = {
  t_first: ['First cut', '#c3cad6'], t_new: ['New editor', '#57d38c'], t_editor: ['Editor', '#4fb8ff'], t_skilled: ['Skilled editor', '#a78bfa', 'shine'], t_pro: ['Professional', '#ffc84f', 'shine'], t_master: ['Master editor', '#ff8f35', 'fire'], t_legend: ['Legend', '#ffffff', 'rainbow'],
  t_team: ['Team player', '#5fd6c8'], t_collab: ['Collaborator', '#2fd0b5', 'shine'], t_director: ['Director', '#ff6b6b', 'glow'], t_showrunner: ['Showrunner', '#ff5db1', 'neon'],
  t_creator: ['Creator', '#ff8ad4'], t_film: ['Filmmaker', '#ffd36b', 'film'], t_studio: ['One-person studio', '#dfe6f2', 'shine'],
  t_rising: ['Rising star', '#ffe066', 'glow'], t_influencer: ['Influencer', '#ff7bd5', 'sunset'], t_icon: ['Icon', '#ffffff', 'holo'],
  t_liked: ['Crowd pleaser', '#ff6d8f'], t_fan: ['Fan favorite', '#ff4d6d', 'beat'], t_talk: ['Conversation starter', '#7cc7ff'], t_trend: ['Trendsetter', '#9dff8a', 'shine'], t_viral: ['Gone viral', '#5ef0ff', 'neon'],
  t_week: ['Dedicated', '#ffb067'], t_month: ['Unstoppable', '#ff6a2b', 'fire'],
  t_l10: ['Apprentice', '#4fb8ff'], t_l25: ['Expert', '#a78bfa', 'glow'], t_l50: ['Elite', '#ff5d5d', 'shine'], t_l75: ['Virtuoso', '#7cf5d0', 'aurora'], t_l100: ['Grandmaster', '#ffd95e', 'royal'], t_early: ['Day one', '#ffd27a', 'shine']
};
/* family: [name, icon]; the digit after it is its metal: bronze, silver, gold, diamond */
const BADGES = { b_edit: ['Scissors', 'cut'], b_post: ['Camera', 'camera'], b_like: ['Heart', 'heart'], b_fans: ['Crowd', 'group'], b_talk: ['Chatter', 'talk'], b_rep: ['Echo', 'repost'], b_team: ['Team-up', 'team'], b_view: ['Eye', 'eye'], b_fire: ['Flame', 'flame'], b_star: ['Star', 'star'], b_early: ['Rocket', 'rocket'] };
const METALS = [['Bronze', '#e6a873', '#8a4f24', '#3a1d08'], ['Silver', '#f4f7fb', '#8c97a9', '#262c36'], ['Gold', '#ffe58a', '#c98608', '#3d2700'], ['Diamond', '#d8fbff', '#5f8bff', '#0c1c4d']];
const BADGE_SHAPES = ['M20 2.500a17.500 17.500 0 1 1 0 35 17.500 17.500 0 0 1 0-35z', 'M20 1.500l16 9.250v18.500l-16 9.250-16-9.250v-18.500z', 'M20 1.500c5 3 10.500 4 16 4 0 15-3.500 26-16 33-12.500-7-16-18-16-33 5.500 0 11-1 16-4z', 'M20 .500l5 5.300 7.200-1.300 1 7.200 6.300 3.600-3.200 6.700 3.200 6.700-6.300 3.600-1 7.200-7.200-1.300-5 5.300-5-5.300-7.200 1.300-1-7.200L.500 28.700l3.200-6.700-3.200-6.700 6.300-3.600 1-7.200 7.200 1.300z'];
let badgeN = 0;
function badge(key, size = 18) {
  if (key === 'b_owner') return Crown.badge(size + 4);
  const early = key === 'b_early', fam = BADGES[early ? key : String(key).slice(0, -1)], m = early ? 2 : +String(key).slice(-1) - 1; if (!fam || !METALS[m]) return null;
  const [metal, a, z, ink] = METALS[m], id = 'bg' + badgeN++, s = h('span', { class: `badge m${m + 1}`, role: 'img', 'aria-label': `${early ? '' : metal + ' '}${fam[0]} badge`, style: `width:${size}px;height:${size}px` });
  s.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${z}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><path d="${BADGE_SHAPES[early ? 1 : m]}" fill="url(#${id})" stroke="rgba(0,0,0,.35)" stroke-width=".8"/><g transform="translate(9.500 9.500) scale(.875)"><path d="${ICONS[fam[1]]}" fill="none" stroke="${ink}" stroke-width="2.500"/></g></svg>`;
  return s;
}
/* the class that gives someone their color */
const tone = (c) => (c.r === 'owner' ? 'own' : `n${tierOf(c.l)}`);
const titlePill = (key) => { if (key === 't_owner') return Crown.pill(); const t = TITLES[key]; return t ? h('span', { class: 'pill' + (t[2] ? ' p-' + t[2] : ''), style: `--c:${t[1]}` }, h('i', null, t[0])) : null; };
const levelChip = (level) => h('span', { class: `lv n${tierOf(level)}`, 'aria-label': `Level ${level || 1}` }, String(level || 1));
/* @username in its level's color, then level, title and badges */
const nameTag = (c, o = {}) => h('span', { class: 'who' + (o.cls ? ' ' + o.cls : '') }, h('b', { class: `un ${tone(c)}` }, '@' + c.h), c.r === 'mod' ? h('span', { class: 'staff', 'aria-label': 'CutRoom team' }, icon('check')) : null, o.plain ? null : [c.r === 'owner' ? Crown.level() : levelChip(c.l), o.title === false ? null : titlePill(c.t), o.badges === false || !c.b ? null : h('span', { class: 'bdgs' }, c.b.map((k) => badge(k, o.size || 18)))]);
function face(c, size = 40, go) {
  const el = h(go === false ? 'span' : 'button', { class: `face ${tone(c)}`, style: `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`, 'aria-label': go === false ? null : '@' + c.h, onclick: go === false ? null : (e) => { e.stopPropagation(); if (go) go(); else Profile.open(c.h); } }, c.a ? h('img', { src: Net.file('pictures', c.a), alt: '', loading: 'lazy', draggable: 'false' }) : h('i', null, (c.n || c.h || '?')[0].toUpperCase()));
  return el;
}

const Ranks = {
  waiting: [],
  /* newly reached levels and unlocked things, shown once, and never on top of someone's edit */
  celebrate(list) {
    if (list && list.length) for (const f of list) if (!this.waiting.some((x) => x.id === f.id)) this.waiting.push(f);
    if (!this.waiting.length || this.el || !$('auth').hidden || Route.busy) return;
    /* not over a video, a chat or a page someone is in the middle of */
    if (Home.open && (['feed', 'inbox'].includes(Home.tab) || Pages.top || Talk.el || Sheet.el || !$('ai').hidden)) return;
    if (!Home.open) { const a = this.waiting.find((f) => f.award); if (!this.told) { this.told = true; UI.toast(a ? `Unlocked: ${a.award.name}` : 'You leveled up!'); } return; }
    this.told = false;
    const all = this.waiting.splice(0), last = Math.max(...all.map((f) => f.id)), level = Math.max(0, ...all.filter((f) => f.kind === 'level').map((f) => f.n || 0)), won = all.filter((f) => f.award).map((f) => f.award), title = Crown.on ? null : won.find((a) => a.kind === 'title'); // the owner keeps the owner's title on
    const close = () => { if (this.el) this.el.remove(); this.el = null; Net.rpc('celebrated', { upto: last }).catch(() => {}); };
    const wear = async () => { const me = Account.me; close(); const c = await ask(() => Net.rpc('wear', { title: title.key, badges: me.b || [] })); if (c) { Object.assign(me, { t: c.t || null, b: c.b || null }); Account.keep(); Home.refresh('me'); UI.toast(`“${title.name}” now shows next to your name`); } };
    const paper = h('canvas', { class: 'confetti', 'aria-hidden': 'true' });
    this.el = h('div', { class: 'party', role: 'dialog', 'aria-label': 'Unlocked' }, paper, h('div', { class: 'pcardbig' }, level ? h('div', { class: `ring n${tierOf(level)}` }, h('small', null, 'LEVEL'), h('b', null, String(level))) : won[0] && won[0].kind === 'badge' ? badge(won[0].key, 96) : h('div', { class: 'ring n8' }, icon('trophy')),
      h('h2', null, level ? `You reached level ${level}` : won.length === 1 ? `${won[0].kind === 'title' ? 'New title' : 'New badge'}!` : `${won.length} new unlocks!`), level && [...TIERS].some((t) => t[0] === level) ? h('p', { class: 'note' }, 'Your username has a new color.') : null,
      won.length ? h('div', { class: 'wins' }, won.slice(0, 6).map((a) => h('div', null, a.kind === 'title' ? titlePill(a.key) : badge(a.key, 40), h('small', null, a.kind === 'title' ? a.how : `${a.name}. ${a.how}`)))) : null, won.length > 6 ? note(`and ${won.length - 6} more`) : null,
      title ? btn(`Wear “${title.name}”`, wear, 'primary wide') : null, btn(title ? 'Later' : 'Nice', close, title ? 'wide' : 'primary wide')));
    $('app').append(this.el); this.confetti(paper);
  },
  confetti(cv) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const w = cv.width = innerWidth, hh = cv.height = innerHeight, g = cv.getContext('2d'), cols = ['#ffb02e', '#ff5d5d', '#4fb8ff', '#57d38c', '#a78bfa', '#ff7bd5'], bits = Array.from({ length: 90 }, () => ({ x: w / 2 + (Math.random() - 0.5) * w * 0.5, y: hh * 0.42, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 13 - 4, r: Math.random() * 6, s: 4 + Math.random() * 6, c: cols[Math.floor(Math.random() * 6)] }));
    let n = 0; const go = () => { if (!cv.isConnected || n++ > 170) { g.clearRect(0, 0, w, hh); return; } g.clearRect(0, 0, w, hh); for (const b of bits) { b.x += b.vx; b.y += b.vy; b.vy += 0.32; b.vx *= 0.99; b.r += 0.12; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.globalAlpha = Math.max(0, 1 - n / 170); g.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); g.restore(); } requestAnimationFrame(go); }; go();
  },
  /* the bar on a profile */
  bar(p) { if (p.r === 'owner') return h('button', { class: 'ownbar', onclick: () => this.page(), 'aria-label': 'Level infinity' }, h('div', null, h('b', null, 'Level', icon('infinity')), h('span', null, 'Nothing is above this')), h('i')); const x = p.stats ? p.stats.xp : p.xp, done = p.next ? clamp((x - p.from) / Math.max(1, p.next - p.from), 0, 1) : 1; return h('button', { class: `lbar n${tierOf(p.l)}`, onclick: () => this.page(), 'aria-label': `Level ${p.l}. How levels work` }, h('div', null, h('b', null, `Level ${p.l}`), h('span', null, p.next ? `${(p.next - x).toLocaleString()} points to level ${p.l + 1}` : 'The highest level there is')), h('i', null, h('u', { style: `width:${done * 100}%` }))); },
  page() {
    const me = Account.me, s = me.stats || {};
    Pages.push('Your level', (b) => {
      const row = (ic, label, n, each) => h('div', { class: 'arow still' }, icon(ic), h('span', null, label, h('small', { class: 'sub' }, each)), h('small', null, short(n)));
      b.append(h('div', { class: 'lhero' }, me.r === 'owner' ? h('div', { class: 'ownring' }, icon('infinity')) : h('div', { class: `ring n${tierOf(me.l)}` }, h('small', null, 'LEVEL'), h('b', null, String(me.l))), h('p', null, `${(s.xp || 0).toLocaleString()} points`)), this.bar(me).cloneNode(true),
        h('h3', { class: 'psub' }, 'How you earn points'), h('div', { class: 'agroup' }, row('cut', 'Videos you finish', s.edits, '25 points each'), row('camera', 'Videos you post', s.posts, '60 points each'), row('heart', 'Likes you get', s.likes, '5 points each'), row('talk', 'People who comment', s.talkers, '10 points for each person on a video'), row('repost', 'Reposts you get', s.reposts, '15 points each'), row('group', 'Followers', s.followers, '12 points each'), row('team', 'Videos made together', s.collabs, '40 points each'), row('eye', 'Views', s.views, '1 point for every 10'), row('flame', 'Days you open CutRoom', s.days, '10 points each')),
        note('Points never go down, even if a like is taken back.'),
        h('h3', { class: 'psub' }, 'Username colors'), h('div', { class: 'agroup' }, TIERS.map(([from, name], i) => h('div', { class: 'arow still' + (me.l < from && me.r !== 'owner' ? ' dim' : '') }, levelChip(from), h('span', null, h('b', { class: `un n${i + 1}` }, '@' + me.h)), h('small', null, name)))));
    });
  },
  /* pick the title and up to five badges */
  async awards() {
    let title = Account.me.t || '', worn = [...(Account.me.b || [])], all = null, tab = 'title';
    Pages.push('Titles and badges', (b, page) => {
      const top = h('div', { class: 'wearing' }), list = h('div'), save = btn('Save', async () => { save.disabled = true; const c = await ask(() => Net.rpc('wear', { title, badges: worn })); save.disabled = false; if (!c) return; Object.assign(Account.me, { t: c.t || null, b: c.b || null }); Account.keep(); UI.toast('Saved'); Pages.back(); Home.refresh('me'); }, 'primary');
      page.el.querySelector('.pright').append(save);
      const draw = () => {
        top.replaceChildren(face(Account.me, 56, false), nameTag({ ...Account.me, t: title, b: worn }, { size: 22 }), h('small', null, 'This is how others see your name'));
        if (!all) return;
        const mine = all.filter((a) => a.kind === tab), got = mine.filter((a) => a.got).length;
        const seg = h('div', { class: 'seg' }, btn(`Titles (${all.filter((a) => a.kind === 'title' && a.got).length})`, () => { tab = 'title'; draw(); }, tab === 'title' ? 'on' : ''), btn(`Badges (${all.filter((a) => a.kind === 'badge' && a.got).length})`, () => { tab = 'badge'; draw(); }, tab === 'badge' ? 'on' : ''));
        const meter = (a) => (a.got ? null : h('em', null, h('u', { style: `width:${Math.round((100 * a.have) / a.need)}%` })));
        const order = [...mine].sort((x, y) => !!y.got - !!x.got);
        list.replaceChildren(seg, note(tab === 'title' ? `${got} of ${mine.length} unlocked. Tap one to wear it.` : `${got} of ${mine.length} unlocked. Pick up to 5. They show in the order you tap them.`), tab === 'title'
          ? h('div', { class: 'agroup awl' }, order.map((a) => h('button', { class: 'arow' + (a.got ? '' : ' locked') + (title === a.key ? ' on' : ''), onclick: () => { if (!a.got) return UI.toast(`${a.how}. ${a.have} of ${a.need} so far.`); title = title === a.key ? '' : a.key; draw(); } }, titlePill(a.key), h('span', null, h('small', { class: 'sub' }, a.how), meter(a)), a.got ? h('span', { class: 'tick' }, title === a.key ? icon('check') : '') : icon('lock'))))
          : h('div', { class: 'awg' }, order.map((a) => h('button', { class: (a.got ? '' : 'locked') + (worn.includes(a.key) ? ' on' : ''), 'aria-label': `${a.name}. ${a.how}`, onclick: () => { if (!a.got) return UI.toast(`${a.how}. ${a.have.toLocaleString()} of ${a.need.toLocaleString()} so far.`); if (worn.includes(a.key)) worn = worn.filter((k) => k !== a.key); else if (worn.length >= 5) return UI.toast('Five at most. Tap one you’re wearing to take it off.'); else worn.push(a.key); draw(); } }, badge(a.key, 46), h('b', null, a.name), h('small', null, a.how), meter(a), worn.includes(a.key) ? h('span', { class: 'num' }, String(worn.indexOf(a.key) + 1)) : null))));
      };
      b.append(top, list); draw(); list.append(loading());
      Net.rpc('my_awards').then((a) => { all = a; draw(); }).catch((e) => list.replaceChildren(retry(e.message, () => { Pages.back(); this.awards(); })));
    });
  }
};
