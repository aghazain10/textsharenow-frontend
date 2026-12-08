/**
 * POST /api/team/join
 * Body: { token, name, email? }
 * Response: { ok, workspace: { name } }
 *
 * Accept a workspace invite in exchange for a signed member session. No
 * password and no license key: the cookie proves membership, and the server
 * re-checks the member record on every request so removal is instant.
 *
 * 410 — invite expired or already used
 * 409 — that email is already a member
 * 422 — cap reached / email does not match the invite
 */
import { redisCommand } from '../../utils/proStorage'
import {
  MEMBER_CAP,
  addMember,
  audit,
  consumeInvite,
  findMemberByEmail,
  getInvite,
  getWorkspace,
  listMembers,
  pendingInviteCount,
  setMemberSession,
} from '../../utils/team'
import { isValidMailbox } from '../../utils/mail'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const body = await readBody(event)
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : ''
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''

  if (!token) throw createError({ statusCode: 422, message: 'This invite link is incomplete.' })
  if (name.length < 2) throw createError({ statusCode: 422, message: 'Enter your name.' })
  if (email && !isValidMailbox(email)) {
    throw createError({ statusCode: 422, message: 'That email address does not look right.' })
  }

  // Cheap abuse brake: tokens are unguessable, but don't let a bot hammer Redis.
  try {
    const ip = getRequestHeader(event, 'x-forwarded-for') || 'unknown'
    const key = `rate:team-join:${ip}`
    await redisCommand(config, ['INCR', key])
    await redisCommand(config, ['EXPIRE', key, '60'])
  } catch {}

  const invite = await getInvite(token)
  if (!invite) {
    // Never clear an existing session here: a double-submit would otherwise
    // log out a member who already joined successfully.
    throw createError({ statusCode: 410, message: 'This invite has expired or was already used. Ask an admin for a new link.' })
  }

  const workspace = await getWorkspace(invite.wsId)
  if (!workspace) {
    throw createError({ statusCode: 410, message: 'This workspace no longer exists.' })
  }
  if (workspace.status === 'suspended') {
    throw createError({ statusCode: 402, message: 'This workspace is suspended. Ask the owner to update billing.' })
  }

  if (invite.email && email !== invite.email) {
    throw createError({
      statusCode: 422,
      message: `This invite was sent to ${invite.email}. Use that address to join.`,
    })
  }

  const members = await listMembers(invite.wsId)
  const identity = email || invite.email || ''
  if (identity && (await findMemberByEmail(invite.wsId, identity))) {
    throw createError({ statusCode: 409, message: 'That email is already a member of this workspace.' })
  }

  const pending = await pendingInviteCount(invite.wsId)
  if (members.length + pending > MEMBER_CAP) {
    throw createError({
      statusCode: 422,
      message: `This workspace has reached its ${MEMBER_CAP}-member limit. Ask the owner to contact support.`,
    })
  }

  const member = await addMember(invite.wsId, {
    name,
    email: identity || null,
    role: invite.role,
    createdBy: invite.createdBy,
  })

  await consumeInvite(invite.wsId, token)
  setMemberSession(event, invite.wsId, member.id)
  await audit(invite.wsId, {
    e: 'member.joined',
    actor: { id: member.id, name: member.name, role: member.role },
    meta: { email: member.email, role: member.role },
  })

  return { ok: true, workspace: { name: workspace.name } }
})
