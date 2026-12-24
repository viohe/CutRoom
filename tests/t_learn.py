from common import *
M=ROOT/'media'
from t_tutor import finish
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b=await p.chromium.launch(args=ARGS)
        ctx,page=await new_context(b,"window.__keepHome=1",'iPhone 15'); E=page.evaluate; await page.goto(URL); await ready(page)
        await page.tap('#tab_templates'); await page.wait_for_timeout(5000); await page.screenshot(path=str(ROOT/'out/tpl.png'))
        n=await E("[document.querySelectorAll('.tiles.two .tile').length, PV.frames.size, document.documentElement.scrollWidth<=innerWidth]"); check('templates shown as moving previews', n[0]==8 and n[1]>=4 and n[2], n)
        await page.tap('.tiles.two .tile >> nth=0'); await page.wait_for_timeout(1200); await page.screenshot(path=str(ROOT/'out/tpl_open.png'))
        async with page.expect_file_chooser() as fc: await page.tap('text=Use this template')
        await (await fc.value).set_files([str(M/f'act{i}.mp4') for i in (1,2,3)]); await page.wait_for_selector('.asheet >> text=Choose a song',timeout=60000)
        async with page.expect_file_chooser() as fc: await page.tap('.asheet >> text=Choose a song')
        await (await fc.value).set_files(str(M/'drop.wav')); await page.wait_for_function("P.auto && P.auto.tpl==='velocity' && document.getElementById('busy').hidden",timeout=120000)
        r=await E("[P.name,P.aspect,clipsOn(mainTrack().id).length,P.clips.filter(c=>c.autoLayer).length,Home.open]"); check('template built from picked clips and a song', r[0]=='Velocity edit' and r[2]>8 and r[3]==1 and not r[4], r); await page.wait_for_timeout(500); await page.screenshot(path=str(ROOT/'out/tpl_done.png'))
        await page.tap('#toolbar >> text=Auto sync'); await page.tap('.solo button'); await page.wait_for_function("Auto.version===1 && !UI.panel && document.getElementById('busy').hidden",timeout=60000); check('another version keeps the style', await E("P.clips.filter(c=>c.autoLayer).length")==1)
        for t in ('travel','hype','vhs','dream','noir','intro','memories'):
            await E("(id)=>Templates.build(TEMPLATES.find(t=>t.id===id))",t); r=await E("({ok:P.auto.tpl, n:clipsOn(mainTrack().id).length, fit:P.clips.every(sourceFits), gap:clipsOn(mainTrack().id).every((c,i,a)=>!i||Math.abs(c.start-clipEnd(a[i-1]))<1e-3), t:projectDuration(), title:P.clips.some(c=>c.type==='text')})")
            check(f'{t} builds', r['ok']==t and r['n']>3 and r['fit'] and r['gap'], r)
            await E("Player.seek(1.6)"); await page.wait_for_timeout(500); await page.screenshot(path=str(ROOT/f'out/tpl_{t}.png'))
        await E("Projects.fresh().then(()=>{UI.role='main'})"); await page.set_input_files('#fileMedia',[str(M/'clip_a.mp4'),str(M/'clip_b.mov')]); await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===2",timeout=60000)
        await E("UI.role='music'"); await page.set_input_files('#fileAudio',str(M/'drop.wav')); await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===3",timeout=60000)
        await E("window.__sleep=sleep; Tutor.wait=async()=>{await __sleep(60)}")
        for i in range(await E("Learn.LESSONS.length")):
            name=await E("(i)=>{ UI.closePanel(); Player.seek(2); UI.select(null); Learn.start(Learn.LESSONS[i]); return Learn.LESSONS[i].id }",i); cnt,seen=await finish(page); check(f'lesson {name} runs to the end', cnt=='Done', (cnt,seen[-1:]))
            await page.locator('#tutor button').first.tap(); await page.wait_for_timeout(150)
        await E("Home.show()"); await page.wait_for_timeout(700); await page.screenshot(path=str(ROOT/'out/home_learn.png'),full_page=False); await E("document.getElementById('homeBody').scrollTop=9999"); await page.wait_for_timeout(200); await page.screenshot(path=str(ROOT/'out/home_learn2.png')); await E("Learn.all()"); await page.wait_for_timeout(200); await page.screenshot(path=str(ROOT/'out/learn.png'))
        check('no page errors', not page.errors, page.errors[:3]); await b.close()
    summary()
if __name__=='__main__': asyncio.run(main())
