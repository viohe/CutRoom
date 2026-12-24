import re,pathlib
from playwright.sync_api import sync_playwright
src=(pathlib.Path(__file__).parent / 'src' / '09a-brand.js').read_text().split('const LOGO = (id) => `',1)[1].split('`;',1)[0].replace('${id}','s')
out=pathlib.Path(__file__).parent / 'site'
full=src.replace('rx="28"','rx="0"')
with sync_playwright() as p:
    b=p.chromium.launch()
    def shot(svg,size,name,scale=1,bg='transparent'):
        pg=b.new_page(viewport={'width':size,'height':size}); pg.set_content(f'<style>html,body{{margin:0;background:{bg}}}svg{{display:block;width:{size}px;height:{size}px;stroke-linecap:butt;stroke-linejoin:round}}</style>'+svg); pg.screenshot(path=str(out/name),omit_background=True); pg.close()
    shot(full,180,'apple-touch-icon.png'); shot(src,192,'icon-192.png'); shot(src,512,'icon-512.png')
    mask=full.replace('<g fill="none" stroke="#17110a"','<g transform="translate(12 12) scale(.8)" fill="none" stroke="#17110a"'); shot(mask,512,'icon-maskable.png')
    # cover picture for the link
    pg=b.new_page(viewport={'width':1200,'height':630}); pg.set_content(f'<style>body{{margin:0;height:630px;background:radial-gradient(70% 90% at 50% 40%,#2f1f08,#0a0a0c 75%);display:flex;align-items:center;justify-content:center;gap:48px;font:800 120px -apple-system,Inter,sans-serif;color:#fff;letter-spacing:-.03em}}svg{{width:230px;height:230px;stroke-linecap:butt}}i{{font-style:normal;color:#ffb02e}}</style>{src}<div>Cut<i>Room</i></div>'); pg.screenshot(path=str(out/'cover.png'))
