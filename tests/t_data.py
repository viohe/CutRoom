from common import *
M = ROOT/'media'
INJECT = """
const F = () => localStorage.getItem('fail') || '';
const k = IDBObjectStore.prototype.getAllKeys, put = IDBObjectStore.prototype.put;
IDBObjectStore.prototype.getAllKeys = function(...a){ if (F()==='read') throw new DOMException('boom','UnknownError'); return k.apply(this,a); };
IDBObjectStore.prototype.put = function(v,key){ if (F()==='quota' && this.name==='blobs') throw new DOMException('full','QuotaExceededError'); return put.call(this,v,key); };
"""
async def add(page, name):
    await page.evaluate("UI.role='main'"); await page.set_input_files('#fileMedia', str(M/name))
    await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length", timeout=60000)
async def reopen(page):
    await page.reload(); await ready(page)
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        ctx, page = await open_page(b, INJECT); E = page.evaluate
        await add(page, 'clip_a.mp4'); await E("edit(()=>{P.name='Keep me'})"); await page.wait_for_timeout(900)
        await E("localStorage.setItem('fail','read')"); await page.reload()
        await page.wait_for_selector('#modal:not([hidden])', timeout=30000)
        check('unreadable storage shows a choice', 'reach your projects' in await page.inner_text('#modalTitle'))
        check('no close button on it', not await page.is_visible('#modalClose'))
        await page.tap('text=Use without saving'); await ready(page)
        check('warns that it is not saving', await page.is_visible('#saveBanner'))
        await E("localStorage.removeItem('fail')"); await reopen(page)
        check('saved project survived the failure', await E("P.name")=='Keep me')
        await E("Store.db.close()"); await E("edit(()=>{P.name='After drop'})"); await page.wait_for_timeout(1200)
        await reopen(page)
        check('edit saved after the database connection dropped', await E("P.name")=='After drop')
        await E("localStorage.setItem('fail','quota')"); await add(page, 'clip_b.mov')
        check('full storage is reported', await page.is_visible('#saveBanner') and 'space' in await page.inner_text('#saveMsg'), await page.inner_text('#saveMsg'))
        await E("localStorage.removeItem('fail')"); await page.wait_for_timeout(700); await reopen(page)
        check('missing file is announced', 'missing' in await page.inner_text('#saveMsg'))
        n = await E("P.clips.length"); await E("UI.role='main'"); await page.set_input_files('#fileMedia', str(M/'clip_b.mov'))
        await page.wait_for_function("document.getElementById('busy').hidden && Object.keys(P.assets).every(i=>MEDIA.has(i))", timeout=60000)
        check('picking it again reconnects it', await E("P.clips.length")==n)
        await page.wait_for_timeout(800); await reopen(page)
        check('and it stays reconnected', await E("Object.keys(P.assets).every(i=>MEDIA.has(i))"))
        page2 = await ctx.new_page(); errs=[]; page2.on('pageerror', lambda e: errs.append(str(e)))
        await page2.goto(URL); await ready(page2); await page.wait_for_timeout(500)
        check('older tab stops saving and says so', await E("Saver.off")=='tab' and 'somewhere else' in await E("document.getElementById('saveMsg').textContent"))
        check('no page errors', not page.errors and not errs, (page.errors+errs)[:3])
        await b.close()
    summary()
asyncio.run(main())
