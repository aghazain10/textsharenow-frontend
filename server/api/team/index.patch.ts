/**
 * PATCH /api/team
 * Body: { name?: string, whiteLabel?: boolean, logo?: string | null, policy?: Partial<WorkspacePolicy> }
 *
 * Rename the workspace, toggle white-label and set the receive-page logo.
 * Owner only — branding is the owner's call, admins can manage people and
 * domains but not the brand.
 */
import { requireTeam } from '../../utils/teamAuth'
import { audit, updateWorkspace, workspacePolicy, type WorkspacePolicy } from '../../utils/team'

const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
const LOGO_MAX = 160_000 // ~120 KB of base64, plenty for a 40px-tall logo

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event, ['owner'])
  const body = await readBody(event)
  const patch: { name?: string; whiteLabel?: boolean; logo?: string | null; policy?: WorkspacePolicy } = {}
  let logoTouched = false

  if (body?.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (name.length < 2 || name.length > 60) {
      throw createError({ statusCode: 422, message: 'Workspace name must be 2–60 characters.' })
    }
    patch.name = name
  }
  if (body?.whiteLabel !== undefined) {
    patch.whiteLabel = !!body.whiteLabel
  }
  if (body?.logo !== undefined) {
    logoTouched = true
    if (body.logo === null || body.logo === '') {
      patch.logo = null
    } else if (typeof body.logo !== 'string' || !LOGO_RE.test(body.logo)) {
      throw createError({ statusCode: 422, message: 'Upload a PNG, JPEG or WebP image.' })
    } else if (body.logo.length > LOGO_MAX) {
      throw createError({ statusCode: 422, message: 'That logo is too large. Use an image under 80 KB.' })
    } else {
      patch.logo = body.logo
    }
  }
  if (body?.policy !== undefined) {
    if (!body.policy || typeof body.policy !== 'object') {
      throw createError({ statusCode: 422, message: 'Invalid share policy.' })
    }
    const current = workspacePolicy(access.workspace)
    const allowedExpiry = [0, 600, 3600, 86400, 604800, 2592000]
    const maxExpiry = body.policy.maxExpiry === undefined ? current.maxExpiry : Number(body.policy.maxExpiry)
    if (!allowedExpiry.includes(maxExpiry)) {
      throw createError({ statusCode: 422, message: 'Choose a valid maximum link lifetime.' })
    }
    const next: WorkspacePolicy = {
      maxExpiry,
      requirePassword: body.policy.requirePassword === undefined ? current.requirePassword : !!body.policy.requirePassword,
      allowNeverExpire: body.policy.allowNeverExpire === undefined ? current.allowNeverExpire : !!body.policy.allowNeverExpire,
      allowCustomCodes: body.policy.allowCustomCodes === undefined ? current.allowCustomCodes : !!body.policy.allowCustomCodes,
    }
    // A "never" cap is contradictory: if never is disallowed, a max is needed.
    if (!next.allowNeverExpire && next.maxExpiry === 0) next.maxExpiry = 3600
    patch.policy = next
  }
  if (!Object.keys(patch).length) {
    throw createError({ statusCode: 422, message: 'Nothing to update.' })
  }

  const workspace = await updateWorkspace(access.wsId, patch)
  if (!workspace) throw createError({ statusCode: 404, message: 'Workspace not found.' })

  await audit(access.wsId, {
    e: 'workspace.updated',
    actor: { id: 'owner', name: access.member?.name || 'Owner', role: 'owner' },
    meta: {
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.whiteLabel !== undefined ? { whiteLabel: patch.whiteLabel } : {}),
      ...(logoTouched ? { logo: !!patch.logo } : {}),
      ...(patch.policy ? { policy: true } : {}),
    },
  })

  return {
    ok: true,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      whiteLabel: !!workspace.settings?.whiteLabel,
      logo: workspace.settings?.logo || null,
      policy: workspacePolicy(workspace),
    },
  }
})
