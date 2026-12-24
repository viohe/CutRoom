/* ---------- exact values: tap any number to type it, step it or reset it ---------- */
const Pad = {
  el: null,
  close() { if (this.el) { const done = this.done; this.el.remove(); this.el = null; this.done = null; done && done(); } },
  /* o: label, value, min, max, step, unit, def, apply(v), done() */
  open(o) {
    this.close();
    const round = (v) => +v.toFixed(3);
    let value = round(o.value), typed = '';
    const out = h('output', { class: 'padval' }), range = h('p', { class: 'note' }, `From ${round(o.min)} to ${round(o.max)}${o.unit || ''}`);
    const show = () => { out.textContent = (typed !== '' ? typed : String(value)) + (o.unit || ''); };
    const set = (v, keepTyped) => { value = round(clamp(v, o.min, o.max)); if (!keepTyped) typed = ''; o.apply(value); show(); };
    const key = (k) => {
      if (k === '⌫') typed = (typed !== '' ? typed : String(value)).slice(0, -1);
      else if (k === '±') typed = String(-(parseFloat(typed !== '' ? typed : value) || 0));
      else if (k === '.') typed = typed.includes('.') ? typed : (typed || '0') + '.';
      else typed = typed === '0' ? k : typed === '-0' ? '-' + k : typed + k;
      const n = parseFloat(typed);
      if (Number.isFinite(n) && n >= o.min && n <= o.max) set(n, true); else show();
    };
    const finish = () => { const n = parseFloat(typed); if (typed !== '' && Number.isFinite(n)) set(n); this.close(); };
    const step = o.step || 1, big = step * 10;
    this.done = o.done;
    this.el = h('div', { class: 'pad', role: 'dialog', 'aria-label': o.label }, h('div', { class: 'padbox gut' },
      h('div', { class: 'padhead' }, h('b', null, o.label), out),
      range,
      h('div', { class: 'padsteps' }, [-big, -step, step, big].map((d) => btn((d > 0 ? '+' : '−') + round(Math.abs(d)), () => set((typed !== '' ? parseFloat(typed) || value : value) + d)))),
      h('div', { class: 'padkeys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', o.min < 0 ? '±' : '.', '0', '⌫'].map((k) => btn(k, () => key(k))), o.min < 0 ? btn('.', () => key('.')) : null),
      h('div', { class: 'line' }, o.def !== undefined ? btn('Reset', () => set(o.def)) : null, btn('Set', finish, 'primary'))));
    this.el.addEventListener('pointerdown', (e) => { if (e.target === this.el) finish(); });
    show();
    $('app').append(this.el);
  }
};
/* a plain button that shows a number and opens the pad for it (for values that are not sliders) */
function numButton(label, o) {
  return h('button', { class: 'val wide', 'aria-label': label + ', tap to type', onclick: () => {
    liveStart();
    let last = o.value;
    Pad.open({ ...o, label, apply: (v) => { last = v; o.apply && o.apply(v); }, done: () => { o.commit && o.commit(last); liveEnd(); UI.refresh(); saveSoon(); } });
  } }, (o.text !== undefined ? o.text : +o.value.toFixed(3) + (o.unit || '')));
}
const stepper = (label, fn, value) => h('div', { class: 'row stepper' }, h('label', null, label), h('div', { class: 'line tight' },
  btn('−0.1s', () => fn(-0.1)), btn('−1 fr', () => fn(-frameDur())), value, btn('+1 fr', () => fn(frameDur())), btn('+0.1s', () => fn(0.1))));
