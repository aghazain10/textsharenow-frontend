/**
 * GET /api/pro/shares
 * Response: { shares: [...], truncated: boolean }
 *
 * Lists active text shares and multi-file transfers created with the Pro
 * license — either the signed browser cookie or `Authorization: Bearer
 * <license-key>`. Never returns content or password hashes.
 *
 * Each item: {
 *   kind: 'text' | 'transfer',
 *   code, custom, ttl, expiresAt, maxReads, readsLeft, readsUsed,
 *   passwordRequired, encrypted?, editable,
 *   receipt, opens, reads, downloads, lastEventAt, fileCount?, bytes?
 * }
 *  - receipt: true when a private receipt exists for this share
 *  - opens/reads/downloads: receipt counters, or null when no receipt exists
 *  - lastEventAt: newest recipient event (seconds), used for "new activity" badges
 *  - ttl: seconds left, or null for a never-expiring text share
 *  - readsLeft: null when reads are unlimited
 *  - readsUsed: reads consumed so far, or null when reads are unlimited
 *  - editable: false for Private-mode (encrypted) shares, transfers and
 *    unreadable payloads — the owner can still see them but must create a
 *    replacement link to change the contents
 *
 * The response also includes `seenAt`, the last time the owner marked the
 * dashboard as read (0 when they never have).
 *
 * 403 — not Pro
 * 429 — more than 30 dashboard loads per minute per IP
 */
import { createHash } from 'node:crypto'
import { resolvePro } from '../../utils/pro'
import { rateIdentity } from '../../utils/rateLimit'
import {
  KEY_PREFIX,
  READS_PREFIX,
  parseSharePayload,
  upstash,
  upstashPipeline,
} from '../../utils/shareCode'
import {
  transferMemberOwnerKey,
  transferOwnerKey,
  transferSummaryKey,
} from '../../utils/proTransfers'
import {
  RECEIPT_DOWNLOADS_PREFIX,
  RECEIPT_EVENTS_PREFIX,
  RECEIPT_OPENS_PREFIX,
  RECEIPT_PREFIX,
  RECEIPT_READS_PREFIX,
  receiptSeenKey,
} from '../../utils/receipts'
import { decryptAtRest } from '../../utils/cipher'

const MAX_SHARES = 100

/**
 * Timestamp of the newest event a recipient triggered, for "new activity"
 * badges. Owner-initiated events (created, updated) are not activity from
 * the owner's point of view — they should not flag the share as unread.
 */
const OWNER_EVENTS = new Set(['created', 'updated'])

function headEventAt(raw: unknown): number | null {
  if (!Array.isArray(raw)) return null
  for (const entry of raw.slice(0, 5)) {
    try {
      const event = JSON.parse(String(entry))
      if (!event || OWNER_EVENTS.has(event?.e)) continue
      const t = Number(event?.t)
      return Number.isFinite(t) ? t : null
    } catch {
      continue
    }
  }
  return null
}

function parseMeta(raw: unknown): { memberId?: string; createdAt?: number } | null {
  if (typeof raw !== 'string' || !raw) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const { pro, licenseKey, memberId, role } = await resolvePro(event)

  if (!pro || !licenseKey) {
    throw createError({ statusCode: 403, message: 'Pro is required to manage your shares.' })
  }

  setHeader(event, 'Cache-Control', 'no-store')

  const rateKey = `rate:mine:${rateIdentity(event, { licenseKey, memberId })}`
  const rate = await upstash(config, ['INCR', rateKey])
  await upstash(config, ['EXPIRE', rateKey, 60])
  if (rate.result > 30) {
    throw createError({ statusCode: 429, message: 'Too many requests. Please wait a moment.' })
  }

  const licHash = createHash('sha256').update(licenseKey.trim()).digest('hex')
  // Plain members see only their own links; owners and admins see the workspace.
  const mineOnly = !!memberId && role === 'member'
  const ownerKey = mineOnly ? `share:member:${licHash}:${memberId}` : `share:owner:${licHash}`
  const customOwnerKey = `custom:owner:${licHash}`
  const transferOwner = mineOnly
    ? transferMemberOwnerKey(licHash, memberId as string)
    : transferOwnerKey(licHash)

  const [membersRes, customRes, transferRes, seenRes] = await Promise.all([
    upstash(config, ['SMEMBERS', ownerKey]),
    upstash(config, ['SMEMBERS', customOwnerKey]),
    upstash(config, ['SMEMBERS', transferOwner]),
    upstash(config, ['GET', receiptSeenKey(licHash)]),
  ])

  const seenAt = Number.parseInt(String(seenRes.result ?? '0'), 10) || 0

  const allCodes: string[] = Array.isArray(membersRes.result) ? membersRes.result : []
  const customCodes = new Set<string>(
    Array.isArray(customRes.result) ? customRes.result : [],
  )
  const allTransferCodes: string[] = Array.isArray(transferRes.result) ? transferRes.result : []
  const codes = allCodes.slice(0, MAX_SHARES)
  const transferCodes = allTransferCodes.slice(0, MAX_SHARES)

  const [results, transferResults] = await Promise.all([
    codes.length
      ? upstashPipeline(
          config,
          codes.flatMap((code) => [
            ['GET', KEY_PREFIX + code],
            ['TTL', KEY_PREFIX + code],
            ['GET', READS_PREFIX + code],
            ['EXISTS', RECEIPT_PREFIX + code],
            ['GET', RECEIPT_OPENS_PREFIX + code],
            ['GET', RECEIPT_READS_PREFIX + code],
            ['LRANGE', RECEIPT_EVENTS_PREFIX + code, 0, 4],
            ['GET', RECEIPT_PREFIX + code],
          ]),
        )
      : Promise.resolve([]),
    transferCodes.length
      ? upstashPipeline(
          config,
          transferCodes.flatMap((code) => [
            ['GET', transferSummaryKey(code)],
            ['TTL', transferSummaryKey(code)],
            ['EXISTS', RECEIPT_PREFIX + code],
            ['GET', RECEIPT_OPENS_PREFIX + code],
            ['GET', RECEIPT_DOWNLOADS_PREFIX + code],
            ['LRANGE', RECEIPT_EVENTS_PREFIX + code, 0, 4],
            ['GET', RECEIPT_PREFIX + code],
          ]),
        )
      : Promise.resolve([]),
  ])

  const shares: Array<Record<string, unknown>> = []
  const stale: string[] = []
  const staleTransfers: string[] = []

  codes.forEach((code, i) => {
    const offset = i * 8
    const raw = results[offset]?.result
    const ttl = results[offset + 1]?.result
    const reads = results[offset + 2]?.result
    const receipt = results[offset + 3]?.result === 1
    const opens = Number.parseInt(String(results[offset + 4]?.result ?? '0'), 10) || 0
    const receiptReads = Number.parseInt(String(results[offset + 5]?.result ?? '0'), 10) || 0
    const lastEventAt = headEventAt(results[offset + 6]?.result)
    const receiptMeta = parseMeta(results[offset + 7]?.result)

    if (typeof raw !== 'string' || !raw || ttl === -2) {
      stale.push(code)
      return
    }

    let decoded: string
    try { decoded = decryptAtRest(raw) } catch { return } // unreadable — leave ownership intact
    const payload = parseSharePayload(decoded)
    const encrypted = !!payload && payload.enc === 1
    const maxReads = payload && typeof payload.mr === 'number' ? payload.mr : 1
    const used = Number.parseInt(reads ?? '0', 10) || 0

    let readsLeft: number | null
    if (maxReads === 0) {
      readsLeft = null
    } else if (maxReads > 1) {
      readsLeft = Math.max(0, maxReads - used)
    } else {
      readsLeft = 1
    }
    const readsUsed = maxReads > 1 ? used : maxReads === 0 ? null : 0

    const seconds = typeof ttl === 'number' ? ttl : -1

    shares.push({
      kind: 'text',
      code,
      memberId: receiptMeta?.memberId ?? null,
      createdAt: receiptMeta?.createdAt ?? null,
      custom: customCodes.has(code),
      ttl: seconds >= 0 ? seconds : null,
      expiresAt: seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : null,
      maxReads,
      readsLeft,
      readsUsed,
      passwordRequired: !!payload?.pw,
      encrypted,
      editable: !encrypted,
      receipt,
      opens: receipt ? opens : null,
      reads: receipt ? receiptReads : null,
      lastEventAt,
    })
  })

  transferCodes.forEach((code, i) => {
    const offset = i * 7
    const raw = transferResults[offset]?.result
    const ttl = transferResults[offset + 1]?.result
    if (typeof raw !== 'string' || !raw || ttl === -2) {
      staleTransfers.push(code)
      return
    }

    let summary: { owner?: string; count?: number; bytes?: number } = {}
    try { summary = JSON.parse(raw) } catch { staleTransfers.push(code); return }
    if (summary.owner !== licHash) { staleTransfers.push(code); return }
    const count = Number(summary.count)
    const bytes = Number(summary.bytes)
    if (!Number.isInteger(count) || count <= 0 || !Number.isFinite(bytes) || bytes < 0) {
      staleTransfers.push(code)
      return
    }

    const seconds = typeof ttl === 'number' ? ttl : -1
    const receipt = transferResults[offset + 2]?.result === 1
    const opens = Number.parseInt(String(transferResults[offset + 3]?.result ?? '0'), 10) || 0
    const downloads = Number.parseInt(String(transferResults[offset + 4]?.result ?? '0'), 10) || 0
    const lastEventAt = headEventAt(transferResults[offset + 5]?.result)
    const receiptMeta = parseMeta(transferResults[offset + 6]?.result)

    shares.push({
      kind: 'transfer',
      code,
      memberId: receiptMeta?.memberId ?? null,
      createdAt: receiptMeta?.createdAt ?? null,
      custom: false,
      ttl: seconds >= 0 ? seconds : null,
      expiresAt: seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : null,
      maxReads: null,
      readsLeft: null,
      passwordRequired: false,
      editable: false,
      readsUsed: null,
      fileCount: count,
      bytes,
      receipt,
      opens: receipt ? opens : null,
      reads: null,
      downloads: receipt ? downloads : null,
      lastEventAt,
    })
  })

  if (stale.length || staleTransfers.length) {
    try {
      await upstashPipeline(config, [
        ...stale.flatMap((code) => [
          ['SREM', ownerKey, code],
          ['SREM', customOwnerKey, code],
        ]),
        ...staleTransfers.map((code) => ['SREM', transferOwner, code]),
      ])
    } catch {
      // Non-critical — the next dashboard load will try again.
    }
  }

  shares.sort((a, b) => {
    const at = a.ttl as number | null
    const bt = b.ttl as number | null
    if (at === null && bt === null) return String(a.code).localeCompare(String(b.code))
    if (at === null) return 1
    if (bt === null) return -1
    return at - bt
  })

  return {
    shares: shares.slice(0, MAX_SHARES),
    truncated: shares.length > MAX_SHARES,
    seenAt,
  }
})
