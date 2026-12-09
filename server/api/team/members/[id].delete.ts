/**
 * DELETE /api/team/members/:id
 *
 * Remove someone immediately: the member record is deleted, so their signed
 * cookie stops working on the very next request. Owners cannot be removed and
 * admins can only remove plain members. Their shares stay in the workspace.
 */
import { requireTeam } from '../../../utils/teamAuth'
import { audit, getMember, removeMember } from '../../../utils/team'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const memberId = String(getRouterParam(event, 'id') || '')
  if (!memberId) throw createError({ statusCode: 422, message: 'Missing member id.' })

  const target = await getMember(access.wsId, memberId)
  if (!target) throw createError({ statusCode: 404, message: 'Member not found.' })
  if (target.role === 'owner') {
    throw createError({ statusCode: 403, message: 'The workspace owner cannot be removed.' })
  }
  if (target.id === access.memberId) {
    throw createError({ statusCode: 403, message: 'Use “Leave workspace” to remove yourself.' })
  }
  if (access.role === 'admin' && target.role === 'admin') {
    throw createError({ statusCode: 403, message: 'Only the owner can remove another admin.' })
  }

  await removeMember(access.wsId, memberId)
  await audit(access.wsId, {
    e: 'member.removed',
    actor: { id: access.memberId || 'owner', name: access.member?.name || 'Owner', role: access.role },
    meta: { member: target.email || target.name },
  })

  return { ok: true }
})
