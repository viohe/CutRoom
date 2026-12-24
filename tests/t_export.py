from common import *
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await open_page(b)
        await seed(page)
        check('test project set up', await page.evaluate("P.clips.length") >= 5, page.errors[:2])
        # video export with sound (headless Chrome has no AAC encoder: exercises the lossless path)
        await page.evaluate("window.__r = null; Exporter.run({res:720,fps:30,quality:'standard'}, ()=>{}).then(r=>window.__r=r).catch(e=>window.__e=e.message)")
        await page.wait_for_function("window.__r || window.__e", timeout=600000)
        err = await page.evaluate("window.__e")
        check('export finishes', not err, err)
        if not err:
            out = ROOT/'out/demo.mp4'; await save_blob(page, 'window.__r.blob', out)
            info = probe(out); check('h264 + sound', 'h264' in info and ('alac' in info or 'aac' in info), info)
            check('decodes without errors', not decode_errors(out), decode_errors(out)[:300])
            a = pcm(out); check('sound is 16 s and audible', abs(len(a)/2/48000-12)<0.1 and max(a) > 5000, f'{len(a)/96000:.3f}s peak {max(a)}')
            # lossless sound must match the mix sample for sample
            await page.evaluate("""(async()=>{ const parts=[]; await renderMix(12, (L,R)=>{ const s=new Int16Array(L.length*2); for(let i=0;i<L.length;i++){ s[2*i]=Math.round(Math.max(-1,Math.min(1,L[i]))*32767); s[2*i+1]=Math.round(Math.max(-1,Math.min(1,R[i]))*32767);} parts.push(s);}); window.__mix=new Blob(parts); })()""")
            await save_blob(page, 'window.__mix', ROOT/'out/mix.raw')
            import array
            m = array.array('h'); m.frombytes((ROOT/'out/mix.raw').read_bytes())
            diff = max(abs(x-y) for x,y in zip(a,m)) if len(a)==len(m) else -1
            check('lossless track matches the mix', 0 <= diff <= 2, f'len {len(a)} vs {len(m)}, max diff {diff}')
        # block boundaries must be seamless (21 s+ mix with reverb crossing 20 s)
        jump = await page.evaluate("""(async()=>{
          const keep = JSON.stringify(P); const m = P.clips.find(c=>c.trackId==='a1');
          P.clips = [m]; m.dur = 16; m.fadeOut = 0; const n = clone(m); n.id='zz'; n.start=16; P.clips.push(n); m.afx=[{type:'reverb',amt:0.6,on:true}]; n.afx=clone(m.afx);
          const blocks=[]; await renderMix(30,(L)=>blocks.push(L.slice()));
          const all=new Float32Array(blocks.reduce((a,x)=>a+x.length,0)); let o=0; for(const x of blocks){all.set(x,o);o+=x.length;}
          const Off=new OfflineAudioContext(2,30*SR,SR), bus=masterBus(Off); for(const c of P.clips) scheduleClip(Off,bus,c,0,0); const whole=(await Off.startRendering()).getChannelData(0);
          let d=0; for(let i=19*SR;i<21*SR;i++) d=Math.max(d,Math.abs(all[i]-whole[i]));
          Object.assign(P, JSON.parse(keep)); return d; })()""")
        check('20 s block boundary is seamless', jump < 0.02, f'max difference {jump:.4f}')
        # cancel then export again
        r = await page.evaluate("""(async()=>{ const a = Exporter.run({res:720,fps:30,quality:'standard'},()=>{}).then(()=>'done',e=>e.cancelled?'cancelled':e.message);
           await sleep(700); Exporter.cancel(); const b = Exporter.run({res:720,fps:30,quality:'standard'},()=>{}).then(r=>r.blob.size,e=>e.message); return [await a, await b]; })()""")
        check('cancel, then export again at once', r[0]=='cancelled' and isinstance(r[1], int) and r[1] > 100000, r)
        for res,fps in ((2160,30),(1080,60)):
            await page.evaluate("P.clips.forEach(c=>{}); window.__keep=JSON.stringify(P); P.clips=P.clips.filter(c=>c.start<2); P.clips.forEach(c=>{c.dur=Math.min(c.dur,2)})")
            await page.evaluate(f"Exporter.run({{res:{res},fps:{fps},quality:'high'}},()=>{{}}).then(r=>window.__s=r).catch(e=>window.__s={{e:e.message}})")
            await page.wait_for_function("window.__s", timeout=600000)
            if await page.evaluate("window.__s.e"): check(f'{res} {fps}', False, await page.evaluate("window.__s.e"))
            else:
                out = ROOT/f'out/{res}_{fps}.mp4'; await save_blob(page, 'window.__s.blob', out); info = probe(out)
                check(f'{res}p {fps}fps export', str(res) in info and f'{fps}/1' in info and not decode_errors(out), info)
            await page.evaluate("window.__s=null; Object.assign(P, JSON.parse(window.__keep))")
        check('no page errors', not page.errors, page.errors[:3])
        await b.close()
    summary()
asyncio.run(main())
