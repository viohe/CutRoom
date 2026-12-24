from common import *
M=ROOT/'media'
HITS={'act1':[2.0,5.2,8.7,12.1,15.6,18.4],'act2':[1.5,4.4,7.9,11.0,14.3],'act3':[3.1,6.6,9.9]}; PER=60/124; DROP=32*PER+0.013
INFO="""()=>{ const s=P.clips.find(isSound); return {main:clipsOn(mainTrack().id).map(c=>({a:c.start,b:clipEnd(c),n:assetOf(c).name,k:assetOf(c).kind,in:c.srcIn,out:c.srcIn+srcLen(c),fits:sourceFits(c),hit:(c.marks||[]).filter(m=>m.auto).map(m=>[c.start+localOfSource(c,m.s),m.s]),v:c.sp.map(p=>p[1]),dots:Speed.points(c).length,tr:c.trIn&&c.trIn.type})), song:s&&{in:s.srcIn,dur:s.dur,start:s.start}, total:projectDuration(), marks:s?marksOf(s).map(x=>x.t):[], green:document.querySelectorAll('.cmk.hit').length} }"""
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b=await p.chromium.launch(args=ARGS)
        ctx,page=await open_page(b); E=page.evaluate
        await E("UI.role='main'"); await page.set_input_files('#fileMedia',[str(M/f'act{i}.mp4') for i in (1,2,3)]); await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===3",timeout=60000)
        await page.tap('#toolbar >> text=Auto sync'); check('waits for a song', await page.is_disabled('.solo button'))
        await E("UI.role='music'"); await page.set_input_files('#fileAudio',str(M/'drop.wav')); await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===4",timeout=60000)
        before=await E("JSON.stringify(P.clips.map(c=>[c.start,c.dur,c.srcIn]))"); t=time.time()
        await page.screenshot(path=str(ROOT/'out/auto_panel.png')); await page.tap('.solo button'); await page.wait_for_function("document.getElementById('busy').hidden && P.clips.some(c=>c.auto)",timeout=120000); print('took',round(time.time()-t,1),'s')
        for ver in range(3):
            r=await E(INFO); m=r['main']; print(ver, r['song'], round(r['total'],2), [(round(x['a'],2),x['n'],round(x['b']-x['a'],2),[round(v,2) for v in (min(x['v']),max(x['v']))],[(round(h[0],2),round(h[1],2)) for h in x['hit']],x['tr']) for x in m])
            check(f'v{ver}: no gaps, all inside their footage', all(abs(m[i]['a']-m[i-1]['b'])<1e-3 for i in range(1,len(m))) and all(x['fits'] for x in m) and abs(m[0]['a'])<1e-6)
            off=lambda t: min(abs((t+r['song']['in']-0.013)/PER-round((t+r['song']['in']-0.013)/PER))*PER, 9)
            check(f'v{ver}: cuts are on beats', max(off(x['a']) for x in m[1:])<0.035, [round(off(x['a']),3) for x in m[1:]])
            hits=[h for x in m for h in x['hit']]; check(f'v{ver}: action lands on beats', len(hits)>=5 and max(off(h[0]) for h in hits)<0.035, (len(hits),[round(off(h[0]),3) for h in hits]))
            near=[min(abs(h[1]-q) for q in HITS[x['n']]) for x in m for h in x['hit']]; check(f'v{ver}: and it is the real action', sum(n<0.2 for n in near)>=len(near)*0.7, [round(n,2) for n in near])
            spans=sorted((x['n'],x['in'],x['out']) for x in m); check(f'v{ver}: no moment is shown twice', all(a[0]!=c[0] or c[1]>=a[2]-0.05 for a,c in zip(spans,spans[1:])))
            check(f'v{ver}: a cut on the drop', min(abs(x['a']+r['song']['in']-DROP) for x in m)<0.05)
            check(f'v{ver}: uses every video, lengths vary', len({x['n'] for x in m})==3 and len({round(x['b']-x['a'],1) for x in m})>=3)
            if ver<2: await page.tap('#toolbar >> text=Auto sync'); check(f'v{ver}: offers another', 'another version' in await page.inner_text('.solo')); await page.tap('.solo button'); await page.wait_for_function(f"document.getElementById('busy').hidden && Auto.version==={ver+1} && !UI.panel",timeout=60000)
        a=await E("JSON.stringify(P.clips.map(c=>c.srcIn))"); check('versions differ', a!=before)
        check('one undo each, back to the start', await E("(()=>{undo();undo();undo(); return JSON.stringify(P.clips.map(c=>[c.start,c.dur,c.srcIn]))})()")==before)
        await E("redo()"); await E("UI.select(clipsOn(mainTrack().id).find(c=>c.sp.length>4).id); UI.openPanel('speed')"); await page.wait_for_timeout(300); check('its curve opens in the speed editor', await E("Speed.points(clipById(UI.sel)).length") in (4,5)); await E("document.querySelector('.graphbox').scrollIntoView()"); await page.screenshot(path=str(ROOT/'out/auto_speed.png'))
        await E("UI.closePanel(); UI.select(null); Player.seek(0); Player.play()"); await page.wait_for_timeout(2500); check('plays', await E("Player.t")>1); await E("Player.pause()"); await page.screenshot(path=str(ROOT/'out/auto_done.png'))
        # a trimmed song is respected; photos join in; slow path when fast playback is refused
        await E("undo(); (()=>{const s=P.clips.find(isSound); s.srcIn=10; s.dur=12; s.start=0; P.clips.find(c=>c.trackId==='v1').marks=[{id:'q1',s:6.0}]; Auto.opt.power=0.8; for(const r of MEDIA.values()) delete r.motion; HTMLVideoElement.prototype.requestVideoFrameCallback=undefined; changed()})()")
        await E("Auto.version=0"); ok=await E("Auto.run()"); r=await E(INFO); check('trimmed song kept as chosen', ok and abs(r['song']['in']-10)<1e-6 and r['total']<=12.01 and r['total']>9, (r['song'],r['total']))
        check('a marker on the video is used', any(abs(h[1]-6.0)<0.02 for x in r['main'] for h in x['hit']), [x['hit'] for x in r['main']])
        await E("(async()=>{ await Projects.fresh() })()"); await seed(page); ok=await E("Auto.run()"); r=await E(INFO); check('photos only', ok and len(r['main'])>=3 and all(x['k']=='image' for x in r['main']), (len(r['main']),r['total']))
        errs=[e for e in page.errors if 'requestVideoFrameCallback' not in e]; check('no page errors', not errs, errs[:3]); await b.close()
    summary()
asyncio.run(main())
