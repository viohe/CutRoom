from common import *
FAKE = """window.claude = { use: async (n) => n !== 'sample' ? null : async (turns, opts) => { window.__turns = turns; if (window.__fail) throw {code: window.__fail}; opts.onText({text:'Tap Speed'}); return {text:'Tap Speed, then drag a dot.'}; } };"""
async def main():
    async with async_playwright() as p:
        DEVICES.update(p.devices)
        b = await p.chromium.launch(args=ARGS)
        for device in ['iPhone SE (3rd gen)', 'iPhone 15']:
            ctx, page = await open_page(b, FAKE) if False else await new_context(b, FAKE, device)
            await page.goto(URL); await ready(page); E = page.evaluate
            w = await E("[document.querySelector('.top').scrollWidth, document.querySelector('.top').clientWidth, document.getElementById('btnExport').getBoundingClientRect().right, innerWidth]")
            check(f'{device}: top bar fits', w[0]<=w[1] and w[2]<=w[3], w)
            await page.tap('#btnHelp'); await page.fill('#askBox', 'how do I slow a clip'); await page.tap('#aiSend'); await page.wait_for_timeout(500)
            check(f'{device}: question is answered', 'drag a dot' in await page.inner_text('.chat'))
            r = await E("({n:__turns.length, rules:__turns[0].content.includes('BOTTOM TOOLBAR') && __turns[0].content.includes('Whip left'), q:__turns[__turns.length-1].content, size:__turns[0].content.length})")
            check(f'{device}: the guide and the screen state are sent', r['rules'] and 'nothing selected' in r['q'], r['q'])
            await E("window.__fail='not_granted'"); await page.fill('#askBox', 'again'); await page.tap('#aiSend'); await page.wait_for_timeout(400)
            check(f'{device}: a refusal is explained', 'turned the AI off' in await page.inner_text('.chat'))
            await page.screenshot(path=str(ROOT/'out/help.png'))
            check(f'{device}: no page errors', not page.errors, page.errors[:3]); await ctx.close()
        await b.close()
    summary()
asyncio.run(main())
