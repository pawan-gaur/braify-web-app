/**
 * Last step of `npm run build`: writes static HTML for the public marketing pages and /llms.txt.
 *
 *   dist/prerendered/index.html            ← /
 *   dist/prerendered/features/<slug>.html  ← /features/<slug>
 *   dist/prerendered/trust.html            ← /trust
 *   dist/llms.txt
 *
 * dist/index.html stays the empty app shell, so nothing changes for the app (or for a server whose
 * nginx doesn't know about prerendered/ yet). nginx serves the files above for the matching URLs:
 * see braify-web-services/ops/nginx/braify-prerender.conf.
 *
 * Page content comes from src/prerender/entry.jsx, built by `vite build --ssr` just before this runs.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '..')
const DIST = join(ROOT, 'dist')
const SSR = join(ROOT, 'node_modules', '.braify-prerender')
const TOKEN_KEY = 'pdf-builder-token'   // AuthContext's access-token key

const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escText = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Replace exactly one match, or fail the build: a silent miss would ship pages with the wrong head. */
function swap(html, pattern, replacement, what) {
  if (!pattern.test(html)) throw new Error(`prerender: ${what} not found in dist/index.html`)
  return html.replace(pattern, () => replacement)
}

const setMeta = (html, attr, name, value) =>
  swap(html, new RegExp(`<meta ${attr}="${name}" content="[^"]*" />`), `<meta ${attr}="${name}" content="${escAttr(value)}" />`, `meta ${name}`)

const LD = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/

/** Add `nodes` to the site-wide schema.org graph from index.html (Organization, WebSite). */
function setJsonLd(html, nodes) {
  const base = JSON.parse(html.match(LD)?.[1] || 'null')
  if (!base) throw new Error('prerender: JSON-LD block not found in dist/index.html')
  const ld = { ...base, '@graph': [...base['@graph'], ...nodes] }
  return html.replace(LD, () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`)
}

function buildPage(shell, page, site) {
  const url = `${site}${page.path === '/' ? '/' : page.path}`
  let html = shell
  html = swap(html, /<title>[\s\S]*?<\/title>/, `<title>${escText(page.title)}</title>\n    <link rel="canonical" href="${escAttr(url)}" />`, '<title>')
  html = setMeta(html, 'name', 'description', page.description)
  html = setMeta(html, 'property', 'og:url', url)
  html = setMeta(html, 'property', 'og:title', page.title)
  html = setMeta(html, 'property', 'og:description', page.description)
  html = setMeta(html, 'name', 'twitter:title', page.title)
  html = setMeta(html, 'name', 'twitter:description', page.description)

  html = setJsonLd(html, page.jsonLd)

  // The <noscript> summary is only for the empty shell; these pages carry the real content.
  html = html.replace(/\s*<noscript>[\s\S]*?<\/noscript>/, '')

  // Signed-in visitors are redirected from / to the dashboard: don't flash the landing page at them.
  const guard = page.path === '/'
    ? `<script>try{if(localStorage.getItem('${TOKEN_KEY}'))document.getElementById('root').innerHTML=''}catch(e){}</script>`
    : ''
  return swap(html, /<div id="root"><\/div>/, `<div id="root">${page.html}</div>${guard}`, '<div id="root">')
}

const { pages, llmsTxt, SITE } = await import(pathToFileURL(join(SSR, 'entry.js')).href)
const shell = await readFile(join(DIST, 'index.html'), 'utf8')

const all = pages()
for (const page of all) {
  if (page.html.length < 500) throw new Error(`prerender: ${page.path} rendered almost nothing`)
  const file = join(DIST, 'prerendered', page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, buildPage(shell, page, SITE))
  console.log(`prerendered ${page.path.padEnd(28)} ${(page.html.length / 1024).toFixed(0)} kB`)
}

// The app shell (served for every other URL) carries the home page's plans + FAQ data too.
await writeFile(join(DIST, 'index.html'), setJsonLd(shell, all.find(p => p.path === '/').jsonLd))
await writeFile(join(DIST, 'llms.txt'), llmsTxt())
console.log('wrote llms.txt')
await rm(SSR, { recursive: true, force: true })
