"""Headless classroom and privacy regression tests.

Requires Python Playwright and Chrome. With --sample PATH, supply the CC BY 4.0
Mendeley Data V1 'Download All' archive. The separate local --flow suite uses
FFmpeg to prepare temporary fake camera files and saves classroom screenshots
under .work/round2. Neither suite needs a physical camera.
"""
import argparse
from contextlib import contextmanager, nullcontext
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import re
import socket
import subprocess
from tempfile import TemporaryDirectory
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
        page.wait_for_selector('#whole', state='visible')
        page.click('#whole')
        page.wait_for_selector('#slow', state='visible')
        assert page.is_checked('#mirror')
        assert page.locator('#overlay[type="checkbox"]').is_visible()
        page.wait_for_selector('#cameraInfo:text("허용")')
        page.click('#back')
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
    assert page.is_checked('#allowUpper')
    page.uncheck('#allowUpper')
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
    assert page.evaluate("localStorage.getItem('poomsae.class.v1')") == 't1.86.1.0'
    page.keyboard.press('Enter')
    page.wait_for_selector('#replay')
    page.wait_for_selector('#cameraInfo:text("허용")')
    page.click('#steps')
    page.locator('[data-index="17"]').click()
    page.click('#next')
    assert '0 / 18' in page.inner_text('#content')
    assert '카메라가 꺼져' in page.inner_text('#content')
    page.click('#restart')
    page.wait_for_selector('#cameraInfo:text("허용")')
    page.click('#back')
    page.goto(url+'/?lesson#class=d1.85.0')
    page.wait_for_selector('#title:text("고려")')
    assert page.locator('#teacher').is_hidden()
    page.click('#start')
    assert page.locator('#mode').is_disabled()
    if args.sample:
        page.click('#loadRef')
        page.set_input_files('#file',dict(name='demo.mp4',mimeType='video/mp4',buffer=sample(args.sample)))
        page.wait_for_selector('#mark:enabled', timeout=60000)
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
        page.wait_for_selector('#camState:text("전신이 보여요")',timeout=12000)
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


@contextmanager
def flow_page(browser, url, width, height, camera_error=None):
    context = browser.new_context(viewport=dict(width=width, height=height),
                                  service_workers='block')
    errors, unexpected = [], []

    def guard(route):
        req = route.request
        if req.method == 'GET' and req.url.startswith(url + '/'):
            route.continue_()
        else:
            unexpected.append((req.method, req.url[:100]))
            route.abort()

    def block_socket(ws):
        unexpected.append(('WebSocket', ws.url[:100]))
        ws.close()

    try:
        context.route('**/*', guard)
        context.route_web_socket('**/*', block_socket)
        context.on('weberror', lambda error: errors.append(str(error.error)))
        page = context.new_page()
        page.set_default_timeout(60000)
        assets = {}
        page.on('response', lambda r: assets.update({r.url.split('/')[-1]: (r.status, r.headers.get('content-type'))}))
        if camera_error == 'NotFoundError':
            page.clock.install()
        if camera_error:
            page.add_init_script(f"""
                window.cameraCalls = 0
                navigator.mediaDevices.getUserMedia = async () => {{
                    window.cameraCalls++
                    throw new DOMException('Mock', '{camera_error}')
                }}
            """)
        page.goto(url)
        page.click('#whole')
        page.wait_for_selector('#count:text-is("동작 1 / 18")')
        yield page
        if not camera_error:
            wasm = next(v for k,v in assets.items() if k.endswith('.wasm'))
            model = assets['pose_landmarker_lite.task']
            print('WASM',wasm,'model',model,flush=True)
            assert wasm[0] == model[0] == 200 and wasm[1].startswith('application/wasm')
    finally:
        context.close()
        assert not errors, errors
        assert not unexpected, unexpected


def flow_shot(page, name):
    width = page.viewport_size['width']
    page.mouse.move(0, 0)
    page.screenshot(path=OUT / 'round2' / f'flow-{width}-{name}.png')
    overflow = page.evaluate("""() => {
        const root = document.documentElement
        return [root.scrollWidth - innerWidth, root.scrollHeight - innerHeight]
    }""")
    assert max(overflow) <= 1, (name, width, overflow)


def check_mirror(page, enabled):
    assert page.is_checked('#mirror') == enabled
    ids = ['camera', 'liveFrame', 'me', 'ref']
    for layer_id in ids:
        page.locator('#' + layer_id).wait_for(state='visible')
    layers = page.evaluate("""ids => ids.map(id => {
        const el = document.getElementById(id)
        const {width, height} = el.getBoundingClientRect()
        return {id, width, height, w: id === 'camera' ? el.videoWidth : el.width,
                h: id === 'camera' ? el.videoHeight : el.height,
                transform: getComputedStyle(el).transform}
    })""", ids)
    for layer in layers:
        assert min(layer[k] for k in ('width', 'height', 'w', 'h')) > 0, layers
    transforms = {layer['transform'] for layer in layers}
    assert len(transforms) == 1, layers
    assert (transforms != {'none'}) == enabled, layers
    print('Mirror:', enabled, layers)


def toggle(page, selector):
    page.locator(selector).evaluate('el => el.click()')


def check_drawing(page, overlay):
    if page.is_checked('#overlay') != overlay:
        toggle(page, '#overlay')
    assert page.is_checked('#overlay') == overlay
    # Inspect the transparent drawing layer in the page. Only return a boolean.
    page.wait_for_function("""overlay => {
        const el = document.querySelector('#me')
        const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
        let blue = 0, yellow = 0
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i+3] < 45) continue
            const r = pixels[i], g = pixels[i+1], b = pixels[i+2]
            if (b > 125 && b > r*1.3 && b > g*1.1) blue++
            if (r > 185 && g > 145 && g > r*.70 && b < g*.75) yellow++
        }
        return blue > 12 && (overlay ? yellow > 12 : yellow === 0)
    }""", arg=overlay, polling=200)


def run_course(page):
    width = page.viewport_size['width']
    page.wait_for_selector('#camera', state='visible', timeout=60000)
    page.wait_for_selector('#camState:text("전신이 보여요")', timeout=60000)
    check_mirror(page, True)
    toggle(page, '#mirror')
    check_mirror(page, False)
    flow_shot(page, 'mirror-off')
    toggle(page, '#mirror')
    check_mirror(page, True)
    check_drawing(page, False)
    flow_shot(page, 'camera')
    check_drawing(page, True)
    flow_shot(page, 'overlay')
    page.click('#slow')
    assert page.get_attribute('#slow', 'aria-pressed') == 'true'

    # Record changes in the page so even counts during screenshots are observed.
    page.evaluate(r"""() => {
        window.courseCounts = []
        const record = () => {
            const text = document.querySelector('#count')?.textContent.trim()
            const match = /^동작\s+(\d+)\s*\/\s*18$/.exec(text)
            if (match && courseCounts.at(-1) !== +match[1]) courseCounts.push(+match[1])
        }
        record()
        window.courseObserver = new MutationObserver(record)
        courseObserver.observe(document.body, {subtree:true, childList:true, characterData:true})
    }""")
    page.click('#run')
    started = time.monotonic()
    assert page.inner_text('#count').strip() == '동작 1 / 18'
    flow_shot(page, 'countdown')
    page.wait_for_timeout(max(0, 3200 - (time.monotonic() - started) * 1000))
    page.focus('#run')
    page.keyboard.press('Space')
    assert page.inner_text('#run').strip() == '이어 하기'
    paused = page.inner_text('#count').strip()
    paused_move = page.evaluate('courseCounts.at(-1)')
    assert paused == f'동작 {paused_move} / 18'
    paused_progress = page.eval_on_selector('#bar', 'bar => bar.value')
    flow_shot(page, 'paused')
    probe = page.evaluate_handle("""() => {
        const ctx = document.querySelector('#ref').getContext('2d')
        const original = ctx.clearRect
        const hadOwnMethod = Object.hasOwn(ctx, 'clearRect')
        let redraws = 0
        ctx.clearRect = function (...args) {
            redraws++
            return original.apply(this, args)
        }
        return {
            get redraws() { return redraws },
            restore() {
                if (hadOwnMethod) ctx.clearRect = original
                else delete ctx.clearRect
            }
        }
    }""")
    try:
        page.wait_for_timeout(1200)
        assert page.inner_text('#count').strip() == paused
        assert page.eval_on_selector('#bar', 'bar => bar.value') == paused_progress
        assert probe.evaluate('p => p.redraws') == 0, 'Reference redrawn during pause'
    finally:
        probe.evaluate('p => p.restore()')
        probe.dispose()
    page.click('#normal')
    assert page.get_attribute('#normal', 'aria-pressed') == 'true'
    assert page.get_attribute('#slow', 'aria-pressed') == 'false'
    page.focus('#run')
    page.keyboard.press('Enter')
    page.wait_for_function('n => courseCounts.at(-1) > n', arg=paused_move)
    page.click('#again')
    page.wait_for_selector('#count:text-is("동작 1 / 18")')
    # Keep the observed restart, excluding the partial run from milestone checks.
    restart = page.evaluate('courseCounts.indexOf(1, 1)')
    assert restart > 0, page.evaluate('courseCounts')
    deadline = time.monotonic() + 80

    def remaining_ms():
        remaining = deadline - time.monotonic()
        assert remaining > 0, 'Course exceeded 80 seconds'
        return max(1, int(remaining * 1000))

    # A score can be brief.
    score_saved = False
    points = page.locator('#score').filter(has_text=re.compile(r'^\s*\d+(?:\.\d+)?\s*점?\s*$'))
    for move in (3, 9, 15):
        if not score_saved:
            page.wait_for_function(r"""([n, start]) => courseCounts.includes(n, start) ||
                /^\s*\d+(?:\.\d+)?\s*점?\s*$/.test(document.querySelector('#score').innerText)
            """, arg=[move, restart], timeout=remaining_ms())
            if points.is_visible():
                flow_shot(page, 'score')
                score_saved = points.is_visible()
        page.wait_for_function('([n, start]) => courseCounts.includes(n, start)',
                               arg=[move, restart], timeout=remaining_ms())
        assert page.is_checked('#overlay')
        flow_shot(page, f'live-{move:02d}')
    page.wait_for_selector('#modal .steps.results button', state='visible', timeout=remaining_ms())
    assert page.is_visible('#modal')
    counts = page.evaluate('() => {courseObserver.disconnect(); return courseCounts}')
    print(width, 'counts:', counts)
    assert counts[restart:] == list(range(1, 19)), counts
    assert page.evaluate("document.querySelector('#camera').srcObject === null")
    assert page.evaluate("document.querySelector('#liveFrame').width === 0")
    modal = page.locator('#modal')
    assert modal.locator('#restart').is_visible()
    for label in ('가장 잘한 동작', '다시 연습할 동작'):
        assert label in modal.inner_text()
    rows = modal.locator('.steps.results button')
    assert rows.count() == 18
    texts = rows.all_inner_texts()
    scores = []
    for text in texts:
        match = re.search(r'(\d+(?:\.\d+)?)\s*점', text)
        if not match and '미측정' not in text:
            match = re.search(r'\s(\d+(?:\.\d+)?)\s*$', text)
        scores.append(float(match[1]) if match else None)
    print(width, 'scores:', scores)
    assert all(score is not None and 0 <= score <= 100 for score in scores), texts
    flow_shot(page, 'results')
    rows.nth(6).click()
    page.wait_for_selector('#modal', state='hidden')
    page.wait_for_selector('#count:text-is("동작 7 / 18")')
    flow_shot(page, 'review-07')
    if not score_saved:
        # Slow screenshots may outlast the live score. Use a measured review.
        index = next(i for i, score in enumerate(scores) if score and 0 < score <= 100)
        if index != 6:
            page.click('#steps')
            page.locator(f'[data-index="{index}"]').click()
            page.wait_for_selector(f'#count:text-is("동작 {index + 1} / 18")')
        points.wait_for(state='visible')
        flow_shot(page, 'score')


def check_camera_errors(browser, url):
    for error, message in [('NotAllowedError', '허용|권한|거부'),
                           ('NotFoundError', '없|찾|연결|장치')]:
        with flow_page(browser, url, 1366, 768, error) as page:
            page.wait_for_function('() => window.cameraCalls === 1')
            page.locator('#cameraInfo').filter(has_text=re.compile(message)).wait_for(timeout=35000)
            assert page.evaluate("document.querySelector('#camera').srcObject === null")
            flow_shot(page, error)
            if error == 'NotFoundError':
                page.click('#demoOnly')
                for _ in range(60):
                    page.clock.fast_forward(1000)
                    if page.is_visible('#restart'):
                        break
                assert '시범만 봤어요' in page.inner_text('#content')
                flow_shot(page, 'demo-only')


def check_flow(playwright, url, path):
    (OUT / 'round2').mkdir(exist_ok=True)
    with TemporaryDirectory(dir=OUT, prefix='flow-') as tmp:
        source = Path(tmp) / 'public.mp4'
        capture = Path(tmp) / 'public.y4m'
        source.write_bytes(sample(path))
        subprocess.run([
            'ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error', '-threads', '2',
            '-i', str(source), '-an', '-filter_threads', '1', '-vf',
            'fps=12,scale=640:360,setsar=1,setfield=prog', '-pix_fmt', 'yuv420p',
            '-f', 'yuv4mpegpipe', str(capture)
        ], check=True)
        browser = playwright.chromium.launch(channel='chrome', headless=True, args=[
            '--use-fake-device-for-media-stream',
            f'--use-file-for-fake-video-capture={capture.resolve()}',
            '--use-fake-ui-for-media-stream',
        ])
        try:
            for width, height in [(1366, 768), (1920, 1080)]:
                with flow_page(browser, url, width, height) as page:
                    run_course(page)
            check_camera_errors(browser, url)
        finally:
            browser.close()


def main():
    from tools.camera_scenarios import scenarios, audit_poses
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--audit-poses',action='store_true')
    parser.add_argument('--scenarios',action='store_true')
    parser.add_argument('--baseline',action='store_true')
    parser.add_argument('--case',choices=['off','upper','full','away'])
    parser.add_argument('--deployed',action='store_true',help='Run against the public production site instead of a local server')
    parser.add_argument('--sample',type=Path)
    parser.add_argument('--flow',action='store_true',help='Run only the local full-course test with --sample and FFmpeg')
    parser.add_argument('--lint', action='store_true',help='Use local design and Korean UX linters when installed')
    parser.add_argument('--scene',action='store_true')
    parser.add_argument('--brand',type=Path,help='Local copy of the AppTteul brand directory')
    args=parser.parse_args()
    if (args.flow or args.scenarios or args.audit_poses) and (not args.sample or not args.sample.is_file()):
        parser.error('Supply --sample .work/taegeuk.zip')
    if args.flow and args.deployed:
        parser.error('--flow runs only on the local server')
    import sys
    if hasattr(sys.stdout,'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    if args.audit_poses:
        audit_poses(args.sample, OUT)
        return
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
        if args.scenarios:
            scenarios(playwright, url, args, sample, flow_page, OUT)
            return
        if args.flow:
            check_flow(playwright, url, args.sample)
            return
        browser=playwright.chromium.launch(channel='chrome',headless=True)
        try:
            check(browser,url,args)
        finally:
            browser.close()
    if args.brand:
        subprocess.run(['node','tools/brand.mjs',str(args.brand)],check=True)


if __name__=='__main__':
    main()
