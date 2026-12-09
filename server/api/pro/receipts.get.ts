/**
 * GET /api/pro/receipts
 * Response: { receipts: [...] }
 *
 * Lists recent receipts for the signed Pro license — text shares and
 * multi-file transfers, including shares that have expired, been used up, or
 * been deleted. Receipts are kept for 90 days after the share closes, so this
 * is how the dashboard exposes that history after the live share disappears.
 *
 * 403 — not Pro
 * 429 — more than 30 receipt loads per minute per IP
 */
import { resolvePro } from '../../utils/pro'
import { rateIdentity } from '../../utils/rateLimit'
import { upstash } from '../../utils/shareCode'
import { listReceipts } from '../../utils/receipts'
import { licenseHash } from '../../utils/proStorage'

const MAX_RECEIPTS = 100

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const { pro, licenseKey, memberId, role } = await resolvePro(event)
  if (!pro || !licenseKey) {
    throw createError({ statusCode: 403, message: 'Pro is required to view receipts.' })
  }

  setHeader(event, 'Cache-Control', 'no-store')

  const rateKey = `rate:receipts:${rateIdentity(event, { licenseKey, memberId })}`
  const rate = await upstash(config, ['INCR', rateKey])
  await upstash(config, ['EXPIRE', rateKey, 60])
  if (rate.result > 30) {
    throw createError({ statusCode: 429, message: 'Too many requests. Please wait a moment.' })
  }

  const mineOnly = !!memberId && role === 'member'
  const receipts = await listReceipts(config, licenseHash(licenseKey), MAX_RECEIPTS, mineOnly ? memberId : null)
  return { receipts }
})
