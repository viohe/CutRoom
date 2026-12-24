from common import *
M = ROOT/'media'
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b = await p.chromium.launch(args=ARGS)
        d = {k:v for k,v in DEVICES['iPhone 15'].items() if k!='default_browser_type'}
        ctx = await b.new_context(**d); page = await ctx.new_page(); page.on('pageerror', lambda e: print('ERR',e)); E=page.evaluate
        n=[0]
        async def s(name): n[0]+=1; await page.screenshot(path=str(ROOT/f'out/s_{n[0]:02d}_{name}.png'))
        await page.goto(URL, wait_until='commit'); await page.wait_for_timeout(450); await s('splash1'); await page.wait_for_timeout(900); await s('splash2')
        await page.wait_for_selector('#splash.cut', timeout=30000, state='attached'); await page.wait_for_timeout(220); await s('splash3')
        await page.wait_for_function("!document.getElementById('splash')"); await s('auth')
        await page.fill('#authEmail','bad'); await page.tap('#auth button[type=submit]'); await s('autherr')
        await page.fill('#authEmail','me@example.com'); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(300); await s('home0')
        async with page.expect_file_chooser() as fc: await page.tap('.start.main')
        await (await fc.value).set_files([str(M/'clip_a.mp4'), str(M/'clip_b.mov')])
        await page.wait_for_function("!Home.open && P.clips.length===2 && document.getElementById('busy').hidden", timeout=60000); await page.wait_for_timeout(1500); await s('editor')
        await E("Player.seek(1)"); await page.tap('#btnMarker'); await page.tap('#toolbar >> text=Markers'); await page.tap('.trio >> text=On video') if False else None
        await page.wait_for_timeout(500); await s('marks')
        await E("UI.select(P.clips[0].id)"); await page.wait_for_timeout(200); await s('clip')
        for pn in ('speed','transform','volume','afx','timing','fx','color','animate','trans'):
            await E(f"UI.openPanel('{pn}')"); await page.wait_for_timeout(1500 if pn in('fx','color','animate','trans') else 300); await s(pn)
        await page.tap('#sheetClose'); await E("UI.addText()"); await page.wait_for_timeout(1000); await s('text'); await E("UI.closePanel(); UI.select(null)")
        for pn in ('add','music','sfx','beats','voice'): await E(f"UI.openPanel('{pn}')"); await page.wait_for_timeout(300); await s(pn)
        await E("UI.closePanel(); Modals.project()"); await page.wait_for_timeout(200); await s('project'); await E("Modals.export()"); await page.wait_for_timeout(200); await s('export'); await E("Modals.close()")
        await page.tap('#btnHome'); await page.wait_for_timeout(1000); await s('home')
        await page.tap('.dots'); await page.wait_for_timeout(400); await s('menu'); await page.tap('.arow.red'); await page.wait_for_timeout(400); await s('confirm'); await page.tap('.acancel')
        await page.tap('#tab_library'); await page.wait_for_timeout(400); await s('library'); await page.tap('.seg >> text=Videos'); await page.wait_for_timeout(300); await s('media')
        await page.tap('#tab_me'); await page.wait_for_timeout(400); await s('me'); await page.tap('#tab_ai'); await page.wait_for_timeout(300); await s('ai')
        await E("Help.chat={id:'1',title:'Slow down a clip',at:1,turns:[{role:'user',content:'',shown:'How do I slow down one part of a clip?'},{role:'assistant',content:'',shown:'Select the clip and tap Speed.\\n\\nOn the Speed graph, tap the line to add a dot, then drag it down for slow motion.',steps:[{do:'deselect'}]}]}; Help.save(); Help.draw()"); await s('chat')
        await page.tap('#aiMenu'); await page.wait_for_timeout(400); await s('drawer')
        await b.close()
asyncio.run(main())
