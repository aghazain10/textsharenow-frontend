/**
 * PATCH /api/team
 * Body: { name?: string, whiteLabel?: boolean }
 *
 * Rename the workspace and toggle white-label. Owner only — branding is the
 * owner's call, admins can manage people and domains but not the brand.
 */
import { requireTeam } from '../../utils/teamAuth'
import { audit, updateWorkspace } from '../../utils/team'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event, ['owner'])
  const body = await readBody(event)
  const patch: { name?: string; whiteLabel?: boolean } = {}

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
    },
  })

  return {
    ok: true,
    workspace: {
      id: workspace.id,
      name: workspace.name,
      whiteLabel: !!workspace.settings?.whiteLabel,
    },
  }
})
