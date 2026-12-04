/**
 * DELETE /api/pro/domain/{host}
 * Remove a domain entirely (Cloudflare custom hostname + Redis record).
 * Existing shares tagged to the domain stop resolving on it immediately;
 * they remain reachable on www.textsharenow.com.
 */
import { getRequestConfig, deleteDomain, domainsEnabled } from '../../../utils/domains'
import { requireDomainPro, licHash } from '../../../utils/domainApi'

export default defineEventHandler(async (event) => {
  if (!domainsEnabled()) throw createError({ statusCode: 404, message: 'Not found' })
  const { licenseKey } = await requireDomainPro(event)
  const config = getRequestConfig()
  const hash = licHash(licenseKey)

  const host = decodeURIComponent(getRouterParam(event, 'host') || '').trim().toLowerCase()
  if (!host) throw createError({ statusCode: 422, message: 'Missing host.' })

  const result = await deleteDomain(config, hash, host)
  if (!result.ok) throw createError({ statusCode: 404, message: (result as any).error })
  return { ok: true }
})
