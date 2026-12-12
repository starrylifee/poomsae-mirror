"""Additional checks for the public Mendeley sample. Launched from verify.py."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile


def audit_poses(path, OUT):
    from tools.verify import COLUMNS, DIGEST, read_pose, poses, landmark_quality
    with ZipFile(path) as bundle:
        archive = bundle.read(next(n for n in bundle.namelist() if Path(n).name == 'Data.zip'))
    assert sha256(archive).hexdigest() == DIGEST
    with ZipFile(BytesIO(archive)) as data:
        for n in (4, 5, 8):
            files = sorted(k for k in data.namelist() if k.lower().endswith('.csv') and f'{n}th' in k)
            print(n, files)
            assert len(files) == 2
            for name in files:
                header, rows = read_pose(data, name)
                print(name, len(rows), header[:5], header[-3:])
                assert header == ['frame_index', 'time_ms', *COLUMNS]
                if 'Lateral' in name:
                    missing = sorted(set(range(int(rows[-1][0])+1)) - {int(r[0]) for r in rows})
                    print('Missing lateral frames', len(missing), missing[:10], missing[-5:])
                    if missing:
                        by_index = {int(r[0]): r for r in rows}
                        rows = [by_index.get(j, [j, j*1000/30, *([0]*36)]) for j in range(int(rows[-1][0])+1)]
                frames = list(poses(rows))
                print('15fps comparable/total', sum(landmark_quality(f) > 0 for f in frames), len(frames))
                if 'Frontal' in name:
                    assert frames == json.loads((OUT.parent / f'public/assets/poses/t{n}.json').read_text(encoding='utf-8'))['frames']
                    if n == 4:
                        assert not any(any(f) for f in frames[57:68])
                    if n == 5:
                        assert .706 < float(rows[95][14]) < .707
                        assert frames[47][12] - frames[48][12] > 2000
                        assert not any(any(f) for f in frames[196:226])
                        assert all(max(f[32], f[35]) < 5000 for f in frames[226:250])
                    if n == 8:
                        assert all(f[24:] == frames[251][24:] for f in frames[251:326])
                        assert frames[251][34] == 10000
                        assert all(f[18:] == frames[293][18:] for f in frames[293:326])
                elif n == 4:
                    assert min(f[34] for f in frames[58:68]) >= 9945
                elif n == 5:
                    assert frames[46][13] - frames[47][13] > 2000
                    assert all(f[15] < 0 for f in frames[221:225])
                    assert not any(any(f) for f in frames[230:249])
                elif n == 8:
                    assert all(f[34] == 10000 for f in frames[280:326])


def scenarios(playwright, url, args, sample, flow_page, OUT):
    """Replay only the public T1 demonstration. One real Chrome process at a time."""
    folder = OUT / 'round4' / ('before' if args.baseline else 'live' if args.deployed else 'after')
    folder.mkdir(exist_ok=True, parents=True)
    cases = {
        'off': None,
        # Keep the head, shoulders and arms. Crop at ~53% of the original height.
        'upper': 'scale=1280:720,crop=640:288:140:94,pad=640:360:0:36',
        'full': 'scale=640:360',
        'away': "scale=640:360,drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='lt(mod(t+2,5),0.6)'",
    }
    with TemporaryDirectory(dir=OUT, prefix='camera-') as tmp:
        src = Path(tmp) / 't1.mp4'
        src.write_bytes(sample(args.sample))
        for name, filters in cases.items():
            if args.case and name != args.case:
                continue
            switches = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
            if filters:
                camera = Path(tmp) / (name + '.y4m')
                subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-threads', '2',
                                '-i', str(src), '-an', '-filter_threads', '1', '-vf',
                                'fps=12,' + filters + ',setsar=1,setfield=prog',
                                '-pix_fmt', 'yuv420p', '-f', 'yuv4mpegpipe', str(camera)], check=True)
                switches.append('--use-file-for-fake-video-capture=' + str(camera.resolve()))
            browser = playwright.chromium.launch(channel='chrome', headless=True, args=switches)
            try:
                size = (1920, 1080) if name == 'full' else (1366, 768)
                with flow_page(browser, url, *size, None if filters else 'NotAllowedError') as page:
                    def capture(label):
                        page.mouse.move(0, 0)
                        page.screenshot(path=folder / f'{name}-{label}.png')
                        assert page.evaluate('document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1')
                    page.evaluate("""() => {
                        window.states = {}
                        const state = document.querySelector('#camState')
                        const record = () => { if (state.textContent) states[state.textContent] = (states[state.textContent] || 0) + 1 }
                        record()
                        new MutationObserver(record).observe(state, {childList:true,subtree:true,characterData:true})
                    }""")
                    if not filters and not args.baseline:
                        check_gate(page, capture)
                        continue
                    if args.baseline:
                        if filters:
                            page.click('#on')
                            page.wait_for_selector('.live.ready')
                        page.click('#run')
                    else:
                        # No second click. A fresh detection must start the countdown.
                        state(page, 'countdown')
                        assert page.eval_on_selector('#bar', 'el=>el.value') == 0
                        assert re.fullmatch(r'[123]초', page.inner_text('#score'))
                        capture('countdown')
                        state(page, 'playing')
                        page.wait_for_function("document.querySelector('#bar').value > 0")
                        if name == 'upper':
                            page.wait_for_selector('#parts:text("상체만")')
                            capture('score')
                            check_interruption(page, capture)
                        if name == 'away':
                            state(page, 'suspended')
                            assert '다시 보이면 이어서 해요' in page.inner_text('#hint')
                            state(page, 'playing')
                    print('Running', name, page.inner_text('#camState'), flush=True)
                    page.wait_for_selector('#modal[open] #restart', timeout=95000)
                    capture('result')
                    texts = page.locator('.steps.results button').all_inner_texts()
                    count = sum(bool(re.search(r'\d+점', t)) for t in texts)
                    upper = sum('상체만' in t for t in texts)
                    states = page.evaluate('states')
                    print(name, 'measured', count, '/ 18, upper', upper, 'states', states,
                          page.inner_text('#content').splitlines()[:5], flush=True)
                    assert page.evaluate("!document.querySelector('#camera').srcObject")
                    assert len(texts) == 18
                    if not args.baseline:
                        assert count == 18, texts
                        if name == 'upper':
                            assert upper == 18, texts
                            page.goto(url + '/?strict#class=t1.80.1.0')
                            page.click('#whole')
                            page.wait_for_selector('#camState[data-frame="upper"]')
                            assert page.is_disabled('#run')
                            assert '전신' in page.inner_text('#hint')
                            state(page, 'waiting')
                        if name == 'full':
                            assert upper == 0, texts
                        if name == 'away':
                            assert any('사람이 안 보여요' in msg for msg in states), states
            finally:
                browser.close()


def state(page, name):
    page.wait_for_selector(f'#practice[data-state="{name}"]', timeout=30000)


def check_still(page, capture, label):
    state(page, 'waiting')
    page.keyboard.press('Space')
    page.wait_for_timeout(3400)
    assert page.get_attribute('#practice', 'data-state') == 'waiting'
    assert page.eval_on_selector('#bar', 'b=>b.value') == 0
    assert '초' not in page.inner_text('#score')
    assert not page.is_visible('#next') and not page.is_visible('#modal')
    assert page.is_hidden('#viewer') and page.is_hidden('#demoOnly')
    assert page.inner_text('#count') == '동작 1 / 18'
    capture(label)
    print(label, 'no countdown, progress 0, no result', flush=True)


def check_gate(page, capture):
    page.wait_for_selector('#cameraInfo:text("허용")')
    assert page.evaluate('cameraCalls') == 1
    check_still(page, capture, 'denied')
    page.click('#back')
    # Simulate an unanswered permission prompt. Cancel the request and make sure
    # a late stream is shut down rather than starting the course.
    page.evaluate("""() => {
        window.blank = () => {
            const canvas = document.createElement('canvas')
            canvas.width = 640
            canvas.height = 360
            const ctx = canvas.getContext('2d')
            const stream = canvas.captureStream(12)
            const tick = () => {
                ctx.fillRect(0, 0, 640, 360)
                if (stream.active) requestAnimationFrame(tick)
            }
            tick()
            return stream
        }
        navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
            window.enable = () => resolve(window.late = blank())
        })
    }""")
    page.click('#whole')
    page.wait_for_function("typeof window.enable === 'function'")
    check_still(page, capture, 'pending')
    page.click('#off')
    page.evaluate('enable()')
    page.wait_for_function('!late.active')
    check_still(page, capture, 'cancelled')
    page.evaluate("""() => {navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('Mock', 'NotFoundError')
    }}""")
    page.click('#on')
    page.wait_for_selector('#cameraInfo:text("찾지 못했어요")')
    check_still(page, capture, 'no-device')
    page.evaluate('() => {navigator.mediaDevices.getUserMedia = async () => blank()}')
    page.click('#on')
    page.wait_for_selector('.live.ready #camState[data-frame="none"]')
    assert page.is_disabled('#run') and '사람이 안 보여요' in page.inner_text('#camState')
    check_still(page, capture, 'empty')
    page.click('#off')
    page.route('**/pose_landmarker_lite.task', lambda route: route.abort())
    page.click('#on')
    page.wait_for_selector('#cameraInfo:text("모델을 불러오지 못했어요")', timeout=20000)
    assert page.evaluate("!document.querySelector('#camera').srcObject")
    check_still(page, capture, 'model')
    page.click('#back')
    page.evaluate("""() => {navigator.mediaDevices.getUserMedia = async () => {
        window.cameraCalls++
        throw new Error('Demo must not ask for a camera')
    }}""")
    before = page.evaluate('cameraCalls')
    capture('home')
    page.clock.install()
    page.click('#demoOnly')
    page.wait_for_selector('#viewerToggle:enabled')
    page.clock.fast_forward(150)
    page.clock.fast_forward(150)
    assert page.eval_on_selector('#viewerBar', 'bar => bar.value') > 0
    assert page.is_hidden('#practice')
    capture('demo')
    for _ in range(60):
        page.clock.fast_forward(1000)
        if page.is_visible('#viewerDone'):
            break
    assert '시범만 봤어요' in page.inner_text('#content')
    assert not page.locator('#restart, .steps.results').count()
    assert page.evaluate('cameraCalls') == before
    capture('demo-result')
    print('Separate demo finished without camera or score table', flush=True)


def check_interruption(page, capture):
    # Check both a missing person and an ended track. The fake webcam is the
    # only video source. Replacing frames with black never stores any video.
    def frozen(label):
        state(page, 'suspended')
        assert '다시 보이면 이어서 해요' in page.inner_text('#hint')
        assert page.is_disabled('#run')
        progress = page.eval_on_selector('#bar', 'el=>el.value')
        parts = page.inner_text('#parts')
        capture(label)
        page.wait_for_timeout(2050)
        assert page.eval_on_selector('#bar', 'el=>el.value') == progress
        assert page.inner_text('#parts') == parts
        print(label, 'frozen at', progress, flush=True)

    page.evaluate("""() => {
        const ctx = document.querySelector('#liveFrame').getContext('2d')
        const original = ctx.drawImage
        ctx.drawImage = function() { this.fillRect(0,0,this.canvas.width,this.canvas.height) }
        window.returnToView = () => { ctx.drawImage = original }
    }""")
    frozen('absent')
    page.evaluate('returnToView()')
    state(page, 'playing')
    page.evaluate("document.querySelector('#camera').srcObject.getVideoTracks()[0].stop()")
    frozen('ended')
    page.click('#on')
    state(page, 'playing')
    page.click('#off')
    frozen('off')
    page.click('#on')
    state(page, 'playing')
