#!/usr/bin/env python3
"""Concatenate src/ into dist/cutroom.html (published) and dist/test.html (same page inside the artifact wrapper)."""
import pathlib
root = pathlib.Path(__file__).parent
src, dist = root / 'src', root / 'dist'
dist.mkdir(exist_ok=True)
logo = (src / '09a-brand.js').read_text().split('const LOGO = (id) => `', 1)[1].split('`;', 1)[0].replace('${id}', 's')
js = ''.join(p.read_text() for p in sorted(src.glob('[0-9]*.js')))
page = ((src / 'head.html').read_text() + '<style>\n' + ''.join(p.read_text() for p in sorted(src.glob('styles*.css'))) + '</style>\n'
        + (src / 'body.html').read_text().replace('@LOGO@', logo) + '\n<script>\n' + js + '</script>\n')
(dist / 'cutroom.html').write_text(page)
wrapper = (src / 'wrapper.html').read_text().strip()
(dist / 'test.html').write_text(wrapper + '\n' + page + '</body></html>\n')
import shutil as _s; _s.copy(root / 'site' / 'cover.png', dist / 'thumb.png')
print('built', len(page), 'bytes')

# ---- the public website (its own folder of files, served as they are)
import hashlib, json, shutil, sys
site = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else dist / 'site'
site.mkdir(parents=True, exist_ok=True)
build = hashlib.sha256(page.encode()).hexdigest()[:12]
conf = {'url': 'https://etyzwlohovilwtokgmdy.supabase.co', 'key': 'sb_publishable_svfZcq8LfoD5Db6BodiJeg_aSntxvoB', 'build': build}
head = ('<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="apple-touch-icon.png"><link rel="icon" href="icon-192.png">'
        '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="CutRoom">'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="theme-color" content="#0a0a0c">'
        '<meta name="description" content="CutRoom is a professional video editor that runs on your phone.">'
        '<script>window.CR_SITE=' + json.dumps(conf) + '</script>')
(site / 'index.html').write_text(wrapper.replace('<html>', '<html lang="en">').replace('</head>', head + '</head>') + '\n' + page + '</body></html>\n')
(site / 'version.json').write_text(json.dumps({'build': build}))
for f in (root / 'site').iterdir():
    shutil.copy(f, site / f.name)
(site / '.nojekyll').write_text('')
print('site build', build)
