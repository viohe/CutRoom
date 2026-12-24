from common import *
LEVEL = """(async()=>{ const el=Soundtrack.el; const b=await (await fetch(Soundtrack.url)).arrayBuffer(); const a=new Int16Array(b,44);
  const at=Math.floor(el.currentTime*SR)*2; let m=0; for(let i=Math.max(0,at-SR);i<Math.min(a.length,at+SR);i++) m=Math.max(m,Math.abs(a[i]));
  return {paused:el.paused, muted:el.muted, vol:el.volume, t:el.currentTime, pt:Player.t, peak:m/32767, secs:a.length/2/SR, dur:projectDuration(), playing:Player.playing, webaudio:AudioEngine.nodes.length}; })()"""
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        # no autoplay override: sound must start the way it does on a phone, from the tap
        b = await p.chromium.launch(args=[a for a in ARGS if 'autoplay' not in a] + ['--autoplay-policy=user-gesture-required'])
        for device in ['iPhone SE (3rd gen)', 'iPhone 15']:
            ctx, page = await new_context(b, None, device); E = page.evaluate
            await page.goto(URL); await ready(page); await seed(page)
            await page.wait_for_function("Soundtrack.ready() && Soundtrack.url", timeout=30000)
            await page.tap('#btnPlay'); await page.wait_for_timeout(1500); r = await E(LEVEL)
            check(f'{device}: prepared sound plays from the tap', r['playing'] and not r['paused'] and not r['muted'] and r['vol']==1 and r['peak']>0.1 and 1<r['t']<2.2 and abs(r['t']-r['pt'])<0.15 and abs(r['secs']-r['dur'])<0.05, r)
            await page.tap('#btnPlay'); await page.wait_for_timeout(200)
            check(f'{device}: pause stops it', await E("Soundtrack.el.paused && !Player.playing"))
            # edit then tap immediately: rendered on demand, still starts
            await E("edit(()=>{ for (const c of P.clips) if (audible(c)) c.vol=0.5 }); Player.seek(3)")
            await page.tap('#btnPlay'); await page.wait_for_function("Player.armed", timeout=30000); await page.wait_for_timeout(1000); r = await E(LEVEL)
            check(f'{device}: straight after an edit', not r['paused'] and 3.6<r['t']<4.6 and 0.05<r['peak']<0.75 and abs(r['t']-r['pt'])<0.15, r)
            await page.tap('#btnPlay')
            await E("Player.seek(projectDuration()-0.6)"); await page.tap('#btnPlay'); await page.wait_for_timeout(1800)
            check(f'{device}: stops at the end', await E("!Player.playing && Soundtrack.el.paused"))
            await page.tap('#btnPlay'); await page.wait_for_timeout(1000); r = await E(LEVEL)
            check(f'{device}: and plays again from the start', r['playing'] and not r['paused'] and r['t']<1.6, r)
            await E("Soundtrack.el.pause()"); await page.wait_for_timeout(300)
            check(f'{device}: an interruption pauses the editor', not await E("Player.playing"))
            check(f'{device}: no page errors', not page.errors, page.errors[:3]); await ctx.close()
        await b.close()
    summary()
asyncio.run(main())
