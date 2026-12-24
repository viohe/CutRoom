import asyncio, subprocess, sys, time, base64, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).parent
import os
URL = os.environ.get('CR_URL','http://localhost:8765/test.html')
ARGS = ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']
RESULTS = []
def check(name, ok, detail=''):
    RESULTS.append(ok); print(('PASS ' if ok else 'FAIL ') + name + (f'  [{detail}]' if detail else ''), flush=True)
def summary():
    print(f'{sum(RESULTS)}/{len(RESULTS)} passed')
async def ready(page):
    await page.wait_for_function("typeof P !== 'undefined' && P && P.clips && !document.getElementById('splash') && document.getElementById('busy').hidden && !Saver.hold && !Loader.busy", timeout=60000)
    await page.wait_for_timeout(150); await page.evaluate("typeof Home!=='undefined' && !window.__keepHome && Home.hide()")
DEVICES = {}
ACCOUNT = "try{ if(!window.__noAccount) localStorage.setItem('cr.account', JSON.stringify({email:'test@example.com',joined:1})); sessionStorage.setItem('cr.seen','1'); }catch(e){}"
async def new_context(browser, init=None, device='iPhone 15'):
    d = {k:v for k,v in DEVICES[device].items() if k != 'default_browser_type'}
    ctx = await browser.new_context(**d)
    await ctx.add_init_script(ACCOUNT)
    if init: await ctx.add_init_script(init)
    page = await ctx.new_page()
    page.errors = []
    page.on('pageerror', lambda e: page.errors.append(str(e)))
    return ctx, page
async def open_page(browser, init=None):
    ctx, page = await new_context(browser, init)
    await page.goto(URL); await ready(page)
    return ctx, page
async def save_blob(page, expr, path):
    b64 = await page.evaluate("""async (expr) => { const blob = await eval(expr); const u = new Uint8Array(await blob.arrayBuffer()); let s=''; for (let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); }""", expr)
    pathlib.Path(path).write_bytes(base64.b64decode(b64))
def probe(path):
    r = subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_name,codec_type,width,height,duration,nb_frames,r_frame_rate','-of','compact=p=0',str(path)], capture_output=True, text=True)
    return r.stdout.strip().replace('\n',' || ')
def decode_errors(path):
    return subprocess.run(['ffmpeg','-v','error','-i',str(path),'-f','null','-'], capture_output=True, text=True).stderr.strip()
def pcm(path):
    import array
    r = subprocess.run(['ffmpeg','-v','error','-i',str(path),'-map','0:a','-f','s16le','-ac','2','-ar','48000','-'], capture_output=True)
    a = array.array('h'); a.frombytes(r.stdout); return a

SEED = """async () => {
  const files = [];
  const pic = (i) => new Promise((r) => { const c=document.createElement('canvas'); c.width=1080; c.height=1920; const g=c.getContext('2d'); g.fillStyle=['#c33','#3c6','#36c','#cc3'][i]; g.fillRect(0,0,1080,1920); g.fillStyle='#fff'; g.font='300px sans-serif'; g.fillText(i,400,900); c.toBlob(b=>r(new File([b],'pic'+i+'.jpg',{type:'image/jpeg'})),'image/jpeg'); });
  for (let i=0;i<4;i++) files.push(await pic(i));
  await importFiles(files,'main');
  const x = new Float32Array(SR*16); for (let i=0;i<x.length;i++) { const u=(i/SR)%0.5; x[i]=Math.sin(2*Math.PI*(u<0.1?90:220)*u)*Math.exp(-u*12)*0.9; }
  await importFiles([new File([wavBlob([x,x])],'song.wav',{type:'audio/wav'})],'music');
}"""
async def seed(page):
    await page.evaluate(SEED)
    await page.wait_for_function("document.getElementById('busy').hidden && P.clips.length>=5", timeout=60000)
    await page.evaluate("hist.undo.length=0; UI.refresh()")

# ----- fingers: real touch events, as the phone sends them
async def finger(page, pts, hold=0, steps=8):
    """drag one finger through the points"""
    cdp = getattr(page, '_cdp', None) or await page.context.new_cdp_session(page); page._cdp = cdp
    t = lambda x, y: [{'x': x, 'y': y, 'id': 1}]
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': t(*pts[0])})
    if hold: await page.wait_for_timeout(hold)
    for a, b in zip(pts, pts[1:]):
        for i in range(1, steps + 1):
            await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': t(a[0] + (b[0] - a[0]) * i / steps, a[1] + (b[1] - a[1]) * i / steps)}); await page.wait_for_timeout(8)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await page.wait_for_timeout(80)
async def two(page, a0, b0, a1, b1, steps=8):
    """move two fingers at once"""
    cdp = getattr(page, '_cdp', None) or await page.context.new_cdp_session(page); page._cdp = cdp
    at = lambda i: [{'x': a0[0] + (a1[0] - a0[0]) * i / steps, 'y': a0[1] + (a1[1] - a0[1]) * i / steps, 'id': 1}, {'x': b0[0] + (b1[0] - b0[0]) * i / steps, 'y': b0[1] + (b1[1] - b0[1]) * i / steps, 'id': 2}]
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': at(0)[:1]}); await cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': at(0)})
    for i in range(1, steps + 1): await cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': at(i)}); await page.wait_for_timeout(8)
    await cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); await page.wait_for_timeout(80)
