/* ---------- Learn: walkthroughs that run on the person's own project ---------- */
const Learn = {
  done: new Set(),
  LESSONS: [
    { id: 'tour', group: 'Start here', icon: 'learn', name: 'Quick tour', about: 'What everything on the editing screen is for', words: 'tour start begin new screen where layout', steps: [
      { do: 'point', label: 'preview', say: 'Your video plays here. Tap it to play or pause.' }, { do: 'point', label: 'timeline', say: 'This is your timeline. Swipe it to move through the video, pinch to zoom.' },
      { do: 'point', label: 'white line', say: 'The white line is “now”. Cuts, markers and titles happen where it is.' }, { do: 'select', clip: 'any', say: 'Tap a clip to select it. Drag its yellow ends to trim.' },
      { do: 'point', label: 'toolbar', say: 'The tools change to fit what you selected. Swipe sideways for more.' }, { do: 'deselect', say: 'Back returns to the main tools.' }, { do: 'point', label: 'Marker', say: 'The flag puts a marker down. Tap it again on a marker to take it away.' }, { do: 'point', label: 'Export', say: 'When it looks right, export it here.' }] },
    { id: 'cut', group: 'Start here', icon: 'cut', name: 'Cut out a part', about: 'Split a clip and remove what you don’t want', words: 'cut split trim remove part delete piece', steps: [
      { do: 'select', clip: 'any', say: 'Select the clip.' }, { do: 'tool', label: 'Split', say: 'Split cuts it in two at the white line.' }, { do: 'point', label: 'Delete', say: 'Select the piece you don’t want and tap Delete. The gap closes by itself.' }] },
    { id: 'sync', group: 'Speed and beats', icon: 'wand', name: 'Auto sync to a song', about: 'Your clips cut and ramped to the music', words: 'beat sync auto music cut montage velocity edit', steps: [
      { do: 'deselect' }, { do: 'tool', label: 'Auto sync', say: 'Auto sync works from the main tools.' }, { do: 'point', label: 'Sync it', say: 'With clips and a song in, tap this. It finds the action and the beats, and builds the edit.' }] },
    { id: 'slow', group: 'Speed and beats', icon: 'speed', name: 'Slow-motion hit', about: 'Rush in, slow down, rush out', words: 'speed ramp slow motion fast graph velocity bullet', video: true, steps: [
      { do: 'select', clip: 'video', say: 'Select a video.' }, { do: 'tool', label: 'Speed', say: 'Open Speed.' }, { do: 'tap', label: 'Hit', say: 'Hit is a ready-made ramp: fast, slow, fast.' }, { do: 'point', label: 'Dot ›', say: 'The graph above shows it. Drag the dots, or step through them here to type exact speeds.' }] },
    { id: 'marks', group: 'Speed and beats', icon: 'marker', name: 'Line a moment up with the music', about: 'Markers on the video and the song', words: 'marker line up align sync flag', video: true, steps: [
      { do: 'deselect' }, { do: 'tool', label: 'Markers', say: 'Open Markers.' }, { do: 'tap', label: 'On video', say: 'This marks the moment under the white line.' }, { do: 'point', label: 'On sound', say: 'Move to the beat you want and mark the sound the same way. Then Line up puts them on the same frame.' }] },
    { id: 'look', group: 'Color and effects', icon: 'color', name: 'Give it a cinematic look', about: 'Filters, then fine color', words: 'color grade filter cinematic look film lut', steps: [
      { do: 'select', clip: 'any', say: 'Select a clip.' }, { do: 'tool', label: 'Color', say: 'Open Color.' }, { do: 'tap', label: 'Teal & orange', say: 'Each filter shows a preview of your own clip.' }, { do: 'slider', label: 'Strength', value: 0.6, say: 'Ease it back so it looks natural.' }, { do: 'tap', label: 'Wheels', say: 'Wheels push color into the shadows, midtones and highlights.' }, { do: 'point', label: 'Copy grade to all clips', say: 'One tap gives every clip the same look.' }] },
    { id: 'fx', group: 'Color and effects', icon: 'fx', name: 'Add an effect on the beat', about: 'Effects that pulse with the music', words: 'effect glitch shake pulse vhs glow', steps: [
      { do: 'select', clip: 'any', say: 'Select a clip.' }, { do: 'tool', label: 'Effects', say: 'Open Effects.' }, { do: 'tap', label: 'RGB split', say: 'Tap an effect to add it.' }, { do: 'tap', label: 'Pulse on beats', say: 'Now it jumps with every beat you’ve marked.' }] },
    { id: 'kf', group: 'Color and effects', icon: 'diamond', name: 'Animate with keyframes', about: 'Make anything move over time', words: 'keyframe animate move zoom position motion', steps: [
      { do: 'select', clip: 'any', say: 'Select a clip.' }, { do: 'tool', label: 'Motion', say: 'Open Motion.' }, { do: 'tap', label: 'Keyframe Scale', say: 'The diamond remembers the size at this moment.' }, { do: 'slider', label: 'Scale', value: 1.3, say: 'Move the white line somewhere else, change the size, and it animates between the two.' }] },
    { id: 'trans', group: 'Color and effects', icon: 'trans', name: 'Smooth out a cut', about: 'Transitions between clips', words: 'transition fade dissolve whip between', steps: [
      { do: 'select', clip: 'any', say: 'Select the clip after the cut.' }, { do: 'tool', label: 'Transition', say: 'Open Transition.' }, { do: 'tap', label: 'Dissolve', say: 'Every transition plays as a preview. Tap one to use it.' }, { do: 'point', label: 'Use on every cut', say: 'Or put it on every cut at once.' }] },
    { id: 'text', group: 'Text and sound', icon: 'text', name: 'Animated title', about: 'Words that move', words: 'text title words caption type font animate', steps: [
      { do: 'deselect' }, { do: 'tool', label: 'Text', say: 'Text adds a title at the white line.' }, { do: 'type', text: 'My title', say: 'Type what it should say.' }, { do: 'tool', label: 'Animate', say: 'Animate decides how it arrives.' }, { do: 'tap', label: 'Typewriter', say: 'Try Typewriter.' }] },
    { id: 'sound', group: 'Text and sound', icon: 'audio', name: 'Pull out the sound', about: 'Separate it, then add echo', words: 'audio extract sound separate echo reverb detach', video: true, steps: [
      { do: 'select', clip: 'video', say: 'Select a video with sound.' }, { do: 'tool', label: 'Volume', say: 'Open Volume.' }, { do: 'tap', label: 'Separate the sound', say: 'The sound moves to its own track.' }, { do: 'tool', label: 'Audio FX', say: 'Open Audio FX.' }, { do: 'tap', label: 'Echo', say: 'Tap Echo to add it.' }, { do: 'slider', label: 'Echo', value: 0.5, say: 'And set how much.' }] },
    { id: 'duck', group: 'Text and sound', icon: 'volume', name: 'Music that makes room for talking', about: 'Turns itself down under voices', words: 'music voice duck lower talking volume', steps: [
      { do: 'select', clip: 'audio', say: 'Select your music.' }, { do: 'tool', label: 'Volume', say: 'Open Volume.' }, { do: 'tap', label: 'Lower under voices', say: 'Now the music dips whenever someone talks.' }] }
  ],
  async load() { if (Site.on && !this.LESSONS.some((l) => l.id === 'post')) this.LESSONS.splice(2, 0, { id: 'post', group: 'Start here', icon: 'compass', name: 'Post it to your profile', about: 'Share a finished edit with everyone', words: 'post share profile feed upload publish followers', steps: [{ do: 'deselect' }, { do: 'tap', label: 'Export', say: 'Finished? Tap Export.' }, { do: 'point', label: 'Post to CutRoom', say: 'Post to CutRoom makes a copy for the feed. Then you pick a cover, write a caption and tap Post.' }] });
    try { this.done = new Set(JSON.parse(localStorage.getItem('cr.learn')) || []); } catch (e) { /* none yet */ } },
  finished(id) { this.done.add(id); try { localStorage.setItem('cr.learn', JSON.stringify([...this.done])); } catch (e) { /* optional */ } },
  start(l) {
    const go = () => { Tutor.start(l.steps); this.finished(l.id); };
    if (!P.clips.some((c) => c.type === 'media' && isVisual(c))) {
      return Sheet.open({ title: 'Pick a clip to practice on', sub: 'Any video or photo works. The lesson runs on it, and Undo puts everything back.', rows: [{ icon: 'media', label: 'Choose a video', fn: () => Home.create(() => setTimeout(go, 400)) }] });
    }
    go();
  },
  tile(l) { return h('button', { class: 'lesson' + (this.done.has(l.id) ? ' seen' : ''), onclick: () => { Modals.close(); this.start(l); } }, h('i', null, icon(this.done.has(l.id) ? 'check' : l.icon)), h('b', null, l.name), h('span', null, l.about)); },
  all() {
    Modals.open('Learn', (b) => {
      b.append(note('Each lesson dims the screen and works the real buttons on your project while you watch.'));
      for (const g of [...new Set(this.LESSONS.map((l) => l.group))]) b.append(heading(g), h('div', { class: 'agroup list' }, this.LESSONS.filter((l) => l.group === g).map((l) => h('button', { class: 'arow tall', onclick: () => { Modals.close(); this.start(l); } }, icon(this.done.has(l.id) ? 'check' : l.icon), h('span', null, h('b', null, l.name), h('small', null, l.about)), icon('play', true)))));
    });
  },
  /* for questions asked where the AI isn't available */
  match(q) {
    const low = ' ' + q.toLowerCase() + ' ', best = this.LESSONS.map((l) => [l.words.split(' ').filter((w) => low.includes(w)).length, l]).sort((a, b) => b[0] - a[0])[0];
    if (!best || best[0] < 1) return null;
    const l = best[1];
    return { text: `${l.name}\n\n` + l.steps.filter((s) => s.say).map((s, i) => `${i + 1}. ${s.say}`).join('\n'), steps: l.steps };
  }
};

/* ---------- Templates: a finished style, filled with the person's own clips ---------- */
const TPL_LAYER = (list, total) => { const c = makeClip({ type: 'adjust', trackId: 'v3', start: 0, dur: total, autoLayer: true }); if (overlaps('v3', 0, total)) c.trackId = addTrack('video').id; for (const [type, p, beat] of list) { const f = makeFx(type); Object.assign(f.p, p); if (beat) f.beat = true; c.fx.push(f); } P.clips.push(c); };
const TPL_TITLE = (preset, str, start, dur, animIn, over) => { const c = makeClip({ type: 'text', trackId: freeTrack('video', start, dur), start, dur, animIn, animOut: 'fade', animDur: 0.6, text: Object.assign(textPreset(preset, str), over), autoLayer: true }); P.clips.push(c); };
const lookId = (name) => Math.max(0, LOOK_LIST.findIndex((l) => l.name === name));
const TEMPLATES = [
  { id: 'velocity', name: 'Velocity edit', about: 'Fast in, slow on the hit. For sports, cars and gaming.', aspect: '9:16', power: 0.85, bpm: 128, look: 'Teal & orange', trans: [null, ['zoomIn', 0.2], null, ['whipLeft', 0.2]], layer: [['sharpen', { amount: 0.5 }], ['vignette', { amount: 0.35 }]] },
  { id: 'travel', name: 'Cinematic travel', about: 'Slow, wide and warm, with movie bars and an opening title.', aspect: '16:9', power: 0.15, bpm: 84, look: 'Cinema', trans: [['dissolve', 0.6], null], layer: [['bars', { amount: 0.11 }], ['grain', { amount: 0.18 }]], title: ['cinema', 'The trip', 'fade', {}] },
  { id: 'hype', name: 'Hype reel', about: 'Color splits and glitches that hit with the beat.', aspect: '9:16', power: 1, bpm: 140, look: 'Vivid', trans: [null, ['glitch', 0.24], null, ['flash', 0.18]], layer: [['rgb', { amount: 22 }, true]] },
  { id: 'vhs', name: 'Home video', about: 'An old tape found in a drawer.', aspect: '4:5', power: 0.35, bpm: 100, look: 'Vintage', trans: [null, ['dipBlack', 0.25], null], layer: [['vhs', { amount: 0.6 }], ['grain', { amount: 0.3 }]] },
  { id: 'dream', name: 'Dream', about: 'Soft light and long, slow moments.', aspect: '9:16', power: 0.05, bpm: 76, look: 'Dream', trans: [['dissolve', 0.8]], layer: [['glow', { amount: 0.5 }]] },
  { id: 'noir', name: 'Black and white', about: 'Hard cuts, deep contrast, film grain.', aspect: '9:16', power: 0.6, bpm: 112, look: 'Noir', trans: [null], layer: [['grain', { amount: 0.35 }], ['vignette', { amount: 0.5 }]] },
  { id: 'intro', name: 'YouTube opener', about: 'A quick run of your best moments with your channel name.', aspect: '16:9', power: 0.8, bpm: 126, look: 'Vivid', trans: [null, ['zoomIn', 0.2]], layer: [['sharpen', { amount: 0.4 }]], title: ['youtube', 'YOUR CHANNEL', 'pop', {}] },
  { id: 'memories', name: 'Photo memories', about: 'Photos that drift and melt into each other.', aspect: '4:5', power: 0.1, bpm: 80, look: 'Warm film', trans: [['dissolve', 0.7]], layer: [['vignette', { amount: 0.3 }]], title: ['cinema', 'Memories', 'fade', { upper: false, spacing: 4, size: 11 }] }
];
const Templates = {
  spec: (t) => ({ tpl: t.id }),
  card(t) { return PV.tile(t.name, this.spec(t), false, () => this.open(t)); },
  open(t) {
    Sheet.open({ title: t.name, sub: t.about, build: (box) => {
      PV.prepare();
      const big = PV.tile('', this.spec(t), false, () => {}); big.classList.add('bigtile');
      box.append(big, h('button', { class: 'primary wide', onclick: () => { Sheet.close(); Home.create(() => this.song(t)); } }, 'Use this template'), note('Pick your videos or photos, then a song if you want one.'));
    } });
  },
  song(t) {
    Sheet.open({ title: 'Add a song?', sub: 'Your clips will be cut and sped up to match it.', rows: [
      { icon: 'music', label: 'Choose a song', fn: () => { UI.after = () => this.build(t); UI.pick('fileAudio', 'music'); } }, { icon: 'play', label: 'Make it without music', fn: () => this.build(t) }] });
  },
  async build(t, again) {
    if (!again) { P.aspect = t.aspect; Auto.version = 0; }
    const ok = await Auto.run({ power: t.power, bpm: t.bpm, trans: t.trans, after: (total) => {
      TPL_LAYER([['look', { preset: lookId(t.look), amount: 0.8 }], ...t.layer], total);
      if (t.title) TPL_TITLE(t.title[0], t.title[1], 0.3, Math.min(3, total - 0.4), t.title[2], t.title[3]);
    } });
    if (ok) P.auto.tpl = t.id;
    if (ok && !again) { P.name = t.name; $('btnProject').textContent = P.name; saveSoon(); if (t.title) UI.toast('Done. Tap the title on the timeline to change the words.'); }
  }
};
