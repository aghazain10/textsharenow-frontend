/**
 * POST /api/pro/transfer-ticket
 * Body: {
 *   expires: number,
 *   files: Array<{ name: string, type?: string, size: number, path?: string }>,
 *   notify?: boolean  — email the owner (Gumroad address) on first download
 * }
 * Response: {
 *   ticket: string, maxBytes: number, maxTotal: number, maxFiles: number, ttl: number
 * }
 *
 * Mints a single-use ticket for a multi-file transfer. The files service
 * redeems it once via POST /api/pro/upload-ticket/consume, then accepts up to
 * maxFiles files / maxTotal bytes and calls back to register the transfer.
 *
 * 403 — not Pro
 * 422 — invalid file list, limits, TTL, or storage cap
 * 429 — more than 10 mints per minute per IP
 */
import { randomBytes } from 'node:crypto'
import {
  FILE_TICKET_TTL,
  FILE_TTLS,
  PRO_MAX_FILE,
  PRO_MAX_FILES,
  PRO_MAX_TRANSFER,
} from '~~/utils/premium'
import { isBlockedFile, normalizeTransferPath } from '~~/utils/filePolicy'
import { resolvePro } from '../../utils/pro'
import { getWorkspace, resolveShareDomain, workspacePolicy } from '../../utils/team'
import { rateIdentity } from '../../utils/rateLimit'
import {
  licenseHash,
  planLiveFiles,
  planStorageCap,
  readLedger,
  reserveLedger,
  redisCommand,
} from '../../utils/proStorage'

type TransferFile = {
  name: string
  type: string
  size: number
  csize?: number
  path: string
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const { pro, licenseKey, memberId, plan, role, wsId } = await resolvePro(event)
  if (!pro || !licenseKey) {
    throw createError({
      statusCode: 403,
      message: 'Pro is required for multi-file transfers. Activate your license key to continue.',
    })
  }
  const storageCap = planStorageCap(plan)
  const liveFileLimit = planLiveFiles(plan)

  const rateKey = `rate:fticket:${rateIdentity(event, { licenseKey, memberId })}`
  const rate = await redisCommand(config, ['INCR', rateKey])
  await redisCommand(config, ['EXPIRE', rateKey, 60])
  if (rate.result > 10) {
    throw createError({ statusCode: 429, message: 'Too many upload attempts. Please wait a minute and try again.' })
  }

  const body = await readBody(event)
  let expires = Number(body?.expires)
  const enc = body?.enc === true
  const rawFiles = Array.isArray(body?.files) ? body.files : []

  if (!FILE_TTLS.includes(expires)) {
    throw createError({ statusCode: 422, message: 'Choose a file expiry of 10 min, 30 min, 1 h, 1 day, 7 days, or 30 days.' })
  }

  // Workspace cap on link lifetime (members/admins; owner exempt).
  if (memberId && wsId) {
    const ws = await getWorkspace(wsId).catch(() => null)
    const policy = ws ? workspacePolicy(ws) : null
    if (policy?.maxExpiry && expires > policy.maxExpiry) expires = policy.maxExpiry
  }

  // Which workspace domain should the transfer link use? Validated against
  // the caller's allocation before the ticket is minted.
  const chosenDomain = await resolveShareDomain({
    config,
    licenseKey,
    memberId,
    role,
    wsId,
    requested: body?.domain,
  })
  if (!rawFiles.length || rawFiles.length > PRO_MAX_FILES) {
    throw createError({
      statusCode: 422,
      message: `Choose between 1 and ${PRO_MAX_FILES} files for a transfer.`,
    })
  }

  const files: TransferFile[] = []
  const seenPaths = new Set<string>()

  for (const raw of rawFiles) {
    const name = typeof raw?.name === 'string' ? raw.name.trim().slice(0, 255) : ''
    const type = typeof raw?.type === 'string' ? raw.type.slice(0, 100) : ''
    const size = Number(raw?.size)
    const csize = Number(raw?.csize)
    const path = normalizeTransferPath(raw?.path, name)

    if (!name || !path) {
      throw createError({ statusCode: 422, message: 'Every file needs a valid name and relative path.' })
    }
    if (!Number.isInteger(size) || size <= 0 || size > PRO_MAX_FILE) {
      throw createError({
        statusCode: 422,
        message: `${name} must be between 1 B and ${Math.floor(PRO_MAX_FILE / 1048576)} MB.`,
      })
    }
    if (enc && (!Number.isInteger(csize) || csize <= 0 || csize > PRO_MAX_FILE + 65536)) {
      throw createError({ statusCode: 422, message: `${name} has an invalid encrypted size.` })
    }
    if (isBlockedFile(name, type)) {
      throw createError({
        statusCode: 422,
        message: `${name} is an executable or blocked file type. Those are not allowed on any plan.`,
      })
    }

    const pathKey = path.toLowerCase()
    if (seenPaths.has(pathKey)) {
      throw createError({ statusCode: 422, message: `Two selected files use the same path: ${path}.` })
    }
    seenPaths.add(pathKey)
    files.push({ name, type, size, path, ...(enc ? { csize } : {}) })
  }

  const maxTotal = enc ? PRO_MAX_TRANSFER + 1048576 : PRO_MAX_TRANSFER
  const maxBytes = enc ? PRO_MAX_FILE + 65536 : PRO_MAX_FILE
  const total = files.reduce((sum, file) => sum + (enc ? Number(file.csize) : file.size), 0)
  if (total > maxTotal) {
    throw createError({
      statusCode: 422,
      message: `The transfer is ${Math.ceil(total / 1048576)} MB. Pro transfers are limited to ${Math.floor(PRO_MAX_TRANSFER / 1048576)} MB total.`,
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
    if (ledger.liveBytes + total > storageCap) {
      throw createError({
        statusCode: 422,
        message: `Storage limit reached (${Math.round(storageCap / 1073741824)} GB of live uploads). Wait for older files to expire, or delete them by downloading once.`,
      })
    }
  }

  const ticket = randomBytes(32).toString('hex')
  const transferId = randomBytes(16).toString('hex')
  const owner = licenseHash(licenseKey)
  // Opt-in "email me when it's downloaded" — stored in the pending grant,
  // flows to the transfer receipt at registration time.
  const notify = body?.notify === true

  await redisCommand(config, [
    'SETEX',
    `fticket:${ticket}`,
    FILE_TICKET_TTL,
    JSON.stringify({
      v: 2,
      kind: 'transfer',
      mb: maxBytes,
      total,
      ttl: expires,
      maxFiles: files.length,
      enc,
      owner,
      tid: transferId,
    }),
  ])
  await redisCommand(config, [
    'SETEX',
    `transfer:pending:${transferId}`,
    Math.max(3600, expires + 3600),
    JSON.stringify({
      owner,
      total,
      maxFiles: files.length,
      ttl: expires,
      ea: Math.floor(Date.now() / 1000) + expires,
      ...(notify ? { notify: true } : {}),
      ...(memberId ? { memberId } : {}),
      ...(chosenDomain ? { domain: chosenDomain } : {}),
    }),
  ])
  await reserveLedger(config, licenseKey, total, expires)

  return {
    ticket,
    maxBytes,
    maxTotal,
    maxFiles: files.length,
    ttl: expires,
    enc,
    domain: chosenDomain,
  }
})
