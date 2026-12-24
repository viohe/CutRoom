/* ---------- Ask AI: questions about Cutroom, answered by Claude ----------
   GUIDE is the only thing the assistant knows about the app: keep it in step with the screens. */
const GUIDE = `
SCREEN LAYOUT
- Top bar: project name button (opens the Project screen), Undo, Redo, shape button such as 9:16, Export, and the ? button (this helper).
- Middle: the video preview. Tap it to play or pause. With a clip selected, drag it to move the picture, pinch to resize or rotate.
- Transport row: go to start, play/pause, time, flag button (adds or removes a marker at the white line; works while playing), minus and plus to zoom the timeline.
- Timeline: swipe sideways to scrub, pinch to zoom, tap a clip to select it, drag the yellow handles to trim, hold a clip then drag to move it (also to another layer). Tracks: V1 is the main video track, V2 and V3 sit on top, A1 and A2 are sound. Tap a track's label to hide or mute it. The + button between two clips adds a transition. Clips snap to markers, the white line and each other.
- Bottom toolbar: swipe it sideways to see every tool.

BOTTOM TOOLBAR WITH NOTHING SELECTED
Add (videos or photos, or as overlay), Music (pick an MP3, M4A or a video for its sound; Apple Music songs are locked), Sounds (built-in sound effects, added at the white line), Text, Overlay (picture in picture), Effects (adds an adjustment layer), Color (adjustment layer), Montage, Beats, Voice (record a voiceover), Split (splits the clip under the white line).

BOTTOM TOOLBAR WITH A CLIP SELECTED
Back, Split, then by clip type:
- Video: Effects, Color, Speed, Motion, Animate, Transition, Volume, Audio FX, Reverse, Freeze (freeze frame at the white line), To overlay / To main, Copy (duplicates), Delete.
- Photo: the same without speed, volume, audio FX, reverse and freeze.
- Audio: Volume, Audio FX, Speed, Beats, Copy, Delete.
- Text: Edit text, Animate, Motion, Effects, Copy, Delete. Tapping a selected title again also opens Edit text.
- Adjustment layer: Effects, Color, Strength.

PANELS
- Effects, tabs Color / Stylize / Motion / Key & mask: ${Object.values(FX).filter((d) => !d.hidden).map((d) => d.name).join(', ')}. Added effects have sliders, On/Off, order arrows, Remove, some have "Pulse on beats", and "Copy these effects to every main clip".
- Color: looks (${LOOKS.join(', ')}) with strength, Import a .cube LUT, sliders Exposure, Contrast, Saturation, Warmth, Tint, Highlights, Shadows, Vibrance, and Reset color.
- Speed: a Speed slider from 0.1x to 8x, preset speeds, speed ramps (Velocity, Hit, Speed up, Slow down, Bullet time, Flash in), "Keep clip length (stays on the beat)", and a speed graph whose dots you drag up for fast and down for slow.
- Motion: Left/right, Up/down, Scale, Rotate, Opacity, Fill frame / Fit whole, Mirror, Reset, Blend mode.
- Keyframes: every slider with a diamond can be animated. Move the white line, tap the diamond, move the line, change the value. The arrows jump between keyframes. At a keyframe, "Keyframe easing" offers Linear, Ease in, Ease out, Smooth, Hold and a draggable curve.
- Animate: how a clip appears and leaves (${Object.values(ANIMS).join(', ')}); titles also have ${Object.values(TEXT_ANIMS).join(', ')}.
- Transition: ${Object.values(TRANSITIONS).join(', ')}; length slider, "Use on every cut", "Remove all transitions".
- Volume: volume (keyframable), Fade in, Fade out, Left/right, Mute, "Lower under voices" (turns music down when someone talks), "Separate the sound" (video clips).
- Audio FX: ${Object.values(AFX).map((a) => a[0]).join(', ')}, each with an amount slider, plus voice pitch.
- Text: styles (${Object.values(TEXT_PRESETS).map((a) => a[0]).join(', ')}), font, size, outline, spacing, shadow, glow, colors, alignment, box, all caps.
- Beats: "Find the beats in my song" adds markers; cut the main track every beat, every 2 or every 4 (optionally with zoom jumps); "Snap my cuts to beats"; "Clear markers". Markers you add with the flag are kept when beats are found again.
- Montage: choose clips and a song, a style (Hype, Velocity, Clean cuts, Cinematic, Retro), cut speed, length and which moments, then "Build my montage". It replaces the timeline; Undo brings it back.

LINING MUSIC UP WITH VIDEO
Play the song and tap the flag on each moment that matters, or use Beats > Find the beats. Then drag clips, trim handles or titles near a marker and they snap to it, or use "Snap my cuts to beats".

PROJECT SCREEN (tap the project name)
Name, shape (9:16, 16:9, 1:1, 4:5), frame rate 30 or 60, Magnetic main track (main clips close gaps by themselves), New project, the list of earlier projects with Open and Delete, and "No sound?" test beeps.

SAVING
Work saves by itself on this phone. Reopening Cutroom returns to the project that was open. A first visit starts empty. iOS can clear browser storage, so export anything important. If a yellow or red notice says a file is missing, tap Add and pick the same file again to reconnect it.

EXPORT
Export button, choose 720p, 1080p or 4K, 30 or 60 fps, Standard or High, then "Export video". Keep the screen on until it finishes, then "Save video". If it lands in the Files app, open it there, tap Share, then Save Video to put it in Photos.

NO SOUND
Turn the volume up, check the ring/silent switch, pause and press play again, close and reopen the page. On the Project screen, "No sound?" has Beep A and Beep B; which one is heard helps find the cause.

NOT IN CUTROOM (say so plainly, never invent a feature)
120 fps or higher export, upscaling or AI enhancement, motion tracking, automatic captions, background removal without a green screen, pen-tool masks, 3D, multi-camera editing, stickers library, cloud sync between devices.
`;

const HELP_RULES = () => `You are the help assistant inside Cutroom, a video editor for iPhone. Answer questions about how to use Cutroom using only the guide below. Give short, plain steps with the exact button names, in plain text without markdown. If something is not in the guide, say Cutroom can't do that yet and suggest the closest thing it can do. If the question has nothing to do with editing video, say you can only help with Cutroom.

<guide>${GUIDE}</guide>`;

const Help = {
  sample: null, turns: [], ctl: null,
  init() { if (window.claude && window.claude.use) this.sample = window.claude.use('sample').catch(() => null); },
  /* what is on screen right now, so "how do I fade this" can be answered */
  context() {
    const c = clipById(UI.sel), a = c && assetOf(c);
    const kind = !c ? 'nothing' : c.type === 'text' ? 'a title' : c.type === 'adjust' ? 'an adjustment layer' : a ? `a ${a.kind} clip` : 'a clip';
    return `(Right now: ${P.clips.length} items on the timeline, ${kind} selected.)`;
  },
  open() {
    Modals.open('Ask about Cutroom', (b) => {
      const log = h('div', { class: 'chat', 'aria-live': 'polite' });
      const box = h('textarea', { rows: 2, id: 'askBox', placeholder: 'How do I…', 'aria-label': 'Your question' });
      const bubble = (role, text) => { const el = h('div', { class: 'msg ' + role }, text); log.append(el); el.scrollIntoView({ block: 'nearest' }); return el; };
      for (const t of this.turns) bubble(t.role === 'user' ? 'me' : 'ai', t.shown);
      const send = btn('Ask', () => ask(box.value), 'primary');
      const ideas = h('div', { class: 'line' }, ['How do I cut to the beat?', 'How do I slow down part of a clip?', 'How do I add text that animates?', 'How do I save to Photos?'].map((q) => btn(q, () => ask(q))));
      const ask = async (question) => {
        question = question.trim();
        if (!question || this.ctl) return;
        const sample = await this.sample;
        if (!sample) return bubble('ai', 'The AI helper isn’t available in this view. Open your Cutroom link while signed in to Claude.');
        box.value = ''; ideas.hidden = true; send.disabled = true;
        bubble('me', question);
        const answer = bubble('ai', 'Thinking…');
        const content = `${question}\n${this.context()}`;
        const past = this.turns.slice(-8).map(({ role, content }) => ({ role, content }));
        this.ctl = new AbortController();
        try {
          const { text } = await sample([{ role: 'user', content: HELP_RULES() }, ...past, { role: 'user', content }],
            { cache: false, signal: this.ctl.signal, onText: ({ text }) => { answer.textContent = text; answer.scrollIntoView({ block: 'nearest' }); } });
          answer.textContent = text;
          this.turns.push({ role: 'user', content, shown: question }, { role: 'assistant', content: text, shown: text });
        } catch (e) {
          const why = { not_granted: 'You turned the AI helper off for this page. Allow it in the page’s permissions to ask questions.', rate_limited: 'Too many questions at once. Wait a minute and ask again.' };
          answer.textContent = why[e.code] || 'The answer didn’t come through. Check your connection and ask again.';
          box.value = question;
        }
        this.ctl = null; send.disabled = false;
      };
      ideas.hidden = this.turns.length > 0;
      b.append(note('Ask how to do anything or where to find it. Answers come from Claude and use your Claude usage.'), ideas, log, h('div', { class: 'askrow' }, box, send));
    });
  }
};
