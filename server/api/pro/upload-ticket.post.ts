/**
 * POST /api/pro/upload-ticket
 * Body: { expires: number, size: number, name?: string, type?: string }
 * Response: { ticket: string, maxBytes: number, ttl: number }
 *
 * Mints a single-use upload ticket that authorizes the files service to
 * accept a Pro-sized upload (up to 100 MB, any non-executable type) with a
 * Pro TTL (up to 30 days). The ticket is a random 256-bit token stored
 * in Redis for 10 minutes; the files service redeems it via
 * POST /api/pro/upload-ticket/consume before storing the file.
 *
 * Executables/installers are rejected when name or type is supplied, and
 * each license has a live-storage ledger (2 GB / 50 live uploads) checked
 * here. The files service is the final authority on file type.
 *
 * 403 — session is not Pro
 * 422 — size/TTL/type outside Pro limits, or storage cap reached
 * 429 — more than 10 mints per minute per IP
 */
import { randomBytes } from 'node:crypto'
import { PRO_MAX_FILE, FILE_TTLS, FILE_TICKET_TTL } from '~~/utils/premium'
import { isBlockedFile } from '~~/utils/filePolicy'
import { resolvePro } from '../../utils/pro'
import { rateIdentity } from '../../utils/rateLimit'
import {
  planLiveFiles,
  planStorageCap,
  readLedger,
  reserveLedger,
  redisCommand,
} from '../../utils/proStorage'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()

  const { pro, licenseKey, plan, memberId } = await resolvePro(event)
  if (!pro || !licenseKey) {
    throw createError({ statusCode: 403, message: 'Pro is required for this upload. Activate your license key to continue.' })
  }
  const storageCap = planStorageCap(plan)
  const liveFileLimit = planLiveFiles(plan)

  // Rate limit — 10 ticket mints per minute per person (an office can share
  // one NAT IP, so members are keyed by membership).
  const rateKey = `rate:fticket:${rateIdentity(event, { licenseKey, memberId })}`
  const rate = await redisCommand(config, ['INCR', rateKey])
  await redisCommand(config, ['EXPIRE', rateKey, 60])
  if (rate.result > 10) {
    throw createError({ statusCode: 429, message: 'Too many upload attempts. Please wait a minute and try again.' })
  }

  const body = await readBody(event)
  const expires = Number(body?.expires)
  const size = Number(body?.size)
  const enc = body?.enc === true
  const name = typeof body?.name === 'string' ? body.name.slice(0, 255) : ''
  const type = typeof body?.type === 'string' ? body.type.slice(0, 100) : ''
  // E2E ciphertext carries a small authenticated header and per-chunk tag.
  // Give 64 KB of headroom so a 100 MB plaintext file can still be sent.
  const maxBytes = enc ? PRO_MAX_FILE + 65536 : PRO_MAX_FILE

  if (!Number.isInteger(size) || size <= 0 || size > maxBytes) {
    throw createError({ statusCode: 422, message: `Pro uploads must be between 1 B and ${Math.floor(PRO_MAX_FILE / 1048576)} MB.` })
  }
  if (!FILE_TTLS.includes(expires)) {
    throw createError({ statusCode: 422, message: 'Choose a file expiry of 10 min, 30 min, 1 h, 1 day, 7 days, or 30 days.' })
  }
  if (isBlockedFile(name, type)) {
    throw createError({
      statusCode: 422,
      message: 'Executable files and installers are blocked on every plan, including Pro.',
    })
  }

  const ledger = await readLedger(config, licenseKey)
  if (ledger) {
    if (ledger.liveCount >= liveFileLimit) {
      throw createError({
        statusCode: 422,
        message: `You already have ${liveFileLimit} live file shares. Wait for some to expire before uploading more.`,
      })
    }
    if (ledger.liveBytes + size > storageCap) {
      throw createError({
        statusCode: 422,
        message: `Storage limit reached (${Math.round(storageCap / 1073741824)} GB of live uploads). Wait for older files to expire, or delete them by downloading once.`,
      })
    }
  }

  const ticket = randomBytes(32).toString('hex')
  const payload = JSON.stringify({ v: 2, kind: 'file', mb: maxBytes, ttl: expires, size, enc })
  await redisCommand(config, ['SETEX', `fticket:${ticket}`, FILE_TICKET_TTL, payload])

  await reserveLedger(config, licenseKey, size, expires)

  return { ticket, maxBytes, ttl: expires, enc }
})
