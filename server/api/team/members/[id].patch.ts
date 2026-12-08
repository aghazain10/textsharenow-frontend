/**
 * PATCH /api/team/members/:id
 * Body: { role: 'admin' | 'member' }
 *
 * Promote/demote an employee. Owner only — granting admin is a trust
 * decision. The owner row itself can never be changed here.
 */
import { requireTeam } from '../../../utils/teamAuth'
import { audit, getMember, setMemberRole } from '../../../utils/team'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event, ['owner'])
  const memberId = String(getRouterParam(event, 'id') || '')
  const body = await readBody(event)
  const role = body?.role === 'admin' ? 'admin' : body?.role === 'member' ? 'member' : null

  if (!memberId || !role) {
    throw createError({ statusCode: 422, message: 'Choose admin or member.' })
  }

  const target = await getMember(access.wsId, memberId)
  if (!target) throw createError({ statusCode: 404, message: 'Member not found.' })
  if (target.role === 'owner') {
    throw createError({ statusCode: 403, message: 'The owner role cannot be changed.' })
  }

  const updated = await setMemberRole(access.wsId, memberId, role)
  if (!updated) throw createError({ statusCode: 404, message: 'Member not found.' })

  await audit(access.wsId, {
    e: 'member.role_changed',
    actor: { id: 'owner', name: access.member?.name || 'Owner', role: 'owner' },
    meta: { member: target.email || target.name, role },
  })

  return { ok: true, member: { id: updated.id, role: updated.role } }
})
