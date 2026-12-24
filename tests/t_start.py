from common import *
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        TAP = "window.__plays=[]; const pl=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){ if(this.tagName==='AUDIO') __plays.push({src:this.src.slice(0,5), loop:this.loop, gesture: navigator.userActivation.isActive}); return pl.call(this); };"
        for device in ['iPhone SE (3rd gen)', 'iPhone 15', 'iPhone 15 Pro Max']:
            ctx, page = await new_context(b, TAP, device); E = page.evaluate
            await page.goto(URL); await ready(page)
            r = await E("({c:P.clips.length, a:Object.keys(P.assets).length, hint:!document.getElementById('emptyHint').hidden, recent:!document.getElementById('btnRecent').hidden, w:document.documentElement.scrollWidth, vw:innerWidth})")
            check(f'{device}: opens as an empty new project', r['c']==0 and r['a']==0 and r['hint'] and not r['recent'] and r['w']<=r['vw'], r)
            await seed(page)
            await page.tap('#btnPlay'); await page.wait_for_timeout(1500)
            r = await E("({ios:IS_IOS, playing:Player.playing, el:!!Soundtrack.el && !Soundtrack.el.paused && Soundtrack.el.src===Soundtrack.url, plays:__plays})")
            check(f'{device}: play tap starts the sound file', r['ios'] and r['playing'] and r['el'] and r['plays'] and r['plays'][0]['gesture'], r)
            await page.tap('#btnPlay'); await page.wait_for_timeout(900)
            await page.screenshot(path=str(ROOT/f'out/{device[:12].strip().replace(" ","_")}{len(device)}.png'))
            # next launch: the same project, ready to edit
            await E("Player.seek(5)"); await E("edit(()=>{P.name='Mine'})"); await page.wait_for_timeout(900); await page.reload(); await ready(page)
            r = await E("({n:P.name, c:P.clips.length, t:Player.t, m:Object.keys(P.assets).every(i=>MEDIA.has(i))})")
            check(f'{device}: reopening returns to the open project, ready to edit', r['n']=='Mine' and r['c']>=5 and abs(r['t']-5)<0.1 and r['m'], r)
            await page.tap('#btnProject'); await page.tap('#modalBody >> text=New project'); await page.wait_for_timeout(1200)
            await page.reload(); await ready(page)
            check(f'{device}: after New project it reopens empty', await E("P.clips.length")==0)
            await page.tap('#btnRecent'); await page.wait_for_selector('.pgrid .recent'); await page.tap('.pgrid .recent >> text=Mine')
            await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length>=5", timeout=60000)
            await ready(page)
            check(f'{device}: earlier project opens with its files', await E("P.name")=='Mine' and await E("Object.keys(P.assets).every(i=>MEDIA.has(i))"))
            await page.reload(); await ready(page)
            check(f'{device}: and is the one that reopens', await E("P.name")=='Mine' and await E("Store.keys('kv').then(k=>k.filter(x=>x.startsWith('project:')).length)")==1)
            await page.tap('#btnProject'); await page.tap('#modalBody >> text=New project'); await page.wait_for_timeout(1000)
            await page.tap('#btnProject'); await page.tap('#modalBody >> text=All projects'); await page.wait_for_selector('.pgrid .recent')
            r=page.locator('.pgrid .recent').first; bx=await r.bounding_box(); cdp=await ctx.new_cdp_session(page); pt=[{'x':bx['x']+60,'y':bx['y']+60}]
            await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pt}); await page.wait_for_timeout(650); await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); await page.wait_for_timeout(300)
            check(f'{device}: holding a project opens its menu, red Delete last', await page.is_visible('.asheet') and await E("[...document.querySelectorAll('.asheet .arow')].pop().textContent+[...document.querySelectorAll('.asheet .arow')].pop().className")=='Delete projectarow red')
            await page.screenshot(path=str(ROOT/'out/projects.png'))
            await page.tap('.arow.red'); await page.wait_for_timeout(450); await page.tap('.arow.red'); await page.wait_for_timeout(1200)
            check(f'{device}: deleting a project removes its files', await E("Promise.all([Store.keys('kv'),Store.keys('blobs')]).then(([k,b])=>k.filter(x=>x.startsWith('project')).length===0 && b.length===0)"))
            check(f'{device}: no page errors', not page.errors, page.errors[:3])
            await ctx.close()
        # what the published version left behind: its demo goes away, a real edit is kept
        for demo, expect in ((True, 0), (False, 1)):
            ctx, page = await new_context(b); E = page.evaluate
            await page.goto(URL.replace('test.html','v1.html'))
            await page.wait_for_function("typeof P!=='undefined' && P && P.clips.length && document.getElementById('busy').hidden", timeout=60000)
            if not demo:
                await E("UI.role='main'"); await page.set_input_files('#fileMedia', str(ROOT/'media/clip_a.mp4'))
                await page.wait_for_function("document.getElementById('busy').hidden && !P.demo", timeout=60000)
            await page.wait_for_timeout(900)
            await page.goto(URL); await ready(page); await page.wait_for_timeout(1500)
            keys = await E("Store.keys('kv')"); n = len([k for k in keys if k.startswith('project:')]); blobs = await E("Store.keys('blobs').then(k=>k.length)")
            check(f"old {'demo is dropped' if demo else 'edit is kept'}", n==expect and 'project' not in keys and (blobs==0 if demo else blobs>=8) and await E("P.clips.length")==(0 if demo else await E("P.clips.length")) and await E("P.clips.length")==0, (keys, blobs))
            await ctx.close()
        await b.close()
    summary()
asyncio.run(main())
