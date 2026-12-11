/**
 * GET /api/team/members/:id
 *
 * One member's metadata for the admin drawer: role, joined, last seen, and how
 * many shares and custom codes they currently own. Metadata only — never the
 * content of any share.
 *
 * 404 — not a member of this workspace
 */
import { requireTeam } from '../../../utils/teamAuth'
import { getMember } from '../../../utils/team'
import { licenseHash } from '../../../utils/proStorage'
import { upstash } from '../../../utils/shareCode'
import { getRequestConfig } from '../../../utils/domains'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const id = String(event.context?.params?.id || '')

  const member = id && id !== 'owner' ? await getMember(access.wsId, id) : null
  if (!member && !(id === 'owner')) {
    throw createError({ statusCode: 404, message: 'Member not found.' })
  }

  // Owner shares/custom codes live under the license hash, not a member id.
  const memberId = member && member.role !== 'owner' ? member.id : null
  const hash = licenseHash(access.licenseKey)
  const config = getRequestConfig()

  const [shares, customCodes] = await Promise.all([
    upstash(config, memberId ? ['SCARD', `share:member:${hash}:${memberId}`] : ['SCARD', `share:owner:${hash}`]).catch(() => ({ result: 0 })),
    upstash(config, memberId ? ['SCARD', `custom:member:${hash}:${memberId}`] : ['SCARD', `custom:owner:${hash}`]).catch(() => ({ result: 0 })),
  ])

  return {
    member: member
      ? {
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          createdAt: member.createdAt,
          lastSeenAt: member.lastSeenAt,
          domainAccess: member.domainAccess || null,
        }
      : {
          id: 'owner',
          name: access.member?.name || 'Owner',
          email: null,
          role: 'owner',
          createdAt: access.workspace.createdAt,
          lastSeenAt: access.workspace.createdAt,
          domainAccess: null,
        },
    stats: {
      shares: Number(shares?.result) || 0,
      customCodes: Number(customCodes?.result) || 0,
    },
  }
})
