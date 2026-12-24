from common import *
M = ROOT/'media'
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await open_page(b); E = page.evaluate
        n = [0]
        async def shot(name): n[0] += 1; await page.wait_for_timeout(250); await page.screenshot(path=str(ROOT/f'out/ae_{n[0]:02d}_{name}.png'))
        await seed(page)
        stage = await E("(()=>{const r=$('stage').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()")
        scr = lambda q: (q[0] + stage[0], q[1] + stage[1])
        async def handles(): 
            nonlocal stage
            stage = await E("(()=>{const r=$('stage').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()")
            return await E("(()=>{const q=Over.handles(clipById(UI.sel)); const o={turn:q.turn, mid:q.mid, c0:q.c0}; for(const k in q.corner) o[k]=q.inside(q.corner[k]); for(const k in q.side) o[k]=q.inside(q.side[k]); return o})()")
        val = lambda k: E(f"valAt(clipById(UI.sel),'{k}',Over.lt(clipById(UI.sel)))")
        # ---- shapes and handles
        await E("Player.seek(1)"); await page.tap('#toolbar >> text=Shapes'); await page.wait_for_timeout(1200); await shot('shapes')
        await page.tap('#sheetBody .tile >> text=Star'); await page.wait_for_timeout(400)
        check('a shape lands and its panel opens', await E("clipById(UI.sel).type==='shape' && UI.panel==='shape'"))
        await shot('shape_panel'); await page.tap('#sheetClose'); await page.wait_for_timeout(300)
        await E("Player.seek(2)"); await page.wait_for_timeout(200); await shot('handles')
        q = await handles(); s0 = await val('scale'); a = scr(q['se']); m = scr(q['mid'])
        await finger(page, [a, (m[0] + (a[0]-m[0])*1.5, m[1] + (a[1]-m[1])*1.5)])
        s1 = await val('scale'); check('pulling a corner resizes', abs(s1/s0 - 1.5) < 0.12, [s0, s1])
        q = await handles(); a = scr(q['turn']); m = scr(q['mid']); r = ((a[0]-m[0])**2 + (a[1]-m[1])**2) ** .5
        import math
        await finger(page, [a, (m[0] + r*math.sin(math.radians(20)), m[1] - r*math.cos(math.radians(20))), (m[0] + r*math.sin(math.radians(40)), m[1] - r*math.cos(math.radians(40)))])
        check('the round handle turns it', abs(await val('rot') - 40) < 4, await val('rot'))
        await E("undo()"); check('and is one undo step', abs(await val('rot')) < 0.01 and abs(await val('scale') - s1) < 1e-6)
        q = await handles(); a = scr(q['e']); m = scr(q['mid'])
        await finger(page, [a, (m[0] + (a[0]-m[0])*1.4, a[1])]); check('a side handle stretches one way', abs(await val('sx') - 1.4) < 0.12 and await val('sy') == 1, await val('sx'))
        q = await handles(); a = scr(q['c0']); await finger(page, [a, (a[0]+60, a[1]-40)])
        check('dragging moves it', await val('x') > 0.1 and await val('y') < -0.05, [await val('x'), await val('y')])
        # ---- keyframes by moving, motion path, graph
        await page.tap('#toolbar >> text=Graph'); await page.wait_for_timeout(200)
        await page.select_option('select[aria-label=Property]', 'x'); await page.tap('text=Add a keyframe here'); await page.wait_for_timeout(150)
        await E("Player.seek(clipById(UI.sel).start+3)"); q = await handles(); a = scr(q['c0']); await finger(page, [a, (a[0]-120, a[1])]); await page.wait_for_timeout(200)
        check('moving a keyed layer later adds a keyframe', await E("clipById(UI.sel).kf.x.length") == 2)
        await shot('graph')
        box = await page.locator('canvas.graph.keys').bounding_box()
        pos = await E("(()=>{const c=clipById(UI.sel),k=c.kf.x; return k.map(f=>f.t/c.dur)})()")
        X = lambda f: box['x'] + 14 + f*(box['width']-28)
        ys = await E("(()=>{const c=clipById(UI.sel),k=c.kf.x,v=[];for(let i=0;i<=80;i++)v.push(valAt(c,'x',i/80*c.dur)); let a=Math.min(...v),z=Math.max(...v); const pad=Math.max((z-a)*0.18,6*0.004); a-=pad; z+=pad; return k.map(f=>1-(f.v-a)/(z-a))})()")
        Y = lambda f: box['y'] + 18 + f*(box['height']-40)
        before = await E("clipById(UI.sel).kf.x.map(f=>[f.t,f.v])")
        await finger(page, [(X(pos[1]), Y(ys[1])), (X(pos[1])-60, Y(ys[1])+2)])
        after = await E("clipById(UI.sel).kf.x.map(f=>[f.t,f.v])")
        check('dragging a dot sideways changes only its time', after[1][0] < before[1][0]-0.3 and abs(after[1][1]-before[1][1]) < 1e-6, [before, after])
        await page.tap('.chips >> text=Overshoot'); check('the move between keys is chosen here too', await E("clipById(UI.sel).kf.x.some(f=>f.e==='over')"))
        await page.tap('.chips >> text="Back and forth"'); check('keys can repeat', await E("clipById(UI.sel).loop.x==='pingpong'"))
        sl = page.locator('input[aria-label="Amount"]'); await sl.evaluate("(el)=>{ el.value=el.max/2; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); }")
        check('and wiggle', await E("clipById(UI.sel).wig.x.a > 0")); await shot('graph2')
        await page.tap('#sheetClose')
        # ---- layers
        await page.tap('#toolbar >> text=Back'); await page.tap('#toolbar >> text=Layers'); await page.wait_for_timeout(200); await shot('layers')
        rows = await E("[...document.querySelectorAll('.layer b')].map(x=>x.textContent)")
        check('layers are listed top first', rows[0].startswith('Star') and rows[-1] == 'song', rows)
        await page.locator('.layer >> nth=0 >> button[aria-label^=Hide]').tap(); check('hide', await E("P.clips.find(c=>c.type==='shape').hidden===true"))
        await page.locator('.layer >> nth=0 >> button[aria-label^=Hide]').tap(); check('show', await E("!P.clips.find(c=>c.type==='shape').hidden"))
        await page.locator('.layer >> nth=0 >> button[aria-label^="Show only"]').tap(); check('show only', await E("visualStack(2).length") == 1)
        await page.locator('.layer >> nth=0 >> button[aria-label^="Show only"]').tap()
        await page.locator('.layer >> nth=0 >> button[aria-label^=Lock]').tap(); await page.tap('#sheetClose')
        await page.tap('.clip.shape'); check('a locked layer cannot be picked', await E("UI.sel") is None)
        await E("edit(()=>{ delete P.clips.find(c=>c.type==='shape').lock })")
        # ---- a title with a video inside it
        await E("Player.seek(1); UI.addText(); edit(()=>{ clipById(UI.sel).text.str='BIG' }); UI.closePanel()"); await page.wait_for_timeout(200)
        text = await E("UI.sel"); await E("UI.select(clipsOn(mainTrack().id)[0].id)"); await page.tap('#toolbar >> text=Layer'); await page.wait_for_timeout(200); await shot('layer')
        await page.select_option('select[aria-label=Layer]', text); await page.wait_for_timeout(200)
        r = await E("(()=>{ Player.seek(1.5); Player.draw(); const g=$('view').getContext('webgl2'),w=$('view').width,h=$('view').height,b=new Uint8Array(4),at=(x,y)=>{g.readPixels(x*w|0,(1-y)*h|0,1,1,g.RGBA,g.UNSIGNED_BYTE,b);return [...b]}; return [at(.1,.1), clipsOn(mainTrack().id)[0].matte] })()")
        check('a video shows only inside the title', r[1]['how'] == 'alpha' and max(r[0][:3]) < 20, r); await shot('matte')
        await page.select_option('select[aria-label=Layer]', ''); await page.tap('#sheetClose')
        # ---- parents
        await E(f"UI.select('{text}')"); await page.tap('#toolbar >> text=Layer'); star = await E("P.clips.find(c=>c.type==='shape').id")
        await page.select_option('select[aria-label=Leader]', star); await page.tap('#sheetClose')
        c0 = await E(f"(()=>{{const c=clipById('{text}'); return Layers.bounds(c)}})()"); await E(f"edit(()=>{{ const c=clipById('{star}'); setBase(c,'y',baseVal(c,'y')+0.1) }})")
        c1 = await E(f"Layers.bounds(clipById('{text}'))"); check('a follower goes with its leader', abs((c1[1]-c0[1]) - 192) < 2, [c0, c1])
        # ---- multi-select, group, align
        await E("UI.select(null)"); await page.tap('#toolbar >> text=Select'); await page.tap('.clip.shape'); await page.tap('.clip.text'); await shot('many')
        check('several clips can be picked', await E("UI.many.size") == 2); await page.tap('#toolbar >> text=Align'); await page.wait_for_timeout(200); await shot('align')
        await page.tap('#sheetBody >> text=Center in the frame'); await page.tap('#sheetClose')
        r = await E(f"[Layers.bounds(clipById('{text}')), Layers.bounds(clipById('{star}'))].map(q=>[(q[0]+q[2])/2,(q[1]+q[3])/2])"); check('align centers them', all(abs(x[0]-540) < 3 and abs(x[1]-960) < 3 for x in r), r)
        await page.tap('#toolbar >> text=Group'); await page.wait_for_timeout(200); check('group makes a control they follow', await E("clipById(UI.sel).type==='null' && !UI.many && P.clips.filter(c=>c.parent===UI.sel).length===2"), await E("P.clips.map(c=>[c.type,c.parent])"))
        await shot('group')
        # ---- camera and 3D
        await E("UI.select(null)"); await page.tap('#toolbar >> text=Camera'); await page.wait_for_timeout(300); await shot('camera'); await page.tap('.chips >> text=Orbit'); await page.wait_for_timeout(600); await E("Player.pause(); Player.seek(0.6)"); await shot('orbit')
        check('a camera is added on top with a ready-made move', await E("clipById(UI.sel).type==='camera' && clipById(UI.sel).kf.ry.length===2 && P.tracks[0].id===clipById(UI.sel).trackId"))
        await page.tap('#sheetClose'); await E("undo(); undo()")
        # ---- motion tabs
        await E(f"UI.select('{star}')"); await page.tap('#toolbar >> text=Motion'); await page.wait_for_timeout(200); await shot('motion')
        for t in ('Stretch', '3D', 'Blur'): await page.tap(f'.tabs >> text="{t}"'); await page.wait_for_timeout(150); await shot('motion_' + t)
        await page.tap('#sheetClose')
        # ---- masks
        await E("UI.select(clipsOn(mainTrack().id)[0].id); Player.seek(0.5)"); await page.tap('#toolbar >> text=Masks'); await page.wait_for_timeout(300); await shot('masks')
        await page.tap('.chips >> text=Circle'); await page.wait_for_timeout(300); await shot('mask_circle'); check('a ready-made mask', await E("clipById(UI.sel).masks.length===1 && clipById(UI.sel).masks[0].pts.length===24"), await E("clipById(UI.sel).masks[0].pts.length"))
        h = await E("Over.maskPts(clipById(UI.sel), Over.mask())"); stage = await E("(()=>{const r=$('stage').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]})()")
        p0 = await E("clipById(UI.sel).masks[0].pts.slice()"); await finger(page, [scr((h[0], h[1])), scr((h[0]+20, h[1]-15))]); p1 = await E("clipById(UI.sel).masks[0].pts.slice()")
        check('dragging a dot reshapes the mask', p0[:2] != p1[:2] and p0[6:8] == p1[6:8], [p0[:2], p1[:2]])
        await page.tap('#sheetBody >> text=Draw with a finger'); await page.wait_for_timeout(200)
        cx, cy = stage[0]+stage[2]/2, stage[1]+stage[3]/2; ring = [(cx + 45*math.cos(a/20*6.283), cy + 60*math.sin(a/20*6.283)) for a in range(21)]
        await finger(page, ring, steps=3); await page.wait_for_timeout(200); check('a finger drawing becomes a mask', await E("clipById(UI.sel).masks.length") == 2, await E("clipById(UI.sel).masks.map(m=>m.pts.length)")); await shot('mask_drawn')
        await page.tap('#sheetBody >> text=Pen: tap points'); await page.wait_for_timeout(150)
        for pt in ((cx-40, cy-50), (cx+40, cy-50), (cx, cy+50)): await finger(page, [pt, pt]); 
        await shot('pen'); await finger(page, [(cx-40, cy-50), (cx-40, cy-50)]); await page.wait_for_timeout(200); check('the pen closes on its first point', await E("clipById(UI.sel).masks.length===3 && clipById(UI.sel).masks[2].pts.length===18"), await E("clipById(UI.sel).masks.map(m=>m.pts.length)"))
        await page.tap('text=Animate the outline'); check('an outline can be animated', await E("Object.keys(clipById(UI.sel).kf).some(k=>k.endsWith('.pts'))")); await page.tap('#sheetClose')
        # ---- view
        await E("UI.select(null)"); await page.tap('#toolbar >> text=View'); await page.wait_for_timeout(150); 
        for g in ('Thirds', 'TikTok, Reels, Shorts'): await page.tap(f'#sheetBody >> text={g}')
        await shot('view'); check('guides stay on', await E("Over.guides.thirds && Over.guides.social")); 
        for g in ('Thirds', 'TikTok, Reels, Shorts'): await page.tap(f'#sheetBody >> text={g}')
        await page.tap('text=Save this frame as a photo'); await page.wait_for_selector('.stillpic', timeout=20000); r = await E("(()=>{const i=document.querySelector('.stillpic'); return i.decode().then(()=>[i.naturalWidth,i.naturalHeight])})()"); check('a frame saves at full size', r == [1080, 1920], r); await shot('still'); await E("Sheet.close && Sheet.close()"); await page.wait_for_timeout(300)
        await page.tap('#sheetClose')
        t0 = await E("Player.t"); await page.tap('#btnNext'); t1 = await E("Player.t"); await page.tap('#btnPrev'); t2 = await E("Player.t"); check('one frame forward and back', abs(t1-t0-1/30) < 0.002 and abs(t2-t0) < 0.002, [t0, t1, t2])
        await page.tap('#tc'); await page.wait_for_timeout(300); await shot('time'); 
        # ---- pinch the picture with nothing selected
        await E("Pad.close && Pad.close()"); await two(page, (cx-30, cy), (cx+30, cy), (cx-75, cy), (cx+75, cy)); check('pinching looks closer', await E("Over.zoom.k") > 2, await E("Over.zoom")); await shot('zoomed'); await page.tap('#zoomReset'); check('and Fit goes back', await E("Over.zoom.k") == 1)
        # ---- copy and paste a look
        await E("UI.select(clipsOn(mainTrack().id)[1].id); edit(()=>{ const c=clipById(UI.sel); c.fx.push(makeFx('glow')); c.kf.scale=[{t:0,v:1,e:'linear'},{t:1,v:1.3,e:'linear'}] })"); await page.locator('#toolbar >> text=Copy look').tap(); await E("UI.select(clipsOn(mainTrack().id)[2].id)"); await page.locator('#toolbar >> text=Paste look').tap(); await page.wait_for_timeout(400); await shot('paste')
        await page.tap('text=Position and size'); await page.tap('.primary >> text=Paste'); await page.wait_for_timeout(300); check('a look is pasted with its keyframes', await E("(()=>{const c=clipsOn(mainTrack().id)[2]; return c.fx.some(f=>f.type==='glow') && c.kf.scale.length===2})()"))
        # ---- animate: in, out, all the time
        await E(f"UI.select('{text}')"); await page.tap('#toolbar >> text=Animate'); await page.wait_for_timeout(2500); await shot('anim_in'); await page.tap('.tabs >> text=Going out'); await page.wait_for_timeout(1500); await page.tap('#sheetBody .tile >> nth=5'); await page.wait_for_timeout(300)
        await page.tap('.tabs >> text=All the time'); await page.wait_for_timeout(2500); await shot('anim_loop'); await page.tap('#sheetBody .tile >> nth=2'); check('in, out and always-on animations', await E(f"(()=>{{const c=clipById('{text}'); return c.animOut!=='none' && !!c.animLoop}})()"), await E(f"(()=>{{const c=clipById('{text}'); return [c.animIn,c.animOut,c.animLoop]}})()")); await page.tap('#sheetClose')
        # ---- replace footage
        await E("Player.pause(); UI.select(clipsOn(mainTrack().id)[1].id)"); old = await E("(()=>{const c=clipById(UI.sel); return [c.id,c.dur,c.fx.length,c.assetId]})()")
        async with page.expect_file_chooser() as fc: await page.locator('#toolbar >> text=Replace').tap()
        await (await fc.value).set_files(str(M/'clip_a.mp4')); await page.wait_for_function(f"document.getElementById('busy').hidden && clipById('{old[0]}').assetId!=='{old[3]}'", timeout=60000)
        new = await E(f"(()=>{{const c=clipById('{old[0]}'); return [c.id,c.dur,c.fx.length,c.assetId, sourceFits(c)]}})()"); check('footage is swapped, everything else stays', new[1] <= old[1]+0.01 and new[2] == old[2] and new[4], [old, new])
        check('no page errors', not page.errors, page.errors[:5])
        # ---- it all survives saving and reopening
        snap = await E("Saver.now().then(()=>snapshot())"); await page.reload(); await ready(page); await page.wait_for_timeout(300); check('it all reopens exactly', await E("snapshot()") == snap)
        await b.close()
    summary()
asyncio.run(main())
