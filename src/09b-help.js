/* ---------- Ask AI: questions about CutRoom, answered by Claude ----------
   GUIDE is the only thing the assistant knows about the app: keep it in step with the screens. */
const TPL_NAMES = () => 'Velocity edit, Cinematic travel, Hype reel, Home video, Dream, Black and white, YouTube opener, Photo memories';
/* the community is only on the website; the copy inside Claude is the editor by itself */
const GUIDE_TABS = window.CR_SITE ? 'Edit, Templates, Feed (videos people posted), AI (this assistant; the menu button at its top left lists earlier chats), Inbox (messages and activity), Me (your profile, with Settings behind the gear). "See all" beside Your projects opens the Library (Projects, Videos and photos, Sounds).'
  : 'Edit, Templates, AI (this assistant; the menu button at its top left lists earlier chats), Library (Projects, Videos and photos, Sounds), Me (account, storage used, No sound?, Report a problem, Log out, Delete account).';
const GUIDE_PEOPLE = window.CR_SITE ? `
THE COMMUNITY
- Feed tab: posted videos, one at a time. Swipe up for the next. "For you" is everyone, "Following" is people you follow. Tap to pause, double-tap to like. Buttons on the right: like, comments, repost, save, share, and three dots (Not interested, Report, Block). The plus posts a video and the magnifying glass finds people, words and #tags.
- Post a video: tap Export, then "Post to CutRoom". The plus on Feed and "Post a video" on Me also work, with the open project or a video from the phone. Slide to pick the cover, write a caption with #tags and @names, add collaborators, choose who can watch (Everyone, Followers, Only me) and whether comments are on, then tap Post. Posts are made in 720p and can be up to 6 minutes; for full quality use Export video.
- Change or delete a post: open it from your profile, tap the three dots, then "Edit caption and settings", "Collaborators" or "Delete video".
- Collaborators: people you made a video with. Add them while posting or later. They get asked and it shows on both profiles once they say yes. The Collaborators tab on a profile lists everyone that person has worked with.
- Your profile (Me tab): "Edit profile" changes picture, banner, name, username (every 14 days), bio and link. Tabs: Videos, Reposts, Collaborators, Liked and Saved (only you see those two).
- Follow and message: open someone's profile and tap Follow or Message. A first message to someone who doesn't follow you waits as a request until they accept or answer.
- Inbox tab: Messages and Activity (likes, comments, reposts, followers, unlocks). The pencil starts a new message. Hold a message to copy it or take it back; hold a chat to mute or delete it. The plus in a chat sends one of your videos.
- Levels go from 1 to 100. Points: 25 for a finished video, 60 for a post, 5 for a like you get, 10 for each person who comments, 15 for a repost, 12 for a follower, 40 for a video made together, 1 for every 10 views, 10 for each day you open CutRoom. Points never go down. The color of your username changes at levels 5, 10, 20, 30, 40, 50, 60, 70, 80, 90 and 100. Tap the level bar on Me to see it all.
- Titles and badges: unlocked by what you do, like finishing 100 videos for "Professional" or working on 10 videos with others for "Collaborator". Me tab, "Titles and badges": wear one title and up to five badges next to your username, and swap them any time.
- Settings (the gear on Me): Who can message you, Change password, Recovery code, Blocked people, Put CutRoom on your Home Screen, Community rules, Privacy, Log out, Delete account.
- Forgot your password: on the log in screen tap "Forgot your password?" and use the recovery code saved from Settings. Save one before you need it.
- Report or block: three dots on a video or a profile, or hold a comment or message.
` : `
THE COMMUNITY
Profiles, posting, followers and messages are on the website, viohe.github.io/CutRoom, not in this copy of CutRoom.
`;
const GUIDE = `
HOME SCREEN (the back arrow at the top left of the editor, label Home)
Big "New video" button (pick videos or photos), "Your projects", and Learn (short walkthroughs that work the real buttons; also under Me), and Tools: Auto sync, Speed, Filters, Effects, Text, Add music, Extract audio, Voiceover, Markers. Templates are finished styles filled with your own clips: ${TPL_NAMES()}. Tabs at the bottom: ${GUIDE_TABS}
Press and hold a project, or tap its three dots, to Open, Rename, Duplicate or Delete it. Filters, effects, transitions, animations and title styles are shown as moving previews made from your own footage.
${GUIDE_PEOPLE}
SCREEN LAYOUT
- Top bar: project name button (opens the Project screen), Undo, Redo, Export, and Ask AI (this assistant).
- Middle: the video preview. Tap it to play or pause; tap a title, shape or overlay to select it. A selected layer has a yellow box: drag it to move, pull a corner to resize, pull a side to stretch, use the round handle on top to turn it, or pinch with two fingers. It holds gently at the middle of the frame. With nothing selected, pinch the picture to look closer, and tap Fit to go back.
- Transport row: back one frame, play/pause, forward one frame, the time (tap it to type where to go), flag button (adds a marker at the white line, also while playing; when the white line is on a marker it turns yellow and a tap removes that marker and undoes what lining it up did to the clips), minus and plus to zoom the timeline.
- Timeline: swipe sideways to scrub, pinch to zoom, tap a clip to select it, drag the yellow handles to trim, hold a clip then drag to move it (also to another layer). Tracks: V1 is the main video track, higher V tracks sit on top, A tracks are sound. Tap a track's label to hide or mute it. The + button between two clips adds a transition. Clips snap to markers, the white line and each other.
- Bottom toolbar: swipe it sideways to see every tool.

BOTTOM TOOLBAR WITH NOTHING SELECTED
Add (videos or photos, or as overlay), Auto sync, Music (pick an MP3, M4A or a video for its sound; Apple Music songs are locked), Sounds (built-in sound effects, added at the white line), Text, Shapes, Overlay (picture in picture), Effects (adds an adjustment layer over everything below it), Color (adjustment layer), Camera (moves over all layers in 3D), Layers, Markers, Beats, Voice (record a voiceover), Split (splits the clip under the white line), Select (pick several clips), View (guides, looped playback, preview sharpness, save a frame as a photo).

BOTTOM TOOLBAR WITH A CLIP SELECTED
Back, Split, Delete, then by clip type:
- Video: Speed, Volume, Effects, Color, Motion, Animate, Masks, Transition, Graph, Layer, Audio FX, Markers, Timing, Reverse, Freeze (freeze frame at the white line), Align, Replace, To overlay / To main, Copy look, Paste look, Copy (duplicates).
- Photo: the same without speed, volume, audio FX, reverse and freeze.
- Audio: Volume, Audio FX, Speed, Beats, Graph, Markers, Timing, Replace, Copy look, Copy.
- Text: Edit text, Animate, Motion, Effects, Color, Masks, Graph, Layer, Align, Markers, Timing, Copy look, Copy. Tapping a selected title again also opens Edit text.
- Shape: Shape, then the same as text.
- Adjustment layer: Effects, Color, Strength, Graph, Layer.
- Camera and control layers: Motion, Graph, Layer.

PANELS
- Effects: every effect is a moving preview, with a search box on top. Tabs: Saved (your own presets, for every project); ${FX_CATS.map((k) => `${k} (${Object.values(FX).filter((d) => !d.hidden && d.cat === k).map((d) => d.name).join(', ')})`).join('; ')}. Tap an added effect's name to open its controls. The eye turns it on or off, the bin removes it, Earlier and Later change the order, Reset puts its numbers back, and some have "Pulse on beats". Effects with a place in the frame (Corner pin, Spotlight, Magnifying glass, Lightning) show dots on the picture to drag. "Save as a preset" keeps the stack for later; "Copy to every main clip" spreads it.
- Layer styles (Effects, Layer styles) give titles, shapes and cut-outs a drop shadow, long shadow, outline, glow, bevel, color or gradient fill.
- Color, with tabs Filters, Adjust, Curves, Wheels, Mixer, Scopes. Filters: moving previews in groups ${LOOK_CATS.join(', ')} (${LOOKS.join(', ')}), a Strength slider, Import a .cube LUT. Adjust: ${FX.adjust.params.map((p) => p[1]).join(', ')}, plus Sharpen, Auto fix, Vignette, Film grain. Curves: touch the line to add a point and drag it; All, Red, Green, Blue; Delete point, Reset this curve, S-curve, Matte fade. Wheels: drag Shadows, Midtones, Highlights or Everything toward a color, the slider under each is brightness, double-tap a wheel to center it. Mixer: pick a color swatch and change only its Hue, Saturation and Brightness. Scopes: Waveform, RGB parade, Histogram, Vectorscope. Under every tab: "Copy grade to all clips", "Reset all color", "Hold to see the original".
- Speed: a Speed slider from 0.1x to 16x, preset speeds, "Keep clip length (stays on the beat)", ready-made ramps (Velocity, Hit, Speed up, Slow down, Bullet time, Flash in), "Choppy movement" (24 down to 4 pictures a second, like stop motion) and a Speed graph. On the graph: tap the line to add a dot, drag a dot up or down for speed and sideways for timing, "‹ Dot" and "Dot ›" step through dots, tap the Speed or At boxes to type exact values, "Then" sets how it moves to the next dot (Straight, Smooth, Jump), Zoom 2x/4x for fine work, "All dots smooth", "Flatten", "Delete dot". Markers and beats show as lines on the graph.
- Markers ("Markers" in the bottom bar, with or without a clip selected): "On video", "On sound", "On timeline" put a marker at the white line, or remove the one it is on. Markers belong to their clip and stay on the same frame when it is trimmed, split, moved or sped up. Drag a flag on the timeline to move it, or use Move (by frame or 0.1s, or type a time). Under "Line up", choose which video and sound marker, then how: "Move sound", "Move video", "Slip" (shows a different part of the footage) or "Speed" (speeds up or slows down so the moment arrives on time), then tap "Line up", or "Line up all". Nothing is cut. Flags turn green when on the same frame. Removing a marker puts back what lining it up changed. "Mark every beat" adds beat markers to the sound; "Clear all markers".
- Timing (clip selected, "Timing"): move the clip, trim its start or end, set its length and slip its footage by one frame, 0.1s or a typed number.
- Every slider's number can be tapped to type an exact value, step it, or Reset it.
- Motion, with tabs Place, Stretch, 3D, Blur. Place: Left/right, Up/down, Scale, Rotate, Opacity, Fill frame / Fit whole, what fills the empty space past the sides (Leave empty, Mirror, Repeat), Mirror, Reset. Stretch: Width, Height, Lean, and the anchor (the point it turns and grows around; also the blue target on the picture). 3D: turn left/right and up/down, and Depth. Blur: motion blur for one layer or every layer.
- Camera (main tools): one camera moves over every layer below it. Left/right, Up/down, Zoom, Move in, Orbit, Tilt, Roll, and ready-made moves Push in, Pull out, Orbit, Pan, Handheld. Put layers at different depths (Motion, 3D, Depth) to see them slide past each other.
- Keyframes: every slider with a diamond can be animated. Move the white line, tap the diamond, move the line, change the value. The arrows jump between keyframes. At a keyframe, "Keyframe easing" offers Straight, Ease in, Ease out, Smooth, Jump, Overshoot, Snap, Linger and a draggable curve.
- Graph (clip selected, "Graph"): shows any property as a line. Pick the Property, drag a dot sideways to change when and up or down to change how much, or type both. Choose how it moves to the next key, Smooth them all, Flip in time, Copy keys, and after the last key Repeat, Back and forth or Keep going. "Wiggle" makes a value wander by itself.
- Animate, with tabs Coming in, Going out, All the time. Clips: ${Object.values(ANIMS).join(', ')}. Titles also have ${Object.values(TEXT_ANIMS).join(', ')}. All the time: ${[...Object.values(LOOP_ANIMS), ...Object.values(TEXT_LOOPS)].filter((x) => x !== 'None').join(', ')}, with Amount and Speed.
- Masks (clip selected, "Masks"): show only part of a layer. "Draw with a finger", "Pen: tap points", or Rectangle, Circle, Half, Band, Star, Heart. Several masks can Add, Cut away or Overlap only. Each has Feather, Expand, Opacity, position, size and turn, all with keyframes, plus "Flip inside out" and "Animate the outline". Drag a dot to reshape, tap the line to add a dot, drag inside to move it.
- Shapes (main tools): solid colors, gradients, boxes, circles, rings, lines, arrows, stars, hearts, bubbles and more, or draw your own. A selected shape has tabs Look (fill, gradient, line), Size, Line drawing ("Draw on" draws the line in, "Run around" sends it round), Copies (repeat it with offset, turn, size and fade), Change shape.
- Layers (main tools): every layer from top to bottom. Tap one to select it; the buttons hide it, show only it, or lock it. "Bring forward" and "Send back" change the order.
- Layer (clip selected): blend mode, opacity, "Show only inside another layer" (put a video inside a title or shape), "Follow another layer" (moves, turns and grows with its leader), hide, show only, lock, "Ignore the camera", its name and label color.
- Align (clip selected, or several picked with Select): left, center, right, top, middle, bottom; with three or more, space out evenly.
- Select (main tools): tap several clips, then Group, Align, Copy, Hide, Delete, Paste look, or hold one to drag them all. A group moves as one.
- Copy look and Paste look: take the effects, color, position, animation, masks, blend, sound or title style from one clip and put the parts you choose on others.
- Replace: puts different footage in a clip and keeps its place, length, effects and keyframes.
- View (main tools): start, end and one-frame steps, "Play in a loop", guides (Thirds, Grid, Center lines, Title safe area, and what TikTok, Reels and Shorts cover), preview sharpness, and "Save this frame as a photo".
- Transition: ${Object.values(TRANSITIONS).join(', ')}; length slider, "Use on every cut", "Remove all transitions".
- Volume: volume (keyframable), Fade in, Fade out, Left/right, Mute, "Lower under voices" (turns music down when someone talks), "Separate the sound" (video clips).
- Audio FX: ${Object.values(AFX).map((a) => a[0]).join(', ')}, each with an amount slider, plus voice pitch.
- Text: your words, then tabs Styles (${Object.values(TEXT_PRESETS).map((a) => a[0]).join(', ')}), Font (${Object.keys(FONTS).length} fonts, each shown in its own letters), Color (one color, gradient, hollow), Edges (two outlines, shadow with direction and softness, glow), Box (behind each line or one box, with strength, size and corners), Shape (size, letters apart, lines apart, bend, slant, alignment, all caps). Every number can be animated with its diamond.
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
Turn the volume up, check the ring/silent switch, pause and press play again, close and reopen the page. On the Me tab${window.CR_SITE ? ' (then the gear)' : ''}, "No sound?" has Beep A and Beep B; which one is heard helps find the cause.

NOT IN CUTROOM (say so plainly, never invent a feature)
120 fps or higher export, upscaling or AI enhancement, motion tracking, automatic captions, background removal without a green screen (masks can be drawn and animated by hand), multi-camera editing, 3D models, stickers library, cloud sync between devices.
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
  close() { if (this.ctl) this.ctl.abort(); this.closeDrawer(); $('ai').hidden = true; Home.resume(); },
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
      h('div', { class: 'dfoot' }, h('button', { class: 'primary', onclick: () => this.fresh() }, icon('chat'), 'New chat'), h('div', { class: 'avatar' }, ((Account.me && (Account.me.h || Account.me.email || '')[0]) || 'C').toUpperCase()))));
    $('ai').append(el);
  },
  /* without Claude (the public website), answers come from the guide itself */
  offline(question) {
    if (!this.chat) this.chat = { id: uid('q'), title: question.slice(0, 48), at: Date.now(), turns: [] };
    const skip = new Set('how do i can you the a an to my in on of is it and for with what where make add put use get this that one some work does did when who be are if or from me have can’t cant'.split(' '));
    const stem = (w) => w.toLowerCase().replace(/(ing|ed|s)$/, ''), words = [...new Set((question.match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !skip.has(w.toLowerCase())).map(stem))].filter((w) => w.length > 1);
    const parts = GUIDE.split('\n').filter((l) => l.length > 30 && !/^[A-Z ]+$/.test(l));
    /* a word that is in few lines says more than one that is everywhere */
    const rare = Object.fromEntries(words.map((w) => [w, Math.log(1 + parts.length / (1 + parts.filter((l) => l.toLowerCase().includes(w)).length))]));
    const score = (l) => { const low = l.toLowerCase(), name = low.split(/[:(]/)[0].slice(0, 44); return words.reduce((s, w) => s + rare[w] * ((name.includes(w) ? 9 : 0) + (low.includes(w) ? 2 : 0)), 0) / Math.pow(l.length, 0.12); };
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
