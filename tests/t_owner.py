"""Inside Claude: the account comes back by itself, and only the owner gets the owner's look."""
from common import *
import json
def claude(owner, profile, wait=250, cached=False, hang=False):
    """a stand-in for window.claude; what it stores survives a reload in sessionStorage"""
    return """(()=>{ try{ sessionStorage.setItem('cr.seen','1') }catch(e){}
      const W=%d, OWNER=%s, HANG=%s; let first=%s; const later=(v)=>new Promise(r=>HANG?0:setTimeout(()=>r(v),W));
      const box=()=>JSON.parse(sessionStorage.getItem('fake')||'%s'), put=(b)=>sessionStorage.setItem('fake',JSON.stringify(b)); window.__calls=[];
      const doc=(p)=>({ get:()=>{ const c=first; first=false; const d=c?undefined:box()[p]; return later({exists:!!d,data:()=>d&&Object.freeze({...d}),metadata:{fromCache:c}}); }, set:(d)=>{ __calls.push(['set',p,d]); const b=box(); b[p]=d; put(b); return later(); }, update:(d)=>{ __calls.push(['update',p,d]); const b=box(); b[p]={...b[p],...d}; put(b); return later(); }, delete:()=>{ __calls.push(['delete',p]); const b=box(); delete b[p]; put(b); return later(); } });
      const user={ id:()=>later('u_me'), isOwner:()=>later(OWNER) }, db={ doc, collection:(c)=>({ get:()=>later({size:Object.keys(box()).filter(k=>k.startsWith(c+'/')).length}) }) };
      window.claude={ use:(n)=>later(n==='db'?db:n==='user'?user:null) }; })()""" % (wait, str(owner).lower(), str(hang).lower(), str(cached).lower(), json.dumps(profile))
async def visit(b, init, seen=False, device='iPhone 15'):
    d = {k: v for k, v in DEVICES[device].items() if k != 'default_browser_type'}; ctx = await b.new_context(**d); await ctx.add_init_script(init); page = await ctx.new_page(); page.errors = []; page.on('pageerror', lambda e: page.errors.append(str(e)))
    await page.goto(URL); await page.wait_for_function("!document.getElementById('splash')", timeout=30000); return ctx, page
MINE = {'data/users/u_me/profile': {'email': 'maker@example.com', 'joined': 1798149136586}, 'members/u_me': {'joined': 1798149136586}}
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices); b = await p.chromium.launch(args=ARGS); shot = lambda page, n: page.screenshot(path=str(ROOT/f'out/own_{n}.png'))
        # the owner, on a phone that has forgotten everything
        ctx, page = await visit(b, claude(True, MINE, 900)); E = page.evaluate; await shot(page, '1_opening'); check('while it looks, it doesn’t ask to sign up', await page.is_visible('#auth') and await page.locator('#authEmail').count() == 0)
        await page.wait_for_function("document.getElementById('auth').hidden", timeout=9000); check('the account comes back by itself', await E("Account.me.email") == 'maker@example.com')
        await page.wait_for_selector('.hail', timeout=9000); await page.wait_for_timeout(900); await shot(page, '2_hail'); await page.tap('.hail .primary'); await page.wait_for_timeout(1200); check('the welcome is remembered with the account', ['update', 'data/users/u_me/profile', {'hailed': True}] in await E("__calls"))
        check('the owner mark is on the home screen', await page.locator('.ownchip').count() == 1); await shot(page, '3_home'); await page.tap('.ownchip'); await page.wait_for_selector('.stats:visible', timeout=9000); await page.wait_for_timeout(300); await shot(page, '4_me'); check('title, badge and level infinity', await page.locator('.owncard .pill.own').count() == 1 and await page.locator('.owncard .badge.own').count() == 1 and await page.locator('.owncard .lv.own').count() == 1 and '1' in await page.inner_text('.stats'))
        check('nothing sticks out', await E("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('.owncard *')].every(e=>e.getBoundingClientRect().right<=innerWidth+1||e.closest('.ownsky'))"))
        await page.reload(); await page.wait_for_function("!document.getElementById('splash')"); await page.wait_for_timeout(3200); check('opened again: straight in, marked, no second welcome', not await page.is_visible('#auth') and await page.locator('.ownchip').count() == 1 and await page.locator('.hail').count() == 0)
        await E("localStorage.clear(); Store.del('kv','account')"); await page.reload(); await page.wait_for_function("!document.getElementById('splash')"); await page.wait_for_timeout(6000); check('even after the phone forgets again', not await page.is_visible('#auth') and await page.locator('.ownchip').count() == 1 and await page.locator('.hail').count() == 0)
        await page.tap('#tab_me'); await page.wait_for_timeout(400); await page.tap('text=Log out'); await page.wait_for_timeout(500); check('logging out asks who you are next time', await page.is_visible('#authEmail')); await page.reload(); await page.wait_for_function("!document.getElementById('splash')"); await page.wait_for_timeout(1500); check('and stays logged out', await page.is_visible('#authEmail'))
        await page.fill('#authEmail', 'maker@example.com'); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(3500); check('signing back in brings the owner back', not await page.is_visible('#auth') and await page.locator('.ownchip').count() == 1 and await page.locator('.hail').count() == 0); check('no page errors', not page.errors, page.errors[:3]); await ctx.close()
        # anyone else
        ctx, page = await visit(b, claude(False, {})); await page.wait_for_timeout(1800); check('someone new is asked for an email', await page.is_visible('#authEmail')); await page.fill('#authEmail', 'maker@example.com'); await page.tap('#auth button[type=submit]'); await page.wait_for_timeout(2500); await page.tap('#tab_me'); await page.wait_for_timeout(1500)
        check('using the owner’s email gives them nothing', await page.locator('.ownchip, .owncard, .pill.own, .lv.own, .badge.own, .hail').count() == 0 and await page.locator('.stats:visible').count() == 0); await shot(page, '5_other')
        await page.evaluate("localStorage.setItem('cr.account', JSON.stringify({email:'x@example.com',joined:1,synced:true,owner:true,r:'owner'})); localStorage.setItem('cr.hailed','1')"); await page.reload(); await page.wait_for_function("!document.getElementById('splash')"); await page.wait_for_timeout(2500); await page.tap('#tab_me'); await page.wait_for_timeout(800); check('nor does editing what the phone keeps', await page.locator('.ownchip, .owncard, .pill.own').count() == 0); check('no page errors', not page.errors, page.errors[:3]); await ctx.close()
        # slow, cached and silent answers
        ctx, page = await visit(b, claude(True, MINE, 300, cached=True)); await page.wait_for_function("document.getElementById('auth').hidden", timeout=9000); check('an empty copy from last time isn’t believed', await page.evaluate("Account.me.email") == 'maker@example.com'); await ctx.close()
        ctx, page = await visit(b, claude(True, MINE, 3300)); await page.wait_for_selector('#authEmail', timeout=15000); await page.wait_for_function("document.getElementById('auth').hidden", timeout=15000); check('a very slow answer still lets them in', await page.evaluate("Account.me.email") == 'maker@example.com'); await ctx.close()
        ctx, page = await visit(b, claude(True, MINE, hang=True)); await page.wait_for_timeout(9000); check('no answer at all: the form, never a dead end', await page.is_visible('#authEmail')); await ctx.close()
        ctx, page = await visit(b, claude(True, MINE), device='iPhone SE (3rd gen)'); await page.wait_for_selector('.hail', timeout=9000); await page.wait_for_timeout(900); await shot(page, '6_hail_se'); await page.tap('.hail .primary'); await page.tap('#tab_me'); await page.wait_for_timeout(1200); await shot(page, '7_me_se'); await ctx.close()
        await b.close()
    summary()
asyncio.run(main())
