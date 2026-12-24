from common import *
M = ROOT/'media'
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        for device, tag in (('iPhone 15','15'),('iPhone SE (3rd gen)','se')):
            ctx, page = await new_context(b, None, device); E = page.evaluate
            await page.goto(URL); await ready(page)
            await E("UI.role='main'"); await page.set_input_files('#fileMedia', [str(M/'clip_a.mp4'), str(M/'clip_b.mov')])
            await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===2", timeout=60000)
            await seed_song(page)
            await E("window.__base=snapshot(); window.__reset=()=>{Pad.close(); liveEnd(); Object.assign(P, JSON.parse(__base)); hist.undo.length=0; UI.sel=null; UI.closePanel(); Marks.a=Marks.b=Marks.sel=null; Player.t=0; changed()}")
            V = "clipsOn(mainTrack().id)[0]"; A = "P.clips.find(c=>isSound(c))"
            # markers by button
            await E("Player.seek(1.0)"); await page.tap('#toolbar >> text=Markers')
            await page.tap('.trio >> text=On video'); await page.wait_for_timeout(200)
            await E("Player.seek(0.5)"); await page.tap('.trio >> text=On sound'); await page.wait_for_timeout(200)
            r = await E(f"[marksOf({V}).map(x=>x.t), marksOf({A}).map(x=>x.t), P.clips.length, document.querySelectorAll('.cmk').length]")
            check(f'{tag}: marker on video and on sound at the white line', abs(r[0][0]-1)<.01 and abs(r[1][0]-.5)<.01 and r[3]==2, r)
            n = r[2]
            await page.screenshot(path=str(ROOT/f'out/marks_{tag}.png'))
            # sync by sliding the sound
            await page.tap('#sheetBody >> text=Move sound'); await page.tap('#sheetBody >> text="Line up" >> nth=1'); await page.wait_for_timeout(300)
            r = await E(f"[marksOf({V})[0].t, marksOf({A})[0].t, {A}.start, P.clips.length, document.querySelectorAll('.cmk.hit').length]")
            check(f'{tag}: slide the sound lines them up without cutting', abs(r[0]-r[1])<.002 and r[3]==n and r[4]==2, r)
            await E("undo()"); check(f'{tag}: undo puts it back', abs(await E(f"marksOf({A})[0].t")-.5)<.01)
            # slide earlier than the start: head hidden, not cut
            await E("__reset()"); await E(f"Marks.add({V}, 0.3); Marks.add({A}, 1.3); UI.openPanel('marks')")
            await page.tap('#sheetBody >> text=Move sound'); await page.tap('#sheetBody >> text="Line up" >> nth=1'); await page.wait_for_timeout(300)
            r = await E(f"[marksOf({V})[0].t, marksOf({A})[0].t, {A}.start, {A}.srcIn, P.clips.length]")
            check(f'{tag}: sliding before the start hides the head', abs(r[0]-r[1])<.002 and r[2]==0 and abs(r[3]-1)<.01 and r[4]==n, r)
            # slide video
            await E("__reset()"); await E(f"Marks.add({V}, 0.5); Marks.add({A}, 6.2); UI.openPanel('marks')")
            await page.tap('#sheetBody >> text=Move video'); await page.tap('#sheetBody >> text="Line up" >> nth=1'); await page.wait_for_timeout(300)
            r = await E(f"(()=>{{const v=P.clips.find(c=>c.marks&&!isSound(c)); return [marksOf(v)[0].t, marksOf({A})[0].t, v.dur, P.ripple, P.clips.length]}})()")
            check(f'{tag}: slide the video', abs(r[0]-r[1])<.002 and not r[3] and r[4]==n, r)
            # slip
            await E("__reset()"); await E(f"const v={V}; v.dur=1.5; v.srcIn=0.5; packMain(); Marks.add(v, v.start+0.9); Marks.add({A}, 0.4); UI.openPanel('marks')")
            await page.tap('#sheetBody .chips >> text=Slip'); await page.tap('#sheetBody >> text="Line up" >> nth=1'); await page.wait_for_timeout(300)
            r = await E(f"[marksOf({V})[0].t, {V}.start, {V}.dur, {V}.srcIn]")
            check(f'{tag}: slip shows the marked moment at the sound marker', abs(r[0]-.4)<.002 and r[1]==0 and r[2]==1.5 and abs(r[3]-1.0)<.01, r)
            # bend speed
            await E("__reset()"); await E(f"Marks.add({V}, 1.0); Marks.add({A}, 0.8); UI.openPanel('marks')")
            await page.tap('#sheetBody .chips >> text=Speed'); await page.tap('#sheetBody >> text="Line up" >> nth=1'); await page.wait_for_timeout(300)
            r = await E(f"[marksOf({V})[0].t, {V}.dur, speedAt({V},0.4), sourceFits({V}), P.clips.length]")
            check(f'{tag}: bending speed lands the marker exactly, same length', abs(r[0]-.8)<.003 and abs(r[1]-await E("JSON.parse(__base).clips[0].dur"))<1e-6 and abs(r[2]-1.25)<.01 and r[3] and r[4]==n, r)
            # line up all
            await E("__reset()"); await E(f"const v={V}; Marks.add(v,0.6); Marks.add(v,1.4); Marks.add({A},0.45); Marks.add({A},1.7); UI.openPanel('marks')")
            await page.tap('#sheetBody >> text=Line up all'); await page.wait_for_timeout(300)
            r = await E(f"marksOf({V}).map(x=>x.t)")
            check(f'{tag}: line up every marker in order', abs(r[0]-.45)<.003 and abs(r[1]-1.7)<.003, r)
            # nudge and type
            await E("__reset()"); await E(f"Marks.add({V}, 1.0); UI.openPanel('marks')")
            await page.tap('.stepper >> text=+1 fr'); await page.wait_for_timeout(200)
            check(f'{tag}: nudge a marker one frame', abs(await E(f"marksOf({V})[0].t")-(1+1/30))<.002)
            await page.tap('#sheetBody .val[aria-label^="Marker time"]')
            for k in '1.5': await page.tap(f'.padkeys button >> text="{k}"')
            await page.tap('.pad >> button.primary'); await page.wait_for_timeout(200)
            check(f'{tag}: type a marker time', abs(await E(f"marksOf({V})[0].t")-1.5)<.002)
            await page.tap('#sheetClose')
            # drag a flag
            await E("__reset()"); await E(f"Marks.add({V}, 1.0); Player.seek(1.0); UI.selId=0")
            await page.wait_for_timeout(300)
            box = await page.locator('.cmk').bounding_box(); x=box['x']+box['width']/2; y=box['y']+box['height']-6
            await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x+30,y,steps=6); await page.mouse.up()
            r = await E(f"[marksOf({V})[0].t, hist.undo.length]")
            check(f'{tag}: drag a flag on the timeline', abs(r[0]-1.5)<.05 and r[1]==2, r)
            # markers survive split and speed change
            await E("__reset()"); await E(f"const v={V}; Marks.add(v,1.5); splitClip(v,0.8); changed()")
            r = await E("clipsOn(mainTrack().id).map(c=>marksOf(c).map(x=>x.t))")
            check(f'{tag}: a split keeps the marker on its frame', r[0]==[] and abs(r[1][0]-1.5)<.002, r)
            # beats
            await E("__reset()"); await E("Player.seek(1)"); await page.tap('#toolbar >> text=Markers'); await page.tap('#sheetBody >> text=Mark every beat'); await page.wait_for_function("document.getElementById('busy').hidden", timeout=60000)
            check(f'{tag}: beat markers on the sound', await E(f"marksOf({A}).length")>8, await E(f"marksOf({A}).length"))
            await page.screenshot(path=str(ROOT/f'out/beats_{tag}.png'))
            # speed editor
            await E("__reset()"); await E(f"UI.select({V}.id); Player.seek(0.3)"); await page.tap('#toolbar >> text=Speed'); await page.wait_for_timeout(300)
            g = page.locator('canvas.speed'); await g.scroll_into_view_if_needed()
            before = await E(f"JSON.stringify([{V}.sp,{V}.dur])")
            await page.tap('.dotnav >> text=Dot ›')
            check(f'{tag}: looking at dots changes nothing', await E(f"JSON.stringify([{V}.sp,{V}.dur])")==before and await E("hist.undo.length")==0)
            await page.tap('#sheetBody >> text=Add dot at white line') if False else None
            await g.scroll_into_view_if_needed(); bx = await g.bounding_box()
            await page.touchscreen.tap(bx['x']+bx['width']*0.5, bx['y']+30); await page.wait_for_timeout(400)
            r = await E("[Speed.points(clipById(UI.sel)).length, hist.undo.length]")
            check(f'{tag}: tapping the line adds a dot', r==[3,1], r)
            await g.scroll_into_view_if_needed()
            await page.tap('.val[aria-label^="Speed at this dot"]')
            for k in '4': await page.tap(f'.padkeys button >> text="{k}"')
            await page.tap('.pad >> button.primary'); await page.wait_for_timeout(300)
            r = await E("(()=>{const c=clipById(UI.sel), p=Speed.points(c); return [p[1][1], c.dur, srcLen(c)]})()")
            check(f'{tag}: typed speed goes on the dot', r[0]==4 and abs(r[1]-3.2)<.05, r)
            await page.tap('#sheetBody .chips >> text=Jump')
            r = await E("(()=>{const c=clipById(UI.sel), p=Speed.points(c); return [p.map(x=>x[2]), speedAt(c,c.dur*(p[1][0]+p[2][0])/2), srcLen(c), sourceFits(c)]})()")
            check(f'{tag}: jump holds the speed until the next dot', r[0][1]=='hold' and abs(r[1]-4)<.01 and r[3], r)
            await page.tap('#sheetBody .chips >> text=Smooth')
            check(f'{tag}: smooth segment', await E("Speed.points(clipById(UI.sel))[1][2]")=='smooth')
            await page.tap('#sheetBody >> text=Zoom 4×'); await page.wait_for_timeout(300)
            check(f'{tag}: graph zooms and scrolls, panel stays put', await E("document.querySelector('.graphbox').scrollWidth>document.querySelector('.graphbox').clientWidth*3 && document.getElementById('sheetBody').scrollWidth<=document.getElementById('sheetBody').clientWidth"))
            await E("document.querySelector('.graphbox').scrollIntoView()"); await page.wait_for_timeout(300)
            await page.screenshot(path=str(ROOT/f'out/speed_{tag}.png'))
            await page.tap('#btnPlay'); await page.wait_for_timeout(1500)
            check(f'{tag}: plays a curved clip', await E("Player.t>0.2"), await E("Player.t"))
            await E("Player.pause()")
            # timing
            await E("__reset()"); await E(f"UI.select({A}.id)"); await page.tap('#toolbar >> text=Timing'); await page.wait_for_timeout(200)
            await page.locator('.stepper').first.locator('text=+1 fr').tap()
            check(f'{tag}: move a clip by one frame', abs(await E(f"{A}.start")-1/30)<.001)
            await page.locator('.stepper').nth(3).locator('text=+0.1s').tap()
            check(f'{tag}: slip by 0.1s', abs(await E(f"{A}.srcIn")-0.1)<.001, await E(f"{A}.srcIn"))
            await page.screenshot(path=str(ROOT/f'out/timing_{tag}.png'))
            # value pad on a slider
            await E("__reset()"); await E(f"UI.select({V}.id)"); await page.tap('#toolbar >> text=Motion'); await page.wait_for_timeout(200)
            await page.tap('.val[aria-label^="Scale"]')
            for k in '150': await page.tap(f'.padkeys button >> text="{k}"')
            await page.screenshot(path=str(ROOT/f'out/pad_{tag}.png'))
            await page.tap('.pad >> button.primary')
            r = await E(f"[{V}.scale, hist.undo.length]")
            check(f'{tag}: typed slider value, one undo step', r==[1.5,1], r)
            await page.tap('.val[aria-label^="Scale"]'); await page.tap('.pad >> text=Reset'); await page.tap('.pad >> button.primary')
            check(f'{tag}: reset', await E(f"{V}.scale")==1)
            check(f'{tag}: no sideways overflow', await E("document.documentElement.scrollWidth<=innerWidth"))
            check(f'{tag}: no page errors', not page.errors, page.errors[:3]); await ctx.close()
        await b.close()
    summary()
async def seed_song(page):
    await page.evaluate("""async () => { const x = new Float32Array(SR*16); for (let i=0;i<x.length;i++) { const u=(i/SR)%0.5; x[i]=Math.sin(2*Math.PI*(u<0.1?90:220)*u)*Math.exp(-u*12)*0.9; }
      UI.role='music'; await importFiles([new File([wavBlob([x,x])],'song.wav',{type:'audio/wav'})],'music'); }""")
    await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===3", timeout=60000)
asyncio.run(main())
