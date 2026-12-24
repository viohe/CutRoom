import json
from common import *
M = ROOT/'media'
STEPS = [{"do":"select","clip":"video","say":"Start by tapping your video clip."},{"do":"tool","label":"Volume","say":"Open Volume."},{"do":"tap","label":"Separate the sound","say":"This moves the sound to its own track."},{"do":"tool","label":"Audio FX","say":"Open Audio FX."},{"do":"tap","label":"Echo","say":"Tap Echo to add it."},{"do":"slider","label":"Echo","value":0.7,"say":"This sets how strong it is."},{"do":"you","label":"Done","say":"tap Done to close the panel."}]
FAKE = """window.claude = { use: async (n) => n !== 'sample' ? null : async (turns, opts) => { const text='Separate the sound, then add Echo.\\nDEMO:\\n'+JSON.stringify(%s); opts.onText({text}); return {text}; } };""" % json.dumps(STEPS)
STATE = "({a:P.clips.filter(c=>trackOf(c).kind==='audio').map(c=>c.afx.map(f=>[f.type,f.amt])), muted:P.clips.filter(c=>c.muted).length})"
async def run(page, steps, tapyou=True, shot=None):
    await page.evaluate("(s)=>{ Tutor.start(Tutor.parse(s)) }", steps)
    return await finish(page, shot)
async def finish(page, shot=None):
    seen = []
    for i in range(400):
        txt = await page.evaluate("(document.querySelector('.ttext')||{}).textContent||''")
        cnt = await page.evaluate("(document.querySelector('.tcount')||{}).textContent||''")
        if txt and (not seen or seen[-1] != txt):
            seen.append(txt)
            if shot: await page.wait_for_timeout(350); await page.screenshot(path=str(ROOT/f'out/{shot}{len(seen)}.png'))
        if cnt in ('Done', 'Stopped here'): return cnt, seen
        if txt.startswith('Your turn'):
            r = await page.evaluate("(()=>{const r=document.querySelector('.thole').getBoundingClientRect(); return [r.x+r.width/2,r.y+r.height/2]})()")
            await page.wait_for_timeout(300); await page.touchscreen.tap(*r)
        await page.wait_for_timeout(200)
    return 'timeout', seen
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        for device in ['iPhone SE (3rd gen)', 'iPhone 15']:
            ctx, page = await new_context(b, FAKE, device); E = page.evaluate
            await page.goto(URL); await ready(page)
            # nothing to work on yet: says so and shows where to add
            cnt, seen = await run(page, STEPS)
            check(f'{device}: with no video it shows where to add one', cnt=='Stopped here' and 'Add that first' in seen[-1], seen)
            await page.tap('#tutor button >> text=OK')
            await E("UI.role='main'"); await page.set_input_files('#fileMedia', str(M/'clip_a.mp4'))
            await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===1", timeout=60000)
            before = await E(STATE)
            await page.tap('#btnHelp'); await page.fill('#askBox', 'how do I extract the audio and add echo'); await page.tap('#aiSend'); await page.wait_for_timeout(400)
            check(f'{device}: answer shows words only, plus a Show me button', 'DEMO' not in await page.inner_text('.chat') and await page.is_visible('.showme'))
            await page.tap('.showme')
            cnt, seen = await finish(page, shot='demo' if device=='iPhone 15' else 'se')
            after = await E(STATE)
            check(f'{device}: the demo does the whole job', cnt=='Done' and after['muted']==1 and after['a']==[[['echo',0.7]]], (cnt, after, seen))
            await page.tap('#tutor button >> text=Undo it'); await page.wait_for_timeout(300)
            check(f'{device}: Undo it puts everything back', await E(STATE)==before and await E("!document.getElementById('tutor')"), await E(STATE))
            # Stop part way, and touches outside the light are blocked
            await E("(s)=>{ Tutor.start(Tutor.parse(s)) }", STEPS); await page.wait_for_timeout(700)
            n = await E("P.clips.length"); top = await E("document.elementFromPoint(20,20).className")
            await page.tap('#tutor button >> text=Stop'); await page.wait_for_timeout(2500)
            check(f'{device}: blocked outside the light, Stop ends it', top=='tshade' and await E("!document.getElementById('tutor') && P.clips.length")==n, top)
            # other kinds of step
            cnt, seen = await run(page, [{"do":"tool","label":"Text"},{"do":"type","text":"Hello there"},{"do":"tool","label":"Animate"},{"do":"tap","label":"Typewriter"},{"do":"select","clip":"video"},{"do":"tool","label":"Effects"},{"do":"tap","label":"VHS tape"},{"do":"tool","label":"Speed"},{"do":"slider","label":"Speed","value":2},{"do":"deselect"},{"do":"tap","label":"Export"},{"do":"point","label":"Export video"}])
            r = await E("({t:P.clips.filter(c=>c.type==='text').map(c=>[c.text.str,c.animIn]), v:P.clips.filter(c=>c.type==='media'&&trackOf(c).kind==='video').map(c=>[c.fx.map(f=>f.type), +(srcLen(c)/c.dur).toFixed(1)]), m:!document.getElementById('modal').hidden})")
            check(f'{device}: text, animation, effects, speed, export screen', cnt=='Done' and r['t']==[['Hello there','typewriter']] and r['v']==[[['vhs'],2]] and r['m'], (cnt, r, seen))
            await page.tap('#tutor button >> text=Keep it')
            check(f'{device}: no page errors', not page.errors, page.errors[:3]); await ctx.close()
        await b.close()
    summary()
if __name__=="__main__": asyncio.run(main())
