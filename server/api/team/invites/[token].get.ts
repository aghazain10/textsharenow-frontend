/**
 * GET /api/team/invites/:token
 *
 * Public preview for /join — the token itself is the secret. Returns the
 * workspace name so the invitee knows who is asking, and whether the invite is
 * bound to a specific email address.
 */
import { getInvite, getWorkspace } from '../../../utils/team'

export default defineEventHandler(async (event) => {
  const token = String(getRouterParam(event, 'token') || '')
  setHeader(event, 'Cache-Control', 'no-store')

  const invite = await getInvite(token)
  if (!invite) {
    return { valid: false, reason: 'expired' as const }
  }
  const workspace = await getWorkspace(invite.wsId)
  if (!workspace) {
    return { valid: false, reason: 'missing' as const }
  }

  return {
    valid: true,
    workspace: { name: workspace.name },
    email: invite.email,
    emailRequired: !!invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt,
  }
})
