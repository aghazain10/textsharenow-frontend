/**
 * POST /api/team/invites/:token/resend
 * Re-send the invite email with a fresh link (the token itself stays valid).
 * Owner and admins. Best-effort: returns { ok, emailed } either way.
 */
import { requireTeam } from '../../../../utils/teamAuth'
import { getInvite, inviteUrl } from '../../../../utils/team'
import { escapeHtml, sendMail, wrapEmail } from '../../../../utils/mail'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const token = String(getRouterParam(event, 'token') || '')
  if (!token) throw createError({ statusCode: 422, message: 'Missing invite token.' })

  const invite = await getInvite(token)
  if (!invite || invite.wsId !== access.wsId) {
    throw createError({ statusCode: 404, message: 'Invite not found.' })
  }
  if (invite.usedAt) throw createError({ statusCode: 409, message: 'That invite has already been used.' })
  if (invite.expiresAt * 1000 < Date.now()) {
    throw createError({ statusCode: 409, message: 'That invite has expired. Create a new one.' })
  }
  if (!invite.email) {
    throw createError({ statusCode: 422, message: 'That invite has no email address. Copy the link instead.' })
  }

  const url = inviteUrl(event, invite.token)
  const workspace = escapeHtml(access.workspace.name)
  const inviter = escapeHtml(access.member?.name || 'The workspace owner')
  const result = await sendMail({
    to: invite.email,
    subject: `Reminder: you're invited to ${access.workspace.name} on TextShareNow`,
    html: wrapEmail(`
      <p style="margin:0 0 12px"><strong>${inviter}</strong> invited you to join <strong>${workspace}</strong> on TextShareNow.</p>
      <p style="margin:0 0 20px">You'll get your own account inside the workspace — no password, no license key.</p>
      <p style="margin:0 0 20px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#18181b;color:#fafafa;padding:10px 18px;border-radius:6px;text-decoration:none;font-weight:600">Join workspace</a></p>
      <p style="margin:0;color:#71717a;font-size:13px">This link expires in 7 days. If you weren't expecting it, ignore this email.</p>
    `),
    text: `${inviter} invited you to join ${access.workspace.name} on TextShareNow.\n\nJoin: ${url}\n\nThis link expires in 7 days.`,
  })

  return { ok: true, emailed: !!result.ok, url }
})
