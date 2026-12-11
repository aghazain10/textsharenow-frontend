/**
 * GET /api/pro/status
 * Response: {
 *   pro: boolean,
 *   via: 'bearer' | 'cookie' | 'member' | null,
 *   plan: 'monthly' | 'annual' | 'lifetime' | 'business' | null,
 *   email: string | null,       // masked
 *   renewsAt: string | null,    // ISO — next expected charge
 *   endsAt: string | null,      // ISO — access end for a cancelled plan
 *   workspace: { id, name, role, status } | null
 * }
 *
 * `workspace.status` is 'active' | 'grace' | 'suspended'. A suspended
 * workspace is still reported (pro: false) so the UI can explain that billing
 * lapsed instead of showing the generic upgrade card.
 *
 * Accepts either credential: the signed session cookie (browser) or an
 * `Authorization: Bearer <license-key>` header (API + MCP clients). Both go
 * through the same Gumroad cache, so the answer is always consistent.
 *
 * `workspace` is non-null for Business owners and members, and is how the UI
 * decides whether to show the Team tab.
 */
import { resolvePro, maskEmail } from '../../utils/pro'
import { getWorkspace, workspaceForLicense, workspacePolicy } from '../../utils/team'

export default defineEventHandler(async (event) => {
  const { pro, via, plan, email, renewsAt, endsAt, wsId, wsName, wsStatus, role, licenseKey, domainAccess } = await resolvePro(event)

  let workspace: { id: string; name: string; role: string; status: string; policy?: unknown; domainAccess?: string[] } | null = null
  if (wsId && wsName && role) {
    let policy = null
    try {
      const found = await getWorkspace(wsId)
      if (found) policy = workspacePolicy(found)
    } catch {}
    workspace = {
      id: wsId,
      name: wsName,
      role,
      status: wsStatus || 'active',
      ...(policy ? { policy } : {}),
      ...(domainAccess !== undefined ? { domainAccess } : {}),
    }
  } else if (pro && licenseKey) {
    try {
      const found = await workspaceForLicense(licenseKey)
      if (found) {
        workspace = { id: found.id, name: found.name, role: 'owner', status: found.status, policy: workspacePolicy(found) }
      }
    } catch {}
  }

  return {
    pro,
    via,
    plan: plan ?? null,
    email: maskEmail(email),
    renewsAt: renewsAt ?? null,
    endsAt: endsAt ?? null,
    workspace,
  }
})
