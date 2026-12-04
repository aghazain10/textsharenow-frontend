/**
 * GET /api/pro/domain
 * Your custom domains + plan allowance. Pro only.
 */
import { getRequestConfig, listOwnerDomains, getActiveDomainForOwner, planDomainLimit } from '../../../utils/domains'
import { requireDomainPro, licHash, publicDomain } from '../../../utils/domainApi'

export default defineEventHandler(async (event) => {
  const { licenseKey, plan } = await requireDomainPro(event)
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
