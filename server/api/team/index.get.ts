/**
 * GET /api/team
 *
 * Everything the Team page needs in one call: workspace, members, pending
 * invites, domain slots and role. Owner/admin only — members get their
 * workspace name from GET /api/pro/status instead.
 *
 * 401 — no session
 * 403 — member role
 * 422 — licence has no workspace yet (the UI offers "Set up workspace")
 */
import { requireTeam } from '../../utils/teamAuth'
import {
  DOMAIN_LIMIT,
  MEMBER_CAP,
  inviteUrl,
  listMembers,
  pendingInvites,
  workspaceLimits,
  workspacePolicy,
} from '../../utils/team'
import { getRequestConfig, getActiveDomainForOwner, listOwnerDomains } from '../../utils/domains'
import { licenseHash, planLiveFiles, planStorageCap, readLedger } from '../../utils/proStorage'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const { workspace } = access
  setHeader(event, 'Cache-Control', 'no-store')

  const config = getRequestConfig()
  const licHash = licenseHash(access.licenseKey)
  const [members, invites, domains, active, ledger] = await Promise.all([
    listMembers(access.wsId),
    pendingInvites(access.wsId),
    listOwnerDomains(config, licHash).catch(() => []),
    getActiveDomainForOwner(config, licHash).catch(() => null),
    readLedger(config, access.licenseKey).catch(() => null),
  ])

  return {
    workspace: {
      id: workspace.id,
      name: workspace.name,
      plan: workspace.plan,
      status: workspace.status,
      createdAt: workspace.createdAt,
      renewsAt: workspace.renewsAt ?? null,
      endsAt: workspace.endsAt ?? null,
      whiteLabel: !!workspace.settings?.whiteLabel,
      logo: workspace.settings?.logo || null,
      policy: workspacePolicy(workspace),
    },
    role: access.role,
    limits: {
      ...workspaceLimits(),
      storageBytes: planStorageCap('business'),
      liveFiles: planLiveFiles('business'),
    },
    usage: {
      storageBytes: ledger?.liveBytes ?? 0,
      liveFiles: ledger?.liveCount ?? 0,
    },
    counts: {
      members: members.length,
      invites: invites.length,
      domains: domains.filter((d) => d.status !== 'suspended').length,
    },
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
      createdAt: m.createdAt,
      lastSeenAt: m.lastSeenAt,
      domainAccess: m.domainAccess || null,
      isYou: m.role === 'owner' ? access.role === 'owner' : m.id === access.memberId,
    })),
    invites: invites.map((i) => ({
      token: i.token,
      email: i.email,
      role: i.role,
      createdAt: i.createdAt,
      expiresAt: i.expiresAt,
      url: inviteUrl(event, i.token),
    })),
    domains: domains.map((d) => ({
      host: d.host,
      status: d.status,
      isDefault: !!active && active.host === d.host,
      txtName: `_tsn-verify.${d.host}`,
      txtValue: `textsharenow-verify=${d.token}`,
      certTxtName: d.cfValidation?.txtName ?? null,
      certTxtValue: d.cfValidation?.txtValue ?? null,
      lastError: d.lastError ?? null,
    })),
    domainLimit: DOMAIN_LIMIT,
    memberCap: MEMBER_CAP,
  }
})
