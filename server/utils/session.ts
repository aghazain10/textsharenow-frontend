/**
 * HMAC signing for server-side session cookies.
 *
 * Two cookies use this:
 *   tsn_pro    — signed license key (solo Pro + workspace owner)
 *   tsn_member — signed `wsId.memberId` (workspace employee)
 *
 * The secret comes from PRO_SECRET when set; otherwise it is derived from the
 * Upstash token so no secret lives in the repo. Production fails closed when
 * neither exists. Extracted from pro.ts so team code can sign without
 * importing the whole entitlement module (and creating a cycle).
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

function sha256(str: string): string {
  return createHash('sha256').update(str).digest('hex')
}

export function sessionSecret(): string {
  const config = useRuntimeConfig()
  if (config.PRO_SECRET) return String(config.PRO_SECRET)
  if (config.UPSTASH_REDIS_REST_TOKEN) {
    return sha256(`tsn-pro:${config.UPSTASH_REDIS_REST_TOKEN}`)
  }
  if (process.env.NODE_ENV !== 'production') return 'tsn-dev-insecure-secret'
  return ''
}

function sign(value: string, secret: string): string {
  const mac = createHmac('sha256', secret).update(value).digest('base64url')
  return `${value}.${mac}`
}

function unsign(signed: string, secret: string): string | null {
  const i = signed.lastIndexOf('.')
  if (i <= 0) return null
  const value = signed.slice(0, i)
  const mac = signed.slice(i + 1)
  const expected = createHmac('sha256', secret).update(value).digest('base64url')
  try {
    const a = Buffer.from(mac)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    return value
  } catch {
    return null
  }
}

/** Sign a value for a cookie, or null when no secret is configured. */
export function signValue(value: string): string | null {
  const secret = sessionSecret()
  if (!secret) return null
  return sign(value, secret)
}

/** Verify a signed cookie value, or null when tampered/unconfigured. */
export function unsignValue(signed: string): string | null {
  const secret = sessionSecret()
  if (!secret) return null
  return unsign(signed, secret)
}
