"""Headless classroom and privacy regression tests.

Requires Python Playwright and Chrome. With --sample PATH, supply the CC BY 4.0
Mendeley Data V1 'Download All' archive. Tests decode a licensed clip only in
memory. Never request a physical camera or save a video frame.
"""
import argparse
from contextlib import contextmanager, nullcontext
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import socket
import subprocess
import time
from urllib.request import urlopen
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
OUT = ROOT / '.work'
OUT.mkdir(exist_ok=True)
os.chdir(ROOT)


@contextmanager
def server():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    url = f'http://127.0.0.1:{port}'
    p = subprocess.Popen(['node', 'server.mjs'], env={**os.environ, 'PORT': str(port)})
    try:
        for _ in range(80):
            if p.poll() is not None:
                raise RuntimeError('Local server exited')
            try:
                with urlopen(url, timeout=1) as response:
                    assert 'camera=(self)' in response.headers['Permissions-Policy']
                    break
            except OSError:
                time.sleep(.1)
        yield url
    finally:
        p.terminate()
        p.wait(5)


def sample(path):
    with ZipFile(path) as bundle:
        archive = bundle.read(next(n for n in bundle.namelist() if Path(n).name=='Data.zip'))
    assert sha256(archive).hexdigest() == '8447119933de8032296c1d60dc0ba5f5586fe9cd2d8560c267bd1d53a29c7940'
    with ZipFile(BytesIO(archive)) as data:
        return data.read('Data/video/Taegeuk_1st/Frontal/1st_Frontal.mp4')


def check(browser, url, args):
    page = browser.new_page()
    page.set_default_timeout(20000 if args.deployed else 10000)
    errors, unexpected = [], []
    page.on('pageerror', lambda e: (errors.append(str(e)),print('page error:',str(e))))
    page.on('console', lambda m: print('browser:', m.text[:220]) if m.type=='error' else None)
    def guard(route):
        req = route.request
        if req.url.startswith('https://www.youtube-nocookie.com/embed/'):
            route.fulfill(body='<title>Isolated embed test</title>',content_type='text/html')
        elif req.url.startswith(url+'/') and req.method in ['GET','HEAD']:
            route.continue_()
        else:
            unexpected.append((req.method,req.url[:80]))
            route.abort()
    page.route('**/*',guard)
    page.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Mock','NotAllowedError')}""")
    def shot(name, desktop=False):
        page.mouse.move(0,0)
        page.wait_for_timeout(210)
        page.screenshot(path=OUT/(name+'.png'),full_page=True)
        w,h=page.evaluate('''()=>[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]''')
        print(name, 'overflow:',w,h)
        assert w <= 1 and (not desktop or h <= 1),name
    page.goto(url,timeout=30000)
    if args.deployed:
        assert page.locator('meta[property="og:image"]').get_attribute('content')==url+'/og.png'
        for path in ['/privacy.html','/assets/poses/t8.json','/og.png']:
            assert page.request.get(url+path).ok
        assert page.request.get(url+'/missing-local-file.mp4').status==404
    page.wait_for_selector('#choices button')
    for width,height in [(1366,768),(1920,1080),(390,844),(360,640),(768,1024)]:
        page.set_viewport_size(dict(width=width,height=height))
        desktop=width>=1300
        shot('home'+str(width),desktop)
        page.click('#teacher')
        assert page.evaluate('document.activeElement.id')=='pass'
        shot('settings'+str(width),desktop)
        page.click('#discard')
        page.click('#start')
        page.wait_for_selector('#replay')
        shot('practice'+str(width),desktop)
        page.click('#back')
    page.set_viewport_size(dict(width=1200,height=830))
    hero=page.locator('.hero').bounding_box()
    page.screenshot(path=OUT/'scene.jpg',type='jpeg',quality=96,
                    clip=dict(x=0,y=round(hero['y']+(hero['height']-462)/2),width=1200,height=462))
    if args.scene:
        return
    page.set_viewport_size(dict(width=1366,height=768))
    page.click('#start')
    page.wait_for_selector('#replay')
    page.click('#mode')
    assert page.inner_text('#mode')=='이어서'
    page.click('#mode')
    page.click('#back')
    page.click('#dan')
    shot('dan',True)
    page.click('#watch')
    assert 'youtube-nocookie.com/embed/gvw-q7olP2c' in page.locator('#embed iframe').get_attribute('src')
    page.click('#on')
    page.wait_for_selector('#cameraInfo:text("허용")')
    page.click('#filmMode')
    assert not page.locator('iframe').count()
    page.click('#steps')
    page.locator('[data-index="1"]').click()
    assert page.locator('#count').inner_text().startswith('동작 2 ')
    page.click('#back')
    page.click('#teacher')
    page.click('#all')
    assert page.locator('#save').is_disabled()
    page.click('[data-form=t1]')
    page.fill('#pass','0')
    page.click('#save')
    assert page.locator('#settings').is_visible()
    page.fill('#pass','86')
    page.click('#flow')
    page.focus('#pass')
    page.keyboard.press('Enter')
    page.wait_for_selector('#home')
    assert page.locator('#choices button').count()==1
    page.keyboard.press('Enter')
    page.wait_for_selector('#replay')
    page.click('#run')
    page.wait_for_selector('#count:text("동작 2 /")')
    page.click('#run')
    page.click('#steps')
    page.locator('[data-index="17"]').click()
    page.click('#next')
    assert '0 / 18' in page.inner_text('#content')
    page.click('#close')
    page.click('#back')
    page.goto(url+'/?lesson#class=d1.85.0')
    page.wait_for_selector('#title:text("고려")')
    assert page.locator('#teacher').is_hidden()
    page.click('#start')
    assert page.locator('#mode').is_disabled()
    if args.sample:
        page.click('#loadRef')
        page.set_input_files('#file',dict(name='demo.mp4',mimeType='video/mp4',buffer=sample(args.sample)))
        page.wait_for_selector('#mark:enabled')
        page.evaluate("""async()=>{let v=document.querySelector('#film');await new Promise(r=>{v.onseeked=r;v.currentTime=1.81})}""")
        page.click('#mark')
        page.wait_for_selector('#mark:enabled', timeout=60000)
        print('Local teacher input:',page.inner_text('#fileInfo'))
        assert '1개 동작' in page.inner_text('#fileInfo')
        page.click('#done')
        page.wait_for_selector('#demo')
        page.click('#replay')
        page.wait_for_timeout(300)
        page.click('#replay')
        page.evaluate("""()=>{
          navigator.mediaDevices.getUserMedia=async()=>{
            const src=document.querySelector('#demo')
            const c=document.createElement('canvas')
            c.width=960;c.height=540
            const ctx=c.getContext('2d')
            function render(){ctx.drawImage(src,0,0,960,540);requestAnimationFrame(render)}
            render()
            window.mock=c.captureStream(15)
            return window.mock
          }
        }""")
        page.click('#on')
        page.wait_for_selector('#run:text("비교 시작")',timeout=35000)
        page.wait_for_selector('#camState:text("인식했")',timeout=12000)
        page.click('#run')
        page.wait_for_selector('#run:text("다시 비교")',timeout=20000)
        print('Local comparison:',page.inner_text('#score'),page.inner_text('#parts'))
        assert '—' not in page.inner_text('#score')
        page.click('#back')
        assert page.evaluate("window.mock.getTracks().every(t=>t.readyState==='ended')")
        assert page.evaluate("!document.querySelector('#demo').getAttribute('src')")
    assert not errors,errors
    assert not unexpected,unexpected
    print('Passed. No outbound uploads. YouTube isolated in this test.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--deployed',action='store_true',help='Run against the public production site instead of a local server')
    parser.add_argument('--sample',type=Path)
    parser.add_argument('--lint', action='store_true',help='Use local design and Korean UX linters when installed')
    parser.add_argument('--scene',action='store_true')
    parser.add_argument('--brand',type=Path,help='Local copy of the AppTteul brand directory')
    args=parser.parse_args()
    import sys
    if hasattr(sys.stdout,'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    if args.lint:
        skills=Path.home()/'.codex/skills'
        for script, files in [
            ('design/scripts/diagnose.py',['public']),
            ('toss-ux-writing/scripts/toss_style_lint.py',['public/'+name for name in
             ['app.js','practice.js','index.html','report.js','privacy.html','teacher-file.js']])
        ]:
            if (skills/script).is_file():
                subprocess.run([sys.executable,'-X','utf8','-I',str(skills/script),*files],check=True)
    target = nullcontext('https://poomsae-mirror.vercel.app') if args.deployed else server()
    with target as url, sync_playwright() as playwright:
        browser=playwright.chromium.launch(channel='chrome',headless=True)
        try:
            check(browser,url,args)
        finally:
            browser.close()
    if args.brand:
        subprocess.run(['node','tools/brand.mjs',str(args.brand)],check=True)


if __name__=='__main__':
    main()
