import sys, asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width':1600,'height':900})
        errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        await pg.goto('file:///home/claude/SPR/index.html')
        await pg.wait_for_timeout(800)
        n = await pg.evaluate("document.getElementById('counter').textContent")
        total = int(n.split('/')[-1])
        print('steps', total)
        want = [int(x) for x in sys.argv[1:]] if len(sys.argv)>1 else list(range(1,total+1))
        for i in range(1,total+1):
            await pg.goto(f'file:///home/claude/SPR/index.html#{i}')
            await pg.reload()
            await pg.wait_for_timeout(250)
            t = await pg.evaluate("document.querySelector('#card h2').textContent")
            print(i, t)
            if i in want:
                await pg.screenshot(path=f'/tmp/shot_{i:02d}.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
