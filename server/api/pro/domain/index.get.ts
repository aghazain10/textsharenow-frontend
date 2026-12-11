/**
 * GET /api/pro/domain
 * Your custom domains + plan allowance. Pro only.
 */
import { getRequestConfig, listOwnerDomains, getActiveDomainForOwner, planDomainLimit, domainsEnabled } from '../../../utils/domains'
import { requireDomainProRead, licHash, publicDomain } from '../../../utils/domainApi'
import { getMember } from '../../../utils/team'

export default defineEventHandler(async (event) => {
  if (!domainsEnabled()) throw createError({ statusCode: 404, message: 'Not found' })
  const { licenseKey, plan, memberId, role, wsId } = await requireDomainProRead(event)
  const config = getRequestConfig()
  const hash = licHash(licenseKey)

  const [domains, active] = await Promise.all([
    listOwnerDomains(config, hash),
    getActiveDomainForOwner(config, hash),
  ])

  // Plain members may only see (and use) the domains allocated to them.
  let visible = domains
  if (plan === 'business' && role === 'member' && wsId && memberId) {
    const member = await getMember(wsId, memberId).catch(() => null)
    const access = member?.domainAccess
    if (Array.isArray(access)) {
      const byHost = new Map(domains.map((d) => [d.host, d]))
      visible = access.map((host) => byHost.get(host)).filter(Boolean) as typeof domains
    }
  }

  return {
    plan: plan || null,
    limit: planDomainLimit(plan),
    activeHost: active?.host ?? null,
    domains: visible.map((d) => publicDomain(d, active?.host ?? null)),
  }
})
