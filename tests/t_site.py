"""The public website around the app: installing, updates, no connection, saving, and remembering who is signed in.
Accounts themselves are played out in t_social.py and t_social2.py."""
from common import *
from t_social2 import U, POINT, server, http
import json, re, subprocess
SURL = URL.replace('test.html', 'site/index.html'); M = ROOT/'media'
WAIT = "typeof P!=='undefined' && P && !document.getElementById('splash')"
async def main():
    subprocess.run(['/home/claude/beatcut/tests/server/db.sh', 'reset'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); server(down=False, ms=0)
    async with async_playwright() as p:
        DEVICES.update(p.devices); b = await p.chromium.launch(args=ARGS); d = {k: v for k, v in DEVICES['iPhone 15'].items() if k != 'default_browser_type'}
        POINTED = POINT.replace("try{localStorage.setItem('cr.noinstall','1')}catch(e){}", '')
        async def page_of(ctx): page = await ctx.new_page(); page.errors = []; page.on('pageerror', lambda e: page.errors.append(str(e))); return page
        # in Safari: how to install comes first
        ctx = await b.new_context(**d); await ctx.add_init_script(POINTED); page = await page_of(ctx); E = page.evaluate; await page.goto(SURL); await page.wait_for_function(WAIT, timeout=30000)
        check('Safari visitors are shown how to install first', 'Home Screen' in await page.inner_text('#auth h1') and await page.locator('.steps li').count() == 3); await page.screenshot(path=str(ROOT/'out/site_install.png')); await page.tap('text=Not now, use it here'); await page.wait_for_timeout(200); check('then the email', await page.locator('#auth input').count() == 1)
        await page.fill('#authEmail', 'maker@example.com'); await page.tap('#auth button[type=submit]'); await page.wait_for_selector('#authUser'); await page.fill('#authUser', 'maker'); await page.fill('.secret input', 'correct horse 9'); await page.tap('#auth button[type=submit]'); await page.wait_for_function("document.getElementById('auth').hidden", timeout=15000); check('then a username and password, and in', await E("Account.me.h") == 'maker')
        await page.wait_for_selector('.party .pcardbig button'); await page.locator('.party .pcardbig button').last.tap()
        check('nobody gets the owner’s look by signing up', await page.locator('.own, .ownchip').count() == 0)
        for i in range(3): await page.reload(); await page.wait_for_function(WAIT, timeout=20000); await page.wait_for_timeout(700); check(f'remembered on opening again ({i + 1})', not await page.is_visible('#auth') and await E("Net.in") is True)
        await E("localStorage.removeItem('cr.session'); localStorage.removeItem('cr.account')"); await page.reload(); await page.wait_for_function(WAIT, timeout=20000); await page.wait_for_timeout(900); check('even if one of the two places it is kept is cleared', not await page.is_visible('#auth') and await E("Net.in && Account.me.h") == 'maker')
        # a project, and opening again
        await page.tap('#tab_edit')
        async with page.expect_file_chooser() as fc: await page.tap('.start.main')
        await (await fc.value).set_files([str(M/'clip_a.mp4')]); await page.wait_for_function("!Home.open && P.clips.length===1 && document.getElementById('busy').hidden", timeout=60000); await page.wait_for_timeout(900)
        await page.reload(); await page.wait_for_function(WAIT + " && !Loader.busy", timeout=20000); check('reopens with the project', await E("P.clips.length") == 1); await E("Home.hide()")
        await page.tap('#btnHelp'); await page.fill('#askBox', 'how do I use speed ramps'); await page.tap('#aiSend'); await page.wait_for_timeout(200); t = await page.inner_text('#aiLog'); check('Ask answers without the AI', 'Speed' in t and len(t) > 80, t[:90].replace('\n', ' '))
        for q, w in (('how do I post a video', 'Post to CutRoom'), ('change my username', 'Edit profile'), ('how do levels work', 'Points'), ('I forgot my password', 'recovery code'), ('how do I block someone', 'three dots')): await page.fill('#askBox', q); await page.tap('#aiSend'); await page.wait_for_timeout(200); t = await page.locator('#aiLog .msg.ai').last.inner_text(); check(f'and about the community: {q}', w.lower() in t.lower(), t[:140].replace('\n', ' '))
        await page.tap('#aiBack')
        # updates, saving, no connection
        await page.route('**/version.json*', lambda r: r.fulfill(status=200, content_type='application/json', body='{"build":"newer"}')); await E("Home.show()"); await E("document.dispatchEvent(new Event('visibilitychange'))"); await page.wait_for_timeout(700); check('a new version is offered on Home', await page.is_visible('#update'))
        r = await E("(async()=>{ const got=[]; navigator.canShare=()=>true; navigator.share=async(d)=>{got.push(d.files[0].name)}; await saveFile(new Blob(['x'],{type:'video/mp4'}),'a.mp4'); return got })()"); check('saving opens the share sheet with the file', r == ['a.mp4'], r)
        await page.wait_for_function("navigator.serviceWorker.controller", timeout=10000); await page.reload(); await page.wait_for_timeout(1500); await ctx.set_offline(True)
        try: await page.reload(); await page.wait_for_function(WAIT, timeout=20000); ok = True
        except Exception: ok = False
        await page.wait_for_timeout(800); check('opens with no connection, still signed in', ok and not await page.is_visible('#auth')); await E("Home.show('me')"); await page.wait_for_timeout(500); check('and my page is there', '@maker' in await page.inner_text('#homeBody')); check('no page errors', not page.errors, page.errors[:3]); await ctx.close()
        # an edit counts once, even when it was finished without a connection
        ctx = await b.new_context(**d); await ctx.add_init_script(POINT); page = await page_of(ctx); E = page.evaluate; await page.goto(SURL); await page.wait_for_function(WAIT, timeout=30000); await page.tap('text=Log in'); await page.fill('#authLogin', 'maker'); await page.fill('.secret input', 'correct horse 9'); await page.tap('#auth button[type=submit]'); await page.wait_for_function("document.getElementById('auth').hidden", timeout=15000); check('logging in on another phone', await E("Account.me.h") == 'maker')
        await E("Home.hide()"); await page.evaluate(SEED); await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length>=5", timeout=60000); server(down=True); await E("Account.madeEdit()"); await page.wait_for_timeout(500); server(down=False); await E("Account.madeEdit()"); await page.wait_for_timeout(900); await E("Account.madeEdit()"); await page.wait_for_timeout(1500); check('a finished edit counts once', await E("Net.rpc('me').then(m=>m.stats.edits)") == 1); await ctx.close()
        # from the icon: straight to the email; inside another app: told to open Safari
        ctx = await b.new_context(**d); await ctx.add_init_script(POINTED + ";Object.defineProperty(navigator,'standalone',{get:()=>true})"); page = await page_of(ctx); await page.goto(SURL); await page.wait_for_function(WAIT, timeout=30000); check('from the Home Screen icon: straight to the email', await page.is_visible('#authEmail')); await ctx.close()
        ctx = await b.new_context(**{**d, 'user_agent': d['user_agent'] + ' Instagram 300.0'}); await ctx.add_init_script(POINTED); page = await page_of(ctx); await page.goto(SURL); await page.wait_for_function(WAIT, timeout=30000); check('inside another app: open it in Safari', 'Safari' in await page.inner_text('#auth h1')); await ctx.close()
        await b.close()
    summary()
if __name__ == '__main__': asyncio.run(main())
