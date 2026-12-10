/**
 * GET /api/domain/brand
 *
 * Public branding hints for the receive page. On a customer's custom domain
 * `/r` asks this endpoint whether "Powered by TextShareNow" should be hidden.
 *
 * Response: { whiteLabel: boolean, name: string | null }
 *
 * Host-jailed: the Host header alone never unlocks anything. We only answer
 * for a hostname that is registered in our domain registry AND active, so an
 * attacker cannot point an arbitrary Host at us and learn a workspace name.
 * Cached for 5 minutes; the receive page falls back to showing the footer on
 * any error (fail branded, not broken).
 */
import { getDomainRecord, getRequestConfig, hostFromEvent, isCustomHost } from '../../utils/domains'
import { workspaceForLicenseHash } from '../../utils/team'

const DEFAULT = { whiteLabel: false, name: null as string | null, logo: null as string | null }

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'public, max-age=300')
  setHeader(event, 'x-robots-tag', 'noindex, nofollow')

  const host = hostFromEvent(event)
  if (!isCustomHost(host)) return DEFAULT

  const config = getRequestConfig()
  const record = await getDomainRecord(config, host)
  if (!record || record.status !== 'active') return DEFAULT

  try {
    const workspace = await workspaceForLicenseHash(record.owner)
    if (!workspace) return DEFAULT
    return {
      whiteLabel: !!workspace.settings?.whiteLabel,
      name: workspace.name || null,
      logo: workspace.settings?.logo || null,
    }
  } catch {
    return DEFAULT
  }
})
