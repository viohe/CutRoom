#!/usr/bin/env python3
"""Concatenate src/ into dist/cutroom.html (published) and dist/test.html (same page inside the artifact wrapper)."""
import pathlib
root = pathlib.Path(__file__).parent
src, dist = root / 'src', root / 'dist'
dist.mkdir(exist_ok=True)
logo = (src / '09a-brand.js').read_text().split('const LOGO = (id) => `', 1)[1].split('`;', 1)[0].replace('${id}', 's')
js = ''.join(p.read_text() for p in sorted(src.glob('[0-9]*.js')))
page = ((src / 'head.html').read_text() + '<style>\n' + (src / 'styles.css').read_text() + '</style>\n'
        + (src / 'body.html').read_text().replace('@LOGO@', logo) + '\n<script>\n' + js + '</script>\n')
(dist / 'cutroom.html').write_text(page)
wrapper = (src / 'wrapper.html').read_text().strip()
(dist / 'test.html').write_text(wrapper + '\n' + page + '</body></html>\n')
print('built', len(page), 'bytes')
