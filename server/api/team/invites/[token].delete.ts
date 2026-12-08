/**
 * DELETE /api/team/invites/:token
 * Revoke a pending invite. Owner and admins.
 */
import { requireTeam } from '../../../utils/teamAuth'
import { audit, revokeInvite } from '../../../utils/team'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const token = String(getRouterParam(event, 'token') || '')
  if (!token) throw createError({ statusCode: 422, message: 'Missing invite token.' })

  await revokeInvite(access.wsId, token)
  await audit(access.wsId, {
    e: 'invite.revoked',
    actor: { id: access.memberId || 'owner', name: access.member?.name || 'Owner', role: access.role },
  })
  return { ok: true }
})
