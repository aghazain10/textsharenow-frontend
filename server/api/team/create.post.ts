/**
 * POST /api/team/create
 * Body: { name?: string }
 *
 * Bootstrap the workspace for the signed-in Business licence. Idempotent —
 * calling it twice returns the same workspace. In development any valid Pro
 * licence may create one so the Team UI can be exercised before the Business
 * Gumroad product exists; production requires the Business plan.
 *
 * 401 — no licence session
 * 402 — Business plan required
 */
import { resolvePro } from '../../utils/pro'
import { createWorkspace, getWorkspaceLicense, updateWorkspace, type Workspace } from '../../utils/team'

function summary(workspace: Workspace) {
  return {
    id: workspace.id,
    name: workspace.name,
    plan: workspace.plan,
    status: workspace.status,
    createdAt: workspace.createdAt,
    whiteLabel: !!workspace.settings?.whiteLabel,
  }
}

export default defineEventHandler(async (event) => {
  const { pro, licenseKey, plan, email, renewsAt, endsAt } = await resolvePro(event)
  if (!pro || !licenseKey) {
    throw createError({ statusCode: 401, message: 'Activate your Business license key first.' })
  }

  if (plan !== 'business' && process.env.NODE_ENV === 'production') {
    throw createError({
      statusCode: 402,
      message: 'A Business license is required to create a team workspace.',
      data: { code: 'business_required' },
    })
  }

  const body = await readBody(event).catch(() => ({}))
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : ''

  let workspace = await createWorkspace(licenseKey, {
    name,
    email: email ?? null,
    renewsAt: renewsAt ?? null,
    endsAt: endsAt ?? null,
  })

  // A returning owner may re-run setup with a name — keep the newest values.
  if (name && name !== workspace.name) {
    workspace = (await updateWorkspace(workspace.id, { name })) || workspace
  }
  if (!(await getWorkspaceLicense(workspace.id))) {
    throw createError({ statusCode: 500, message: 'The workspace was created without its licence. Please retry activation.' })
  }

  return { ok: true, workspace: summary(workspace) }
})
