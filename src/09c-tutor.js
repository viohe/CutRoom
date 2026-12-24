/* ---------- guided demo: dims the screen, spotlights one control at a time and works it ----------
   Steps come from the AI helper. Only the actions below exist, and they only touch what a
   person could touch; anything that needs a real finger (file pickers, sound, recording,
   saving) is spotlighted and left for the person to tap. */
const Tutor = {
  run: 0, el: null, paused: false, skip: null, mark: null,
  /* iOS only allows these from a real tap; the last two would leave or wipe the project */
  YOURS: /^(play|choose |add as overlay|add videos|add clips|add song|overlay|record|stop recording|save video|export video|import a \.cube|hear|new project|open|delete|tap to confirm)/i,
  TOP: { preview: 'stage', timeline: 'timeline', 'white line': 'playhead', toolbar: 'toolbar', undo: 'btnUndo', redo: 'btnRedo', export: 'btnExport', marker: 'btnMarker', 'add marker': 'btnMarker', flag: 'btnMarker', play: 'btnPlay', project: 'btnProject', 'project name': 'btnProject', shape: 'btnProject', done: 'sheetClose', close: 'modalClose' },

  parse(steps) {
    const KINDS = ['select', 'deselect', 'tool', 'tap', 'slider', 'type', 'seek', 'point', 'you'];
    return (Array.isArray(steps) ? steps : []).filter((s) => s && KINDS.includes(s.do)).slice(0, 20);
  },
  build() {
    const shade = () => h('div', { class: 'tshade' });
    this.shades = [shade(), shade(), shade(), shade()];
    this.hole = h('div', { class: 'thole' });
    this.dot = h('div', { class: 'tdot' });
    this.text = h('p', { class: 'ttext', 'aria-live': 'assertive' });
    this.count = h('span', { class: 'tcount' });
    this.pauseBtn = btn('Pause', () => { this.paused = !this.paused; this.pauseBtn.textContent = this.paused ? 'Resume' : 'Pause'; });
    this.buttons = h('div', { class: 'line' });
    this.card = h('div', { class: 'tcard', role: 'dialog', 'aria-label': 'Guided demo' }, this.count, this.text, this.buttons);
    this.el = h('div', { id: 'tutor' }, this.shades, this.hole, this.dot, this.card);
    $('app').append(this.el);
  },
  async start(steps) {
    this.stop();
    const run = ++this.run;
    Player.pause(); Sheet.close(); Help.close(); Modals.close(); Home.hide();
    this.build();
    this.paused = false; this.pauseBtn.textContent = 'Pause';
    this.mark = hist.undo[hist.undo.length - 1];
    let failed = '';
    try {
      for (let i = 0; i < steps.length; i++) {
        this.count.textContent = `Step ${i + 1} of ${steps.length}`;
        this.buttons.replaceChildren(this.pauseBtn, btn('Next', () => { this.paused = false; if (this.skip) this.skip(); }), btn('Stop', () => this.stop()));
        await this.step(steps[i], run);
        if (run !== this.run) return;
      }
    } catch (e) {
      if (run !== this.run) return;
      console.warn('demo', e);
      failed = e.message;
    }
    this.finish(failed);
  },
  finish(failed) {
    this.spot(null);
    this.count.textContent = failed ? 'Stopped here' : 'Done';
    this.text.textContent = failed || 'That’s it. Keep the change, or undo it and try it yourself.';
    const changed = () => hist.undo.length && hist.undo[hist.undo.length - 1] !== this.mark;
    this.buttons.replaceChildren(...[
      changed() ? btn('Undo it', () => { for (let n = 0; n < 40 && changed(); n++) $('btnUndo').click(); this.stop(); }) : null,
      btn(changed() ? 'Keep it' : 'OK', () => this.stop(), 'primary')].filter(Boolean));
  },
  stop() {
    this.run++;
    if (this.skip) this.skip();
    if (this.el) this.el.remove();
    this.el = null;
  },
  /* waits, but honours Pause, Next and Stop */
  async wait(ms, run) {
    let skipped = false;
    this.skip = () => { skipped = true; };
    for (let t = 0; run === this.run && !skipped && (t < ms || this.paused); t += 50) await sleep(50);
    this.skip = null;
  },
  visible(el) { if (!el || el.closest('[hidden]')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; },
  /* a control by the words on it (or its accessibility label), nearest layer first */
  find(label) {
    const want = String(label || '').trim().toLowerCase();
    if (!want) return null;
    if (want === 'trim handle') return document.querySelector('.clip.sel .handle');
    if (want === '+' || want === 'transition button') return document.querySelector('.trbtn');
    const top = this.TOP[want] && $(this.TOP[want]);
    if (top && this.visible(top)) return top;
    const roots = [$('modal'), $('sheet'), $('app')].filter((r) => r.id === 'app' || !r.hidden);
    const words = (b) => [b.textContent, b.getAttribute('aria-label') || '', b.querySelector('b') ? b.querySelector('b').textContent : ''].map((s) => s.trim().toLowerCase());
    for (const test of [(s) => s === want, (s) => s.startsWith(want), (s) => want.length > 3 && s.includes(want)]) {
      for (const root of roots) {
        const hit = [...root.querySelectorAll('button, select, .item')].find((b) => !b.closest('#tutor, #ai, #home, #auth') && this.visible(b) && words(b).some(test));
        if (hit) return hit;
      }
    }
    return null;
  },
  /* the control may be under another tab of the open panel: look through them, then show the way there */
  async findTab(there, run) {
    const tabs = () => { const bar = $('sheetBody').querySelector('.tabs'); return bar && !bar.hidden ? [...bar.children] : []; };
    if ($('sheet').hidden || there() || !tabs().length) return;
    const was = tabs().findIndex((b) => b.classList.contains('on')), n = tabs().length; let hit = -1;
    for (let i = 0; i < n && hit < 0; i++) if (i !== was && tabs()[i]) { tabs()[i].click(); if (there()) hit = i; }
    if (was >= 0 && tabs()[was]) tabs()[was].click();
    if (hit < 0) return;
    await this.show(tabs()[hit], `It’s under ${tabs()[hit].textContent}.`, run); await this.press(tabs()[hit], run);
  },
  /* scroll only the lists the control is inside, never the app itself */
  reveal(el) {
    for (let box = el.parentElement; box && box.id !== 'app'; box = box.parentElement) {
      const css = getComputedStyle(box), b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (/auto|scroll/.test(css.overflowX) && (r.left < b.left || r.right > b.right)) box.scrollLeft += r.left + r.width / 2 - (b.left + b.width / 2);
      if (/auto|scroll/.test(css.overflowY) && (r.top < b.top || r.bottom > b.bottom)) box.scrollTop += r.top + r.height / 2 - (b.top + b.height / 2);
    }
  },
  /* put the light on one control; `open` lets the person's finger through to it */
  spot(el, open) {
    const app = $('app').getBoundingClientRect();
    const set = (node, x, y, w, hh) => { node.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w)}px;height:${Math.max(0, hh)}px`; };
    if (!el) {
      set(this.hole, app.width / 2, app.height / 2, 0, 0); this.hole.classList.add('none');
      set(this.shades[0], 0, 0, app.width, app.height); for (const s of this.shades.slice(1)) set(s, 0, 0, 0, 0);
      this.card.style.top = '35%'; this.card.style.bottom = '';
      return;
    }
    const r = el.getBoundingClientRect(), pad = 4;
    const x = clamp(r.left - app.left - pad, 0, app.width), y = clamp(r.top - app.top - pad, 0, app.height);
    const w = Math.min(r.width + pad * 2, app.width - x), hh = Math.min(r.height + pad * 2, app.height - y);
    this.hole.classList.remove('none');
    set(this.hole, x, y, w, hh);
    /* four blockers around the light: nothing else can be touched during the demo */
    set(this.shades[0], 0, 0, app.width, y); set(this.shades[1], 0, y + hh, app.width, app.height - y - hh);
    set(this.shades[2], 0, y, x, hh); set(this.shades[3], x + w, y, app.width - x - w, hh);
    this.hole.classList.toggle('open', !!open);
    if (y + hh / 2 > app.height / 2) { this.card.style.top = ''; this.card.style.bottom = `${app.height - y + 12}px`; }
    else { this.card.style.bottom = ''; this.card.style.top = `${y + hh + 12}px`; }
  },
  async show(el, say, run, open) {
    if (!el) throw new Error('I couldn’t find the next button on this screen. Ask me again from here.');
    this.reveal(el);
    await sleep(60);
    this.text.textContent = say;
    this.spot(el, open);
    await this.wait(clamp(900 + say.length * 35, 1600, 4500), run);
    if (run === this.run) this.spot(el, open); // the screen may have settled
  },
  async press(el, run) {
    if (run !== this.run) return;
    const r = el.getBoundingClientRect(), app = $('app').getBoundingClientRect();
    this.dot.style.left = `${r.left - app.left + r.width / 2}px`; this.dot.style.top = `${r.top - app.top + r.height / 2}px`;
    this.dot.classList.remove('tap'); void this.dot.offsetWidth; this.dot.classList.add('tap');
    await sleep(350);
    if (run === this.run) el.click();
    await sleep(350);
  },
  /* wait for the person to tap the lit control themselves */
  async yours(el, say, run) {
    this.reveal(el);
    await sleep(60);
    this.text.textContent = `Your turn: ${say}`;
    this.spot(el, true);
    let tapped = false;
    const hit = () => { tapped = true; };
    el.addEventListener('click', hit, { once: true });
    let skipped = false;
    this.skip = () => { skipped = true; };
    /* the lit control may open a file picker, so give it as long as it takes */
    while (run === this.run && !tapped && !skipped && el.isConnected) await sleep(100);
    this.skip = null;
    el.removeEventListener('click', hit);
    if (run !== this.run) return;
    this.spot(null);
    this.text.textContent = 'Got it…';
    for (let i = 0; i < 600 && run === this.run && !$('busy').hidden; i++) await sleep(100);
    await sleep(500);
  },
  async closeSheets(run) {
    for (const [layer, button, say] of [['modal', 'modalClose', 'First close this screen.'], ['sheet', 'sheetClose', 'Tap Done to go back to the timeline.']]) {
      if (run !== this.run || $(layer).hidden) continue;
      await this.show($(button), say, run); await this.press($(button), run);
    }
  },
  pickClip(kind) {
    const is = (c) => {
      const a = assetOf(c), t = trackOf(c);
      if (kind === 'title') return c.type === 'text';
      if (kind === 'audio') return t.kind === 'audio';
      if (kind === 'video') return t.kind === 'video' && a && a.kind === 'video';
      if (kind === 'photo') return a && a.kind === 'image';
      return t.kind === 'video' && c.type === 'media';
    };
    const sel = clipById(UI.sel);
    if (sel && (kind === 'selected' || is(sel))) return sel;
    const list = P.clips.filter(is);
    return list.find((c) => Player.t >= c.start && Player.t < clipEnd(c)) || list.sort((a, b) => a.start - b.start)[0];
  },
  async step(s, run) {
    const say = String(s.say || '').slice(0, 220);
    if (s.do === 'select') {
      const c = this.pickClip(s.clip);
      if (!c) {
        await this.closeSheets(run);
        if (clipById(UI.sel)) UI.select(null);
        const add = this.find(s.clip === 'audio' ? 'Music' : s.clip === 'title' ? 'Text' : 'Add');
        if (add) await this.show(add, `This needs ${s.clip === 'audio' ? 'a sound' : s.clip === 'title' ? 'a title' : `a ${s.clip || 'video'} clip`} on the timeline. You add one here.`, run);
        throw new Error('Add that first, then ask me again and I’ll show you the rest.');
      }
      await this.closeSheets(run);
      if (run !== this.run) return;
      if (Player.t < c.start || Player.t >= clipEnd(c)) Player.seek(c.start + Math.min(c.dur / 2, 0.6));
      await sleep(120);
      const el = () => document.querySelector(`.clip[data-id="${c.id}"]`);
      await this.show(el(), say || 'Tap this clip to select it.', run);
      if (run === this.run && UI.sel !== c.id) UI.select(c.id);
      await sleep(250);
    } else if (s.do === 'deselect') {
      await this.closeSheets(run);
      const back = clipById(UI.sel) && this.find('Back');
      if (back) { await this.show(back, say || 'Go back to the main tools.', run); await this.press(back, run); }
    } else if (s.do === 'tool') {
      await this.closeSheets(run);
      let el = [...$('toolbar').children].find((b) => b.textContent.trim().toLowerCase() === String(s.label).toLowerCase());
      /* a main tool is hidden while a clip is selected */
      if (!el && clipById(UI.sel)) { UI.select(null); el = [...$('toolbar').children].find((b) => b.textContent.trim().toLowerCase() === String(s.label).toLowerCase()); }
      if (el && this.YOURS.test(s.label)) return this.yours(el, say || `tap ${s.label}.`, run);
      await this.show(el, say || `Tap ${s.label}.`, run);
      if (el) await this.press(el, run);
    } else if (s.do === 'tap' || s.do === 'you' || s.do === 'point') {
      /* effect categories are tabs: switch to the right one if the effect isn't showing */
      if (UI.panel === 'fx' && !this.find(s.label)) {
        const def = Object.values(FX).find((d) => d.name.toLowerCase() === String(s.label).toLowerCase());
        if (def) { const tab = this.find(def.cat); if (tab) { await this.show(tab, `It lives under ${def.cat}.`, run); await this.press(tab, run); } }
      }
      if (UI.panel !== 'fx') await this.findTab(() => this.find(s.label), run);
      if (run !== this.run) return;
      const el = this.find(s.label);
      if (s.do === 'point') return this.show(el, say || String(s.label), run);
      const mine = el && el.closest('.plist') ? true : this.YOURS.test(String(s.label));
      if (el && (s.do === 'you' || mine)) return this.yours(el, say || `tap ${s.label}.`, run);
      await this.show(el, say || `Tap ${s.label}.`, run);
      /* tapping a switch that is already on would turn it off */
      if (el.classList.contains('on') && s.off !== true) { this.text.textContent = 'This one is already on.'; return this.wait(1400, run); }
      await this.press(el, run);
    } else if (s.do === 'slider') {
      const want = String(s.label || '').toLowerCase();
      const look = () => [...$('sheetBody').querySelectorAll('.row')].find((r) => r.querySelector('label') && r.querySelector('label').textContent.trim().toLowerCase() === want && r.querySelector('input[type=range]'));
      if (UI.panel !== 'fx') await this.findTab(look, run);
      if (run !== this.run) return;
      const row = look();
      await this.show(row, say || `Drag ${s.label} to set it.`, run);
      if (run !== this.run) return;
      const input = row.querySelector('input[type=range]');
      const from = +input.value, min = +input.min, max = +input.max;
      let to = +s.value;
      if (!Number.isFinite(to)) return;
      /* the model talks in percent or times-speed; the sliders may not */
      if (to > max && to / 100 <= max && to / 100 >= min) to /= 100;
      if (want === 'speed') to = Math.log2(Math.max(0.1, +s.value));
      to = clamp(to, min, max);
      for (let k = 1; k <= 20 && run === this.run && input.isConnected; k++) {
        input.value = from + (to - from) * (k / 20);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(40);
      }
      if (input.isConnected) input.dispatchEvent(new Event('change', { bubbles: true }));
      await this.wait(1100, run);
    } else if (s.do === 'type') {
      const area = $('sheetBody').querySelector('textarea, input[type=text]');
      await this.show(area, say || 'Type your words here.', run);
      const text = String(s.text || '').slice(0, 120);
      for (let k = 1; k <= text.length && run === this.run && area.isConnected; k++) {
        area.value = text.slice(0, k);
        area.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(45);
      }
      if (area.isConnected) area.dispatchEvent(new Event('change', { bubbles: true }));
      await this.wait(700, run);
    } else if (s.do === 'seek') {
      await this.closeSheets(run);
      Player.seek(Math.max(0, +s.seconds || 0));
      await this.show($('playhead'), say || 'The white line is where changes happen.', run);
    }
  }
};
