/**
 * Rate-limit identity shared by Pro/Business endpoints.
 *
 * A whole office can sit behind one NAT IP, so keying authenticated traffic
 * by IP would let 40 colleagues trip a limit meant for one abuser. Instead:
 *
 *   member session  → per member   (each employee gets their own bucket)
 *   owner / API key → per license  (one workspace, one bucket)
 *   anonymous       → per IP      (unchanged)
 *
 * Callers prefix the endpoint name: `rate:mine:${rateIdentity(event, resolved)}`.
 */
import { createHash } from 'node:crypto'

export function rateIdentity(
  event: any,
  resolved: { licenseKey?: string | null; memberId?: string | null } = {},
): string {
  if (resolved.memberId) return `member:${resolved.memberId}`
  if (resolved.licenseKey) {
    return `lic:${createHash('sha256').update(resolved.licenseKey.trim()).digest('hex')}`
  }
  const ip = getRequestHeader(event, 'x-forwarded-for') || 'unknown'
  return `ip:${ip}`
}
