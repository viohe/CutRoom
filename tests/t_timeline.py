from common import *
import json
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await open_page(b)
        await seed(page)
        E = page.evaluate
        await E("UI.role='main'"); await page.set_input_files('#fileMedia', [str(ROOT/'media/clip_a.mp4'), str(ROOT/'media/clip_b.mov')])
        await page.wait_for_function("document.getElementById('busy').hidden && P.clips.some(c=>assetOf(c)&&assetOf(c).name==='clip_b')", timeout=60000)
        await E("window.__base = snapshot()")
        reset = lambda: E("liveEnd(); Object.assign(P, JSON.parse(window.__base)); hist.undo.length=0; hist.redo.length=0; UI.sel=null; UI.closePanel(); Player.t=0; changed()")
        # ripple left-edge trim with a real drag
        await reset()
        await E("window.__id = clipsOn(mainTrack().id)[1].id; Player.seek(clipById(__id).start+0.3); UI.select(__id)")
        await page.wait_for_timeout(300)
        before = await E("clipsOn(mainTrack().id).map(c=>c.id)")
        box = await page.locator('.handle[data-edge=start]').bounding_box()
        await page.mouse.move(box['x']+box['width']/2, box['y']+box['height']/2); await page.mouse.down()
        await page.mouse.move(box['x']+box['width']/2+70, box['y']+box['height']/2, steps=8); await page.mouse.up()
        r = await E("({order: clipsOn(mainTrack().id).map(c=>c.id), dur: clipById(__id).dur, undo: hist.undo.length})")
        check('left trim keeps clip order and shortens', r['order']==before and r['dur']<1.9 and r['undo']==1, r['dur'])
        await E("undo()"); check('trim undoes exactly', await E("snapshot()===window.__base"))
        # copy effects keeps effect keyframes
        await reset()
        r = await E("""(()=>{ const c=clipsOn(mainTrack().id)[0]; const f=makeFx('rgb'); const key=Object.keys(f.p)[0]; c.fx=[f]; const path=`fx.${f.id}.${key}`; c.kf[path]=[{t:0,v:0.1,e:'linear'},{t:1,v:0.9,e:'linear'}]; UI.sel=c.id; UI.fxCat='Retro'; UI.openPanel('fx'); window.__path=path; return path; })()""")
        await page.click('text=Copy these effects to every main clip')
        check('copied effects keep keyframes', await E("clipsOn(mainTrack().id).every(o=>o.kf[__path] && o.kf[__path].length===2)"))
        # keyframe arrows stay inside the clip after a split
        await reset()
        r = await E("""(()=>{ const c=clipsOn(mainTrack().id)[0]; c.fx=[]; c.kf={scale:[{t:0,v:1,e:'linear'},{t:1.8,v:2,e:'linear'}]}; splitClip(c,c.start+1); changed(); const right=clipsOn(mainTrack().id)[1]; UI.sel=right.id; Player.seek(right.start+0.5); UI.openPanel('transform'); window.__r=right.id; return right.start; })()""")
        await page.locator('button[aria-label="Previous keyframe"]').nth(2).click()
        check('previous keyframe stays in the clip', await E("Player.t >= clipById(__r).start-0.001"), await E("Player.t"))
        # markers while playing
        await reset()
        n = await E("P.markers.length"); await page.click('#btnPlay'); await page.wait_for_timeout(1200)
        await page.click('#btnMarker'); await page.wait_for_timeout(300)
        r = await E("({p: Player.playing, n: P.markers.length, k: P.markers.filter(m=>m.kind==='user').length})")
        check('marker added without stopping playback', r['p'] and r['n']==n+1 and r['k']==1, r)
        await E("Player.pause()")
        await E("UI.openPanel('beats')"); await page.click('text=Find the beats in my song'); await page.wait_for_timeout(1500)
        check('finding beats keeps my markers', await E("P.markers.filter(m=>m.kind==='user').length")==1)
        # no-op choices
        await reset()
        await E("UI.sel=clipsOn(mainTrack().id)[0].id; edit(()=>{ clipById(UI.sel).fit='cover' })")
        check('re-choosing adds no undo step', await E("hist.undo.length")==0)
        await E("edit(()=>{P.name='a'}); undo(); edit(()=>{P.fps=P.fps})")
        check('and keeps redo', await E("hist.redo.length")==1)
        await E("UI.role='library'"); await page.set_input_files('#fileMedia', str(ROOT/'media/clip_a.mp4'))
        await page.wait_for_function("document.getElementById('busy').hidden", timeout=60000); await page.wait_for_timeout(500)
        check('library-only import adds no undo step', await E("hist.undo.length")==0)
        # slider + text are one undo step each
        await reset()
        await E("UI.sel=clipsOn(mainTrack().id)[0].id; UI.openPanel('volume')")
        s = page.locator('input[aria-label="Fade in"]')
        await s.evaluate("(el)=>{ for (const v of [1,2,3]) { el.value=v; el.dispatchEvent(new Event('input')); } el.dispatchEvent(new Event('change')); }")
        check('a slider drag is one step', await E("hist.undo.length")==1)
        await E("undo()"); check('and undoes', await E("snapshot()===window.__base"))
        await E("UI.addText()"); await E("window.__base2=snapshot(); hist.undo.length=0")
        a = page.locator('#sheetBody textarea'); await a.fill('HELLO'); await E("document.querySelector('#sheetBody textarea').dispatchEvent(new Event('change'))")
        await E("undo()"); check('typing undoes in one step', await E("snapshot()===window.__base2"))
        # detach sound keeps its settings
        await reset()
        r = await E("""(()=>{ const c=P.clips.find(c=>assetOf(c)&&assetOf(c).name==='clip_a'); c.kf.vol=[{t:0,v:0,e:'linear'},{t:1,v:1,e:'linear'}]; c.fadeIn=0.4; c.pan=0.3; c.afx=[{type:'bass',on:true,amt:0.5}]; c.pitch=2; UI.detachAudio(c); const n=P.clips[P.clips.length-1]; return [!!n.kf.vol, n.fadeIn, n.pan, n.afx.length, n.pitch]; })()""")
        check('separated sound keeps volume work', r==[True,0.4,0.3,1,2], r)
        # freeze keeps animated framing
        await reset()
        r = await E("""(async()=>{ const c=P.clips.find(c=>assetOf(c)&&assetOf(c).name==='clip_a'); c.kf.scale=[{t:0,v:1,e:'linear'},{t:4,v:3,e:'linear'}]; Player.seek(c.start+2); await UI.freeze(c); const s=clipById(UI.sel); return s.scale; })()""")
        check('freeze frame matches the zoomed picture', abs(r-2)<0.05, r)
        # speed graph: moving one dot keeps the other points
        await reset()
        await E("const c=P.clips.find(c=>assetOf(c)&&assetOf(c).name==='clip_a'); setSpeedShape(c,[[0,1],[0.1,2],[0.6,1],[1,1]],false); changed(); UI.sel=c.id; window.__c=c.id; UI.openPanel('speed')")
        pts = await E("clipById(__c).sp.map(p=>[p[0]/clipById(__c).dur,p[1]])")
        g = page.locator('canvas.speed'); await g.scroll_into_view_if_needed(); bx = await g.bounding_box()
        dot = lambda i: E(f"(()=>{{const c=clipById(__c), p=Speed.points(c)[{i}], W={bx['width']}, L=12, T=16, H=210, lo=Math.log2(0.1), hi=Math.log2(16); return [L+p[0]*(W-L*2), H-T-((Math.log2(p[1])-lo)/(hi-lo))*(H-T*2)]}})()")
        x0, y0 = await dot(1)
        await page.mouse.click(bx['x']+x0, bx['y']+y0)
        check('tapping a dot changes nothing', await E("hist.undo.length")==0)
        x, y = await dot(2)
        await page.mouse.move(bx['x']+x, bx['y']+y); await page.mouse.down(); await page.mouse.move(bx['x']+x, bx['y']+20, steps=5); await page.mouse.up()
        sp = await E("clipById(__c).sp.map(p=>[p[0]/clipById(__c).dur,p[1]])")
        peak = [s for u,s in sp if abs(u-0.1)<0.02]; moved=[s for u,s in sp if abs(u-0.6)<0.02]
        check('one dot moves, the sharp point survives', bool(peak) and abs(peak[0]-2)<0.05 and bool(moved) and moved[0]>3, sp)
        # random edits keep the timeline sound, and undo/redo returns exactly
        await reset()
        r = await E("""(()=>{ let s=7; const R=()=>(s=(s*16807)%2147483647)/2147483647; const pick=a=>a[Math.floor(R()*a.length)];
          const ok=()=>P.clips.every(c=>c.dur>0.04 && c.start>=-0.001 && isFinite(c.start) && sourceFits(c)) && clipsOn(mainTrack().id).every((c,i,a)=>!i||Math.abs(c.start-clipEnd(a[i-1]))<0.001);
          const start=snapshot(); let bad=null;
          for(let i=0;i<150;i++){ const c=pick(P.clips); const op=Math.floor(R()*8); if(!c) break;
            if(op===0) edit(()=>splitClip(c,c.start+R()*c.dur)); else if(op===1) edit(()=>{Object.assign(c,trimClip(c,'end',R()*2-1)); packMain(); resolveOverlap(c)});
            else if(op===2) UI.duplicate(c); else if(op===3 && P.clips.length>3) UI.remove(c); else if(op===4) edit(()=>toggleKf(c,'scale',R()*c.dur));
            else if(op===5 && hasSource(c)) edit(()=>setSpeedShape(c,[[0,0.5+R()*2],[1,0.5+R()*2]],R()>0.5)); else if(op===6) edit(()=>{c.trIn=R()>0.5?{type:'fade',d:0.4}:null}); else if(op===7) edit(()=>{c.reverse=hasSource(c)&&!c.reverse});
            if(!ok()&&!bad) bad=[i,op]; }
          const end=snapshot(), steps=hist.undo.length; for(let i=0;i<steps;i++) undo(); const u=snapshot()===start; for(let i=0;i<steps;i++) redo(); return {bad, steps, u, r: snapshot()===end}; })()""")
        check('150 random edits stay consistent', r['bad'] is None, r)
        check('undo all and redo all are exact', r['u'] and r['r'], r)
        check('no page errors', not page.errors, page.errors[:3])
        await b.close()
    summary()
asyncio.run(main())
