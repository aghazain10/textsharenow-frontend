/**
 * POST /api/pro/domain  { host }
 * Register a new custom domain (status: pending_txt). Pro only.
 * The caller adds the TXT record we return, then calls /verify.
 */
import { getRequestConfig, createDomain, domainsEnabled } from '../../../utils/domains'
import { requireDomainPro, licHash, publicDomain } from '../../../utils/domainApi'
import { upstash } from '../../../utils/shareCode'

export default defineEventHandler(async (event) => {
  if (!domainsEnabled()) throw createError({ statusCode: 404, message: 'Not found' })
  const { licenseKey, plan } = await requireDomainPro(event)
  const config = getRequestConfig()
  const hash = licHash(licenseKey)

  // A handful of adds per day is plenty — domains are claimed one at a time.
  const rl = await upstash(config, ['INCR', `rate:domain:create:${hash}`])
  await upstash(config, ['EXPIRE', `rate:domain:create:${hash}`, 86400])
  if ((rl.result ?? 0) > 10) {
    throw createError({ statusCode: 429, message: 'Too many attempts. Try again tomorrow.' })
  }

  const body = await readBody(event)
  const result = await createDomain(config, hash, licenseKey, plan, body?.host)
  if (!result.ok) throw createError({ statusCode: 422, message: result.error })

  const active = null
  return { ok: true, domain: publicDomain(result.record, active) }
})
