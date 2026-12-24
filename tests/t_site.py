from common import *
import json, re
SURL='http://localhost:8765/site/index.html'; M=ROOT/'media'
users={}; toks={}; calls=[]
async def fake(route):
    r=route.request; H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
    if r.method=='OPTIONS': return await route.fulfill(status=200,headers=H)
    path=r.url.split('.co',1)[1]; body=json.loads(r.post_data or '{}'); calls.append((path, r.headers.get('apikey','')[:15]))
    async def out(s,b): await route.fulfill(status=s,headers=H,content_type='application/json',body=json.dumps(b) if b is not None else '')
    def ses(e): t='t%d'%(len(toks)+1); toks[t]=e; return {'access_token':t,'refresh_token':'r'+t,'expires_in':3600,'user':{'email':e,'created_at':'2026-12-24T19:00:00Z'}}
    if path.startswith('/auth/v1/signup'):
        if body['email'] in users: return await out(422,{'code':422,'error_code':'user_already_exists','msg':'User already registered'})
        users[body['email']]=body['password']; return await out(200, ses(body['email']))
    if 'grant_type=password' in path:
        return await out(200,ses(body['email'])) if users.get(body['email'])==body['password'] else await out(400,{'error_code':'invalid_credentials','msg':'x'})
    if 'refresh_token' in path: return await out(200,ses(toks[body['refresh_token'][1:]]))
    e=toks.get(r.headers.get('authorization','')[7:])
    if path.endswith('user_count'): return await out(200,len(users) if e=='boss@example.com' else None)
    if path.endswith('delete_me'): users.pop(e,None); return await out(204,None)
    if path.endswith('logout'): return await out(204,None)
    await out(404,{})
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b=await p.chromium.launch(args=ARGS)
        d={k:v for k,v in DEVICES['iPhone 15'].items() if k!='default_browser_type'}
        ctx=await b.new_context(**d); await ctx.route('https://etyzwlohovilwtokgmdy.supabase.co/**',fake)
        page=await ctx.new_page(); page.errors=[]; page.on('pageerror',lambda e:page.errors.append(str(e))); E=page.evaluate
        await page.goto(SURL); await page.wait_for_function("!document.getElementById('splash')",timeout=30000)
        async def go(e,pw): await page.fill('#authEmail',e); await page.fill('#authPass',pw); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(400)
        await page.screenshot(path=str(ROOT/'out/site_auth.png'))
        await go('boss@example.com','short'); check('short password refused', 'at least 8' in await page.inner_text('.amsg'))
        await go('boss@example.com','longenough1'); check('sign up works, straight in', not await page.is_visible('#auth') and 'boss@example.com' in users and calls[0][1].startswith('sb_publishable'), calls[:1])
        await page.tap('#tab_me'); await page.wait_for_timeout(500); t=await page.inner_text('#homeBody'); check('owner sees the count', re.search(r'People signed up\s*1',t) is not None, t[:90])
        await page.tap('text=Log out'); await page.wait_for_timeout(300); await go('boss@example.com','wrongpass1'); check('wrong password refused','don’t match' in await page.inner_text('.amsg'))
        await page.tap('text=Create a new account'); await go('boss@example.com','longenough1'); check('existing email is told to log in','already an account' in await page.inner_text('.amsg'))
        await go('fan@example.com','fanfanfan1'); await page.tap('#tab_me'); await page.wait_for_timeout(500); check('others never see the count','People signed up' not in await page.inner_text('#homeBody') and len(users)==2)
        await E("Site.ses.until=0"); await page.tap('text=Delete account'); await page.wait_for_timeout(400); await page.tap('.asheet .arow.red'); await page.wait_for_timeout(600)
        check('delete erases only that account, even after the login aged', list(users)==['boss@example.com'] and await page.is_visible('#auth'), users)
        await page.tap('text=I already have an account'); await go('boss@example.com','longenough1'); check('log in works', not await page.is_visible('#auth'))
        # edit, reload: signed in, project there
        await page.tap('#tab_edit')
        async with page.expect_file_chooser() as fc: await page.tap('.start.main')
        await (await fc.value).set_files([str(M/'clip_a.mp4')]); await page.wait_for_function("!Home.open && P.clips.length===1 && document.getElementById('busy').hidden",timeout=60000); await page.wait_for_timeout(900)
        await page.reload(); await ready(page); check('reopens signed in with the project', not await page.is_visible('#auth') and await E("P.clips.length")==1)
        # AI without Claude
        await page.tap('#btnHelp'); await page.fill('#askBox','how do I use speed ramps'); await page.tap('#aiSend'); await page.wait_for_timeout(200); t=await page.inner_text('#aiLog'); check('Ask answers from the guide', 'Speed' in t and len(t)>80, t[:120]); await page.screenshot(path=str(ROOT/'out/site_ai.png')); await page.tap('#aiBack')
        # update notice
        await page.route('**/version.json*', lambda r: r.fulfill(status=200,content_type='application/json',body='{"build":"newer"}')); await E("Home.show()"); await E("document.dispatchEvent(new Event('visibilitychange'))"); await page.wait_for_timeout(700)
        check('a new version is offered on Home', await page.is_visible('#update')); await page.screenshot(path=str(ROOT/'out/site_update.png'))
        # save to Photos
        r=await E("(async()=>{ const got=[]; navigator.canShare=()=>true; navigator.share=async(d)=>{got.push(d.files[0].name)}; await saveFile(new Blob(['x'],{type:'video/mp4'}),'a.mp4'); return got })()"); check('saving opens the share sheet with the file', r==['a.mp4'], r)
        await page.wait_for_function("navigator.serviceWorker.controller",timeout=10000); await page.reload(); await ready(page); await ctx.set_offline(True)
        try: await page.reload(); await page.wait_for_function("typeof P!=='undefined' && P && !document.getElementById('splash')",timeout=20000); ok=True
        except Exception as e: ok=False
        check('opens with no connection', ok)
        check('no page errors', not page.errors, page.errors[:3]); await b.close()
    summary()
asyncio.run(main())
