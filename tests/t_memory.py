from common import *
M = ROOT/'media'
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await open_page(b); E = page.evaluate
        await E("UI.role='main'")
        t0=time.time()
        await page.set_input_files('#fileMedia', [str(M/'long.mp4'), str(M/'long2.mp4'), str(M/'long3.mp4')])
        await page.wait_for_function("document.getElementById('busy').hidden && Object.values(P.assets).filter(a=>a.name.startsWith('long')).length===3", timeout=200000)
        r = await E("Object.values(P.assets).filter(a=>a.name.startsWith('long')).map(a=>{const rt=MEDIA.get(a.id); return [!!rt.lazy, !!rt.audio, rt.peaks && rt.peaks.length, a.hasAudio]})")
        check('long videos are indexed, not held decoded', all(x[0] and not x[1] and x[2]>29000 and x[3] for x in r), f'{r} import {time.time()-t0:.0f}s')
        # a range decode must match the full decode sample for sample
        d = await E("""(async()=>{ const a=Object.values(P.assets).find(a=>a.name==='long'); const rt=MEDIA.get(a.id);
          const seg=await decodeRange(rt.blob, rt.lazy, 300.5, 303.5); const full=await decodeRange(rt.blob, rt.lazy, 0, 320); const s=seg.getChannelData(0), f=full.getChannelData(0), off=Math.round(300.5*48000);
          let m=0; for(let i=0;i<s.length;i++) m=Math.max(m,Math.abs(s[i]-f[off+i])); const first=s.findIndex((v)=>Math.abs(v)>0.2); return [m, 300.5+first/48000, s.length]; })()""")
        check('a decoded stretch lines up exactly', d[0] < 0.06 and abs(d[1]-301.0)<0.003, d)
        # play from the middle of a long clip
        await E("P.clips=P.clips.filter(c=>assetOf(c)&&assetOf(c).name.startsWith('long')); packMain(); changed(); const c=clipsOn(mainTrack().id)[0]; splitClip(c,5); splitClip(clipsOn(mainTrack().id)[1],9); P.clips=clipsOn(mainTrack().id).slice(0,2); P.clips[1].srcIn=400; packMain(); changed()")
        await E("Soundtrack.broken=true")
        await page.click('#btnPlay'); await page.wait_for_timeout(1500)
        r = await E("({p:Player.playing, n:AudioEngine.nodes.length, mb:Segments.bytes/1e6})")
        check('plays with small audio buffers', r['p'] and r['n']==2 and r['mb']<8, r)
        await E("Player.pause()")
        mix = await E("""(async()=>{ const out=[]; await renderMix(9,(L)=>{ for(const v of L) out.push(v) }); const hits=[]; for(let i=1;i<out.length;i++) if(Math.abs(out[i])>0.15 && (!hits.length || i-hits[hits.length-1]>24000)) hits.push(i); return hits.map(h=>h/48000); })()""")
        check('beeps stay on the second in the mix', len(mix)>=9 and all(abs(x-round(x))<0.004 for x in mix), [round(x,3) for x in mix])
        await E("P.clips[1].reverse=true; P.clips[1].pitch=3; changed()"); await page.click('#btnPlay'); await page.wait_for_timeout(1500)
        check('reverse and pitch work on a long file', await E("Player.playing && AudioEngine.nodes.length===2"))
        await E("Player.pause()")
        await E("UI.sel=P.clips[0].id"); await E("findBeats()")
        check('beat finding works on a long file', await E("P.markers.filter(m=>m.kind==='beat').length")>=4)
        await E("P.clips=[]; P.clips.push(makeClip({assetId:Object.values(P.assets).find(a=>a.name==='long').id,start:0,dur:600})); changed()")
        await E("Soundtrack.broken=false"); t1=time.time()
        await page.click('#btnPlay'); await page.wait_for_function('Player.armed', timeout=90000); await page.wait_for_timeout(1500)
        r = await E("({p:Player.playing, t:Player.t, el:Soundtrack.el.currentTime, paused:Soundtrack.el.paused, mb:Segments.bytes/1e6})")
        check('a whole 10 minute clip still plays', r['p'] and not r['paused'] and r['el']>0.5 and abs(r['t']-r['el'])<0.2 and r['mb']<200, f'{r} ready in {time.time()-t1:.1f}s')
        await E("Player.pause(); Projects.fresh()"); await page.wait_for_timeout(1500)
        check('new project releases the sound buffers', await E("Segments.bytes===0 && Segments.map.size===0 && Pool.items.length===0"))
        check('no page errors', not page.errors, page.errors[:3])
        await b.close()
    summary()
asyncio.run(main())
