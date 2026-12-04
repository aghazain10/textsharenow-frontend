/**
 * POST /api/pro/domain/default  { host } | { host: null }
 * Choose which active domain new links are created for (or none).
 */
import { getRequestConfig, getDomainRecord, setDefaultDomain, getActiveDomainForOwner, domainsEnabled } from '../../../utils/domains'
import { requireDomainPro, licHash } from '../../../utils/domainApi'

export default defineEventHandler(async (event) => {
  if (!domainsEnabled()) throw createError({ statusCode: 404, message: 'Not found' })
  const { licenseKey } = await requireDomainPro(event)
  const config = getRequestConfig()
  const hash = licHash(licenseKey)

  const body = await readBody(event)
  const host = body?.host == null ? null : String(body.host).trim().toLowerCase()

  if (host) {
    const record = await getDomainRecord(config, host)
    if (!record || record.owner !== hash) throw createError({ statusCode: 404, message: 'Domain not found.' })
    if (record.status !== 'active') throw createError({ statusCode: 422, message: 'That domain is not active yet.' })
    await setDefaultDomain(config, hash, host)
  } else {
    await setDefaultDomain(config, hash, null)
  }

  const active = await getActiveDomainForOwner(config, hash)
  return { ok: true, activeHost: active?.host ?? null }
})
