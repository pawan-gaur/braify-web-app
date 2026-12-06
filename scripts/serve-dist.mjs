/**
 * Serves dist/ the way production nginx does once braify-prerender.conf is included
 * (braify-web-services/ops/nginx): pre-rendered HTML for the marketing pages, 404 for missing
 * static files, the app shell for everything else. No /api proxy — for checking the build only.
 *
 *   npm run build && node scripts/serve-dist.mjs [port]
 */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { dirname, extname, join, normalize, resolve } from 'node:path'

const DIST = resolve(dirname(new URL(import.meta.url).pathname), '..', 'dist')
const PORT = Number(process.argv[2] || process.env.PORT || 4180)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.xml': 'text/xml', '.json': 'application/json', '.woff2': 'font/woff2' }

const tryFile = async rel => {
  const file = normalize(join(DIST, rel))
  if (!file.startsWith(DIST)) return null
  try { return { body: await readFile(file), type: TYPES[extname(file)] || 'application/octet-stream' } } catch { return null }
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const page = path === '/' ? 'index' : path === '/security' ? 'trust' : path.match(/^\/(features\/[a-z0-9-]+|trust)\/?$/)?.[1]

  let hit = page ? await tryFile(`prerendered/${page}.html`) : await tryFile(path)
  let status = 200
  if (!hit && extname(path)) { status = 404; hit = { body: '404 Not Found', type: 'text/plain' } }
  hit ||= await tryFile('index.html')

  res.writeHead(status, { 'Content-Type': hit.type })
  res.end(hit.body)
}).listen(PORT, () => console.log(`dist served at http://localhost:${PORT}`))
