/**
 * Host-header middleware: serves verified customer custom domains.
 *
 * Requests to www.textsharenow.com (and localhost / staging) pass straight
 * through untouched. Any other Host is treated as a potential customer
 * domain:
 *
 *   - unknown / unregistered host  → 421 (never the marketing site)
 *   - registered but pending/suspended → 503 interstitial
 *   - active custom domain → serve ONLY the receive flow (/r, hashed
 *     /_nuxt assets, the public read APIs). The rest of the app (marketing
 *     pages, share creation, /api/pro/*, account pages) is off-limits:
 *     302 to www.textsharenow.com for pages, 404 for API calls.
 *
 * This keeps custom domains from becoming a phishing skin of the whole
 * site while letting them act as a sealed "open your link" surface.
 */
import { getDomainRecord, getRequestConfig, domainsEnabled } from '../utils/domains'

const MAIN_HOSTS = new Set([
  'textsharenow.com',
  'www.textsharenow.com',
  'next.textsharenow.com',
  'localhost',
  '127.0.0.1',
  '::1',
])

const ALLOWED_ASSET_PREFIXES = ['/_nuxt/', '/favicon', '/apple-touch-icon', '/android-chrome', '/logo.svg', '/robots.txt']
// Read-only share APIs the receive page needs. Everything else under /api is denied.
const SHARE_API_RE = /^\/api\/share\/[A-Za-z0-9_-]{3,32}(\/(open|meta))?$/
const TRANSFER_OPEN_RE = /^\/api\/transfers\/[A-Za-z0-9_-]{3,32}\/open$/

function requestHost(event: any): string {
  const raw = getRequestHost(event) || ''
  return raw.toLowerCase().replace(/:\d+$/, '')
}

function baseSecurityHeaders(): Record<string, string> {
  const config = getRequestConfig()
  const filesOrigin = (() => {
    try {
      return new URL(String(config.public?.FILES_API_URL || 'https://files.textsharenow.com')).origin
    } catch {
      return 'https://files.textsharenow.com'
    }
  })()
  return {
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': [
      `default-src 'self'`,
      `script-src 'self' 'unsafe-inline'`,
      `style-src 'self' 'unsafe-inline'`,
      `img-src 'self' data:`,
      `font-src 'self' data:`,
      `connect-src 'self' ${filesOrigin}`,
      `object-src 'none'`,
      `base-uri 'none'`,
      `frame-ancestors 'none'`,
    ].join('; '),
  }
}

function page(status: number, title: string, body: string) {
  return {
    status,
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0c0f;color:#e7e7ea;font:16px/1.6 system-ui,-apple-system,sans-serif;padding:2rem}main{max-width:34rem}h1{font-size:1.4rem;margin:0 0 .5rem}p{color:#a7a7af}a{color:#fff}</style>
</head><body><main><h1>${title}</h1><p>${body}</p><p><a href="https://www.textsharenow.com/">textsharenow.com</a></p></main></body></html>`,
  }
}

export default defineEventHandler(async (event) => {
  const host = requestHost(event)
  if (!host || MAIN_HOSTS.has(host)) return

  if (!domainsEnabled()) {
    // Feature not enabled on this deployment: custom hosts get nothing.
    const p = page(421, 'This domain is not configured', 'Custom domains are not enabled on this TextShareNow deployment.')
    setResponseHeaders(event, { 'content-type': 'text/html; charset=utf-8', ...baseSecurityHeaders() })
    setResponseStatus(event, p.status)
    return p.html
  }

  const path = (event.path || '/').split('?')[0]
  const config = getRequestConfig()
  const record = await getDomainRecord(config, host)

  const headers = baseSecurityHeaders()

  // Let Cloudflare's HTTP validation fetch through on pending domains. It can
  // rotate challenge paths, so match against every record we know about.
  const challenge = record?.cfValidation
  if (challenge) {
    const hit = challenge.entries?.find((entry) => entry.path === path)
    if (hit || (challenge.path && path === challenge.path)) {
      setResponseHeaders(event, { 'content-type': 'text/plain; charset=utf-8', ...headers })
      setResponseStatus(event, 200)
      return hit?.body || challenge.httpBody || ''
    }
  }

  if (!record) {
    const p = page(421, 'This domain is not configured', 'This host points at TextShareNow but is not registered as a custom domain. If you own it, add it under My Shares → Custom domain on textsharenow.com.')
    setResponseHeaders(event, { 'content-type': 'text/html; charset=utf-8', ...headers })
    setResponseStatus(event, p.status)
    return p.html
  }

  if (record.status === 'suspended') {
    const p = page(503, 'This link is temporarily unavailable', 'The owner&rsquo;s TextShareNow Pro plan has lapsed. Links resume automatically when it is renewed.')
    setResponseHeaders(event, { 'content-type': 'text/html; charset=utf-8', ...headers })
    setResponseStatus(event, p.status)
    return p.html
  }

  if (record.status !== 'active') {
    const p = page(503, 'This domain is being set up', 'The owner is finishing verification. Check back in a few minutes — or ask them to open My Shares on textsharenow.com.')
    setResponseHeaders(event, { 'content-type': 'text/html; charset=utf-8', ...headers })
    setResponseStatus(event, p.status)
    return p.html
  }

  // Active custom domain: jail to the receive experience.
  const method = (event.method || 'GET').toUpperCase()
  const allowed =
    path === '/r' ||
    path === '/r/' ||
    (path === '/api/domain/brand' && method === 'GET') ||
    ALLOWED_ASSET_PREFIXES.some((p) => path === p || path.startsWith(p)) ||
    (SHARE_API_RE.test(path) && (method === 'GET' || method === 'POST')) ||
    (TRANSFER_OPEN_RE.test(path) && method === 'POST')

  if (allowed) {
    setResponseHeaders(event, headers)
    return // continue to the app
  }

  if (path.startsWith('/api/')) {
    setResponseHeaders(event, { 'content-type': 'application/json; charset=utf-8', ...headers })
    setResponseStatus(event, 404)
    return JSON.stringify({ message: 'Not found' })
  }

  // Pages: bounce to the canonical site instead of serving a half-skinned app.
  setResponseStatus(event, 302)
  setResponseHeaders(event, { location: 'https://www.textsharenow.com/', ...headers })
  return ''
})
