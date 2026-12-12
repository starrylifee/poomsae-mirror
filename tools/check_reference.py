"""Review uncertain CC BY 4.0 pose intervals using the project's MediaPipe model.

Run in a temporary directory with Python Playwright and Pillow. Specify
--root if this is not the project folder. Video data stays in memory.
"""
import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from verify import SCALE, dataset, sheet


RANGES = {4: [(40, 85)], 5: [(38, 73), (170, 250)], 8: [(285, 331)]}
PROBE = """async ({start, stop, scale}) => {
  const {openTracker, indices, measure} = await import('/analysis.js')
  const tracker = await openTracker(false)
  const video = document.createElement('video')
  video.muted = true
  const url = URL.createObjectURL(await fetch('/video.mp4').then(r=>r.blob()))
  await new Promise((resolve, reject) => {
    video.onloadedmetadata = resolve
    video.onerror = () => reject(new Error('H.264 playback unavailable'))
    video.src = url
  })
  const rows = []
  try {
    for (let i=start; i<stop; ++i) {
      await new Promise((resolve,reject)=>{
        video.onseeked = resolve
        video.onerror = reject
        video.currentTime = (i*2 + 0.4) / 30
      })
      if (Math.abs(video.currentTime - (i*2 + 0.4) / 30) > .02) throw new Error('Failed seek')
      const pose = tracker.detect(video)
      const row = indices.flatMap(j=>(pose?.p[j] || [0,0,0]).map(x=>Math.round(x*scale)))
      rows.push({id:i,row,ok:!!measure(pose,pose)})
    }
    return {width:video.videoWidth, height:video.videoHeight, duration:video.duration,rows}
  } finally {
    tracker.close()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path.cwd())
    parser.add_argument('--channel', default='chrome')
    parser.add_argument('--analysis', type=Path)
    args = parser.parse_args()
    runtime = args.root / 'node_modules/@mediapipe/tasks-vision'
    public = args.root / 'public'
    with dataset() as data, sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel=args.channel or None)
        try:
            for n, ranges in RANGES.items():
                stem = f"Taegeuk_{n}th/Frontal/{n}th_Frontal"
                video = data.read(f"Data/video/{stem}.mp4")
                page = browser.new_page()
                def serve(route):
                    path = urlparse(route.request.url).path
                    if path == '/':
                        route.fulfill(body='<!doctype html><title>Pose review</title>', content_type='text/html')
                    elif path == '/analysis.js':
                        route.fulfill(path=args.analysis or public / 'analysis.js', content_type='text/javascript')
                    elif path == '/assets/pose_landmarker_lite.task':
                        route.fulfill(path=public / path[1:], content_type='application/octet-stream')
                    elif path.startswith('/vision/'):
                        asset = (runtime / path[8:]).resolve()
                        if not asset.is_relative_to(runtime.resolve()):
                            route.abort()
                            return
                        route.fulfill(path=asset, content_type='application/wasm' if path.endswith('wasm') else 'text/javascript')
                    elif path == '/video.mp4':
                        route.fulfill(body=video, content_type='video/mp4')
                    else:
                        route.abort()
                page.route('**/*', serve)
                page.goto('http://127.0.0.1/')
                for start, stop in ranges:
                    result = page.evaluate(PROBE, dict(start=start, stop=stop, scale=SCALE))
                    name = f'pose-{n}-{start}'
                    print(name, result['width'], result['height'], result['duration'])
                    rows = result['rows']
                    print('Comparable frames:', [r['id'] for r in rows if r['ok']])
                    Path(name + '.json').write_text(json.dumps(rows), encoding='utf-8')
                    sheet(name, [None]*start + [r['row'] for r in rows], 1, start, stop)
                page.close()
        finally:
            browser.close()


if __name__ == '__main__':
    main()
