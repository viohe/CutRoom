from common import *
import json, re
SURL=URL.replace('test.html','site/index.html'); M=ROOT/'media'
members={}; owner=set(); calls=[]; down=[False]
async def fake(route):
    r=route.request; H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
    if down[0]: return await route.abort()
    if r.method=='OPTIONS': return await route.fulfill(status=200,headers=H)
    name=r.url.split('/rpc/')[1]; body=json.loads(r.post_data or '{}'); calls.append((name,r.headers.get('apikey','')[:15],body))
    async def out(s,b): await route.fulfill(status=s,headers=H,content_type='application/json',body=json.dumps(b))
    if name=='join_app': members.setdefault(body['email'],set()).add(body['device']); return await out(200,True)
    if name=='leave_app':
        for e in [e for e,d in members.items() if body['device'] in d]: del members[e]
        return await out(200,True)
    if name=='member_stats': return await out(200,{'total':len(members),'month':len(members),'today':1} if body['device'] in owner else None)
    await out(404,{})
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b=await p.chromium.launch(args=ARGS)
        d={k:v for k,v in DEVICES['iPhone 15'].items() if k!='default_browser_type'}
        # in Safari: install first
        ctx=await b.new_context(**d); await ctx.route('https://etyzwlohovilwtokgmdy.supabase.co/**',fake)
        page=await ctx.new_page(); page.errors=[]; page.on('pageerror',lambda e:page.errors.append(str(e))); E=page.evaluate
        await page.goto(SURL); await page.wait_for_function("!document.getElementById('splash')",timeout=30000)
        check('Safari visitors are shown how to install first', 'Home Screen' in await page.inner_text('#auth h1') and await page.locator('.steps li').count()==3); await page.screenshot(path=str(ROOT/'out/site_install.png'))
        await page.tap('text=Not now, use it here'); await page.wait_for_timeout(200); check('then one box: the email', await page.locator('#auth input').count()==1); await page.screenshot(path=str(ROOT/'out/site_auth.png'))
        async def go(e): await page.fill('#authEmail',e); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(400)
        await go('nope'); check('a half-typed email is explained','full email' in await page.inner_text('.amsg'))
        await go('boss@gmial.com'); check('typos are caught','Did you mean boss@gmail.com' in await page.inner_text('.amsg')); await page.tap('.amsg button'); await page.wait_for_timeout(400)
        check('one tap and in', not await page.is_visible('#auth') and list(members)==['boss@gmail.com'] and calls[0][1].startswith('sb_publishable') and len(calls[0][2]['device'])==40, calls[:1])
        await page.tap('#tab_me'); await page.wait_for_timeout(500); check('nobody but the owner sees the count', not await page.is_visible('.stats'))
        owner.add(calls[0][2]['device']); await page.tap('#tab_edit'); await page.tap('#tab_me'); await page.wait_for_timeout(500); t=await page.inner_text('.stats'); check('the owner sees it', re.search(r'1\s*People signed up',t) is not None, t); await page.screenshot(path=str(ROOT/'out/site_me.png'))
        n=len(calls); await page.reload(); await page.wait_for_function("typeof P!=='undefined' && P && !document.getElementById('splash')",timeout=20000); await page.wait_for_timeout(500); check('checks in once a day, not every time', not [c for c in calls[n:] if c[0]=='join_app'] and not await page.is_visible('#auth'))
        # log out and come back; no connection
        await page.tap('#tab_me'); await page.tap('text=Log out'); await page.wait_for_timeout(200); down[0]=True; await go('fan@example.com'); check('sign-up never waits for a connection', not await page.is_visible('#auth') and len(members)==1)
        down[0]=False; await E("window.dispatchEvent(new Event('online'))"); await page.wait_for_timeout(500); check('and is counted once back online', len(members)==2, list(members))
        await page.tap('text=Delete account'); await page.wait_for_timeout(400); await page.tap('.asheet .arow.red'); await page.wait_for_timeout(500); check('delete removes this phone’s account', 'fan@example.com' not in members and await page.is_visible('#auth'), list(members))
        await go('boss@gmail.com'); check('coming back is the same step', not await page.is_visible('#auth') and 'boss@gmail.com' in members)
        await page.tap('#tab_edit')
        async with page.expect_file_chooser() as fc: await page.tap('.start.main')
        await (await fc.value).set_files([str(M/'clip_a.mp4')]); await page.wait_for_function("!Home.open && P.clips.length===1 && document.getElementById('busy').hidden",timeout=60000); await page.wait_for_timeout(900)
        await page.reload(); await page.wait_for_function("typeof P!=='undefined' && P && !document.getElementById('splash') && !Loader.busy",timeout=20000); check('reopens with the project', await E("P.clips.length")==1)
        await page.tap('#btnHelp'); await page.fill('#askBox','how do I use speed ramps'); await page.tap('#aiSend'); await page.wait_for_timeout(200); t=await page.inner_text('#aiLog'); check('Ask answers without the AI', 'Speed' in t and len(t)>80, t[:90]); await page.tap('#aiBack')
        await page.route('**/version.json*', lambda r: r.fulfill(status=200,content_type='application/json',body='{"build":"newer"}')); await E("Home.show()"); await E("document.dispatchEvent(new Event('visibilitychange'))"); await page.wait_for_timeout(700)
        check('a new version is offered on Home', await page.is_visible('#update'))
        r=await E("(async()=>{ const got=[]; navigator.canShare=()=>true; navigator.share=async(d)=>{got.push(d.files[0].name)}; await saveFile(new Blob(['x'],{type:'video/mp4'}),'a.mp4'); return got })()"); check('saving opens the share sheet with the file', r==['a.mp4'], r)
        await page.wait_for_function("navigator.serviceWorker.controller",timeout=10000); await page.reload(); await page.wait_for_timeout(1500); await ctx.set_offline(True)
        try: await page.reload(); await page.wait_for_function("typeof P!=='undefined' && P && !document.getElementById('splash')",timeout=20000); ok=True
        except Exception as e: ok=False
        check('opens with no connection', ok); check('no page errors', not page.errors, page.errors[:3]); await ctx.close()
        # from the icon: straight to the email; inside another app: told to open Safari
        ctx=await b.new_context(**d); await ctx.add_init_script("Object.defineProperty(navigator,'standalone',{get:()=>true})"); page=await ctx.new_page(); await page.goto(SURL); await page.wait_for_function("!document.getElementById('splash')",timeout=30000); check('from the icon, straight to the email', await page.is_visible('#authEmail')); await ctx.close()
        ctx=await b.new_context(**{**d,'user_agent':d['user_agent']+' Instagram 300.0'}); page=await ctx.new_page(); await page.goto(SURL); await page.wait_for_function("!document.getElementById('splash')",timeout=30000); check('inside another app: open it in Safari', 'in Safari' in await page.inner_text('#auth h1')); await page.screenshot(path=str(ROOT/'out/site_inside.png')); await ctx.close()
        await b.close()
    summary()
if __name__=='__main__': asyncio.run(main())
