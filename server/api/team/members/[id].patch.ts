/**
 * PATCH /api/team/members/:id
 * Body: { role?: 'admin' | 'member', domainAccess?: string[] | null }
 *
 * - Role changes are owner-only — granting admin is a trust decision.
 * - Domain access can be set by owners and admins for plain members.
 *   `null` means "all active workspace domains" (the default); an array limits
 *   the member to those hosts; `[]` means no custom domain.
 *
 * The owner row itself can never be changed here.
 */
import { requireTeam } from '../../../utils/teamAuth'
import { audit, getMember, setMemberDomains, setMemberRole } from '../../../utils/team'
import { getRequestConfig, listOwnerDomains } from '../../../utils/domains'
import { licenseHash } from '../../../utils/proStorage'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const memberId = String(getRouterParam(event, 'id') || '')
  const body = await readBody(event)

  const wantsRole = body?.role !== undefined
  const wantsDomains = body?.domainAccess !== undefined
  if (!wantsRole && !wantsDomains) {
    throw createError({ statusCode: 422, message: 'Nothing to update.' })
  }
  if (wantsRole && access.role !== 'owner') {
    throw createError({ statusCode: 403, message: 'Only the owner can change roles.' })
  }
  if (!memberId) throw createError({ statusCode: 422, message: 'Missing member id.' })

  const target = await getMember(access.wsId, memberId)
  if (!target) throw createError({ statusCode: 404, message: 'Member not found.' })
  if (target.role === 'owner') {
    throw createError({ statusCode: 403, message: 'The owner cannot be changed here.' })
  }

  let updated = target
  const role = body?.role === 'admin' ? 'admin' : body?.role === 'member' ? 'member' : null
  if (wantsRole) {
    if (!role) throw createError({ statusCode: 422, message: 'Choose admin or member.' })
    updated = (await setMemberRole(access.wsId, memberId, role)) || updated
    await audit(access.wsId, {
      e: 'member.role_changed',
      actor: { id: access.memberId || 'owner', name: access.member?.name || 'Owner', role: access.role },
      meta: { member: target.email || target.name, role },
    })
  }

  if (wantsDomains) {
    const effectiveRole = wantsRole ? role : target.role
    if (effectiveRole !== 'member') {
      throw createError({ statusCode: 403, message: 'Admins and the owner always use every workspace domain.' })
    }
    let domains: string[] | null = null
    if (body.domainAccess !== null) {
      if (!Array.isArray(body.domainAccess)) {
        throw createError({ statusCode: 422, message: 'Choose the member’s domains.' })
      }
      const active = (await listOwnerDomains(getRequestConfig(), licenseHash(access.licenseKey)))
        .filter((d) => d.status === 'active')
        .map((d) => d.host)
      const requested = [...new Set(body.domainAccess.map((h: unknown) => String(h || '').trim().toLowerCase()))]
        .filter(Boolean)
      const invalid = requested.filter((h) => !active.includes(h))
      if (invalid.length) {
        throw createError({ statusCode: 422, message: 'One of those domains is not active in this workspace.' })
      }
      domains = requested
    }
    updated = (await setMemberDomains(access.wsId, memberId, domains)) || updated
    await audit(access.wsId, {
      e: 'member.domains_changed',
      actor: { id: access.memberId || 'owner', name: access.member?.name || 'Owner', role: access.role },
      meta: {
        member: target.email || target.name,
        count: domains === null ? 'all' : domains.length,
      },
    })
  }

  return {
    ok: true,
    member: {
      id: updated.id,
      role: updated.role,
      domainAccess: updated.domainAccess || null,
    },
  }
})
