/**
 * Team authorization.
 *
 * Two kinds of principals can manage a workspace:
 *   • the licence holder (tsn_pro cookie / Bearer key) — always the owner
 *   • an employee (tsn_member cookie) — admin or member
 *
 * Lives in its own module so endpoints can import it without pulling
 * pro.ts → team.ts into a cycle. Keep every Team endpoint behind
 * `requireTeam` — never trust the UI to hide buttons.
 */
import { resolvePro } from './pro'
import {
  resolveMemberAccess,
  workspaceForLicense,
  type Member,
  type Role,
  type Workspace,
} from './team'

export type TeamAccess = {
  wsId: string
  role: Role
  memberId: string | null
  member: Member | null
  licenseKey: string
  workspace: Workspace
}

/** 401/403 with a stable code the UI can branch on. */
export function deny(statusCode: number, message: string, code?: string): never {
  throw createError({ statusCode, message, data: code ? { code } : undefined })
}

export async function requireTeam(
  event: any,
  roles: Role[] = ['owner', 'admin'],
): Promise<TeamAccess> {
  const access = await resolveMemberAccess(event)
  if (access) {
    if (!roles.includes(access.member.role)) {
      deny(403, 'Your role does not allow that.', 'role_forbidden')
    }
    return {
      wsId: access.wsId,
      role: access.member.role,
      memberId: access.memberId,
      member: access.member,
      licenseKey: access.licenseKey,
      workspace: access.workspace,
    }
  }

  const { pro, licenseKey } = await resolvePro(event)
  if (!pro || !licenseKey) {
    deny(401, 'Activate your Business license key to manage the workspace.', 'no_licence')
  }

  const workspace = await workspaceForLicense(licenseKey)
  if (!workspace) {
    deny(422, 'This license does not have a workspace yet.', 'no_workspace')
  }
  if (!roles.includes('owner')) {
    deny(403, 'Only the workspace owner can do that.', 'owner_only')
  }

  return {
    wsId: workspace.id,
    role: 'owner',
    memberId: null,
    member: null,
    licenseKey,
    workspace,
  }
}

/** Any member session (used by /api/team/leave). */
export async function requireMemberSession(event: any) {
  const access = await resolveMemberAccess(event)
  if (!access) deny(401, 'You are not signed in to a workspace.', 'no_member_session')
  return access
}
