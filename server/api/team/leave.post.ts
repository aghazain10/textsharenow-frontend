/**
 * POST /api/team/leave
 *
 * A member removes themselves from the workspace. The owner cannot leave —
 * they must delete the workspace or hand it over (not in v1), which keeps a
 * workspace from being orphaned.
 */
import { audit, clearMemberSession, removeMember } from '../../utils/team'
import { requireMemberSession } from '../../utils/teamAuth'

export default defineEventHandler(async (event) => {
  const access = await requireMemberSession(event)
  if (access.member.role === 'owner') {
    throw createError({ statusCode: 403, message: 'The owner cannot leave their own workspace.' })
  }

  await removeMember(access.wsId, access.memberId)
  await audit(access.wsId, {
    e: 'member.left',
    actor: { id: access.memberId, name: access.member.name, role: access.member.role },
    meta: { email: access.member.email },
  })
  clearMemberSession(event)
  return { ok: true }
})
