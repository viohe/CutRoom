from common import *
M = ROOT/'media'
# tap the real output so we can measure whether anything is heard
TAP = """
const C = AudioContext.prototype;
window.__level = () => { if (!window.__an) { const c = AudioEngine.ctx; window.__an = c.createAnalyser(); window.__an.fftSize = 2048; AudioEngine.tap = window.__an; if (AudioEngine.bus) Player.resync(); } const d = new Float32Array(2048); window.__an.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); };
window.__slow = 0; const r = C.resume; C.resume = function(){ return window.__slow ? new Promise(res=>setTimeout(()=>r.call(this).then(res), window.__slow)) : r.call(this); };
"""
async def level(page, n=8):
    m = 0
    for _ in range(n):
        m = max(m, await page.evaluate("__level()")); await page.wait_for_timeout(80)
    return m
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await open_page(b, TAP); await page.evaluate("Soundtrack.broken=true")  # the live-audio route
        await seed(page)
        await page.click('#btnPlay'); await page.wait_for_timeout(500)
        await page.evaluate("__level()"); await page.wait_for_timeout(400)
        v = await level(page); check('project is audible', v > 0.05, v)
        t0 = await page.evaluate("Player.t"); await page.wait_for_timeout(1000); t1 = await page.evaluate("Player.t")
        check('playhead keeps time', 0.85 < t1-t0 < 1.2, t1-t0)
        await page.click('#btnPlay')
        for delay in (900, 2500):
            await page.evaluate(f"(async()=>{{ await AudioEngine.ctx.suspend(); window.__slow={delay}; Player.t=0; }})()")
            await page.click('#btnPlay'); await page.wait_for_timeout(delay+1300)
            v = await level(page); check(f'audible when the sound system takes {delay} ms to start', v > 0.05 and await page.evaluate("Player.playing && Player.useCtx"), v)
            await page.evaluate("window.__slow=0"); await page.click('#btnPlay')
        await page.evaluate("Player.t=0"); await page.click('#btnPlay'); await page.wait_for_timeout(700)
        await page.evaluate("AudioEngine.ctx.suspend()"); await page.wait_for_timeout(500)
        check('interrupted sound pauses cleanly', not await page.evaluate("Player.playing"))
        await page.click('#btnPlay'); await page.wait_for_timeout(900)
        check('and play resumes with sound', await level(page) > 0.05)
        await page.click('#btnPlay')
        # joins and attacks
        r = await page.evaluate("""(async()=>{
          const x=new Float32Array(SR*2); for(let i=0;i<x.length;i++) x[i]=0.5*Math.cos(i*2*Math.PI*200/SR);
          await importFiles([new File([wavBlob([x,x])],'tone.wav',{type:'audio/wav'})],'library-audio');
          const a=Object.values(P.assets).find(a=>a.name==='tone');
          P.clips=[makeClip({trackId:'a1',assetId:a.id,start:0,dur:2})]; splitClip(P.clips[0],1); changed();
          const out=[]; await renderMix(2,(L)=>out.push(...L));
          const env=(t)=>Math.max(...out.slice(Math.round(t*SR)-120, Math.round(t*SR)+120).map(Math.abs));
          return { attack: Math.abs(out[0]), join: env(1), body: env(0.5), end: Math.abs(out[2*SR-1]), n: P.clips.length };
        })()""")
        check('a sound starting at its beginning keeps its attack', r['attack'] > r['body']*0.9, r)
        check('a split has no dip at the cut', r['n']==2 and r['join'] > r['body']*0.95, r)
        check('the very end is faded, not clicked', r['end'] < 0.01, r)
        # a video whose sound can't be read says so
        subprocess.run(['ffmpeg','-loglevel','error','-y','-f','lavfi','-i','testsrc2=s=320x240:d=2','-f','lavfi','-i','sine=d=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','ac3','-shortest',str(M/'ac3.mp4')], check=True)
        await page.evaluate("UI.role='main'"); await page.set_input_files('#fileMedia', str(M/'ac3.mp4'))
        await page.wait_for_function("document.getElementById('busy').hidden && Object.values(P.assets).some(a=>a.name==='ac3')", timeout=60000)
        has = await page.evaluate("Object.values(P.assets).find(a=>a.name==='ac3').hasAudio")
        check('unreadable sound is reported', has or 'silent' in await page.inner_text('#toast'), (has, await page.evaluate("document.getElementById('toast').textContent")))
        check('no page errors', not page.errors, page.errors[:3])
        await b.close()
    summary()
asyncio.run(main())
