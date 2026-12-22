import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
// Social crawlers read the HTML before running JavaScript. Keep app URLs
// relative and only qualify the canonical URL and sharing metadata.
const site =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL &&
    'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
  (process.env.NETLIFY && process.env.URL)
if (site) {
  const root = new URL(site)
  if (
    !['https:', 'http:'].includes(root.protocol) ||
    root.username ||
    root.password ||
    root.search ||
    root.hash
  )
    throw Error('Expected a public site URL without credentials, query or hash.')
  if (!root.pathname.endsWith('/')) root.pathname += '/'
  const html = readFileSync('dist/index.html', 'utf8')
  const canonical = '<link rel="canonical" href="' + root.href.replaceAll('&', '&amp;') + '" />'
  const result = html
    .replace('</head>', () => canonical + '\n  </head>')
    .replace(
      /((?:property="og:(?:url|image)"|name="twitter:image") content=")(\.\/[^"]*)"/g,
      (_, attr, path) => attr + new URL(path, root).href.replaceAll('&', '&amp;') + '"',
    )
  if (!result.includes('property="og:image" content="' + root.href + 'toneguide-preview.jpg"'))
    throw Error('Missing social image URL.')
  writeFileSync('dist/index.html', result)
}
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => (f.parentPath + '/' + f.name).replaceAll('\\', '/').replace(/^dist\//, './'))
  .sort()
const version = createHash('sha256')
for (const path of files) version.update(path).update(readFileSync('dist/' + path))
const sw = readFileSync('public/sw.js', 'utf8')
writeFileSync(
  'dist/sw.js',
  sw
    .replace('__VERSION__', version.update(sw).digest('hex').slice(0, 18))
    .replace('/*__ASSETS__*/ []', JSON.stringify(files)),
)

copyFileSync('LICENSE', 'dist/LICENSE.txt')
