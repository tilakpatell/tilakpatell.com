// Dev only: serves folders of the shared Tatooine master (and scratch exports) for the terrain harness, CORS on.
//   node scripts/tatooine/port/harness/serve.mjs [port=5179] name=dir ...
// e.g. node serve.mjs 5179 web=C:/Users/tilak/tatooine-master/web planet=C:/Users/tilak/tatooine-master/planet
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const args = process.argv.slice(2)
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 5179)
const mounts = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split(/=(.*)/s).slice(0, 2)))
const TYPES = { '.json': 'application/json', '.png': 'image/png', '.bin': 'application/octet-stream', '.u16': 'application/octet-stream' }

createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  const parts = decodeURIComponent(new URL(req.url, 'http://x').pathname).split('/').filter(Boolean)
  const root = mounts[parts.shift()]
  if (!root) return res.writeHead(404).end()
  const path = normalize(join(root, ...parts))
  if (!path.startsWith(normalize(root))) return res.writeHead(403).end()
  let st
  try {
    st = statSync(path)
  } catch {
    return res.writeHead(404).end()
  }
  if (!st.isFile()) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache' })
  createReadStream(path).pipe(res)
}).listen(port, () => console.log('serving', mounts, 'on', port))
