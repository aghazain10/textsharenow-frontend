/**
 * GET /api/team/audit/export?type=all&actor=all&days=30
 *
 * CSV export of workspace activity (metadata only, newest first). Same filters
 * as the Activity tab. Capped at the 200 events the feed retains.
 */
import { requireTeam } from '../../../utils/teamAuth'
import { listAudit } from '../../../utils/team'

function category(e: any): 'people' | 'shares' | 'billing' | 'workspace' {
  if (String(e.e).startsWith('member.') || String(e.e).startsWith('invite.')) return 'people'
  if (String(e.e).startsWith('share.')) return 'shares'
  if (String(e.e).includes('suspended') || String(e.e).includes('reactivated')) return 'billing'
  return 'workspace'
}

function cell(value: unknown): string {
  const s = value == null ? '' : String(value)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export default defineEventHandler(async (event) => {
  const access = await requireTeam(event)
  const query = getQuery(event)
  const type = String(query.type || 'all')
  const actor = String(query.actor || 'all')
  const days = Math.max(0, Number(query.days) || 30)

  let events = await listAudit(access.wsId, 200)
  if (days > 0) {
    const since = Math.floor(Date.now() / 1000) - days * 86400
    events = events.filter((e) => e.t >= since)
  }
  if (type !== 'all') events = events.filter((e) => category(e) === type)
  if (actor !== 'all') events = events.filter((e) => (e.actor?.name || 'System') === actor)

  const rows = [
    ['time', 'event', 'category', 'actor', 'role', 'details'],
    ...events.map((e) => [
      new Date(e.t * 1000).toISOString(),
      e.e,
      category(e),
      e.actor?.name || 'System',
      e.actor?.role || '',
      e.meta ? JSON.stringify(e.meta) : '',
    ]),
  ]

  setHeader(event, 'Content-Type', 'text/csv; charset=utf-8')
  setHeader(event, 'Content-Disposition', `attachment; filename="textsharenow-activity-${new Date().toISOString().slice(0, 10)}.csv"`)
  setHeader(event, 'Cache-Control', 'no-store')

  return rows.map((r) => r.map(cell).join(',')).join('\n')
})
