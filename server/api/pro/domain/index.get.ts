/**
 * GET /api/pro/domain
 * Your custom domains + plan allowance. Pro only.
 */
import { getRequestConfig, listOwnerDomains, getActiveDomainForOwner, planDomainLimit, domainsEnabled } from '../../../utils/domains'
import { requireDomainProRead, licHash, publicDomain } from '../../../utils/domainApi'

export default defineEventHandler(async (event) => {
  if (!domainsEnabled()) throw createError({ statusCode: 404, message: 'Not found' })
  const { licenseKey, plan } = await requireDomainProRead(event)
  const config = getRequestConfig()
  const hash = licHash(licenseKey)

  const [domains, active] = await Promise.all([
    listOwnerDomains(config, hash),
    getActiveDomainForOwner(config, hash),
  ])

  return {
    plan: plan || null,
    limit: planDomainLimit(plan),
    activeHost: active?.host ?? null,
    domains: domains.map((d) => publicDomain(d, active?.host ?? null)),
  }
})
