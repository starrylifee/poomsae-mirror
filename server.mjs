import {publicFiles} from './public-files.mjs'
import http from 'node:http'
import path from 'node:path'
import { stat, readFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm', '.woff2':'font/woff2', '.jpg':'image/jpeg', '.png':'image/png', '.svg':'image/svg+xml', '.ico':'image/x-icon', '.webmanifest':'application/manifest+json', '.json':'application/json' }
const headers = JSON.parse(await readFile(path.join(root,'vercel.json'),'utf8')).headers[0].headers
const server = http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const vendor = url.startsWith('/vision/')
    const base = path.join(root, vendor ? 'node_modules/@mediapipe/tasks-vision' : 'public')
    const name = vendor ? url.slice(8) : url === '/' ? 'index.html' : url.slice(1)
    if(!vendor&&!publicFiles.has(name))throw Error()
    const file = path.resolve(base, name)
    if (!file.startsWith(base + path.sep)) throw Error()
    if (!['HEAD','GET'].includes(req.method)) { res.writeHead(405).end(); return }
    const info = await stat(file)
    if (!info.isFile()) throw Error()
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    const start = range ? Number(range[1]) : 0
    const end = range?.[2] ? Math.min(Number(range[2]), info.size-1) : info.size-1
    if (start > end) { res.writeHead(416, {'Content-Range': 'bytes */'+info.size}).end(); return }
    res.writeHead(range ? 206 : 200, {
      'Content-Type':mime[path.extname(file)] || 'application/octet-stream',
      ...Object.fromEntries(headers.map(({key,value})=>[key,value])), 'Content-Length':end-start+1, 'Accept-Ranges':'bytes',
      ...(range ? {'Content-Range':`bytes ${start}-${end}/${info.size}`} : {})
    })
    if (req.method === 'HEAD') res.end()
    else createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res)
  } catch { res.writeHead(404).end('Not found') }
})
const port = Number(process.env.PORT || 4173)
server.listen(port, '127.0.0.1', () => console.log('품새 거울  http://127.0.0.1:'+port))
