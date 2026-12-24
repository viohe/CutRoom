/* ---------- Ask AI: questions about Cutroom, answered by Claude ----------
   GUIDE is the only thing the assistant knows about the app: keep it in step with the screens. */
const GUIDE = `
HOME SCREEN (the back arrow at the top left of the editor, label Home)
New video (pick videos or photos), Montage, "Carry on" with recent projects, and Tools: Auto montage, Cut to beat, Slow motion, Filters, Effects, Text, Extract audio, Add music, Voiceover. Tabs at the bottom: Edit, Projects (open or delete), Ask AI. Filters, effects, transitions, animations and title styles are shown as moving previews made from your own footage.

SCREEN LAYOUT
- Top bar: project name button (opens the Project screen), Undo, Redo, Export, and the ? button (this helper).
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
- Effects: every effect is a moving preview. Tabs: ${FX_CATS.map((k) => `${k} (${Object.values(FX).filter((d) => !d.hidden && d.cat === k).map((d) => d.name).join(', ')})`).join('; ')}. Added effects have sliders, On/Off, order arrows, Remove, some have "Pulse on beats", and "Copy these effects to every main clip".
- Color, with tabs Filters, Adjust, Curves, Wheels, Mixer, Scopes. Filters: moving previews in groups ${LOOK_CATS.join(', ')} (${LOOKS.join(', ')}), a Strength slider, Import a .cube LUT. Adjust: ${FX.adjust.params.map((p) => p[1]).join(', ')}, plus Sharpen, Auto fix, Vignette, Film grain. Curves: touch the line to add a point and drag it; All, Red, Green, Blue; Delete point, Reset this curve, S-curve, Matte fade. Wheels: drag Shadows, Midtones, Highlights or Everything toward a color, the slider under each is brightness, double-tap a wheel to center it. Mixer: pick a color swatch and change only its Hue, Saturation and Brightness. Scopes: Waveform, RGB parade, Histogram, Vectorscope. Under every tab: "Copy grade to all clips", "Reset all color", "Hold to see the original".
- Speed: a Speed slider from 0.1x to 16x, preset speeds, "Keep clip length (stays on the beat)", ready-made ramps (Velocity, Hit, Speed up, Slow down, Bullet time, Flash in) and a Speed graph. On the graph: tap the line to add a dot, drag a dot up or down for speed and sideways for timing, "‹ Dot" and "Dot ›" step through dots, tap the Speed or At boxes to type exact values, "Then" sets how it moves to the next dot (Straight, Smooth, Jump), Zoom 2x/4x for fine work, "All dots smooth", "Flatten", "Delete dot". Markers and beats show as lines on the graph.
- Markers ("Markers" in the bottom bar, with or without a clip selected; the flag button above the timeline also adds one, on the selected clip if there is one, otherwise on the timeline): "+ Video", "+ Sound", "+ Timeline" add a marker at the white line; markers belong to their clip and stay on the same frame when it is trimmed, split, moved or sped up. Drag a flag on the timeline to move it, or use "Move it" (by frame or 0.1s, or type a time). With a video marker and a sound marker, line them up without cutting: "Slide the sound", "Slide the video", "Slip the footage", "Bend the speed", or "Line up all markers in order". Flags turn green when on the same frame. Dragging a clip also snaps its markers to other markers. "Mark every beat of the sound" adds beat markers.
- Timing (clip selected, "Timing"): move the clip, trim its start or end, set its length and slip its footage by one frame, 0.1s or a typed number.
- Every slider's number can be tapped to type an exact value, step it, or Reset it.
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
Name, shape (9:16, 16:9, 1:1, 4:5), frame rate 30 or 60, Magnetic main track (main clips close gaps by themselves), New project, the list of earlier projects with Open and Delete, "No sound?" test beeps, and "Copy a problem report" to send if something is broken.

SAVING
Work saves by itself on this phone. Reopening Cutroom returns to the project that was open. A first visit starts empty. iOS can clear browser storage, so export anything important. If a yellow or red notice says a file is missing, tap Add and pick the same file again to reconnect it.

EXPORT
Export button, choose 720p, 1080p or 4K, 30 or 60 fps, Standard or High, then "Export video". Keep the screen on until it finishes, then "Save video". If it lands in the Files app, open it there, tap Share, then Save Video to put it in Photos.

NO SOUND
Turn the volume up, check the ring/silent switch, pause and press play again, close and reopen the page. On the Project screen, "No sound?" has Beep A and Beep B; which one is heard helps find the cause.

NOT IN CUTROOM (say so plainly, never invent a feature)
120 fps or higher export, upscaling or AI enhancement, motion tracking, automatic captions, background removal without a green screen, pen-tool masks, 3D, multi-camera editing, stickers library, cloud sync between devices.
`;

const DEMO_RULES = `
When the question is about doing something in Cutroom, you can also demonstrate it: the app dims the screen, spotlights each control and works it while the person watches. After your short written answer, add a line containing only DEMO: and then a JSON array of steps, nothing after it. Each step is {"do":..., "say":"one short caption"} plus:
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
Leave DEMO out when the question is not about doing something in the app, or when Cutroom cannot do it. If the person asks for a specific value or effect, use it.`;

const HELP_RULES = () => `You are the help assistant inside Cutroom, a video editor for iPhone. Answer questions about how to use Cutroom using only the guide below. Give short, plain steps with the exact button names, in plain text without markdown. If something is not in the guide, say Cutroom can't do that yet and suggest the closest thing it can do. If the question has nothing to do with editing video, say you can only help with Cutroom.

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
  sample: null, turns: [], ctl: null,
  init() { if (window.claude && window.claude.use) this.sample = window.claude.use('sample').catch(() => null); },
  /* what is on screen right now, so "how do I fade this" can be answered */
  context() {
    const c = clipById(UI.sel), a = c && assetOf(c);
    const kind = !c ? 'nothing' : c.type === 'text' ? 'a title' : c.type === 'adjust' ? 'an adjustment layer' : a ? `a ${a.kind} clip` : 'a clip';
    const count = (f) => P.clips.filter(f).length, of = (k) => count((x) => assetOf(x) && assetOf(x).kind === k && trackOf(x).kind === 'video');
    return `(Right now: the timeline has ${of('video')} video clips, ${of('image')} photos, ${count((x) => trackOf(x).kind === 'audio')} sound clips and ${count((x) => x.type === 'text')} titles; ${P.markers.length} markers; ${kind} selected.)`;
  },
  open() {
    Modals.open('Ask about Cutroom', (b) => {
      const log = h('div', { class: 'chat', 'aria-live': 'polite' });
      const box = h('textarea', { rows: 2, id: 'askBox', placeholder: 'How do I…', 'aria-label': 'Your question' });
      const bubble = (role, text) => { const el = h('div', { class: 'msg ' + role }, text); log.append(el); el.scrollIntoView({ block: 'nearest' }); return el; };
      const showMe = (steps) => { if (steps && steps.length) { const b2 = btn('Show me and do it', () => Tutor.start(steps), 'primary showme'); log.append(b2); b2.scrollIntoView({ block: 'nearest' }); } };
      for (const t of this.turns) { bubble(t.role === 'user' ? 'me' : 'ai', t.shown); showMe(t.steps); }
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
            { cache: false, signal: this.ctl.signal, onText: ({ text }) => { answer.textContent = splitAnswer(text).words || 'Thinking…'; answer.scrollIntoView({ block: 'nearest' }); } });
          const { words, steps } = splitAnswer(text);
          answer.textContent = words || 'Here’s how. Tap the button to watch.';
          this.turns.push({ role: 'user', content, shown: question }, { role: 'assistant', content: text, shown: answer.textContent, steps });
          showMe(steps);
        } catch (e) {
          const why = { not_granted: 'You turned the AI helper off for this page. Allow it in the page’s permissions to ask questions.', rate_limited: 'Too many questions at once. Wait a minute and ask again.' };
          answer.textContent = why[e.code] || 'The answer didn’t come through. Check your connection and ask again.';
          box.value = question;
        }
        this.ctl = null; send.disabled = false;
      };
      ideas.hidden = this.turns.length > 0;
      b.append(note('Ask how to do anything. Claude answers, and can show you by doing it on your screen. This uses your Claude usage.'), ideas, log, h('div', { class: 'askrow' }, box, send));
    });
  }
};
