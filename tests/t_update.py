"""New versions of the website: instant opening from the phone's copy, and never stuck on an old one."""
from common import *
import http.server, threading, shutil, time, functools
SITE = pathlib.Path(os.environ.get('CR_DIST') or next(str(p) for p in (ROOT.parent/'dist/site', pathlib.Path('/home/claude/beatcut/dist/site')) if p.exists())); PORT = 8799
state = {'build': 'aaaaaaaaaaaa', 'slow': 0}
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=str(SITE), **k)
    def log_message(s, *a): pass
    def do_GET(s):
        path = s.path.split('?')[0]
        if path in ('/', '/index.html'):
            time.sleep(state['slow']); t = (SITE/'index.html').read_text(); import re; t = re.sub(r'"build": "\w+"', '"build": "%s"' % state['build'], t, count=1).encode(); s.send_response(200); s.send_header('content-type', 'text/html; charset=utf-8'); s.send_header('content-length', str(len(t))); s.end_headers(); s.wfile.write(t); return
        if path == '/version.json': b = ('{"build": "%s"}' % state['build']).encode(); s.send_response(200); s.send_header('content-type', 'application/json'); s.send_header('content-length', str(len(b))); s.end_headers(); s.wfile.write(b); return
        super().do_GET()
READY = "typeof P!=='undefined' && P && !document.getElementById('splash')"
async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL_ = f'http://localhost:{PORT}/'
    async with async_playwright() as p:
        DEVICES.update(p.devices); b = await p.chromium.launch(args=ARGS); d = {k: v for k, v in DEVICES['iPhone 15'].items() if k != 'default_browser_type'}
        ctx = await b.new_context(**d); await ctx.add_init_script("try{localStorage.setItem('cr.noinstall','1')}catch(e){}"); page = await ctx.new_page(); page.errors = []; page.on('pageerror', lambda e: page.errors.append(str(e))); E = page.evaluate; build = lambda: E("window.CR_SITE.build")
        await page.goto(URL_); await page.wait_for_function(READY, timeout=30000); await page.wait_for_function("navigator.serviceWorker.controller", timeout=10000); await page.reload(); await page.wait_for_function(READY, timeout=30000); await page.wait_for_timeout(800); check('the phone keeps a copy', await E("caches.open('cutroom-shell').then(c=>c.keys()).then(k=>k.some(r=>new URL(r.url).pathname==='/'))"))
        # a new version while the connection is slow, nobody signed in
        state.update(build='bbbbbbbbbbbb', slow=6); t0 = time.time(); await page.reload(); await page.wait_for_function(READY, timeout=30000); took = time.time() - t0; first = await build(); check('it opens at once from that copy, however slow the connection', first == 'aaaaaaaaaaaa' and took < 5, [first, round(took, 1)])
        await page.wait_for_function("window.CR_SITE && window.CR_SITE.build==='bbbbbbbbbbbb'", timeout=40000); check('and moves to the new version by itself on the sign-up screen', True)
        # signed in and working: offered, not forced
        state.update(slow=0); await E("localStorage.setItem('cr.account',JSON.stringify({email:'a@b.co',h:'someone',l:1,stats:{},joined:'2026-12-24T00:00:00Z'})); localStorage.setItem('cr.session',JSON.stringify({access:'x',refresh:'y',until:Date.now()+9e6,id:'z'}))"); await page.reload(); await page.wait_for_function(READY, timeout=30000); await page.wait_for_timeout(500)
        await page.tap('#tab_templates'); await page.wait_for_timeout(300); state.update(build='cccccccccccc'); await E("document.dispatchEvent(new Event('visibilitychange'))"); await page.wait_for_timeout(1500); check('someone in the middle of something is asked first', await build() == 'bbbbbbbbbbbb' and await page.is_visible('#update')); await page.tap('#update'); await page.wait_for_function("window.CR_SITE && window.CR_SITE.build==='cccccccccccc'", timeout=30000); check('one tap updates, first time', True); await page.wait_for_function(READY, timeout=30000); await page.wait_for_timeout(3500); check('and it stays gone', not await page.is_visible('#update') and await build() == 'cccccccccccc')
        # untouched: swaps by itself, once, even if the address keeps serving the old page
        state.update(build='dddddddddddd'); await page.reload(); await page.wait_for_function("window.CR_SITE && window.CR_SITE.build==='dddddddddddd'", timeout=30000); check('opened and not touched yet: swaps by itself', True); await page.wait_for_function(READY, timeout=30000)
        n = [0]; page.on('framenavigated', lambda f: n.__setitem__(0, n[0] + 1)); await page.route('**/version.json*', lambda r: r.fulfill(status=200, content_type='application/json', body='{"build":"eeeeeeeeeeee"}')); await E("sessionStorage.removeItem('cr.fresh')"); await page.reload(); await page.wait_for_timeout(12000); check('never goes round in circles', n[0] <= 3, n[0])
        state.update(slow=0); await ctx.set_offline(True); await page.reload(); await page.wait_for_function(READY, timeout=20000); check('opens with no connection', True); check('no page errors', not page.errors, page.errors[:3]); await b.close()
    summary()
asyncio.run(main())
