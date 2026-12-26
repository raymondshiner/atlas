import { build } from 'esbuild'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const assets = {}
for (const file of readdirSync('dist', { recursive: true })) {
  const name = file.replaceAll('\\', '/')
  const mime = {
    html: 'text/html; charset=utf-8',
    js: 'text/javascript',
    css: 'text/css',
    woff2: 'font/woff2',
    svg: 'image/svg+xml',
    webmanifest: 'application/manifest+json',
  }[name.split('.').at(-1)]
  if (mime)
    assets['/' + name] = [
      mime,
      gzipSync(readFileSync('dist/' + file), { level: 9 }).toString('base64'),
    ]
}
const server = await build({
  entryPoints: ['server/worker.ts'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  write: false,
  minify: true,
})
writeFileSync(
  'worker.mjs',
  server.outputFiles[0].text +
    '\nconst assets=' +
    JSON.stringify(assets) +
    ';' +
    serve.toString(),
)
function serve(r) {
  const path = new URL(r.url).pathname
  const asset =
    path === '/privacy' || path === '/privacy/'
      ? assets['/privacy/index.html']
      : assets[path] || assets['/index.html']
  const headers = {
    'Content-Type': asset[0],
    'Content-Encoding': 'gzip',
    'Cache-Control': path.startsWith('/assets/')
      ? 'public,max-age=31536000,immutable'
      : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': [
      "default-src 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "script-src 'self' https://accounts.google.com/gsi/client",
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
      'frame-src https://accounts.google.com/gsi/',
      "connect-src 'self' https://accounts.google.com/gsi/",
      "img-src 'self' https: data:",
    ].join('; '),
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  }
  return new Response(
    Uint8Array.from(atob(asset[1]), (c) => c.charCodeAt(0)),
    { headers, encodeBody: 'manual' },
  )
}
