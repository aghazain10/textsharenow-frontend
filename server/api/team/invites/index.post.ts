/**
 * POST /api/team/invites
 * Body: { email?: string, role?: 'member' | 'admin' }
 * Response: { ok, invite: { token, url, email, role, expiresAt } }
 *
 * Owner and admins can invite. Admins may only invite plain members (nobody
 * can be invited as owner, and admin-granting is the owner's call). The cap is
 * active members + pending invites ≤ 100.
 *
 * Email is best-effort: a failed send never blocks the invite, because the
 * admin can always copy the link.
 */
import { requireTeam } from '../../../utils/teamAuth'
import {
  MEMBER_CAP,
  audit,
  createInvite,
  inviteUrl,
  listMembers,
  pendingInviteCount,
} from '../../../utils/team'
import { isValidMailbox, sendMail, escapeHtml, wrapEmail } from '../../../utils/mail'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const body = await readBody(event)

  const role = body?.role === 'admin' ? 'admin' : 'member'
  if (role === 'admin' && access.role !== 'owner') {
    throw createError({ statusCode: 403, message: 'Only the owner can invite another admin.' })
  }

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email && !isValidMailbox(email)) {
    throw createError({ statusCode: 422, message: 'That email address does not look right.' })
  }

  const [members, pending] = await Promise.all([
    listMembers(access.wsId),
    pendingInviteCount(access.wsId),
  ])
  if (members.length + pending >= MEMBER_CAP) {
    throw createError({
      statusCode: 422,
      message: `This workspace has reached its ${MEMBER_CAP}-member limit. Contact support to add more.`,
      data: { code: 'member_cap' },
    })
  }
  if (email && members.some((m) => (m.email || '').toLowerCase() === email)) {
    throw createError({ statusCode: 409, message: 'That person is already a member.' })
  }

  const invite = await createInvite(access.wsId, {
    email: email || null,
    role,
    createdBy: access.memberId || 'owner',
  })
  const url = inviteUrl(event, invite.token)

  await audit(access.wsId, {
    e: 'member.invited',
    actor: { id: access.memberId || 'owner', name: access.member?.name || 'Owner', role: access.role },
    meta: { email: email || null, role },
  })

  let emailed = false
  if (email) {
    const workspace = escapeHtml(access.workspace.name)
    const inviter = escapeHtml(access.member?.name || 'The workspace owner')
    const result = await sendMail({
      to: email,
      subject: `You're invited to ${access.workspace.name} on TextShareNow`,
      html: wrapEmail(`
        <p style="margin:0 0 12px"><strong>${inviter}</strong> invited you to join <strong>${workspace}</strong> on TextShareNow.</p>
        <p style="margin:0 0 20px">You'll get your own account inside the workspace — no password, no license key.</p>
        <p style="margin:0 0 20px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#18181b;color:#fafafa;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">Join workspace</a></p>
        <p style="margin:0;color:#71717a;font-size:13px">This link expires in 7 days. If you weren't expecting it, ignore this email.</p>
      `),
      text: `${inviter} invited you to join ${access.workspace.name} on TextShareNow.\n\nJoin: ${url}\n\nThis link expires in 7 days.`,
    })
    emailed = !!result.ok
  }

  return {
    ok: true,
    emailed,
    invite: {
      token: invite.token,
      url,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
    },
  }
})
