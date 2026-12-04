/**
 * POST /api/pro/domain/verify  { host }
 * Check the TXT ownership record and advance the domain toward active.
 * Safe to call repeatedly ("Check now" button); also polled by cron.
 */
import { getRequestConfig, verifyAndProvision, getDomainRecord, domainsEnabled } from '../../../utils/domains'
import { requireDomainPro, licHash, publicDomain } from '../../../utils/domainApi'
import { upstash } from '../../../utils/shareCode'

export default defineEventHandler(async (event) => {
  if (!domainsEnabled()) throw createError({ statusCode: 404, message: 'Not found' })
  const { licenseKey } = await requireDomainPro(event)
  const config = getRequestConfig()
  const hash = licHash(licenseKey)

  const rl = await upstash(config, ['INCR', `rate:domain:verify:${hash}`])
  await upstash(config, ['EXPIRE', `rate:domain:verify:${hash}`, 3600])
  if ((rl.result ?? 0) > 60) {
    throw createError({ statusCode: 429, message: 'Too many attempts. Wait a few minutes.' })
  }

  const body = await readBody(event)
  const host = String(body?.host || '').trim().toLowerCase()
  if (!host) throw createError({ statusCode: 422, message: 'Missing host.' })

  // Ownership: only the owner may drive their domain's state.
  const existing = await getDomainRecord(config, host)
  if (!existing || existing.owner !== hash) {
    throw createError({ statusCode: 404, message: 'Domain not found.' })
  }

  const outcome = await verifyAndProvision(config, host)
  if (!outcome.ok) {
    // Verification failures are expected while DNS propagates — 200 with a
    // machine-readable status, not an HTTP error, so the UI can render it.
    return { ok: false, status: existing.status, message: outcome.error }
  }
  return { ok: true, status: outcome.status, domain: publicDomain(outcome.record, null) }
})
