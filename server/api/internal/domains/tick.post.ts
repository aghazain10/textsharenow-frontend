/**
 * POST /api/internal/domains/tick
 * Authorized by X-Internal-Secret === INTERNAL_TICK_SECRET (404 otherwise).
 *
 * Re-checks every registered domain:
 *   - pending_txt older than 7 days → dropped (abandoned setup)
 *   - pending_cert → polled against Cloudflare so long-lived CNAMEs activate
 *   - active/suspended → re-verify the owner's license; a lapsed/refunded
 *     plan suspends the domain (interstitial), a restored plan reactivates it
 *   - suspended for > 30 days → fully deleted (record + Cloudflare hostname)
 *
 * Designed for a systemd timer / cron calling it every 15–60 minutes:
 *   curl -X POST -H "X-Internal-Secret: $INTERNAL_TICK_SECRET" \
 *        https://www.textsharenow.com/api/internal/domains/tick
 */
import { getRequestConfig, getDomainRecord, deleteDomain, verifyAndProvision, bustDomainCache, domainsEnabled } from '../../../utils/domains'
import { verifyGumroadLicense } from '../../../utils/pro'
import { decryptAtRest } from '../../../utils/cipher'
import { upstash } from '../../../utils/shareCode'

const WEEK = 7 * 86400_000
const THIRTY_DAYS = 30 * 86400_000

export default defineEventHandler(async (event) => {
  const secret = process.env.INTERNAL_TICK_SECRET
  if (!secret || getRequestHeader(event, 'x-internal-secret') !== secret) {
    throw createError({ statusCode: 404, message: 'Not found' })
  }
  if (!domainsEnabled()) {
    return { checked: 0, skipped: 'custom domains disabled' }
  }

  const config = getRequestConfig()
  const all = await upstash(config, ['SMEMBERS', 'domain:all'])
  const hosts: string[] = Array.isArray(all.result) ? all.result : []

  const out = { checked: 0, activated: 0, suspended: 0, reactivated: 0, deleted: 0, errors: [] as string[] }

  for (const host of hosts) {
    try {
      const record = await getDomainRecord(config, host)
      if (!record) continue
      const age = Date.now() - record.createdAt

      if (record.status === 'pending_txt' && age > WEEK) {
        await deleteDomain(config, record.owner, host)
        out.deleted += 1
        continue
      }

      // Pending domains self-heal: once the TXT record shows up, the tick
      // advances them (TXT check → CF hostname adoption → cert polling), so
      // customers don't have to come back and click "Verify".
      if (record.status === 'pending_txt' || record.status === 'pending_cert') {
        const res = await verifyAndProvision(config, host)
        if (res.ok && res.status === 'active') out.activated += 1
        out.checked += 1
        continue
      }

      if (record.status !== 'active' && record.status !== 'suspended') continue

      // Re-check the license. Network errors keep the current state.
      let licenseKey = ''
      try {
        licenseKey = decryptAtRest(record.lic)
      } catch {
        licenseKey = ''
      }
      if (!licenseKey) continue

      const check = await verifyGumroadLicense(licenseKey)
      if (check.networkError) {
        out.checked += 1
        continue
      }
      if (!check.valid && record.status === 'active') {
        record.status = 'suspended'
        record.suspendedAt = Date.now()
        await upstash(config, ['SET', `domain:${host}`, JSON.stringify(record)])
        bustDomainCache(host)
        out.suspended += 1
      } else if (check.valid && record.status === 'suspended') {
        record.status = 'active'
        record.suspendedAt = undefined
        await upstash(config, ['SET', `domain:${host}`, JSON.stringify(record)])
        bustDomainCache(host)
        out.reactivated += 1
      } else if (record.status === 'suspended' && record.suspendedAt && Date.now() - record.suspendedAt > THIRTY_DAYS) {
        await deleteDomain(config, record.owner, host)
        out.deleted += 1
      }
      out.checked += 1
    } catch (err: any) {
      out.errors.push(`${host}: ${String(err?.message || err).slice(0, 200)}`)
    }
  }

  return out
})
