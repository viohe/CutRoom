from common import *
M = ROOT/'media'
CLOUD = """try{localStorage.removeItem('cr.account')}catch(e){}; window.__db=JSON.parse(sessionStorage.getItem('db')||'{}');
const sv=()=>sessionStorage.setItem('db',JSON.stringify(window.__db));
const doc=(p)=>({get:async()=>({exists:p in __db,data:()=>__db[p]}),set:async(d)=>{__db[p]=d;sv()},update:async(d)=>{__db[p]={...__db[p],...d}; sessionStorage.setItem('db',JSON.stringify(__db))},delete:async()=>{delete __db[p];sv()}});
window.claude={use:async(n)=>n==='db'?{doc,collection:(c)=>({get:async()=>({size:Object.keys(__db).filter(k=>k.startsWith(c+'/')).length})})}:n==='user'?{id:async()=>'u_1',isOwner:async()=>true}:null};"""
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b = await p.chromium.launch(args=ARGS)
        for device, tag in (('iPhone 15','15'),('iPhone SE (3rd gen)','se')):
            ctx, page = await new_context(b, "window.__keepHome=1;"+CLOUD, device); E=page.evaluate
            await page.goto(URL); await ready(page)
            check(f'{tag}: sign-up comes first', await page.is_visible('#auth') and 'Welcome to CutRoom' in await page.inner_text('#auth'))
            await page.fill('#authEmail','nope'); await page.tap('#auth button[type=submit]'); check(f'{tag}: a bad email is refused', 'full email' in await page.inner_text('.amsg'))
            await page.fill('#authEmail',' Me@Example.com '); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(500)
            r=await E("[document.getElementById('auth').hidden, JSON.stringify(__db)]"); d=json.loads(r[1])
            check(f'{tag}: account made, email only in the private part', r[0] and d['data/users/u_1/profile']['email']=='me@example.com' and list(d['members/u_1'])==['joined'], r)
            await page.wait_for_selector('.hail .primary', timeout=8000); await page.tap('.hail .primary'); await page.wait_for_timeout(200)
            await page.tap('#tab_me'); await page.wait_for_timeout(300)
            t=await page.inner_text('#homeBody'); check(f'{tag}: Me shows the account and, to the owner, the count', 'me@example.com' in t and 'People signed up' in t and t.split('People signed up')[0].strip().endswith('1'), t[:120])
            await page.tap('text=Log out'); await page.wait_for_timeout(200)
            await page.fill('#authEmail','me@example.com'); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(300); check(f'{tag}: log back in', not await page.is_visible('#auth'))
            await page.tap('#tab_edit'); check(f'{tag}: no montage anywhere', 'ontage' not in await page.inner_text('#home'))
            async with page.expect_file_chooser() as fc: await page.tap('.start.main')
            await (await fc.value).set_files([str(M/'clip_a.mp4')]); await page.wait_for_function("!Home.open && P.clips.length===1 && document.getElementById('busy').hidden", timeout=60000); await page.wait_for_timeout(800)
            # flag button: add, light up, remove
            await E("Player.seek(2)"); await page.wait_for_timeout(200); await page.tap('#btnMarker'); await page.wait_for_timeout(300)
            r=await E("[P.markers.length, document.getElementById('btnMarker').classList.contains('on')]"); await page.tap('#btnMarker'); await page.wait_for_timeout(300)
            r+=await E("[P.markers.length, document.getElementById('btnMarker').classList.contains('on')]"); check(f'{tag}: flag button adds, lights up, removes', r==[1,True,0,False], r)
            await E("UI.select(P.clips[0].id); Player.seek(1)"); await page.wait_for_timeout(200); await page.tap('#btnMarker'); a=await E("marksOf(P.clips[0]).length"); await page.wait_for_timeout(200); await page.tap('#btnMarker'); check(f'{tag}: same on a clip', [a, await E("marksOf(P.clips[0]).length")]==[1,0])
            # removing a marker undoes the sync
            for how in ('sound','video','slip','bend'):
                await E("""(how)=>{ window.__orig=null; Object.assign(P,{markers:[]}); }""", how)
                r=await E("""async (how)=>{ const k=(c)=>JSON.stringify([c.start,c.dur,c.srcIn,c.sp,c.trackId]); const v=P.clips[0]; v.dur=5; v.srcIn=1; P.ripple=true; P.clips=P.clips.filter(c=>c===v||isSound(c)); packMain();
                  if(!P.clips.some(isSound)){ const x=new Float32Array(SR*8); const m=await addAsset(wavBlob([x,x]),'s','audio'); P.clips.push(makeClip({assetId:m.id,trackId:'a1',start:0,dur:8})); }
                  changed(); const s=P.clips.find(isSound), b0=P.clips.map(k), rip=P.ripple; Marks.add(v,1.5); Marks.add(s,how==='sound'?0.5:2);
                  Marks.sync(how, Marks.find(Marks.a), Marks.find(Marks.b)); const mid=P.clips.map(k), hit=Math.abs(Marks.find(Marks.a).t-Marks.find(Marks.b).t);
                  Marks.remove(how==='sound'?Marks.a:Marks.b); const end=P.clips.map(k); for(const c of P.clips) delete c.marks; return [hit<0.003, JSON.stringify(b0)!==JSON.stringify(mid), JSON.stringify(b0)===JSON.stringify(end), rip===P.ripple]; }""", how)
                check(f'{tag}: removing a marker puts back what {how} changed', r==[True]*4, r)
            # projects
            await page.tap('#btnHome'); await page.wait_for_timeout(900); await page.tap('.dots'); await page.tap('.asheet >> text=Rename'); await page.fill('.aform input','Beach'); await page.tap('.aform >> text=Save'); await page.wait_for_timeout(600)
            check(f'{tag}: rename', 'Beach' in await page.inner_text('.recents'))
            await page.tap('.dots'); await page.wait_for_timeout(300); await page.tap('.asheet >> text=Duplicate'); await page.wait_for_timeout(700); check(f'{tag}: duplicate', await page.locator('.recent').count()==2)
            await page.tap('.recent >> text=Beach copy'); await page.wait_for_function("P.name==='Beach copy' && !Home.open && !Loader.busy", timeout=30000); check(f'{tag}: the copy opens with its files', await E("Object.keys(P.assets).every(i=>MEDIA.has(i))"))
            await page.tap('#btnHome'); await page.wait_for_timeout(900)
            await page.tap('[aria-label="Options for Beach copy"]'); await page.wait_for_timeout(300); await page.tap('.arow.red'); await page.wait_for_timeout(400); await page.tap('.arow.red'); await page.wait_for_timeout(1200)
            r=await E("Promise.all([Projects.list(),Store.keys('blobs')]).then(([l,b])=>[l.map(x=>x.p.name),b.length])"); check(f'{tag}: deleting the open one keeps the other and its files', r[0]==['Beach'] and r[1]>0, r)
            await page.reload(); await ready(page); await page.wait_for_timeout(300)
            check(f'{tag}: no sideways scroll', await E("document.documentElement.scrollWidth<=innerWidth"))
            check(f'{tag}: no page errors', not page.errors, page.errors[:3]); await ctx.close()
        # splash on a cold start
        d={k:v for k,v in DEVICES['iPhone 15'].items() if k!='default_browser_type'}; ctx=await b.new_context(**d); page=await ctx.new_page(); await page.goto(URL, wait_until='commit')
        await page.wait_for_function("document.querySelector('#splash.cut')", timeout=30000); await page.wait_for_timeout(200); await page.screenshot(path=str(ROOT/'out/cut.png')); await page.wait_for_function("!document.getElementById('splash')", timeout=5000); check('loading screen plays and leaves', True)
        await b.close()
    summary()
import json
asyncio.run(main())
