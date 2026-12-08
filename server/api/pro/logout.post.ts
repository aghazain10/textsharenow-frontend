/**
 * POST /api/pro/logout
 * Response: { ok: true }
 *
 * Clears whichever session this browser holds: the owner's Pro/Business
 * license cookie and/or an employee's workspace member cookie. Logging out of
 * a workspace should end the session, not leave `tsn_member` behind.
 */
import { clearProSession } from '../../utils/pro'
import { clearMemberSession } from '../../utils/team'

export default defineEventHandler(async (event) => {
  clearProSession(event)
  clearMemberSession(event)
  return { ok: true }
})
