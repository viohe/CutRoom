from common import *
M = ROOT/'media'
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        async def project(init=None, url=URL):
            ctx, page = await new_context(b, init); E = page.evaluate
            await page.goto(url); await ready(page) if url==URL else await page.wait_for_timeout(2500)
            await E("UI.role='main'"); await page.set_input_files('#fileMedia', [str(M/'clip_a.mp4'), str(M/'clip_b.mov')])
            await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length===2", timeout=60000)
            await page.wait_for_timeout(1500)
            return ctx, page, E
        STATE = "({c:P.clips.length, m:MEDIA.size, a:[...MEDIA.values()].filter(r=>r.audio||r.lazy).length, busy:!document.getElementById('busy').hidden})"
        LIT = """(async()=>{ Player.dirty=true; await new Promise(r=>setTimeout(r,600)); Player.draw(); const g=Player.r.gl, w=g.drawingBufferWidth, hh=g.drawingBufferHeight, px=new Uint8Array(w*hh*4); g.readPixels(0,0,w,hh,g.RGBA,g.UNSIGNED_BYTE,px); let s=0; for(let i=0;i<px.length;i+=400) s+=px[i]+px[i+1]+px[i+2]; return s; })()"""
        ctx, page, E = await project()
        for n in (1,2,3):
            await page.reload(); await ready(page); await page.wait_for_timeout(1500)
            r = await E(STATE); lit = await E(LIT)
            check(f'reopen {n}: files, sound and picture are back', r=={'c':2,'m':2,'a':2,'busy':False} and lit>0, (r, lit))
        await ctx.close()
        # a project stored by the published version (whole Files in storage)
        ctx, page, E = await project(url=URL.replace('test.html','prev.html'))
        await page.goto(URL); await ready(page)
        r = await E(STATE); kinds = await E("Store.keys('blobs').then(async k=>[k.filter(x=>x.includes('#')).length, (await Promise.all(k.filter(x=>!x.includes('#')).map(x=>Store.get('blobs',x)))).filter(v=>v instanceof Blob).length])")
        check('the published version\'s project opens and is re-stored safely', r=={'c':2,'m':2,'a':2,'busy':False} and kinds[0]>=2 and kinds[1]==0, (r, kinds))
        await ctx.close()
        # each thing that could stall on a phone: the editor must stay usable
        faults = {
          'sound decoding never answers': "OfflineAudioContext.prototype.decodeAudioData=function(){return new Promise(()=>{})};",
          'video never reports its size': "Object.defineProperty(HTMLMediaElement.prototype,'readyState',{get(){return 0}});",
          'storage read of files never answers': "const g=IDBObjectStore.prototype.get; IDBObjectStore.prototype.get=function(k){ if(this.name==='blobs') return {result:null}; return g.call(this,k)}; const t=IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction=function(s,m){ if(s==='blobs') return {objectStore:()=>({name:'blobs',get:()=>({})})}; return t.call(this,s,m)};",
        }
        for name, js in faults.items():
            ctx, page, E = await project()
            await page.add_init_script(js); await page.reload()
            await page.wait_for_function("typeof P!=='undefined' && P && P.clips.length===2", timeout=30000)
            await page.tap('#btnProject'); ok = await page.is_visible('#modalBody >> text=New project'); await page.tap('#modalClose')
            check(f'{name}: timeline is there and buttons work at once', ok and await E("document.getElementById('busy').hidden"))
            await ctx.close()
        # videos blocked until a touch (Low Power Mode / in-app browser)
        ctx, page, E = await project()
        await page.add_init_script("const pl=HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play=function(){ if(!navigator.userActivation.isActive) return Promise.reject(new DOMException('no','NotAllowedError')); return pl.call(this)};")
        await page.reload(); await ready(page); await page.tap('#ruler'); await page.wait_for_timeout(500); await page.tap('#ruler'); await page.wait_for_timeout(1500)
        dbg = await E("Pool.items.map(i=>[i.unlocked,i.v.readyState,i.v.paused])"); check('a touch wakes the videos', await E("Pool.items.length>0 && Pool.items.every(i=>i.unlocked)") and await E(LIT)>0, (dbg, await E(LIT)))
        # a load that killed the page last time
        await E("localStorage.setItem('cutroom-loading', P.id)"); await page.reload(); await page.wait_for_selector('#modalBody button >> text=Start a new project')
        await page.tap('#modalBody button >> text=Start a new project'); await ready(page)
        check('a load that crashed offers a fresh start and keeps the old one', await E("P.clips.length")==0 and await E("Projects.list().then(l=>l.length)")==1 and await E("Store.keys('blobs').then(k=>k.length)")>=4)
        check('report has the details', 'loaded' in await E("Loader.report()"))
        check('no page errors', not page.errors, page.errors[:3]); await ctx.close()
        await b.close()
    summary()
asyncio.run(main())
