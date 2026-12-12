// node tools/brand.mjs <앱뜰의 brand 폴더> [앱 주소]
// 카메라나 개인정보가 없는 1200×462 JPEG를 .work/scene.jpg에 두면 OG도 생성한다.
import { execFileSync } from 'node:child_process'
import {
  copyFileSync, readdirSync, statSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  realpathSync, writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [brandPath, appAddress = 'http://127.0.0.1:4173/'] = process.argv.slice(2)
if (!brandPath) throw new Error('앱뜰의 brand 폴더 경로를 입력해 주세요.')
const url = new URL(appAddress)
if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
  throw new Error('로그인 정보가 없는 앱 주소를 입력해 주세요.')
}

const source = realpathSync(brandPath)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const work = join(root, '.work')
const scene = join(work, 'scene.jpg')
const withScene = existsSync(scene)
const slug = 'poomsae-mirror'
const icon = 'poomsae-taegeuk'
const readJson = file => JSON.parse(readFileSync(join(source, file), 'utf8'))
const lock = readJson('package-lock.json')
const apps = readJson('apps.json')
const flowers = readJson('flowers.json')
const cards = withScene ? readJson('og-cards.json') : {}

mkdirSync(work, { recursive: true })
const stage = mkdtempSync(join(work, 'brand-'))
const saveJson = (name, data) => writeFileSync(join(stage, name), JSON.stringify(data, null, 2))
function copy(name) {
  const from=join(source,name), to=join(stage,name)
  if(!statSync(from).isDirectory())return copyFileSync(from,to)
  mkdirSync(to,{recursive:true})
  for(const child of readdirSync(from))copy(join(name,child))
}
for (const file of ['build.mjs', 'lint.mjs', 'categories.json', 'parts', 'fonts']) copy(file)

// 기존 브랜드 도구의 설치본이 잠금 파일과 같으면 필요한 렌더러만 복사한다.
function installed(name) {
  const dir = 'node_modules/' + name
  return existsSync(join(source, dir, 'package.json')) &&
    lock.packages?.[dir]?.version === readJson(dir + '/package.json').version
}
const options = { cwd: stage, stdio: 'inherit', windowsHide: true }
if (installed('@resvg/resvg-js') && installed('jpeg-js')) {
  mkdirSync(join(stage, 'node_modules'))
  copy('node_modules/@resvg')
  copy('node_modules/jpeg-js')
} else {
  copy('package.json')
  copy('package-lock.json')
  const args = ['ci', '--ignore-scripts', '--no-audit', '--no-fund']
  if (process.platform === 'win32') {
    execFileSync('cmd.exe', ['/d', '/c', 'npm.cmd', ...args], options)
  } else {
    execFileSync('npm', args, options)
  }
}

saveJson('apps.json', [...apps.filter(app => app.slug !== slug), {
  id: null, slug, title: '품새 거울', category: '교과', url: url.href, thumbnail: '',
}])
saveJson('flowers.json', [...flowers.filter(flower => flower.slug !== slug), {
  slug, icon, name: '태극', petal: 'F-NAVY',
}])

// 작은 타일과 큰 꽃에서 두 색이 반전되어도 외곽선과 태극의 곡선이 살아 있게 한다.
mkdirSync(join(stage, 'icons'))
writeFileSync(join(stage, 'icons', icon + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <circle cx="128" cy="128" r="124" fill="{INK}"/>
  <path transform="rotate(33.69 128 128)" fill="{CREAM}"
    d="M24 128a52 52 0 0 0 104 0 52 52 0 0 1 104 0 104 104 0 0 1-208 0Z"/>
</svg>`)

const files = {
  'favicon.svg': 'favicon.svg',
  'favicon.ico': 'favicon.ico',
  'icon-180.png': 'apple-touch-icon.png',
  'icon-192.png': 'icon-192.png',
  'icon-512.png': 'icon-512.png',
}
if (withScene) {
  mkdirSync(join(stage, 'scenes'))
  copyFileSync(scene, join(stage, 'scenes', slug + '.jpg'))
  cards[slug] = {
    subject: '체육 · 태권도',
    caption: ['품새 동작을 따라 하고', '내 자세를 비교해요'],
  }
  saveJson('og-cards.json', cards)
  files['og-1200x630.png'] = 'og.png'
}

const args = withScene ? [slug] : ['--icons-only', slug]
for (const script of ['lint.mjs', 'build.mjs']) {
  execFileSync(process.execPath, [script, ...args], options)
}
for (const [from, to] of Object.entries(files)) {
  copyFileSync(join(stage, 'out', slug, from), join(root, 'public', to))
}
console.log(withScene ? '아이콘과 공유 이미지를 만들었어요.' : '아이콘만 만들었어요. 공유 이미지는 .work/scene.jpg가 필요해요.')
