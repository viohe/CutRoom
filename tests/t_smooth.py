from common import *
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=[a for a in ARGS if 'autoplay' not in a] + ['--autoplay-policy=user-gesture-required'])
        ctx, page = await new_context(b); E = page.evaluate
        await page.goto(URL); await ready(page); await seed(page)
        await page.wait_for_function("Soundtrack.ready() && Soundtrack.url")
        TIME = """(sel)=>new Promise(res=>{ const want=!Player.playing, s0=Soundtrack.el?Soundtrack.el.currentTime:0; window.addEventListener('click',()=>{ const t0=performance.now(); const f=()=>{ const ok = want ? Player.playing && Player.armed && Soundtrack.el && !Soundtrack.el.paused && Soundtrack.el.currentTime>Player.startT : !Player.playing && Soundtrack.el.paused; if(ok) res(performance.now()-t0); else requestAnimationFrame(f)}; f(); },{once:true,capture:true}); })"""
        for i in range(2):
            for what in ('play','pause'):
                fut = asyncio.ensure_future(E(TIME)); await page.wait_for_timeout(200); await page.tap('#btnPlay'); ms = await fut
                check(f'{what} {i+1} responds quickly', ms < 250, f'{ms:.0f} ms')
                await page.wait_for_timeout(900)
        await page.tap('#btnStart'); await page.wait_for_timeout(300)
        await page.tap('#btnPlay'); await page.wait_for_timeout(400)
        a = await E("({s:document.getElementById('timeline').scrollLeft, tr:document.getElementById('tlContent').style.transform, x:document.querySelector('.clip').getBoundingClientRect().x, t:Player.t, pps:UI.pps})")
        await page.wait_for_timeout(800)
        c = await E("({s:document.getElementById('timeline').scrollLeft, x:document.querySelector('.clip').getBoundingClientRect().x, t:Player.t, l:document.querySelector('.label').getBoundingClientRect().x})")
        check('strip glides with the playhead without scrolling', a['s']==c['s'] and 'translate3d' in a['tr'] and abs((a['x']-c['x'])-(c['t']-a['t'])*a['pps'])<6 and 0<=c['l']<20, (a,c))
        await page.tap('#btnPlay'); await page.wait_for_timeout(300)
        r = await E("({s:document.getElementById('timeline').scrollLeft, want:Player.t*UI.pps, tr:document.getElementById('tlContent').style.transform, tc:document.getElementById('tc').textContent})")
        check('pausing leaves it exactly where it stopped', abs(r['s']-r['want'])<1.5 and r['tr']=='', r)
        check('no page errors', not page.errors, page.errors[:3])
        await b.close()
    summary()
asyncio.run(main())
