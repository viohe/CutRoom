/* ---------- Ask AI: questions about CutRoom, answered by Claude ----------
   GUIDE is the only thing the assistant knows about the app: keep it in step with the screens. */
const TPL_NAMES = () => 'Velocity edit, Cinematic travel, Hype reel, Home video, Dream, Black and white, YouTube opener, Photo memories';
const GUIDE = `
HOME SCREEN (the back arrow at the top left of the editor, label Home)
Big "New video" button (pick videos or photos), "Your projects", and Learn (short walkthroughs that work the real buttons; also under Me), and Tools: Auto sync, Speed, Filters, Effects, Text, Add music, Extract audio, Voiceover, Markers. Tabs at the bottom: Edit, Templates (finished styles filled with your own clips: ${TPL_NAMES()}), AI (this assistant; the menu button at its top left lists earlier chats), Library (Projects, Videos and photos, Sounds), Me (account, storage used, No sound?, Report a problem, Log out, Delete account).
Press and hold a project, or tap its three dots, to Open, Rename, Duplicate or Delete it. Filters, effects, transitions, animations and title styles are shown as moving previews made from your own footage.

SCREEN LAYOUT
- Top bar: project name button (opens the Project screen), Undo, Redo, Export, and Ask AI (this assistant).
- Middle: the video preview. Tap it to play or pause. With a clip selected, drag it to move the picture, pinch to resize or rotate.
- Transport row: go to start, play/pause, time, flag button (adds a marker at the white line, also while playing; when the white line is on a marker it turns yellow and a tap removes that marker and undoes what lining it up did to the clips), minus and plus to zoom the timeline.
- Timeline: swipe sideways to scrub, pinch to zoom, tap a clip to select it, drag the yellow handles to trim, hold a clip then drag to move it (also to another layer). Tracks: V1 is the main video track, V2 and V3 sit on top, A1 and A2 are sound. Tap a track's label to hide or mute it. The + button between two clips adds a transition. Clips snap to markers, the white line and each other.
- Bottom toolbar: swipe it sideways to see every tool.

BOTTOM TOOLBAR WITH NOTHING SELECTED
Add (videos or photos, or as overlay), Auto sync, Music (pick an MP3, M4A or a video for its sound; Apple Music songs are locked), Sounds (built-in sound effects, added at the white line), Text, Overlay (picture in picture), Effects (adds an adjustment layer), Color (adjustment layer), Markers, Beats, Voice (record a voiceover), Split (splits the clip under the white line).

BOTTOM TOOLBAR WITH A CLIP SELECTED
Back, Split, then by clip type:
- Video: Effects, Color, Speed, Motion, Animate, Transition, Volume, Audio FX, Reverse, Freeze (freeze frame at the white line), To overlay / To main, Copy (duplicates), Delete.
- Photo: the same without speed, volume, audio FX, reverse and freeze.
- Audio: Volume, Audio FX, Speed, Beats, Copy, Delete.
- Text: Edit text, Animate, Motion, Effects, Copy, Delete. Tapping a selected title again also opens Edit text.
- Adjustment layer: Effects, Color, Strength.

PANELS
- Effects: every effect is a moving preview. Tabs: ${FX_CATS.map((k) => `${k} (${Object.values(FX).filter((d) => !d.hidden && d.cat === k).map((d) => d.name).join(', ')})`).join('; ')}. Added effects have sliders, On/Off, order arrows, Remove, some have "Pulse on beats", and "Copy these effects to every main clip".
- Color, with tabs Filters, Adjust, Curves, Wheels, Mixer, Scopes. Filters: moving previews in groups ${LOOK_CATS.join(', ')} (${LOOKS.join(', ')}), a Strength slider, Import a .cube LUT. Adjust: ${FX.adjust.params.map((p) => p[1]).join(', ')}, plus Sharpen, Auto fix, Vignette, Film grain. Curves: touch the line to add a point and drag it; All, Red, Green, Blue; Delete point, Reset this curve, S-curve, Matte fade. Wheels: drag Shadows, Midtones, Highlights or Everything toward a color, the slider under each is brightness, double-tap a wheel to center it. Mixer: pick a color swatch and change only its Hue, Saturation and Brightness. Scopes: Waveform, RGB parade, Histogram, Vectorscope. Under every tab: "Copy grade to all clips", "Reset all color", "Hold to see the original".
- Speed: a Speed slider from 0.1x to 16x, preset speeds, "Keep clip length (stays on the beat)", ready-made ramps (Velocity, Hit, Speed up, Slow down, Bullet time, Flash in) and a Speed graph. On the graph: tap the line to add a dot, drag a dot up or down for speed and sideways for timing, "‹ Dot" and "Dot ›" step through dots, tap the Speed or At boxes to type exact values, "Then" sets how it moves to the next dot (Straight, Smooth, Jump), Zoom 2x/4x for fine work, "All dots smooth", "Flatten", "Delete dot". Markers and beats show as lines on the graph.
- Markers ("Markers" in the bottom bar, with or without a clip selected): "On video", "On sound", "On timeline" put a marker at the white line, or remove the one it is on. Markers belong to their clip and stay on the same frame when it is trimmed, split, moved or sped up. Drag a flag on the timeline to move it, or use Move (by frame or 0.1s, or type a time). Under "Line up", choose which video and sound marker, then how: "Move sound", "Move video", "Slip" (shows a different part of the footage) or "Speed" (speeds up or slows down so the moment arrives on time), then tap "Line up", or "Line up all". Nothing is cut. Flags turn green when on the same frame. Removing a marker puts back what lining it up changed. "Mark every beat" adds beat markers to the sound; "Clear all markers".
- Timing (clip selected, "Timing"): move the clip, trim its start or end, set its length and slip its footage by one frame, 0.1s or a typed number.
- Every slider's number can be tapped to type an exact value, step it, or Reset it.
- Motion: Left/right, Up/down, Scale, Rotate, Opacity, Fill frame / Fit whole, Mirror, Reset, Blend mode.
- Keyframes: every slider with a diamond can be animated. Move the white line, tap the diamond, move the line, change the value. The arrows jump between keyframes. At a keyframe, "Keyframe easing" offers Linear, Ease in, Ease out, Smooth, Hold and a draggable curve.
- Animate: how a clip appears and leaves (${Object.values(ANIMS).join(', ')}); titles also have ${Object.values(TEXT_ANIMS).join(', ')}.
- Transition: ${Object.values(TRANSITIONS).join(', ')}; length slider, "Use on every cut", "Remove all transitions".
- Volume: volume (keyframable), Fade in, Fade out, Left/right, Mute, "Lower under voices" (turns music down when someone talks), "Separate the sound" (video clips).
- Audio FX: ${Object.values(AFX).map((a) => a[0]).join(', ')}, each with an amount slider, plus voice pitch.
- Text: styles (${Object.values(TEXT_PRESETS).map((a) => a[0]).join(', ')}), font, size, outline, spacing, shadow, glow, colors, alignment, box, all caps.
- Auto sync: reads the movement and loud moments in the videos and the beats, build-ups and drops in the song, then cuts and speed-ramps the clips so the action lands on the beats. Needs clips on the main track and a song. "Sync it", then "Try another version". Fine-tune: Energy, Speed ramps, Whole song. Trim the song first to choose which part is used; markers put on videos are used first. The result is ordinary clips with speed dots and markers that can be edited by hand.
- Beats: "Find the beats in my song" adds markers; cut the main track every beat, every 2 or every 4 (optionally with zoom jumps); "Snap my cuts to beats"; "Clear markers". Markers you add with the flag are kept when beats are found again.

LINING MUSIC UP WITH VIDEO
Play the song and tap the flag on each moment that matters, or use Beats > Find the beats. Then drag clips, trim handles or titles near a marker and they snap to it, or use "Snap my cuts to beats".

PROJECT SCREEN (tap the project name)
Name, shape (9:16, 16:9, 1:1, 4:5), frame rate 30 or 60, Magnetic main track (main clips close gaps by themselves), and New project.

SAVING
Work saves by itself on this phone. Reopening CutRoom returns to the project that was open. A first visit starts empty. iOS can clear browser storage, so export anything important. If a yellow or red notice says a file is missing, tap Add and pick the same file again to reconnect it.

EXPORT
Export button, choose 720p, 1080p or 4K, 30 or 60 fps, Standard or High, then "Export video". Keep the screen on until it finishes, then "Save video". If it lands in the Files app, open it there, tap Share, then Save Video to put it in Photos.

NO SOUND
Turn the volume up, check the ring/silent switch, pause and press play again, close and reopen the page. On the Me tab, "No sound?" has Beep A and Beep B; which one is heard helps find the cause.

NOT IN CUTROOM (say so plainly, never invent a feature)
120 fps or higher export, upscaling or AI enhancement, motion tracking, automatic captions, background removal without a green screen, pen-tool masks, 3D, multi-camera editing, stickers library, cloud sync between devices.
`;

const DEMO_RULES = `
When the question is about doing something in CutRoom, you can also demonstrate it: the app dims the screen, spotlights each control and works it while the person watches. After your short written answer, add a line containing only DEMO: and then a JSON array of steps, nothing after it. Each step is {"do":..., "say":"one short caption"} plus:
- {"do":"select","clip":"video"|"photo"|"title"|"audio"|"any"|"selected"} selects a clip. Do this before any clip tool.
- {"do":"tool","label":"Volume"} taps a bottom toolbar button, by its exact name. It closes any open panel by itself.
- {"do":"tap","label":"Echo"} taps a button inside the open panel or screen, or Undo, Redo, Export, Marker, Project, Shape, Done. Use the exact words on the button. Never tap a button that is only meant to switch something off.
- {"do":"slider","label":"Volume","value":0.5} moves a slider in the open panel. Percent sliders take 1 for 100%. Speed takes the times value, such as 0.5.
- {"do":"type","text":"My title"} types into the Text panel.
- {"do":"seek","seconds":4} moves the white line.
- {"do":"point","label":"trim handle"} only shows a control. {"do":"you","label":"Play"} asks the person to tap it: use it for Play, choosing files, Record, Export video and Save video.
- {"do":"deselect"} returns to the main tools.
Example, for taking the sound off a video and adding echo:
DEMO:
[{"do":"select","clip":"video","say":"Start by tapping your video clip."},{"do":"tool","label":"Volume","say":"Open Volume."},{"do":"tap","label":"Separate the sound","say":"This moves the sound to its own track."},{"do":"tool","label":"Audio FX","say":"The new sound clip is selected. Open Audio FX."},{"do":"tap","label":"Echo","say":"Tap Echo to add it."},{"do":"slider","label":"Echo","value":0.5,"say":"This sets how strong it is."},{"do":"you","label":"Done","say":"tap Done to close the panel."}]
Leave DEMO out when the question is not about doing something in the app, or when CutRoom cannot do it. If the person asks for a specific value or effect, use it.`;

const HELP_RULES = () => `You are the help assistant inside CutRoom, a video editor for iPhone. Answer questions about how to use CutRoom using only the guide below. Give short, plain steps with the exact button names, in plain text without markdown. If something is not in the guide, say CutRoom can't do that yet and suggest the closest thing it can do. If the question has nothing to do with editing video, say you can only help with CutRoom.

<guide>${GUIDE}</guide>
${DEMO_RULES}`;

/* the written answer and, if there is one, the list of demo steps after it */
function splitAnswer(text) {
  const at = text.search(/^[ \t*]*DEMO:/m);
  if (at < 0) return { words: text.trim(), steps: [] };
  let steps = [];
  const rest = text.slice(at), a = rest.indexOf('['), b = rest.lastIndexOf(']');
  if (a >= 0 && b > a) { try { steps = Tutor.parse(JSON.parse(rest.slice(a, b + 1))); } catch (e) { console.warn('demo steps', e); } }
  return { words: text.slice(0, at).trim(), steps };
}

const Help = {
  sample: null, ctl: null, chats: null, chat: null,
  get turns() { return this.chat ? this.chat.turns : []; },
  init() {
    if (window.claude && window.claude.use) this.sample = window.claude.use('sample').catch(() => null);
    $('aiMenu').replaceChildren(icon('menu')); $('aiNew').replaceChildren(icon('chat')); $('aiBack').replaceChildren(icon('close')); $('aiPlus').replaceChildren(icon('plus'));
    $('aiBack').onclick = () => this.close();
    $('aiMenu').onclick = () => this.drawer();
    $('aiNew').onclick = () => this.fresh();
    $('aiPlus').onclick = () => Sheet.open({ title: 'Ask about', rows: this.TOPICS.map(([ic, label, q]) => ({ icon: ic, label, fn: () => { $('askBox').value = q; $('askBox').focus(); this.grow(); } })) });
    $('askBox').addEventListener('input', () => this.grow());
    $('askBox').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.ask($('askBox').value); } });
    $('aiSend').onclick = () => { if (this.ctl) this.ctl.abort(); else this.ask($('askBox').value); };
    this.grow();
  },
  IDEAS: [['beat', 'Cut my video to the beat'], ['speed', 'Slow down one part of a clip'], ['text', 'Add text that animates'], ['color', 'Make my video look cinematic']],
  TOPICS: [['cut', 'Cutting and trimming', 'How do I '], ['speed', 'Speed and slow motion', 'For speed, how do I '], ['color', 'Color and filters', 'For color, how do I '], ['music', 'Music and sound', 'For sound, how do I '], ['text', 'Text and titles', 'For text, how do I '], ['fx', 'Effects and transitions', 'For effects, how do I ']],
  grow() {
    const box = $('askBox');
    box.style.height = 'auto'; box.style.height = Math.min(120, box.scrollHeight) + 'px';
    $('aiSend').replaceChildren(icon(this.ctl ? 'stop' : 'send')); $('aiSend').setAttribute('aria-label', this.ctl ? 'Stop' : 'Ask');
    $('aiSend').disabled = !this.ctl && !box.value.trim();
  },
  /* what is on screen right now, so "how do I fade this" can be answered */
  context() {
    const c = clipById(UI.sel), a = c && assetOf(c);
    const kind = !c ? 'nothing' : c.type === 'text' ? 'a title' : c.type === 'adjust' ? 'an adjustment layer' : a ? `a ${a.kind} clip` : 'a clip';
    const count = (f) => P.clips.filter(f).length, of = (k) => count((x) => assetOf(x) && assetOf(x).kind === k && trackOf(x).kind === 'video');
    return `(Right now: the timeline has ${of('video')} video clips, ${of('image')} photos, ${count((x) => trackOf(x).kind === 'audio')} sound clips and ${count((x) => x.type === 'text')} titles; ${P.markers.length} markers; ${kind} selected.)`;
  },
  async open() {
    Player.pause(); Pad.close();
    $('ai').hidden = false;
    if (!this.chats) { this.chats = []; try { const old = await Store.get('kv', 'chats'); if (Array.isArray(old)) this.chats = old; } catch (e) { /* starts empty */ } }
    this.draw();
  },
  close() { if (this.ctl) this.ctl.abort(); this.closeDrawer(); $('ai').hidden = true; },
  fresh() { if (this.ctl) this.ctl.abort(); this.chat = null; this.closeDrawer(); this.draw(); },
  save() {
    if (this.chat && !this.chats.includes(this.chat)) this.chats.unshift(this.chat);
    this.chats.sort((a, b) => b.at - a.at); this.chats.length = Math.min(60, this.chats.length);
    if (!Saver.off) Store.put('kv', 'chats', this.chats).catch(() => {});
  },
  bubble(role, text) { const el = h('div', { class: 'msg ' + role }, text); $('aiLog').append(el); this.down(); return el; },
  down() { const box = $('aiBody'); box.scrollTop = box.scrollHeight; },
  showMe(steps) { if (steps && steps.length) { $('aiLog').append(btn([icon('play', true), 'Show me and do it'], () => Tutor.start(steps), 'primary showme')); this.down(); } },
  draw() {
    const empty = !this.turns.length;
    $('aiLog').replaceChildren(); $('aiHello').hidden = !empty;
    $('aiHello').replaceChildren(h('div', { class: 'hello' }, logo(), h('b', null, 'What do you want to make?')),
      h('div', { class: 'ideas' }, this.IDEAS.map(([ic, q]) => h('button', { onclick: () => this.ask(q) }, icon(ic), h('span', null, q)))));
    for (const t of this.turns) { this.bubble(t.role === 'user' ? 'me' : 'ai', t.shown); this.showMe(t.steps); }
    this.grow();
  },
  closeDrawer() { const d = document.querySelector('.drawer'); if (d) d.remove(); },
  drawer() {
    this.closeDrawer();
    const find = h('input', { type: 'text', placeholder: 'Search chats', 'aria-label': 'Search chats' }), list = h('div', { class: 'dlist' });
    const fill = () => {
      const q = find.value.trim().toLowerCase(), hits = this.chats.filter((c) => !q || c.title.toLowerCase().includes(q) || c.turns.some((t) => t.shown.toLowerCase().includes(q)));
      list.replaceChildren(...(hits.length ? hits.map((c) => { const el = h('button', { class: c === this.chat ? 'on' : '', onclick: () => { if (this.ctl) this.ctl.abort(); this.chat = c; this.closeDrawer(); this.draw(); } }, c.title);
        onHold(el, () => Sheet.open({ title: c.title, rows: [
          { icon: 'edit', label: 'Rename', fn: () => Sheet.name({ title: 'Rename chat', label: 'Chat name', value: c.title, done: (v) => { c.title = v; this.save(); fill(); } }) },
          { icon: 'trash', label: 'Delete chat', danger: true, fn: () => { this.chats = this.chats.filter((x) => x !== c); if (this.chat === c) { this.chat = null; this.draw(); } this.save(); fill(); } }] }));
        return el; }) : [note(q ? 'Nothing found' : 'Your chats are kept here.')]));
    };
    find.addEventListener('input', fill); fill();
    const el = h('div', { class: 'drawer', onclick: (e) => { if (e.target === el) this.closeDrawer(); } }, h('div', { class: 'dbox' },
      h('div', { class: 'dtop' }, logo(), h('b', null, 'CutRoom AI')), h('div', { class: 'dfind' }, icon('search'), find), list,
      h('div', { class: 'dfoot' }, h('button', { class: 'primary', onclick: () => this.fresh() }, icon('chat'), 'New chat'), h('div', { class: 'avatar' }, ((Account.me && Account.me.email[0]) || 'C').toUpperCase()))));
    $('ai').append(el);
  },
  /* without Claude (the public website), answers come from the guide itself */
  offline(question) {
    if (!this.chat) this.chat = { id: uid('q'), title: question.slice(0, 48), at: Date.now(), turns: [] };
    const skip = new Set('how do i can you the a an to my in on of is it and for with what where make add put use get this that one some'.split(' '));
    const stem = (w) => w.toLowerCase().replace(/(ing|ed|s)$/, ''), words = [...new Set((question.match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !skip.has(w.toLowerCase())).map(stem))].filter((w) => w.length > 1);
    const parts = GUIDE.split('\n').filter((l) => l.length > 30 && !/^[A-Z ]+$/.test(l));
    const score = (l) => { const low = l.toLowerCase(), name = low.split(/[:(]/)[0].slice(0, 40); return words.reduce((s, w) => s + (name.includes(w) ? 9 : 0) + (low.includes(w) ? 1 : 0), 0) / Math.pow(l.length, 0.12); };
    const best = parts.map((l) => [score(l), l]).sort((a, b) => b[0] - a[0]).filter((x) => x[0] > 0.4).slice(0, 2).map((x) => x[1].replace(/^- /, ''));
    const lesson = typeof Learn !== 'undefined' ? Learn.match(question) : null;
    const text = lesson ? lesson.text : best.length ? best.join('\n\n') : 'I couldn’t find that. Try naming the tool, like “speed”, “text” or “markers”.', steps = lesson ? lesson.steps : [];
    $('askBox').value = ''; $('aiHello').hidden = true;
    this.chat.turns.push({ role: 'user', content: question, shown: question }, { role: 'assistant', content: text, shown: text, steps });
    this.chat.at = Date.now(); this.save();
    this.bubble('me', question); this.bubble('ai', text); this.showMe(steps); this.grow();
  },
  async ask(question) {
    question = question.trim();
    if (!question || this.ctl) return;
    const sample = await this.sample;
    if (!sample) { return this.offline(question); }
    if (!this.chat) this.chat = { id: uid('q'), title: question.slice(0, 48), at: Date.now(), turns: [] };
    const chat = this.chat, ctl = new AbortController();
    this.ctl = ctl;
    $('askBox').value = ''; $('aiHello').hidden = true; this.grow();
    this.bubble('me', question);
    const answer = this.bubble('ai', ''); answer.classList.add('wait');
    const content = `${question}\n${this.context()}`;
    const past = chat.turns.slice(-8).map(({ role, content }) => ({ role, content }));
    const write = (text) => { answer.classList.toggle('wait', !text); answer.textContent = text; };
    try {
      const { text } = await sample([{ role: 'user', content: HELP_RULES() }, ...past, { role: 'user', content }],
        { cache: false, signal: ctl.signal, onText: ({ text }) => { write(splitAnswer(text).words); this.down(); } });
      const { words, steps } = splitAnswer(text);
      write(words || 'Here’s how. Tap the button to watch.');
      chat.turns.push({ role: 'user', content, shown: question }, { role: 'assistant', content: text, shown: answer.textContent, steps });
      chat.at = Date.now(); this.save();
      if (this.chat === chat) this.showMe(steps);
    } catch (e) {
      const why = { not_granted: 'You turned the AI off for this page. Allow it in the page’s permissions to ask questions.', rate_limited: 'Too many questions at once. Wait a minute and ask again.' };
      write(ctl.signal.aborted ? 'Stopped.' : why[e.code] || 'The answer didn’t come through. Check your connection and ask again.');
      if (this.chat === chat) $('askBox').value = question;
    }
    this.ctl = null; this.grow();
  }
};
