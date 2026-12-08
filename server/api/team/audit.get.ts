/**
 * GET /api/team/audit?limit=50
 *
 * Workspace activity: who joined, who left, who was invited, roles changed.
 * Share open/read/download events are added to this feed in the next phase —
 * always metadata only, never content.
 */
import { requireTeam } from '../../utils/teamAuth'
import { listAudit } from '../../utils/team'

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  setHeader(event, 'Cache-Control', 'no-store')

  const query = getQuery(event)
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50))

  return { events: await listAudit(access.wsId, limit) }
})
